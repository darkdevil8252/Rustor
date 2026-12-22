use anyhow::Result;
use ignore::WalkBuilder;
use notify::{Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::mpsc;
use tauri::{AppHandle, Emitter};
use tokio::fs;
use tokio::io::AsyncReadExt;

const PEEK_BUFFER_SIZE: usize = 8192;
const MAX_BINARY_PREVIEW_BYTES: usize = 64 * 1024;
const MAX_TEXT_FILE_BYTES: u64 = 50 * 1024 * 1024;

const CP1252_80_TO_9F: [char; 32] = [
    '\u{20AC}', '\u{FFFD}', '\u{201A}', '\u{0192}', '\u{201E}', '\u{2026}', '\u{2020}', '\u{2021}',
    '\u{02C6}', '\u{2030}', '\u{0160}', '\u{2039}', '\u{0152}', '\u{FFFD}', '\u{017D}', '\u{FFFD}',
    '\u{FFFD}', '\u{2018}', '\u{2019}', '\u{201C}', '\u{201D}', '\u{2022}', '\u{2013}', '\u{2014}',
    '\u{02DC}', '\u{2122}', '\u{0161}', '\u{203A}', '\u{0153}', '\u{FFFD}', '\u{017E}', '\u{0178}',
];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum DetectedEncoding {
    Utf8 { bom_len: usize },
    Utf16Le { bom_len: usize },
    Utf16Be { bom_len: usize },
    Utf32Le { bom_len: usize },
    Utf32Be { bom_len: usize },
    Binary,
}

fn detect_encoding(sample: &[u8]) -> DetectedEncoding {
    if sample.len() >= 4 && sample.starts_with(&[0xFF, 0xFE, 0x00, 0x00]) {
        return DetectedEncoding::Utf32Le { bom_len: 4 };
    }
    if sample.len() >= 4 && sample.starts_with(&[0x00, 0x00, 0xFE, 0xFF]) {
        return DetectedEncoding::Utf32Be { bom_len: 4 };
    }
    if sample.starts_with(&[0xEF, 0xBB, 0xBF]) {
        return DetectedEncoding::Utf8 { bom_len: 3 };
    }
    if sample.starts_with(&[0xFF, 0xFE]) {
        return DetectedEncoding::Utf16Le { bom_len: 2 };
    }
    if sample.starts_with(&[0xFE, 0xFF]) {
        return DetectedEncoding::Utf16Be { bom_len: 2 };
    }

    // Strict heuristic for BOM-less UTF-16 text before treating NUL bytes as binary:
    // Must be even-length, contain no U+0000 NUL characters, and consist of valid text code units.
    if sample.len() >= 16 && sample.len() % 2 == 0 {
        let pairs = sample.len() / 2;
        let mut le_ascii = 0usize;
        let mut be_ascii = 0usize;
        let mut has_null_char = false;

        for chunk in sample.chunks_exact(2) {
            if chunk[0] == 0 && chunk[1] == 0 {
                has_null_char = true;
                break;
            }
            if chunk[1] == 0
                && (matches!(chunk[0], b'\t' | b'\n' | b'\r') || (0x20..=0x7E).contains(&chunk[0]))
            {
                le_ascii += 1;
            }
            if chunk[0] == 0
                && (matches!(chunk[1], b'\t' | b'\n' | b'\r') || (0x20..=0x7E).contains(&chunk[1]))
            {
                be_ascii += 1;
            }
        }

        if !has_null_char {
            if le_ascii * 10 >= pairs * 8 {
                return DetectedEncoding::Utf16Le { bom_len: 0 };
            }
            if be_ascii * 10 >= pairs * 8 {
                return DetectedEncoding::Utf16Be { bom_len: 0 };
            }
        }
    }

    if sample.contains(&0) {
        return DetectedEncoding::Binary;
    }

    DetectedEncoding::Utf8 { bom_len: 0 }
}

fn decode_utf8_or_cp1252(bytes: &[u8]) -> String {
    if let Ok(valid) = std::str::from_utf8(bytes) {
        return valid.to_string();
    }

    let mut out = String::with_capacity(bytes.len());
    let mut remaining = bytes;
    while !remaining.is_empty() {
        match std::str::from_utf8(remaining) {
            Ok(valid) => {
                out.push_str(valid);
                break;
            }
            Err(err) => {
                let valid_len = err.valid_up_to();
                if valid_len > 0 {
                    if let Ok(valid_prefix) = std::str::from_utf8(&remaining[..valid_len]) {
                        out.push_str(valid_prefix);
                    }
                }
                let invalid_byte = remaining[valid_len];
                let mapped = match invalid_byte {
                    0x80..=0x9F => CP1252_80_TO_9F[(invalid_byte - 0x80) as usize],
                    b => char::from(b),
                };
                out.push(mapped);
                remaining = &remaining[valid_len + 1..];
            }
        }
    }
    out
}

/// Safely decode raw file bytes into a valid Rust UTF-8 `String` without ever failing
/// with `"stream did not contain valid UTF-8"`.
pub fn decode_text_bytes(bytes: &[u8]) -> String {
    match detect_encoding(bytes) {
        DetectedEncoding::Utf8 { bom_len } => decode_utf8_or_cp1252(&bytes[bom_len..]),
        DetectedEncoding::Utf16Le { bom_len } => {
            let body = &bytes[bom_len..];
            let units: Vec<u16> = body
                .chunks_exact(2)
                .map(|chunk| u16::from_le_bytes([chunk[0], chunk[1]]))
                .collect();
            String::from_utf16_lossy(&units)
        }
        DetectedEncoding::Utf16Be { bom_len } => {
            let body = &bytes[bom_len..];
            let units: Vec<u16> = body
                .chunks_exact(2)
                .map(|chunk| u16::from_be_bytes([chunk[0], chunk[1]]))
                .collect();
            String::from_utf16_lossy(&units)
        }
        DetectedEncoding::Utf32Le { bom_len } => {
            let body = &bytes[bom_len..];
            body.chunks_exact(4)
                .map(|chunk| {
                    char::from_u32(u32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]))
                        .unwrap_or('\u{FFFD}')
                })
                .collect()
        }
        DetectedEncoding::Utf32Be { bom_len } => {
            let body = &bytes[bom_len..];
            body.chunks_exact(4)
                .map(|chunk| {
                    char::from_u32(u32::from_be_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]))
                        .unwrap_or('\u{FFFD}')
                })
                .collect()
        }
        DetectedEncoding::Binary => String::from_utf8_lossy(bytes).into_owned(),
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SearchMatch {
    pub line: usize,
    pub column: usize,
    pub text: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FileSearchResult {
    pub path: String,
    pub matches: Vec<SearchMatch>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FileNode {
    pub path: String,
    pub name: String,
    pub is_directory: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub children: Option<Vec<FileNode>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub expanded: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub git_status: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub size: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub modified: Option<u64>,
}

pub async fn get_file_tree(root_path: String) -> Result<Vec<FileNode>> {
    let root = PathBuf::from(&root_path);
    build_tree(&root, &root, 0).await
}

fn build_tree<'a>(
    root: &'a Path,
    current: &'a Path,
    depth: usize,
) -> std::pin::Pin<Box<dyn std::future::Future<Output = Result<Vec<FileNode>>> + Send + 'a>> {
    Box::pin(async move {
        if depth > 3 {
            return Ok(vec![]);
        }

        let mut entries = Vec::new();
        let mut dir_entries = fs::read_dir(current).await?;

        while let Some(entry) = dir_entries.next_entry().await? {
            let path = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();

            // Skip hidden files and common ignore patterns
            if name.starts_with('.') && name != ".gitignore" && name != ".git" {
                continue;
            }
            if matches!(
                name.as_str(),
                "node_modules" | "target" | "dist" | "build" | ".git"
            ) {
                continue;
            }

            let metadata = entry.metadata().await?;
            let is_directory = metadata.is_dir();

            let mut node = FileNode {
                path: path.to_string_lossy().to_string(),
                name,
                is_directory,
                children: None,
                expanded: Some(false),
                git_status: None,
                size: if !is_directory {
                    Some(metadata.len())
                } else {
                    None
                },
                modified: metadata
                    .modified()
                    .ok()
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map(|d| d.as_secs()),
            };

            if is_directory {
                node.children = Some(build_tree(root, &path, depth + 1).await?);
            }

            entries.push(node);
        }

        // Sort: directories first, then files, both alphabetically
        entries.sort_by(|a, b| match (a.is_directory, b.is_directory) {
            (true, false) => std::cmp::Ordering::Less,
            (false, true) => std::cmp::Ordering::Greater,
            _ => a.name.to_lowercase().cmp(&b.name.to_lowercase()),
        });

        Ok(entries)
    })
}

