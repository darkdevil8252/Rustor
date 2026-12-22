#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]

mod commands;
#[cfg(debug_assertions)]
mod dev_server;
mod file_system;
mod lsp;
mod window;

use crate::lsp::manager::LspManager;
use tauri::Manager;
use tracing_subscriber::{fmt, prelude::*, EnvFilter};

#[tokio::main]
async fn main() {
    // Initialize tracing
    tracing_subscriber::registry()
        .with(fmt::layer())
        .with(EnvFilter::from_default_env())
        .init();

    #[cfg(debug_assertions)]
    if let Err(error) = dev_server::ensure_started() {
        tracing::error!("Failed to start Rustor's Vite server: {error}");
        #[cfg(target_os = "windows")]
        show_startup_error(&error);
        return;
    }

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_shell::init())
        .manage(crate::lsp::manager::LspManager::new())
        .manage(commands::terminal::TerminalState::default())
        .manage(commands::ai::AiCancelState::default())
        .manage(file_system::WatcherState::default())
        .setup(|app| {
            // Set up window
            let window = app.get_webview_window("main").unwrap();
            window::setup_window(&window)?;

            // Initialize file watcher
            let app_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                if let Err(e) = file_system::start_watcher(app_handle).await {
                    tracing::error!("File watcher error: {}", e);
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // File system commands
            commands::fs::get_file_tree,
            commands::fs::read_file,
            commands::fs::write_file,
            commands::fs::create_file,
            commands::fs::create_directory,
            commands::fs::delete_file,
            commands::fs::rename_file,
            commands::fs::search_in_files,
            commands::fs::replace_in_files,
            commands::fs::watch_directory,
            commands::fs::reveal_in_explorer,
            // Window commands
            commands::window::start_drag,
            commands::window::minimize_window,
            commands::window::toggle_maximize,
            commands::window::toggle_fullscreen,
            commands::window::set_window_zoom,
            commands::window::create_new_window,
            commands::window::close_window,
            // AI Chat (BYOK) commands
            commands::ai::ai_fetch_models,
            commands::ai::ai_send_chat,
            commands::ai::ai_send_chat_stream,
            commands::ai::ai_cancel_chat,
            commands::ai::ai_run_command,
            commands::ai::ecc_list_catalog,
            commands::ai::ecc_read_item,
            commands::ai::ai_store_api_key,
            commands::ai::ai_load_api_keys,
            commands::ai::ai_delete_api_key,
            // Git commands
            commands::git::get_git_status,
            commands::git::get_git_diff,
            commands::git::git_status,
            commands::git::git_branch,
            commands::git::git_add,
            commands::git::git_reset,
            commands::git::git_commit,
            commands::git::git_checkout,
            commands::git::git_init,
            commands::git::git_branches,
            commands::git::git_switch_branch,
            commands::git::git_log,
            // Terminal commands
            commands::terminal::create_terminal,
            commands::terminal::write_terminal,
            commands::terminal::resize_terminal,
            commands::terminal::close_terminal,
            // LSP commands
            commands::lsp::lsp_initialize,
            commands::lsp::lsp_did_open,
            commands::lsp::lsp_did_change,
            commands::lsp::lsp_did_close,
            commands::lsp::lsp_did_save,
            commands::lsp::lsp_hover,
            commands::lsp::lsp_definition,
            commands::lsp::lsp_references,
            commands::lsp::lsp_rename,
            commands::lsp::lsp_formatting,
            commands::lsp::lsp_code_action,
            commands::lsp::lsp_get_diagnostics,
            commands::lsp::lsp_completion,
            commands::lsp::lsp_signature_help,
            commands::lsp::lsp_document_symbol,
            commands::lsp::lsp_get_all_diagnostics,
            commands::lsp::lsp_shutdown,
            commands::lsp::lsp_shutdown_all,
            commands::lsp::lsp_get_supported_languages,
            commands::lsp::lsp_check_server_installed,
            commands::lsp::lsp_get_language_from_extension,
            commands::lsp::lsp_get_supported_languages_list,
            commands::lsp::lsp_get_server_config,
            // Settings commands
            commands::settings::get_user_settings,
            commands::settings::set_user_settings,
            commands::settings::get_workspace_settings,
            commands::settings::set_workspace_settings,
            commands::settings::reset_user_settings,
            commands::settings::get_default_settings,
            // Keybindings commands
            commands::keybindings::get_keybindings,
            commands::keybindings::set_keybindings,
            commands::keybindings::get_keymap_profiles,
            commands::keybindings::set_keymap_profile,
            commands::keybindings::reset_keybindings,
            // Extension marketplace and package management
            commands::extension::extension_get_all,
            commands::extension::extension_search_marketplace,
            commands::extension::extension_get_popular,
            commands::extension::extension_get_trending,
            commands::extension::extension_get_by_category,
            commands::extension::extension_get_details,
            commands::extension::extension_get_workspace_recommendations,
            commands::extension::extension_install,
            commands::extension::extension_uninstall,
            commands::extension::extension_activate,
            commands::extension::extension_deactivate,
            commands::extension::extension_reload,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(all(debug_assertions, target_os = "windows"))]
fn show_startup_error(error: &str) {
    use std::os::windows::ffi::OsStrExt;

    let title: Vec<u16> = "Rustor could not start"
        .encode_utf16()
        .chain(std::iter::once(0))
        .collect();
    let message: Vec<u16> = std::ffi::OsStr::new(error)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    #[link(name = "user32")]
    extern "system" {
        fn MessageBoxW(
            window: *mut std::ffi::c_void,
            text: *const u16,
            caption: *const u16,
            kind: u32,
        ) -> i32;
    }

    unsafe {
        MessageBoxW(std::ptr::null_mut(), message.as_ptr(), title.as_ptr(), 0x10);
    }
}
