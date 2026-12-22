import { invoke } from '@tauri-apps/api/core'

// LSP Types (matching lsp-types)
export interface Position {
  line: number
  character: number
}

export interface Range {
  start: Position
  end: Position
}

export interface Location {
  uri: string
  range: Range
}

export interface Diagnostic {
  range: Range
  severity: number // 1=Error, 2=Warning, 3=Info, 4=Hint
  code?: number | string
  codeDescription?: { href: string }
  source?: string
  message: string
  tags?: number[]
  relatedInformation?: DiagnosticRelatedInformation[]
  data?: unknown
}

export interface DiagnosticRelatedInformation {
  location: Location
  message: string
}

export interface HoverContents {
  kind: 'markdown' | 'plaintext'
  value: string
}

export interface Hover {
  contents: HoverContents
  range?: Range
}

export interface TextEdit {
  range: Range
  newText: string
}

export interface WorkspaceEdit {
  changes?: Record<string, TextEdit[]>
  documentChanges?: (TextDocumentEdit | CreateFile | RenameFile | DeleteFile)[]
}

export interface TextDocumentEdit {
  textDocument: { uri: string; version: number }
  edits: TextEdit[]
}

export interface CreateFile {
  kind: 'create'
  uri: string
  options?: { overwrite?: boolean; ignoreIfExists?: boolean }
}

export interface RenameFile {
  kind: 'rename'
  oldUri: string
  newUri: string
  options?: { overwrite?: boolean; ignoreIfExists?: boolean }
}

export interface DeleteFile {
  kind: 'delete'
  uri: string
  options?: { recursive?: boolean; ignoreIfNotExists?: boolean }
}

export interface FormattingOptions {
  tabSize: number
  insertSpaces: boolean
  trimTrailingWhitespace?: boolean
  insertFinalNewline?: boolean
  trimFinalNewlines?: boolean
  [key: string]: unknown
}

export interface CodeAction {
  title: string
  kind?: string
  diagnostics?: Diagnostic[]
  edit?: WorkspaceEdit
  command?: Command
  isPreferred?: boolean
  disabled?: { reason: string }
  data?: unknown
}

export interface Command {
  title: string
  command: string
  arguments?: unknown[]
}

export interface CompletionItem {
  label: string
  kind?: number
  detail?: string
  documentation?: string | { kind: 'markdown' | 'plaintext'; value: string }
  sortText?: string
  filterText?: string
  insertText?: string
  insertTextFormat?: number
  textEdit?: TextEdit
  additionalTextEdits?: TextEdit[]
  commitCharacters?: string[]
  command?: Command
  data?: unknown
  tags?: number[]
}

export interface CompletionList {
  isIncomplete: boolean
  items: CompletionItem[]
}

export interface CompletionParams {
  textDocument: { uri: string }
  position: Position
  context?: {
    triggerKind: number
    triggerCharacter?: string
  }
}

export interface SignatureHelp {
  signatures: SignatureInformation[]
  activeSignature: number
  activeParameter: number
}

export interface SignatureInformation {
  label: string
  documentation?: string | { kind: 'markdown' | 'plaintext'; value: string }
  parameters?: ParameterInformation[]
}

export interface ParameterInformation {
  label: string | [number, number]
  documentation?: string | { kind: 'markdown' | 'plaintext'; value: string }
}

export interface SignatureHelpParams {
  textDocument: { uri: string }
  position: Position
  context?: {
    triggerKind: number
    triggerCharacter?: string
    isRetrigger: boolean
    activeSignatureHelp?: SignatureHelp
  }
}

export interface ReferenceParams {
  textDocument: { uri: string }
  position: Position
  context: { includeDeclaration: boolean }
}

export interface CodeActionParams {
  textDocument: { uri: string }
  range: Range
  context: {
    diagnostics: Diagnostic[]
    only?: string[]
    triggerKind: number
  }
}

export interface CodeActionResponse extends CodeAction {
  command?: Command
  edit?: WorkspaceEdit
}

export interface GotoDefinitionResponseSingle {
  uri: string
  range: Range
}

export type GotoDefinitionResponse = GotoDefinitionResponseSingle | GotoDefinitionResponseSingle[]

export interface DocumentSymbol {
  name: string
  detail?: string
  kind: number
  tags?: number[]
  deprecated?: boolean
  range: Range
  selectionRange: Range
  children?: DocumentSymbol[]
}

export type DocumentSymbolResponse = DocumentSymbol[] | null

export interface DocumentSymbolParams {
  textDocument: { uri: string }
}

// Request/Response types for Tauri commands
interface LspInitializeParams {
  workspace_path: string
  language: string
}

interface LspDidOpenParams {
  uri: string
  language_id: string
  version: number
  text: string
}

