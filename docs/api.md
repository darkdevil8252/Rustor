# Rustor Extension API

Rustor supports extensions written in WebAssembly (WASM) using the WebAssembly Component Model. Extensions run in a sandboxed environment with capability-based security.

## Table of Contents

- [Getting Started](#getting-started)
- [Extension Manifest](#extension-manifest)
- [Extension Lifecycle](#extension-lifecycle)
- [API Reference](#api-reference)
- [Capabilities & Permissions](#capabilities--permissions)
- [Publishing Extensions](#publishing-extensions)

## Getting Started

### Prerequisites

- Rust toolchain with `wasm32-wasip1` target
- `cargo-component` for building components
- Basic knowledge of Rust and WASM

```bash
# Install wasm target
rustup target add wasm32-wasip1

# Install cargo-component
cargo install cargo-component
```

### Create New Extension

```bash
cargo component new --lib my-extension
cd my-extension
```

### Extension Structure

```
my-extension/
├── Cargo.toml
├── wit/
│   └── world.wit          # WIT interface definition
├── src/
│   └── lib.rs             # Extension implementation
└── rustor-ext.toml        # Extension manifest
```

## Extension Manifest

Every extension must have a `rustor-ext.toml` manifest:

```toml
# rustor-ext.toml
name = "my-extension"
version = "0.1.0"
description = "A sample Rustor extension"
author = "Your Name"
license = "MIT"
repository = "https://github.com/you/my-extension"
categories = ["utility", "formatting"]

# Entry point (WASM component)
[component]
path = "target/wasm32-wasip1/release/my_extension.wasm"

# Capabilities required
[capabilities]
# File system access
filesystem = { read = ["workspace"], write = ["workspace"] }

# Terminal access
terminal = { execute = true }

# Network access (optional)
network = { outbound = ["api.github.com"] }

# UI contributions
[contributes]
commands = [
  { id = "my-extension.hello", title = "Say Hello", category = "My Extension" },
  { id = "my-extension.format", title = "Format Document", category = "My Extension" }
]

menus = [
  { id = "editor/context", command = "my-extension.format", when = "editorHasDocument" }
]

keybindings = [
  { command = "my-extension.hello", key = "ctrl+shift+h", mac = "cmd+shift+h" }
]

views = [
  { id = "my-extension.sidebar", title = "My Extension", icon = "smile", panel = "sidebar" }
]

languages = [
  { id = "my-lang", extensions = [".mylang"], configuration = "./language-config.json" }
]
```

## Extension Lifecycle

### Activation Events

Extensions can be activated by:

```toml
[activation]
events = [
  "onCommand:my-extension.hello",      # Command invoked
  "onLanguage:rust",                    # Rust file opened
  "onFileSystem:*.toml",                # TOML file exists in workspace
  "onView:my-extension.sidebar",        # View expanded
  "startup"                             # Application start (avoid if possible)
]
```

### Lifecycle Hooks

```rust
use rustor_ext::prelude::*;

#[rustor_ext::extension]
impl Extension for MyExtension {
    // Called when extension activates
    async fn activate(&mut self, context: &ExtensionContext) -> Result<()> {
        // Register commands
        context.commands.register("my-extension.hello", |_| {
            context.window.show_info("Hello from My Extension!");
            Ok(())
        }).await?;

        // Register view provider
        context.views.register("my-extension.sidebar", MySidebarProvider::new(context)).await?;

        // Subscribe to events
        context.events.on_file_save(|path| {
            if path.ends_with(".mylang") {
                // Auto-format on save
            }
        }).await?;

        Ok(())
    }

    // Called when extension deactivates
    async fn deactivate(&mut self, _context: &ExtensionContext) -> Result<()> {
        // Cleanup resources
        Ok(())
    }
}
```

## API Reference

### ExtensionContext

Main entry point for all extension APIs:

```rust
pub struct ExtensionContext {
    pub commands: CommandRegistry,
    pub views: ViewRegistry,
    pub workspace: WorkspaceApi,
    pub window: WindowApi,
    pub terminal: TerminalApi,
    pub languages: LanguageApi,
    pub events: EventBus,
    pub storage: StorageApi,
    pub logger: Logger,
}
```

### Commands

```rust
// Register a command
context.commands.register("my-extension.cmd", |args: CommandArgs| async move {
    // Access arguments
    let text = args.get_string("text")?;
    
    // Show notification
    context.window.show_info(&format!("You said: {}", text));
    
    Ok(CommandResult::Success)
}).await?;

// Execute a command
let result = context.commands.execute("editor.action.formatDocument", None).await?;
```

### Workspace API

```rust
// Get workspace folders
let folders = context.workspace.get_folders().await?;

// Read file
let content = context.workspace.read_file("/workspace/src/main.rs").await?;

// Write file
context.workspace.write_file("/workspace/src/new.rs", "fn main() {}").await?;

// Watch files
let watcher = context.workspace.watch("**/*.rs").await?;
watcher.on_change(|events| {
    for event in events {
        println!("File changed: {:?}", event.path);
    }
}).await?;

// Find files
let files = context.workspace.find_files("**/*.rs", Some(100)).await?;
```

### Window API

```rust
// Show messages
context.window.show_info("Information message").await?;
context.window.show_warning("Warning message").await?;
context.window.show_error("Error message").await?;

// Show input dialogs
let input = context.window.show_input_box(InputBoxOptions {
    prompt: "Enter name:",
    placeholder: "my-file",
    validate: |value| {
        if value.is_empty() { Some("Name cannot be empty".into()) } else { None }
    },
}).await?;

// Show quick pick (fuzzy search)
let choice = context.window.show_quick_pick(QuickPickOptions {
    items: vec!["Option 1", "Option 2", "Option 3"],
    placeholder: "Select an option",
    multi_select: false,
}).await?;

// Register custom editor
context.window.register_custom_editor("my-extension.preview", MyPreviewProvider).await?;
```

### Terminal API

```rust
// Create terminal
let terminal = context.terminal.create(TerminalOptions {
    name: "My Terminal",
    cwd: Some("/workspace"),
    env: vec![("MY_VAR".into(), "value".into())],
    shell: None, // Use default
}).await?;

// Write to terminal
terminal.write("echo Hello\n").await?;

// Resize
terminal.resize(80, 24).await?;

// Listen to output
terminal.on_data(|data| {
    println!("Terminal output: {}", data);
}).await?;

// Close
terminal.close().await?;
```

### Language API

```rust
// Register language server
context.languages.register_lsp(LspRegistration {
    id: "my-lang-server",
    name: "My Language Server",
    extensions: vec![".mylang"],
    command: "my-lang-server",
    args: vec!["--stdio"],
    config: Some(json!({ "setting": "value" })),
}).await?;

// Register hover provider
context.languages.register_hover_provider("mylang", |params: HoverParams| async move {
    let content = get_hover_info(params.position).await?;
    Ok(HoverResult { contents: vec![content] })
}).await?;

// Register completion provider
context.languages.register_completion_provider("mylang", |params: CompletionParams| async move {
    let items = get_completions(params.position).await?;
    Ok(CompletionResult { items, is_incomplete: false })
}).await?;

// Register code action provider
context.languages.register_code_action_provider("mylang", |params: CodeActionParams| async move {
    let actions = get_code_actions(params.range).await?;
    Ok(actions)
}).await?;

// Register document formatter
context.languages.register_formatter("mylang", |params: FormatParams| async move {
    let formatted = format_document(params.content).await?;
    Ok(FormatResult { edits: vec![formatted] })
}).await?;
```

### Events

```rust
// Subscribe to file events
context.events.on_file_create(|path| {
    println!("Created: {}", path);
}).await?;

context.events.on_file_change(|path| {
    println!("Changed: {}", path);
}).await?;

context.events.on_file_delete(|path| {
    println!("Deleted: {}", path);
}).await?;

// Subscribe to editor events
context.events.on_editor_focus(|editor| {
    println!("Focused: {}", editor.path);
}).await?;

context.events.on_editor_change(|editor, change| {
    println!("Changed: {} - {:?}", editor.path, change);
}).await?;

// Subscribe to workspace events
context.events.on_workspace_change(|folders| {
    println!("Workspace folders changed: {:?}", folders);
}).await?;

// Custom events
context.events.emit("my-extension.custom-event", json!({ "data": "value" })).await?;
context.events.on("my-extension.custom-event", |data| {
    println!("Received: {}", data);
}).await?;
```

### Storage API

```rust
// Global storage (persisted across sessions)
context.storage.global.set("setting", json!(true)).await?;
let value: bool = context.storage.global.get("setting").await?.unwrap_or(false);

// Workspace storage (per-workspace)
context.storage.workspace.set("project-setting", json!("value")).await?;

// Extension storage (private to extension)
context.storage.extension.set("cache", json!({ "key": "value" })).await?;
let cache = context.storage.extension.get("cache").await?;

// Secure storage (encrypted)
context.storage.secrets.set("api-key", "secret-value").await?;
let api_key = context.storage.secrets.get("api-key").await?;
```

### Logger

```rust
context.logger.info("Extension activated");
context.logger.warn("Deprecated API used");
context.logger.error("Failed to connect: {}", error);
context.logger.debug("Debug info: {:?}", data);

// Scoped logger
let logger = context.logger.with_prefix("MyExtension");
logger.info("Scoped log message");
```

## Capabilities & Permissions

### Capability Model

Extensions declare capabilities in manifest, granted at install time:

| Capability | Description | Risk Level |
|------------|-------------|------------|
| `filesystem.read` | Read files | Low |
| `filesystem.write` | Write files | Medium |
| `filesystem.delete` | Delete files | High |
| `terminal.execute` | Run commands | High |
| `network.outbound` | HTTP requests | Medium |
| `network.inbound` | Listen on ports | High |
| `clipboard.read` | Read clipboard | Low |
| `clipboard.write` | Write clipboard | Low |
| `process.spawn` | Spawn processes | High |
| `ui.notifications` | Show notifications | Low |
| `ui.views` | Create UI views | Low |
| `workspace.read` | Read workspace config | Low |
| `workspace.write` | Modify workspace config | Medium |

### Capability Scoping

```toml
# Scoped filesystem access
[capabilities.filesystem]
read = ["workspace", "home/.config/my-tool"]
write = ["workspace/target", "temp"]
delete = []  # No delete permission

# Scoped network access
[capabilities.network]
outbound = ["api.github.com", "*.npmjs.org"]
inbound = []  # No listening

# Terminal restrictions
[capabilities.terminal]
execute = true
allowed_commands = ["cargo", "rustc", "git", "npm"]
```

### Requesting Additional Permissions

```rust
// Request permission at runtime
let granted = context.permissions.request(PermissionRequest {
    capability: "filesystem.delete",
    reason: "Need to clean build artifacts",
    scope: Some("/workspace/target".into()),
}).await?;

if granted {
    // Permission granted
} else {
    // Handle denial
}
```

## Extension Development

### Building

```bash
# Build for release
cargo component build --release

# Output: target/wasm32-wasip1/release/my_extension.wasm
```

### Testing

```rust
#[cfg(test)]
mod tests {
    use super::*;
    use rustor_ext::testing::*;

    #[tokio::test]
    async fn test_command_registration() {
        let mut harness = ExtensionTestHarness::new(MyExtension::default());
        harness.activate().await.unwrap();

        let result = harness.execute_command("my-extension.hello", None).await.unwrap();
        assert!(result.is_success());
    }

    #[tokio::test]
    async fn test_file_operations() {
        let mut harness = ExtensionTestHarness::new(MyExtension::default());
        harness.activate().await.unwrap();

        harness.workspace.write_file("/test.txt", "content").await.unwrap();
        let content = harness.workspace.read_file("/test.txt").await.unwrap();
        assert_eq!(content, "content");
    }
}
```

### Debugging

```bash
# Enable debug logging
RUST_LOG=rustor_ext=debug,my_extension=debug cargo component build

# Use console.log in WASM (appears in Rustor devtools)
```

## Publishing Extensions

### Package Format

Extensions are distributed as `.wasm` files with manifest embedded:

```
my-extension-0.1.0/
├── my_extension.wasm          # Component binary
├── rustor-ext.toml            # Manifest (embedded in WASM)
├── README.md
├── LICENSE
└── CHANGELOG.md
```

### Publishing to Marketplace

1. **Package extension**:
   ```bash
   cargo component package --output my-extension-0.1.0.wasm
   ```

2. **Submit to marketplace**:
   - Go to https://marketplace.rustor.dev/publish
   - Upload `.wasm` file
   - Fill in metadata
   - Submit for review

3. **Version updates**:
   - Update version in `Cargo.toml` and `rustor-ext.toml`
   - Rebuild and republish
   - Users get automatic updates

### Private Extensions

For internal/private extensions:
- Host `.wasm` files on your own server
- Add custom marketplace URL in settings
- Use `--marketplace-url` flag

## API Stability

### Versioning

Extension API follows semantic versioning:
- **Stable APIs**: `rustor_ext::v1::*` - Guaranteed stable
- **Preview APIs**: `rustor_ext::preview::*` - May change
- **Internal APIs**: `rustor_ext::internal::*` - Do not use

### Compatibility

| Extension API | Rustor Version |
|---------------|----------------|
| v1.0          | >= 0.5.0       |
| v1.1          | >= 0.6.0       |
| v1.2          | >= 0.7.0       |

### Migration Guide

When upgrading extension API version:

```rust
// Old API (v1.0)
context.commands.register("cmd", |_| async { Ok(()) });

// New API (v1.1) - with typed arguments
context.commands.register_typed::<HelloArgs, ()>("cmd", |args| async move {
    println!("Hello, {}!", args.name);
    Ok(())
});
```

## Examples

### Simple Command Extension

```rust
// src/lib.rs
use rustor_ext::prelude::*;

#[derive(Default)]
pub struct HelloExtension;

#[rustor_ext::extension]
impl Extension for HelloExtension {
    async fn activate(&mut self, context: &ExtensionContext) -> Result<()> {
        context.commands.register("hello-world.sayHello", |_| {
            context.window.show_info("Hello, World! 👋");
            Ok(())
        }).await?;

        Ok(())
    }
}
```

### Language Support Extension

```rust
// src/lib.rs
use rustor_ext::prelude::*;

#[derive(Default)]
pub struct MyLangExtension;

#[rustor_ext::extension]
impl Extension for MyLangExtension {
    async fn activate(&mut self, context: &ExtensionContext) -> Result<()> {
        // Register language server
        context.languages.register_lsp(LspRegistration {
            id: "mylang-lsp",
            name: "MyLang Language Server",
            extensions: vec![".mylang"],
            command: "mylang-lsp",
            args: vec!["--stdio"],
            config: None,
        }).await?;

        // Register formatter
        context.languages.register_formatter("mylang", |params| async move {
            let formatted = mylang_fmt::format(&params.content)?;
            Ok(FormatResult { 
                edits: vec![TextEdit { 
                    range: Range::full(&params.content),
                    new_text: formatted 
                }] 
            })
        }).await?;

        Ok(())
    }
}
```

### View Extension

```rust
// src/lib.rs
use rustor_ext::prelude::*;

#[derive(Default)]
pub struct DashboardExtension;

#[rustor_ext::extension]
impl Extension for DashboardExtension {
    async fn activate(&mut self, context: &ExtensionContext) -> Result<()> {
        context.views.register("dashboard.main", DashboardProvider::new(context.clone())).await?;
        Ok(())
    }
}

struct DashboardProvider {
    context: ExtensionContext,
}

impl DashboardProvider {
    fn new(context: ExtensionContext) -> Self {
        Self { context }
    }
}

#[async_trait]
impl ViewProvider for DashboardProvider {
    async fn render(&self, _panel: PanelContext) -> Result<ViewContent> {
        let stats = self.get_workspace_stats().await?;
        
        Ok(ViewContent::Html(format!(r#"
            <div class="dashboard">
                <h1>Workspace Dashboard</h1>
                <div class="stats">
                    <div class="stat">Files: {}</div>
                    <div class="stat">Lines: {}</div>
                    <div class="stat">Languages: {}</div>
                </div>
            </div>
        "#, stats.files, stats.lines, stats.languages)))
    }
}
```

## Resources

- [Extension API Reference](https://docs.rustor.dev/api/extensions)
- [WIT Definitions](https://github.com/rustor/rustor/tree/main/crates/rustor-ext/wit)
- [Example Extensions](https://github.com/rustor/extension-examples)
- [Marketplace](https://marketplace.rustor.dev)
- [Discord #extensions](https://discord.gg/rustor)

---

*Last updated: 2026-12-18 for Rustor API v1.2*