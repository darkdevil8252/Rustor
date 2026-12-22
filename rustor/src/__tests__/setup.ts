import '@testing-library/jest-dom'
import { vi } from 'vitest'

// Mock Tauri API
vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
}))

vi.mock('@tauri-apps/plugin-dialog', () => ({
  open: vi.fn(),
  save: vi.fn(),
  message: vi.fn(),
  ask: vi.fn(),
  confirm: vi.fn(),
}))

vi.mock('@tauri-apps/plugin-fs', () => ({
  readTextFile: vi.fn(),
  writeTextFile: vi.fn(),
  createDir: vi.fn(),
  removeFile: vi.fn(),
  removeDir: vi.fn(),
  rename: vi.fn(),
  copyFile: vi.fn(),
  exists: vi.fn(),
  BaseDirectory: {
    AppData: 'appData',
    AppLocalData: 'appLocalData',
    AppConfig: 'appConfig',
    AppCache: 'appCache',
    AppLog: 'appLog',
    Audio: 'audio',
    Desktop: 'desktop',
    Document: 'document',
    Download: 'download',
    Executable: 'executable',
    Font: 'font',
    Home: 'home',
    Picture: 'picture',
    Public: 'public',
    Runtime: 'runtime',
    Template: 'template',
    Video: 'video',
    Resource: 'resource',
    Temp: 'temp',
  },
}))

vi.mock('@tauri-apps/plugin-shell', () => ({
  Command: vi.fn().mockImplementation(() => ({
    execute: vi.fn().mockResolvedValue({ stdout: '', stderr: '', code: 0 }),
    spawn: vi.fn().mockResolvedValue({ pid: 123 }),
  })),
  open: vi.fn(),
}))

// Mock window.confirm
global.confirm = vi.fn(() => true)

// Mock ResizeObserver
global.ResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}))

// Mock matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
})

// Suppress console.error in tests (optional)
const originalError = console.error
beforeAll(() => {
  console.error = (...args) => {
    if (
      typeof args[0] === 'string' &&
      args[0].includes('Warning: ReactDOM.render is no longer supported')
    ) {
      return
    }
    originalError.call(console, ...args)
  }
})

afterAll(() => {
  console.error = originalError
})