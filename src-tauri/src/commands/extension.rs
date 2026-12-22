use directories::BaseDirs;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::{HashMap, HashSet},
    fs::File,
    io::{Read, Write},
    path::{Path, PathBuf},
    time::Duration,
};
use tauri::{command, AppHandle, Emitter};
use tokio::io::AsyncWriteExt;
use uuid::Uuid;
use zip::ZipArchive;

const REGISTRY_API: &str = "https://open-vsx.org/api";
const MAX_PAGE_SIZE: u64 = 50;
const MAX_VSIX_BYTES: u64 = 1_073_741_824;
const MAX_UNCOMPRESSED_BYTES: u64 = 2_147_483_648;
const MAX_VSIX_ENTRIES: usize = 100_000;
const MAX_DETAILS_FILE_BYTES: usize = 2_097_152;
const MARKETPLACE_SEARCH_TIMEOUT: Duration = Duration::from_secs(30);

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtensionInfo {
    pub id: String,
    pub name: String,
    pub display_name: Option<String>,
    pub version: String,
    pub description: Option<String>,
    pub author: Option<String>,
    pub publisher: String,
    pub is_active: bool,
    pub is_builtin: bool,
    pub is_local: bool,
    pub install_path: Option<String>,
    pub categories: Vec<String>,
    pub keywords: Vec<String>,
    pub icon: Option<String>,
    pub activation_events: Vec<String>,
    pub main: Option<String>,
    pub contributes: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarketplaceExtension {
    pub id: String,
    pub name: String,
    pub display_name: String,
    pub version: String,
    pub description: String,
    pub publisher: String,
    pub publisher_display_name: String,
    pub icon_url: Option<String>,
    pub categories: Vec<String>,
    pub tags: Vec<String>,
    pub install_count: u64,
    pub rating: f64,
    pub rating_count: u64,
    pub last_updated: String,
    pub repository_url: Option<String>,
    pub homepage_url: Option<String>,
    pub license: Option<String>,
    pub is_installed: bool,
    pub is_enabled: bool,
    pub has_update: bool,
    pub latest_version: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MarketplaceSearchResult {
    pub extensions: Vec<MarketplaceExtension>,
    pub total_count: u64,
    pub page: u64,
    pub page_size: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtensionDetails {
    pub extension: MarketplaceExtension,
    pub readme: Option<String>,
    pub changelog: Option<String>,
    pub versions: Vec<String>,
}

#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceExtensionRecommendations {
    pub recommendations: Vec<String>,
    pub unwanted_recommendations: Vec<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WorkspaceExtensionRecommendationsFile {
    #[serde(default)]
    recommendations: Vec<String>,
    #[serde(default)]
    unwanted_recommendations: Vec<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RegistryExtension {
    namespace: String,
    name: String,
    version: Option<String>,
    display_name: Option<String>,
    description: Option<String>,
    categories: Option<Vec<String>>,
    tags: Option<Vec<String>>,
    files: Option<HashMap<String, String>>,
    download_count: Option<u64>,
    average_rating: Option<f64>,
    review_count: Option<u64>,
    timestamp: Option<String>,
    all_versions: Option<HashMap<String, String>>,
    repository: Option<Value>,
    #[serde(rename = "homepage")]
    homepage_url: Option<String>,
    license: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RegistrySearchResponse {
    extensions: Vec<RegistryExtension>,
    total_size: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct InstalledExtension {
    id: String,
    name: String,
    publisher: String,
    version: String,
    path: String,
    manifest: Value,
    is_local: bool,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum ExtensionSource {
    Marketplace,
    Local { path: String },
    Url { url: String },
}

fn storage_root() -> Result<PathBuf, String> {
    let base_dirs = BaseDirs::new().ok_or("Could not locate the user home directory")?;
    Ok(base_dirs.home_dir().join(".rustor"))
}

fn records_path() -> Result<PathBuf, String> {
    Ok(storage_root()?.join("extensions.json"))
}

fn create_storage_layout() -> Result<PathBuf, String> {
    let root = storage_root()?;
    for folder in [
        "extensions",
        "extension-data",
        "extension-cache",
        "extension-logs",
        "extension-staging",
        "profiles",
    ] {
        std::fs::create_dir_all(root.join(folder))
            .map_err(|error| format!("Could not create extension storage: {error}"))?;
    }
    let canonical_root = std::fs::canonicalize(&root)
        .map_err(|error| format!("Could not resolve extension storage directory: {error}"))?;
    for folder in [
        "extensions",
        "extension-data",
        "extension-cache",
        "extension-logs",
        "extension-staging",
        "profiles",
    ] {
        let canonical_folder = std::fs::canonicalize(canonical_root.join(folder))
            .map_err(|error| format!("Could not resolve extension storage: {error}"))?;
        if !canonical_folder.starts_with(&canonical_root) {
            return Err(format!(
                "Extension storage folder {folder} resolves outside Rustor data"
            ));
        }
    }
    Ok(canonical_root)
}

async fn load_installed() -> Result<Vec<InstalledExtension>, String> {
    let path = records_path()?;
    match tokio::fs::read(&path).await {
        Ok(contents) => serde_json::from_slice(&contents)
            .map_err(|error| format!("Installed extension registry is invalid: {error}")),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(Vec::new()),
        Err(error) => Err(format!("Could not read installed extensions: {error}")),
    }
}

async fn save_installed(records: &[InstalledExtension]) -> Result<(), String> {
    let root = create_storage_layout()?;
    let path = root.join("extensions.json");
    let staging = root.join("extension-staging");
    let temporary = staging.join(format!("extensions-{}.json", Uuid::new_v4()));
    let contents = serde_json::to_vec_pretty(records)
        .map_err(|error| format!("Could not serialize installed extensions: {error}"))?;
    tokio::fs::write(&temporary, contents)
        .await
        .map_err(|error| format!("Could not write extension registry: {error}"))?;

    if tokio::fs::try_exists(&path).await.unwrap_or(false) {
        let backup = staging.join(format!("extensions-{}.bak", Uuid::new_v4()));
        tokio::fs::rename(&path, &backup)
            .await
            .map_err(|error| format!("Could not stage extension registry update: {error}"))?;
        if let Err(error) = tokio::fs::rename(&temporary, &path).await {
            let _ = tokio::fs::rename(&backup, &path).await;
            let _ = tokio::fs::remove_file(&temporary).await;
            return Err(format!(
                "Could not commit extension registry update: {error}"
            ));
        }
        let _ = tokio::fs::remove_file(backup).await;
    } else {
        tokio::fs::rename(&temporary, &path)
            .await
            .map_err(|error| format!("Could not commit extension registry: {error}"))?;
    }
    Ok(())
}

fn manifest_string(manifest: &Value, key: &str) -> Option<String> {
    manifest.get(key)?.as_str().map(str::to_string)
}

fn manifest_string_array(manifest: &Value, key: &str) -> Vec<String> {
    manifest
        .get(key)
        .and_then(Value::as_array)
        .map(|values| {
            values
                .iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default()
}

fn extension_info(record: &InstalledExtension) -> ExtensionInfo {
    let manifest = &record.manifest;
    let icon = manifest_string(manifest, "icon").and_then(|icon| {
        let relative = Path::new(&icon);
        if relative.is_absolute()
            || relative
                .components()
                .any(|component| !matches!(component, std::path::Component::Normal(_)))
        {
            return None;
        }
        Some(
            Path::new(&record.path)
                .join(relative)
                .to_string_lossy()
                .into_owned(),
        )
    });
    ExtensionInfo {
        id: record.id.clone(),
        name: record.name.clone(),
        display_name: manifest_string(manifest, "displayName"),
        version: record.version.clone(),
        description: manifest_string(manifest, "description"),
        author: Some(record.publisher.clone()),
        publisher: record.publisher.clone(),
        // Packages are installed but are not executed until an isolated host exists.
        is_active: false,
        is_builtin: false,
        is_local: record.is_local,
        install_path: Some(record.path.clone()),
        categories: manifest_string_array(manifest, "categories"),
        keywords: manifest_string_array(manifest, "keywords"),
        icon,
        activation_events: manifest_string_array(manifest, "activationEvents"),
        main: manifest_string(manifest, "main"),
        contributes: manifest.get("contributes").cloned(),
    }
}

fn registry_client() -> Result<reqwest::Client, String> {
    registry_client_with_timeout(Duration::from_secs(300))
}

fn registry_client_with_timeout(timeout: Duration) -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent(concat!("Rustor/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(10))
        .timeout(timeout)
        .build()
        .map_err(|error| format!("Could not initialize Open VSX client: {error}"))
}

fn bounded_page(page: u64, page_size: u64) -> (u64, u64, u64) {
    let safe_page = page.max(1);
    let safe_size = page_size.clamp(1, MAX_PAGE_SIZE);
    let offset = safe_page.saturating_sub(1).saturating_mul(safe_size);
    (safe_page, safe_size, offset)
}

fn as_string(value: &Option<Value>) -> Option<String> {
    match value.as_ref()? {
        Value::String(value) => Some(value.clone()),
        Value::Object(object) => object
            .get("url")
            .and_then(Value::as_str)
            .map(str::to_string),
        _ => None,
    }
}

fn map_registry_extension(
    extension: RegistryExtension,
    installed: &[InstalledExtension],
) -> MarketplaceExtension {
    let id = format!("{}.{}", extension.namespace, extension.name);
    let name = extension.name.clone();
    let installed_entry = installed
        .iter()
        .find(|entry| entry.id.eq_ignore_ascii_case(&id));
    let latest_version = extension.version.clone();
    let has_update = installed_entry
        .and_then(|entry| semver::Version::parse(&entry.version).ok())
        .zip(
            latest_version
                .as_deref()
                .and_then(|version| semver::Version::parse(version).ok()),
        )
        .is_some_and(|(installed, latest)| latest > installed);
    MarketplaceExtension {
        id,
        name: name.clone(),
        display_name: extension.display_name.unwrap_or_else(|| name.clone()),
        version: extension.version.clone().unwrap_or_default(),
        description: extension.description.unwrap_or_default(),
        publisher: extension.namespace.clone(),
        publisher_display_name: extension.namespace,
        icon_url: extension
            .files
            .as_ref()
            .and_then(|files| files.get("icon").cloned()),
        categories: extension.categories.unwrap_or_default(),
        tags: extension.tags.unwrap_or_default(),
        install_count: extension.download_count.unwrap_or_default(),
        rating: extension.average_rating.unwrap_or_default(),
        rating_count: extension.review_count.unwrap_or_default(),
        last_updated: extension.timestamp.unwrap_or_default(),
        repository_url: as_string(&extension.repository),
        homepage_url: extension.homepage_url,
        license: extension.license,
        is_installed: installed_entry.is_some(),
        is_enabled: false,
        has_update,
        latest_version,
    }
}

async fn search_registry(
    query: Option<&str>,
    category: Option<&str>,
    page: u64,
    page_size: u64,
    sort_by: Option<&str>,
) -> Result<MarketplaceSearchResult, String> {
    let (page, page_size, offset) = bounded_page(page, page_size);
    let client = registry_client_with_timeout(MARKETPLACE_SEARCH_TIMEOUT)?;
    let mut request = client.get(format!("{REGISTRY_API}/-/search")).query(&[
        ("size", page_size.to_string()),
        ("offset", offset.to_string()),
    ]);
    if let Some(query) = query.filter(|value| !value.trim().is_empty()) {
        request = request.query(&[("query", query.trim())]);
    }
    if let Some(category) = category {
        request = request.query(&[("category", category)]);
    }
    if let Some(sort_by) = sort_by {
        request = request.query(&[("sortBy", sort_by), ("sortOrder", "desc")]);
    }

    let response = request
        .send()
        .await
        .map_err(|error| format!("Open VSX request failed: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Open VSX returned an error: {error}"))?
        .json::<RegistrySearchResponse>()
        .await
        .map_err(|error| format!("Open VSX returned an invalid search response: {error}"))?;
    let installed = load_installed().await?;
    let extensions = response
        .extensions
        .into_iter()
        .map(|extension| map_registry_extension(extension, &installed))
        .collect();
    Ok(MarketplaceSearchResult {
        extensions,
        total_count: response.total_size,
        page,
        page_size,
    })
}

fn split_extension_id(extension_id: &str) -> Result<(&str, &str), String> {
    let mut parts = extension_id.split('.');
    let namespace = parts.next().unwrap_or_default();
    let name = parts.next().unwrap_or_default();
    let valid = |part: &str| {
        !part.is_empty()
            && part.chars().all(|character| {
                character.is_ascii_alphanumeric() || matches!(character, '-' | '_' | '.')
            })
    };
    if parts.next().is_some() || !valid(namespace) || !valid(name) {
        return Err("Extension ID must use the namespace.name format".to_string());
    }
    Ok((namespace, name))
}

async fn fetch_registry_extension(
    extension_id: &str,
    version: Option<&str>,
) -> Result<RegistryExtension, String> {
    let (namespace, name) = split_extension_id(extension_id)?;
    let selector = version.unwrap_or("latest");
    if selector.is_empty()
        || !selector.chars().all(|character| {
            character.is_ascii_alphanumeric() || matches!(character, '.' | '-' | '+')
        })
    {
        return Err("Invalid extension version".to_string());
    }
    registry_client()?
        .get(format!("{REGISTRY_API}/{namespace}/{name}/{selector}"))
        .send()
        .await
        .map_err(|error| format!("Could not retrieve extension metadata: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Open VSX returned an error: {error}"))?
        .json::<RegistryExtension>()
        .await
        .map_err(|error| format!("Open VSX returned invalid extension metadata: {error}"))
}

async fn fetch_registry_file(
    client: &reqwest::Client,
    files: &HashMap<String, String>,
    key: &'static str,
) -> Result<Option<String>, String> {
    let Some(url) = files.get(key) else {
        return Ok(None);
    };
    let url = trusted_registry_url(url)?;
    let response = client
        .get(url)
        .send()
        .await
        .map_err(|error| format!("Could not download extension {key}: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Open VSX returned an error for {key}: {error}"))?;
    if response
        .content_length()
        .is_some_and(|length| length > MAX_DETAILS_FILE_BYTES as u64)
    {
        return Err(format!("Extension {key} exceeds the 2 MiB display limit"));
    }
    let bytes = response
        .bytes()
        .await
        .map_err(|error| format!("Could not read extension {key}: {error}"))?;
    if bytes.len() > MAX_DETAILS_FILE_BYTES {
        return Err(format!("Extension {key} exceeds the 2 MiB display limit"));
    }
    Ok(Some(String::from_utf8_lossy(&bytes).into_owned()))
}

async fn validate_installed_path(
    root: &Path,
    record: &InstalledExtension,
) -> Result<PathBuf, String> {
    let (publisher, name, version) = validate_manifest(&record.manifest, Some(&record.id))?;
    if publisher != record.publisher || name != record.name || version != record.version {
        return Err(format!(
            "Installed extension registry entry for {} is inconsistent",
            record.id
        ));
    }
    let extensions_dir = tokio::fs::canonicalize(root.join("extensions"))
        .await
        .map_err(|error| format!("Could not resolve extension storage directory: {error}"))?;
    let expected = tokio::fs::canonicalize(
        extensions_dir
            .join(&publisher)
            .join(format!("{name}-{version}")),
    )
    .await
    .map_err(|error| format!("Could not resolve installed extension path: {error}"))?;
    let actual = tokio::fs::canonicalize(&record.path)
        .await
        .map_err(|error| format!("Could not resolve installed extension path: {error}"))?;
    if actual != expected || actual == extensions_dir || !actual.starts_with(&extensions_dir) {
        return Err(format!(
            "Installed extension path for {} is outside its registered package",
            record.id
        ));
    }
    Ok(actual)
}

fn trusted_registry_url(value: &str) -> Result<reqwest::Url, String> {
    let url =
        reqwest::Url::parse(value).map_err(|error| format!("Invalid package URL: {error}"))?;
    if url.scheme() != "https" || url.host_str() != Some("open-vsx.org") {
        return Err("Extension downloads must use HTTPS from open-vsx.org".to_string());
    }
    Ok(url)
}

async fn download_to_file(
    app: &AppHandle,
    url: &str,
    destination: &Path,
    expected_sha256_url: Option<&str>,
    extension_id: &str,
) -> Result<(), String> {
    let url = trusted_registry_url(url)?;
    let client = registry_client()?;
    let mut response = client
        .get(url)
        .send()
        .await
        .map_err(|error| format!("Extension download failed: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Extension download returned an error: {error}"))?;
    let total = response.content_length().unwrap_or(0);
    if total > MAX_VSIX_BYTES {
        return Err("Extension package exceeds the 1 GiB download limit".to_string());
    }
    let mut file = tokio::fs::File::create(destination)
        .await
        .map_err(|error| format!("Could not create extension staging file: {error}"))?;
    let mut hasher = Sha256::new();
    let mut downloaded = 0u64;
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|error| format!("Extension download was interrupted: {error}"))?
    {
        downloaded = downloaded.saturating_add(chunk.len() as u64);
        if downloaded > MAX_VSIX_BYTES {
            return Err("Extension package exceeds the 1 GiB download limit".to_string());
        }
        hasher.update(&chunk);
        file.write_all(&chunk)
            .await
            .map_err(|error| format!("Could not write extension package: {error}"))?;
        app.emit(
            "extension-download-progress",
            json!({
                "extensionId": extension_id,
                "downloaded": downloaded,
                "total": total,
                "percent": if total == 0 { None } else { Some(downloaded.saturating_mul(100) / total) }
            }),
        )
        .map_err(|error| format!("Could not report extension download progress: {error}"))?;
    }
    file.flush()
        .await
        .map_err(|error| format!("Could not flush extension package: {error}"))?;

    if let Some(checksum_url) = expected_sha256_url {
        let checksum_url = trusted_registry_url(checksum_url)?;
        let checksum = client
            .get(checksum_url)
            .send()
            .await
            .map_err(|error| format!("Could not retrieve package checksum: {error}"))?
            .error_for_status()
            .map_err(|error| format!("Checksum request returned an error: {error}"))?
            .text()
            .await
            .map_err(|error| format!("Could not read package checksum: {error}"))?;
        let expected = checksum
            .split_whitespace()
            .next()
            .ok_or("Open VSX returned an empty package checksum")?
            .to_ascii_lowercase();
        let actual = format!("{:x}", hasher.finalize());
        if expected.len() != 64 || expected != actual {
            return Err("Extension package checksum verification failed".to_string());
        }
    }
    Ok(())
}

fn validate_manifest(
    manifest: &Value,
    expected_id: Option<&str>,
) -> Result<(String, String, String), String> {
    let publisher =
        manifest_string(manifest, "publisher").ok_or("Extension manifest is missing publisher")?;
    let name = manifest_string(manifest, "name").ok_or("Extension manifest is missing name")?;
    let version =
        manifest_string(manifest, "version").ok_or("Extension manifest is missing version")?;
    let valid_component = |component: &str| {
        !component.is_empty()
            && component.chars().all(|character| {
                character.is_ascii_alphanumeric() || matches!(character, '-' | '_')
            })
    };
    if !valid_component(&publisher) || !valid_component(&name) {
        return Err(
            "Extension publisher and name must contain only letters, numbers, '-' or '_'"
                .to_string(),
        );
    }
    semver::Version::parse(&version)
        .map_err(|error| format!("Extension manifest has an invalid version: {error}"))?;
    let engine = manifest
        .get("engines")
        .and_then(|engines| engines.get("vscode"))
        .and_then(Value::as_str)
        .ok_or("Extension manifest must declare engines.vscode")?;
    semver::VersionReq::parse(engine).map_err(|error| {
        format!("Extension manifest has an invalid VS Code engine range: {error}")
    })?;

    let id = format!("{publisher}.{name}");
    if let Some(expected_id) = expected_id {
        if !id.eq_ignore_ascii_case(expected_id) {
            return Err(format!(
                "Downloaded package identity {id} does not match requested extension {expected_id}"
            ));
        }
    }
    Ok((publisher, name, version))
}

fn extract_vsix(
    package_path: &Path,
    destination: &Path,
    expected_id: Option<&str>,
) -> Result<(String, String, String, Value), String> {
    let file = File::open(package_path)
        .map_err(|error| format!("Could not open VSIX package: {error}"))?;
    let mut archive = ZipArchive::new(file)
        .map_err(|error| format!("Extension package is not a valid VSIX archive: {error}"))?;
    if archive.len() > MAX_VSIX_ENTRIES {
        return Err("Extension package contains too many files".to_string());
    }
    std::fs::create_dir_all(destination)
        .map_err(|error| format!("Could not create extraction staging folder: {error}"))?;

    let mut uncompressed_bytes = 0u64;
    let mut extracted_paths = HashSet::new();
    for index in 0..archive.len() {
        let mut entry = archive
            .by_index(index)
            .map_err(|error| format!("Could not read VSIX entry: {error}"))?;
        let Some(relative_path) = entry.enclosed_name() else {
            return Err("Extension package contains an unsafe path".to_string());
        };
        if entry
            .unix_mode()
            .is_some_and(|mode| mode & 0o170000 == 0o120000)
        {
            return Err("Extension package contains a symbolic link".to_string());
        }
        if entry.size() > MAX_UNCOMPRESSED_BYTES {
            return Err("Extension package exceeds the 2 GiB extraction limit".to_string());
        }

        let mut components = relative_path.components();
        if components.next()
            != Some(std::path::Component::Normal(std::ffi::OsStr::new(
                "extension",
            )))
        {
            continue;
        }
        let remaining: PathBuf = components.collect();
        if remaining.as_os_str().is_empty() {
            continue;
        }
        let normalized = remaining.to_string_lossy().to_lowercase();
        if !extracted_paths.insert(normalized) {
            return Err("Extension package contains duplicate paths".to_string());
        }
        let output = destination.join(&remaining);
        if entry.is_dir() {
            std::fs::create_dir_all(&output)
                .map_err(|error| format!("Could not extract extension directory: {error}"))?;
        } else {
            if let Some(parent) = output.parent() {
                std::fs::create_dir_all(parent)
                    .map_err(|error| format!("Could not create extension directory: {error}"))?;
            }
            let mut output_file = File::create(&output)
                .map_err(|error| format!("Could not extract extension file: {error}"))?;
            let mut buffer = [0; 8192];
            loop {
                let count = entry
                    .read(&mut buffer)
                    .map_err(|error| format!("Could not extract extension file: {error}"))?;
                if count == 0 {
                    break;
                }
                uncompressed_bytes = uncompressed_bytes.saturating_add(count as u64);
                if uncompressed_bytes > MAX_UNCOMPRESSED_BYTES {
                    return Err("Extension package exceeds the 2 GiB extraction limit".to_string());
                }
                output_file
                    .write_all(&buffer[..count])
                    .map_err(|error| format!("Could not extract extension file: {error}"))?;
            }
        }
    }

    let manifest_path = destination.join("package.json");
    let manifest_bytes = std::fs::read(&manifest_path)
        .map_err(|error| format!("VSIX does not contain extension/package.json: {error}"))?;
    let manifest: Value = serde_json::from_slice(&manifest_bytes)
        .map_err(|error| format!("Extension manifest is invalid JSON: {error}"))?;
    let (publisher, name, version) = validate_manifest(&manifest, expected_id)?;
    Ok((publisher, name, version, manifest))
}

async fn cleanup_staging(path: &Path) {
    let _ = tokio::fs::remove_dir_all(path).await;
}

struct StagingCleanup(PathBuf);

impl Drop for StagingCleanup {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

#[command]
pub async fn extension_get_all() -> Result<Vec<ExtensionInfo>, String> {
    create_storage_layout()?;
    Ok(load_installed().await?.iter().map(extension_info).collect())
}

#[command]
pub async fn extension_search_marketplace(
    query: String,
    page: u64,
    page_size: u64,
    category: Option<String>,
) -> Result<MarketplaceSearchResult, String> {
    search_registry(Some(&query), category.as_deref(), page, page_size, None).await
}

#[command]
pub async fn extension_get_popular(
    page: u64,
    page_size: u64,
) -> Result<MarketplaceSearchResult, String> {
    search_registry(None, None, page, page_size, Some("downloadCount")).await
}

#[command]
pub async fn extension_get_trending(
    page: u64,
    page_size: u64,
) -> Result<MarketplaceSearchResult, String> {
    search_registry(None, None, page, page_size, Some("timestamp")).await
}

#[command]
pub async fn extension_get_by_category(
    category: String,
    page: u64,
    page_size: u64,
) -> Result<MarketplaceSearchResult, String> {
    search_registry(
        None,
        Some(&category),
        page,
        page_size,
        Some("downloadCount"),
    )
    .await
}

#[command]
pub async fn extension_get_details(
    extension_id: String,
    version: Option<String>,
) -> Result<ExtensionDetails, String> {
    let registry_extension = fetch_registry_extension(&extension_id, version.as_deref()).await?;
    let files = registry_extension.files.clone().unwrap_or_default();
    let versions = registry_extension
        .all_versions
        .as_ref()
        .map(|all_versions| all_versions.keys().cloned().collect())
        .unwrap_or_default();
    let client = registry_client()?;
    let readme = fetch_registry_file(&client, &files, "readme").await?;
    let changelog = fetch_registry_file(&client, &files, "changelog").await?;
    let installed = load_installed().await?;
    let extension = map_registry_extension(registry_extension, &installed);
    Ok(ExtensionDetails {
        extension,
        readme,
        changelog,
        versions,
    })
}

#[command]
pub async fn extension_get_workspace_recommendations(
    workspace_path: String,
) -> Result<WorkspaceExtensionRecommendations, String> {
    let workspace = tokio::fs::canonicalize(&workspace_path)
        .await
        .map_err(|error| format!("Could not resolve workspace path: {error}"))?;
    if !workspace.is_dir() {
        return Err("Workspace path is not a directory".to_string());
    }

    let recommendation_file = workspace.join(".vscode").join("extensions.json");
    if !tokio::fs::try_exists(&recommendation_file)
        .await
        .map_err(|error| format!("Could not inspect workspace recommendations: {error}"))?
    {
        return Ok(WorkspaceExtensionRecommendations::default());
    }
    let canonical_file = tokio::fs::canonicalize(&recommendation_file)
        .await
        .map_err(|error| format!("Could not resolve workspace recommendations: {error}"))?;
    if !canonical_file.starts_with(&workspace) {
        return Err("Workspace recommendations resolve outside the workspace".to_string());
    }
    let contents = tokio::fs::read(&canonical_file)
        .await
        .map_err(|error| format!("Could not read workspace recommendations: {error}"))?;
    if contents.len() > MAX_DETAILS_FILE_BYTES {
        return Err("Workspace recommendations file exceeds the 2 MiB limit".to_string());
    }
    let parsed: WorkspaceExtensionRecommendationsFile = serde_json::from_slice(&contents)
        .map_err(|error| format!("Workspace recommendations file is invalid JSON: {error}"))?;
    let normalize = |items: Vec<String>| -> Result<Vec<String>, String> {
        let mut unique = HashSet::new();
        let mut normalized = Vec::new();
        for id in items {
            let id = id.trim().to_string();
            if id.is_empty() {
                continue;
            }
            split_extension_id(&id)?;
            if unique.insert(id.to_ascii_lowercase()) {
                normalized.push(id);
            }
        }
        Ok(normalized)
    };
    Ok(WorkspaceExtensionRecommendations {
        recommendations: normalize(parsed.recommendations)?,
        unwanted_recommendations: normalize(parsed.unwanted_recommendations)?,
    })
}

#[command]
pub async fn extension_install(
    app: AppHandle,
    extension_id: String,
    version: Option<String>,
    source: ExtensionSource,
) -> Result<ExtensionInfo, String> {
    let root = create_storage_layout()?;
    let stage_root = root
        .join("extension-staging")
        .join(Uuid::new_v4().to_string());
    let _staging_cleanup = StagingCleanup(stage_root.clone());
    tokio::fs::create_dir_all(&stage_root)
        .await
        .map_err(|error| format!("Could not create extension staging area: {error}"))?;
    let package_path = stage_root.join("extension.vsix");
    let expected_id = match &source {
        ExtensionSource::Local { .. } => None,
        _ => Some(extension_id.as_str()),
    };
    let mut local = false;
    let download_result = match source {
        ExtensionSource::Marketplace => {
            let requested = if extension_id.trim().is_empty() {
                return Err("Extension ID is required for marketplace installation".to_string());
            } else {
                extension_id.clone()
            };
            let metadata = fetch_registry_extension(&requested, version.as_deref()).await?;
            let download_url = metadata
                .files
                .as_ref()
                .and_then(|files| files.get("download"))
                .ok_or("Open VSX did not provide a VSIX download URL")?
                .clone();
            let checksum_url = metadata
                .files
                .as_ref()
                .and_then(|files| files.get("sha256"))
                .map(String::as_str);
            download_to_file(&app, &download_url, &package_path, checksum_url, &requested).await
        }
        ExtensionSource::Local { path } => {
            local = true;
            let source_path = PathBuf::from(path);
            if !source_path.is_file() {
                Err("Selected local VSIX file does not exist".to_string())
            } else {
                let metadata = tokio::fs::metadata(&source_path)
                    .await
                    .map_err(|error| format!("Could not inspect local VSIX: {error}"))?;
                if metadata.len() > MAX_VSIX_BYTES {
                    Err("Extension package exceeds the 1 GiB size limit".to_string())
                } else {
                    tokio::fs::copy(source_path, &package_path)
                        .await
                        .map(|_| ())
                        .map_err(|error| format!("Could not stage local VSIX: {error}"))
                }
            }
        }
        ExtensionSource::Url { url } => {
            download_to_file(&app, &url, &package_path, None, &extension_id).await
        }
    };
    if let Err(error) = download_result {
        cleanup_staging(&stage_root).await;
        return Err(error);
    }

    let extraction_path = stage_root.join("extension");
    let expected_id_owned = expected_id.map(str::to_string);
    let package_path_for_extract = package_path.clone();
    let extraction_path_for_extract = extraction_path.clone();
    let parsed = tokio::task::spawn_blocking(move || {
        extract_vsix(
            &package_path_for_extract,
            &extraction_path_for_extract,
            expected_id_owned.as_deref(),
        )
    })
    .await
    .map_err(|error| format!("Extension extraction task failed: {error}"))?;
    let (publisher, name, installed_version, manifest) = match parsed {
        Ok(manifest) => manifest,
        Err(error) => {
            cleanup_staging(&stage_root).await;
            return Err(error);
        }
    };
    if let Some(requested_version) = version.as_deref() {
        if requested_version != installed_version {
            return Err(format!(
                "Downloaded package version {installed_version} does not match requested version {requested_version}"
            ));
        }
    }
    let id = format!("{publisher}.{name}");
    let destination = root
        .join("extensions")
        .join(&publisher)
        .join(format!("{name}-{installed_version}"));
    let backup = stage_root.join("previous-install");
    let mut records = load_installed().await?;
    let previous_record = records
        .iter()
        .find(|record| record.id.eq_ignore_ascii_case(&id))
        .cloned();
    let previous_path = if let Some(record) = previous_record.as_ref() {
        Some(validate_installed_path(&root, record).await?)
    } else {
        None
    };
    let had_destination = tokio::fs::try_exists(&destination)
        .await
        .map_err(|error| format!("Could not inspect existing extension: {error}"))?;
    if had_destination {
        tokio::fs::rename(&destination, &backup)
            .await
            .map_err(|error| format!("Could not stage existing extension: {error}"))?;
    }
    let old_backup = stage_root.join("old-version");
    let had_old_version = previous_path
        .as_ref()
        .is_some_and(|path| path != &destination);
    if had_old_version {
        let old_path = previous_path.as_ref().unwrap();
        if let Err(error) = tokio::fs::rename(old_path, &old_backup).await {
            if had_destination {
                let _ = tokio::fs::rename(&backup, &destination).await;
            }
            return Err(format!(
                "Could not stage previous extension version: {error}"
            ));
        }
    }
    if let Err(error) = tokio::fs::rename(&extraction_path, &destination).await {
        if had_old_version {
            if let Some(old_path) = previous_path.as_ref() {
                let _ = tokio::fs::rename(&old_backup, old_path).await;
            }
        }
        if had_destination {
            let _ = tokio::fs::rename(&backup, &destination).await;
        }
        cleanup_staging(&stage_root).await;
        return Err(format!("Could not install extension package: {error}"));
    }

    records.retain(|record| !record.id.eq_ignore_ascii_case(&id));
    let record = InstalledExtension {
        id: id.clone(),
        name,
        publisher,
        version: installed_version,
        path: destination.to_string_lossy().into_owned(),
        manifest,
        is_local: local,
    };
    records.push(record.clone());
    if let Err(error) = save_installed(&records).await {
        let _ = tokio::fs::remove_dir_all(&destination).await;
        if had_destination {
            let _ = tokio::fs::rename(&backup, &destination).await;
        }
        if had_old_version {
            if let Some(old_path) = previous_path.as_ref() {
                let _ = tokio::fs::rename(&old_backup, old_path).await;
            }
        }
        cleanup_staging(&stage_root).await;
        return Err(error);
    }

    cleanup_staging(&stage_root).await;
    Ok(extension_info(&record))
}

#[command]
pub async fn extension_uninstall(extension_id: String) -> Result<(), String> {
    let mut records = load_installed().await?;
    let Some(record) = records
        .iter()
        .find(|record| record.id.eq_ignore_ascii_case(&extension_id))
        .cloned()
    else {
        return Err(format!("Extension {extension_id} is not installed"));
    };
    let root = create_storage_layout()?;
    let package = validate_installed_path(&root, &record).await?;
    let tombstone = root
        .join("extension-staging")
        .join(format!("uninstall-{}", Uuid::new_v4()));
    tokio::fs::rename(&package, &tombstone)
        .await
        .map_err(|error| format!("Could not stage extension removal: {error}"))?;
    records.retain(|entry| !entry.id.eq_ignore_ascii_case(&extension_id));
    if let Err(error) = save_installed(&records).await {
        let _ = tokio::fs::rename(&tombstone, &package).await;
        return Err(error);
    }
    tokio::fs::remove_dir_all(tombstone).await.map_err(|error| {
        format!("Extension uninstalled from Rustor, but package cleanup failed: {error}")
    })
}

#[command]
pub async fn extension_activate(extension_id: String) -> Result<(), String> {
    let _ = extension_id;
    Err(
        "Extension execution is unavailable until the isolated extension host is implemented"
            .to_string(),
    )
}

#[command]
pub async fn extension_deactivate(extension_id: String) -> Result<(), String> {
    let _ = extension_id;
    Err(
        "Extension execution is unavailable until the isolated extension host is implemented"
            .to_string(),
    )
}

#[command]
pub async fn extension_reload(extension_id: String) -> Result<(), String> {
    let _ = extension_id;
    Err(
        "Extension execution is unavailable until the isolated extension host is implemented"
            .to_string(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use zip::write::SimpleFileOptions;

    fn create_vsix(path: &Path, entries: &[(&str, &[u8])]) {
        let file = File::create(path).unwrap();
        let mut archive = zip::ZipWriter::new(file);
        for (name, contents) in entries {
            archive
                .start_file(*name, SimpleFileOptions::default())
                .unwrap();
            archive.write_all(contents).unwrap();
        }
        archive.finish().unwrap();
    }

    #[test]
    fn parses_only_namespace_name_extension_ids() {
        assert_eq!(
            split_extension_id("rust-lang.rust-analyzer").unwrap(),
            ("rust-lang", "rust-analyzer")
        );
        assert!(split_extension_id("rust-lang").is_err());
        assert!(split_extension_id("rust-lang.rust-analyzer.extra").is_err());
        assert!(split_extension_id("../outside.extension").is_err());
    }

    #[test]
    fn validates_extension_manifest_identity_and_engine_range() {
        let manifest = json!({
            "publisher": "rust-lang",
            "name": "rust-analyzer",
            "version": "0.4.0",
            "engines": { "vscode": "^1.80.0" }
        });
        assert_eq!(
            validate_manifest(&manifest, Some("rust-lang.rust-analyzer")).unwrap(),
            (
                "rust-lang".to_string(),
                "rust-analyzer".to_string(),
                "0.4.0".to_string()
            )
        );
        assert!(validate_manifest(&manifest, Some("other.extension")).is_err());
        assert!(
            validate_manifest(&json!({"publisher":"x","name":"y","version":"bad"}), None).is_err()
        );
        assert!(validate_manifest(
            &json!({
                "publisher":"../outside",
                "name":"extension",
                "version":"1.0.0",
                "engines":{"vscode":"^1.0.0"}
            }),
            None
        )
        .is_err());
    }

    #[test]
    fn rejects_non_registry_download_urls() {
        assert!(trusted_registry_url("https://open-vsx.org/api/test").is_ok());
        assert!(trusted_registry_url("http://open-vsx.org/api/test").is_err());
        assert!(trusted_registry_url("https://example.com/package.vsix").is_err());
    }

    #[test]
    fn identifies_marketplace_updates_with_semantic_versions() {
        let extension: RegistryExtension = serde_json::from_value(json!({
            "namespace": "sample",
            "name": "extension",
            "version": "2.0.0"
        }))
        .unwrap();
        let installed = vec![InstalledExtension {
            id: "sample.extension".to_string(),
            name: "extension".to_string(),
            publisher: "sample".to_string(),
            version: "1.9.9".to_string(),
            path: String::new(),
            manifest: json!({}),
            is_local: false,
        }];

        assert!(map_registry_extension(extension, &installed).has_update);
    }

    #[tokio::test]
    async fn reads_workspace_recommendations_and_deduplicates_ids() {
        let temporary = tempfile::tempdir().unwrap();
        let vscode_dir = temporary.path().join(".vscode");
        tokio::fs::create_dir_all(&vscode_dir).await.unwrap();
        tokio::fs::write(
            vscode_dir.join("extensions.json"),
            r#"{"recommendations":["sample.publisher"," sample.publisher "],"unwantedRecommendations":["other.publisher"]}"#,
        )
        .await
        .unwrap();

        let recommendations = extension_get_workspace_recommendations(
            temporary.path().to_string_lossy().into_owned(),
        )
        .await
        .unwrap();
        assert_eq!(recommendations.recommendations, ["sample.publisher"]);
        assert_eq!(
            recommendations.unwanted_recommendations,
            ["other.publisher"]
        );
    }

    #[tokio::test]
    async fn missing_workspace_recommendations_are_empty() {
        let temporary = tempfile::tempdir().unwrap();

        let recommendations = extension_get_workspace_recommendations(
            temporary.path().to_string_lossy().into_owned(),
        )
        .await
        .unwrap();
        assert!(recommendations.recommendations.is_empty());
        assert!(recommendations.unwanted_recommendations.is_empty());
    }

    #[tokio::test]
    async fn rejects_invalid_workspace_recommendations() {
        let temporary = tempfile::tempdir().unwrap();
        let vscode_dir = temporary.path().join(".vscode");
        tokio::fs::create_dir_all(&vscode_dir).await.unwrap();
        let recommendations_file = vscode_dir.join("extensions.json");

        tokio::fs::write(&recommendations_file, "{").await.unwrap();
        assert!(extension_get_workspace_recommendations(
            temporary.path().to_string_lossy().into_owned()
        )
        .await
        .is_err());

        tokio::fs::write(
            &recommendations_file,
            r#"{"recommendations":["../outside.extension"]}"#,
        )
        .await
        .unwrap();
        assert!(extension_get_workspace_recommendations(
            temporary.path().to_string_lossy().into_owned()
        )
        .await
        .is_err());
        assert!(extension_get_workspace_recommendations(
            recommendations_file.to_string_lossy().into_owned()
        )
        .await
        .is_err());
    }

    #[test]
    fn extracts_a_valid_vsix_and_checks_its_identity() {
        let temporary = tempfile::tempdir().unwrap();
        let package = temporary.path().join("sample.vsix");
        let output = temporary.path().join("output");
        create_vsix(
            &package,
            &[(
                "extension/package.json",
                br#"{"publisher":"rust-lang","name":"rust-analyzer","version":"0.4.0","engines":{"vscode":"^1.80.0"}}"#,
            )],
        );

        let extracted = extract_vsix(&package, &output, Some("rust-lang.rust-analyzer")).unwrap();
        assert_eq!(extracted.0, "rust-lang");
        assert!(output.join("package.json").is_file());
    }

    #[test]
    fn rejects_vsix_entries_that_escape_the_extension_folder() {
        let temporary = tempfile::tempdir().unwrap();
        let package = temporary.path().join("unsafe.vsix");
        let output = temporary.path().join("output");
        create_vsix(
            &package,
            &[(
                "../package.json",
                br#"{"publisher":"x","name":"y","version":"1.0.0","engines":{"vscode":"^1.0.0"}}"#,
            )],
        );

        assert!(extract_vsix(&package, &output, None).is_err());
    }
}
