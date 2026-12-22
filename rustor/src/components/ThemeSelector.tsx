import { useEffect, useState } from 'react'
import { Search, X, Palette, Download, Check } from 'lucide-react'
import { useSettingsStore } from '../store/settings'
import { applyTheme, BUILTIN_THEMES, normalizeThemeId } from '../themes'

interface ThemeSelectorProps {
  isOpen: boolean
  onClose: () => void
}

export default function ThemeSelector({ isOpen, onClose }: ThemeSelectorProps) {
  const { mergedSettings, updateUserSetting } = useSettingsStore()
  const [searchQuery, setSearchQuery] = useState('')

  const currentTheme = normalizeThemeId(mergedSettings?.workbench?.theme)

  useEffect(() => {
    applyTheme(currentTheme)
  }, [currentTheme])

  const filteredThemes = BUILTIN_THEMES.filter(t => 
    t.name.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const handleApplyTheme = (theme: (typeof BUILTIN_THEMES)[number]) => {
    applyTheme(theme.id)
    void updateUserSetting('workbench', 'theme', theme.id)
    onClose()
  }

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      onClick={() => onClose()}
    >
      <div className="w-full max-w-2xl mx-4 bg-secondary border border-border rounded-lg shadow-xl overflow-hidden animate-fade-in">
        <div className="relative p-3">
          <Palette className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-foreground-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search themes..."
            className="w-full px-10 py-2 pl-10 text-foreground bg-tertiary border border-border rounded focus:border-border-focus focus:ring-1 focus:ring-border-focus outline-none"
            autoFocus
          />
          <button
            onClick={() => onClose()}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-foreground-muted hover:text-foreground transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="border-t border-border max-h-[400px] overflow-y-auto">
          {BUILTIN_THEMES.map(theme => (
            <button
              key={theme.id}
              onClick={() => handleApplyTheme(theme)}
              className={`w-full px-3 py-2 text-left transition-colors flex items-center gap-3 ${
                theme.id === currentTheme ? 'bg-hover' : 'hover:bg-hover/50'
              }`}
            >
              <span className="w-5 h-5 flex items-center justify-center text-foreground-muted">
                <Palette className="w-4 h-4" />
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-sm text-foreground truncate">{theme.name}</div>
                <div className="text-xs text-foreground-muted truncate capitalize">{theme.type}</div>
              </div>
              {theme.id === currentTheme && <Check className="w-4 h-4 text-accent-blue" />}
            </button>
          ))}
        </div>
        <div className="px-3 py-2 border-t border-border bg-tertiary/50 text-xs text-foreground-muted">
          <kbd className="px-1.5 py-0.5 bg-primary rounded">Enter</kbd> Apply &nbsp;
          <kbd className="px-1.5 py-0.5 bg-primary rounded">Esc</kbd> Close &nbsp;
          <kbd className="px-1.5 py-0.5 bg-primary rounded">↑/↓</kbd> Navigate
        </div>
      </div>
    </div>
  )
}