pub async fn read_file(path: String) -> Result<String> {
    let mut file = fs::File::open(&path).await?;
    let metadata = file.metadata().await?;
    let file_len = metadata.len();

    let initial_cap = (file_len.min(PEEK_BUFFER_SIZE as u64)) as usize;
    let mut buffer = Vec::with_capacity(initial_cap);
    let mut chunk = [0u8; 4096];

    while buffer.len() < PEEK_BUFFER_SIZE {
        let to_read = (PEEK_BUFFER_SIZE - buffer.len()).min(chunk.len());
        let bytes_read = file.read(&mut chunk[..to_read]).await?;
        if bytes_read == 0 {
            break;
        }
        buffer.extend_from_slice(&chunk[..bytes_read]);
    }

    let encoding = detect_encoding(&buffer);
    if encoding == DetectedEncoding::Binary {
        // Cap binary reads so large binaries (e.g. .pdb, .exe, .7z) never stall or OOM,
        // and never fail with "stream did not contain valid UTF-8".
        while buffer.len() < MAX_BINARY_PREVIEW_BYTES {
            let to_read = (MAX_BINARY_PREVIEW_BYTES - buffer.len()).min(chunk.len());
            let bytes_read = file.read(&mut chunk[..to_read]).await?;
            if bytes_read == 0 {
                break;
            }
            buffer.extend_from_slice(&chunk[..bytes_read]);
        }
        return Ok(String::from_utf8_lossy(&buffer).into_owned());
    }

    if file_len > MAX_TEXT_FILE_BYTES {
        anyhow::bail!("File exceeds maximum supported editor size (50 MB)");
    }

    file.read_to_end(&mut buffer).await?;
    Ok(decode_text_bytes(&buffer))
}

