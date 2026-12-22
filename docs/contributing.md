# Contributing to Rustor

Thank you for your interest in contributing to Rustor! This guide will help you get started with development, understand our workflow, and make meaningful contributions.

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [Development Setup](#development-setup)
- [Project Structure](#project-structure)
- [Development Workflow](#development-workflow)
- [Coding Standards](#coding-standards)
- [Testing](#testing)
- [Pull Request Process](#pull-request-process)
- [Release Process](#release-process)

## Code of Conduct

This project adheres to the [Contributor Covenant Code of Conduct](https://www.contributor-covenant.org/version/2/1/code_of_conduct/). By participating, you are expected to uphold this code.

## Getting Started

### Prerequisites

- **Rust**: Latest stable (install via [rustup](https://rustup.rs/))
- **Node.js**: v20+ (install via [fnm](https://fnm.vercel.app/) or [nvm](https://github.com/nvm-sh/nvm))
- **Git**: For version control
- **Platform-specific dependencies**:
  - **Linux**: `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`
  - **macOS**: Xcode Command Line Tools
  - **Windows**: Visual Studio Build Tools with C++ workload

### Quick Start

```bash
# Clone the repository
git clone https://github.com/rustor/rustor.git
cd rustor

# Install frontend dependencies
cd rustor
npm install

# Start development server (frontend + backend)
npm run tauri dev
```

On Windows, double-click `rustor/Rustor.vbs` (or the Rustor desktop shortcut) to start the app and Vite without opening a terminal.

## Development Setup

### Frontend Development

```bash
cd rustor

# Start Vite dev server only
npm run dev

# Run type checking
npm run typecheck

# Run linting
npm run lint

# Run unit tests
npm run test

# Run tests with UI
npm run test:ui

# Run tests with coverage
npm run test:coverage
```

### Backend Development

```bash
cd src-tauri

# Run tests
cargo test

# Run specific test
cargo test test_get_file_tree

# Run with logging
RUST_LOG=debug cargo run

# Check for warnings
cargo clippy --all-targets --all-features -- -D warnings

# Format code
cargo fmt --all
```

### Full Stack Development

```bash
# From root directory
cd rustor
npm run tauri dev
```

This starts:
1. Vite dev server (hot reload for frontend)
2. Tauri backend (auto-reload on Rust changes)

## Project Structure

```
rustor/
├── .github/workflows/       # CI/CD pipelines
├── docs/                    # Documentation
├── rustor/                  # Frontend (React + TypeScript)
│   ├── src/
│   │   ├── components/      # React components
│   │   ├── store/           # Zustand stores
│   │   ├── styles/          # Global styles
│   │   ├── __tests__/       # Frontend tests
│   │   ├── App.tsx          # Root component
│   │   └── main.tsx         # Entry point
│   ├── e2e/                 # Playwright E2E tests
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── vitest.config.ts
├── src-tauri/               # Backend (Rust + Tauri)
│   ├── src/
│   │   ├── commands/        # Tauri command handlers
│   │   ├── lsp/             # Language Server Protocol
│   │   ├── extension/       # Extension system (WASM)
│   │   ├── terminal/        # Terminal management
│   │   ├── dap/             # Debug Adapter Protocol
│   │   ├── file_system.rs   # File operations
│   │   ├── window.rs        # Window management
│   │   └── main.rs          # Entry point
│   ├── tests/               # Integration tests
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   └── build.rs
├── CONTRIBUTING.md
├── LICENSE
└── README.md
```

## Development Workflow

### Branch Strategy

- `main` - Stable release branch
- `develop` - Integration branch for features
- `feature/*` - Feature branches
- `fix/*` - Bug fix branches
- `release/*` - Release preparation branches

### Feature Development

1. **Create issue** - Describe the feature/bug
2. **Create branch** - `git checkout -b feature/awesome-feature`
3. **Develop** - Write code, add tests
4. **Test locally** - Run all test suites
5. **Submit PR** - Target `develop` branch
6. **Code review** - Address feedback
7. **Merge** - Squash and merge to `develop`

### Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
type(scope): description

[optional body]

[optional footer]
```

Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `chore`, `build`, `ci`

Examples:
```
feat(editor): add multi-cursor support
fix(git): handle submodules in status
docs(api): update extension API reference
test(fs): add Unicode filename tests
```

## Coding Standards

### Rust

- **Edition**: 2021
- **Formatting**: `cargo fmt` (enforced in CI)
- **Linting**: `cargo clippy -D warnings` (enforced in CI)
- **Naming**: Follow [Rust API Guidelines](https://rust-lang.github.io/api-guidelines/)
- **Error Handling**: Use `anyhow::Result` for application errors, `thiserror` for library errors
- **Async**: Use `tokio`, prefer `async/await` over combinators
- **Documentation**: Public APIs must have doc comments

```rust
/// Reads the content of a file at the given path.
///
/// # Errors
/// Returns an error if the file doesn't exist or cannot be read.
pub async fn read_file(path: String) -> Result<String> {
    fs::read_to_string(&path).await.map_err(Into::into)
}
```

### TypeScript/React

- **Formatting**: Prettier (via ESLint)
- **Linting**: ESLint with `typescript-eslint` and `react-hooks` rules
- **Type Safety**: Strict TypeScript (`strict: true`)
- **Components**: Functional components with hooks
- **State**: Zustand for global state, `useState`/`useReducer` for local
- **Testing**: React Testing Library + Vitest

```tsx
interface EditorProps {
  file: OpenFile;
  onSave: (content: string) => Promise<void>;
}

export const Editor: React.FC<EditorProps> = ({ file, onSave }) => {
  const [content, setContent] = useState(file.content);
  
  return (
    <MonacoEditor
      value={content}
      onChange={setContent}
      language={file.languageId}
    />
  );
};
```

### Git Practices

- **Atomic commits**: One logical change per commit
- **Clean history**: Rebase instead of merge when possible
- **Sign commits**: Use `git commit -s` for DCO compliance
- **No force push**: To shared branches

## Testing

### Test Categories

1. **Unit Tests** (Rust)
   - Location: Inline `#[cfg(test)]` modules
   - Run: `cargo test --lib`
   - Focus: Individual functions, pure logic

2. **Integration Tests** (Rust)
   - Location: `src-tauri/tests/integration.rs`
   - Run: `cargo test --test integration`
   - Focus: Full workflows, cross-module interactions

3. **Frontend Unit Tests** (TypeScript)
   - Location: `rustor/src/__tests__/`
   - Run: `npm run test`
   - Focus: Store logic, component rendering, IPC mocking

4. **E2E Tests** (Playwright)
   - Location: `rustor/e2e/`
   - Run: `npm run test:e2e`
   - Focus: Critical user flows, cross-browser

### Writing Tests

#### Rust Unit Test

```rust
#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;
    use tokio::fs;

    #[tokio::test]
    async fn test_read_write_file() {
        let temp_dir = TempDir::new().unwrap();
        let file_path = temp_dir.path().join("test.txt");
        let content = "Hello, World!";

        write_file(file_path.to_string_lossy().to_string(), content.to_string()).await.unwrap();
        let read_content = read_file(file_path.to_string_lossy().to_string()).await.unwrap();
        
        assert_eq!(read_content, content);
    }
}
```

#### Frontend Store Test

```typescript
import { act, renderHook } from '@testing-library/react'
import { useWorkspaceStore } from '../store/workspace'

describe('Workspace Store', () => {
  it('should open file and set as active', async () => {
    const { result } = renderHook(() => useWorkspaceStore())
    
    await act(async () => {
      await result.current.openFile('/test/file.txt')
    })
    
    expect(result.current.openFiles).toHaveLength(1)
    expect(result.current.activeFilePath).toBe('/test/file.txt')
  })
})
```

#### E2E Test

```typescript
import { test, expect } from '@playwright/test'

test('should open file from sidebar', async ({ page }) => {
  await page.goto('/')
  await page.waitForSelector('[data-testid="app"]')
  
  // Click file in sidebar
  await page.click('[data-testid="file-tree-item"]:has-text("main.rs")')
  
  // Verify editor opens
  await expect(page.locator('[data-testid="editor-tab"]:has-text("main.rs")')).toBeVisible()
})
```

### Test Coverage Goals

- **Rust**: >80% line coverage
- **Frontend**: >70% line coverage
- **E2E**: Cover all critical user paths

## Pull Request Process

### Before Submitting

1. **Run all tests locally**
   ```bash
   # Frontend
   cd rustor && npm run test && npm run typecheck && npm run lint
   
   # Backend
   cd ../src-tauri && cargo test && cargo clippy && cargo fmt --check
   ```

2. **Update documentation** if needed
3. **Add changelog entry** in `CHANGELOG.md`
4. **Ensure CI passes** - Check GitHub Actions

### PR Template

```markdown
## Description
Brief description of changes

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update
- [ ] Performance improvement
- [ ] Refactoring

## Testing
- [ ] Unit tests pass
- [ ] Integration tests pass
- [ ] Frontend tests pass
- [ ] E2E tests pass (if applicable)
- [ ] Manual testing done

## Screenshots (if UI changes)
[Add screenshots]

## Checklist
- [ ] Code follows style guidelines
- [ ] Self-review completed
- [ ] Comments added for complex logic
- [ ] Documentation updated
- [ ] No new warnings
- [ ] Tests added/updated
```

### Review Process

1. **Automated checks** - CI must pass
2. **Code review** - At least one maintainer approval
3. **Address feedback** - Push updates to same branch
4. **Squash and merge** - Maintainer merges to `develop`

## Release Process

### Versioning

We follow [Semantic Versioning](https://semver.org/):
- `MAJOR.MINOR.PATCH`
- Breaking changes → MAJOR
- New features → MINOR
- Bug fixes → PATCH

### Release Steps

1. **Create release branch**: `git checkout -b release/v1.2.0`
2. **Update version**: `Cargo.toml`, `package.json`, `tauri.conf.json`
3. **Update CHANGELOG.md**
4. **Run full test suite**
5. **Create PR to main**
6. **Tag release**: `git tag v1.2.0`
7. **GitHub Actions** builds and publishes artifacts
8. **Create GitHub Release** with notes

### Automated Releases

On push to `main`:
- CI builds all platforms
- Performance benchmarks run
- Artifacts uploaded
- Draft release created

Maintainers publish when ready.

## Getting Help

- **Discord**: [Rustor Community](https://discord.gg/rustor)
- **GitHub Discussions**: For questions and ideas
- **Issues**: For bugs and feature requests
- **Docs**: Check `docs/` directory

## Recognition

Contributors are recognized in:
- `CONTRIBUTORS.md`
- Release notes
- GitHub contributors graph

Thank you for contributing to Rustor! 🦀