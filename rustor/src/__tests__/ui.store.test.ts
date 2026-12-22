import { act, renderHook } from '@testing-library/react'
import { useUIStore } from '../store/ui'

describe('UI Store', () => {
  beforeEach(() => {
    // Reset store state
    useUIStore.setState({
      isSidebarOpen: true,
      isPanelOpen: false,
      activePanelTab: 'terminal',
      isCommandPaletteOpen: false,
      sidebarWidth: 280,
      panelHeight: 300,
    })
  })

  describe('toggleSidebar', () => {
    it('should toggle sidebar open/closed', () => {
      const { result } = renderHook(() => useUIStore())

      expect(result.current.isSidebarOpen).toBe(true)

      act(() => {
        result.current.toggleSidebar()
      })

      expect(result.current.isSidebarOpen).toBe(false)

      act(() => {
        result.current.toggleSidebar()
      })

      expect(result.current.isSidebarOpen).toBe(true)
    })
  })

  describe('setSidebarOpen', () => {
    it('should set sidebar open state', () => {
      const { result } = renderHook(() => useUIStore())

      act(() => {
        result.current.setSidebarOpen(false)
      })

      expect(result.current.isSidebarOpen).toBe(false)

      act(() => {
        result.current.setSidebarOpen(true)
      })

      expect(result.current.isSidebarOpen).toBe(true)
    })
  })

  describe('togglePanel', () => {
    it('should toggle panel open/closed', () => {
      const { result } = renderHook(() => useUIStore())

      expect(result.current.isPanelOpen).toBe(false)

      act(() => {
        result.current.togglePanel()
      })

      expect(result.current.isPanelOpen).toBe(true)

      act(() => {
        result.current.togglePanel()
      })

      expect(result.current.isPanelOpen).toBe(false)
    })
  })

  describe('setPanelOpen', () => {
    it('should set panel open state', () => {
      const { result } = renderHook(() => useUIStore())

      act(() => {
        result.current.setPanelOpen(true)
      })

      expect(result.current.isPanelOpen).toBe(true)

      act(() => {
        result.current.setPanelOpen(false)
      })

      expect(result.current.isPanelOpen).toBe(false)
    })
  })

  describe('setActivePanelTab', () => {
    it('should set active panel tab and open panel', () => {
      const { result } = renderHook(() => useUIStore())

      expect(result.current.isPanelOpen).toBe(false)
      expect(result.current.activePanelTab).toBe('terminal')

      act(() => {
        result.current.setActivePanelTab('output')
      })

      expect(result.current.activePanelTab).toBe('output')
      expect(result.current.isPanelOpen).toBe(true)

      act(() => {
        result.current.setActivePanelTab('problems')
      })

      expect(result.current.activePanelTab).toBe('problems')
      expect(result.current.isPanelOpen).toBe(true)
    })

    it('should accept all valid panel tabs', () => {
      const { result } = renderHook(() => useUIStore())

      const tabs: Array<'terminal' | 'output' | 'problems' | 'debug'> = ['terminal', 'output', 'problems', 'debug']

      tabs.forEach(tab => {
        act(() => {
          result.current.setActivePanelTab(tab)
        })
        expect(result.current.activePanelTab).toBe(tab)
      })
    })
  })

  describe('setCommandPaletteOpen', () => {
    it('should set command palette open state', () => {
      const { result } = renderHook(() => useUIStore())

      expect(result.current.isCommandPaletteOpen).toBe(false)

      act(() => {
        result.current.setCommandPaletteOpen(true)
      })

      expect(result.current.isCommandPaletteOpen).toBe(true)

      act(() => {
        result.current.setCommandPaletteOpen(false)
      })

      expect(result.current.isCommandPaletteOpen).toBe(false)
    })
  })

  describe('setSidebarWidth', () => {
    it('should set sidebar width within bounds', () => {
      const { result } = renderHook(() => useUIStore())

      act(() => {
        result.current.setSidebarWidth(300)
      })

      expect(result.current.sidebarWidth).toBe(300)

      // Test minimum bound
      act(() => {
        result.current.setSidebarWidth(100)
      })

      expect(result.current.sidebarWidth).toBe(200)

      // Test maximum bound
      act(() => {
        result.current.setSidebarWidth(600)
      })

      expect(result.current.sidebarWidth).toBe(500)
    })
  })

  describe('setPanelHeight', () => {
    it('should set panel height within bounds', () => {
      const { result } = renderHook(() => useUIStore())

      act(() => {
        result.current.setPanelHeight(400)
      })

      expect(result.current.panelHeight).toBe(400)

      // Test minimum bound
      act(() => {
        result.current.setPanelHeight(50)
      })

      expect(result.current.panelHeight).toBe(150)

      // Test maximum bound
      act(() => {
        result.current.setPanelHeight(700)
      })

      expect(result.current.panelHeight).toBe(600)
    })
  })

  describe('initial state', () => {
    it('should have correct initial values', () => {
      const { result } = renderHook(() => useUIStore())

      expect(result.current.isSidebarOpen).toBe(true)
      expect(result.current.isPanelOpen).toBe(false)
      expect(result.current.activePanelTab).toBe('terminal')
      expect(result.current.isCommandPaletteOpen).toBe(false)
      expect(result.current.sidebarWidth).toBe(280)
      expect(result.current.panelHeight).toBe(300)
    })
  })
})