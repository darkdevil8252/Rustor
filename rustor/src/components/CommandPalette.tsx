import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { Search, X } from 'lucide-react'
import Fuse, { FuseResultMatch } from 'fuse.js'
import { useUIStore } from '../store/ui'
import { useWorkspaceStore } from '../store/workspace'
import { useKeybindingsStore } from '../store/keybindings'
import { editorController } from '../services/editorController'
import { terminalController } from '../services/terminalController'
import {
  COMMAND_DEFINITIONS,
  TERMINAL_PROFILES,
  executeCommand as runRegisteredCommand,
  getCommandDisabledReason,
  getCommandShortcut,
  isCommandEnabled,
  selectDefaultTerminalProfile,
} from '../services/commands'

interface CommandItem {
  id: string
  title: string
  description?: string
  keywords?: string[]
  keybinding?: string
  category: string
  enabled: boolean
  disabledReason?: string
  execute?: () => void | Promise<void>
}

interface SearchResult extends CommandItem {
  _matches?: readonly FuseResultMatch[]
}

const HighlightMatch = ({
  text,
  indices: matchIndices,
}: {
  text: string
  indices?: readonly (readonly [number, number])[]
}) => {
  if (!matchIndices || matchIndices.length === 0) return <span>{text}</span>

  const indices = matchIndices
    .map(([start, end]) => [start, end])
    .sort((a, b) => a[0] - b[0])
    .reduce((acc: number[][], curr) => {
      const last = acc[acc.length - 1]
      if (last && curr[0] <= last[1] + 1) {
        last[1] = Math.max(last[1], curr[1])
      } else {
        acc.push([curr[0], curr[1]])
      }
      return acc
    }, [] as number[][])

  const parts: React.ReactNode[] = []
  let lastIndex = 0

  for (const [start, end] of indices) {
    if (start > lastIndex) {
      parts.push(text.slice(lastIndex, start))
    }
    parts.push(
      <mark
        key={`${start}-${end}`}
        className="bg-accent-blue/30 text-accent-blue font-bold px-0.5 rounded"
      >
        {text.slice(start, end + 1)}
      </mark>
    )
    lastIndex = end + 1
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }

  return <span>{parts}</span>
}


