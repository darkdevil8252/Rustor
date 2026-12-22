import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import EditorTabBar from '../components/EditorTabBar'
import UnsavedChangesModal from '../components/UnsavedChangesModal'
import { useWorkspaceStore } from '../store/workspace'

const mockInvoke = invoke as unknown as ReturnType<typeof vi.fn>

describe('EditorTabBar & Tab Overflow Management', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useWorkspaceStore.setState({
      rootPath: '/workspace',
      fileTree: [],
      openFiles: [
        {
          path: '/workspace/a.rs',
          name: 'a.rs',
          languageId: 'rust',
          content: 'fn a() {}',
          isDirty: false,
        },
        {
          path: '/workspace/b.rs',
          name: 'b.rs',
          languageId: 'rust',
          content: 'fn b() {}',
          isDirty: true,
        },
        {
          path: '/workspace/c.rs',
          name: 'c.rs',
          languageId: 'rust',
          content: 'fn c() {}',
          isDirty: false,
        },
      ],
      activeFilePath: '/workspace/a.rs',
      isLoading: false,
      error: null,
      navigationHistory: ['/workspace/a.rs'],
      navigationIndex: 0,
    })
  })

  function renderConnectedTabBar(onRun?: () => void) {
    function Harness() {
      const { openFiles, activeFilePath, setActiveFile, closeFile } = useWorkspaceStore()
      return (
        <>
          <EditorTabBar
            openFiles={openFiles}
            activeFilePath={activeFilePath}
            onSelectTab={setActiveFile}
            onCloseTab={path => {
              void closeFile(path)
            }}
            onRun={onRun}
          />
          <UnsavedChangesModal />
        </>
      )
    }
    return render(<Harness />)
  }

  it('shows and invokes the Run Code action when provided', () => {
    const onRun = vi.fn()
    renderConnectedTabBar(onRun)

    fireEvent.click(screen.getByRole('button', { name: 'Run Code' }))
    expect(onRun).toHaveBeenCalledOnce()
  })

  it('highlights only the active tab, enforces min/max widths, and preserves order when switching', () => {
    renderConnectedTabBar()

    const tabs = screen.getAllByRole('tab')
    expect(tabs).toHaveLength(3)
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    expect(tabs[1]).toHaveAttribute('aria-selected', 'false')
    expect(tabs[2]).toHaveAttribute('aria-selected', 'false')
    expect(tabs[0]).toHaveStyle({ minWidth: '120px', maxWidth: '200px' })

    // Dirty indicator on b.rs
    expect(screen.getByLabelText('Unsaved changes')).toBeInTheDocument()

    // Switch to c.rs and ensure order is preserved
    fireEvent.click(tabs[2])
    const updatedTabs = screen.getAllByRole('tab')
    expect(updatedTabs.map(t => t.textContent)).toEqual([
      expect.stringContaining('a.rs'),
      expect.stringContaining('b.rs'),
      expect.stringContaining('c.rs'),
    ])
    expect(updatedTabs[2]).toHaveAttribute('aria-selected', 'true')
    expect(updatedTabs[0]).toHaveAttribute('aria-selected', 'false')
  })

  it('lists all open tabs in the Open Editors dropdown and switches directly when selected', () => {
    renderConnectedTabBar()

    fireEvent.click(screen.getByRole('button', { name: 'Open Editors' }))
    expect(screen.getByRole('dialog', { name: 'Open Editors List' })).toBeInTheDocument()

    const options = screen.getAllByRole('option')
    expect(options).toHaveLength(3)

    fireEvent.click(options[1])
    expect(useWorkspaceStore.getState().activeFilePath).toBe('/workspace/b.rs')
    expect(screen.queryByRole('dialog', { name: 'Open Editors List' })).not.toBeInTheDocument()
  })

  it('supports tab pinning with visual separation and protects pinned tabs from bulk close', async () => {
    renderConnectedTabBar()

    // Right-click c.rs and Pin it
    const tabs = screen.getAllByRole('tab')
    fireEvent.contextMenu(tabs[2])
    fireEvent.click(screen.getByRole('menuitem', { name: 'Pin' }))

    // c.rs moves to the left pinned group with a visual separator
    const reordered = useWorkspaceStore.getState().openFiles
    expect(reordered[0].path).toBe('/workspace/c.rs')
    expect(reordered[0].isPinned).toBe(true)
    expect(screen.getByTestId('pinned-tabs-separator')).toBeInTheDocument()

    // Close Saved closes clean unpinned tabs (a.rs), keeping pinned c.rs and dirty b.rs
    fireEvent.contextMenu(screen.getAllByRole('tab')[0])
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: 'Close Saved' }))
    })

    expect(useWorkspaceStore.getState().openFiles.map(f => f.name)).toEqual(['c.rs', 'b.rs'])
  })

  it('shows all required context menu actions and executes Copy File Path & Reveal in Explorer', () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    mockInvoke.mockResolvedValue(undefined)

    renderConnectedTabBar()
    const tabs = screen.getAllByRole('tab')
    fireEvent.contextMenu(tabs[0])

    for (const pattern of [
      /^Close(\s+Ctrl\+W)?$/,
      /^Close Others$/,
      /^Close to the Right$/,
      /^Close Saved$/,
      /^Close All(\s+Ctrl\+K W)?$/,
      /^Pin$/,
      /^Copy File Path$/,
      /^Reveal in Explorer$/,
    ]) {
      expect(screen.getByRole('menuitem', { name: pattern })).toBeInTheDocument()
    }

    fireEvent.click(screen.getByRole('menuitem', { name: /^Copy File Path$/ }))
    expect(writeText).toHaveBeenCalledWith('/workspace/a.rs')

    fireEvent.contextMenu(screen.getAllByRole('tab')[0])
    fireEvent.click(screen.getByRole('menuitem', { name: /^Reveal in Explorer$/ }))
    expect(mockInvoke).toHaveBeenCalledWith('reveal_in_explorer', { path: '/workspace/a.rs' })
  })

  it('never silently discards unsaved changes when user cancels closing a modified tab', async () => {
    renderConnectedTabBar()

    // Attempt to close dirty tab b.rs
    fireEvent.click(screen.getByRole('button', { name: 'Close b.rs' }))

    // Unsaved changes confirmation dialog appears
    expect(
      await screen.findByText(/Do you want to save the changes you made to b\.rs\?/)
    ).toBeInTheDocument()

    // Clicking Cancel keeps b.rs open with unsaved changes preserved
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    })

    const filesAfterCancel = useWorkspaceStore.getState().openFiles
    expect(filesAfterCancel).toHaveLength(3)
    expect(filesAfterCancel.find(f => f.name === 'b.rs')?.isDirty).toBe(true)

    // Attempt close again and click Save
    mockInvoke.mockResolvedValue(undefined)
    fireEvent.click(screen.getByRole('button', { name: 'Close b.rs' }))
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Save' }))
    })

    expect(mockInvoke).toHaveBeenCalledWith('write_file', {
      path: '/workspace/b.rs',
      content: 'fn b() {}',
    })
    expect(useWorkspaceStore.getState().openFiles.map(f => f.name)).toEqual(['a.rs', 'c.rs'])
  })

  it('reorders tabs via drag and drop', () => {
    renderConnectedTabBar()
    const tabs = screen.getAllByRole('tab')

    const dataTransfer = {
      effectAllowed: 'move',
      dropEffect: 'move',
      setData: vi.fn(),
      getData: vi.fn(() => '/workspace/c.rs'),
    }

    fireEvent.dragStart(tabs[2], { dataTransfer })
    fireEvent.dragOver(tabs[0], { dataTransfer, clientX: 0 })
    fireEvent.drop(tabs[0], { dataTransfer })
    fireEvent.dragEnd(tabs[2], { dataTransfer })

    expect(useWorkspaceStore.getState().openFiles.map(f => f.name)).toEqual([
      'c.rs',
      'a.rs',
      'b.rs',
    ])
  })
})
