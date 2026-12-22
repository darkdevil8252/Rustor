import { create } from 'zustand'
import { subscribeWithSelector } from 'zustand/middleware'
import { Diagnostic, Range, ServerCapabilities, ClientStatus, ClientInfo } from '../services'

// LSP Client state
export interface LspClientState {
  languageId: string
  workspaceRoot: string
  status: ClientStatus
  serverName?: string
  capabilities?: ServerCapabilities
  error?: string
  initializedAt?: number
}

// LSP Store state
interface LspStoreState {
  // Client states by languageId::workspaceRoot
  clients: Map<string, LspClientState>
  
  // Diagnostics by file path
  diagnostics: Map<string, Diagnostic[]>
  
  // Active requests for UI feedback
  activeRequests: Map<string, boolean>
  
  // Whether to show diagnostics
  showDiagnostics: boolean
  
  // Actions
  setClientStatus: (languageId: string, workspaceRoot: string, status: ClientStatus, info?: { serverName?: string; capabilities?: ServerCapabilities; error?: string }) => void
  getClient: (languageId: string, workspaceRoot: string) => LspClientState | undefined
  removeClient: (languageId: string, workspaceRoot: string) => void
  clearAllClients: () => void
  
  setDiagnostics: (filePath: string, diagnostics: Diagnostic[], version?: number) => void
  getDiagnostics: (filePath: string) => Diagnostic[]
  clearDiagnostics: (filePath: string) => void
  clearAllDiagnostics: () => void
  
  setActiveRequest: (requestType: string, active: boolean) => void
  isRequestActive: (requestType: string) => boolean
  
  setShowDiagnostics: (show: boolean) => void
}

// Helper to create client key
const clientKey = (languageId: string, workspaceRoot: string) => `${languageId}::${workspaceRoot}`

export const useLspStore = create<LspStoreState>()(
  subscribeWithSelector((set, get) => ({
    clients: new Map(),
    diagnostics: new Map(),
    activeRequests: new Map(),
    showDiagnostics: true,

    setClientStatus: (languageId, workspaceRoot, status, info) => {
      const key = clientKey(languageId, workspaceRoot)
      set((state) => {
        const newClients = new Map(state.clients)
        const existing = newClients.get(key)
        newClients.set(key, {
          languageId,
          workspaceRoot,
          status,
          serverName: info?.serverName ?? existing?.serverName,
          capabilities: info?.capabilities ?? existing?.capabilities,
          error: info?.error ?? (status === 'error' ? info?.error : undefined),
          initializedAt: existing?.initializedAt ?? (status === 'ready' ? Date.now() : undefined),
        })
        return { clients: newClients }
      })
    },

    getClient: (languageId, workspaceRoot) => {
      const key = clientKey(languageId, workspaceRoot)
      return get().clients.get(key)
    },

    removeClient: (languageId, workspaceRoot) => {
      const key = clientKey(languageId, workspaceRoot)
      set((state) => {
        const newClients = new Map(state.clients)
        newClients.delete(key)
        return { clients: newClients }
      })
    },

    clearAllClients: () => {
      set({ clients: new Map() })
    },

    setDiagnostics: (filePath, diagnostics, version) => {
      set((state) => {
        const newDiagnostics = new Map(state.diagnostics)
        newDiagnostics.set(filePath, diagnostics)
        return { diagnostics: newDiagnostics }
      })
    },

    getDiagnostics: (filePath) => {
      return get().diagnostics.get(filePath) || []
    },

    clearDiagnostics: (filePath) => {
      set((state) => {
        const newDiagnostics = new Map(state.diagnostics)
        newDiagnostics.delete(filePath)
        return { diagnostics: newDiagnostics }
      })
    },

    clearAllDiagnostics: () => {
      set({ diagnostics: new Map() })
    },

    setActiveRequest: (requestType, active) => {
      set((state) => {
        const newActiveRequests = new Map(state.activeRequests)
        if (active) {
          newActiveRequests.set(requestType, true)
        } else {
          newActiveRequests.delete(requestType)
        }
        return { activeRequests: newActiveRequests }
      })
    },

    isRequestActive: (requestType) => {
      return get().activeRequests.has(requestType)
    },

    setShowDiagnostics: (show) => {
      set({ showDiagnostics: show })
    },
  }))
)

// Selectors for common use cases
export const useLspClient = (languageId: string, workspaceRoot: string) => {
  return useLspStore((state) => state.getClient(languageId, workspaceRoot))
}

export const useLspDiagnostics = (filePath: string) => {
  return useLspStore((state) => state.getDiagnostics(filePath))
}

export const useLspActiveRequests = () => {
  return useLspStore((state) => state.activeRequests)
}

export const useLspShowDiagnostics = () => {
  return useLspStore((state) => state.showDiagnostics)
}