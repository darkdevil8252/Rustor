import { create } from 'zustand'
import { invoke } from '@tauri-apps/api/core'
import { listen, UnlistenFn } from '@tauri-apps/api/event'

export interface ExtensionInfo {
  id: string
  name: string
  displayName?: string
  version: string
  description?: string
  author?: string
  publisher: string
  isActive: boolean
  isBuiltin: boolean
  isLocal: boolean
  installPath?: string
  categories: string[]
  keywords: string[]
  icon?: string
  activationEvents: string[]
  main?: string
  contributes?: any
}

export interface MarketplaceExtension {
  id: string
  name: string
  displayName: string
  version: string
  description: string
  publisher: string
  publisherDisplayName: string
  iconUrl?: string
  categories: string[]
  tags: string[]
  installCount: number
  rating: number
  ratingCount: number
  lastUpdated: string
  repositoryUrl?: string
  homepageUrl?: string
  license?: string
  isInstalled: boolean
  isEnabled: boolean
  hasUpdate: boolean
  latestVersion?: string
}

export interface MarketplaceSearchResult {
  extensions: MarketplaceExtension[]
  totalCount: number
  page: number
  pageSize: number
}

export interface ExtensionSource {
  type: 'marketplace' | 'local' | 'url'
  path?: string
  url?: string
}

interface ExtensionsState {
  extensions: ExtensionInfo[]
  marketplaceExtensions: MarketplaceExtension[]
  marketplaceResult: MarketplaceSearchResult | null
  marketplaceLoading: boolean
  marketplaceError: string | null
  selectedExtension: ExtensionInfo | MarketplaceExtension | null
  categories: string[]
  installedIds: string[]

  // Actions
  loadExtensions: () => Promise<void>
  loadMarketplace: (query?: string, page?: number, pageSize?: number) => Promise<void>
  loadPopular: (page?: number, pageSize?: number) => Promise<void>
  loadTrending: (page?: number, pageSize?: number) => Promise<void>
  loadByCategory: (category: string, page?: number, pageSize?: number) => Promise<void>
  loadRecommendations: () => Promise<void>
  loadCategories: () => Promise<void>
  
  installExtension: (extensionId: string, version?: string, source?: ExtensionSource) => Promise<void>
  uninstallExtension: (extensionId: string) => Promise<void>
  enableExtension: (extensionId: string) => Promise<void>
  disableExtension: (extensionId: string) => Promise<void>
  reloadExtension: (extensionId: string) => Promise<void>
  
  setSelectedExtension: (ext: ExtensionInfo | MarketplaceExtension | null) => void
  clearMarketplace: () => void
}

const getInstalledIds = (extensions: ExtensionInfo[]): string[] => {
  return extensions.map(e => e.id)
}

