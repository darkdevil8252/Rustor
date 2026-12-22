export type AiContentPart =
  | { type: 'text'; content: string }
  | { type: 'code'; lang: string; content: string }
  | { type: 'file'; path: string; lang: string; content: string }
  | { type: 'command'; command: string; lang?: string }

function guessLangFromPath(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() ?? ''
  const map: Record<string, string> = {
    ts: 'typescript',
    tsx: 'tsx',
    js: 'javascript',
    jsx: 'jsx',
    rs: 'rust',
    py: 'python',
    json: 'json',
    html: 'html',
    css: 'css',
    md: 'markdown',
    toml: 'toml',
    yaml: 'yaml',
    yml: 'yaml',
    sh: 'bash',
    ps1: 'powershell',
    sql: 'sql',
    go: 'go',
    java: 'java',
    c: 'c',
    cpp: 'cpp',
    h: 'c',
  }
  return map[ext] || ext || 'text'
}

/**
 * Parses fenced markdown blocks into text, regular code snippets,
 * file-write actions (` ```file:path ` or ` ```lang path=... `),
 * and command-execution requests (` ```run ` / ` ```command ` / ` ```exec `).
 */
export function parseAiContentParts(raw: string): AiContentPart[] {
  const parts: AiContentPart[] = []
  const regex = /```([^\n`]*)\n([\s\S]*?)```/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', content: raw.slice(lastIndex, match.index) })
    }

    const header = (match[1] ?? '').trim()
    const body = match[2].replace(/\n$/, '')

    // 1. Command execution block: ```run, ```command, ```exec
    if (/^(run|command|exec)(\s|$)/i.test(header)) {
      const cmdText = body.trim()
      if (cmdText) {
        parts.push({ type: 'command', command: cmdText, lang: 'shell' })
      }
      lastIndex = regex.lastIndex
      continue
    }

    // 2. Explicit file block: ```file:src/app.ts, ```write:src/app.ts, ```create:src/app.ts
    const explicitFileMatch = header.match(/^(?:file|write|create)\s*:\s*(.+)$/i)
    if (explicitFileMatch) {
      const filePath = explicitFileMatch[1].trim().replace(/^["']|["']$/g, '')
      if (filePath) {
        parts.push({
          type: 'file',
          path: filePath,
          lang: guessLangFromPath(filePath),
          content: body,
        })
        lastIndex = regex.lastIndex
        continue
      }
    }

    // 3. Lang + metadata: ```ts path=src/app.ts or ```python file="main.py" or ```js title="a.js"
    const metaFileMatch = header.match(
      /^([a-zA-Z0-9_+-]*)\s+(?:path|file|filename|title)\s*=\s*(?:"([^"]+)"|'([^']+)'|(\S+))/i
    )
    if (metaFileMatch) {
      const lang = metaFileMatch[1] || ''
      const filePath = (metaFileMatch[2] || metaFileMatch[3] || metaFileMatch[4] || '').trim()
      if (filePath) {
        parts.push({
          type: 'file',
          path: filePath,
          lang: lang || guessLangFromPath(filePath),
          content: body,
        })
        lastIndex = regex.lastIndex
        continue
      }
    }

    // 4. Plain code block
    const langToken = header.split(/\s+/)[0] || 'text'
    parts.push({
      type: 'code',
      lang: langToken,
      content: body,
    })
    lastIndex = regex.lastIndex
  }

  if (lastIndex < raw.length) {
    parts.push({ type: 'text', content: raw.slice(lastIndex) })
  }

  return parts.length > 0 ? parts : [{ type: 'text', content: raw }]
}

/**
 * Safely resolves a model-supplied file path against the open workspace root.
 * Prevents `..` traversal outside the workspace folder.
 */
export function resolveWorkspacePath(
  rootPath: string | null,
  rawPath: string
): { absolutePath: string; relativePath: string } | null {
  if (!rootPath) return null
  const cleanedRoot = rootPath.trim().replace(/[\\/]+$/, '')
  let cleaned = rawPath.trim().replace(/^["']|["']$/g, '')
  if (!cleaned || cleaned.includes('\0')) return null

  const useBackslash = cleanedRoot.includes('\\')
  const sep = useBackslash ? '\\' : '/'
  const normRoot = cleanedRoot.replace(/\\/g, '/')
  const normInput = cleaned.replace(/\\/g, '/')

  const isWinAbs = /^[a-zA-Z]:\//.test(normInput)
  const isPosixAbs = normInput.startsWith('/')

  let relativeNorm: string
  if (isWinAbs || isPosixAbs) {
    const cmpRoot = isWinAbs ? normRoot.toLowerCase() : normRoot
    const cmpInput = isWinAbs ? normInput.toLowerCase() : normInput
    if (!cmpInput.startsWith(cmpRoot + '/')) {
      return null
    }
    relativeNorm = normInput.slice(normRoot.length + 1)
  } else {
    relativeNorm = normInput.replace(/^\.\//, '')
  }

  const segments: string[] = []
  for (const part of relativeNorm.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') {
      if (segments.length === 0) return null // Escapes workspace root
      segments.pop()
    } else {
      segments.push(part)
    }
  }

  if (segments.length === 0) return null
  const safeRelative = segments.join('/')
  const absolutePath = `${cleanedRoot}${sep}${segments.join(sep)}`
  return { absolutePath, relativePath: safeRelative }
}

/**
 * Deterministic key for tracking per-action state inside a message.
 */
export function makeActionKey(kind: 'file' | 'cmd', index: number, target: string): string {
  return `${kind}:${index}:${target}`
}

export interface ModelCapabilities {
  /** Model supports image / vision input. */
  vision: boolean
  /** Model can edit live editor tabs and create workspace files. */
  edit: boolean
}

const NON_CHAT_PATTERN =
  /(embedding|embed|rerank|whisper|tts|audio|moderation|transcribe|dall-e|imagen|sdxl|stable-diffusion|flux|bge-|e5-|nomic-embed|llama-guard|guard-|reward|parse|deplot)/i

const VISION_PATTERN =
  /(gpt-4o|gpt-4-turbo|gpt-4-vision|gpt-4\.1|gpt-4\.5|gpt-5|\bo1\b|\bo1-pro|\bo3|\bo4|claude-3|claude-4|claude-sonnet|claude-opus|claude-haiku-4|gemini-|gemma-3|pixtral|mistral-small-3|mistral-medium-3|llama-4|vision|[-_/]vl\b|\bvl[-_/]|multimodal|llava|internvl|kimi-vl|molmo|minicpm-v|neva|\bvlm\b|\bvila\b|fuyu|kosmos|paligemma|idefics|deepseek-vl|glm-4v|nvlm|omni)/i

/**
 * Infers whether a model ID supports image understanding (vision) and
 * live tab / workspace file editing.
 */
export function getModelCapabilities(modelId: string, modelName?: string): ModelCapabilities {
  const haystack = `${modelId} ${modelName ?? ''}`.toLowerCase()
  if (NON_CHAT_PATTERN.test(haystack)) {
    return { vision: false, edit: false }
  }
  const isO1MiniOnly = /\bo1-mini\b/.test(haystack)
  const vision = !isO1MiniOnly && VISION_PATTERN.test(haystack)
  return {
    vision,
    edit: true,
  }
}
