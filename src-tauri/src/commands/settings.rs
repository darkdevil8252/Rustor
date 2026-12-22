use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};
use tokio::fs;

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct EditorSettings {
    pub font_size: u16,
    pub font_family: String,
    pub font_ligatures: bool,
    pub line_height: f32,
    pub tab_size: u16,
    pub insert_spaces: bool,
    pub detect_indentation: bool,
    pub word_wrap: String,
    pub minimap_enabled: bool,
    pub line_numbers: String,
    pub render_whitespace: String,
    pub render_control_characters: bool,
    pub folding: bool,
    pub match_brackets: String,
    pub auto_closing_brackets: String,
    pub auto_closing_quotes: String,
    pub format_on_paste: bool,
    pub format_on_type: bool,
    pub cursor_blinking: String,
    pub cursor_smooth_caret_animation: String,
    pub smooth_scrolling: bool,
    pub bracket_pair_colorization: bool,
    pub guides_indentation: bool,
    pub guides_bracket_pairs: String,
    pub show_folding_controls: String,
    pub glyph_margin: bool,
    pub overview_ruler_lanes: u16,
    pub overview_ruler_border: bool,
    pub hover_enabled: bool,
    pub hover_delay: u16,
    pub suggest_on_trigger_characters: bool,
    pub accept_suggestion_on_enter: String,
    pub accept_suggestion_on_commit_character: bool,
    pub quick_suggestions_other: bool,
    pub quick_suggestions_comments: bool,
    pub quick_suggestions_strings: bool,
    pub parameter_hints_enabled: bool,
    pub parameter_hints_cycle: bool,
}

