# Dependencies Needed Per Phase

## Phase 1: Core Editor (Complete ✅)

### Current Dependencies (Cargo.toml)
```toml
tauri = { version = "2", features = ["tracing"] }
tauri-plugin-dialog = "2"
tauri-plugin-fs = "2"
tauri-plugin-opener = "2"
tauri-plugin-shell = "2"

tokio = { version = "1", features = ["full", "macros"] }
tokio-util = { version = "0.7", features = ["codec"] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
tracing = "0.1"
tracing-subscriber = { version = "0.3", features = ["env-filter", "fmt", "json"] }
anyhow = "1"
thiserror = "1"
futures = "0.3"
lsp-types = "0.96"
jsonrpc = { version = "0.17", default-features = false }
which = "6"

notify = "6"
walkdir = "2"
ignore = "0.4"

git2 = "0.18"

portable-pty = "0.8"

directories = "5"
uuid = { version = "1", features = ["v4", "serde"] }
rand = "0.8"
md5 = "0.7"  # Added for workspace settings
```

### Frontend Dependencies (package.json)
```json
{
  "dependencies": {
    "@monaco-editor/react": "^4.6.0",
    "@tauri-apps/api": "^2",
    "@tauri-apps/plugin-dialog": "^2",
    "@tauri-apps/plugin-fs": "^2",
    "@tauri-apps/plugin-opener": "^2",
    "@tauri-apps/plugin-shell": "^2",
    "fuse.js": "^7.0.0",
    "lucide-react": "^0.400.0",
    "monaco-editor": "^0.48.0",
    "react": "^18.2.0",
    "react-dom": "^18.2.0",
    "zustand": "^4.5.0"
  },
  "devDependencies": {
    "@tauri-apps/cli": "^2",
    "@testing-library/jest-dom": "^6.4.0",
    "@testing-library/react": "^15.0.0",
    "@testing-library/user-event": "^14.5.0",
    "@types/react": "^18.2.0",
    "@types/react-dom": "^18.2.0",
    "@vitejs/plugin-react": "^4.2.1",
    "@vitest/coverage-v8": "^1.4.0",
    "autoprefixer": "^10.7.1",
    "jsdom": "^24.0.0",
    "postcss": "^8.5.35",
    "tailwindcss": "^4.3.5",
    "typescript": "^5.2.2",
    "vite": "^5.0.0",
    "vitest": "^1.4.0"
  }
}
```

---

## Phase 2: Settings System (Complete ✅)

### Additional Dependencies Needed: **None** - All implemented with existing deps

The settings system uses only:
- `serde` for serialization
- `tokio::fs` for file I/O
- `tauri::AppHandle` for app data directory
- `std::collections::HashMap` for profiles

---

## Phase 3: Extensions (Planned 📋)

### Backend Dependencies to Add
```toml
# WASM Runtime
wasmtime = "25"
wasmtime-wasi = "25"
wasi-common = { version = "0.3", features = ["sync"] }
wasi-cap-std-sync = "0.3"
cap-std = "1"
async-trait = "0.1"

# HTTP for marketplace
reqwest = { version = "0.12", features = ["json", "rustls-tls", "blocking"] }

# File operations
tar = "0.4"
flate2 = "1"
zip = "0.6"

# Semver for version management
semver = "1.0"

# Background tasks
tokio = { version = "1", features = ["full", "macros", "rt-multi-thread"] }
```

### Cargo.toml Addition
```toml
[dependencies]
# Extension system
wasmtime = { version = "25", features = ["wasm-component-model"] }
wasmtime-wasi = "25"
wasi-common = { version = "0.3", features = ["sync"] }
wasi-cap-std-sync = "0.3"
cap-std = "1"
async-trait = "0.1"
reqwest = { version = "0.12", features = ["json", "rustls-tls"] }
tar = "0.4"
flate2 = "1"
zip = "0.6"
semver = "1.0"
```

### Frontend Dependencies to Add
```json
{
  "dependencies": {
    "@vscode/extension-manager": "^1.0.0",
    "semver": "^7.5.0"
  },
  "devDependencies": {
    "@types/semver": "^7.5.0"
  }
}
```

---

## Phase 4: Debugging - DAP (Planned 📋)

### Backend Dependencies to Add
```toml
# DAP Protocol
dap = { version = "0.3", features = ["server"] }  # When stabilized

# Debug Adapters (via subprocess)
tokio-process = "0.1"  # For spawning debug adapters

# WebSocket for some adapters
tokio-tungstenite = { version = "0.21", features = ["rustls-tls", "native-tls"] }
tungstenite = "0.21"

# JSON-RPC for DAP communication
jsonrpc = { version = "0.17", features = ["tokio"] }

# Terminal/PTY for debug console
portable-pty = "0.8"  # Already present
```

### Cargo.toml Addition
```toml
[dependencies]
# DAP - when available
# dap = { version = "0.3", features = ["server"] }
tokio-tungstenite = { version = "0.21", features = ["rustls-tls"] }
jsonrpc = { version = "0.17", features = ["tokio"] }
```

### Debug Adapters (External - not Rust deps)
- **Node.js**: `vscode-chrome-debug` / `@vscode/debug-adapter-node`
- **Python**: `debugpy` (pip install)
- **Rust**: `codelldb` / `rust-analyzer` (with debug support)
- **Go**: `delve` (dlv)
- **C/C++**: `lldb-vscode` / `gdb`

### Frontend Dependencies to Add
```json
{
  "dependencies": {
    "@vscode/debugprotocol": "^1.45.0"
  },
  "devDependencies": {
    "@types/vscode-debugprotocol": "^1.45.0"
  }
}
```

---

## Phase 5: Remote Development (Planned 📋)

