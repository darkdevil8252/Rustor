import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { Search, X, Plus, Trash2, Keyboard, ArrowUp, ArrowDown, GripVertical, CheckCircle, Loader2, Save, RefreshCw, ChevronDown, Zap } from 'lucide-react'
import { useKeybindingsStore, Keybinding, formatKey, WHEN_CLAUSES } from '../store/keybindings'
import { invoke } from '@tauri-apps/api/core'

interface KeybindingsEditorProps {
  isOpen: boolean
  onClose: () => void
}

const COMMON_COMMANDS = [
  // File
  { id: 'file.new', label: 'File: New File', category: 'File' },
  { id: 'file.open', label: 'File: Open File...', category: 'File' },
  { id: 'file.openFolder', label: 'File: Open Folder...', category: 'File' },
  { id: 'file.save', label: 'File: Save', category: 'File' },
  { id: 'file.saveAll', label: 'File: Save All', category: 'File' },
  { id: 'file.saveAs', label: 'File: Save As...', category: 'File' },
  { id: 'file.close', label: 'File: Close Editor', category: 'File' },
  { id: 'file.closeAll', label: 'File: Close All Editors', category: 'File' },
  { id: 'file.reopenClosed', label: 'File: Reopen Closed Editor', category: 'File' },

  // Edit
  { id: 'edit.undo', label: 'Edit: Undo', category: 'Edit' },
  { id: 'edit.redo', label: 'Edit: Redo', category: 'Edit' },
  { id: 'edit.cut', label: 'Edit: Cut', category: 'Edit' },
  { id: 'edit.copy', label: 'Edit: Copy', category: 'Edit' },
  { id: 'edit.paste', label: 'Edit: Paste', category: 'Edit' },
  { id: 'edit.selectAll', label: 'Edit: Select All', category: 'Edit' },
  { id: 'edit.addSelectionToNextFindMatch', label: 'Edit: Add Selection To Next Find Match', category: 'Edit' },
  { id: 'edit.moveLastSelectionToNextFindMatch', label: 'Edit: Move Last Selection To Next Find Match', category: 'Edit' },

  // View
  { id: 'view.commandPalette', label: 'View: Command Palette...', category: 'View' },
  { id: 'view.toggleSidebar', label: 'View: Toggle Sidebar Visibility', category: 'View' },
  { id: 'view.togglePanel', label: 'View: Toggle Panel Visibility', category: 'View' },
  { id: 'view.terminal', label: 'View: Toggle Terminal', category: 'View' },
  { id: 'view.problems', label: 'View: Problems', category: 'View' },
  { id: 'view.output', label: 'View: Output', category: 'View' },

  // Navigation
  { id: 'workbench.action.gotoLine', label: 'Go: Go to Line...', category: 'Go' },
  { id: 'workbench.action.gotoSymbol', label: 'Go: Go to Symbol in Editor...', category: 'Go' },
  { id: 'workbench.action.showAllSymbols', label: 'Go: Go to Symbol in Workspace...', category: 'Go' },
  { id: 'workbench.action.previousEditor', label: 'Go: Previous Editor', category: 'Go' },
  { id: 'workbench.action.nextEditor', label: 'Go: Next Editor', category: 'Go' },
  { id: 'workbench.action.moveEditorLeft', label: 'Go: Move Editor Left', category: 'Go' },
  { id: 'workbench.action.moveEditorRight', label: 'Go: Move Editor Right', category: 'Go' },

  // Search
  { id: 'workbench.action.findInFiles', label: 'Search: Find in Files', category: 'Search' },
  { id: 'workbench.action.replaceInFiles', label: 'Search: Replace in Files', category: 'Search' },
  { id: 'editor.action.nextMatchFindAction', label: 'Search: Find Next', category: 'Search' },
  { id: 'editor.action.previousMatchFindAction', label: 'Search: Find Previous', category: 'Search' },

  // Editor
  { id: 'editor.action.insertLineBefore', label: 'Editor: Add Line Before', category: 'Editor' },
  { id: 'editor.action.insertLineAfter', label: 'Editor: Add Line After', category: 'Editor' },
  { id: 'editor.action.deleteLines', label: 'Editor: Delete Line', category: 'Editor' },
  { id: 'editor.action.jumpToBracket', label: 'Editor: Go to Bracket', category: 'Editor' },
  { id: 'editor.action.indentLines', label: 'Editor: Indent Line', category: 'Editor' },
  { id: 'editor.action.outdentLines', label: 'Editor: Outdent Line', category: 'Editor' },
  { id: 'editor.action.moveLinesUpAction', label: 'Editor: Move Line Up', category: 'Editor' },
  { id: 'editor.action.moveLinesDownAction', label: 'Editor: Move Line Down', category: 'Editor' },
  { id: 'editor.action.copyLinesUpAction', label: 'Editor: Copy Line Up', category: 'Editor' },
  { id: 'editor.action.copyLinesDownAction', label: 'Editor: Copy Line Down', category: 'Editor' },
  { id: 'editor.action.commentLine', label: 'Editor: Toggle Line Comment', category: 'Editor' },
  { id: 'editor.action.blockComment', label: 'Editor: Toggle Block Comment', category: 'Editor' },
  { id: 'editor.action.fold', label: 'Editor: Fold', category: 'Editor' },
  { id: 'editor.action.unfold', label: 'Editor: Unfold', category: 'Editor' },
  { id: 'editor.action.foldRecursively', label: 'Editor: Fold Recursively', category: 'Editor' },
  { id: 'editor.action.unfoldRecursively', label: 'Editor: Unfold Recursively', category: 'Editor' },
  { id: 'editor.action.foldAll', label: 'Editor: Fold All', category: 'Editor' },
  { id: 'editor.action.unfoldAll', label: 'Editor: Unfold All', category: 'Editor' },
  { id: 'editor.action.insertCursorAbove', label: 'Editor: Add Cursor Above', category: 'Editor' },
  { id: 'editor.action.insertCursorBelow', label: 'Editor: Add Cursor Below', category: 'Editor' },
  { id: 'cursorUndo', label: 'Editor: Undo Cursor Position', category: 'Editor' },
  { id: 'editor.action.formatDocument', label: 'Editor: Format Document', category: 'Editor' },
  { id: 'editor.action.formatSelection', label: 'Editor: Format Selection', category: 'Editor' },
  { id: 'editor.action.rename', label: 'Editor: Rename Symbol', category: 'Editor' },
  { id: 'editor.action.refactor', label: 'Editor: Refactor...', category: 'Editor' },
  { id: 'editor.action.quickFix', label: 'Editor: Quick Fix...', category: 'Editor' },
  { id: 'editor.action.triggerSuggest', label: 'Editor: Trigger Suggest', category: 'Editor' },
  { id: 'editor.action.triggerParameterHints', label: 'Editor: Trigger Parameter Hints', category: 'Editor' },
  { id: 'editor.action.showHover', label: 'Editor: Show Hover', category: 'Editor' },
  { id: 'editor.action.revealDefinition', label: 'Editor: Go to Definition', category: 'Editor' },
  { id: 'editor.action.goToImplementation', label: 'Editor: Go to Implementation', category: 'Editor' },
  { id: 'editor.action.goToReferences', label: 'Editor: Go to References', category: 'Editor' },
  { id: 'editor.action.peekDefinition', label: 'Editor: Peek Definition', category: 'Editor' },
  { id: 'editor.action.openDefinitionToSide', label: 'Editor: Open Definition to Side', category: 'Editor' },

  // Debug
  { id: 'workbench.action.debug.start', label: 'Debug: Start Debugging', category: 'Debug' },
  { id: 'editor.debug.action.toggleBreakpoint', label: 'Debug: Toggle Breakpoint', category: 'Debug' },
  { id: 'workbench.action.debug.stepOver', label: 'Debug: Step Over', category: 'Debug' },
  { id: 'workbench.action.debug.stepInto', label: 'Debug: Step Into', category: 'Debug' },
  { id: 'workbench.action.debug.stepOut', label: 'Debug: Step Out', category: 'Debug' },
  { id: 'workbench.action.debug.stop', label: 'Debug: Stop Debugging', category: 'Debug' },
  { id: 'workbench.action.debug.restart', label: 'Debug: Restart Debugging', category: 'Debug' },

  // Settings
  { id: 'settings.open', label: 'Preferences: Open Settings', category: 'Preferences' },
  { id: 'settings.keybindings', label: 'Preferences: Open Keyboard Shortcuts', category: 'Preferences' },

  // Extensions
  { id: 'extensions.install', label: 'Extensions: Install Extensions', category: 'Extensions' },

  // Window
  { id: 'window.newWindow', label: 'Window: New Window', category: 'Window' },
  { id: 'window.closeWindow', label: 'Window: Close Window', category: 'Window' },
]

