import { create } from 'zustand'
import { invoke } from '@tauri-apps/api/core'
import { listen, UnlistenFn } from '@tauri-apps/api/event'

export interface RemoteConnection {
  id: string
  name: string
  host: string
  port: number
  username: string
  authMethod: AuthMethod
  status: ConnectionStatus
  platform?: string
  arch?: string
  homeDir?: string
  workspaceDir?: string
}

export type AuthMethod =
  | { type: 'password'; password: string }
  | { type: 'privateKey'; path: string; passphrase?: string }
  | { type: 'agent' }

export type ConnectionStatus =
  | { type: 'disconnected' }
  | { type: 'connecting' }
  | { type: 'connected' }
  | { type: 'error'; message: string }
  | { type: 'authenticating' }

export interface RemoteFileEntry {
  path: string
  name: string
  isDirectory: boolean
  size: number
  modified: number
  permissions: number
  children?: RemoteFileEntry[]
}

export interface RemoteTerminal {
  id: string
  connectionId: string
  cols: number
  rows: number
}

export interface RemoteTunnel {
  id: string
  connectionId: string
  localPort: number
  remoteHost: string
  remotePort: number
  direction: 'localToRemote' | 'remoteToLocal'
}

export interface WslDistribution {
  name: string
  version: number
  isDefault: boolean
  isRunning: boolean
  basePath: string
}

export interface DevContainerConfig {
  name: string
  dockerFile?: string
  image?: string
  build?: {
    dockerfile: string
    context: string
    args: Record<string, string>
    target?: string
    cacheFrom: string[]
  }
  runArgs: string[]
  containerEnv: Record<string, string>
  remoteUser?: string
  workspaceFolder: string
  workspaceMount?: string
  mount: Array<{
    source: string
    target: string
    type: 'bind' | 'volume' | 'tmpfs'
    readOnly: boolean
    consistency?: string
  }>
  features: Record<string, {
    id: string
    version?: string
    options: Record<string, string>
  }>
  forwardPorts: number[]
  postCreateCommand?: string
  postStartCommand?: string
  postAttachCommand?: string
  customizeUI?: {
    color?: string
    icon?: string
  }
  overrideCommand?: boolean
  remoteEnv: Record<string, string>
  containerUser?: string
  service?: {
    image: string
    volumes: string[]
    env: Record<string, string>
    ports: number[]
    command?: string
  }
}

export interface WorkspaceFolder {
  uri: string
  name: string
  path: string
}

export interface SshConnectConfig {
  name: string
  host: string
  port: number
  username: string
  authMethod: AuthMethod
}

interface RemoteState {
  connections: RemoteConnection[]
  activeConnectionId: string | null
  fileTree: Record<string, RemoteFileEntry[]>
  terminals: Record<string, RemoteTerminal>
  tunnels: RemoteTunnel[]
  wslDistributions: WslDistribution[]
  loading: boolean
  error: string | null

  // Actions
  connectSsh: (config: SshConnectConfig) => Promise<string>
  disconnect: (connectionId: string) => Promise<void>
  loadConnections: () => Promise<void>
  setActiveConnection: (connectionId: string | null) => void
  
  listDirectory: (connectionId: string, path: string) => Promise<RemoteFileEntry[]>
  readFile: (connectionId: string, path: string) => Promise<string>
  writeFile: (connectionId: string, path: string, content: string) => Promise<void>
  
  createTerminal: (connectionId: string, cols: number, rows: number) => Promise<string>
  writeTerminal: (terminalId: string, data: string) => Promise<void>
  resizeTerminal: (terminalId: string, cols: number, rows: number) => Promise<void>
  closeTerminal: (terminalId: string) => Promise<void>
  
  createTunnel: (connectionId: string, config: {
    localPort: number
    remoteHost: string
    remotePort: number
    direction: 'localToRemote' | 'remoteToLocal'
  }) => Promise<string>
  
  listWsl: () => Promise<void>
  connectWsl: (distribution: string) => Promise<string>
  
  parseDevcontainer: (path: string) => Promise<DevContainerConfig>
  startDevcontainer: (config: DevContainerConfig, workspacePath: string) => Promise<string>
  
  getWorkspaceFolders: (connectionId: string) => Promise<WorkspaceFolder[]>
}

