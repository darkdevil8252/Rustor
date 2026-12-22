import React, { useEffect, useMemo, useRef, useState } from 'react'
import { open as openDialog } from '@tauri-apps/plugin-dialog'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  AtSign,
  Brain,
  Bug,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Code2,
  Copy,
  Eye,
  EyeOff,
  FileCode2,
  FilePlus2,
  FileText,
  Folder,
  Globe,
  HardDrive,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Loader2,
  MoreVertical,
  PanelLeft,
  PanelRight,
  Paperclip,
  Pencil,
  PenLine,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Shield,
  Sparkles,
  Square,
  SquareSlash,
  Terminal,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Wand2,
  X,
} from 'lucide-react'
import {
  AIChatMode,
  AIProviderId,
  AI_PROVIDERS,
  ActiveFileContext,
  AiActivityItem,
  AiActivityPhase,
  AiChatMessage,
  AiCommandActionState,
  AiFileActionState,
  AiImageAttachment,
  AttachedContextItem,
  getProviderMeta,
  useAIStore,
} from '../store/ai'
import { useUIStore } from '../store/ui'
import { FileNode, useWorkspaceStore } from '../store/workspace'
import { editorController } from '../services/editorController'
import { terminalController } from '../services/terminalController'
import {
  getModelCapabilities,
  makeActionKey,
  parseAiContentParts,
  resolveWorkspacePath,
} from '../utils/aiActions'

interface SlashCommand {
  command: string
  label: string
  description: string
  icon: React.ComponentType<{ className?: string }>
  kind: 'prompt' | 'action'
  prompt?: string
  action?: 'clear' | 'new' | 'models'
}

const SLASH_COMMANDS: SlashCommand[] = [
  {
    command: '/explain',
    label: 'Explain Code',
    description: 'Explain the active file or selected code clearly',
    icon: FileText,
    kind: 'prompt',
    prompt: 'Explain how this code works step by step, highlighting the key parts.',
  },
  {
    command: '/fix',
    label: 'Find & Fix Bugs',
    description: 'Spot bugs, edge cases, and provide fixes',
    icon: Bug,
    kind: 'prompt',
    prompt: 'Find any bugs, logic issues, or edge cases in this code and provide the fixed version.',
  },
  {
    command: '/refactor',
    label: 'Refactor',
    description: 'Improve readability, performance, and structure',
    icon: Wand2,
    kind: 'prompt',
    prompt: 'Refactor this code to be cleaner, more maintainable, and idiomatic without changing behavior.',
  },
  {
    command: '/test',
    label: 'Write Unit Tests',
    description: 'Generate thorough unit tests for the current code',
    icon: Code2,
    kind: 'prompt',
    prompt: 'Write comprehensive unit tests covering normal behavior and edge cases for this code.',
  },
  {
    command: '/review',
    label: 'Code Review',
    description: 'Review code quality, security, and maintainability',
    icon: Search,
    kind: 'prompt',
    prompt: 'Perform a concise code review covering bugs, security concerns, performance, and style.',
  },
  {
    command: '/docs',
    label: 'Add Documentation',
    description: 'Write clear doc comments and usage notes',
    icon: FileCode2,
    kind: 'prompt',
    prompt: 'Add concise, helpful docstrings and inline comments where the logic is non-obvious.',
  },
  {
    command: '/terminal',
    label: 'Terminal Command',
    description: 'Suggest a PowerShell or shell command',
    icon: Terminal,
    kind: 'prompt',
    prompt: 'Give me the exact Windows PowerShell command for: ',
  },
  {
    command: '/models',
    label: 'Models & API Key',
    description: 'Open provider settings and fetch available models',
    icon: KeyRound,
    kind: 'action',
    action: 'models',
  },
  {
    command: '/new',
    label: 'New Chat',
    description: 'Start a fresh conversation thread',
    icon: Plus,
    kind: 'action',
    action: 'new',
  },
  {
    command: '/clear',
    label: 'Clear Chat',
    description: 'Delete the current conversation messages',
    icon: Trash2,
    kind: 'action',
    action: 'clear',
  },
]

const QUICK_STARTERS = [
  {
    title: 'Explain this file',
    prompt: 'Explain how the active file works step by step.',
    icon: FileText,
  },
  {
    title: 'Find bugs',
    prompt: 'Find any bugs, edge cases, or error-handling gaps in this code.',
    icon: Bug,
  },
  {
    title: 'Refactor code',
    prompt: 'Suggest a cleaner, more idiomatic refactor for this code.',
    icon: Wand2,
  },
  {
    title: 'Write tests',
    prompt: 'Write focused unit tests for the main functions in this file.',
    icon: Code2,
  },
]

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (diffSec < 45) return 'just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  return `${Math.floor(diffHr / 24)}d ago`
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = []
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g
  let last = 0
  let match: RegExpExecArray | null
  let key = 0

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > last) {
      nodes.push(text.slice(last, match.index))
    }
    const token = match[0]
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key++}
          className="rounded-md bg-[#2a2a2a] px-1.5 py-0.5 font-mono text-[11.5px] text-[#e0b868]"
        >
          {token.slice(1, -1)}
        </code>
      )
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key++} className="font-semibold text-[#f0f0f0]">
          {token.slice(2, -2)}
        </strong>
      )
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key++} className="italic text-[#d4d4d4]">
          {token.slice(1, -1)}
        </em>
      )
    }
    last = tokenRegex.lastIndex
  }

  if (last < text.length) {
    nodes.push(text.slice(last))
  }
  return nodes
}

function MarkdownTextBlock({ text }: { text: string }) {
  const lines = text.split('\n')
  return (
    <div className="space-y-1.5">
      {lines.map((line, idx) => {
        if (!line.trim()) {
          return <div key={idx} className="h-1" />
        }
        const headingMatch = line.match(/^(#{1,3})\s+(.+)$/)
        if (headingMatch) {
          const level = headingMatch[1].length
          return (
            <div
              key={idx}
              className={`font-semibold text-[#f0f0f0] ${
                level === 1 ? 'text-[14px] pt-1' : 'text-[13px] pt-0.5'
              }`}
            >
              {renderInlineMarkdown(headingMatch[2])}
            </div>
          )
        }
        const bulletMatch = line.match(/^\s*[-*]\s+(.+)$/)
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1.5">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#b0b0b0]" />
              <span className="flex-1 break-words text-[#dedede] leading-relaxed">
                {renderInlineMarkdown(bulletMatch[1])}
              </span>
            </div>
          )
        }
        const numMatch = line.match(/^\s*(\d+\.)\s+(.+)$/)
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1.5">
              <span className="shrink-0 font-mono text-[11.5px] text-[#9e9e9e]">
                {numMatch[1]}
              </span>
              <span className="flex-1 break-words text-[#dedede] leading-relaxed">
                {renderInlineMarkdown(numMatch[2])}
              </span>
            </div>
          )
        }
        if (line.startsWith('> ')) {
          return (
            <div
              key={idx}
              className="border-l-2 border-[#404040] pl-2.5 italic text-[#a8a8a8]"
            >
              {renderInlineMarkdown(line.slice(2))}
            </div>
          )
        }
        return (
          <p key={idx} className="break-words text-[#dedede] leading-relaxed">
            {renderInlineMarkdown(line)}
          </p>
        )
      })}
    </div>
  )
}

