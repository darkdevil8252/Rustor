import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Loader2,
  Pin,
  PinOff,
  Play,
  Plus,
  X,
} from 'lucide-react'
import { OpenFile, useWorkspaceStore } from '../store/workspace'
import { getFileIcon } from '../utils/fileIcons'

interface EditorTabBarProps {
  openFiles: OpenFile[]
  activeFilePath: string | null
  onSelectTab: (path: string) => void
  onCloseTab: (path: string) => void
  onRun?: () => void
}

interface TabContextMenuState {
  x: number
  y: number
  file: OpenFile
}

export function EditorTabBar({
  openFiles,
  activeFilePath,
  onSelectTab,
  onCloseTab,
  onRun,
}: EditorTabBarProps) {
  const workspace = useWorkspaceStore()
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const tabRefs = useRef<Map<string, HTMLDivElement>>(new Map())
  const dropdownRef = useRef<HTMLDivElement>(null)
  const dropdownButtonRef = useRef<HTMLButtonElement>(null)
  const contextMenuRef = useRef<HTMLDivElement>(null)

  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const [dropdownFilter, setDropdownFilter] = useState('')
  const [dropdownIndex, setDropdownIndex] = useState(0)
  const [contextMenu, setContextMenu] = useState<TabContextMenuState | null>(null)
  const [draggedPath, setDraggedPath] = useState<string | null>(null)
  const [dropIndicator, setDropIndicator] = useState<{
    path: string
    position: 'before' | 'after'
  } | null>(null)

  const updateScrollState = useCallback(() => {
    const el = scrollContainerRef.current
    if (!el) return
    const maxScrollLeft = el.scrollWidth - el.clientWidth
    setCanScrollLeft(el.scrollLeft > 2)
    setCanScrollRight(maxScrollLeft - el.scrollLeft > 2)
  }, [])

  useEffect(() => {
    updateScrollState()
    const el = scrollContainerRef.current
    if (!el) return

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollState) : null
    observer?.observe(el)
    window.addEventListener('resize', updateScrollState)

    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', updateScrollState)
    }
  }, [openFiles.length, updateScrollState])

  // Auto-scroll active tab into view when switching files
  useEffect(() => {
    if (!activeFilePath) return
    const tabEl = tabRefs.current.get(activeFilePath)
    const container = scrollContainerRef.current
    if (!tabEl || !container) return

    if (typeof tabEl.scrollIntoView === 'function') {
      tabEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
    }

    const tabLeft = tabEl.offsetLeft
    const tabRight = tabLeft + tabEl.offsetWidth
    const viewLeft = container.scrollLeft
    const viewRight = viewLeft + container.clientWidth

    if (tabLeft < viewLeft) {
      container.scrollTo?.({ left: Math.max(0, tabLeft - 12), behavior: 'smooth' })
    } else if (tabRight > viewRight) {
      container.scrollTo?.({
        left: tabRight - container.clientWidth + 12,
        behavior: 'smooth',
      })
    }

    updateScrollState()
  }, [activeFilePath, openFiles.length, updateScrollState])

  // Close open-tabs dropdown on outside click or Escape
  useEffect(() => {
    if (!isDropdownOpen) return
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(target) &&
        dropdownButtonRef.current &&
        !dropdownButtonRef.current.contains(target)
      ) {
        setIsDropdownOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isDropdownOpen])

  // Position and dismiss tab context menu
  useEffect(() => {
    if (!contextMenu) return
    if (contextMenuRef.current) {
      const rect = contextMenuRef.current.getBoundingClientRect()
      const maxX = Math.max(8, window.innerWidth - rect.width - 8)
      const maxY = Math.max(8, window.innerHeight - rect.height - 8)
      contextMenuRef.current.style.left = `${Math.min(contextMenu.x, maxX)}px`
      contextMenuRef.current.style.top = `${Math.min(contextMenu.y, maxY)}px`
    }

    const handlePointerDown = (e: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        setContextMenu(null)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setContextMenu(null)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [contextMenu])

  // Translate vertical mouse wheel to smooth horizontal tab scrolling
  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      const container = scrollContainerRef.current
      if (!container) return
      if (container.scrollWidth <= container.clientWidth) return

      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX
      if (delta !== 0) {
        container.scrollLeft += delta
        updateScrollState()
      }
    },
    [updateScrollState]
  )

  const scrollByAmount = (delta: number) => {
    const container = scrollContainerRef.current
    if (!container) return
    if (typeof container.scrollBy === 'function') {
      container.scrollBy({ left: delta, behavior: 'smooth' })
    } else {
      container.scrollLeft += delta
    }
    setTimeout(updateScrollState, 180)
  }

  const pinnedCount = useMemo(() => openFiles.filter(f => f.isPinned).length, [openFiles])
  const unpinnedCount = openFiles.length - pinnedCount
  const hasOverflow = canScrollLeft || canScrollRight

  const filteredDropdownFiles = useMemo(() => {
    const q = dropdownFilter.trim().toLowerCase()
    if (!q) return openFiles
    return openFiles.filter(
      f => f.name.toLowerCase().includes(q) || f.path.toLowerCase().includes(q)
    )
  }, [openFiles, dropdownFilter])

  const getDirectoryLabel = useCallback(
    (path: string, isUntitled?: boolean) => {
      if (isUntitled || path.startsWith('untitled:')) return 'Untitled'
      const root = workspace.rootPath
      let display = path
      if (root && path.toLowerCase().startsWith(root.toLowerCase())) {
        display = path.slice(root.length).replace(/^[\\/]+/, '')
      }
      const parts = display.split(/[\\/]/)
      parts.pop()
      return parts.join('/')
    },
    [workspace.rootPath]
  )

  // Drag & Drop handlers
  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, path: string) => {
    setDraggedPath(path)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', path)
  }

  const computeDropPosition = (
    e: React.DragEvent<HTMLDivElement>,
    sourcePath: string,
    targetPath: string
  ): 'before' | 'after' => {
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width > 0 && typeof e.clientX === 'number' && !Number.isNaN(e.clientX)) {
      return e.clientX < rect.left + rect.width / 2 ? 'before' : 'after'
    }
    const sourceIdx = openFiles.findIndex(f => f.path === sourcePath)
    const targetIdx = openFiles.findIndex(f => f.path === targetPath)
    return sourceIdx > targetIdx ? 'before' : 'after'
  }

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>, targetFile: OpenFile) => {
    e.preventDefault()
    if (!draggedPath || draggedPath === targetFile.path) {
      setDropIndicator(null)
      return
    }
    const draggedFile = openFiles.find(f => f.path === draggedPath)
    if (!draggedFile || Boolean(draggedFile.isPinned) !== Boolean(targetFile.isPinned)) {
      e.dataTransfer.dropEffect = 'none'
      setDropIndicator(null)
      return
    }
    e.dataTransfer.dropEffect = 'move'
    const position = computeDropPosition(e, draggedPath, targetFile.path)
    setDropIndicator({ path: targetFile.path, position })
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>, targetFile: OpenFile) => {
    e.preventDefault()
    const sourcePath = draggedPath || e.dataTransfer.getData('text/plain')
    if (sourcePath && sourcePath !== targetFile.path) {
      const position =
        dropIndicator?.path === targetFile.path
          ? dropIndicator.position
          : computeDropPosition(e, sourcePath, targetFile.path)
      workspace.reorderTabs?.(sourcePath, targetFile.path, position)
    }
    setDraggedPath(null)
    setDropIndicator(null)
  }

  const handleDragEnd = () => {
    setDraggedPath(null)
    setDropIndicator(null)
  }

  const handleCopyPath = async (path: string) => {
    try {
      await navigator.clipboard?.writeText(path)
    } catch {
      // Ignore clipboard failure in restricted test environments
    }
  }

  const handleRevealInExplorer = async (file: OpenFile) => {
    if (file.isUntitled) return
    try {
      await invoke('reveal_in_explorer', { path: file.path })
    } catch (err) {
      console.error('Failed to reveal in explorer:', err)
    }
  }

  const renderTab = (f: OpenFile, index: number) => {
    const isTabActive = f.path === activeFilePath
    const isPinned = Boolean(f.isPinned)
    const iconCfg = getFileIcon(f.name)
    const IconComp = iconCfg.icon
    const isDropBefore = dropIndicator?.path === f.path && dropIndicator.position === 'before'
    const isDropAfter = dropIndicator?.path === f.path && dropIndicator.position === 'after'
    const nextFile = openFiles[index + 1]
    const showPinnedDivider = isPinned && unpinnedCount > 0 && nextFile && !nextFile.isPinned

    return (
      <React.Fragment key={f.path}>
        <div
          ref={el => {
            if (el) {
              tabRefs.current.set(f.path, el)
            } else {
              tabRefs.current.delete(f.path)
            }
          }}
          role="tab"
          data-testid="editor-tab"
          aria-selected={isTabActive}
          tabIndex={isTabActive ? 0 : -1}
          draggable
          onDragStart={e => handleDragStart(e, f.path)}
          onDragOver={e => handleDragOver(e, f)}
          onDrop={e => handleDrop(e, f)}
          onDragEnd={handleDragEnd}
          onClick={() => onSelectTab(f.path)}
          onAuxClick={e => {
            if (e.button === 1 && !isPinned) {
              e.preventDefault()
              onCloseTab(f.path)
            }
          }}
          onContextMenu={e => {
            e.preventDefault()
            e.stopPropagation()
            setContextMenu({ x: e.clientX, y: e.clientY, file: f })
          }}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              onSelectTab(f.path)
            } else if (e.key === 'Delete' && !isPinned) {
              e.preventDefault()
              onCloseTab(f.path)
            }
          }}
          style={{
            minWidth: isPinned ? 96 : 120,
            maxWidth: isPinned ? 160 : 200,
          }}
          className={`group relative flex h-full flex-shrink-0 items-center gap-1.5 px-2.5 text-xs border-r border-border/60 transition-colors cursor-pointer select-none ${
            f.aiStatus === 'creating' || f.aiStatus === 'editing'
              ? 'bg-tab-active text-foreground border-t-2 border-t-[#2e7cf6]'
              : f.aiStatus === 'pending-review'
                ? 'bg-tab-active text-foreground border-t-2 border-t-[#3fd4a5]'
                : isTabActive
                  ? 'bg-tab-active text-foreground border-t-2 border-t-tab-active-border'
                  : isPinned
                    ? 'bg-tertiary/70 text-foreground-secondary hover:bg-hover hover:text-foreground border-t-2 border-t-transparent'
                    : 'bg-tab-inactive/60 text-foreground-muted hover:bg-hover hover:text-foreground border-t-2 border-t-transparent'
          } ${draggedPath === f.path ? 'opacity-50' : ''}`}
          title={`${f.path}${f.isDirty ? ' • Modified' : ''}${isPinned ? ' • Pinned' : ''}${
            f.aiStatus === 'creating'
              ? ' • AI creating'
              : f.aiStatus === 'editing'
                ? ' • AI editing'
                : f.aiStatus === 'pending-review'
                  ? ' • AI changes ready for review'
                  : ''
          }`}
        >
          {isDropBefore && (
            <span className="pointer-events-none absolute left-0 top-0 bottom-0 w-0.5 bg-accent-blue z-10" />
          )}
          {isDropAfter && (
            <span className="pointer-events-none absolute right-0 top-0 bottom-0 w-0.5 bg-accent-blue z-10" />
          )}

          <span className="flex-shrink-0" style={{ color: iconCfg.color }}>
            <IconComp className="w-3.5 h-3.5" />
          </span>

          <span className="truncate flex-1 font-medium">{f.name}</span>

          {(f.aiStatus === 'creating' || f.aiStatus === 'editing') && (
            <Loader2
              className="flex-shrink-0 w-3 h-3 text-[#7dd3fc] animate-spin"
              aria-label={f.aiStatus === 'creating' ? 'AI creating file' : 'AI editing file'}
            />
          )}

          {f.aiStatus === 'pending-review' && (
            <span
              className="flex-shrink-0 w-2 h-2 rounded-full bg-[#3fd4a5]"
              aria-label="AI changes pending review"
              title="AI changes ready to accept or reject"
            />
          )}

          {f.isDirty && !f.aiStatus && (
            <span
              className="flex-shrink-0 text-warning text-xs leading-none"
              aria-label="Unsaved changes"
              title="Unsaved changes"
            >
              ●
            </span>
          )}

          {isPinned ? (
            <button
              type="button"
              className="w-5 h-5 rounded hover:bg-foreground/10 flex items-center justify-center text-accent-blue flex-shrink-0 transition-colors"
              onClick={e => {
                e.stopPropagation()
                workspace.togglePinFile?.(f.path)
              }}
              title="Unpin Tab"
              aria-label={`Unpin ${f.name}`}
            >
              <Pin className="w-3 h-3" />
            </button>
          ) : (
            <button
              type="button"
              data-testid="editor-tab-close"
              className={`w-5 h-5 rounded hover:bg-foreground/10 flex items-center justify-center flex-shrink-0 transition-opacity ${
                isTabActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
              }`}
              onClick={e => {
                e.stopPropagation()
                onCloseTab(f.path)
              }}
              title="Close (Ctrl+W)"
              aria-label={`Close ${f.name}`}
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {showPinnedDivider && (
          <div
            data-testid="pinned-tabs-separator"
            aria-hidden="true"
            className="h-5 w-[2px] bg-accent-blue/40 mx-1 flex-shrink-0 rounded-full"
          />
        )}
      </React.Fragment>
    )
  }

  const targetFile = contextMenu?.file ?? null
  const targetIndex = targetFile ? openFiles.findIndex(f => f.path === targetFile.path) : -1
  const hasTabsToRight =
    targetIndex !== -1 && openFiles.slice(targetIndex + 1).some(f => !f.isPinned)
  const hasOtherCloseableTabs =
    targetFile !== null && openFiles.some(f => f.path !== targetFile.path && !f.isPinned)
  const hasSavedCloseableTabs = openFiles.some(f => !f.isDirty && !f.isPinned)

  return (
    <div className="relative flex h-9 min-w-0 w-full items-center bg-secondary border-b border-border select-none">
      {/* Left overflow scroll button */}
      {canScrollLeft && (
        <button
          type="button"
          onClick={() => scrollByAmount(-160)}
          className="flex h-full w-6 flex-shrink-0 items-center justify-center bg-secondary/95 border-r border-border text-foreground-muted hover:text-foreground hover:bg-hover transition-colors z-10"
          title="Scroll Tabs Left"
          aria-label="Scroll tabs left"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Horizontally scrollable tabs list */}
      <div
        ref={scrollContainerRef}
        role="tablist"
        aria-label="Open files"
        onScroll={updateScrollState}
        onWheel={handleWheel}
        className="flex flex-1 min-w-0 h-full items-center overflow-x-auto rustor-tab-scrollbar scroll-smooth"
      >
        {openFiles.map((f, index) => renderTab(f, index))}
      </div>

      {/* Right overflow scroll button */}
      {canScrollRight && (
        <button
          type="button"
          onClick={() => scrollByAmount(160)}
          className="flex h-full w-6 flex-shrink-0 items-center justify-center bg-secondary/95 border-l border-border text-foreground-muted hover:text-foreground hover:bg-hover transition-colors z-10"
          title="Scroll Tabs Right"
          aria-label="Scroll tabs right"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Right-side Tab Actions: New File + Open Editors Dropdown */}
      <div className="flex h-full flex-shrink-0 items-center gap-0.5 px-1.5 border-l border-border bg-secondary">
        {onRun && (
          <button
            type="button"
            className="flex h-6 items-center justify-center gap-1 rounded px-1.5 text-xs text-foreground-muted transition-colors hover:bg-hover hover:text-foreground"
            title="Run Code (Ctrl+F5)"
            aria-label="Run Code"
            onClick={onRun}
          >
            <Play className="h-3.5 w-3.5" />
            <span>Run</span>
          </button>
        )}
        <button
          type="button"
          className="flex items-center justify-center w-6 h-6 rounded hover:bg-hover transition-colors text-foreground-muted hover:text-foreground"
          title="New File (Ctrl+N)"
          aria-label="New File"
          onClick={() => {
            workspace.createUntitledFile?.()
          }}
        >
          <Plus className="w-3.5 h-3.5" />
        </button>

        <button
          ref={dropdownButtonRef}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={isDropdownOpen}
          aria-label="Open Editors"
          title={`Open Editors (${openFiles.length})`}
          onClick={() => {
            setIsDropdownOpen(prev => {
              const next = !prev
              if (next) {
                setDropdownFilter('')
                const activeIdx = openFiles.findIndex(f => f.path === activeFilePath)
                setDropdownIndex(activeIdx >= 0 ? activeIdx : 0)
              }
              return next
            })
          }}
          className={`flex items-center gap-1 h-6 px-1.5 rounded text-xs transition-colors ${
            isDropdownOpen
              ? 'bg-hover text-foreground'
              : hasOverflow
                ? 'bg-accent-blue/15 text-accent-blue hover:bg-accent-blue/25'
                : 'text-foreground-muted hover:bg-hover hover:text-foreground'
          }`}
        >
          <ChevronDown className="w-3.5 h-3.5" />
          {hasOverflow && (
            <span className="text-[10px] font-semibold leading-none">{openFiles.length}</span>
          )}
        </button>
      </div>

      {/* Open Editors Dropdown Menu */}
      {isDropdownOpen && (
        <div
          ref={dropdownRef}
          role="dialog"
          aria-label="Open Editors List"
          className="absolute right-1.5 top-full mt-1 z-50 w-72 rounded-md border border-border bg-secondary shadow-2xl overflow-hidden"
        >
          <div className="p-1.5 border-b border-border bg-tertiary/50">
            <input
              type="text"
              autoFocus
              value={dropdownFilter}
              onChange={e => {
                setDropdownFilter(e.target.value)
                setDropdownIndex(0)
              }}
              onKeyDown={e => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault()
                  setDropdownIndex(prev =>
                    Math.min(prev + 1, Math.max(0, filteredDropdownFiles.length - 1))
                  )
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault()
                  setDropdownIndex(prev => Math.max(prev - 1, 0))
                } else if (e.key === 'Enter') {
                  e.preventDefault()
                  const chosen = filteredDropdownFiles[dropdownIndex]
                  if (chosen) {
                    onSelectTab(chosen.path)
                    setIsDropdownOpen(false)
                  }
                } else if (e.key === 'Escape') {
                  e.preventDefault()
                  setIsDropdownOpen(false)
                }
              }}
              placeholder="Filter open editors..."
              aria-label="Filter open editors"
              className="w-full px-2 py-1 text-xs bg-tertiary border border-border rounded text-foreground outline-none focus:border-border-focus"
            />
          </div>

          <div role="listbox" aria-label="Open editor tabs" className="max-h-72 overflow-y-auto py-1">
            {filteredDropdownFiles.length === 0 ? (
              <div className="px-3 py-3 text-center text-xs text-foreground-muted">
                No matching open editors
              </div>
            ) : (
              filteredDropdownFiles.map((f, idx) => {
                const isSelected = f.path === activeFilePath
                const isFocused = idx === dropdownIndex
                const iconCfg = getFileIcon(f.name)
                const IconComp = iconCfg.icon
                const dirLabel = getDirectoryLabel(f.path, f.isUntitled)

                return (
                  <div
                    key={f.path}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setDropdownIndex(idx)}
                    onClick={() => {
                      onSelectTab(f.path)
                      setIsDropdownOpen(false)
                    }}
                    className={`group flex items-center gap-2 px-2.5 py-1.5 text-xs cursor-pointer transition-colors ${
                      isFocused
                        ? 'bg-hover text-foreground'
                        : isSelected
                          ? 'bg-primary-selected/60 text-foreground'
                          : 'text-foreground-muted hover:bg-hover hover:text-foreground'
                    }`}
                  >
                    <span className="flex-shrink-0" style={{ color: iconCfg.color }}>
                      <IconComp className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-medium text-foreground">{f.name}</span>
                        {f.isPinned && <Pin className="w-2.5 h-2.5 text-accent-blue flex-shrink-0" />}
                      </div>
                      {dirLabel && (
                        <div className="truncate text-[10px] text-foreground-muted">{dirLabel}</div>
                      )}
                    </div>
                    {f.isDirty && (
                      <span className="text-warning text-xs flex-shrink-0" title="Unsaved changes">
                        ●
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation()
                        onCloseTab(f.path)
                      }}
                      title={`Close ${f.name}`}
                      aria-label={`Close ${f.name} from list`}
                      className="p-0.5 rounded hover:bg-foreground/10 opacity-0 group-hover:opacity-100 transition-opacity text-foreground-muted hover:text-foreground"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}

      {/* Right-Click Tab Context Menu */}
      {contextMenu && targetFile && (
        <div
          ref={contextMenuRef}
          role="menu"
          aria-label="Tab Context Menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="fixed z-[65] min-w-[210px] rounded-md border border-border bg-secondary py-1 shadow-2xl text-xs"
        >
          <TabMenuItem
            label="Close"
            shortcut="Ctrl+W"
            onClick={() => {
              setContextMenu(null)
              onCloseTab(targetFile.path)
            }}
          />
          <TabMenuItem
            label="Close Others"
            disabled={!hasOtherCloseableTabs}
            onClick={() => {
              setContextMenu(null)
              void workspace.closeOtherFiles?.(targetFile.path)
            }}
          />
          <TabMenuItem
            label="Close to the Right"
            disabled={!hasTabsToRight}
            onClick={() => {
              setContextMenu(null)
              void workspace.closeFilesToRight?.(targetFile.path)
            }}
          />
          <TabMenuItem
            label="Close Saved"
            disabled={!hasSavedCloseableTabs}
            onClick={() => {
              setContextMenu(null)
              void workspace.closeSavedFiles?.()
            }}
          />
          <TabMenuItem
            label="Close All"
            shortcut="Ctrl+K W"
            onClick={() => {
              setContextMenu(null)
              void workspace.closeAllFiles?.()
            }}
          />

          <div role="separator" className="my-1 h-px bg-border" />

          <TabMenuItem
            label={targetFile.isPinned ? 'Unpin' : 'Pin'}
            icon={
              targetFile.isPinned ? (
                <PinOff className="w-3.5 h-3.5" />
              ) : (
                <Pin className="w-3.5 h-3.5" />
              )
            }
            onClick={() => {
              setContextMenu(null)
              workspace.togglePinFile?.(targetFile.path)
            }}
          />

          <div role="separator" className="my-1 h-px bg-border" />

          <TabMenuItem
            label="Copy File Path"
            icon={<Copy className="w-3.5 h-3.5" />}
            disabled={Boolean(targetFile.isUntitled)}
            onClick={() => {
              setContextMenu(null)
              void handleCopyPath(targetFile.path)
            }}
          />
          <TabMenuItem
            label="Reveal in Explorer"
            icon={<ExternalLink className="w-3.5 h-3.5" />}
            disabled={Boolean(targetFile.isUntitled)}
            onClick={() => {
              setContextMenu(null)
              void handleRevealInExplorer(targetFile)
            }}
          />
        </div>
      )}
    </div>
  )
}

function TabMenuItem({
  label,
  shortcut,
  icon,
  disabled = false,
  onClick,
}: {
  label: string
  shortcut?: string
  icon?: React.ReactNode
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      aria-disabled={disabled}
      onClick={() => {
        if (!disabled) onClick()
      }}
      className={`flex w-full items-center gap-2 px-3 py-1.5 text-left transition-colors ${
        disabled
          ? 'opacity-45 cursor-not-allowed text-foreground-muted'
          : 'text-foreground hover:bg-hover cursor-pointer'
      }`}
    >
      <span className="w-4 h-4 flex items-center justify-center text-foreground-muted flex-shrink-0">
        {icon}
      </span>
      <span className="flex-1">{label}</span>
      {shortcut && <span className="text-[11px] text-foreground-muted ml-4">{shortcut}</span>}
    </button>
  )
}

export default EditorTabBar
