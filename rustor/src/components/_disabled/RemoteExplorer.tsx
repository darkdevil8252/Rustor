import React, { useState, useEffect, useCallback } from 'react'
import { useRemoteStore, RemoteConnection, RemoteFileEntry, SshConnectConfig, AuthMethod, DevContainerConfig, WslDistribution } from '../store/remote'
import { useUIStore } from '../store/ui'

interface RemoteExplorerProps {
  onClose?: () => void
}

const RemoteExplorer: React.FC<RemoteExplorerProps> = ({ onClose }) => {
  const {
    connections,
    activeConnectionId,
    fileTree,
    terminals,
    wslDistributions,
    loading,
    error,
    connectSsh,
    disconnect,
    loadConnections,
    setActiveConnection,
    listDirectory,
    readFile,
    writeFile,
    createTerminal,
    writeTerminal,
    resizeTerminal,
    closeTerminal,
    listWsl,
    connectWsl,
    parseDevcontainer,
    startDevcontainer,
    getWorkspaceFolders,
  } = useRemoteStore()

  const { setActivePanelTab } = useUIStore()
  const [activeTab, setActiveTab] = useState<'connections' | 'explorer' | 'terminals' | 'wsl' | 'devcontainer'>('connections')
  const [showConnectDialog, setShowConnectDialog] = useState(false)
  const [showDevContainerDialog, setShowDevContainerDialog] = useState(false)
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set())
  const [selectedFile, setSelectedFile] = useState<RemoteFileEntry | null>(null)
  const [fileContent, setFileContent] = useState('')
  const [editingFile, setEditingFile] = useState(false)
  const [terminalInput, setTerminalInput] = useState('')

  // Connection form state
  const [connectForm, setConnectForm] = useState({
    name: '',
    host: '',
    port: 22,
    username: '',
    authMethod: 'password' as 'password' | 'privateKey' | 'agent',
    password: '',
    keyPath: '',
    keyPassphrase: '',
  })

  // DevContainer form state
  const [devContainerPath, setDevContainerPath] = useState('')
  const [workspacePath, setWorkspacePath] = useState('')

  // Load data on mount
  useEffect(() => {
    loadConnections()
    listWsl()
  }, [loadConnections, listWsl])

  const handleConnect = async () => {
    try {
      const authMethod: AuthMethod = connectForm.authMethod === 'password'
        ? { type: 'password', password: connectForm.password }
        : connectForm.authMethod === 'privateKey'
        ? { type: 'privateKey', path: connectForm.keyPath, passphrase: connectForm.keyPassphrase || undefined }
        : { type: 'agent' }

      const config: SshConnectConfig = {
        name: connectForm.name,
        host: connectForm.host,
        port: connectForm.port,
        username: connectForm.username,
        authMethod,
      }

      await connectSsh(config)
      setShowConnectDialog(false)
      resetConnectForm()
    } catch (err) {
      console.error('Failed to connect:', err)
    }
  }

  const resetConnectForm = () => {
    setConnectForm({
      name: '',
      host: '',
      port: 22,
      username: '',
      authMethod: 'password',
      password: '',
      keyPath: '',
      keyPassphrase: '',
    })
  }

  const handleDisconnect = async (connectionId: string) => {
    if (window.confirm('Disconnect from this host?')) {
      await disconnect(connectionId)
    }
  }

  const handleExpandPath = (connectionId: string, path: string) => {
    const key = `${connectionId}:${path}`
    setExpandedPaths(prev => {
      const next = new Set(prev)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
        // Load directory contents
        listDirectory(connectionId, path)
      }
      return next
    })
  }

  const handleFileClick = async (file: RemoteFileEntry) => {
    if (file.isDirectory) {
      handleExpandPath(activeConnectionId!, file.path)
    } else {
      setSelectedFile(file)
      try {
        const content = await readFile(activeConnectionId!, file.path)
        setFileContent(content)
        setEditingFile(false)
      } catch (err) {
        console.error('Failed to read file:', err)
      }
    }
  }

  const handleSaveFile = async () => {
    if (selectedFile && activeConnectionId) {
      try {
        await writeFile(activeConnectionId, selectedFile.path, fileContent)
        setEditingFile(false)
      } catch (err) {
        console.error('Failed to save file:', err)
      }
    }
  }

  const handleCreateTerminal = async (connectionId: string) => {
    try {
      const terminalId = await createTerminal(connectionId, 80, 24)
      setActiveTab('terminals')
    } catch (err) {
      console.error('Failed to create terminal:', err)
    }
  }

  const handleTerminalKeyDown = async (e: React.KeyboardEvent, terminalId: string) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      await writeTerminal(terminalId, terminalInput + '\n')
      setTerminalInput('')
    }
  }

  const handleDevContainerStart = async () => {
    try {
      const config = await parseDevContainer(devContainerPath)
      await startDevcontainer(config, workspacePath)
      setShowDevContainerDialog(false)
    } catch (err) {
      console.error('Failed to start DevContainer:', err)
    }
  }

  const renderConnectionsTab = () => (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100">SSH Connections</h3>
        <button
          onClick={() => setShowConnectDialog(true)}
          className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          + New Connection
        </button>
      </div>

      {connections.length === 0 ? (
        <div className="text-center py-12 text-gray-500 dark:text-gray-400">
          <p className="text-lg mb-2">No SSH connections</p>
          <p className="text-sm">Click "New Connection" to add a remote host</p>
        </div>
      ) : (
        <div className="space-y-2">
          {connections.map(conn => (
            <ConnectionCard
              key={conn.id}
              connection={conn}
              isActive={activeConnectionId === conn.id}
              onConnect={() => setActiveConnection(conn.id)}
              onDisconnect={() => handleDisconnect(conn.id)}
              onCreateTerminal={() => handleCreateTerminal(conn.id)}
              onExplore={() => { setActiveConnection(conn.id); setActiveTab('explorer') }}
            />
          ))}
        </div>
      )}
    </div>
  )

  const renderExplorerTab = () => {
    if (!activeConnectionId) {
      return (
        <div className="flex-1 flex items-center justify-center text-gray-500 dark:text-gray-400">
          <p>Select an SSH connection to browse files</p>
        </div>
      )
    }

    const connection = connections.find(c => c.id === activeConnectionId)
    const rootPath = connection?.workspaceDir || connection?.homeDir || '/'
    const treeKey = `${activeConnectionId}:${rootPath}`
    const tree = fileTree[treeKey] || []

    return (
      <div className="flex-1 flex flex-col">
        <div className="p-4 border-b border-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-medium">{connection?.name}</span>
              <span className="px-2 py-0.5 text-xs rounded bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400">
                Connected
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleCreateTerminal(activeConnectionId!)}
                className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                Open Terminal
              </button>
              <button
                onClick={() => listDirectory(activeConnectionId!, rootPath)}
                className="px-3 py-1.5 text-sm bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded hover:bg-gray-200 dark:hover:bg-gray-700"
              >
                Refresh
              </button>
            </div>
          </div>
          <div className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            {rootPath}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <FileTree
            entries={tree}
            connectionId={activeConnectionId}
            onFileClick={handleFileClick}
            expandedPaths={expandedPaths}
            onToggleExpand={handleExpandPath}
          />
        </div>

        {selectedFile && !selectedFile.isDirectory && (
          <div className="border-t border-gray-200 dark:border-gray-700 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="font-medium truncate max-w-[300px]">{selectedFile.name}</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setEditingFile(!editingFile)}
                  className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
                >
                  {editingFile ? 'Cancel' : 'Edit'}
                </button>
                {editingFile && (
                  <button
                    onClick={handleSaveFile}
                    className="px-3 py-1.5 text-sm bg-green-600 text-white rounded hover:bg-green-700"
                  >
                    Save
                  </button>
                )}
              </div>
            </div>
            <textarea
              value={fileContent}
              onChange={e => setFileContent(e.target.value)}
              disabled={!editingFile}
              className="w-full h-64 font-mono text-sm p-3 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
              spellCheck={false}
            />
          </div>
        )}
      </div>
    )
  }

  const renderTerminalsTab = () => {
    const activeTerminals = Object.values(terminals).filter(t => 
      !activeConnectionId || t.connectionId === activeConnectionId
    )

    if (activeTerminals.length === 0) {
      return (
        <div className="flex-1 flex items-center justify-center text-gray-500 dark:text-gray-400">
          <p>No active terminals</p>
        </div>
      )
    }

    return (
      <div className="flex-1 flex flex-col">
        <div className="p-4 border-b border-gray-200 dark:border-gray-700">
          <h3 className="font-medium">Terminals</h3>
        </div>
        <div className="flex-1 space-y-4 p-4 overflow-y-auto">
          {activeTerminals.map(terminal => (
            <TerminalView
              key={terminal.id}
              terminal={terminal}
              onWrite={writeTerminal}
              onResize={resizeTerminal}
              onClose={closeTerminal}
            />
          ))}
        </div>
      </div>
    )
  }

  const renderWslTab = () => (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100">WSL Distributions</h3>
      
      {wslDistributions.length === 0 ? (
        <div className="text-center py-12 text-gray-500 dark:text-gray-400">
          <p className="text-lg mb-2">No WSL distributions found</p>
          <p className="text-sm">Install WSL and a Linux distribution to use this feature</p>
        </div>
      ) : (
        <div className="space-y-2">
          {wslDistributions.map(distro => (
            <div
              key={distro.name}
              className={`p-4 rounded-lg border ${distro.isRunning
                ? 'border-green-300 dark:border-green-700 bg-green-50 dark:bg-green-900/20'
                : 'border-gray-200 dark:border-gray-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className={`w-3 h-3 rounded-full ${distro.isRunning ? 'bg-green-500' : 'bg-gray-400'}`} />
                  <div>
                    <h4 className="font-medium">{distro.name}</h4>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                      WSL {distro.version} • {distro.isDefault ? 'Default' : 'Not default'}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => connectWsl(distro.name)}
                  disabled={distro.isRunning === false}
                  className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                >
                  {distro.isRunning ? 'Connect' : 'Start & Connect'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )

  const renderDevContainerTab = () => (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100">Dev Containers</h3>
        <button
          onClick={() => setShowDevContainerDialog(true)}
          className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          + Open in DevContainer
        </button>
      </div>

      <div className="text-center py-12 text-gray-500 dark:text-gray-400">
        <p className="text-lg mb-2">DevContainer Support</p>
        <p className="text-sm mb-4">Open a folder in a Docker container with a full development environment</p>
        <button
          onClick={() => setShowDevContainerDialog(true)}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          Open Folder in DevContainer
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Remote Explorer</h2>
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

      {/* Tabs */}
      <div className="flex border-b border-gray-200 dark:border-gray-700">
        {([
          { id: 'connections', label: 'Connections' },
          { id: 'explorer', label: 'Explorer' },
          { id: 'terminals', label: 'Terminals' },
          { id: 'wsl', label: 'WSL' },
          { id: 'devcontainer', label: 'DevContainers' },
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
      <div className="flex-1">
        {activeTab === 'connections' && renderConnectionsTab()}
        {activeTab === 'explorer' && renderExplorerTab()}
        {activeTab === 'terminals' && renderTerminalsTab()}
        {activeTab === 'wsl' && renderWslTab()}
        {activeTab === 'devcontainer' && renderDevContainerTab()}
      </div>

      {/* Connect Dialog */}
      {showConnectDialog && (
        <ConnectDialog
          form={connectForm}
          onChange={setConnectForm}
          onSubmit={handleConnect}
          onClose={() => { setShowConnectDialog(false); resetConnectForm() }}
        />
      )}

      {/* DevContainer Dialog */}
      {showDevContainerDialog && (
        <DevContainerDialog
          devContainerPath={devContainerPath}
          setDevContainerPath={setDevContainerPath}
          workspacePath={workspacePath}
          setWorkspacePath={setWorkspacePath}
          onSubmit={handleDevContainerStart}
          onClose={() => setShowDevContainerDialog(false)}
        />
      )}
    </div>
  )
}

// Connection Card Component
interface ConnectionCardProps {
  connection: RemoteConnection
  isActive: boolean
  onConnect: () => void
  onDisconnect: () => void
  onCreateTerminal: () => void
  onExplore: () => void
}

const ConnectionCard: React.FC<ConnectionCardProps> = ({ connection, isActive, onConnect, onDisconnect, onCreateTerminal, onExplore }) => {
  const statusColor = {
    connected: 'bg-green-500',
    connecting: 'bg-yellow-500',
    disconnected: 'bg-gray-400',
    error: 'bg-red-500',
    authenticating: 'bg-blue-500',
  }

  const getStatusType = (status: RemoteConnection['status']) => {
    if (typeof status === 'object' && 'type' in status) {
      return status.type
    }
    return 'disconnected'
  }

  const statusType = getStatusType(connection.status)

  return (
    <div className={`p-4 rounded-lg border ${isActive ? 'border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-900/20' : 'border-gray-200 dark:border-gray-700'}`}>
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className={`w-3 h-3 rounded-full ${statusColor[statusType]}`} />
          <div>
            <h4 className="font-medium text-gray-900 dark:text-gray-100">{connection.name}</h4>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {connection.username}@{connection.host}:{connection.port}
            </p>
            {connection.platform && (
              <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                {connection.platform} {connection.arch ? `(${connection.arch})` : ''}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {statusType === 'connected' && (
            <>
              <button onClick={onExplore} className="px-3 py-1.5 text-sm bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded hover:bg-gray-200 dark:hover:bg-gray-700">
                Explore
              </button>
              <button onClick={onCreateTerminal} className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700">
                Terminal
              </button>
              <button onClick={onDisconnect} className="px-3 py-1.5 text-sm bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 rounded hover:bg-red-200 dark:hover:bg-red-900/50">
                Disconnect
              </button>
            </>
          )}
          {statusType !== 'connected' && (
            <button onClick={onConnect} className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700">
              {statusType === 'connecting' ? 'Connecting...' : 'Connect'}
            </button>
          )}
        </div>
      </div>
      {connection.status && typeof connection.status === 'object' && 'message' in connection.status && (
        <div className="mt-2 p-2 text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 rounded">
          {connection.status.message}
        </div>
      )}
    </div>
  )
}

// File Tree Component
interface FileTreeProps {
  entries: RemoteFileEntry[]
  connectionId: string
  onFileClick: (file: RemoteFileEntry) => void
  expandedPaths: Set<string>
  onToggleExpand: (connectionId: string, path: string) => void
}

const FileTree: React.FC<FileTreeProps> = ({ entries, connectionId, onFileClick, expandedPaths, onToggleExpand }) => {
  const renderEntry = (entry: RemoteFileEntry, depth: number = 0) => {
    const isExpanded = expandedPaths.has(`${connectionId}:${entry.path}`)
    const hasChildren = entry.isDirectory && (entry.children?.length ?? 0) > 0

    return (
      <div key={entry.path} className="flex items-center">
        <div style={{ paddingLeft: `${depth * 16}px` }} className="flex items-center gap-1 w-full">
          {entry.isDirectory ? (
            <button
              onClick={() => onToggleExpand(connectionId, entry.path)}
              className="p-1 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
            >
              {isExpanded ? '▼' : hasChildren ? '▶' : '•'}
            </button>
          ) : (
            <span className="w-6"></span>
          )}
          <span
            onClick={() => onFileClick(entry)}
            className={`flex-1 flex items-center gap-2 px-2 py-1 text-sm rounded hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer ${entry.isDirectory ? 'font-medium' : ''}`}
          >
            {entry.isDirectory ? (
              <svg className="w-4 h-4 text-yellow-500" fill="currentColor" viewBox="0 0 20 20">
                <path d="M2 6a2 2 0 012-2h12a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" />
              </svg>
            ) : (
              <svg className="w-4 h-4 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z" clipRule="evenodd" />
              </svg>
            )}
            <span className="truncate">{entry.name}</span>
          </span>
        </div>
        {isExpanded && entry.children && (
          <div>
            {entry.children.map(child => renderEntry(child, depth + 1))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="p-2">
      {entries.map(entry => renderEntry(entry))}
    </div>
  )
}

// Terminal View Component
interface TerminalViewProps {
  terminal: { id: string; connectionId: string; cols: number; rows: number }
  onWrite: (terminalId: string, data: string) => Promise<void>
  onResize: (terminalId: string, cols: number, rows: number) => Promise<void>
  onClose: (terminalId: string) => Promise<void>
}

const TerminalView: React.FC<TerminalViewProps> = ({ terminal, onWrite, onResize, onClose }) => {
  const [output, setOutput] = useState('')
  const [input, setInput] = useState('')
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)

  // In a real implementation, this would listen to Tauri events for terminal output
  // For now, we'll simulate with a basic textarea

  const handleKeyDown = async (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      await onWrite(terminal.id, input + '\n')
      setInput('')
    }
  }

  return (
    <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden bg-black flex flex-col">
      <div className="flex items-center justify-between p-2 bg-gray-900 border-b border-gray-700">
        <span className="text-sm text-gray-300">Terminal #{terminal.id.slice(0, 8)}</span>
        <button
          onClick={() => onClose(terminal.id)}
          className="p-1 text-gray-400 hover:text-white"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-2 font-mono text-sm text-green-300" ref={textareaRef}>
        {output}
      </div>
      <div className="flex items-center p-2 bg-gray-900 border-t border-gray-700">
        <span className="text-green-500 mr-2">$</span>
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          className="flex-1 bg-transparent border-none outline-none text-green-300 font-mono text-sm"
          autoFocus
        />
      </div>
    </div>
  )
}

// Connect Dialog Component
interface ConnectDialogProps {
  form: {
    name: string
    host: string
    port: number
    username: string
    authMethod: 'password' | 'privateKey' | 'agent'
    password: string
    keyPath: string
    keyPassphrase: string
  }
  onChange: (form: any) => void
  onSubmit: () => void
  onClose: () => void
}

const ConnectDialog: React.FC<ConnectDialogProps> = ({ form, onChange, onSubmit, onClose }) => {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-md mx-4">
        <h3 className="text-lg font-semibold mb-4">New SSH Connection</h3>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Connection Name</label>
            <input
              type="text"
              value={form.name}
              onChange={e => onChange({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Host</label>
            <input
              type="text"
              value={form.host}
              onChange={e => onChange({ ...form, host: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Port</label>
              <input
                type="number"
                value={form.port}
                onChange={e => onChange({ ...form, port: parseInt(e.target.value) })}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Username</label>
              <input
                type="text"
                value={form.username}
                onChange={e => onChange({ ...form, username: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Authentication</label>
            <select
              value={form.authMethod}
              onChange={e => onChange({ ...form, authMethod: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700"
            >
              <option value="password">Password</option>
              <option value="privateKey">Private Key</option>
              <option value="agent">SSH Agent</option>
            </select>
          </div>
          {form.authMethod === 'password' && (
            <div>
              <label className="block text-sm font-medium mb-1">Password</label>
              <input
                type="password"
                value={form.password}
                onChange={e => onChange({ ...form, password: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700"
              />
            </div>
          )}
          {form.authMethod === 'privateKey' && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Private Key Path</label>
                <input
                  type="text"
                  value={form.keyPath}
                  onChange={e => onChange({ ...form, keyPath: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Passphrase (optional)</label>
                <input
                  type="password"
                  value={form.keyPassphrase}
                  onChange={e => onChange({ ...form, keyPassphrase: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700"
                />
              </div>
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <button onClick={onClose} className="px-4 py-2 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded">
            Cancel
          </button>
          <button onClick={onSubmit} className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700">
            Connect
          </button>
        </div>
      </div>
    </div>
  )
}

// DevContainer Dialog Component
interface DevContainerDialogProps {
  devContainerPath: string
  setDevContainerPath: (path: string) => void
  workspacePath: string
  setWorkspacePath: (path: string) => void
  onSubmit: () => void
  onClose: () => void
}

const DevContainerDialog: React.FC<DevContainerDialogProps> = ({ 
  devContainerPath, 
  setDevContainerPath, 
  workspacePath, 
  setWorkspacePath, 
  onSubmit, 
  onClose 
}) => {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-md mx-4">
        <h3 className="text-lg font-semibold mb-4">Open in DevContainer</h3>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Workspace Folder</label>
            <input
              type="text"
              value={workspacePath}
              onChange={e => setWorkspacePath(e.target.value)}
              placeholder="/path/to/workspace"
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">DevContainer Config (devcontainer.json)</label>
            <input
              type="text"
              value={devContainerPath}
              onChange={e => setDevContainerPath(e.target.value)}
              placeholder="/path/to/.devcontainer/devcontainer.json"
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700"
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <button onClick={onClose} className="px-4 py-2 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded">
            Cancel
          </button>
          <button onClick={onSubmit} className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700">
            Open in DevContainer
          </button>
        </div>
      </div>
    </div>
  )
}

export default RemoteExplorer