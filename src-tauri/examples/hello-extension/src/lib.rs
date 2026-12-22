//! Hello World Extension for Rustor
//! 
//! This is a simple example extension that demonstrates the Rustor extension API.

use rustor_extension_api::*;
use std::sync::Arc;

/// Extension entry point
#[no_mangle]
pub extern "C" fn activate(context: &mut ExtensionContext) {
    log::info!("Hello Extension activated!");
    
    // Register a simple command
    context.register_command("hello.sayHello", say_hello);
    
    // Register a command with arguments
    context.register_command("hello.greet", greet);
    
    // Show activation message
    context.show_information_message("Hello Extension is now active!".to_string());
}

/// Extension deactivation
#[no_mangle]
pub extern "C" fn deactivate(_context: &mut ExtensionContext) {
    log::info!("Hello Extension deactivated!");
}

/// Simple command that shows a greeting
fn say_hello(_args: Vec<serde_json::Value>, context: &mut ExtensionContext) -> ExtensionResult {
    context.show_information_message("Hello from Rustor Extension! 👋".to_string());
    Ok(serde_json::Value::Null)
}

/// Command that greets a specific name
fn greet(args: Vec<serde_json::Value>, context: &mut ExtensionContext) -> ExtensionResult {
    let name = args.first()
        .and_then(|v| v.as_str())
        .unwrap_or("World");
    
    context.show_information_message(format!("Hello, {}! Welcome to Rustor!", name));
    Ok(serde_json::json!({ "greeted": name }))
}

/// Extension context provided by the host
pub struct ExtensionContext {
    extension_id: String,
    extension_path: String,
    storage_path: String,
    global_storage_path: String,
    log_path: String,
    subscriptions: Vec<Box<dyn FnOnce()>>,
}

impl ExtensionContext {
    /// Register a command
    pub fn register_command(&mut self, command: &str, callback: fn(Vec<serde_json::Value>, &mut ExtensionContext) -> ExtensionResult) {
        log::info!("Registering command: {}", command);
        // In a real implementation, this would call the host
    }

    /// Show an information message
    pub fn show_information_message(&self, message: String) {
        log::info!("Show info: {}", message);
        // In a real implementation, this would call the host
    }

    /// Show a warning message
    pub fn show_warning_message(&self, message: String) {
        log::warn!("Show warning: {}", message);
    }

    /// Show an error message
    pub fn show_error_message(&self, message: String) {
        log::error!("Show error: {}", message);
    }

    /// Log a message
    pub fn log(&self, level: LogLevel, message: String) {
        match level {
            LogLevel::Trace => log::trace!("[{}] {}", self.extension_id, message),
            LogLevel::Debug => log::debug!("[{}] {}", self.extension_id, message),
            LogLevel::Info => log::info!("[{}] {}", self.extension_id, message),
            LogLevel::Warn => log::warn!("[{}] {}", self.extension_id, message),
            LogLevel::Error => log::error!("[{}] {}", self.extension_id, message),
        }
    }

    /// Get configuration value
    pub fn get_configuration(&self, section: Option<&str>) -> Option<serde_json::Value> {
        // In a real implementation, this would call the host
        None
    }

    /// Update configuration
    pub fn update_configuration(&mut self, section: &str, value: serde_json::Value) -> Result<(), String> {
        // In a real implementation, this would call the host
        Ok(())
    }

    /// Get global state
    pub fn get_global_state(&self, key: &str) -> Option<serde_json::Value> {
        // In a real implementation, this would call the host
        None
    }

    /// Update global state
    pub fn update_global_state(&mut self, key: &str, value: serde_json::Value) -> Result<(), String> {
        // In a real implementation, this would call the host
        Ok(())
    }

    /// Get workspace state
    pub fn get_workspace_state(&self, key: &str) -> Option<serde_json::Value> {
        // In a real implementation, this would call the host
        None
    }

    /// Update workspace state
    pub fn update_workspace_state(&mut self, key: &str, value: serde_json::Value) -> Result<(), String> {
        // In a real implementation, this would call the host
        Ok(())
    }

    /// Execute a command
    pub fn execute_command(&self, command: &str, args: Vec<serde_json::Value>) -> ExtensionResult {
        // In a real implementation, this would call the host
        Ok(serde_json::Value::Null)
    }

    /// Create a webview panel
    pub fn create_webview_panel(&self, view_type: &str, title: &str) -> Result<WebviewPanel, String> {
        // In a real implementation, this would call the host
        Ok(WebviewPanel {
            id: "webview-1".to_string(),
            view_type: view_type.to_string(),
            title: title.to_string(),
        })
    }

    /// Register a tree data provider
    pub fn register_tree_data_provider(&mut self, view_id: &str, provider_id: &str) -> Result<(), String> {
        // In a real implementation, this would call the host
        Ok(())
    }

    /// Refresh a tree view
    pub fn refresh_tree_view(&self, view_id: &str) -> Result<(), String> {
        // In a real implementation, this would call the host
        Ok(())
    }

    /// Set a decoration
    pub fn set_decoration(&self, decoration_type: &str, ranges: Vec<DecorationRange>) -> Result<(), String> {
        // In a real implementation, this would call the host
        Ok(())
    }

    /// Create a terminal
    pub fn create_terminal(&self, name: &str) -> Result<TerminalInstance, String> {
        // In a real implementation, this would call the host
        Ok(TerminalInstance {
            id: "term-1".to_string(),
            name: name.to_string(),
        })
    }

    /// Write to a terminal
    pub fn write_terminal(&self, terminal_id: &str, data: &str) -> Result<(), String> {
        // In a real implementation, this would call the host
        Ok(())
    }

    /// Set diagnostics
    pub fn set_diagnostics(&self, uri: &str, diagnostics: Vec<Diagnostic>) -> Result<(), String> {
        // In a real implementation, this would call the host
        Ok(())
    }

    /// Get workspace folders
    pub fn get_workspace_folders(&self) -> Vec<WorkspaceFolder> {
        // In a real implementation, this would call the host
        Vec::new()
    }
}

/// Extension result type
pub type ExtensionResult = Result<serde_json::Value, String>;

/// Log level
#[derive(Debug, Clone, Copy)]
pub enum LogLevel {
    Trace,
    Debug,
    Info,
    Warn,
    Error,
}

/// Webview panel
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct WebviewPanel {
    pub id: String,
    pub view_type: String,
    pub title: String,
}

/// Terminal instance
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct TerminalInstance {
    pub id: String,
    pub name: String,
}

/// Decoration range
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct DecorationRange {
    pub start_line: u32,
    pub start_column: u32,
    pub end_line: u32,
    pub end_column: u32,
    pub hover_message: Option<String>,
}

/// Diagnostic
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct Diagnostic {
    pub range: Range,
    pub severity: DiagnosticSeverity,
    pub message: String,
}

/// Range
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct Range {
    pub start: Position,
    pub end: Position,
}

/// Position
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct Position {
    pub line: u32,
    pub character: u32,
}

/// Diagnostic severity
#[derive(Debug, Clone, Copy, serde::Serialize, serde::Deserialize)]
pub enum DiagnosticSeverity {
    Error = 1,
    Warning = 2,
    Information = 3,
    Hint = 4,
}

/// Workspace folder
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct WorkspaceFolder {
    pub uri: String,
    pub name: String,
    pub index: u32,
}