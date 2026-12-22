import { render, screen, fireEvent } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import Sidebar from '../components/Sidebar'
import Panel from '../components/Panel'
import { Editor } from '../components/Editor'
import { CommandPalette } from '../components/CommandPalette'
import { TitleBar } from '../components/TitleBar'
import { StatusBar } from '../components/StatusBar'
import { useWorkspaceStore } from '../store/workspace'
import { useUIStore } from '../store/ui'

// Mock the stores
vi.mock('../store/workspace', () => ({
  useWorkspaceStore: vi.fn(),
}))

vi.mock('../store/ui', () => ({
  useUIStore: vi.fn(),
}))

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

const mockWorkspaceStore = useWorkspaceStore as vi.Mock
const mockUIStore = useUIStore as vi.Mock

describe('Sidebar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockWorkspaceStore.mockReturnValue({
      fileTree: [],
      isLoading: false,
      error: null,
      rootPath: null,
      openFiles: [],
      activeFilePath: null,
      openFolder: vi.fn(),
      refreshFileTree: vi.fn(),
      readFile: vi.fn(),
      writeFile: vi.fn(),
      createFile: vi.fn(),
      createDirectory: vi.fn(),
      deleteFile: vi.fn(),
      renameFile: vi.fn(),
      openFile: vi.fn(),
      closeFile: vi.fn(),
      setActiveFile: vi.fn(),
      updateFileContent: vi.fn(),
      markFileDirty: vi.fn(),
      saveFile: vi.fn(),
      saveAllFiles: vi.fn(),
      setFileTreeExpanded: vi.fn(),
    })
    mockUIStore.mockReturnValue({
      isSidebarOpen: true,
      activeSidebarTab: 'explorer',
      toggleSidebar: vi.fn(),
      setSidebarOpen: vi.fn(),
    })
  })

  it('renders sidebar with empty state', () => {
    render(<Sidebar />)
    expect(screen.getByText('No folder opened')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Open Folder' })).toHaveLength(2)
  })

  it('shows Run and Debug in the activity bar and opens settings from Manage', () => {
    const onOpenSettings = vi.fn()
    render(<Sidebar onOpenSettings={onOpenSettings} />)

    expect(screen.getByRole('button', { name: 'Run and Debug' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Manage' }))
    expect(onOpenSettings).toHaveBeenCalledOnce()
  })

  it('renders file tree when available', () => {
    mockWorkspaceStore.mockReturnValue({
      ...mockWorkspaceStore(),
      fileTree: [
        { path: '/test/src', name: 'src', isDirectory: true, children: [], expanded: false },
        { path: '/test/README.md', name: 'README.md', isDirectory: false },
      ],
      rootPath: '/test',
      isLoading: false,
    })

    render(<Sidebar />)
    expect(screen.getByText('EXPLORER')).toBeInTheDocument()
    expect(screen.getByText('test')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New File' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New Folder' })).toBeInTheDocument()
    expect(screen.getByText('src')).toBeInTheDocument()
    expect(screen.getByText('README.md')).toBeInTheDocument()
  })

  it('shows loading state', () => {
    mockWorkspaceStore.mockReturnValue({
      ...mockWorkspaceStore(),
      isLoading: true,
      rootPath: '/test',
    })

    const { container } = render(<Sidebar />)
    expect(container.querySelector('.animate-spin')).toBeInTheDocument()
  })

  it('shows error state', () => {
    mockWorkspaceStore.mockReturnValue({
      ...mockWorkspaceStore(),
      error: 'Permission denied',
      isLoading: false,
      rootPath: '/test',
    })

    render(<Sidebar />)
    expect(screen.getByRole('alert')).toHaveTextContent('Permission denied')
  })
})