export const useExtensionsStore = create<ExtensionsState>((set, get) => ({
  extensions: [],
  marketplaceExtensions: [],
  marketplaceResult: null,
  marketplaceLoading: false,
  marketplaceError: null,
  selectedExtension: null,
  categories: [],
  installedIds: [],

  loadExtensions: async () => {
    try {
      const extensions = await invoke<ExtensionInfo[]>('extension_get_all')
      set({ extensions, installedIds: getInstalledIds(extensions) })
    } catch (err) {
      console.error('Failed to load extensions:', err)
    }
  },

  loadMarketplace: async (query = '', page = 1, pageSize = 20) => {
    set({ marketplaceLoading: true, marketplaceError: null })
    try {
      const result = await invoke<MarketplaceSearchResult>('extension_search_marketplace', {
        query,
        page,
        pageSize,
      })
      
      const installedIds = get.get().installedIds
      const extensions = result.extensions.map(ext => ({
        ...ext,
        isInstalled: installedIds.includes(ext.id),
        isEnabled: installedIds.includes(ext.id),
      }))
      
      set({
        marketplaceExtensions: extensions,
        marketplaceResult: result,
        marketplaceLoading: false,
      })
    } catch (err) {
      set({ marketplaceError: String(err), marketplaceLoading: false })
    }
  },

  loadPopular: async (page = 1, pageSize = 20) => {
    set({ marketplaceLoading: true, marketplaceError: null })
    try {
      const result = await invoke<MarketplaceSearchResult>('extension_get_popular', {
        page,
        pageSize,
      })
      
      const installedIds = get().installedIds
      const extensions = result.extensions.map(ext => ({
        ...ext,
        isInstalled: installedIds.includes(ext.id),
        isEnabled: installedIds.includes(ext.id),
      }))
      
      set({
        marketplaceExtensions: extensions,
        marketplaceResult: result,
        marketplaceLoading: false,
      })
    } catch (err) {
      set({ marketplaceError: String(err), marketplaceLoading: false })
    }
  },

  loadTrending: async (page = 1, pageSize = 20) => {
    set({ marketplaceLoading: true, marketplaceError: null })
    try {
      const result = await invoke<MarketplaceSearchResult>('extension_get_trending', {
        page,
        pageSize,
      })
      
      const installedIds = get().installedIds
      const extensions = result.extensions.map(ext => ({
        ...ext,
        isInstalled: installedIds.includes(ext.id),
        isEnabled: installedIds.includes(ext.id),
      }))
      
      set({
        marketplaceExtensions: extensions,
        marketplaceResult: result,
        marketplaceLoading: false,
      })
    } catch (err) {
      set({ marketplaceError: String(err), marketplaceLoading: false })
    }
  },

  loadByCategory: async (category: string, page = 1, pageSize = 20) => {
    set({ marketplaceLoading: true, marketplaceError: null })
    try {
      const result = await invoke<MarketplaceSearchResult>('extension_get_by_category', {
        category,
        page,
        pageSize,
      })
      
      const installedIds = get().installedIds
      const extensions = result.extensions.map(ext => ({
        ...ext,
        isInstalled: installedIds.includes(ext.id),
        isEnabled: installedIds.includes(ext.id),
      }))
      
      set({
        marketplaceExtensions: extensions,
        marketplaceResult: result,
        marketplaceLoading: false,
      })
    } catch (err) {
      set({ marketplaceError: String(err), marketplaceLoading: false })
    }
  },

  loadRecommendations: async () => {
    try {
      const installedIds = get().installedIds
      const result = await invoke<MarketplaceSearchResult>('extension_get_recommendations', {
        installedIds,
      })
      
      const extensions = result.extensions.map(ext => ({
        ...ext,
        isInstalled: installedIds.includes(ext.id),
        isEnabled: installedIds.includes(ext.id),
      }))
      
      set({
        marketplaceExtensions: extensions,
        marketplaceResult: result,
      })
    } catch (err) {
      console.error('Failed to load recommendations:', err)
    }
  },

  loadCategories: async () => {
    try {
      const categories = await invoke<string[]>('extension_get_categories')
      set({ categories })
    } catch (err) {
      console.error('Failed to load categories:', err)
    }
  },

  installExtension: async (extensionId: string, version?: string, source?: ExtensionSource) => {
    try {
      await invoke('extension_install', {
        extensionId,
        version,
        source: source || { type: 'marketplace' },
      })
      await get().loadExtensions()
    } catch (err) {
      throw err
    }
  },

  uninstallExtension: async (extensionId: string) => {
    try {
      await invoke('extension_uninstall', { extensionId })
      await get().loadExtensions()
    } catch (err) {
      throw err
    }
  },

  enableExtension: async (extensionId: string) => {
    try {
      await invoke('extension_activate', { extensionId })
      set(state => ({
        extensions: state.extensions.map(e =>
          e.id === extensionId ? { ...e, isActive: true } : e
        ),
      }))
    } catch (err) {
      throw err
    }
  },

  disableExtension: async (extensionId: string) => {
    try {
      await invoke('extension_deactivate', { extensionId })
      set(state => ({
        extensions: state.extensions.map(e =>
          e.id === extensionId ? { ...e, isActive: false } : e
        ),
      }))
    } catch (err) {
      throw err
    }
  },

  reloadExtension: async (extensionId: string) => {
    try {
      await invoke('extension_deactivate', { extensionId })
      await invoke('extension_activate', { extensionId })
      await get().loadExtensions()
    } catch (err) {
      throw err
    }
  },

  setSelectedExtension: (ext: ExtensionInfo | MarketplaceExtension | null) => {
    set({ selectedExtension: ext })
  },

  clearMarketplace: () => {
    set({ marketplaceExtensions: [], marketplaceResult: null })
  },
}))

// Listen for extension events
let unlistenExtensions: UnlistenFn | null = null

export const setupExtensionsListeners = async () => {
  if (unlistenExtensions) {
    await unlistenExtensions()
  }
  
  unlistenExtensions = await listen('extension-activated', (event) => {
    const extensionId = event.payload as string
    useExtensionsStore.getState().loadExtensions()
  })
  
  // Listen for extension deactivated
  await listen('extension-deactivated', (event) => {
    const extensionId = event.payload as string
    useExtensionsStore.getState().loadExtensions()
  })
}

export const cleanupExtensionsListeners = async () => {
  if (unlistenExtensions) {
    await unlistenExtensions()
    unlistenExtensions = null
  }
}