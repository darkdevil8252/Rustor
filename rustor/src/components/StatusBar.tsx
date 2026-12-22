import { GitBranch, Zap, Globe, Wifi, AlertTriangle, CheckCircle, Loader2, Terminal, Bell, Server } from 'lucide-react'
import { useWorkspaceStore } from '../store/workspace'
import { useUIStore } from '../store/ui'

const LANGUAGE_LABELS: Record<string, string> = {
  typescript: 'TypeScript',
  typescriptreact: 'TypeScript React',
  javascript: 'JavaScript',
  javascriptreact: 'JavaScript React',
  rust: 'Rust',
  python: 'Python',
  json: 'JSON',
  jsonc: 'JSON',
  markdown: 'Markdown',
  html: 'HTML',
  css: 'CSS',
  scss: 'SCSS',
  sass: 'Sass',
  less: 'Less',
  yaml: 'YAML',
  toml: 'TOML',
  ini: 'INI',
  xml: 'XML',
  shell: 'Shell',
  bash: 'Shell',
  powershell: 'PowerShell',
  go: 'Go',
  java: 'Java',
  cpp: 'C++',
  c: 'C',
  csharp: 'C#',
  php: 'PHP',
  ruby: 'Ruby',
  swift: 'Swift',
  kotlin: 'Kotlin',
  sql: 'SQL',
  dockerfile: 'Dockerfile',
  gitignore: 'Git ignore',
  plaintext: 'Plain Text',
}

function getLanguageLabel(langId: string): string {
  return LANGUAGE_LABELS[langId] || langId
}

export function StatusBar() {
  const { openFiles, activeFilePath } = useWorkspaceStore()
  const { activePanelTab } = useUIStore()

  const activeFile = openFiles.find(f => f.path === activeFilePath)

  return (
    <div className="flex h-6 items-center justify-between px-3 bg-status-bar border-t border-border text-xs text-status-bar-foreground">
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1.5">
          <GitBranch className="w-3 h-3" />
          <span>main</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Zap className="w-3 h-3" />
          <span>No sync</span>
        </div>
        {activeFile && (
          <>
            <div className="flex items-center gap-2">
              {activeFile.isDirty && (
                <span className="text-warning" aria-label="Unsaved changes" title="Unsaved changes">●</span>
              )}
              <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-tertiary">
                <span className="font-mono text-foreground">{getLanguageLabel(activeFile.languageId)}</span>
              </div>
              <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-tertiary">
                <span className="font-mono text-foreground">
                  Ln {activeFile.cursorPosition?.line ?? 1}, Col {activeFile.cursorPosition?.column ?? 1}
                </span>
              </div>
              <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-tertiary">
                <span className="font-mono text-foreground">UTF-8</span>
              </div>
              <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-tertiary">
                <span className="font-mono text-foreground">LF</span>
              </div>
              <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-tertiary">
                <span className="font-mono text-foreground">Spaces: 4</span>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1.5 text-success">
          <CheckCircle className="w-3 h-3" />
          <span>No errors</span>
        </div>
        <div className="flex items-center gap-1.5 text-warning">
          <AlertTriangle className="w-3 h-3" />
          <span>No warnings</span>
        </div>
        <button
          className={`flex items-center gap-1.5 px-2 py-0.5 rounded transition-colors ${
            activePanelTab === 'terminal' ? 'bg-tertiary text-foreground' : 'text-foreground-muted hover:text-foreground'
          }`}
          onClick={() => useUIStore.getState().setActivePanelTab('terminal')}
        >
          <Terminal className="w-3 h-3" />
          <span>Terminal</span>
        </button>
      </div>
    </div>
  )
}

export default StatusBar