describe('Panel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUIStore.mockReturnValue({
      isPanelOpen: true,
      activePanelTab: 'terminal',
      setActivePanelTab: vi.fn(),
      setPanelOpen: vi.fn(),
      panelHeight: 300,
      setPanelHeight: vi.fn(),
      isSidebarOpen: true,
      toggleSidebar: vi.fn(),
      setSidebarOpen: vi.fn(),
      isCommandPaletteOpen: false,
      setCommandPaletteOpen: vi.fn(),
      sidebarWidth: 280,
      setSidebarWidth: vi.fn(),
      togglePanel: vi.fn(),
    })
    mockWorkspaceStore.mockReturnValue({
      openFiles: [],
      activeFilePath: null,
      openFile: vi.fn(),
      closeFile: vi.fn(),
      setActiveFile: vi.fn(),
      updateFileContent: vi.fn(),
      markFileDirty: vi.fn(),
      saveFile: vi.fn(),
      saveAllFiles: vi.fn(),
      fileTree: [],
      isLoading: false,
      error: null,
      rootPath: null,
      openFolder: vi.fn(),
      refreshFileTree: vi.fn(),
      readFile: vi.fn(),
      writeFile: vi.fn(),
      createFile: vi.fn(),
      deleteFile: vi.fn(),
      renameFile: vi.fn(),
      setFileTreeExpanded: vi.fn(),
    })
  })

  it('renders panel with terminal tab active', () => {
    render(<Panel />)
    expect(screen.getByRole('button', { name: 'Terminal' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Output' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Problems' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Debug Console' })).toBeInTheDocument()
  })

  it('switches tabs when clicked', () => {
    render(<Panel />)
    
    fireEvent.click(screen.getByRole('button', { name: 'Output' }))
    expect(mockUIStore().setActivePanelTab).toHaveBeenCalledWith('output')
    
    fireEvent.click(screen.getByRole('button', { name: 'Problems' }))
    expect(mockUIStore().setActivePanelTab).toHaveBeenCalledWith('problems')
  })

  it('keeps terminal mounted when the panel is closed', () => {
    const openState = mockUIStore()
    const { container, rerender } = render(<Panel />)
    expect(container.querySelector('button[aria-label="New Terminal"]')).not.toBeNull()

    mockUIStore.mockReturnValue({ ...openState, isPanelOpen: false })
    rerender(<Panel />)

    expect(container.firstElementChild).toHaveAttribute('hidden')
    expect(container.querySelector('button[aria-label="New Terminal"]')).not.toBeNull()
  })
})

describe('Editor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockWorkspaceStore.mockReturnValue({
      openFiles: [],
      activeFilePath: null,
      openFile: vi.fn(),
      closeFile: vi.fn(),
      setActiveFile: vi.fn(),
      updateFileContent: vi.fn(),
      markFileDirty: vi.fn(),
      saveFile: vi.fn(),
      saveAllFiles: vi.fn(),
      fileTree: [],
      isLoading: false,
      error: null,
      rootPath: null,
      openFolder: vi.fn(),
      refreshFileTree: vi.fn(),
      readFile: vi.fn(),
      writeFile: vi.fn(),
      createFile: vi.fn(),
      deleteFile: vi.fn(),
      renameFile: vi.fn(),
      setFileTreeExpanded: vi.fn(),
    })
    mockUIStore.mockReturnValue({
      isSidebarOpen: true,
      isPanelOpen: false,
      activePanelTab: 'terminal',
      isCommandPaletteOpen: false,
      sidebarWidth: 280,
      panelHeight: 300,
      toggleSidebar: vi.fn(),
      setSidebarOpen: vi.fn(),
      togglePanel: vi.fn(),
      setPanelOpen: vi.fn(),
      setActivePanelTab: vi.fn(),
      setCommandPaletteOpen: vi.fn(),
      setSidebarWidth: vi.fn(),
      setPanelHeight: vi.fn(),
    })
  })

  it('renders empty state when no files open', () => {
    render(<Editor />)
    expect(screen.getByText('No file opened')).toBeInTheDocument()
  })

  it('renders tabs for open files', () => {
    mockWorkspaceStore.mockReturnValue({
      ...mockWorkspaceStore(),
      openFiles: [
        { path: '/test/file1.txt', name: 'file1.txt', languageId: 'plaintext', content: 'content1', isDirty: false },
        { path: '/test/file2.txt', name: 'file2.txt', languageId: 'typescript', content: 'content2', isDirty: true },
      ],
      activeFilePath: '/test/file1.txt',
    })

    render(<Editor />)
    expect(screen.getByText('file1.txt')).toBeInTheDocument()
    expect(screen.getByText('file2.txt')).toBeInTheDocument()
    // Check dirty indicator
    expect(screen.getByText('●')).toBeInTheDocument()
  })

  it('switches active tab when clicked', () => {
    mockWorkspaceStore.mockReturnValue({
      ...mockWorkspaceStore(),
      openFiles: [
        { path: '/test/file1.txt', name: 'file1.txt', languageId: 'plaintext', content: 'content1', isDirty: false },
        { path: '/test/file2.txt', name: 'file2.txt', languageId: 'typescript', content: 'content2', isDirty: false },
      ],
      activeFilePath: '/test/file1.txt',
    })

    render(<Editor />)
    
    fireEvent.click(screen.getByText('file2.txt'))
    expect(mockWorkspaceStore().setActiveFile).toHaveBeenCalledWith('/test/file2.txt')
  })

  it('closes tab when close button clicked', () => {
    mockWorkspaceStore.mockReturnValue({
      ...mockWorkspaceStore(),
      openFiles: [
        { path: '/test/file1.txt', name: 'file1.txt', languageId: 'plaintext', content: 'content1', isDirty: false },
      ],
      activeFilePath: '/test/file1.txt',
    })

    render(<Editor />)
    
    // Find and click close button
    const closeButton = screen.getByRole('button', { name: /close/i })
    fireEvent.click(closeButton)
    expect(mockWorkspaceStore().closeFile).toHaveBeenCalledWith('/test/file1.txt')
  })
})

