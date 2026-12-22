use git2::{DiffOptions, Repository, StatusOptions};
use tauri::command;

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitStatusEntry {
    path: String,
    status: Vec<String>, // "staged", "unstaged", "untracked"
}

/// A single source-control change, shaped for the frontend Sidebar panel.
/// `status` is the area ("staged" | "unstaged"); `git_status` is the change type.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitChange {
    path: String,
    status: String,
    git_status: String,
}

#[command]
pub async fn get_git_status(path: String) -> Result<Vec<GitStatusEntry>, String> {
    let repo = Repository::open(&path).map_err(|e| e.to_string())?;
    let mut statuses = Vec::new();

    let mut opts = StatusOptions::new();
    opts.include_untracked(true);
    opts.recurse_untracked_dirs(true);

    let status_list = repo.statuses(Some(&mut opts)).map_err(|e| e.to_string())?;

    for entry in status_list.iter() {
        let path = entry.path().unwrap_or("").to_string();
        if path.is_empty() {
            continue;
        }

        let mut status_vec = Vec::new();
        let status = entry.status();

        if status.intersects(
            git2::Status::INDEX_NEW
                | git2::Status::INDEX_MODIFIED
                | git2::Status::INDEX_DELETED
                | git2::Status::INDEX_RENAMED
                | git2::Status::INDEX_TYPECHANGE,
        ) {
            status_vec.push("staged".to_string());
        }
        if status.intersects(
            git2::Status::WT_NEW
                | git2::Status::WT_MODIFIED
                | git2::Status::WT_DELETED
                | git2::Status::WT_RENAMED
                | git2::Status::WT_TYPECHANGE,
        ) {
            status_vec.push("unstaged".to_string());
        }
        if status.contains(git2::Status::WT_NEW) && !status.intersects(git2::Status::INDEX_NEW) {
            status_vec.push("untracked".to_string());
        }

        if !status_vec.is_empty() {
            statuses.push(GitStatusEntry {
                path,
                status: status_vec,
            });
        }
    }

    Ok(statuses)
}

#[command]
pub async fn get_git_diff(
    path: String,
    _file_path: String,
    staged: Option<bool>,
) -> Result<String, String> {
    let repo = Repository::open(&path).map_err(|e| e.to_string())?;
    let staged = staged.unwrap_or(false);

    let mut diff_opts = DiffOptions::new();
    diff_opts.context_lines(3);

    let diff = if staged {
        let head = repo.head().map_err(|e| e.to_string())?;
        let tree = head.peel_to_tree().map_err(|e| e.to_string())?;
        let mut index = repo.index().map_err(|e| e.to_string())?;
        let index_tree = repo
            .find_tree(index.write_tree().map_err(|e| e.to_string())?)
            .map_err(|e| e.to_string())?;

        repo.diff_tree_to_tree(Some(&tree), Some(&index_tree), Some(&mut diff_opts))
            .map_err(|e| e.to_string())?
    } else {
        let head = repo.head().map_err(|e| e.to_string())?;
        let tree = head.peel_to_tree().map_err(|e| e.to_string())?;

        repo.diff_tree_to_workdir_with_index(Some(&tree), Some(&mut diff_opts))
            .map_err(|e| e.to_string())?
    };

    let mut output = String::new();
    diff.print(git2::DiffFormat::Patch, |_delta, _hunk, line| {
        use std::str::from_utf8;
        let content = from_utf8(line.content()).unwrap_or("");
        output.push_str(content);
        true
    })
    .map_err(|e| e.to_string())?;

    Ok(output)
}

/// Map git2 index/worktree status flags to a human-readable change type.
fn staged_change_type(status: git2::Status) -> &'static str {
    if status.contains(git2::Status::INDEX_NEW) {
        "added"
    } else if status.contains(git2::Status::INDEX_DELETED) {
        "deleted"
    } else if status.contains(git2::Status::INDEX_RENAMED) {
        "renamed"
    } else if status.contains(git2::Status::INDEX_TYPECHANGE) {
        "modified"
    } else {
        "modified"
    }
}

