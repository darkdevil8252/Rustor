import { useCallback, useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { open } from '@tauri-apps/plugin-dialog'
import { Download, ExternalLink, Puzzle, Search, Trash2 } from 'lucide-react'
import { useWorkspaceStore } from '../store/workspace'

const PAGE_SIZE = 24

function ExtensionCard({ extension, installed, onSelect, onInstall, onUninstall, busy }) {
  const displayName = extension.displayName || extension.name
  const [iconFailed, setIconFailed] = useState(false)
  const iconUrl = extension.iconUrl || extension.icon

  return (
    <article
      className="flex items-start gap-3 border-b border-border px-3 py-3 hover:bg-hover"
      data-testid={`extension-card-${extension.id}`}
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-tertiary text-foreground-muted">
        {iconUrl && !iconFailed ? (
          <img
            src={iconUrl}
            alt=""
            className="h-7 w-7 rounded object-contain"
            onError={() => setIconFailed(true)}
          />
        ) : (
          <Puzzle className="h-5 w-5" />
        )}
      </div>
      <button
        type="button"
        className="min-w-0 flex-1 text-left"
        onClick={() => onSelect(extension)}
        aria-label={`View ${displayName}`}
      >
        <span className="block truncate text-sm font-medium text-foreground">{displayName}</span>
        <span className="mt-0.5 block truncate text-xs text-foreground-muted">
          {extension.publisher} | {extension.description || 'No description'}
        </span>
        <span className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-foreground-secondary">
          <span>v{extension.version}</span>
          {typeof extension.installCount === 'number' && (
            <span>{extension.installCount.toLocaleString()} downloads</span>
          )}
          {typeof extension.rating === 'number' && extension.rating > 0 && (
            <span>{extension.rating.toFixed(1)} ({extension.ratingCount || 0})</span>
          )}
        </span>
      </button>
      <div className="flex shrink-0 items-center gap-1">
        {installed ? (
          <>
            {extension.hasUpdate && onInstall && (
              <button
                type="button"
                className="rounded border border-border px-2 py-1 text-xs text-foreground hover:bg-hover disabled:opacity-50"
                onClick={() => onInstall(extension)}
                disabled={busy}
                aria-label={`Update ${displayName}`}
              >
                Update
              </button>
            )}
            <button
              type="button"
              className="flex h-7 items-center gap-1 rounded px-2 text-xs text-foreground-muted hover:bg-hover hover:text-error disabled:opacity-50"
              onClick={() => onUninstall(extension)}
              disabled={busy}
              aria-label={`Uninstall ${displayName}`}
              title="Uninstall"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </>
        ) : (
          <button
            type="button"
            className="flex h-7 items-center gap-1 rounded border border-border px-2 text-xs text-foreground hover:bg-hover disabled:opacity-50"
            onClick={() => onInstall(extension)}
            disabled={busy}
            aria-label={`Install ${displayName}`}
          >
            <Download className="h-3.5 w-3.5" />
            {busy ? 'Installing...' : 'Install'}
          </button>
        )}
      </div>
    </article>
  )
}

export default function ExtensionsView() {
  const rootPath = useWorkspaceStore(state => state.rootPath)
  const [tab, setTab] = useState('marketplace')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [extensions, setExtensions] = useState([])
  const [installed, setInstalled] = useState([])
  const [recommendations, setRecommendations] = useState({
    recommendations: [],
    unwantedRecommendations: [],
  })
  const [selected, setSelected] = useState(null)
  const [details, setDetails] = useState(null)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')
  const [progress, setProgress] = useState(null)
  const requestId = useRef(0)

  const refreshInstalled = useCallback(async () => {
    const records = await invoke('extension_get_all')
    setInstalled(records)
  }, [])

  const loadResults = useCallback(async (requestedPage, append = false) => {
    const request = ++requestId.current
    setLoading(true)
    setError('')
    try {
      const normalizedQuery = query.trim()
      const normalizedCategory = category.trim()
      const searchArgs = {
        query: normalizedQuery,
        page: requestedPage,
        pageSize: PAGE_SIZE,
        category: normalizedCategory || null,
      }
      let result
      if (normalizedQuery) {
        result = await invoke('extension_search_marketplace', searchArgs)
      } else {
        const command =
          tab === 'recent'
            ? 'extension_get_trending'
            : tab === 'marketplace' && normalizedCategory
              ? 'extension_get_by_category'
              : 'extension_get_popular'
        const args =
          command === 'extension_get_by_category'
            ? {
              category: normalizedCategory,
              page: requestedPage,
              pageSize: PAGE_SIZE,
            }
            : {
                page: requestedPage,
                pageSize: PAGE_SIZE,
              }
        try {
          result = await invoke(command, args)
        } catch (commandError) {
          if (!String(commandError).includes(`Command ${command} not found`)) {
            throw commandError
          }
          result = await invoke('extension_search_marketplace', searchArgs)
        }
      }
      if (request !== requestId.current) return
      setExtensions(current =>
        append ? [...current, ...result.extensions] : result.extensions
      )
      setTotal(result.totalCount)
      setPage(requestedPage)
    } catch (loadError) {
      if (request === requestId.current) setError(String(loadError))
    } finally {
      if (request === requestId.current) setLoading(false)
    }
  }, [category, query, tab])

  useEffect(() => {
    if (tab !== 'marketplace' && tab !== 'recent') {
      requestId.current += 1
      setLoading(false)
      return
    }
    const timer = setTimeout(() => {
      void loadResults(1)
    }, query.trim() ? 250 : 0)
    return () => {
      clearTimeout(timer)
      requestId.current += 1
    }
  }, [tab, query, category, loadResults])

  useEffect(() => {
    void refreshInstalled().catch(loadError => setError(String(loadError)))
  }, [refreshInstalled])

  useEffect(() => {
    let current = true
    if (!rootPath) {
      setRecommendations({ recommendations: [], unwantedRecommendations: [] })
      return () => {
        current = false
      }
    }
    void invoke('extension_get_workspace_recommendations', { workspacePath: rootPath })
      .then(result => {
        if (current) setRecommendations(result)
      })
      .catch(loadError => {
        if (current) setError(String(loadError))
      })
    return () => {
      current = false
    }
  }, [rootPath])

  useEffect(() => {
    let unlisten
    let disposed = false
    void listen('extension-download-progress', event => {
      setProgress(event.payload)
    }).then(unlistenFn => {
      if (disposed) unlistenFn()
      else unlisten = unlistenFn
    }).catch(error => {
      if (!disposed) setError(`Could not subscribe to extension download progress: ${String(error)}`)
    })
    return () => {
      disposed = true
      unlisten?.()
    }
  }, [])

  useEffect(() => {
    if (!selected?.id || !('installCount' in selected)) {
      setDetails(null)
      return
    }
    let current = true
    setDetails(null)
    void invoke('extension_get_details', { extensionId: selected.id, version: selected.version })
      .then(result => {
        if (current) setDetails(result)
      })
      .catch(loadError => {
        if (current) setDetails({ error: String(loadError) })
      })
    return () => {
      current = false
    }
  }, [selected])

  const handleInstall = async extension => {
    if (
      !window.confirm(
        `Install ${extension.displayName || extension.name} (${extension.id})? The package will be downloaded and validated. Extensions will not execute until Rustor's isolated extension host is available.`
      )
    ) {
      return
    }
    setBusyId(extension.id)
    setProgress(null)
    try {
      await invoke('extension_install', {
        extensionId: extension.id,
        version: extension.version,
        source: { type: 'marketplace' },
      })
      await refreshInstalled()
      await loadResults(page)
    } catch (installError) {
      setError(String(installError))
    } finally {
      setBusyId('')
      setProgress(null)
    }
  }

  const handleLocalInstall = async () => {
    try {
      if (
        !window.confirm(
          "Install this local VSIX package? Its contents are untrusted and will not execute until Rustor's isolated extension host is available."
        )
      ) {
        return
      }
      const selectedPath = await open({
        multiple: false,
        filters: [{ name: 'VSIX Extension Package', extensions: ['vsix'] }],
      })
      if (!selectedPath || Array.isArray(selectedPath)) return
      setBusyId('local')
      setProgress(null)
      await invoke('extension_install', {
        extensionId: '',
        version: null,
        source: { type: 'local', path: selectedPath },
      })
      await refreshInstalled()
      setTab('installed')
    } catch (installError) {
      setError(String(installError))
    } finally {
      setBusyId('')
      setProgress(null)
    }
  }

  const handleUninstall = async extension => {
    if (!window.confirm(`Uninstall ${extension.displayName || extension.name}?`)) return
    setBusyId(extension.id)
    try {
      await invoke('extension_uninstall', { extensionId: extension.id })
      await refreshInstalled()
      setSelected(null)
      if (tab !== 'installed') await loadResults(page)
    } catch (uninstallError) {
      setError(String(uninstallError))
    } finally {
      setBusyId('')
    }
  }

  const isInstalled = extension =>
    installed.some(record => record.id.toLowerCase() === extension.id.toLowerCase())
  const selectedIsInstalled = selected && isInstalled(selected)
  const installedSelection = selectedIsInstalled
    ? installed.find(record => record.id.toLowerCase() === selected.id.toLowerCase())
    : null
  const currentList =
    tab === 'installed'
      ? installed
      : tab === 'recommended'
        ? recommendations.recommendations
        : extensions

  return (
    <div className="flex h-full min-h-0 flex-col bg-secondary text-foreground">
      <div className="shrink-0 border-b border-border px-3 py-2">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold tracking-wide text-foreground-secondary">EXTENSIONS</h2>
          <button
            type="button"
            onClick={() => void handleLocalInstall()}
            disabled={busyId === 'local'}
            className="rounded px-2 py-1 text-xs text-foreground-muted hover:bg-hover hover:text-foreground disabled:opacity-50"
          >
            Install from VSIX...
          </button>
        </div>
        <div className="flex gap-1 border-b border-border">
          {[
            ['marketplace', 'Marketplace'],
            ['recent', 'Recently Published'],
            ['recommended', 'Recommended'],
            ['installed', `Installed (${installed.length})`],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`border-b-2 px-2 py-1.5 text-xs ${
                tab === id
                  ? 'border-accent-blue text-foreground'
                  : 'border-transparent text-foreground-muted hover:text-foreground'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {tab !== 'installed' && tab !== 'recommended' && (
          <>
          <label className="relative mt-2 block">
            <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-foreground-muted" />
            <input
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="Search by name, publisher, or ID"
              className="h-8 w-full rounded border border-border bg-tertiary pl-7 pr-2 text-xs text-foreground outline-none focus:border-accent-blue"
              aria-label="Search extensions"
            />
          </label>
          {tab === 'marketplace' && (
            <input
              value={category}
              onChange={event => setCategory(event.target.value)}
              placeholder="Filter by category"
              className="mt-1 h-7 w-full rounded border border-border bg-tertiary px-2 text-xs text-foreground outline-none focus:border-accent-blue"
              aria-label="Filter by category"
            />
          )}
          </>
        )}
      </div>

      {error && (
        <div role="alert" className="flex shrink-0 items-start gap-2 border-b border-error/30 bg-error/10 px-3 py-2 text-xs text-error">
          <span className="min-w-0 flex-1">{error}</span>
          {(tab === 'marketplace' || tab === 'recent') && (
            <button
              type="button"
              onClick={() => void loadResults(1)}
              className="shrink-0 underline hover:text-foreground"
            >
              Retry
            </button>
          )}
          <button type="button" onClick={() => setError('')} aria-label="Dismiss error">×</button>
        </div>
      )}

      {progress && (
        <div className="shrink-0 border-b border-border px-3 py-2 text-xs text-foreground-secondary">
          Downloading {progress.extensionId}
          {progress.percent != null ? ` | ${progress.percent}%` : ''}
          <progress
            className="mt-1 block h-1 w-full"
            max="100"
            value={progress.percent ?? 0}
          />
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-y-auto">
          {loading && tab !== 'recommended' && currentList.length === 0 ? (
            <p className="p-4 text-xs text-foreground-muted">Loading extensions...</p>
          ) : currentList.length === 0 &&
            !(tab === 'recommended' && recommendations.unwantedRecommendations.length > 0) ? (
            <div className="p-4 text-xs text-foreground-muted">
              {tab === 'installed'
                ? 'No extensions installed.'
                : tab === 'recommended'
                  ? rootPath
                    ? 'This workspace has no extension recommendations.'
                    : 'Open a workspace to see extension recommendations.'
                : error
                  ? 'Could not load extensions.'
                  : 'No extensions found.'}
            </div>
          ) : (
            <>
              {tab === 'recommended' ? (
                <div>
                  {recommendations.recommendations.map(id => (
                    <div
                      key={id}
                      className="flex items-center gap-2 border-b border-border px-3 py-3"
                    >
                      <Puzzle className="h-4 w-4 shrink-0 text-foreground-muted" />
                      <span className="min-w-0 flex-1 truncate font-mono text-xs">{id}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setQuery(id)
                          setTab('marketplace')
                        }}
                        className="rounded border border-border px-2 py-1 text-xs hover:bg-hover"
                      >
                        Find
                      </button>
                    </div>
                  ))}
                  {recommendations.unwantedRecommendations.length > 0 && (
                    <details className="px-3 py-3 text-xs text-foreground-muted">
                      <summary>Not recommended by this workspace</summary>
                      <ul className="mt-2 space-y-1">
                        {recommendations.unwantedRecommendations.map(id => (
                          <li key={id} className="font-mono">{id}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              ) : tab === 'installed'
                ? installed.map(extension => (
                    <ExtensionCard
                      key={extension.id}
                      extension={extension}
                      installed
                      busy={busyId === extension.id}
                      onSelect={setSelected}
                      onUninstall={handleUninstall}
                    />
                  ))
                : extensions.map(extension => (
                    <ExtensionCard
                      key={extension.id}
                      extension={extension}
                      installed={isInstalled(extension)}
                      busy={busyId === extension.id}
                      onSelect={setSelected}
                      onInstall={handleInstall}
                      onUninstall={handleUninstall}
                    />
                  ))}
              {tab !== 'installed' &&
                tab !== 'recommended' &&
                extensions.length < total && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void loadResults(page + 1, true)}
                  className="m-3 w-[calc(100%-1.5rem)] rounded border border-border px-3 py-2 text-xs hover:bg-hover disabled:opacity-50"
                >
                  {loading ? 'Loading...' : 'Load More'}
                </button>
              )}
            </>
          )}
        </div>

        {selected && (
          <aside className="w-[min(22rem,48%)] shrink-0 overflow-y-auto border-l border-border bg-primary p-3">
            <div className="flex items-start gap-2">
              <Puzzle className="mt-0.5 h-5 w-5 shrink-0 text-foreground-muted" />
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-sm font-semibold">
                  {selected.displayName || selected.name}
                </h3>
                <p className="text-xs text-foreground-muted">{selected.publisher}</p>
                <p className="mt-1 break-all font-mono text-[10px] text-foreground-secondary">
                  {selected.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close extension details"
                className="rounded px-1 text-foreground-muted hover:bg-hover"
              >
                ×
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-foreground-secondary">
              {selected.description || 'No description provided.'}
            </p>
            <div className="mt-3 space-y-1 text-[11px] text-foreground-muted">
              <p>Version: {selected.version}</p>
              {'installCount' in selected && <p>Downloads: {selected.installCount.toLocaleString()}</p>}
              {'rating' in selected && selected.rating > 0 && <p>Rating: {selected.rating.toFixed(1)}</p>}
              {installedSelection && <p>Installed at: {installedSelection.installPath}</p>}
            </div>

            {selectedIsInstalled ? (
              <>
                {selected.hasUpdate && (
                  <button
                    type="button"
                    onClick={() => void handleInstall(selected)}
                    disabled={busyId === selected.id}
                    className="mt-3 w-full rounded border border-border px-3 py-2 text-xs hover:bg-hover disabled:opacity-50"
                  >
                    {busyId === selected.id ? 'Updating...' : 'Update Extension'}
                  </button>
                )}
                <div className="mt-3 rounded border border-warning/30 bg-warning/10 p-2 text-[11px] text-foreground-secondary">
                  Installed package. Extension execution is not available until Rustor's isolated host is implemented.
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void handleInstall(selected)}
                disabled={busyId === selected.id}
                className="mt-3 w-full rounded bg-accent-blue px-3 py-2 text-xs text-white hover:opacity-90 disabled:opacity-50"
              >
                {busyId === selected.id ? 'Installing...' : 'Install Extension'}
              </button>
            )}

            {details?.error && (
              <p role="alert" className="mt-3 text-xs text-error">{details.error}</p>
            )}
            {details?.readme && (
              <section className="mt-4 border-t border-border pt-3">
                <h4 className="mb-2 text-xs font-semibold">README</h4>
                <pre className="whitespace-pre-wrap break-words text-[10px] leading-relaxed text-foreground-secondary">
                  {details.readme}
                </pre>
              </section>
            )}
            {details?.changelog && (
              <section className="mt-4 border-t border-border pt-3">
                <h4 className="mb-2 text-xs font-semibold">CHANGELOG</h4>
                <pre className="whitespace-pre-wrap break-words text-[10px] leading-relaxed text-foreground-secondary">
                  {details.changelog}
                </pre>
              </section>
            )}
            {'repositoryUrl' in selected && selected.repositoryUrl && (
              <a
                className="mt-3 flex items-center gap-1 text-xs text-accent-blue hover:underline"
                href={selected.repositoryUrl}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink className="h-3 w-3" /> Repository
              </a>
            )}
          </aside>
        )}
      </div>
    </div>
  )
}