pub async fn search_in_files(
    root_path: String,
    query: String,
    case_sensitive: bool,
) -> Result<Vec<FileSearchResult>> {
    if query.is_empty() {
        return Ok(vec![]);
    }

    tokio::task::spawn_blocking(move || {
        let mut results = Vec::new();
        let needle = if case_sensitive {
            query.clone()
        } else {
            query.to_lowercase()
        };

        let walker = WalkBuilder::new(&root_path)
            .hidden(false)
            .git_ignore(true)
            .filter_entry(|entry| {
                let name = entry.file_name().to_string_lossy();
                !matches!(
                    name.as_ref(),
                    ".git" | "node_modules" | "target" | "dist" | "build"
                )
            })
            .build();

        for entry in walker.flatten() {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let Ok(meta) = entry.metadata() else {
                continue;
            };
            if meta.len() > 2 * 1024 * 1024 {
                continue;
            }
            let Ok(bytes) = std::fs::read(path) else {
                continue;
            };
            if detect_encoding(&bytes[..bytes.len().min(PEEK_BUFFER_SIZE)])
                == DetectedEncoding::Binary
            {
                continue;
            }

            let text = decode_text_bytes(&bytes);
            let mut file_matches = Vec::new();
            for (idx, line) in text.lines().enumerate() {
                let haystack = if case_sensitive {
                    std::borrow::Cow::Borrowed(line)
                } else {
                    std::borrow::Cow::Owned(line.to_lowercase())
                };
                if let Some(byte_pos) = haystack.find(&needle) {
                    let col = haystack[..byte_pos].chars().count() + 1;
                    file_matches.push(SearchMatch {
                        line: idx + 1,
                        column: col,
                        text: line.chars().take(240).collect(),
                    });
                    if file_matches.len() >= 100 {
                        break;
                    }
                }
            }

            if !file_matches.is_empty() {
                results.push(FileSearchResult {
                    path: path.to_string_lossy().to_string(),
                    matches: file_matches,
                });
                if results.len() >= 200 {
                    break;
                }
            }
        }

        Ok(results)
    })
    .await?
}

