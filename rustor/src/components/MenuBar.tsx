import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronRight, FileText, Folder } from 'lucide-react'
import {
  TERMINAL_PROFILES,
  executeCommand,
  getCommandById,
  getCommandDisabledReason,
  getCommandShortcut,
  isCommandChecked,
  isCommandEnabled,
  selectDefaultTerminalProfile,
} from '../services/commands'
import { editorController } from '../services/editorController'
import { terminalController } from '../services/terminalController'
import { useWorkspaceStore } from '../store/workspace'
import { useUIStore } from '../store/ui'
import { useSettingsStore } from '../store/settings'
import { useKeybindingsStore } from '../store/keybindings'
import { toast } from './Toast'

type MenuEntry =
  | { kind: 'separator'; id: string }
  | {
      kind: 'command'
      id: string
      labelOverride?: string
      commandId: string
    }
  | {
      kind: 'action'
      id: string
      label: string
      shortcut?: string
      checked?: boolean
      disabled?: boolean
      tooltip?: string
      icon?: React.ReactNode
      onSelect: () => void | Promise<void>
    }
  | {
      kind: 'submenu'
      id: string
      label: string
      disabled?: boolean
      tooltip?: string
      items: MenuEntry[]
    }

interface TopLevelMenu {
  id: string
  label: string
  items: MenuEntry[]
}

interface ResolvedMenuItem {
  kind: 'item' | 'submenu' | 'separator'
  id: string
  label: string
  shortcut?: string
  checked?: boolean
  disabled: boolean
  tooltip?: string
  icon?: React.ReactNode
  onSelect?: () => void | Promise<void>
  submenuItems?: ResolvedMenuItem[]
}

function resolveEntry(entry: MenuEntry): ResolvedMenuItem {
  if (entry.kind === 'separator') {
    return {
      kind: 'separator',
      id: entry.id,
      label: '',
      disabled: true,
    }
  }

  if (entry.kind === 'submenu') {
    return {
      kind: 'submenu',
      id: entry.id,
      label: entry.label,
      disabled: Boolean(entry.disabled),
      tooltip: entry.tooltip,
      submenuItems: entry.items.map(resolveEntry),
    }
  }

  if (entry.kind === 'action') {
    return {
      kind: 'item',
      id: entry.id,
      label: entry.label,
      shortcut: entry.shortcut,
      checked: entry.checked,
      disabled: Boolean(entry.disabled),
      tooltip: entry.tooltip,
      icon: entry.icon,
      onSelect: entry.onSelect,
    }
  }

  const def = getCommandById(entry.commandId)
  const enabled = isCommandEnabled(entry.commandId)
  return {
    kind: 'item',
    id: entry.id,
    label: entry.labelOverride ?? def?.title ?? entry.commandId,
    shortcut: getCommandShortcut(entry.commandId),
    checked: isCommandChecked(entry.commandId),
    disabled: !enabled,
    tooltip: !enabled ? getCommandDisabledReason(entry.commandId) : def?.description,
    onSelect: async () => {
      await executeCommand(entry.commandId)
    },
  }
}

function findNextEnabledIndex(
  items: ResolvedMenuItem[],
  startIndex: number,
  direction: 1 | -1
): number {
  if (items.length === 0) return -1
  for (let step = 1; step <= items.length; step++) {
    const idx = (startIndex + direction * step + items.length * 2) % items.length
    const item = items[idx]
    if (item && item.kind !== 'separator' && !item.disabled) {
      return idx
    }
  }
  return -1
}

