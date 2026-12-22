import { useEffect, useMemo, useRef, useState } from 'react'
import Fuse from 'fuse.js'
import { FileText, Search, X } from 'lucide-react'
import { FileNode, useWorkspaceStore } from '../store/workspace'
import { useUIStore } from '../store/ui'
import { getFileIcon } from '../utils/fileIcons'

interface FlatFileItem {
  path: string
  name: string
  relativePath: string
  isOpen: boolean
}

function flattenTree(nodes: FileNode[], rootPath: string | null, out: FlatFileItem[], seen: Set<string>) {
  for (const node of nodes) {
    if (node.isDirectory) {
      if (node.children) {
        flattenTree(node.children, rootPath, out, seen)
      }
    } else if (!seen.has(node.path)) {
      seen.add(node.path)
      const relativePath =
        rootPath && node.path.toLowerCase().startsWith(rootPath.toLowerCase())
          ? node.path.slice(rootPath.length).replace(/^[\\/]+/, '')
          : node.path
      out.push({
        path: node.path,
        name: node.name,
        relativePath,
        isOpen: false,
      })
    }
  }
}

export function QuickOpenModal() {
  const { isQuickOpenOpen, setQuickOpenOpen } = useUIStore()
  const { fileTree, openFiles, rootPath, openFile, setActiveFile } = useWorkspaceStore()
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const allFiles = useMemo(() => {
    const seen = new Set<string>()
    const list: FlatFileItem[] = []

    for (const open of openFiles ?? []) {
      seen.add(open.path)
      const relativePath =
        rootPath && open.path.toLowerCase().startsWith(rootPath.toLowerCase())
          ? open.path.slice(rootPath.length).replace(/^[\\/]+/, '')
          : open.isUntitled
            ? 'Untitled'
            : open.path
      list.push({
        path: open.path,
        name: open.name,
        relativePath,
        isOpen: true,
      })
    }

    flattenTree(fileTree ?? [], rootPath ?? null, list, seen)
    return list
  }, [fileTree, openFiles, rootPath])

  const fuse = useMemo(
    () =>
      new Fuse(allFiles, {
        keys: ['name', 'relativePath'],
        threshold: 0.4,
        ignoreLocation: true,
      }),
    [allFiles]
  )

  const results = useMemo(() => {
    if (!query.trim()) return allFiles.slice(0, 50)
    return fuse
      .search(query.trim())
      .slice(0, 50)
      .map(r => r.item)
  }, [allFiles, fuse, query])

  useEffect(() => {
    if (isQuickOpenOpen) {
      setQuery('')
      setSelectedIndex(0)
      setTimeout(() => inputRef.current?.focus(), 20)
    }
  }, [isQuickOpenOpen])

  if (!isQuickOpenOpen) return null

  const selectFile = async (item: FlatFileItem) => {
    setQuickOpenOpen(false)
    if (item.isOpen) {
      setActiveFile(item.path)
    } else {
      await openFile(item.path)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 bg-primary/70 backdrop-blur-sm"
      onClick={() => setQuickOpenOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Go to File"
    >
      <div
        className="w-full max-w-xl mx-4 rounded-lg border border-border bg-secondary shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="relative p-2.5 border-b border-border bg-tertiary/50">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground-muted" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => {
              const val = e.target.value
              if (val.startsWith('>')) {
                setQuickOpenOpen(false)
                useUIStore.getState?.()?.setCommandPaletteOpen?.(true)
                return
              }
              setQuery(val)
              setSelectedIndex(0)
            }}
            onKeyDown={e => {
              if (e.key === 'Escape') {
                e.preventDefault()
                setQuickOpenOpen(false)
              } else if (e.key === 'ArrowDown') {
                e.preventDefault()
                setSelectedIndex(prev => Math.min(prev + 1, Math.max(0, results.length - 1)))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setSelectedIndex(prev => Math.max(prev - 1, 0))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                const target = results[selectedIndex]
                if (target) void selectFile(target)
              }
            }}
            placeholder="Search files by name..."
            className="w-full pl-8 pr-8 py-1.5 text-sm bg-tertiary border border-border rounded text-foreground outline-none focus:border-border-focus"
          />
          <button
            type="button"
            onClick={() => setQuickOpenOpen(false)}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-foreground-muted hover:text-foreground"
            aria-label="Close Go to File"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto py-1" role="listbox">
          {results.length === 0 ? (
            <div className="py-8 text-center text-xs text-foreground-muted">
              <FileText className="w-7 h-7 mx-auto mb-2 opacity-30" />
              No matching files in workspace
            </div>
          ) : (
            results.map((item, idx) => {
              const iconCfg = getFileIcon(item.name)
              const IconComp = iconCfg.icon
              return (
                <button
                  key={item.path}
                  type="button"
                  role="option"
                  aria-selected={idx === selectedIndex}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => void selectFile(item)}
                  className={`flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs transition-colors ${
                    idx === selectedIndex ? 'bg-hover text-foreground' : 'text-foreground-muted hover:bg-hover'
                  }`}
                >
                  <span style={{ color: iconCfg.color }} className="flex-shrink-0">
                    <IconComp className="w-4 h-4" />
                  </span>
                  <span className="font-medium text-foreground truncate">{item.name}</span>
                  <span className="text-[11px] text-foreground-muted truncate flex-1">
                    {item.relativePath}
                  </span>
                  {item.isOpen && (
                    <span className="px-1.5 py-0.5 rounded bg-accent-blue/15 text-accent-blue text-[10px]">
                      Open
                    </span>
                  )}
                </button>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}

export default QuickOpenModal