pub async fn replace_in_files(
    root_path: String,
    query: String,
    replacement: String,
    case_sensitive: bool,
) -> Result<usize> {
    if query.is_empty() {
        return Ok(0);
    }

    let search_results = search_in_files(root_path, query.clone(), case_sensitive).await?;
    let mut replaced_files = 0usize;

    for file_res in search_results {
        let Ok(bytes) = fs::read(&file_res.path).await else {
            continue;
        };
        if detect_encoding(&bytes[..bytes.len().min(PEEK_BUFFER_SIZE)]) == DetectedEncoding::Binary
        {
            continue;
        }
        let content = decode_text_bytes(&bytes);
        let updated = if case_sensitive {
            content.replace(&query, &replacement)
        } else {
            replace_case_insensitive(&content, &query, &replacement)
        };
        if updated != content {
            fs::write(&file_res.path, updated).await?;
            replaced_files += 1;
        }
    }

    Ok(replaced_files)
}

fn replace_case_insensitive(source: &str, query: &str, replacement: &str) -> String {
    let lower_source = source.to_lowercase();
    let lower_query = query.to_lowercase();
    if lower_source.len() != source.len() || lower_query.is_empty() {
        // Safe char-by-char fallback when Unicode lowercase changes byte length
        return source.replace(query, replacement);
    }

    let mut result = String::with_capacity(source.len());
    let mut last_end = 0usize;
    for (idx, _) in lower_source.match_indices(&lower_query) {
        if source.is_char_boundary(idx) && source.is_char_boundary(idx + lower_query.len()) {
            result.push_str(&source[last_end..idx]);
            result.push_str(replacement);
            last_end = idx + lower_query.len();
        }
    }
    result.push_str(&source[last_end..]);
    result
}

pub async fn write_file(path: String, content: String) -> Result<()> {
    let path_buf = PathBuf::from(&path);
    if let Some(parent) = path_buf.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent).await?;
        }
    }
    fs::write(&path_buf, content).await?;
    Ok(())
}

pub async fn create_file(path: String) -> Result<()> {
    let path = PathBuf::from(&path);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).await?;
    }
    fs::write(&path, "").await?;
    Ok(())
}

pub async fn create_directory(path: String) -> Result<()> {
    fs::create_dir_all(path).await?;
    Ok(())
}

pub async fn delete_file(path: String) -> Result<()> {
    let path = PathBuf::from(&path);
    if path.is_dir() {
        fs::remove_dir_all(&path).await?;
    } else {
        fs::remove_file(&path).await?;
    }
    Ok(())
}

pub async fn rename_file(old_path: String, new_path: String) -> Result<()> {
    fs::rename(&old_path, &new_path).await?;
    Ok(())
}

pub struct WatcherState {
    watcher: std::sync::Mutex<Option<RecommendedWatcher>>,
    watched_path: std::sync::Mutex<Option<PathBuf>>,
}

impl Default for WatcherState {
    fn default() -> Self {
        Self {
            watcher: std::sync::Mutex::new(None),
            watched_path: std::sync::Mutex::new(None),
        }
    }
}

pub fn watch_directory(
    app_handle: AppHandle,
    state: &WatcherState,
    root_path: String,
) -> Result<()> {
    let target = PathBuf::from(&root_path);
    if !target.is_dir() {
        anyhow::bail!("Directory does not exist: {}", target.display());
    }

    let mut watcher_guard = state
        .watcher
        .lock()
        .map_err(|_| anyhow::anyhow!("Watcher lock poisoned"))?;
    let mut path_guard = state
        .watched_path
        .lock()
        .map_err(|_| anyhow::anyhow!("Watched path lock poisoned"))?;

    // Initialize watcher lazily on first call
    if watcher_guard.is_none() {
        let (tx, rx) = mpsc::channel::<Result<Event, notify::Error>>();
        let watcher = RecommendedWatcher::new(tx, notify::Config::default())?;
        *watcher_guard = Some(watcher);

        let handle = app_handle.clone();
        std::thread::spawn(move || {
            for res in rx {
                if let Ok(event) = res {
                    if matches!(
                        event.kind,
                        EventKind::Create(_) | EventKind::Modify(_) | EventKind::Remove(_)
                    ) {
                        let _ = handle.emit("file-changed", ());
                    }
                }
            }
        });
    }

    if let Some(watcher) = watcher_guard.as_mut() {
        if let Some(prev) = path_guard.take() {
            let _ = watcher.unwatch(&prev);
        }
        watcher.watch(&target, RecursiveMode::Recursive)?;
        *path_guard = Some(target);
    }

    Ok(())
}