export function MenuBar() {
  // Subscribe to relevant stores & controllers so menu states update reactively
  const workspace = useWorkspaceStore()
  useUIStore()
  const settingsStore = useSettingsStore()
  useKeybindingsStore()
  const [, forceTick] = useState(0)

  useEffect(() => {
    const unsubEditor = editorController.subscribe(() => forceTick(v => v + 1))
    const unsubTerm = terminalController.subscribe(() => forceTick(v => v + 1))
    return () => {
      unsubEditor()
      unsubTerm()
    }
  }, [])

  const menuBarRef = useRef<HTMLDivElement>(null)
  const topButtonRefs = useRef<(HTMLButtonElement | null)[]>([])

  const [openMenuIndex, setOpenMenuIndex] = useState<number | null>(null)
  const [focusedItemIndex, setFocusedItemIndex] = useState<number>(-1)
  const [openSubmenuId, setOpenSubmenuId] = useState<string | null>(null)
  const [focusedSubmenuIndex, setFocusedSubmenuIndex] = useState<number>(-1)
  const hoverOpenedMenuIndexRef = useRef<number | null>(null)

  const recentItems = workspace?.recentItems ?? []
  const currentShell = (
    settingsStore?.mergedSettings?.terminal?.shell || 'powershell.exe'
  ).toLowerCase()

  const menus: TopLevelMenu[] = useMemo(() => {
    const recentSubmenuEntries: MenuEntry[] =
      recentItems.length === 0
        ? [
            {
              kind: 'action',
              id: 'recent-empty',
              label: 'No Recent Items',
              disabled: true,
              onSelect: () => {},
            },
          ]
        : [
            ...recentItems.map(item => ({
              kind: 'action' as const,
              id: `recent-${item.type}-${item.path}`,
              label: item.name,
              tooltip: item.path,
              icon:
                item.type === 'folder' ? (
                  <Folder className="w-3.5 h-3.5 text-warning" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-foreground-muted" />
                ),
              onSelect: async () => {
                const ws = useWorkspaceStore.getState?.()
                if (item.type === 'folder') {
                  await ws?.openFolder?.(item.path)
                } else {
                  await ws?.openFile?.(item.path)
                }
              },
            })),
            { kind: 'separator', id: 'recent-sep' },
            {
              kind: 'action',
              id: 'recent-clear',
              label: 'Clear Recently Opened',
              onSelect: () => {
                useWorkspaceStore.getState?.()?.clearRecentItems?.()
              },
            },
          ]

    const profileSubmenuEntries: MenuEntry[] = TERMINAL_PROFILES.map(profile => ({
      kind: 'action',
      id: `term-profile-${profile.id}`,
      label: `${profile.label} (${profile.shell})`,
      checked: currentShell.includes(profile.shell.toLowerCase().replace('.exe', '')),
      onSelect: async () => {
        await selectDefaultTerminalProfile(profile.shell)
      },
    }))

    return [
      {
        id: 'file',
        label: 'File',
        items: [
          { kind: 'command', id: 'file-new', labelOverride: 'New File', commandId: 'file.new' },
          {
            kind: 'command',
            id: 'file-new-window',
            labelOverride: 'New Window',
            commandId: 'window.newWindow',
          },
          { kind: 'separator', id: 'file-sep-1' },
          {
            kind: 'command',
            id: 'file-open',
            labelOverride: 'Open File...',
            commandId: 'file.open',
          },
          {
            kind: 'command',
            id: 'file-open-folder',
            labelOverride: 'Open Folder...',
            commandId: 'file.openFolder',
          },
          {
            kind: 'submenu',
            id: 'file-open-recent',
            label: 'Open Recent',
            items: recentSubmenuEntries,
          },
          { kind: 'separator', id: 'file-sep-2' },
          { kind: 'command', id: 'file-save', labelOverride: 'Save', commandId: 'file.save' },
          {
            kind: 'command',
            id: 'file-save-as',
            labelOverride: 'Save As...',
            commandId: 'file.saveAs',
          },
          {
            kind: 'command',
            id: 'file-save-all',
            labelOverride: 'Save All',
            commandId: 'file.saveAll',
          },
          { kind: 'separator', id: 'file-sep-3' },
          {
            kind: 'command',
            id: 'file-auto-save',
            labelOverride: 'Auto Save',
            commandId: 'file.toggleAutoSave',
          },
          { kind: 'separator', id: 'file-sep-4' },
          {
            kind: 'command',
            id: 'file-close',
            labelOverride: 'Close Editor',
            commandId: 'file.close',
          },
          { kind: 'command', id: 'file-exit', labelOverride: 'Exit', commandId: 'window.exit' },
        ],
      },
      {
        id: 'edit',
        label: 'Edit',
        items: [
          { kind: 'command', id: 'edit-undo', commandId: 'edit.undo' },
          { kind: 'command', id: 'edit-redo', commandId: 'edit.redo' },
          { kind: 'separator', id: 'edit-sep-1' },
          { kind: 'command', id: 'edit-cut', commandId: 'edit.cut' },
          { kind: 'command', id: 'edit-copy', commandId: 'edit.copy' },
          { kind: 'command', id: 'edit-paste', commandId: 'edit.paste' },
          { kind: 'separator', id: 'edit-sep-2' },
          { kind: 'command', id: 'edit-find', commandId: 'edit.find' },
          { kind: 'command', id: 'edit-replace', commandId: 'edit.replace' },
          { kind: 'separator', id: 'edit-sep-3' },
          { kind: 'command', id: 'edit-find-files', commandId: 'edit.findInFiles' },
          { kind: 'command', id: 'edit-replace-files', commandId: 'edit.replaceInFiles' },
          { kind: 'separator', id: 'edit-sep-4' },
          { kind: 'command', id: 'edit-line-comment', commandId: 'edit.toggleLineComment' },
          { kind: 'command', id: 'edit-block-comment', commandId: 'edit.toggleBlockComment' },
          { kind: 'command', id: 'edit-format', commandId: 'edit.formatDocument' },
        ],
      },
      {
        id: 'selection',
        label: 'Selection',
        items: [
          { kind: 'command', id: 'sel-all', commandId: 'selection.selectAll' },
          { kind: 'command', id: 'sel-expand', commandId: 'selection.expandSelection' },
          { kind: 'command', id: 'sel-shrink', commandId: 'selection.shrinkSelection' },
          { kind: 'separator', id: 'sel-sep-1' },
          { kind: 'command', id: 'sel-cursor-above', commandId: 'selection.addCursorAbove' },
          { kind: 'command', id: 'sel-cursor-below', commandId: 'selection.addCursorBelow' },
          { kind: 'command', id: 'sel-cursor-ends', commandId: 'selection.addCursorToLineEnds' },
          { kind: 'separator', id: 'sel-sep-2' },
          { kind: 'command', id: 'sel-next-occ', commandId: 'selection.addNextOccurrence' },
          { kind: 'command', id: 'sel-all-occ', commandId: 'selection.selectAllOccurrences' },
        ],
      },
      {
        id: 'view',
        label: 'View',
        items: [
          { kind: 'command', id: 'view-palette', commandId: 'view.commandPalette' },
          { kind: 'separator', id: 'view-sep-0' },
          { kind: 'command', id: 'view-explorer', commandId: 'view.explorer' },
          { kind: 'command', id: 'view-search', commandId: 'view.search' },
          { kind: 'command', id: 'view-scm', commandId: 'view.sourceControl' },
          { kind: 'command', id: 'view-debug', commandId: 'view.runAndDebug' },
          { kind: 'command', id: 'view-extensions', commandId: 'view.extensions' },
          { kind: 'separator', id: 'view-sep-1' },
          { kind: 'command', id: 'view-problems', commandId: 'view.problems' },
          { kind: 'command', id: 'view-output', commandId: 'view.output' },
          { kind: 'command', id: 'view-debug-console', commandId: 'view.debugConsole' },
          { kind: 'command', id: 'view-terminal', commandId: 'view.terminal' },
          { kind: 'separator', id: 'view-sep-2' },
          { kind: 'command', id: 'view-toggle-sidebar', commandId: 'view.toggleSidebar' },
          { kind: 'command', id: 'view-toggle-panel', commandId: 'view.togglePanel' },
          { kind: 'command', id: 'view-ai-chat', commandId: 'view.aiChat' },
          { kind: 'command', id: 'view-fullscreen', commandId: 'view.fullScreen' },
          {
            kind: 'submenu',
            id: 'view-appearance',
            label: 'Appearance',
            items: [
              { kind: 'command', id: 'app-fullscreen', commandId: 'view.fullScreen' },
              {
                kind: 'command',
                id: 'app-sidebar',
                labelOverride: 'Show Sidebar',
                commandId: 'view.toggleSidebar',
              },
              {
                kind: 'command',
                id: 'app-panel',
                labelOverride: 'Show Panel',
                commandId: 'view.togglePanel',
              },
              {
                kind: 'command',
                id: 'app-statusbar',
                labelOverride: 'Show Status Bar',
                commandId: 'view.toggleStatusBar',
              },
              { kind: 'separator', id: 'app-sep-1' },
              { kind: 'command', id: 'app-minimap', commandId: 'view.toggleMinimap' },
              { kind: 'command', id: 'app-wordwrap', commandId: 'view.toggleWordWrap' },
              { kind: 'separator', id: 'app-sep-2' },
              {
                kind: 'command',
                id: 'app-theme',
                labelOverride: 'Color Theme...',
                commandId: 'settings.theme',
              },
            ],
          },
          { kind: 'separator', id: 'view-sep-3' },
          { kind: 'command', id: 'view-zoom-in', commandId: 'view.zoomIn' },
          { kind: 'command', id: 'view-zoom-out', commandId: 'view.zoomOut' },
          { kind: 'command', id: 'view-zoom-reset', commandId: 'view.resetZoom' },
        ],
      },
      {
        id: 'go',
        label: 'Go',
        items: [
          { kind: 'command', id: 'go-back', commandId: 'go.back' },
          { kind: 'command', id: 'go-forward', commandId: 'go.forward' },
          { kind: 'separator', id: 'go-sep-1' },
          { kind: 'command', id: 'go-file', labelOverride: 'Go to File...', commandId: 'go.file' },
          {
            kind: 'command',
            id: 'go-symbol',
            labelOverride: 'Go to Symbol...',
            commandId: 'go.symbol',
          },
          { kind: 'command', id: 'go-line', labelOverride: 'Go to Line...', commandId: 'go.line' },
          { kind: 'separator', id: 'go-sep-2' },
          { kind: 'command', id: 'go-def', commandId: 'go.definition' },
          { kind: 'command', id: 'go-decl', commandId: 'go.declaration' },
          { kind: 'command', id: 'go-refs', commandId: 'go.references' },
          { kind: 'command', id: 'go-bracket', commandId: 'go.matchingBracket' },
        ],
      },
      {
        id: 'run',
        label: 'Run',
        items: [
          { kind: 'command', id: 'run-start', commandId: 'run.startDebugging' },
          { kind: 'command', id: 'run-without-debug', commandId: 'run.runWithoutDebugging' },
          { kind: 'command', id: 'run-stop', commandId: 'run.stopDebugging' },
          { kind: 'command', id: 'run-restart', commandId: 'run.restartDebugging' },
          { kind: 'separator', id: 'run-sep-1' },
          { kind: 'command', id: 'run-step-over', commandId: 'run.stepOver' },
          { kind: 'command', id: 'run-step-into', commandId: 'run.stepInto' },
          { kind: 'command', id: 'run-step-out', commandId: 'run.stepOut' },
          { kind: 'separator', id: 'run-sep-2' },
          { kind: 'command', id: 'run-breakpoint', commandId: 'run.toggleBreakpoint' },
        ],
      },
      {
        id: 'terminal',
        label: 'Terminal',
        items: [
          { kind: 'command', id: 'term-new', commandId: 'terminal.new' },
          { kind: 'command', id: 'term-split', commandId: 'terminal.split' },
          { kind: 'separator', id: 'term-sep-1' },
          { kind: 'command', id: 'term-run-file', commandId: 'terminal.runActiveFile' },
          { kind: 'command', id: 'term-run-sel', commandId: 'terminal.runSelectedText' },
          { kind: 'separator', id: 'term-sep-2' },
          { kind: 'command', id: 'term-clear', commandId: 'terminal.clear' },
          { kind: 'command', id: 'term-kill', commandId: 'terminal.kill' },
          { kind: 'separator', id: 'term-sep-3' },
          {
            kind: 'submenu',
            id: 'term-default-profile',
            label: 'Select Default Profile',
            items: profileSubmenuEntries,
          },
          { kind: 'command', id: 'term-configure', commandId: 'terminal.configure' },
        ],
      },
      {
        id: 'help',
        label: 'Help',
        items: [
          { kind: 'command', id: 'help-welcome', commandId: 'help.welcome' },
          { kind: 'command', id: 'help-docs', commandId: 'help.documentation' },
          { kind: 'command', id: 'help-shortcuts', commandId: 'settings.keybindings' },
          { kind: 'command', id: 'help-release-notes', commandId: 'help.releaseNotes' },
          { kind: 'separator', id: 'help-sep-1' },
          { kind: 'command', id: 'help-report', commandId: 'help.reportIssue' },
          {
            kind: 'command',
            id: 'help-updates',
            labelOverride: 'Check for Updates',
            commandId: 'help.checkForUpdates',
          },
          { kind: 'separator', id: 'help-sep-2' },
          { kind: 'command', id: 'help-about', commandId: 'help.about' },
        ],
      },
    ]
  }, [recentItems, currentShell])

  const resolvedMenus = useMemo(
    () =>
      menus.map(menu => ({
        ...menu,
        resolvedItems: menu.items.map(resolveEntry),
      })),
    [menus, workspace, settingsStore]
  )

  const closeAllMenus = useCallback((restoreTopFocusIndex?: number) => {
    hoverOpenedMenuIndexRef.current = null
    setOpenMenuIndex(null)
    setFocusedItemIndex(-1)
    setOpenSubmenuId(null)
    setFocusedSubmenuIndex(-1)
    if (typeof restoreTopFocusIndex === 'number') {
      topButtonRefs.current[restoreTopFocusIndex]?.focus()
    }
  }, [])

  const openMenuAt = useCallback(
    (menuIdx: number, focusFirstItem = false) => {
      const targetMenu = resolvedMenus[menuIdx]
      if (!targetMenu) return
      setOpenMenuIndex(menuIdx)
      setOpenSubmenuId(null)
      setFocusedSubmenuIndex(-1)
      if (focusFirstItem) {
        setFocusedItemIndex(findNextEnabledIndex(targetMenu.resolvedItems, -1, 1))
      } else {
        setFocusedItemIndex(-1)
      }
    },
    [resolvedMenus]
  )

  // Close when clicking outside or pressing Escape
  useEffect(() => {
    if (openMenuIndex === null) return

    const handlePointerDown = (e: MouseEvent) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target as Node)) {
        closeAllMenus()
      }
    }

    const handleWindowBlur = () => {
      closeAllMenus()
    }

    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('blur', handleWindowBlur)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('blur', handleWindowBlur)
    }
  }, [openMenuIndex, closeAllMenus])

  // Keyboard navigation while a dropdown menu is open
  useEffect(() => {
    if (openMenuIndex === null) return
    const activeMenu = resolvedMenus[openMenuIndex]
    if (!activeMenu) return

    const handleKeyDown = (e: KeyboardEvent) => {
      const items = activeMenu.resolvedItems
      const activeSubmenuParent = openSubmenuId
        ? items.find(i => i.id === openSubmenuId && i.kind === 'submenu')
        : undefined
      const submenuItems = activeSubmenuParent?.submenuItems ?? []

      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        if (openSubmenuId) {
          setOpenSubmenuId(null)
          setFocusedSubmenuIndex(-1)
        } else {
          closeAllMenus(openMenuIndex)
        }
        return
      }

      if (openSubmenuId && submenuItems.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault()
          setFocusedSubmenuIndex(prev => findNextEnabledIndex(submenuItems, prev, 1))
          return
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault()
          setFocusedSubmenuIndex(prev =>
            findNextEnabledIndex(submenuItems, prev < 0 ? 0 : prev, -1)
          )
          return
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          setOpenSubmenuId(null)
          setFocusedSubmenuIndex(-1)
          return
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault()
          const nextTop = (openMenuIndex + 1) % resolvedMenus.length
          openMenuAt(nextTop, true)
          return
        }
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          const chosen = submenuItems[focusedSubmenuIndex]
          if (chosen && !chosen.disabled && chosen.onSelect) {
            closeAllMenus()
            void chosen.onSelect()
          }
          return
        }
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setFocusedItemIndex(prev => findNextEnabledIndex(items, prev, 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setFocusedItemIndex(prev => findNextEnabledIndex(items, prev < 0 ? 0 : prev, -1))
      } else if (e.key === 'Home') {
        e.preventDefault()
        setFocusedItemIndex(findNextEnabledIndex(items, -1, 1))
      } else if (e.key === 'End') {
        e.preventDefault()
        setFocusedItemIndex(findNextEnabledIndex(items, 0, -1))
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        const current = items[focusedItemIndex]
        if (current && current.kind === 'submenu' && !current.disabled && current.submenuItems) {
          setOpenSubmenuId(current.id)
          setFocusedSubmenuIndex(findNextEnabledIndex(current.submenuItems, -1, 1))
        } else {
          const nextTop = (openMenuIndex + 1) % resolvedMenus.length
          openMenuAt(nextTop, true)
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        const prevTop = (openMenuIndex - 1 + resolvedMenus.length) % resolvedMenus.length
        openMenuAt(prevTop, true)
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        const current = items[focusedItemIndex]
        if (!current || current.disabled) return
        if (current.kind === 'submenu' && current.submenuItems) {
          setOpenSubmenuId(current.id)
          setFocusedSubmenuIndex(findNextEnabledIndex(current.submenuItems, -1, 1))
        } else if (current.onSelect) {
          closeAllMenus()
          void current.onSelect()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown, true)
    return () => document.removeEventListener('keydown', handleKeyDown, true)
  }, [
    openMenuIndex,
    focusedItemIndex,
    openSubmenuId,
    focusedSubmenuIndex,
    resolvedMenus,
    closeAllMenus,
    openMenuAt,
  ])

  const handleTopButtonKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (openMenuIndex !== null) return
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      openMenuAt(idx, true)
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      const next = (idx + 1) % resolvedMenus.length
      topButtonRefs.current[next]?.focus()
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      const prev = (idx - 1 + resolvedMenus.length) % resolvedMenus.length
      topButtonRefs.current[prev]?.focus()
    }
  }

  return (
    <nav
      ref={menuBarRef}
      role="menubar"
      aria-label="Application Menu"
      className="flex items-center gap-0.5 select-none flex-shrink-0"
    >
      {resolvedMenus.map((menu, menuIdx) => {
        const isOpen = openMenuIndex === menuIdx

        return (
          <div key={menu.id} className="relative">
            <button
              ref={el => {
                topButtonRefs.current[menuIdx] = el
              }}
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={isOpen}
              onMouseDown={e => {
                // Keep editor selection and focus intact when opening menus
                e.preventDefault()
              }}
              onClick={() => {
                if (hoverOpenedMenuIndexRef.current === menuIdx) {
                  hoverOpenedMenuIndexRef.current = null
                  return
                }
                hoverOpenedMenuIndexRef.current = null
                if (isOpen) {
                  closeAllMenus()
                } else {
                  openMenuAt(menuIdx, false)
                }
              }}
              onMouseEnter={() => {
                if (openMenuIndex !== null && openMenuIndex !== menuIdx) {
                  hoverOpenedMenuIndexRef.current = menuIdx
                  openMenuAt(menuIdx, false)
                }
              }}
              onKeyDown={e => handleTopButtonKeyDown(e, menuIdx)}
              className={`px-2 py-1 rounded text-xs transition-colors outline-none focus-ring ${
                isOpen
                  ? 'bg-hover text-foreground font-medium'
                  : 'text-foreground-muted hover:text-foreground hover:bg-hover/70'
              }`}
            >
              {menu.label}
            </button>

            {isOpen && (
              <div
                role="menu"
                aria-label={`${menu.label} menu`}
                className="absolute left-0 top-full mt-1 z-[80] min-w-[248px] rounded-md border border-border bg-secondary py-1 shadow-2xl"
              >
                {menu.resolvedItems.map((item, itemIdx) => {
                  if (item.kind === 'separator') {
                    return (
                      <div
                        key={item.id}
                        role="separator"
                        className="my-1 h-px bg-border mx-1.5"
                      />
                    )
                  }

                  const isItemFocused = focusedItemIndex === itemIdx
                  const isSubmenuOpen = openSubmenuId === item.id

                  return (
                    <div
                      key={item.id}
                      className="relative"
                      onMouseEnter={() => {
                        setFocusedItemIndex(itemIdx)
                        if (item.kind === 'submenu' && !item.disabled) {
                          setOpenSubmenuId(item.id)
                          setFocusedSubmenuIndex(-1)
                        } else {
                          setOpenSubmenuId(null)
                          setFocusedSubmenuIndex(-1)
                        }
                      }}
                    >
                      <button
                        type="button"
                        role={item.checked !== undefined ? 'menuitemcheckbox' : 'menuitem'}
                        aria-checked={item.checked}
                        aria-disabled={item.disabled}
                        aria-haspopup={item.kind === 'submenu' ? 'menu' : undefined}
                        aria-expanded={item.kind === 'submenu' ? isSubmenuOpen : undefined}
                        title={item.tooltip}
                        onMouseDown={e => e.preventDefault()}
                        onClick={e => {
                          e.stopPropagation()
                          if (item.disabled) {
                            toast.info(item.label, item.tooltip || 'This command is currently unavailable')
                            return
                          }
                          if (item.kind === 'submenu') {
                            setOpenSubmenuId(prev => (prev === item.id ? null : item.id))
                            return
                          }
                          if (item.onSelect) {
                            closeAllMenus()
                            void item.onSelect()
                          }
                        }}
                        className={`flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs transition-colors ${
                          item.disabled
                            ? 'opacity-45 cursor-not-allowed text-foreground-muted'
                            : isItemFocused || isSubmenuOpen
                              ? 'bg-primary-selected text-white cursor-pointer'
                              : 'text-foreground hover:bg-primary-selected hover:text-white cursor-pointer'
                        }`}
                      >
                        <span className="flex w-4 h-4 items-center justify-center flex-shrink-0">
                          {item.checked ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            item.icon ?? null
                          )}
                        </span>

                        <span className="flex-1 truncate">{item.label}</span>

                        {item.kind === 'submenu' ? (
                          <ChevronRight className="w-3.5 h-3.5 ml-4 flex-shrink-0 opacity-80" />
                        ) : (
                          item.shortcut && (
                            <span
                              className={`ml-6 text-[11px] flex-shrink-0 font-normal ${
                                isItemFocused && !item.disabled
                                  ? 'text-white/85'
                                  : 'text-foreground-muted'
                              }`}
                            >
                              {item.shortcut}
                            </span>
                          )
                        )}
                      </button>

                      {/* Nested Submenu Flyout */}
                      {item.kind === 'submenu' && isSubmenuOpen && item.submenuItems && (
                        <div
                          role="menu"
                          aria-label={`${item.label} submenu`}
                          className="absolute left-full top-0 -mt-1 ml-0.5 z-[85] min-w-[240px] rounded-md border border-border bg-secondary py-1 shadow-2xl"
                        >
                          {item.submenuItems.map((sub, subIdx) => {
                            if (sub.kind === 'separator') {
                              return (
                                <div
                                  key={sub.id}
                                  role="separator"
                                  className="my-1 h-px bg-border mx-1.5"
                                />
                              )
                            }
                            const isSubFocused = focusedSubmenuIndex === subIdx

                            return (
                              <button
                                key={sub.id}
                                type="button"
                                role={
                                  sub.checked !== undefined ? 'menuitemcheckbox' : 'menuitem'
                                }
                                aria-checked={sub.checked}
                                aria-disabled={sub.disabled}
                                title={sub.tooltip}
                                onMouseDown={e => e.preventDefault()}
                                onMouseEnter={() => setFocusedSubmenuIndex(subIdx)}
                                onClick={e => {
                                  e.stopPropagation()
                                  if (sub.disabled) {
                                    toast.info(sub.label, sub.tooltip || 'Unavailable')
                                    return
                                  }
                                  if (sub.onSelect) {
                                    closeAllMenus()
                                    void sub.onSelect()
                                  }
                                }}
                                className={`flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs transition-colors ${
                                  sub.disabled
                                    ? 'opacity-45 cursor-not-allowed text-foreground-muted'
                                    : isSubFocused
                                      ? 'bg-primary-selected text-white cursor-pointer'
                                      : 'text-foreground hover:bg-primary-selected hover:text-white cursor-pointer'
                                }`}
                              >
                                <span className="flex w-4 h-4 items-center justify-center flex-shrink-0">
                                  {sub.checked ? (
                                    <Check className="w-3.5 h-3.5" />
                                  ) : (
                                    sub.icon ?? null
                                  )}
                                </span>
                                <span className="flex-1 truncate">{sub.label}</span>
                                {sub.shortcut && (
                                  <span
                                    className={`ml-6 text-[11px] flex-shrink-0 ${
                                      isSubFocused && !sub.disabled
                                        ? 'text-white/85'
                                        : 'text-foreground-muted'
                                    }`}
                                  >
                                    {sub.shortcut}
                                  </span>
                                )}
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
    </nav>
  )
}

export default MenuBar