const KeybindingRow: React.FC<{
  binding: Keybinding
  index: number
  isEditing: boolean
  isConflict: boolean
  onEdit: (index: number) => void
  onDelete: (index: number) => void
  onMoveUp: (index: number) => void
  onMoveDown: (index: number) => void
}> = ({ binding, index, isEditing, isConflict, onEdit, onDelete, onMoveUp, onMoveDown }) => {
  if (isEditing) {
    return <KeybindingEditorRow binding={binding} index={index} onSave={onEdit} onCancel={onEdit} />
  }

  return (
    <div className={`flex items-center gap-2 p-2 rounded-lg transition-colors ${isConflict ? 'bg-error/10 border border-error/20' : 'hover:bg-hover/50'}`}>
      <button
        onClick={() => onMoveUp(index)}
        disabled={index === 0}
        className="p-1 text-foreground-muted hover:text-foreground transition-colors rounded opacity-50 disabled:hidden"
        title="Move Up"
      >
        <ArrowUp className="w-4 h-4" />
      </button>
      <button
        onClick={() => onMoveDown(index)}
        className="p-1 text-foreground-muted hover:text-foreground transition-colors rounded opacity-50"
        title="Move Down"
      >
        <ArrowDown className="w-4 h-4" />
      </button>
      <GripVertical className="w-4 h-4 text-foreground-muted cursor-grab opacity-30 hover:opacity-100" />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <kbd className="px-2 py-0.5 text-xs font-mono text-foreground bg-tertiary border border-border rounded flex items-center gap-1">
            {formatKey(binding.key)}
          </kbd>
          {binding.when && (
            <span className="px-2 py-0.5 text-xs text-foreground-muted bg-tertiary border border-border rounded font-mono">
              when: {binding.when}
            </span>
          )}
          {isConflict && (
            <span className="flex items-center gap-1 text-xs text-error">
              <span className="w-3 h-3">⚠</span>
              Conflict
            </span>
          )}
        </div>
        <div className="text-sm text-foreground truncate ml-10">{binding.command}</div>
        {binding.args && (
          <div className="text-xs text-foreground-muted truncate ml-10 font-mono">
            Args: {JSON.stringify(binding.args)}
          </div>
        )}
      </div>

      <div className="flex items-center gap-1">
        <button
          onClick={() => onEdit(index)}
          className="p-1.5 text-foreground-muted hover:text-foreground transition-colors rounded"
          title="Edit"
        >
          <Keyboard className="w-4 h-4" />
        </button>
        <button
          onClick={() => onDelete(index)}
          className="p-1.5 text-foreground-muted hover:text-error transition-colors rounded"
          title="Delete"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}

const KeybindingEditorRow: React.FC<{
  binding: Keybinding
  index: number
  onSave: (index: number) => void
  onCancel: (index: number) => void
}> = ({ binding, index, onSave, onCancel }) => {
  const [key, setKey] = useState(binding.key)
  const [command, setCommand] = useState(binding.command)
  const [when, setWhen] = useState(binding.when || '')
  const [args, setArgs] = useState(JSON.stringify(binding.args || {}))
  const [isRecording, setIsRecording] = useState(false)
  const [commandSearch, setCommandSearch] = useState('')
  const [showCommandPicker, setShowCommandPicker] = useState(false)
  const keyInputRef = useRef<HTMLInputElement>(null)
  const commandInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isRecording && keyInputRef.current) {
      keyInputRef.current.focus()
    }
  }, [isRecording])

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (!isRecording) return

    e.preventDefault()

    const parts: string[] = []
    if (e.ctrlKey || e.metaKey) parts.push('ctrl')
    if (e.shiftKey) parts.push('shift')
    if (e.altKey) parts.push('alt')
    if (e.metaKey && !e.ctrlKey) parts.push('meta')

    let keyName = e.key.toLowerCase()

    // Normalize key names
    const keyMap: Record<string, string> = {
      'escape': 'escape',
      'enter': 'enter',
      'tab': 'tab',
      ' ': 'space',
      'backspace': 'backspace',
      'delete': 'delete',
      'arrowup': 'up',
      'arrowdown': 'down',
      'arrowleft': 'left',
      'arrowright': 'right',
      'home': 'home',
      'end': 'end',
      'pageup': 'pageup',
      'pagedown': 'pagedown',
      'insert': 'insert',
      'capslock': 'capslock',
      'numlock': 'numlock',
      'scrolllock': 'scrolllock',
    }

    keyName = keyMap[keyName] || keyName

    if (!['control', 'shift', 'alt', 'meta'].includes(keyName)) {
      parts.push(keyName)
    }

    const newKey = parts.join('+')
    setKey(newKey)
    setIsRecording(false)
  }, [isRecording])

  useEffect(() => {
    if (isRecording) {
      window.addEventListener('keydown', handleKeyDown as EventListener, true)
      return () => window.removeEventListener('keydown', handleKeyDown as EventListener, true)
    }
  }, [isRecording, handleKeyDown])

  const filteredCommands = COMMON_COMMANDS.filter(cmd =>
    cmd.label.toLowerCase().includes(commandSearch.toLowerCase()) ||
    cmd.id.toLowerCase().includes(commandSearch.toLowerCase())
  )

  const handleSave = () => {
    try {
      // parsedArgs is validated but not used directly here
      args ? JSON.parse(args) : undefined
      onSave(index)
    } catch {
      // Invalid JSON, ignore
    }
  }

  return (
    <div className="flex items-start gap-2 p-2 rounded-lg bg-hover/50 border border-border">
      <div className="flex-1 space-y-2">
        <div>
          <label className="block text-xs text-foreground-muted mb-1">Keybinding</label>
          <div className="relative">
            <input
              ref={keyInputRef}
              type="text"
              value={key}
              onChange={e => setKey(e.target.value)}
              onClick={() => setIsRecording(true)}
              onBlur={() => setIsRecording(false)}
              placeholder="Press keys to record..."
              className={`w-full px-3 py-2 text-sm font-mono bg-tertiary border rounded focus:border-border-focus focus:ring-1 focus:ring-border-focus outline-none ${isRecording ? 'border-accent-blue bg-accent-blue/10' : 'border-border'}`}
              readOnly
            />
            {isRecording && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-accent-blue animate-pulse">
                Recording...
              </span>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs text-foreground-muted mb-1">Command</label>
          <div className="relative">
            <input
              ref={commandInputRef}
              type="text"
              value={commandSearch || command}
              onChange={e => {
                setCommandSearch(e.target.value)
                setShowCommandPicker(true)
              }}
              onFocus={() => setShowCommandPicker(true)}
              onBlur={() => setTimeout(() => setShowCommandPicker(false), 200)}
              placeholder="Search commands..."
              className="w-full px-3 py-2 text-sm bg-tertiary border border-border rounded focus:border-border-focus focus:ring-1 focus:ring-border-focus outline-none"
            />
            {showCommandPicker && commandSearch && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-secondary border border-border rounded-lg shadow-lg max-h-60 overflow-y-auto z-10">
                {filteredCommands.slice(0, 20).map(cmd => (
                  <button
                    key={cmd.id}
                    onClick={() => {
                      setCommand(cmd.id)
                      setCommandSearch(cmd.label)
                      setShowCommandPicker(false)
                    }}
                    className="w-full px-3 py-2 text-left text-sm hover:bg-hover transition-colors flex items-center justify-between border-b border-border last:border-0"
                  >
                    <span>{cmd.label}</span>
                    <span className="text-xs text-foreground-muted">{cmd.id}</span>
                  </button>
                ))}
                {filteredCommands.length === 0 && (
                  <div className="px-3 py-2 text-sm text-foreground-muted">No commands found</div>
                )}
              </div>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs text-foreground-muted mb-1">When Clause</label>
          <select
            value={when}
            onChange={e => setWhen(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-tertiary border border-border rounded focus:border-border-focus focus:ring-1 focus:ring-border-focus outline-none"
          >
            <option value="">None</option>
            {WHEN_CLAUSES.filter(w => w).map(w => (
              <option key={w} value={w}>{w}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs text-foreground-muted mb-1">Arguments (JSON)</label>
          <textarea
            value={args}
            onChange={e => setArgs(e.target.value)}
            className="w-full px-3 py-2 text-sm font-mono bg-tertiary border border-border rounded focus:border-border-focus focus:ring-1 focus:ring-border-focus outline-none min-h-[60px] resize-y"
            placeholder='{}'
            spellCheck={false}
          />
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-border">
          <button
            onClick={handleSave}
            className="px-4 py-2 text-sm bg-accent-blue text-white rounded hover:bg-accent-blue-hover transition-colors flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" />
            Save
          </button>
          <button
            onClick={() => onCancel(index)}
            className="px-4 py-2 text-sm bg-tertiary text-foreground rounded hover:bg-hover transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}

const AddKeybindingRow: React.FC<{ onAdd: () => void }> = ({ onAdd }) => (
  <button
    onClick={onAdd}
    className="w-full flex items-center gap-2 p-3 rounded-lg border-2 border-dashed border-border hover:border-accent-blue hover:bg-accent-blue/5 transition-colors"
  >
    <Plus className="w-5 h-5 text-foreground-muted" />
    <span className="text-foreground-muted">Add Keybinding</span>
  </button>
)

export default function KeybindingsEditor({ isOpen, onClose }: KeybindingsEditorProps) {
  const {
    profiles,
    activeProfileId,
    conflicts,
    searchQuery,
    filterWhen,
    loading,
    loadKeybindings,
    loadProfiles,
    addKeybinding,
    removeKeybinding,
    resetKeybindings,
    setSearchQuery,
    setFilterWhen,
    detectConflicts,
    setKeymapProfile,
    getKeybindings,
  } = useKeybindingsStore()

  // const { setCommandPaletteOpen } = useUIStore() // Not used currently
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  const [showProfileDropdown, setShowProfileDropdown] = useState(false)
  const [showJSONEditor, setShowJSONEditor] = useState(false)
  const [jsonContent, setJsonContent] = useState('')
  const [jsonError, setJsonError] = useState<string | null>(null)

  const keybindings = getKeybindings()

  useEffect(() => {
    if (isOpen) {
      loadKeybindings()
      loadProfiles()
    }
  }, [isOpen, loadKeybindings, loadProfiles])

  useEffect(() => {
    if (isOpen && !showJSONEditor) {
      detectConflicts()
    }
  }, [keybindings, detectConflicts])

  const filteredBindings = useMemo(() => {
    return keybindings.filter(binding => {
      const matchesSearch = !searchQuery ||
        binding.key.toLowerCase().includes(searchQuery.toLowerCase()) ||
        binding.command.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (binding.when || '').toLowerCase().includes(searchQuery.toLowerCase())

      const matchesWhen = !filterWhen || (binding.when || '') === filterWhen

      return matchesSearch && matchesWhen
    })
  }, [keybindings, searchQuery, filterWhen])

  const conflictKeys = useMemo(() => {
    return new Set(conflicts.map(c => `${c.key.toLowerCase()}|${c.when || ''}`))
  }, [conflicts])

  const handleMoveUp = (index: number) => {
    if (index > 0) {
      const newBindings = [...keybindings]
      ;[newBindings[index - 1], newBindings[index]] = [newBindings[index], newBindings[index - 1]]
      invoke('set_keybindings', { config: { keybindings: newBindings } })
      loadKeybindings()
    }
  }

  const handleMoveDown = (index: number) => {
    if (index < keybindings.length - 1) {
      const newBindings = [...keybindings]
      ;[newBindings[index], newBindings[index + 1]] = [newBindings[index + 1], newBindings[index]]
      invoke('set_keybindings', { config: { keybindings: newBindings } })
      loadKeybindings()
    }
  }

  const handleEdit = (index: number) => {
    if (editingIndex === index) {
      setEditingIndex(null)
    } else {
      setEditingIndex(index)
    }
  }

  const handleDelete = (index: number) => {
    const binding = keybindings[index]
    if (binding && window.confirm('Delete this keybinding?')) {
      removeKeybinding(binding.key, binding.command)
    }
  }

  const handleAddKeybinding = () => {
    const newBinding: Keybinding = {
      key: '',
      command: '',
      when: undefined,
      args: undefined,
    }
    addKeybinding(newBinding)
    setEditingIndex(keybindings.length)
  }

  const handleProfileChange = async (profileId: string) => {
    await setKeymapProfile(profileId)
    setShowProfileDropdown(false)
  }

  const handleOpenJSON = () => {
    setJsonContent(JSON.stringify({ keybindings }, null, 2))
    setShowJSONEditor(true)
    setJsonError(null)
  }

  const handleSaveJSON = async () => {
    try {
      const parsed = JSON.parse(jsonContent)
      if (parsed.keybindings && Array.isArray(parsed.keybindings)) {
        await invoke('set_keybindings', { config: parsed })
        setShowJSONEditor(false)
      } else {
        setJsonError('Invalid format: expected { keybindings: [...] }')
      }
    } catch (e) {
      setJsonError(`Invalid JSON: ${e}`)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 animate-fade-in" onClick={onClose}>
      <div className="w-full max-w-5xl h-[90vh] max-h-[90vh] mx-4 my-8 bg-secondary border border-border rounded-lg shadow-xl overflow-hidden flex flex-col animate-slide-up" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border bg-tertiary/50">
          <div className="flex items-center gap-3">
            <Keyboard className="w-5 h-5 text-accent-blue" />
            <h2 className="text-lg font-semibold text-foreground">Keyboard Shortcuts</h2>
            <span className="px-2 py-0.5 text-xs bg-tertiary text-foreground-muted rounded">
              {keybindings.length} keybindings
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <button
                onClick={() => setShowProfileDropdown(!showProfileDropdown)}
                className="flex items-center gap-2 px-3 py-1.5 text-sm bg-tertiary border border-border rounded hover:bg-hover transition-colors"
              >
                <Zap className="w-4 h-4" />
                <span>{profiles.find(p => p.id === activeProfileId)?.name || activeProfileId}</span>
                <ChevronDown className="w-4 h-4" />
              </button>
              {showProfileDropdown && (
                <div className="absolute top-full right-0 mt-1 bg-secondary border border-border rounded-lg shadow-lg min-w-[200px] z-10">
                  {profiles.map(profile => (
                    <button
                      key={profile.id}
                      onClick={() => handleProfileChange(profile.id)}
                      className={`w-full px-3 py-2 text-left text-sm hover:bg-hover transition-colors flex items-center gap-2 ${
                        activeProfileId === profile.id ? 'text-accent-blue' : ''
                      }`}
                    >
                      {activeProfileId === profile.id && <CheckCircle className="w-4 h-4 text-accent-blue" />}
                      <span>{profile.name}</span>
                      <span className="text-xs text-foreground-muted ml-auto">{profile.keybindings.length} bindings</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              onClick={handleOpenJSON}
              className="px-3 py-1.5 text-sm bg-tertiary text-foreground-muted hover:bg-hover hover:text-foreground rounded transition-colors flex items-center gap-1.5"
            >
              <span className="w-4 h-4">📄</span>
              JSON
            </button>
            <button
              onClick={() => resetKeybindings()}
              className="px-3 py-1.5 text-sm bg-tertiary text-foreground-muted hover:bg-hover hover:text-foreground rounded transition-colors flex items-center gap-1.5"
            >
              <RefreshCw className="w-4 h-4" />
              Reset
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded hover:bg-hover transition-colors"
            >
              <X className="w-5 h-5 text-foreground-muted" />
            </button>
          </div>
        </div>

        {/* Search & Filter */}
        <div className="flex items-center gap-3 p-3 border-b border-border bg-tertiary/30">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground-muted" />
            <input
              type="text"
              placeholder="Search keybindings..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full px-9 py-1.5 pl-10 text-sm bg-tertiary border border-border rounded focus:border-border-focus focus:ring-1 focus:ring-border-focus outline-none"
              autoFocus
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-foreground-muted hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="relative">
            <select
              value={filterWhen}
              onChange={e => setFilterWhen(e.target.value)}
              className="px-9 py-1.5 pr-3 text-sm bg-tertiary border border-border rounded focus:border-border-focus focus:ring-1 focus:ring-border-focus outline-none appearance-none"
            >
              <option value="">All When Clauses</option>
              {WHEN_CLAUSES.filter(w => w).map(w => (
                <option key={w} value={w}>{w}</option>
              ))}
            </select>
            <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground-muted pointer-events-none" />
          </div>
          {conflicts.length > 0 && (
            <span className="flex items-center gap-1.5 text-sm text-error px-3 py-1.5 bg-error/10 border border-error/20 rounded">
              <span className="w-4 h-4">⚠</span>
              {conflicts.length} conflict{conflicts.length !== 1 ? 's' : ''}
            </span>
          )}
        </div>

        {/* JSON Editor Modal */}
        {showJSONEditor && (
          <div className="absolute inset-0 z-10 bg-black/50 flex items-center justify-center p-4" onClick={() => setShowJSONEditor(false)}>
            <div className="w-full max-w-3xl h-[80vh] bg-secondary border border-border rounded-lg shadow-xl overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between p-4 border-b border-border">
                <h3 className="font-semibold text-foreground">Edit keybindings.json</h3>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleSaveJSON}
                    className="px-4 py-2 text-sm bg-accent-blue text-white rounded hover:bg-accent-blue-hover transition-colors"
                    disabled={!!jsonError}
                  >
                    Save
                  </button>
                  <button
                    onClick={() => setShowJSONEditor(false)}
                    className="p-2 rounded hover:bg-hover transition-colors"
                  >
                    <X className="w-5 h-5 text-foreground-muted" />
                  </button>
                </div>
              </div>
              {jsonError && (
                <div className="px-4 py-2 bg-error/10 border-b border-error/20 text-error text-sm">
                  {jsonError}
                </div>
              )}
              <textarea
                value={jsonContent}
                onChange={e => setJsonContent(e.target.value)}
                className="flex-1 p-4 font-mono text-sm bg-primary border-none outline-none resize-none"
                spellCheck={false}
                placeholder='{ "keybindings": [...] }'
              />
            </div>
          </div>
        )}

        {/* Keybindings List */}
        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="flex items-center justify-center h-64">
              <Loader2 className="w-8 h-8 text-accent-blue animate-spin" />
            </div>
          ) : filteredBindings.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-foreground-muted">
              <Keyboard className="w-12 h-12 mb-4 opacity-30" />
              <p className="text-lg">No keybindings found</p>
              <p className="text-sm">Try adjusting your search or filter</p>
            </div>
          ) : (
            <div className="space-y-1">
              {filteredBindings.map((binding, _index) => {
                const originalIndex = keybindings.findIndex(b => b === binding)
                const isConflict = conflictKeys.has(`${binding.key.toLowerCase()}|${binding.when || ''}`)
                return (
                  <KeybindingRow
                    key={originalIndex}
                    binding={binding}
                    index={originalIndex}
                    isEditing={editingIndex === originalIndex}
                    isConflict={isConflict}
                    onEdit={handleEdit}
                    onDelete={handleDelete}
                    onMoveUp={handleMoveUp}
                    onMoveDown={handleMoveDown}
                  />
                )
              })}
              <AddKeybindingRow onAdd={handleAddKeybinding} />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-3 border-t border-border bg-tertiary/50">
          <div className="flex items-center gap-4 text-sm text-foreground-muted">
            <kbd className="px-1.5 py-0.5 bg-primary rounded">Enter</kbd> Save &nbsp;
            <kbd className="px-1.5 py-0.5 bg-primary rounded">Esc</kbd> Cancel &nbsp;
            <kbd className="px-1.5 py-0.5 bg-primary rounded">Click</kbd> Record Key
          </div>
          <div className="text-xs text-foreground-muted">
            {conflicts.length > 0 && <span className="text-error mr-2">⚠ {conflicts.length} conflicts</span>}
            Keybindings are saved to keybindings.json
          </div>
        </div>
      </div>
    </div>
  )
}