fn unstaged_change_type(status: git2::Status) -> &'static str {
    if status.contains(git2::Status::WT_NEW) {
        "untracked"
    } else if status.contains(git2::Status::WT_DELETED) {
        "deleted"
    } else if status.contains(git2::Status::WT_RENAMED) {
        "renamed"
    } else if status.contains(git2::Status::WT_TYPECHANGE) {
        "modified"
    } else {
        "modified"
    }
}

/// Collect repository-relative paths for every status entry whose status
/// intersects `flags`.
///
/// This is used to expand the `"."` (stage / unstage / discard-all) shortcut
/// into the concrete set of paths it applies to, instead of relying on libgit2
/// pathspec matching for a literal `"."` (which is not guaranteed to match
/// every file the way the git CLI's `.` pathspec does).
fn collect_status_paths(repo: &Repository, flags: git2::Status) -> Result<Vec<String>, String> {
    let mut opts = StatusOptions::new();
    opts.include_untracked(true);
    opts.recurse_untracked_dirs(true);
    let status_list = repo.statuses(Some(&mut opts)).map_err(|e| e.to_string())?;

    let mut paths = Vec::new();
    for entry in status_list.iter() {
        if let Some(path) = entry.path() {
            if entry.status().intersects(flags) {
                paths.push(path.to_string());
            }
        }
    }
    Ok(paths)
}

/// Source-control status for the Sidebar panel.
/// Returns one entry per (path, area): a file with both staged and unstaged
/// changes appears twice, mirroring VS Code's "Staged Changes" / "Changes" split.
#[command]
pub async fn git_status(repo_path: String) -> Result<Vec<GitChange>, String> {
    let repo = Repository::open(&repo_path).map_err(|e| e.to_string())?;

    let mut opts = StatusOptions::new();
    opts.include_untracked(true);
    opts.recurse_untracked_dirs(true);

    let status_list = repo.statuses(Some(&mut opts)).map_err(|e| e.to_string())?;
    let mut changes = Vec::new();

    for entry in status_list.iter() {
        let path = entry.path().unwrap_or("").to_string();
        if path.is_empty() {
            continue;
        }
        let status = entry.status();

        let staged_flags = git2::Status::INDEX_NEW
            | git2::Status::INDEX_MODIFIED
            | git2::Status::INDEX_DELETED
            | git2::Status::INDEX_RENAMED
            | git2::Status::INDEX_TYPECHANGE;
        if status.intersects(staged_flags) {
            changes.push(GitChange {
                path: path.clone(),
                status: "staged".to_string(),
                git_status: staged_change_type(status).to_string(),
            });
        }

        let unstaged_flags = git2::Status::WT_NEW
            | git2::Status::WT_MODIFIED
            | git2::Status::WT_DELETED
            | git2::Status::WT_RENAMED
            | git2::Status::WT_TYPECHANGE;
        if status.intersects(unstaged_flags) {
            changes.push(GitChange {
                path: path.clone(),
                status: "unstaged".to_string(),
                git_status: unstaged_change_type(status).to_string(),
            });
        }
    }

    Ok(changes)
}

/// Current branch name (short form), e.g. "main".
#[command]
pub async fn git_branch(repo_path: String) -> Result<String, String> {
    let repo = Repository::open(&repo_path).map_err(|e| e.to_string())?;
    let head = repo.head().map_err(|e| e.to_string())?;
    Ok(head.shorthand().unwrap_or("HEAD").to_string())
}

