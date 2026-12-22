import { create } from 'zustand'
import { invoke } from '@tauri-apps/api/core'
import { getLanguageIdForFile } from '../utils/language'
import {
  SaveAsDialogHandler,
  UnsavedConfirmHandler,
  UnsavedDecision,
  getSaveAsDialogHandler,
  getUnsavedConfirmHandler,
  registerSaveAsDialogHandler,
  registerUnsavedConfirmHandler,
} from '../services/unsavedConfirm'

export type { SaveAsDialogHandler, UnsavedConfirmHandler, UnsavedDecision }
export { registerSaveAsDialogHandler, registerUnsavedConfirmHandler }

export interface FileNode {
  path: string
  name: string
  isDirectory: boolean
  children?: FileNode[]
  expanded?: boolean
  gitStatus?: 'added' | 'modified' | 'deleted' | 'untracked' | 'ignored' | 'staged'
  size?: number
  modified?: number
}

export interface OpenFile {
  path: string
  name: string
  languageId: string
  content: string
  isDirty: boolean
  isPinned?: boolean
  isUntitled?: boolean
  isBinary?: boolean
  forceTextOpen?: boolean
  aiStatus?: 'creating' | 'editing' | 'pending-review'
  aiOriginalContent?: string
  cursorPosition?: { line: number; column: number }
  scrollPosition?: { top: number; left: number }
}

export interface RecentWorkspaceItem {
  path: string
  name: string
  type: 'file' | 'folder'
}

const BINARY_EXTENSIONS = new Set([
  'exe', 'dll', 'pdb', 'so', 'dylib', 'bin', 'obj', 'o', 'a', 'lib', 'rlib', 'rmeta',
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'bmp', 'tiff', 'tif',
  'zip', 'tar', 'gz', '7z', 'rar', 'xz', 'bz2',
  'pdf', 'wasm', 'woff', 'woff2', 'ttf', 'otf', 'eot',
  'mp3', 'mp4', 'wav', 'ogg', 'flac', 'avi', 'mov', 'mkv', 'webm',
])

export function detectBinaryFile(fileName: string, content: string): boolean {
  if (content.includes('\0')) return true
  const dotIdx = fileName.lastIndexOf('.')
  if (dotIdx === -1) return false
  const ext = fileName.slice(dotIdx + 1).toLowerCase()
  return BINARY_EXTENSIONS.has(ext)
}

const RECENT_STORAGE_KEY = 'rustor:recentItems'

function loadRecentItems(): RecentWorkspaceItem[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(RECENT_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function persistRecentItems(items: RecentWorkspaceItem[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(items))
    }
  } catch {
    // Ignore storage quota errors
  }
}

function pushRecentItem(
  current: RecentWorkspaceItem[],
  item: RecentWorkspaceItem
): RecentWorkspaceItem[] {
  const next = [item, ...current.filter(entry => entry.path !== item.path)].slice(0, 12)
  persistRecentItems(next)
  return next
}

function pushNavigation(
  history: string[],
  index: number,
  path: string | null
): { navigationHistory: string[]; navigationIndex: number } {
  if (!path) return { navigationHistory: history, navigationIndex: index }
  if (history[index] === path) {
    return { navigationHistory: history, navigationIndex: index }
  }
  const truncated = history.slice(0, index + 1)
  const nextHistory = [...truncated, path].slice(-50)
  return {
    navigationHistory: nextHistory,
    navigationIndex: nextHistory.length - 1,
  }
}

interface WorkspaceState {
  rootPath: string | null
  fileTree: FileNode[]
  openFiles: OpenFile[]
  activeFilePath: string | null
  isLoading: boolean
  error: string | null
  navigationHistory: string[]
  navigationIndex: number
  recentItems: RecentWorkspaceItem[]

  clearError: () => void
  openFolder: (path: string) => Promise<void>
  refreshFileTree: () => Promise<void>
  readFile: (path: string) => Promise<string>
  writeFile: (path: string, content: string) => Promise<void>
  createFile: (path: string) => Promise<void>
  createDirectory: (path: string) => Promise<void>
  deleteFile: (path: string) => Promise<void>
  renameFile: (oldPath: string, newPath: string) => Promise<void>

