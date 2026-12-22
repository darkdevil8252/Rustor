import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { 
  File, 
  Folder, 
  Copy, 
  Edit, 
  Trash, 
  Plus, 
  FolderPlus, 
  ExternalLink,
  ChevronRight,
} from 'lucide-react'
import { invoke } from '@tauri-apps/api/core'
import { open } from '@tauri-apps/plugin-dialog'
import { useWorkspaceStore } from '../store/workspace'
import { useToast } from './Toast'

interface ContextMenuProps {
  x: number
  y: number
  node: {
    path: string
    name: string
    isDirectory: boolean
  } | null
  onClose: () => void
  onNewFile?: (parentPath: string) => Promise<void>
  onNewFolder?: (parentPath: string) => Promise<void>
  onRename?: (path: string, newName: string) => Promise<void>
  onDelete?: (path: string) => Promise<void>
  onCopyPath?: (path: string) => void
  onRevealInExplorer?: (path: string) => Promise<void>
  onOpen?: (path: string) => Promise<void>
  onOpenToSide?: (path: string) => Promise<void>
}

export default function ContextMenu({ 
  x, 
  y, 
  node, 
  onClose, 
  onNewFile, 
  onNewFolder, 
  onRename, 
  onDelete, 
  onCopyPath,
  onRevealInExplorer,
  onOpen,
  onOpenToSide,
}: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null)
  const [isRenameOpen, setIsRenameOpen] = useState(false)
  const [renameValue, setRenameValue] = useState('')
  const { showToast } = useToast()
  const { openFile: storeOpenFile } = useWorkspaceStore()

  useEffect(() => {
    if (menuRef.current) {
      // Ensure menu stays within viewport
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

  const handleAction = async (action: string) => {
    if (!node) return
    
    try {
      switch (action) {
        case 'open':
          if (onOpen) {
            await onOpen(node.path)
          } else {
            await storeOpenFile(node.path)
          }
          break
        case 'openToSide':
          if (onOpenToSide) {
            await onOpenToSide(node.path)
          }
          break
        case 'rename':
          setRenameValue(node.name)
          setIsRenameOpen(true)
          break
        case 'copy':
          if (onCopyPath) {
            onCopyPath(node.path)
          }
          break
        case 'copyPath':
          if (onCopyPath) {
            onCopyPath(node.path)
          }
          break
        case 'reveal':
          if (onRevealInExplorer) {
            await onRevealInExplorer(node.path)
          }
          break
        case 'delete':
          if (onDelete) {
            await onDelete(node.path)
          }
          break
        case 'newFile':
          if (onNewFile) {
            await onNewFile(node.path)
          }
          break
        case 'newFolder':
          if (onNewFolder) {
            await onNewFolder(node.path)
          }
          break
        case 'collapseFolder':
          // Handled by parent
          break
      }
    } catch (err) {
      showToast({ type: 'error', title: 'Action failed', message: String(err) })
    }
    
    onClose()
  }

  const handleRenameConfirm = async () => {
    if (!node || !renameValue.trim() || renameValue === node.name) {
      setIsRenameOpen(false)
      return
    }
    
    try {
      const parentPath = node.path.substring(0, node.path.lastIndexOf('/') + 1)
      const newPath = parentPath + renameValue
      if (onRename) {
        await onRename(node.path, newPath)
      }
    } catch (err) {
      showToast({ type: 'error', title: 'Rename failed', message: String(err) })
    }
    
    setIsRenameOpen(false)
    onClose()
  }

  const handleRenameCancel = () => {
    setIsRenameOpen(false)
  }

  const handleRenameKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleRenameConfirm()
    } else if (e.key === 'Escape') {
      handleRenameCancel()
    }
  }

  if (!node) return null

  const isDirectory = node.isDirectory

  return (
    <motion.div
      ref={menuRef}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.1 }}
      className="fixed z-50 bg-secondary border border-border rounded-lg shadow-lg min-w-[200px] py-1 context-menu-enter"
      role="menu"
    >
      {!isDirectory && (
        <>
          <button
            role="menuitem"
            onClick={() => handleAction('open')}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-hover transition-colors"
          >
            <File className="w-4 h-4" />
            Open
          </button>
          <button
            role="menuitem"
            onClick={() => handleAction('openToSide')}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-hover transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
            Open to the Side
          </button>
          <div className="h-px bg-border mx-2 my-1" />
        </>
      )}

      {isDirectory && (
        <>
          <button
            role="menuitem"
            onClick={() => handleAction('newFile')}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-hover transition-colors"
          >
            <Plus className="w-4 h-4" />
            New File
          </button>
          <button
            role="menuitem"
            onClick={() => handleAction('newFolder')}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-hover transition-colors"
          >
            <FolderPlus className="w-4 h-4" />
            New Folder
          </button>
          <div className="h-px bg-border mx-2 my-1" />
        </>
      )}

      {isRenameOpen ? (
        <div className="px-2 py-1">
          <input
            autoFocus
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onBlur={handleRenameConfirm}
            onKeyDown={handleRenameKeyDown}
            className="w-full px-2 py-1 text-sm bg-tertiary border border-border-focus rounded outline-none focus-ring"
          />
        </div>
      ) : (
        <button
          role="menuitem"
          onClick={() => handleAction('rename')}
          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-hover transition-colors"
        >
          <Edit className="w-4 h-4" />
          Rename
        </button>
      )}

      <button
        role="menuitem"
        onClick={() => handleAction('copyPath')}
        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-hover transition-colors"
      >
        <Copy className="w-4 h-4" />
        Copy Path
      </button>

      {isDirectory && (
        <button
          role="menuitem"
          onClick={() => handleAction('collapseFolder')}
          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-hover transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
          Collapse Folder
        </button>
      )}

      <div className="h-px bg-border mx-2 my-1" />

      <button
        role="menuitem"
        onClick={() => handleAction('reveal')}
        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-hover transition-colors"
      >
        <ExternalLink className="w-4 h-4" />
        Reveal in File Explorer
      </button>

      <div className="h-px bg-border mx-2 my-1" />

      <button
        role="menuitem"
        onClick={() => handleAction('delete')}
        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-error hover:bg-hover transition-colors"
      >
        <Trash className="w-4 h-4" />
        Delete
      </button>
    </motion.div>
  )
}