use futures::StreamExt;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{command, AppHandle, Emitter, State};

#[derive(Default)]
pub struct AiCancelState {
    flags: Mutex<HashMap<String, Arc<AtomicBool>>>,
}

impl AiCancelState {
    fn register(&self, request_id: &str) -> Arc<AtomicBool> {
        let flag = Arc::new(AtomicBool::new(false));
        if let Ok(mut map) = self.flags.lock() {
            map.insert(request_id.to_string(), flag.clone());
        }
        flag
    }

    fn cancel(&self, request_id: &str) {
        if let Ok(map) = self.flags.lock() {
            if let Some(flag) = map.get(request_id) {
                flag.store(true, Ordering::SeqCst);
            }
        }
    }

    fn remove(&self, request_id: &str) {
        if let Ok(mut map) = self.flags.lock() {
            map.remove(request_id);
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum AiAgentEvent {
    #[serde(rename_all = "camelCase")]
    Thinking { request_id: String, text: String },
    #[serde(rename_all = "camelCase")]
    Delta { request_id: String, text: String },
    #[serde(rename_all = "camelCase")]
    Done {
        request_id: String,
        content: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        reasoning: Option<String>,
        model: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        usage: Option<AiUsage>,
    },
    #[serde(rename_all = "camelCase")]
    Error { request_id: String, message: String },
    #[serde(rename_all = "camelCase")]
    Cancelled { request_id: String },
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AiModelInfo {
    pub id: String,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub owned_by: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiImageAttachment {
    pub mime_type: String,
    pub base64: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiChatMessage {
    pub role: String,
    pub content: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub images: Option<Vec<AiImageAttachment>>,
}

fn format_openai_messages(messages: &[AiChatMessage]) -> Vec<Value> {
    messages
        .iter()
        .map(|msg| {
            let has_images = msg
                .images
                .as_ref()
                .map(|imgs| !imgs.is_empty())
                .unwrap_or(false);
            if has_images && msg.role == "user" {
                let mut parts = vec![json!({ "type": "text", "text": msg.content })];
                if let Some(imgs) = &msg.images {
                    for img in imgs {
                        let url = format!("data:{};base64,{}", img.mime_type, img.base64);
                        parts.push(json!({
                            "type": "image_url",
                            "image_url": { "url": url }
                        }));
                    }
                }
                json!({ "role": msg.role, "content": parts })
            } else {
                json!({ "role": msg.role, "content": msg.content })
            }
        })
        .collect()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiUsage {
    pub prompt_tokens: Option<u64>,
    pub completion_tokens: Option<u64>,
    pub total_tokens: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiChatResponse {
    pub content: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reasoning: Option<String>,
    pub model: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub usage: Option<AiUsage>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiCommandResult {
    pub stdout: String,
    pub stderr: String,
    pub exit_code: Option<i32>,
    pub timed_out: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct EccItem {
    pub id: String,
    pub name: String,
    pub description: String,
    pub kind: String, // "skill" | "agent" | "rule"
    #[serde(skip_serializing_if = "Option::is_none")]
    pub category: Option<String>,
    pub path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EccCatalog {
    pub root_path: Option<String>,
    pub skills: Vec<EccItem>,
    pub agents: Vec<EccItem>,
    pub rules: Vec<EccItem>,
}

/// Extract `name` and `description` from simple YAML frontmatter (`--- ... ---`).
pub fn parse_markdown_frontmatter(raw: &str, fallback_name: &str) -> (String, String) {
    let mut name = fallback_name.to_string();
    let mut description = String::new();
    let trimmed = raw.trim_start_matches('\u{feff}');
    if let Some(rest) = trimmed.strip_prefix("---") {
        if let Some(end_idx) = rest.find("\n---") {
            let fm = &rest[..end_idx];
            for line in fm.lines() {
                let l = line.trim();
                if let Some(val) = l.strip_prefix("name:") {
                    let v = val.trim().trim_matches('"').trim_matches('\'');
                    if !v.is_empty() {
                        name = v.to_string();
                    }
                } else if let Some(val) = l.strip_prefix("description:") {
                    let v = val.trim().trim_matches('"').trim_matches('\'');
                    if !v.is_empty() {
                        description = v.to_string();
                    }
                }
            }
        }
    }
    if description.is_empty() {
        for line in trimmed.lines() {
            let l = line.trim();
            if l.is_empty()
                || l == "---"
                || l.starts_with('#')
                || l.starts_with("name:")
                || l.starts_with("description:")
                || l.starts_with("metadata:")
                || l.starts_with("tools:")
                || l.starts_with("model:")
                || l.starts_with("origin:")
            {
                continue;
            }
            description = l.chars().take(180).collect();
            break;
        }
    }
    (name, description)
}

fn find_ecc_root(workspace_root: Option<&str>) -> Option<std::path::PathBuf> {
    let mut candidates = Vec::new();
    if let Some(ws) = workspace_root {
        let p = std::path::PathBuf::from(ws);
        candidates.push(p.join("ECC"));
        if let Some(parent) = p.parent() {
            candidates.push(parent.join("ECC"));
        }
    }
    if let Ok(cwd) = std::env::current_dir() {
        candidates.push(cwd.join("ECC"));
        if let Some(parent) = cwd.parent() {
            candidates.push(parent.join("ECC"));
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        let mut dir = exe.parent().map(|p| p.to_path_buf());
        for _ in 0..5 {
            if let Some(d) = dir {
                candidates.push(d.join("ECC"));
                dir = d.parent().map(|p| p.to_path_buf());
            } else {
                break;
            }
        }
    }
    candidates
        .into_iter()
        .find(|p| p.join("skills").is_dir() || p.join("agents").is_dir())
}

#[command]
pub async fn ecc_list_catalog(workspace_root: Option<String>) -> Result<EccCatalog, String> {
    let Some(root) = find_ecc_root(workspace_root.as_deref()) else {
        return Ok(EccCatalog {
            root_path: None,
            skills: Vec::new(),
            agents: Vec::new(),
            rules: Vec::new(),
        });
    };

    let root_clone = root.clone();
    tokio::task::spawn_blocking(move || {
        let mut skills = Vec::new();
        let mut agents = Vec::new();
        let mut rules = Vec::new();

        // 1. Skills: ECC/skills/<name>/SKILL.md
        let skills_dir = root_clone.join("skills");
        if let Ok(entries) = std::fs::read_dir(&skills_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if !path.is_dir() {
                    continue;
                }
                let skill_file = path.join("SKILL.md");
                if !skill_file.is_file() {
                    continue;
                }
                let folder_name = entry.file_name().to_string_lossy().to_string();
                let raw = std::fs::read_to_string(&skill_file).unwrap_or_default();
                let (name, description) = parse_markdown_frontmatter(&raw, &folder_name);
                skills.push(EccItem {
                    id: format!("skill:{folder_name}"),
                    name,
                    description,
                    kind: "skill".to_string(),
                    category: None,
                    path: skill_file.to_string_lossy().to_string(),
                });
            }
        }
        skills.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));

        // 2. Agents: ECC/agents/*.md
        let agents_dir = root_clone.join("agents");
        if let Ok(entries) = std::fs::read_dir(&agents_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if !path.is_file() || path.extension().and_then(|s| s.to_str()) != Some("md") {
                    continue;
                }
                let stem = path
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or("agent")
                    .to_string();
                let raw = std::fs::read_to_string(&path).unwrap_or_default();
                let (name, description) = parse_markdown_frontmatter(&raw, &stem);
                agents.push(EccItem {
                    id: format!("agent:{stem}"),
                    name,
                    description,
                    kind: "agent".to_string(),
                    category: None,
                    path: path.to_string_lossy().to_string(),
                });
            }
        }
        agents.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));

        // 3. Rules: ECC/rules/<category>/*.md
        let rules_dir = root_clone.join("rules");
        if let Ok(categories) = std::fs::read_dir(&rules_dir) {
            for cat in categories.flatten() {
                let cat_path = cat.path();
                if !cat_path.is_dir() {
                    continue;
                }
                let category = cat.file_name().to_string_lossy().to_string();
                if let Ok(files) = std::fs::read_dir(&cat_path) {
                    for file in files.flatten() {
                        let fpath = file.path();
                        if !fpath.is_file()
                            || fpath.extension().and_then(|s| s.to_str()) != Some("md")
                        {
                            continue;
                        }
                        let stem = fpath
                            .file_stem()
                            .and_then(|s| s.to_str())
                            .unwrap_or("rule")
                            .to_string();
                        let raw = std::fs::read_to_string(&fpath).unwrap_or_default();
                        let (name, description) =
                            parse_markdown_frontmatter(&raw, &format!("{category}/{stem}"));
                        rules.push(EccItem {
                            id: format!("rule:{category}/{stem}"),
                            name: if name == format!("{category}/{stem}") {
                                name
                            } else {
                                format!("{category}/{name}")
                            },
                            description,
                            kind: "rule".to_string(),
                            category: Some(category.clone()),
                            path: fpath.to_string_lossy().to_string(),
                        });
                    }
                }
            }
        }
        rules.sort_by(|a, b| a.id.to_lowercase().cmp(&b.id.to_lowercase()));

        Ok(EccCatalog {
            root_path: Some(root_clone.to_string_lossy().to_string()),
            skills,
            agents,
            rules,
        })
    })
    .await
    .map_err(|e| format!("Failed to scan ECC catalog: {e}"))?
}

#[command]
pub async fn ecc_read_item(path: String) -> Result<String, String> {
    let target = std::path::PathBuf::from(&path);
    let canonical = std::fs::canonicalize(&target)
        .map_err(|_| "Invalid ECC markdown file path.".to_string())?;
    if !canonical.is_file() || canonical.extension().and_then(|s| s.to_str()) != Some("md") {
        return Err("Invalid ECC markdown file path.".to_string());
    }
    let normalized = canonical
        .to_string_lossy()
        .replace('\\', "/")
        .to_lowercase();
    if !normalized.contains("/ecc/") {
        return Err("Refused to read file outside ECC directory.".to_string());
    }
    let content = tokio::fs::read_to_string(&canonical)
        .await
        .map_err(|e| format!("Failed to read ECC item: {e}"))?;
    let max_chars = 16000;
    if content.chars().count() > max_chars {
        Ok(content.chars().take(max_chars).collect::<String>() + "\n\n...(truncated)")
    } else {
        Ok(content)
    }
}

/// Split inline `<think>...</think>` tags from content so reasoning models render cleanly.
pub fn split_think_tags(raw: &str) -> (String, Option<String>) {
    let mut content = raw.to_string();
    let mut thoughts = Vec::new();

    while let Some(start) = content.find("<think>") {
        let after_start = start + "<think>".len();
        if let Some(rel_end) = content[after_start..].find("</think>") {
            let end = after_start + rel_end;
            let thought = content[after_start..end].trim();
            if !thought.is_empty() {
                thoughts.push(thought.to_string());
            }
            content.replace_range(start..(end + "</think>".len()), "");
        } else {
            break;
        }
    }

    let reasoning = if thoughts.is_empty() {
        None
    } else {
        Some(thoughts.join("\n\n"))
    };
    (content.trim().to_string(), reasoning)
}

fn default_base_url(provider: &str) -> &'static str {
    match provider {
        "openai" => "https://api.openai.com/v1",
        "anthropic" => "https://api.anthropic.com/v1",
        "gemini" => "https://generativelanguage.googleapis.com/v1beta",
        "openrouter" => "https://openrouter.ai/api/v1",
        "groq" => "https://api.groq.com/openai/v1",
        "mistral" => "https://api.mistral.ai/v1",
        "nvidia" => "https://integrate.api.nvidia.com/v1",
        "ollama" => "http://localhost:11434/v1",
        _ => "https://api.openai.com/v1",
    }
}

pub fn resolve_base_url(provider: &str, custom_base_url: Option<&str>) -> String {
    let raw = custom_base_url
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| default_base_url(provider));
    raw.trim_end_matches('/').to_string()
}

fn build_http_client() -> Result<Client, String> {
    Client::builder()
        .http1_only()
        .timeout(Duration::from_secs(180))
        .connect_timeout(Duration::from_secs(20))
        .tcp_keepalive(Duration::from_secs(30))
        .user_agent("Rustor/0.1.0")
        .build()
        .map_err(|e| format!("Failed to initialize HTTP client: {e}"))
}

fn format_reqwest_error(err: &reqwest::Error) -> String {
    use std::error::Error;
    let mut parts = vec![err.to_string()];
    let mut source = err.source();
    while let Some(s) = source {
        let msg = s.to_string();
        if !parts.iter().any(|p| p == &msg) {
            parts.push(msg);
        }
        source = s.source();
    }
    let detail = parts.join(" -> ");
    if err.is_timeout() {
        format!("Request timed out (model took too long to respond): {detail}")
    } else if err.is_connect() {
        format!("Could not connect to server (check internet/firewall/DNS): {detail}")
    } else {
        detail
    }
}

fn extract_api_error(status: reqwest::StatusCode, body: &str) -> String {
    if let Ok(json) = serde_json::from_str::<Value>(body) {
        if let Some(msg) = json
            .pointer("/error/message")
            .and_then(Value::as_str)
            .or_else(|| json.get("detail").and_then(Value::as_str))
            .or_else(|| json.get("message").and_then(Value::as_str))
            .or_else(|| json.get("error").and_then(Value::as_str))
        {
            if msg.contains("DEGRADED function cannot be invoked") {
                return format!(
                    "This model is currently degraded/offline on the provider's servers (HTTP {}). Please select a different model from the dropdown.",
                    status.as_u16()
                );
            }
            return format!("HTTP {}: {}", status.as_u16(), msg);
        }
    }
    let snippet: String = body.trim().chars().take(240).collect();
    if snippet.contains("DEGRADED function cannot be invoked") {
        return format!(
            "This model is currently degraded/offline on the provider's servers (HTTP {}). Please select a different model from the dropdown.",
            status.as_u16()
        );
    }
    if snippet.is_empty() {
        format!(
            "HTTP {} ({})",
            status.as_u16(),
            status.canonical_reason().unwrap_or("Request failed")
        )
    } else {
        format!("HTTP {}: {}", status.as_u16(), snippet)
    }
}

pub fn parse_openai_models(json: &Value) -> Vec<AiModelInfo> {
    let mut models = Vec::new();
    let list = json
        .get("data")
        .and_then(Value::as_array)
        .or_else(|| json.get("models").and_then(Value::as_array));

    if let Some(items) = list {
        for item in items {
            let Some(id) = item.get("id").and_then(Value::as_str) else {
                continue;
            };
            let name = item
                .get("name")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .unwrap_or(id)
                .to_string();
            let owned_by = item
                .get("owned_by")
                .and_then(Value::as_str)
                .map(ToOwned::to_owned);
            models.push(AiModelInfo {
                id: id.to_string(),
                name,
                owned_by,
            });
        }
    }

    models.sort_by(|a, b| a.id.to_lowercase().cmp(&b.id.to_lowercase()));
    models.dedup_by(|a, b| a.id == b.id);
    models
}

pub fn parse_gemini_models(json: &Value) -> Vec<AiModelInfo> {
    let mut models = Vec::new();
    if let Some(items) = json.get("models").and_then(Value::as_array) {
        for item in items {
            let supports_chat = item
                .get("supportedGenerationMethods")
                .and_then(Value::as_array)
                .map(|methods| {
                    methods
                        .iter()
                        .any(|m| m.as_str() == Some("generateContent"))
                })
                .unwrap_or(true);
            if !supports_chat {
                continue;
            }

            let Some(raw_name) = item.get("name").and_then(Value::as_str) else {
                continue;
            };
            let id = raw_name
                .strip_prefix("models/")
                .unwrap_or(raw_name)
                .to_string();
            let name = item
                .get("displayName")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .unwrap_or(&id)
                .to_string();
            models.push(AiModelInfo {
                id,
                name,
                owned_by: Some("google".to_string()),
            });
        }
    }

    models.sort_by(|a, b| a.id.to_lowercase().cmp(&b.id.to_lowercase()));
    models.dedup_by(|a, b| a.id == b.id);
    models
}

pub fn parse_anthropic_models(json: &Value) -> Vec<AiModelInfo> {
    let mut models = Vec::new();
    if let Some(items) = json.get("data").and_then(Value::as_array) {
        for item in items {
            let Some(id) = item.get("id").and_then(Value::as_str) else {
                continue;
            };
            let name = item
                .get("display_name")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .unwrap_or(id)
                .to_string();
            models.push(AiModelInfo {
                id: id.to_string(),
                name,
                owned_by: Some("anthropic".to_string()),
            });
        }
    }

    models.sort_by(|a, b| a.id.to_lowercase().cmp(&b.id.to_lowercase()));
    models.dedup_by(|a, b| a.id == b.id);
    models
}

#[command]
pub async fn ai_fetch_models(
    provider: String,
    api_key: String,
    base_url: Option<String>,
) -> Result<Vec<AiModelInfo>, String> {
    let provider_id = provider.trim().to_lowercase();
    let trimmed_key = api_key.trim();

    if trimmed_key.is_empty() && provider_id != "ollama" && provider_id != "custom" {
        return Err("Please enter an API key before fetching models.".to_string());
    }

    let base = resolve_base_url(&provider_id, base_url.as_deref());
    let client = build_http_client()?;

    let response = match provider_id.as_str() {
        "anthropic" => {
            let url = format!("{base}/models");
            client
                .get(&url)
                .header("x-api-key", trimmed_key)
                .header("anthropic-version", "2023-06-01")
                .send()
                .await
                .map_err(|e| format!("Network error connecting to Anthropic: {e}"))?
        }
        "gemini" => {
            let url = format!("{base}/models");
            client
                .get(&url)
                .query(&[("key", trimmed_key), ("pageSize", "100")])
                .send()
                .await
                .map_err(|e| format!("Network error connecting to Gemini API: {e}"))?
        }
        _ => {
            let url = format!("{base}/models");
            let mut req = client.get(&url);
            if !trimmed_key.is_empty() {
                req = req.bearer_auth(trimmed_key);
            }
            if provider_id == "openrouter" {
                req = req.header("X-Title", "Rustor Code Editor");
            }
            req.send()
                .await
                .map_err(|e| format!("Network error fetching models from {url}: {e}"))?
        }
    };

    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|e| format!("Failed to read models response: {e}"))?;

    if !status.is_success() {
        return Err(extract_api_error(status, &body));
    }

    let json: Value = serde_json::from_str(&body)
        .map_err(|e| format!("Invalid JSON response from provider: {e}"))?;

    let models = match provider_id.as_str() {
        "anthropic" => parse_anthropic_models(&json),
        "gemini" => parse_gemini_models(&json),
        _ => parse_openai_models(&json),
    };

    if models.is_empty() {
        return Err(
            "Connected successfully, but the provider returned no available models.".to_string(),
        );
    }

    Ok(models)
}

#[command]
pub async fn ai_send_chat(
    provider: String,
    api_key: String,
    base_url: Option<String>,
    model: String,
    messages: Vec<AiChatMessage>,
    temperature: Option<f32>,
) -> Result<AiChatResponse, String> {
    let provider_id = provider.trim().to_lowercase();
    let trimmed_key = api_key.trim();
    let trimmed_model = model.trim();

    if trimmed_model.is_empty() {
        return Err("Please select a model first.".to_string());
    }
    if trimmed_key.is_empty() && provider_id != "ollama" && provider_id != "custom" {
        return Err("Please enter your API key before sending a message.".to_string());
    }
    if messages.is_empty() {
        return Err("Cannot send an empty conversation.".to_string());
    }

    let base = resolve_base_url(&provider_id, base_url.as_deref());
    let client = build_http_client()?;

    match provider_id.as_str() {
        "anthropic" => {
            let mut system_parts = Vec::new();
            let mut chat_messages = Vec::new();
            for msg in &messages {
                if msg.role == "system" {
                    system_parts.push(msg.content.as_str());
                } else {
                    let role = if msg.role == "assistant" {
                        "assistant"
                    } else {
                        "user"
                    };
                    let has_images = msg
                        .images
                        .as_ref()
                        .map(|imgs| !imgs.is_empty())
                        .unwrap_or(false);
                    if has_images && role == "user" {
                        let mut parts = Vec::new();
                        if let Some(imgs) = &msg.images {
                            for img in imgs {
                                parts.push(json!({
                                    "type": "image",
                                    "source": {
                                        "type": "base64",
                                        "media_type": img.mime_type,
                                        "data": img.base64,
                                    }
                                }));
                            }
                        }
                        parts.push(json!({ "type": "text", "text": msg.content }));
                        chat_messages.push(json!({ "role": role, "content": parts }));
                    } else {
                        chat_messages.push(json!({
                            "role": role,
                            "content": msg.content,
                        }));
                    }
                }
            }

            let mut payload = json!({
                "model": trimmed_model,
                "max_tokens": 4096,
                "messages": chat_messages,
            });
            if !system_parts.is_empty() {
                payload["system"] = json!(system_parts.join("\n\n"));
            }
            if let Some(temp) = temperature {
                payload["temperature"] = json!(temp);
            }

            let url = format!("{base}/messages");
            let response = client
                .post(&url)
                .header("x-api-key", trimmed_key)
                .header("anthropic-version", "2023-06-01")
                .json(&payload)
                .send()
                .await
                .map_err(|e| format!("Network error sending message to Anthropic: {e}"))?;

            let status = response.status();
            let body = response
                .text()
                .await
                .map_err(|e| format!("Failed to read Anthropic response: {e}"))?;

            if !status.is_success() {
                return Err(extract_api_error(status, &body));
            }

            let json: Value = serde_json::from_str(&body)
                .map_err(|e| format!("Invalid JSON response from Anthropic: {e}"))?;

            let content = json
                .get("content")
                .and_then(Value::as_array)
                .map(|parts| {
                    parts
                        .iter()
                        .filter_map(|p| p.get("text").and_then(Value::as_str))
                        .collect::<Vec<_>>()
                        .join("")
                })
                .unwrap_or_default();

            let prompt_tokens = json.pointer("/usage/input_tokens").and_then(Value::as_u64);
            let completion_tokens = json.pointer("/usage/output_tokens").and_then(Value::as_u64);
            let total_tokens = match (prompt_tokens, completion_tokens) {
                (Some(a), Some(b)) => Some(a + b),
                _ => None,
            };

            Ok(AiChatResponse {
                content,
                reasoning: None,
                model: json
                    .get("model")
                    .and_then(Value::as_str)
                    .unwrap_or(trimmed_model)
                    .to_string(),
                usage: Some(AiUsage {
                    prompt_tokens,
                    completion_tokens,
                    total_tokens,
                }),
            })
        }
        "gemini" => {
            let mut system_parts = Vec::new();
            let mut contents = Vec::new();
            for msg in &messages {
                if msg.role == "system" {
                    system_parts.push(msg.content.as_str());
                } else {
                    let role = if msg.role == "assistant" {
                        "model"
                    } else {
                        "user"
                    };
                    let mut parts = vec![json!({ "text": msg.content })];
                    if role == "user" {
                        if let Some(imgs) = &msg.images {
                            for img in imgs {
                                parts.push(json!({
                                    "inlineData": {
                                        "mimeType": img.mime_type,
                                        "data": img.base64,
                                    }
                                }));
                            }
                        }
                    }
                    contents.push(json!({
                        "role": role,
                        "parts": parts,
                    }));
                }
            }

            let mut payload = json!({ "contents": contents });
            if !system_parts.is_empty() {
                payload["systemInstruction"] = json!({
                    "parts": [{ "text": system_parts.join("\n\n") }]
                });
            }
            if let Some(temp) = temperature {
                payload["generationConfig"] = json!({ "temperature": temp });
            }

            let url = format!("{base}/models/{trimmed_model}:generateContent");
            let response = client
                .post(&url)
                .query(&[("key", trimmed_key)])
                .json(&payload)
                .send()
                .await
                .map_err(|e| format!("Network error sending message to Gemini: {e}"))?;

            let status = response.status();
            let body = response
                .text()
                .await
                .map_err(|e| format!("Failed to read Gemini response: {e}"))?;

            if !status.is_success() {
                return Err(extract_api_error(status, &body));
            }

            let json: Value = serde_json::from_str(&body)
                .map_err(|e| format!("Invalid JSON response from Gemini: {e}"))?;

            let content = json
                .pointer("/candidates/0/content/parts")
                .and_then(Value::as_array)
                .map(|parts| {
                    parts
                        .iter()
                        .filter_map(|p| p.get("text").and_then(Value::as_str))
                        .collect::<Vec<_>>()
                        .join("")
                })
                .unwrap_or_default();

            let prompt_tokens = json
                .pointer("/usageMetadata/promptTokenCount")
                .and_then(Value::as_u64);
            let completion_tokens = json
                .pointer("/usageMetadata/candidatesTokenCount")
                .and_then(Value::as_u64);
            let total_tokens = json
                .pointer("/usageMetadata/totalTokenCount")
                .and_then(Value::as_u64);

            Ok(AiChatResponse {
                content,
                reasoning: None,
                model: trimmed_model.to_string(),
                usage: Some(AiUsage {
                    prompt_tokens,
                    completion_tokens,
                    total_tokens,
                }),
            })
        }
        _ => {
            let mut payload = json!({
                "model": trimmed_model,
                "messages": format_openai_messages(&messages),
            });
            if let Some(temp) = temperature {
                payload["temperature"] = json!(temp);
            }

            let url = format!("{base}/chat/completions");
            let mut req = client.post(&url).json(&payload);
            if !trimmed_key.is_empty() {
                req = req.bearer_auth(trimmed_key);
            }
            if provider_id == "openrouter" {
                req = req.header("X-Title", "Rustor Code Editor");
            }

            let response = req.send().await.map_err(|e| {
                format!(
                    "Network error sending chat request to {url}: {}",
                    format_reqwest_error(&e)
                )
            })?;

            let status = response.status();
            let body = response
                .text()
                .await
                .map_err(|e| format!("Failed to read chat response: {e}"))?;

            if !status.is_success() {
                return Err(extract_api_error(status, &body));
            }

            let json: Value = serde_json::from_str(&body)
                .map_err(|e| format!("Invalid JSON response from provider: {e}"))?;

            let raw_content = json
                .pointer("/choices/0/message/content")
                .and_then(|v| {
                    if let Some(s) = v.as_str() {
                        Some(s.to_string())
                    } else if let Some(arr) = v.as_array() {
                        Some(
                            arr.iter()
                                .filter_map(|part| part.get("text").and_then(Value::as_str))
                                .collect::<Vec<_>>()
                                .join(""),
                        )
                    } else {
                        None
                    }
                })
                .unwrap_or_default();

            let api_reasoning = json
                .pointer("/choices/0/message/reasoning_content")
                .or_else(|| json.pointer("/choices/0/message/reasoning"))
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(ToOwned::to_owned);

            let (content, think_reasoning) = split_think_tags(&raw_content);
            let reasoning = api_reasoning.or(think_reasoning);

            let usage = json.get("usage").map(|u| AiUsage {
                prompt_tokens: u.get("prompt_tokens").and_then(Value::as_u64),
                completion_tokens: u.get("completion_tokens").and_then(Value::as_u64),
                total_tokens: u.get("total_tokens").and_then(Value::as_u64),
            });

            Ok(AiChatResponse {
                content,
                reasoning,
                model: json
                    .get("model")
                    .and_then(Value::as_str)
                    .unwrap_or(trimmed_model)
                    .to_string(),
                usage,
            })
        }
    }
}

#[command]
pub async fn ai_cancel_chat(
    state: State<'_, AiCancelState>,
    request_id: String,
) -> Result<(), String> {
    state.cancel(&request_id);
    Ok(())
}

#[command]
pub async fn ai_send_chat_stream(
    app_handle: AppHandle,
    cancel_state: State<'_, AiCancelState>,
    request_id: String,
    provider: String,
    api_key: String,
    base_url: Option<String>,
    model: String,
    messages: Vec<AiChatMessage>,
    temperature: Option<f32>,
) -> Result<(), String> {
    let provider_id = provider.trim().to_lowercase();
    let trimmed_key = api_key.trim();
    let trimmed_model = model.trim();

    if trimmed_model.is_empty() {
        let msg = "Please select a model first.".to_string();
        let _ = app_handle.emit(
            "ai-agent-event",
            AiAgentEvent::Error {
                request_id,
                message: msg.clone(),
            },
        );
        return Err(msg);
    }
    if trimmed_key.is_empty() && provider_id != "ollama" && provider_id != "custom" {
        let msg = "Please enter your API key before sending a message.".to_string();
        let _ = app_handle.emit(
            "ai-agent-event",
            AiAgentEvent::Error {
                request_id,
                message: msg.clone(),
            },
        );
        return Err(msg);
    }

    let cancel_flag = cancel_state.register(&request_id);
    let base = resolve_base_url(&provider_id, base_url.as_deref());
    let client = match build_http_client() {
        Ok(c) => c,
        Err(e) => {
            cancel_state.remove(&request_id);
            let _ = app_handle.emit(
                "ai-agent-event",
                AiAgentEvent::Error {
                    request_id,
                    message: e.clone(),
                },
            );
            return Err(e);
        }
    };

    // Anthropic & Gemini: reuse structured single-shot call and emit real events.
    if provider_id == "anthropic" || provider_id == "gemini" {
        let res = ai_send_chat(provider, api_key, base_url, model, messages, temperature).await;
        cancel_state.remove(&request_id);
        if cancel_flag.load(Ordering::SeqCst) {
            let _ = app_handle.emit("ai-agent-event", AiAgentEvent::Cancelled { request_id });
            return Ok(());
        }
        match res {
            Ok(resp) => {
                if let Some(r) = &resp.reasoning {
                    let _ = app_handle.emit(
                        "ai-agent-event",
                        AiAgentEvent::Thinking {
                            request_id: request_id.clone(),
                            text: r.clone(),
                        },
                    );
                }
                let _ = app_handle.emit(
                    "ai-agent-event",
                    AiAgentEvent::Done {
                        request_id,
                        content: resp.content,
                        reasoning: resp.reasoning,
                        model: resp.model,
                        usage: resp.usage,
                    },
                );
                Ok(())
            }
            Err(e) => {
                let _ = app_handle.emit(
                    "ai-agent-event",
                    AiAgentEvent::Error {
                        request_id,
                        message: e.clone(),
                    },
                );
                Err(e)
            }
        }
    } else {
        // OpenAI-compatible SSE streaming
        let mut payload = json!({
            "model": trimmed_model,
            "messages": format_openai_messages(&messages),
            "stream": true,
        });
        if let Some(temp) = temperature {
            payload["temperature"] = json!(temp);
        }

        let url = format!("{base}/chat/completions");
        let mut req = client.post(&url).json(&payload);
        if !trimmed_key.is_empty() {
            req = req.bearer_auth(trimmed_key);
        }
        if provider_id == "openrouter" {
            req = req.header("X-Title", "Rustor Code Editor");
        }

        let response = match req.send().await {
            Ok(r) => r,
            Err(e) => {
                cancel_state.remove(&request_id);
                let msg = format!(
                    "Network error sending chat request to {url}: {}",
                    format_reqwest_error(&e)
                );
                let _ = app_handle.emit(
                    "ai-agent-event",
                    AiAgentEvent::Error {
                        request_id,
                        message: msg.clone(),
                    },
                );
                return Err(msg);
            }
        };

        let status = response.status();
        if !status.is_success() {
            let body = response.text().await.unwrap_or_default();
            cancel_state.remove(&request_id);
            let msg = extract_api_error(status, &body);
            let _ = app_handle.emit(
                "ai-agent-event",
                AiAgentEvent::Error {
                    request_id,
                    message: msg.clone(),
                },
            );
            return Err(msg);
        }

        let mut stream = response.bytes_stream();
        let mut buffer = String::new();
        let mut full_content = String::new();
        let mut full_reasoning = String::new();
        let mut resolved_model = trimmed_model.to_string();
        let mut final_usage: Option<AiUsage> = None;

        while let Some(chunk_res) = stream.next().await {
            if cancel_flag.load(Ordering::SeqCst) {
                cancel_state.remove(&request_id);
                let _ = app_handle.emit("ai-agent-event", AiAgentEvent::Cancelled { request_id });
                return Ok(());
            }

            let chunk = match chunk_res {
                Ok(b) => b,
                Err(e) => {
                    cancel_state.remove(&request_id);
                    let msg = format!("Stream read error: {e}");
                    let _ = app_handle.emit(
                        "ai-agent-event",
                        AiAgentEvent::Error {
                            request_id,
                            message: msg.clone(),
                        },
                    );
                    return Err(msg);
                }
            };

            buffer.push_str(&String::from_utf8_lossy(&chunk));

            while let Some(nl_pos) = buffer.find('\n') {
                let line = buffer[..nl_pos].trim().to_string();
                buffer.drain(..=nl_pos);

                if line.is_empty() || !line.starts_with("data:") {
                    continue;
                }
                let data = line.trim_start_matches("data:").trim();
                if data == "[DONE]" {
                    continue;
                }
                let Ok(json) = serde_json::from_str::<Value>(data) else {
                    continue;
                };

                if let Some(m) = json.get("model").and_then(Value::as_str) {
                    if !m.is_empty() {
                        resolved_model = m.to_string();
                    }
                }
                if let Some(u) = json.get("usage") {
                    final_usage = Some(AiUsage {
                        prompt_tokens: u.get("prompt_tokens").and_then(Value::as_u64),
                        completion_tokens: u.get("completion_tokens").and_then(Value::as_u64),
                        total_tokens: u.get("total_tokens").and_then(Value::as_u64),
                    });
                }

                if let Some(r_delta) = json
                    .pointer("/choices/0/delta/reasoning_content")
                    .or_else(|| json.pointer("/choices/0/delta/reasoning"))
                    .and_then(Value::as_str)
                {
                    if !r_delta.is_empty() {
                        full_reasoning.push_str(r_delta);
                        let _ = app_handle.emit(
                            "ai-agent-event",
                            AiAgentEvent::Thinking {
                                request_id: request_id.clone(),
                                text: r_delta.to_string(),
                            },
                        );
                    }
                }

                if let Some(c_delta) = json
                    .pointer("/choices/0/delta/content")
                    .and_then(Value::as_str)
                {
                    if !c_delta.is_empty() {
                        full_content.push_str(c_delta);
                        let _ = app_handle.emit(
                            "ai-agent-event",
                            AiAgentEvent::Delta {
                                request_id: request_id.clone(),
                                text: c_delta.to_string(),
                            },
                        );
                    }
                }
            }
        }

        cancel_state.remove(&request_id);
        let (clean_content, think_reasoning) = split_think_tags(&full_content);
        let reasoning = if !full_reasoning.trim().is_empty() {
            Some(full_reasoning.trim().to_string())
        } else {
            think_reasoning
        };

        let _ = app_handle.emit(
            "ai-agent-event",
            AiAgentEvent::Done {
                request_id,
                content: if clean_content.is_empty() {
                    full_content
                } else {
                    clean_content
                },
                reasoning,
                model: resolved_model,
                usage: final_usage,
            },
        );
        Ok(())
    }
}

#[command]
pub async fn ai_run_command(
    command: String,
    cwd: Option<String>,
) -> Result<AiCommandResult, String> {
    let trimmed = command.trim();
    if trimmed.is_empty() {
        return Err("Cannot run an empty command.".to_string());
    }

    let mut cmd = if cfg!(target_os = "windows") {
        let mut c = tokio::process::Command::new("powershell");
        c.args(["-NoProfile", "-NonInteractive", "-Command", trimmed]);
        c
    } else {
        let mut c = tokio::process::Command::new("sh");
        c.args(["-c", trimmed]);
        c
    };

    if let Some(dir) = cwd.map(|d| d.trim().to_string()).filter(|d| !d.is_empty()) {
        let path = std::path::PathBuf::from(&dir);
        if path.is_dir() {
            cmd.current_dir(path);
        } else {
            return Err(format!("Working directory does not exist: {dir}"));
        }
    }

    cmd.kill_on_drop(true);
    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }

    match tokio::time::timeout(Duration::from_secs(60), cmd.output()).await {
        Ok(Ok(output)) => Ok(AiCommandResult {
            stdout: String::from_utf8_lossy(&output.stdout).into_owned(),
            stderr: String::from_utf8_lossy(&output.stderr).into_owned(),
            exit_code: output.status.code(),
            timed_out: false,
        }),
        Ok(Err(e)) => Err(format!("Failed to execute command: {e}")),
        Err(_) => Ok(AiCommandResult {
            stdout: String::new(),
            stderr: "Command timed out after 60 seconds.".to_string(),
            exit_code: None,
            timed_out: true,
        }),
    }
}

// ============================================================================
// OS Keychain / DPAPI Secure API Key Vault
// ============================================================================

fn vault_file_path() -> Result<std::path::PathBuf, String> {
    let base = directories::ProjectDirs::from("com", "rustor", "Rustor")
        .map(|d| d.config_dir().to_path_buf())
        .unwrap_or_else(|| std::env::temp_dir().join("rustor-config"));
    std::fs::create_dir_all(&base)
        .map_err(|e| format!("Failed to create config directory: {e}"))?;
    Ok(base.join("ai_credentials.vault.json"))
}

fn bytes_to_hex(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        use std::fmt::Write;
        let _ = write!(&mut out, "{b:02x}");
    }
    out
}

fn hex_to_bytes(hex: &str) -> Result<Vec<u8>, String> {
    if hex.len() % 2 != 0 {
        return Err("Invalid hex length in vault".to_string());
    }
    (0..hex.len())
        .step_by(2)
        .map(|i| {
            u8::from_str_radix(&hex[i..i + 2], 16)
                .map_err(|e| format!("Invalid hex byte in vault: {e}"))
        })
        .collect()
}

#[cfg(target_os = "windows")]
mod win_dpapi {
    #[repr(C)]
    struct DataBlob {
        cb_data: u32,
        pb_data: *mut u8,
    }

