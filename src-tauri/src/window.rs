use tauri::{WebviewWindow, WindowEvent};
use tracing::info;

pub fn setup_window(window: &WebviewWindow) -> Result<(), Box<dyn std::error::Error>> {
    window.on_window_event(move |event| match event {
        WindowEvent::Focused(focused) => {
            info!("Window focused: {}", focused);
        }
        WindowEvent::Resized(size) => {
            info!("Window resized: {:?}", size);
        }
        _ => {}
    });

    // Set up menu (optional, can be done from frontend)
    #[cfg(target_os = "macos")]
    {
        // macOS specific setup
    }

    Ok(())
}
