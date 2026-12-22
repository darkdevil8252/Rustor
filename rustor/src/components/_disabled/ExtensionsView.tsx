import React, { useState, useEffect, useCallback } from 'react'
import { useExtensionsStore, ExtensionInfo, MarketplaceExtension, MarketplaceSearchResult } from '../store/extensions'
import { useUIStore } from '../store/ui'

interface ExtensionsViewProps {
  onClose?: () => void
}

const ExtensionsView: React.FC<ExtensionsViewProps> = ({ onClose }) => {
  const {
    extensions,
    marketplaceExtensions,
    marketplaceResult,
    marketplaceLoading,
    marketplaceError,
    categories,
    selectedExtension,
    installedIds,
    loadExtensions,
    loadMarketplace,
    loadPopular,
    loadTrending,
    loadByCategory,
    loadRecommendations,
    loadCategories,
    installExtension,
    uninstallExtension,
    enableExtension,
    disableExtension,
    reloadExtension,
    setSelectedExtension,
    clearMarketplace,
  } = useExtensionsStore()

  const { setActivePanelTab } = useUIStore()
  const [activeTab, setActiveTab] = useState<'installed' | 'marketplace' | 'recommended'>('installed')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('')
  const [marketplacePage, setMarketplacePage] = useState(1)
  const [showInstallDialog, setShowInstallDialog] = useState<MarketplaceExtension | null>(null)

  // Load data on mount
  useEffect(() => {
    loadExtensions()
    loadCategories()
    loadPopular()
  }, [loadExtensions, loadCategories, loadPopular])

  // Load marketplace data when tab changes
  useEffect(() => {
    if (activeTab === 'marketplace') {
      if (searchQuery) {
        loadMarketplace(searchQuery, 1)
      } else if (selectedCategory) {
        loadByCategory(selectedCategory, 1)
      } else {
        loadPopular(1)
      }
    } else if (activeTab === 'recommended') {
      loadRecommendations()
    }
  }, [activeTab, searchQuery, selectedCategory, loadMarketplace, loadByCategory, loadPopular, loadRecommendations])

  const handleSearch = useCallback((e: React.FormEvent) => {
    e.preventDefault()
    setMarketplacePage(1)
    if (searchQuery.trim()) {
      loadMarketplace(searchQuery, 1)
    } else {
      loadPopular(1)
    }
  }, [searchQuery, loadMarketplace, loadPopular])

  const handleInstall = async (ext: MarketplaceExtension) => {
    try {
      await installExtension(ext.id, ext.latestVersion)
      setShowInstallDialog(null)
    } catch (err) {
      console.error('Failed to install extension:', err)
    }
  }

  const handleUninstall = async (ext: ExtensionInfo) => {
    if (window.confirm(`Uninstall ${ext.displayName || ext.name}?`)) {
      try {
        await uninstallExtension(ext.id)
      } catch (err) {
        console.error('Failed to uninstall extension:', err)
      }
    }
  }

  const handleToggleEnable = async (ext: ExtensionInfo) => {
    try {
      if (ext.isActive) {
        await disableExtension(ext.id)
      } else {
        await enableExtension(ext.id)
      }
    } catch (err) {
      console.error('Failed to toggle extension:', err)
    }
  }

  const handleReload = async (ext: ExtensionInfo) => {
    try {
      await reloadExtension(ext.id)
    } catch (err) {
      console.error('Failed to reload extension:', err)
    }
  }

  const getExtensionIcon = (ext: ExtensionInfo | MarketplaceExtension) => {
    if (ext.icon) {
      return ext.icon.startsWith('http') ? ext.icon : `file://${ext.icon}`
    }
    return null
  }

  const renderExtensionItem = (ext: ExtensionInfo | MarketplaceExtension, isInstalled: boolean) => {
    const isMarketplace = 'installCount' in ext
    const isEnabled = isInstalled ? (ext as ExtensionInfo).isActive : (ext as MarketplaceExtension).isEnabled
    const displayName = 'displayName' in ext ? ext.displayName : ext.name
    
    return (
      <div
        key={ext.id}
        className={`flex items-start gap-3 p-3 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors ${
          selectedExtension?.id === ext.id ? 'bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800' : ''
        }`}
        onClick={() => setSelectedExtension(ext)}
      >
        {getExtensionIcon(ext) && (
          <img
            src={getExtensionIcon(ext)!}
            alt={displayName}
            className="w-10 h-10 rounded-lg flex-shrink-0 object-cover"
          />
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium text-gray-900 dark:text-gray-100 truncate block">
              {displayName}
            </span>
            {isMarketplace && (
              <span className="text-xs text-gray-500 dark:text-gray-400">
                v{ext.version}
              </span>
            )}
            {!isMarketplace && (ext as ExtensionInfo).isBuiltin && (
              <span className="px-1.5 py-0.5 text-xs bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded">
                Built-in
              </span>
            )}
          </div>
          <p className="text-sm text-gray-600 dark:text-gray-400 truncate mt-1">
            {ext.description || 'No description'}
          </p>
          <div className="flex items-center gap-3 mt-2 text-xs text-gray-500 dark:text-gray-400">
            {isMarketplace && (
              <>
                <span>⭐ {ext.rating} ({ext.ratingCount})</span>
                <span>📦 {ext.installCount.toLocaleString()}</span>
              </>
            )}
            {!isMarketplace && (
              <>
                <span>{ext.publisher}</span>
                {ext.categories.length > 0 && (
                  <span>{ext.categories.join(', ')}</span>
                )}
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {isInstalled ? (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  handleToggleEnable(ext as ExtensionInfo)
                }}
                className={`px-3 py-1.5 text-sm rounded ${isEnabled
                  ? 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
                  : 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
                }`}
                title={isEnabled ? 'Disable' : 'Enable'}
              >
                {isEnabled ? 'Disable' : 'Enable'}
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  handleReload(ext as ExtensionInfo)
                }}
                className="px-3 py-1.5 text-sm rounded bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400"
                title="Reload"
              >
                Reload
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  handleUninstall(ext as ExtensionInfo)
                }}
                className="px-3 py-1.5 text-sm rounded bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400"
                title="Uninstall"
              >
                Uninstall
              </button>
            </>
          ) : (
            <button
              onClick={(e) => {
                e.stopPropagation()
                setShowInstallDialog(ext as MarketplaceExtension)
              }}
              className="px-3 py-1.5 text-sm rounded bg-blue-600 text-white hover:bg-blue-700"
            >
              Install
            </button>
          )}
        </div>
      </div>
    )
  }

  const renderInstalledTab = () => (
    <div className="flex-1 overflow-y-auto p-4 space-y-2">
      {extensions.length === 0 ? (
        <div className="text-center py-12 text-gray-500 dark:text-gray-400">
          <p className="text-lg mb-2">No extensions installed</p>
          <p className="text-sm">Browse the Marketplace to find extensions</p>
        </div>
      ) : (
        extensions.map(ext => renderExtensionItem(ext, true))
      )}
    </div>
  )

  const renderMarketplaceTab = () => (
    <div className="flex-1 flex flex-col">
      {/* Search and filters */}
      <div className="p-4 border-b border-gray-200 dark:border-gray-700">
        <form onSubmit={handleSearch} className="mb-4">
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search extensions in marketplace..."
              className="w-full px-4 py-2 pl-10 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
        </form>
        
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => { setSelectedCategory(''); setSearchQuery(''); loadPopular(1); }}
            className={`px-3 py-1 text-sm rounded-full ${!selectedCategory && !searchQuery
              ? 'bg-blue-600 text-white'
              : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'
            }`}
          >
            Popular
          </button>
          <button
            onClick={() => { setSelectedCategory(''); setSearchQuery(''); loadTrending(1); }}
            className={`px-3 py-1 text-sm rounded-full ${!selectedCategory && !searchQuery
              ? 'bg-blue-600 text-white'
              : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'
            }`}
          >
            Trending
          </button>
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => { setSelectedCategory(cat); setSearchQuery(''); loadByCategory(cat, 1); }}
              className={`px-3 py-1 text-sm rounded-full ${selectedCategory === cat
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2">
        {marketplaceLoading ? (
          <div className="text-center py-12 text-gray-500 dark:text-gray-400">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-2"></div>
            <p>Loading extensions...</p>
          </div>
        ) : marketplaceError ? (
          <div className="text-center py-12 text-red-500">
            <p>Error: {marketplaceError}</p>
            <button
              onClick={() => {
                if (searchQuery) loadMarketplace(searchQuery, 1)
                else if (selectedCategory) loadByCategory(selectedCategory, 1)
                else loadPopular(1)
              }}
              className="mt-2 px-4 py-2 bg-blue-600 text-white rounded"
            >
              Retry
            </button>
          </div>
        ) : marketplaceExtensions.length === 0 ? (
          <div className="text-center py-12 text-gray-500 dark:text-gray-400">
            <p className="text-lg mb-2">No extensions found</p>
            <p className="text-sm">Try a different search term or category</p>
          </div>
        ) : (
          <>
            {marketplaceExtensions.map(ext => renderExtensionItem(ext, ext.isInstalled))}
            {marketplaceResult && marketplaceResult.extensions.length === marketplaceResult.pageSize && (
              <div className="text-center py-4">
                <button
                  onClick={() => {
                    const nextPage = marketplacePage + 1
                    setMarketplacePage(nextPage)
                    if (searchQuery) loadMarketplace(searchQuery, nextPage)
                    else if (selectedCategory) loadByCategory(selectedCategory, nextPage)
                    else loadPopular(nextPage)
                  }}
                  className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
                >
                  Load More
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )

  const renderRecommendedTab = () => (
    <div className="flex-1 overflow-y-auto p-4 space-y-2">
      {marketplaceExtensions.length === 0 ? (
        <div className="text-center py-12 text-gray-500 dark:text-gray-400">
          <p className="text-lg mb-2">No recommendations available</p>
          <p className="text-sm">Install some extensions to get personalized recommendations</p>
        </div>
      ) : (
        marketplaceExtensions.map(ext => renderExtensionItem(ext, ext.isInstalled))
      )}
    </div>
  )

  const renderSelectedExtension = () => {
    if (!selectedExtension) return null
    
    const isMarketplace = 'installCount' in selectedExtension
    const displayName = 'displayName' in selectedExtension ? selectedExtension.displayName : selectedExtension.name
    
    return (
      <div className="w-96 border-l border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 p-4 overflow-y-auto">
        <div className="flex items-start gap-3 mb-4">
          {getExtensionIcon(selectedExtension) && (
            <img
              src={getExtensionIcon(selectedExtension)!}
              alt={displayName}
              className="w-16 h-16 rounded-lg flex-shrink-0 object-cover"
            />
          )}
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-gray-900 dark:text-gray-100 truncate">{displayName}</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">{selectedExtension.publisher}</p>
            {isMarketplace && (
              <div className="flex items-center gap-3 mt-1 text-xs text-gray-500 dark:text-gray-400">
                <span>⭐ {selectedExtension.rating} ({selectedExtension.ratingCount})</span>
                <span>📦 {selectedExtension.installCount.toLocaleString()}</span>
              </div>
            )}
          </div>
        </div>
        
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
          {selectedExtension.description || 'No description'}
        </p>
        
        <div className="space-y-2 text-sm">
          <div>
            <span className="font-medium text-gray-900 dark:text-gray-100">Version: </span>
            <span className="text-gray-600 dark:text-gray-400">{selectedExtension.version}</span>
          </div>
          {!isMarketplace && (
            <>
              <div>
                <span className="font-medium text-gray-900 dark:text-gray-100">ID: </span>
                <span className="text-gray-600 dark:text-gray-400 font-mono text-xs">{selectedExtension.id}</span>
              </div>
              {selectedExtension.categories.length > 0 && (
                <div>
                  <span className="font-medium text-gray-900 dark:text-gray-100">Categories: </span>
                  <span className="text-gray-600 dark:text-gray-400">{selectedExtension.categories.join(', ')}</span>
                </div>
              )}
            </>
          )}
        </div>
        
        <div className="mt-4 flex gap-2">
          {isMarketplace ? (
            selectedExtension.isInstalled ? (
              <>
                <button
                  onClick={() => {
                    if (selectedExtension.isEnabled) {
                      disableExtension(selectedExtension.id)
                    } else {
                      enableExtension(selectedExtension.id)
                    }
                  }}
                  className={`flex-1 px-3 py-2 text-sm rounded ${selectedExtension.isEnabled
                    ? 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
                    : 'bg-green-600 text-white'
                  }`}
                >
                  {selectedExtension.isEnabled ? 'Disable' : 'Enable'}
                </button>
                <button
                  onClick={() => handleUninstall(selectedExtension as ExtensionInfo)}
                  className="flex-1 px-3 py-2 text-sm rounded bg-red-600 text-white"
                >
                  Uninstall
                </button>
              </>
            ) : (
              <button
                onClick={() => handleInstall(selectedExtension)}
                className="flex-1 px-3 py-2 text-sm rounded bg-blue-600 text-white"
              >
                Install
              </button>
            )
          ) : (
            <>
              <button
                onClick={() => {
                  if (selectedExtension.isActive) {
                    disableExtension(selectedExtension)
                  } else {
                    enableExtension(selectedExtension)
                  }
                }}
                className={`flex-1 px-3 py-2 text-sm rounded ${selectedExtension.isActive
                  ? 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
                  : 'bg-green-600 text-white'
                }`}
              >
                {selectedExtension.isActive ? 'Disable' : 'Enable'}
              </button>
              <button
                onClick={() => handleReload(selectedExtension)}
                className="flex-1 px-3 py-2 text-sm rounded bg-blue-600 text-white"
              >
                Reload
              </button>
              <button
                onClick={() => handleUninstall(selectedExtension)}
                className="flex-1 px-3 py-2 text-sm rounded bg-red-600 text-white"
              >
                Uninstall
              </button>
            </>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Extensions</h2>
        <div className="flex items-center gap-2">
          <button
            onClick={onClose}
            className="p-2 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 rounded hover:bg-gray-100 dark:hover:bg-gray-800"
            title="Close"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-200 dark:border-gray-700">
        {([
          { id: 'installed', label: 'Installed' },
          { id: 'marketplace', label: 'Marketplace' },
          { id: 'recommended', label: 'Recommended' },
        ] as const).map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              activeTab === tab.id
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 flex">
        {activeTab === 'installed' && renderInstalledTab()}
        {activeTab === 'marketplace' && renderMarketplaceTab()}
        {activeTab === 'recommended' && renderRecommendedTab()}
        
        {renderSelectedExtension()}
      </div>
    </div>
  )
}

export default ExtensionsView