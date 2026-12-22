export interface BuiltinTheme {
  id: string
  name: string
  type: 'dark' | 'light'
  colors: Record<string, string>
}

export const BUILTIN_THEMES: BuiltinTheme[] = [
  {
    id: 'dark-plus',
    name: 'Dark+ (Default Dark)',
    type: 'dark',
    colors: {
      'editor.background': '#1e1e1e',
      'editor.foreground': '#d4d4d4',
      'activityBar.background': '#333333',
      'sideBar.background': '#252526',
      'panel.background': '#1e1e1e',
      'statusBar.background': '#007acc',
      'statusBar.foreground': '#ffffff',
      'tab.activeBackground': '#1e1e1e',
      'tab.inactiveBackground': '#252526',
      'tab.activeBorder': '#007acc',
    },
  },
  {
    id: 'light-plus',
    name: 'Light+ (Default Light)',
    type: 'light',
    colors: {
      'editor.background': '#ffffff',
      'editor.foreground': '#333333',
      'activityBar.background': '#f3f3f3',
      'sideBar.background': '#f3f3f3',
      'panel.background': '#ffffff',
      'statusBar.background': '#007acc',
      'statusBar.foreground': '#ffffff',
      'tab.activeBackground': '#ffffff',
      'tab.inactiveBackground': '#e8e8e8',
      'tab.activeBorder': '#007acc',
    },
  },
  {
    id: 'hc-black',
    name: 'High Contrast',
    type: 'dark',
    colors: {
      'editor.background': '#000000',
      'editor.foreground': '#ffffff',
      'activityBar.background': '#000000',
      'sideBar.background': '#000000',
      'panel.background': '#000000',
      'statusBar.background': '#ffffff',
      'statusBar.foreground': '#000000',
      'tab.activeBackground': '#000000',
      'tab.inactiveBackground': '#1a1a1a',
      'tab.activeBorder': '#ffffff',
    },
  },
  {
    id: 'monokai',
    name: 'Monokai',
    type: 'dark',
    colors: {
      'editor.background': '#272822',
      'editor.foreground': '#f8f8f2',
      'activityBar.background': '#272822',
      'sideBar.background': '#1e1e1e',
      'panel.background': '#272822',
      'statusBar.background': '#f92672',
      'statusBar.foreground': '#ffffff',
      'tab.activeBackground': '#272822',
      'tab.inactiveBackground': '#1e1e1e',
      'tab.activeBorder': '#f92672',
    },
  },
  {
    id: 'dracula',
    name: 'Dracula',
    type: 'dark',
    colors: {
      'editor.background': '#282a36',
      'editor.foreground': '#f8f8f2',
      'activityBar.background': '#44475a',
      'sideBar.background': '#282a36',
      'panel.background': '#282a36',
      'statusBar.background': '#6272a4',
      'statusBar.foreground': '#f8f8f2',
      'tab.activeBackground': '#282a36',
      'tab.inactiveBackground': '#44475a',
      'tab.activeBorder': '#bd93f9',
    },
  },
  {
    id: 'github-dark',
    name: 'GitHub Dark',
    type: 'dark',
    colors: {
      'editor.background': '#24292e',
      'editor.foreground': '#e1e4e8',
      'activityBar.background': '#24292e',
      'sideBar.background': '#24292e',
      'panel.background': '#24292e',
      'statusBar.background': '#176f2c',
      'statusBar.foreground': '#ffffff',
      'tab.activeBackground': '#24292e',
      'tab.inactiveBackground': '#2f363d',
      'tab.activeBorder': '#176f2c',
    },
  },
  {
    id: 'github-light',
    name: 'GitHub Light',
    type: 'light',
    colors: {
      'editor.background': '#ffffff',
      'editor.foreground': '#24292e',
      'activityBar.background': '#f6f8fa',
      'sideBar.background': '#ffffff',
      'panel.background': '#f6f8fa',
      'statusBar.background': '#176f2c',
      'statusBar.foreground': '#ffffff',
      'tab.activeBackground': '#ffffff',
      'tab.inactiveBackground': '#f6f8fa',
      'tab.activeBorder': '#176f2c',
    },
  },
  {
    id: 'solarized-light',
    name: 'Solarized Light',
    type: 'light',
    colors: {
      'editor.background': '#fdf6e3',
      'editor.foreground': '#657b83',
      'activityBar.background': '#eee8d5',
      'sideBar.background': '#fdf6e3',
      'panel.background': '#fdf6e3',
      'statusBar.background': '#268bd2',
      'statusBar.foreground': '#fdf6e3',
      'tab.activeBackground': '#fdf6e3',
      'tab.inactiveBackground': '#eee8d5',
      'tab.activeBorder': '#268bd2',
    },
  },
]