function CodeBlock({ code, lang }: { code: string; lang: string }) {
  const [copied, setCopied] = useState(false)
  const [applied, setApplied] = useState(false)
  const hasEditor = editorController.hasActiveEditor()

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1400)
    } catch {
      // Ignore clipboard failures
    }
  }

  const handleInsert = () => {
    const editor = editorController.getEditor()
    if (!editor) return
    const selection = editor.getSelection?.()
    if (!selection) return
    editor.focus?.()
    editor.pushUndoStop?.()
    editor.executeEdits?.('ai-insert', [{ range: selection, text: code, forceMoveMarkers: true }])
    editor.pushUndoStop?.()
    setApplied(true)
    setTimeout(() => setApplied(false), 1400)
  }

  return (
    <div className="my-2 overflow-hidden rounded-xl border border-[#2f2f2f] bg-[#161616]">
      <div className="flex items-center justify-between border-b border-[#2b2b2b] bg-[#202020] px-3 py-1.5 text-[10.5px] text-[#9e9e9e]">
        <span className="font-mono uppercase tracking-wider">{lang || 'code'}</span>
        <div className="flex items-center gap-1.5">
          {hasEditor && (
            <button
              type="button"
              onClick={handleInsert}
              title="Apply to active editor"
              className="flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-[#2f2f2f] hover:text-[#e8e8e8] transition-colors"
            >
              {applied ? (
                <Check className="h-3 w-3 text-[#3fd4a5]" />
              ) : (
                <Code2 className="h-3 w-3" />
              )}
              <span>{applied ? 'Applied' : 'Apply'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopy()}
            title="Copy code"
            className="flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-[#2f2f2f] hover:text-[#e8e8e8] transition-colors"
          >
            {copied ? <Check className="h-3 w-3 text-[#3fd4a5]" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-3 text-[11.5px] font-mono leading-relaxed text-[#e6e6e6]">
        <code>{code}</code>
      </pre>
    </div>
  )
}

function getActivityIcon(phase: Exclude<AiActivityPhase, 'idle'>) {
  switch (phase) {
    case 'reading':
      return FileText
    case 'thinking':
    case 'reasoning':
      return Brain
    case 'writing_files':
      return FilePlus2
    case 'refreshing':
      return RefreshCw
    case 'running_command':
      return Terminal
    default:
      return Sparkles
  }
}

function AIWorkingIndicator({ hasFileContext }: { hasFileContext: boolean }) {
  const activePhase = useAIStore(s => s.activePhase)
  const activeDetail = useAIStore(s => s.activeDetail)
  const activityItems = useAIStore(s => s.activityItems)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [thinkingCycleIdx, setThinkingCycleIdx] = useState(0)

  const thinkingLabels = useMemo(
    () =>
      hasFileContext
        ? [
            { label: 'Thinking...', icon: Brain },
            { label: 'Reasoning...', icon: Brain },
            { label: 'Planning files & edits...', icon: Sparkles },
            { label: 'Writing code...', icon: PenLine },
          ]
        : [
            { label: 'Thinking...', icon: Brain },
            { label: 'Reasoning...', icon: Brain },
            { label: 'Working on response...', icon: Sparkles },
            { label: 'Writing...', icon: PenLine },
          ],
    [hasFileContext]
  )

  useEffect(() => {
    const start = Date.now()
    const timer = setInterval(() => {
      setElapsedMs(Date.now() - start)
    }, 100)
    const phaseTimer = setInterval(() => {
      setThinkingCycleIdx(prev => (prev + 1) % thinkingLabels.length)
    }, 2000)
    return () => {
      clearInterval(timer)
      clearInterval(phaseTimer)
    }
  }, [thinkingLabels.length])

  let label: string
  let PhaseIcon: React.ComponentType<{ className?: string }>
  let spinIcon = false

  if (activePhase === 'writing_files') {
    label = activeDetail || 'Writing files...'
    PhaseIcon = FilePlus2
  } else if (activePhase === 'refreshing') {
    label = activeDetail || 'Updating Explorer...'
    PhaseIcon = RefreshCw
    spinIcon = true
  } else if (activePhase === 'running_command') {
    label = activeDetail ? `Running: ${activeDetail}` : 'Running command...'
    PhaseIcon = Terminal
  } else if (activePhase === 'reading') {
    label = activeDetail || 'Reading file context...'
    PhaseIcon = FileText
  } else {
    const current = thinkingLabels[thinkingCycleIdx] ?? thinkingLabels[0]
    label = current.label
    PhaseIcon = current.icon
  }

  return (
    <div
      data-testid="ai-working-indicator"
      role="status"
      aria-live="polite"
      className="rounded-xl border border-[#2f2f2f] bg-[#1a1a1a] px-3 py-2 space-y-2"
    >
      <div className="flex items-center gap-2 text-[12px] text-[#b0b0b0]">
        <PhaseIcon
          className={`h-3.5 w-3.5 shrink-0 text-[#a8c7fa] ${
            spinIcon ? 'animate-spin' : 'animate-pulse'
          }`}
        />
        <span className="rustor-ai-shimmer font-medium truncate">{label}</span>
        <span className="flex items-center gap-1 shrink-0" aria-hidden="true">
          <span className="rustor-ai-dot" />
          <span className="rustor-ai-dot" />
          <span className="rustor-ai-dot" />
        </span>
        <span className="ml-auto shrink-0 text-[11px] font-mono text-[#767676]">
          {(elapsedMs / 1000).toFixed(1)}s
        </span>
      </div>

      {activityItems.length > 0 && (
        <div className="space-y-1 border-t border-[#2a2a2a] pt-1.5">
          {activityItems.map(item => {
            const StepIcon = getActivityIcon(item.phase)
            return (
              <div
                key={item.id}
                className="flex items-center gap-2 text-[11px] text-[#9e9e9e]"
              >
                {item.status === 'done' ? (
                  <Check className="h-3 w-3 shrink-0 text-[#3fd4a5]" />
                ) : item.status === 'error' ? (
                  <X className="h-3 w-3 shrink-0 text-[#ff8787]" />
                ) : (
                  <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[#a8c7fa]" />
                )}
                <StepIcon className="h-3 w-3 shrink-0 opacity-60" />
                <span
                  className={`truncate ${
                    item.status === 'active'
                      ? 'text-[#e0e0e0]'
                      : item.status === 'error'
                        ? 'text-[#ff8787]'
                        : 'text-[#8f8f8f]'
                  }`}
                >
                  {item.label}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function ThoughtToggle({
  reasoning,
  durationMs,
  activityItems,
  fileCount,
}: {
  reasoning?: string
  durationMs?: number
  activityItems?: AiActivityItem[]
  fileCount?: number
}) {
  const [expanded, setExpanded] = useState(false)
  const hasDetails = Boolean(reasoning || (activityItems && activityItems.length > 0))
  const timePart =
    durationMs !== undefined
      ? `Thought for ${Math.max(1, Math.round(durationMs / 1000))}s`
      : 'Reasoning'
  const filePart =
    fileCount && fileCount > 0
      ? ` · ${fileCount} ${fileCount === 1 ? 'file' : 'files'} written`
      : ''
  const label = `${timePart}${filePart}`

  return (
    <div className="mb-2 w-full">
      <button
        type="button"
        onClick={() => hasDetails && setExpanded(prev => !prev)}
        aria-expanded={hasDetails ? expanded : undefined}
        className="flex items-center gap-1.5 text-[12px] text-[#8f8f8f] hover:text-[#c8c8c8] transition-colors"
      >
        <Brain className="h-3 w-3 shrink-0 opacity-75" />
        <span>{label}</span>
        {hasDetails && (
          <ChevronRight
            className={`h-3 w-3 shrink-0 transition-transform duration-150 ${
              expanded ? 'rotate-90' : ''
            }`}
          />
        )}
      </button>
      {hasDetails && expanded && (
        <div className="mt-1.5 space-y-2 rounded-lg border border-[#2f2f2f] bg-[#181818] px-3 py-2 text-[11.5px]">
          {activityItems && activityItems.length > 0 && (
            <div className="space-y-1">
              {activityItems.map(item => (
                <div key={item.id} className="flex items-center gap-2 text-[11px]">
                  {item.status === 'done' ? (
                    <Check className="h-3 w-3 shrink-0 text-[#3fd4a5]" />
                  ) : item.status === 'error' ? (
                    <X className="h-3 w-3 shrink-0 text-[#ff8787]" />
                  ) : (
                    <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[#a8c7fa]" />
                  )}
                  <span
                    className={`truncate ${
                      item.status === 'error' ? 'text-[#ff8787]' : 'text-[#b5b5b5]'
                    }`}
                  >
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          )}
          {reasoning && (
            <div
              className={`italic text-[#9e9e9e] whitespace-pre-wrap break-words leading-relaxed max-h-48 overflow-y-auto ${
                activityItems && activityItems.length > 0
                  ? 'border-t border-[#2a2a2a] pt-2'
                  : ''
              }`}
            >
              {reasoning}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function FileActionCard({
  messageId,
  actionKey,
  filePath,
  lang,
  content,
  actionState,
}: {
  messageId: string
  actionKey: string
  filePath: string
  lang: string
  content: string
  actionState?: AiFileActionState
}) {
  const rootPath = useWorkspaceStore(s => s.rootPath)
  const writeFile = useWorkspaceStore(s => s.writeFile)
  const refreshFileTree = useWorkspaceStore(s => s.refreshFileTree)
  const openFile = useWorkspaceStore(s => s.openFile)
  const updateFileContent = useWorkspaceStore(s => s.updateFileContent)
  const markFileDirty = useWorkspaceStore(s => s.markFileDirty)
  const recordFileAction = useAIStore(s => s.recordFileAction)

  const [expanded, setExpanded] = useState(actionState?.status === 'error')
  const [busy, setBusy] = useState(false)

  const resolved = resolveWorkspacePath(rootPath, filePath)
  const isApplied = actionState?.status === 'applied'
  const isWritingFile = actionState?.status === 'writing'

  const handleWrite = async () => {
    if (!resolved) {
      recordFileAction(messageId, actionKey, {
        path: filePath,
        relativePath: filePath,
        status: 'error',
        error: rootPath
          ? 'Refused to write outside the open workspace folder.'
          : 'Open a folder in the Explorer to create files automatically.',
        timestamp: Date.now(),
      })
      return
    }
    setBusy(true)
    try {
      await writeFile(resolved.absolutePath, content)
      const existing = useWorkspaceStore
        .getState()
        .openFiles.find(f => f.path.toLowerCase() === resolved.absolutePath.toLowerCase())
      if (existing) {
        updateFileContent(existing.path, content)
        markFileDirty(existing.path, false)
      }
      await refreshFileTree()
      recordFileAction(messageId, actionKey, {
        path: resolved.absolutePath,
        relativePath: resolved.relativePath,
        status: 'applied',
        timestamp: Date.now(),
      })
      setExpanded(false)
    } catch (err) {
      recordFileAction(messageId, actionKey, {
        path: resolved.absolutePath,
        relativePath: resolved.relativePath,
        status: 'error',
        error: String(err),
        timestamp: Date.now(),
      })
    } finally {
      setBusy(false)
    }
  }

  const handleOpen = async () => {
    const target = actionState?.path || resolved?.absolutePath
    if (!target) return
    await openFile(target)
  }

  return (
    <div
      data-testid="ai-file-action-card"
      className={`my-2 overflow-hidden rounded-xl border transition-colors ${
        isWritingFile
          ? 'border-[#2e7cf6]/55 bg-[#161c26]'
          : 'border-[#2f2f2f] bg-[#181818]'
      }`}
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2 text-[11.5px]">
        <button
          type="button"
          onClick={() => setExpanded(prev => !prev)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left hover:text-white transition-colors"
        >
          {isWritingFile ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#7dd3fc]" />
          ) : isApplied ? (
            <Check className="h-3.5 w-3.5 shrink-0 text-[#3fd4a5]" />
          ) : (
            <FilePlus2 className="h-3.5 w-3.5 shrink-0 text-[#a8c7fa]" />
          )}
          <span className="truncate font-mono text-[11.5px] text-[#e6e6e6]">
            {actionState?.relativePath || filePath}
          </span>
          <span
            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
              isWritingFile
                ? 'bg-[#2e7cf6]/20 text-[#7dd3fc]'
                : isApplied
                  ? 'bg-[#3fd4a5]/15 text-[#3fd4a5]'
                  : actionState?.status === 'error'
                    ? 'bg-[#ff6b6b]/15 text-[#ff8787]'
                    : 'bg-[#2e2e2e] text-[#b0b0b0]'
            }`}
          >
            {isWritingFile
              ? 'Writing...'
              : isApplied
                ? 'In Explorer'
                : actionState?.status === 'error'
                  ? 'Not written'
                  : 'Ready'}
          </span>
          <ChevronRight
            className={`h-3 w-3 shrink-0 text-[#7f7f7f] transition-transform ${
              expanded ? 'rotate-90' : ''
            }`}
          />
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {isWritingFile ? (
            <span className="px-2 py-0.5 text-[10.5px] text-[#7dd3fc]">Creating...</span>
          ) : isApplied ? (
            <button
              type="button"
              onClick={() => void handleOpen()}
              className="rounded-md bg-[#2a2a2a] px-2 py-0.5 text-[10.5px] font-medium text-[#e0e0e0] hover:bg-[#383838] transition-colors"
            >
              Open
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleWrite()}
              className="flex items-center gap-1 rounded-md bg-[#2e7cf6] px-2 py-0.5 text-[10.5px] font-medium text-white hover:bg-[#3d88ff] disabled:opacity-50 transition-colors"
            >
              {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
              <span>Create File</span>
            </button>
          )}
        </div>
      </div>

      {actionState?.status === 'error' && actionState.error && (
        <div className="border-t border-[#2b2b2b] bg-[#ff6b6b]/10 px-3 py-1.5 text-[11px] text-[#ff8787]">
          {actionState.error}
        </div>
      )}

      {expanded && (
        <div className="border-t border-[#2b2b2b]">
          <CodeBlock code={content} lang={lang} />
        </div>
      )}
    </div>
  )
}

function CommandApprovalCard({
  messageId,
  actionKey,
  command,
  actionState,
  onSendOutput,
}: {
  messageId: string
  actionKey: string
  command: string
  actionState?: AiCommandActionState
  onSendOutput: (outputText: string) => void
}) {
  const rootPath = useWorkspaceStore(s => s.rootPath)
  const runApprovedCommand = useAIStore(s => s.runApprovedCommand)
  const rejectCommand = useAIStore(s => s.rejectCommand)
  const [copied, setCopied] = useState(false)

  const status = actionState?.status ?? 'pending'
  const isRunning = status === 'running'
  const isDone = status === 'completed'
  const isRejected = status === 'rejected'
  const isError = status === 'error'
  const exitOk = isDone && actionState?.exitCode === 0 && !actionState?.timedOut

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(command)
      setCopied(true)
      setTimeout(() => setCopied(false), 1400)
    } catch {
      // Ignore clipboard failures
    }
  }

  const handleAllowRun = async () => {
    await runApprovedCommand(messageId, actionKey, command, rootPath)
  }

  const handleRunInTerminal = () => {
    terminalController.runText(command)
  }

  const combinedOutput = [
    actionState?.stdout?.trim() || '',
    actionState?.stderr?.trim() || '',
  ]
    .filter(Boolean)
    .join('\n')

  return (
    <div
      data-testid="ai-command-card"
      className="my-2 overflow-hidden rounded-xl border border-[#353535] bg-[#181818]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#2b2b2b] bg-[#212121] px-3 py-1.5 text-[11px]">
        <div className="flex items-center gap-1.5 text-[#d4d4d4] min-w-0">
          <Terminal className="h-3.5 w-3.5 shrink-0 text-[#e0b868]" />
          <span className="font-medium truncate">
            {isRunning
              ? 'Running command...'
              : isDone
                ? `Command finished (exit ${actionState?.exitCode ?? '?'})`
                : isRejected
                  ? 'Command rejected'
                  : isError
                    ? 'Command failed'
                    : 'Run command?'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => void handleCopy()}
          title="Copy command"
          className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[#9e9e9e] hover:bg-[#2f2f2f] hover:text-white transition-colors"
        >
          {copied ? <Check className="h-3 w-3 text-[#3fd4a5]" /> : <Copy className="h-3 w-3" />}
        </button>
      </div>

      <div className="px-3 py-2">
        <pre className="overflow-x-auto rounded-lg bg-[#121212] px-2.5 py-1.5 font-mono text-[11.5px] text-[#f0f0f0]">
          <code>{command}</code>
        </pre>
        {rootPath && (
          <div className="mt-1 text-[10px] font-mono text-[#7c7c7c] truncate">
            cwd: {rootPath}
          </div>
        )}
      </div>

      {status === 'pending' && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#2b2b2b] bg-[#1e1e1e] px-3 py-2">
          <button
            type="button"
            onClick={() => void handleAllowRun()}
            className="flex items-center gap-1 rounded-lg bg-[#2e7cf6] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#3d88ff] transition-colors"
          >
            <Play className="h-3 w-3 fill-current" />
            <span>Allow &amp; Run</span>
          </button>
          <button
            type="button"
            onClick={handleRunInTerminal}
            className="flex items-center gap-1 rounded-lg border border-[#3a3a3a] bg-[#292929] px-2.5 py-1 text-[11px] text-[#d4d4d4] hover:bg-[#343434] transition-colors"
          >
            <Terminal className="h-3 w-3" />
            <span>Run in Terminal</span>
          </button>
          <button
            type="button"
            onClick={() => rejectCommand(messageId, actionKey, command)}
            className="ml-auto rounded-lg px-2.5 py-1 text-[11px] text-[#a0a0a0] hover:bg-[#2d2d2d] hover:text-[#ff8787] transition-colors"
          >
            Reject
          </button>
        </div>
      )}

      {isRunning && (
        <div className="flex items-center gap-2 border-t border-[#2b2b2b] px-3 py-2 text-[11px] text-[#b0b0b0]">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2e7cf6]" />
          <span>Executing command...</span>
        </div>
      )}

      {isRejected && (
        <div className="flex items-center justify-between border-t border-[#2b2b2b] px-3 py-1.5 text-[11px] text-[#8f8f8f]">
          <span>Skipped — command was not executed.</span>
          <button
            type="button"
            onClick={() => void handleAllowRun()}
            className="text-[#a8c7fa] hover:underline"
          >
            Run anyway
          </button>
        </div>
      )}

      {isError && actionState?.error && (
        <div className="border-t border-[#2b2b2b] bg-[#ff6b6b]/10 px-3 py-2 text-[11px] text-[#ff8787] whitespace-pre-wrap">
          {actionState.error}
        </div>
      )}

      {isDone && (
        <div className="border-t border-[#2b2b2b] px-3 py-2 space-y-2">
          {combinedOutput ? (
            <pre
              className={`max-h-48 overflow-auto rounded-lg border p-2 font-mono text-[10.5px] leading-relaxed whitespace-pre-wrap ${
                exitOk
                  ? 'border-[#2f3d36] bg-[#121714] text-[#d6f0e2]'
                  : 'border-[#4a2d2d] bg-[#1b1313] text-[#ffb3b3]'
              }`}
            >
              {combinedOutput}
            </pre>
          ) : (
            <div className="text-[11px] text-[#8f8f8f]">
              {exitOk ? 'Completed with no output.' : 'Exited with no output.'}
            </div>
          )}
          <div className="flex items-center justify-between">
            <span
              className={`text-[10.5px] font-medium ${
                exitOk ? 'text-[#3fd4a5]' : 'text-[#ff8787]'
              }`}
            >
              {actionState?.timedOut
                ? 'Timed out after 60s'
                : exitOk
                  ? 'Success'
                  : `Exit code ${actionState?.exitCode ?? 'unknown'}`}
            </span>
            <button
              type="button"
              onClick={() =>
                onSendOutput(
                  combinedOutput
                    ? `Command executed: ${command} (exit code ${actionState?.exitCode ?? 'unknown'})\nOutput:\n${combinedOutput.slice(0, 8000)}`
                    : `Command executed: ${command} (exit code ${actionState?.exitCode ?? 'unknown'}, no output)`
                )
              }
              className="flex items-center gap-1 rounded-md bg-[#2a2a2a] px-2 py-0.5 text-[10.5px] text-[#d8d8d8] hover:bg-[#383838] transition-colors"
            >
              <Send className="h-2.5 w-2.5" />
              <span>Send Output to AI</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function AssistantMessageBody({
  message,
  animate,
  onSendCommandOutput,
  onProgress,
}: {
  message: AiChatMessage
  animate: boolean
  onSendCommandOutput: (outputText: string) => void
  onProgress?: () => void
}) {
  const content = message.content
  const [visibleLen, setVisibleLen] = useState(animate ? 0 : content.length)

  useEffect(() => {
    if (!animate) {
      setVisibleLen(content.length)
      return
    }
    setVisibleLen(0)
    const step = Math.max(5, Math.ceil(content.length / 70))
    const interval = setInterval(() => {
      setVisibleLen(prev => {
        const next = prev + step
        onProgress?.()
        if (next >= content.length) {
          clearInterval(interval)
          return content.length
        }
        return next
      })
    }, 16)
    return () => clearInterval(interval)
  }, [content, animate])

  const isWriting = visibleLen < content.length
  const displayed = isWriting ? content.slice(0, visibleLen) : content
  const parts = useMemo(() => parseAiContentParts(displayed), [displayed])

  return (
    <div
      onClick={() => {
        if (isWriting) setVisibleLen(content.length)
      }}
      title={isWriting ? 'Click to show full response' : undefined}
      className="space-y-1.5 text-[12.5px]"
    >
      {parts.map((part, idx) => {
        if (part.type === 'file') {
          const actionKey = makeActionKey('file', idx, part.path)
          return (
            <FileActionCard
              key={actionKey}
              messageId={message.id}
              actionKey={actionKey}
              filePath={part.path}
              lang={part.lang}
              content={part.content}
              actionState={message.fileActions?.[actionKey]}
            />
          )
        }
        if (part.type === 'command') {
          const actionKey = makeActionKey('cmd', idx, part.command)
          return (
            <CommandApprovalCard
              key={actionKey}
              messageId={message.id}
              actionKey={actionKey}
              command={part.command}
              actionState={message.commandActions?.[actionKey]}
              onSendOutput={onSendCommandOutput}
            />
          )
        }
        if (part.type === 'code') {
          return <CodeBlock key={idx} code={part.content} lang={part.lang || 'text'} />
        }
        return <MarkdownTextBlock key={idx} text={part.content} />
      })}
      {isWriting && <span className="rustor-ai-caret" aria-hidden="true" />}
    </div>
  )
}

export function AIChatPanel({ className = '' }: { className?: string }) {
  const { setAIChatOpen } = useUIStore()
  const { openFiles, activeFilePath, rootPath, fileTree, readFile, openFolder } = useWorkspaceStore()
  const {
    provider,
    rememberKey,
    mode,
    apiKeysByProvider,
    baseUrlsByProvider,
    modelsByProvider,
    selectedModelByProvider,
    sessions,
    activeSessionId,
    isFetchingModels,
    modelsError,
    isSending,
    chatError,
    messages,
    includeActiveFileContext,
    eccCatalog,
    eccLoaded,
    activeAgentId,
    activeSkillIds,
    activeRuleIds,
    autoMatchSkills,
    keychainHydrated,
    setProvider,
    hydrateApiKeys,
    loadEccCatalog,
    setActiveAgent,
    toggleSkill,
    toggleRule,
    setAutoMatchSkills,
    setRememberKey,
    setMode,
    setApiKey,
    clearApiKey,
    setBaseUrl,
    setSelectedModel,
    setIncludeActiveFileContext,
    fetchModels,
    sendMessage,
    regenerateLast,
    editAndResend,
    stopGeneration,
    newChatSession,
    switchSession,
    deleteSession,
    clearChat,
  } = useAIStore()

  const providerMeta = useMemo(() => getProviderMeta(provider), [provider])
  const apiKey = apiKeysByProvider[provider] ?? ''
  const baseUrl = baseUrlsByProvider[provider] ?? providerMeta.defaultBaseUrl
  const models = modelsByProvider[provider] ?? []
  const selectedModel = selectedModelByProvider[provider] ?? ''

  const [showKeyConfig, setShowKeyConfig] = useState(models.length === 0)
  const [showHistory, setShowHistory] = useState(false)
  const [showOverflowMenu, setShowOverflowMenu] = useState(false)
  const [showModelPicker, setShowModelPicker] = useState(false)
  const [showModePicker, setShowModePicker] = useState(false)
  const [showAddContext, setShowAddContext] = useState(false)
  const [showEccPicker, setShowEccPicker] = useState(false)
  const [eccTab, setEccTab] = useState<'skills' | 'agents' | 'rules'>('skills')
  const [eccSearch, setEccSearch] = useState('')
  const [attachedContexts, setAttachedContexts] = useState<AttachedContextItem[]>([])
  const [attachedImages, setAttachedImages] = useState<AiImageAttachment[]>([])
  const [contextNotice, setContextNotice] = useState<string | null>(null)
  const [modelSearch, setModelSearch] = useState('')
  const [modelFilter, setModelFilter] = useState<'all' | 'vision' | 'edit'>('all')
  const [revealKey, setRevealKey] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [slashIndex, setSlashIndex] = useState(0)
  const [mentionIndex, setMentionIndex] = useState(0)
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null)
  const [editingText, setEditingText] = useState('')
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<Record<string, 'up' | 'down'>>({})
  const [animateMsgId, setAnimateMsgId] = useState<string | null>(null)

  const prevMsgCountRef = useRef(messages.length)
  const messagesScrollRef = useRef<HTMLDivElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const stickToBottomRef = useRef(true)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const modelPickerRef = useRef<HTMLDivElement>(null)
  const modePickerRef = useRef<HTMLDivElement>(null)
  const addContextRef = useRef<HTMLDivElement>(null)
  const eccPickerRef = useRef<HTMLDivElement>(null)
  const historyRef = useRef<HTMLDivElement>(null)
  const overflowRef = useRef<HTMLDivElement>(null)

  const activeFile = useMemo(
    () => openFiles.find(f => f.path === activeFilePath) ?? null,
    [openFiles, activeFilePath]
  )

  const buildFileContext = (): ActiveFileContext | null => {
    if (!activeFile || activeFile.isBinary) return null
    const selection = editorController.getEditor?.()?.getSelection?.()
    const model = editorController.getEditor?.()?.getModel?.()
    const selectedText =
      selection && !selection.isEmpty() && model?.getValueInRange
        ? model.getValueInRange(selection)
        : ''
    return {
      name: activeFile.name,
      path: activeFile.path,
      languageId: activeFile.languageId,
      content: activeFile.content,
      ...(selectedText.trim() ? { selection: selectedText } : {}),
    }
  }

  const scrollToBottom = (behavior: ScrollBehavior = 'auto') => {
    const el = messagesScrollRef.current
    if (el) {
      if (behavior === 'smooth') {
        el.scrollTo?.({ top: el.scrollHeight, behavior: 'smooth' })
      } else {
        el.scrollTop = el.scrollHeight
      }
    } else {
      messagesEndRef.current?.scrollIntoView?.({ behavior })
    }
  }

  const lastMsgContentLen = messages[messages.length - 1]?.content.length ?? 0
  useEffect(() => {
    if (messages.length > prevMsgCountRef.current) {
      const latest = messages[messages.length - 1]
      const hasActions = Boolean(
        (latest?.fileActions && Object.keys(latest.fileActions).length > 0) ||
          (latest?.commandActions && Object.keys(latest.commandActions).length > 0)
      )
      if (latest?.role === 'assistant' && !latest.isLive && !hasActions) {
        setAnimateMsgId(latest.id)
      } else {
        setAnimateMsgId(null)
      }
      stickToBottomRef.current = true
    }
    prevMsgCountRef.current = messages.length
    if (stickToBottomRef.current) {
      scrollToBottom('smooth')
    }
  }, [messages.length, lastMsgContentLen, isSending])

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (modelPickerRef.current && !modelPickerRef.current.contains(target)) {
        setShowModelPicker(false)
      }
      if (modePickerRef.current && !modePickerRef.current.contains(target)) {
        setShowModePicker(false)
      }
      if (addContextRef.current && !addContextRef.current.contains(target)) {
        setShowAddContext(false)
      }
      if (eccPickerRef.current && !eccPickerRef.current.contains(target)) {
        setShowEccPicker(false)
      }
      if (historyRef.current && !historyRef.current.contains(target)) {
        setShowHistory(false)
      }
      if (overflowRef.current && !overflowRef.current.contains(target)) {
        setShowOverflowMenu(false)
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [])

  useEffect(() => {
    if (!keychainHydrated) {
      void hydrateApiKeys()
    }
  }, [keychainHydrated, hydrateApiKeys])

  useEffect(() => {
    if (!eccLoaded) {
      void loadEccCatalog(rootPath)
    }
  }, [eccLoaded, loadEccCatalog, rootPath])

  const filteredEccItems = useMemo(() => {
    const list =
      eccTab === 'skills'
        ? eccCatalog.skills
        : eccTab === 'agents'
          ? eccCatalog.agents
          : eccCatalog.rules
    const q = eccSearch.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      item =>
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.category && item.category.toLowerCase().includes(q))
    )
  }, [eccCatalog, eccTab, eccSearch])

  const activeEccCount =
    (activeAgentId ? 1 : 0) + activeSkillIds.length + activeRuleIds.length

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase()
    return models.filter(m => {
      if (q && !m.id.toLowerCase().includes(q) && !m.name.toLowerCase().includes(q)) {
        return false
      }
      if (modelFilter === 'vision') return getModelCapabilities(m.id, m.name).vision
      if (modelFilter === 'edit') return getModelCapabilities(m.id, m.name).edit
      return true
    })
  }, [models, modelSearch, modelFilter])

  const selectedModelCaps = useMemo(
    () => (selectedModel ? getModelCapabilities(selectedModel) : null),
    [selectedModel]
  )

  const slashQuery = prompt.startsWith('/') && !prompt.includes(' ') ? prompt.toLowerCase() : null
  const matchingSlashCommands = useMemo(() => {
    if (slashQuery === null) return []
    return SLASH_COMMANDS.filter(
      cmd =>
        cmd.command.startsWith(slashQuery) ||
        cmd.label.toLowerCase().includes(slashQuery.slice(1))
    )
  }, [slashQuery])

  const executeSlashCommand = (cmd: SlashCommand) => {
    if (cmd.kind === 'action') {
      setPrompt('')
      if (cmd.action === 'clear') clearChat()
      if (cmd.action === 'new') newChatSession()
      if (cmd.action === 'models') setShowKeyConfig(true)
      return
    }
    if (cmd.command === '/terminal') {
      setPrompt(cmd.prompt || '')
      textareaRef.current?.focus()
      return
    }
    setPrompt('')
    if (cmd.prompt) {
      void sendMessage(cmd.prompt, buildFileContext(), rootPath)
    }
  }

  const handleFetchModels = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const ok = await fetchModels()
    if (ok) {
      setShowKeyConfig(false)
    }
  }

  const showTempNotice = (msg: string) => {
    setContextNotice(msg)
    setTimeout(() => {
      setContextNotice(prev => (prev === msg ? null : prev))
    }, 3000)
  }

  const handleAttachFiles = async () => {
    setShowAddContext(false)
    try {
      const selected = await openDialog({
        multiple: true,
        directory: false,
        title: 'Attach files to AI chat',
      })
      if (!selected) return
      const paths = Array.isArray(selected) ? selected : [selected]
      const added: AttachedContextItem[] = []
      for (const p of paths) {
        const name = p.split(/[/\\]/).pop() || p
        let content: string | undefined
        try {
          content = await readFile(p)
        } catch {
          content = undefined
        }
        added.push({ path: p, name, kind: 'file', content })
      }
      setAttachedContexts(prev => {
        const existing = new Set(prev.map(item => item.path))
        return [...prev, ...added.filter(item => !existing.has(item.path))]
      })
    } catch (err) {
      showTempNotice(`Could not pick files: ${String(err)}`)
    }
  }

  const handleAttachFolder = async () => {
    setShowAddContext(false)
    try {
      const selected = await openDialog({
        multiple: false,
        directory: true,
        title: 'Attach folder to AI chat',
      })
      if (!selected || Array.isArray(selected)) return
      const name = selected.split(/[/\\]/).filter(Boolean).pop() || selected
      setAttachedContexts(prev =>
        prev.some(item => item.path === selected)
          ? prev
          : [...prev, { path: selected, name, kind: 'folder' }]
      )
      if (!rootPath) {
        await openFolder(selected)
      }
    } catch (err) {
      showTempNotice(`Could not pick folder: ${String(err)}`)
    }
  }

  const handleSend = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? prompt).trim()
    const imgs = overridePrompt ? undefined : attachedImages
    if ((!text && (!imgs || imgs.length === 0)) || isSending) return

    if (text.startsWith('/') && !text.includes(' ')) {
      const exact = SLASH_COMMANDS.find(c => c.command === text.toLowerCase())
      if (exact) {
        executeSlashCommand(exact)
        return
      }
    }

    const attachments = overridePrompt ? undefined : attachedContexts
    if (!overridePrompt) {
      setPrompt('')
      setAttachedContexts([])
      setAttachedImages([])
    }
    await sendMessage(text, buildFileContext(), rootPath, attachments, imgs)
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items
    if (!items) return
    const imageFiles: File[] = []
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile()
        if (f) imageFiles.push(f)
      }
    }
    if (imageFiles.length === 0) return
    e.preventDefault()
    for (const file of imageFiles) {
      const reader = new FileReader()
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : ''
        const commaIdx = result.indexOf(',')
        if (commaIdx === -1) return
        const base64 = result.slice(commaIdx + 1)
        const mimeType = file.type || 'image/png'
        setAttachedImages(prev => [
          ...prev,
          { mimeType, base64, name: file.name || `pasted-${prev.length + 1}.png` },
        ])
      }
      reader.readAsDataURL(file)
    }
  }

  const mentionMatch = useMemo(() => {
    const m = prompt.match(/(?:^|\s)@([^\s]*)$/)
    return m ? m[1].toLowerCase() : null
  }, [prompt])

  const mentionCandidates = useMemo(() => {
    if (mentionMatch === null) return []
    const results: Array<{ path: string; name: string; isOpen?: boolean }> = []
    const seen = new Set<string>()
    for (const f of openFiles) {
      if (f.isBinary || f.isUntitled) continue
      if (!seen.has(f.path)) {
        seen.add(f.path)
        results.push({ path: f.path, name: f.name, isOpen: true })
      }
    }
    const walk = (nodes: FileNode[]) => {
      for (const n of nodes) {
        if (n.isDirectory && n.children) {
          walk(n.children)
        } else if (!n.isDirectory && !seen.has(n.path)) {
          seen.add(n.path)
          results.push({ path: n.path, name: n.name })
        }
        if (results.length >= 200) return
      }
    }
    walk(fileTree)
    return results
      .filter(
        r =>
          !mentionMatch ||
          r.name.toLowerCase().includes(mentionMatch) ||
          r.path.toLowerCase().includes(mentionMatch)
      )
      .slice(0, 12)
  }, [mentionMatch, openFiles, fileTree])

  const selectMention = async (item: { path: string; name: string }) => {
    setPrompt(prev => prev.replace(/@[^\s]*$/, '').trimEnd())
    const open = openFiles.find(f => f.path === item.path)
    let content = open?.content
    if (content === undefined) {
      try {
        content = await readFile(item.path)
      } catch {
        content = undefined
      }
    }
    setAttachedContexts(prev =>
      prev.some(entry => entry.path === item.path)
        ? prev
        : [...prev, { path: item.path, name: item.name, kind: 'file', content }]
    )
    textareaRef.current?.focus()
  }

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionCandidates.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setMentionIndex(prev => (prev + 1) % mentionCandidates.length)
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setMentionIndex(
          prev => (prev - 1 + mentionCandidates.length) % mentionCandidates.length
        )
        return
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault()
        const target = mentionCandidates[mentionIndex] ?? mentionCandidates[0]
        if (target) void selectMention(target)
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        setPrompt(prev => prev.replace(/@[^\s]*$/, ''))
        return
      }
    }

    if (matchingSlashCommands.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSlashIndex(prev => (prev + 1) % matchingSlashCommands.length)
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSlashIndex(prev => (prev - 1 + matchingSlashCommands.length) % matchingSlashCommands.length)
        return
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault()
        const cmd = matchingSlashCommands[slashIndex] ?? matchingSlashCommands[0]
        if (cmd) executeSlashCommand(cmd)
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        setPrompt('')
        return
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void handleSend()
    }
  }

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard?.writeText(text)
      setCopiedMsgId(id)
      setTimeout(() => setCopiedMsgId(null), 1400)
    } catch {
      // Ignore
    }
  }

  const activeSession = sessions.find(s => s.id === activeSessionId)
  const shortModelName = selectedModel
    ? selectedModel.split('/').pop() || selectedModel
    : 'Select model'

  return (
    <aside
      data-testid="ai-chat-panel"
      aria-label="AI Chat Panel"
      className={`flex h-full w-full flex-col overflow-hidden border-l border-[#2d2d2d] bg-[#1e1e1e] text-[#e0e0e0] ${className}`}
    >
      {/* Top Toolbar — exact Antigravity layout */}
      <div className="relative flex h-10 shrink-0 items-center justify-between border-b border-[#2b2b2b] bg-[#1f1f1f] px-2.5">
        <div className="flex items-center gap-1 min-w-0">
          <div ref={historyRef} className="relative">
            <button
              type="button"
              onClick={() => setShowHistory(prev => !prev)}
              title="Chat History"
              aria-label="Chat History"
              className="rounded-md p-1.5 text-[#9e9e9e] transition-colors hover:bg-[#2c2c2c] hover:text-[#e6e6e6]"
            >
              <PanelLeft className="h-4 w-4" />
            </button>

            {showHistory && (
              <div
                role="dialog"
                aria-label="Chat History"
                className="absolute left-0 top-full z-50 mt-1 w-64 rounded-xl border border-[#353535] bg-[#242424] p-1.5 shadow-2xl"
              >
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#8e8e8e]">
                  Recent Chats ({sessions.length})
                </div>
                {sessions.length === 0 ? (
                  <div className="px-2 py-3 text-center text-[11px] text-[#8e8e8e]">
                    No saved conversations yet.
                  </div>
                ) : (
                  <div className="max-h-56 overflow-y-auto space-y-0.5">
                    {sessions.map(session => (
                      <div
                        key={session.id}
                        className={`group flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs cursor-pointer transition-colors ${
                          session.id === activeSessionId
                            ? 'bg-[#343434] text-[#f0f0f0]'
                            : 'text-[#b5b5b5] hover:bg-[#2e2e2e] hover:text-[#f0f0f0]'
                        }`}
                        onClick={() => {
                          switchSession(session.id)
                          setShowHistory(false)
                        }}
                      >
                        <Clock className="h-3 w-3 shrink-0 opacity-60" />
                        <span className="flex-1 truncate">{session.title}</span>
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation()
                            deleteSession(session.id)
                          }}
                          aria-label={`Delete ${session.title}`}
                          className="opacity-0 group-hover:opacity-100 p-0.5 hover:text-[#ff6b6b]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowKeyConfig(prev => !prev)}
            title="API Key & Provider Settings"
            aria-label="API Key Settings"
            className={`rounded-md p-1.5 transition-colors ${
              showKeyConfig
                ? 'bg-[#2f2f2f] text-[#f0f0f0]'
                : 'text-[#9e9e9e] hover:bg-[#2c2c2c] hover:text-[#e6e6e6]'
            }`}
          >
            <Search className="h-4 w-4" />
          </button>

          <div ref={eccPickerRef} className="relative">
            <button
              type="button"
              onClick={() => {
                if (!eccLoaded) void loadEccCatalog(rootPath)
                setShowEccPicker(prev => !prev)
              }}
              title="ECC Skills, Agents & Rules"
              aria-label="ECC Skills and Agents"
              className={`relative rounded-md p-1.5 transition-colors ${
                showEccPicker || activeEccCount > 0
                  ? 'bg-[#2f2f2f] text-[#a8c7fa]'
                  : 'text-[#9e9e9e] hover:bg-[#2c2c2c] hover:text-[#e6e6e6]'
              }`}
            >
              <Layers className="h-4 w-4" />
              {activeEccCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#2e7cf6] px-1 text-[9px] font-semibold text-white">
                  {activeEccCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {showEccPicker && (
                <motion.div
                  role="dialog"
                  aria-label="ECC Skills and Agents"
                  initial={{ opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.96 }}
                  transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                  className="fixed left-auto right-4 top-12 z-50 w-80 overflow-hidden rounded-xl border border-[#383838] bg-[#202020] shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-[#2e2e2e] px-3 py-2">
                    <span className="text-[12px] font-semibold text-[#ececec]">
                      ECC Skills &amp; Agents
                    </span>
                    <label className="flex items-center gap-1.5 text-[10.5px] text-[#9e9e9e] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoMatchSkills}
                        onChange={e => setAutoMatchSkills(e.target.checked)}
                        className="h-3 w-3 accent-[#2e7cf6]"
                      />
                      <span>Auto-match</span>
                    </label>
                  </div>

                  <div className="flex items-center gap-1 border-b border-[#2e2e2e] bg-[#1a1a1a] px-2 py-1.5 text-[10.5px]">
                    {(
                      [
                        { id: 'skills', label: `Skills (${eccCatalog.skills.length})` },
                        { id: 'agents', label: `Agents (${eccCatalog.agents.length})` },
                        { id: 'rules', label: `Rules (${eccCatalog.rules.length})` },
                      ] as const
                    ).map(tab => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setEccTab(tab.id)}
                        className={`rounded-md px-2 py-1 transition-colors ${
                          eccTab === tab.id
                            ? 'bg-[#343434] text-white font-medium'
                            : 'text-[#9e9e9e] hover:bg-[#2a2a2a] hover:text-[#e0e0e0]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 border-b border-[#2e2e2e] bg-[#181818] px-2.5 py-1.5">
                    <Search className="h-3.5 w-3.5 shrink-0 text-[#8a8a8a]" />
                    <input
                      type="text"
                      value={eccSearch}
                      onChange={e => setEccSearch(e.target.value)}
                      placeholder={`Search ${eccTab}...`}
                      aria-label="Search ECC items"
                      className="flex-1 bg-transparent text-xs text-[#e8e8e8] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void loadEccCatalog(rootPath)}
                      title="Reload ECC catalog"
                      className="rounded p-0.5 text-[#8a8a8a] hover:text-white"
                    >
                      <RefreshCw className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="max-h-64 overflow-y-auto p-1 space-y-0.5">
                    {filteredEccItems.length === 0 ? (
                      <div className="px-3 py-4 text-center text-[11px] text-[#8a8a8a]">
                        {eccCatalog.rootPath
                          ? `No matching ${eccTab}.`
                          : 'ECC folder not found in workspace.'}
                      </div>
                    ) : (
                      filteredEccItems.slice(0, 80).map(item => {
                        const isSelected =
                          item.kind === 'agent'
                            ? activeAgentId === item.id
                            : item.kind === 'skill'
                              ? activeSkillIds.includes(item.id)
                              : activeRuleIds.includes(item.id)
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              if (item.kind === 'agent') {
                                setActiveAgent(isSelected ? null : item.id)
                              } else if (item.kind === 'skill') {
                                toggleSkill(item.id)
                              } else {
                                toggleRule(item.id)
                              }
                            }}
                            className={`flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                              isSelected
                                ? 'bg-[#2a3952] text-white'
                                : 'text-[#d4d4d4] hover:bg-[#2c2c2c]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-mono text-[11px] font-medium">
                                {item.name}
                              </div>
                              {item.description && (
                                <div className="truncate text-[10px] text-[#8f8f8f]">
                                  {item.description}
                                </div>
                              )}
                            </div>
                            {isSelected && (
                              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3fd4a5]" />
                            )}
                          </button>
                        )
                      })
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <span className="ml-1.5 truncate text-[12.5px] font-medium text-[#c8c8c8]">
            {activeSession?.title || 'AI Chat'}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <div ref={overflowRef} className="relative">
            <button
              type="button"
              onClick={() => setShowOverflowMenu(prev => !prev)}
              title="More Actions"
              aria-label="More Actions"
              className="rounded-md p-1.5 text-[#9e9e9e] transition-colors hover:bg-[#2c2c2c] hover:text-[#e6e6e6]"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
            {showOverflowMenu && (
              <div className="absolute right-0 top-full z-50 mt-1 w-48 rounded-xl border border-[#353535] bg-[#242424] p-1 shadow-2xl text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setShowOverflowMenu(false)
                    setShowKeyConfig(true)
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[#d4d4d4] hover:bg-[#323232]"
                >
                  <KeyRound className="h-3.5 w-3.5 text-[#9e9e9e]" />
                  <span>API Key &amp; Models</span>
                </button>
                <button
                  type="button"
                  disabled={messages.length === 0}
                  onClick={() => {
                    setShowOverflowMenu(false)
                    clearChat()
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[#d4d4d4] hover:bg-[#323232] disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5 text-[#9e9e9e]" />
                  <span>Clear Chat</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              newChatSession()
              setShowHistory(false)
            }}
            title="New Chat"
            aria-label="New Chat"
            className="rounded-md p-1.5 text-[#9e9e9e] transition-colors hover:bg-[#2c2c2c] hover:text-[#e6e6e6]"
          >
            <Plus className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setAIChatOpen(false)}
            title="Close AI Chat (Ctrl+L)"
            aria-label="Close AI Chat"
            className="rounded-md p-1.5 text-[#9e9e9e] transition-colors hover:bg-[#2c2c2c] hover:text-[#e6e6e6]"
          >
            <PanelRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Collapsible Provider & API Key Setup Card */}
      {showKeyConfig && (
        <form
          onSubmit={e => void handleFetchModels(e)}
          className="shrink-0 space-y-2.5 border-b border-[#2b2b2b] bg-[#242424] p-3 text-xs"
        >
          <div className="space-y-1">
            <label
              htmlFor="ai-provider-select"
              className="block text-[11px] font-medium text-[#b8b8b8]"
            >
              Provider
            </label>
            <select
              id="ai-provider-select"
              value={provider}
              onChange={e => setProvider(e.target.value as AIProviderId)}
              className="w-full rounded-lg border border-[#383838] bg-[#1c1c1c] px-2.5 py-1.5 text-xs text-[#e8e8e8] outline-none focus:border-[#5a5a5a]"
            >
              {AI_PROVIDERS.map(p => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          {providerMeta.showBaseUrl && (
            <div className="space-y-1">
              <label
                htmlFor="ai-base-url"
                className="block text-[11px] font-medium text-[#b8b8b8]"
              >
                Base URL
              </label>
              <input
                id="ai-base-url"
                type="text"
                value={baseUrl}
                onChange={e => setBaseUrl(e.target.value)}
                placeholder="https://api.example.com/v1"
                className="w-full rounded-lg border border-[#383838] bg-[#1c1c1c] px-2.5 py-1.5 text-xs font-mono text-[#e8e8e8] outline-none focus:border-[#5a5a5a]"
              />
            </div>
          )}

          <div className="space-y-1">
            <label
              htmlFor="ai-api-key"
              className="block text-[11px] font-medium text-[#b8b8b8]"
            >
              API Key{' '}
              {!providerMeta.requiresApiKey && (
                <span className="text-[#858585]">(optional)</span>
              )}
            </label>
            <div className="relative flex items-center">
              <input
                id="ai-api-key"
                type={revealKey ? 'text' : 'password'}
                value={apiKey}
                onChange={e => setApiKey(e.target.value)}
                placeholder={providerMeta.keyPlaceholder}
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-lg border border-[#383838] bg-[#1c1c1c] py-1.5 pl-2.5 pr-8 text-xs font-mono text-[#e8e8e8] outline-none focus:border-[#5a5a5a]"
              />
              <button
                type="button"
                onClick={() => setRevealKey(prev => !prev)}
                aria-label={revealKey ? 'Hide API key' : 'Show API key'}
                className="absolute right-2 rounded p-0.5 text-[#8e8e8e] hover:text-[#e8e8e8]"
              >
                {revealKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label
              title="Encrypted using your OS Keychain / Windows DPAPI vault (never stored in plaintext localStorage)"
              className="flex items-center gap-1.5 text-[11px] text-[#9e9e9e] cursor-pointer"
            >
              <input
                type="checkbox"
                checked={rememberKey}
                onChange={e => setRememberKey(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[#444] bg-[#1c1c1c] accent-[#3b82f6]"
              />
              <span>Save key in OS Keychain</span>
            </label>
            {apiKey && (
              <button
                type="button"
                onClick={clearApiKey}
                className="text-[11px] text-[#ff7b7b] hover:underline"
              >
                Clear key
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={isFetchingModels}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#2e7cf6] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#3d88ff] disabled:opacity-60"
          >
            {isFetchingModels ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Fetching models...</span>
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Fetch Models</span>
              </>
            )}
          </button>

          {modelsError && (
            <div
              role="alert"
              className="rounded-lg border border-[#ff6b6b]/40 bg-[#ff6b6b]/10 px-2.5 py-1.5 text-[11px] text-[#ff8787] leading-snug"
            >
              {modelsError}
            </div>
          )}
        </form>
      )}

      {/* Conversation Feed */}
      <div
        ref={messagesScrollRef}
        onScroll={e => {
          const el = e.currentTarget
          const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
          stickToBottomRef.current = distanceFromBottom < 80
        }}
        className="flex-1 overflow-y-auto px-4 py-4 pb-6 space-y-5 min-h-0"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-2">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl border border-[#333333] bg-[#262626] text-[#d4d4d4]">
              <Sparkles className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-[#ececec]">
              {models.length === 0 ? 'Connect Your Model' : 'What would you like to build?'}
            </h3>
            <p className="mt-1 mb-5 text-center text-[11.5px] text-[#8f8f8f] max-w-[260px] leading-relaxed">
              {models.length === 0
                ? 'Enter your API key above and click Fetch Models to start chatting.'
                : `Using ${shortModelName}. Type / for actions or pick a quick starter below.`}
            </p>

            {models.length > 0 && (
              <div className="grid w-full grid-cols-2 gap-2 max-w-[330px]">
                {QUICK_STARTERS.map(starter => {
                  const Icon = starter.icon
                  return (
                    <button
                      key={starter.title}
                      type="button"
                      onClick={() => void handleSend(starter.prompt)}
                      className="flex flex-col items-start gap-1.5 rounded-xl border border-[#303030] bg-[#262626] p-2.5 text-left transition-colors hover:border-[#444444] hover:bg-[#2d2d2d]"
                    >
                      <Icon className="h-3.5 w-3.5 text-[#a8c7fa]" />
                      <span className="text-[11.5px] font-medium text-[#e2e2e2]">
                        {starter.title}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        ) : (
          messages.map((msg, msgIdx) => {
            const isUser = msg.role === 'user'
            const isLastAssistant = !isUser && msgIdx === messages.length - 1
            const isEditing = editingMsgId === msg.id

            return (
              <div key={msg.id} className="group flex flex-col">
                {isUser ? (
                  <div className="flex flex-col items-end">
                    {isEditing ? (
                      <div className="w-full rounded-xl border border-[#4a4a4a] bg-[#2a2a2a] p-2.5 space-y-2">
                        <textarea
                          value={editingText}
                          onChange={e => setEditingText(e.target.value)}
                          rows={2}
                          autoFocus
                          className="w-full resize-none bg-transparent text-[12.5px] text-[#e6e6e6] outline-none"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingMsgId(null)}
                            className="rounded-lg px-2.5 py-1 text-[11px] text-[#a0a0a0] hover:bg-[#383838]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMsgId(null)
                              void editAndResend(msg.id, editingText, buildFileContext(), rootPath)
                            }}
                            className="rounded-lg bg-[#2e7cf6] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#3d88ff]"
                          >
                            Resend
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="max-w-[88%] rounded-xl border border-[#343434] bg-[#2b2b2b] px-3.5 py-2 text-[12.5px] text-[#e8e8e8] whitespace-pre-wrap break-words leading-relaxed">
                          {msg.content}
                        </div>
                        <div className="mt-1 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMsgId(msg.id)
                              setEditingText(msg.content)
                            }}
                            title="Edit & resend"
                            className="rounded p-1 text-[#8a8a8a] hover:bg-[#2c2c2c] hover:text-[#e6e6e6]"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopyMessage(msg.id, msg.content)}
                            title="Copy message"
                            className="rounded p-1 text-[#8a8a8a] hover:bg-[#2c2c2c] hover:text-[#e6e6e6]"
                          >
                            {copiedMsgId === msg.id ? (
                              <Check className="h-3 w-3 text-[#3fd4a5]" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col items-start w-full">
                    <ThoughtToggle
                      reasoning={msg.reasoning}
                      durationMs={msg.durationMs}
                      activityItems={msg.activityItems}
                      fileCount={
                        msg.fileActions
                          ? Object.values(msg.fileActions).filter(a => a.status === 'applied')
                              .length
                          : 0
                      }
                    />

                    <div className="w-full">
                      <AssistantMessageBody
                        message={msg}
                        animate={!msg.isLive && msg.id === animateMsgId}
                        onSendCommandOutput={outputText => void handleSend(outputText)}
                        onProgress={() => {
                          if (stickToBottomRef.current) {
                            scrollToBottom('auto')
                          }
                        }}
                      />
                    </div>

                    {/* Action Row matching screenshot: Copy, Retry, ThumbsUp, ThumbsDown, timestamp */}
                    <div className="mt-2.5 flex items-center gap-1 text-[#808080]">
                      <button
                        type="button"
                        onClick={() => void handleCopyMessage(msg.id, msg.content)}
                        title="Copy response"
                        aria-label="Copy response"
                        className="rounded p-1 hover:bg-[#2c2c2c] hover:text-[#dcdcdc] transition-colors"
                      >
                        {copiedMsgId === msg.id ? (
                          <Check className="h-3.5 w-3.5 text-[#3fd4a5]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>

                      {isLastAssistant && !isSending && (
                        <button
                          type="button"
                          onClick={() => void regenerateLast(buildFileContext(), rootPath)}
                          title="Regenerate response"
                          aria-label="Retry response"
                          className="rounded p-1 hover:bg-[#2c2c2c] hover:text-[#dcdcdc] transition-colors"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setFeedback(prev => ({
                            ...prev,
                            [msg.id]: prev[msg.id] === 'up' ? (undefined as any) : 'up',
                          }))
                        }
                        title="Helpful"
                        aria-label="Thumbs up"
                        className={`rounded p-1 transition-colors hover:bg-[#2c2c2c] ${
                          feedback[msg.id] === 'up' ? 'text-[#e6e6e6]' : 'hover:text-[#dcdcdc]'
                        }`}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setFeedback(prev => ({
                            ...prev,
                            [msg.id]: prev[msg.id] === 'down' ? (undefined as any) : 'down',
                          }))
                        }
                        title="Not helpful"
                        aria-label="Thumbs down"
                        className={`rounded p-1 transition-colors hover:bg-[#2c2c2c] ${
                          feedback[msg.id] === 'down' ? 'text-[#ff7b7b]' : 'hover:text-[#dcdcdc]'
                        }`}
                      >
                        <ThumbsDown className="h-3.5 w-3.5" />
                      </button>

                      <span className="ml-2 text-[11px] text-[#757575]">
                        {formatRelativeTime(msg.timestamp)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )
          })
        )}

        {isSending && (
          <AIWorkingIndicator
            hasFileContext={Boolean(includeActiveFileContext && activeFile && !activeFile.isBinary)}
          />
        )}

        {chatError && (
          <div
            role="alert"
            className="rounded-xl border border-[#ff6b6b]/35 bg-[#ff6b6b]/10 px-3 py-2 text-[11.5px] text-[#ff8787] leading-snug"
          >
            {chatError}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Bottom Rounded Composer Card — exact screenshot layout */}
      <div className="relative z-10 shrink-0 bg-[#1e1e1e] px-3 pb-3 pt-2">
        {mentionCandidates.length > 0 && (
          <div
            role="listbox"
            aria-label="Mentions"
            className="absolute bottom-full left-3 right-3 z-50 mb-1.5 overflow-hidden rounded-xl border border-[#353535] bg-[#242424] shadow-2xl"
          >
            <div className="border-b border-[#303030] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#8e8e8e]">
              Mention File
            </div>
            <div className="max-h-56 overflow-y-auto p-1">
              {mentionCandidates.map((item, idx) => (
                <button
                  key={item.path}
                  type="button"
                  role="option"
                  aria-selected={idx === mentionIndex}
                  onMouseEnter={() => setMentionIndex(idx)}
                  onClick={() => void selectMention(item)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                    idx === mentionIndex
                      ? 'bg-[#343434] text-[#f5f5f5]'
                      : 'text-[#d4d4d4] hover:bg-[#2d2d2d]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-[#a8c7fa]" />
                    <span className="truncate font-mono text-[11px] font-medium">
                      {item.name}
                    </span>
                  </span>
                  {item.isOpen && (
                    <span className="shrink-0 rounded bg-[#2e7cf6]/20 px-1.5 py-0.5 text-[9.5px] text-[#7dd3fc]">
                      open
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {matchingSlashCommands.length > 0 && (
          <div
            role="listbox"
            aria-label="Slash Commands"
            className="absolute bottom-full left-3 right-3 z-50 mb-1.5 overflow-hidden rounded-xl border border-[#353535] bg-[#242424] shadow-2xl"
          >
            <div className="border-b border-[#303030] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#8e8e8e]">
              Actions
            </div>
            <div className="max-h-56 overflow-y-auto p-1">
              {matchingSlashCommands.map((cmd, idx) => {
                const Icon = cmd.icon
                return (
                  <button
                    key={cmd.command}
                    type="button"
                    role="option"
                    aria-selected={idx === slashIndex}
                    onMouseEnter={() => setSlashIndex(idx)}
                    onClick={() => executeSlashCommand(cmd)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                      idx === slashIndex
                        ? 'bg-[#343434] text-[#f5f5f5]'
                        : 'text-[#d4d4d4] hover:bg-[#2d2d2d]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[#9e9e9e]" />
                    <span className="font-mono text-[11px] font-medium shrink-0">
                      {cmd.command}
                    </span>
                    <span className="truncate text-[11px] text-[#8e8e8e]">
                      {cmd.description}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-[#363636] bg-[#252525] shadow-lg transition-colors focus-within:border-[#4b4b4b]">
          {/* Attached Context Pills */}
          {((activeFile && !activeFile.isBinary && includeActiveFileContext) ||
            attachedContexts.length > 0 ||
            attachedImages.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5 px-3 pt-2.5">
              {attachedImages.map((img, idx) => (
                <div
                  key={`${img.name ?? 'img'}-${idx}`}
                  className="group relative flex items-center gap-1.5 rounded-lg border border-[#3a3a3a] bg-[#2e2e2e] p-1 pr-2 text-[10.5px] text-[#c8c8c8]"
                >
                  <img
                    src={`data:${img.mimeType};base64,${img.base64}`}
                    alt={img.name || 'Attached image'}
                    className="h-6 w-6 rounded object-cover"
                  />
                  <span className="max-w-[110px] truncate">{img.name || 'Image'}</span>
                  <button
                    type="button"
                    aria-label="Remove attached image"
                    onClick={() =>
                      setAttachedImages(prev => prev.filter((_, i) => i !== idx))
                    }
                    className="text-[#8a8a8a] hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
              {activeFile && !activeFile.isBinary && includeActiveFileContext && (
                <button
                  type="button"
                  onClick={() => setIncludeActiveFileContext(false)}
                  className="flex items-center gap-1 rounded-md border border-[#3a3a3a] bg-[#2e2e2e] px-2 py-0.5 text-[10.5px] text-[#c8c8c8] hover:text-white transition-colors"
                  title="Remove active file from context"
                >
                  <FileText className="h-3 w-3 text-[#9e9e9e]" />
                  <span className="max-w-[180px] truncate">{activeFile.name}</span>
                  <X className="h-2.5 w-2.5 text-[#8a8a8a]" />
                </button>
              )}
              {attachedContexts.map(item => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() =>
                    setAttachedContexts(prev => prev.filter(entry => entry.path !== item.path))
                  }
                  className="flex items-center gap-1 rounded-md border border-[#3a3a3a] bg-[#2e2e2e] px-2 py-0.5 text-[10.5px] text-[#c8c8c8] hover:text-white transition-colors"
                  title={`Remove ${item.path}`}
                >
                  {item.kind === 'folder' ? (
                    <Folder className="h-3 w-3 text-[#e0b868]" />
                  ) : (
                    <Paperclip className="h-3 w-3 text-[#7dd3fc]" />
                  )}
                  <span className="max-w-[180px] truncate">{item.name}</span>
                  <X className="h-2.5 w-2.5 text-[#8a8a8a]" />
                </button>
              ))}
            </div>
          )}

          {contextNotice && (
            <div className="mx-3 mt-2 rounded-lg border border-[#3a3a3a] bg-[#202020] px-2.5 py-1 text-[10.5px] text-[#b5b5b5]">
              {contextNotice}
            </div>
          )}

          {/* Input Field */}
          <textarea
            ref={textareaRef}
            value={prompt}
            onChange={e => {
              setPrompt(e.target.value)
              setSlashIndex(0)
              setMentionIndex(0)
            }}
            onKeyDown={handleComposerKeyDown}
            onPaste={handlePaste}
            rows={2}
            disabled={isSending}
            placeholder={
              models.length === 0
                ? 'Fetch models to start chatting...'
                : 'Ask anything, @ to mention, / for actions'
            }
            aria-label="AI Chat Prompt"
            className="w-full resize-none bg-transparent px-3.5 py-2.5 text-[12.5px] text-[#ececec] placeholder:text-[#7f7f7f] outline-none disabled:opacity-60"
          />

          {/* Composer Footer: + | Sparkles Model Picker | Mode Pill | Circular Arrow Button */}
          <div className="flex items-center justify-between gap-1.5 px-2.5 pb-2.5">
            <div className="flex items-center gap-1 min-w-0">
              <div ref={addContextRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setShowAddContext(prev => !prev)}
                  title="Add Context"
                  aria-label="Add Context"
                  aria-expanded={showAddContext}
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors ${
                    showAddContext
                      ? 'bg-[#343434] text-white'
                      : 'text-[#9a9a9a] hover:bg-[#323232] hover:text-[#f0f0f0]'
                  }`}
                >
                  <motion.span
                    animate={{ rotate: showAddContext ? 45 : 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 28 }}
                    className="inline-flex items-center justify-center"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </motion.span>
                </button>

                <AnimatePresence>
                  {showAddContext && (
                    <motion.div
                      role="menu"
                      aria-label="Add Context"
                      initial={{ opacity: 0, y: 10, scale: 0.94 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.95 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      style={{ transformOrigin: 'bottom left' }}
                      className="absolute bottom-full left-0 z-50 mb-2 w-56 overflow-hidden rounded-xl border border-[#353535] bg-[#202020] p-1.5 shadow-2xl"
                    >
                      <div className="px-2.5 py-1.5 text-[12px] font-medium text-[#9a9a9a]">
                        Add Context
                      </div>
                      {(
                        [
                          {
                            label: 'Files',
                            icon: Paperclip,
                            onClick: () => void handleAttachFiles(),
                          },
                          {
                            label: 'Folder',
                            icon: Folder,
                            onClick: () => void handleAttachFolder(),
                          },
                          {
                            label: 'Mentions',
                            icon: AtSign,
                            onClick: () => {
                              setShowAddContext(false)
                              if (activeFile && !activeFile.isBinary) {
                                setIncludeActiveFileContext(true)
                              }
                              setPrompt(prev => (prev.endsWith('@') ? prev : `${prev}@`))
                              textareaRef.current?.focus()
                            },
                          },
                          {
                            label: 'Actions',
                            icon: SquareSlash,
                            onClick: () => {
                              setShowAddContext(false)
                              setPrompt('/')
                              setSlashIndex(0)
                              textareaRef.current?.focus()
                            },
                          },
                          {
                            label: 'Browser',
                            icon: Globe,
                            onClick: () => {
                              setShowAddContext(false)
                              setPrompt(prev =>
                                prev.includes('@browser')
                                  ? prev
                                  : `${prev ? `${prev} ` : ''}@browser `
                              )
                              textareaRef.current?.focus()
                            },
                          },
                          {
                            label: 'Drive',
                            icon: HardDrive,
                            badge: 'Set up',
                            onClick: () => {
                              setShowAddContext(false)
                              showTempNotice('Google Drive integration is not set up yet.')
                            },
                          },
                        ] as Array<{
                          label: string
                          icon: React.ComponentType<{ className?: string }>
                          badge?: string
                          onClick: () => void
                        }>
                      ).map((item, idx) => {
                        const Icon = item.icon
                        return (
                          <motion.button
                            key={item.label}
                            type="button"
                            role="menuitem"
                            initial={{ opacity: 0, x: -6 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{
                              duration: 0.14,
                              delay: idx * 0.025,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            onClick={item.onClick}
                            className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#e0e0e0] transition-colors hover:bg-[#2f2f2f]"
                          >
                            <span className="flex items-center gap-3">
                              <Icon className="h-4 w-4 shrink-0 text-[#a0a0a0]" />
                              <span>{item.label}</span>
                            </span>
                            {item.badge && (
                              <span className="text-[12px] font-medium text-[#1b85f3]">
                                {item.badge}
                              </span>
                            )}
                          </motion.button>
                        )
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Model Picker Pill */}
              <div ref={modelPickerRef} className="relative min-w-0">
                <button
                  type="button"
                  aria-label="Select AI Model"
                  aria-expanded={showModelPicker}
                  onClick={() => {
                    if (models.length === 0) {
                      setShowKeyConfig(true)
                    } else {
                      setModelSearch('')
                      setShowModelPicker(prev => !prev)
                    }
                  }}
                  title={selectedModel || 'Configure provider & fetch models'}
                  className="flex max-w-[195px] items-center gap-1.5 rounded-lg px-2 py-1 text-[11.5px] text-[#c8c8c8] transition-colors hover:bg-[#323232] hover:text-[#f5f5f5]"
                >
                  <Sparkles className="h-3 w-3 shrink-0 text-[#d8b4fe]" />
                  <span className="truncate font-medium">{shortModelName}</span>
                  {selectedModelCaps?.vision && (
                    <ImageIcon
                      aria-label="Supports images"
                      className="h-3 w-3 shrink-0 text-[#7dd3fc]"
                    />
                  )}
                  {selectedModelCaps?.edit && (
                    <FileCode2
                      aria-label="Supports live tab editing"
                      className="h-3 w-3 shrink-0 text-[#3fd4a5]"
                    />
                  )}
                  <ChevronDown className="h-3 w-3 shrink-0 text-[#888888]" />
                </button>

                {showModelPicker && (
                  <div
                    role="dialog"
                    aria-label="Model Picker"
                    className="absolute bottom-full left-0 z-50 mb-2 w-80 overflow-hidden rounded-xl border border-[#383838] bg-[#242424] shadow-2xl"
                  >
                    <div className="flex items-center gap-1.5 border-b border-[#323232] bg-[#1e1e1e] px-2.5 py-2">
                      <Search className="h-3.5 w-3.5 shrink-0 text-[#8a8a8a]" />
                      <input
                        type="text"
                        autoFocus
                        value={modelSearch}
                        onChange={e => setModelSearch(e.target.value)}
                        placeholder={`Search ${models.length} models...`}
                        aria-label="Search models"
                        className="flex-1 bg-transparent text-xs text-[#e8e8e8] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void fetchModels()}
                        disabled={isFetchingModels}
                        title="Refresh models"
                        className="rounded p-0.5 text-[#8a8a8a] hover:text-[#e8e8e8]"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${isFetchingModels ? 'animate-spin' : ''}`}
                        />
                      </button>
                    </div>
                    <div className="flex items-center gap-1 border-b border-[#2e2e2e] bg-[#202020] px-2 py-1.5 text-[10px]">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'vision', label: 'Images' },
                          { id: 'edit', label: 'Tab Edit' },
                        ] as const
                      ).map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setModelFilter(tab.id)}
                          className={`flex items-center gap-1 rounded-md px-2 py-0.5 transition-colors ${
                            modelFilter === tab.id
                              ? 'bg-[#363636] text-white'
                              : 'text-[#9e9e9e] hover:bg-[#2c2c2c] hover:text-[#e0e0e0]'
                          }`}
                        >
                          {tab.id === 'vision' && (
                            <ImageIcon className="h-2.5 w-2.5 text-[#7dd3fc]" />
                          )}
                          {tab.id === 'edit' && (
                            <FileCode2 className="h-2.5 w-2.5 text-[#3fd4a5]" />
                          )}
                          <span>{tab.label}</span>
                        </button>
                      ))}
                    </div>
                    <div className="max-h-60 overflow-y-auto p-1" role="listbox">
                      {filteredModels.length === 0 ? (
                        <div className="px-3 py-3 text-center text-[11px] text-[#8a8a8a]">
                          No matching models
                        </div>
                      ) : (
                        filteredModels.map(m => {
                          const caps = getModelCapabilities(m.id, m.name)
                          return (
                            <button
                              key={m.id}
                              type="button"
                              role="option"
                              aria-selected={m.id === selectedModel}
                              onClick={() => {
                                setSelectedModel(m.id)
                                setShowModelPicker(false)
                              }}
                              className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                                m.id === selectedModel
                                  ? 'bg-[#363636] text-[#ffffff]'
                                  : 'text-[#c8c8c8] hover:bg-[#2f2f2f]'
                              }`}
                            >
                              <span className="min-w-0 flex-1 truncate font-mono">{m.id}</span>
                              <span className="flex shrink-0 items-center gap-1">
                                {caps.vision && (
                                  <span
                                    title="Can see images (Vision)"
                                    aria-label="Supports images"
                                    className="inline-flex items-center rounded bg-[#38bdf8]/15 px-1 py-0.5 text-[#7dd3fc]"
                                  >
                                    <ImageIcon className="h-2.5 w-2.5" />
                                  </span>
                                )}
                                {caps.edit && (
                                  <span
                                    title="Can edit live tabs & create files"
                                    aria-label="Supports live tab editing"
                                    className="inline-flex items-center rounded bg-[#3fd4a5]/15 px-1 py-0.5 text-[#3fd4a5]"
                                  >
                                    <FileCode2 className="h-2.5 w-2.5" />
                                  </span>
                                )}
                                {m.id === selectedModel && <Check className="h-3 w-3 shrink-0" />}
                              </span>
                            </button>
                          )
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Mode Pill (mirrors Shield Turbo ⌄) */}
              <div ref={modePickerRef} className="relative">
                <button
                  type="button"
                  onClick={() => setShowModePicker(prev => !prev)}
                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] capitalize text-[#a8a8a8] transition-colors hover:bg-[#323232] hover:text-[#e8e8e8]"
                  aria-label="Select AI Mode"
                >
                  <Shield className="h-3 w-3 opacity-80" />
                  <span>{mode}</span>
                  <ChevronDown className="h-3 w-3 opacity-70" />
                </button>
                {showModePicker && (
                  <div className="absolute bottom-full right-0 z-50 mb-2 w-32 rounded-xl border border-[#383838] bg-[#242424] p-1 shadow-2xl">
                    {(['ask', 'code', 'plan'] as AIChatMode[]).map(m => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setMode(m)
                          setShowModePicker(false)
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs capitalize transition-colors ${
                          mode === m
                            ? 'bg-[#363636] text-white'
                            : 'text-[#c8c8c8] hover:bg-[#2f2f2f]'
                        }`}
                      >
                        <span>{m}</span>
                        {mode === m && <Check className="h-3 w-3" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {isSending ? (
                <button
                  type="button"
                  onClick={stopGeneration}
                  aria-label="Stop Generation"
                  title="Stop"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e05252] text-white transition-colors hover:bg-[#ee6262]"
                >
                  <Square className="h-3 w-3 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={(!prompt.trim() && attachedImages.length === 0) || models.length === 0}
                  aria-label="Send Message"
                  title="Send (Enter)"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#3a3a3a] text-[#e6e6e6] transition-colors hover:bg-[#4a4a4a] disabled:bg-[#2e2e2e] disabled:text-[#666666]"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}

export default AIChatPanel