interface LspDidChangeParams {
  uri: string
  version: number
  changes: TextDocumentContentChangeEvent[]
}

interface TextDocumentContentChangeEvent {
  range?: Range
  rangeLength?: number
  text: string
}

interface LspDidCloseParams {
  uri: string
}

interface LspDidSaveParams {
  uri: string
  text?: string
}

interface LspHoverParams {
  uri: string
  position: Position
}

interface LspDefinitionParams {
  uri: string
  position: Position
}

interface LspReferencesParams {
  uri: string
  position: Position
  include_declaration: boolean
}

interface LspRenameParams {
  uri: string
  position: Position
  new_name: string
}

interface LspFormattingParams {
  uri: string
  options: FormattingOptions
}

interface LspCodeActionParams {
  uri: string
  range: Range
  context: {
    diagnostics: Diagnostic[]
    only?: string[]
    triggerKind: number
  }
}

interface LspDocumentSymbolParams {
  uri: string
}

interface LspCompletionParams {
  uri: string
  position: Position
  context?: {
    triggerKind: number
    triggerCharacter?: string
  }
}

interface LspSignatureHelpParams {
  uri: string
  position: Position
  context?: {
    triggerKind: number
    triggerCharacter?: string
    isRetrigger: boolean
    activeSignatureHelp?: SignatureHelp
  }
}

// Event types for LSP notifications
export interface DiagnosticsNotification {
  uri: string
  diagnostics: Diagnostic[]
}

export type DiagnosticsListener = (diagnostics: Diagnostic[]) => void

// LSP Service class
export class LspService {
  private workspaceRoot: string = ''
  private initializedLanguages: Set<string> = new Set()
  private documentVersions: Map<string, number> = new Map()
  private pendingChanges: Map<string, TextDocumentContentChangeEvent[]> = new Map()
  private changeTimeouts: Map<string, ReturnType<typeof setTimeout>> = new Map()
  private diagnosticsListeners: Map<string, DiagnosticsListener> = new Map()

  // Initialize LSP for a language
  async initialize(languageId: string, workspaceRoot: string): Promise<string> {
    this.workspaceRoot = workspaceRoot
    return invoke<string>('lsp_initialize', {
      workspace_path: workspaceRoot,
      language: languageId,
    })
  }

  // Check if language server is installed
  async checkServerInstalled(languageId: string): Promise<{ installed: boolean; command?: string }> {
    return invoke<{ installed: boolean; command?: string }>('lsp_check_server_installed', {
      language_id: languageId,
    })
  }

  // Get supported languages
  async getSupportedLanguages(): Promise<string[]> {
    const response = await invoke<{ languages: string[] }>('lsp_get_supported_languages')
    return response.languages
  }

  // Notify LSP that a document was opened
  async didOpen(uri: string, languageId: string, version: number, text: string): Promise<void> {
    return invoke<void>('lsp_did_open', {
      uri,
      language_id: languageId,
      version,
      text,
    })
  }

  // Notify LSP that a document changed
  async didChange(uri: string, version: number, changes: TextDocumentContentChangeEvent[]): Promise<void> {
    return invoke<void>('lsp_did_change', {
      uri,
      version,
      changes,
    })
  }

  // Schedule a document change with debouncing
  scheduleDidChange(uri: string, changes: TextDocumentContentChangeEvent[]) {
    // Clear existing timeout
    if (this.changeTimeouts.has(uri)) {
      clearTimeout(this.changeTimeouts.get(uri)!)
    }

    // Add changes to pending
    const existing = this.pendingChanges.get(uri) || []
    this.pendingChanges.set(uri, [...existing, ...changes])

    // Set new timeout
    const timeout = setTimeout(() => {
      const pending = this.pendingChanges.get(uri) || []
      if (pending.length > 0) {
        const version = (this.documentVersions.get(uri) || 0) + 1
        this.documentVersions.set(uri, version)
        this.didChange(uri, version, pending).catch(console.error)
        this.pendingChanges.delete(uri)
      }
      this.changeTimeouts.delete(uri)
    }, 50) // 50ms debounce

    this.changeTimeouts.set(uri, timeout)
  }

  // Notify LSP that a document was closed
  async didClose(uri: string): Promise<void> {
    return invoke<void>('lsp_did_close', { uri })
  }

  // Notify LSP that a document was saved
  async didSave(uri: string, text?: string): Promise<void> {
    return invoke<void>('lsp_did_save', { uri, text })
  }

  // Get hover information
  async hover(uri: string, position: Position): Promise<Hover | null> {
    try {
      return await invoke<Hover | null>('lsp_hover', { uri, position })
    } catch {
      return null
    }
  }