  createUntitledFile: () => string
  openFile: (path: string) => Promise<void>
  allowBinaryTextOpen: (path: string) => void
  closeFile: (path: string) => Promise<boolean>
  closeOtherFiles: (keepPath: string) => Promise<boolean>
  closeFilesToRight: (path: string) => Promise<boolean>
  closeSavedFiles: () => Promise<void>
  closeAllFiles: (options?: { includePinned?: boolean }) => Promise<boolean>
  togglePinFile: (path: string) => void
  reorderTabs: (fromPath: string, toPath: string, position?: 'before' | 'after') => void

  setActiveFile: (path: string) => void
  goBack: () => void
  goForward: () => void
  clearRecentItems: () => void

  updateFileContent: (path: string, content: string) => void
  setFileCursorPosition: (path: string, position: { line: number; column: number }) => void
  markFileDirty: (path: string, dirty: boolean) => void
  setFileAIState: (
    path: string,
    status: OpenFile['aiStatus'],
    originalContent?: string
  ) => void
  acceptAIFileChanges: (path: string) => Promise<void>
  rejectAIFileChanges: (path: string) => Promise<void>
  saveFile: (path: string) => Promise<void>
  saveFileAs: (oldPath: string, newPath: string) => Promise<void>
  saveAllFiles: () => Promise<void>

  setFileTreeExpanded: (path: string, expanded: boolean) => void
}

let nextUntitledCounter = 1