/// Stage files. Passing ["."] stages every change in the repository.
#[command]
pub async fn git_add(repo_path: String, paths: Vec<String>) -> Result<(), String> {
    let repo = Repository::open(&repo_path).map_err(|e| e.to_string())?;
    let mut index = repo.index().map_err(|e| e.to_string())?;

    if paths.iter().any(|p| p == ".") {
        // Stage everything: walk the current status and add each path.
        let mut opts = StatusOptions::new();
        opts.include_untracked(true);
        opts.recurse_untracked_dirs(true);
        let status_list = repo.statuses(Some(&mut opts)).map_err(|e| e.to_string())?;
        for entry in status_list.iter() {
            if let Some(path) = entry.path() {
                index
                    .add_path(std::path::Path::new(path))
                    .map_err(|e| e.to_string())?;
            }
        }
    } else {
        for p in &paths {
            index
                .add_path(std::path::Path::new(p))
                .map_err(|e| e.to_string())?;
        }
    }

    index.write().map_err(|e| e.to_string())?;
    Ok(())
}

/// Unstage files (git reset HEAD -- <paths>). Passing ["."] unstages everything.
#[command]
pub async fn git_reset(repo_path: String, paths: Vec<String>) -> Result<(), String> {
    let repo = Repository::open(&repo_path).map_err(|e| e.to_string())?;

    // Expand the "." shortcut to the concrete set of staged paths.
    let targets: Vec<String> = if paths.iter().any(|p| p == ".") {
        let staged_flags = git2::Status::INDEX_NEW
            | git2::Status::INDEX_MODIFIED
            | git2::Status::INDEX_DELETED
            | git2::Status::INDEX_RENAMED
            | git2::Status::INDEX_TYPECHANGE;
        collect_status_paths(&repo, staged_flags)?
    } else {
        paths.clone()
    };

    if targets.is_empty() {
        // Nothing staged for the requested scope — nothing to unstage.
        return Ok(());
    }

    let head = repo.head().map_err(|e| e.to_string())?;
    let commit = head.peel_to_commit().map_err(|e| e.to_string())?;
    let refs: Vec<&str> = targets.iter().map(|s| s.as_str()).collect();

    repo.reset_default(Some(commit.as_object()), refs)
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// Create a commit from the current index.
#[command]
pub async fn git_commit(repo_path: String, message: String) -> Result<(), String> {
    let repo = Repository::open(&repo_path).map_err(|e| e.to_string())?;
    let mut index = repo.index().map_err(|e| e.to_string())?;
    let tree_id = index.write_tree().map_err(|e| e.to_string())?;
    let tree = repo.find_tree(tree_id).map_err(|e| e.to_string())?;

    let sig = repo
        .signature()
        .map_err(|e| format!("Could not read git signature (user.name/user.email): {e}"))?;

    let parent = repo
        .head()
        .ok()
        .and_then(|head| head.target())
        .and_then(|id| repo.find_commit(id).ok());

    let parents: Vec<&git2::Commit> = parent.iter().collect();

    repo.commit(Some("HEAD"), &sig, &sig, &message, &tree, &parents)
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// Discard worktree changes for the given paths (git checkout HEAD -- <paths>).
/// Passing ["."] discards every tracked worktree change; untracked files are
/// left in place (deleting them is a separate operation).
#[command]
pub async fn git_checkout(repo_path: String, paths: Vec<String>) -> Result<(), String> {
    let repo = Repository::open(&repo_path).map_err(|e| e.to_string())?;

    // Expand the "." shortcut to the concrete set of tracked, worktree-changed
    // paths so we never run an unfiltered (and potentially surprising) checkout.
    let targets: Vec<String> = if paths.iter().any(|p| p == ".") {
        let worktree_changes = git2::Status::WT_MODIFIED
            | git2::Status::WT_DELETED
            | git2::Status::WT_RENAMED
            | git2::Status::WT_TYPECHANGE;
        collect_status_paths(&repo, worktree_changes)?
    } else {
        paths.clone()
    };

    if targets.is_empty() {
        // Nothing to discard for the requested scope.
        return Ok(());
    }

    let mut opts = git2::build::CheckoutBuilder::new();
    opts.force();
    for p in &targets {
        opts.path(p.as_str());
    }

    repo.checkout_head(Some(&mut opts))
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use git2::Repository;
    use tempfile::TempDir;
    use tokio::fs;

    async fn init_git_repo(temp_dir: &TempDir) -> Repository {
        let repo = Repository::init(temp_dir.path()).unwrap();

        {
            let mut config = repo.config().unwrap();
            config.set_str("user.name", "Test User").unwrap();
            config.set_str("user.email", "test@example.com").unwrap();

            // Create initial commit
            let file_path = temp_dir.path().join("README.md");
            fs::write(&file_path, "# Test Repo").await.unwrap();

            let mut index = repo.index().unwrap();
            index.add_path(std::path::Path::new("README.md")).unwrap();
            index.write().unwrap();

            let tree_id = index.write_tree().unwrap();
            let tree = repo.find_tree(tree_id).unwrap();
            let sig = git2::Signature::now("Test User", "test@example.com").unwrap();
            repo.commit(Some("HEAD"), &sig, &sig, "Initial commit", &tree, &[])
                .unwrap();
        }

        repo
    }

    #[tokio::test]
    async fn test_get_git_status_clean() {
        let temp_dir = TempDir::new().unwrap();
        init_git_repo(&temp_dir).await;

        let result = get_git_status(temp_dir.path().to_string_lossy().to_string()).await;
        assert!(result.is_ok());

        let statuses = result.unwrap();
        assert!(statuses.is_empty());
    }

    #[tokio::test]
    async fn test_get_git_status_untracked() {
        let temp_dir = TempDir::new().unwrap();
        init_git_repo(&temp_dir).await;

        // Add untracked file
        fs::write(temp_dir.path().join("new_file.txt"), "new content")
            .await
            .unwrap();

        let result = get_git_status(temp_dir.path().to_string_lossy().to_string()).await;
        assert!(result.is_ok());

        let statuses = result.unwrap();
        assert_eq!(statuses.len(), 1);
        assert_eq!(statuses[0].path, "new_file.txt");
        assert!(statuses[0].status.contains(&"untracked".to_string()));
    }

    #[tokio::test]
    async fn test_get_git_status_modified() {
        let temp_dir = TempDir::new().unwrap();
        let repo = init_git_repo(&temp_dir).await;

        // Modify tracked file
        fs::write(temp_dir.path().join("README.md"), "# Modified Repo")
            .await
            .unwrap();

        let result = get_git_status(temp_dir.path().to_string_lossy().to_string()).await;
        assert!(result.is_ok());

        let statuses = result.unwrap();
        assert_eq!(statuses.len(), 1);
        assert_eq!(statuses[0].path, "README.md");
        assert!(statuses[0].status.contains(&"unstaged".to_string()));
    }

    #[tokio::test]
    async fn test_get_git_status_staged() {
        let temp_dir = TempDir::new().unwrap();
        let repo = init_git_repo(&temp_dir).await;

        // Modify and stage file
        fs::write(temp_dir.path().join("README.md"), "# Staged Repo")
            .await
            .unwrap();

        let mut index = repo.index().unwrap();
        index.add_path(std::path::Path::new("README.md")).unwrap();
        index.write().unwrap();

        let result = get_git_status(temp_dir.path().to_string_lossy().to_string()).await;
        assert!(result.is_ok());

        let statuses = result.unwrap();
        assert_eq!(statuses.len(), 1);
        assert_eq!(statuses[0].path, "README.md");
        assert!(statuses[0].status.contains(&"staged".to_string()));
    }

    #[tokio::test]
    async fn test_get_git_diff_unstaged() {
        let temp_dir = TempDir::new().unwrap();
        let repo = init_git_repo(&temp_dir).await;

        // Modify file
        fs::write(
            temp_dir.path().join("README.md"),
            "# Modified Repo\nNew line",
        )
        .await
        .unwrap();

        let result = get_git_diff(
            temp_dir.path().to_string_lossy().to_string(),
            "README.md".to_string(),
            Some(false),
        )
        .await;
        assert!(result.is_ok());

        let diff = result.unwrap();
        assert!(diff.contains("Modified Repo"));
        assert!(diff.contains("New line"));
    }

    #[tokio::test]
    async fn test_get_git_diff_staged() {
        let temp_dir = TempDir::new().unwrap();
        let repo = init_git_repo(&temp_dir).await;

        // Modify and stage file
        fs::write(
            temp_dir.path().join("README.md"),
            "# Staged Repo\nStaged line",
        )
        .await
        .unwrap();

        let mut index = repo.index().unwrap();
        index.add_path(std::path::Path::new("README.md")).unwrap();
        index.write().unwrap();

        let result = get_git_diff(
            temp_dir.path().to_string_lossy().to_string(),
            "README.md".to_string(),
            Some(true),
        )
        .await;
        assert!(result.is_ok());

        let diff = result.unwrap();
        assert!(diff.contains("Staged Repo"));
        assert!(diff.contains("Staged line"));
    }

    #[tokio::test]
    async fn test_get_git_status_nonexistent_repo() {
        let temp_dir = TempDir::new().unwrap();

        let result = get_git_status(temp_dir.path().to_string_lossy().to_string()).await;
        assert!(result.is_err());
    }

    // ---- Helpers for the source-control commands used by the Sidebar ----

    fn repo_path(temp_dir: &TempDir) -> String {
        temp_dir.path().to_string_lossy().to_string()
    }

    #[tokio::test]
    async fn test_git_status_reports_unstaged_change() {
        let temp_dir = TempDir::new().unwrap();
        init_git_repo(&temp_dir).await;
        fs::write(temp_dir.path().join("README.md"), "# Modified")
            .await
            .unwrap();

        let changes = git_status(repo_path(&temp_dir)).await.unwrap();
        assert_eq!(changes.len(), 1);
        assert_eq!(changes[0].path, "README.md");
        assert_eq!(changes[0].status, "unstaged");
    }

    #[tokio::test]
    async fn test_git_branch_returns_head_name() {
        let temp_dir = TempDir::new().unwrap();
        init_git_repo(&temp_dir).await;

        let branch = git_branch(repo_path(&temp_dir)).await.unwrap();
        // The default branch is "master" or "main" depending on git config;
        // we only require that a non-empty name is resolved.
        assert!(!branch.is_empty());
    }

    #[tokio::test]
    async fn test_git_add_stages_specific_file() {
        let temp_dir = TempDir::new().unwrap();
        init_git_repo(&temp_dir).await;
        fs::write(temp_dir.path().join("README.md"), "# Staged")
            .await
            .unwrap();

        git_add(repo_path(&temp_dir), vec!["README.md".to_string()])
            .await
            .unwrap();

        let changes = git_status(repo_path(&temp_dir)).await.unwrap();
        assert_eq!(changes.len(), 1);
        assert_eq!(changes[0].status, "staged");
    }

    #[tokio::test]
    async fn test_git_add_all_stages_tracked_and_untracked() {
        let temp_dir = TempDir::new().unwrap();
        init_git_repo(&temp_dir).await;
        fs::write(temp_dir.path().join("README.md"), "# Modified")
            .await
            .unwrap();
        fs::write(temp_dir.path().join("extra.txt"), "extra")
            .await
            .unwrap();

        git_add(repo_path(&temp_dir), vec![".".to_string()])
            .await
            .unwrap();

        let changes = git_status(repo_path(&temp_dir)).await.unwrap();
        // Both the modified README.md and the new extra.txt end up staged.
        assert_eq!(changes.len(), 2);
        assert!(changes.iter().all(|c| c.status == "staged"));
    }

    #[tokio::test]
    async fn test_git_reset_unstages_specific_file() {
        let temp_dir = TempDir::new().unwrap();
        let repo = init_git_repo(&temp_dir).await;
        fs::write(temp_dir.path().join("README.md"), "# Staged")
            .await
            .unwrap();
        {
            let mut index = repo.index().unwrap();
            index.add_path(std::path::Path::new("README.md")).unwrap();
            index.write().unwrap();
        }

        git_reset(repo_path(&temp_dir), vec!["README.md".to_string()])
            .await
            .unwrap();

        let changes = git_status(repo_path(&temp_dir)).await.unwrap();
        assert_eq!(changes.len(), 1);
        assert_eq!(changes[0].status, "unstaged");
    }

    #[tokio::test]
    async fn test_git_reset_all_unstages_everything() {
        let temp_dir = TempDir::new().unwrap();
        let repo = init_git_repo(&temp_dir).await;
        fs::write(temp_dir.path().join("README.md"), "# Staged")
            .await
            .unwrap();
        fs::write(temp_dir.path().join("extra.txt"), "extra")
            .await
            .unwrap();
        {
            let mut index = repo.index().unwrap();
            index.add_path(std::path::Path::new("README.md")).unwrap();
            index.add_path(std::path::Path::new("extra.txt")).unwrap();
            index.write().unwrap();
        }

        git_reset(repo_path(&temp_dir), vec![".".to_string()])
            .await
            .unwrap();

        let changes = git_status(repo_path(&temp_dir)).await.unwrap();
        // README.md is unstaged-modified and extra.txt is untracked again;
        // nothing remains staged.
        assert!(!changes.is_empty());
        assert!(changes.iter().all(|c| c.status != "staged"));
    }

    #[tokio::test]
    async fn test_git_commit_creates_commit() {
        let temp_dir = TempDir::new().unwrap();
        let repo = init_git_repo(&temp_dir).await;
        fs::write(temp_dir.path().join("README.md"), "# Committed")
            .await
            .unwrap();
        git_add(repo_path(&temp_dir), vec!["README.md".to_string()])
            .await
            .unwrap();

        let head_before = repo.head().unwrap().target().unwrap();
        git_commit(repo_path(&temp_dir), "Test commit".to_string())
            .await
            .unwrap();
        let head_after = repo.head().unwrap().target().unwrap();
        assert_ne!(head_before, head_after);

        // After committing, the working tree is clean.
        let changes = git_status(repo_path(&temp_dir)).await.unwrap();
        assert!(changes.is_empty());
    }

    #[tokio::test]
    async fn test_git_checkout_discards_changes() {
        let temp_dir = TempDir::new().unwrap();
        init_git_repo(&temp_dir).await;
        fs::write(temp_dir.path().join("README.md"), "# Discarded")
            .await
            .unwrap();

        git_checkout(repo_path(&temp_dir), vec!["README.md".to_string()])
            .await
            .unwrap();

        let content = fs::read_to_string(temp_dir.path().join("README.md"))
            .await
            .unwrap();
        assert_eq!(content, "# Test Repo");
        let changes = git_status(repo_path(&temp_dir)).await.unwrap();
        assert!(changes.is_empty());
    }

    #[tokio::test]
    async fn test_git_checkout_all_discards_tracked_changes() {
        let temp_dir = TempDir::new().unwrap();
        init_git_repo(&temp_dir).await;
        fs::write(temp_dir.path().join("README.md"), "# Discarded")
            .await
            .unwrap();
        fs::write(temp_dir.path().join("extra.txt"), "untracked")
            .await
            .unwrap();

        git_checkout(repo_path(&temp_dir), vec![".".to_string()])
            .await
            .unwrap();

        // Tracked file restored to HEAD; untracked file left in place.
        let content = fs::read_to_string(temp_dir.path().join("README.md"))
            .await
            .unwrap();
        assert_eq!(content, "# Test Repo");
        assert!(temp_dir.path().join("extra.txt").exists());
    }
}