    const CRYPTPROTECT_UI_FORBIDDEN: u32 = 0x1;

    #[link(name = "crypt32")]
    extern "system" {
        fn CryptProtectData(
            p_data_in: *const DataBlob,
            sz_data_descr: *const u16,
            p_optional_entropy: *const DataBlob,
            pv_reserved: *mut core::ffi::c_void,
            p_prompt_struct: *mut core::ffi::c_void,
            dw_flags: u32,
            p_data_out: *mut DataBlob,
        ) -> i32;

        fn CryptUnprotectData(
            p_data_in: *const DataBlob,
            ppsz_data_descr: *mut *mut u16,
            p_optional_entropy: *const DataBlob,
            pv_reserved: *mut core::ffi::c_void,
            p_prompt_struct: *mut core::ffi::c_void,
            dw_flags: u32,
            p_data_out: *mut DataBlob,
        ) -> i32;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn LocalFree(h_mem: *mut core::ffi::c_void) -> *mut core::ffi::c_void;
    }

    pub fn protect(plain: &[u8]) -> Result<Vec<u8>, String> {
        let mut buf = plain.to_vec();
        let in_blob = DataBlob {
            cb_data: buf.len() as u32,
            pb_data: buf.as_mut_ptr(),
        };
        let mut out_blob = DataBlob {
            cb_data: 0,
            pb_data: core::ptr::null_mut(),
        };
        let ok = unsafe {
            CryptProtectData(
                &in_blob,
                core::ptr::null(),
                core::ptr::null(),
                core::ptr::null_mut(),
                core::ptr::null_mut(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out_blob,
            )
        };
        if ok == 0 || out_blob.pb_data.is_null() {
            return Err("Windows DPAPI CryptProtectData failed".to_string());
        }
        let slice =
            unsafe { core::slice::from_raw_parts(out_blob.pb_data, out_blob.cb_data as usize) };
        let result = slice.to_vec();
        unsafe {
            LocalFree(out_blob.pb_data as *mut core::ffi::c_void);
        }
        Ok(result)
    }

    pub fn unprotect(cipher: &[u8]) -> Result<Vec<u8>, String> {
        let mut buf = cipher.to_vec();
        let in_blob = DataBlob {
            cb_data: buf.len() as u32,
            pb_data: buf.as_mut_ptr(),
        };
        let mut out_blob = DataBlob {
            cb_data: 0,
            pb_data: core::ptr::null_mut(),
        };
        let ok = unsafe {
            CryptUnprotectData(
                &in_blob,
                core::ptr::null_mut(),
                core::ptr::null(),
                core::ptr::null_mut(),
                core::ptr::null_mut(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out_blob,
            )
        };
        if ok == 0 || out_blob.pb_data.is_null() {
            return Err("Windows DPAPI CryptUnprotectData failed".to_string());
        }
        let slice =
            unsafe { core::slice::from_raw_parts(out_blob.pb_data, out_blob.cb_data as usize) };
        let result = slice.to_vec();
        unsafe {
            LocalFree(out_blob.pb_data as *mut core::ffi::c_void);
        }
        Ok(result)
    }
}

fn protect_secret_for_os(provider: &str, secret: &str) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        let _ = provider;
        let encrypted = win_dpapi::protect(secret.as_bytes())?;
        return Ok(format!("dpapi:{}", bytes_to_hex(&encrypted)));
    }
    #[cfg(target_os = "macos")]
    {
        let status = std::process::Command::new("/usr/bin/security")
            .args([
                "add-generic-password",
                "-U",
                "-s",
                "com.rustor.ai-api-key",
                "-a",
                provider,
                "-w",
                secret,
            ])
            .output();
        if let Ok(out) = status {
            if out.status.success() {
                return Ok(format!("keychain:{provider}"));
            }
        }
        return Ok(format!("hex:{}", bytes_to_hex(secret.as_bytes())));
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        use std::io::Write;
        if let Ok(mut child) = std::process::Command::new("secret-tool")
            .args([
                "store",
                "--label=Rustor AI API Key",
                "service",
                "com.rustor.ai-api-key",
                "account",
                provider,
            ])
            .stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn()
        {
            if let Some(mut stdin) = child.stdin.take() {
                let _ = stdin.write_all(secret.as_bytes());
            }
            if let Ok(st) = child.wait() {
                if st.success() {
                    return Ok(format!("secret-tool:{provider}"));
                }
            }
        }
        Ok(format!("hex:{}", bytes_to_hex(secret.as_bytes())))
    }
}

fn unprotect_secret_for_os(provider: &str, stored: &str) -> Option<String> {
    if let Some(hex) = stored.strip_prefix("dpapi:") {
        #[cfg(target_os = "windows")]
        {
            let _ = provider;
            let cipher = hex_to_bytes(hex).ok()?;
            let plain = win_dpapi::unprotect(&cipher).ok()?;
            return String::from_utf8(plain).ok();
        }
        #[cfg(not(target_os = "windows"))]
        {
            let _ = (provider, hex);
            return None;
        }
    }
    if stored.starts_with("keychain:") {
        #[cfg(target_os = "macos")]
        {
            let out = std::process::Command::new("/usr/bin/security")
                .args([
                    "find-generic-password",
                    "-s",
                    "com.rustor.ai-api-key",
                    "-a",
                    provider,
                    "-w",
                ])
                .output()
                .ok()?;
            if out.status.success() {
                return Some(String::from_utf8_lossy(&out.stdout).trim().to_string());
            }
        }
        return None;
    }
    if stored.starts_with("secret-tool:") {
        #[cfg(not(any(target_os = "windows", target_os = "macos")))]
        {
            let out = std::process::Command::new("secret-tool")
                .args([
                    "lookup",
                    "service",
                    "com.rustor.ai-api-key",
                    "account",
                    provider,
                ])
                .output()
                .ok()?;
            if out.status.success() {
                let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
                if !s.is_empty() {
                    return Some(s);
                }
            }
        }
        return None;
    }
    if let Some(hex) = stored.strip_prefix("hex:") {
        let bytes = hex_to_bytes(hex).ok()?;
        return String::from_utf8(bytes).ok();
    }
    None
}

fn delete_os_keychain_entry(provider: &str) {
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("/usr/bin/security")
            .args([
                "delete-generic-password",
                "-s",
                "com.rustor.ai-api-key",
                "-a",
                provider,
            ])
            .output();
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        let _ = std::process::Command::new("secret-tool")
            .args([
                "clear",
                "service",
                "com.rustor.ai-api-key",
                "account",
                provider,
            ])
            .output();
    }
    #[cfg(target_os = "windows")]
    {
        let _ = provider;
    }
}

