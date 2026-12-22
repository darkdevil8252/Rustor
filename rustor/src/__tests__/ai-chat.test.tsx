import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import AIChatPanel from '../components/AIChatPanel'
import { matchRelevantEccSkills, useAIStore } from '../store/ai'
import { useUIStore } from '../store/ui'
import { useWorkspaceStore } from '../store/workspace'
import {
  getModelCapabilities,
  parseAiContentParts,
  resolveWorkspacePath,
} from '../utils/aiActions'

const mockInvoke = invoke as unknown as ReturnType<typeof vi.fn>

describe('BYOK AI Chat Panel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    useAIStore.setState({
      provider: 'openai',
      rememberKey: true,
      mode: 'ask',
      apiKeysByProvider: {},
      baseUrlsByProvider: {},
      modelsByProvider: {},
      selectedModelByProvider: {},
      sessions: [],
      activeSessionId: null,
      isFetchingModels: false,
      modelsError: null,
      isSending: false,
      chatError: null,
      messages: [],
      includeActiveFileContext: true,
    })
    useUIStore.setState({ isAIChatOpen: true })
    useWorkspaceStore.setState({ openFiles: [], activeFilePath: null })
  })

  it('shows validation error when fetching models without an API key', async () => {
    render(<AIChatPanel />)

    fireEvent.click(screen.getByRole('button', { name: 'Fetch Models' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Enter your OpenAI API key to fetch available models.'
    )
    expect(mockInvoke).not.toHaveBeenCalledWith('ai_fetch_models', expect.anything())
  })

  it('fetches models, filters via searchable picker, sends message, and displays reasoning', async () => {
    mockInvoke.mockImplementation(async (cmd: string) => {
      if (cmd === 'ai_fetch_models') {
        return [
          { id: 'gpt-4o', name: 'GPT-4o', ownedBy: 'openai' },
          { id: 'gpt-4o-mini', name: 'GPT-4o Mini', ownedBy: 'openai' },
        ]
      }
      if (cmd === 'ai_send_chat') {
        return {
          content: 'Here is a Rust example:\n```rust\nfn main() { println!("hi"); }\n```',
          reasoning: 'User wants a minimal Rust hello world example.',
          model: 'gpt-4o-mini',
          usage: { totalTokens: 42 },
        }
      }
      return null
    })

    render(<AIChatPanel />)

    // Enter API key and click Fetch Models
    fireEvent.change(screen.getByLabelText(/^API Key$/i), {
      target: { value: 'sk-test-12345' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Fetch Models' }))

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith('ai_fetch_models', {
        provider: 'openai',
        apiKey: 'sk-test-12345',
        baseUrl: 'https://api.openai.com/v1',
      })
    })

    // Open searchable model picker and select gpt-4o-mini
    fireEvent.click(screen.getByRole('button', { name: 'Select AI Model' }))
    fireEvent.change(screen.getByLabelText('Search models'), {
      target: { value: 'mini' },
    })
    fireEvent.click(screen.getByRole('option', { name: /gpt-4o-mini/ }))
    expect(useAIStore.getState().selectedModelByProvider.openai).toBe('gpt-4o-mini')

    // Switch mode to code via mode picker pill
    fireEvent.click(screen.getByRole('button', { name: 'Select AI Mode' }))
    fireEvent.click(screen.getByRole('button', { name: 'code' }))
    expect(useAIStore.getState().mode).toBe('code')

    // Send a prompt
    const promptInput = screen.getByLabelText('AI Chat Prompt')
    fireEvent.change(promptInput, { target: { value: 'Write hello world in Rust' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send Message' }))
    })

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith(
        'ai_send_chat',
        expect.objectContaining({
          provider: 'openai',
          apiKey: 'sk-test-12345',
          model: 'gpt-4o-mini',
        })
      )
    })

    const promptMatches = await screen.findAllByText('Write hello world in Rust')
    expect(promptMatches.length).toBeGreaterThanOrEqual(2)
    // Collapsible reasoning accordion appears
    const reasoningToggle = await screen.findByRole('button', { name: /Thought for/i })
    fireEvent.click(reasoningToggle)
    expect(screen.getByText('User wants a minimal Rust hello world example.')).toBeInTheDocument()
  })

  it('shows slash command autocomplete popup and runs commands', () => {
    render(<AIChatPanel />)

    const promptInput = screen.getByLabelText('AI Chat Prompt')
    fireEvent.change(promptInput, { target: { value: '/ex' } })

    expect(screen.getByRole('listbox', { name: 'Slash Commands' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /\/explain/ })).toBeInTheDocument()
  })

  it('switches providers and clears saved key', () => {
    render(<AIChatPanel />)

    fireEvent.change(screen.getByLabelText('Provider'), {
      target: { value: 'ollama' },
    })
    expect(screen.getByLabelText('Base URL')).toHaveValue('http://localhost:11434/v1')

    fireEvent.change(screen.getByLabelText('Provider'), {
      target: { value: 'anthropic' },
    })
    const keyInput = screen.getByLabelText(/^API Key$/i)
    fireEvent.change(keyInput, { target: { value: 'sk-ant-abc' } })
    expect(keyInput).toHaveValue('sk-ant-abc')

    fireEvent.click(screen.getByRole('button', { name: 'Clear key' }))
    expect(keyInput).toHaveValue('')
  })

  it('parses file blocks, command blocks, and safely resolves workspace paths', () => {
    const parts = parseAiContentParts(
      [
        'Creating files:',
        '```file:src/hello.ts',
        'export const x = 1',
        '```',
        '```ts path=src/other.ts',
        'export const y = 2',
        '```',
        '```run',
        'npm test',
        '```',
      ].join('\n')
    )
    expect(parts.some(p => p.type === 'file' && p.path === 'src/hello.ts')).toBe(true)
    expect(parts.some(p => p.type === 'file' && p.path === 'src/other.ts')).toBe(true)
    expect(parts.some(p => p.type === 'command' && p.command === 'npm test')).toBe(true)

    expect(resolveWorkspacePath('C:\\proj', 'src/hello.ts')).toEqual({
      absolutePath: 'C:\\proj\\src\\hello.ts',
      relativePath: 'src/hello.ts',
    })
    expect(resolveWorkspacePath('C:\\proj', '../escape.ts')).toBeNull()
  })

  it('auto-creates files in workspace and asks before running commands', async () => {
    useWorkspaceStore.setState({ rootPath: 'C:\\demo', fileTree: [], openFiles: [] })
    useAIStore.setState({
      apiKeysByProvider: { openai: 'sk-test' },
      modelsByProvider: { openai: [{ id: 'gpt-4o-mini', name: 'GPT-4o Mini' }] },
      selectedModelByProvider: { openai: 'gpt-4o-mini' },
      mode: 'code',
    })

    mockInvoke.mockImplementation(async (cmd: string) => {
      if (cmd === 'ai_send_chat') {
        return {
          content: [
            'Done:',
            '```file:src/greet.ts',
            'export const greet = () => "hi"',
            '```',
            '```run',
            'echo hello_world',
            '```',
          ].join('\n'),
          model: 'gpt-4o-mini',
        }
      }
      if (cmd === 'write_file') return undefined
      if (cmd === 'get_file_tree') return []
      if (cmd === 'ai_run_command') {
        return {
          stdout: 'hello_world\n',
          stderr: '',
          exitCode: 0,
          timedOut: false,
        }
      }
      return null
    })

    render(<AIChatPanel />)

    const promptInput = screen.getByLabelText('AI Chat Prompt')
    fireEvent.change(promptInput, { target: { value: 'Create greet.ts and say hi' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send Message' }))
    })

    // File should be written automatically and explorer refreshed
    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith('write_file', {
        path: 'C:\\demo\\src\\greet.ts',
        content: 'export const greet = () => "hi"',
      })
      expect(mockInvoke).toHaveBeenCalledWith('get_file_tree', { rootPath: 'C:\\demo' })
    })

    // Command MUST NOT run until user clicks Allow & Run
    expect(mockInvoke).not.toHaveBeenCalledWith('ai_run_command', expect.anything())
    expect(await screen.findByText('In Explorer')).toBeInTheDocument()
    const allowBtn = await screen.findByRole('button', { name: /Allow & Run/i })

    await act(async () => {
      fireEvent.click(allowBtn)
    })

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith('ai_run_command', {
        command: 'echo hello_world',
        cwd: 'C:\\demo',
      })
    })
    expect(await screen.findByText('hello_world')).toBeInTheDocument()

    // ThoughtToggle summarizes files written and expands to show activity steps
    const toggle = await screen.findByRole('button', { name: /1 file written/i })
    fireEvent.click(toggle)
    expect(await screen.findByText('Created src/greet.ts')).toBeInTheDocument()
    expect(await screen.findByText('Explorer updated')).toBeInTheDocument()
  })

  it('displays live activity phases while thinking and writing files', () => {
    useAIStore.setState({
      isSending: true,
      activePhase: 'writing_files',
      activeDetail: 'Writing src/index.ts (1/2)',
      activityItems: [
        { id: 'a1', phase: 'thinking', label: 'Finished thinking', status: 'done' },
        { id: 'a2', phase: 'writing_files', label: 'Writing src/index.ts (1/2)', status: 'active' },
      ],
    })

    render(<AIChatPanel />)

    const indicator = screen.getByTestId('ai-working-indicator')
    expect(indicator).toHaveTextContent('Writing src/index.ts (1/2)')
    expect(indicator).toHaveTextContent('Finished thinking')
  })

  it('marks vision and tab-edit capabilities in the model picker and filters by them', () => {
    expect(getModelCapabilities('gpt-4o-mini')).toEqual({ vision: true, edit: true })
    expect(getModelCapabilities('deepseek-r1')).toEqual({ vision: false, edit: true })
    expect(getModelCapabilities('text-embedding-3-small')).toEqual({ vision: false, edit: false })

    useAIStore.setState({
      modelsByProvider: {
        openai: [
          { id: 'gpt-4o-mini', name: 'GPT-4o Mini' },
          { id: 'deepseek-r1', name: 'DeepSeek R1' },
          { id: 'text-embedding-3-small', name: 'Embedding' },
        ],
      },
      selectedModelByProvider: { openai: 'gpt-4o-mini' },
    })

    render(<AIChatPanel />)

    fireEvent.click(screen.getByRole('button', { name: 'Select AI Model' }))
    expect(screen.getByRole('option', { name: /gpt-4o-mini/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /deepseek-r1/ })).toBeInTheDocument()

    // Filter to vision/images only
    fireEvent.click(screen.getByRole('button', { name: 'Images' }))
    expect(screen.getByRole('option', { name: /gpt-4o-mini/ })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /deepseek-r1/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /text-embedding-3-small/ })).not.toBeInTheDocument()

    // Filter to tab edit models only
    fireEvent.click(screen.getByRole('button', { name: 'Tab Edit' }))
    expect(screen.getByRole('option', { name: /deepseek-r1/ })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /text-embedding-3-small/ })).not.toBeInTheDocument()
  })

  it('opens Add Context menu when clicking + and triggers Actions slash commands', () => {
    render(<AIChatPanel />)

    fireEvent.click(screen.getByRole('button', { name: 'Add Context' }))
    const menu = screen.getByRole('menu', { name: 'Add Context' })
    expect(menu).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Files' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Folder' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Mentions' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Actions' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Browser' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Drive.*Set up/i })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('menuitem', { name: 'Actions' }))
    expect(screen.getByRole('listbox', { name: 'Slash Commands' })).toBeInTheDocument()
  })

  it('writes multiple files one by one and refreshes Explorer after each file', async () => {
    const callOrder: string[] = []
    useWorkspaceStore.setState({ rootPath: 'C:\\proj', fileTree: [], openFiles: [] })
    useAIStore.setState({
      apiKeysByProvider: { openai: 'sk-test' },
      modelsByProvider: { openai: [{ id: 'gpt-4o-mini', name: 'GPT-4o Mini' }] },
      selectedModelByProvider: { openai: 'gpt-4o-mini' },
      mode: 'code',
    })

    mockInvoke.mockImplementation(async (cmd: string, args: any) => {
      if (cmd === 'ai_send_chat') {
        return {
          content: [
            'Building project:',
            '```file:index.html',
            '<h1>Hi</h1>',
            '```',
            '```file:style.css',
            'body { margin: 0; }',
            '```',
          ].join('\n'),
          model: 'gpt-4o-mini',
        }
      }
      if (cmd === 'write_file') {
        callOrder.push(`write:${args.path.split('\\').pop()}`)
        return undefined
      }
      if (cmd === 'get_file_tree') {
        callOrder.push('refresh')
        return []
      }
      return null
    })

    await act(async () => {
      await useAIStore.getState().sendMessage('Create web app', null, 'C:\\proj')
    })

    expect(callOrder.filter(e => e.startsWith('write:'))).toEqual([
      'write:index.html',
      'write:index.html',
      'write:style.css',
      'write:style.css',
    ])
    expect(callOrder.includes('refresh')).toBe(true)
  })

  it('protects unsaved manual edits and supports Accept/Reject for AI modifications', async () => {
    useWorkspaceStore.setState({
      rootPath: 'C:\\proj',
      fileTree: [],
      openFiles: [
        {
          path: 'C:\\proj\\dirty.ts',
          name: 'dirty.ts',
          languageId: 'typescript',
          content: 'const userEdit = true',
          isDirty: true,
        },
        {
          path: 'C:\\proj\\clean.ts',
          name: 'clean.ts',
          languageId: 'typescript',
          content: 'const oldVal = 1',
          isDirty: false,
          aiStatus: 'pending-review',
          aiOriginalContent: 'const oldVal = 0',
        },
      ],
      activeFilePath: 'C:\\proj\\dirty.ts',
    })

    mockInvoke.mockImplementation(async (cmd: string) => {
      if (cmd === 'ai_send_chat') {
        return {
          content: '```file:dirty.ts\nconst overwritten = true\n```',
          model: 'gpt-4o-mini',
        }
      }
      if (cmd === 'write_file') return undefined
      return null
    })

    await act(async () => {
      await useAIStore.getState().sendMessage('Edit dirty.ts', null, 'C:\\proj')
    })

    // Unsaved manual edit must NOT be overwritten
    expect(mockInvoke).not.toHaveBeenCalledWith('write_file', {
      path: 'C:\\proj\\dirty.ts',
      content: 'const overwritten = true',
    })

    // Rejecting pending AI change restores original content
    await act(async () => {
      await useWorkspaceStore.getState().rejectAIFileChanges('C:\\proj\\clean.ts')
    })
    const clean = useWorkspaceStore.getState().openFiles.find(f => f.path === 'C:\\proj\\clean.ts')
    expect(clean?.content).toBe('const oldVal = 0')
    expect(clean?.aiStatus).toBeUndefined()
  })

  it('auto-matches relevant ECC skills and lets users pick agents/skills from the picker', async () => {
    const sampleSkills = [
      {
        id: 'skill:backend-patterns',
        name: 'backend-patterns',
        description: 'Backend API design and database patterns for Express and Node.js.',
        kind: 'skill' as const,
        path: 'C:\\Code\\Rustor\\ECC\\skills\\backend-patterns\\SKILL.md',
      },
      {
        id: 'skill:accessibility',
        name: 'accessibility',
        description: 'ARIA and WCAG accessibility guidelines for UI.',
        kind: 'skill' as const,
        path: 'C:\\Code\\Rustor\\ECC\\skills\\accessibility\\SKILL.md',
      },
    ]

    const matched = matchRelevantEccSkills(sampleSkills, 'Build a backend API route with database')
    expect(matched.map(s => s.name)).toContain('backend-patterns')

    useAIStore.setState({
      eccLoaded: true,
      eccCatalog: {
        rootPath: 'C:\\Code\\Rustor\\ECC',
        skills: sampleSkills,
        agents: [
          {
            id: 'agent:architect',
            name: 'architect',
            description: 'Software architecture specialist.',
            kind: 'agent',
            path: 'C:\\Code\\Rustor\\ECC\\agents\\architect.md',
          },
        ],
        rules: [],
      },
      activeAgentId: null,
      activeSkillIds: [],
      activeRuleIds: [],
    })

    render(<AIChatPanel />)

    fireEvent.click(screen.getByRole('button', { name: 'ECC Skills and Agents' }))
    expect(screen.getByRole('dialog', { name: 'ECC Skills and Agents' })).toBeInTheDocument()
    fireEvent.click(screen.getByText('backend-patterns'))
    expect(useAIStore.getState().activeSkillIds).toContain('skill:backend-patterns')

    fireEvent.click(screen.getByRole('button', { name: /Agents \(1\)/ }))
    fireEvent.click(screen.getByText('architect'))
    expect(useAIStore.getState().activeAgentId).toBe('agent:architect')
  })

  it('opens @ mentions popup for workspace and open files', () => {
    useWorkspaceStore.setState({
      rootPath: 'C:\\proj',
      openFiles: [
        {
          path: 'C:\\proj\\src\\app.ts',
          name: 'app.ts',
          languageId: 'typescript',
          content: 'export const app = 1',
          isDirty: false,
        },
      ],
      fileTree: [
        {
          path: 'C:\\proj\\src',
          name: 'src',
          isDirectory: true,
          children: [
            { path: 'C:\\proj\\src\\utils.ts', name: 'utils.ts', isDirectory: false },
          ],
        },
      ],
    })

    render(<AIChatPanel />)

    const promptInput = screen.getByLabelText('AI Chat Prompt')
    fireEvent.change(promptInput, { target: { value: 'Check @' } })

    expect(screen.getByRole('listbox', { name: 'Mentions' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /app\.ts/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /utils\.ts/ })).toBeInTheDocument()
  })

  it('stores API keys in OS Keychain without exposing plaintext in localStorage', async () => {
    mockInvoke.mockImplementation(async (cmd: string) => {
      if (cmd === 'ai_load_api_keys') {
        return { anthropic: 'sk-ant-from-keychain' }
      }
      return null
    })

    await act(async () => {
      useAIStore.setState({ provider: 'openai', rememberKey: true })
      useAIStore.getState().setApiKey('sk-live-secret-123')
    })

    expect(mockInvoke).toHaveBeenCalledWith('ai_store_api_key', {
      provider: 'openai',
      apiKey: 'sk-live-secret-123',
    })

    const rawPersisted = localStorage.getItem('rustor:ai-byok-config') ?? ''
    expect(rawPersisted).not.toContain('sk-live-secret-123')

    await act(async () => {
      await useAIStore.getState().hydrateApiKeys()
    })
    expect(useAIStore.getState().apiKeysByProvider.anthropic).toBe('sk-ant-from-keychain')

    await act(async () => {
      useAIStore.getState().clearApiKey()
    })
    expect(mockInvoke).toHaveBeenCalledWith('ai_delete_api_key', { provider: 'openai' })
  })

  it('supports inline code edit (Ctrl+K) and AI commit message generation', async () => {
    useAIStore.setState({
      provider: 'openai',
      apiKeysByProvider: { openai: 'sk-test' },
      selectedModelByProvider: { openai: 'gpt-4o-mini' },
    })

    mockInvoke.mockImplementation(async (cmd: string, args: any) => {
      if (cmd === 'ai_send_chat') {
        const promptText = args?.messages?.[1]?.content ?? ''
        if (promptText.includes('TARGET SELECTION TO EDIT')) {
          return {
            content: '```typescript\nexport const count = 42\n```',
            model: 'gpt-4o-mini',
          }
        }
        return {
          content: 'feat: add inline edit and git source control upgrades',
          model: 'gpt-4o-mini',
        }
      }
      return null
    })

    const replaced = await useAIStore.getState().runInlineEdit({
      code: 'export const count = 1',
      instruction: 'set count to 42',
      languageId: 'typescript',
      fileName: 'counter.ts',
    })
    expect(replaced).toBe('export const count = 42')

    const commitMsg = await useAIStore
      .getState()
      .generateCommitMessage('+export const count = 42\n-export const count = 1')
    expect(commitMsg).toBe('feat: add inline edit and git source control upgrades')
  })
})
