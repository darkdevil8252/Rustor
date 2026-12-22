# Rustor Architecture Documentation

## Overview

Rustor is a modern code editor built with **Rust** (backend) and **TypeScript/React** (frontend), using **Tauri 2** as the bridge between them. It follows a modular architecture designed for extensibility, performance, and maintainability.

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Rustor Application                        │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────────┐     ┌──────────────────────────────────┐  │
│  │   Frontend       │     │   Backend (Rust)                 │  │
│  │   (React/TS)     │◄───►│   (Tauri Commands)               │  │
│  │                  │ IPC │                                  │  │
│  │  • Components    │     │  • File System                   │  │
│  │  • Stores        │     │  • Git Operations                │  │
│  │  • Editor        │     │  • Terminal                      │  │
│  │  • UI State      │     │  • LSP Client                    │  │
│  └──────────────────┘     │  • Extension Host (WASM)         │  │
│                           │  • DAP Client                     │  │
│                           └──────────────────────────────────┘  │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

## Frontend Architecture (React + TypeScript)

### State Management (Zustand)

Two primary stores manage application state:

**Workspace Store** (`src/store/workspace.ts`)
- File tree and project structure
- Open files and editor state
- File operations (read, write, create, delete, rename)
- Active file tracking

**UI Store** (`src/store/ui.ts`)
- Sidebar/panel visibility and dimensions
- Active panel tab (terminal, output, problems, debug)
- Command palette state
- Window layout preferences

### Component Hierarchy

```
App
├── TitleBar
├── MainLayout
│   ├── Sidebar
│   │   ├── FileExplorer
│   │   ├── Search
│   │   ├── Git
│   │   └── Extensions
│   ├── EditorArea
│   │   ├── TabBar
│   │   └── Editor (Monaco)
│   └── Panel
│       ├── Terminal
│       ├── Output
│       ├── Problems
│       └── Debug
└── CommandPalette (overlay)
```

### Key Components

- **Editor**: Monaco Editor wrapper with LSP integration
- **Sidebar**: Collapsible navigation with multiple views
- **Panel**: Bottom panel with tabbed interface
- **CommandPalette**: Fuzzy-search command interface (Fuse.js)
- **Terminal**: xterm.js based terminal emulator

## Backend Architecture (Rust + Tauri)

### Module Structure

```
src-tauri/src/
├── main.rs              # Application entry point
├── window.rs            # Window management
├── file_system.rs       # File system operations
├── commands/            # Tauri command handlers
│   ├── mod.rs           # Command registration
│   ├── fs.rs            # File system commands
│   ├── git.rs           # Git commands
│   ├── terminal.rs      # Terminal commands
│   ├── lsp.rs           # LSP commands
│   └── extension.rs     # Extension commands
├── lsp/                 # Language Server Protocol
│   ├── mod.rs           # LSP client manager
│   ├── client.rs        # Individual LSP client
│   └── types.rs         # LSP type definitions
├── extension/           # Extension system (WASM)
│   ├── mod.rs           # Extension host
│   ├── api.rs           # Extension API
│   └── runtime.rs       # WASM runtime
├── terminal/            # Terminal management
│   ├── mod.rs           # Terminal manager
│   └── pty.rs           # PTY handling
└── dap/                 # Debug Adapter Protocol
    ├── mod.rs           # DAP client
    └── types.rs         # DAP types
```

### Tauri Commands

All backend functionality is exposed via Tauri commands:

**File System** (`commands/fs.rs`)
- `get_file_tree` - Recursive directory listing
- `read_file` - Read file content
- `write_file` - Write file content
- `create_file` - Create new file
- `delete_file` - Delete file/directory
- `rename_file` - Rename/move file

**Git** (`commands/git.rs`)
- `get_git_status` - Repository status
- `get_git_diff` - File diffs (staged/unstaged)
- `git_commit` - Create commit
- `git_push` / `git_pull` - Remote operations

**Terminal** (`commands/terminal.rs`)
- `terminal_create` - Create new terminal
- `terminal_write` - Send input
- `terminal_resize` - Resize PTY
- `terminal_close` - Close terminal

**LSP** (`commands/lsp.rs`)
- `lsp_start` - Start language server
- `lsp_request` - Send LSP request
- `lsp_notification` - Send LSP notification
- `lsp_shutdown` - Stop language server

### File System Module (`file_system.rs`)

Core file operations with:
- Recursive directory traversal (max depth: 3)
- Hidden file filtering (`.git`, `node_modules`, `target`, etc.)
- File metadata (size, modified time)
- Git status integration
- File watching via `notify` crate

### Git Integration (`commands/git.rs`)

Using `git2` crate for:
- Repository status with staged/unstaged/untracked tracking
- Diff generation (unified format)
- Commit creation
- Branch management

### LSP Client (`lsp/`)

Language Server Protocol implementation:
- JSON-RPC 2.0 over stdio
- Multiple concurrent language servers
- Capabilities negotiation
- Diagnostics, completion, hover, goto definition
- Document synchronization (incremental)

### Extension System (`extension/`)

WebAssembly-based extensions:
- Wasmtime runtime with WASI preview 2
- Component model for isolation
- Capability-based security model
- Extension API: commands, views, language features
- Marketplace integration

