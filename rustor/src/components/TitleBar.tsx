import { useEffect, forwardRef } from 'react'
import { invoke } from '@tauri-apps/api/core'
import {
  Code2,
  FileText,
  Layout,
  Maximize2,
  Minimize,
  Search,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react'
import { useUIStore } from '../store/ui'
import { useWorkspaceStore } from '../store/workspace'
import { executeCommand } from '../services/commands'
import AppLogo from './AppLogo'
import MenuBar from './MenuBar'

interface TitleBarProps {
  children?: React.ReactNode
}

const TitleBar = forwardRef<HTMLDivElement, TitleBarProps>(({ children }, ref) => {
  const {
    isSidebarOpen,
    isPanelOpen,
    isAIChatOpen = false,
    setCommandPaletteOpen,
    toggleSidebar,
    togglePanel,
    toggleAIChat,
  } = useUIStore()
  const workspace = useWorkspaceStore()
  const { openFiles = [], activeFilePath = null, rootPath = null } = workspace ?? {}

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      const keyLower = e.key.toLowerCase()

      if (mod && e.shiftKey && keyLower === 'p') {
        e.preventDefault()
        void executeCommand('view.commandPalette')
        return
      }
      if (mod && !e.shiftKey && !e.altKey && keyLower === 'p') {
        e.preventDefault()
        void executeCommand('go.file')
        return
      }
      if (mod && !e.shiftKey && !e.altKey && keyLower === 'n') {
        e.preventDefault()
        void executeCommand('file.new')
        return
      }
      if (mod && e.shiftKey && !e.altKey && keyLower === 'n') {
        e.preventDefault()
        void executeCommand('window.newWindow')
        return
      }
      if (mod && !e.shiftKey && !e.altKey && keyLower === 'o') {
        e.preventDefault()
        void executeCommand('file.open')
        return
      }
      if (mod && keyLower === 's') {
        e.preventDefault()
        if (e.shiftKey) {
          void executeCommand('file.saveAs')
        } else {
          void executeCommand('file.save')
        }
        return
      }
      if (mod && !e.shiftKey && !e.altKey && keyLower === 'w') {
        e.preventDefault()
        void executeCommand('file.close')
        return
      }
      if (mod && !e.shiftKey && !e.altKey && keyLower === 'b') {
        e.preventDefault()
        void executeCommand('view.toggleSidebar')
        return
      }
      if (mod && !e.shiftKey && !e.altKey && keyLower === 'j') {
        e.preventDefault()
        void executeCommand('view.togglePanel')
        return
      }
      if (mod && !e.shiftKey && !e.altKey && keyLower === 'l') {
        e.preventDefault()
        void executeCommand('view.aiChat')
        return
      }
      if (mod && e.key === '`') {
        e.preventDefault()
        if (e.shiftKey) {
          void executeCommand('terminal.new')
        } else {
          void executeCommand('view.terminal')
        }
        return
      }
      if (mod && e.shiftKey && !e.altKey) {
        if (keyLower === 'e') {
          e.preventDefault()
          void executeCommand('view.explorer')
          return
        }
        if (keyLower === 'f') {
          e.preventDefault()
          void executeCommand('edit.findInFiles')
          return
        }
        if (keyLower === 'h') {
          e.preventDefault()
          void executeCommand('edit.replaceInFiles')
          return
        }
        if (keyLower === 'g') {
          e.preventDefault()
          void executeCommand('view.sourceControl')
          return
        }
        if (keyLower === 'd') {
          e.preventDefault()
          void executeCommand('view.runAndDebug')
          return
        }
        if (keyLower === 'x') {
          e.preventDefault()
          void executeCommand('view.extensions')
          return
        }
        if (keyLower === 'm') {
          e.preventDefault()
          void executeCommand('view.problems')
          return
        }
        if (keyLower === 'u') {
          e.preventDefault()
          void executeCommand('view.output')
          return
        }
        if (keyLower === 'y') {
          e.preventDefault()
          void executeCommand('view.debugConsole')
          return
        }
        if (e.key === '5' || e.code === 'Digit5') {
          e.preventDefault()
          void executeCommand('terminal.split')
          return
        }
      }
      if (mod && !e.shiftKey && !e.altKey && e.key === ',') {
        e.preventDefault()
        void executeCommand('settings.open')
        return
      }
      if (mod && !e.altKey && (e.key === '=' || e.key === '+')) {
        e.preventDefault()
        void executeCommand('view.zoomIn')
        return
      }
      if (mod && !e.shiftKey && !e.altKey && e.key === '-') {
        e.preventDefault()
        void executeCommand('view.zoomOut')
        return
      }
      if (mod && !e.shiftKey && !e.altKey && e.key === '0') {
        e.preventDefault()
        void executeCommand('view.resetZoom')
        return
      }
      if (!mod && !e.shiftKey && e.altKey && keyLower === 'z') {
        e.preventDefault()
        void executeCommand('view.toggleWordWrap')
        return
      }
      if (!mod && !e.shiftKey && !e.altKey && e.key === 'F11') {
        e.preventDefault()
        void executeCommand('view.fullScreen')
        return
      }
      if (!mod && !e.shiftKey && !e.altKey && e.key === 'F9') {
        e.preventDefault()
        void executeCommand('run.toggleBreakpoint')
        return
      }
      if (mod && !e.shiftKey && !e.altKey && e.key === 'F5') {
        e.preventDefault()
        void executeCommand('run.runWithoutDebugging')
        return
      }
    }

    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [])

  const handleDoubleClick = async () => {
    try {
      await invoke('toggle_maximize')
    } catch (err) {
      console.error('Failed to toggle maximize:', err)
    }
  }

  const handleMinimize = async () => {
    try {
      await invoke('minimize_window')
    } catch (err) {
      console.error('Failed to minimize:', err)
    }
  }

  const handleMaximize = async () => {
    try {
      await invoke('toggle_maximize')
    } catch (err) {
      console.error('Failed to maximize:', err)
    }
  }

  const handleClose = async () => {
    try {
      if (openFiles.some(f => f.isDirty)) {
        await executeCommand('window.exit')
      } else {
        await invoke('close_window')
      }
    } catch (err) {
      console.error('Failed to close:', err)
    }
  }

  const activeFile = openFiles.find(f => f.path === activeFilePath)
  const projectName = rootPath
    ? rootPath.split(/[/\\]/).filter(Boolean).pop() || rootPath
    : null

  return (
    <div
      ref={ref}
      className="flex h-8 items-center justify-between pl-2 pr-1 bg-tertiary border-b border-border select-none z-40"
    >
      {/* Left: Brand Icon + Application Menu Bar (outside drag region) */}
      <div className="flex items-center gap-1.5 flex-shrink-0">
        <button
          type="button"
          className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded hover:bg-hover transition-colors"
          title="Command Palette (Ctrl+Shift+P)"
          aria-label="Open command palette"
          onClick={() => setCommandPaletteOpen(true)}
        >
          <Code2 className="w-4 h-4 text-accent-blue" />
        </button>

        <MenuBar />
      </div>

      {/* Center: Draggable Title Region */}
      <div
        className="flex h-full min-w-0 flex-1 items-center justify-center gap-2 px-3"
        data-tauri-drag-region
        onDoubleClick={handleDoubleClick}
      >
        <AppLogo className="h-5 w-5 flex-shrink-0 object-contain" />
        <span className="text-xs font-medium text-foreground-secondary pointer-events-none">
          Rustor
        </span>
        <span className="text-foreground-muted/50 text-xs pointer-events-none">—</span>
        <span
          className="text-xs text-foreground-muted truncate max-w-[220px] pointer-events-none"
          title={rootPath || undefined}
        >
          {projectName || 'No Folder Opened'}
        </span>
        {activeFile && (
          <div className="hidden sm:flex items-center gap-1 border-l border-border pl-2 pointer-events-none">
            <FileText className="w-3 h-3 text-foreground-muted" />
            <span className="text-xs text-foreground-muted truncate max-w-[180px]">
              {activeFile.name}
              {activeFile.isDirty && <span className="text-warning ml-1">●</span>}
            </span>
          </div>
        )}
        {children}
      </div>

      {/* Right: Workbench Layout Controls & Windows Caption Buttons */}
      <div className="flex items-center gap-0.5 flex-shrink-0">
        <button
          type="button"
          className="p-1.5 rounded hover:bg-hover transition-colors focus-ring"
          onClick={() => setCommandPaletteOpen(true)}
          title="Command Palette (Ctrl+Shift+P)"
          aria-label="Command Palette"
        >
          <Search className="w-3.5 h-3.5 text-foreground-muted" />
        </button>
        <button
          type="button"
          data-testid="toggle-sidebar"
          className="p-1.5 rounded hover:bg-hover transition-colors focus-ring"
          onClick={toggleSidebar}
          title="Toggle Sidebar (Ctrl+B)"
          aria-label="Toggle Sidebar"
        >
          <Layout
            className={`w-3.5 h-3.5 ${isSidebarOpen ? 'text-foreground' : 'text-foreground-muted'}`}
          />
        </button>
        <button
          type="button"
          data-testid="toggle-panel"
          className="p-1.5 rounded hover:bg-hover transition-colors focus-ring"
          onClick={togglePanel}
          title="Toggle Panel (Ctrl+J)"
          aria-label="Toggle Panel"
        >
          <Terminal
            className={`w-3.5 h-3.5 ${isPanelOpen ? 'text-foreground' : 'text-foreground-muted'}`}
          />
        </button>
        <button
          type="button"
          data-testid="toggle-ai-chat"
          className={`p-1.5 rounded transition-all duration-200 focus-ring ${
            isAIChatOpen ? 'bg-accent-blue/15 text-accent-blue scale-105' : 'hover:bg-hover text-foreground-muted'
          }`}
          onClick={() => toggleAIChat?.()}
          title="Toggle AI Chat (Ctrl+L)"
          aria-label="Toggle AI Chat"
          aria-pressed={isAIChatOpen}
        >
          <Sparkles
            className={`w-3.5 h-3.5 transition-transform duration-200 ${
              isAIChatOpen ? 'text-accent-blue rotate-12' : 'text-foreground-muted'
            }`}
          />
        </button>

        <div className="mx-1 h-4 w-px bg-border" />

        <button
          type="button"
          className="flex h-7 w-9 items-center justify-center rounded hover:bg-hover transition-colors focus-ring"
          onClick={handleMinimize}
          title="Minimize"
          aria-label="Minimize window"
        >
          <Minimize className="w-3.5 h-3.5 text-foreground-muted" />
        </button>
        <button
          type="button"
          className="flex h-7 w-9 items-center justify-center rounded hover:bg-hover transition-colors focus-ring"
          onClick={handleMaximize}
          title="Maximize"
          aria-label="Maximize window"
        >
          <Maximize2 className="w-3.5 h-3.5 text-foreground-muted" />
        </button>
        <button
          type="button"
          className="flex h-7 w-9 items-center justify-center rounded hover:bg-error hover:text-white transition-colors focus-ring text-foreground-muted"
          onClick={handleClose}
          title="Close"
          aria-label="Close window"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  )
})

TitleBar.displayName = 'TitleBar'
export { TitleBar }
export default TitleBar