export const useRemoteStore = create<RemoteState>((set, get) => ({
  connections: [],
  activeConnectionId: null,
  fileTree: {},
  terminals: {},
  tunnels: [],
  wslDistributions: [],
  loading: false,
  error: null,

  connectSsh: async (config: SshConnectConfig) => {
    set({ loading: true, error: null })
    try {
      const connectionId = await invoke<string>('remote_connect_ssh', { config })
      await get().loadConnections()
      set({ loading: false })
      return connectionId
    } catch (err) {
      set({ error: String(err), loading: false })
      throw err
    }
  },

  disconnect: async (connectionId: string) => {
    try {
      await invoke('remote_disconnect', { connectionId })
      set(state => ({
        connections: state.connections.filter(c => c.id !== connectionId),
        activeConnectionId: state.activeConnectionId === connectionId ? null : state.activeConnectionId,
        fileTree: Object.fromEntries(
          Object.entries(state.fileTree).filter(([key]) => !key.startsWith(connectionId))
        ),
      }))
    } catch (err) {
      set({ error: String(err) })
    }
  },

  loadConnections: async () => {
    try {
      const connections = await invoke<RemoteConnection[]>('remote_list_connections')
      set({ connections })
    } catch (err) {
      set({ error: String(err) })
    }
  },

  setActiveConnection: (connectionId: string | null) => {
    set({ activeConnectionId: connectionId })
  },

  listDirectory: async (connectionId: string, path: string) => {
    try {
      const entries = await invoke<RemoteFileEntry[]>('remote_list_directory', {
        connectionId,
        path,
      })
      set(state => ({
        fileTree: {
          ...state.fileTree,
          [`${connectionId}:${path}`]: entries,
        },
      }))
      return entries
    } catch (err) {
      set({ error: String(err) })
      throw err
    }
  },

  readFile: async (connectionId: string, path: string) => {
    try {
      const content = await invoke<string>('remote_read_file', { connectionId, path })
      return content
    } catch (err) {
      set({ error: String(err) })
      throw err
    }
  },

  writeFile: async (connectionId: string, path: string, content: string) => {
    try {
      await invoke('remote_write_file', { connectionId, path, content })
    } catch (err) {
      set({ error: String(err) })
      throw err
    }
  },

  createTerminal: async (connectionId: string, cols: number, rows: number) => {
    try {
      const terminalId = await invoke<string>('remote_create_terminal', {
        connectionId,
        cols,
        rows,
      })
      set(state => ({
        terminals: {
          ...state.terminals,
          [terminalId]: { id: terminalId, connectionId, cols, rows },
        },
      }))
      return terminalId
    } catch (err) {
      set({ error: String(err) })
      throw err
    }
  },

  writeTerminal: async (terminalId: string, data: string) => {
    try {
      await invoke('remote_write_terminal', { terminalId, data })
    } catch (err) {
      set({ error: String(err) })
    }
  },

  resizeTerminal: async (terminalId: string, cols: number, rows: number) => {
    try {
      await invoke('remote_resize_terminal', { terminalId, cols, rows })
    } catch (err) {
      set({ error: String(err) })
    }
  },

  closeTerminal: async (terminalId: string) => {
    try {
      await invoke('remote_close_terminal', { terminalId })
      set(state => {
        const newTerminals = { ...state.terminals }
        delete newTerminals[terminalId]
        return { terminals: newTerminals }
      })
    } catch (err) {
      set({ error: String(err) })
    }
  },

  createTunnel: async (connectionId: string, config) => {
    try {
      const tunnelId = await invoke<string>('remote_create_tunnel', {
        connectionId,
        config,
      })
      return tunnelId
    } catch (err) {
      set({ error: String(err) })
      throw err
    }
  },

  listWsl: async () => {
    try {
      const distributions = await invoke<WslDistribution[]>('remote_list_wsl')
      set({ wslDistributions: distributions })
    } catch (err) {
      set({ error: String(err) })
    }
  },

  connectWsl: async (distribution: string) => {
    set({ loading: true, error: null })
    try {
      const connectionId = await invoke<string>('remote_connect_wsl', { distribution })
      await get().loadConnections()
      set({ loading: false })
      return connectionId
    } catch (err) {
      set({ error: String(err), loading: false })
      throw err
    }
  },

  parseDevcontainer: async (path: string) => {
    try {
      const config = await invoke<DevContainerConfig>('remote_parse_devcontainer', { path })
      return config
    } catch (err) {
      set({ error: String(err) })
      throw err
    }
  },

  startDevcontainer: async (config: DevContainerConfig, workspacePath: string) => {
    set({ loading: true, error: null })
    try {
      const connectionId = await invoke<string>('remote_start_devcontainer', {
        config,
        workspacePath,
      })
      await get().loadConnections()
      set({ loading: false })
      return connectionId
    } catch (err) {
      set({ error: String(err), loading: false })
      throw err
    }
  },

  getWorkspaceFolders: async (connectionId: string) => {
    try {
      const folders = await invoke<WorkspaceFolder[]>('remote_get_workspace_folders', {
        connectionId,
      })
      return folders
    } catch (err) {
      set({ error: String(err) })
      throw err
    }
  },
}))

// Listen for remote events
let unlistenRemote: UnlistenFn | null = null

export const setupRemoteListeners = async () => {
  if (unlistenRemote) {
    await unlistenRemote()
  }
  
  // Listen for remote terminal output
  unlistenRemote = await listen('remote-terminal-output-*', (event) => {
    // Handle terminal output
  })
  
  // Listen for remote terminal exit
  await listen('remote-terminal-exit-*', (event) => {
    // Handle terminal exit
  })
}

export const cleanupRemoteListeners = async () => {
  if (unlistenRemote) {
    await unlistenRemote()
    unlistenRemote = null
  }
}