impl Default for EditorSettings {
    fn default() -> Self {
        Self {
            font_size: 14,
            font_family: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace".into(),
            font_ligatures: true,
            line_height: 22.0,
            tab_size: 4,
            insert_spaces: true,
            detect_indentation: true,
            word_wrap: "on".into(),
            minimap_enabled: true,
            line_numbers: "on".into(),
            render_whitespace: "selection".into(),
            render_control_characters: true,
            folding: true,
            match_brackets: "always".into(),
            auto_closing_brackets: "always".into(),
            auto_closing_quotes: "always".into(),
            format_on_paste: true,
            format_on_type: true,
            cursor_blinking: "phase".into(),
            cursor_smooth_caret_animation: "on".into(),
            smooth_scrolling: true,
            bracket_pair_colorization: true,
            guides_indentation: true,
            guides_bracket_pairs: "active".into(),
            show_folding_controls: "always".into(),
            glyph_margin: true,
            overview_ruler_lanes: 3,
            overview_ruler_border: false,
            hover_enabled: true,
            hover_delay: 300,
            suggest_on_trigger_characters: true,
            accept_suggestion_on_enter: "on".into(),
            accept_suggestion_on_commit_character: true,
            quick_suggestions_other: true,
            quick_suggestions_comments: false,
            quick_suggestions_strings: false,
            parameter_hints_enabled: true,
            parameter_hints_cycle: true,
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TerminalSettings {
    pub shell: String,
    pub font_size: u16,
    pub font_family: String,
    pub cursor_blink: bool,
    pub cursor_style: String,
    pub scrollback: u32,
    pub env: HashMap<String, String>,
}

impl Default for TerminalSettings {
    fn default() -> Self {
        let mut env = HashMap::new();
        env.insert("TERM".into(), "xterm-256color".into());

        #[cfg(target_os = "windows")]
        let shell = "powershell.exe".into();
        #[cfg(not(target_os = "windows"))]
        let shell = "bash".into();

        Self {
            shell,
            font_size: 14,
            font_family: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace".into(),
            cursor_blink: true,
            cursor_style: "block".into(),
            scrollback: 10000,
            env,
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct WorkbenchSettings {
    pub theme: String,
    pub color_customizations: HashMap<String, String>,
    pub icon_theme: String,
    pub activity_bar_visible: bool,
    pub side_bar_visible: bool,
    pub panel_position: String,
    pub editor_tabs_visible: bool,
    pub editor_wrap_tabs: bool,
    pub editor_tab_sizing: String,
    pub editor_tab_close_button: String,
    pub sidebar_width: u16,
    pub panel_height: u16,
    pub startup_editor: String,
    pub open_mode: String,
    pub restore_windows: String,
    pub language_locale: String,
}

impl Default for WorkbenchSettings {
    fn default() -> Self {
        Self {
            theme: "Dark+".into(),
            color_customizations: HashMap::new(),
            icon_theme: "vs-seti".into(),
            activity_bar_visible: true,
            side_bar_visible: true,
            panel_position: "bottom".into(),
            editor_tabs_visible: true,
            editor_wrap_tabs: true,
            editor_tab_sizing: "fit".into(),
            editor_tab_close_button: "right".into(),
            sidebar_width: 280,
            panel_height: 300,
            startup_editor: "welcome".into(),
            open_mode: "none".into(),
            restore_windows: "preserve".into(),
            language_locale: "en".into(),
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FilesSettings {
    pub auto_save: String,
    pub auto_save_delay: u32,
    pub hot_exit: String,
    pub trim_trailing_whitespace: bool,
    pub insert_final_newline: bool,
    pub trim_final_newlines: bool,
    pub default_language: String,
    pub encoding: String,
    pub eol: String,
    pub associations: HashMap<String, String>,
    pub exclude: HashMap<String, bool>,
    pub watcher_exclude: HashMap<String, bool>,
    pub max_file_size: u32,
}

impl Default for FilesSettings {
    fn default() -> Self {
        let mut associations = HashMap::new();
        associations.insert("*.rs".into(), "rust".into());
        associations.insert("*.tsx".into(), "typescriptreact".into());
        associations.insert("*.jsx".into(), "javascriptreact".into());

        let mut exclude = HashMap::new();
        exclude.insert("**/node_modules".into(), true);
        exclude.insert("**/.git".into(), true);
        exclude.insert("**/target".into(), true);
        exclude.insert("**/dist".into(), true);
        exclude.insert("**/build".into(), true);

        let mut watcher_exclude = HashMap::new();
        watcher_exclude.insert("**/node_modules/**".into(), true);
        watcher_exclude.insert("**/.git/**".into(), true);

        Self {
            auto_save: "off".into(),
            auto_save_delay: 1000,
            hot_exit: "onExit".into(),
            trim_trailing_whitespace: true,
            insert_final_newline: true,
            trim_final_newlines: true,
            default_language: "plaintext".into(),
            encoding: "utf8".into(),
            eol: "\n".into(),
            associations,
            exclude,
            watcher_exclude,
            max_file_size: 50 * 1024 * 1024,
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ExtensionsSettings {
    pub auto_update: bool,
    pub auto_check_updates: bool,
    pub show_recommendations: bool,
    pub ignore_recommendations: Vec<String>,
}

impl Default for ExtensionsSettings {
    fn default() -> Self {
        Self {
            auto_update: true,
            auto_check_updates: true,
            show_recommendations: true,
            ignore_recommendations: Vec::new(),
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RustSettings {
    pub rustfmt: RustfmtSettings,
    pub clippy: ClippySettings,
    pub check_on_save: bool,
    pub all_targets: bool,
    pub all_features: bool,
    pub cargo_path: String,
    pub rustfmt_path: String,
    pub rls_path: String,
}

impl Default for RustSettings {
    fn default() -> Self {
        Self {
            rustfmt: RustfmtSettings::default(),
            clippy: ClippySettings::default(),
            check_on_save: true,
            all_targets: false,
            all_features: false,
            cargo_path: "cargo".into(),
            rustfmt_path: "rustfmt".into(),
            rls_path: "rust-analyzer".into(),
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct RustfmtSettings {
    pub edition: String,
    pub config_path: String,
    pub args: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct ClippySettings {
    pub args: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct LanguageSpecificSettings {
    #[serde(flatten)]
    pub languages: HashMap<String, serde_json::Value>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct UserSettings {
    pub editor: EditorSettings,
    pub terminal: TerminalSettings,
    pub workbench: WorkbenchSettings,
    pub files: FilesSettings,
    pub extensions: ExtensionsSettings,
    pub rust: RustSettings,
    pub language_specific: LanguageSpecificSettings,
    #[serde(skip)]
    pub profiles: HashMap<String, UserSettings>,
    #[serde(skip)]
    pub active_profile: String,
}

impl UserSettings {
    pub fn get_effective_settings(&self, profile_name: Option<&str>) -> UserSettings {
        if let Some(profile_name) = profile_name {
            if let Some(profile) = self.profiles.get(profile_name) {
                return profile.clone();
            }
        }
        if !self.active_profile.is_empty() {
            if let Some(profile) = self.profiles.get(&self.active_profile) {
                return profile.clone();
            }
        }
        self.clone()
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceSettings {
    pub editor: Option<EditorSettings>,
    pub terminal: Option<TerminalSettings>,
    pub workbench: Option<WorkbenchSettings>,
    pub files: Option<FilesSettings>,
    pub extensions: Option<ExtensionsSettings>,
    pub rust: Option<RustSettings>,
    pub language_specific: Option<LanguageSpecificSettings>,
}

impl Default for WorkspaceSettings {
    fn default() -> Self {
        Self {
            editor: None,
            terminal: None,
            workbench: None,
            files: None,
            extensions: None,
            rust: None,
            language_specific: None,
        }
    }
}

fn get_settings_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let app_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to get app data dir: {}", e))?;
    Ok(app_dir.join("settings"))
}

fn get_user_settings_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(get_settings_dir(app)?.join("settings.json"))
}

fn get_workspace_settings_path(app: &AppHandle, workspace: &str) -> Result<PathBuf, String> {
    use std::collections::hash_map::DefaultHasher;
    use std::hash::{Hash, Hasher};
    let mut hasher = DefaultHasher::new();
    workspace.hash(&mut hasher);
    let hash = hasher.finish();
    Ok(get_settings_dir(app)?.join(format!("workspace_{:x}.json", hash)))
}

#[tauri::command]
pub async fn get_user_settings(app: AppHandle) -> Result<UserSettings, String> {
    let Ok(path) = get_user_settings_path(&app) else {
        return Ok(UserSettings::default());
    };
    if !path.exists() {
        return Ok(UserSettings::default());
    }
    match fs::read(&path).await {
        Ok(bytes) => {
            let content = crate::file_system::decode_text_bytes(&bytes);
            Ok(serde_json::from_str(&content).unwrap_or_default())
        }
        Err(_) => Ok(UserSettings::default()),
    }
}

#[tauri::command]
pub async fn set_user_settings(app: AppHandle, settings: UserSettings) -> Result<(), String> {
    let dir = get_settings_dir(&app)?;
    if !dir.exists() {
        fs::create_dir_all(&dir)
            .await
            .map_err(|e| format!("Failed to create settings dir: {}", e))?;
    }

    let path = get_user_settings_path(&app)?;
    let content = serde_json::to_string_pretty(&settings)
        .map_err(|e| format!("Failed to serialize settings: {}", e))?;

    fs::write(&path, content)
        .await
        .map_err(|e| format!("Failed to write settings: {}", e))?;

    Ok(())
}

#[tauri::command]
pub async fn get_workspace_settings(
    app: AppHandle,
    workspace_path: String,
) -> Result<WorkspaceSettings, String> {
    let Ok(path) = get_workspace_settings_path(&app, &workspace_path) else {
        return Ok(WorkspaceSettings::default());
    };
    if !path.exists() {
        return Ok(WorkspaceSettings::default());
    }
    match fs::read(&path).await {
        Ok(bytes) => {
            let content = crate::file_system::decode_text_bytes(&bytes);
            Ok(serde_json::from_str(&content).unwrap_or_default())
        }
        Err(_) => Ok(WorkspaceSettings::default()),
    }
}

#[tauri::command]
pub async fn set_workspace_settings(
    app: AppHandle,
    workspace_path: String,
    settings: WorkspaceSettings,
) -> Result<(), String> {
    let dir = get_settings_dir(&app)?;
    if !dir.exists() {
        fs::create_dir_all(&dir)
            .await
            .map_err(|e| format!("Failed to create settings dir: {}", e))?;
    }

    let path = get_workspace_settings_path(&app, &workspace_path)?;
    let content = serde_json::to_string_pretty(&settings)
        .map_err(|e| format!("Failed to serialize workspace settings: {}", e))?;

    fs::write(&path, content)
        .await
        .map_err(|e| format!("Failed to write workspace settings: {}", e))?;

    Ok(())
}

#[tauri::command]
pub async fn reset_user_settings(app: AppHandle) -> Result<UserSettings, String> {
    let default = UserSettings::default();
    set_user_settings(app.clone(), default.clone()).await?;
    Ok(default)
}

#[tauri::command]
pub async fn get_default_settings() -> Result<UserSettings, String> {
    Ok(UserSettings::default())
}
