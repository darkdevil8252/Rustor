use crate::lsp::servers::LanguageServerConfig;
use anyhow::Result;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, Command};
use tokio::sync::mpsc;
use tokio::sync::RwLock;
use tower_lsp::lsp_types::*;

pub struct LspClient {
    config: LanguageServerConfig,
    process: Option<Child>,
    request_id: Arc<tokio::sync::Mutex<i64>>,
    pending_requests: Arc<tokio::sync::RwLock<HashMap<i64, tokio::sync::oneshot::Sender<Value>>>>,
    diagnostics: Arc<RwLock<HashMap<Url, Vec<Diagnostic>>>>,
    initialized: Arc<tokio::sync::RwLock<bool>>,
    stdout_tx: Option<mpsc::UnboundedSender<String>>,
}

impl LspClient {
    pub fn new(config: LanguageServerConfig) -> Self {
        Self {
            config,
            process: None,
            request_id: Arc::new(tokio::sync::Mutex::new(0)),
            pending_requests: Arc::new(tokio::sync::RwLock::new(HashMap::new())),
            diagnostics: Arc::new(RwLock::new(HashMap::new())),
            initialized: Arc::new(tokio::sync::RwLock::new(false)),
            stdout_tx: None,
        }
    }

    pub async fn start(&mut self, workspace_root: &str) -> Result<()> {
        // Build command
        let mut cmd = Command::new(&self.config.command);
        cmd.args(&self.config.args);
        cmd.current_dir(workspace_root);
        cmd.stdin(std::process::Stdio::piped());
        cmd.stdout(std::process::Stdio::piped());
        cmd.stderr(std::process::Stdio::piped());

        let mut child = cmd.spawn()?;
        let stdin = child.stdin.take().expect("Failed to get stdin");
        let stdout = child.stdout.take().expect("Failed to get stdout");
        let stderr = child.stderr.take().expect("Failed to get stderr");

        // Store process
        self.process = Some(child);

        // Create channels for communication
        let (stdin_tx, mut stdin_rx) = mpsc::unbounded_channel::<String>();
        let (stdout_tx, stdout_rx) = mpsc::unbounded_channel::<String>();
        self.stdout_tx = Some(stdout_tx.clone());

        // Initialize flags
        let initialized = self.initialized.clone();
        let pending_requests = self.pending_requests.clone();
        let diagnostics = self.diagnostics.clone();

        // Spawn stdin writer
        let mut stdin_writer = stdin;
        tokio::spawn(async move {
            while let Some(message) = stdin_rx.recv().await {
                if let Err(e) = stdin_writer.write_all(message.as_bytes()).await {
                    tracing::error!("Failed to write to LSP stdin: {}", e);
                    break;
                }
            }
        });

        // Spawn stdout reader (lossy UTF-8 so non-UTF-8 bytes never break the LSP stream)
        let mut stdout_reader = BufReader::new(stdout);
        let pending_requests_clone = pending_requests.clone();
        let diagnostics_clone = diagnostics.clone();
        tokio::spawn(async move {
            let mut raw_line = Vec::new();
            loop {
                raw_line.clear();
                match stdout_reader.read_until(b'\n', &mut raw_line).await {
                    Ok(0) | Err(_) => break,
                    Ok(_) => {}
                }
                let line_cow = String::from_utf8_lossy(&raw_line);
                let line = line_cow.trim_end_matches(&['\r', '\n'][..]);
                if line.is_empty() {
                    continue;
                }

                // Parse JSON-RPC message
                if let Ok(value) = serde_json::from_str::<Value>(line) {
                    if let Some(id) = value.get("id") {
                        // Response to a request
                        if let Some(id_num) = id.as_i64() {
                            let mut pending = pending_requests_clone.write().await;
                            if let Some(tx) = pending.remove(&id_num) {
                                let _ = tx.send(value);
                            }
                        }
                    } else if value.get("method").is_some() {
                        // Notification or request from server
                        if let Some(method) = value.get("method").and_then(|v| v.as_str()) {
                            match method {
                                "textDocument/publishDiagnostics" => {
                                    if let Some(params) = value.get("params") {
                                        if let Some(uri_str) =
                                            params.get("uri").and_then(|v| v.as_str())
                                        {
                                            if let Ok(uri) = uri_str.parse::<Url>() {
                                                if let Some(diags) = params.get("diagnostics") {
                                                    if let Ok(diagnostics_vec) =
                                                        serde_json::from_value::<Vec<Diagnostic>>(
                                                            diags.clone(),
                                                        )
                                                    {
                                                        let mut diag_map =
                                                            diagnostics_clone.write().await;
                                                        diag_map.insert(uri, diagnostics_vec);
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                                "window/showMessage" => {
                                    if let Some(params) = value.get("params") {
                                        if let Some(message) =
                                            params.get("message").and_then(|v| v.as_str())
                                        {
                                            tracing::info!("LSP message: {}", message);
                                        }
                                    }
                                }
                                "window/logMessage" => {
                                    if let Some(params) = value.get("params") {
                                        if let Some(message) =
                                            params.get("message").and_then(|v| v.as_str())
                                        {
                                            tracing::debug!("LSP log: {}", message);
                                        }
                                    }
                                }
                                _ => {
                                    tracing::debug!("Unhandled LSP notification: {}", method);
                                }
                            }
                        }
                    }
                }
            }
        });

        // Spawn stderr reader for logging (lossy UTF-8 so non-UTF-8 stderr never errors)
        let mut stderr_reader = BufReader::new(stderr);
        tokio::spawn(async move {
            let mut raw_line = Vec::new();
            loop {
                raw_line.clear();
                match stderr_reader.read_until(b'\n', &mut raw_line).await {
                    Ok(0) | Err(_) => break,
                    Ok(_) => {
                        let line = String::from_utf8_lossy(&raw_line);
                        tracing::debug!("LSP stderr: {}", line.trim_end());
                    }
                }
            }
        });

        // Send initialize request
        let init_params = json!({
            "processId": std::process::id(),
            "rootUri": Url::from_file_path(workspace_root).ok(),
            "capabilities": {
                "textDocument": {
                    "synchronization": {
                        "dynamicRegistration": true,
                        "willSave": true,
                        "willSaveWaitUntil": true,
                        "didSave": true
                    },
                    "completion": {
                        "dynamicRegistration": true,
                        "completionItem": {
                            "snippetSupport": true,
                            "commitCharactersSupport": true,
                            "documentationFormat": ["markdown", "plaintext"],
                            "deprecatedSupport": true,
                            "preselectSupport": true,
                            "tagSupport": { "valueSet": [1] },
                            "insertReplaceSupport": true,
                            "resolveSupport": { "properties": ["documentation", "detail", "additionalTextEdits"] },
                            "insertTextModeSupport": { "valueSet": [1, 2] }
                        },
                        "completionItemKind": { "valueSet": (1..=25).collect::<Vec<_>>() },
                        "contextSupport": true
                    },
                    "hover": {
                        "dynamicRegistration": true,
                        "contentFormat": ["markdown", "plaintext"]
                    },
                    "signatureHelp": {
                        "dynamicRegistration": true,
                        "signatureInformation": {
                            "documentationFormat": ["markdown", "plaintext"]
                        }
                    },
                    "definition": {
                        "dynamicRegistration": true,
                        "linkSupport": true
                    },
                    "references": { "dynamicRegistration": true },
                    "documentHighlight": { "dynamicRegistration": true },
                    "documentSymbol": {
                        "dynamicRegistration": true,
                        "symbolKind": { "valueSet": (1..=26).collect::<Vec<_>>() },
                        "hierarchicalDocumentSymbolSupport": true,
                        "tagSupport": { "valueSet": [1] }
                    },
                    "formatting": { "dynamicRegistration": true },
                    "rangeFormatting": { "dynamicRegistration": true },
                    "onTypeFormatting": { "dynamicRegistration": true },
                    "rename": { "dynamicRegistration": true, "prepareSupport": true },
                    "publishDiagnostics": {
                        "relatedInformation": true,
                        "tagSupport": { "valueSet": [1, 2] },
                        "versionSupport": true
                    },
                    "foldingRange": {
                        "dynamicRegistration": true,
                        "rangeLimit": 5000,
                        "lineFoldingOnly": true
                    },
                    "selectionRange": { "dynamicRegistration": true }
                },
                "workspace": {
                    "applyEdit": { "dynamicRegistration": true },
                    "workspaceEdit": {
                        "documentChanges": true,
                        "resourceOperations": ["create", "rename", "delete"],
                        "failureHandling": "abort"
                    },
                    "didChangeConfiguration": { "dynamicRegistration": true },
                    "didChangeWatchedFiles": { "dynamicRegistration": true },
                    "symbol": {
                        "dynamicRegistration": true,
                        "symbolKind": { "valueSet": (1..=26).collect::<Vec<_>>() }
                    },
                    "executeCommand": { "dynamicRegistration": true },
                    "workspaceFolders": true,
                    "configuration": true
                }
            },
            "initializationOptions": null,
            "trace": "off",
            "workspaceFolders": [{
                "uri": Url::from_file_path(workspace_root).ok().unwrap(),
                "name": std::path::Path::new(workspace_root).file_name().and_then(|n| n.to_str()).unwrap_or("workspace").to_string()
            }],
            "clientInfo": {
                "name": "Rustor",
                "version": "0.1.0"
            }
        });

        let response = self.send_request("initialize", Some(init_params)).await?;

        if response.get("result").is_some() {
            tracing::info!("LSP initialized successfully");
            *initialized.write().await = true;
        } else if let Some(error) = response.get("error") {
            tracing::error!("LSP initialization failed: {:?}", error);
            return Err(anyhow::anyhow!("LSP initialization failed: {:?}", error));
        }

        // Send initialized notification
        self.send_notification("initialized", json!({})).await?;

        Ok(())
    }

    async fn next_request_id(&self) -> i64 {
        let mut id = self.request_id.lock().await;
        *id += 1;
        *id
    }

    async fn send_request(&self, method: &str, params: Option<Value>) -> Result<Value> {
        let id = self.next_request_id().await;
        let request = json!({
            "jsonrpc": "2.0",
            "id": id,
            "method": method,
            "params": params.unwrap_or(json!({}))
        });

        let (tx, rx) = tokio::sync::oneshot::channel();
        self.pending_requests.write().await.insert(id, tx);

        let message = serde_json::to_string(&request)? + "\n";
        if let Some(tx) = &self.stdout_tx {
            let _ = tx.send(message);
        }

        // Wait for response with timeout
        match tokio::time::timeout(std::time::Duration::from_secs(30), rx).await {
            Ok(Ok(response)) => Ok(response),
            Ok(Err(_)) => Err(anyhow::anyhow!("Request channel closed")),
            Err(_) => Err(anyhow::anyhow!("Request timeout")),
        }
    }

    async fn send_notification(&self, method: &str, params: Value) -> Result<()> {
        let notification = json!({
            "jsonrpc": "2.0",
            "method": method,
            "params": params
        });

        let message = serde_json::to_string(&notification)? + "\n";
        if let Some(tx) = &self.stdout_tx {
            let _ = tx.send(message);
        }
        Ok(())
    }

    pub async fn did_open(&self, params: DidOpenTextDocumentParams) -> Result<()> {
        self.send_notification("textDocument/didOpen", serde_json::to_value(params)?)
            .await
    }

    pub async fn did_change(&self, params: DidChangeTextDocumentParams) -> Result<()> {
        self.send_notification("textDocument/didChange", serde_json::to_value(params)?)
            .await
    }

    pub async fn did_close(&self, params: DidCloseTextDocumentParams) -> Result<()> {
        self.send_notification("textDocument/didClose", serde_json::to_value(params)?)
            .await
    }

    pub async fn did_save(&self, params: DidSaveTextDocumentParams) -> Result<()> {
        self.send_notification("textDocument/didSave", serde_json::to_value(params)?)
            .await
    }

    pub async fn hover(&self, params: HoverParams) -> Result<Option<Hover>> {
        let response = self
            .send_request("textDocument/hover", Some(serde_json::to_value(params)?))
            .await?;
        Ok(response
            .get("result")
            .and_then(|v| serde_json::from_value(v.clone()).ok()))
    }

    pub async fn definition(
        &self,
        params: TextDocumentPositionParams,
    ) -> Result<Option<GotoDefinitionResponse>> {
        let response = self
            .send_request(
                "textDocument/definition",
                Some(serde_json::to_value(params)?),
            )
            .await?;
        Ok(response
            .get("result")
            .and_then(|v| serde_json::from_value(v.clone()).ok()))
    }

    pub async fn references(&self, params: ReferenceParams) -> Result<Option<Vec<Location>>> {
        let response = self
            .send_request(
                "textDocument/references",
                Some(serde_json::to_value(params)?),
            )
            .await?;
        Ok(response
            .get("result")
            .and_then(|v| serde_json::from_value(v.clone()).ok()))
    }

    pub async fn rename(&self, params: RenameParams) -> Result<Option<WorkspaceEdit>> {
        let response = self
            .send_request("textDocument/rename", Some(serde_json::to_value(params)?))
            .await?;
        Ok(response
            .get("result")
            .and_then(|v| serde_json::from_value(v.clone()).ok()))
    }

    pub async fn formatting(
        &self,
        params: DocumentFormattingParams,
    ) -> Result<Option<Vec<TextEdit>>> {
        let response = self
            .send_request(
                "textDocument/formatting",
                Some(serde_json::to_value(params)?),
            )
            .await?;
        Ok(response
            .get("result")
            .and_then(|v| serde_json::from_value(v.clone()).ok()))
    }

    pub async fn code_action(
        &self,
        params: CodeActionParams,
    ) -> Result<Option<CodeActionResponse>> {
        let response = self
            .send_request(
                "textDocument/codeAction",
                Some(serde_json::to_value(params)?),
            )
            .await?;
        Ok(response
            .get("result")
            .and_then(|v| serde_json::from_value(v.clone()).ok()))
    }

    pub async fn document_symbols(
        &self,
        params: DocumentSymbolParams,
    ) -> Result<Option<DocumentSymbolResponse>> {
        let response = self
            .send_request(
                "textDocument/documentSymbol",
                Some(serde_json::to_value(params)?),
            )
            .await?;
        Ok(response
            .get("result")
            .and_then(|v| serde_json::from_value(v.clone()).ok()))
    }

    pub async fn completion(&self, params: CompletionParams) -> Result<Option<CompletionResponse>> {
        let response = self
            .send_request(
                "textDocument/completion",
                Some(serde_json::to_value(params)?),
            )
            .await?;
        Ok(response
            .get("result")
            .and_then(|v| serde_json::from_value(v.clone()).ok()))
    }

    pub async fn signature_help(
        &self,
        params: SignatureHelpParams,
    ) -> Result<Option<SignatureHelp>> {
        let response = self
            .send_request(
                "textDocument/signatureHelp",
                Some(serde_json::to_value(params)?),
            )
            .await?;
        Ok(response
            .get("result")
            .and_then(|v| serde_json::from_value(v.clone()).ok()))
    }

    pub async fn shutdown(&mut self) -> Result<()> {
        let _ = self.send_request("shutdown", Some(json!({}))).await;
        let _ = self.send_notification("exit", json!({})).await;

        if let Some(mut process) = self.process.take() {
            let _ = process.kill().await;
        }
        Ok(())
    }

    pub fn get_diagnostics(&self, uri: &Url) -> Vec<Diagnostic> {
        let diagnostics = self.diagnostics.blocking_read();
        diagnostics.get(uri).cloned().unwrap_or_default()
    }

    pub fn all_diagnostics(&self) -> HashMap<Url, Vec<Diagnostic>> {
        self.diagnostics.blocking_read().clone()
    }

    pub fn is_initialized(&self) -> bool {
        self.initialized.blocking_read().clone()
    }
}
