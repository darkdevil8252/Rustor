use lsp_types::Url;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::Path;
use which::which;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LanguageServerConfig {
    pub name: String,
    pub command: String,
    pub args: Vec<String>,
    pub languages: Vec<String>,
    pub extensions: Vec<String>,
    pub init_options: Option<serde_json::Value>,
    pub settings: Option<serde_json::Value>,
}

impl LanguageServerConfig {
    pub fn is_available(&self) -> bool {
        which(&self.command).is_ok()
    }

    pub fn root_uri(&self, workspace_path: &str) -> Url {
        Url::from_file_path(workspace_path).unwrap()
    }
}

pub fn get_server_config(language: &str) -> Option<LanguageServerConfig> {
    let configs = get_all_server_configs();
    configs
        .into_iter()
        .find(|c| c.languages.contains(&language.to_string()))
}

pub fn get_all_server_configs() -> Vec<LanguageServerConfig> {
    vec![
        // Rust - rust-analyzer
        LanguageServerConfig {
            name: "rust-analyzer".to_string(),
            command: "rust-analyzer".to_string(),
            args: vec![],
            languages: vec!["rust".to_string()],
            extensions: vec!["rs".to_string()],
            init_options: None,
            settings: Some(serde_json::json!({
                "rust-analyzer": {
                    "checkOnSave": true,
                    "check": {
                        "command": "clippy"
                    },
                    "cargo": {
                        "features": "all"
                    },
                    "procMacro": {
                        "enable": true
                    }
                }
            })),
        },
        // TypeScript/JavaScript - typescript-language-server
        LanguageServerConfig {
            name: "typescript-language-server".to_string(),
            command: "typescript-language-server".to_string(),
            args: vec!["--stdio".to_string()],
            languages: vec![
                "typescript".to_string(),
                "javascript".to_string(),
                "typescriptreact".to_string(),
                "javascriptreact".to_string(),
            ],
            extensions: vec![
                "ts".to_string(),
                "tsx".to_string(),
                "js".to_string(),
                "jsx".to_string(),
            ],
            init_options: Some(serde_json::json!({
                "preferences": {
                    "includeCompletionsForModuleExports": true,
                    "includeCompletionsWithSnippetText": true
                }
            })),
            settings: None,
        },
        // Python - pyright
        LanguageServerConfig {
            name: "pyright".to_string(),
            command: "pyright-langserver".to_string(),
            args: vec!["--stdio".to_string()],
            languages: vec!["python".to_string()],
            extensions: vec!["py".to_string()],
            init_options: Some(serde_json::json!({
                "python": {
                    "analysis": {
                        "typeCheckingMode": "basic",
                        "autoImportCompletions": true
                    }
                }
            })),
            settings: Some(serde_json::json!({
                "python": {
                    "analysis": {
                        "typeCheckingMode": "basic"
                    }
                }
            })),
        },
        // TOML - taplo
        LanguageServerConfig {
            name: "taplo".to_string(),
            command: "taplo".to_string(),
            args: vec!["lsp".to_string(), "stdio".to_string()],
            languages: vec!["toml".to_string()],
            extensions: vec!["toml".to_string()],
            init_options: None,
            settings: None,
        },
        // YAML - yaml-language-server
        LanguageServerConfig {
            name: "yaml-language-server".to_string(),
            command: "yaml-language-server".to_string(),
            args: vec!["--stdio".to_string()],
            languages: vec!["yaml".to_string()],
            extensions: vec!["yaml".to_string(), "yml".to_string()],
            init_options: None,
            settings: None,
        },
        // HTML - vscode-html-language-server
        LanguageServerConfig {
            name: "vscode-html-language-server".to_string(),
            command: "vscode-html-language-server".to_string(),
            args: vec!["--stdio".to_string()],
            languages: vec!["html".to_string()],
            extensions: vec!["html".to_string()],
            init_options: Some(serde_json::json!({
                "configurationSection": "html",
                "embeddedLanguages": {
                    "css": true,
                    "javascript": true
                },
                "provideFormatter": true
            })),
            settings: None,
        },
        // CSS - vscode-css-language-server
        LanguageServerConfig {
            name: "vscode-css-language-server".to_string(),
            command: "vscode-css-language-server".to_string(),
            args: vec!["--stdio".to_string()],
            languages: vec!["css".to_string(), "scss".to_string(), "less".to_string()],
            extensions: vec!["css".to_string(), "scss".to_string(), "less".to_string()],
            init_options: Some(serde_json::json!({
                "configurationSection": "css",
                "provideFormatter": true
            })),
            settings: None,
        },
    ]
}

pub fn get_language_from_extension(extension: &str) -> Option<String> {
    let configs = get_all_server_configs();
    for config in configs {
        if config.extensions.iter().any(|ext| ext == extension) {
            return Some(config.languages[0].clone());
        }
    }
    None
}

pub fn get_supported_languages() -> Vec<String> {
    let configs = get_all_server_configs();
    let mut languages = Vec::new();
    for config in configs {
        languages.extend(config.languages);
    }
    languages.sort();
    languages.dedup();
    languages
}
