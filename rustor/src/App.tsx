import { useEffect, useRef, useState } from 'react'
import { listen } from '@tauri-apps/api/event'
import { AnimatePresence, motion } from 'framer-motion'
import Editor from './components/Editor'
import Sidebar from './components/Sidebar'
import Panel from './components/Panel'
import ResizeHandle from './components/ResizeHandle'
import AIChatPanel from './components/AIChatPanel'
import TitleBar from './components/TitleBar'
import StatusBar from './components/StatusBar'
import CommandPalette from './components/CommandPalette'
import Settings from './components/Settings'
import KeybindingsEditor from './components/KeybindingsEditor'
import ThemeSelector from './components/ThemeSelector'
import QuickOpenModal from './components/QuickOpenModal'
import UnsavedChangesModal from './components/UnsavedChangesModal'
import HelpModals from './components/HelpModals'
import { ErrorBoundary } from './components/ErrorBoundary'
import { ToastProviderWithContainer } from './components/Toast'
import AppLogo from './components/AppLogo'
import { useWorkspaceStore } from './store/workspace'
import { useUIStore } from './store/ui'
import { useSettingsStore } from './store/settings'
import { useKeybindingsStore } from './store/keybindings'
import { executeCommand, promptOpenFolderDialog } from './services/commands'
import './styles/globals.css'

function EditorWrapper({ onOpenFolder }: { onOpenFolder: () => void }) {
  const { openFiles, activeFilePath, saveFile, closeFile } = useWorkspaceStore()
  const activeFile = openFiles.find(file => file.path === activeFilePath)

  if (!activeFile) {
    return (
      <div className="flex-1 flex items-center justify-center bg-primary">
        <div className="text-center">
          <AppLogo className="mx-auto mb-4 h-16 w-16 object-contain" />
          <h2 className="text-foreground-secondary text-lg mb-2">Welcome to Rustor</h2>
          <p className="text-foreground-muted text-sm mb-6">
            Open a folder to start editing.
          </p>
          <button
            data-testid="open-folder-button"
            className="px-4 py-2 bg-accent-blue text-white rounded hover:bg-accent-blue-hover transition-colors"
            onClick={onOpenFolder}
          >
            Open Folder
          </button>
        </div>
      </div>
    )
  }

  return (
    <ErrorBoundary
      fallback={
        <div className="flex-1 flex items-center justify-center bg-primary p-8">
          <div className="text-center">
            <p className="text-foreground-secondary mb-4">Editor failed to load</p>
            <p className="text-foreground-muted text-sm">
              Monaco Editor could not initialize in WebView2.
            </p>
          </div>
        </div>
      }
    >
      <Editor
        file={activeFile}
        onSave={path => saveFile(path)}
        onClose={path => {
          void closeFile(path)
        }}
      />
    </ErrorBoundary>
  )
}

