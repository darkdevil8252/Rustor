import { create } from 'zustand'
import { invoke } from '@tauri-apps/api/core'

// Constants used by the editor
export const KEY_MODIFIERS = ['ctrl', 'shift', 'alt', 'meta'] as const
export const SPECIAL_KEYS = [
  'enter', 'escape', 'tab', 'space', 'backspace', 'delete',
  'arrowup', 'arrowdown', 'arrowleft', 'arrowright',
  'home', 'end', 'pageup', 'pagedown',
  'insert', 'capslock', 'numlock', 'scrolllock',
  'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12',
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
  'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm',
  'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z',
  '`', '-', '=', '[', ']', '\\', ';', '\'', ',', '.', '/',
  'numpad0', 'numpad1', 'numpad2', 'numpad3', 'numpad4',
  'numpad5', 'numpad6', 'numpad7', 'numpad8', 'numpad9',
  'numpad*', 'numpad+', 'numpad-', 'numpad.', 'numpad/',
] as const

export const WHEN_CLAUSES = [
  '',
  'editorFocus',
  'editorTextFocus',
  'editorHasDefinitionProvider',
  'editorHasImplementationProvider',
  'editorHasReferenceProvider',
  'editorHasRenameProvider',
  'editorHasCodeActionsProvider',
  'inDebugMode',
  'terminalFocus',
  'findInputFocussed',
  'replaceInputFocussed',
  'suggestWidgetVisible',
  'quickInputFocus',
  'panelFocus',
  'sidebarFocus',
  'vim.active',
] as const

export interface Keybinding {
  key: string
  command: string
  when?: string
  args?: Record<string, any>
  mac?: string
  linux?: string
  win?: string
}

export interface KeybindingProfile {
  id: string
  name: string
  keybindings: Keybinding[]
  isDefault: boolean
  isBuiltin: boolean
}