const LEGACY_THEME_IDS: Record<string, string> = {
  'Dark+': 'dark-plus',
  'Light+': 'light-plus',
  Dark: 'dark-plus',
  Light: 'light-plus',
  'High Contrast': 'hc-black',
}

export function normalizeThemeId(themeId?: string): string {
  const normalized = themeId ? LEGACY_THEME_IDS[themeId] || themeId : 'dark-plus'
  return BUILTIN_THEMES.some(theme => theme.id === normalized) ? normalized : 'dark-plus'
}

export function getBuiltinTheme(themeId?: string): BuiltinTheme {
  const id = normalizeThemeId(themeId)
  return BUILTIN_THEMES.find(theme => theme.id === id) || BUILTIN_THEMES[0]
}

export function mixHexColors(foreground: string, background: string, foregroundWeight: number): string {
  const toChannels = (color: string) => {
    const match = /^#?([\da-f]{6})$/i.exec(color)
    if (!match) {
      throw new Error(`Expected a 6-digit hex color, received "${color}"`)
    }

    return [0, 2, 4].map(offset => Number.parseInt(match[1].slice(offset, offset + 2), 16))
  }

  const foregroundChannels = toChannels(foreground)
  const backgroundChannels = toChannels(background)
  const backgroundWeight = 1 - foregroundWeight
  const channels = foregroundChannels.map((channel, index) =>
    Math.round(channel * foregroundWeight + backgroundChannels[index] * backgroundWeight),
  )

  return `#${channels.map(channel => channel.toString(16).padStart(2, '0')).join('')}`
}

export function applyTheme(themeId?: string): BuiltinTheme {
  const theme = getBuiltinTheme(themeId)
  const root = document.documentElement
  const { colors } = theme

  root.dataset.theme = theme.id
  root.style.setProperty('--bg-primary', colors['editor.background'])
  root.style.setProperty('--bg-secondary', colors['sideBar.background'])
  root.style.setProperty('--bg-tertiary', colors['activityBar.background'])
  root.style.setProperty('--bg-hover', colors['tab.inactiveBackground'])
  root.style.setProperty('--bg-panel', colors['panel.background'])
  root.style.setProperty('--bg-status-bar', colors['statusBar.background'])
  root.style.setProperty('--fg-status-bar', colors['statusBar.foreground'])
  root.style.setProperty('--bg-tab-active', colors['tab.activeBackground'])
  root.style.setProperty('--bg-tab-inactive', colors['tab.inactiveBackground'])
  root.style.setProperty('--border-tab-active', colors['tab.activeBorder'])
  root.style.setProperty('--fg-primary', colors['editor.foreground'])
  root.style.setProperty('--fg-secondary', `color-mix(in srgb, ${colors['editor.foreground']} 85%, ${colors['editor.background']})`)
  root.style.setProperty('--fg-muted', `color-mix(in srgb, ${colors['editor.foreground']} 60%, ${colors['editor.background']})`)
  root.style.setProperty('--accent-blue', colors['tab.activeBorder'])
  root.style.setProperty('--accent-blue-hover', colors['statusBar.background'])
  root.style.setProperty('--border-focus', colors['tab.activeBorder'])
  root.style.setProperty('--border-color', theme.type === 'light' ? '#d1d5da' : '#3c3c3c')
  root.style.setProperty('--scrollbar-track', colors['editor.background'])
  root.style.setProperty('--scrollbar-thumb', colors['sideBar.background'])
  root.style.setProperty('--scrollbar-thumb-hover', colors['tab.inactiveBackground'])

  return theme
}
