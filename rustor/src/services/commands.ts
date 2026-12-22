import { invoke } from '@tauri-apps/api/core'
import { open, save } from '@tauri-apps/plugin-dialog'
import { openUrl } from '@tauri-apps/plugin-opener'
import { useWorkspaceStore } from '../store/workspace'
import { useUIStore } from '../store/ui'
import { useSettingsStore } from '../store/settings'
import { useKeybindingsStore, formatKey } from '../store/keybindings'
import { editorController } from './editorController'
import { terminalController } from './terminalController'
import { applyTheme } from '../themes'
import { toast } from '../components/Toast'

export interface AppCommandDefinition {
  id: string
  aliases?: string[]
  title: string
  description?: string
  category: string
  defaultShortcut?: string
  keywords?: string[]
  isEnabled?: () => boolean
  disabledReason?: () => string | undefined
  isChecked?: () => boolean
  execute: () => void | Promise<void>
}

export async function promptOpenFileDialog(): Promise<void> {
  const selected = await open({
    directory: false,
    multiple: false,
    title: 'Open File',
  })
  if (selected && typeof selected === 'string') {
    await useWorkspaceStore.getState?.()?.openFile?.(selected)
  }
}

export async function promptOpenFolderDialog(): Promise<void> {
  const selected = await open({
    directory: true,
    multiple: false,
    title: 'Open Folder',
  })
  if (selected && typeof selected === 'string') {
    await useWorkspaceStore.getState?.()?.openFolder?.(selected)
  }
}

export async function promptSaveAsDialog(targetPath?: string): Promise<string | null> {
  const ws = useWorkspaceStore.getState?.()
  const path = targetPath ?? ws?.activeFilePath
  if (!path) return null
  const file = ws?.openFiles?.find(f => f.path === path)
  if (!file) return null

  const defaultPath = file.isUntitled
    ? ws?.rootPath
      ? `${ws.rootPath.replace(/[\\/]+$/, '')}/${file.name}.txt`
      : `${file.name}.txt`
    : file.path

  const chosen = await save({
    defaultPath,
    title: 'Save As',
  })
  return typeof chosen === 'string' ? chosen : null
}

function getActiveFile() {
  const ws = useWorkspaceStore.getState?.()
  if (!ws?.activeFilePath) return null
  return ws.openFiles?.find(f => f.path === ws.activeFilePath) ?? null
}

function hasActiveTextEditor(): boolean {
  const active = getActiveFile()
  if (!active) return false
  if (active.isBinary && !active.forceTextOpen) return false
  return editorController.hasActiveEditor()
}

