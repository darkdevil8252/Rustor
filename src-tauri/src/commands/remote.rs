// Remote development commands (SSH, WSL, DevContainers)
// TODO: Re-enable when ssh2, tokio-ssh2, tokio-tungstenite, whoami are available

use serde::{Deserialize, Serialize};
use tauri::command;

#[derive(Debug, Serialize, Deserialize)]
pub struct RemoteConnection {
    pub id: String,
    pub name: String,
    pub host: String,
    pub port: u16,
    pub username: String,
    pub auth_method: AuthMethod,
    pub status: ConnectionStatus,
    pub platform: Option<String>,
    pub arch: Option<String>,
    pub home_dir: Option<String>,
    pub workspace_dir: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum AuthMethod {
    Password { password: String },
    PrivateKey { path: String, passphrase: Option<String> },
    Agent,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum ConnectionStatus {
    Disconnected,
    Connecting,
    Connected,
    Error { message: String },
    Authenticating,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RemoteFileEntry {
    pub path: String,
    pub name: String,
    pub is_directory: bool,
    pub size: u64,
    pub modified: u64,
    pub permissions: u32,
    pub children: Option<Vec<RemoteFileEntry>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RemoteTerminal {
    pub id: String,
    pub connection_id: String,
    pub cols: u16,
    pub rows: u16,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RemoteTunnel {
    pub id: String,
    pub connection_id: String,
    pub local_port: u16,
    pub remote_host: String,
    pub remote_port: u16,
    pub direction: TunnelDirection,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TunnelDirection {
    LocalToRemote,
    RemoteToLocal,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct WslDistribution {
    pub name: String,
    pub version: u32,
    pub is_default: bool,
    pub is_running: bool,
    pub base_path: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DevContainerConfig {
    pub name: String,
    pub docker_file: Option<String>,
    pub image: Option<String>,
    pub build: Option<DevContainerBuild>,
    pub run_args: Vec<String>,
    pub container_env: std::collections::HashMap<String, String>,
    pub remote_user: Option<String>,
    pub workspace_folder: String,
    pub workspace_mount: Option<String>,
    pub mount: Vec<DevContainerMount>,
    pub features: std::collections::HashMap<String, DevContainerFeature>,
    pub forward_ports: Vec<u16>,
    pub post_create_command: Option<String>,
    pub post_start_command: Option<String>,
    pub post_attach_command: Option<String>,
    pub customize_ui: Option<DevContainerCustomizeUI>,
    pub override_command: Option<bool>,
    pub remote_env: std::collections::HashMap<String, String>,
    pub container_user: Option<String>,
    pub service: Option<DevContainerService>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DevContainerBuild {
    pub dockerfile: String,
    pub context: String,
    pub args: std::collections::HashMap<String, String>,
    pub target: Option<String>,
    pub cache_from: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DevContainerMount {
    pub source: String,
    pub target: String,
    pub r#type: MountType,
    pub read_only: bool,
    pub consistency: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MountType {
    Bind,
    Volume,
    Tmpfs,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DevContainerFeature {
    pub id: String,
    pub version: Option<String>,
    pub options: std::collections::HashMap<String, String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DevContainerCustomizeUI {
    pub color: Option<String>,
    pub icon: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DevContainerService {
    pub image: String,
    pub volumes: Vec<String>,
    pub env: std::collections::HashMap<String, String>,
    pub ports: Vec<u16>,
    pub command: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct WorkspaceFolder {
    pub uri: String,
    pub name: String,
    pub path: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SshConnectConfig {
    pub name: String,
    pub host: String,
    pub port: u16,
    pub username: String,
    pub auth_method: AuthMethod,
}

#[command]
pub async fn remote_connect_ssh(_config: SshConnectConfig) -> Result<String, String> {
    // TODO: Implement when ssh2, tokio-ssh2 are available
    Err("SSH connection not yet implemented".to_string())
}

#[command]
pub async fn remote_disconnect(_connection_id: String) -> Result<(), String> {
    // TODO: Implement
    Err("Disconnect not yet implemented".to_string())
}

#[command]
pub async fn remote_list_connections() -> Result<Vec<RemoteConnection>, String> {
    // TODO: Implement
    Ok(vec![])
}

#[command]
pub async fn remote_list_directory(_connection_id: String, _path: String) -> Result<Vec<RemoteFileEntry>, String> {
    // TODO: Implement
    Err("List directory not yet implemented".to_string())
}

#[command]
pub async fn remote_read_file(_connection_id: String, _path: String) -> Result<String, String> {
    // TODO: Implement
    Err("Read file not yet implemented".to_string())
}

#[command]
pub async fn remote_write_file(_connection_id: String, _path: String, _content: String) -> Result<(), String> {
    // TODO: Implement
    Err("Write file not yet implemented".to_string())
}

#[command]
pub async fn remote_create_terminal(_connection_id: String, _cols: u16, _rows: u16) -> Result<String, String> {
    // TODO: Implement
    Err("Create terminal not yet implemented".to_string())
}

#[command]
pub async fn remote_write_terminal(_terminal_id: String, _data: String) -> Result<(), String> {
    // TODO: Implement
    Err("Write terminal not yet implemented".to_string())
}

#[command]
pub async fn remote_resize_terminal(_terminal_id: String, _cols: u16, _rows: u16) -> Result<(), String> {
    // TODO: Implement
    Err("Resize terminal not yet implemented".to_string())
}

#[command]
pub async fn remote_close_terminal(_terminal_id: String) -> Result<(), String> {
    // TODO: Implement
    Err("Close terminal not yet implemented".to_string())
}

#[command]
pub async fn remote_create_tunnel(
    _connection_id: String,
    _config: TunnelConfig,
) -> Result<String, String> {
    // TODO: Implement
    Err("Create tunnel not yet implemented".to_string())
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TunnelConfig {
    pub local_port: u16,
    pub remote_host: String,
    pub remote_port: u16,
    pub direction: TunnelDirection,
}

#[command]
pub async fn remote_list_wsl() -> Result<Vec<WslDistribution>, String> {
    // TODO: Implement
    Ok(vec![])
}

#[command]
pub async fn remote_connect_wsl(_distribution: String) -> Result<String, String> {
    // TODO: Implement
    Err("WSL connection not yet implemented".to_string())
}

#[command]
pub async fn remote_parse_devcontainer(_path: String) -> Result<DevContainerConfig, String> {
    // TODO: Implement
    Err("Parse devcontainer not yet implemented".to_string())
}

#[command]
pub async fn remote_start_devcontainer(_config: DevContainerConfig, _workspace_path: String) -> Result<String, String> {
    // TODO: Implement
    Err("Start devcontainer not yet implemented".to_string())
}

#[command]
pub async fn remote_get_workspace_folders(_connection_id: String) -> Result<Vec<WorkspaceFolder>, String> {
    // TODO: Implement
    Ok(vec![])
}

/*
// SSH/Remote implementation (commented out until dependencies are available)
// Requires: ssh2, tokio-ssh2, tokio-tungstenite, whoami
pub mod ssh {
    // use ssh2::*;
    // use tokio_ssh2::*;
    // use tokio_tungstenite::*;
    // use whoami::*;
    
    // SSH client implementation would go here
}
*/