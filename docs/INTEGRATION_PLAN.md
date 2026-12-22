# Rustor Integration Plan

## Phase 1: Core Editor Verification ✅

### Build Verification
```bash
cd C:\Code\Rustor\src-tauri
cargo build --manifest-path Cargo.toml
```

### Unit Tests
```bash
cd C:\Code\Rustor\src-tauri
cargo test --manifest-path Cargo.toml
```

### Frontend Tests
```bash
cd C:\Code\Rustor\rustor
npm run test
```

### E2E Tests
```bash
cd C:\Code\Rustor\rustor
npm run test:e2e
```

### Manual Verification
```bash
cd C:\Code\Rustor\src-tauri
cargo run --manifest-path Cargo.toml
```

### Checklist
- [ ] Core editor builds without errors
- [ ] File system operations work (read, write, create, delete, rename)
- [ ] File tree displays correctly with filtering
- [ ] File watcher emits events
- [ ] Monaco Editor loads and functions
- [ ] Terminal creates PTY and handles I/O
- [ ] Git status shows correct file states
- [ ] Git diff shows changes
- [ ] Window controls work (drag, minimize, maximize, close)

## Phase 2: Settings System Integration

### Backend Verification
```bash
cd C:\Code\Rustor\src-tauri
cargo test --manifest-path Cargo.toml settings
cargo test --manifest-path Cargo.toml keybindings
```

### Frontend Integration Steps

1. **Settings Store** (Zustand)
   - Create `src/stores/settingsStore.ts`
   - Implement persistence to localStorage/Tauri commands
   - Add actions for each settings category

2. **Settings UI Components**
   - `src/components/settings/SettingsPanel.tsx` - Main panel
   - `src/components/settings/EditorSettings.tsx` - Editor preferences
   - `src/components/settings/TerminalSettings.tsx` - Terminal preferences
   - `src/components/settings/WorkbenchSettings.tsx` - UI preferences
   - `src/components/settings/FilesSettings.tsx` - File preferences
   - `src/components/settings/ExtensionsSettings.tsx` - Extension preferences
   - `src/components/settings/RustSettings.tsx` - Rust-specific settings

3. **Keybindings Editor**
   - `src/components/settings/KeybindingsEditor.tsx`
   - Profile selector (VS Code, Vim, JetBrains, Emacs)
   - Search/filter keybindings
   - Edit keybinding (record keystrokes)
   - Reset to defaults
   - JSON editor for advanced users

4. **Theme Selector**
   - `src/components/settings/ThemeSelector.tsx`
   - Predefined themes (Dark+, Light+, etc.)
   - Custom color customizations
   - Icon theme selector

5. **Settings Persistence**
   - Call `get_user_settings` on startup
   - Call `set_user_settings` on changes (debounced)
   - Call `get_workspace_settings` when opening workspace
   - Handle profile switching

### Backend Commands to Connect
| Command | Frontend Use |
|---------|-------------|
| `get_user_settings` | Load settings on startup |
| `set_user_settings` | Save settings changes |
| `reset_user_settings` | Reset to defaults button |
| `get_default_settings` | Show defaults in UI |
| `get_workspace_settings` | Load workspace-specific settings |
| `set_workspace_settings` | Save workspace settings |
| `get_keybindings` | Load keybindings for editor |
| `set_keybindings` | Save custom keybindings |
| `get_keymap_profiles` | Populate profile selector |
| `set_keymap_profile` | Apply selected profile |
| `reset_keybindings` | Reset keybindings to default |

### Checklist
- [ ] Settings store created and connected to backend
- [ ] All settings categories have UI components
- [ ] Settings persist across restarts
- [ ] Workspace settings work
- [ ] Keybindings editor functional
- [ ] Profile switching works
- [ ] Theme selector changes editor theme
- [ ] Settings apply to Monaco Editor immediately

## Phase 3: Extensions Integration

### Prerequisites
- Add `wasmtime` to Cargo.toml
- Add `wasmtime-wasi`, `wasi-common`, `wasi-cap-std-sync`, `cap-std`, `async-trait`
- Create extension host module

### Backend Implementation
1. **Extension Host** (`src/extension/host.rs`)
   - WASM runtime initialization
   - Extension loading from .wasm files
   - Capability-based security (WASI)
   - Extension lifecycle management

2. **Extension Manager** (`src/extension/manager.rs`)
   - Install/uninstall extensions
   - Marketplace API integration
   - Activation event handling
   - Extension contribution points

3. **Marketplace Client** (`src/extension/marketplace.rs`)
   - VS Code Marketplace API
   - Search, categories, popular, trending
   - Version management

### Frontend Integration
1. **Extensions View** (`src/components/extensions/ExtensionsView.tsx`)
   - Installed extensions list
   - Marketplace search
   - Categories sidebar
   - Extension details panel

2. **Extension Manager UI**
   - Install/uninstall buttons
   - Enable/disable toggle
   - Update notifications
   - Recommendations panel

### Checklist
- [ ] wasmtime compiles and runs
- [ ] Extension host loads WASM modules
- [ ] Extensions can be installed from marketplace
- [ ] Extensions activate on events
- [ ] Extension contributions work (commands, views, etc.)
- [ ] Extension UI integrated in sidebar

## Phase 4: Debugging (DAP) Integration

### Prerequisites
- Add `dap` crate (when stable)
- Add debug adapter implementations

### Backend Implementation
1. **DAP Client** (`src/dap/client.rs`)
   - DAP protocol implementation
   - Connection management
   - Request/response handling
   - Event streaming

2. **Debug Session Manager** (`src/dap/session.rs`)
   - Session lifecycle
   - Breakpoint management
   - Variable inspection
   - Stack trace handling

