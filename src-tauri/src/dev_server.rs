use std::{
    env,
    io::{Read, Write},
    net::{TcpStream, ToSocketAddrs},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    thread,
    time::{Duration, Instant},
};

const DEV_SERVER_ADDRESS: &str = "localhost:1420";

pub fn ensure_started() -> Result<(), String> {
    if is_rustor_server_ready() {
        tracing::info!("Reusing Rustor Vite server at http://{DEV_SERVER_ADDRESS}");
        return Ok(());
    }

    let frontend_root = find_frontend_root().ok_or_else(|| {
        "Could not locate Rustor's frontend files. Start Rustor from its project folder."
            .to_string()
    })?;
    let vite_cli = frontend_root
        .join("node_modules")
        .join("vite")
        .join("bin")
        .join("vite.js");
    let mut child = spawn_vite(&frontend_root, &vite_cli)?;
    let startup_deadline = Instant::now() + Duration::from_secs(20);

    loop {
        if is_rustor_server_ready() {
            tracing::info!("Started Rustor Vite server at http://{DEV_SERVER_ADDRESS}");
            return Ok(());
        }

        if let Some(status) = child
            .try_wait()
            .map_err(|error| format!("Could not check the Vite process: {error}"))?
        {
            return Err(format!("Vite exited before Rustor was ready ({status})."));
        }

        if Instant::now() >= startup_deadline {
            let _ = child.kill();
            let _ = child.wait();
            return Err("Vite did not become ready within 20 seconds.".to_string());
        }

        thread::sleep(Duration::from_millis(200));
    }
}

fn is_rustor_server_ready() -> bool {
    let Ok(addresses) = DEV_SERVER_ADDRESS.to_socket_addrs() else {
        return false;
    };

    for address in addresses {
        let Ok(mut stream) = TcpStream::connect_timeout(&address, Duration::from_millis(300))
        else {
            continue;
        };
        let _ = stream.set_read_timeout(Some(Duration::from_secs(1)));
        let request = b"GET / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n";

        if stream.write_all(request).is_err() {
            continue;
        }

        let mut raw_response = Vec::new();
        if stream.read_to_end(&mut raw_response).is_ok() {
            let response = String::from_utf8_lossy(&raw_response);
            if response.contains("200 OK") && response.contains("/src/main.tsx") {
                return true;
            }
        }
    }

    false
}

fn find_frontend_root() -> Option<PathBuf> {
    let executable = env::current_exe().ok()?;

    for ancestor in executable.parent()?.ancestors() {
        let candidates = [
            ancestor.join("rustor"),
            ancestor.join("..").join("rustor"),
            ancestor.to_path_buf(),
        ];

        for candidate in candidates {
            if candidate.join("package.json").is_file()
                && candidate.join("vite.config.ts").is_file()
                && candidate
                    .join("node_modules")
                    .join("vite")
                    .join("bin")
                    .join("vite.js")
                    .is_file()
            {
                return Some(candidate);
            }
        }
    }

    None
}

fn spawn_vite(frontend_root: &Path, vite_cli: &Path) -> Result<Child, String> {
    let mut programs = vec![PathBuf::from("node")];
    #[cfg(target_os = "windows")]
    if let Some(program_files) = env::var_os("ProgramFiles") {
        programs.push(PathBuf::from(program_files).join("nodejs").join("node.exe"));
    }

    let mut last_error = None;
    for program in programs {
        let mut command = Command::new(program);
        command
            .arg(vite_cli)
            .arg("--config")
            .arg(frontend_root.join("vite.config.ts"))
            .args(["--host", "localhost"])
            .current_dir(frontend_root)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());

        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x0800_0000);
        }

        match command.spawn() {
            Ok(child) => return Ok(child),
            Err(error) => last_error = Some(error),
        }
    }

    Err(format!(
        "Could not start Node.js to run Vite: {}",
        last_error
            .map(|error| error.to_string())
            .unwrap_or_else(|| "no Node.js executable was found".to_string())
    ))
}