export const useWorkspaceStore = create<WorkspaceState>((set, get) => {
  const resolveUnsavedBeforeClose = async (file: OpenFile): Promise<boolean> => {
    if (!file.isDirty) return true

    let decision: UnsavedDecision
    const confirmHandler = getUnsavedConfirmHandler()
    if (confirmHandler) {
      decision = await confirmHandler(file)
    } else {
      const wantsSave = window.confirm(`Save changes to ${file.name}?`)
      if (wantsSave) {
        decision = 'save'
      } else {
        const wantsDiscard = window.confirm(
          `Discard unsaved changes to ${file.name}? Click Cancel to keep the tab open.`
        )
        decision = wantsDiscard ? 'discard' : 'cancel'
      }
    }

    if (decision === 'cancel') {
      return false
    }

    if (decision === 'save') {
      try {
        if (file.isUntitled) {
          const dialogHandler = getSaveAsDialogHandler()
          if (!dialogHandler) return false
          const chosenPath = await dialogHandler(file)
          if (!chosenPath) return false
          await get().saveFileAs(file.path, chosenPath)
        } else {
          await get().saveFile(file.path)
        }
        // Ensure file is actually saved before allowing close
        const latest = get().openFiles.find(f => f.path === file.path)
        if (latest?.isDirty) return false
      } catch {
        return false
      }
    }

    return true
  }

  return {
    rootPath: null,
    fileTree: [],
    openFiles: [],
    activeFilePath: null,
    isLoading: false,
    error: null,
    navigationHistory: [],
    navigationIndex: -1,
    recentItems: loadRecentItems(),

    clearError: () => set({ error: null }),

    openFolder: async (path: string) => {
      set({ isLoading: true, error: null, rootPath: path })
      try {
        const tree = await invoke<FileNode[]>('get_file_tree', { rootPath: path })
        void invoke('watch_directory', { rootPath: path }).catch(() => {})
        const folderName = path.split(/[/\\]/).filter(Boolean).pop() || path
        set(state => ({
          fileTree: tree,
          isLoading: false,
          recentItems: pushRecentItem(state.recentItems, {
            path,
            name: folderName,
            type: 'folder',
          }),
        }))
      } catch (err) {
        set({ error: String(err), isLoading: false })
      }
    },

    refreshFileTree: async () => {
      const { rootPath } = get()
      if (!rootPath) return
      try {
        const tree = await invoke<FileNode[]>('get_file_tree', { rootPath })
        set({ fileTree: tree })
      } catch (err) {
        set({ error: String(err) })
      }
    },

    readFile: async (path: string) => {
      return invoke<string>('read_file', { path })
    },

    writeFile: async (path: string, content: string) => {
      return invoke('write_file', { path, content })
    },

    createFile: async (path: string) => {
      return invoke('create_file', { path })
    },

    createDirectory: async (path: string) => {
      return invoke('create_directory', { path })
    },

    deleteFile: async (path: string) => {
      return invoke('delete_file', { path })
    },

    renameFile: async (oldPath: string, newPath: string) => {
      return invoke('rename_file', { oldPath, newPath })
    },

    createUntitledFile: () => {
      const { openFiles } = get()
      const existingNames = new Set(openFiles.map(f => f.name))
      while (existingNames.has(`Untitled-${nextUntitledCounter}`)) {
        nextUntitledCounter += 1
      }
      const name = `Untitled-${nextUntitledCounter}`
      nextUntitledCounter += 1
      const path = `untitled:${name}`

      const newFile: OpenFile = {
        path,
        name,
        languageId: 'plaintext',
        content: '',
        isDirty: false,
        isUntitled: true,
      }

      set(state => {
        const nav = pushNavigation(state.navigationHistory, state.navigationIndex, path)
        return {
          openFiles: [...state.openFiles, newFile],
          activeFilePath: path,
          ...nav,
        }
      })

      return path
    },

    openFile: async (path: string) => {
      const { openFiles } = get()

      // Check if already open — preserve tab order!
      const existingIndex = openFiles.findIndex(f => f.path === path)
      if (existingIndex !== -1) {
        set(state => ({
          activeFilePath: path,
          ...pushNavigation(state.navigationHistory, state.navigationIndex, path),
        }))
        return
      }

      try {
        const content = await get().readFile(path)
        const name = path.split(/[/\\]/).pop() || path
        const languageId = getLanguageIdForFile(name)
        const isBinary = detectBinaryFile(name, content)

        const newFile: OpenFile = {
          path,
          name,
          languageId,
          content,
          isDirty: false,
          ...(isBinary ? { isBinary: true } : {}),
        }

        set(state => ({
          error: null,
          openFiles: [...state.openFiles, newFile],
          activeFilePath: path,
          recentItems: pushRecentItem(state.recentItems, {
            path,
            name,
            type: 'file',
          }),
          ...pushNavigation(state.navigationHistory, state.navigationIndex, path),
        }))
      } catch (err) {
        set({ error: String(err) })
      }
    },

    allowBinaryTextOpen: (path: string) => {
      set(state => ({
        openFiles: state.openFiles.map(f =>
          f.path === path ? { ...f, forceTextOpen: true } : f
        ),
      }))
    },

    closeFile: async (path: string) => {
      const { openFiles } = get()
      const fileIndex = openFiles.findIndex(f => f.path === path)
      if (fileIndex === -1) return true

      const file = openFiles[fileIndex]
      if (file.isDirty) {
        const canClose = await resolveUnsavedBeforeClose(file)
        if (!canClose) return false
      }

      const currentFiles = get().openFiles
      const currentIndex = currentFiles.findIndex(f => f.path === path)
      if (currentIndex === -1) return true

      const newOpenFiles = currentFiles.filter(f => f.path !== path)
      let newActivePath = get().activeFilePath

      if (newActivePath === path) {
        if (newOpenFiles.length === 0) {
          newActivePath = null
        } else {
          const fallbackIdx = Math.min(currentIndex, newOpenFiles.length - 1)
          newActivePath = newOpenFiles[fallbackIdx].path
        }
      }

      set(state => ({
        openFiles: newOpenFiles,
        activeFilePath: newActivePath,
        ...(newActivePath
          ? pushNavigation(state.navigationHistory, state.navigationIndex, newActivePath)
          : {}),
      }))
      return true
    },

    closeOtherFiles: async (keepPath: string) => {
      const targets = get().openFiles.filter(f => f.path !== keepPath && !f.isPinned)
      for (const file of targets) {
        const closed = await get().closeFile(file.path)
        if (!closed) return false
      }
      if (get().openFiles.some(f => f.path === keepPath)) {
        get().setActiveFile(keepPath)
      }
      return true
    },

    closeFilesToRight: async (path: string) => {
      const { openFiles } = get()
      const idx = openFiles.findIndex(f => f.path === path)
      if (idx === -1) return true

      const targets = openFiles.slice(idx + 1).filter(f => !f.isPinned)
      for (const file of targets) {
        const closed = await get().closeFile(file.path)
        if (!closed) return false
      }
      return true
    },

    closeSavedFiles: async () => {
      const { openFiles, activeFilePath } = get()
      const remaining = openFiles.filter(f => f.isDirty || f.isPinned)
      let nextActive = activeFilePath
      if (nextActive && !remaining.some(f => f.path === nextActive)) {
        nextActive = remaining.length > 0 ? remaining[remaining.length - 1].path : null
      }
      set({ openFiles: remaining, activeFilePath: nextActive })
    },

    closeAllFiles: async (options?: { includePinned?: boolean }) => {
      const includePinned = options?.includePinned ?? false
      const targets = get().openFiles.filter(f => includePinned || !f.isPinned)
      for (const file of targets) {
        const closed = await get().closeFile(file.path)
        if (!closed) return false
      }
      return true
    },

    togglePinFile: (path: string) => {
      set(state => {
        const target = state.openFiles.find(f => f.path === path)
        if (!target) return state

        const nextPinned = !target.isPinned
        const updatedTarget: OpenFile = { ...target, isPinned: nextPinned }
        const others = state.openFiles.filter(f => f.path !== path)
        const pinnedOthers = others.filter(f => f.isPinned)
        const unpinnedOthers = others.filter(f => !f.isPinned)

        const nextFiles = nextPinned
          ? [...pinnedOthers, updatedTarget, ...unpinnedOthers]
          : [...pinnedOthers, updatedTarget, ...unpinnedOthers]

        return { openFiles: nextFiles }
      })
    },

    reorderTabs: (fromPath: string, toPath: string, position: 'before' | 'after' = 'before') => {
      if (fromPath === toPath) return
      set(state => {
        const fromFile = state.openFiles.find(f => f.path === fromPath)
        const toFile = state.openFiles.find(f => f.path === toPath)
        if (!fromFile || !toFile) return state

        // Keep pinned tabs separated on the left and normal tabs on the right
        if (Boolean(fromFile.isPinned) !== Boolean(toFile.isPinned)) {
          return state
        }

        const withoutFrom = state.openFiles.filter(f => f.path !== fromPath)
        const targetIdx = withoutFrom.findIndex(f => f.path === toPath)
        if (targetIdx === -1) return state

        const insertIdx = position === 'after' ? targetIdx + 1 : targetIdx
        const nextFiles = [
          ...withoutFrom.slice(0, insertIdx),
          fromFile,
          ...withoutFrom.slice(insertIdx),
        ]
        return { openFiles: nextFiles }
      })
    },

    setActiveFile: (path: string) => {
      set(state => ({
        activeFilePath: path,
        ...pushNavigation(state.navigationHistory, state.navigationIndex, path),
      }))
    },

    goBack: () => {
      const { navigationHistory, navigationIndex, openFiles } = get()
      let idx = navigationIndex - 1
      while (idx >= 0) {
        const candidate = navigationHistory[idx]
        if (openFiles.some(f => f.path === candidate)) {
          set({ activeFilePath: candidate, navigationIndex: idx })
          return
        }
        idx -= 1
      }
    },

    goForward: () => {
      const { navigationHistory, navigationIndex, openFiles } = get()
      let idx = navigationIndex + 1
      while (idx < navigationHistory.length) {
        const candidate = navigationHistory[idx]
        if (openFiles.some(f => f.path === candidate)) {
          set({ activeFilePath: candidate, navigationIndex: idx })
          return
        }
        idx += 1
      }
    },

    clearRecentItems: () => {
      persistRecentItems([])
      set({ recentItems: [] })
    },

    updateFileContent: (path: string, content: string) => {
      set(state => ({
        openFiles: state.openFiles.map(f =>
          f.path === path ? { ...f, content, isDirty: true } : f
        ),
      }))
    },

    setFileCursorPosition: (path: string, position: { line: number; column: number }) => {
      set(state => ({
        openFiles: state.openFiles.map(f =>
          f.path === path ? { ...f, cursorPosition: position } : f
        ),
      }))
    },

    markFileDirty: (path: string, dirty: boolean) => {
      set(state => ({
        openFiles: state.openFiles.map(f =>
          f.path === path ? { ...f, isDirty: dirty } : f
        ),
      }))
    },

    setFileAIState: (
      path: string,
      status: OpenFile['aiStatus'],
      originalContent?: string
    ) => {
      set(state => ({
        openFiles: state.openFiles.map(f => {
          if (f.path.toLowerCase() !== path.toLowerCase()) return f
          return {
            ...f,
            aiStatus: status,
            ...(originalContent !== undefined ? { aiOriginalContent: originalContent } : {}),
            ...(status === undefined ? { aiOriginalContent: undefined } : {}),
          }
        }),
      }))
    },

    acceptAIFileChanges: async (path: string) => {
      const target = get().openFiles.find(f => f.path.toLowerCase() === path.toLowerCase())
      if (!target) return
      try {
        await get().writeFile(target.path, target.content)
      } catch (err) {
        set({ error: String(err) })
      }
      set(state => ({
        openFiles: state.openFiles.map(f =>
          f.path.toLowerCase() === path.toLowerCase()
            ? { ...f, isDirty: false, aiStatus: undefined, aiOriginalContent: undefined }
            : f
        ),
      }))
    },

    rejectAIFileChanges: async (path: string) => {
      const target = get().openFiles.find(f => f.path.toLowerCase() === path.toLowerCase())
      if (!target) return
      const restored = target.aiOriginalContent ?? target.content
      try {
        await get().writeFile(target.path, restored)
      } catch (err) {
        set({ error: String(err) })
      }
      set(state => ({
        openFiles: state.openFiles.map(f =>
          f.path.toLowerCase() === path.toLowerCase()
            ? {
                ...f,
                content: restored,
                isDirty: false,
                aiStatus: undefined,
                aiOriginalContent: undefined,
              }
            : f
        ),
      }))
    },

    saveFile: async (path: string) => {
      const { openFiles } = get()
      const file = openFiles.find(f => f.path === path)
      if (!file) return

      if (file.isUntitled) {
        const dialogHandler = getSaveAsDialogHandler()
        if (dialogHandler) {
          const chosen = await dialogHandler(file)
          if (chosen) {
            await get().saveFileAs(path, chosen)
          }
        }
        return
      }

      if (!file.isDirty) return

      try {
        await get().writeFile(path, file.content)
        set(state => ({
          openFiles: state.openFiles.map(f =>
            f.path === path ? { ...f, isDirty: false } : f
          ),
        }))
      } catch (err) {
        set({ error: String(err) })
        throw err
      }
    },

    saveFileAs: async (oldPath: string, newPath: string) => {
      const { openFiles, activeFilePath, rootPath } = get()
      const file = openFiles.find(f => f.path === oldPath)
      if (!file) return

      try {
        await get().writeFile(newPath, file.content)
        const name = newPath.split(/[/\\]/).pop() || newPath
        const languageId = getLanguageIdForFile(name)

        set(state => {
          const deduplicated = state.openFiles.filter(
            f => f.path !== newPath || f.path === oldPath
          )
          const updatedFiles = deduplicated.map(f =>
            f.path === oldPath
              ? {
                  ...f,
                  path: newPath,
                  name,
                  languageId,
                  isDirty: false,
                  isUntitled: false,
                }
              : f
          )
          const nextActive = activeFilePath === oldPath ? newPath : activeFilePath
          return {
            openFiles: updatedFiles,
            activeFilePath: nextActive,
            recentItems: pushRecentItem(state.recentItems, {
              path: newPath,
              name,
              type: 'file',
            }),
            ...pushNavigation(state.navigationHistory, state.navigationIndex, newPath),
          }
        })

        if (rootPath) {
          await get().refreshFileTree()
        }
      } catch (err) {
        set({ error: String(err) })
        throw err
      }
    },

    saveAllFiles: async () => {
      const { openFiles } = get()
      const dirtyFiles = openFiles.filter(f => f.isDirty)

      for (const file of dirtyFiles) {
        try {
          await get().saveFile(file.path)
        } catch (err) {
          set({ error: String(err) })
        }
      }
    },

    setFileTreeExpanded: (path: string, expanded: boolean) => {
      const updateTree = (nodes: FileNode[]): FileNode[] => {
        return nodes.map(node => {
          if (node.path === path) {
            return { ...node, expanded }
          }
          if (node.children) {
            return { ...node, children: updateTree(node.children) }
          }
          return node
        })
      }

      set(state => ({ fileTree: updateTree(state.fileTree) }))
    },
  }
})
