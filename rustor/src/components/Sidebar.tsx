import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { 
  ChevronRight, 
  ChevronDown, 
  MoreVertical, 
  Search, 
  X, 
  BugPlay,
  FilePlus2,
  FolderPlus, 
  RefreshCw,
  Zap,
  Plug,
  Server,
  Globe,
  GitBranch,
  GitCommit,
  GitPullRequest,
  CheckSquare,
  MinusSquare,
  Puzzle,
  Settings,
  Layout,
  ArrowUpDown,
  Folder,
  RotateCcw,
  Minimize,
  File,
  Edit,
  Copy,
  ExternalLink,
  Trash2,
  ArrowRight,
  SplitSquareVertical,
  Eye,
  FileCode2,
  FolderOpen,
  FileSymlink,
  RefreshCcw,
  Home,
  Loader2,
  Maximize2,
  Minus,
  Plus,
  Sparkles,
} from 'lucide-react'
import { useWorkspaceStore } from '../store/workspace'
import { useAIStore } from '../store/ai'
import { useUIStore } from '../store/ui'
import { FileNode, OpenFile } from '../store/workspace'
import { open } from '@tauri-apps/plugin-dialog'
import { useToast } from './Toast'
import { getFileIcon, getFolderIcon, getFolderIconColor } from '../utils/fileIcons'
import { editorController } from '../services/editorController'
import ExtensionsView from './ExtensionsView.jsx'

const handleOpenFolder = async (_e?: React.MouseEvent) => {
  const folder = await open({
    directory: true,
    multiple: false,
    title: 'Open Folder',
  })

  if (folder) {
    const folderPath = folder as string
    const { openFolder } = useWorkspaceStore.getState()
    openFolder(folderPath)
  }
}

interface SidebarProps {
  className?: string
  onOpenSettings?: () => void
}

// Git status types
type GitStatus = 'added' | 'modified' | 'deleted' | 'untracked' | 'ignored' | 'staged' | 'conflicted' | 'renamed' | ''

const gitStatusColors: Record<GitStatus, string> = {
  added: 'text-success',
  modified: 'text-warning',
  deleted: 'text-error',
  untracked: 'text-foreground-muted',
  ignored: 'text-foreground-muted',
  staged: 'text-success',
  conflicted: 'text-error',
  renamed: 'text-accent-blue',
  '': '',
}

const gitStatusBadges: Record<GitStatus, React.ReactNode> = {
  added: <span className="text-success text-[10px] font-medium px-1.5 py-0.5 rounded bg-success/10 border border-success/20">A</span>,
  modified: <span className="text-warning text-[10px] font-medium px-1.5 py-0.5 rounded bg-warning/10 border border-warning/20">M</span>,
  deleted: <span className="text-error text-[10px] font-medium px-1.5 py-0.5 rounded bg-error/10 border border-error/20">D</span>,
  untracked: <span className="text-foreground-muted text-[10px] font-medium px-1.5 py-0.5 rounded bg-foreground-muted/10 border border-foreground-muted/20">U</span>,
  ignored: <span className="text-foreground-muted text-[10px] font-medium px-1.5 py-0.5 rounded bg-foreground-muted/10 border border-foreground-muted/20">I</span>,
  staged: <span className="text-success text-[10px] font-medium px-1.5 py-0.5 rounded bg-success/10 border border-success/20">S</span>,
  conflicted: <span className="text-error text-[10px] font-medium px-1.5 py-0.5 rounded bg-error/10 border border-error/20">!</span>,
  renamed: <span className="text-accent-blue text-[10px] font-medium px-1.5 py-0.5 rounded bg-accent-blue/10 border border-accent-blue/20">R</span>,
  '': null,
}

const joinPath = (parentPath: string, name: string) => {
  const separator = parentPath.includes('\\') ? '\\' : '/'
  return `${parentPath.replace(/[\\/]+$/, '')}${separator}${name}`
}

// ===========================================
// VS Code Style File Tree Node Component
// ===========================================
interface FileTreeNodeProps {
  node: FileNode
  depth?: number
  selectedPath?: string | null
  previewPath?: string | null
  onSelect: (path: string, isPreview: boolean) => void
  onOpen: (path: string) => void
  onRename: (path: string, newName: string) => Promise<void>
  onDelete: (path: string) => Promise<void>
  onCreateFile: (parentPath: string, name: string) => Promise<void>
  onCreateFolder: (parentPath: string, name: string) => Promise<void>
  onRevealInExplorer: (path: string) => Promise<void>
  onCopyPath: (path: string) => void
  onCopyRelativePath: (path: string) => void
  onOpenToSide: (path: string) => void
  onToggleCompactFolders: () => void
  compactFolders: boolean
}

