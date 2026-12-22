import { afterEach, describe, expect, it } from 'vitest'
import { applyTheme, BUILTIN_THEMES, getBuiltinTheme, mixHexColors, normalizeThemeId } from '../themes'

afterEach(() => {
  document.documentElement.removeAttribute('data-theme')
  document.documentElement.removeAttribute('style')
})

describe('themes', () => {
  it('resolves legacy saved theme names', () => {
    expect(normalizeThemeId('Dark+')).toBe('dark-plus')
    expect(getBuiltinTheme('Light+').id).toBe('light-plus')
  })

  it('mixes theme colors into Monaco-compatible hex values', () => {
    expect(mixHexColors('#d4d4d4', '#1e1e1e', 0.6)).toBe('#8b8b8b')
    for (const theme of BUILTIN_THEMES) {
      expect(mixHexColors(theme.colors['editor.foreground'], theme.colors['editor.background'], 0.6))
        .toMatch(/^#[\da-f]{6}$/i)
    }
  })

  it('applies selected colors to the document theme variables', () => {
    const theme = applyTheme('dracula')

    expect(document.documentElement.dataset.theme).toBe('dracula')
    expect(document.documentElement.style.getPropertyValue('--bg-primary')).toBe(theme.colors['editor.background'])
    expect(document.documentElement.style.getPropertyValue('--fg-primary')).toBe(theme.colors['editor.foreground'])
    expect(document.documentElement.style.getPropertyValue('--fg-muted')).toContain('color-mix')
    expect(document.documentElement.style.getPropertyValue('--bg-status-bar')).toBe(theme.colors['statusBar.background'])
  })
})
