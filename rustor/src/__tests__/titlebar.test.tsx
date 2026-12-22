import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import TitleBar from '../components/TitleBar'
import { useUIStore } from '../store/ui'

describe('TitleBar drag region', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useUIStore.getState().setCommandPaletteOpen(false)
  })

  it('shows the shared Rustor logo in the title bar', () => {
    render(<TitleBar />)

    expect(screen.getByRole('img', { name: 'Rustor logo' })).toHaveAttribute(
      'src',
      '/rustor-logo.png',
    )
  })

  it('keeps the menu clickable without starting a window drag', () => {
    const { container } = render(<TitleBar />)
    const menuButton = screen.getByRole('button', { name: 'Open command palette' })
    const dragRegion = container.querySelector('[data-tauri-drag-region]')

    expect(dragRegion).not.toContainElement(menuButton)

    fireEvent.mouseDown(menuButton)
    expect(invoke).not.toHaveBeenCalledWith('start_drag')

    fireEvent.click(menuButton)
    expect(useUIStore.getState().isCommandPaletteOpen).toBe(true)
  })

  it('toggles AI Chat panel with Ctrl+L', () => {
    useUIStore.getState().setAIChatOpen(false)
    render(<TitleBar />)

    fireEvent.keyDown(window, { key: 'l', ctrlKey: true })
    expect(useUIStore.getState().isAIChatOpen).toBe(true)

    fireEvent.keyDown(window, { key: 'l', ctrlKey: true })
    expect(useUIStore.getState().isAIChatOpen).toBe(false)
  })
})
