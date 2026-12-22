use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

use crate::lsp::client::LspClient;
use crate::lsp::servers::LanguageServerConfig;
use lsp_types::{Diagnostic, Url};

pub struct LspManager {
    clients:
        tokio::sync::RwLock<HashMap<String, Arc<tokio::sync::RwLock<super::client::LspClient>>>>,
    configs: HashMap<String, LanguageServerConfig>,
}

impl LspManager {
    pub fn new() -> Self {
        let configs = Self::load_configs();
        Self {
            clients: tokio::sync::RwLock::new(HashMap::new()),
            configs,
        }
    }

    fn load_configs() -> HashMap<String, LanguageServerConfig> {
        let configs = super::servers::get_all_server_configs();
        configs.into_iter().map(|c| (c.name.clone(), c)).collect()
    }

    pub async fn get_or_create_client(
        &self,
        language: &str,
    ) -> Option<Arc<tokio::sync::RwLock<super::client::LspClient>>> {
        let config = self.configs.get(language)?.clone();
        if !config.is_available() {
            return None;
        }

        let key = config.name.clone();

        {
            let clients = self.clients.read().await;
            if let Some(client) = clients.get(&key) {
                return Some(client.clone());
            }
        }

        let mut client = super::client::LspClient::new(config);
        // Get workspace root from the first client or use current dir
        let workspace_root = std::env::current_dir()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string();
        if client.start(&workspace_root).await.is_err() {
            return None;
        }

        let client = Arc::new(tokio::sync::RwLock::new(client));
        self.clients
            .write()
            .await
            .insert(key.clone(), client.clone());

        Some(client)
    }

    pub async fn get_client_for_file(
        &self,
        file_path: &str,
    ) -> Option<Arc<tokio::sync::RwLock<super::client::LspClient>>> {
        let path = std::path::Path::new(file_path);
        let extension = path.extension()?.to_str()?;
        let language = crate::lsp::servers::get_language_from_extension(extension)?;
        self.get_or_create_client(&language).await
    }

    pub async fn get_client_for_language(
        &self,
        language: &str,
    ) -> Option<Arc<tokio::sync::RwLock<super::client::LspClient>>> {
        self.get_or_create_client(language).await
    }

    pub async fn get_diagnostics(&self, uri: &str) -> Vec<Diagnostic> {
        let clients = self.clients.read().await;
        for client_arc in clients.values() {
            let client = client_arc.read().await;
            let diagnostics = client.all_diagnostics();
            if let Ok(url) = Url::parse(uri) {
                if let Some(diags) = diagnostics.get(&url) {
                    return diags.clone();
                }
            }
        }
        Vec::new()
    }

    pub async fn all_diagnostics(&self) -> std::collections::HashMap<Url, Vec<Diagnostic>> {
        let mut all = std::collections::HashMap::new();
        let clients = self.clients.read().await;
        for client_arc in clients.values() {
            let client = client_arc.read().await;
            for (uri, diags) in client.all_diagnostics() {
                all.insert(uri, diags);
            }
        }
        all
    }

    pub async fn shutdown_all(&self) {
        let mut clients = self.clients.write().await;
        for (_, client_arc) in clients.drain() {
            let mut client = client_arc.write().await;
            let _ = client.shutdown().await;
        }
    }

    pub async fn shutdown_language(&self, language: &str) -> Result<(), String> {
        let mut clients = self.clients.write().await;
        if let Some(client_arc) = clients.remove(language) {
            let mut client = client_arc.write().await;
            client.shutdown().await.map_err(|e| e.to_string())
        } else {
            Ok(())
        }
    }

    pub fn available_servers(&self) -> Vec<String> {
        self.configs.keys().cloned().collect()
    }

    pub fn supported_languages(&self) -> Vec<String> {
        let mut langs = Vec::new();
        for config in self.configs.values() {
            langs.extend(config.languages.clone());
        }
        langs.sort();
        langs.dedup();
        langs
    }

    pub fn is_server_available(&self, name: &str) -> bool {
        self.configs
            .get(name)
            .map(|c| c.is_available())
            .unwrap_or(false)
    }

    pub fn get_server_config(&self, name: &str) -> Option<&super::servers::LanguageServerConfig> {
        self.configs.get(name)
    }
}

impl Default for LspManager {
    fn default() -> Self {
        Self::new()
    }
}
