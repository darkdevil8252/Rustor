use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use std::{
    collections::HashMap,
    io::{Read, Write},
    path::PathBuf,
    sync::{Arc, Mutex},
    thread,
};
use tauri::{command, AppHandle, Emitter, State};

struct TerminalProcess {
    master: Arc<Mutex<Box<dyn MasterPty + Send>>>,
    writer: Arc<Mutex<Box<dyn Write + Send>>>,
    child: Arc<Mutex<Box<dyn Child + Send + Sync>>>,
}

#[derive(Default)]
pub struct TerminalState {
    ptys: Mutex<HashMap<u32, TerminalProcess>>,
}

impl Drop for TerminalState {
    fn drop(&mut self) {
        if let Ok(ptys) = self.ptys.get_mut() {
            for terminal in ptys.values() {
                if let Ok(mut child) = terminal.child.lock() {
                    if matches!(child.try_wait(), Ok(None)) {
                        let _ = child.kill();
                    }
                }
            }
        }
    }
}

#[command]
pub async fn create_terminal(
    app_handle: AppHandle,
    state: State<'_, TerminalState>,
    terminal_id: u32,
    cwd: Option<String>,
    cols: u16,
    rows: u16,
    env: HashMap<String, String>,
    shell: String,
) -> Result<(), String> {
    {
        let ptys = state
            .ptys
            .lock()
            .map_err(|error| format!("Could not access terminal sessions: {error}"))?;
        if ptys.contains_key(&terminal_id) {
            return Err(format!("Terminal session {terminal_id} already exists."));
        }
    }

    let working_directory = cwd
        .filter(|path| !path.trim().is_empty())
        .map(PathBuf::from)
        .or_else(default_working_directory);
    if let Some(path) = &working_directory {
        if !path.is_dir() {
            return Err(format!(
                "Terminal working directory does not exist: {}",
                path.display()
            ));
        }
    }

    let pty_system = native_pty_system();
    let pair = pty_system
        .openpty(PtySize {
            rows: rows.max(1),
            cols: cols.max(2),
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|error| format!("Could not create terminal: {error}"))?;

    let shell = if shell.trim().is_empty() {
        get_default_shell()
    } else {
        shell
    };
    let mut command = CommandBuilder::new(shell);
    if let Some(path) = &working_directory {
        command.cwd(path);
    }
    command.env("TERM", "xterm-256color");
    command.env("COLORTERM", "truecolor");
    for (key, value) in env {
        command.env(key, value);
    }

    let child = pair
        .slave
        .spawn_command(command)
        .map_err(|error| format!("Could not start the terminal shell: {error}"))?;
    let master = Arc::new(Mutex::new(pair.master));
    let reader = master
        .lock()
        .map_err(|error| format!("Could not access the terminal reader: {error}"))?
        .try_clone_reader()
        .map_err(|error| format!("Could not read terminal output: {error}"))?;
    let writer = master
        .lock()
        .map_err(|error| format!("Could not access the terminal writer: {error}"))?
        .take_writer()
        .map_err(|error| format!("Could not write to the terminal: {error}"))?;
    let child = Arc::new(Mutex::new(child));

    {
        let mut ptys = state
            .ptys
            .lock()
            .map_err(|error| format!("Could not access terminal sessions: {error}"))?;
        if ptys.contains_key(&terminal_id) {
            let _ = child
                .lock()
                .map_err(|error| format!("Could not access terminal process: {error}"))?
                .kill();
            return Err(format!("Terminal session {terminal_id} already exists."));
        }
        ptys.insert(
            terminal_id,
            TerminalProcess {
                master: master.clone(),
                writer: Arc::new(Mutex::new(writer)),
                child: child.clone(),
            },
        );
    }

    thread::spawn(move || {
        let mut reader = reader;
        let mut buffer = vec![0u8; 4096];
        let mut pending = Vec::<u8>::with_capacity(8);

        loop {
            match reader.read(&mut buffer) {
                Ok(0) => {
                    if !pending.is_empty() {
                        let output = String::from_utf8_lossy(&pending).into_owned();
                        let _ = app_handle.emit(&format!("terminal-output-{terminal_id}"), output);
                    }
                    break;
                }
                Ok(length) => {
                    pending.extend_from_slice(&buffer[..length]);
                    let mut output = String::new();
                    loop {
                        match std::str::from_utf8(&pending) {
                            Ok(valid) => {
                                output.push_str(valid);
                                pending.clear();
                                break;
                            }
                            Err(err) => {
                                let valid_up_to = err.valid_up_to();
                                if valid_up_to > 0 {
                                    if let Ok(valid) = std::str::from_utf8(&pending[..valid_up_to])
                                    {
                                        output.push_str(valid);
                                    }
                                    pending.drain(..valid_up_to);
                                }
                                match err.error_len() {
                                    Some(invalid_len) => {
                                        output.push('\u{FFFD}');
                                        pending.drain(..invalid_len);
                                    }
                                    None => {
                                        // Incomplete multi-byte UTF-8 sequence at chunk boundary;
                                        // wait for remaining bytes on next read.
                                        break;
                                    }
                                }
                            }
                        }
                    }
                    if !output.is_empty() {
                        let _ = app_handle.emit(&format!("terminal-output-{terminal_id}"), output);
                    }
                }
                Err(error) => {
                    tracing::debug!("Terminal {terminal_id} output ended: {error}");
                    break;
                }
            }
        }

        let exit_code = child
            .lock()
            .ok()
            .and_then(|mut child| child.wait().ok())
            .map(|status| status.exit_code())
            .unwrap_or(1);
        let _ = app_handle.emit(&format!("terminal-exit-{terminal_id}"), exit_code);
    });

    Ok(())
}

#[command]
pub async fn write_terminal(
    state: State<'_, TerminalState>,
    terminal_id: u32,
    data: String,
) -> Result<(), String> {
    let ptys = state
        .ptys
        .lock()
        .map_err(|error| format!("Could not access terminal sessions: {error}"))?;
    let terminal = ptys
        .get(&terminal_id)
        .ok_or_else(|| format!("Terminal session {terminal_id} was not found."))?;
    let mut writer = terminal
        .writer
        .lock()
        .map_err(|error| format!("Could not access terminal writer: {error}"))?;
    writer
        .write_all(data.as_bytes())
        .and_then(|_| writer.flush())
        .map_err(|error| format!("Could not write to terminal: {error}"))
}

#[command]
pub async fn resize_terminal(
    state: State<'_, TerminalState>,
    terminal_id: u32,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    let ptys = state
        .ptys
        .lock()
        .map_err(|error| format!("Could not access terminal sessions: {error}"))?;
    let terminal = ptys
        .get(&terminal_id)
        .ok_or_else(|| format!("Terminal session {terminal_id} was not found."))?;
    let master = terminal
        .master
        .lock()
        .map_err(|error| format!("Could not access terminal: {error}"))?;
    master
        .resize(PtySize {
            rows: rows.max(1),
            cols: cols.max(2),
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|error| format!("Could not resize terminal: {error}"))
}

#[command]
pub async fn close_terminal(
    state: State<'_, TerminalState>,
    terminal_id: u32,
) -> Result<(), String> {
    let terminal = state
        .ptys
        .lock()
        .map_err(|error| format!("Could not access terminal sessions: {error}"))?
        .remove(&terminal_id);
    let Some(terminal) = terminal else {
        return Ok(());
    };

    let mut child = terminal
        .child
        .lock()
        .map_err(|error| format!("Could not access terminal process: {error}"))?;
    match child
        .try_wait()
        .map_err(|error| format!("Could not check terminal process: {error}"))?
    {
        Some(_) => Ok(()),
        None => child
            .kill()
            .map_err(|error| format!("Could not stop terminal process: {error}")),
    }
}

fn default_working_directory() -> Option<PathBuf> {
    #[cfg(target_os = "windows")]
    {
        std::env::var_os("USERPROFILE").map(PathBuf::from)
    }
    #[cfg(not(target_os = "windows"))]
    {
        std::env::var_os("HOME").map(PathBuf::from)
    }
}

fn get_default_shell() -> String {
    #[cfg(target_os = "windows")]
    {
        if std::path::Path::new("C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe")
            .exists()
        {
            return "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe".to_string();
        }
        if std::path::Path::new("C:\\Windows\\System32\\cmd.exe").exists() {
            return "C:\\Windows\\System32\\cmd.exe".to_string();
        }
        "cmd.exe".to_string()
    }
    #[cfg(target_os = "macos")]
    {
        "/bin/zsh".to_string()
    }
    #[cfg(target_os = "linux")]
    {
        "/bin/bash".to_string()
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    {
        "sh".to_string()
    }
}
