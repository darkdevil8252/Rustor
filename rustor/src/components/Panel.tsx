import { useState, useRef, useEffect, useCallback } from 'react'
import {
  Terminal as TerminalIcon,
  FileText,
  AlertTriangle,
  Bug,
  X,
  Plus,
  Maximize2,
  Minimize2,
  Copy,
  Eraser,
  Puzzle,
  Globe,
  Columns,
} from 'lucide-react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { Terminal as XTerm } from 'xterm'
import 'xterm/css/xterm.css'
import { useUIStore, type PanelTab } from '../store'
import { useTerminalSettings } from '../store/settings'
import { useWorkspaceStore } from '../store/workspace'
import { terminalController, TerminalBridge } from '../services/terminalController'
import ResizeHandle from './ResizeHandle'

interface TerminalSession {
  id: string
  title: string
  processId: number | null
  isRunning: boolean
  cwd: string
}

const createTerminalId = () => {
  const values = new Uint32Array(1)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(values)
  } else {
    values[0] = Math.floor(Math.random() * 0xffffffff)
  }
  return values[0]
}

interface XTermViewportProps {
  session: TerminalSession
  fontSize: number
  fontFamily: string
  isFocusedPane: boolean
  onFocusPane: () => void
  registerXTerm: (sessionId: string, term: XTerm | null) => void
}

const ANTIGRAVITY_TERMINAL_THEME = {
  background: '#181818',
  foreground: '#cccccc',
  cursor: '#e5e5e5',
  cursorAccent: '#181818',
  selectionBackground: '#264f78',
  black: '#1f1f1f',
  red: '#f48771',
  green: '#89d185',
  yellow: '#e5c07b',
  blue: '#6cb6ff',
  magenta: '#d2a8ff',
  cyan: '#56d4dd',
  white: '#cccccc',
  brightBlack: '#6b7280',
  brightRed: '#ffa198',
  brightGreen: '#7ee787',
  brightYellow: '#f2cc60',
  brightBlue: '#79c0ff',
  brightMagenta: '#e2c5ff',
  brightCyan: '#76e3ea',
  brightWhite: '#f0f0f0',
}

function XTermViewport({
  session,
  fontSize,
  fontFamily,
  isFocusedPane,
  onFocusPane,
  registerXTerm,
}: XTermViewportProps) {
  const terminalSettings = useTerminalSettings()
  const hostRef = useRef<HTMLDivElement>(null)
  const xtermRef = useRef<XTerm | null>(null)
  const processIdRef = useRef<number | null>(session.processId)
  processIdRef.current = session.isRunning ? session.processId : null
  const fitRef = useRef<() => void>(() => {})

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const cursorStyle: 'block' | 'underline' | 'bar' =
      terminalSettings.cursorStyle === 'underline'
        ? 'underline'
        : terminalSettings.cursorStyle === 'bar'
          ? 'bar'
          : 'bar'

    const terminal = new XTerm({
      allowProposedApi: false,
      cursorBlink: terminalSettings.cursorBlink ?? true,
      cursorStyle,
      cursorWidth: 2,
      fontFamily,
      fontSize,
      lineHeight: 1.32,
      scrollback: terminalSettings.scrollback,
      theme: ANTIGRAVITY_TERMINAL_THEME,
    })

    xtermRef.current = terminal
    registerXTerm(session.id, terminal)
    terminal.open(host)

    const resizeTerminal = () => {
      if (!host.clientWidth || !host.clientHeight) return
      const cellWidth = Math.max(1, fontSize * 0.61)
      const cellHeight = Math.max(1, fontSize * 1.32)
      const cols = Math.max(2, Math.floor(host.clientWidth / cellWidth))
      const rows = Math.max(1, Math.floor(host.clientHeight / cellHeight))
      if (terminal.cols !== cols || terminal.rows !== rows) {
        terminal.resize(cols, rows)
      }
    }

    fitRef.current = resizeTerminal

    const resizeSub = terminal.onResize(({ cols, rows }) => {
      const pid = processIdRef.current
      if (pid === null) return
      void invoke('resize_terminal', { terminalId: pid, cols, rows }).catch(() => {})
    })

    const dataSub = terminal.onData(data => {
      const pid = processIdRef.current
      if (pid === null) return
      void invoke('write_terminal', { terminalId: pid, data }).catch(err => {
        terminal.write(`\r\n[Terminal input failed: ${String(err)}]\r\n`)
      })
    })

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resizeTerminal) : null
    observer?.observe(host)
    window.addEventListener('resize', resizeTerminal)
    requestAnimationFrame(resizeTerminal)

    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', resizeTerminal)
      resizeSub.dispose()
      dataSub.dispose()
      registerXTerm(session.id, null)
      terminal.dispose()
      xtermRef.current = null
    }
  }, [session.id])

  useEffect(() => {
    const terminal = xtermRef.current
    if (!terminal) return
    const cursorStyle: 'block' | 'underline' | 'bar' =
      terminalSettings.cursorStyle === 'underline'
        ? 'underline'
        : terminalSettings.cursorStyle === 'bar'
          ? 'bar'
          : 'bar'
    terminal.options.fontSize = fontSize
    terminal.options.fontFamily = fontFamily
    terminal.options.cursorBlink = terminalSettings.cursorBlink ?? true
    terminal.options.cursorStyle = cursorStyle
    terminal.options.scrollback = terminalSettings.scrollback
    terminal.options.theme = ANTIGRAVITY_TERMINAL_THEME
    fitRef.current()
  }, [fontSize, fontFamily, terminalSettings])

  return (
    <div
      onMouseDown={onFocusPane}
      data-focused={isFocusedPane ? 'true' : undefined}
      className="flex-1 min-w-0 min-h-0 h-full overflow-hidden bg-[#181818] px-4 py-2.5"
    >
      <div ref={hostRef} className="w-full h-full overflow-hidden" />
    </div>
  )
}

