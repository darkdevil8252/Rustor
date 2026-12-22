use crate::lsp::manager::LspManager;
use crate::lsp::servers::{
    get_all_server_configs, get_language_from_extension, LanguageServerConfig,
};
use lsp_types::*;
use lsp_types::{Position, TextDocumentIdentifier, TextDocumentPositionParams, Url};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc as StdArc;
use tauri::{command, State};

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LspInitializeParams {
    pub workspace_path: String,
    pub language: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LspDidOpenParams {
    pub uri: String,
    pub language_id: String,
    pub version: i32,
    pub text: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LspDidChangeParams {
    pub uri: String,
    pub version: i32,
    pub changes: Vec<TextDocumentContentChangeEvent>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LspDidCloseParams {
    pub uri: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LspDidSaveParams {
    pub uri: String,
    pub text: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LspHoverParams {
    pub uri: String,
    pub position: Position,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LspDefinitionParams {
    pub uri: String,
    pub position: Position,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LspReferencesParams {
    pub uri: String,
    pub position: Position,
    pub include_declaration: bool,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LspRenameParams {
    pub uri: String,
    pub position: Position,
    pub new_name: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LspFormattingParams {
    pub uri: String,
    pub options: FormattingOptions,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LspCodeActionParams {
    pub uri: String,
    pub range: Range,
    pub context: CodeActionContext,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LspDocumentSymbolParams {
    pub uri: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LspCompletionParams {
    pub uri: String,
    pub position: Position,
    pub context: Option<CompletionContextParams>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompletionContextParams {
    pub trigger_kind: u8,
    pub trigger_character: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LspSignatureHelpParams {
    pub uri: String,
    pub position: Position,
    pub context: Option<SignatureHelpContextParams>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SignatureHelpContextParams {
    pub trigger_kind: u8,
    pub trigger_character: Option<String>,
    pub is_retrigger: bool,
    pub active_signature_help: Option<SignatureHelp>,
}

type LspManagerState<'a> = State<'a, StdArc<LspManager>>;

#[command]
pub async fn lsp_initialize(
    state: LspManagerState<'_>,
    params: LspInitializeParams,
) -> Result<String, String> {
    let manager = state.inner();
    let client = manager.get_or_create_client(&params.language).await;

    match client {
        Some(_) => Ok("LSP initialized".to_string()),
        None => Err(format!(
            "Language server not available for: {}",
            params.language
        )),
    }
}

#[command]
pub async fn lsp_did_open(
    state: LspManagerState<'_>,
    params: LspDidOpenParams,
) -> Result<(), String> {
    let manager = state.inner();
    let language = get_language_from_extension(
        std::path::Path::new(&params.uri)
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or(""),
    )
    .unwrap_or_else(|| params.language_id.clone());

    let client = state.inner().get_or_create_client(&language).await;

    match client {
        Some(client) => {
            let client = client.read().await;
            let params = DidOpenTextDocumentParams {
                text_document: TextDocumentItem {
                    uri: Url::parse(&params.uri).map_err(|e| e.to_string())?,
                    language_id: params.language_id,
                    version: params.version,
                    text: params.text,
                },
            };
            client.did_open(params).await.map_err(|e| e.to_string())
        }
        None => Err("LSP client not available".to_string()),
    }
}

#[command]
pub async fn lsp_did_change(
    state: LspManagerState<'_>,
    params: LspDidChangeParams,
) -> Result<(), String> {
    let uri = Url::parse(&params.uri).map_err(|e| e.to_string())?;
    let language = get_language_from_extension(
        std::path::Path::new(uri.as_str())
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or(""),
    )
    .unwrap_or_else(|| "plaintext".to_string());

    let client = state.inner().get_or_create_client(&language).await;

    match client {
        Some(client) => {
            let client = client.read().await;
            let params = DidChangeTextDocumentParams {
                text_document: VersionedTextDocumentIdentifier {
                    uri,
                    version: params.version,
                },
                content_changes: params.changes,
            };
            client.did_change(params).await.map_err(|e| e.to_string())
        }
        None => Err("LSP client not available".to_string()),
    }
}

#[command]
pub async fn lsp_did_close(
    state: LspManagerState<'_>,
    params: LspDidCloseParams,
) -> Result<(), String> {
    let uri = Url::parse(&params.uri).map_err(|e| e.to_string())?;
    let language = get_language_from_extension(
        std::path::Path::new(uri.as_str())
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or(""),
    )
    .unwrap_or_else(|| "plaintext".to_string());

    let client = state.inner().get_or_create_client(&language).await;

    match client {
        Some(client) => {
            let client = client.read().await;
            let params = DidCloseTextDocumentParams {
                text_document: TextDocumentIdentifier { uri },
            };
            client.did_close(params).await.map_err(|e| e.to_string())
        }
        None => Err("LSP client not available".to_string()),
    }
}

#[command]
pub async fn lsp_did_save(
    state: LspManagerState<'_>,
    params: LspDidSaveParams,
) -> Result<(), String> {
    let uri = Url::parse(&params.uri).map_err(|e| e.to_string())?;
    let language = get_language_from_extension(
        std::path::Path::new(uri.as_str())
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or(""),
    )
    .unwrap_or_else(|| "plaintext".to_string());

    let client = state.inner().get_or_create_client(&language).await;

    match client {
        Some(client) => {
            let client = client.read().await;
            let params = DidSaveTextDocumentParams {
                text_document: TextDocumentIdentifier { uri },
                text: params.text,
            };
            client.did_save(params).await.map_err(|e| e.to_string())
        }
        None => Err("LSP client not available".to_string()),
    }
}

#[command]
pub async fn lsp_hover(
    state: LspManagerState<'_>,
    params: LspHoverParams,
) -> Result<Option<Hover>, String> {
    let uri = Url::parse(&params.uri).map_err(|e| e.to_string())?;
    let language = get_language_from_extension(
        std::path::Path::new(uri.as_str())
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or(""),
    )
    .unwrap_or_else(|| "plaintext".to_string());

    let client = state.inner().get_or_create_client(&language).await;

    match client {
        Some(client) => {
            let client = client.read().await;
            let params = HoverParams {
                text_document_position_params: TextDocumentPositionParams {
                    text_document: TextDocumentIdentifier { uri },
                    position: params.position,
                },
                work_done_progress_params: Default::default(),
            };
            client.hover(params).await.map_err(|e| e.to_string())
        }
        None => Err("LSP client not available".to_string()),
    }
}

#[command]
pub async fn lsp_definition(
    state: LspManagerState<'_>,
    params: LspDefinitionParams,
) -> Result<Option<GotoDefinitionResponse>, String> {
    let uri = Url::parse(&params.uri).map_err(|e| e.to_string())?;
    let language = get_language_from_extension(
        std::path::Path::new(uri.as_str())
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or(""),
    )
    .unwrap_or_else(|| "plaintext".to_string());

    let client = state.inner().get_or_create_client(&language).await;

    match client {
        Some(client) => {
            let client = client.read().await;
            let params = TextDocumentPositionParams {
                text_document: TextDocumentIdentifier { uri },
                position: params.position,
            };
            client.definition(params).await.map_err(|e| e.to_string())
        }
        None => Err("LSP client not available".to_string()),
    }
}

#[command]
pub async fn lsp_references(
    state: LspManagerState<'_>,
    params: LspReferencesParams,
) -> Result<Option<Vec<Location>>, String> {
    let uri = Url::parse(&params.uri).map_err(|e| e.to_string())?;
    let language = get_language_from_extension(
        std::path::Path::new(uri.as_str())
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or(""),
    )
    .unwrap_or_else(|| "plaintext".to_string());

    let client = state.inner().get_or_create_client(&language).await;

    match client {
        Some(client) => {
            let client = client.read().await;
            let params = ReferenceParams {
                text_document_position: TextDocumentPositionParams {
                    text_document: TextDocumentIdentifier { uri },
                    position: params.position,
                },
                context: ReferenceContext {
                    include_declaration: params.include_declaration,
                },
                work_done_progress_params: Default::default(),
                partial_result_params: Default::default(),
            };
            client.references(params).await.map_err(|e| e.to_string())
        }
        None => Err("LSP client not available".to_string()),
    }
}

#[command]
pub async fn lsp_rename(
    state: LspManagerState<'_>,
    params: LspRenameParams,
) -> Result<Option<WorkspaceEdit>, String> {
    let uri = Url::parse(&params.uri).map_err(|e| e.to_string())?;
    let language = get_language_from_extension(
        std::path::Path::new(uri.as_str())
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or(""),
    )
    .unwrap_or_else(|| "plaintext".to_string());

    let client = state.inner().get_or_create_client(&language).await;

    match client {
        Some(client) => {
            let client = client.read().await;
            let params = RenameParams {
                text_document_position: TextDocumentPositionParams {
                    text_document: TextDocumentIdentifier { uri },
                    position: params.position,
                },
                new_name: params.new_name,
                work_done_progress_params: Default::default(),
            };
            client.rename(params).await.map_err(|e| e.to_string())
        }
        None => Err("LSP client not available".to_string()),
    }
}

#[command]
pub async fn lsp_formatting(
    state: LspManagerState<'_>,
    params: LspFormattingParams,
) -> Result<Option<Vec<TextEdit>>, String> {
    let uri = Url::parse(&params.uri).map_err(|e| e.to_string())?;
    let language = get_language_from_extension(
        std::path::Path::new(uri.as_str())
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or(""),
    )
    .unwrap_or_else(|| "plaintext".to_string());

    let client = state.inner().get_or_create_client(&language).await;

    match client {
        Some(client) => {
            let client = client.read().await;
            let params = DocumentFormattingParams {
                text_document: TextDocumentIdentifier { uri },
                options: params.options,
                work_done_progress_params: Default::default(),
            };
            client.formatting(params).await.map_err(|e| e.to_string())
        }
        None => Err("LSP client not available".to_string()),
    }
}

#[command]
pub async fn lsp_code_action(
    state: LspManagerState<'_>,
    params: LspCodeActionParams,
) -> Result<Option<CodeActionResponse>, String> {
    let uri = Url::parse(&params.uri).map_err(|e| e.to_string())?;
    let language = get_language_from_extension(
        std::path::Path::new(uri.as_str())
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or(""),
    )
    .unwrap_or_else(|| "plaintext".to_string());

    let client = state.inner().get_or_create_client(&language).await;

    match client {
        Some(client) => {
            let client = client.read().await;
            let params = CodeActionParams {
                text_document: TextDocumentIdentifier { uri },
                range: params.range,
                context: params.context,
                work_done_progress_params: Default::default(),
                partial_result_params: Default::default(),
            };
            client.code_action(params).await.map_err(|e| e.to_string())
        }
        None => Err("LSP client not available".to_string()),
    }
}

#[command]
pub async fn lsp_get_diagnostics(
    state: LspManagerState<'_>,
    uri: Option<String>,
) -> Result<Vec<Diagnostic>, String> {
    let manager = state.inner();

    match uri {
        Some(uri_str) => Ok(manager.get_diagnostics(&uri_str).await),
        None => {
            let all = manager.all_diagnostics().await;
            let mut all_diags = Vec::new();
            for diags in all.values() {
                all_diags.extend(diags.clone());
            }
            Ok(all_diags)
        }
    }
}

#[command]
pub async fn lsp_shutdown(state: LspManagerState<'_>, language: String) -> Result<(), String> {
    state.inner().shutdown_language(&language).await
}

#[command]
pub async fn lsp_shutdown_all(state: LspManagerState<'_>) -> Result<(), String> {
    let manager = state.inner();
    manager.shutdown_all().await;
    Ok(())
}

#[command]
pub async fn lsp_get_supported_languages(
    state: LspManagerState<'_>,
) -> Result<Vec<String>, String> {
    Ok(state.inner().supported_languages())
}

#[command]
pub async fn lsp_check_server_installed(
    state: LspManagerState<'_>,
    language: String,
) -> Result<bool, String> {
    let manager = state.inner();
    Ok(manager.is_server_available(&language))
}

#[command]
pub async fn lsp_get_language_from_extension(extension: String) -> Result<Option<String>, String> {
    Ok(get_language_from_extension(&extension))
}

#[command]
pub async fn lsp_get_supported_languages_list(
    state: LspManagerState<'_>,
) -> Result<Vec<String>, String> {
    Ok(state.inner().supported_languages())
}

#[command]
pub async fn lsp_get_server_config(
    state: LspManagerState<'_>,
    language: String,
) -> Result<Option<LanguageServerConfig>, String> {
    Ok(state.inner().get_server_config(&language).cloned())
}

#[command]
pub async fn lsp_completion(
    state: LspManagerState<'_>,
    params: LspCompletionParams,
) -> Result<Option<CompletionResponse>, String> {
    let uri = Url::parse(&params.uri).map_err(|e| e.to_string())?;
    let language = get_language_from_extension(
        std::path::Path::new(uri.as_str())
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or(""),
    )
    .unwrap_or_else(|| "plaintext".to_string());

    let client = state.inner().get_or_create_client(&language).await;

    match client {
        Some(client) => {
            let client = client.read().await;
            let params = CompletionParams {
                text_document_position: TextDocumentPositionParams {
                    text_document: TextDocumentIdentifier { uri },
                    position: params.position,
                },
                context: None, // Skip context for now due to enum conversion issues
                work_done_progress_params: Default::default(),
                partial_result_params: Default::default(),
            };
            client.completion(params).await.map_err(|e| e.to_string())
        }
        None => Err("LSP client not available".to_string()),
    }
}

#[command]
pub async fn lsp_signature_help(
    state: LspManagerState<'_>,
    params: LspSignatureHelpParams,
) -> Result<Option<SignatureHelp>, String> {
    let uri = Url::parse(&params.uri).map_err(|e| e.to_string())?;
    let language = get_language_from_extension(
        std::path::Path::new(uri.as_str())
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or(""),
    )
    .unwrap_or_else(|| "plaintext".to_string());

    let client = state.inner().get_or_create_client(&language).await;

    match client {
        Some(client) => {
            let client = client.read().await;
            let params = SignatureHelpParams {
                text_document_position_params: TextDocumentPositionParams {
                    text_document: TextDocumentIdentifier { uri },
                    position: params.position,
                },
                context: None, // Skip context for now due to enum conversion issues
                work_done_progress_params: Default::default(),
            };
            client
                .signature_help(params)
                .await
                .map_err(|e| e.to_string())
        }
        None => Err("LSP client not available".to_string()),
    }
}

#[command]
pub async fn lsp_document_symbol(
    state: LspManagerState<'_>,
    params: LspDocumentSymbolParams,
) -> Result<Option<DocumentSymbolResponse>, String> {
    let uri = Url::parse(&params.uri).map_err(|e| e.to_string())?;
    let language = get_language_from_extension(
        std::path::Path::new(uri.as_str())
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or(""),
    )
    .unwrap_or_else(|| "plaintext".to_string());

    let client = state.inner().get_or_create_client(&language).await;

    match client {
        Some(client) => {
            let client = client.read().await;
            let params = DocumentSymbolParams {
                text_document: TextDocumentIdentifier { uri },
                work_done_progress_params: Default::default(),
                partial_result_params: Default::default(),
            };
            client
                .document_symbols(params)
                .await
                .map_err(|e| e.to_string())
        }
        None => Err("LSP client not available".to_string()),
    }
}

#[command]
pub async fn lsp_get_all_diagnostics(
    state: LspManagerState<'_>,
) -> Result<std::collections::HashMap<String, Vec<Diagnostic>>, String> {
    let manager = state.inner();
    let all = manager.all_diagnostics().await;
    let mut result = std::collections::HashMap::new();
    for (uri, diags) in all {
        result.insert(uri.to_string(), diags);
    }
    Ok(result)
}