describe('CommandPalette', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUIStore.mockReturnValue({
      isCommandPaletteOpen: true,
      setCommandPaletteOpen: vi.fn(),
      isSidebarOpen: true,
      isPanelOpen: false,
      activePanelTab: 'terminal',
      sidebarWidth: 280,
      panelHeight: 300,
      toggleSidebar: vi.fn(),
      setSidebarOpen: vi.fn(),
      togglePanel: vi.fn(),
      setPanelOpen: vi.fn(),
      setActivePanelTab: vi.fn(),
      setSidebarWidth: vi.fn(),
      setPanelHeight: vi.fn(),
    })
    mockWorkspaceStore.mockReturnValue({
      openFiles: [],
      activeFilePath: null,
      openFile: vi.fn(),
      closeFile: vi.fn(),
      setActiveFile: vi.fn(),
      updateFileContent: vi.fn(),
      markFileDirty: vi.fn(),
      saveFile: vi.fn(),
      saveAllFiles: vi.fn(),
      fileTree: [],
      isLoading: false,
      error: null,
      rootPath: null,
      openFolder: vi.fn(),
      refreshFileTree: vi.fn(),
      readFile: vi.fn(),
      writeFile: vi.fn(),
      createFile: vi.fn(),
      deleteFile: vi.fn(),
      renameFile: vi.fn(),
      setFileTreeExpanded: vi.fn(),
    })
  })

  it('renders command palette when open', () => {
    render(<CommandPalette />)
    expect(screen.getByPlaceholderText('Type a command...')).toBeInTheDocument()
    expect(screen.getByText('>')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Edit: Undo/ })).toBeInTheDocument()
  })

  it('does not render when closed', () => {
    mockUIStore.mockReturnValue({
      ...mockUIStore(),
      isCommandPaletteOpen: false,
    })

    render(<CommandPalette />)
    expect(screen.queryByPlaceholderText('Type a command...')).not.toBeInTheDocument()
  })

  it('filters commands based on input', () => {
    render(<CommandPalette />)

    const input = screen.getByPlaceholderText('Type a command...')

    // All commands are visible before filtering
    expect(screen.getByText('Undo')).toBeInTheDocument()

    // Filtering by "file" removes non-matching commands (Undo is an Edit command)
    fireEvent.change(input, { target: { value: 'file' } })
    expect(screen.queryByText('Undo')).not.toBeInTheDocument()
  })

  it('closes on escape key', () => {
    render(<CommandPalette />)
    
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(mockUIStore().setCommandPaletteOpen).toHaveBeenCalledWith(false)
  })
})

