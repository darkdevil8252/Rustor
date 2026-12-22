import { create } from 'zustand'
import { invoke } from '@tauri-apps/api/core'

// Editor Settings
export interface EditorSettings {
  fontSize: number
  fontFamily: string
  fontLigatures: boolean
  lineHeight: number
  tabSize: number
  insertSpaces: boolean
  detectIndentation: boolean
  wordWrap: string
  minimapEnabled: boolean
  lineNumbers: string
  renderWhitespace: string
  renderControlCharacters: boolean
  folding: boolean
  matchBrackets: string
  autoClosingBrackets: string
  autoClosingQuotes: string
  formatOnPaste: boolean
  formatOnType: boolean
  cursorBlinking: string
  cursorSmoothCaretAnimation: string
  smoothScrolling: boolean
  bracketPairColorization: boolean
  guidesIndentation: boolean
  guidesBracketPairs: string
  showFoldingControls: string
  glyphMargin: boolean
  overviewRulerLanes: number
  overviewRulerBorder: boolean
  hoverEnabled: boolean
  hoverDelay: number
  suggestOnTriggerCharacters: boolean
  acceptSuggestionOnEnter: string
  acceptSuggestionOnCommitCharacter: boolean
  quickSuggestionsOther: boolean
  quickSuggestionsComments: boolean
  quickSuggestionsStrings: boolean
  parameterHintsEnabled: boolean
  parameterHintsCycle: boolean
}

// Terminal Settings
export interface TerminalSettings {
  shell: string
  fontSize: number
  fontFamily: string
  cursorBlink: boolean
  cursorStyle: string
  scrollback: number
  env: Record<string, string>
}

// Workbench Settings
export interface WorkbenchSettings {
  theme: string
  colorCustomizations: Record<string, string>
  iconTheme: string
  activityBarVisible: boolean
  sideBarVisible: boolean
  panelPosition: string
  editorTabsVisible: boolean
  editorWrapTabs: boolean
  editorTabSizing: string
  editorTabCloseButton: string
  sidebarWidth: number
  panelHeight: number
  startupEditor: string
  openMode: string
  restoreWindows: string
  languageLocale: string
}

// Files Settings
export interface FilesSettings {
  autoSave: string
  autoSaveDelay: number
  hotExit: string
  trimTrailingWhitespace: boolean
  insertFinalNewline: boolean
  trimFinalNewlines: boolean
  defaultLanguage: string
  encoding: string
  eol: string
  associations: Record<string, string>
  exclude: Record<string, boolean>
  watcherExclude: Record<string, boolean>
  maxFileSize: number
}

// Extensions Settings
export interface ExtensionsSettings {
  autoUpdate: boolean
  autoCheckUpdates: boolean
  showRecommendations: boolean
  ignoreRecommendations: string[]
}

// Rust Settings
export interface RustfmtSettings {
  edition: string
  configPath: string
  args: string[]
}

export interface ClippySettings {
  args: string[]
}

export interface RustSettings {
  rustfmt: RustfmtSettings
  clippy: ClippySettings
  checkOnSave: boolean
  allTargets: boolean
  allFeatures: boolean
  cargoPath: string
  rustfmtPath: string
  rlsPath: string
}

// Language-specific settings
export interface LanguageSpecificSettings {
  [language: string]: Record<string, unknown> | undefined
}

// Profile settings
export interface UserSettings {
  editor: EditorSettings
  terminal: TerminalSettings
  workbench: WorkbenchSettings
  files: FilesSettings
  extensions: ExtensionsSettings
  rust: RustSettings
  languageSpecific: LanguageSpecificSettings
  profiles: Record<string, UserSettings>
  activeProfile: string
}

// Workspace settings
export interface WorkspaceSettings {
  editor?: Partial<EditorSettings>
  terminal?: Partial<TerminalSettings>
  workbench?: Partial<WorkbenchSettings>
  files?: Partial<FilesSettings>
  extensions?: Partial<ExtensionsSettings>
  rust?: Partial<RustSettings>
  languageSpecific?: Partial<LanguageSpecificSettings>
}

// Setting definition for UI
export interface SettingDefinition {
  key: string
  label: string
  description: string
  type: 'string' | 'number' | 'boolean' | 'enum' | 'array' | 'object'
  default: unknown
  options?: { value: string; label: string }[]
  category: string
  scope: 'user' | 'workspace' | 'both'
  requiresRestart?: boolean
  deprecated?: boolean
  markdownDescription?: string
}