### Backend Dependencies to Add
```toml
# SSH
ssh2 = "0.10"
tokio-ssh2 = "0.2"

# WebSocket for tunnels
tokio-tungstenite = { version = "0.21", features = ["rustls-tls", "native-tls"] }

# WSL
whoami = "1.4"

# Docker (for DevContainers)
docker-api = "0.7"
bollard = { version = "0.18", features = ["tokio", "rustls-tls"] }

# System info
sysinfo = "0.30"
```

### Cargo.toml Addition
```toml
[dependencies]
# Remote development
ssh2 = "0.10"
tokio-ssh2 = "0.2"
whoami = "1.4"
bollard = { version = "0.18", features = ["tokio", "rustls-tls"] }
sysinfo = "0.30"
```

### System Dependencies Required
- **libssh2** (system library)
  - Windows: vcpkg install libssh2
  - macOS: `brew install libssh2`
  - Linux: `apt-get install libssh2-1-dev` / `dnf install libssh2-devel`
- **OpenSSL** (for ssh2)
- **Docker** (for DevContainers) - Docker Desktop or Docker Engine

### Frontend Dependencies to Add
```json
{
  "dependencies": {
    "xterm": "^5.3.0",
    "xterm-addon-fit": "^0.8.0",
    "xterm-addon-web-links": "^0.9.0"
  }
}
```

---

## Development Dependencies (All Phases)

### Backend
```toml
[dev-dependencies]
tempfile = "3"
tokio-test = "0.4"
serial_test = "2"
mockall = "0.13"
predicates = "3"
proptest = "1"  # Property-based testing
criterion = "0.5"  # Benchmarking
```

### Frontend
```json
{
  "devDependencies": {
    "@playwright/test": "^1.40.0",
    "@testing-library/jest-dom": "^6.4.0",
    "@testing-library/react": "^15.0.0",
    "@testing-library/user-event": "^14.5.0",
    "msw": "^2.0.0",  # Mock Service Worker for API mocking
    "vitest": "^1.4.0",
    "@vitest/coverage-v8": "^1.4.0"
  }
}
```

---

## Platform-Specific Notes

### Windows
- Requires **Visual Studio Build Tools** or **Visual Studio 2022** with C++ workload
- **WebView2** runtime (included in Windows 11, installable on Windows 10)
- **libssh2**: Use vcpkg: `vcpkg install libssh2:x64-windows`

### macOS
- Requires **Xcode Command Line Tools**: `xcode-select --install`
- **libssh2**: `brew install libssh2 openssl`
- May need: `export LIBSSH2_SYS_USE_PKG_CONFIG=1`

### Linux
- **WebView2GTK**: `apt-get install webkit2gtk-4.1` / `dnf install webkit2gtk4.1`
- **libssh2**: `apt-get install libssh2-1-dev` / `dnf install libssh2-devel`
- **OpenSSL**: `apt-get install libssl-dev` / `dnf install openssl-devel`
- **GTK**: `apt-get install libgtk-3-dev` / `dnf install gtk3-devel`

---

## Dependency Installation Commands

### Add Phase 3 Dependencies
```bash
cd C:\Code\Rustor\src-tauri
cargo add wasmtime@25 --features wasm-component-model
cargo add wasmtime-wasi@25
cargo add wasi-common@0.3 --features sync
cargo add wasi-cap-std-sync@0.3
cargo add cap-std@1
cargo add async-trait@0.1
cargo add reqwest@0.12 --features json,rustls-tls
cargo add tar@0.4
cargo add flate2@1
cargo add zip@0.6
cargo add semver@1.0
```

### Add Phase 4 Dependencies
```bash
cd C:\Code\Rustor\src-tauri
cargo add tokio-tungstenite@0.21 --features rustls-tls
cargo add jsonrpc@0.17 --features tokio
# dap crate when stabilized: cargo add dap@0.3 --features server
```

### Add Phase 5 Dependencies
```bash
cd C:\Code\Rustor\src-tauri
cargo add ssh2@0.10
cargo add tokio-ssh2@0.2
cargo add whoami@1.4
cargo add bollard@0.18 --features tokio,rustls-tls
cargo add sysinfo@0.30
```

### Frontend - Phase 3
```bash
cd C:\Code\Rustor\rustor
npm install @vscode/extension-manager semver
npm install -D @types/semver
```

### Frontend - Phase 4
```bash
cd C:\Code\Rustor\rustor
npm install @vscode/debugprotocol
npm install -D @types/vscode-debugprotocol
```

### Frontend - Phase 5
```bash
cd C:\Code\Rustor\rustor
npm install xterm xterm-addon-fit xterm-addon-web-links
```

---

## Version Compatibility Matrix

| Dependency | Phase 1 | Phase 2 | Phase 3 | Phase 4 | Phase 5 |
|------------|---------|---------|---------|---------|---------|
| Rust | 1.78+ | 1.78+ | 1.78+ | 1.78+ | 1.78+ |
| Tauri | 2.x | 2.x | 2.x | 2.x | 2.x |
| Tokio | 1.x | 1.x | 1.x | 1.x | 1.x |
| wasmtime | - | - | 25.x | 25.x | 25.x |
| ssh2 | - | - | - | - | 0.10.x |
| bollard | - | - | - | - | 0.18.x |
| Node.js | 20+ | 20+ | 20+ | 20+ | 20+ |
| React | 18.x | 18.x | 18.x | 18.x | 18.x |
| Monaco | 0.48.x | 0.48.x | 0.48.x | 0.48.x | 0.48.x |

---

## License Compatibility

All listed dependencies use permissive licenses (MIT, Apache-2.0, BSD):
- ✅ MIT
- ✅ Apache-2.0
- ✅ BSD-2-Clause
- ✅ BSD-3-Clause
- ✅ ISC

No GPL or LGPL dependencies in the core stack.