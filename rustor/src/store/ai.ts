import { create } from 'zustand'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { makeActionKey, parseAiContentParts, resolveWorkspacePath } from '../utils/aiActions'
import { editorController } from '../services/editorController'
import { useWorkspaceStore } from './workspace'

export type AIProviderId =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'openrouter'
  | 'groq'
  | 'mistral'
  | 'nvidia'
  | 'ollama'
  | 'custom'

export type AIChatMode = 'ask' | 'code' | 'plan'

export interface AIProviderMeta {
  id: AIProviderId
  label: string
  defaultBaseUrl: string
  requiresApiKey: boolean
  showBaseUrl: boolean
  keyPlaceholder: string
}

export const AI_PROVIDERS: AIProviderMeta[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    defaultBaseUrl: 'https://api.openai.com/v1',
    requiresApiKey: true,
    showBaseUrl: false,
    keyPlaceholder: 'sk-...',
  },
  {
    id: 'anthropic',
    label: 'Anthropic (Claude)',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    requiresApiKey: true,
    showBaseUrl: false,
    keyPlaceholder: 'sk-ant-...',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    requiresApiKey: true,
    showBaseUrl: false,
    keyPlaceholder: 'AIza...',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    requiresApiKey: true,
    showBaseUrl: false,
    keyPlaceholder: 'sk-or-...',
  },
  {
    id: 'groq',
    label: 'Groq',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    requiresApiKey: true,
    showBaseUrl: false,
    keyPlaceholder: 'gsk_...',
  },
  {
    id: 'mistral',
    label: 'Mistral',
    defaultBaseUrl: 'https://api.mistral.ai/v1',
    requiresApiKey: true,
    showBaseUrl: false,
    keyPlaceholder: 'Mistral API key...',
  },
  {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    defaultBaseUrl: 'https://integrate.api.nvidia.com/v1',
    requiresApiKey: true,
    showBaseUrl: false,
    keyPlaceholder: 'nvapi-...',
  },
  {
    id: 'ollama',
    label: 'Ollama (Local)',
    defaultBaseUrl: 'http://localhost:11434/v1',
    requiresApiKey: false,
    showBaseUrl: true,
    keyPlaceholder: 'Optional (leave blank for local Ollama)',
  },
  {
    id: 'custom',
    label: 'Custom (OpenAI-compatible)',
    defaultBaseUrl: '',
    requiresApiKey: false,
    showBaseUrl: true,
    keyPlaceholder: 'API key (if required)',
  },
]

export function getProviderMeta(id: AIProviderId): AIProviderMeta {
  return AI_PROVIDERS.find(p => p.id === id) ?? AI_PROVIDERS[0]
}

export interface AiModelInfo {
  id: string
  name: string
  ownedBy?: string
}

export interface AiImageAttachment {
  mimeType: string
  base64: string
  name?: string
}

export interface AiChatMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  images?: AiImageAttachment[]
  reasoning?: string
  durationMs?: number
  totalTokens?: number
  model?: string
  timestamp: number
  fileActions?: Record<string, AiFileActionState>
  commandActions?: Record<string, AiCommandActionState>
  activityItems?: AiActivityItem[]
  isLive?: boolean
}

export interface AiChatSession {
  id: string
  title: string
  messages: AiChatMessage[]
  updatedAt: number
}

export interface ActiveFileContext {
  name: string
  path?: string
  languageId: string
  content: string
  selection?: string
}

export interface AttachedContextItem {
  path: string
  name: string
  kind: 'file' | 'folder'
  content?: string
}

export interface AiFileActionState {
  path: string
  relativePath: string
  status: 'writing' | 'applied' | 'error'
  error?: string
  timestamp: number
}

export interface AiCommandActionState {
  command: string
  status: 'pending' | 'running' | 'completed' | 'rejected' | 'error'
  stdout?: string
  stderr?: string
  exitCode?: number | null
  timedOut?: boolean
  error?: string
}

export interface AiCommandResult {
  stdout: string
  stderr: string
  exitCode: number | null
  timedOut: boolean
}

export interface EccItem {
  id: string
  name: string
  description: string
  kind: 'skill' | 'agent' | 'rule'
  category?: string
  path: string
}

export interface EccCatalog {
  rootPath: string | null
  skills: EccItem[]
  agents: EccItem[]
  rules: EccItem[]
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'this', 'that', 'from', 'into', 'your', 'make', 'create',
  'add', 'fix', 'help', 'want', 'need', 'can', 'how', 'why', 'what', 'when', 'where',
  'write', 'code', 'file', 'files', 'app', 'please', 'use', 'using', 'like', 'just',
])

export function matchRelevantEccSkills(
  skills: EccItem[],
  prompt: string,
  languageId?: string,
  maxCount: number = 2
): EccItem[] {
  if (!skills.length) return []
  const text = `${prompt} ${languageId ?? ''}`.toLowerCase()
  const tokens = Array.from(
    new Set(
      text
        .split(/[^a-z0-9_+-]+/)
        .map(t => t.trim())
        .filter(t => t.length >= 3 && !STOP_WORDS.has(t))
    )
  )
  if (!tokens.length) return []

  const scored: Array<{ item: EccItem; score: number }> = []
  for (const item of skills) {
    const nameLower = item.name.toLowerCase()
    const descLower = item.description.toLowerCase()
    let score = 0
    for (const token of tokens) {
      if (nameLower === token) score += 10
      else if (nameLower.includes(token)) score += 5
      if (descLower.includes(token)) score += 2
    }
    if (score >= 5) {
      scored.push({ item, score })
    }
  }
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, maxCount).map(s => s.item)
}

export type AiActivityPhase =
  | 'idle'
  | 'reading'
  | 'thinking'
  | 'reasoning'
  | 'writing_files'
  | 'refreshing'
  | 'running_command'

export interface AiActivityItem {
  id: string
  phase: Exclude<AiActivityPhase, 'idle'>
  label: string
  detail?: string
  status: 'active' | 'done' | 'error'
}

interface AiChatApiResponse {
  content: string
  reasoning?: string
  model: string
  usage?: {
    promptTokens?: number
    completionTokens?: number
    totalTokens?: number
  }
}

interface PersistedProviderConfig {
  apiKey?: string
  baseUrl?: string
  selectedModel?: string
  models?: AiModelInfo[]
}

interface PersistedAiState {
  provider: AIProviderId
  rememberKey: boolean
  mode: AIChatMode
  configs: Partial<Record<AIProviderId, PersistedProviderConfig>>
  sessions?: AiChatSession[]
}

const STORAGE_KEY = 'rustor:ai-byok-config'
let activeRequestSeq = 0
let activeBackendRequestId: string | null = null