fn read_vault_map(path: &std::path::Path) -> HashMap<String, String> {
    std::fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str::<HashMap<String, String>>(&raw).ok())
        .unwrap_or_default()
}

fn write_vault_map(path: &std::path::Path, map: &HashMap<String, String>) -> Result<(), String> {
    let serialized =
        serde_json::to_string_pretty(map).map_err(|e| format!("Vault serialize error: {e}"))?;
    std::fs::write(path, serialized).map_err(|e| format!("Vault write error: {e}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600));
    }
    Ok(())
}

#[command]
pub async fn ai_store_api_key(provider: String, api_key: String) -> Result<(), String> {
    let provider_id = provider.trim().to_lowercase();
    if provider_id.is_empty() {
        return Err("Provider id cannot be empty.".to_string());
    }
    let path = vault_file_path()?;
    let mut map = read_vault_map(&path);
    let trimmed = api_key.trim();
    if trimmed.is_empty() {
        delete_os_keychain_entry(&provider_id);
        map.remove(&provider_id);
    } else {
        let protected = protect_secret_for_os(&provider_id, trimmed)?;
        map.insert(provider_id, protected);
    }
    write_vault_map(&path, &map)
}

#[command]
pub async fn ai_load_api_keys() -> Result<HashMap<String, String>, String> {
    let path = vault_file_path()?;
    let raw_map = read_vault_map(&path);
    let mut result = HashMap::new();
    for (provider, stored) in raw_map {
        if let Some(secret) = unprotect_secret_for_os(&provider, &stored) {
            if !secret.is_empty() {
                result.insert(provider, secret);
            }
        }
    }
    Ok(result)
}

#[command]
pub async fn ai_delete_api_key(provider: String) -> Result<(), String> {
    let provider_id = provider.trim().to_lowercase();
    let path = vault_file_path()?;
    let mut map = read_vault_map(&path);
    delete_os_keychain_entry(&provider_id);
    map.remove(&provider_id);
    write_vault_map(&path, &map)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_resolve_base_url() {
        assert_eq!(
            resolve_base_url("openai", None),
            "https://api.openai.com/v1"
        );
        assert_eq!(
            resolve_base_url("custom", Some("https://my-proxy.example.com/v1/")),
            "https://my-proxy.example.com/v1"
        );
        assert_eq!(
            resolve_base_url("ollama", Some("  ")),
            "http://localhost:11434/v1"
        );
    }

    #[test]
    fn test_parse_openai_models_sorts_and_deduplicates() {
        let json = json!({
            "data": [
                { "id": "gpt-4o", "owned_by": "openai" },
                { "id": "gpt-4o-mini", "owned_by": "openai" },
                { "id": "gpt-4o", "owned_by": "openai" }
            ]
        });
        let models = parse_openai_models(&json);
        assert_eq!(models.len(), 2);
        assert_eq!(models[0].id, "gpt-4o");
        assert_eq!(models[1].id, "gpt-4o-mini");
    }

    #[test]
    fn test_parse_gemini_models_filters_generate_content() {
        let json = json!({
            "models": [
                {
                    "name": "models/gemini-2.5-flash",
                    "displayName": "Gemini 2.5 Flash",
                    "supportedGenerationMethods": ["generateContent"]
                },
                {
                    "name": "models/text-embedding-004",
                    "displayName": "Embedding",
                    "supportedGenerationMethods": ["embedContent"]
                }
            ]
        });
        let models = parse_gemini_models(&json);
        assert_eq!(models.len(), 1);
        assert_eq!(models[0].id, "gemini-2.5-flash");
        assert_eq!(models[0].name, "Gemini 2.5 Flash");
    }

    #[test]
    fn test_parse_anthropic_models() {
        let json = json!({
            "data": [
                { "id": "claude-sonnet-4-20250514", "display_name": "Claude Sonnet 4" }
            ]
        });
        let models = parse_anthropic_models(&json);
        assert_eq!(models.len(), 1);
        assert_eq!(models[0].id, "claude-sonnet-4-20250514");
        assert_eq!(models[0].name, "Claude Sonnet 4");
    }

    #[test]
    fn test_extract_api_error_prefers_json_message() {
        let msg = extract_api_error(
            reqwest::StatusCode::UNAUTHORIZED,
            r#"{"error":{"message":"Incorrect API key provided"}}"#,
        );
        assert_eq!(msg, "HTTP 401: Incorrect API key provided");

        let degraded = extract_api_error(
            reqwest::StatusCode::BAD_REQUEST,
            r#"{"status":400,"title":"Bad Request","detail":"Function id '948fe171-ce7a-4332-8bc0-5e14e90259f9': DEGRADED function cannot be invoked"}"#,
        );
        assert!(degraded.contains("degraded/offline"));
        assert!(degraded.contains("different model"));
    }

    #[test]
    fn test_split_think_tags() {
        let (content, reasoning) = split_think_tags("<think>Let me analyze this.</think>\nHello!");
        assert_eq!(content, "Hello!");
        assert_eq!(reasoning.as_deref(), Some("Let me analyze this."));
    }

    #[tokio::test]
    async fn test_ai_run_command_echo() {
        let res = ai_run_command("echo rustor_ok".to_string(), None)
            .await
            .expect("command should succeed");
        assert!(!res.timed_out);
        assert_eq!(res.exit_code, Some(0));
        assert!(res.stdout.contains("rustor_ok"));
    }

    #[tokio::test]
    async fn test_ai_run_command_rejects_empty() {
        let err = ai_run_command("   ".to_string(), None).await;
        assert!(err.is_err());
    }

    #[test]
    fn test_parse_markdown_frontmatter() {
        let raw = "---\nname: backend-patterns\ndescription: Best practices for APIs.\n---\n# Body";
        let (name, desc) = parse_markdown_frontmatter(raw, "fallback");
        assert_eq!(name, "backend-patterns");
        assert_eq!(desc, "Best practices for APIs.");
    }

    #[test]
    fn test_os_secret_protect_roundtrip() {
        let provider = "rustor_unit_test_provider";
        let secret = "sk-test-secret-roundtrip-98765";
        let stored = protect_secret_for_os(provider, secret).expect("protect should succeed");
        assert!(!stored.contains(secret));
        let restored =
            unprotect_secret_for_os(provider, &stored).expect("unprotect should succeed");
        assert_eq!(restored, secret);
        delete_os_keychain_entry(provider);
    }
}
