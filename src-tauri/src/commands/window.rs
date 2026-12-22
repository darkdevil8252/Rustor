use tauri::{command, AppHandle, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use uuid::Uuid;

#[command]
pub fn start_drag(window: WebviewWindow) -> Result<(), String> {
    window.start_dragging().map_err(|e| e.to_string())
}

#[command]
pub fn minimize_window(window: WebviewWindow) -> Result<(), String> {
    window.minimize().map_err(|e| e.to_string())
}

#[command]
pub fn toggle_maximize(window: WebviewWindow) -> Result<(), String> {
    if window.is_maximized().map_err(|e| e.to_string())? {
        window.unmaximize().map_err(|e| e.to_string())
    } else {
        window.maximize().map_err(|e| e.to_string())
    }
}

#[command]
pub fn toggle_fullscreen(window: WebviewWindow) -> Result<bool, String> {
    let next = !window.is_fullscreen().map_err(|e| e.to_string())?;
    window.set_fullscreen(next).map_err(|e| e.to_string())?;
    Ok(next)
}

#[command]
pub fn set_window_zoom(window: WebviewWindow, scale: f64) -> Result<(), String> {
    let clamped = scale.clamp(0.5, 2.5);
    window.set_zoom(clamped).map_err(|e| e.to_string())
}

#[command]
pub fn create_new_window(app: AppHandle) -> Result<(), String> {
    let label = format!("window-{}", Uuid::new_v4().simple());
    let win = WebviewWindowBuilder::new(&app, label, WebviewUrl::App("index.html".into()))
        .title("Rustor")
        .inner_size(1200.0, 800.0)
        .min_inner_size(800.0, 600.0)
        .decorations(false)
        .center()
        .build()
        .map_err(|e| e.to_string())?;

    let _ = crate::window::setup_window(&win);
    Ok(())
}

#[command]
pub fn close_window(window: WebviewWindow) -> Result<(), String> {
    window.close().map_err(|e| e.to_string())
}
