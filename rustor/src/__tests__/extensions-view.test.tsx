import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import ExtensionsView from '../components/ExtensionsView'
import { useWorkspaceStore } from '../store/workspace'

vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn().mockResolvedValue(vi.fn()),
}))

const mockInvoke = vi.mocked(invoke)
const marketplaceExtension = {
  id: 'sample.publisher',
  name: 'sample',
  displayName: 'Sample Extension',
  version: '1.2.3',
  description: 'A sample extension',
  publisher: 'publisher',
  publisherDisplayName: 'Publisher',
  categories: ['Programming Languages'],
  tags: [],
  installCount: 1200,
  rating: 4.5,
  ratingCount: 12,
  lastUpdated: '2026-01-01T00:00:00Z',
  isInstalled: false,
  isEnabled: false,
  hasUpdate: false,
}

describe('ExtensionsView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(window.confirm).mockReturnValue(true)
    useWorkspaceStore.setState({ rootPath: null })
    mockInvoke.mockImplementation(async command => {
      if (command === 'extension_get_all') return []
      if (command === 'extension_get_workspace_recommendations') {
        return { recommendations: [], unwantedRecommendations: [] }
      }
      if (command === 'extension_get_popular' || command === 'extension_search_marketplace') {
        return {
          extensions: [marketplaceExtension],
          totalCount: 1,
          page: 1,
          pageSize: 24,
        }
      }
      if (command === 'extension_install') return {}
      return {}
    })
  })

  it('searches Open VSX and renders marketplace extensions', async () => {
    render(<ExtensionsView />)

    expect(await screen.findByText('Sample Extension')).toBeInTheDocument()
    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith('extension_get_popular', {
        page: 1,
        pageSize: 24,
      })
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'Search extensions' }), {
      target: { value: 'sample.publisher' },
    })

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith('extension_search_marketplace', {
        query: 'sample.publisher',
        page: 1,
        pageSize: 24,
        category: null,
      })
    })
  })

  it('asks before installing and invokes the package installer', async () => {
    render(<ExtensionsView />)
    fireEvent.click(await screen.findByRole('button', { name: 'Install Sample Extension' }))

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith('extension_install', {
        extensionId: 'sample.publisher',
        version: '1.2.3',
        source: { type: 'marketplace' },
      })
    })
    expect(window.confirm).toHaveBeenCalled()
  })

  it('lets the user retry a failed marketplace load', async () => {
    let popularRequests = 0
    mockInvoke.mockImplementation(async command => {
      if (command === 'extension_get_all') return []
      if (command === 'extension_get_workspace_recommendations') {
        return { recommendations: [], unwantedRecommendations: [] }
      }
      if (command === 'extension_get_popular') {
        popularRequests += 1
        if (popularRequests === 1) throw new Error('Marketplace unavailable')
        return {
          extensions: [marketplaceExtension],
          totalCount: 1,
          page: 1,
          pageSize: 24,
        }
      }
      return {}
    })

    render(<ExtensionsView />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Marketplace unavailable')
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('Sample Extension')).toBeInTheDocument()
    expect(popularRequests).toBe(2)
  })

  it('falls back to marketplace search when popular listings are unavailable', async () => {
    mockInvoke.mockImplementation(async (command, args) => {
      if (command === 'extension_get_all') return []
      if (command === 'extension_get_workspace_recommendations') {
        return { recommendations: [], unwantedRecommendations: [] }
      }
      if (command === 'extension_get_popular') {
        throw new Error('Command extension_get_popular not found')
      }
      if (command === 'extension_search_marketplace') {
        expect(args).toEqual({
          query: '',
          page: 1,
          pageSize: 24,
          category: null,
        })
        return {
          extensions: [marketplaceExtension],
          totalCount: 1,
          page: 1,
          pageSize: 24,
        }
      }
      return {}
    })

    render(<ExtensionsView />)

    expect(await screen.findByText('Sample Extension')).toBeInTheDocument()
    expect(mockInvoke).toHaveBeenCalledWith('extension_get_popular', {
      page: 1,
      pageSize: 24,
    })
    expect(mockInvoke).toHaveBeenCalledWith('extension_search_marketplace', {
      query: '',
      page: 1,
      pageSize: 24,
      category: null,
    })
  })

  it('shows workspace recommendations and requires an explicit marketplace search', async () => {
    useWorkspaceStore.setState({ rootPath: 'C:\\workspace' })
    mockInvoke.mockImplementation(async command => {
      if (command === 'extension_get_all') return []
      if (command === 'extension_get_workspace_recommendations') {
        return {
          recommendations: ['sample.publisher'],
          unwantedRecommendations: ['other.publisher'],
        }
      }
      if (command === 'extension_search_marketplace') {
        return {
          extensions: [marketplaceExtension],
          totalCount: 1,
          page: 1,
          pageSize: 24,
        }
      }
      if (command === 'extension_get_popular') {
        return { extensions: [], totalCount: 0, page: 1, pageSize: 24 }
      }
      return {}
    })

    render(<ExtensionsView />)
    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith(
        'extension_get_workspace_recommendations',
        { workspacePath: 'C:\\workspace' }
      )
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Recommended' }))
    expect(await screen.findByText('sample.publisher')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Not recommended by this workspace'))
    expect(screen.getByText('other.publisher')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Find' }))
    expect(await screen.findByText('Sample Extension')).toBeInTheDocument()
  })
})
