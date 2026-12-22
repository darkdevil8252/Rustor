import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import CommandPalette from '../components/CommandPalette'
import MenuBar from '../components/MenuBar'
import Panel from '../components/Panel'
import TitleBar from '../components/TitleBar'
import HelpModals from '../components/HelpModals'
import { useWorkspaceStore } from '../store/workspace'
import { useUIStore } from '../store/ui'
import { useSettingsStore } from '../store/settings'
import { terminalController, type TerminalBridge } from '../services/terminalController'

vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn().mockResolvedValue(vi.fn()),
}))

vi.mock('xterm', () => ({
  Terminal: class {
    cols = 80
    rows = 24
    options: Record<string, unknown> = {}
    open() {}
    onResize() { return { dispose() {} } }
    onData() { return { dispose() {} } }
    write() {}
    reset() {}
    focus() {}
    dispose() {}
    resize() {}
  },
}))

describe('Rustor Application Menu Bar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useWorkspaceStore.setState({
      rootPath: null,
      fileTree: [],
      openFiles: [],
      activeFilePath: null,
      isLoading: false,
      error: null,
      navigationHistory: [],
      navigationIndex: -1,
      recentItems: [],
    })
    useUIStore.setState({
      isSidebarOpen: true,
      isPanelOpen: false,
      isStatusBarVisible: true,
      isFullScreen: false,
      zoomLevel: 0,
      activePanelTab: 'terminal',
      activeSidebarTab: 'explorer',
      isCommandPaletteOpen: false,
      isQuickOpenOpen: false,
      activeModal: 'none',
    })
    localStorage.removeItem('rustor:recentCommands')
  })

  it('renders the 8 top-level menus in exact VS Code order', () => {
    render(<MenuBar />)
    const menubar = screen.getByRole('menubar', { name: 'Application Menu' })
    const topItems = Array.from(menubar.querySelectorAll(':scope > div > button'))

    expect(topItems.map(el => el.textContent)).toEqual([
      'File',
      'Edit',
      'Selection',
      'View',
      'Go',
      'Run',
      'Terminal',
      'Help',
    ])
  })

  it('opens dropdown on click, switches menus on hover, and closes on Escape or outside click', () => {
    render(
      <div>
        <MenuBar />
        <div data-testid="outside">Outside</div>
      </div>
    )

    // Click File menu
    fireEvent.click(screen.getByRole('menuitem', { name: 'File' }))
    expect(screen.getByRole('menu', { name: 'File menu' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /New File/ })).toBeInTheDocument()

    // Hover over Edit switches immediately without needing another click
    fireEvent.mouseEnter(screen.getByRole('menuitem', { name: 'Edit' }))
    expect(screen.queryByRole('menu', { name: 'File menu' })).not.toBeInTheDocument()
    expect(screen.getByRole('menu', { name: 'Edit menu' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Toggle Line Comment/ })).toBeInTheDocument()

    // Clicking the menu opened by hover should keep it open rather than toggling it closed.
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }))
    expect(screen.getByRole('menu', { name: 'Edit menu' })).toBeInTheDocument()

    // Escape closes dropdown
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu', { name: 'Edit menu' })).not.toBeInTheDocument()

    // Reopen and click outside to close
    fireEvent.click(screen.getByRole('menuitem', { name: 'Help' }))
    expect(screen.getByRole('menu', { name: 'Help menu' })).toBeInTheDocument()
    fireEvent.mouseDown(screen.getByTestId('outside'))
    expect(screen.queryByRole('menu', { name: 'Help menu' })).not.toBeInTheDocument()
  })

  it('supports keyboard navigation across top-level menus, items, and nested submenus', () => {
    render(<MenuBar />)

    const viewBtn = screen.getByRole('menuitem', { name: 'View' })
    viewBtn.focus()

    // ArrowDown opens View menu
    fireEvent.keyDown(viewBtn, { key: 'ArrowDown' })
    expect(screen.getByRole('menu', { name: 'View menu' })).toBeInTheDocument()

    // ArrowRight moves to Go menu
    fireEvent.keyDown(document, { key: 'ArrowRight' })
    expect(screen.getByRole('menu', { name: 'Go menu' })).toBeInTheDocument()

    // ArrowLeft moves back to View menu
    fireEvent.keyDown(document, { key: 'ArrowLeft' })
    expect(screen.getByRole('menu', { name: 'View menu' })).toBeInTheDocument()

    // Hover Appearance opens nested Appearance submenu
    const appearanceItem = screen.getByRole('menuitem', { name: /Appearance/ })
    fireEvent.mouseEnter(appearanceItem)
    expect(screen.getByRole('menu', { name: 'Appearance submenu' })).toBeInTheDocument()

    // Clicking Show Status Bar toggles status bar visibility
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: /Show Status Bar/ }))
    expect(useUIStore.getState().isStatusBarVisible).toBe(false)
  })

  it('connects menu items to real functionality and disables unsupported commands', () => {
    render(
      <>
        <MenuBar />
        <HelpModals />
      </>
    )

    // File > New File creates a real untitled editor tab
    fireEvent.click(screen.getByRole('menuitem', { name: 'File' }))
    // Save is disabled when no file is open
    const saveWhenEmpty = screen.getByRole('menuitem', { name: /^Save\s*Ctrl\+S$/ })
    expect(saveWhenEmpty).toHaveAttribute('aria-disabled', 'true')

    fireEvent.click(screen.getByRole('menuitem', { name: /New File/ }))
    expect(useWorkspaceStore.getState().openFiles).toHaveLength(1)
    expect(useWorkspaceStore.getState().openFiles[0].name).toMatch(/^Untitled-/)

    // Run > Start Debugging is disabled (DAP not implemented) and clicking does not close/fake it
    fireEvent.click(screen.getByRole('menuitem', { name: 'Run' }))
    const startDebug = screen.getByRole('menuitem', { name: /Start Debugging/ })
    expect(startDebug).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(startDebug)
    expect(screen.getByRole('menu', { name: 'Run menu' })).toBeInTheDocument()

    // Help > Check for Updates is disabled; Help > About Rustor opens About modal
    fireEvent.mouseEnter(screen.getByRole('menuitem', { name: 'Help' }))
    const checkUpdates = screen.getByRole('menuitem', { name: /Check for Updates/ })
    expect(checkUpdates).toHaveAttribute('aria-disabled', 'true')

    fireEvent.click(screen.getByRole('menuitem', { name: /About Rustor/ }))
    expect(screen.getByRole('dialog', { name: 'About Rustor' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Rustor logo' })).toHaveAttribute(
      'src',
      '/rustor-logo.png',
    )
  })

  it('updates default terminal shell from Terminal > Select Default Profile submenu', () => {
    useSettingsStore.setState({
      userSettings: {
        ...(useSettingsStore.getState().userSettings as any),
        terminal: {
          shell: 'powershell.exe',
          fontSize: 14,
          fontFamily: 'monospace',
          cursorBlink: true,
          cursorStyle: 'block',
          scrollback: 10000,
          env: {},
        },
      },
      mergedSettings: {
        ...(useSettingsStore.getState().mergedSettings as any),
        terminal: {
          shell: 'powershell.exe',
          fontSize: 14,
          fontFamily: 'monospace',
          cursorBlink: true,
          cursorStyle: 'block',
          scrollback: 10000,
          env: {},
        },
      },
    })
    const spy = vi.spyOn(useSettingsStore.getState(), 'updateUserSetting').mockResolvedValue()

    render(<MenuBar />)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Terminal' }))
    fireEvent.mouseEnter(screen.getByRole('menuitem', { name: /Select Default Profile/ }))

    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: /Command Prompt/ }))
    expect(spy).toHaveBeenCalledWith('terminal', 'shell', 'cmd.exe')
  })

  it('executes Terminal > New Terminal from a real click sequence', async () => {
    const user = userEvent.setup()
    const newTerminal = vi.spyOn(terminalController, 'newTerminal')
    vi.mocked(invoke).mockResolvedValue(undefined)
    render(
      <>
        <TitleBar />
        <Panel />
      </>
    )

    await user.click(screen.getByRole('menuitem', { name: 'Terminal' }))
    await user.click(screen.getByRole('menuitem', { name: /^New Terminal/ }))

    expect(newTerminal).toHaveBeenCalledOnce()
    expect(useUIStore.getState().isPanelOpen).toBe(true)
    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith('create_terminal', expect.any(Object))
      expect(screen.getAllByRole('tab')).toHaveLength(2)
    })
  })

  it('opens the command palette with Ctrl+Shift+P and runs New Terminal', async () => {
    const user = userEvent.setup()
    vi.mocked(invoke).mockResolvedValue(undefined)
    render(
      <>
        <TitleBar />
        <CommandPalette />
        <Panel />
      </>
    )

    fireEvent.keyDown(window, { key: 'P', ctrlKey: true, shiftKey: true })
    const input = await screen.findByRole('textbox', { name: 'Search commands' })
    await user.type(input, 'New Terminal')
    await user.click(screen.getByRole('option', { name: /Terminal: New Terminal/ }))

    expect(useUIStore.getState().isPanelOpen).toBe(true)
    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith('create_terminal', expect.any(Object))
      expect(screen.getAllByRole('tab')).toHaveLength(2)
    })
  })

  it('exposes and executes recent files and terminal profiles in the command palette', async () => {
    const user = userEvent.setup()
    useWorkspaceStore.setState({
      recentItems: [{ path: 'C:\\workspace\\README.md', name: 'README.md', type: 'file' }],
    })
    const openFile = vi
      .spyOn(useWorkspaceStore.getState(), 'openFile')
      .mockResolvedValue(undefined)
    const updateSetting = vi
      .spyOn(useSettingsStore.getState(), 'updateUserSetting')
      .mockResolvedValue(undefined)
    act(() => useUIStore.getState().setCommandPaletteOpen(true))
    render(<CommandPalette />)

    const input = screen.getByRole('textbox', { name: 'Search commands' })
    await user.type(input, 'Open Recent: README.md')
    await user.click(screen.getByRole('option', { name: /Open Recent: README.md/ }))
    expect(openFile).toHaveBeenCalledWith('C:\\workspace\\README.md')

    act(() => useUIStore.getState().setCommandPaletteOpen(true))
    const profileInput = await screen.findByRole('textbox', { name: 'Search commands' })
    await user.type(profileInput, 'Command Prompt')
    await user.click(
      screen.getByRole('option', { name: /Terminal: Select Default Profile - Command Prompt/ })
    )
    expect(updateSetting).toHaveBeenCalledWith('terminal', 'shell', 'cmd.exe')
  })

  it('refreshes command availability when a terminal session becomes active', () => {
    act(() => useUIStore.getState().setCommandPaletteOpen(true))
    const bridge: TerminalBridge = {
      createSession: async () => 1,
      splitSession: async () => 2,
      clearActive: vi.fn(),
      killActive: async () => {},
      sendText: async () => {},
      hasActiveSession: () => true,
    }

    render(<CommandPalette />)
    const input = screen.getByRole('textbox', { name: 'Search commands' })
    fireEvent.change(input, { target: { value: 'Clear Terminal' } })
    expect(screen.getByRole('option', { name: /Clear Terminal/ })).toBeDisabled()

    act(() => terminalController.register(bridge))
    expect(screen.getByRole('option', { name: /Clear Terminal/ })).toBeEnabled()
    act(() => terminalController.unregister(bridge))
  })
})