  // Get definition
  async definition(uri: string, position: Position): Promise<GotoDefinitionResponse | null> {
    try {
      return await invoke<GotoDefinitionResponse | null>('lsp_definition', { uri, position })
    } catch {
      return null
    }
  }

  // Get references
  async references(uri: string, position: Position, includeDeclaration = true): Promise<Location[] | null> {
    try {
      return await invoke<Location[] | null>('lsp_references', {
        uri,
        position,
        include_declaration: includeDeclaration,
      })
    } catch {
      return null
    }
  }

  // Rename symbol
  async rename(uri: string, position: Position, newName: string): Promise<WorkspaceEdit | null> {
    try {
      return await invoke<WorkspaceEdit | null>('lsp_rename', {
        uri,
        position,
        new_name: newName,
      })
    } catch {
      return null
    }
  }

  // Format document
  async formatting(uri: string, options: FormattingOptions): Promise<TextEdit[] | null> {
    try {
      return await invoke<TextEdit[] | null>('lsp_formatting', { uri, options })
    } catch {
      return null
    }
  }

  // Get code actions
  async codeAction(uri: string, range: Range, context: { diagnostics: Diagnostic[] }): Promise<CodeActionResponse[] | null> {
    try {
      return await invoke<CodeActionResponse[] | null>('lsp_code_action', {
        uri,
        range,
        context: { ...context, triggerKind: 1 },
      })
    } catch {
      return null
    }
  }

  // Get document symbols
  async documentSymbols(uri: string): Promise<DocumentSymbol[] | null> {
    try {
      return await invoke<DocumentSymbol[] | null>('lsp_document_symbol', { uri })
    } catch {
      return null
    }
  }

  // Get completions
  async completion(uri: string, position: Position, context?: { triggerKind: number; triggerCharacter?: string }): Promise<CompletionList | null> {
    try {
      return await invoke<CompletionList | null>('lsp_completion', {
        uri,
        position,
        context,
      })
    } catch {
      return null
    }
  }

  // Get signature help
  async signatureHelp(uri: string, position: Position): Promise<SignatureHelp | null> {
    try {
      return await invoke<SignatureHelp | null>('lsp_signature_help', { uri, position })
    } catch {
      return null
    }
  }

  // Get diagnostics for a URI
  async getDiagnostics(uri: string): Promise<Diagnostic[]> {
    try {
      return await invoke<Diagnostic[]>('lsp_get_diagnostics', { uri })
    } catch {
      return []
    }
  }

  // Get all diagnostics
  async getAllDiagnostics(): Promise<Record<string, Diagnostic[]>> {
    try {
      return await invoke<Record<string, Diagnostic[]>>('lsp_get_all_diagnostics')
    } catch {
      return {}
    }
  }

  // Subscribe to diagnostics updates for a URI
  onDiagnostics(uri: string, callback: DiagnosticsListener): () => void {
    this.diagnosticsListeners.set(uri, callback)
    return () => this.diagnosticsListeners.delete(uri)
  }

  // Handle diagnostics notification from backend
  handleDiagnosticsNotification(notification: DiagnosticsNotification): void {
    const listener = this.diagnosticsListeners.get(notification.uri)
    if (listener) {
      listener(notification.diagnostics)
    }
  }

  // Shutdown LSP for a language
  async shutdown(languageId: string): Promise<void> {
    this.initializedLanguages.delete(languageId)
    return invoke<void>('lsp_shutdown', { language: languageId })
  }

  // Shutdown all LSP servers
  async shutdownAll(): Promise<void> {
    this.initializedLanguages.clear()
    return invoke<void>('lsp_shutdown_all')
  }

  // Cleanup timeouts
  cleanup() {
    for (const timeout of this.changeTimeouts.values()) {
      clearTimeout(timeout)
    }
    this.changeTimeouts.clear()
    this.pendingChanges.clear()
    this.diagnosticsListeners.clear()
  }
}

// Singleton instance
export const lspService = new LspService()

// Diagnostic severity constants
export const DiagnosticSeverity = {
  Error: 1,
  Warning: 2,
  Information: 3,
  Hint: 4,
} as const

// Completion item kinds (matching LSP spec)
export const CompletionItemKind = {
  Text: 1,
  Method: 2,
  Function: 3,
  Constructor: 4,
  Field: 5,
  Variable: 6,
  Class: 7,
  Interface: 8,
  Module: 9,
  Property: 10,
  Unit: 11,
  Value: 12,
  Enum: 13,
  Keyword: 14,
  Snippet: 15,
  Color: 16,
  File: 17,
  Reference: 18,
  Folder: 19,
  EnumMember: 20,
  Constant: 21,
  Struct: 22,
  Event: 23,
  Operator: 24,
  TypeParameter: 25,
} as const