export const COMMAND_DEFINITIONS: AppCommandDefinition[] = [
  // ========================
  // 1. FILE
  // ========================
  {
    id: 'file.new',
    aliases: ['workbench.action.files.newFile', 'file-new'],
    title: 'New File',
    description: 'Create a new untitled file',
    category: 'File',
    defaultShortcut: 'Ctrl+N',
    keywords: ['new', 'create', 'file', 'untitled'],
    execute: () => {
      useWorkspaceStore.getState?.()?.createUntitledFile?.()
    },
  },
  {
    id: 'window.newWindow',
    aliases: ['workbench.action.newWindow'],
    title: 'New Window',
    description: 'Open a new Rustor window',
    category: 'File',
    defaultShortcut: 'Ctrl+Shift+N',
    keywords: ['new', 'window', 'instance'],
    execute: async () => {
      await invoke('create_new_window')
    },
  },
  {
    id: 'file.open',
    aliases: ['workbench.action.files.openFile'],
    title: 'Open File...',
    description: 'Open a file from disk',
    category: 'File',
    defaultShortcut: 'Ctrl+O',
    keywords: ['open', 'file'],
    execute: async () => {
      await promptOpenFileDialog()
    },
  },
  {
    id: 'file.openFolder',
    aliases: ['workbench.action.files.openFolder', 'file-open'],
    title: 'Open Folder...',
    description: 'Open a workspace folder',
    category: 'File',
    defaultShortcut: 'Ctrl+K Ctrl+O',
    keywords: ['open', 'folder', 'directory', 'workspace'],
    execute: async () => {
      await promptOpenFolderDialog()
    },
  },
  {
    id: 'file.save',
    aliases: ['workbench.action.files.save', 'file-save'],
    title: 'Save',
    description: 'Save the active file',
    category: 'File',
    defaultShortcut: 'Ctrl+S',
    keywords: ['save', 'write'],
    isEnabled: () => Boolean(getActiveFile()),
    disabledReason: () => (!getActiveFile() ? 'No active file to save' : undefined),
    execute: async () => {
      const ws = useWorkspaceStore.getState?.()
      const file = getActiveFile()
      if (!ws || !file) return
      if (file.isUntitled) {
        const dest = await promptSaveAsDialog(file.path)
        if (dest) {
          await ws.saveFileAs?.(file.path, dest)
        }
      } else {
        await ws.saveFile?.(file.path)
      }
    },
  },
  {
    id: 'file.saveAs',
    aliases: ['workbench.action.files.saveAs'],
    title: 'Save As...',
    description: 'Save the active file under a new path',
    category: 'File',
    defaultShortcut: 'Ctrl+Shift+S',
    keywords: ['save', 'as', 'copy'],
    isEnabled: () => Boolean(getActiveFile()),
    disabledReason: () => (!getActiveFile() ? 'No active file to save' : undefined),
    execute: async () => {
      const ws = useWorkspaceStore.getState?.()
      const file = getActiveFile()
      if (!ws || !file) return
      const dest = await promptSaveAsDialog(file.path)
      if (dest) {
        await ws.saveFileAs?.(file.path, dest)
      }
    },
  },
  {
    id: 'file.saveAll',
    aliases: ['workbench.action.files.saveAll'],
    title: 'Save All',
    description: 'Save all modified open files',
    category: 'File',
    defaultShortcut: 'Ctrl+K S',
    keywords: ['save', 'all'],
    isEnabled: () => Boolean(useWorkspaceStore.getState?.()?.openFiles?.some(f => f.isDirty)),
    disabledReason: () => 'No unsaved files',
    execute: async () => {
      await useWorkspaceStore.getState?.()?.saveAllFiles?.()
    },
  },
  {
    id: 'file.toggleAutoSave',
    aliases: ['workbench.action.toggleAutoSave'],
    title: 'Auto Save',
    description: 'Toggle automatic saving of modified files',
    category: 'File',
    keywords: ['auto', 'save', 'automatic'],
    isChecked: () => {
      const autoSave = useSettingsStore.getState?.()?.mergedSettings?.files?.autoSave
      return Boolean(autoSave && autoSave !== 'off')
    },
    execute: async () => {
      const settingsStore = useSettingsStore.getState?.()
      const current = settingsStore?.mergedSettings?.files?.autoSave ?? 'off'
      const next = current === 'off' ? 'afterDelay' : 'off'
      await settingsStore?.updateUserSetting?.('files', 'autoSave', next)
    },
  },
  {
    id: 'file.close',
    aliases: ['workbench.action.closeActiveEditor'],
    title: 'Close Editor',
    description: 'Close the active editor tab',
    category: 'File',
    defaultShortcut: 'Ctrl+W',
    keywords: ['close', 'editor', 'tab'],
    isEnabled: () => Boolean(getActiveFile()),
    disabledReason: () => (!getActiveFile() ? 'No active editor to close' : undefined),
    execute: async () => {
      const ws = useWorkspaceStore.getState?.()
      if (ws?.activeFilePath) {
        await ws.closeFile?.(ws.activeFilePath)
      }
    },
  },
  {
    id: 'file.closeAll',
    aliases: ['workbench.action.closeAllEditors'],
    title: 'Close All Editors',
    description: 'Close all open editor tabs',
    category: 'File',
    defaultShortcut: 'Ctrl+K W',
    keywords: ['close', 'all', 'tabs'],
    isEnabled: () => Boolean((useWorkspaceStore.getState?.()?.openFiles?.length ?? 0) > 0),
    disabledReason: () => 'No open editors',
    execute: async () => {
      await useWorkspaceStore.getState?.()?.closeAllFiles?.()
    },
  },
  {
    id: 'window.exit',
    aliases: ['window.closeWindow', 'workbench.action.quit'],
    title: 'Exit',
    description: 'Close Rustor after checking unsaved changes',
    category: 'File',
    defaultShortcut: 'Alt+F4',
    keywords: ['exit', 'quit', 'close'],
    execute: async () => {
      const ws = useWorkspaceStore.getState?.()
      if (ws?.closeAllFiles) {
        const readyToExit = await ws.closeAllFiles({ includePinned: true })
        if (!readyToExit) return
      }
      await invoke('close_window')
    },
  },

  // ========================
  // 2. EDIT
  // ========================
  {
    id: 'edit.undo',
    aliases: ['undo', 'edit-undo'],
    title: 'Undo',
    description: 'Undo last edit action',
    category: 'Edit',
    defaultShortcut: 'Ctrl+Z',
    keywords: ['undo'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to use Undo',
    execute: () => editorController.undo(),
  },
  {
    id: 'edit.redo',
    aliases: ['redo', 'edit-redo'],
    title: 'Redo',
    description: 'Redo last undone edit action',
    category: 'Edit',
    defaultShortcut: 'Ctrl+Y',
    keywords: ['redo'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to use Redo',
    execute: () => editorController.redo(),
  },
  {
    id: 'edit.cut',
    aliases: ['cut'],
    title: 'Cut',
    description: 'Cut selected text to clipboard',
    category: 'Edit',
    defaultShortcut: 'Ctrl+X',
    keywords: ['cut', 'clipboard'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to use Cut',
    execute: async () => {
      await editorController.cut()
    },
  },
  {
    id: 'edit.copy',
    aliases: ['copy'],
    title: 'Copy',
    description: 'Copy selected text to clipboard',
    category: 'Edit',
    defaultShortcut: 'Ctrl+C',
    keywords: ['copy', 'clipboard'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to use Copy',
    execute: async () => {
      await editorController.copy()
    },
  },
  {
    id: 'edit.paste',
    aliases: ['paste'],
    title: 'Paste',
    description: 'Paste clipboard contents into editor',
    category: 'Edit',
    defaultShortcut: 'Ctrl+V',
    keywords: ['paste', 'clipboard'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to use Paste',
    execute: async () => {
      await editorController.paste()
    },
  },
  {
    id: 'edit.find',
    aliases: ['actions.find'],
    title: 'Find',
    description: 'Find in the active file',
    category: 'Edit',
    defaultShortcut: 'Ctrl+F',
    keywords: ['find', 'search'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to search in file',
    execute: () => editorController.find(),
  },
  {
    id: 'edit.replace',
    aliases: ['actions.replace', 'editor.action.startFindReplaceAction'],
    title: 'Replace',
    description: 'Find and replace in the active file',
    category: 'Edit',
    defaultShortcut: 'Ctrl+H',
    keywords: ['replace', 'find'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to replace in file',
    execute: () => editorController.replace(),
  },
  {
    id: 'edit.findInFiles',
    aliases: ['workbench.action.findInFiles'],
    title: 'Find in Files',
    description: 'Search across workspace files',
    category: 'Edit',
    defaultShortcut: 'Ctrl+Shift+F',
    keywords: ['find', 'files', 'workspace', 'search'],
    execute: () => {
      const ui = useUIStore.getState?.()
      ui?.setSidebarOpen?.(true)
      ui?.setActiveSidebarTab?.('search')
      ui?.setSearchShowReplace?.(false)
      window.dispatchEvent(new CustomEvent('rustor:focus-search', { detail: { replace: false } }))
    },
  },
  {
    id: 'edit.replaceInFiles',
    aliases: ['workbench.action.replaceInFiles'],
    title: 'Replace in Files',
    description: 'Search and replace across workspace files',
    category: 'Edit',
    defaultShortcut: 'Ctrl+Shift+H',
    keywords: ['replace', 'files', 'workspace'],
    execute: () => {
      const ui = useUIStore.getState?.()
      ui?.setSidebarOpen?.(true)
      ui?.setActiveSidebarTab?.('search')
      ui?.setSearchShowReplace?.(true)
      window.dispatchEvent(new CustomEvent('rustor:focus-search', { detail: { replace: true } }))
    },
  },
  {
    id: 'edit.toggleLineComment',
    aliases: ['editor.action.commentLine'],
    title: 'Toggle Line Comment',
    description: 'Comment or uncomment the current line',
    category: 'Edit',
    defaultShortcut: 'Ctrl+/',
    keywords: ['comment', 'line'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to toggle comments',
    execute: () => editorController.toggleLineComment(),
  },
  {
    id: 'edit.toggleBlockComment',
    aliases: ['editor.action.blockComment'],
    title: 'Toggle Block Comment',
    description: 'Toggle block comment on selection',
    category: 'Edit',
    defaultShortcut: 'Shift+Alt+A',
    keywords: ['comment', 'block'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to toggle block comments',
    execute: () => editorController.toggleBlockComment(),
  },
  {
    id: 'edit.formatDocument',
    aliases: ['editor.action.formatDocument'],
    title: 'Format Document',
    description: 'Format the active document',
    category: 'Edit',
    defaultShortcut: 'Shift+Alt+F',
    keywords: ['format', 'beautify', 'pretty'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to format document',
    execute: async () => {
      await editorController.formatDocument()
    },
  },

  // ========================
  // 3. SELECTION
  // ========================
  {
    id: 'selection.selectAll',
    aliases: ['edit.selectAll', 'selectAll'],
    title: 'Select All',
    description: 'Select all text in the active editor',
    category: 'Selection',
    defaultShortcut: 'Ctrl+A',
    keywords: ['select', 'all'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to select text',
    execute: () => editorController.selectAll(),
  },
  {
    id: 'selection.expandSelection',
    aliases: ['editor.action.smartSelect.expand'],
    title: 'Expand Selection',
    description: 'Expand AST/syntactic selection',
    category: 'Selection',
    defaultShortcut: 'Shift+Alt+Right',
    keywords: ['expand', 'selection'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to expand selection',
    execute: () => editorController.expandSelection(),
  },
  {
    id: 'selection.shrinkSelection',
    aliases: ['editor.action.smartSelect.shrink'],
    title: 'Shrink Selection',
    description: 'Shrink AST/syntactic selection',
    category: 'Selection',
    defaultShortcut: 'Shift+Alt+Left',
    keywords: ['shrink', 'selection'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to shrink selection',
    execute: () => editorController.shrinkSelection(),
  },
  {
    id: 'selection.addCursorAbove',
    aliases: ['editor.action.insertCursorAbove'],
    title: 'Add Cursor Above',
    description: 'Insert an additional cursor on the line above',
    category: 'Selection',
    defaultShortcut: 'Ctrl+Alt+Up',
    keywords: ['cursor', 'above', 'multi'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to add cursors',
    execute: () => editorController.addCursorAbove(),
  },
  {
    id: 'selection.addCursorBelow',
    aliases: ['editor.action.insertCursorBelow'],
    title: 'Add Cursor Below',
    description: 'Insert an additional cursor on the line below',
    category: 'Selection',
    defaultShortcut: 'Ctrl+Alt+Down',
    keywords: ['cursor', 'below', 'multi'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to add cursors',
    execute: () => editorController.addCursorBelow(),
  },
  {
    id: 'selection.addCursorToLineEnds',
    aliases: ['editor.action.insertCursorAtEndOfEachLineSelected'],
    title: 'Add Cursor to Line Ends',
    description: 'Add a cursor at the end of every selected line',
    category: 'Selection',
    defaultShortcut: 'Shift+Alt+I',
    keywords: ['cursor', 'line', 'ends', 'multi'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to add cursors',
    execute: () => editorController.addCursorToLineEnds(),
  },
  {
    id: 'selection.addNextOccurrence',
    aliases: ['editor.action.addSelectionToNextFindMatch', 'edit.addSelectionToNextFindMatch'],
    title: 'Add Next Occurrence',
    description: 'Add selection to the next matching occurrence',
    category: 'Selection',
    defaultShortcut: 'Ctrl+D',
    keywords: ['occurrence', 'next', 'match'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to select occurrences',
    execute: () => editorController.addNextOccurrence(),
  },
  {
    id: 'selection.selectAllOccurrences',
    aliases: ['editor.action.selectHighlights', 'edit.selectAllOccurrences'],
    title: 'Select All Occurrences',
    description: 'Select all occurrences of the current match',
    category: 'Selection',
    defaultShortcut: 'Ctrl+Shift+L',
    keywords: ['occurrences', 'all', 'highlights'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to select occurrences',
    execute: () => editorController.selectAllOccurrences(),
  },

  // ========================
  // 4. VIEW
  // ========================
  {
    id: 'view.commandPalette',
    aliases: ['workbench.action.showCommands', 'view-command-palette'],
    title: 'Command Palette...',
    description: 'Show and run all Rustor commands',
    category: 'View',
    defaultShortcut: 'Ctrl+Shift+P',
    keywords: ['command', 'palette', 'commands'],
    execute: () => {
      useUIStore.getState?.()?.setCommandPaletteOpen?.(true)
    },
  },
  {
    id: 'view.explorer',
    aliases: ['workbench.view.explorer'],
    title: 'Explorer',
    description: 'Focus the File Explorer view',
    category: 'View',
    defaultShortcut: 'Ctrl+Shift+E',
    keywords: ['explorer', 'files', 'tree'],
    isChecked: () => {
      const ui = useUIStore.getState?.()
      return Boolean(ui?.isSidebarOpen && ui?.activeSidebarTab === 'explorer')
    },
    execute: () => {
      const ui = useUIStore.getState?.()
      ui?.setSidebarOpen?.(true)
      ui?.setActiveSidebarTab?.('explorer')
    },
  },
  {
    id: 'view.search',
    aliases: ['workbench.view.search'],
    title: 'Search',
    description: 'Show the Search view in the sidebar',
    category: 'View',
    defaultShortcut: 'Ctrl+Shift+F',
    keywords: ['search', 'sidebar'],
    isChecked: () => {
      const ui = useUIStore.getState?.()
      return Boolean(ui?.isSidebarOpen && ui?.activeSidebarTab === 'search')
    },
    execute: () => {
      const ui = useUIStore.getState?.()
      ui?.setSidebarOpen?.(true)
      ui?.setActiveSidebarTab?.('search')
    },
  },
  {
    id: 'view.sourceControl',
    aliases: ['workbench.view.scm'],
    title: 'Source Control',
    description: 'Show the Source Control view in the sidebar',
    category: 'View',
    defaultShortcut: 'Ctrl+Shift+G',
    keywords: ['git', 'source', 'control', 'scm'],
    isChecked: () => {
      const ui = useUIStore.getState?.()
      return Boolean(ui?.isSidebarOpen && ui?.activeSidebarTab === 'source-control')
    },
    execute: () => {
      const ui = useUIStore.getState?.()
      ui?.setSidebarOpen?.(true)
      ui?.setActiveSidebarTab?.('source-control')
    },
  },
  {
    id: 'view.runAndDebug',
    aliases: ['workbench.view.debug'],
    title: 'Run and Debug',
    description: 'Show the Run and Debug view in the sidebar',
    category: 'View',
    defaultShortcut: 'Ctrl+Shift+D',
    keywords: ['run', 'debug', 'sidebar'],
    isChecked: () => {
      const ui = useUIStore.getState?.()
      return Boolean(ui?.isSidebarOpen && ui?.activeSidebarTab === 'debug')
    },
    execute: () => {
      const ui = useUIStore.getState?.()
      ui?.setSidebarOpen?.(true)
      ui?.setActiveSidebarTab?.('debug')
    },
  },
  {
    id: 'view.extensions',
    aliases: ['workbench.view.extensions', 'extensions.install'],
    title: 'Extensions',
    description: 'Show the Extensions view in the sidebar',
    category: 'View',
    defaultShortcut: 'Ctrl+Shift+X',
    keywords: ['extensions', 'plugins', 'marketplace'],
    isChecked: () => {
      const ui = useUIStore.getState?.()
      return Boolean(ui?.isSidebarOpen && ui?.activeSidebarTab === 'extensions')
    },
    execute: () => {
      const ui = useUIStore.getState?.()
      ui?.setSidebarOpen?.(true)
      ui?.setActiveSidebarTab?.('extensions')
    },
  },
  {
    id: 'view.problems',
    aliases: ['workbench.actions.view.problems'],
    title: 'Problems',
    description: 'Open the Problems panel',
    category: 'View',
    defaultShortcut: 'Ctrl+Shift+M',
    keywords: ['problems', 'diagnostics', 'errors', 'warnings'],
    isChecked: () => {
      const ui = useUIStore.getState?.()
      return Boolean(ui?.isPanelOpen && ui?.activePanelTab === 'problems')
    },
    execute: () => {
      useUIStore.getState?.()?.setActivePanelTab?.('problems')
    },
  },
  {
    id: 'view.output',
    aliases: ['workbench.action.output.toggleOutput'],
    title: 'Output',
    description: 'Open the Output panel',
    category: 'View',
    defaultShortcut: 'Ctrl+Shift+U',
    keywords: ['output', 'logs'],
    isChecked: () => {
      const ui = useUIStore.getState?.()
      return Boolean(ui?.isPanelOpen && ui?.activePanelTab === 'output')
    },
    execute: () => {
      useUIStore.getState?.()?.setActivePanelTab?.('output')
    },
  },
  {
    id: 'view.debugConsole',
    aliases: ['workbench.debug.action.toggleRepl'],
    title: 'Debug Console',
    description: 'Open the Debug Console panel',
    category: 'View',
    defaultShortcut: 'Ctrl+Shift+Y',
    keywords: ['debug', 'console', 'repl'],
    isChecked: () => {
      const ui = useUIStore.getState?.()
      return Boolean(ui?.isPanelOpen && ui?.activePanelTab === 'debug')
    },
    execute: () => {
      useUIStore.getState?.()?.setActivePanelTab?.('debug')
    },
  },
  {
    id: 'view.terminal',
    aliases: ['workbench.action.terminal.toggleTerminal'],
    title: 'Terminal',
    description: 'Open the integrated Terminal panel',
    category: 'View',
    defaultShortcut: 'Ctrl+`',
    keywords: ['terminal', 'shell', 'console'],
    isChecked: () => {
      const ui = useUIStore.getState?.()
      return Boolean(ui?.isPanelOpen && ui?.activePanelTab === 'terminal')
    },
    execute: () => {
      useUIStore.getState?.()?.setActivePanelTab?.('terminal')
    },
  },
  {
    id: 'view.toggleSidebar',
    aliases: ['workbench.action.toggleSidebarVisibility', 'view-toggle-sidebar'],
    title: 'Toggle Sidebar',
    description: 'Show or hide the primary sidebar',
    category: 'View',
    defaultShortcut: 'Ctrl+B',
    keywords: ['toggle', 'sidebar'],
    isChecked: () => Boolean(useUIStore.getState?.()?.isSidebarOpen),
    execute: () => {
      useUIStore.getState?.()?.toggleSidebar?.()
    },
  },
  {
    id: 'view.togglePanel',
    aliases: ['workbench.action.togglePanel', 'view-toggle-panel'],
    title: 'Toggle Panel',
    description: 'Show or hide the bottom panel',
    category: 'View',
    defaultShortcut: 'Ctrl+J',
    keywords: ['toggle', 'panel'],
    isChecked: () => Boolean(useUIStore.getState?.()?.isPanelOpen),
    execute: () => {
      useUIStore.getState?.()?.togglePanel?.()
    },
  },
  {
    id: 'view.aiChat',
    aliases: ['workbench.action.chat.open'],
    title: 'AI Chat (BYOK)',
    description: 'Open or close the Bring-Your-Own-Key AI Chat panel',
    category: 'View',
    defaultShortcut: 'Ctrl+L',
    keywords: ['ai', 'chat', 'llm', 'api', 'key', 'model', 'openai', 'claude', 'gemini'],
    isChecked: () => Boolean(useUIStore.getState?.()?.isAIChatOpen),
    execute: () => {
      useUIStore.getState?.()?.toggleAIChat?.()
    },
  },
  {
    id: 'view.toggleStatusBar',
    title: 'Toggle Status Bar',
    description: 'Show or hide the bottom status bar',
    category: 'View',
    keywords: ['status', 'bar', 'appearance'],
    isChecked: () => useUIStore.getState?.()?.isStatusBarVisible ?? true,
    execute: () => {
      useUIStore.getState?.()?.toggleStatusBar?.()
    },
  },
  {
    id: 'view.toggleMinimap',
    title: 'Show Minimap',
    description: 'Toggle the editor minimap',
    category: 'View',
    keywords: ['minimap', 'appearance'],
    isChecked: () => useSettingsStore.getState?.()?.mergedSettings?.editor?.minimapEnabled ?? true,
    execute: async () => {
      const store = useSettingsStore.getState?.()
      const current = store?.mergedSettings?.editor?.minimapEnabled ?? true
      await store?.updateUserSetting?.('editor', 'minimapEnabled', !current)
      editorController.getEditor()?.updateOptions?.({ minimap: { enabled: !current } })
    },
  },
  {
    id: 'view.toggleWordWrap',
    title: 'Word Wrap',
    description: 'Toggle editor word wrap',
    category: 'View',
    defaultShortcut: 'Alt+Z',
    keywords: ['word', 'wrap', 'appearance'],
    isChecked: () => (useSettingsStore.getState?.()?.mergedSettings?.editor?.wordWrap ?? 'on') !== 'off',
    execute: async () => {
      const store = useSettingsStore.getState?.()
      const current = store?.mergedSettings?.editor?.wordWrap ?? 'on'
      const next = current === 'off' ? 'on' : 'off'
      await store?.updateUserSetting?.('editor', 'wordWrap', next)
      editorController.getEditor()?.updateOptions?.({ wordWrap: next })
    },
  },
  {
    id: 'view.fullScreen',
    aliases: ['workbench.action.toggleFullScreen'],
    title: 'Full Screen',
    description: 'Toggle full screen window mode',
    category: 'View',
    defaultShortcut: 'F11',
    keywords: ['fullscreen', 'window', 'maximize'],
    isChecked: () => Boolean(useUIStore.getState?.()?.isFullScreen),
    execute: async () => {
      try {
        const next = await invoke<boolean>('toggle_fullscreen')
        useUIStore.getState?.()?.setFullScreen?.(Boolean(next))
      } catch {
        if (typeof document !== 'undefined') {
          if (!document.fullscreenElement) {
            await document.documentElement.requestFullscreen?.()
            useUIStore.getState?.()?.setFullScreen?.(true)
          } else {
            await document.exitFullscreen?.()
            useUIStore.getState?.()?.setFullScreen?.(false)
          }
        }
      }
    },
  },
  {
    id: 'view.zoomIn',
    aliases: ['workbench.action.zoomIn'],
    title: 'Zoom In',
    description: 'Increase workbench zoom level',
    category: 'View',
    defaultShortcut: 'Ctrl+=',
    keywords: ['zoom', 'in', 'larger'],
    execute: async () => {
      const ui = useUIStore.getState?.()
      ui?.zoomIn?.()
      const level = useUIStore.getState?.()?.zoomLevel ?? 0
      const scale = Number((1 + level * 0.1).toFixed(2))
      await invoke('set_window_zoom', { scale }).catch(() => {})
    },
  },
  {
    id: 'view.zoomOut',
    aliases: ['workbench.action.zoomOut'],
    title: 'Zoom Out',
    description: 'Decrease workbench zoom level',
    category: 'View',
    defaultShortcut: 'Ctrl+-',
    keywords: ['zoom', 'out', 'smaller'],
    execute: async () => {
      const ui = useUIStore.getState?.()
      ui?.zoomOut?.()
      const level = useUIStore.getState?.()?.zoomLevel ?? 0
      const scale = Number((1 + level * 0.1).toFixed(2))
      await invoke('set_window_zoom', { scale }).catch(() => {})
    },
  },
  {
    id: 'view.resetZoom',
    aliases: ['workbench.action.zoomReset'],
    title: 'Reset Zoom',
    description: 'Reset workbench zoom level to 100%',
    category: 'View',
    defaultShortcut: 'Ctrl+0',
    keywords: ['zoom', 'reset'],
    execute: async () => {
      useUIStore.getState?.()?.resetZoom?.()
      await invoke('set_window_zoom', { scale: 1.0 }).catch(() => {})
    },
  },

  // ========================
  // 5. GO
  // ========================
  {
    id: 'go.back',
    aliases: ['workbench.action.navigateBack'],
    title: 'Back',
    description: 'Navigate back in editor history',
    category: 'Go',
    defaultShortcut: 'Alt+Left',
    keywords: ['back', 'previous', 'history'],
    isEnabled: () => {
      const ws = useWorkspaceStore.getState?.()
      if (!ws?.navigationHistory || typeof ws.navigationIndex !== 'number') return false
      return ws.navigationHistory
        .slice(0, ws.navigationIndex)
        .some(path => ws.openFiles?.some(f => f.path === path))
    },
    disabledReason: () => 'No previous editor history',
    execute: () => {
      useWorkspaceStore.getState?.()?.goBack?.()
    },
  },
  {
    id: 'go.forward',
    aliases: ['workbench.action.navigateForward'],
    title: 'Forward',
    description: 'Navigate forward in editor history',
    category: 'Go',
    defaultShortcut: 'Alt+Right',
    keywords: ['forward', 'next', 'history'],
    isEnabled: () => {
      const ws = useWorkspaceStore.getState?.()
      if (!ws?.navigationHistory || typeof ws.navigationIndex !== 'number') return false
      return ws.navigationHistory
        .slice(ws.navigationIndex + 1)
        .some(path => ws.openFiles?.some(f => f.path === path))
    },
    disabledReason: () => 'No forward editor history',
    execute: () => {
      useWorkspaceStore.getState?.()?.goForward?.()
    },
  },
  {
    id: 'go.file',
    aliases: ['view.quickOpen', 'workbench.action.quickOpen'],
    title: 'Go to File...',
    description: 'Quickly find and open a file in the workspace',
    category: 'Go',
    defaultShortcut: 'Ctrl+P',
    keywords: ['goto', 'file', 'quick', 'open'],
    execute: () => {
      useUIStore.getState?.()?.setQuickOpenOpen?.(true)
    },
  },
  {
    id: 'go.symbol',
    aliases: ['workbench.action.gotoSymbol'],
    title: 'Go to Symbol...',
    description: 'Jump to a symbol in the active file',
    category: 'Go',
    defaultShortcut: 'Ctrl+Shift+O',
    keywords: ['goto', 'symbol', 'outline'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to navigate symbols',
    execute: () => editorController.goToSymbol(),
  },
  {
    id: 'go.line',
    aliases: ['workbench.action.gotoLine'],
    title: 'Go to Line...',
    description: 'Jump to a line number in the active file',
    category: 'Go',
    defaultShortcut: 'Ctrl+G',
    keywords: ['goto', 'line', 'number'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to jump to a line',
    execute: () => editorController.goToLine(),
  },
  {
    id: 'go.definition',
    aliases: ['editor.action.revealDefinition'],
    title: 'Go to Definition',
    description: 'Go to the definition of the symbol under cursor',
    category: 'Go',
    defaultShortcut: 'F12',
    keywords: ['goto', 'definition'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to go to definition',
    execute: () => editorController.goToDefinition(),
  },
  {
    id: 'go.declaration',
    aliases: ['editor.action.revealDeclaration'],
    title: 'Go to Declaration',
    description: 'Go to symbol declaration',
    category: 'Go',
    keywords: ['goto', 'declaration'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to go to declaration',
    execute: () => editorController.goToDeclaration(),
  },
  {
    id: 'go.references',
    aliases: ['editor.action.goToReferences', 'editor.action.referenceSearch.trigger'],
    title: 'Go to References',
    description: 'Find all references to the symbol under cursor',
    category: 'Go',
    defaultShortcut: 'Shift+F12',
    keywords: ['goto', 'references', 'usages'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to find references',
    execute: () => editorController.goToReferences(),
  },
  {
    id: 'go.matchingBracket',
    aliases: ['editor.action.jumpToBracket'],
    title: 'Go to Matching Bracket',
    description: 'Jump to the matching bracket',
    category: 'Go',
    defaultShortcut: 'Ctrl+Shift+\\',
    keywords: ['goto', 'bracket', 'matching'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to jump to matching bracket',
    execute: () => editorController.goToMatchingBracket(),
  },

  // ========================
  // 6. RUN
  // ========================
  {
    id: 'run.startDebugging',
    aliases: ['workbench.action.debug.start'],
    title: 'Start Debugging',
    description: 'Start a debug session',
    category: 'Run',
    defaultShortcut: 'F5',
    keywords: ['debug', 'start'],
    isEnabled: () => false,
    disabledReason: () => 'Debug Adapter Protocol (DAP) runtime is not yet enabled',
    execute: () => {},
  },
  {
    id: 'run.runWithoutDebugging',
    aliases: ['workbench.action.debug.run'],
    title: 'Run Without Debugging',
    description: 'Run the active file in the integrated terminal',
    category: 'Run',
    defaultShortcut: 'Ctrl+F5',
    keywords: ['run', 'execute', 'file'],
    isEnabled: () => {
      const file = getActiveFile()
      return Boolean(file && !file.isBinary)
    },
    disabledReason: () => 'Open a file to run without debugging',
    execute: async () => {
      const ws = useWorkspaceStore.getState?.()
      let file = getActiveFile()
      if (!file || !ws) return
      if (file.isUntitled) {
        const dest = await promptSaveAsDialog(file.path)
        if (!dest) return
        await ws.saveFileAs?.(file.path, dest)
        file = getActiveFile()
        if (!file) return
      } else if (file.isDirty) {
        await ws.saveFile?.(file.path)
      }
      const shell = useSettingsStore.getState?.()?.mergedSettings?.terminal?.shell || 'powershell.exe'
      terminalController.runFile(file.path, shell)
    },
  },
  {
    id: 'run.stopDebugging',
    aliases: ['workbench.action.debug.stop'],
    title: 'Stop Debugging',
    description: 'Terminate active debug session',
    category: 'Run',
    defaultShortcut: 'Shift+F5',
    keywords: ['debug', 'stop'],
    isEnabled: () => false,
    disabledReason: () => 'No active debug session',
    execute: () => {},
  },
  {
    id: 'run.restartDebugging',
    aliases: ['workbench.action.debug.restart'],
    title: 'Restart Debugging',
    description: 'Restart active debug session',
    category: 'Run',
    defaultShortcut: 'Ctrl+Shift+F5',
    keywords: ['debug', 'restart'],
    isEnabled: () => false,
    disabledReason: () => 'No active debug session',
    execute: () => {},
  },
  {
    id: 'run.stepOver',
    aliases: ['workbench.action.debug.stepOver'],
    title: 'Step Over',
    description: 'Step over current statement',
    category: 'Run',
    defaultShortcut: 'F10',
    keywords: ['debug', 'step', 'over'],
    isEnabled: () => false,
    disabledReason: () => 'No active debug session',
    execute: () => {},
  },
  {
    id: 'run.stepInto',
    aliases: ['workbench.action.debug.stepInto'],
    title: 'Step Into',
    description: 'Step into function call',
    category: 'Run',
    defaultShortcut: 'F11',
    keywords: ['debug', 'step', 'into'],
    isEnabled: () => false,
    disabledReason: () => 'No active debug session',
    execute: () => {},
  },
  {
    id: 'run.stepOut',
    aliases: ['workbench.action.debug.stepOut'],
    title: 'Step Out',
    description: 'Step out of current function',
    category: 'Run',
    defaultShortcut: 'Shift+F11',
    keywords: ['debug', 'step', 'out'],
    isEnabled: () => false,
    disabledReason: () => 'No active debug session',
    execute: () => {},
  },
  {
    id: 'run.toggleBreakpoint',
    aliases: ['editor.debug.action.toggleBreakpoint'],
    title: 'Toggle Breakpoint',
    description: 'Toggle a breakpoint on the current editor line',
    category: 'Run',
    defaultShortcut: 'F9',
    keywords: ['breakpoint', 'debug', 'gutter'],
    isEnabled: hasActiveTextEditor,
    disabledReason: () => 'Open a text editor to toggle breakpoints',
    execute: () => editorController.toggleBreakpoint(),
  },

  // ========================
  // 7. TERMINAL
  // ========================
  {
    id: 'terminal.new',
    aliases: ['workbench.action.terminal.new'],
    title: 'New Terminal',
    description: 'Create a new integrated terminal session',
    category: 'Terminal',
    defaultShortcut: 'Ctrl+Shift+`',
    keywords: ['terminal', 'new', 'shell'],
    execute: () => {
      terminalController.newTerminal()
    },
  },
  {
    id: 'terminal.split',
    aliases: ['workbench.action.terminal.split'],
    title: 'Split Terminal',
    description: 'Open another terminal in the active working directory',
    category: 'Terminal',
    defaultShortcut: 'Ctrl+Shift+5',
    keywords: ['terminal', 'split'],
    execute: () => {
      terminalController.splitTerminal()
    },
  },
  {
    id: 'terminal.runActiveFile',
    aliases: ['workbench.action.terminal.runActiveFile'],
    title: 'Run Active File',
    description: 'Run the active editor file in the integrated terminal',
    category: 'Terminal',
    keywords: ['terminal', 'run', 'active', 'file'],
    isEnabled: () => {
      const file = getActiveFile()
      return Boolean(file && !file.isBinary)
    },
    disabledReason: () => 'Open a file to run in terminal',
    execute: async () => {
      const ws = useWorkspaceStore.getState?.()
      let file = getActiveFile()
      if (!file || !ws) return
      if (file.isUntitled) {
        const dest = await promptSaveAsDialog(file.path)
        if (!dest) return
        await ws.saveFileAs?.(file.path, dest)
        file = getActiveFile()
        if (!file) return
      } else if (file.isDirty) {
        await ws.saveFile?.(file.path)
      }
      const shell = useSettingsStore.getState?.()?.mergedSettings?.terminal?.shell || 'powershell.exe'
      terminalController.runFile(file.path, shell)
    },
  },
  {
    id: 'terminal.runSelectedText',
    aliases: ['workbench.action.terminal.runSelectedText'],
    title: 'Run Selected Text',
    description: 'Send selected editor text (or current line) to the active terminal',
    category: 'Terminal',
    keywords: ['terminal', 'run', 'selected', 'selection'],
    isEnabled: () => hasActiveTextEditor() && Boolean(editorController.getSelectedOrCurrentLineText().trim()),
    disabledReason: () => 'Select text or position cursor on a non-empty line in an editor',
    execute: () => {
      const text = editorController.getSelectedOrCurrentLineText()
      if (text.trim()) {
        terminalController.runText(text)
      }
    },
  },
  {
    id: 'terminal.clear',
    aliases: ['workbench.action.terminal.clear'],
    title: 'Clear Terminal',
    description: 'Clear the active terminal buffer',
    category: 'Terminal',
    keywords: ['terminal', 'clear'],
    isEnabled: () => terminalController.hasActiveSession(),
    disabledReason: () => 'No active terminal session',
    execute: () => {
      terminalController.clearTerminal()
    },
  },
  {
    id: 'terminal.kill',
    aliases: ['workbench.action.terminal.kill'],
    title: 'Kill Terminal',
    description: 'Terminate the active terminal session',
    category: 'Terminal',
    keywords: ['terminal', 'kill', 'close'],
    isEnabled: () => terminalController.hasActiveSession(),
    disabledReason: () => 'No active terminal session',
    execute: () => {
      terminalController.killTerminal()
    },
  },
  {
    id: 'terminal.configure',
    title: 'Configure Terminal',
    description: 'Open Terminal settings',
    category: 'Terminal',
    keywords: ['terminal', 'settings', 'configure'],
    execute: () => {
      useSettingsStore.getState?.()?.setActiveCategory?.('Terminal')
      useUIStore.getState?.()?.setActiveModal?.('settings')
    },
  },

  // ========================
  // 8. PREFERENCES & HELP
  // ========================
  {
    id: 'settings.open',
    aliases: ['workbench.action.openSettings'],
    title: 'Open Settings',
    description: 'Open Rustor Settings',
    category: 'Preferences',
    defaultShortcut: 'Ctrl+,',
    keywords: ['settings', 'preferences', 'config'],
    execute: () => {
      useUIStore.getState?.()?.setActiveModal?.('settings')
    },
  },
  {
    id: 'settings.keybindings',
    aliases: ['workbench.action.openGlobalKeybindings'],
    title: 'Keyboard Shortcuts',
    description: 'View and customize keyboard shortcuts',
    category: 'Help',
    defaultShortcut: 'Ctrl+K Ctrl+S',
    keywords: ['keyboard', 'shortcuts', 'keybindings'],
    execute: () => {
      useUIStore.getState?.()?.setActiveModal?.('keybindings')
    },
  },
  {
    id: 'settings.theme',
    aliases: ['workbench.action.selectTheme'],
    title: 'Color Theme',
    description: 'Select editor and workbench color theme',
    category: 'Preferences',
    keywords: ['theme', 'color', 'dark', 'light', 'appearance'],
    execute: () => {
      useUIStore.getState?.()?.setActiveModal?.('theme')
    },
  },
  {
    id: 'help.welcome',
    title: 'Welcome',
    description: 'Open the Rustor Welcome guide',
    category: 'Help',
    keywords: ['welcome', 'getting', 'started', 'help'],
    execute: () => {
      useUIStore.getState?.()?.setActiveModal?.('welcome')
    },
  },
  {
    id: 'help.documentation',
    title: 'Documentation',
    description: 'View Rustor documentation and user guide',
    category: 'Help',
    keywords: ['documentation', 'docs', 'manual', 'help'],
    execute: () => {
      useUIStore.getState?.()?.setActiveModal?.('docs')
    },
  },
  {
    id: 'help.releaseNotes',
    title: 'Release Notes',
    description: 'View release notes for this version of Rustor',
    category: 'Help',
    keywords: ['release', 'notes', 'changelog', 'whats', 'new'],
    execute: () => {
      useUIStore.getState?.()?.setActiveModal?.('release-notes')
    },
  },
  {
    id: 'help.reportIssue',
    title: 'Report Issue',
    description: 'Open the Rustor issue tracker to report a bug',
    category: 'Help',
    keywords: ['report', 'issue', 'bug', 'feedback'],
    execute: async () => {
      const url = 'https://github.com/rustor-editor/rustor/issues/new'
      try {
        await openUrl(url)
      } catch {
        window.open(url, '_blank', 'noopener,noreferrer')
      }
    },
  },
  {
    id: 'help.checkForUpdates',
    title: 'Check for Updates...',
    description: 'Check for application updates',
    category: 'Help',
    keywords: ['updates', 'upgrade'],
    isEnabled: () => false,
    disabledReason: () => 'Automatic update server is not configured in this build',
    execute: () => {},
  },
  {
    id: 'ai.inlineEdit',
    aliases: ['editor.action.inlineEdit'],
    title: 'Inline Edit Selection...',
    description: 'Edit selected code or current line inline with AI',
    category: 'AI',
    defaultShortcut: 'Ctrl+K',
    keywords: ['ai', 'inline', 'edit', 'rewrite', 'refactor', 'ctrl+k'],
    isEnabled: () => Boolean(getActiveFile() && !getActiveFile()?.isBinary),
    disabledReason: () => (!getActiveFile() ? 'Open a text file first' : undefined),
    execute: () => {
      window.dispatchEvent(new CustomEvent('rustor:inline-edit'))
    },
  },
  {
    id: 'help.about',
    title: 'About Rustor',
    description: 'Show version and build details for Rustor',
    category: 'Help',
    keywords: ['about', 'version', 'info'],
    execute: () => {
      useUIStore.getState?.()?.setActiveModal?.('about')
    },
  },
]

const commandLookup = new Map<string, AppCommandDefinition>()
for (const def of COMMAND_DEFINITIONS) {
  commandLookup.set(def.id, def)
  if (def.aliases) {
    for (const alias of def.aliases) {
      commandLookup.set(alias, def)
    }
  }
}

export function getCommandById(id: string): AppCommandDefinition | undefined {
  return commandLookup.get(id)
}

export function isCommandEnabled(id: string): boolean {
  const cmd = commandLookup.get(id)
  if (!cmd) return false
  return cmd.isEnabled ? cmd.isEnabled() : true
}

export function getCommandDisabledReason(id: string): string | undefined {
  const cmd = commandLookup.get(id)
  if (!cmd) return 'Command unavailable'
  if (cmd.isEnabled && !cmd.isEnabled()) {
    return cmd.disabledReason?.()
  }
  return undefined
}

export function isCommandChecked(id: string): boolean | undefined {
  const cmd = commandLookup.get(id)
  return cmd?.isChecked ? cmd.isChecked() : undefined
}

export function getCommandShortcut(id: string): string | undefined {
  const cmd = commandLookup.get(id)
  if (!cmd) return undefined

  const kbStore = useKeybindingsStore.getState?.()
  if (kbStore?.getKeybindingsForCommand) {
    const candidates = [cmd.id, ...(cmd.aliases ?? [])]
    for (const candidate of candidates) {
      const kbs = kbStore.getKeybindingsForCommand(candidate)
      if (kbs && kbs.length > 0) {
        const kb = kbs[0]
        const raw = kb.win || kb.key
        return raw.includes(' ') ? raw : formatKey(raw)
      }
    }
  }
  return cmd.defaultShortcut
}

export async function executeCommand(id: string): Promise<boolean> {
  const cmd = commandLookup.get(id)
  if (!cmd) return false
  if (cmd.isEnabled && !cmd.isEnabled()) return false
  try {
    await cmd.execute()
    return true
  } catch (err) {
    console.error(`Command "${cmd.id}" failed:`, err)
    toast.error(cmd.title, String(err))
    return false
  }
}

export const TERMINAL_PROFILES = [
  { id: 'powershell', label: 'Windows PowerShell', shell: 'powershell.exe' },
  { id: 'pwsh', label: 'PowerShell 7', shell: 'pwsh.exe' },
  { id: 'cmd', label: 'Command Prompt', shell: 'cmd.exe' },
  { id: 'git-bash', label: 'Git Bash', shell: 'bash.exe' },
] as const

export async function selectDefaultTerminalProfile(shell: string): Promise<void> {
  await useSettingsStore.getState?.()?.updateUserSetting?.('terminal', 'shell', shell)
}

export async function selectColorTheme(themeId: string): Promise<void> {
  applyTheme(themeId)
  await useSettingsStore.getState?.()?.updateUserSetting?.('workbench', 'theme', themeId)
}