const defaultKeybindings: Keybinding[] = [
  // File operations
  { key: 'Ctrl+N', command: 'workbench.action.files.newFile', win: 'Ctrl+N', mac: 'Cmd+N' },
  { key: 'Ctrl+O', command: 'workbench.action.files.openFile', win: 'Ctrl+O', mac: 'Cmd+O' },
  { key: 'Ctrl+S', command: 'workbench.action.files.save', win: 'Ctrl+S', mac: 'Cmd+S' },
  { key: 'Ctrl+Shift+S', command: 'workbench.action.files.saveAs', win: 'Ctrl+Shift+S', mac: 'Cmd+Shift+S' },
  { key: 'Ctrl+W', command: 'workbench.action.closeActiveEditor', win: 'Ctrl+W', mac: 'Cmd+W' },
  { key: 'Ctrl+K W', command: 'workbench.action.closeAllEditors', win: 'Ctrl+K W', mac: 'Cmd+K W' },
  
  // Editing
  { key: 'Ctrl+Z', command: 'undo', win: 'Ctrl+Z', mac: 'Cmd+Z' },
  { key: 'Ctrl+Y', command: 'redo', win: 'Ctrl+Y', mac: 'Cmd+Shift+Z' },
  { key: 'Ctrl+X', command: 'cut', win: 'Ctrl+X', mac: 'Cmd+X' },
  { key: 'Ctrl+C', command: 'copy', win: 'Ctrl+C', mac: 'Cmd+C' },
  { key: 'Ctrl+V', command: 'paste', win: 'Ctrl+V', mac: 'Cmd+V' },
  { key: 'Ctrl+A', command: 'selectAll', win: 'Ctrl+A', mac: 'Cmd+A' },
  { key: 'Ctrl+F', command: 'actions.find', win: 'Ctrl+F', mac: 'Cmd+F' },
  { key: 'Ctrl+H', command: 'actions.replace', win: 'Ctrl+H', mac: 'Cmd+Option+F' },
  { key: 'Ctrl+G', command: 'workbench.action.gotoLine', win: 'Ctrl+G', mac: 'Ctrl+G' },
  
  // Multi-cursor
  { key: 'Ctrl+Alt+Up', command: 'editor.action.insertCursorAbove', win: 'Ctrl+Alt+Up', mac: 'Ctrl+Option+Up' },
  { key: 'Ctrl+Alt+Down', command: 'editor.action.insertCursorBelow', win: 'Ctrl+Alt+Down', mac: 'Ctrl+Option+Down' },
  { key: 'Ctrl+D', command: 'editor.action.addSelectionToNextFindMatch', win: 'Ctrl+D', mac: 'Cmd+D' },
  { key: 'Ctrl+Shift+L', command: 'editor.action.selectHighlights', win: 'Ctrl+Shift+L', mac: 'Cmd+Shift+L' },
  
  // Navigation
  { key: 'Ctrl+P', command: 'workbench.action.quickOpen', win: 'Ctrl+P', mac: 'Cmd+P' },
  { key: 'Ctrl+Shift+P', command: 'workbench.action.showCommands', win: 'Ctrl+Shift+P', mac: 'Cmd+Shift+P' },
  { key: 'Ctrl+T', command: 'workbench.action.showAllSymbols', win: 'Ctrl+T', mac: 'Cmd+T' },
  { key: 'Ctrl+Shift+O', command: 'workbench.action.gotoSymbol', win: 'Ctrl+Shift+O', mac: 'Cmd+Shift+O' },
  { key: 'F12', command: 'editor.action.revealDefinition', win: 'F12', mac: 'F12' },
  { key: 'Alt+F12', command: 'editor.action.peekDefinition', win: 'Alt+F12', mac: 'Option+F12' },
  { key: 'Ctrl+F12', command: 'editor.action.goToImplementation', win: 'Ctrl+F12', mac: 'Cmd+F12' },
  { key: 'Shift+F12', command: 'editor.action.referenceSearch.trigger', win: 'Shift+F12', mac: 'Shift+F12' },
  
  // Window/Layout
  { key: 'Ctrl+B', command: 'workbench.action.toggleSidebarVisibility', win: 'Ctrl+B', mac: 'Cmd+B' },
  { key: 'Ctrl+J', command: 'workbench.action.togglePanel', win: 'Ctrl+J', mac: 'Cmd+J' },
  { key: 'Ctrl+K Z', command: 'workbench.action.toggleZenMode', win: 'Ctrl+K Z', mac: 'Cmd+K Z' },
  { key: 'Ctrl+\\', command: 'workbench.action.splitEditor', win: 'Ctrl+\\', mac: 'Cmd+\\' },
  { key: 'Ctrl+1', command: 'workbench.action.focusFirstEditorGroup', win: 'Ctrl+1', mac: 'Cmd+1' },
  { key: 'Ctrl+2', command: 'workbench.action.focusSecondEditorGroup', win: 'Ctrl+2', mac: 'Cmd+2' },
  { key: 'Ctrl+3', command: 'workbench.action.focusThirdEditorGroup', win: 'Ctrl+3', mac: 'Cmd+3' },
  
  // Debug
  { key: 'F5', command: 'workbench.action.debug.start', win: 'F5', mac: 'F5' },
  { key: 'F9', command: 'editor.debug.action.toggleBreakpoint', win: 'F9', mac: 'F9' },
  { key: 'F10', command: 'workbench.action.debug.stepOver', win: 'F10', mac: 'F10' },
  { key: 'F11', command: 'workbench.action.debug.stepInto', win: 'F11', mac: 'F11' },
  { key: 'Shift+F11', command: 'workbench.action.debug.stepOut', win: 'Shift+F11', mac: 'Shift+F11' },
  { key: 'Shift+F5', command: 'workbench.action.debug.stop', win: 'Shift+F5', mac: 'Shift+F5' },
  { key: 'Ctrl+Shift+F5', command: 'workbench.action.debug.restart', win: 'Ctrl+Shift+F5', mac: 'Cmd+Shift+F5' },
  
  // Terminal
  { key: 'Ctrl+`', command: 'workbench.action.terminal.toggleTerminal', win: 'Ctrl+`', mac: 'Ctrl+`' },
  { key: 'Ctrl+Shift+`', command: 'workbench.action.terminal.new', win: 'Ctrl+Shift+`', mac: 'Cmd+Shift+`' },
  
  // Extensions
  { key: 'Ctrl+Shift+X', command: 'workbench.view.extensions', win: 'Ctrl+Shift+X', mac: 'Cmd+Shift+X' },
  
  // Search
  { key: 'Ctrl+Shift+F', command: 'workbench.action.findInFiles', win: 'Ctrl+Shift+F', mac: 'Cmd+Shift+F' },
  
  // Source Control
  { key: 'Ctrl+Shift+G', command: 'workbench.view.scm', win: 'Ctrl+Shift+G', mac: 'Cmd+Shift+G' },
  
]