// Settings categories
export interface SettingsCategory {
  id: string
  label: string
  icon: React.ReactNode
  settings: SettingDefinition[]
  matchCount?: number
}

interface SettingsState {
  userSettings: UserSettings | null
  workspaceSettings: WorkspaceSettings | null
  mergedSettings: UserSettings | null
  isLoading: boolean
  error: string | null
  searchQuery: string
  activeCategory: string
  showModifiedOnly: boolean
  workspacePath: string | null

  // Actions
  loadUserSettings: () => Promise<void>
  loadWorkspaceSettings: (workspacePath: string) => Promise<void>
  updateUserSetting: <K extends keyof UserSettings>(section: K, key: string, value: unknown) => Promise<void>
  updateWorkspaceSetting: <K extends keyof WorkspaceSettings>(section: K, key: string, value: unknown) => Promise<void>
  resetUserSettings: () => Promise<void>
  resetWorkspaceSettings: () => Promise<void>
  setSearchQuery: (query: string) => void
  setActiveCategory: (category: string) => void
  setShowModifiedOnly: (show: boolean) => void
  getEffectiveSetting: (section: keyof UserSettings, key: string) => unknown
  getSettingDefinition: (key: string) => SettingDefinition | undefined
  getCategories: () => SettingsCategory[]
  applyProfile: (profileName: string) => Promise<void>
  createProfile: (name: string, settings: UserSettings) => Promise<void>
  deleteProfile: (name: string) => Promise<void>
  setWorkspacePath: (path: string) => void
  mergeSettings: () => void
}

const defaultEditorSettings: EditorSettings = {
  fontSize: 14,
  fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
  fontLigatures: true,
  lineHeight: 22,
  tabSize: 4,
  insertSpaces: true,
  detectIndentation: true,
  wordWrap: 'on',
  minimapEnabled: true,
  lineNumbers: 'on',
  renderWhitespace: 'selection',
  renderControlCharacters: true,
  folding: true,
  matchBrackets: 'always',
  autoClosingBrackets: 'always',
  autoClosingQuotes: 'always',
  formatOnPaste: true,
  formatOnType: true,
  cursorBlinking: 'phase',
  cursorSmoothCaretAnimation: 'on',
  smoothScrolling: true,
  bracketPairColorization: true,
  guidesIndentation: true,
  guidesBracketPairs: 'active',
  showFoldingControls: 'always',
  glyphMargin: true,
  overviewRulerLanes: 3,
  overviewRulerBorder: false,
  hoverEnabled: true,
  hoverDelay: 300,
  suggestOnTriggerCharacters: true,
  acceptSuggestionOnEnter: 'on',
  acceptSuggestionOnCommitCharacter: true,
  quickSuggestionsOther: true,
  quickSuggestionsComments: false,
  quickSuggestionsStrings: false,
  parameterHintsEnabled: true,
  parameterHintsCycle: true,
}

const defaultTerminalSettings: TerminalSettings = {
  shell: 'powershell.exe',
  fontSize: 14,
  fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
  cursorBlink: true,
  cursorStyle: 'block',
  scrollback: 10000,
  env: { TERM: 'xterm-256color' },
}

const defaultWorkbenchSettings: WorkbenchSettings = {
  theme: 'dark-plus',
  colorCustomizations: {},
  iconTheme: 'vs-seti',
  activityBarVisible: true,
  sideBarVisible: true,
  panelPosition: 'bottom',
  editorTabsVisible: true,
  editorWrapTabs: true,
  editorTabSizing: 'fit',
  editorTabCloseButton: 'right',
  sidebarWidth: 280,
  panelHeight: 300,
  startupEditor: 'welcome',
  openMode: 'none',
  restoreWindows: 'preserve',
  languageLocale: 'en',
}

const defaultFilesSettings: FilesSettings = {
  autoSave: 'off',
  autoSaveDelay: 1000,
  hotExit: 'onExit',
  trimTrailingWhitespace: true,
  insertFinalNewline: true,
  trimFinalNewlines: true,
  defaultLanguage: 'plaintext',
  encoding: 'utf8',
  eol: '\n',
  associations: {
    '*.rs': 'rust',
    '*.tsx': 'typescriptreact',
    '*.jsx': 'javascriptreact',
  },
  exclude: {
    '**/node_modules': true,
    '**/.git': true,
    '**/target': true,
    '**/dist': true,
    '**/build': true,
  },
  watcherExclude: {
    '**/node_modules/**': true,
    '**/.git/**': true,
  },
  maxFileSize: 50 * 1024 * 1024,
}