describe('TitleBar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUIStore.mockReturnValue({
      isSidebarOpen: true,
      isPanelOpen: false,
      activePanelTab: 'terminal',
      isCommandPaletteOpen: false,
      sidebarWidth: 280,
      panelHeight: 300,
      toggleSidebar: vi.fn(),
      setSidebarOpen: vi.fn(),
      togglePanel: vi.fn(),
      setPanelOpen: vi.fn(),
      setActivePanelTab: vi.fn(),
      setCommandPaletteOpen: vi.fn(),
      setSidebarWidth: vi.fn(),
      setPanelHeight: vi.fn(),
    })
    mockWorkspaceStore.mockReturnValue({
      rootPath: '/test/project',
      openFiles: [],
      activeFilePath: null,
      openFile: vi.fn(),
      closeFile: vi.fn(),
      setActiveFile: vi.fn(),
      updateFileContent: vi.fn(),
      markFileDirty: vi.fn(),
      saveFile: vi.fn(),
      saveAllFiles: vi.fn(),
      fileTree: [],
      isLoading: false,
      error: null,
      openFolder: vi.fn(),
      refreshFileTree: vi.fn(),
      readFile: vi.fn(),
      writeFile: vi.fn(),
      createFile: vi.fn(),
      deleteFile: vi.fn(),
      renameFile: vi.fn(),
      setFileTreeExpanded: vi.fn(),
    })
  })

  it('renders app title', () => {
    render(<TitleBar />)
    expect(screen.getByText('Rustor')).toBeInTheDocument()
  })

  it('shows project name when folder is open', () => {
    render(<TitleBar />)
    expect(screen.getByText('project')).toBeInTheDocument()
  })

  it('shows "No Folder Opened" when no root path', () => {
    mockWorkspaceStore.mockReturnValue({
      ...mockWorkspaceStore(),
      rootPath: null,
    })

    render(<TitleBar />)
    expect(screen.getByText('No Folder Opened')).toBeInTheDocument()
  })
})

describe('StatusBar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockWorkspaceStore.mockReturnValue({
      rootPath: '/test/project',
      openFiles: [
        { path: '/test/file.txt', name: 'file.txt', languageId: 'typescript', content: 'content', isDirty: false, cursorPosition: { line: 10, column: 5 } },
      ],
      activeFilePath: '/test/file.txt',
      openFile: vi.fn(),
      closeFile: vi.fn(),
      setActiveFile: vi.fn(),
      updateFileContent: vi.fn(),
      markFileDirty: vi.fn(),
      saveFile: vi.fn(),
      saveAllFiles: vi.fn(),
      fileTree: [],
      isLoading: false,
      error: null,
      openFolder: vi.fn(),
      refreshFileTree: vi.fn(),
      readFile: vi.fn(),
      writeFile: vi.fn(),
      createFile: vi.fn(),
      deleteFile: vi.fn(),
      renameFile: vi.fn(),
      setFileTreeExpanded: vi.fn(),
    })
    mockUIStore.mockReturnValue({
      isSidebarOpen: true,
      isPanelOpen: false,
      activePanelTab: 'terminal',
      isCommandPaletteOpen: false,
      sidebarWidth: 280,
      panelHeight: 300,
      toggleSidebar: vi.fn(),
      setSidebarOpen: vi.fn(),
      togglePanel: vi.fn(),
      setPanelOpen: vi.fn(),
      setActivePanelTab: vi.fn(),
      setCommandPaletteOpen: vi.fn(),
      setSidebarWidth: vi.fn(),
      setPanelHeight: vi.fn(),
    })
  })

  it('renders cursor position', () => {
    render(<StatusBar />)
    expect(screen.getByText('Ln 10, Col 5')).toBeInTheDocument()
  })

  it('renders language mode', () => {
    render(<StatusBar />)
    expect(screen.getByText('TypeScript')).toBeInTheDocument()
  })

  it('shows dirty indicator when file is modified', () => {
    mockWorkspaceStore.mockReturnValue({
      ...mockWorkspaceStore(),
      openFiles: [
        { path: '/test/file.txt', name: 'file.txt', languageId: 'typescript', content: 'content', isDirty: true, cursorPosition: { line: 10, column: 5 } },
      ],
    })

    render(<StatusBar />)
    expect(screen.getByText('●')).toBeInTheDocument()
  })
})