### Terminal (`terminal/`)

PTY-based terminal emulator:
- `portable-pty` for cross-platform PTY
- xterm.js frontend integration
- Multiple concurrent terminals
- Resize handling
- Shell detection (bash, zsh, fish, PowerShell, cmd)

## Data Flow

### File Open Flow

```
User clicks file in Sidebar
        │
        ▼
WorkspaceStore.openFile(path)
        │
        ▼
invoke('read_file', { path })
        │
        ▼
Backend: file_system::read_file()
        │
        ▼
Returns content → Frontend
        │
        ▼
Creates OpenFile object → adds to openFiles
        │
        ▼
Sets activeFilePath
        │
        ▼
Editor component renders Monaco with content
```

### File Save Flow

```
User presses Ctrl+S
        │
        ▼
WorkspaceStore.saveFile(path)
        │
        ▼
invoke('write_file', { path, content })
        │
        ▼
Backend: file_system::write_file()
        │
        ▼
Returns success → Frontend
        │
        ▼
Marks file as !isDirty
        │
        ▼
Updates UI (removes dirty indicator)
```

### Git Status Flow

```
File tree loads / file changes
        │
        ▼
Frontend: invoke('get_git_status', { path: rootPath })
        │
        ▼
Backend: git2::Repository::statuses()
        │
        ▼
Returns GitStatusEntry[]
        │
        ▼
Frontend: Updates fileTree nodes with gitStatus
        │
        ▼
Sidebar renders git status badges
```

## Security Model

### Tauri Capabilities

Defined in `src-tauri/gen/schemas/capabilities.json`:
- `core:default` - Basic app functionality
- `fs:allow-read` - File read access
- `fs:allow-write` - File write access
- `shell:allow-execute` - Terminal commands
- `dialog:allow-open` - File dialogs

### Extension Sandbox

Extensions run in Wasmtime with:
- WASI preview 2 (filesystem, network, clock)
- Capability-based permissions
- No direct host access
- Resource limits (memory, CPU, file handles)

### IPC Validation

All Tauri commands:
- Validate input parameters
- Sanitize file paths (prevent traversal)
- Return structured errors
- Rate limiting for expensive operations

## Performance Considerations

### File Tree Generation

- Max depth: 3 (configurable)
- Ignored directories: `node_modules`, `target`, `.git`, `dist`, `build`
- Async traversal with `tokio::fs`
- Incremental updates via file watcher

### Editor Performance

- Monaco Editor with web workers
- Lazy loading of language services
- Virtualized rendering for large files
- Debounced content updates

### Memory Management

- File content loaded on-demand
- Closed files release memory
- LRU cache for recently used files
- WASM modules unloaded when not used

## Build System

### Frontend (Vite)

- React 18 with TypeScript
- Tailwind CSS v4 for styling
- Path aliases (`@/*` → `src/*`)
- Hot module replacement in dev

### Backend (Cargo)

- Rust 2021 edition
- Workspace-style dependencies
- Profile-guided optimization (release)
- Cross-compilation support

### Tauri Build

- `tauri-build` for build scripts
- Platform-specific bundles (AppImage, DMG, MSI)
- Code signing support
- Auto-updater integration

## Testing Strategy

### Unit Tests (Rust)

- `src-tauri/src/**/*.rs` - Inline `#[cfg(test)]` modules
- File system operations
- Git command logic
- LSP message handling

### Integration Tests (Rust)

- `src-tauri/tests/integration.rs`
- Full workflow testing
- Git operations
- Large workspace performance

### Frontend Tests (Vitest)

- `rustor/src/__tests__/`
- Store logic (Zustand)
- Component rendering (React Testing Library)
- IPC command mocking

### E2E Tests (Playwright)

- `rustor/e2e/`
- Critical user flows
- Cross-browser testing
- Visual regression testing

## Deployment

### CI/CD Pipeline

1. **Lint & Typecheck** - Rust fmt/clippy, TypeScript, ESLint
2. **Rust Tests** - Unit + integration (matrix: Linux, macOS, Windows)
3. **Frontend Tests** - Unit + coverage
4. **E2E Tests** - Playwright (on PR/main)
5. **Build & Package** - Platform artifacts
6. **Performance Benchmarks** - Startup, memory, large workspace
7. **Release** - GitHub Releases with artifacts

### Distribution

- **Linux**: AppImage, DEB, RPM
- **macOS**: DMG, universal binary
- **Windows**: MSI, NSIS installer
- **Auto-updates**: Tauri updater with GitHub Releases

## Future Architecture Plans

### Phase 2: LSP Enhancements
- Semantic tokens
- Inlay hints
- Code actions
- Workspace symbols

### Phase 3: Debugging (DAP)
- Breakpoint management
- Variable inspection
- Call stack navigation
- Watch expressions

### Phase 4: Extensions
- Extension marketplace
- WASM component model
- API stability guarantees
- Extension profiling

### Phase 5: AI Integration
- Inline completions
- Chat interface
- Code generation
- Refactoring assistance

### Phase 6: Remote Development
- SSH host connections
- Dev containers
- WSL integration
- Sync settings across machines