function makeSessionId(): string {
  return `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

function makeTitleFromPrompt(prompt: string): string {
  const clean = prompt.replace(/\s+/g, ' ').trim()
  if (!clean) return 'New Chat'
  return clean.length > 42 ? clean.slice(0, 42) + '…' : clean
}

function getSystemPromptForMode(mode: AIChatMode, workspaceRoot?: string | null): string {
  const toolInstructions = workspaceRoot
    ? `\n\nWORKSPACE TOOLS (open folder: ${workspaceRoot}):
- To CREATE or UPDATE a file directly in the user's Explorer, output a fenced block whose header is \`file:<relative/path>\`, for example:
\`\`\`file:src/utils/helper.ts
export function hello() { return 'hi'; }
\`\`\`
Rustor automatically writes these files into the workspace and refreshes the Explorer. Do NOT tell the user to copy-paste files when you can emit a \`file:<path>\` block.
- To RUN a terminal/shell command, NEVER claim you already ran it. Instead, emit a fenced block with header \`run\`, for example:
\`\`\`run
npm install
\`\`\`
Rustor will ask the user for approval before running any command.`
    : `\n\nNOTE: No workspace folder is currently open. When providing complete files, you may still use \`\`\`file:<relative/path>\`\`\` blocks so Rustor displays a file card. When suggesting shell commands to execute, emit a \`\`\`run\`\`\` block so Rustor asks the user for approval before running it.`

  if (mode === 'code') {
    return `You are a senior software engineer embedded inside the Rustor code editor. Prioritize clean, production-ready code written directly via \`\`\`file:<path>\`\`\` blocks, minimal fluff, and clear notes on what changed.${toolInstructions}`
  }
  if (mode === 'plan') {
    return 'You are a software architect embedded inside the Rustor code editor. Respond with a clear, structured, step-by-step implementation plan covering files to change, edge cases, and verification steps before suggesting code. Do NOT emit ```file:...``` or ```run``` blocks in Plan mode.'
  }
  return `You are a concise, helpful coding assistant embedded inside the Rustor code editor. When asked to create or edit files, emit \`\`\`file:<relative/path>\`\`\` blocks so they are created directly in the workspace. For small inline examples only, use normal fenced code blocks.${toolInstructions}`
}

function loadPersisted(): PersistedAiState {
  const fallback: PersistedAiState = {
    provider: 'openai',
    rememberKey: true,
    mode: 'ask',
    configs: {},
    sessions: [],
  }
  try {
    if (typeof localStorage === 'undefined') return fallback
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<PersistedAiState>
    return {
      provider:
        parsed.provider && AI_PROVIDERS.some(p => p.id === parsed.provider)
          ? parsed.provider
          : 'openai',
      rememberKey: parsed.rememberKey ?? true,
      mode: parsed.mode === 'code' || parsed.mode === 'plan' ? parsed.mode : 'ask',
      configs: parsed.configs ?? {},
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions.slice(0, 25) : [],
    }
  } catch {
    return fallback
  }
}

