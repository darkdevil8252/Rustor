import { create } from 'zustand'

export type PanelTab = 'terminal' | 'output' | 'problems' | 'debug' | 'extensions' | 'remote'
export type SidebarTab = 'explorer' | 'search' | 'source-control' | 'debug' | 'extensions' | 'remote'
export type AppModal =
  | 'none'
  | 'settings'
  | 'keybindings'
  | 'theme'
  | 'welcome'
  | 'docs'
  | 'release-notes'
  | 'about'

interface UIState {
  isSidebarOpen: boolean
  isPanelOpen: boolean
  isPanelMaximized: boolean
  isAIChatOpen: boolean
  isStatusBarVisible: boolean
  isFullScreen: boolean
  zoomLevel: number
  activePanelTab: PanelTab
  activeSidebarTab: SidebarTab
  isCommandPaletteOpen: boolean
  isQuickOpenOpen: boolean
  searchShowReplace: boolean
  activeModal: AppModal
  sidebarWidth: number
  panelHeight: number
  aiPanelWidth: number
  activeFilePath: string | null
  previewFilePath: string | null

  toggleSidebar: () => void
  setSidebarOpen: (open: boolean) => void
  togglePanel: () => void
  setPanelOpen: (open: boolean) => void
  togglePanelMaximized: () => void
  toggleAIChat: () => void
  setAIChatOpen: (open: boolean) => void
  toggleStatusBar: () => void
  setStatusBarVisible: (visible: boolean) => void
  setFullScreen: (fullScreen: boolean) => void
  zoomIn: () => void
  zoomOut: () => void
  resetZoom: () => void
  setActivePanelTab: (tab: PanelTab) => void
  setActiveSidebarTab: (tab: SidebarTab) => void
  setCommandPaletteOpen: (open: boolean) => void
  setQuickOpenOpen: (open: boolean) => void
  setSearchShowReplace: (show: boolean) => void
  setActiveModal: (modal: AppModal) => void
  setSidebarWidth: (width: number) => void
  resizeSidebar: (width: number) => void
  setPanelHeight: (height: number) => void
  resizePanel: (height: number) => void
  setAIPanelWidth: (width: number) => void
  resizeAIPanel: (width: number) => void
  setActiveFilePath: (path: string | null) => void
  setPreviewFilePath: (path: string | null) => void
}

export const useUIStore = create<UIState>((set) => ({
  isSidebarOpen: true,
  isPanelOpen: false,
  isPanelMaximized: false,
  isAIChatOpen: true,
  isStatusBarVisible: true,
  isFullScreen: false,
  zoomLevel: 0,
  activePanelTab: 'terminal',
  activeSidebarTab: 'explorer',
  isCommandPaletteOpen: false,
  isQuickOpenOpen: false,
  searchShowReplace: false,
  activeModal: 'none',
  sidebarWidth: 280,
  panelHeight: 300,
  aiPanelWidth: 360,
  activeFilePath: null,
  previewFilePath: null,

  toggleSidebar: () => set(state => ({ isSidebarOpen: !state.isSidebarOpen })),
  setSidebarOpen: (open: boolean) => set({ isSidebarOpen: open }),
  togglePanel: () => set(state => ({ isPanelOpen: !state.isPanelOpen })),
  setPanelOpen: (open: boolean) => set({ isPanelOpen: open }),
  togglePanelMaximized: () =>
    set(state => ({ isPanelMaximized: !state.isPanelMaximized, isPanelOpen: true })),
  toggleAIChat: () => set(state => ({ isAIChatOpen: !state.isAIChatOpen })),
  setAIChatOpen: (open: boolean) => set({ isAIChatOpen: open }),
  toggleStatusBar: () => set(state => ({ isStatusBarVisible: !state.isStatusBarVisible })),
  setStatusBarVisible: (visible: boolean) => set({ isStatusBarVisible: visible }),
  setFullScreen: (fullScreen: boolean) => set({ isFullScreen: fullScreen }),
  zoomIn: () => set(state => ({ zoomLevel: Math.min(5, state.zoomLevel + 1) })),
  zoomOut: () => set(state => ({ zoomLevel: Math.max(-4, state.zoomLevel - 1) })),
  resetZoom: () => set({ zoomLevel: 0 }),
  setActivePanelTab: (tab: PanelTab) => set({ activePanelTab: tab, isPanelOpen: true }),
  setActiveSidebarTab: (tab: SidebarTab) => set({ activeSidebarTab: tab }),
  setCommandPaletteOpen: (open: boolean) => set({ isCommandPaletteOpen: open }),
  setQuickOpenOpen: (open: boolean) => set({ isQuickOpenOpen: open }),
  setSearchShowReplace: (show: boolean) => set({ searchShowReplace: show }),
  setActiveModal: (modal: AppModal) => set({ activeModal: modal }),
  setSidebarWidth: (width: number) => set({ sidebarWidth: Math.max(200, Math.min(500, width)) }),
  resizeSidebar: (width: number) => {
    const maxW =
      typeof window !== 'undefined' && window.innerWidth > 400
        ? Math.max(500, window.innerWidth - 180)
        : 900
    set({ sidebarWidth: Math.max(170, Math.min(maxW, Math.round(width))) })
  },
  setPanelHeight: (height: number) => set({ panelHeight: Math.max(150, Math.min(600, height)) }),
  resizePanel: (height: number) => {
    const maxH =
      typeof window !== 'undefined' && window.innerHeight > 300
        ? Math.max(600, window.innerHeight - 110)
        : 850
    set({
      isPanelMaximized: false,
      panelHeight: Math.max(100, Math.min(maxH, Math.round(height))),
    })
  },
  setAIPanelWidth: (width: number) => set({ aiPanelWidth: Math.max(260, Math.min(720, width)) }),
  resizeAIPanel: (width: number) => {
    const maxW =
      typeof window !== 'undefined' && window.innerWidth > 500
        ? Math.max(520, window.innerWidth - 260)
        : 900
    set({ aiPanelWidth: Math.max(260, Math.min(maxW, Math.round(width))) })
  },
  setActiveFilePath: (path: string | null) => set({ activeFilePath: path }),
  setPreviewFilePath: (path: string | null) => set({ previewFilePath: path }),
}))