export function CommandPalette() {
  const ui = useUIStore()
  const { isCommandPaletteOpen, setCommandPaletteOpen } = ui
  // Subscribe to workspace and keybindings so enabled state and shortcuts stay reactive
  const workspace = useWorkspaceStore()
  const keybindings = useKeybindingsStore()

  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [recentCommands, setRecentCommands] = useState<string[]>([])
  const [showRecent, setShowRecent] = useState(false)
  const [runtimeRevision, setRuntimeRevision] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])

  useEffect(() => {
    if (!isCommandPaletteOpen) return

    const refreshRuntimeState = () => setRuntimeRevision(revision => revision + 1)
    const unsubscribeEditor = editorController.subscribe(refreshRuntimeState)
    const unsubscribeTerminal = terminalController.subscribe(refreshRuntimeState)
    return () => {
      unsubscribeEditor()
      unsubscribeTerminal()
    }
  }, [isCommandPaletteOpen])

  const allCommands: CommandItem[] = useMemo(() => {
    const registeredCommands = COMMAND_DEFINITIONS.map(def => {
      const enabled = isCommandEnabled(def.id)
      return {
        id: def.id,
        title: def.title,
        description: def.description,
        keywords: def.keywords,
        keybinding: getCommandShortcut(def.id),
        category: def.category,
        enabled,
        disabledReason: !enabled ? getCommandDisabledReason(def.id) : undefined,
      }
    })

    const recentCommands: CommandItem[] = (workspace?.recentItems ?? []).map(item => ({
      id: `recent.open.${item.type}.${item.path}`,
      title: `Open Recent: ${item.name}`,
      description: item.path,
      keywords: ['recent', item.type, item.name, item.path],
      category: 'File',
      enabled: true,
      execute: async () => {
        const store = useWorkspaceStore.getState()
        if (item.type === 'folder') {
          await store.openFolder(item.path)
        } else {
          await store.openFile(item.path)
        }
      },
    }))

    if (recentCommands.length > 0) {
      recentCommands.push({
        id: 'recent.clear',
        title: 'Clear Recently Opened',
        description: 'Remove all recent files and folders',
        keywords: ['recent', 'clear', 'history'],
        category: 'File',
        enabled: true,
        execute: () => useWorkspaceStore.getState().clearRecentItems(),
      })
    }

    const terminalProfileCommands: CommandItem[] = TERMINAL_PROFILES.map(profile => ({
      id: `terminal.profile.${profile.id}`,
      title: `Select Default Profile - ${profile.label}`,
      description: `Use ${profile.shell} as the default terminal`,
      keywords: ['terminal', 'profile', profile.label, profile.shell],
      category: 'Terminal',
      enabled: true,
      execute: () => selectDefaultTerminalProfile(profile.shell),
    }))

    return [...registeredCommands, ...recentCommands, ...terminalProfileCommands]
  }, [workspace, keybindings, isCommandPaletteOpen, runtimeRevision])

  useEffect(() => {
    try {
      const stored = localStorage.getItem('rustor:recentCommands')
      if (stored) {
        const parsed: unknown = JSON.parse(stored)
        if (Array.isArray(parsed)) {
          setRecentCommands(parsed.filter((id): id is string => typeof id === 'string'))
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [])

  const fuse = useMemo(
    () =>
      new Fuse(allCommands, {
        keys: ['title', 'description', 'keywords', 'category'],
        threshold: 0.3,
        includeScore: true,
        includeMatches: true,
        minMatchCharLength: 1,
        ignoreLocation: true,
      }),
    [allCommands]
  )

  const searchResults = query
    ? fuse.search(query).map(r => ({ ...r.item, _matches: r.matches }) as SearchResult)
    : ([] as SearchResult[])

  const recentResults = showRecent
    ? recentCommands
        .map(id => allCommands.find(command => command.id === id))
        .filter((command): command is CommandItem => Boolean(command))
    : []
  const recentIds = new Set(recentResults.map(command => command.id))
  const otherResults = allCommands
    .filter(command => !recentIds.has(command.id))
    .sort((a, b) => `${a.category}: ${a.title}`.localeCompare(`${b.category}: ${b.title}`))
  const flatResults: SearchResult[] = query ? searchResults : [...recentResults, ...otherResults]
  const recentCount = query ? 0 : recentResults.length

  useEffect(() => {
    if (isCommandPaletteOpen) {
      setQuery('')
      setSelectedIndex(0)
      setShowRecent(true)
      setTimeout(() => inputRef.current?.focus(), 30)
    } else {
      setShowRecent(false)
    }
  }, [isCommandPaletteOpen])

  useEffect(() => {
    if (!isCommandPaletteOpen) return
    const handleDocumentKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCommandPaletteOpen(false)
      }
    }
    document.addEventListener('keydown', handleDocumentKeyDown)
    return () => document.removeEventListener('keydown', handleDocumentKeyDown)
  }, [isCommandPaletteOpen, setCommandPaletteOpen])

  useEffect(() => {
    itemRefs.current[selectedIndex]?.scrollIntoView?.({ block: 'nearest' })
  }, [selectedIndex])

  const executeItem = useCallback(
    (cmd: CommandItem) => {
      if (!cmd.enabled) return
      setRecentCommands(prev => {
        const updated = [cmd.id, ...prev.filter(id => id !== cmd.id)].slice(0, 10)
        try {
          localStorage.setItem('rustor:recentCommands', JSON.stringify(updated))
        } catch {
          // Ignore
        }
        return updated
      })
      setCommandPaletteOpen(false)
      if (cmd.execute) {
        void cmd.execute()
      } else {
        void runRegisteredCommand(cmd.id)
      }
    },
    [setCommandPaletteOpen]
  )

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      switch (e.key) {
        case 'Escape':
          setCommandPaletteOpen(false)
          break
        case 'ArrowDown':
          e.preventDefault()
          setSelectedIndex(prev => Math.min(prev + 1, Math.max(0, flatResults.length - 1)))
          break
        case 'ArrowUp':
          e.preventDefault()
          setSelectedIndex(prev => Math.max(prev - 1, 0))
          break
        case 'Enter':
          e.preventDefault()
          if (flatResults[selectedIndex]) {
            executeItem(flatResults[selectedIndex])
          }
          break
      }
    },
    [flatResults, selectedIndex, setCommandPaletteOpen, executeItem]
  )

  if (!isCommandPaletteOpen) return null

  return (
    <div
      data-testid="command-palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-3 pt-3 backdrop-blur-[1px] animate-fade-in"
      onClick={() => setCommandPaletteOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
    >
      <div
        className="w-full max-w-[880px] max-h-[94vh] overflow-hidden rounded-md border border-border bg-secondary shadow-2xl animate-scale-in"
        onClick={e => e.stopPropagation()}
      >
        <div className="border-b border-border p-2">
          <div className="relative">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-foreground-secondary"
            >
              &gt;
            </span>
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={e => {
                setQuery(e.target.value)
                setSelectedIndex(0)
                setShowRecent(false)
              }}
              onKeyDown={handleKeyDown}
              placeholder="Type a command..."
              className="h-11 w-full rounded border border-accent-blue bg-tertiary px-8 pr-10 text-sm text-foreground outline-none focus:ring-1 focus:ring-accent-blue"
              autoFocus
              aria-label="Search commands"
              aria-autocomplete="list"
              aria-controls="command-list"
            />
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(false)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-foreground-muted transition-colors hover:bg-hover hover:text-foreground"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          className="max-h-[calc(94vh-64px)] overflow-y-auto py-1"
          id="command-list"
          role="listbox"
        >
          {flatResults.map((cmd, index) => {
            const isSelected = index === selectedIndex
            const isRecent = index < recentCount
            const isFirstOtherCommand = recentCount > 0 && index === recentCount
            const titleMatch = cmd._matches?.find(match => match.key === 'title')

            return (
              <div key={cmd.id}>
                {isFirstOtherCommand && (
                  <div
                    role="separator"
                    aria-orientation="horizontal"
                    className="mx-3 my-1 border-t border-border"
                  />
                )}
                <button
                  type="button"
                  ref={element => {
                    itemRefs.current[index] = element
                  }}
                  disabled={!cmd.enabled}
                  title={cmd.disabledReason || cmd.description}
                  onClick={() => executeItem(cmd)}
                  onMouseEnter={() => setSelectedIndex(index)}
                  className={`flex min-h-9 w-full items-center gap-2 px-3 py-1.5 text-left text-sm transition-colors ${
                    !cmd.enabled
                      ? 'cursor-not-allowed opacity-45'
                      : isSelected
                        ? 'bg-primary-selected text-white'
                        : 'text-foreground hover:bg-hover'
                  }`}
                  role="option"
                  aria-selected={isSelected}
                >
                  <span className={`min-w-0 flex-1 truncate ${isSelected ? 'text-white' : ''}`}>
                    <span className={isSelected ? 'text-white/75' : 'text-foreground-muted'}>
                      {cmd.category}:{' '}
                    </span>
                    <HighlightMatch
                      text={cmd.title}
                      indices={titleMatch?.indices}
                    />
                  </span>
                  {index === 0 && isRecent && (
                    <span className="shrink-0 text-xs text-foreground-secondary">
                      recently used
                    </span>
                  )}
                  {isFirstOtherCommand && (
                    <span className="shrink-0 text-xs text-foreground-secondary">
                      other commands
                    </span>
                  )}
                  {cmd.keybinding && (
                    <kbd className="shrink-0 rounded border border-border bg-tertiary px-1.5 py-0.5 font-mono text-xs text-foreground-muted">
                      {cmd.keybinding}
                    </kbd>
                  )}
                </button>
              </div>
            )
          })}

          {flatResults.length === 0 && query && (
            <div className="p-6 text-center text-sm text-foreground-muted">
              <Search className="mx-auto mb-2 h-6 w-6 opacity-30" />
              <p>No commands found for &quot;{query}&quot;</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default CommandPalette
