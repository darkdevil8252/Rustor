import { act, renderHook } from '@testing-library/react'
import { useWorkspaceStore } from '../store/workspace'
import { invoke } from '@tauri-apps/api/core'
import { configureLanguageDetection } from '../utils/language'

const mockInvoke = invoke as vi.Mock

describe('Workspace Store', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Reset store state
    useWorkspaceStore.setState({
      rootPath: null,
      fileTree: [],
      openFiles: [],
      activeFilePath: null,
      isLoading: false,
      error: null,
    })

    afterEach(() => {
      configureLanguageDetection([])
    })
  })

  describe('openFolder', () => {
    it('should set loading state and call invoke', async () => {
      const mockTree = [
        { path: '/test/src', name: 'src', isDirectory: true, children: [] },
        { path: '/test/README.md', name: 'README.md', isDirectory: false },
      ]
      mockInvoke.mockResolvedValue(mockTree)

      const { result } = renderHook(() => useWorkspaceStore())

      await act(async () => {
        await result.current.openFolder('/test')
      })

      expect(result.current.isLoading).toBe(false)
      expect(result.current.rootPath).toBe('/test')
      expect(result.current.fileTree).toEqual(mockTree)
      expect(mockInvoke).toHaveBeenCalledWith('get_file_tree', { rootPath: '/test' })
    })

    it('should handle error when opening folder fails', async () => {
      mockInvoke.mockRejectedValue(new Error('Permission denied'))

      const { result } = renderHook(() => useWorkspaceStore())

      await act(async () => {
        await result.current.openFolder('/restricted')
      })

      expect(result.current.isLoading).toBe(false)
      expect(result.current.error).toBe('Error: Permission denied')
      expect(result.current.fileTree).toEqual([])
    })
  })

  describe('refreshFileTree', () => {
    it('should refresh file tree when rootPath is set', async () => {
      const mockTree = [
        { path: '/test/src', name: 'src', isDirectory: true, children: [] },
      ]
      mockInvoke.mockResolvedValue(mockTree)

      const { result } = renderHook(() => useWorkspaceStore())

      // Set rootPath first
      act(() => {
        useWorkspaceStore.setState({ rootPath: '/test' })
      })

      await act(async () => {
        await result.current.refreshFileTree()
      })

      expect(result.current.fileTree).toEqual(mockTree)
      expect(mockInvoke).toHaveBeenCalledWith('get_file_tree', { rootPath: '/test' })
    })

    it('should not refresh when rootPath is not set', async () => {
      const { result } = renderHook(() => useWorkspaceStore())

      await act(async () => {
        await result.current.refreshFileTree()
      })

      expect(mockInvoke).not.toHaveBeenCalled()
    })
  })

  describe('readFile', () => {
    it('should call invoke with correct path', async () => {
      mockInvoke.mockResolvedValue('file content')

      const { result } = renderHook(() => useWorkspaceStore())

      const content = await act(async () => {
        return await result.current.readFile('/test/file.txt')
      })

      expect(content).toBe('file content')
      expect(mockInvoke).toHaveBeenCalledWith('read_file', { path: '/test/file.txt' })
    })
  })

  describe('writeFile', () => {
    it('should call invoke with path and content', async () => {
      mockInvoke.mockResolvedValue(undefined)

      const { result } = renderHook(() => useWorkspaceStore())

      await act(async () => {
        await result.current.writeFile('/test/file.txt', 'new content')
      })

      expect(mockInvoke).toHaveBeenCalledWith('write_file', { path: '/test/file.txt', content: 'new content' })
    })
  })

  describe('createFile', () => {
    it('should call invoke with path', async () => {
      mockInvoke.mockResolvedValue(undefined)

      const { result } = renderHook(() => useWorkspaceStore())

      await act(async () => {
        await result.current.createFile('/test/new_file.txt')
      })

      expect(mockInvoke).toHaveBeenCalledWith('create_file', { path: '/test/new_file.txt' })
    })
  })

  describe('createDirectory', () => {
    it('should call invoke with the directory path', async () => {
      mockInvoke.mockResolvedValue(undefined)

      const { result } = renderHook(() => useWorkspaceStore())

      await act(async () => {
        await result.current.createDirectory('/test/new-folder')
      })

      expect(mockInvoke).toHaveBeenCalledWith('create_directory', { path: '/test/new-folder' })
    })
  })

  describe('deleteFile', () => {
    it('should call invoke with path', async () => {
      mockInvoke.mockResolvedValue(undefined)

      const { result } = renderHook(() => useWorkspaceStore())

      await act(async () => {
        await result.current.deleteFile('/test/file_to_delete.txt')
      })

      expect(mockInvoke).toHaveBeenCalledWith('delete_file', { path: '/test/file_to_delete.txt' })
    })
  })

  describe('renameFile', () => {
    it('should call invoke with old and new paths', async () => {
      mockInvoke.mockResolvedValue(undefined)

      const { result } = renderHook(() => useWorkspaceStore())

      await act(async () => {
        await result.current.renameFile('/test/old.txt', '/test/new.txt')
      })

      expect(mockInvoke).toHaveBeenCalledWith('rename_file', { oldPath: '/test/old.txt', newPath: '/test/new.txt' })
    })
  })

  describe('openFile', () => {
    it('should open a new file and set as active', async () => {
      mockInvoke.mockResolvedValue('file content')

      const { result } = renderHook(() => useWorkspaceStore())

      await act(async () => {
        await result.current.openFile('/test/file.txt')
      })

      expect(result.current.openFiles).toHaveLength(1)
      expect(result.current.openFiles[0]).toMatchObject({
        path: '/test/file.txt',
        name: 'file.txt',
        content: 'file content',
        isDirty: false,
      })
      expect(result.current.activeFilePath).toBe('/test/file.txt')
    })

    it('should not duplicate already open file', async () => {
      mockInvoke.mockResolvedValue('file content')

      const { result } = renderHook(() => useWorkspaceStore())

      // Open file twice
      await act(async () => {
        await result.current.openFile('/test/file.txt')
      })
      await act(async () => {
        await result.current.openFile('/test/file.txt')
      })

      expect(result.current.openFiles).toHaveLength(1)
      expect(result.current.activeFilePath).toBe('/test/file.txt')
    })

    it('should set error when file read fails', async () => {
      mockInvoke.mockRejectedValue(new Error('File not found'))

      const { result } = renderHook(() => useWorkspaceStore())

      await act(async () => {
        await result.current.openFile('/test/nonexistent.txt')
      })

      expect(result.current.error).toBe('Error: File not found')
      expect(result.current.openFiles).toHaveLength(0)
    })
  })

  describe('closeFile', () => {
    it('should close an open file', async () => {
      mockInvoke.mockResolvedValue('file content')

      const { result } = renderHook(() => useWorkspaceStore())

      // Open file first
      await act(async () => {
        await result.current.openFile('/test/file.txt')
      })

      // Close file
      act(() => {
        result.current.closeFile('/test/file.txt')
      })

      expect(result.current.openFiles).toHaveLength(0)
      expect(result.current.activeFilePath).toBeNull()
    })

    it('should switch to another file when closing active file', async () => {
      mockInvoke.mockResolvedValue('file content')

      const { result } = renderHook(() => useWorkspaceStore())

      // Open two files
      await act(async () => {
        await result.current.openFile('/test/file1.txt')
      })
      await act(async () => {
        await result.current.openFile('/test/file2.txt')
      })

      // Close active file (file2)
      act(() => {
        result.current.closeFile('/test/file2.txt')
      })

      expect(result.current.openFiles).toHaveLength(1)
      expect(result.current.openFiles[0].path).toBe('/test/file1.txt')
      expect(result.current.activeFilePath).toBe('/test/file1.txt')
    })
  })

  describe('setActiveFile', () => {
    it('should set active file path', () => {
      const { result } = renderHook(() => useWorkspaceStore())

      act(() => {
        result.current.setActiveFile('/test/file.txt')
      })

      expect(result.current.activeFilePath).toBe('/test/file.txt')
    })
  })

  describe('updateFileContent', () => {
    it('should update file content and mark as dirty', () => {
      const { result } = renderHook(() => useWorkspaceStore())

      // Set up open file
      act(() => {
        useWorkspaceStore.setState({
          openFiles: [
            { path: '/test/file.txt', name: 'file.txt', languageId: 'plaintext', content: 'original', isDirty: false },
          ],
          activeFilePath: '/test/file.txt',
        })
      })

      act(() => {
        result.current.updateFileContent('/test/file.txt', 'updated content')
      })

      expect(result.current.openFiles[0].content).toBe('updated content')
      expect(result.current.openFiles[0].isDirty).toBe(true)
    })
  })

  describe('setFileCursorPosition', () => {
    it('should store cursor position without marking the file dirty', () => {
      const { result } = renderHook(() => useWorkspaceStore())

      act(() => {
        useWorkspaceStore.setState({
          openFiles: [
            { path: '/test/file.txt', name: 'file.txt', languageId: 'plaintext', content: 'content', isDirty: false },
          ],
        })
      })

      act(() => {
        result.current.setFileCursorPosition('/test/file.txt', { line: 10, column: 5 })
      })

      expect(result.current.openFiles[0].cursorPosition).toEqual({ line: 10, column: 5 })
      expect(result.current.openFiles[0].isDirty).toBe(false)
    })
  })

  describe('markFileDirty', () => {
    it('should mark file as dirty or clean', () => {
      const { result } = renderHook(() => useWorkspaceStore())

      act(() => {
        useWorkspaceStore.setState({
          openFiles: [
            { path: '/test/file.txt', name: 'file.txt', languageId: 'plaintext', content: 'content', isDirty: false },
          ],
        })
      })

      act(() => {
        result.current.markFileDirty('/test/file.txt', true)
      })

      expect(result.current.openFiles[0].isDirty).toBe(true)

      act(() => {
        result.current.markFileDirty('/test/file.txt', false)
      })

      expect(result.current.openFiles[0].isDirty).toBe(false)
    })
  })

  describe('saveFile', () => {
    it('should save dirty file and mark as clean', async () => {
      mockInvoke.mockResolvedValue(undefined)

      const { result } = renderHook(() => useWorkspaceStore())

      act(() => {
        useWorkspaceStore.setState({
          openFiles: [
            { path: '/test/file.txt', name: 'file.txt', languageId: 'plaintext', content: 'new content', isDirty: true },
          ],
        })
      })

      await act(async () => {
        await result.current.saveFile('/test/file.txt')
      })

      expect(mockInvoke).toHaveBeenCalledWith('write_file', { path: '/test/file.txt', content: 'new content' })
      expect(result.current.openFiles[0].isDirty).toBe(false)
    })

    it('should not save non-dirty file', async () => {
      const { result } = renderHook(() => useWorkspaceStore())

      act(() => {
        useWorkspaceStore.setState({
          openFiles: [
            { path: '/test/file.txt', name: 'file.txt', languageId: 'plaintext', content: 'content', isDirty: false },
          ],
        })
      })

      await act(async () => {
        await result.current.saveFile('/test/file.txt')
      })

      expect(mockInvoke).not.toHaveBeenCalled()
    })

    it('should set error and rethrow on save failure', async () => {
      mockInvoke.mockRejectedValue(new Error('Write failed'))

      const { result } = renderHook(() => useWorkspaceStore())

      act(() => {
        useWorkspaceStore.setState({
          openFiles: [
            { path: '/test/file.txt', name: 'file.txt', languageId: 'plaintext', content: 'content', isDirty: true },
          ],
        })
      })

      let caught: unknown = null
      try {
        await act(async () => {
          await result.current.saveFile('/test/file.txt')
        })
      } catch (e) {
        caught = e
      }

      // saveFile rethrows the underlying error
      expect(caught).toBeInstanceOf(Error)
      expect((caught as Error).message).toBe('Write failed')

      // The store records the error and keeps the file dirty. Assert against the
      // store directly: React does not flush re-renders after act() rejects, so
      // result.current can be stale, but the store state is always current.
      const state = useWorkspaceStore.getState()
      expect(state.error).toBe('Error: Write failed')
      expect(state.openFiles[0].isDirty).toBe(true)
    })
  })

  describe('saveAllFiles', () => {
    it('should save all dirty files', async () => {
      mockInvoke.mockResolvedValue(undefined)

      const { result } = renderHook(() => useWorkspaceStore())

      act(() => {
        useWorkspaceStore.setState({
          openFiles: [
            { path: '/test/file1.txt', name: 'file1.txt', languageId: 'plaintext', content: 'content1', isDirty: true },
            { path: '/test/file2.txt', name: 'file2.txt', languageId: 'plaintext', content: 'content2', isDirty: true },
            { path: '/test/file3.txt', name: 'file3.txt', languageId: 'plaintext', content: 'content3', isDirty: false },
          ],
        })
      })

      await act(async () => {
        await result.current.saveAllFiles()
      })

      expect(mockInvoke).toHaveBeenCalledTimes(2)
      expect(result.current.openFiles[0].isDirty).toBe(false)
      expect(result.current.openFiles[1].isDirty).toBe(false)
      expect(result.current.openFiles[2].isDirty).toBe(false)
    })

    it('should continue saving other files if one fails', async () => {
      mockInvoke
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('Write failed'))
        .mockResolvedValueOnce(undefined)

      const { result } = renderHook(() => useWorkspaceStore())

      act(() => {
        useWorkspaceStore.setState({
          openFiles: [
            { path: '/test/file1.txt', name: 'file1.txt', languageId: 'plaintext', content: 'content1', isDirty: true },
            { path: '/test/file2.txt', name: 'file2.txt', languageId: 'plaintext', content: 'content2', isDirty: true },
            { path: '/test/file3.txt', name: 'file3.txt', languageId: 'plaintext', content: 'content3', isDirty: true },
          ],
        })
      })

      await act(async () => {
        await result.current.saveAllFiles()
      })

      expect(mockInvoke).toHaveBeenCalledTimes(3)
      expect(result.current.error).toBe('Error: Write failed')
    })
  })

  describe('setFileTreeExpanded', () => {
    it('should expand/collapse a node in the file tree', () => {
      const { result } = renderHook(() => useWorkspaceStore())

      act(() => {
        useWorkspaceStore.setState({
          fileTree: [
            {
              path: '/test/src',
              name: 'src',
              isDirectory: true,
              children: [
                { path: '/test/src/main.rs', name: 'main.rs', isDirectory: false },
              ],
              expanded: false,
            },
          ],
        })
      })

      act(() => {
        result.current.setFileTreeExpanded('/test/src', true)
      })

      expect(result.current.fileTree[0].expanded).toBe(true)

      act(() => {
        result.current.setFileTreeExpanded('/test/src', false)
      })

      expect(result.current.fileTree[0].expanded).toBe(false)
    })

    it('should handle nested paths', () => {
      const { result } = renderHook(() => useWorkspaceStore())

      act(() => {
        useWorkspaceStore.setState({
          fileTree: [
            {
              path: '/test',
              name: 'test',
              isDirectory: true,
              children: [
                {
                  path: '/test/src',
                  name: 'src',
                  isDirectory: true,
                  children: [
                    { path: '/test/src/main.rs', name: 'main.rs', isDirectory: false },
                  ],
                  expanded: false,
                },
              ],
              expanded: false,
            },
          ],
        })
      })

      act(() => {
        result.current.setFileTreeExpanded('/test/src', true)
      })

      expect(result.current.fileTree[0].children?.[0].expanded).toBe(true)
      expect(result.current.fileTree[0].expanded).toBe(false)
    })
  })

  describe('getLanguageId', () => {
    it('detects Monaco languages from extensions and exact filenames', async () => {
      mockInvoke.mockResolvedValue('file content')
      configureLanguageDetection([
        { id: 'javascript', extensions: ['.js', '.mjs', '.cjs'] },
        { id: 'typescript', extensions: ['.ts', '.tsx', '.mts', '.cts'] },
        { id: 'dockerfile', filenames: ['Dockerfile'] },
      ])

      const { result } = renderHook(() => useWorkspaceStore())

      await act(async () => {
        await result.current.openFile('/test/module.mjs')
        await result.current.openFile('/test/component.tsx')
        await result.current.openFile('/test/Dockerfile')
      })

      expect(result.current.openFiles.map(file => file.languageId)).toEqual([
        'javascript',
        'typescript',
        'dockerfile',
      ])
    })
  })
})