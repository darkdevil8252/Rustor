# Rustor

A fast, lightweight desktop code editor built with **Rust**, **Tauri v2**, **React**, **TypeScript**, and **Monaco Editor**.

## Features

- **Monaco Code Editor** — Syntax highlighting, multi-tab bar with pinning/reordering/drag-and-drop, breadcrumbs, find/replace, and LSP hooks.
- **Built-in AI Agent (BYOK)** — Connect your own API key for **OpenAI**, **Anthropic (Claude)**, **Google Gemini**, **OpenRouter**, **Groq**, **Mistral**, **NVIDIA NIM**, **Ollama (Local)**, or any OpenAI-compatible endpoint.
  - **Real SSE Streaming & Cancellation** — Live reasoning/thinking trace and Stop button that cancels the backend stream.
  - **Live File Creation & Editing** — Creates files directly in the Explorer, opens them in real editor tabs, streams code into the actual Monaco document model, and shows a side-by-side **DiffEditor** with **Accept / Reject** controls for existing files (while refusing to overwrite unsaved manual edits).
  - **Command Approval Cards** — AI-proposed shell commands never run automatically; click **Allow & Run**, **Run in Terminal**, or **Reject**, then optionally send output back to the AI.
  - **Model Capability Marks** — Filterable **Images (Vision)** and **Tab Edit** badges in the model picker.
  - **Add Context Menu** — Attach files, folders, `@` mentions, `/` slash commands, and context pills right from the composer.
  - **ECC Skills, Agents & Rules Integration** — Indexes `ECC/` skills, specialized agents, and coding rules with instant search and automatic prompt matching.
- **Integrated Terminal** — PowerShell / shell terminal powered by `portable-pty` and `xterm.js`, with split panes, multiple sessions, and font size controls.
- **Explorer & Search** — Fast Rust-backed file tree, global search & replace, and Git status/commit commands.

## Installation

### Option 1: Windows Installer (NSIS)
1. Download the latest `Rustor_0.1.0_x64-setup.exe` from the **Releases** page (or build it locally below).
2. Run the setup wizard and follow the prompts (installs for the current user, with optional Desktop and Start Menu shortcuts).
3. Launch **Rustor**.

> **Note:** Until release binaries are Authenticode code-signed with a trusted certificate, Windows SmartScreen may show an *Unknown publisher* prompt.

### Option 2: Build from Source

#### Prerequisites
- [Node.js](https://nodejs.org/) (v18+)
- [Rust](https://rustup.rs/) (stable toolchain)
- On Windows: Visual Studio Build Tools (C++ workload) and WebView2 Runtime

#### Run in Development
```bash
cd rustor
npm install
npm run start:console
```

#### Build Windows Setup Wizard (NSIS)
```bash
cd rustor
npm install
npm run tauri -- build --bundles nsis
```
The installer is generated at:
```
src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/Rustor_0.1.0_x64-setup.exe
```

## Testing

Frontend typecheck & unit tests:
```bash
cd rustor
npm run typecheck
npm test
```

Rust backend unit tests:
```bash
cd src-tauri
cargo test --bin rustor
```

## Security Notes
- API keys are **BYOK** (entered at runtime in the app) and never bundled into the repository.
- AI command execution always requires explicit user approval before running.
- File writes are safely scoped inside the currently open workspace folder.

## License
Licensed under the terms in [LICENSE](LICENSE).