// Utility functions for keybinding formatting
export function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/\s+/g, '')
}

export function formatKey(key: string): string {
  return key
    .split('+')
    .map(part => {
      const lower = part.toLowerCase()
      if (lower === 'ctrl') return 'Ctrl'
      if (lower === 'shift') return 'Shift'
      if (lower === 'alt') return 'Alt'
      if (lower === 'meta') return 'Cmd'
      if (lower === 'cmd') return 'Cmd'
      if (lower === 'escape') return 'Esc'
      if (lower === 'enter') return 'Enter'
      if (lower === 'tab') return 'Tab'
      if (lower === 'space') return 'Space'
      if (lower === 'backspace') return 'Backspace'
      if (lower === 'delete') return 'Del'
      if (lower === 'arrowup') return '↑'
      if (lower === 'arrowdown') return '↓'
      if (lower === 'arrowleft') return '←'
      if (lower === 'arrowright') return '→'
      if (lower === 'pageup') return 'PgUp'
      if (lower === 'pagedown') return 'PgDn'
      if (lower === 'home') return 'Home'
      if (lower === 'end') return 'End'
      if (lower === 'insert') return 'Ins'
      if (lower.startsWith('f') && /^f\d+$/.test(lower)) return lower.toUpperCase()
      return part.toUpperCase()
    })
    .join('+')
}

interface KeybindingConflict {
  key: string
  command: string
  when?: string
  count: number
}

interface KeybindingsState {
  profiles: KeybindingProfile[]
  activeProfileId: string
  loading: boolean
  error: string | null
  conflicts: KeybindingConflict[]

  loadKeybindings: () => Promise<void>
  loadProfiles: () => Promise<void>
  setActiveProfile: (profileId: string) => void
  addKeybinding: (keybinding: Keybinding) => void
  removeKeybinding: (key: string, command: string) => void
  updateKeybinding: (key: string, command: string, updates: Partial<Keybinding>) => void
  resetKeybinding: (key: string, command: string) => void
  createProfile: (name: string, baseProfileId?: string) => Promise<void>
  deleteProfile: (profileId: string) => Promise<void>
  getKeybindings: () => Keybinding[]
  getKeybindingsForCommand: (command: string) => Keybinding[]
  detectConflicts: () => void
  setSearchQuery: (query: string) => void
  setFilterWhen: (when: string) => void
  searchQuery: string
  filterWhen: string
  resetKeybindings: () => Promise<void>
  setKeymapProfile: (profileId: string) => Promise<void>
}

const defaultProfile: KeybindingProfile = {
  id: 'default',
  name: 'Default',
  keybindings: defaultKeybindings,
  isDefault: true,
  isBuiltin: true,
}