pub async fn start_watcher(app_handle: AppHandle) -> Result<()> {
    let (tx, rx) = mpsc::channel::<Result<Event, notify::Error>>();

    let mut watcher = RecommendedWatcher::new(tx, notify::Config::default())?;

    // We'll watch the current working directory initially
    // In practice, this should watch the workspace root
    let current_dir = std::env::current_dir()?;
    watcher.watch(&current_dir, RecursiveMode::Recursive)?;

    tauri::async_runtime::spawn(async move {
        for res in rx {
            match res {
                Ok(event) => {
                    if matches!(
                        event.kind,
                        EventKind::Create(_) | EventKind::Modify(_) | EventKind::Remove(_)
                    ) {
                        let _ = app_handle.emit("file-changed", ());
                    }
                }
                Err(e) => {
                    tracing::error!("File watcher error: {}", e);
                }
            }
        }
    });

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;
    use tokio::fs;

    async fn create_test_structure(temp_dir: &TempDir) -> std::io::Result<()> {
        // Create test directory structure
        fs::create_dir_all(temp_dir.path().join("src")).await?;
        fs::create_dir_all(temp_dir.path().join("tests")).await?;
        fs::create_dir_all(temp_dir.path().join("src/nested")).await?;

        fs::write(temp_dir.path().join("README.md"), "# Test Project").await?;
        fs::write(temp_dir.path().join("src/main.rs"), "fn main() {}").await?;
        fs::write(temp_dir.path().join("src/lib.rs"), "pub mod nested;").await?;
        fs::write(
            temp_dir.path().join("src/nested/mod.rs"),
            "// nested module",
        )
        .await?;
        fs::write(temp_dir.path().join("tests/integration_test.rs"), "// test").await?;
        fs::write(temp_dir.path().join(".gitignore"), "target\n").await?;

        Ok(())
    }

    #[tokio::test]
    async fn test_get_file_tree_basic() {
        let temp_dir = TempDir::new().unwrap();
        create_test_structure(&temp_dir).await.unwrap();

        let tree = get_file_tree(temp_dir.path().to_string_lossy().to_string())
            .await
            .unwrap();

        // Should have 4 top-level entries: README.md, src/, tests/, .gitignore
        assert_eq!(tree.len(), 4);

        // Check directories come first
        assert!(tree[0].is_directory); // src/
        assert!(tree[1].is_directory); // tests/
        assert!(!tree[2].is_directory); // README.md
        assert!(!tree[3].is_directory); // .gitignore

        // Check names
        let names: Vec<&str> = tree.iter().map(|n| n.name.as_str()).collect();
        assert!(names.contains(&"src"));
        assert!(names.contains(&"tests"));
        assert!(names.contains(&"README.md"));
        assert!(names.contains(&".gitignore"));
    }

    #[tokio::test]
    async fn test_get_file_tree_nested() {
        let temp_dir = TempDir::new().unwrap();
        create_test_structure(&temp_dir).await.unwrap();

        let tree = get_file_tree(temp_dir.path().to_string_lossy().to_string())
            .await
            .unwrap();

        // Find src directory
        let src = tree.iter().find(|n| n.name == "src").unwrap();
        assert!(src.is_directory);
        assert!(src.children.is_some());

        let src_children = src.children.as_ref().unwrap();
        assert_eq!(src_children.len(), 3); // main.rs, lib.rs, nested/

        // Check nested directory
        let nested = src_children.iter().find(|n| n.name == "nested").unwrap();
        assert!(nested.is_directory);
        assert!(nested.children.is_some());
        assert_eq!(nested.children.as_ref().unwrap().len(), 1); // mod.rs
    }

    #[tokio::test]
    async fn test_get_file_tree_ignores_hidden() {
        let temp_dir = TempDir::new().unwrap();
        create_test_structure(&temp_dir).await.unwrap();

        // Create hidden files that should be ignored
        fs::write(temp_dir.path().join(".hidden"), "hidden")
            .await
            .unwrap();
        fs::create_dir_all(temp_dir.path().join(".hidden_dir"))
            .await
            .unwrap();
        fs::write(temp_dir.path().join(".hidden_dir/file.txt"), "content")
            .await
            .unwrap();

        let tree = get_file_tree(temp_dir.path().to_string_lossy().to_string())
            .await
            .unwrap();

        let names: Vec<&str> = tree.iter().map(|n| n.name.as_str()).collect();
        assert!(!names.contains(&".hidden"));
        assert!(!names.contains(&".hidden_dir"));
    }

    #[tokio::test]
    async fn test_get_file_tree_ignores_node_modules() {
        let temp_dir = TempDir::new().unwrap();
        create_test_structure(&temp_dir).await.unwrap();

        fs::create_dir_all(temp_dir.path().join("node_modules/some-package"))
            .await
            .unwrap();
        fs::write(
            temp_dir.path().join("node_modules/some-package/index.js"),
            "module",
        )
        .await
        .unwrap();

        let tree = get_file_tree(temp_dir.path().to_string_lossy().to_string())
            .await
            .unwrap();

        let names: Vec<&str> = tree.iter().map(|n| n.name.as_str()).collect();
        assert!(!names.contains(&"node_modules"));
    }

    #[tokio::test]
    async fn test_read_write_file() {
        let temp_dir = TempDir::new().unwrap();
        let file_path = temp_dir.path().join("test.txt");
        let content = "Hello, World!";

        // Write file
        write_file(file_path.to_string_lossy().to_string(), content.to_string())
            .await
            .unwrap();

        // Read file
        let read_content = read_file(file_path.to_string_lossy().to_string())
            .await
            .unwrap();
        assert_eq!(read_content, content);
    }

    #[tokio::test]
    async fn test_create_file() {
        let temp_dir = TempDir::new().unwrap();
        let file_path = temp_dir.path().join("new_file.txt");

        create_file(file_path.to_string_lossy().to_string())
            .await
            .unwrap();

        assert!(file_path.exists());
        let content = fs::read_to_string(&file_path).await.unwrap();
        assert_eq!(content, "");
    }

    #[tokio::test]
    async fn test_create_directory() {
        let temp_dir = TempDir::new().unwrap();
        let directory_path = temp_dir.path().join("new_folder");

        create_directory(directory_path.to_string_lossy().to_string())
            .await
            .unwrap();

        assert!(directory_path.is_dir());
    }

    #[tokio::test]
    async fn test_create_file_with_parent_dirs() {
        let temp_dir = TempDir::new().unwrap();
        let file_path = temp_dir.path().join("deep/nested/path/file.txt");

        create_file(file_path.to_string_lossy().to_string())
            .await
            .unwrap();

        assert!(file_path.exists());
    }

    #[tokio::test]
    async fn test_delete_file() {
        let temp_dir = TempDir::new().unwrap();
        let file_path = temp_dir.path().join("to_delete.txt");
        fs::write(&file_path, "content").await.unwrap();

        delete_file(file_path.to_string_lossy().to_string())
            .await
            .unwrap();

        assert!(!file_path.exists());
    }

    #[tokio::test]
    async fn test_delete_directory() {
        let temp_dir = TempDir::new().unwrap();
        let dir_path = temp_dir.path().join("to_delete_dir");
        fs::create_dir_all(&dir_path).await.unwrap();
        fs::write(dir_path.join("file.txt"), "content")
            .await
            .unwrap();

        delete_file(dir_path.to_string_lossy().to_string())
            .await
            .unwrap();

        assert!(!dir_path.exists());
    }

    #[tokio::test]
    async fn test_rename_file() {
        let temp_dir = TempDir::new().unwrap();
        let old_path = temp_dir.path().join("old_name.txt");
        let new_path = temp_dir.path().join("new_name.txt");
        fs::write(&old_path, "content").await.unwrap();

        rename_file(
            old_path.to_string_lossy().to_string(),
            new_path.to_string_lossy().to_string(),
        )
        .await
        .unwrap();

        assert!(!old_path.exists());
        assert!(new_path.exists());
        let content = fs::read_to_string(&new_path).await.unwrap();
        assert_eq!(content, "content");
    }

    #[tokio::test]
    async fn test_file_node_serialization() {
        let node = FileNode {
            path: "/test/path".to_string(),
            name: "test.txt".to_string(),
            is_directory: false,
            children: None,
            expanded: Some(false),
            git_status: Some("modified".to_string()),
            size: Some(100),
            modified: Some(1234567890),
        };

        let json = serde_json::to_string(&node).unwrap();
        let deserialized: FileNode = serde_json::from_str(&json).unwrap();

        assert_eq!(node.path, deserialized.path);
        assert_eq!(node.name, deserialized.name);
        assert_eq!(node.is_directory, deserialized.is_directory);
        assert_eq!(node.git_status, deserialized.git_status);
        assert_eq!(node.size, deserialized.size);
        assert_eq!(node.modified, deserialized.modified);
    }

    #[tokio::test]
    async fn test_read_file_utf8_bom() {
        let temp_dir = TempDir::new().unwrap();
        let file_path = temp_dir.path().join("bom.txt");
        let mut bytes = vec![0xEF, 0xBB, 0xBF];
        bytes.extend_from_slice(b"Hello UTF-8 BOM");
        fs::write(&file_path, bytes).await.unwrap();

        let content = read_file(file_path.to_string_lossy().to_string())
            .await
            .unwrap();
        assert_eq!(content, "Hello UTF-8 BOM");
    }

    #[tokio::test]
    async fn test_read_file_utf16_le() {
        let temp_dir = TempDir::new().unwrap();
        let file_path = temp_dir.path().join("utf16le.ps1");
        let text = "Write-Host 'Hello UTF-16'";
        let mut bytes = vec![0xFF, 0xFE];
        for unit in text.encode_utf16() {
            bytes.extend_from_slice(&unit.to_le_bytes());
        }
        fs::write(&file_path, bytes).await.unwrap();

        let content = read_file(file_path.to_string_lossy().to_string())
            .await
            .unwrap();
        assert_eq!(content, text);
    }

    #[tokio::test]
    async fn test_read_file_non_utf8_cp1252_never_errors() {
        let temp_dir = TempDir::new().unwrap();
        let file_path = temp_dir.path().join("legacy.txt");
        // 0x93 and 0x94 are Windows-1252 smart quotes, invalid in UTF-8
        let bytes = vec![
            b'H', b'i', b' ', 0x93, b'R', b'u', b's', b't', 0x94, b' ', 0xE9,
        ];
        fs::write(&file_path, bytes).await.unwrap();

        let content = read_file(file_path.to_string_lossy().to_string())
            .await
            .unwrap();
        assert_eq!(content, "Hi \u{201C}Rust\u{201D} \u{00E9}");
    }

    #[tokio::test]
    async fn test_read_file_binary_stream_never_errors_with_invalid_utf8() {
        let temp_dir = TempDir::new().unwrap();
        let file_path = temp_dir.path().join("sample.pdb");
        let bytes = vec![b'M', b'S', b'F', 0x00, 0xFF, 0xFE, 0x80, 0x00, 0x9F];
        fs::write(&file_path, bytes).await.unwrap();

        let result = read_file(file_path.to_string_lossy().to_string()).await;
        assert!(result.is_ok());
        assert!(result.unwrap().contains('\0'));
    }

    #[tokio::test]
    async fn test_search_and_replace_in_files() {
        let temp_dir = TempDir::new().unwrap();
        fs::write(
            temp_dir.path().join("a.rs"),
            "fn hello() {\n    println!(\"Hello\");\n}",
        )
        .await
        .unwrap();
        // Also put a binary file in workspace to ensure search skips it without UTF-8 errors
        fs::write(
            temp_dir.path().join("bin.pdb"),
            vec![0x00, 0xFF, 0xFE, 0x81],
        )
        .await
        .unwrap();

        let root = temp_dir.path().to_string_lossy().to_string();
        let matches = search_in_files(root.clone(), "hello".to_string(), false)
            .await
            .unwrap();
        assert_eq!(matches.len(), 1);
        assert_eq!(matches[0].matches.len(), 2);

        let replaced = replace_in_files(root, "Hello".to_string(), "Rustor".to_string(), true)
            .await
            .unwrap();
        assert_eq!(replaced, 1);
        let updated = fs::read_to_string(temp_dir.path().join("a.rs"))
            .await
            .unwrap();
        assert!(updated.contains("Rustor"));
    }
}