const TerminalComponent = () => {
  const terminalSettings = useTerminalSettings()
  const rootPath = useWorkspaceStore(state => state.rootPath)
  const uiStore = useUIStore()

  const [sessions, setSessions] = useState<TerminalSession[]>([])
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [splitSessionId, setSplitSessionId] = useState<string | null>(null)
  const [splitRatio, setSplitRatio] = useState<number>(50)

  const splitContainerRef = useRef<HTMLDivElement>(null)
  const xtermsMapRef = useRef<Map<string, XTerm>>(new Map())
  const historyMapRef = useRef<Map<string, string>>(new Map())
  const cleanupMapRef = useRef<Map<number, () => void>>(new Map())
  const nextNumberRef = useRef(1)
  const mountedRef = useRef(false)

  const [fontSize, setFontSize] = useState(terminalSettings.fontSize || 13)
  const [fontFamily] = useState(
    terminalSettings.fontFamily ||
      "'JetBrains Mono', 'Cascadia Code', 'Fira Code', 'Consolas', monospace"
  )

  const activeSessionIdRef = useRef<string | null>(null)
  activeSessionIdRef.current = activeSessionId
  const sessionsRef = useRef<TerminalSession[]>(sessions)
  sessionsRef.current = sessions

  const registerXTerm = useCallback((sessionId: string, term: XTerm | null) => {
    if (term) {
      xtermsMapRef.current.set(sessionId, term)
      const buffered = historyMapRef.current.get(sessionId)
      if (buffered) {
        term.write(buffered)
      }
    } else {
      xtermsMapRef.current.delete(sessionId)
    }
  }, [])

  const createSession = useCallback(
    async (cwd?: string, asSplitPane = false): Promise<number | null> => {
      const num = nextNumberRef.current++
      const sessionId = `term-${num}`
      const processId = createTerminalId()
      const workingDir = cwd || rootPath || ''

      const newSession: TerminalSession = {
        id: sessionId,
        title: `Terminal ${num}`,
        processId,
        isRunning: false,
        cwd: workingDir,
      }

      historyMapRef.current.set(sessionId, '')
      setSessions(prev => [...prev, newSession])
      if (asSplitPane && activeSessionIdRef.current) {
        setSplitSessionId(sessionId)
      }
      setActiveSessionId(sessionId)
      activeSessionIdRef.current = sessionId

      let unlistenOutput: (() => void) | undefined
      let unlistenExit: (() => void) | undefined

      try {
        unlistenOutput = await listen<string>(`terminal-output-${processId}`, event => {
          const chunk = event.payload
          const existing = historyMapRef.current.get(sessionId) || ''
          historyMapRef.current.set(sessionId, existing + chunk)
          xtermsMapRef.current.get(sessionId)?.write(chunk)
        })

        unlistenExit = await listen<number>(`terminal-exit-${processId}`, event => {
          const exitCode = event.payload
          const msg = `\r\n[Process exited with code ${exitCode}]\r\n`
          const existing = historyMapRef.current.get(sessionId) || ''
          historyMapRef.current.set(sessionId, existing + msg)
          xtermsMapRef.current.get(sessionId)?.write(msg)
          setSessions(prev =>
            prev.map(s => (s.id === sessionId ? { ...s, isRunning: false } : s))
          )
        })

        cleanupMapRef.current.set(processId, () => {
          unlistenOutput?.()
          unlistenExit?.()
        })

        await invoke('create_terminal', {
          terminalId: processId,
          cwd: workingDir || null,
          cols: 80,
          rows: 24,
          env: terminalSettings.env,
          shell: terminalSettings.shell,
        })

        if (!mountedRef.current) {
          unlistenOutput?.()
          unlistenExit?.()
          cleanupMapRef.current.delete(processId)
          void invoke('close_terminal', { terminalId: processId }).catch(() => {})
          return null
        }

        setSessions(prev =>
          prev.map(s => (s.id === sessionId ? { ...s, isRunning: true } : s))
        )
        terminalController.notify()
        return processId
      } catch (error) {
        unlistenOutput?.()
        unlistenExit?.()
        cleanupMapRef.current.delete(processId)
        const msg = `\r\n[Failed to start terminal: ${String(error)}]\r\n`
        historyMapRef.current.set(sessionId, (historyMapRef.current.get(sessionId) || '') + msg)
        xtermsMapRef.current.get(sessionId)?.write(msg)
        setSessions(prev =>
          prev.map(s => (s.id === sessionId ? { ...s, processId: null, isRunning: false } : s))
        )
        terminalController.notify()
        return null
      }
    },
    [rootPath, terminalSettings]
  )

  const closeTerminal = useCallback(async (sessionId: string) => {
    const target = sessionsRef.current.find(s => s.id === sessionId)
    if (target?.processId !== null && target?.processId !== undefined) {
      cleanupMapRef.current.get(target.processId)?.()
      cleanupMapRef.current.delete(target.processId)
      try {
        await invoke('close_terminal', { terminalId: target.processId })
      } catch {
        // Ignore if already exited
      }
    }
    historyMapRef.current.delete(sessionId)
    xtermsMapRef.current.delete(sessionId)

    setSessions(prev => {
      const remaining = prev.filter(s => s.id !== sessionId)
      setSplitSessionId(currSplit => (currSplit === sessionId ? null : currSplit))
      setActiveSessionId(currActive => {
        if (currActive !== sessionId) return currActive
        return remaining[remaining.length - 1]?.id ?? null
      })
      return remaining
    })
    setTimeout(() => terminalController.notify(), 0)
  }, [])

  // StrictMode-safe lifecycle: creates initial session on mount and cleans up cleanly
  const createSessionRef = useRef(createSession)
  createSessionRef.current = createSession
  const closeTerminalRef = useRef(closeTerminal)
  closeTerminalRef.current = closeTerminal

  useEffect(() => {
    mountedRef.current = true
    void createSessionRef.current()

    return () => {
      mountedRef.current = false
      for (const [pid, cleanup] of cleanupMapRef.current.entries()) {
        cleanup()
        void invoke('close_terminal', { terminalId: pid }).catch(() => {})
      }
      cleanupMapRef.current.clear()
      xtermsMapRef.current.clear()
      historyMapRef.current.clear()
      setSessions([])
      setActiveSessionId(null)
      setSplitSessionId(null)
    }
  }, [])

  useEffect(() => {
    const bridge: TerminalBridge = {
      createSession: cwd => createSessionRef.current(cwd, false),
      splitSession: () => {
        const current = sessionsRef.current.find(s => s.id === activeSessionIdRef.current)
        return createSessionRef.current(current?.cwd, true)
      },
      clearActive: () => {
        const id = activeSessionIdRef.current
        if (!id) return
        historyMapRef.current.set(id, '')
        xtermsMapRef.current.get(id)?.reset()
      },
      killActive: async () => {
        const id = activeSessionIdRef.current
        if (id) {
          await closeTerminalRef.current(id)
        }
      },
      sendText: async (text, addNewline = true) => {
        let active = sessionsRef.current.find(s => s.id === activeSessionIdRef.current)
        let pid = active?.isRunning ? active.processId : null
        if (pid === null) {
          pid = await createSessionRef.current()
        }
        if (pid !== null) {
          const payload = addNewline ? `${text}\r` : text
          await invoke('write_terminal', { terminalId: pid, data: payload })
          if (activeSessionIdRef.current) {
            xtermsMapRef.current.get(activeSessionIdRef.current)?.focus()
          }
        }
      },
      hasActiveSession: () => sessionsRef.current.length > 0,
    }

    terminalController.register(bridge)
    return () => {
      terminalController.unregister(bridge)
    }
  }, [])

  const isMaximized = uiStore.isPanelMaximized ?? false
  void isMaximized
  const activeSession = sessions.find(s => s.id === activeSessionId) ?? null
  const splitSession =
    splitSessionId && splitSessionId !== activeSessionId
      ? sessions.find(s => s.id === splitSessionId) ?? null
      : null

  // Determine left/right visible panes when split view is active
  const primaryPaneSession =
    splitSession && activeSessionId === splitSessionId
      ? sessions.find(s => s.id !== splitSessionId) ?? activeSession
      : activeSession
  const secondaryPaneSession =
    splitSessionId && primaryPaneSession && splitSessionId !== primaryPaneSession.id
      ? sessions.find(s => s.id === splitSessionId) ?? null
      : null

  return (
    <div
      data-testid="terminal-content"
      className="flex flex-1 h-full w-full min-h-0 min-w-0 bg-[#181818]"
      style={{ fontSize: `${fontSize}px`, fontFamily }}
    >
      {/* Terminal Viewports (Supports Resizable Side-by-Side Split Panes!) */}
      <div className="flex flex-col flex-1 min-h-0 min-w-0 overflow-hidden">
        <div className="flex items-center justify-end gap-0.5 px-2.5 py-1 border-b border-[#252525] bg-[#181818] shrink-0">
          <button
            type="button"
            onClick={() => {
              void createSession(undefined, false)
            }}
            className="flex h-6 w-6 items-center justify-center rounded-md text-[#9a9a9a] hover:bg-[#2a2a2a] hover:text-[#f0f0f0] transition-colors"
            title="New Terminal (Ctrl+Shift+`)"
            aria-label="New Terminal"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              void createSession(activeSession?.cwd, true)
            }}
            className="flex h-6 w-6 items-center justify-center rounded-md text-[#9a9a9a] hover:bg-[#2a2a2a] hover:text-[#f0f0f0] transition-colors"
            title="Split Terminal (Ctrl+Shift+5)"
            aria-label="Split Terminal"
          >
            <Columns className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setFontSize((prev: number) => Math.max(prev - 1, 9))}
            className="flex h-6 items-center justify-center rounded-md px-1 text-[10.5px] font-sans text-[#8f8f8f] hover:bg-[#2a2a2a] hover:text-[#f0f0f0] transition-colors"
            title="Decrease Terminal Font Size"
            aria-label="Decrease Font Size"
          >
            A-
          </button>
          <button
            type="button"
            onClick={() => setFontSize((prev: number) => Math.min(prev + 1, 24))}
            className="flex h-6 items-center justify-center rounded-md px-1 text-[10.5px] font-sans text-[#8f8f8f] hover:bg-[#2a2a2a] hover:text-[#f0f0f0] transition-colors"
            title="Increase Terminal Font Size"
            aria-label="Increase Font Size"
          >
            A+
          </button>
          <button
            type="button"
            className="flex h-6 w-6 items-center justify-center rounded-md text-[#9a9a9a] hover:bg-[#2a2a2a] hover:text-[#f0f0f0] transition-colors"
            title="Clear Terminal"
            onClick={() => {
              if (activeSessionId) {
                historyMapRef.current.set(activeSessionId, '')
                xtermsMapRef.current.get(activeSessionId)?.reset()
              }
            }}
            aria-label="Clear Terminal"
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>
        </div>

        <div ref={splitContainerRef} className="flex flex-1 min-h-0 min-w-0 overflow-hidden">
        {sessions.map(session => {
          const isPrimary = session.id === primaryPaneSession?.id
          const isSecondary = session.id === secondaryPaneSession?.id
          const isVisible = isPrimary || isSecondary

          if (!isVisible) {
            return (
              <div key={session.id} className="hidden">
                <XTermViewport
                  session={session}
                  fontSize={fontSize}
                  fontFamily={fontFamily}
                  isFocusedPane={false}
                  onFocusPane={() => setActiveSessionId(session.id)}
                  registerXTerm={registerXTerm}
                />
              </div>
            )
          }

          if (secondaryPaneSession && isPrimary) {
            return (
              <div
                key={session.id}
                style={{ width: `${splitRatio}%` }}
                className="flex h-full min-h-0 min-w-[120px] flex-shrink-0"
              >
                <XTermViewport
                  session={session}
                  fontSize={fontSize}
                  fontFamily={fontFamily}
                  isFocusedPane={activeSessionId === session.id}
                  onFocusPane={() => setActiveSessionId(session.id)}
                  registerXTerm={registerXTerm}
                />
              </div>
            )
          }

          if (secondaryPaneSession && isSecondary) {
            return (
              <div key={session.id} className="flex flex-1 h-full min-h-0 min-w-[120px]">
                <ResizeHandle
                  direction="horizontal"
                  ariaLabel="Resize split terminals"
                  onReset={() => setSplitRatio(50)}
                  onResize={delta => {
                    const totalWidth = splitContainerRef.current?.clientWidth || 600
                    const deltaPct = (delta / totalWidth) * 100
                    setSplitRatio(prev => Math.max(20, Math.min(80, prev + deltaPct)))
                  }}
                />
                <div className="flex-1 h-full min-w-0 border-l border-[#2b2b2b]">
                  <XTermViewport
                    session={session}
                    fontSize={fontSize}
                    fontFamily={fontFamily}
                    isFocusedPane={activeSessionId === session.id}
                    onFocusPane={() => setActiveSessionId(session.id)}
                    registerXTerm={registerXTerm}
                  />
                </div>
              </div>
            )
          }

          return (
            <div key={session.id} className="flex flex-1 h-full min-h-0 min-w-0">
              <XTermViewport
                session={session}
                fontSize={fontSize}
                fontFamily={fontFamily}
                isFocusedPane={false}
                onFocusPane={() => setActiveSessionId(session.id)}
                registerXTerm={registerXTerm}
              />
            </div>
          )
        })}
        </div>
      </div>

      {/* Slim right-side terminal list (only shown when multiple terminals exist, matching Antigravity / VS Code) */}
      {sessions.length > 1 && (
        <div className="flex w-40 shrink-0 flex-col border-l border-[#2a2a2a] bg-[#161616] py-1.5 font-sans">
          {sessions.map(session => {
            const isTabActive =
              session.id === activeSessionId || session.id === secondaryPaneSession?.id
            return (
              <div
                key={session.id}
                className={`group mx-1.5 flex items-center justify-between rounded-md px-2 py-1 text-[11.5px] transition-colors ${
                  session.id === activeSessionId
                    ? 'bg-[#2a2a2a] text-[#f0f0f0]'
                    : isTabActive
                      ? 'bg-[#232323] text-[#d4d4d4]'
                      : 'text-[#9a9a9a] hover:bg-[#222222] hover:text-[#e0e0e0]'
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={session.id === activeSessionId}
                  onClick={() => {
                    setActiveSessionId(session.id)
                    setTimeout(() => xtermsMapRef.current.get(session.id)?.focus(), 10)
                  }}
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                >
                  <TerminalIcon className="h-3 w-3 shrink-0 opacity-75" />
                  <span className="truncate">{session.title}</span>
                  {!session.isRunning && (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#e5c07b]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={e => {
                    e.stopPropagation()
                    void closeTerminal(session.id)
                  }}
                  className="ml-1 rounded p-0.5 text-[#7d7d7d] opacity-0 group-hover:opacity-100 hover:bg-[#353535] hover:text-[#ff8787] transition-all"
                  title="Kill Terminal"
                  aria-label={`Close ${session.title}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

const OutputComponent = () => {
  const [output, setOutput] = useState<string>('')

  useEffect(() => {
    const unlisten = listen('output', event => {
      setOutput(prev => prev + event.payload + '\n')
    })
    return () => {
      void unlisten.then(fn => fn())
    }
  }, [])

  return (
    <div data-testid="output-content" className="flex flex-col h-full w-full bg-panel">
      <div className="flex items-center justify-between px-2 py-1 border-b border-border bg-secondary">
        <span className="text-xs text-foreground-secondary">Output</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="p-1 text-foreground-muted hover:text-foreground transition-colors"
            title="Clear"
            onClick={() => setOutput('')}
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            className="p-1 text-foreground-muted hover:text-foreground transition-colors"
            title="Copy"
            onClick={() => void navigator.clipboard?.writeText(output)}
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-3 font-mono text-xs">
        <pre className="whitespace-pre-wrap">{output || 'No output yet...'}</pre>
      </div>
    </div>
  )
}

const ProblemsComponent = () => {
  const { openFile } = useWorkspaceStore()
  const [problems, setProblems] = useState<
    Array<{
      file: string
      line: number
      column: number
      severity: 'error' | 'warning' | 'info' | 'hint'
      message: string
      source: string
      code?: string | number
    }>
  >([])

  useEffect(() => {
    const unlisten = listen('lsp:diagnostics', (event: any) => {
      const { uri, diagnostics } = event.payload
      const filePath = uri.replace('file:///', '').replace('file://', '')

      setProblems(prev => {
        const filtered = prev.filter(p => p.file !== filePath)
        const newProblems = diagnostics.map((d: any) => ({
          file: filePath,
          line: d.range.start.line + 1,
          column: d.range.start.character + 1,
          severity:
            d.severity === 1
              ? 'error'
              : d.severity === 2
                ? 'warning'
                : d.severity === 3
                  ? 'info'
                  : 'hint',
          message: d.message,
          source: d.source || 'LSP',
          code: d.code,
        }))
        return [...filtered, ...newProblems]
      })
    })
    return () => {
      void unlisten.then(fn => fn())
    }
  }, [])

  return (
    <div data-testid="problems-content" className="flex flex-col h-full w-full bg-panel">
      <div className="flex items-center justify-between px-2 py-1 border-b border-border bg-secondary">
        <span className="text-xs text-foreground-secondary">
          Problems ({problems.filter(p => p.severity === 'error').length} errors,{' '}
          {problems.filter(p => p.severity === 'warning').length} warnings)
        </span>
        <button
          type="button"
          className="p-1 text-foreground-muted hover:text-foreground transition-colors"
          title="Clear All"
          onClick={() => setProblems([])}
        >
          <Eraser className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto">
        {problems.length === 0 ? (
          <div className="flex items-center justify-center h-full text-foreground-muted text-xs">
            No problems have been detected in the workspace.
          </div>
        ) : (
          <div className="p-2 space-y-1">
            {problems.map((p, idx) => (
              <button
                key={`${p.file}-${idx}`}
                type="button"
                onClick={() => void openFile?.(p.file)}
                className="w-full px-2 py-1.5 text-left hover:bg-hover rounded flex items-center gap-2 text-xs"
              >
                <span className="text-foreground flex-1 truncate">{p.message}</span>
                <span className="text-foreground-muted font-mono text-[11px]">
                  {p.file}:{p.line}:{p.column}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

const ExtensionsComponent = () => (
  <div className="flex flex-col h-full w-full bg-panel">
    <div className="px-2 py-1 border-b border-border bg-secondary text-xs text-foreground-secondary">
      Extensions
    </div>
    <div className="flex-1 overflow-y-auto p-3 text-xs text-foreground-muted">
      Extensions host runtime is not configured in this build.
    </div>
  </div>
)

const RemoteComponent = () => (
  <div className="flex flex-col h-full w-full bg-panel">
    <div className="px-2 py-1 border-b border-border bg-secondary text-xs text-foreground-secondary">
      Remote Explorer
    </div>
    <div className="flex-1 overflow-y-auto p-3 text-xs text-foreground-muted">
      Remote SSH/WSL runtime is not configured in this build.
    </div>
  </div>
)

const DebugComponent = () => (
  <div className="flex flex-col h-full w-full bg-panel">
    <div className="flex items-center justify-between px-2 py-1 border-b border-border bg-secondary">
      <span className="text-xs text-foreground-secondary">Debug Console</span>
    </div>
    <div className="flex-1 overflow-y-auto p-3 font-mono text-xs text-foreground-muted">
      No active debug session. Use Run &gt; Run Without Debugging (Ctrl+F5) to execute files in the
      integrated terminal.
    </div>
  </div>
)

const tabConfig: Record<PanelTab, { label: string; icon: React.ReactNode; component: React.FC }> = {
  terminal: {
    label: 'Terminal',
    icon: <TerminalIcon className="w-3 h-3" />,
    component: TerminalComponent,
  },
  output: { label: 'Output', icon: <FileText className="w-3 h-3" />, component: OutputComponent },
  problems: {
    label: 'Problems',
    icon: <AlertTriangle className="w-3 h-3" />,
    component: ProblemsComponent,
  },
  debug: { label: 'Debug Console', icon: <Bug className="w-3 h-3" />, component: DebugComponent },
  extensions: {
    label: 'Extensions',
    icon: <Puzzle className="w-3 h-3" />,
    component: ExtensionsComponent,
  },
  remote: { label: 'Remote', icon: <Globe className="w-3 h-3" />, component: RemoteComponent },
}

export default function Panel({
  className = '',
  style,
  activeTab: activeTabProp,
}: {
  className?: string
  style?: React.CSSProperties
  activeTab?: PanelTab
}) {
  const uiStore = useUIStore()
  const { setActivePanelTab, isPanelOpen, activePanelTab } = uiStore
  const isPanelMaximized = uiStore.isPanelMaximized ?? false
  const activeTab = activeTabProp ?? activePanelTab
  const [tabs, setTabs] = useState<PanelTab[]>(['terminal', 'output', 'problems', 'debug'])
  const [hasOpenedPanel, setHasOpenedPanel] = useState(isPanelOpen)

  useEffect(() => {
    if (isPanelOpen) setHasOpenedPanel(true)
  }, [isPanelOpen])

  useEffect(() => {
    setTabs(previous => (previous.includes(activeTab) ? previous : [...previous, activeTab]))
  }, [activeTab])

  return (
    <div
      data-testid="panel"
      hidden={!isPanelOpen}
      style={style}
      className={`flex flex-col overflow-hidden bg-[#181818] border-t border-[#2b2b2b] ${className}`}
    >
      <div className="relative flex items-center h-9 px-3 border-b border-[#2b2b2b] bg-[#181818] flex-shrink-0">
        <div className="flex items-center gap-4 overflow-x-auto h-full">
          {tabs.map(tab => {
            const config = tabConfig[tab]
            const isActive = tab === activeTab
            return (
              <button
                key={tab}
                type="button"
                data-testid={`tab-${tab}`}
                onClick={() => setActivePanelTab(tab)}
                className={`relative flex items-center gap-1.5 h-full text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'text-[#f0f0f0]'
                    : 'text-[#8c8c8c] hover:text-[#d4d4d4]'
                }`}
              >
                {config.icon}
                <span>{config.label}</span>
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-[1.5px] rounded-full bg-[#e5e5e5]" />
                )}
              </button>
            )
          })}
        </div>
        <div className="flex-1" />
        <button
          type="button"
          onClick={() => uiStore.togglePanelMaximized?.()}
          className="flex h-6 w-6 items-center justify-center rounded-md text-[#9a9a9a] hover:bg-[#2a2a2a] hover:text-[#f0f0f0] transition-colors"
          title={isPanelMaximized ? 'Restore Panel Size' : 'Maximize Panel Size'}
          aria-label={isPanelMaximized ? 'Restore Panel Size' : 'Maximize Panel Size'}
        >
          {isPanelMaximized ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => uiStore.setPanelOpen?.(false)}
          className="ml-0.5 flex h-6 w-6 items-center justify-center rounded-md text-[#9a9a9a] hover:bg-[#2a2a2a] hover:text-[#f0f0f0] transition-colors"
          title="Close Panel"
          aria-label="Close Panel"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="flex-1 min-h-0 min-w-0">
        {hasOpenedPanel &&
          Array.from(new Set(tabs)).map(tab => {
            const Component = tabConfig[tab].component
            return (
              <div
                key={tab}
                className={`h-full w-full min-h-0 min-w-0 ${tab === activeTab ? 'flex' : 'hidden'}`}
              >
                <Component />
              </div>
            )
          })}
      </div>
    </div>
  )
}