function savePersisted(state: {
  provider: AIProviderId
  rememberKey: boolean
  mode: AIChatMode
  apiKeysByProvider: Partial<Record<AIProviderId, string>>
  baseUrlsByProvider: Partial<Record<AIProviderId, string>>
  modelsByProvider: Partial<Record<AIProviderId, AiModelInfo[]>>
  selectedModelByProvider: Partial<Record<AIProviderId, string>>
  sessions: AiChatSession[]
}) {
  try {
    if (typeof localStorage === 'undefined') return
    const configs: Partial<Record<AIProviderId, PersistedProviderConfig>> = {}
    for (const p of AI_PROVIDERS) {
      const cfg: PersistedProviderConfig = {}
      // Never write plaintext API keys to localStorage — keys live in the OS keychain/DPAPI vault
      const url = state.baseUrlsByProvider[p.id]
      if (url) cfg.baseUrl = url
      const sel = state.selectedModelByProvider[p.id]
      if (sel) cfg.selectedModel = sel
      const models = state.modelsByProvider[p.id]
      if (models && models.length > 0) cfg.models = models
      if (Object.keys(cfg).length > 0) {
        configs[p.id] = cfg
      }
    }
    const payload: PersistedAiState = {
      provider: state.provider,
      rememberKey: state.rememberKey,
      mode: state.mode,
      configs,
      sessions: state.sessions.filter(s => s.messages.length > 0).slice(0, 25),
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // Ignore storage quota errors
  }
}

function makeInitialMaps(persisted: PersistedAiState) {
  const apiKeysByProvider: Partial<Record<AIProviderId, string>> = {}
  const baseUrlsByProvider: Partial<Record<AIProviderId, string>> = {}
  const modelsByProvider: Partial<Record<AIProviderId, AiModelInfo[]>> = {}
  const selectedModelByProvider: Partial<Record<AIProviderId, string>> = {}

  for (const p of AI_PROVIDERS) {
    const cfg = persisted.configs[p.id]
    if (cfg?.apiKey) apiKeysByProvider[p.id] = cfg.apiKey
    if (cfg?.baseUrl) baseUrlsByProvider[p.id] = cfg.baseUrl
    else if (p.id === 'ollama') baseUrlsByProvider[p.id] = p.defaultBaseUrl
    if (cfg?.models) modelsByProvider[p.id] = cfg.models
    if (cfg?.selectedModel) selectedModelByProvider[p.id] = cfg.selectedModel
  }

  return {
    apiKeysByProvider,
    baseUrlsByProvider,
    modelsByProvider,
    selectedModelByProvider,
  }
}

interface AIState {
  provider: AIProviderId
  rememberKey: boolean
  mode: AIChatMode
  apiKeysByProvider: Partial<Record<AIProviderId, string>>
  baseUrlsByProvider: Partial<Record<AIProviderId, string>>
  modelsByProvider: Partial<Record<AIProviderId, AiModelInfo[]>>
  selectedModelByProvider: Partial<Record<AIProviderId, string>>

  sessions: AiChatSession[]
  activeSessionId: string | null

  isFetchingModels: boolean
  modelsError: string | null
  isSending: boolean
  activePhase: AiActivityPhase
  activeDetail: string | null
  activityItems: AiActivityItem[]
  chatError: string | null
  messages: AiChatMessage[]
  includeActiveFileContext: boolean

  eccCatalog: EccCatalog
  eccLoaded: boolean
  activeAgentId: string | null
  activeSkillIds: string[]
  activeRuleIds: string[]
  autoMatchSkills: boolean
  keychainHydrated: boolean

  setProvider: (provider: AIProviderId) => void
  hydrateApiKeys: () => Promise<void>
  runInlineEdit: (params: {
    code: string
    instruction: string
    languageId: string
    fileName: string
    beforeContext?: string
    afterContext?: string
  }) => Promise<string>
  generateCommitMessage: (diffText: string) => Promise<string>
  loadEccCatalog: (workspaceRoot?: string | null) => Promise<void>
  setActiveAgent: (agentId: string | null) => void
  toggleSkill: (skillId: string) => void
  toggleRule: (ruleId: string) => void
  setAutoMatchSkills: (enabled: boolean) => void
  setRememberKey: (remember: boolean) => void
  setMode: (mode: AIChatMode) => void
  setApiKey: (apiKey: string) => void
  clearApiKey: () => void
  setBaseUrl: (baseUrl: string) => void
  setSelectedModel: (modelId: string) => void
  setIncludeActiveFileContext: (include: boolean) => void

  fetchModels: () => Promise<boolean>
  sendMessage: (
    prompt: string,
    activeFileContext?: ActiveFileContext | null,
    workspaceRoot?: string | null,
    attachedContexts?: AttachedContextItem[],
    images?: AiImageAttachment[]
  ) => Promise<void>
  regenerateLast: (
    activeFileContext?: ActiveFileContext | null,
    workspaceRoot?: string | null
  ) => Promise<void>
  editAndResend: (
    messageId: string,
    newContent: string,
    activeFileContext?: ActiveFileContext | null,
    workspaceRoot?: string | null
  ) => Promise<void>
  stopGeneration: () => void

  recordFileAction: (messageId: string, actionKey: string, state: AiFileActionState) => void
  recordCommandAction: (messageId: string, actionKey: string, state: AiCommandActionState) => void
  runApprovedCommand: (
    messageId: string,
    actionKey: string,
    command: string,
    cwd?: string | null
  ) => Promise<AiCommandResult | null>
  rejectCommand: (messageId: string, actionKey: string, command: string) => void

  newChatSession: () => void
  switchSession: (sessionId: string) => void
  deleteSession: (sessionId: string) => void
  clearChat: () => void
}

const initialPersisted = loadPersisted()
const initialMaps = makeInitialMaps(initialPersisted)

export const useAIStore = create<AIState>((set, get) => {
  const persistCurrent = () => {
    const s = get()
    savePersisted({
      provider: s.provider,
      rememberKey: s.rememberKey,
      mode: s.mode,
      apiKeysByProvider: s.apiKeysByProvider,
      baseUrlsByProvider: s.baseUrlsByProvider,
      modelsByProvider: s.modelsByProvider,
      selectedModelByProvider: s.selectedModelByProvider,
      sessions: s.sessions,
    })
  }

  const syncMessagesToSession = (messages: AiChatMessage[], titleHint?: string) => {
    const state = get()
    if (messages.length === 0) return

    let sessionId = state.activeSessionId
    let sessions = [...state.sessions]
    const existingIdx = sessionId ? sessions.findIndex(s => s.id === sessionId) : -1

    if (existingIdx === -1) {
      sessionId = makeSessionId()
      const firstUser = messages.find(m => m.role === 'user')?.content || titleHint || 'New Chat'
      sessions.unshift({
        id: sessionId,
        title: makeTitleFromPrompt(firstUser),
        messages,
        updatedAt: Date.now(),
      })
    } else {
      const updated: AiChatSession = {
        ...sessions[existingIdx],
        messages,
        updatedAt: Date.now(),
      }
      sessions.splice(existingIdx, 1)
      sessions.unshift(updated)
    }

    set({ activeSessionId: sessionId, sessions: sessions.slice(0, 25) })
    persistCurrent()
  }

  const dispatchChatRequest = async (
    conversation: AiChatMessage[],
    activeFileContext?: ActiveFileContext | null,
    workspaceRoot?: string | null,
    attachedContexts?: AttachedContextItem[]
  ) => {
    const {
      provider,
      mode,
      apiKeysByProvider,
      baseUrlsByProvider,
      selectedModelByProvider,
      includeActiveFileContext,
    } = get()

    const meta = getProviderMeta(provider)
    const apiKey = (apiKeysByProvider[provider] ?? '').trim()
    const baseUrl = (baseUrlsByProvider[provider] ?? meta.defaultBaseUrl).trim()
    const model = (selectedModelByProvider[provider] ?? '').trim()

    if (meta.requiresApiKey && !apiKey) {
      set({ chatError: `Enter your ${meta.label} API key and fetch models first.` })
      return
    }
    if (!model) {
      set({ chatError: 'Fetch models and select a model before sending a message.' })
      return
    }

    const requestSeq = ++activeRequestSeq
    const activityLog: AiActivityItem[] = []
    const pushActivity = (
      phase: Exclude<AiActivityPhase, 'idle'>,
      label: string,
      status: 'active' | 'done' | 'error',
      detail?: string
    ) => {
      const id = `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      activityLog.push({ id, phase, label, detail, status })
      set({
        activePhase: phase,
        activeDetail: detail || label,
        activityItems: [...activityLog],
      })
      return id
    }
    const updateActivity = (
      id: string,
      status: 'active' | 'done' | 'error',
      patch?: Partial<Pick<AiActivityItem, 'label' | 'detail'>>
    ) => {
      const idx = activityLog.findIndex(item => item.id === id)
      if (idx !== -1) {
        activityLog[idx] = { ...activityLog[idx], status, ...patch }
        set({ activityItems: [...activityLog] })
      }
    }

    set({
      messages: conversation,
      isSending: true,
      activePhase: 'thinking',
      activeDetail: 'Thinking...',
      activityItems: [],
      chatError: null,
    })
    syncMessagesToSession(conversation)

    if (activeFileContext?.selection?.trim()) {
      const readId = pushActivity(
        'reading',
        `Read selection in ${activeFileContext.name}`,
        'done'
      )
      updateActivity(readId, 'done')
    } else if (includeActiveFileContext && activeFileContext?.content) {
      const readId = pushActivity('reading', `Read ${activeFileContext.name}`, 'done')
      updateActivity(readId, 'done')
    }

    const thinkingId = pushActivity(
      'thinking',
      mode === 'plan' ? 'Planning solution...' : 'Thinking & reasoning...',
      'active'
    )

    const apiMessages: Array<{
      role: string
      content: string
      images?: Array<{ mimeType: string; base64: string }>
    }> = [
      { role: 'system', content: getSystemPromptForMode(mode, workspaceRoot) },
    ]

    // Inject ECC specialized agent, pinned/auto-matched skills, and rules into system context
    const {
      eccCatalog,
      eccLoaded,
      activeAgentId,
      activeSkillIds,
      activeRuleIds,
      autoMatchSkills,
    } = get()
    if (!eccLoaded && (workspaceRoot || useWorkspaceStore.getState().rootPath)) {
      try {
        await get().loadEccCatalog(workspaceRoot ?? useWorkspaceStore.getState().rootPath)
      } catch {
        // Ignore if ECC catalog isn't present
      }
    }
    const latestEcc = get().eccCatalog
    const lastUserPrompt =
      [...conversation].reverse().find(m => m.role === 'user')?.content ?? ''

    const itemsToLoad: EccItem[] = []
    if (activeAgentId) {
      const agent = latestEcc.agents.find(a => a.id === activeAgentId)
      if (agent) itemsToLoad.push(agent)
    }
    const pinnedSkills = latestEcc.skills.filter(s => activeSkillIds.includes(s.id))
    itemsToLoad.push(...pinnedSkills)
    if (autoMatchSkills && latestEcc.skills.length > 0) {
      const matched = matchRelevantEccSkills(
        latestEcc.skills.filter(s => !activeSkillIds.includes(s.id)),
        lastUserPrompt,
        activeFileContext?.languageId,
        2
      )
      itemsToLoad.push(...matched)
    }
    const pinnedRules = latestEcc.rules.filter(r => activeRuleIds.includes(r.id))
    itemsToLoad.push(...pinnedRules)

    for (const item of itemsToLoad) {
      try {
        const body = await invoke<string>('ecc_read_item', { path: item.path })
        if (typeof body === 'string' && body.trim()) {
          const maxLen = item.kind === 'skill' && !activeSkillIds.includes(item.id) ? 4000 : 10000
          const trimmedBody =
            body.trim().length > maxLen
              ? body.trim().slice(0, maxLen) + '\n...(truncated)'
              : body.trim()
          const kindLabel =
            item.kind === 'agent'
              ? 'Specialized Agent Persona'
              : item.kind === 'rule'
                ? 'Coding Rule'
                : 'Skill Guidelines'
          apiMessages.push({
            role: 'system',
            content: `[ECC ${kindLabel}: ${item.name}]\n${trimmedBody}`,
          })
          pushActivity(
            'reading',
            `Loaded ${item.kind}: ${item.name}`,
            'done',
            item.description || item.name
          )
        }
      } catch {
        // Skip unreadable ECC file silently
      }
    }

    if (activeFileContext?.selection?.trim()) {
      apiMessages.push({
        role: 'system',
        content: `Selected code in ${activeFileContext.path || activeFileContext.name} (${activeFileContext.languageId}):\n\`\`\`${activeFileContext.languageId}\n${activeFileContext.selection.slice(0, 12000)}\n\`\`\``,
      })
    } else if (includeActiveFileContext && activeFileContext?.content) {
      const snippet =
        activeFileContext.content.length > 16000
          ? activeFileContext.content.slice(0, 16000) + '\n... (truncated)'
          : activeFileContext.content
      apiMessages.push({
        role: 'system',
        content: `Active file in editor: ${activeFileContext.path || activeFileContext.name} (${activeFileContext.languageId})\n\`\`\`${activeFileContext.languageId}\n${snippet}\n\`\`\``,
      })
    }

    if (attachedContexts && attachedContexts.length > 0) {
      for (const item of attachedContexts) {
        if (item.kind === 'folder') {
          apiMessages.push({
            role: 'system',
            content: `Attached folder context: ${item.path}`,
          })
        } else if (item.content) {
          const snippet =
            item.content.length > 12000
              ? item.content.slice(0, 12000) + '\n... (truncated)'
              : item.content
          apiMessages.push({
            role: 'system',
            content: `Attached file: ${item.path}\n\`\`\`\n${snippet}\n\`\`\``,
          })
        } else {
          apiMessages.push({
            role: 'system',
            content: `Attached file reference: ${item.path}`,
          })
        }
      }
    }

    for (const m of conversation) {
      if (m.role === 'user' || m.role === 'assistant') {
        apiMessages.push({
          role: m.role,
          content: m.content,
          ...(m.images && m.images.length > 0
            ? { images: m.images.map(img => ({ mimeType: img.mimeType, base64: img.base64 })) }
            : {}),
        })
      }
    }

    const startedAt = Date.now()
    const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    activeBackendRequestId = requestId
    try {
      let resp: AiChatApiResponse | null = null

      // Prefer real SSE streaming from the Rust backend (ai_send_chat_stream)
      let cleanupStream: (() => void) | null = null
      const streamAttempt = new Promise<AiChatApiResponse | null>(async resolve => {
        let gotAnyEvent = false
        let streamedReasoning = ''
        let settled = false
        const finish = (value: AiChatApiResponse | null) => {
          if (settled) return
          settled = true
          resolve(value)
        }

        try {
          cleanupStream = await listen<{
            kind: 'thinking' | 'delta' | 'done' | 'error' | 'cancelled'
            requestId: string
            text?: string
            content?: string
            reasoning?: string
            model?: string
            usage?: AiChatApiResponse['usage']
            message?: string
          }>('ai-agent-event', event => {
            const payload = event.payload
            if (!payload || payload.requestId !== requestId) return
            gotAnyEvent = true
            if (payload.kind === 'thinking' && payload.text) {
              streamedReasoning += payload.text
              set({
                activePhase: 'reasoning',
                activeDetail: 'Reasoning...',
              })
            } else if (payload.kind === 'delta') {
              set({
                activePhase: 'thinking',
                activeDetail: 'Generating response...',
              })
            } else if (payload.kind === 'done') {
              finish({
                content: payload.content ?? '',
                reasoning: payload.reasoning || streamedReasoning || undefined,
                model: payload.model || model,
                usage: payload.usage,
              })
            } else if (payload.kind === 'cancelled') {
              finish({ content: '', model })
            } else if (payload.kind === 'error') {
              finish(null)
            }
          })

          await invoke('ai_send_chat_stream', {
            requestId,
            provider,
            apiKey,
            baseUrl: baseUrl || null,
            model,
            messages: apiMessages,
            temperature: mode === 'code' ? 0.15 : 0.25,
          })

          if (!gotAnyEvent) {
            finish(null)
          }
        } catch {
          finish(null)
        }
      })

      resp = await streamAttempt
      if (cleanupStream) {
        ;(cleanupStream as () => void)()
      }

      if (requestSeq !== activeRequestSeq) {
        activeBackendRequestId = null
        return
      }

      // Clean fallback to single-shot ai_send_chat if streaming wasn't available
      if (!resp) {
        resp = await invoke<AiChatApiResponse>('ai_send_chat', {
          provider,
          apiKey,
          baseUrl: baseUrl || null,
          model,
          messages: apiMessages,
          temperature: mode === 'code' ? 0.15 : 0.25,
        })
      }
      activeBackendRequestId = null

      if (requestSeq !== activeRequestSeq) return

      updateActivity(thinkingId, 'done', {
        label: resp.reasoning
          ? 'Finished reasoning'
          : mode === 'plan'
            ? 'Plan drafted'
            : 'Finished thinking',
      })

      const rawContent = resp.content || '(Empty response)'
      const assistantMsgId = `assistant-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      const durationMs = Math.max(0, Date.now() - startedAt)
      const fileActions: Record<string, AiFileActionState> = {}
      const commandActions: Record<string, AiCommandActionState> = {}

      const upsertAssistantMsg = (patch: Partial<AiChatMessage>) => {
        const current = get().messages
        const exists = current.some(m => m.id === assistantMsgId)
        const base: AiChatMessage = exists
          ? (current.find(m => m.id === assistantMsgId) as AiChatMessage)
          : {
              id: assistantMsgId,
              role: 'assistant',
              content: '',
              reasoning: resp.reasoning,
              durationMs,
              totalTokens: resp.usage?.totalTokens ?? undefined,
              model: resp.model || model,
              timestamp: Date.now(),
              isLive: true,
            }
        const updated: AiChatMessage = {
          ...base,
          ...patch,
          ...(Object.keys(fileActions).length > 0 ? { fileActions: { ...fileActions } } : {}),
          ...(Object.keys(commandActions).length > 0
            ? { commandActions: { ...commandActions } }
            : {}),
          ...(activityLog.length > 0 ? { activityItems: [...activityLog] } : {}),
        }
        const nextMessages = exists
          ? current.map(m => (m.id === assistantMsgId ? updated : m))
          : [...current, updated]
        set({ messages: nextMessages })
      }

      const sleepTick = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

      const parts = parseAiContentParts(rawContent)
      const hasActionParts =
        mode !== 'plan' && parts.some(p => p.type === 'file' || p.type === 'command')

      if (!hasActionParts) {
        // Simple text / plan response — show immediately with normal UI animation
        upsertAssistantMsg({ content: rawContent, isLive: false })
      } else {
        // Live step-by-step execution: reveal text and create/write each file ONE BY ONE
        const filePartsCount = parts.filter(p => p.type === 'file').length
        let fileCursor = 0
        const ws = useWorkspaceStore.getState()
        const effectiveRoot = workspaceRoot ?? ws.rootPath ?? null
        let progressiveContent = ''
        let wroteAnyFile = false

        upsertAssistantMsg({ content: '', isLive: true })

        for (let i = 0; i < parts.length; i++) {
          if (requestSeq !== activeRequestSeq) {
            upsertAssistantMsg({ content: progressiveContent, isLive: false })
            return
          }

          const part = parts[i]
          if (part.type === 'text') {
            progressiveContent += part.content
            upsertAssistantMsg({ content: progressiveContent, isLive: true })
            if (part.content.trim()) {
              await sleepTick(20)
            }
          } else if (part.type === 'code') {
            progressiveContent += `\`\`\`${part.lang}\n${part.content}\n\`\`\`\n`
            upsertAssistantMsg({ content: progressiveContent, isLive: true })
            await sleepTick(20)
          } else if (part.type === 'file') {
            fileCursor += 1
            const actionKey = makeActionKey('file', i, part.path)
            const resolved = resolveWorkspacePath(effectiveRoot, part.path)
            const stepLabel =
              filePartsCount > 1
                ? `Writing ${part.path} (${fileCursor}/${filePartsCount})`
                : `Writing ${part.path}`
            const writeStepId = pushActivity('writing_files', stepLabel, 'active', part.path)

            // 1. Show this file card immediately in "Writing..." state
            progressiveContent += `\`\`\`file:${part.path}\n${part.content}\n\`\`\`\n`
            if (!resolved) {
              updateActivity(writeStepId, 'error', {
                label: `Skipped ${part.path}`,
                detail: effectiveRoot
                  ? 'Outside workspace folder'
                  : 'No folder open in Explorer',
              })
              fileActions[actionKey] = {
                path: part.path,
                relativePath: part.path,
                status: 'error',
                error: effectiveRoot
                  ? 'Refused to write outside the open workspace folder.'
                  : 'Open a folder in the Explorer to create files automatically.',
                timestamp: Date.now(),
              }
              upsertAssistantMsg({ content: progressiveContent, isLive: true })
              continue
            }

            fileActions[actionKey] = {
              path: resolved.absolutePath,
              relativePath: resolved.relativePath,
              status: 'writing',
              timestamp: Date.now(),
            }
            upsertAssistantMsg({ content: progressiveContent, isLive: true })
            await sleepTick(60)

            if (requestSeq !== activeRequestSeq) {
              upsertAssistantMsg({ content: progressiveContent, isLive: false })
              return
            }

            // 2. Check existing file state & protect unsaved user edits
            try {
              const currentWs = useWorkspaceStore.getState()
              const existingTab = currentWs.openFiles.find(
                f => f.path.toLowerCase() === resolved.absolutePath.toLowerCase()
              )

              if (existingTab?.isDirty) {
                updateActivity(writeStepId, 'error', {
                  label: `Skipped ${resolved.relativePath} (unsaved edits)`,
                  detail: 'Save or discard your manual edits before letting AI modify this file.',
                })
                fileActions[actionKey] = {
                  path: resolved.absolutePath,
                  relativePath: resolved.relativePath,
                  status: 'error',
                  error: 'File has unsaved manual edits. Save or discard them first.',
                  timestamp: Date.now(),
                }
                upsertAssistantMsg({ content: progressiveContent, isLive: true })
                continue
              }

              let isExistingFile = false
              let originalContent = ''
              if (existingTab) {
                isExistingFile = true
                originalContent = existingTab.content
              } else {
                try {
                  const existingText = await currentWs.readFile(resolved.absolutePath)
                  if (typeof existingText === 'string') {
                    originalContent = existingText
                    isExistingFile = true
                  } else {
                    isExistingFile = false
                  }
                } catch {
                  isExistingFile = false
                }
              }

              // For new files, create empty file on disk & refresh Explorer immediately
              if (!isExistingFile) {
                await currentWs.writeFile(resolved.absolutePath, '')
                if (effectiveRoot) {
                  await useWorkspaceStore.getState().refreshFileTree()
                }
              }

              // Open the real file in an editor tab and mark active AI state
              await useWorkspaceStore.getState().openFile(resolved.absolutePath)
              useWorkspaceStore
                .getState()
                .setFileAIState(
                  resolved.absolutePath,
                  isExistingFile ? 'editing' : 'creating',
                  isExistingFile ? originalContent : undefined
                )
              await sleepTick(30)

              // Stream code progressively inside the ACTUAL Monaco editor model
              const targetContent = part.content
              const stepSize = Math.max(24, Math.ceil(targetContent.length / 18))
              let writtenLen = 0
              while (writtenLen < targetContent.length) {
                if (requestSeq !== activeRequestSeq) {
                  editorController.clearAIDecorations(resolved.absolutePath)
                  useWorkspaceStore.getState().setFileAIState(resolved.absolutePath, undefined)
                  upsertAssistantMsg({ content: progressiveContent, isLive: false })
                  return
                }
                writtenLen = Math.min(targetContent.length, writtenLen + stepSize)
                const partial = targetContent.slice(0, writtenLen)
                editorController.applyLiveContent(resolved.absolutePath, partial)
                await sleepTick(16)
              }

              // Persist final content to disk & keep workspace store in sync
              await useWorkspaceStore.getState().writeFile(resolved.absolutePath, targetContent)
              wroteAnyFile = true

              const latestTab = useWorkspaceStore
                .getState()
                .openFiles.find(f => f.path.toLowerCase() === resolved.absolutePath.toLowerCase())
              if (latestTab) {
                useWorkspaceStore.getState().updateFileContent(latestTab.path, targetContent)
                useWorkspaceStore.getState().markFileDirty(latestTab.path, false)
              }

              editorController.clearAIDecorations(resolved.absolutePath)

              if (isExistingFile && originalContent !== targetContent) {
                useWorkspaceStore
                  .getState()
                  .setFileAIState(resolved.absolutePath, 'pending-review', originalContent)
              } else {
                useWorkspaceStore.getState().setFileAIState(resolved.absolutePath, undefined)
              }

              if (effectiveRoot) {
                await useWorkspaceStore.getState().refreshFileTree()
              }

              updateActivity(writeStepId, 'done', {
                label: isExistingFile
                  ? `Modified ${resolved.relativePath}`
                  : `Created ${resolved.relativePath}`,
              })
              fileActions[actionKey] = {
                path: resolved.absolutePath,
                relativePath: resolved.relativePath,
                status: 'applied',
                timestamp: Date.now(),
              }
              upsertAssistantMsg({ content: progressiveContent, isLive: true })
              await sleepTick(40)
            } catch (err) {
              editorController.clearAIDecorations(resolved.absolutePath)
              useWorkspaceStore.getState().setFileAIState(resolved.absolutePath, undefined)
              updateActivity(writeStepId, 'error', {
                label: `Failed to write ${resolved.relativePath}`,
                detail: String(err),
              })
              fileActions[actionKey] = {
                path: resolved.absolutePath,
                relativePath: resolved.relativePath,
                status: 'error',
                error: String(err),
                timestamp: Date.now(),
              }
              upsertAssistantMsg({ content: progressiveContent, isLive: true })
            }
          } else if (part.type === 'command') {
            const actionKey = makeActionKey('cmd', i, part.command)
            commandActions[actionKey] = {
              command: part.command,
              status: 'pending',
            }
            progressiveContent += `\`\`\`run\n${part.command}\n\`\`\`\n`
            upsertAssistantMsg({ content: progressiveContent, isLive: true })
            await sleepTick(20)
          }
        }

        if (wroteAnyFile && effectiveRoot) {
          const refreshId = pushActivity('refreshing', 'Explorer updated', 'done')
          updateActivity(refreshId, 'done', { label: 'Explorer updated' })
        }

        upsertAssistantMsg({ content: progressiveContent || rawContent, isLive: false })
      }

      if (requestSeq !== activeRequestSeq) return

      set({
        isSending: false,
        activePhase: 'idle',
        activeDetail: null,
        activityItems: [],
        chatError: null,
      })
      syncMessagesToSession(get().messages)
    } catch (err) {
      if (requestSeq !== activeRequestSeq) return
      set({
        isSending: false,
        activePhase: 'idle',
        activeDetail: null,
        activityItems: [],
        chatError: String(err),
      })
    }
  }

  return {
    provider: initialPersisted.provider,
    rememberKey: initialPersisted.rememberKey,
    mode: initialPersisted.mode,
    ...initialMaps,
    sessions: initialPersisted.sessions ?? [],
    activeSessionId: null,
    isFetchingModels: false,
    modelsError: null,
    isSending: false,
    activePhase: 'idle',
    activeDetail: null,
    activityItems: [],
    chatError: null,
    messages: [],
    includeActiveFileContext: true,

    eccCatalog: { rootPath: null, skills: [], agents: [], rules: [] },
    eccLoaded: false,
    activeAgentId: null,
    activeSkillIds: [],
    activeRuleIds: [],
    autoMatchSkills: true,
    keychainHydrated: false,

    hydrateApiKeys: async () => {
      try {
        const stored = await invoke<Record<string, string>>('ai_load_api_keys')
        const current = get().apiKeysByProvider
        const merged: Partial<Record<AIProviderId, string>> = { ...current }
        if (stored && typeof stored === 'object') {
          for (const p of AI_PROVIDERS) {
            const val = stored[p.id]
            if (typeof val === 'string' && val.trim() && !merged[p.id]) {
              merged[p.id] = val.trim()
            }
          }
        }
        // Migrate any legacy plaintext keys that were loaded from localStorage at boot
        let migratedAny = false
        if (get().rememberKey) {
          for (const p of AI_PROVIDERS) {
            const legacy = initialMaps.apiKeysByProvider[p.id]
            if (legacy && (!stored || !stored[p.id])) {
              migratedAny = true
              await invoke('ai_store_api_key', { provider: p.id, apiKey: legacy }).catch(() => {})
            }
          }
        }
        set({ apiKeysByProvider: merged, keychainHydrated: true })
        if (migratedAny || Object.keys(initialMaps.apiKeysByProvider).length > 0) {
          persistCurrent()
        }
      } catch {
        set({ keychainHydrated: true })
      }
    },

    runInlineEdit: async ({
      code,
      instruction,
      languageId,
      fileName,
      beforeContext,
      afterContext,
    }) => {
      const {
        provider,
        apiKeysByProvider,
        baseUrlsByProvider,
        selectedModelByProvider,
      } = get()
      const meta = getProviderMeta(provider)
      const apiKey = (apiKeysByProvider[provider] ?? '').trim()
      const baseUrl = (baseUrlsByProvider[provider] ?? meta.defaultBaseUrl).trim()
      const model = (selectedModelByProvider[provider] ?? '').trim()

      if (meta.requiresApiKey && !apiKey) {
        throw new Error(`Configure your ${meta.label} API key in the AI Chat panel first.`)
      }
      if (!model) {
        throw new Error('Select an AI model in the AI Chat panel first.')
      }

      const systemPrompt = `You are an inline code editor inside Rustor. Rewrite ONLY the target selection in ${fileName} (${languageId}) according to the user's instruction.
CRITICAL RULES:
- Return ONLY the replacement code. Do NOT include explanations, prose, or surrounding unchanged context lines.
- Preserve exact indentation relative to the surrounding code.
- If you wrap the code in a single markdown fence, include ONLY the replacement code inside it.`

      const contextParts: string[] = []
      if (beforeContext?.trim()) {
        contextParts.push(`Context BEFORE selection (DO NOT repeat in output):\n\`\`\`${languageId}\n${beforeContext}\n\`\`\``)
      }
      contextParts.push(`TARGET SELECTION TO EDIT:\n\`\`\`${languageId}\n${code}\n\`\`\``)
      if (afterContext?.trim()) {
        contextParts.push(`Context AFTER selection (DO NOT repeat in output):\n\`\`\`${languageId}\n${afterContext}\n\`\`\``)
      }
      contextParts.push(`Instruction: ${instruction.trim()}`)

      const resp = await invoke<AiChatApiResponse>('ai_send_chat', {
        provider,
        apiKey,
        baseUrl: baseUrl || null,
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: contextParts.join('\n\n') },
        ],
        temperature: 0.1,
      })

      let raw = (resp?.content ?? '').trim()
      const fenceMatch = raw.match(/^```[^\n]*\n([\s\S]*?)\n?```$/)
      if (fenceMatch) {
        raw = fenceMatch[1]
      }
      return raw
    },

    generateCommitMessage: async (diffText: string) => {
      const {
        provider,
        apiKeysByProvider,
        baseUrlsByProvider,
        selectedModelByProvider,
      } = get()
      const meta = getProviderMeta(provider)
      const apiKey = (apiKeysByProvider[provider] ?? '').trim()
      const baseUrl = (baseUrlsByProvider[provider] ?? meta.defaultBaseUrl).trim()
      const model = (selectedModelByProvider[provider] ?? '').trim()

      if (meta.requiresApiKey && !apiKey) {
        throw new Error(`Configure your ${meta.label} API key in the AI Chat panel first.`)
      }
      if (!model) {
        throw new Error('Select an AI model in the AI Chat panel first.')
      }

      const clipped = diffText.length > 14000 ? diffText.slice(0, 14000) + '\n...(truncated)' : diffText
      const resp = await invoke<AiChatApiResponse>('ai_send_chat', {
        provider,
        apiKey,
        baseUrl: baseUrl || null,
        model,
        messages: [
          {
            role: 'system',
            content:
              'Write a concise, accurate Conventional Commit message (e.g. feat: ..., fix: ..., refactor: ...) for the provided git diff. Output ONLY the commit message text (no markdown fences, no quotes, max 72 chars on the subject line).',
          },
          { role: 'user', content: clipped || 'Minor workspace changes' },
        ],
        temperature: 0.2,
      })

      return (resp?.content ?? '')
        .trim()
        .replace(/^```[^\n]*\n?/, '')
        .replace(/\n?```$/, '')
        .replace(/^["']|["']$/g, '')
        .trim()
    },

    loadEccCatalog: async workspaceRoot => {
      try {
        const catalog = await invoke<EccCatalog>('ecc_list_catalog', {
          workspaceRoot: workspaceRoot ?? useWorkspaceStore.getState().rootPath ?? null,
        })
        if (catalog && Array.isArray(catalog.skills)) {
          set({ eccCatalog: catalog, eccLoaded: true })
        }
      } catch {
        set({ eccLoaded: true })
      }
    },

    setActiveAgent: activeAgentId => {
      set({ activeAgentId })
    },

    toggleSkill: skillId => {
      const current = get().activeSkillIds
      set({
        activeSkillIds: current.includes(skillId)
          ? current.filter(id => id !== skillId)
          : [...current, skillId],
      })
    },

    toggleRule: ruleId => {
      const current = get().activeRuleIds
      set({
        activeRuleIds: current.includes(ruleId)
          ? current.filter(id => id !== ruleId)
          : [...current, ruleId],
      })
    },

    setAutoMatchSkills: autoMatchSkills => {
      set({ autoMatchSkills })
    },

    setProvider: provider => {
      set({ provider, modelsError: null, chatError: null })
      persistCurrent()
    },

    setRememberKey: rememberKey => {
      set({ rememberKey })
      const { apiKeysByProvider } = get()
      if (!rememberKey) {
        for (const p of AI_PROVIDERS) {
          void invoke('ai_delete_api_key', { provider: p.id }).catch(() => {})
        }
      } else {
        for (const p of AI_PROVIDERS) {
          const k = apiKeysByProvider[p.id]
          if (k && k.trim()) {
            void invoke('ai_store_api_key', { provider: p.id, apiKey: k }).catch(() => {})
          }
        }
      }
      persistCurrent()
    },

    setMode: mode => {
      set({ mode })
      persistCurrent()
    },

    setApiKey: apiKey => {
      const { provider, apiKeysByProvider, rememberKey } = get()
      set({
        apiKeysByProvider: { ...apiKeysByProvider, [provider]: apiKey },
        modelsError: null,
      })
      if (rememberKey) {
        void invoke('ai_store_api_key', { provider, apiKey }).catch(() => {})
      }
      persistCurrent()
    },

    clearApiKey: () => {
      const {
        provider,
        apiKeysByProvider,
        modelsByProvider,
        selectedModelByProvider,
      } = get()
      void invoke('ai_delete_api_key', { provider }).catch(() => {})
      const nextKeys = { ...apiKeysByProvider }
      const nextModels = { ...modelsByProvider }
      const nextSelected = { ...selectedModelByProvider }
      delete nextKeys[provider]
      delete nextModels[provider]
      delete nextSelected[provider]
      set({
        apiKeysByProvider: nextKeys,
        modelsByProvider: nextModels,
        selectedModelByProvider: nextSelected,
        modelsError: null,
      })
      persistCurrent()
    },

    setBaseUrl: baseUrl => {
      const { provider, baseUrlsByProvider } = get()
      set({
        baseUrlsByProvider: { ...baseUrlsByProvider, [provider]: baseUrl },
        modelsError: null,
      })
      persistCurrent()
    },

    setSelectedModel: modelId => {
      const { provider, selectedModelByProvider } = get()
      set({
        selectedModelByProvider: { ...selectedModelByProvider, [provider]: modelId },
        chatError: null,
      })
      persistCurrent()
    },

    setIncludeActiveFileContext: includeActiveFileContext => {
      set({ includeActiveFileContext })
    },

    fetchModels: async () => {
      const {
        provider,
        apiKeysByProvider,
        baseUrlsByProvider,
        modelsByProvider,
        selectedModelByProvider,
      } = get()
      const meta = getProviderMeta(provider)
      const apiKey = (apiKeysByProvider[provider] ?? '').trim()
      const baseUrl = (baseUrlsByProvider[provider] ?? meta.defaultBaseUrl).trim()

      if (meta.requiresApiKey && !apiKey) {
        set({ modelsError: `Enter your ${meta.label} API key to fetch available models.` })
        return false
      }

      if (provider === 'custom' && !baseUrl) {
        set({ modelsError: 'Enter a base URL (e.g. https://api.example.com/v1) first.' })
        return false
      }

      set({ isFetchingModels: true, modelsError: null })
      try {
        const models = await invoke<AiModelInfo[]>('ai_fetch_models', {
          provider,
          apiKey,
          baseUrl: baseUrl || null,
        })
        const currentSelected = selectedModelByProvider[provider]
        const nextSelected =
          currentSelected && models.some(m => m.id === currentSelected)
            ? currentSelected
            : models[0]?.id ?? ''

        set({
          modelsByProvider: { ...modelsByProvider, [provider]: models },
          selectedModelByProvider: {
            ...selectedModelByProvider,
            [provider]: nextSelected,
          },
          isFetchingModels: false,
          modelsError: null,
        })
        persistCurrent()
        return true
      } catch (err) {
        set({
          isFetchingModels: false,
          modelsError: String(err),
        })
        return false
      }
    },

    sendMessage: async (prompt, activeFileContext, workspaceRoot, attachedContexts, images) => {
      const trimmed = prompt.trim()
      if (!trimmed && (!images || images.length === 0)) return

      const userMsg: AiChatMessage = {
        id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        content: trimmed || '(Attached image)',
        ...(images && images.length > 0 ? { images } : {}),
        timestamp: Date.now(),
      }
      await dispatchChatRequest(
        [...get().messages, userMsg],
        activeFileContext,
        workspaceRoot,
        attachedContexts
      )
    },

    regenerateLast: async (activeFileContext, workspaceRoot) => {
      const { messages } = get()
      let lastUserIdx = -1
      for (let i = messages.length - 1; i >= 0; i--) {
        if (messages[i].role === 'user') {
          lastUserIdx = i
          break
        }
      }
      if (lastUserIdx === -1) return
      const truncated = messages.slice(0, lastUserIdx + 1)
      await dispatchChatRequest(truncated, activeFileContext, workspaceRoot)
    },

    editAndResend: async (messageId, newContent, activeFileContext, workspaceRoot) => {
      const trimmed = newContent.trim()
      if (!trimmed) return
      const { messages } = get()
      const idx = messages.findIndex(m => m.id === messageId)
      if (idx === -1) return
      const updatedUser: AiChatMessage = {
        ...messages[idx],
        content: trimmed,
        timestamp: Date.now(),
      }
      await dispatchChatRequest(
        [...messages.slice(0, idx), updatedUser],
        activeFileContext,
        workspaceRoot
      )
    },

    stopGeneration: () => {
      activeRequestSeq += 1
      if (activeBackendRequestId) {
        const idToCancel = activeBackendRequestId
        activeBackendRequestId = null
        void invoke('ai_cancel_chat', { requestId: idToCancel }).catch(() => {})
      }
      editorController.clearAIDecorations()
      set({
        isSending: false,
        activePhase: 'idle',
        activeDetail: null,
        activityItems: [],
      })
    },

    recordFileAction: (messageId, actionKey, state) => {
      const nextMessages = get().messages.map(m =>
        m.id === messageId
          ? { ...m, fileActions: { ...(m.fileActions ?? {}), [actionKey]: state } }
          : m
      )
      set({ messages: nextMessages })
      syncMessagesToSession(nextMessages)
    },

    recordCommandAction: (messageId, actionKey, state) => {
      const nextMessages = get().messages.map(m =>
        m.id === messageId
          ? { ...m, commandActions: { ...(m.commandActions ?? {}), [actionKey]: state } }
          : m
      )
      set({ messages: nextMessages })
      syncMessagesToSession(nextMessages)
    },

    runApprovedCommand: async (messageId, actionKey, command, cwd) => {
      set({ activePhase: 'running_command', activeDetail: command })
      get().recordCommandAction(messageId, actionKey, {
        command,
        status: 'running',
      })
      try {
        const result = await invoke<AiCommandResult>('ai_run_command', {
          command,
          cwd: cwd || null,
        })
        get().recordCommandAction(messageId, actionKey, {
          command,
          status: 'completed',
          stdout: result.stdout,
          stderr: result.stderr,
          exitCode: result.exitCode,
          timedOut: result.timedOut,
        })
        return result
      } catch (err) {
        get().recordCommandAction(messageId, actionKey, {
          command,
          status: 'error',
          error: String(err),
        })
        return null
      } finally {
        if (!get().isSending) {
          set({ activePhase: 'idle', activeDetail: null })
        }
      }
    },

    rejectCommand: (messageId, actionKey, command) => {
      get().recordCommandAction(messageId, actionKey, {
        command,
        status: 'rejected',
      })
    },

    newChatSession: () => {
      activeRequestSeq += 1
      set({
        activeSessionId: null,
        messages: [],
        isSending: false,
        chatError: null,
      })
    },

    switchSession: sessionId => {
      const session = get().sessions.find(s => s.id === sessionId)
      if (!session) return
      activeRequestSeq += 1
      set({
        activeSessionId: session.id,
        messages: session.messages,
        isSending: false,
        chatError: null,
      })
    },

    deleteSession: sessionId => {
      const state = get()
      const nextSessions = state.sessions.filter(s => s.id !== sessionId)
      const isCurrent = state.activeSessionId === sessionId
      set({
        sessions: nextSessions,
        activeSessionId: isCurrent ? null : state.activeSessionId,
        messages: isCurrent ? [] : state.messages,
      })
      persistCurrent()
    },

    clearChat: () => {
      activeRequestSeq += 1
      const { activeSessionId, sessions } = get()
      const nextSessions = activeSessionId
        ? sessions.filter(s => s.id !== activeSessionId)
        : sessions
      set({
        messages: [],
        activeSessionId: null,
        sessions: nextSessions,
        isSending: false,
        chatError: null,
      })
      persistCurrent()
    },
  }
})
