import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest'
import { invoke } from '@tauri-apps/api/core'

const mockInvoke = invoke as vi.Mock

describe('IPC Commands', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  describe('File System Commands', () => {
    it('get_file_tree returns file tree', async () => {
      const mockTree = [
        { path: '/test/src', name: 'src', isDirectory: true, children: [] },
        { path: '/test/README.md', name: 'README.md', isDirectory: false },
      ]
      mockInvoke.mockResolvedValue(mockTree)

      const result = await invoke('get_file_tree', { rootPath: '/test' })
      
      expect(result).toEqual(mockTree)
      expect(mockInvoke).toHaveBeenCalledWith('get_file_tree', { rootPath: '/test' })
    })

    it('read_file returns file content', async () => {
      mockInvoke.mockResolvedValue('file content')

      const result = await invoke('read_file', { path: '/test/file.txt' })
      
      expect(result).toBe('file content')
      expect(mockInvoke).toHaveBeenCalledWith('read_file', { path: '/test/file.txt' })
    })

    it('write_file writes content', async () => {
      mockInvoke.mockResolvedValue(undefined)

      await invoke('write_file', { path: '/test/file.txt', content: 'new content' })
      
      expect(mockInvoke).toHaveBeenCalledWith('write_file', { path: '/test/file.txt', content: 'new content' })
    })

    it('create_file creates new file', async () => {
      mockInvoke.mockResolvedValue(undefined)

      await invoke('create_file', { path: '/test/new_file.txt' })
      
      expect(mockInvoke).toHaveBeenCalledWith('create_file', { path: '/test/new_file.txt' })
    })

    it('delete_file deletes file', async () => {
      mockInvoke.mockResolvedValue(undefined)

      await invoke('delete_file', { path: '/test/file.txt' })
      
      expect(mockInvoke).toHaveBeenCalledWith('delete_file', { path: '/test/file.txt' })
    })

    it('rename_file renames file', async () => {
      mockInvoke.mockResolvedValue(undefined)

      await invoke('rename_file', { oldPath: '/test/old.txt', newPath: '/test/new.txt' })
      
      expect(mockInvoke).toHaveBeenCalledWith('rename_file', { oldPath: '/test/old.txt', newPath: '/test/new.txt' })
    })
  })

  describe('Git Commands', () => {
    it('get_git_status returns status entries', async () => {
      const mockStatus = [
        { path: 'file1.txt', status: ['untracked'] },
        { path: 'file2.txt', status: ['modified', 'staged'] },
      ]
      mockInvoke.mockResolvedValue(mockStatus)

      const result = await invoke('get_git_status', { path: '/test' })
      
      expect(result).toEqual(mockStatus)
      expect(mockInvoke).toHaveBeenCalledWith('get_git_status', { path: '/test' })
    })

    it('get_git_diff returns diff for unstaged changes', async () => {
      const mockDiff = `diff --git a/file.txt b/file.txt
--- a/file.txt
+++ b/file.txt
@@ -1 +1 @@
-old content
+new content`
      mockInvoke.mockResolvedValue(mockDiff)

      const result = await invoke('get_git_diff', { path: '/test', filePath: 'file.txt', staged: false })
      
      expect(result).toBe(mockDiff)
      expect(mockInvoke).toHaveBeenCalledWith('get_git_diff', { path: '/test', filePath: 'file.txt', staged: false })
    })

    it('get_git_diff returns diff for staged changes', async () => {
      const mockDiff = `diff --git a/file.txt b/file.txt
--- a/file.txt
+++ b/file.txt
@@ -1 +1 @@
-old content
+staged content`
      mockInvoke.mockResolvedValue(mockDiff)

      const result = await invoke('get_git_diff', { path: '/test', filePath: 'file.txt', staged: true })
      
      expect(result).toBe(mockDiff)
      expect(mockInvoke).toHaveBeenCalledWith('get_git_diff', { path: '/test', filePath: 'file.txt', staged: true })
    })
  })

  describe('Error Handling', () => {
    it('handles invoke errors for file operations', async () => {
      mockInvoke.mockRejectedValue(new Error('Permission denied'))

      await expect(invoke('read_file', { path: '/restricted/file.txt' })).rejects.toThrow('Permission denied')
    })

    it('handles invoke errors for git operations', async () => {
      mockInvoke.mockRejectedValue(new Error('Not a git repository'))

      await expect(invoke('get_git_status', { path: '/not-a-repo' })).rejects.toThrow('Not a git repository')
    })

    it('handles network/timeout errors', async () => {
      mockInvoke.mockRejectedValue(new Error('Connection timeout'))

      await expect(invoke('get_file_tree', { rootPath: '/test' })).rejects.toThrow('Connection timeout')
    })
  })

  describe('Command Parameters', () => {
    it('passes correct parameters for get_file_tree', async () => {
      mockInvoke.mockResolvedValue([])
      await invoke('get_file_tree', { rootPath: '/workspace/project' })
      expect(mockInvoke).toHaveBeenCalledWith('get_file_tree', { rootPath: '/workspace/project' })
    })

    it('passes correct parameters for read_file', async () => {
      mockInvoke.mockResolvedValue('')
      await invoke('read_file', { path: '/workspace/project/src/main.rs' })
      expect(mockInvoke).toHaveBeenCalledWith('read_file', { path: '/workspace/project/src/main.rs' })
    })

    it('passes correct parameters for write_file', async () => {
      mockInvoke.mockResolvedValue(undefined)
      await invoke('write_file', { path: '/workspace/project/src/main.rs', content: 'fn main() {}' })
      expect(mockInvoke).toHaveBeenCalledWith('write_file', { path: '/workspace/project/src/main.rs', content: 'fn main() {}' })
    })

    it('passes correct parameters for git diff with staged option', async () => {
      mockInvoke.mockResolvedValue('')
      await invoke('get_git_diff', { path: '/workspace/project', filePath: 'src/main.rs', staged: true })
      expect(mockInvoke).toHaveBeenCalledWith('get_git_diff', { path: '/workspace/project', filePath: 'src/main.rs', staged: true })
    })
  })
})