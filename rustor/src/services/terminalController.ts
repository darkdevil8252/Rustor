import { useUIStore } from '../store/ui'

export interface TerminalBridge {
  createSession: (cwd?: string) => Promise<number | null>
  splitSession: () => Promise<number | null>
  clearActive: () => void
  killActive: () => Promise<void>
  sendText: (text: string, addNewline?: boolean) => Promise<void>
  hasActiveSession: () => boolean
}

type Listener = () => void

class TerminalController {
  private bridge: TerminalBridge | null = null
  private pendingTasks: Array<(bridge: TerminalBridge) => void | Promise<void>> = []
  private listeners = new Set<Listener>()

  register(bridge: TerminalBridge): void {
    this.bridge = bridge
    const queued = [...this.pendingTasks]
    this.pendingTasks = []
    for (const task of queued) {
      void task(bridge)
    }
    this.notify()
  }

  unregister(bridge: TerminalBridge): void {
    if (this.bridge === bridge) {
      this.bridge = null
      this.notify()
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  notify(): void {
    for (const listener of this.listeners) {
      listener()
    }
  }

  hasActiveSession(): boolean {
    return this.bridge?.hasActiveSession() ?? false
  }

  private openTerminalPanelAndRun(task: (bridge: TerminalBridge) => void | Promise<void>): void {
    const uiState = useUIStore.getState?.()
    uiState?.setActivePanelTab?.('terminal')
    if (this.bridge) {
      void task(this.bridge)
    } else {
      this.pendingTasks.push(task)
    }
  }

  newTerminal(): void {
    this.openTerminalPanelAndRun(async bridge => {
      await bridge.createSession()
      this.notify()
    })
  }

  splitTerminal(): void {
    this.openTerminalPanelAndRun(async bridge => {
      await bridge.splitSession()
      this.notify()
    })
  }

  clearTerminal(): void {
    this.openTerminalPanelAndRun(bridge => {
      bridge.clearActive()
    })
  }

  killTerminal(): void {
    if (!this.bridge) return
    void this.bridge.killActive().then(() => this.notify())
  }

  runText(text: string): void {
    const trimmed = text.trim()
    if (!trimmed) return
    this.openTerminalPanelAndRun(async bridge => {
      await bridge.sendText(trimmed, true)
    })
  }

  runFile(filePath: string, shell: string): void {
    const cmd = buildRunFileCommand(filePath, shell)
    this.openTerminalPanelAndRun(async bridge => {
      await bridge.sendText(cmd, true)
    })
  }
}

export function buildRunFileCommand(filePath: string, shell: string): string {
  const lowerShell = (shell || '').toLowerCase()
  const isCmd = lowerShell.includes('cmd')
  const isPowerShell = !isCmd && (lowerShell.includes('powershell') || lowerShell.includes('pwsh') || filePath.includes('\\'))
  const ext = filePath.split('.').pop()?.toLowerCase() || ''
  const quoted = `"${filePath.replace(/"/g, '\\"')}"`

  switch (ext) {
    case 'py':
      return `python ${quoted}`
    case 'js':
    case 'mjs':
    case 'cjs':
      return `node ${quoted}`
    case 'ts':
    case 'tsx':
      return `npx tsx ${quoted}`
    case 'rs':
      return 'cargo run'
    case 'go':
      return `go run ${quoted}`
    case 'rb':
      return `ruby ${quoted}`
    case 'php':
      return `php ${quoted}`
    case 'ps1':
      return `powershell -ExecutionPolicy Bypass -File ${quoted}`
    case 'bat':
    case 'cmd':
      return isPowerShell ? `& ${quoted}` : quoted
    case 'sh':
      return `bash ${quoted}`
    default:
      return isPowerShell ? `& ${quoted}` : quoted
  }
}

export const terminalController = new TerminalController()
