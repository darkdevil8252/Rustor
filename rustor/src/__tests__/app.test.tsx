import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from '../App'

const uiResizeMock = vi.hoisted(() => ({
  resizeSidebar: vi.fn(),
  resizePanel: vi.fn(),
  setSidebarWidth: vi.fn(),
  setPanelHeight: vi.fn(),
}))

vi.mock('@tauri-apps/plugin-dialog', () => ({
  open: vi.fn(),
}))

vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn(async () => vi.fn()),
}))

vi.mock('../store/workspace', () => {
  const state = {
    openFiles: [],
    activeFilePath: null,
    saveFile: vi.fn(),
    closeFile: vi.fn(),
    openFolder: vi.fn(),
  }
  return {
    useWorkspaceStore: Object.assign(vi.fn(() => state), { getState: () => state }),
  }
})

vi.mock('../store/ui', () => ({
  useUIStore: vi.fn(() => ({
    setCommandPaletteOpen: vi.fn(),
    toggleSidebar: vi.fn(),
    togglePanel: vi.fn(),
    isSidebarOpen: true,
    isPanelOpen: true,
    activePanelTab: 'terminal',
    sidebarWidth: 280,
    panelHeight: 300,
    ...uiResizeMock,
  })),
}))

vi.mock('../store/settings', () => ({
  useSettingsStore: vi.fn(() => ({ loadUserSettings: vi.fn(async () => {}) })),
}))

vi.mock('../store/keybindings', () => ({
  useKeybindingsStore: vi.fn(() => ({
    loadKeybindings: vi.fn(async () => {}),
    loadProfiles: vi.fn(async () => {}),
  })),
}))

vi.mock('../components/Editor', () => ({ default: () => null }))
vi.mock('../components/Sidebar', () => ({ default: () => null }))
vi.mock('../components/Panel', () => ({ default: () => null }))
vi.mock('../components/TitleBar', async () => {
  const { forwardRef } = await import('react')
  return { default: forwardRef(() => null) }
})
vi.mock('../components/StatusBar', () => ({ default: () => null }))
vi.mock('../components/CommandPalette', () => ({ default: () => null }))
vi.mock('../components/Settings', () => ({ default: () => null }))
vi.mock('../components/KeybindingsEditor', () => ({ default: () => null }))
vi.mock('../components/ThemeSelector', () => ({ default: () => null }))
vi.mock('../components/Toast', () => ({
  ToastProviderWithContainer: ({ children }: { children: React.ReactNode }) => children,
}))

describe('App', () => {
  it('shows a welcome screen when no file is active', async () => {
    render(<App />)

    expect(await screen.findByText('Welcome to Rustor')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open Folder' })).toBeInTheDocument()
  })

  it('resizes the sidebar and bottom panel with their handles', async () => {
    render(<App />)

    const sidebarHandle = await screen.findByRole('separator', { name: 'Resize sidebar' })
    fireEvent.mouseDown(sidebarHandle, { button: 0, clientX: 280 })
    fireEvent.mouseMove(window, { clientX: 340 })
    expect(uiResizeMock.resizeSidebar).toHaveBeenCalledWith(340)
    fireEvent.mouseUp(window)

    const panelHandle = screen.getByRole('separator', { name: 'Resize bottom panel' })
    fireEvent.mouseDown(panelHandle, { button: 0, clientY: 400 })
    fireEvent.mouseMove(window, { clientY: 350 })
    expect(uiResizeMock.resizePanel).toHaveBeenCalledWith(350)
    fireEvent.mouseUp(window)
  })
})
