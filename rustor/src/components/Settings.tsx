import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { Search, X, ChevronRight, RotateCcw, RefreshCcw, Palette, Type, Terminal, Layout, FileText, Plug, Zap, Globe } from 'lucide-react'
import { useSettingsStore, SettingsCategory, SettingDefinition, UserSettings, WorkspaceSettings } from '../store/settings'
import { useEditorSettings, useWorkbenchSettings, useTerminalSettings } from '../store/settings'
import { useUIStore } from '../store/ui'

interface SettingsProps {
  isOpen: boolean
  onClose: () => void
}

const SettingInput: React.FC<{
  definition: SettingDefinition
  value: unknown
  onChange: (value: unknown) => void
  isModified: boolean
  onPreviewChange?: (value: unknown) => void
}> = ({ definition, value, onChange, isModified, onPreviewChange }) => {
  const [isEditing, setIsEditing] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const selectRef = useRef<HTMLSelectElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (isEditing) {
      if (definition.type === 'enum' && selectRef.current) {
        selectRef.current.focus()
      } else if ((definition.type === 'array' || definition.type === 'object') && textareaRef.current) {
        textareaRef.current.focus()
      } else if (inputRef.current) {
        inputRef.current.focus()
      }
    }
  }, [isEditing, definition.type])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    let newValue: unknown = e.target.value

    if (definition.type === 'number') {
      newValue = parseFloat(e.target.value)
    } else if (definition.type === 'boolean') {
      newValue = (e.target as HTMLInputElement).checked
    } else if (definition.type === 'array') {
      try {
        newValue = JSON.parse(e.target.value)
      } catch {
        newValue = e.target.value.split(',').map(s => s.trim())
      }
    }

    onChange(newValue)
    onPreviewChange?.(newValue)
  }

  const handleBlur = () => {
    setIsEditing(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && definition.type !== 'array' && definition.type !== 'object') {
      handleBlur()
    }
    if (e.key === 'Escape') {
      setIsEditing(false)
      if (inputRef.current) {
        inputRef.current.value = String(value)
      }
    }
  }

  const renderInput = () => {
    const stringValue = String(value)

    switch (definition.type) {
      case 'boolean':
        return (
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              ref={inputRef}
              type="checkbox"
              checked={value as boolean}
              onChange={handleChange}
              className="w-4 h-4 rounded border-border bg-tertiary text-accent-blue focus:ring-accent-blue"
            />
            <span className="text-sm text-foreground-muted">Enabled</span>
          </label>
        )

      case 'enum':
        return (
          <select
            ref={selectRef}
            value={stringValue}
            onChange={handleChange}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            className="w-full px-2 py-1.5 text-sm bg-tertiary border border-border rounded focus:border-border-focus focus:ring-1 focus:ring-border-focus outline-none appearance-none"
          >
            {definition.options?.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        )

      case 'number':
        return (
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="number"
              value={stringValue}
              onChange={handleChange}
              onBlur={handleBlur}
              onKeyDown={handleKeyDown}
              className="w-24 px-2 py-1.5 text-sm bg-tertiary border border-border rounded focus:border-border-focus focus:ring-1 focus:ring-border-focus outline-none"
              step={definition.key.includes('fontSize') ? '1' : 'any'}
            />
            <input
              type="range"
              min={definition.key.includes('fontSize') ? '8' : '0'}
              max={definition.key.includes('fontSize') ? '32' : '100'}
              value={stringValue}
              onChange={handleChange}
              className="flex-1 h-2 bg-tertiary rounded-lg appearance-none accent-accent-blue"
            />
          </div>
        )

      case 'array':
      case 'object':
        return (
          <textarea
            ref={textareaRef}
            value={stringValue}
            onChange={handleChange}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            className="w-full px-2 py-1.5 text-sm font-mono bg-tertiary border border-border rounded focus:border-border-focus focus:ring-1 focus:ring-border-focus outline-none min-h-[60px] resize-y"
            placeholder={`JSON ${definition.type}`}
            spellCheck={false}
          />
        )

      default:
        return (
          <input
            ref={inputRef}
            type="text"
            value={stringValue}
            onChange={handleChange}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            className="w-full px-2 py-1.5 text-sm bg-tertiary border border-border rounded focus:border-border-focus focus:ring-1 focus:ring-border-focus outline-none"
          />
        )
    }
  }

  return (
    <div className={`flex items-start gap-3 p-3 rounded-lg transition-colors ${isModified ? 'bg-hover/50' : ''} hover:bg-hover/30 group`}>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-medium text-foreground truncate">{definition.label}</span>
          {isModified && <span className="text-xs text-warning">● Modified</span>}
          {definition.requiresRestart && <span className="text-xs text-warning">⟳ Restart required</span>}
          {definition.deprecated && <span className="text-xs text-error">⚠ Deprecated</span>}
        </div>
        <p className="text-xs text-foreground-muted mt-0.5 line-clamp-2">{definition.description}</p>
      </div>
      <div className="flex items-center gap-2 w-72 flex-shrink-0">
        {renderInput()}
        {isModified && (
          <button
            onClick={() => onChange(definition.default)}
            className="p-1.5 text-foreground-muted hover:text-foreground transition-colors rounded opacity-0 group-hover:opacity-100"
            title="Reset to default"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  )
}

// Category icons
const categoryIcons: Record<string, React.ReactNode> = {
  Common: <Layout className="w-4 h-4" />,
  Editor: <Type className="w-4 h-4" />,
  Terminal: <Terminal className="w-4 h-4" />,
  Workbench: <Layout className="w-4 h-4" />,
  Files: <FileText className="w-4 h-4" />,
  Extensions: <Plug className="w-4 h-4" />,
  Rust: <Zap className="w-4 h-4" />,
}

const CategoryItem: React.FC<{
  category: SettingsCategory
  isActive: boolean
  onClick: () => void
  matchCount: number
}> = ({ category, isActive, onClick, matchCount }) => (
  <button
    onClick={onClick}
    className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg transition-colors text-left ${
      isActive
        ? 'bg-accent-blue/20 text-accent-blue border-l-2 border-accent-blue'
        : 'text-foreground-muted hover:bg-hover hover:text-foreground'
    }`}
  >
    <span className="w-5 h-5 flex items-center justify-center flex-shrink-0">
      {category.icon || categoryIcons[category.id] || <Globe className="w-4 h-4" />}
    </span>
    <span className="font-medium truncate">{category.label}</span>
    {matchCount > 0 && (
      <span className="ml-auto px-2 py-0.5 text-xs bg-accent-blue/20 text-accent-blue rounded-full">
        {matchCount}
      </span>
    )}
    <ChevronRight className="w-4 h-4 flex-shrink-0 text-foreground-muted" />
  </button>
)

const SettingRow: React.FC<{
  definition: SettingDefinition
  value: unknown
  onChange: (value: unknown) => void
  isModified: boolean
  onPreviewChange?: (value: unknown) => void
}> = ({ definition, value, onChange, isModified, onPreviewChange }) => (
  <SettingInput
    definition={definition}
    value={value}
    onChange={onChange}
    isModified={isModified}
    onPreviewChange={onPreviewChange}
  />
)

// Live Preview Component
const LivePreview: React.FC = () => {
  const editorSettings = useEditorSettings()
  const workbenchSettings = useWorkbenchSettings()
  const terminalSettings = useTerminalSettings()

  return (
    <div className="w-full bg-primary border border-border rounded-lg overflow-hidden">
      <div className="p-3 border-b border-border bg-tertiary flex items-center gap-2">
        <span className="text-xs font-medium text-foreground-secondary uppercase tracking-wider">LIVE PREVIEW</span>
      </div>
      <div className="p-4 space-y-4" style={{ 
        fontFamily: editorSettings.fontFamily, 
        fontSize: `${editorSettings.fontSize}px`,
        lineHeight: editorSettings.lineHeight / editorSettings.fontSize,
      }}>
        <div className="font-mono text-sm" style={{ 
          fontFamily: terminalSettings.fontFamily, 
          fontSize: `${terminalSettings.fontSize}px`,
        }}>
          <div className="text-foreground-muted mb-2">// Terminal Preview</div>
          <div className="text-success">$ </div>
          <div className="text-foreground">echo "Hello, Rustor!"</div>
          <div className="text-foreground-muted">Hello, Rustor!</div>
        </div>
        <div className="border-t border-border pt-4">
          <div className="text-foreground-muted mb-2">// Editor Preview</div>
          <pre className="bg-tertiary p-3 rounded text-sm overflow-x-auto"><code>{`function greet(name: string): string {
  return \`Hello, \${name}!\`;
}

const message = greet("Rustor");
console.log(message);`}</code></pre>
        </div>
      </div>
    </div>
  )
}

export default function Settings({ isOpen, onClose }: SettingsProps) {
  const {
    userSettings,
    mergedSettings,
    searchQuery,
    activeCategory,
    showModifiedOnly,
    loadUserSettings,
    updateUserSetting,
    updateWorkspaceSetting,
    resetUserSettings,
    resetWorkspaceSettings,
    setSearchQuery,
    setActiveCategory,
    setShowModifiedOnly,
    getSettingDefinition,
    getCategories,
    workspacePath,
  } = useSettingsStore()

  const { setSidebarWidth, setPanelHeight } = useUIStore()
  const [showWorkspaceSettings, setShowWorkspaceSettings] = useState(false)
  const [previewSettings, setPreviewSettings] = useState<Record<string, unknown>>({})

  useEffect(() => {
    if (isOpen) {
      loadUserSettings()
    }
  }, [isOpen, loadUserSettings])

  const categories = useMemo(() => getCategories(), [getCategories])

  const filteredCategories = useMemo(() => {
    if (!searchQuery) return categories

    return categories.map(cat => ({
      ...cat,
      settings: cat.settings.filter(def => {
        const searchLower = searchQuery.toLowerCase()
        return (
          def.label.toLowerCase().includes(searchLower) ||
          def.description.toLowerCase().includes(searchLower) ||
          def.key.toLowerCase().includes(searchLower)
        )
      }),
      matchCount: cat.settings.filter(def => {
        const searchLower = searchQuery.toLowerCase()
        return (
          def.label.toLowerCase().includes(searchLower) ||
          def.description.toLowerCase().includes(searchLower) ||
          def.key.toLowerCase().includes(searchLower)
        )
      }).length,
    })).filter(cat => cat.settings.length > 0)
  }, [categories, searchQuery])

  const activeCategoryData = useMemo(() => {
    return filteredCategories.find(c => c.id === activeCategory) || filteredCategories[0]
  }, [filteredCategories, activeCategory])

  const handleSettingChange = useCallback((key: string, value: unknown, scope: 'user' | 'workspace') => {
    const [section, ...keyParts] = key.split('.')
    const settingKey = keyParts.join('.')

    if (scope === 'workspace' && workspacePath) {
      updateWorkspaceSetting(section as keyof WorkspaceSettings, settingKey, value)
    } else {
      updateUserSetting(section as keyof UserSettings, settingKey, value)
    }
    
    // Update preview settings
    setPreviewSettings(prev => ({ ...prev, [key]: value }))
  }, [updateUserSetting, updateWorkspaceSetting, workspacePath])

  const isSettingModified = (key: string): boolean => {
    if (!userSettings) return false
    const [section, ...keyParts] = key.split('.')
    const settingKey = keyParts.join('.')
    const userValue = (userSettings[section as keyof UserSettings] as Record<string, unknown>)?.[settingKey]
    const defaultDef = getSettingDefinition(key)
    if (!defaultDef) return false
    return JSON.stringify(userValue) !== JSON.stringify(defaultDef.default)
  }

  const getSettingValue = (key: string): unknown => {
    const [section, ...keyParts] = key.split('.')
    const settingKey = keyParts.join('.')
    
    // Check preview settings first
    if (previewSettings[key] !== undefined) {
      return previewSettings[key]
    }
    
    const merged = mergedSettings
    if (merged) {
      return (merged[section as keyof UserSettings] as Record<string, unknown>)?.[settingKey]
    }
    const def = getSettingDefinition(key)
    return def?.default
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 animate-fade-in" onClick={onClose}>
      <div className="w-full max-w-6xl h-[90vh] max-h-[90vh] mx-4 my-8 bg-secondary border border-border rounded-lg shadow-xl overflow-hidden flex flex-col animate-slide-up" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border bg-tertiary/50">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-foreground">Settings</h2>
            <span className="px-2 py-0.5 text-xs bg-tertiary text-foreground-muted rounded">
              {workspacePath ? 'Workspace' : 'User'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowWorkspaceSettings(!showWorkspaceSettings)}
              className={`px-3 py-1.5 text-sm rounded transition-colors ${
                showWorkspaceSettings
                  ? 'bg-accent-blue text-white'
                  : 'bg-tertiary text-foreground-muted hover:bg-hover hover:text-foreground'
              }`}
            >
              {showWorkspaceSettings ? 'Workspace Settings' : 'User Settings'}
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded hover:bg-hover transition-colors btn-icon"
            >
              <X className="w-5 h-5 text-foreground-muted" />
            </button>
          </div>
        </div>

        {/* Search & Toolbar */}
        <div className="flex items-center gap-3 p-3 border-b border-border bg-tertiary/30">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground-muted" />
            <input
              type="text"
              placeholder="Search settings..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full px-9 py-1.5 pl-10 text-sm bg-tertiary border border-border rounded focus:border-border-focus focus:ring-1 focus:ring-border-focus outline-none input-field"
              autoFocus
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-foreground-muted hover:text-foreground btn-icon"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-sm text-foreground-muted cursor-pointer">
              <input
                type="checkbox"
                checked={showModifiedOnly}
                onChange={e => setShowModifiedOnly(e.target.checked)}
                className="w-4 h-4 rounded border-border bg-tertiary text-accent-blue focus:ring-accent-blue"
              />
              Modified Only
            </label>
            <button
              onClick={showWorkspaceSettings ? resetWorkspaceSettings : resetUserSettings}
              className="px-3 py-1.5 text-sm bg-tertiary text-foreground-muted hover:bg-hover hover:text-foreground rounded transition-colors flex items-center gap-1.5 btn-interactive"
            >
              <RefreshCcw className="w-4 h-4" />
              Reset
            </button>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 flex overflow-hidden">
          {/* Categories Sidebar */}
          <div className="w-52 border-r border-border bg-tertiary/30 overflow-y-auto flex-shrink-0">
            <nav className="p-2" role="navigation" aria-label="Settings categories">
              {filteredCategories.map(cat => (
                <CategoryItem
                  key={cat.id}
                  category={cat}
                  isActive={activeCategory === cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  matchCount={cat.matchCount || 0}
                />
              ))}
            </nav>
          </div>

          {/* Settings Content + Preview */}
          <div className="flex-1 flex flex-col overflow-hidden min-w-0">
            <div className="flex-1 flex overflow-hidden">
              {/* Settings List */}
              <div className="flex-1 flex flex-col overflow-hidden min-w-0">
                {activeCategoryData ? (
                  <>
                    <div className="px-4 py-3 border-b border-border bg-tertiary/30">
                      <h3 className="font-medium text-foreground">{activeCategoryData.label}</h3>
                      <p className="text-sm text-foreground-muted">{activeCategoryData.settings.length} settings</p>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4">
                      {activeCategoryData.settings.length === 0 ? (
                        <div className="flex items-center justify-center h-64 text-foreground-muted">
                          No settings found
                        </div>
                      ) : (
                        <div className="space-y-1 max-w-3xl">
                          {activeCategoryData.settings
                            .filter(def => !showModifiedOnly || isSettingModified(def.key))
                            .map(def => {
                              const value = getSettingValue(def.key)
                              const modified = isSettingModified(def.key)
                              return (
                                <SettingRow
                                  key={def.key}
                                  definition={def}
                                  value={value}
                                  onChange={(v) => handleSettingChange(def.key, v, showWorkspaceSettings ? 'workspace' : 'user')}
                                  isModified={modified}
                                  onPreviewChange={(v) => setPreviewSettings(prev => ({ ...prev, [def.key]: v }))}
                                />
                              )
                            })}
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-foreground-muted">
                    Select a category to view settings
                  </div>
                )}
              </div>

              {/* Live Preview Panel */}
              <div className="w-80 border-l border-border bg-tertiary/30 flex-shrink-0 hidden lg:block">
                <LivePreview />
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-3 border-t border-border bg-tertiary/50">
          <div className="flex items-center gap-2 text-sm text-foreground-muted">
            <span>Settings are saved to</span>
            <code className="px-1.5 py-0.5 bg-primary rounded font-mono text-xs">
              {showWorkspaceSettings ? '.vscode/settings.json' : 'settings.json'}
            </code>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={onClose} className="px-4 py-2 text-sm bg-tertiary text-foreground rounded hover:bg-hover transition-colors btn-interactive">
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}