3. **Debug Adapters** (`src/dap/adapters/`)
   - Node.js (via vscode-chrome-debug)
   - Python (via debugpy)
   - Rust (via codelldb/rust-analyzer)
   - Generic adapter interface

### Frontend Integration
1. **Debug Panel** (`src/components/debug/DebugPanel.tsx`)
   - Variables view
   - Watch expressions
   - Call stack
   - Breakpoints list

2. **Debug Toolbar**
   - Continue, step over, step in, step out, stop, restart
   - Breakpoint toggle in editor

3. **Launch Configuration**
   - `launch.json` editor
   - Configuration templates per language

### Checklist
- [ ] DAP client connects to debug adapters
- [ ] Breakpoints set/removed in editor
- [ ] Variables view shows scope variables
- [ ] Watch expressions evaluate
- [ ] Call stack navigation works
- [ ] Step debugging works
- [ ] Multiple debug adapters supported

## Phase 5: Remote Development Integration

### Prerequisites
- Add `ssh2`, `tokio-ssh2`, `tokio-tungstenite`, `whoami`
- Add Docker SDK for DevContainers

### Backend Implementation
1. **SSH Client** (`src/remote/ssh.rs`)
   - Connection management
   - Authentication (password, key, agent)
   - SFTP file operations
   - Remote terminal (PTY)

2. **WSL Integration** (`src/remote/wsl.rs`)
   - Distribution detection
   - Path translation
   - Command execution

3. **DevContainer Manager** (`src/remote/devcontainer.rs`)
   - Docker container lifecycle
   - Port forwarding
   - Volume mounting
   - Post-create/start/attach commands

4. **Tunnel Manager** (`src/remote/tunnel.rs`)
   - Local-to-remote port forwarding
   - Remote-to-local port forwarding
   - WebSocket transport

### Frontend Integration
1. **Remote Explorer** (`src/components/remote/RemoteExplorer.tsx`)
   - Connection list
   - SSH target manager
   - WSL distributions
   - DevContainer configurations

2. **Remote File Tree**
   - Browse remote files
   - Open remote files in editor
   - Remote terminal

3. **Connection UI**
   - New SSH connection dialog
   - DevContainer setup wizard
   - Connection status indicator

### Checklist
- [ ] SSH connections work
- [ ] Remote file browsing works
- [ ] Remote terminal works
- [ ] Port forwarding works
- [ ] WSL detection works
- [ ] DevContainer build/start works
- [ ] Remote extensions work

## Cross-Phase Integration

### Command Registration
All Tauri commands must be registered in `src/main.rs`:
```rust
.invoke_handler(tauri::generate_handler![
    // Phase 1
    fs::get_file_tree,
    fs::read_file,
    fs::write_file,
    fs::create_file,
    fs::delete_file,
    fs::rename_file,
    git::get_git_status,
    git::get_git_diff,
    terminal::create_terminal,
    terminal::write_terminal,
    terminal::resize_terminal,
    terminal::close_terminal,
    window::start_drag,
    window::minimize_window,
    window::toggle_maximize,
    window::close_window,
    // Phase 2
    settings::get_user_settings,
    settings::set_user_settings,
    settings::reset_user_settings,
    settings::get_default_settings,
    settings::get_workspace_settings,
    settings::set_workspace_settings,
    keybindings::get_keybindings,
    keybindings::set_keybindings,
    keybindings::get_keymap_profiles,
    keybindings::set_keymap_profile,
    keybindings::reset_keybindings,
    // Phase 3 (when implemented)
    // extension::extension_get_all,
    // ...
    // Phase 4 (when implemented)
    // dap::dap_get_launch_configurations,
    // ...
    // Phase 5 (when implemented)
    // remote::remote_connect_ssh,
    // ...
])
```

### State Management
- `TerminalState` - Managed in main.rs
- Add `SettingsState` for cached settings
- Add `ExtensionState` for loaded extensions
- Add `DebugState` for active debug sessions
- Add `RemoteState` for active connections

### Event System
Backend emits events to frontend:
- `file-changed` - File watcher
- `terminal-output-{id}` - Terminal stdout/stderr
- `terminal-exit-{id}` - Terminal closed
- `git-status-changed` - Git status updates
- `settings-changed` - Settings modified
- `extension-output` - Extension logs
- `debug-event` - DAP events
- `remote-output` - Remote terminal output

## Testing Strategy

### Unit Tests (Backend)
```bash
cargo test --manifest-path Cargo.toml
```

### Unit Tests (Frontend)
```bash
cd rustor && npm run test
```

### Integration Tests
```bash
cd src-tauri && cargo test --test integration
```

### E2E Tests
```bash
cd rustor && npm run test:e2e
```

### Manual Test Scenarios
1. Open project → File tree loads → Open file → Edit → Save
2. Open terminal → Run command → See output
3. Git: Modify file → See status → View diff → Stage → Commit
4. Settings: Change font size → Apply → Editor updates
5. Keybindings: Switch to Vim → Test vim keys
6. Theme: Switch theme → Editor updates colors
7. Workspace: Open folder → Settings apply → Close → Reopen

## Deployment Checklist

### Pre-Release
- [ ] All tests pass
- [ ] No clippy warnings
- [ ] No cargo audit vulnerabilities
- [ ] Bundle size acceptable
- [ ] Startup time < 3 seconds
- [ ] Memory usage < 500MB idle

### Platform Testing
- [ ] Windows 10/11
- [ ] macOS (Intel + Apple Silicon)
- [ ] Linux (Ubuntu, Fedora, Arch)

### Distribution
- [ ] MSIX for Windows Store
- [ ] DMG for macOS
- [ ] AppImage/Flatpak for Linux
- [ ] GitHub Releases with auto-updater