const defaultExtensionsSettings: ExtensionsSettings = {
  autoUpdate: true,
  autoCheckUpdates: true,
  showRecommendations: true,
  ignoreRecommendations: [],
}

const defaultRustSettings: RustSettings = {
  rustfmt: {
    edition: '2021',
    configPath: '',
    args: [],
  },
  clippy: {
    args: [],
  },
  checkOnSave: true,
  allTargets: false,
  allFeatures: false,
  cargoPath: 'cargo',
  rustfmtPath: 'rustfmt',
  rlsPath: 'rust-analyzer',
}

const defaultUserSettings: UserSettings = {
  editor: defaultEditorSettings,
  terminal: defaultTerminalSettings,
  workbench: defaultWorkbenchSettings,
  files: defaultFilesSettings,
  extensions: defaultExtensionsSettings,
  rust: defaultRustSettings,
  languageSpecific: {},
  profiles: {},
  activeProfile: '',
}

// Setting definitions for UI
const settingDefinitions: SettingDefinition[] = [
  // Editor
  { key: 'editor.fontSize', label: 'Font Size', description: 'Controls the font size in pixels', type: 'number', default: 14, category: 'Editor', scope: 'both', options: [10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24].map(v => ({ value: v.toString(), label: `${v}px` })) },
  { key: 'editor.fontFamily', label: 'Font Family', description: 'Font family for the editor', type: 'string', default: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace", category: 'Editor', scope: 'both' },
  { key: 'editor.fontLigatures', label: 'Font Ligatures', description: 'Enables/Disables font ligatures', type: 'boolean', default: true, category: 'Editor', scope: 'both' },
  { key: 'editor.lineHeight', label: 'Line Height', description: 'Line height as a multiplier of font size', type: 'number', default: 22, category: 'Editor', scope: 'both' },
  { key: 'editor.tabSize', label: 'Tab Size', description: 'Number of spaces a tab equals', type: 'number', default: 4, category: 'Editor', scope: 'both', options: [2, 3, 4, 6, 8].map(v => ({ value: v.toString(), label: v.toString() })) },
  { key: 'editor.insertSpaces', label: 'Insert Spaces', description: 'Insert spaces when pressing Tab', type: 'boolean', default: true, category: 'Editor', scope: 'both' },
  { key: 'editor.detectIndentation', label: 'Detect Indentation', description: 'Automatically detect indentation from file content', type: 'boolean', default: true, category: 'Editor', scope: 'both' },
  { key: 'editor.wordWrap', label: 'Word Wrap', description: 'Controls how lines wrap', type: 'enum', default: 'on', options: [{ value: 'off', label: 'Off' }, { value: 'on', label: 'On' }, { value: 'wordWrapColumn', label: 'Word Wrap Column' }, { value: 'bounded', label: 'Bounded' }], category: 'Editor', scope: 'both' },
  { key: 'editor.minimapEnabled', label: 'Minimap', description: 'Show minimap', type: 'boolean', default: true, category: 'Editor', scope: 'both' },
  { key: 'editor.lineNumbers', label: 'Line Numbers', description: 'Controls line numbers display', type: 'enum', default: 'on', options: [{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }, { value: 'relative', label: 'Relative' }, { value: 'interval', label: 'Interval' }], category: 'Editor', scope: 'both' },
  { key: 'editor.renderWhitespace', label: 'Render Whitespace', description: 'Render whitespace characters', type: 'enum', default: 'selection', options: [{ value: 'none', label: 'None' }, { value: 'selection', label: 'Selection' }, { value: 'trailing', label: 'Trailing' }, { value: 'all', label: 'All' }], category: 'Editor', scope: 'both' },
  { key: 'editor.renderControlCharacters', label: 'Render Control Characters', description: 'Render control characters', type: 'boolean', default: true, category: 'Editor', scope: 'both' },
  { key: 'editor.folding', label: 'Folding', description: 'Enable code folding', type: 'boolean', default: true, category: 'Editor', scope: 'both' },
  { key: 'editor.matchBrackets', label: 'Match Brackets', description: 'Highlight matching brackets', type: 'enum', default: 'always', options: [{ value: 'always', label: 'Always' }, { value: 'near', label: 'Near' }, { value: 'never', label: 'Never' }], category: 'Editor', scope: 'both' },
  { key: 'editor.autoClosingBrackets', label: 'Auto Close Brackets', description: 'Automatically close brackets', type: 'enum', default: 'always', options: [{ value: 'always', label: 'Always' }, { value: 'languageDefined', label: 'Language Defined' }, { value: 'beforeWhitespace', label: 'Before Whitespace' }, { value: 'never', label: 'Never' }], category: 'Editor', scope: 'both' },
  { key: 'editor.autoClosingQuotes', label: 'Auto Close Quotes', description: 'Automatically close quotes', type: 'enum', default: 'always', options: [{ value: 'always', label: 'Always' }, { value: 'languageDefined', label: 'Language Defined' }, { value: 'beforeWhitespace', label: 'Before Whitespace' }, { value: 'never', label: 'Never' }], category: 'Editor', scope: 'both' },
  { key: 'editor.formatOnPaste', label: 'Format on Paste', description: 'Format pasted content', type: 'boolean', default: true, category: 'Editor', scope: 'both' },
  { key: 'editor.formatOnType', label: 'Format on Type', description: 'Format as you type', type: 'boolean', default: true, category: 'Editor', scope: 'both' },
  { key: 'editor.cursorBlinking', label: 'Cursor Blinking', description: 'Cursor blinking style', type: 'enum', default: 'phase', options: [{ value: 'blink', label: 'Blink' }, { value: 'smooth', label: 'Smooth' }, { value: 'phase', label: 'Phase' }, { value: 'expand', label: 'Expand' }, { value: 'solid', label: 'Solid' }], category: 'Editor', scope: 'both' },
  { key: 'editor.cursorSmoothCaretAnimation', label: 'Smooth Caret Animation', description: 'Smooth caret animation', type: 'enum', default: 'on', options: [{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }], category: 'Editor', scope: 'both' },
  { key: 'editor.smoothScrolling', label: 'Smooth Scrolling', description: 'Smooth scrolling', type: 'boolean', default: true, category: 'Editor', scope: 'both' },
  { key: 'editor.bracketPairColorization', label: 'Bracket Pair Colorization', description: 'Colorize matching brackets', type: 'boolean', default: true, category: 'Editor', scope: 'both' },
  { key: 'editor.guidesIndentation', label: 'Indentation Guides', description: 'Show indentation guides', type: 'boolean', default: true, category: 'Editor', scope: 'both' },
  { key: 'editor.guidesBracketPairs', label: 'Bracket Pair Guides', description: 'Show bracket pair guides', type: 'enum', default: 'active', options: [{ value: 'active', label: 'Active' }, { value: 'never', label: 'Never' }], category: 'Editor', scope: 'both' },
  { key: 'editor.showFoldingControls', label: 'Folding Controls', description: 'Show folding controls', type: 'enum', default: 'always', options: [{ value: 'always', label: 'Always' }, { value: 'mouseover', label: 'Mouseover' }], category: 'Editor', scope: 'both' },
  { key: 'editor.glyphMargin', label: 'Glyph Margin', description: 'Show glyph margin', type: 'boolean', default: true, category: 'Editor', scope: 'both' },
  { key: 'editor.overviewRulerLanes', label: 'Overview Ruler Lanes', description: 'Number of overview ruler lanes', type: 'number', default: 3, category: 'Editor', scope: 'both' },
  { key: 'editor.overviewRulerBorder', label: 'Overview Ruler Border', description: 'Show overview ruler border', type: 'boolean', default: false, category: 'Editor', scope: 'both' },
  { key: 'editor.hoverEnabled', label: 'Hover Enabled', description: 'Enable hover', type: 'boolean', default: true, category: 'Editor', scope: 'both' },
  { key: 'editor.hoverDelay', label: 'Hover Delay', description: 'Hover delay in ms', type: 'number', default: 300, category: 'Editor', scope: 'both' },
  { key: 'editor.suggestOnTriggerCharacters', label: 'Suggest on Trigger Characters', description: 'Show suggestions on trigger characters', type: 'boolean', default: true, category: 'Editor', scope: 'both' },
  { key: 'editor.acceptSuggestionOnEnter', label: 'Accept Suggestion on Enter', description: 'Accept suggestion on Enter', type: 'enum', default: 'on', options: [{ value: 'on', label: 'On' }, { value: 'smart', label: 'Smart' }, { value: 'off', label: 'Off' }], category: 'Editor', scope: 'both' },
  { key: 'editor.acceptSuggestionOnCommitCharacter', label: 'Accept Suggestion on Commit Character', description: 'Accept suggestion on commit character', type: 'boolean', default: true, category: 'Editor', scope: 'both' },
  { key: 'editor.quickSuggestionsOther', label: 'Quick Suggestions (Other)', description: 'Show quick suggestions in other contexts', type: 'boolean', default: true, category: 'Editor', scope: 'both' },
  { key: 'editor.quickSuggestionsComments', label: 'Quick Suggestions (Comments)', description: 'Show quick suggestions in comments', type: 'boolean', default: false, category: 'Editor', scope: 'both' },
  { key: 'editor.quickSuggestionsStrings', label: 'Quick Suggestions (Strings)', description: 'Show quick suggestions in strings', type: 'boolean', default: false, category: 'Editor', scope: 'both' },
  { key: 'editor.parameterHintsEnabled', label: 'Parameter Hints', description: 'Enable parameter hints', type: 'boolean', default: true, category: 'Editor', scope: 'both' },
  { key: 'editor.parameterHintsCycle', label: 'Parameter Hints Cycle', description: 'Cycle parameter hints', type: 'boolean', default: true, category: 'Editor', scope: 'both' },

  // Terminal
  { key: 'terminal.shell', label: 'Shell', description: 'Default shell', type: 'string', default: 'powershell.exe', category: 'Terminal', scope: 'both' },
  { key: 'terminal.fontSize', label: 'Font Size', description: 'Terminal font size', type: 'number', default: 14, category: 'Terminal', scope: 'both' },
  { key: 'terminal.fontFamily', label: 'Font Family', description: 'Terminal font family', type: 'string', default: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace", category: 'Terminal', scope: 'both' },
  { key: 'terminal.cursorBlink', label: 'Cursor Blink', description: 'Terminal cursor blink', type: 'boolean', default: true, category: 'Terminal', scope: 'both' },
  { key: 'terminal.cursorStyle', label: 'Cursor Style', description: 'Terminal cursor style', type: 'enum', default: 'block', options: [{ value: 'block', label: 'Block' }, { value: 'underline', label: 'Underline' }, { value: 'bar', label: 'Bar' }], category: 'Terminal', scope: 'both' },
  { key: 'terminal.scrollback', label: 'Scrollback', description: 'Terminal scrollback lines', type: 'number', default: 10000, category: 'Terminal', scope: 'both' },

  // Workbench
  { key: 'workbench.theme', label: 'Color Theme', description: 'Color theme', type: 'enum', default: 'dark-plus', options: [
    { value: 'dark-plus', label: 'Dark+ (Default Dark)' },
    { value: 'light-plus', label: 'Light+ (Default Light)' },
    { value: 'hc-black', label: 'High Contrast' },
    { value: 'monokai', label: 'Monokai' },
    { value: 'dracula', label: 'Dracula' },
    { value: 'github-dark', label: 'GitHub Dark' },
    { value: 'github-light', label: 'GitHub Light' },
    { value: 'solarized-light', label: 'Solarized Light' },
  ], category: 'Workbench', scope: 'both' },
  { key: 'workbench.iconTheme', label: 'Icon Theme', description: 'File icon theme', type: 'enum', default: 'vs-seti', options: [
    { value: 'vs-seti', label: 'Seti (Default)' },
    { value: 'vs-minimal', label: 'Minimal' },
    { value: 'none', label: 'None' },
  ], category: 'Workbench', scope: 'both' },
  { key: 'workbench.activityBarVisible', label: 'Activity Bar Visible', description: 'Show activity bar', type: 'boolean', default: true, category: 'Workbench', scope: 'both' },
  { key: 'workbench.sideBarVisible', label: 'Sidebar Visible', description: 'Show sidebar', type: 'boolean', default: true, category: 'Workbench', scope: 'both' },
  { key: 'workbench.panelPosition', label: 'Panel Position', description: 'Panel position', type: 'enum', default: 'bottom', options: [{ value: 'bottom', label: 'Bottom' }, { value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }], category: 'Workbench', scope: 'both' },
  { key: 'workbench.editorTabsVisible', label: 'Editor Tabs Visible', description: 'Show editor tabs', type: 'boolean', default: true, category: 'Workbench', scope: 'both' },
  { key: 'workbench.editorWrapTabs', label: 'Wrap Tabs', description: 'Wrap tabs when many are open', type: 'boolean', default: true, category: 'Workbench', scope: 'both' },
  { key: 'workbench.editorTabSizing', label: 'Tab Sizing', description: 'Tab sizing strategy', type: 'enum', default: 'fit', options: [{ value: 'fit', label: 'Fit' }, { value: 'shrink', label: 'Shrink' }], category: 'Workbench', scope: 'both' },
  { key: 'workbench.editorTabCloseButton', label: 'Tab Close Button', description: 'Tab close button position', type: 'enum', default: 'right', options: [{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }, { value: 'off', label: 'Off' }], category: 'Workbench', scope: 'both' },
  { key: 'workbench.sidebarWidth', label: 'Sidebar Width', description: 'Sidebar width in pixels', type: 'number', default: 280, category: 'Workbench', scope: 'both' },
  { key: 'workbench.panelHeight', label: 'Panel Height', description: 'Panel height in pixels', type: 'number', default: 300, category: 'Workbench', scope: 'both' },
  { key: 'workbench.startupEditor', label: 'Startup Editor', description: 'Editor to show on startup', type: 'enum', default: 'welcome', options: [{ value: 'welcome', label: 'Welcome' }, { value: 'newUntitledFile', label: 'New Untitled File' }, { value: 'readOnly', label: 'Read Only' }, { value: 'none', label: 'None' }], category: 'Workbench', scope: 'both' },

  // Files
  { key: 'files.autoSave', label: 'Auto Save', description: 'Auto save mode', type: 'enum', default: 'off', options: [{ value: 'off', label: 'Off' }, { value: 'afterDelay', label: 'After Delay' }, { value: 'onFocusChange', label: 'On Focus Change' }, { value: 'onWindowChange', label: 'On Window Change' }], category: 'Files', scope: 'both' },
  { key: 'files.autoSaveDelay', label: 'Auto Save Delay', description: 'Auto save delay in ms', type: 'number', default: 1000, category: 'Files', scope: 'both' },
  { key: 'files.hotExit', label: 'Hot Exit', description: 'Hot exit behavior', type: 'enum', default: 'onExit', options: [{ value: 'off', label: 'Off' }, { value: 'onExit', label: 'On Exit' }, { value: 'onExitAndWindowClose', label: 'On Exit and Window Close' }], category: 'Files', scope: 'both' },
  { key: 'files.trimTrailingWhitespace', label: 'Trim Trailing Whitespace', description: 'Trim trailing whitespace on save', type: 'boolean', default: true, category: 'Files', scope: 'both' },
  { key: 'files.insertFinalNewline', label: 'Insert Final Newline', description: 'Insert final newline on save', type: 'boolean', default: true, category: 'Files', scope: 'both' },
  { key: 'files.trimFinalNewlines', label: 'Trim Final Newlines', description: 'Trim final newlines on save', type: 'boolean', default: true, category: 'Files', scope: 'both' },
  { key: 'files.defaultLanguage', label: 'Default Language', description: 'Default language for new files', type: 'string', default: 'plaintext', category: 'Files', scope: 'both' },
  { key: 'files.encoding', label: 'Encoding', description: 'Default file encoding', type: 'enum', default: 'utf8', options: [{ value: 'utf8', label: 'UTF-8' }, { value: 'utf16le', label: 'UTF-16 LE' }, { value: 'utf16be', label: 'UTF-16 BE' }, { value: 'latin1', label: 'Latin1' }], category: 'Files', scope: 'both' },
  { key: 'files.eol', label: 'End of Line', description: 'Default end of line sequence', type: 'enum', default: '\n', options: [{ value: '\n', label: 'LF (Unix)' }, { value: '\r\n', label: 'CRLF (Windows)' }], category: 'Files', scope: 'both' },
  { key: 'files.maxFileSize', label: 'Max File Size', description: 'Max file size to open (bytes)', type: 'number', default: 50 * 1024 * 1024, category: 'Files', scope: 'both' },

  // Extensions
  { key: 'extensions.autoUpdate', label: 'Auto Update', description: 'Automatically update extensions', type: 'boolean', default: true, category: 'Extensions', scope: 'both' },
  { key: 'extensions.autoCheckUpdates', label: 'Auto Check Updates', description: 'Automatically check for updates', type: 'boolean', default: true, category: 'Extensions', scope: 'both' },
  { key: 'extensions.showRecommendations', label: 'Show Recommendations', description: 'Show extension recommendations', type: 'boolean', default: true, category: 'Extensions', scope: 'both' },

  // Rust
  { key: 'rust.checkOnSave', label: 'Check on Save', description: 'Run cargo check on save', type: 'boolean', default: true, category: 'Rust', scope: 'both' },
  { key: 'rust.allTargets', label: 'All Targets', description: 'Check all targets', type: 'boolean', default: false, category: 'Rust', scope: 'both' },
  { key: 'rust.allFeatures', label: 'All Features', description: 'Check all features', type: 'boolean', default: false, category: 'Rust', scope: 'both' },
  { key: 'rust.cargoPath', label: 'Cargo Path', description: 'Path to cargo executable', type: 'string', default: 'cargo', category: 'Rust', scope: 'both' },
  { key: 'rust.rustfmtPath', label: 'Rustfmt Path', description: 'Path to rustfmt executable', type: 'string', default: 'rustfmt', category: 'Rust', scope: 'both' },
  { key: 'rust.rlsPath', label: 'Rust Analyzer Path', description: 'Path to rust-analyzer executable', type: 'string', default: 'rust-analyzer', category: 'Rust', scope: 'both' },

]

// Categories for settings UI
const categories: SettingsCategory[] = [
  { id: 'Common', label: 'Commonly Used', icon: null, settings: [] },
  { id: 'Editor', label: 'Editor', icon: null, settings: [] },
  { id: 'Terminal', label: 'Terminal', icon: null, settings: [] },
  { id: 'Workbench', label: 'Workbench', icon: null, settings: [] },
  { id: 'Files', label: 'Files', icon: null, settings: [] },
  { id: 'Extensions', label: 'Extensions', icon: null, settings: [] },
  { id: 'Rust', label: 'Rust', icon: null, settings: [] },
]

// Populate categories
settingDefinitions.forEach(def => {
  const cat = categories.find(c => c.id === def.category)
  if (cat) cat.settings.push(def)
})

// Add commonly used settings to Common category
const commonKeys = [
  'editor.fontSize',
  'editor.fontFamily',
  'editor.fontLigatures',
  'editor.tabSize',
  'editor.wordWrap',
  'editor.minimapEnabled',
  'editor.lineNumbers',
  'workbench.theme',
  'workbench.iconTheme',
  'workbench.sideBarVisible',
  'workbench.panelPosition',
  'files.autoSave',
  'files.trimTrailingWhitespace',
  'files.insertFinalNewline',
  'terminal.fontSize',
  'rust.checkOnSave',
]

commonKeys.forEach(key => {
  const def = settingDefinitions.find(d => d.key === key)
  if (def) {
    const commonCat = categories.find(c => c.id === 'Common')
    if (commonCat && !commonCat.settings.some(s => s.key === key)) {
      commonCat.settings.push(def)
    }
  }
})

export const useSettingsStore = create<SettingsState>((set, get) => ({
  userSettings: null,
  workspaceSettings: null,
  mergedSettings: null,
  isLoading: false,
  error: null,
  searchQuery: '',
  activeCategory: 'Common',
  showModifiedOnly: false,
  workspacePath: null,

  loadUserSettings: async () => {
    set({ isLoading: true, error: null })
    try {
      const settings = await invoke<UserSettings>('get_user_settings')
      set({ userSettings: settings, isLoading: false })
      get().mergeSettings()
    } catch (err) {
      set({ error: String(err), isLoading: false })
      // Use defaults on error
      set({ userSettings: defaultUserSettings, isLoading: false })
      get().mergeSettings()
    }
  },

  loadWorkspaceSettings: async (workspacePath: string) => {
    set({ workspacePath, isLoading: true, error: null })
    try {
      const settings = await invoke<WorkspaceSettings>('get_workspace_settings', { workspacePath })
      set({ workspaceSettings: settings, isLoading: false })
      get().mergeSettings()
    } catch (err) {
      set({ error: String(err), isLoading: false })
    }
  },

  mergeSettings: () => {
    const { userSettings, workspaceSettings } = get()
    if (!userSettings) return

    // Deep merge user and workspace settings
    const merged = JSON.parse(JSON.stringify(userSettings)) as UserSettings

    if (workspaceSettings) {
      if (workspaceSettings.editor) {
        merged.editor = { ...merged.editor, ...workspaceSettings.editor }
      }
      if (workspaceSettings.terminal) {
        merged.terminal = { ...merged.terminal, ...workspaceSettings.terminal }
      }
      if (workspaceSettings.workbench) {
        merged.workbench = { ...merged.workbench, ...workspaceSettings.workbench }
      }
      if (workspaceSettings.files) {
        merged.files = { ...merged.files, ...workspaceSettings.files }
      }
      if (workspaceSettings.extensions) {
        merged.extensions = { ...merged.extensions, ...workspaceSettings.extensions }
      }
      if (workspaceSettings.rust) {
        merged.rust = { ...merged.rust, ...workspaceSettings.rust }
      }
      if (workspaceSettings.languageSpecific) {
        merged.languageSpecific = { ...merged.languageSpecific, ...workspaceSettings.languageSpecific }
      }
    }

    set({ mergedSettings: merged })
  },

  updateUserSetting: async (section, key, value) => {
    const { userSettings } = get()
    if (!userSettings) return

    const newSettings = JSON.parse(JSON.stringify(userSettings)) as UserSettings
    ;(newSettings[section] as Record<string, unknown>)[key] = value

    try {
      await invoke('set_user_settings', { settings: newSettings })
      set({ userSettings: newSettings })
      get().mergeSettings()
    } catch (err) {
      set({ error: String(err) })
    }
  },

  updateWorkspaceSetting: async (section, key, value) => {
    const { workspaceSettings, workspacePath } = get()
    if (!workspacePath) return

    const newSettings = JSON.parse(JSON.stringify(workspaceSettings || {})) as WorkspaceSettings
    if (!newSettings[section]) {
      newSettings[section] = {} as any
    }
    ;(newSettings[section] as Record<string, unknown>)[key] = value

    try {
      await invoke('set_workspace_settings', { workspacePath, settings: newSettings })
      set({ workspaceSettings: newSettings })
      get().mergeSettings()
    } catch (err) {
      set({ error: String(err) })
    }
  },

  resetUserSettings: async () => {
    set({ isLoading: true, error: null })
    try {
      const settings = await invoke<UserSettings>('reset_user_settings')
      set({ userSettings: settings, isLoading: false })
      get().mergeSettings()
    } catch (err) {
      set({ error: String(err), isLoading: false })
    }
  },

  resetWorkspaceSettings: async () => {
    const { workspacePath } = get()
    if (!workspacePath) return

    try {
      await invoke('set_workspace_settings', { workspacePath, settings: {} })
      set({ workspaceSettings: {} })
      get().mergeSettings()
    } catch (err) {
      set({ error: String(err) })
    }
  },

  setSearchQuery: (query: string) => set({ searchQuery: query }),
  setActiveCategory: (category: string) => set({ activeCategory: category }),
  setShowModifiedOnly: (show: boolean) => set({ showModifiedOnly: show }),

  getEffectiveSetting: (section, key) => {
    const { mergedSettings } = get()
    if (!mergedSettings) return undefined
    return (mergedSettings[section] as Record<string, unknown>)[key]
  },

  getSettingDefinition: (key: string) => {
    return settingDefinitions.find(d => d.key === key)
  },

  getCategories: () => categories,

  applyProfile: async (profileName: string) => {
    const { userSettings } = get()
    if (!userSettings || !userSettings.profiles[profileName]) return

    const profile = userSettings.profiles[profileName]
    try {
      await invoke('set_user_settings', { settings: profile })
      set({ userSettings: { ...profile, activeProfile: profileName } })
      get().mergeSettings()
    } catch (err) {
      set({ error: String(err) })
    }
  },

  createProfile: async (name: string, settings: UserSettings) => {
    const { userSettings } = get()
    if (!userSettings) return

    const newSettings = {
      ...userSettings,
      profiles: {
        ...userSettings.profiles,
        [name]: settings,
      },
      activeProfile: name,
    }

    try {
      await invoke('set_user_settings', { settings: newSettings })
      set({ userSettings: newSettings })
    } catch (err) {
      set({ error: String(err) })
    }
  },

  deleteProfile: async (name: string) => {
    const { userSettings } = get()
    if (!userSettings) return

    const { [name]: _, ...remainingProfiles } = userSettings.profiles
    const newSettings = {
      ...userSettings,
      profiles: remainingProfiles,
      activeProfile: userSettings.activeProfile === name ? '' : userSettings.activeProfile,
    }

    try {
      await invoke('set_user_settings', { settings: newSettings })
      set({ userSettings: newSettings })
    } catch (err) {
      set({ error: String(err) })
    }
  },

  setWorkspacePath: (path: string) => set({ workspacePath: path }),
}))

// Selectors
export const useEditorSettings = () => useSettingsStore(state => state.mergedSettings?.editor || defaultEditorSettings)
export const useTerminalSettings = () => useSettingsStore(state => state.mergedSettings?.terminal || defaultTerminalSettings)
export const useWorkbenchSettings = () => useSettingsStore(state => state.mergedSettings?.workbench || defaultWorkbenchSettings)
export const useFilesSettings = () => useSettingsStore(state => state.mergedSettings?.files || defaultFilesSettings)
export const useExtensionsSettings = () => useSettingsStore(state => state.mergedSettings?.extensions || defaultExtensionsSettings)
export const useRustSettings = () => useSettingsStore(state => state.mergedSettings?.rust || defaultRustSettings)