const FileTreeNode = React.memo(function FileTreeNode({
  node,
  depth = 0,
  selectedPath,
  previewPath,
  onSelect,
  onOpen,
  onRename,
  onDelete,
  onCreateFile,
  onCreateFolder,
  onRevealInExplorer,
  onCopyPath,
  onCopyRelativePath,
  onOpenToSide,
  onToggleCompactFolders,
  compactFolders,
}: FileTreeNodeProps) {
  const [isRenaming, setIsRenaming] = useState(false)
  const [renameValue, setRenameValue] = useState(node.name)
  const [showContextMenu, setShowContextMenu] = useState<{ x: number; y: number } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const nodeRef = useRef<HTMLDivElement>(null)

  const hasChildren = node.isDirectory && (node.children || []).length > 0
  const isExpanded = node.expanded || false
  const isSelected = selectedPath === node.path
  const isPreview = previewPath === node.path && !isSelected

  // VS Code style indentation: 12px base + 20px per level
  const indent = 12 + depth * 20

  const handleExpand = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()
    e.preventDefault()
    onSelect(node.path, false)
    // Toggle expansion is handled by the store
    // We'll dispatch an event or call a function to toggle
    window.dispatchEvent(new CustomEvent('explorer:toggle-folder', { detail: { path: node.path } }))
  }, [node.path, onSelect])

  const handleClick = useCallback((e: React.MouseEvent) => {
    if (e.detail === 2) {
      // Double click - open permanently
      if (!node.isDirectory) {
        onOpen(node.path)
      }
    } else {
      // Single click - preview (highlight)
      onSelect(node.path, true)
    }
  }, [node.isDirectory, node.path, onOpen, onSelect])

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    onSelect(node.path, false)
    setShowContextMenu({ x: e.clientX, y: e.clientY })
  }, [node.path, onSelect, setShowContextMenu])

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (isRenaming) {
      if (e.key === 'Enter') {
        handleRenameConfirm()
      } else if (e.key === 'Escape') {
        handleRenameCancel()
      }
      return
    }

    switch (e.key) {
      case 'Enter':
        if (!node.isDirectory) {
          onOpen(node.path)
        } else {
          window.dispatchEvent(new CustomEvent('explorer:toggle-folder', { detail: { path: node.path } }))
        }
        break
      case 'ArrowRight':
        if (node.isDirectory && !isExpanded) {
          e.preventDefault()
          window.dispatchEvent(new CustomEvent('explorer:toggle-folder', { detail: { path: node.path } }))
        }
        break
      case 'ArrowLeft':
        if (node.isDirectory && isExpanded) {
          e.preventDefault()
          window.dispatchEvent(new CustomEvent('explorer:toggle-folder', { detail: { path: node.path } }))
        } else if (depth > 0) {
          e.preventDefault()
          // Focus parent - handled by parent component
          window.dispatchEvent(new CustomEvent('explorer:focus-parent', { detail: { path: node.path } }))
        }
        break
      case 'F2':
        e.preventDefault()
        handleRenameStart()
        break
      case 'Delete':
        e.preventDefault()
        handleDelete()
        break
      case 'a':
        if (e.ctrlKey || e.metaKey) {
          // Select all - not implemented yet
        }
        break
    }
  }, [node, isExpanded, depth, isRenaming, onOpen])

  const handleRenameStart = () => {
    setRenameValue(node.name)
    setIsRenaming(true)
    setTimeout(() => inputRef.current?.focus(), 0)
    setTimeout(() => inputRef.current?.select(), 0)
  }

  const handleRenameConfirm = async () => {
    if (renameValue.trim() && renameValue !== node.name) {
      try {
        await onRename(node.path, renameValue.trim())
      } catch (err) {
        console.error('Rename failed:', err)
      }
    }
    setIsRenaming(false)
  }

  const handleRenameCancel = () => {
    setRenameValue(node.name)
    setIsRenaming(false)
  }

  const handleDelete = async () => {
    if (window.confirm(`Delete ${node.name}?`)) {
      try {
        await onDelete(node.path)
      } catch (err) {
        console.error('Delete failed:', err)
      }
    }
  }

  const handleNewFile = async () => {
    const name = prompt('New file name:')
    if (name) {
      try {
        await onCreateFile(node.path, name)
      } catch (err) {
        console.error('Create file failed:', err)
      }
    }
  }

  const handleNewFolder = async () => {
    const name = prompt('New folder name:')
    if (name) {
      try {
        await onCreateFolder(node.path, name)
      } catch (err) {
        console.error('Create folder failed:', err)
      }
    }
  }

  const handleContextMenuAction = (action: string) => {
    switch (action) {
      case 'open':
        onOpen(node.path)
        break
      case 'openToSide':
        onOpenToSide(node.path)
        break
      case 'rename':
        handleRenameStart()
        break
      case 'copyPath':
        onCopyPath(node.path)
        break
      case 'copyRelativePath':
        onCopyRelativePath(node.path)
        break
      case 'reveal':
        onRevealInExplorer(node.path)
        break
      case 'delete':
        handleDelete()
        break
      case 'newFile':
        handleNewFile()
        break
      case 'newFolder':
        handleNewFolder()
        break
      case 'collapseFolder':
        window.dispatchEvent(new CustomEvent('explorer:toggle-folder', { detail: { path: node.path } }))
        break
      case 'toggleCompactFolders':
        onToggleCompactFolders()
        break
    }
    setShowContextMenu(null)
  }

  // Calculate relative path for copy relative path
  const getRelativePath = (path: string) => {
    const { rootPath } = useWorkspaceStore.getState()
    if (rootPath && path.startsWith(rootPath)) {
      return path.slice(rootPath.length + 1)
    }
    return path
  }

  const folderIcon = getFolderIcon(node.name, isExpanded)
  const folderColor = getFolderIconColor(node.name)
  const fileIconConfig = getFileIcon(node.name)
  const FileIcon = fileIconConfig.icon

  return (
    <div className="select-none" ref={nodeRef}>
      <div
        className={`
          flex items-center gap-1 px-2 py-1.5 rounded transition-colors tree-node
          ${isSelected ? 'bg-primary-selected' : ''}
          ${isPreview ? 'bg-primary-hover' : ''}
          ${!isSelected && !isPreview ? 'hover:bg-hover' : ''}
        `}
        style={{ paddingLeft: `${indent}px` }}
        onClick={handleClick}
        onContextMenu={handleContextMenu}
        onKeyDown={handleKeyDown}
        tabIndex={0}
        role="treeitem"
        aria-selected={isSelected}
        aria-expanded={node.isDirectory ? isExpanded : undefined}
        aria-level={depth + 1}
      >
        {node.isDirectory ? (
          <>
            <button
              className={`
                p-0.5 text-foreground-muted hover:text-foreground transition-colors btn-icon flex-shrink-0
                ${hasChildren ? '' : 'invisible'}
              `}
              onClick={handleExpand}
              aria-label={isExpanded ? 'Collapse folder' : 'Expand folder'}
              disabled={!hasChildren}
            >
              <ChevronRight 
                className={`w-4 h-4 tree-chevron ${isExpanded ? 'expanded' : ''}`} 
              />
            </button>
            <span className="flex-shrink-0" style={{ color: folderColor }}>
              {React.createElement(folderIcon, { className: "w-4 h-4", key: "folder-icon" })}
            </span>
          </>
        ) : (
          <>
            <span className="w-6 flex-shrink-0" />
            <span className="flex-shrink-0" style={{ color: fileIconConfig.color }}>
              <FileIcon className="w-4 h-4" />
            </span>
          </>
        )}
        {isRenaming ? (
          <input
            ref={inputRef}
            type="text"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onBlur={handleRenameConfirm}
            onKeyDown={handleKeyDown}
            className="flex-1 px-1 py-0.5 text-sm bg-tertiary border border-border-focus rounded outline-none focus-ring min-w-[100px]"
            autoFocus
          />
        ) : (
          <span
            className={`flex-1 truncate text-sm font-medium ${gitStatusColors[node.gitStatus || '']} ${isSelected ? 'text-foreground' : ''}`}
            title={node.path}
          >
            {node.name}
            {node.gitStatus && (
              <span className="ml-1 flex-shrink-0">
                {gitStatusBadges[node.gitStatus]}
              </span>
            )}
          </span>
        )}
      </div>
      <AnimatePresence>
        {node.isDirectory && isExpanded && node.children && (
          <motion.div
            key="children"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300, duration: 0.15 }}
            className="overflow-hidden"
          >
            {node.children.map(child => (
              <FileTreeNode
                key={child.path}
                node={child}
                depth={depth + 1}
                selectedPath={selectedPath}
                previewPath={previewPath}
                onSelect={onSelect}
                onOpen={onOpen}
                onRename={onRename}
                onDelete={onDelete}
                onCreateFile={onCreateFile}
                onCreateFolder={onCreateFolder}
                onRevealInExplorer={onRevealInExplorer}
                onCopyPath={onCopyPath}
                onCopyRelativePath={onCopyRelativePath}
                onOpenToSide={onOpenToSide}
                onToggleCompactFolders={onToggleCompactFolders}
                compactFolders={compactFolders}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      {showContextMenu && (
        <ContextMenu
          x={showContextMenu.x}
          y={showContextMenu.y}
          node={{
            path: node.path,
            name: node.name,
            isDirectory: node.isDirectory,
          }}
          onClose={() => setShowContextMenu(null)}
          onAction={handleContextMenuAction}
          onRename={handleRenameStart}
          getRelativePath={getRelativePath}
        />
      )}
    </div>
  )
})

// Context Menu Component (VS Code Style)
interface ContextMenuProps {
  x: number
  y: number
  node: {
    path: string
    name: string
    isDirectory: boolean
  } | null
  onClose: () => void
  onAction: (action: string) => void
  onRename: () => void
  getRelativePath: (path: string) => string
}

const ContextMenu = ({ x, y, node, onClose, onAction, onRename, getRelativePath }: ContextMenuProps) => {
  const menuRef = useRef<HTMLDivElement>(null)
  const [isRenameOpen, setIsRenameOpen] = useState(false)
  const [renameValue, setRenameValue] = useState('')

  useEffect(() => {
    if (menuRef.current) {
      const rect = menuRef.current.getBoundingClientRect()
      const viewportWidth = window.innerWidth
      const viewportHeight = window.innerHeight
      
      let adjustedX = x
      let adjustedY = y
      
      if (adjustedX + rect.width > viewportWidth) {
        adjustedX = viewportWidth - rect.width - 10
      }
      if (adjustedY + rect.height > viewportHeight) {
        adjustedY = viewportHeight - rect.height - 10
      }
      
      menuRef.current.style.left = `${Math.max(10, adjustedX)}px`
      menuRef.current.style.top = `${Math.max(10, adjustedY)}px`
    }
  }, [x, y])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    
    document.addEventListener('click', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    
    return () => {
      document.removeEventListener('click', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose])

  if (!node) return null

  const isDirectory = node.isDirectory
  const relativePath = getRelativePath(node.path)

  return (
    <motion.div
      ref={menuRef}
      initial={{ opacity: 0, scale: 0.95, y: -4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: -4 }}
      transition={{ duration: 0.1, ease: 'easeOut' }}
      className="fixed z-50 bg-secondary border border-border rounded-lg shadow-lg min-w-[220px] py-1 context-menu-enter"
      role="menu"
    >
      {!isDirectory && (
        <>
          <MenuItem icon={<File className="w-4 h-4" />} label="Open" onClick={() => onAction('open')} />
          <MenuItem icon={<SplitSquareVertical className="w-4 h-4" />} label="Open to the Side" onClick={() => onAction('openToSide')} shortcut="Ctrl+\\" />
          <MenuDivider />
        </>
      )}

      {isDirectory && (
        <>
          <MenuItem icon={<FileCode2 className="w-4 h-4" />} label="New File" onClick={() => onAction('newFile')} shortcut="Ctrl+N" />
          <MenuItem icon={<FolderPlus className="w-4 h-4" />} label="New Folder" onClick={() => onAction('newFolder')} />
          <MenuDivider />
        </>
      )}

      <MenuItem icon={<Edit className="w-4 h-4" />} label="Rename" onClick={onRename} shortcut="F2" />
      <MenuDivider />
      <MenuItem icon={<Copy className="w-4 h-4" />} label="Copy Path" onClick={() => onAction('copyPath')} shortcut="Ctrl+Shift+C" />
      <MenuItem icon={<Copy className="w-4 h-4" />} label="Copy Relative Path" onClick={() => onAction('copyRelativePath')} shortcut="Ctrl+Shift+R" />
      <MenuItem icon={<ExternalLink className="w-4 h-4" />} label="Reveal in File Explorer" onClick={() => onAction('reveal')} />
      <MenuDivider />
      {isDirectory && (
        <>
          <MenuItem icon={<ChevronRight className="w-4 h-4" />} label="Collapse Folder" onClick={() => onAction('collapseFolder')} />
          <MenuDivider />
        </>
      )}
      <MenuItem icon={<Trash2 className="w-4 h-4" />} label="Delete" onClick={() => onAction('delete')} className="text-error" shortcut="Delete" />
    </motion.div>
  )
}

const MenuItem = ({ icon, label, onClick, shortcut, className = '' }: { 
  icon: React.ReactNode
  label: string
  onClick: () => void
  shortcut?: string
  className?: string
}) => (
  <button
    role="menuitem"
    onClick={onClick}
    className={`w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-hover transition-colors ${className}`}
  >
    <span className="w-4 h-4 flex-shrink-0">{icon}</span>
    <span className="flex-1">{label}</span>
    {shortcut && <span className="text-foreground-muted text-xs font-medium px-2 py-0.5 bg-tertiary rounded">{shortcut}</span>}
  </button>
)

const MenuDivider = () => (
  <div className="h-px bg-border mx-2 my-1" />
)

// Source Control Component
const SourceControlComponent = () => {
  const { rootPath, openFile, refreshFileTree } = useWorkspaceStore()
  const { showToast } = useToast()
  const [changes, setChanges] = useState<
    Array<{
      path: string
      status: 'staged' | 'unstaged'
      gitStatus: GitStatus
    }>
  >([])
  const [commitMessage, setCommitMessage] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isGeneratingMsg, setIsGeneratingMsg] = useState(false)
  const [isRepoMissing, setIsRepoMissing] = useState(false)
  const [branch, setBranch] = useState('main')
  const [branches, setBranches] = useState<Array<{ name: string; isCurrent: boolean }>>([])
  const [showBranchMenu, setShowBranchMenu] = useState(false)
  const [newBranchName, setNewBranchName] = useState('')
  const [commits, setCommits] = useState<
    Array<{ id: string; shortId: string; summary: string; author: string; timestamp: number }>
  >([])
  const [showHistory, setShowHistory] = useState(false)
  const [expandedDiffKey, setExpandedDiffKey] = useState<string | null>(null)
  const [diffTextByKey, setDiffTextByKey] = useState<Record<string, string>>({})

  const fetchGitStatus = useCallback(async () => {
    if (!rootPath) return
    try {
      setIsLoading(true)
      const status = await invoke<Array<{ path: string; status: string; gitStatus: string }>>(
        'git_status',
        { repoPath: rootPath }
      )
      setIsRepoMissing(false)
      setChanges(
        (status ?? []).map(s => ({
          path: s.path,
          status: s.status === 'staged' ? 'staged' : 'unstaged',
          gitStatus: s.gitStatus as GitStatus,
        }))
      )

      const branchName = await invoke<string>('git_branch', { repoPath: rootPath }).catch(
        () => 'main'
      )
      setBranch(branchName || 'main')

      const branchList = await invoke<Array<{ name: string; isCurrent: boolean }>>(
        'git_branches',
        { repoPath: rootPath }
      ).catch(() => [])
      if (Array.isArray(branchList)) setBranches(branchList)

      const logList = await invoke<
        Array<{ id: string; shortId: string; summary: string; author: string; timestamp: number }>
      >('git_log', { repoPath: rootPath, limit: 15 }).catch(() => [])
      if (Array.isArray(logList)) setCommits(logList)
    } catch (err) {
      const msg = String(err)
      if (/not found|could not find repository|not a git/i.test(msg)) {
        setIsRepoMissing(true)
        setChanges([])
        setCommits([])
      } else {
        console.error('Failed to fetch git status:', err)
      }
    } finally {
      setIsLoading(false)
    }
  }, [rootPath])

  useEffect(() => {
    void fetchGitStatus()
    const unlisten = listen('file-changed', () => void fetchGitStatus())
    return () => {
      void unlisten.then(fn => fn())
    }
  }, [fetchGitStatus])

  const handleInitRepo = async () => {
    if (!rootPath) return
    try {
      await invoke('git_init', { repoPath: rootPath })
      showToast({ type: 'success', title: 'Initialized Git repository' })
      await fetchGitStatus()
    } catch (err) {
      showToast({ type: 'error', title: 'Git init failed', message: String(err) })
    }
  }

  const handleSwitchBranch = async (name: string, create = false) => {
    if (!rootPath || !name.trim()) return
    try {
      await invoke('git_switch_branch', {
        repoPath: rootPath,
        branchName: name.trim(),
        create,
      })
      setShowBranchMenu(false)
      setNewBranchName('')
      showToast({
        type: 'success',
        title: create ? 'Created & switched branch' : 'Switched branch',
        message: name.trim(),
      })
      await refreshFileTree()
      await fetchGitStatus()
    } catch (err) {
      showToast({ type: 'error', title: 'Branch switch failed', message: String(err) })
    }
  }

  const toggleFileDiff = async (path: string, isStaged: boolean) => {
    if (!rootPath) return
    const key = `${isStaged ? 'staged' : 'unstaged'}:${path}`
    if (expandedDiffKey === key) {
      setExpandedDiffKey(null)
      return
    }
    setExpandedDiffKey(key)
    try {
      const diff = await invoke<string>('get_git_diff', {
        path: rootPath,
        filePath: path,
        staged: isStaged,
      })
      setDiffTextByKey(prev => ({ ...prev, [key]: diff || '(No textual diff)' }))
    } catch (err) {
      setDiffTextByKey(prev => ({ ...prev, [key]: `Failed to load diff: ${String(err)}` }))
    }
  }

  const handleOpenRepoFile = (relPath: string) => {
    if (!rootPath) return
    void openFile(joinPath(rootPath, relPath))
  }

  const handleGenerateCommitMessage = async () => {
    if (!rootPath || isGeneratingMsg) return
    setIsGeneratingMsg(true)
    try {
      const hasStaged = changes.some(c => c.status === 'staged')
      const diff = await invoke<string>('get_git_diff', {
        path: rootPath,
        filePath: '',
        staged: hasStaged,
      })
      const summary =
        diff && diff.trim()
          ? diff
          : changes.map(c => `${c.gitStatus || c.status}: ${c.path}`).join('\n')
      const generated = await useAIStore.getState().generateCommitMessage(summary)
      if (generated) {
        setCommitMessage(generated)
      }
    } catch (err) {
      showToast({
        type: 'error',
        title: 'AI commit message failed',
        message: err instanceof Error ? err.message : String(err),
      })
    } finally {
      setIsGeneratingMsg(false)
    }
  }

  const stageFile = async (path: string) => {
    try {
      await invoke('git_add', { repoPath: rootPath, paths: [path] })
      showToast({ type: 'success', title: 'Staged', message: path })
      await fetchGitStatus()
    } catch (err) {
      showToast({ type: 'error', title: 'Failed to stage', message: String(err) })
    }
  }

  const unstageFile = async (path: string) => {
    try {
      await invoke('git_reset', { repoPath: rootPath, paths: [path] })
      showToast({ type: 'success', title: 'Unstaged', message: path })
      await fetchGitStatus()
    } catch (err) {
      showToast({ type: 'error', title: 'Failed to unstage', message: String(err) })
    }
  }

  const unstageAll = async () => {
    try {
      await invoke('git_reset', { repoPath: rootPath, paths: ['.'] })
      showToast({ type: 'success', title: 'Unstaged all changes' })
      await fetchGitStatus()
    } catch (err) {
      showToast({ type: 'error', title: 'Failed to unstage all', message: String(err) })
    }
  }

  const stageAll = async () => {
    try {
      await invoke('git_add', { repoPath: rootPath, paths: ['.'] })
      showToast({ type: 'success', title: 'Staged all changes' })
      await fetchGitStatus()
    } catch (err) {
      showToast({ type: 'error', title: 'Failed to stage all', message: String(err) })
    }
  }

  const commit = async () => {
    if (!commitMessage.trim()) {
      showToast({ type: 'warning', title: 'Empty commit message' })
      return
    }
    try {
      if (!changes.some(c => c.status === 'staged') && changes.length > 0) {
        await invoke('git_add', { repoPath: rootPath, paths: ['.'] })
      }
      await invoke('git_commit', { repoPath: rootPath, message: commitMessage })
      showToast({ type: 'success', title: 'Committed successfully' })
      setCommitMessage('')
      setExpandedDiffKey(null)
      await fetchGitStatus()
    } catch (err) {
      showToast({ type: 'error', title: 'Commit failed', message: String(err) })
    }
  }

  const discardChanges = async (path: string) => {
    if (!window.confirm(`Discard changes to ${path}?`)) return
    try {
      await invoke('git_checkout', { repoPath: rootPath, paths: [path] })
      showToast({ type: 'success', title: 'Changes discarded', message: path })
      await refreshFileTree()
      await fetchGitStatus()
    } catch (err) {
      showToast({ type: 'error', title: 'Failed to discard', message: String(err) })
    }
  }

  const stagedChanges = changes.filter(c => c.status === 'staged')
  const unstagedChanges = changes.filter(c => c.status === 'unstaged')

  const renderDiffSnippet = (key: string) => {
    if (expandedDiffKey !== key) return null
    const raw = diffTextByKey[key]
    if (!raw) {
      return (
        <div className="mx-1 mb-1.5 rounded border border-border bg-primary p-2 text-[11px] text-foreground-muted">
          Loading diff...
        </div>
      )
    }
    return (
      <div
        data-testid="git-inline-diff"
        className="mx-1 mb-1.5 max-h-48 overflow-auto rounded border border-border bg-primary p-2 font-mono text-[10.5px] leading-relaxed"
      >
        {raw.split('\n').map((line, i) => {
          const cls = line.startsWith('+')
            ? 'bg-success/15 text-success'
            : line.startsWith('-')
              ? 'bg-error/15 text-error'
              : line.startsWith('@@')
                ? 'text-accent-blue'
                : 'text-foreground-secondary'
          return (
            <div key={i} className={`whitespace-pre px-1 ${cls}`}>
              {line || ' '}
            </div>
          )
        })}
      </div>
    )
  }

  if (!rootPath) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-secondary p-4 text-center text-foreground-muted">
        <GitBranch className="w-10 h-10 mb-3 opacity-35" />
        <p className="text-xs mb-3">Open a folder to manage Git source control.</p>
        <button
          type="button"
          onClick={() => void handleOpenFolder()}
          className="px-3 py-1.5 text-xs bg-accent-blue text-white rounded hover:bg-accent-blue-hover transition-colors"
        >
          Open Folder
        </button>
      </div>
    )
  }

  if (isRepoMissing) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-secondary p-4 text-center text-foreground-muted">
        <GitBranch className="w-10 h-10 mb-3 opacity-35" />
        <p className="text-xs mb-3">The open folder does not have a Git repository yet.</p>
        <button
          type="button"
          onClick={() => void handleInitRepo()}
          className="px-3 py-1.5 text-xs font-medium bg-accent-blue text-white rounded hover:bg-accent-blue-hover transition-colors"
        >
          Initialize Repository
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full bg-secondary" data-testid="source-control-panel">
      {/* Header + Branch Switcher */}
      <div className="relative flex items-center justify-between px-2.5 py-2 border-b border-border">
        <div className="flex items-center gap-1.5 min-w-0">
          <h3 className="text-[11px] font-semibold text-foreground-secondary uppercase tracking-wider shrink-0">
            SOURCE CONTROL
          </h3>
          <button
            type="button"
            aria-label="Switch Git Branch"
            onClick={() => setShowBranchMenu(prev => !prev)}
            className="flex items-center gap-1 truncate text-[10.5px] px-1.5 py-0.5 bg-accent-blue/15 text-accent-blue hover:bg-accent-blue/25 rounded transition-colors"
            title="Switch or create branch"
          >
            <GitBranch className="w-3 h-3 shrink-0" />
            <span className="truncate max-w-[100px]">{branch}</span>
            <ChevronDown className="w-2.5 h-2.5 shrink-0" />
          </button>
        </div>
        <button
          type="button"
          className="p-1 rounded hover:bg-hover transition-colors focus-ring shrink-0"
          onClick={() => void fetchGitStatus()}
          disabled={isLoading}
          title="Refresh Git Status"
          aria-label="Refresh Git Status"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-foreground-muted ${isLoading ? 'animate-spin' : ''}`} />
        </button>

        {showBranchMenu && (
          <div
            role="dialog"
            aria-label="Git Branches"
            className="absolute left-2 right-2 top-full mt-1 z-40 rounded-lg border border-border bg-secondary p-1.5 shadow-2xl space-y-1.5"
          >
            <form
              onSubmit={e => {
                e.preventDefault()
                if (newBranchName.trim()) {
                  void handleSwitchBranch(newBranchName, true)
                }
              }}
              className="flex items-center gap-1"
            >
              <input
                type="text"
                value={newBranchName}
                onChange={e => setNewBranchName(e.target.value)}
                placeholder="New branch name..."
                aria-label="New branch name"
                className="flex-1 min-w-0 px-2 py-1 text-xs bg-tertiary border border-border rounded outline-none focus:border-border-focus"
              />
              <button
                type="submit"
                disabled={!newBranchName.trim()}
                className="px-2 py-1 text-[11px] bg-accent-blue text-white rounded disabled:opacity-40"
              >
                Create
              </button>
            </form>
            {branches.length > 0 && (
              <div className="max-h-36 overflow-y-auto space-y-0.5 border-t border-border pt-1">
                {branches.map(b => (
                  <button
                    key={b.name}
                    type="button"
                    onClick={() => void handleSwitchBranch(b.name, false)}
                    className={`flex w-full items-center justify-between rounded px-2 py-1 text-xs transition-colors ${
                      b.isCurrent
                        ? 'bg-accent-blue/20 text-accent-blue font-medium'
                        : 'text-foreground hover:bg-hover'
                    }`}
                  >
                    <span className="truncate">{b.name}</span>
                    {b.isCurrent && <span className="text-[10px]">current</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Commit Input + AI Generate Button */}
      <div className="p-2 border-b border-border space-y-1.5">
        <div className="relative">
          <textarea
            value={commitMessage}
            onChange={e => setCommitMessage(e.target.value)}
            placeholder="Message (Ctrl+Enter to commit)"
            aria-label="Commit Message"
            onKeyDown={e => {
              if (e.ctrlKey && e.key === 'Enter') void commit()
            }}
            className="w-full px-2 py-1.5 pr-7 text-xs bg-tertiary border border-border rounded focus:border-border-focus outline-none min-h-[56px] resize-y"
            spellCheck={false}
          />
          <button
            type="button"
            onClick={() => void handleGenerateCommitMessage()}
            disabled={isGeneratingMsg || changes.length === 0}
            title="Generate commit message with AI"
            aria-label="Generate Commit Message with AI"
            className="absolute right-1.5 top-1.5 rounded p-1 text-foreground-muted hover:bg-hover hover:text-accent-blue disabled:opacity-40 transition-colors"
          >
            {isGeneratingMsg ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-accent-blue" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
        <button
          type="button"
          onClick={() => void commit()}
          disabled={!commitMessage.trim() || isLoading || changes.length === 0}
          className="flex w-full items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-accent-blue text-white rounded hover:bg-accent-blue-hover transition-colors disabled:opacity-50"
        >
          <GitCommit className="w-3.5 h-3.5" />
          <span>Commit</span>
        </button>
      </div>

      {/* Changes & History */}
      <div className="flex-1 overflow-y-auto p-1.5 space-y-2">
        {changes.length === 0 && !isLoading ? (
          <div className="flex flex-col items-center justify-center py-10 text-center text-foreground-muted">
            <GitBranch className="w-9 h-9 mb-2.5 opacity-30" />
            <p className="text-xs font-medium mb-0.5">No changes</p>
            <p className="text-[11px]">Working tree is clean</p>
          </div>
        ) : (
          <>
            {stagedChanges.length > 0 && (
              <div>
                <div className="flex items-center justify-between px-1.5 py-1 text-[10.5px] font-semibold text-foreground-secondary uppercase tracking-wider">
                  <span>Staged Changes ({stagedChanges.length})</span>
                  <button
                    type="button"
                    onClick={() => void unstageAll()}
                    className="p-0.5 text-foreground-muted hover:text-foreground rounded hover:bg-hover transition-colors"
                    title="Unstage All"
                    aria-label="Unstage All"
                  >
                    <MinusSquare className="w-3.5 h-3.5" />
                  </button>
                </div>
                {stagedChanges.map(change => {
                  const key = `staged:${change.path}`
                  return (
                    <div key={key}>
                      <div className="group flex items-center gap-1.5 px-1.5 py-1 hover:bg-hover rounded transition-colors">
                        <button
                          type="button"
                          onClick={() => void toggleFileDiff(change.path, true)}
                          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                          title="Click to toggle inline diff"
                        >
                          <span className="shrink-0">{gitStatusBadges[change.gitStatus]}</span>
                          <span className="truncate text-xs text-foreground">{change.path}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenRepoFile(change.path)}
                          className="p-1 text-foreground-muted hover:text-foreground rounded opacity-0 group-hover:opacity-100 transition-opacity"
                          title="Open File"
                          aria-label={`Open ${change.path}`}
                        >
                          <File className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void unstageFile(change.path)}
                          className="p-1 text-foreground-muted hover:text-foreground rounded"
                          title="Unstage Changes"
                          aria-label={`Unstage ${change.path}`}
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                      </div>
                      {renderDiffSnippet(key)}
                    </div>
                  )
                })}
              </div>
            )}

            {unstagedChanges.length > 0 && (
              <div>
                <div className="flex items-center justify-between px-1.5 py-1 text-[10.5px] font-semibold text-foreground-secondary uppercase tracking-wider">
                  <span>Changes ({unstagedChanges.length})</span>
                  <button
                    type="button"
                    onClick={() => void stageAll()}
                    className="p-0.5 text-foreground-muted hover:text-foreground rounded hover:bg-hover transition-colors"
                    title="Stage All"
                    aria-label="Stage All"
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                  </button>
                </div>
                {unstagedChanges.map(change => {
                  const key = `unstaged:${change.path}`
                  return (
                    <div key={key}>
                      <div className="group flex items-center gap-1.5 px-1.5 py-1 hover:bg-hover rounded transition-colors">
                        <button
                          type="button"
                          onClick={() => void toggleFileDiff(change.path, false)}
                          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                          title="Click to toggle inline diff"
                        >
                          <span className="shrink-0">{gitStatusBadges[change.gitStatus]}</span>
                          <span className="truncate text-xs text-foreground">{change.path}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenRepoFile(change.path)}
                          className="p-1 text-foreground-muted hover:text-foreground rounded opacity-0 group-hover:opacity-100 transition-opacity"
                          title="Open File"
                          aria-label={`Open ${change.path}`}
                        >
                          <File className="w-3 h-3" />
                        </button>
                        {change.gitStatus !== 'untracked' && (
                          <button
                            type="button"
                            onClick={() => void discardChanges(change.path)}
                            className="p-1 text-foreground-muted hover:text-error rounded opacity-0 group-hover:opacity-100 transition-opacity"
                            title="Discard Changes"
                            aria-label={`Discard ${change.path}`}
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void stageFile(change.path)}
                          className="p-1 text-foreground-muted hover:text-success rounded"
                          title="Stage Changes"
                          aria-label={`Stage ${change.path}`}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      {renderDiffSnippet(key)}
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}

        {/* Recent Commits Section */}
        {commits.length > 0 && (
          <div className="border-t border-border pt-1.5">
            <button
              type="button"
              onClick={() => setShowHistory(prev => !prev)}
              className="flex w-full items-center justify-between px-1.5 py-1 text-[10.5px] font-semibold text-foreground-secondary uppercase tracking-wider hover:text-foreground"
            >
              <span>Recent Commits ({commits.length})</span>
              <ChevronRight
                className={`w-3.5 h-3.5 transition-transform ${showHistory ? 'rotate-90' : ''}`}
              />
            </button>
            {showHistory && (
              <div className="mt-1 space-y-1">
                {commits.map(c => (
                  <div
                    key={c.id}
                    className="rounded px-2 py-1 text-xs hover:bg-hover transition-colors"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="truncate font-medium text-foreground">{c.summary}</span>
                      <span className="shrink-0 font-mono text-[10px] text-accent-blue">
                        {c.shortId}
                      </span>
                    </div>
                    <div className="text-[10px] text-foreground-muted truncate">{c.author}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// Search & Replace in Files Component
const SearchComponent = () => {
  const { fileTree, rootPath, openFile } = useWorkspaceStore()
  const ui = useUIStore()
  const showReplace = ui.searchShowReplace ?? false
  const { showToast } = useToast()
  const [query, setQuery] = useState('')
  const [replacement, setReplacement] = useState('')
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [results, setResults] = useState<
    Array<{ path: string; matches: Array<{ line: number; column?: number; text: string }> }>
  >([])
  const [isSearching, setIsSearching] = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const replaceInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onFocusSearch = (e: Event) => {
      const detail = (e as CustomEvent).detail
      if (detail?.replace) {
        setTimeout(() => replaceInputRef.current?.focus(), 20)
      } else {
        setTimeout(() => searchInputRef.current?.focus(), 20)
      }
    }
    window.addEventListener('rustor:focus-search', onFocusSearch)
    return () => window.removeEventListener('rustor:focus-search', onFocusSearch)
  }, [])

  const search = useCallback(
    async (q: string) => {
      if (!q.trim()) {
        setResults([])
        return
      }
      setIsSearching(true)
      try {
        if (rootPath) {
          const found = await invoke<
            Array<{ path: string; matches: Array<{ line: number; column: number; text: string }> }>
          >('search_in_files', {
            rootPath,
            query: q,
            caseSensitive,
          })
          if (Array.isArray(found)) {
            setResults(found)
            return
          }
        }
        // Fallback when no workspace root is opened
        const found = (fileTree ?? [])
          .filter(node => !node.isDirectory && node.name.toLowerCase().includes(q.toLowerCase()))
          .map(node => ({ path: node.path, matches: [] }))
        setResults(found)
      } catch (err) {
        console.error('Search failed:', err)
      } finally {
        setIsSearching(false)
      }
    },
    [fileTree, rootPath, caseSensitive]
  )

  useEffect(() => {
    const debounce = setTimeout(() => {
      void search(query)
    }, 250)
    return () => clearTimeout(debounce)
  }, [query, search])

  const handleReplaceAll = async () => {
    if (!rootPath || !query.trim()) return
    try {
      const count = await invoke<number>('replace_in_files', {
        rootPath,
        query,
        replacement,
        caseSensitive,
      })
      showToast({
        type: 'success',
        title: 'Replace in Files',
        message: `Updated ${count} file(s)`,
      })
      await search(query)
    } catch (err) {
      showToast({ type: 'error', title: 'Replace failed', message: String(err) })
    }
  }

  return (
    <div className="flex flex-col h-full bg-secondary">
      <div className="flex items-center justify-between px-3 py-2 border-b border-border">
        <span className="text-[11px] font-semibold tracking-wide text-foreground-secondary">
          SEARCH
        </span>
        <button
          type="button"
          onClick={() => ui.setSearchShowReplace?.(!showReplace)}
          className={`px-1.5 py-0.5 text-[11px] rounded border transition-colors ${
            showReplace
              ? 'border-accent-blue text-accent-blue bg-accent-blue/10'
              : 'border-border text-foreground-muted hover:text-foreground'
          }`}
          title="Toggle Replace"
        >
          Replace
        </button>
      </div>

      <div className="p-2 border-b border-border space-y-1.5">
        <div className="relative flex items-center gap-1">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-foreground-muted" />
          <input
            ref={searchInputRef}
            type="text"
            placeholder="Search in files..."
            value={query}
            onChange={e => setQuery(e.target.value)}
            className="w-full px-2 py-1.5 pl-7 pr-8 text-xs bg-tertiary border border-border rounded focus:border-border-focus outline-none"
            autoFocus
          />
          <button
            type="button"
            onClick={() => setCaseSensitive(prev => !prev)}
            title="Match Case"
            className={`absolute right-1.5 px-1 py-0.5 text-[10px] font-mono rounded ${
              caseSensitive
                ? 'bg-accent-blue text-white'
                : 'text-foreground-muted hover:text-foreground'
            }`}
          >
            Aa
          </button>
        </div>

        {showReplace && (
          <div className="flex items-center gap-1">
            <input
              ref={replaceInputRef}
              type="text"
              placeholder="Replace..."
              value={replacement}
              onChange={e => setReplacement(e.target.value)}
              className="flex-1 px-2 py-1.5 text-xs bg-tertiary border border-border rounded focus:border-border-focus outline-none"
            />
            <button
              type="button"
              disabled={!rootPath || !query.trim() || results.length === 0}
              onClick={() => void handleReplaceAll()}
              className="px-2 py-1.5 text-xs rounded bg-accent-blue text-white hover:bg-accent-blue-hover disabled:opacity-45 transition-colors"
              title="Replace All"
            >
              All
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {isSearching ? (
          <div className="flex items-center justify-center py-4">
            <div className="w-5 h-5 border-2 border-accent-blue border-t-transparent rounded-full animate-spin" />
          </div>
        ) : query && results.length === 0 ? (
          <div className="text-center text-foreground-muted text-xs py-8">No results found</div>
        ) : (
          results.map(result => {
            const shortPath =
              rootPath && result.path.toLowerCase().startsWith(rootPath.toLowerCase())
                ? result.path.slice(rootPath.length).replace(/^[\\/]+/, '')
                : result.path

            return (
              <div key={result.path} className="mb-2 border border-border rounded overflow-hidden">
                <button
                  type="button"
                  onClick={() => void openFile(result.path)}
                  className="w-full px-2 py-1 bg-tertiary text-xs font-medium text-foreground-secondary truncate text-left hover:bg-hover"
                  title={result.path}
                >
                  {shortPath} ({result.matches.length})
                </button>
                {result.matches.slice(0, 20).map((m, idx) => (
                  <button
                    key={`${result.path}-${m.line}-${idx}`}
                    type="button"
                    onClick={async () => {
                      await openFile(result.path)
                      setTimeout(() => {
                        editorController.revealLine(m.line, m.column ?? 1)
                      }, 60)
                    }}
                    className="flex w-full items-center gap-2 px-2 py-1 text-left text-[11px] text-foreground-muted hover:bg-hover hover:text-foreground border-t border-border/40"
                  >
                    <span className="font-mono text-accent-blue flex-shrink-0">{m.line}:</span>
                    <span className="truncate font-mono">{m.text.trim()}</span>
                  </button>
                ))}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

// Debug Component (placeholder)
const DebugSidebarComponent = () => {
  return (
    <div className="flex flex-col h-full bg-secondary">
      <div className="p-2 border-b border-border">
        <h3 className="text-xs font-medium text-foreground-secondary uppercase tracking-wider">RUN AND DEBUG</h3>
      </div>
      <div className="flex-1 overflow-y-auto p-3 text-foreground-muted">
        Debug configuration coming soon...
      </div>
    </div>
  )
}

export default function Sidebar({ className = '', onOpenSettings }: SidebarProps) {
  const { 
    fileTree, 
    rootPath, 
    isLoading, 
    error,
    refreshFileTree, 
    openFolder, 
    setFileTreeExpanded,
    openFile: storeOpenFile,
    createFile: storeCreateFile,
    createDirectory: storeCreateDirectory,
    deleteFile: storeDeleteFile,
    renameFile: storeRenameFile,
  } = useWorkspaceStore()
  const { 
    isSidebarOpen, 
    activeSidebarTab, 
    setActiveSidebarTab,
    activeFilePath,
    previewFilePath,
    setPreviewFilePath,
    setActiveFilePath,
  } = useUIStore()
  const [searchQuery, setSearchQuery] = useState('')
  const [compactFolders, setCompactFolders] = useState(false)

  // Listen for folder toggle events
  useEffect(() => {
    const handleToggleFolder = (e: CustomEvent) => {
      const { path } = e.detail
      const findNode = (nodes: FileNode[]): FileNode | null => {
        for (const node of nodes) {
          if (node.path === path) return node
          if (node.children) {
            const found = findNode(node.children)
            if (found) return found
          }
        }
        return null
      }
      const current = findNode(fileTree)
      setFileTreeExpanded(path, !(current?.expanded ?? false))
    }
    
    window.addEventListener('explorer:toggle-folder', handleToggleFolder as EventListener)
    return () => window.removeEventListener('explorer:toggle-folder', handleToggleFolder as EventListener)
  }, [fileTree, setFileTreeExpanded])

  // Listen for focus parent events
  useEffect(() => {
    const handleFocusParent = (e: CustomEvent) => {
      // Focus parent logic would go here
    }
    window.addEventListener('explorer:focus-parent', handleFocusParent as EventListener)
    return () => window.removeEventListener('explorer:focus-parent', handleFocusParent as EventListener)
  }, [])

  useEffect(() => {
    const unlisten = listen('file-changed', () => {
      refreshFileTree()
    })
    return () => { unlisten.then(fn => fn()) }
  }, [refreshFileTree])

  const filteredTree = searchQuery
    ? fileTree.filter(node =>
        node.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        node.children?.some(child => child.name.toLowerCase().includes(searchQuery.toLowerCase()))
      )
    : fileTree

  // Handler functions
  const handleFileSelect = useCallback((path: string, isPreview: boolean) => {
    if (isPreview) {
      setPreviewFilePath(path)
    } else {
      setActiveFilePath(path)
      setPreviewFilePath(null)
    }
  }, [setActiveFilePath, setPreviewFilePath])

  const handleFileOpen = useCallback(async (path: string) => {
    setPreviewFilePath(null)
    await storeOpenFile(path)
  }, [storeOpenFile, setPreviewFilePath])

  const handleFileRename = useCallback(async (path: string, newName: string) => {
    const sepIdx = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
    const parentPath = sepIdx >= 0 ? path.substring(0, sepIdx + 1) : ''
    const newPath = parentPath + newName
    await storeRenameFile(path, newPath)
    await refreshFileTree()
  }, [storeRenameFile, refreshFileTree])

  const handleFileDelete = useCallback(async (path: string) => {
    await storeDeleteFile(path)
    await refreshFileTree()
  }, [storeDeleteFile, refreshFileTree])

  const handleCreateFile = useCallback(async (parentPath: string, name: string) => {
    const newPath = joinPath(parentPath, name)
    await storeCreateFile(newPath)
    await refreshFileTree()
  }, [storeCreateFile, refreshFileTree])

  const handleCreateFolder = useCallback(async (parentPath: string, name: string) => {
    const newPath = joinPath(parentPath, name)
    await storeCreateDirectory(newPath)
    await refreshFileTree()
  }, [storeCreateDirectory, refreshFileTree])

  const handleRevealInExplorer = useCallback(async (path: string) => {
    await invoke('reveal_in_explorer', { path })
  }, [])

  const handleCopyPath = useCallback((path: string) => {
    navigator.clipboard.writeText(path)
  }, [])

  const handleCopyRelativePath = useCallback((path: string) => {
    if (rootPath && path.startsWith(rootPath)) {
      navigator.clipboard.writeText(path.slice(rootPath.length + 1))
    } else {
      navigator.clipboard.writeText(path)
    }
  }, [rootPath])

  const handleOpenToSide = useCallback(async (path: string) => {
    // Open to side - for now just open normally
    // In a full implementation, this would split the editor
    await storeOpenFile(path)
  }, [storeOpenFile])

  const handleToggleCompactFolders = useCallback(() => {
    setCompactFolders(prev => !prev)
  }, [])

  const handleCreateAtRoot = useCallback(async (isDirectory: boolean) => {
    if (!rootPath) return
    const name = window.prompt(isDirectory ? 'New folder name' : 'New file name')?.trim()
    if (!name) return
    if (isDirectory) {
      await handleCreateFolder(rootPath, name)
    } else {
      await handleCreateFile(rootPath, name)
    }
  }, [rootPath, handleCreateFile, handleCreateFolder])

  const rootName = rootPath?.split(/[\\/]/).filter(Boolean).pop()

  const tabs = [
    { id: 'explorer', label: 'Explorer', icon: <Layout className="w-4 h-4" /> },
    { id: 'search', label: 'Search', icon: <Search className="w-4 h-4" /> },
    { id: 'source-control', label: 'Source Control', icon: <GitBranch className="w-4 h-4" /> },
    { id: 'debug', label: 'Run and Debug', icon: <BugPlay className="w-4 h-4" /> },
    { id: 'extensions', label: 'Extensions', icon: <Puzzle className="w-4 h-4" /> },
  ]

  const renderTabContent = () => {
    switch (activeSidebarTab) {
      case 'explorer':
        return (
          <>
            <div className="flex h-9 shrink-0 items-center justify-between px-4">
              <span className="text-[11px] font-semibold tracking-wide text-foreground-secondary">EXPLORER</span>
              <button
                className="rounded p-1 text-foreground-muted transition-colors hover:bg-hover hover:text-foreground"
                onClick={() => { void handleOpenFolder() }}
                title="Open Folder"
                aria-label="Open Folder"
              >
                <FolderOpen className="h-4 w-4" />
              </button>
            </div>
            <div className="px-2 pb-2">
              <div className="relative">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground-muted" />
                <input
                  type="text"
                  placeholder="Search files..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full px-2 py-1.5 pl-8 text-sm bg-tertiary border border-border rounded focus:border-border-focus focus:ring-1 focus:ring-border-focus focus-ring outline-none"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto">
              {rootPath === null ? (
                <button
                  className="flex w-full items-center gap-2 px-4 py-2 text-left text-xs text-foreground-muted hover:bg-hover hover:text-foreground"
                  onClick={() => { void handleOpenFolder() }}
                  aria-label="Open Folder"
                >
                  <Folder className="h-4 w-4" />
                  <span>No folder opened</span>
                </button>
              ) : isLoading ? (
                <div className="flex items-center justify-center h-full">
                  <div className="w-6 h-6 border-2 border-accent-blue border-t-transparent rounded-full animate-spin" />
                </div>
              ) : error && fileTree.length === 0 ? (
                <div className="px-4 py-3 text-xs text-error" role="alert">{error}</div>
              ) : (
                <>
                  {error && (
                    <div
                      className="mx-2 mb-1.5 flex items-center justify-between gap-2 rounded border border-error/40 bg-error/10 px-2.5 py-1.5 text-xs text-error"
                      role="alert"
                    >
                      <span className="truncate">{error}</span>
                      <button
                        type="button"
                        onClick={() => useWorkspaceStore.getState?.()?.clearError?.()}
                        className="p-0.5 hover:text-foreground"
                        aria-label="Dismiss error"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                  <div className="group flex h-8 items-center gap-1 border-y border-border px-2 hover:bg-hover">
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-foreground-muted" />
                    <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-foreground-secondary" title={rootPath}>
                      {rootName}
                    </span>
                    <button
                      className="rounded p-1 text-foreground-muted transition-colors hover:bg-tertiary hover:text-foreground"
                      onClick={() => { void handleCreateAtRoot(false) }}
                      title="New File"
                      aria-label="New File"
                    >
                      <FilePlus2 className="h-4 w-4" />
                    </button>
                    <button
                      className="rounded p-1 text-foreground-muted transition-colors hover:bg-tertiary hover:text-foreground"
                      onClick={() => { void handleCreateAtRoot(true) }}
                      title="New Folder"
                      aria-label="New Folder"
                    >
                      <FolderPlus className="h-4 w-4" />
                    </button>
                    <button
                      className="rounded p-1 text-foreground-muted transition-colors hover:bg-tertiary hover:text-foreground disabled:opacity-40"
                      onClick={() => { void refreshFileTree() }}
                      disabled={isLoading}
                      title="Refresh Explorer"
                      aria-label="Refresh Explorer"
                    >
                      <RotateCcw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                      className="rounded p-1 text-foreground-muted transition-colors hover:bg-tertiary hover:text-foreground"
                      onClick={() => {
                        const collapseAll = (nodes: FileNode[]) => {
                          nodes.forEach(node => {
                            if (node.isDirectory && node.expanded) setFileTreeExpanded(node.path, false)
                            if (node.children) collapseAll(node.children)
                          })
                        }
                        collapseAll(fileTree)
                      }}
                      title="Collapse All"
                      aria-label="Collapse All"
                    >
                      <Minimize className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {filteredTree.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-foreground-muted">
                      {searchQuery ? 'No matching files' : 'This folder is empty'}
                    </div>
                  ) : (
                    <div className="py-1">
                      {filteredTree.map(node => (
                        <FileTreeNode
                          key={node.path}
                          node={node}
                          depth={0}
                          selectedPath={activeFilePath}
                          previewPath={previewFilePath}
                          onSelect={handleFileSelect}
                          onOpen={handleFileOpen}
                          onRename={handleFileRename}
                          onDelete={handleFileDelete}
                          onCreateFile={handleCreateFile}
                          onCreateFolder={handleCreateFolder}
                          onRevealInExplorer={handleRevealInExplorer}
                          onCopyPath={handleCopyPath}
                          onCopyRelativePath={handleCopyRelativePath}
                          onOpenToSide={handleOpenToSide}
                          onToggleCompactFolders={handleToggleCompactFolders}
                          compactFolders={compactFolders}
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )
      case 'search':
        return <SearchComponent />
      case 'source-control':
        return <SourceControlComponent />
      case 'debug':
        return <DebugSidebarComponent />
      case 'extensions':
        return <ExtensionsView />
      default:
        return null
    }
  }

  if (!isSidebarOpen) return null

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key="sidebar"
        initial={{ x: -250, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: -250, opacity: 0 }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        className={`flex flex-col h-full bg-secondary border-r border-border ${className}`}
      >
        <div className="flex h-full min-w-0 flex-row">
          {/* Activity Bar */}
          <div className="flex w-12 shrink-0 flex-col items-center gap-1 border-r border-border bg-tertiary/40 py-2">
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveSidebarTab(tab.id as any)}
                className={`relative flex h-10 w-10 items-center justify-center rounded transition-colors ${
                  activeSidebarTab === tab.id
                    ? 'bg-primary text-foreground'
                    : 'text-foreground-muted hover:text-foreground hover:bg-hover'
                }`}
                title={tab.label}
                aria-label={tab.label}
                aria-current={activeSidebarTab === tab.id ? 'page' : undefined}
              >
                {activeSidebarTab === tab.id && <span className="absolute bottom-1 left-0 top-1 w-0.5 rounded-r bg-accent-blue" />}
                {tab.icon}
              </button>
            ))}
            <div className="mt-auto flex w-full flex-col items-center gap-1">
              <div className="mx-2 h-px w-8 bg-border" />
              <button
                type="button"
                onClick={onOpenSettings}
                className="flex h-10 w-10 items-center justify-center rounded text-foreground-muted transition-colors hover:bg-hover hover:text-foreground"
                title="Manage"
                aria-label="Manage"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Tab Content */}
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            {renderTabContent()}
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  )
}