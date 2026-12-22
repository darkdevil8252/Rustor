use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Keybinding {
    pub key: String,
    pub command: String,
    pub when: Option<String>,
    pub args: Option<serde_json::Value>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct KeybindingsConfig {
    pub keybindings: Vec<Keybinding>,
}

// Helper macro to create keybindings without .into() calls
macro_rules! kb {
    ($key:expr, $cmd:expr) => {
        Keybinding {
            key: $key.into(),
            command: $cmd.into(),
            when: None,
            args: None,
        }
    };
    ($key:expr, $cmd:expr, $when:expr) => {
        Keybinding {
            key: $key.into(),
            command: $cmd.into(),
            when: Some($when.into()),
            args: None,
        }
    };
    ($key:expr, $cmd:expr, $when:expr, $args:expr) => {
        Keybinding {
            key: $key.into(),
            command: $cmd.into(),
            when: Some($when.into()),
            args: Some($args),
        }
    };
}

fn vscode_keybindings() -> Vec<Keybinding> {
    vec![
        // File
        kb!("ctrl+n", "file.new"),
        kb!("ctrl+o", "file.open"),
        kb!("ctrl+k ctrl+o", "file.openFolder"),
        kb!("ctrl+s", "file.save"),
        kb!("ctrl+k s", "file.saveAll"),
        kb!("ctrl+shift+s", "file.saveAs"),
        kb!("ctrl+w", "file.close"),
        kb!("ctrl+k w", "file.closeAll"),
        kb!("ctrl+shift+t", "file.reopenClosed"),
        // Edit
        kb!("ctrl+z", "edit.undo"),
        kb!("ctrl+y", "edit.redo"),
        kb!("ctrl+shift+z", "edit.redo"),
        kb!("ctrl+x", "edit.cut"),
        kb!("ctrl+c", "edit.copy"),
        kb!("ctrl+v", "edit.paste"),
        kb!("ctrl+shift+v", "edit.pasteAndFormat"),
        kb!("ctrl+a", "edit.selectAll"),
        kb!("ctrl+shift+l", "edit.selectAllOccurrences"),
        kb!("ctrl+d", "edit.addSelectionToNextFindMatch"),
        kb!("ctrl+k ctrl+d", "edit.moveLastSelectionToNextFindMatch"),
        kb!("alt+click", "editor.action.insertCursor", "editorTextFocus"),
        // Navigation
        kb!("ctrl+p", "view.commandPalette"),
        kb!("ctrl+shift+p", "view.commandPalette"),
        kb!("ctrl+b", "view.toggleSidebar"),
        kb!("ctrl+j", "view.togglePanel"),
        kb!("ctrl+`", "view.terminal"),
        kb!("ctrl+shift+m", "view.problems"),
        kb!("ctrl+shift+u", "view.output"),
        kb!("ctrl+g", "workbench.action.gotoLine"),
        kb!("ctrl+shift+o", "workbench.action.gotoSymbol"),
        kb!("ctrl+t", "workbench.action.showAllSymbols"),
        kb!("ctrl+shift+tab", "workbench.action.previousEditor"),
        kb!("ctrl+tab", "workbench.action.nextEditor"),
        kb!("ctrl+k left", "workbench.action.moveEditorLeft"),
        kb!("ctrl+k right", "workbench.action.moveEditorRight"),
        // Search
        kb!("ctrl+f", "workbench.action.findInFiles"),
        kb!("ctrl+h", "workbench.action.replaceInFiles"),
        kb!("ctrl+shift+f", "workbench.action.findInFiles"),
        kb!("ctrl+shift+h", "workbench.action.replaceInFiles"),
        kb!("f3", "editor.action.nextMatchFindAction", "editorFocus"),
        kb!(
            "shift+f3",
            "editor.action.previousMatchFindAction",
            "editorFocus"
        ),
        // Editor
        kb!(
            "ctrl+shift+enter",
            "editor.action.insertLineBefore",
            "editorTextFocus"
        ),
        kb!(
            "ctrl+enter",
            "editor.action.insertLineAfter",
            "editorTextFocus"
        ),
        kb!(
            "ctrl+shift+k",
            "editor.action.deleteLines",
            "editorTextFocus"
        ),
        kb!(
            "ctrl+shift+\\",
            "editor.action.jumpToBracket",
            "editorTextFocus"
        ),
        kb!("ctrl+]", "editor.action.indentLines", "editorTextFocus"),
        kb!("ctrl+[", "editor.action.outdentLines", "editorTextFocus"),
        kb!(
            "alt+up",
            "editor.action.moveLinesUpAction",
            "editorTextFocus"
        ),
        kb!(
            "alt+down",
            "editor.action.moveLinesDownAction",
            "editorTextFocus"
        ),
        kb!(
            "shift+alt+up",
            "editor.action.copyLinesUpAction",
            "editorTextFocus"
        ),
        kb!(
            "shift+alt+down",
            "editor.action.copyLinesDownAction",
            "editorTextFocus"
        ),
        kb!("ctrl+/", "editor.action.commentLine", "editorTextFocus"),
        kb!(
            "shift+alt+a",
            "editor.action.blockComment",
            "editorTextFocus"
        ),
        kb!("ctrl+shift+]", "editor.action.fold", "editorTextFocus"),
        kb!("ctrl+shift+[", "editor.action.unfold", "editorTextFocus"),
        kb!(
            "ctrl+k ctrl+[",
            "editor.action.foldRecursively",
            "editorTextFocus"
        ),
        kb!(
            "ctrl+k ctrl+]",
            "editor.action.unfoldRecursively",
            "editorTextFocus"
        ),
        kb!("ctrl+k ctrl+0", "editor.action.foldAll", "editorTextFocus"),
        kb!(
            "ctrl+k ctrl+j",
            "editor.action.unfoldAll",
            "editorTextFocus"
        ),
        // Multi-cursor
        kb!(
            "ctrl+alt+up",
            "editor.action.insertCursorAbove",
            "editorTextFocus"
        ),
        kb!(
            "ctrl+alt+down",
            "editor.action.insertCursorBelow",
            "editorTextFocus"
        ),
        kb!("ctrl+u", "cursorUndo", "editorTextFocus"),
        // Format
        kb!(
            "shift+alt+f",
            "editor.action.formatDocument",
            "editorTextFocus"
        ),
        kb!(
            "ctrl+k ctrl+f",
            "editor.action.formatSelection",
            "editorTextFocus"
        ),
        // Rename/Refactor
        kb!("f2", "editor.action.rename", "editorHasRenameProvider"),
        kb!(
            "ctrl+shift+r",
            "editor.action.refactor",
            "editorHasCodeActionsProvider"
        ),
        kb!(
            "ctrl+.",
            "editor.action.quickFix",
            "editorHasCodeActionsProvider"
        ),
        // IntelliSense
        kb!(
            "ctrl+space",
            "editor.action.triggerSuggest",
            "editorTextFocus"
        ),
        kb!(
            "ctrl+shift+space",
            "editor.action.triggerParameterHints",
            "editorTextFocus"
        ),
        kb!(
            "ctrl+k ctrl+i",
            "editor.action.showHover",
            "editorTextFocus"
        ),
        kb!(
            "f12",
            "editor.action.revealDefinition",
            "editorHasDefinitionProvider"
        ),
        kb!(
            "ctrl+f12",
            "editor.action.goToImplementation",
            "editorHasImplementationProvider"
        ),
        kb!(
            "shift+f12",
            "editor.action.goToReferences",
            "editorHasReferenceProvider"
        ),
        kb!(
            "alt+f12",
            "editor.action.peekDefinition",
            "editorHasDefinitionProvider"
        ),
        kb!(
            "ctrl+k f12",
            "editor.action.openDefinitionToSide",
            "editorHasDefinitionProvider"
        ),
        // Debug
        kb!("f5", "workbench.action.debug.start"),
        kb!(
            "f9",
            "editor.debug.action.toggleBreakpoint",
            "editorTextFocus"
        ),
        kb!("f10", "workbench.action.debug.stepOver", "inDebugMode"),
        kb!("f11", "workbench.action.debug.stepInto", "inDebugMode"),
        kb!("shift+f11", "workbench.action.debug.stepOut", "inDebugMode"),
        kb!("shift+f5", "workbench.action.debug.stop", "inDebugMode"),
        kb!(
            "ctrl+shift+f5",
            "workbench.action.debug.restart",
            "inDebugMode"
        ),
        // Settings
        kb!("ctrl+,", "settings.open"),
        kb!("ctrl+k ctrl+s", "settings.keybindings"),
        // Extensions
        kb!("ctrl+shift+x", "extensions.install"),
        // Window
        kb!("ctrl+shift+n", "window.newWindow"),
        kb!("ctrl+shift+w", "window.closeWindow"),
    ]
}

fn vim_keybindings() -> Vec<Keybinding> {
    vec![
        kb!(
            "ctrl+v",
            "editor.action.insertCursorBelow",
            "editorTextFocus && !vim.active"
        ),
        kb!("escape", "vim.escape", "vim.active && editorTextFocus"),
        kb!("i", "vim.enterInsertMode", "vim.active && editorTextFocus"),
        kb!(
            "a",
            "vim.enterInsertModeAfter",
            "vim.active && editorTextFocus"
        ),
        kb!(
            "I",
            "vim.enterInsertModeAtLineStart",
            "vim.active && editorTextFocus"
        ),
        kb!(
            "A",
            "vim.enterInsertModeAtLineEnd",
            "vim.active && editorTextFocus"
        ),
        kb!(
            "o",
            "vim.enterInsertModeNewLineBelow",
            "vim.active && editorTextFocus"
        ),
        kb!(
            "O",
            "vim.enterInsertModeNewLineAbove",
            "vim.active && editorTextFocus"
        ),
        kb!("h", "cursorLeft", "vim.active && editorTextFocus"),
        kb!("l", "cursorRight", "vim.active && editorTextFocus"),
        kb!("j", "cursorDown", "vim.active && editorTextFocus"),
        kb!("k", "cursorUp", "vim.active && editorTextFocus"),
        kb!("w", "cursorWordStartRight", "vim.active && editorTextFocus"),
        kb!("b", "cursorWordStartLeft", "vim.active && editorTextFocus"),
        kb!("e", "cursorWordEndRight", "vim.active && editorTextFocus"),
        kb!("0", "cursorLineStart", "vim.active && editorTextFocus"),
        kb!("$", "cursorLineEnd", "vim.active && editorTextFocus"),
        kb!("gg", "cursorTop", "vim.active && editorTextFocus"),
        kb!("G", "cursorBottom", "vim.active && editorTextFocus"),
        kb!("ctrl+d", "scrollPageDown", "vim.active && editorTextFocus"),
        kb!("ctrl+u", "scrollPageUp", "vim.active && editorTextFocus"),
        kb!(
            "dd",
            "editor.action.deleteLines",
            "vim.active && editorTextFocus"
        ),
        kb!(
            "yy",
            "editor.action.copyLines",
            "vim.active && editorTextFocus"
        ),
        kb!(
            "p",
            "editor.action.pasteAfter",
            "vim.active && editorTextFocus"
        ),
        kb!(
            "P",
            "editor.action.pasteBefore",
            "vim.active && editorTextFocus"
        ),
        kb!("u", "undo", "vim.active && editorTextFocus"),
        kb!("ctrl+r", "redo", "vim.active && editorTextFocus"),
        kb!("/", "actions.find", "vim.active && editorTextFocus"),
        kb!(
            "n",
            "editor.action.nextMatchFindAction",
            "vim.active && editorTextFocus"
        ),
        kb!(
            "N",
            "editor.action.previousMatchFindAction",
            "vim.active && editorTextFocus"
        ),
    ]
}

fn jetbrains_keybindings() -> Vec<Keybinding> {
    vec![
        kb!("ctrl+n", "file.new"),
        kb!("ctrl+shift+n", "file.open"),
        kb!("ctrl+s", "file.save"),
        kb!("ctrl+shift+s", "file.saveAll"),
        kb!("ctrl+f4", "file.close"),
        kb!("ctrl+z", "edit.undo"),
        kb!("ctrl+shift+z", "edit.redo"),
        kb!("ctrl+x", "edit.cut"),
        kb!("ctrl+c", "edit.copy"),
        kb!("ctrl+v", "edit.paste"),
        kb!("ctrl+shift+v", "edit.pasteAndFormat"),
        kb!("ctrl+a", "edit.selectAll"),
        kb!(
            "ctrl+d",
            "editor.action.addSelectionToNextFindMatch",
            "editorTextFocus"
        ),
        kb!(
            "alt+j",
            "editor.action.insertCursorBelow",
            "editorTextFocus"
        ),
        kb!(
            "alt+shift+j",
            "editor.action.insertCursorAbove",
            "editorTextFocus"
        ),
        kb!(
            "ctrl+shift+enter",
            "editor.action.insertLineBefore",
            "editorTextFocus"
        ),
        kb!(
            "shift+enter",
            "editor.action.insertLineAfter",
            "editorTextFocus"
        ),
        kb!("ctrl+y", "editor.action.deleteLines", "editorTextFocus"),
        kb!(
            "ctrl+alt+up",
            "editor.action.moveLinesUpAction",
            "editorTextFocus"
        ),
        kb!(
            "ctrl+alt+down",
            "editor.action.moveLinesDownAction",
            "editorTextFocus"
        ),
        kb!("ctrl+alt+left", "cursorWordStartLeft", "editorTextFocus"),
        kb!("ctrl+alt+right", "cursorWordStartRight", "editorTextFocus"),
        kb!("ctrl+/", "editor.action.commentLine", "editorTextFocus"),
        kb!(
            "ctrl+shift+/",
            "editor.action.blockComment",
            "editorTextFocus"
        ),
        kb!(
            "ctrl+alt+l",
            "editor.action.formatDocument",
            "editorTextFocus"
        ),
        kb!(
            "shift+f6",
            "editor.action.rename",
            "editorHasRenameProvider"
        ),
        kb!("ctrl+shift+a", "actions.find"),
        kb!("ctrl+shift+f", "workbench.action.findInFiles"),
        kb!("ctrl+shift+r", "workbench.action.replaceInFiles"),
        kb!("ctrl+alt+shift+s", "file.saveAll"),
        kb!("ctrl+shift+w", "window.closeWindow"),
    ]
}

fn emacs_keybindings() -> Vec<Keybinding> {
    vec![
        kb!("ctrl+x ctrl+f", "file.open"),
        kb!("ctrl+x ctrl+s", "file.save"),
        kb!("ctrl+x ctrl+w", "file.saveAs"),
        kb!("ctrl+x ctrl+c", "window.closeWindow"),
        kb!("ctrl+x k", "file.close"),
        kb!("ctrl+x b", "workbench.action.quickOpen"),
        kb!("ctrl+x 1", "workbench.action.closeOtherEditors"),
        kb!("ctrl+x 2", "workbench.action.splitEditor"),
        kb!("ctrl+x 3", "workbench.action.splitEditorDown"),
        kb!("ctrl+x o", "workbench.action.focusNextGroup"),
        kb!("ctrl+x 0", "file.close"),
        kb!("ctrl+x ctrl+b", "workbench.action.showAllEditors"),
        kb!("ctrl+x ctrl+q", "editor.action.toggleReadOnly"),
        kb!("ctrl+g", "workbench.action.cancel"),
        kb!("ctrl+x u", "undo"),
        kb!("ctrl+/", "undo"),
        kb!("ctrl+space", "editor.action.triggerSuggest"),
        kb!("ctrl+shift+space", "editor.action.triggerParameterHints"),
        kb!("ctrl+x ctrl+x", "editor.action.swapEditorGroups"),
        kb!("ctrl+x 0", "file.close"),
        kb!("ctrl+x 4 f", "file.open"),
        kb!("ctrl+x 5 f", "file.open"),
        kb!("ctrl+x ctrl+q", "editor.action.toggleReadOnly"),
    ]
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct KeymapProfile {
    pub id: String,
    pub name: String,
    pub description: String,
    pub keybindings: Vec<Keybinding>,
}

fn get_keymap_profiles_internal() -> Vec<KeymapProfile> {
    vec![
        KeymapProfile {
            id: "vscode".to_string(),
            name: "VS Code".to_string(),
            description: "Default VS Code keybindings".to_string(),
            keybindings: vscode_keybindings(),
        },
        KeymapProfile {
            id: "vim".to_string(),
            name: "Vim".to_string(),
            description: "Vim-style keybindings".to_string(),
            keybindings: vim_keybindings(),
        },
        KeymapProfile {
            id: "jetbrains".to_string(),
            name: "JetBrains".to_string(),
            description: "IntelliJ IDEA / JetBrains keybindings".to_string(),
            keybindings: jetbrains_keybindings(),
        },
        KeymapProfile {
            id: "emacs".to_string(),
            name: "Emacs".to_string(),
            description: "Emacs-style keybindings".to_string(),
            keybindings: emacs_keybindings(),
        },
    ]
}

fn get_keybindings_path(app: &AppHandle) -> Result<PathBuf, String> {
    let app_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to get app data dir: {}", e))?;
    Ok(app_dir.join("settings").join("keybindings.json"))
}

#[tauri::command]
pub async fn get_keybindings(app: AppHandle) -> Result<KeybindingsConfig, String> {
    let path = get_keybindings_path(&app)?;

    if !path.exists() {
        return Ok(KeybindingsConfig {
            keybindings: vscode_keybindings(),
        });
    }

    let bytes = std::fs::read(&path).map_err(|e| format!("Failed to read keybindings: {}", e))?;
    let content = crate::file_system::decode_text_bytes(&bytes);

    let config: KeybindingsConfig = serde_json::from_str(&content)
        .map_err(|e| format!("Failed to parse keybindings: {}", e))?;

    Ok(config)
}

#[tauri::command]
pub async fn set_keybindings(app: AppHandle, config: KeybindingsConfig) -> Result<(), String> {
    let path = get_keybindings_path(&app)?;
    let dir = path.parent().ok_or("Failed to get parent directory")?;

    if !dir.exists() {
        std::fs::create_dir_all(dir)
            .map_err(|e| format!("Failed to create settings dir: {}", e))?;
    }

    let content = serde_json::to_string_pretty(&config)
        .map_err(|e| format!("Failed to serialize keybindings: {}", e))?;

    std::fs::write(&path, content).map_err(|e| format!("Failed to write keybindings: {}", e))?;

    Ok(())
}

#[tauri::command]
pub async fn get_keymap_profiles(_app: AppHandle) -> Result<Vec<KeymapProfile>, String> {
    Ok(get_keymap_profiles_internal())
}

#[tauri::command]
pub async fn set_keymap_profile(
    app: AppHandle,
    profile_id: String,
) -> Result<KeybindingsConfig, String> {
    let profiles = get_keymap_profiles_internal();
    let profile = profiles
        .into_iter()
        .find(|p| p.id == profile_id)
        .ok_or("Keymap profile not found")?;

    let config = KeybindingsConfig {
        keybindings: profile.keybindings,
    };

    set_keybindings(app, config.clone()).await?;
    Ok(config)
}

#[tauri::command]
pub async fn reset_keybindings(app: AppHandle) -> Result<KeybindingsConfig, String> {
    let config = KeybindingsConfig {
        keybindings: vscode_keybindings(),
    };
    set_keybindings(app, config.clone()).await?;
    Ok(config)
}