export const useKeybindingsStore = create<KeybindingsState>((set, get) => ({
  profiles: [defaultProfile],
  activeProfileId: 'default',
  loading: false,
  error: null,
  conflicts: [],
  searchQuery: '',
  filterWhen: '',

  loadKeybindings: async () => {
    set({ loading: true, error: null })
    try {
      // Load from storage
      const keybindings = await invoke<Keybinding[]>('get_keybindings').catch(() => defaultKeybindings)
      set(state => ({
        profiles: state.profiles.map(p => 
          p.id === state.activeProfileId ? { ...p, keybindings } : p
        ),
        loading: false,
      }))
      get().detectConflicts()
    } catch (err) {
      set({ error: String(err), loading: false })
    }
  },

  loadProfiles: async () => {
    set({ loading: true, error: null })
    try {
      const profiles = await invoke<KeybindingProfile[]>('get_keymap_profiles').catch(() => [defaultProfile])
      set({ profiles, loading: false })
    } catch (err) {
      set({ error: String(err), loading: false })
    }
  },

  setActiveProfile: (profileId: string) => {
    set({ activeProfileId: profileId })
    get().detectConflicts()
  },

  addKeybinding: (keybinding: Keybinding) => {
    set(state => ({
      profiles: state.profiles.map(p => 
        p.id === state.activeProfileId 
          ? { ...p, keybindings: [...p.keybindings, keybinding] }
          : p
      ),
    }))
    get().detectConflicts()
  },

  removeKeybinding: (key: string, command: string) => {
    set(state => ({
      profiles: state.profiles.map(p => 
        p.id === state.activeProfileId
          ? { ...p, keybindings: p.keybindings.filter(kb => !(kb.key === key && kb.command === command)) }
          : p
      ),
    }))
    get().detectConflicts()
  },

  updateKeybinding: (key: string, command: string, updates: Partial<Keybinding>) => {
    set(state => ({
      profiles: state.profiles.map(p => 
        p.id === state.activeProfileId
          ? { 
              ...p, 
              keybindings: p.keybindings.map(kb => 
                kb.key === key && kb.command === command ? { ...kb, ...updates } : kb
              )
            }
          : p
      ),
    }))
    get().detectConflicts()
  },

  resetKeybinding: (key: string, command: string) => {
    const defaultKb = defaultKeybindings.find(kb => kb.key === key && kb.command === command)
    if (defaultKb) {
      set(state => ({
        profiles: state.profiles.map(p => 
          p.id === state.activeProfileId
            ? { 
                ...p, 
                keybindings: p.keybindings.map(kb => 
                  kb.key === key && kb.command === command ? defaultKb : kb
                )
              }
            : p
        ),
      }))
    }
  },

  createProfile: async (name: string, baseProfileId?: string) => {
    const baseProfile = baseProfileId 
      ? get().profiles.find(p => p.id === baseProfileId)
      : get().profiles.find(p => p.id === get().activeProfileId)
    
    const newProfile: KeybindingProfile = {
      id: `profile-${Date.now()}`,
      name,
      keybindings: baseProfile?.keybindings || defaultKeybindings,
      isDefault: false,
      isBuiltin: false,
    }
    
    set(state => ({
      profiles: [...state.profiles, newProfile],
      activeProfileId: newProfile.id,
    }))
  },

  deleteProfile: async (profileId: string) => {
    const { profiles, activeProfileId } = get()
    if (profiles.length <= 1) return // Don't delete last profile
    if (profiles.find(p => p.id === profileId)?.isBuiltin) return // Don't delete builtin
    
    const newActive = activeProfileId === profileId ? profiles[0].id : activeProfileId
    
    set(state => ({
      profiles: state.profiles.filter(p => p.id !== profileId),
      activeProfileId: newActive,
    }))
  },

  getKeybindings: () => {
    const { profiles, activeProfileId } = get()
    const profile = profiles.find(p => p.id === activeProfileId)
    return profile?.keybindings || defaultKeybindings
  },

  getKeybindingsForCommand: (command: string) => {
    const { profiles, activeProfileId } = get()
    const profile = profiles.find(p => p.id === activeProfileId)
    return profile?.keybindings.filter(kb => kb.command === command) || []
  },

  detectConflicts: () => {
    const { profiles, activeProfileId } = get()
    const profile = profiles.find(p => p.id === activeProfileId)
    if (!profile) return

    const keyMap = new Map<string, Keybinding[]>()
    for (const kb of profile.keybindings) {
      const key = `${normalizeKey(kb.key)}|${kb.when || ''}`
      if (!keyMap.has(key)) {
        keyMap.set(key, [])
      }
      keyMap.get(key)!.push(kb)
    }

    const conflicts: KeybindingConflict[] = []
    for (const [key, bindings] of keyMap.entries()) {
      if (bindings.length > 1) {
        conflicts.push({
          key: bindings[0].key,
          command: bindings[0].command,
          when: bindings[0].when,
          count: bindings.length,
        })
      }
    }

    set({ conflicts })
  },

  setSearchQuery: (query: string) => set({ searchQuery: query }),
  setFilterWhen: (when: string) => set({ filterWhen: when }),

  resetKeybindings: async () => {
    await invoke('reset_keybindings')
    get().loadKeybindings()
  },

  setKeymapProfile: async (profileId: string) => {
    const config = await invoke<Keybinding[]>('set_keymap_profile', { profileId })
    set(state => ({
      profiles: state.profiles.map(p => 
        p.id === state.activeProfileId ? { ...p, keybindings: config } : p
      ),
    }))
    get().detectConflicts()
  },
}))