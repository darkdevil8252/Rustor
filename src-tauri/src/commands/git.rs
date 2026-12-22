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
    file_path: String,
    staged: Option<bool>,
) -> Result<String, String> {
    let repo = Repository::open(&path).map_err(|e| e.to_string())?;
    let staged = staged.unwrap_or(false);

    let mut diff_opts = DiffOptions::new();
    diff_opts.context_lines(3);
    diff_opts.include_untracked(true);
    diff_opts.show_untracked_content(true);
    diff_opts.recurse_untracked_dirs(true);
    let trimmed_file = file_path.trim();
    if !trimmed_file.is_empty() {
        diff_opts.pathspec(trimmed_file);
    }

    let head_tree = repo.head().ok().and_then(|h| h.peel_to_tree().ok());

    let diff = if staged {
        let mut index = repo.index().map_err(|e| e.to_string())?;
        let index_tree = repo
            .find_tree(index.write_tree().map_err(|e| e.to_string())?)
            .map_err(|e| e.to_string())?;

        repo.diff_tree_to_tree(head_tree.as_ref(), Some(&index_tree), Some(&mut diff_opts))
            .map_err(|e| e.to_string())?
    } else {
        repo.diff_tree_to_workdir_with_index(head_tree.as_ref(), Some(&mut diff_opts))
            .map_err(|e| e.to_string())?
    };

    let mut output = String::new();
    diff.print(git2::DiffFormat::Patch, |_delta, _hunk, line| {
        use std::str::from_utf8;
        let origin = line.origin();
        if matches!(origin, '+' | '-' | ' ') {
            output.push(origin);
        }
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

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitBranchInfo {
    pub name: String,
    pub is_current: bool,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitCommitInfo {
    pub id: String,
    pub short_id: String,
    pub summary: String,
    pub author: String,
    pub timestamp: i64,
}

#[command]
pub async fn git_init(repo_path: String) -> Result<(), String> {
    Repository::init(&repo_path).map_err(|e| e.to_string())?;
    Ok(())
}

#[command]
pub async fn git_branches(repo_path: String) -> Result<Vec<GitBranchInfo>, String> {
    let repo = Repository::open(&repo_path).map_err(|e| e.to_string())?;
    let current = repo
        .head()
        .ok()
        .and_then(|h| h.shorthand().map(ToOwned::to_owned))
        .unwrap_or_default();
    let branches = repo
        .branches(Some(git2::BranchType::Local))
        .map_err(|e| e.to_string())?;

    let mut list = Vec::new();
    for item in branches {
        let (branch, _) = item.map_err(|e| e.to_string())?;
        if let Some(name) = branch.name().map_err(|e| e.to_string())? {
            list.push(GitBranchInfo {
                is_current: name == current || branch.is_head(),
                name: name.to_string(),
            });
        }
    }
    if list.is_empty() && !current.is_empty() {
        list.push(GitBranchInfo {
            name: current,
            is_current: true,
        });
    }
    Ok(list)
}

#[command]
pub async fn git_switch_branch(
    repo_path: String,
    branch_name: String,
    create: Option<bool>,
) -> Result<(), String> {
    let trimmed = branch_name.trim();
    if trimmed.is_empty() {
        return Err("Branch name cannot be empty.".to_string());
    }
    let repo = Repository::open(&repo_path).map_err(|e| e.to_string())?;

    if create.unwrap_or(false) {
        let head_commit = repo
            .head()
            .and_then(|h| h.peel_to_commit())
            .map_err(|e| format!("Create an initial commit before branching: {e}"))?;
        repo.branch(trimmed, &head_commit, false)
            .map_err(|e| e.to_string())?;
    }

    let refname = format!("refs/heads/{trimmed}");
    let obj = repo.revparse_single(&refname).map_err(|e| e.to_string())?;
    repo.checkout_tree(&obj, None).map_err(|e| e.to_string())?;
    repo.set_head(&refname).map_err(|e| e.to_string())?;
    Ok(())
}

#[command]
pub async fn git_log(
    repo_path: String,
    limit: Option<usize>,
) -> Result<Vec<GitCommitInfo>, String> {
    let repo = Repository::open(&repo_path).map_err(|e| e.to_string())?;
    let max_count = limit.unwrap_or(20).clamp(1, 100);
    let mut revwalk = match repo.revwalk() {
        Ok(rw) => rw,
        Err(_) => return Ok(Vec::new()),
    };
    if revwalk.push_head().is_err() {
        return Ok(Vec::new());
    }
    let _ = revwalk.set_sorting(git2::Sort::TIME);

    let mut commits = Vec::new();
    for oid_res in revwalk.take(max_count) {
        let Ok(oid) = oid_res else { continue };
        let Ok(commit) = repo.find_commit(oid) else {
            continue;
        };
        let id = oid.to_string();
        let short_id = id.chars().take(7).collect();
        let summary = commit.summary().unwrap_or("(no message)").to_string();
        let author = commit.author().name().unwrap_or("Unknown").to_string();
        let timestamp = commit.time().seconds();
        commits.push(GitCommitInfo {
            id,
            short_id,
            summary,
            author,
            timestamp,
        });
    }
    Ok(commits)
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

    #[tokio::test]
    async fn test_git_branches_switch_and_log() {
        let temp_dir = TempDir::new().unwrap();
        init_git_repo(&temp_dir).await;

        let log = git_log(repo_path(&temp_dir), Some(10)).await.unwrap();
        assert_eq!(log.len(), 1);
        assert_eq!(log[0].summary, "Initial commit");

        git_switch_branch(repo_path(&temp_dir), "feature-x".to_string(), Some(true))
            .await
            .unwrap();
        let active = git_branch(repo_path(&temp_dir)).await.unwrap();
        assert_eq!(active, "feature-x");

        let branches = git_branches(repo_path(&temp_dir)).await.unwrap();
        assert!(branches
            .iter()
            .any(|b| b.name == "feature-x" && b.is_current));
    }
}
