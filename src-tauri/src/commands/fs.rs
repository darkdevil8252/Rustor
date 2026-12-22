use crate::file_system::{
    create_directory as fs_create_directory, create_file as fs_create_file,
    delete_file as fs_delete_file, get_file_tree as fs_get_file_tree, read_file as fs_read_file,
    rename_file as fs_rename_file, replace_in_files as fs_replace_in_files,
    search_in_files as fs_search_in_files, write_file as fs_write_file, FileNode, FileSearchResult,
};
use std::process::Command;
use tauri::command;

#[command]
pub async fn get_file_tree(root_path: String) -> Result<Vec<FileNode>, String> {
    fs_get_file_tree(root_path).await.map_err(|e| e.to_string())
}

#[command]
pub async fn read_file(path: String) -> Result<String, String> {
    fs_read_file(path).await.map_err(|e| e.to_string())
}

#[command]
pub async fn write_file(path: String, content: String) -> Result<(), String> {
    fs_write_file(path, content)
        .await
        .map_err(|e| e.to_string())
}

#[command]
pub async fn create_file(path: String) -> Result<(), String> {
    fs_create_file(path).await.map_err(|e| e.to_string())
}

#[command]
pub async fn create_directory(path: String) -> Result<(), String> {
    fs_create_directory(path).await.map_err(|e| e.to_string())
}

#[command]
pub async fn delete_file(path: String) -> Result<(), String> {
    fs_delete_file(path).await.map_err(|e| e.to_string())
}

#[command]
pub async fn rename_file(old_path: String, new_path: String) -> Result<(), String> {
    fs_rename_file(old_path, new_path)
        .await
        .map_err(|e| e.to_string())
}

#[command]
pub async fn search_in_files(
    root_path: String,
    query: String,
    case_sensitive: Option<bool>,
) -> Result<Vec<FileSearchResult>, String> {
    fs_search_in_files(root_path, query, case_sensitive.unwrap_or(false))
        .await
        .map_err(|e| e.to_string())
}

#[command]
pub async fn replace_in_files(
    root_path: String,
    query: String,
    replacement: String,
    case_sensitive: Option<bool>,
) -> Result<usize, String> {
    fs_replace_in_files(
        root_path,
        query,
        replacement,
        case_sensitive.unwrap_or(false),
    )
    .await
    .map_err(|e| e.to_string())
}

#[command]
pub async fn watch_directory(
    app_handle: tauri::AppHandle,
    state: tauri::State<'_, crate::file_system::WatcherState>,
    root_path: String,
) -> Result<(), String> {
    crate::file_system::watch_directory(app_handle, state.inner(), root_path)
        .map_err(|e| e.to_string())
}

#[command]
pub async fn reveal_in_explorer(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let path_buf = std::path::PathBuf::from(&path);
        Command::new("explorer")
            .args(["/select,", &path_buf.to_string_lossy()])
            .spawn()
            .map_err(|e| e.to_string())?;
    }

    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .args(["-R", &path])
            .spawn()
            .map_err(|e| e.to_string())?;
    }

    #[cfg(target_os = "linux")]
    {
        let path = std::path::PathBuf::from(&path);
        let parent = path.parent().unwrap_or(&path);
        Command::new("xdg-open")
            .arg(parent)
            .spawn()
            .map_err(|e| e.to_string())?;
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;
    use tokio::fs;

    async fn setup_test_dir() -> TempDir {
        let temp_dir = TempDir::new().unwrap();
        fs::create_dir_all(temp_dir.path().join("src"))
            .await
            .unwrap();
        fs::write(temp_dir.path().join("src/main.rs"), "fn main() {}")
            .await
            .unwrap();
        fs::write(temp_dir.path().join("README.md"), "# Test")
            .await
            .unwrap();
        temp_dir
    }

    #[tokio::test]
    async fn test_get_file_tree_command() {
        let temp_dir = setup_test_dir().await;
        let root_path = temp_dir.path().to_string_lossy().to_string();

        let result = get_file_tree(root_path).await;
        assert!(result.is_ok());

        let tree = result.unwrap();
        assert_eq!(tree.len(), 2); // src/, README.md
        assert!(tree.iter().any(|n| n.name == "src"));
        assert!(tree.iter().any(|n| n.name == "README.md"));
    }

    #[tokio::test]
    async fn test_read_file_command() {
        let temp_dir = setup_test_dir().await;
        let file_path = temp_dir
            .path()
            .join("README.md")
            .to_string_lossy()
            .to_string();

        let result = read_file(file_path).await;
        assert!(result.is_ok());
        assert_eq!(result.unwrap(), "# Test");
    }

    #[tokio::test]
    async fn test_read_nonexistent_file_command() {
        let temp_dir = setup_test_dir().await;
        let file_path = temp_dir
            .path()
            .join("nonexistent.txt")
            .to_string_lossy()
            .to_string();

        let result = read_file(file_path).await;
        assert!(result.is_err());
    }

    #[tokio::test]
    async fn test_write_file_command() {
        let temp_dir = TempDir::new().unwrap();
        let file_path = temp_dir
            .path()
            .join("new_file.txt")
            .to_string_lossy()
            .to_string();
        let content = "New content";

        let result = write_file(file_path.clone(), content.to_string()).await;
        assert!(result.is_ok());

        let read_content = read_file(file_path).await.unwrap();
        assert_eq!(read_content, content);
    }

    #[tokio::test]
    async fn test_create_file_command() {
        let temp_dir = TempDir::new().unwrap();
        let file_path = temp_dir
            .path()
            .join("created.txt")
            .to_string_lossy()
            .to_string();

        let result = create_file(file_path.clone()).await;
        assert!(result.is_ok());

        let read_content = read_file(file_path).await.unwrap();
        assert_eq!(read_content, "");
    }

    #[tokio::test]
    async fn test_delete_file_command() {
        let temp_dir = TempDir::new().unwrap();
        let file_path = temp_dir
            .path()
            .join("to_delete.txt")
            .to_string_lossy()
            .to_string();
        fs::write(&file_path, "content").await.unwrap();

        let result = delete_file(file_path.clone()).await;
        assert!(result.is_ok());

        let read_result = read_file(file_path).await;
        assert!(read_result.is_err());
    }

    #[tokio::test]
    async fn test_rename_file_command() {
        let temp_dir = TempDir::new().unwrap();
        let old_path = temp_dir
            .path()
            .join("old.txt")
            .to_string_lossy()
            .to_string();
        let new_path = temp_dir
            .path()
            .join("new.txt")
            .to_string_lossy()
            .to_string();
        fs::write(&old_path, "content").await.unwrap();

        let result = rename_file(old_path.clone(), new_path.clone()).await;
        assert!(result.is_ok());

        let read_old = read_file(old_path).await;
        assert!(read_old.is_err());

        let read_new = read_file(new_path).await.unwrap();
        assert_eq!(read_new, "content");
    }
}