function App() {
  const [isReady, setIsReady] = useState(false)
  const [isResizingAI, setIsResizingAI] = useState(false)
  const titleBarRef = useRef<HTMLDivElement>(null)

  const uiStore = useUIStore()
  const {
    isSidebarOpen,
    isPanelOpen,
    isAIChatOpen = false,
    activePanelTab,
    sidebarWidth = 280,
    panelHeight = 300,
    aiPanelWidth = 360,
    isStatusBarVisible = true,
    zoomLevel = 0,
    activeModal = 'none',
    setActiveModal,
  } = uiStore
  const { loadUserSettings } = useSettingsStore()
  const { loadKeybindings, loadProfiles } = useKeybindingsStore()

  // Apply zoom level across workbench
  useEffect(() => {
    const scale = 1 + zoomLevel * 0.1
    if (typeof document !== 'undefined') {
      ;(document.documentElement.style as any).zoom = scale === 1 ? '' : String(scale)
    }
  }, [zoomLevel])

  useEffect(() => {
    let cleanupMenu: (() => void) | undefined

    const setup = async () => {
      try {
        await loadUserSettings()
        await loadKeybindings()
        await loadProfiles()

        cleanupMenu = await listen('tauri://menu', event => {
          const menuId = event.payload as string
          void executeCommand(menuId)
        })

        setIsReady(true)
      } catch (err) {
        console.error('Initialization failed:', err)
        setIsReady(true)
      }
    }

    void setup()

    return () => {
      cleanupMenu?.()
    }
  }, [loadUserSettings, loadKeybindings, loadProfiles])

  const handleOpenFolder = () => {
    void promptOpenFolderDialog()
  }

  if (!isReady) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-primary">
        <div className="flex flex-col items-center gap-4">
          <div className="relative flex h-12 w-12 items-center justify-center">
            <div className="absolute inset-0 animate-spin rounded-full border-4 border-accent-blue border-t-transparent" />
            <AppLogo className="h-8 w-8 object-contain" />
          </div>
          <p className="text-foreground-secondary font-medium">Starting Rustor...</p>
        </div>
      </div>
    )
  }

  const closeModal = () => setActiveModal?.('none')

  return (
    <ToastProviderWithContainer>
      <div data-testid="app" className="flex h-screen w-screen flex-col bg-primary overflow-hidden">
        <TitleBar ref={titleBarRef} />
        <div className="flex-1 flex overflow-hidden min-h-0">
          <div
            className="h-full shrink-0 overflow-hidden"
            style={{ width: isSidebarOpen ? sidebarWidth : 0 }}
          >
            <Sidebar
              onOpenSettings={() => setActiveModal?.('settings')}
              className="h-full w-full"
            />
          </div>
          {isSidebarOpen && (
            <ResizeHandle
              direction="horizontal"
              ariaLabel="Resize sidebar"
              testId="sidebar-resize-handle"
              onReset={() => uiStore.setSidebarWidth(280)}
              onResize={delta => uiStore.resizeSidebar(sidebarWidth + delta)}
            />
          )}
          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            <EditorWrapper onOpenFolder={handleOpenFolder} />
            {isPanelOpen && (
              <ResizeHandle
                direction="vertical"
                ariaLabel="Resize bottom panel"
                testId="panel-resize-handle"
                onReset={() => uiStore.setPanelHeight(300)}
                onResize={delta => uiStore.resizePanel(panelHeight - delta)}
              />
            )}
            <Panel
              className="shrink-0"
              style={{ height: isPanelOpen ? panelHeight : 0 }}
              activeTab={activePanelTab}
            />
          </div>
          <AnimatePresence initial={false}>
            {isAIChatOpen && (
              <motion.div
                key="ai-chat-pane"
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: aiPanelWidth, opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={
                  isResizingAI
                    ? { duration: 0 }
                    : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
                }
                className="flex h-full shrink-0 overflow-hidden"
              >
                <ResizeHandle
                  direction="horizontal"
                  ariaLabel="Resize AI Chat panel"
                  testId="ai-chat-resize-handle"
                  onResizeStart={() => setIsResizingAI(true)}
                  onResizeEnd={() => setIsResizingAI(false)}
                  onReset={() => uiStore.setAIPanelWidth(360)}
                  onResize={delta => uiStore.resizeAIPanel(aiPanelWidth - delta)}
                />
                <motion.div
                  initial={{ x: 24 }}
                  animate={{ x: 0 }}
                  exit={{ x: 24 }}
                  transition={
                    isResizingAI
                      ? { duration: 0 }
                      : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
                  }
                  className="h-full min-w-0 flex-1 overflow-hidden"
                >
                  <AIChatPanel />
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        {isStatusBarVisible && <StatusBar />}
        <CommandPalette />
        <QuickOpenModal />
        <UnsavedChangesModal />
        <HelpModals />

        {/* Preferences Modals */}
        <Settings isOpen={activeModal === 'settings'} onClose={closeModal} />
        <KeybindingsEditor isOpen={activeModal === 'keybindings'} onClose={closeModal} />
        <ThemeSelector isOpen={activeModal === 'theme'} onClose={closeModal} />
      </div>
    </ToastProviderWithContainer>
  )
}

export default App
