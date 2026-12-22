import { useEffect, useRef, useState, useCallback } from 'react'
import Editor, { DiffEditor } from '@monaco-editor/react'
import { ArrowRight, Check, FileText, FileWarning, Loader2, Sparkles, X } from 'lucide-react'
import { useWorkspaceStore, OpenFile } from '../store/workspace'
import { useAIStore } from '../store/ai'
import { useUIStore } from '../store/ui'
import { useSettingsStore } from '../store/settings'
import { getBuiltinTheme, mixHexColors } from '../themes'
import {
  lspService,
  Diagnostic,
  DiagnosticSeverity,
  CompletionItemKind,
  Location,
} from '../services/lsp'
import { editorController } from '../services/editorController'
import { executeCommand } from '../services/commands'
import EditorTabBar from './EditorTabBar'

const MONACO_THEME = 'rustor-theme'
let globalProvidersRegistered = false

function pathToUri(path: string): string {
  const normalizedPath = path.replace(/\\/g, '/')
  return `file:///${normalizedPath.startsWith('/') ? normalizedPath.substring(1) : normalizedPath}`
}

function parseFallbackSymbols(monaco: any, model: any) {
  const symbols: any[] = []
  const lineCount = model.getLineCount?.() ?? 0
  const patterns: Array<{ regex: RegExp; kind: number }> = [
    { regex: /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?fn\s+([A-Za-z_][A-Za-z0-9_]*)/, kind: monaco.languages.SymbolKind.Function },
    { regex: /^\s*(?:pub(?:\([^)]*\))?\s+)?struct\s+([A-Za-z_][A-Za-z0-9_]*)/, kind: monaco.languages.SymbolKind.Struct },
    { regex: /^\s*(?:pub(?:\([^)]*\))?\s+)?enum\s+([A-Za-z_][A-Za-z0-9_]*)/, kind: monaco.languages.SymbolKind.Enum },
    { regex: /^\s*(?:pub(?:\([^)]*\))?\s+)?trait\s+([A-Za-z_][A-Za-z0-9_]*)/, kind: monaco.languages.SymbolKind.Interface },
    { regex: /^\s*impl(?:<[^>]*>)?\s+([A-Za-z_][A-Za-z0-9_:]*)/, kind: monaco.languages.SymbolKind.Class },
    { regex: /^\s*(?:async\s+)?def\s+([A-Za-z_][A-Za-z0-9_]*)/, kind: monaco.languages.SymbolKind.Function },
    { regex: /^\s*(?:export\s+)?class\s+([A-Za-z_][A-Za-z0-9_]*)/, kind: monaco.languages.SymbolKind.Class },
    { regex: /^\s*func\s+(?:\([^)]*\)\s*)?([A-Za-z_][A-Za-z0-9_]*)/, kind: monaco.languages.SymbolKind.Function },
    { regex: /^\s*(#{1,4})\s+(.+)$/, kind: monaco.languages.SymbolKind.String },
  ]

  for (let lineNumber = 1; lineNumber <= lineCount; lineNumber++) {
    const text = model.getLineContent(lineNumber)
    for (const { regex, kind } of patterns) {
      const m = text.match(regex)
      if (m) {
        const name = (m[2] ?? m[1]).trim()
        const range = new monaco.Range(lineNumber, 1, lineNumber, text.length + 1)
        symbols.push({
          name,
          detail: '',
          kind,
          tags: [],
          range,
          selectionRange: range,
        })
        break
      }
    }
  }
  return symbols
}

function findWordDefinitionInModel(monaco: any, model: any, word: string) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const defRegex = new RegExp(
    `\\b(?:fn|struct|enum|trait|type|const|static|mod|class|interface|function|def|func|let|var)\\s+${escaped}\\b`
  )
  const lineCount = model.getLineCount?.() ?? 0
  for (let lineNumber = 1; lineNumber <= lineCount; lineNumber++) {
    const line = model.getLineContent(lineNumber)
    const match = defRegex.exec(line)
    if (match) {
      const col = line.indexOf(word, match.index) + 1
      return {
        uri: model.uri,
        range: new monaco.Range(lineNumber, col, lineNumber, col + word.length),
      }
    }
  }
  return null
}

function registerMonacoProvidersOnce(monaco: any) {
  if (globalProvidersRegistered) return
  globalProvidersRegistered = true

  const getCurrentActiveFile = () => {
    const ws = useWorkspaceStore.getState?.()
    if (!ws?.activeFilePath) return null
    return ws.openFiles?.find(f => f.path === ws.activeFilePath) ?? null
  }

  monaco.languages.registerCompletionItemProvider('*', {
    triggerCharacters: ['.', ':', '<', '"', "'", '/', '@', '#', '(', '[', '{', '-'],
    provideCompletionItems: async (_model: any, position: any) => {
      const currentFile = getCurrentActiveFile()
      if (!currentFile || currentFile.isUntitled) return { suggestions: [] }

      const uri = pathToUri(currentFile.path)
      const lspPosition = { line: position.lineNumber - 1, character: position.column - 1 }
      try {
        const completionList = await lspService.completion(uri, lspPosition)
        if (!completionList) return { suggestions: [] }

        const suggestions = completionList.items.map((item: any) => ({
          label: item.label,
          kind: item.kind || CompletionItemKind.Text,
          detail: item.detail,
          documentation: item.documentation
            ? {
                value:
                  typeof item.documentation === 'string'
                    ? item.documentation
                    : item.documentation.value,
                isTrusted: true,
              }
            : undefined,
          insertText: item.insertText || item.label,
          insertTextRules:
            item.insertTextFormat === 2
              ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet
              : undefined,
          sortText: item.sortText,
          filterText: item.filterText,
        }))
        return { suggestions }
      } catch {
        return { suggestions: [] }
      }
    },
  })

  monaco.languages.registerHoverProvider('*', {
    provideHover: async (_model: any, position: any) => {
      const currentFile = getCurrentActiveFile()
      if (!currentFile || currentFile.isUntitled) return null

      const uri = pathToUri(currentFile.path)
      const lspPosition = { line: position.lineNumber - 1, character: position.column - 1 }
      try {
        const hover = await lspService.hover(uri, lspPosition)
        if (!hover || !hover.contents) return null
        const contents = Array.isArray(hover.contents) ? hover.contents : [hover.contents]
        return {
          contents: contents.map(c => (typeof c === 'string' ? { value: c } : c)),
        }
      } catch {
        return null
      }
    },
  })

  const resolveDefinition = async (model: any, position: any) => {
    const currentFile = getCurrentActiveFile()
    if (currentFile && !currentFile.isUntitled) {
      const uri = pathToUri(currentFile.path)
      const lspPosition = { line: position.lineNumber - 1, character: position.column - 1 }
      try {
        const result = await lspService.definition(uri, lspPosition)
        if (result) {
          const locations = Array.isArray(result) ? result : [result]
          if (locations.length > 0) {
            return locations.map((loc: Location) => ({
              uri: monaco.Uri.parse(loc.uri),
              range: {
                startLineNumber: loc.range.start.line + 1,
                startColumn: loc.range.start.character + 1,
                endLineNumber: loc.range.end.line + 1,
                endColumn: loc.range.end.character + 1,
              },
            }))
          }
        }
      } catch {
        // Fallback below
      }
    }

    const wordInfo = model.getWordAtPosition?.(position)
    if (!wordInfo?.word) return null
    return findWordDefinitionInModel(monaco, model, wordInfo.word)
  }

  monaco.languages.registerDefinitionProvider('*', {
    provideDefinition: resolveDefinition,
  })

  monaco.languages.registerDeclarationProvider?.('*', {
    provideDeclaration: resolveDefinition,
  })

  monaco.languages.registerReferenceProvider?.('*', {
    provideReferences: async (model: any, position: any) => {
      const currentFile = getCurrentActiveFile()
      if (currentFile && !currentFile.isUntitled) {
        const uri = pathToUri(currentFile.path)
        const lspPosition = { line: position.lineNumber - 1, character: position.column - 1 }
        try {
          const locations = await lspService.references(uri, lspPosition, true)
          if (locations && locations.length > 0) {
            return locations.map((loc: Location) => ({
              uri: monaco.Uri.parse(loc.uri),
              range: {
                startLineNumber: loc.range.start.line + 1,
                startColumn: loc.range.start.character + 1,
                endLineNumber: loc.range.end.line + 1,
                endColumn: loc.range.end.character + 1,
              },
            }))
          }
        } catch {
          // Fallback below
        }
      }

      const wordInfo = model.getWordAtPosition?.(position)
      if (!wordInfo?.word) return []
      const matches = model.findMatches?.(wordInfo.word, false, false, true, null, false) ?? []
      return matches.map((m: any) => ({
        uri: model.uri,
        range: m.range,
      }))
    },
  })

  // Fallback symbol outline for languages without built-in Monaco workers
  for (const lang of ['rust', 'python', 'go', 'c', 'cpp', 'java', 'shell', 'powershell', 'markdown']) {
    monaco.languages.registerDocumentSymbolProvider?.(lang, {
      provideDocumentSymbols: async (model: any) => parseFallbackSymbols(monaco, model),
    })
  }
}

interface EditorProps {
  file?: OpenFile
  onSave?: (path: string, content: string) => Promise<void>
  onClose?: (path: string) => void
}

export function EditorComponent({ file, onSave, onClose }: EditorProps) {
  const workspace = useWorkspaceStore()
  const {
    openFiles,
    activeFilePath,
    setActiveFile,
    updateFileContent,
    setFileCursorPosition,
    closeFile,
    saveFile,
  } = workspace
  const { mergedSettings } = useSettingsStore()
  const [editorInstance, setEditorInstance] = useState<any>(null)
  const [monacoInstance, setMonacoInstance] = useState<any>(null)
  const [, setDiagnostics] = useState<Diagnostic[]>([])
  const activeFilePathRef = useRef(activeFilePath)

  // Inline AI Edit (Ctrl+K) state
  const [inlineEdit, setInlineEdit] = useState<{
    startLine: number
    endLine: number
    selectedCode: string
    beforeContext: string
    afterContext: string
  } | null>(null)
  const [inlinePrompt, setInlinePrompt] = useState('')
  const [inlineBusy, setInlineBusy] = useState(false)
  const [inlineError, setInlineError] = useState<string | null>(null)
  const inlineInputRef = useRef<HTMLInputElement>(null)
  const aiProvider = useAIStore(s => s.provider)
  const aiSelectedModel = useAIStore(s => s.selectedModelByProvider[s.provider] ?? '')

  const storeActiveFile = openFiles.find(f => f.path === activeFilePath) ?? null
  const activeFile: OpenFile | null = file ?? storeActiveFile

  useEffect(() => {
    activeFilePathRef.current = activeFilePath
    setInlineEdit(null)
    setInlineError(null)
  }, [activeFilePath])

  const openInlineEditBar = useCallback(() => {
    if (!activeFile || activeFile.isBinary) return
    const editor = editorInstance ?? editorController.getEditor()
    const model = editor?.getModel?.()
    const lines = (model?.getValue?.() ?? activeFile.content).split('\n')
    let startLine = 1
    let endLine = Math.max(1, lines.length)

    const sel = editor?.getSelection?.()
    if (sel) {
      if (sel.isEmpty?.()) {
        startLine = sel.startLineNumber
        endLine = sel.startLineNumber
      } else {
        startLine = sel.startLineNumber
        endLine =
          sel.endColumn === 1 && sel.endLineNumber > sel.startLineNumber
            ? sel.endLineNumber - 1
            : sel.endLineNumber
      }
    } else if (activeFile.cursorPosition?.line) {
      startLine = activeFile.cursorPosition.line
      endLine = activeFile.cursorPosition.line
    }

    startLine = Math.max(1, Math.min(startLine, lines.length || 1))
    endLine = Math.max(startLine, Math.min(endLine, lines.length || 1))

    const selectedCode = lines.slice(startLine - 1, endLine).join('\n')
    const beforeContext = lines.slice(Math.max(0, startLine - 26), startLine - 1).join('\n')
    const afterContext = lines.slice(endLine, Math.min(lines.length, endLine + 25)).join('\n')

    setInlineEdit({ startLine, endLine, selectedCode, beforeContext, afterContext })
    setInlinePrompt('')
    setInlineError(null)
    setTimeout(() => inlineInputRef.current?.focus(), 20)
  }, [activeFile, editorInstance])

  useEffect(() => {
    const handler = () => openInlineEditBar()
    window.addEventListener('rustor:inline-edit', handler)
    return () => window.removeEventListener('rustor:inline-edit', handler)
  }, [openInlineEditBar])

  const submitInlineEdit = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!inlineEdit || !activeFile || !inlinePrompt.trim() || inlineBusy) return
    setInlineBusy(true)
    setInlineError(null)
    try {
      const replacement = await useAIStore.getState().runInlineEdit({
        code: inlineEdit.selectedCode,
        instruction: inlinePrompt.trim(),
        languageId: activeFile.languageId,
        fileName: activeFile.name,
        beforeContext: inlineEdit.beforeContext,
        afterContext: inlineEdit.afterContext,
      })

      const originalContent = activeFile.content
      const lines = originalContent.split('\n')
      const nextLines = [
        ...lines.slice(0, inlineEdit.startLine - 1),
        ...replacement.split('\n'),
        ...lines.slice(inlineEdit.endLine),
      ]
      const updatedContent = nextLines.join('\n')

      if (!activeFile.isUntitled) {
        await workspace.writeFile(activeFile.path, updatedContent)
      }
      updateFileContent(activeFile.path, updatedContent)
      if (!activeFile.isUntitled) {
        workspace.markFileDirty(activeFile.path, false)
      }
      workspace.setFileAIState(activeFile.path, 'pending-review', originalContent)
      setInlineEdit(null)
      setInlinePrompt('')
    } catch (err) {
      setInlineError(err instanceof Error ? err.message : String(err))
    } finally {
      setInlineBusy(false)
    }
  }

  // Sync breakpoint decorations and read-only mode when switching active file
  useEffect(() => {
    if (activeFilePath) {
      editorController.syncBreakpointDecorations(activeFilePath)
    }
    if (editorInstance && activeFile) {
      editorInstance.updateOptions?.({
        readOnly: Boolean(activeFile.isBinary),
      })
      if (activeFile.cursorPosition) {
        const currentPos = editorInstance.getPosition?.()
        if (
          !currentPos ||
          currentPos.lineNumber !== activeFile.cursorPosition.line ||
          currentPos.column !== activeFile.cursorPosition.column
        ) {
          editorInstance.setPosition?.({
            lineNumber: activeFile.cursorPosition.line,
            column: activeFile.cursorPosition.column,
          })
        }
      }
    }
  }, [activeFilePath, activeFile?.isBinary, editorInstance])

  // Auto Save support when File > Auto Save is enabled
  useEffect(() => {
    const autoSaveMode = mergedSettings?.files?.autoSave ?? 'off'
    const delay = mergedSettings?.files?.autoSaveDelay ?? 1000
    if (autoSaveMode !== 'afterDelay') return
    if (!activeFile || !activeFile.isDirty || activeFile.isUntitled || activeFile.isBinary) return

    const timer = setTimeout(() => {
      if (onSave) {
        void onSave(activeFile.path, activeFile.content)
      } else {
        void saveFile(activeFile.path)
      }
    }, Math.max(250, delay))

    return () => clearTimeout(timer)
  }, [
    activeFile?.path,
    activeFile?.content,
    activeFile?.isDirty,
    activeFile?.isUntitled,
    activeFile?.isBinary,
    mergedSettings?.files?.autoSave,
    mergedSettings?.files?.autoSaveDelay,
    onSave,
    saveFile,
  ])

  const selectedTheme = getBuiltinTheme(mergedSettings?.workbench?.theme)
  const applyMonacoTheme = useCallback(
    (monaco: any) => {
      const isDark = selectedTheme.type === 'dark'
      const fg = selectedTheme.colors['editor.foreground']
      const bg = selectedTheme.colors['editor.background']
      const accent = selectedTheme.colors['tab.activeBorder']
      const muted = mixHexColors(fg, bg, 0.6)
      const keyword = isDark ? '#c586c0' : '#af00db'
      const string = isDark ? '#ce9178' : '#a31515'
      const comment = isDark ? '#6a9955' : '#008000'
      const number = isDark ? '#b5cea8' : '#098658'
      const functionColor = isDark ? '#dcdcaa' : '#795e26'
      const type = isDark ? '#4ec9b0' : '#267f99'
      const variable = isDark ? '#9cdcfe' : '#001080'
      const operator = isDark ? '#d4d4d4' : '#333333'
      const punctuation = isDark ? '#d4d4d4' : '#333333'
      const regex = isDark ? '#d16969' : '#e43c3c'

      monaco.editor.defineTheme(MONACO_THEME, {
        base: isDark ? 'vs-dark' : 'vs',
        inherit: true,
        rules: [
          { token: 'comment', foreground: comment, fontStyle: 'italic' },
          { token: 'keyword', foreground: keyword, fontStyle: 'bold' },
          { token: 'keyword.control', foreground: keyword, fontStyle: 'bold' },
          { token: 'keyword.operator', foreground: operator },
          { token: 'keyword.other', foreground: keyword },
          { token: 'string', foreground: string },
          { token: 'string.quoted', foreground: string },
          { token: 'string.interpolated', foreground: string },
          { token: 'string.regexp', foreground: regex },
          { token: 'number', foreground: number },
          { token: 'number.hex', foreground: number },
          { token: 'number.float', foreground: number },
          { token: 'function', foreground: functionColor },
          { token: 'function.call', foreground: functionColor },
          { token: 'function.method', foreground: functionColor },
          { token: 'function.method.call', foreground: functionColor },
          { token: 'variable', foreground: variable },
          { token: 'variable.parameter', foreground: variable, fontStyle: 'italic' },
          { token: 'variable.other', foreground: variable },
          { token: 'variable.builtin', foreground: keyword },
          { token: 'type', foreground: type },
          { token: 'type.builtin', foreground: type },
          { token: 'type.custom', foreground: type },
          { token: 'class', foreground: type },
          { token: 'class.name', foreground: type },
          { token: 'interface', foreground: type },
          { token: 'interface.name', foreground: type },
          { token: 'enum', foreground: type },
          { token: 'enumMember', foreground: variable },
          { token: 'namespace', foreground: type },
          { token: 'module', foreground: type },
          { token: 'property', foreground: variable },
          { token: 'property.object', foreground: variable },
          { token: 'parameter', foreground: variable, fontStyle: 'italic' },
          { token: 'attribute', foreground: functionColor },
          { token: 'decorator', foreground: functionColor },
          { token: 'tag', foreground: keyword },
          { token: 'tag.attribute', foreground: string },
          { token: 'tag.attribute.value', foreground: string },
          { token: 'operator', foreground: operator },
          { token: 'punctuation', foreground: punctuation },
          { token: 'punctuation.bracket', foreground: punctuation },
          { token: 'punctuation.delimiter', foreground: punctuation },
          { token: 'constant', foreground: keyword },
          { token: 'constant.builtin', foreground: keyword },
          { token: 'constant.language', foreground: keyword },
          { token: 'macro', foreground: functionColor },
          { token: 'label', foreground: variable },
          { token: 'preprocessor', foreground: keyword },
          { token: 'invalid', foreground: '#f44747' },
          { token: 'invalid.deprecated', foreground: muted, fontStyle: 'strikethrough' },
        ],
        colors: {
          'editor.background': bg,
          'editor.foreground': fg,
          'editorLineNumber.foreground': muted,
          'editorLineNumber.activeForeground': fg,
          'editorCursor.foreground': accent,
          'editorSelection.background': isDark ? '#264f78' : '#add6ff',
          'editorSelection.foreground': fg,
          'editor.findMatchBackground': isDark ? '#515c6a' : '#f3f500',
          'editor.findMatchHighlightBackground': '#ea5c0055',
          'editorHoverWidget.background': isDark ? '#252526' : '#f3f3f3',
          'editorHoverWidget.border': isDark ? '#454545' : '#e1e1e1',
          'editorSuggestWidget.background': isDark ? '#252526' : '#f3f3f3',
          'editorSuggestWidget.border': isDark ? '#454545' : '#e1e1e1',
          'editorSuggestWidget.selectedBackground': isDark ? '#094771' : '#e8f2fe',
          'editorSuggestWidget.highlightForeground': accent,
          'editorWidget.background': isDark ? '#252526' : '#f3f3f3',
          'editorWidget.border': isDark ? '#454545' : '#e1e1e1',
          'editorBracketMatch.background': isDark ? '#003f66' : '#d0e8ff',
          'editorBracketMatch.border': accent,
          'editorIndentGuide.background': isDark ? '#404040' : '#d4d4d4',
          'editorIndentGuide.activeBackground': accent,
          'minimap.background': bg,
          'scrollbarSlider.background': isDark ? '#424242' : '#c1c1c1',
          'scrollbarSlider.hoverBackground': isDark ? '#4e4e4e' : '#a8a8a8',
          'scrollbarSlider.activeBackground': isDark ? '#5a5a5a' : '#9e9e9e',
        },
      })
      monaco.editor.setTheme(MONACO_THEME)
    },
    [selectedTheme]
  )

  const updateDiagnostics = useCallback(
    async (filePath: string, monaco: any) => {
      if (filePath.startsWith('untitled:')) return
      const uri = pathToUri(filePath)
      const diags = await lspService.getDiagnostics(uri)
      if (diags && editorInstance?.getModel()) {
        const markers = diags.map(d => ({
          severity:
            d.severity === DiagnosticSeverity.Error
              ? monaco.MarkerSeverity.Error
              : d.severity === DiagnosticSeverity.Warning
                ? monaco.MarkerSeverity.Warning
                : d.severity === DiagnosticSeverity.Information
                  ? monaco.MarkerSeverity.Info
                  : monaco.MarkerSeverity.Hint,
          startLineNumber: d.range.start.line + 1,
          startColumn: d.range.start.character + 1,
          endLineNumber: d.range.end.line + 1,
          endColumn: d.range.end.character + 1,
          message: d.message,
          source: 'LSP',
        }))
        monaco.editor.setModelMarkers(editorInstance.getModel(), 'lsp', markers)
        setDiagnostics(diags)
      }
    },
    [editorInstance]
  )

  useEffect(() => {
    if (editorInstance && monacoInstance && activeFilePath) {
      void updateDiagnostics(activeFilePath, monacoInstance)
    }
  }, [editorInstance, monacoInstance, activeFilePath, updateDiagnostics])

  useEffect(() => {
    if (monacoInstance) {
      applyMonacoTheme(monacoInstance)
    }
  }, [monacoInstance, applyMonacoTheme])

  // Live-sync editor settings whenever Settings change
  useEffect(() => {
    if (!editorInstance || !mergedSettings?.editor) return
    const editorCfg = mergedSettings.editor
    editorInstance.updateOptions?.({
      fontSize: editorCfg.fontSize,
      fontFamily: editorCfg.fontFamily,
      lineHeight: editorCfg.lineHeight,
      tabSize: editorCfg.tabSize,
      insertSpaces: editorCfg.insertSpaces,
      wordWrap: editorCfg.wordWrap,
      minimap: { enabled: editorCfg.minimapEnabled },
      lineNumbers: editorCfg.lineNumbers,
    })
  }, [editorInstance, mergedSettings?.editor])

  const handleEditorMount = useCallback(
    (editor: any, monaco: any) => {
      setEditorInstance(editor)
      setMonacoInstance(monaco)
      applyMonacoTheme(monaco)
      registerMonacoProvidersOnce(monaco)
      editorController.register(editor, monaco)

      // Only unregister when Monaco genuinely disposes this instance (StrictMode-safe!)
      editor.onDidDispose?.(() => {
        editorController.unregister(editor)
      })

      if (activeFile?.cursorPosition) {
        const position = {
          lineNumber: activeFile.cursorPosition.line,
          column: activeFile.cursorPosition.column,
        }
        editor.setPosition(position)
        editor.revealPositionInCenter(position)
      }

      editor.onDidChangeCursorPosition(
        ({ position }: { position: { lineNumber: number; column: number } }) => {
          const currentPath = activeFilePathRef.current
          if (currentPath) {
            setFileCursorPosition?.(currentPath, {
              line: position.lineNumber,
              column: position.column,
            })
          }
        }
      )

      editor.onMouseDown?.((event: any) => {
        if (
          event?.target?.type === monaco.editor?.MouseTargetType?.GUTTER_GLYPH_MARGIN &&
          event?.target?.position?.lineNumber
        ) {
          editorController.toggleBreakpoint(event.target.position.lineNumber)
        }
      })

      // Bind Ctrl+K / Cmd+K inside Monaco for AI Inline Edit
      if (monaco?.KeyMod?.CtrlCmd && monaco?.KeyCode?.KeyK) {
        editor.addCommand?.(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyK, () => {
          window.dispatchEvent(new CustomEvent('rustor:inline-edit'))
        })
      }

      const editorCfg = mergedSettings?.editor
      editor.updateOptions({
        readOnly: Boolean(activeFile?.isBinary),
        fontSize: editorCfg?.fontSize ?? 14,
        fontFamily:
          editorCfg?.fontFamily ?? "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
        lineHeight: editorCfg?.lineHeight ?? 22,
        tabSize: editorCfg?.tabSize ?? 4,
        insertSpaces: editorCfg?.insertSpaces ?? true,
        detectIndentation: editorCfg?.detectIndentation ?? true,
        wordWrap: editorCfg?.wordWrap ?? 'on',
        wrappingStrategy: 'advanced',
        minimap: {
          enabled: editorCfg?.minimapEnabled ?? true,
          side: 'right',
          showSlider: 'always',
          renderCharacters: false,
          maxColumn: 120,
        },
        lineNumbers: editorCfg?.lineNumbers ?? 'on',
        renderLineHighlight: 'all',
        scrollBeyondLastLine: false,
        smoothScrolling: editorCfg?.smoothScrolling ?? true,
        cursorBlinking: editorCfg?.cursorBlinking ?? 'phase',
        cursorSmoothCaretAnimation: editorCfg?.cursorSmoothCaretAnimation ?? 'on',
        automaticLayout: true,
        bracketPairColorization: { enabled: editorCfg?.bracketPairColorization ?? true },
        guides: {
          bracketPairs: editorCfg?.guidesBracketPairs ?? 'active',
          indentation: editorCfg?.guidesIndentation ?? true,
        },
        renderWhitespace: editorCfg?.renderWhitespace ?? 'selection',
        renderControlCharacters: editorCfg?.renderControlCharacters ?? true,
        folding: editorCfg?.folding ?? true,
        showFoldingControls: editorCfg?.showFoldingControls ?? 'always',
        matchBrackets: editorCfg?.matchBrackets ?? 'always',
        autoClosingBrackets: editorCfg?.autoClosingBrackets ?? 'always',
        autoClosingQuotes: editorCfg?.autoClosingQuotes ?? 'always',
        formatOnPaste: editorCfg?.formatOnPaste ?? true,
        formatOnType: editorCfg?.formatOnType ?? true,
        glyphMargin: editorCfg?.glyphMargin ?? true,
        lineDecorationsWidth: 10,
        overviewRulerLanes: editorCfg?.overviewRulerLanes ?? 3,
        overviewRulerBorder: editorCfg?.overviewRulerBorder ?? false,
        lightbulb: { enabled: true },
      })
    },
    [activeFile, setFileCursorPosition, applyMonacoTheme, mergedSettings?.editor]
  )

  const handleEditorChange = useCallback(
    (value: string | undefined) => {
      const currentPath = activeFilePathRef.current
      if (value !== undefined && currentPath && activeFile && !activeFile.isBinary) {
        if (value !== activeFile.content) {
          updateFileContent(currentPath, value)
        }
      }
    },
    [activeFile, updateFileContent]
  )

  const handleCloseTab = useCallback(
    (path: string) => {
      if (onClose) {
        onClose(path)
      } else {
        void closeFile(path)
      }
    },
    [closeFile, onClose]
  )

  if (!activeFile) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center bg-primary text-foreground-muted">
        <FileText className="w-12 h-12 mb-3 opacity-30" />
        <p className="text-sm">No file opened</p>
      </div>
    )
  }

  const showBinaryWarning = Boolean(activeFile.isBinary && !activeFile.forceTextOpen)

  return (
    <div className="flex flex-col h-full min-w-0" data-testid="editor">
      <EditorTabBar
        openFiles={openFiles}
        activeFilePath={activeFilePath}
        onSelectTab={setActiveFile}
        onCloseTab={handleCloseTab}
        onRun={
          activeFile.isBinary
            ? undefined
            : () => {
                void executeCommand('run.runWithoutDebugging')
              }
        }
      />

      <div className="flex-1 flex flex-col relative min-h-0 min-w-0">
        {inlineEdit && (
          <div
            data-testid="ai-inline-edit-bar"
            className="absolute left-1/2 top-3 z-30 w-[min(560px,calc(100%-24px))] -translate-x-1/2 rounded-xl border border-[#3a4b68] bg-[#1c212b]/95 p-2.5 shadow-2xl backdrop-blur"
          >
            <form onSubmit={e => void submitInlineEdit(e)} className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-[#a8c7fa]" />
              <span className="shrink-0 rounded bg-[#283347] px-1.5 py-0.5 font-mono text-[10.5px] text-[#9ed0ff]">
                {inlineEdit.startLine === inlineEdit.endLine
                  ? `Ln ${inlineEdit.startLine}`
                  : `Ln ${inlineEdit.startLine}–${inlineEdit.endLine}`}
              </span>
              <input
                ref={inlineInputRef}
                type="text"
                value={inlinePrompt}
                disabled={inlineBusy}
                onChange={e => setInlinePrompt(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Escape') {
                    e.preventDefault()
                    setInlineEdit(null)
                    editorInstance?.focus?.()
                  }
                }}
                placeholder="Edit code with AI... (Enter to generate, Esc to cancel)"
                aria-label="Inline AI Edit Prompt"
                className="min-w-0 flex-1 bg-transparent text-xs text-[#ececec] placeholder:text-[#848d9c] outline-none disabled:opacity-60"
              />
              {aiSelectedModel && (
                <span
                  title={`${aiProvider}: ${aiSelectedModel}`}
                  className="hidden sm:inline-block max-w-[120px] truncate rounded bg-[#252b36] px-1.5 py-0.5 font-mono text-[10px] text-[#9aa3b2]"
                >
                  {aiSelectedModel.split('/').pop()}
                </span>
              )}
              <button
                type="submit"
                disabled={!inlinePrompt.trim() || inlineBusy}
                aria-label="Generate Inline Edit"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#2e7cf6] text-white hover:bg-[#3d88ff] disabled:opacity-40 transition-colors"
              >
                {inlineBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                aria-label="Close Inline Edit"
                onClick={() => {
                  setInlineEdit(null)
                  editorInstance?.focus?.()
                }}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[#9aa3b2] hover:bg-[#2c3340] hover:text-white transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </form>
            {inlineError && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#ff6b6b]/35 bg-[#ff6b6b]/10 px-2.5 py-1.5 text-[11px] text-[#ff9b9b]">
                <span className="truncate">{inlineError}</span>
                <button
                  type="button"
                  onClick={() => {
                    useUIStore.getState().setAIChatOpen(true)
                    setInlineEdit(null)
                  }}
                  className="shrink-0 font-medium text-[#a8c7fa] hover:underline"
                >
                  Open AI Chat
                </button>
              </div>
            )}
          </div>
        )}

        {(activeFile.aiStatus === 'creating' || activeFile.aiStatus === 'editing') && (
          <div className="flex items-center gap-2 border-b border-[#2e7cf6]/30 bg-[#142033] px-3 py-1.5 text-[11.5px] text-[#9ed0ff] shrink-0">
            <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
            <span className="font-medium">
              {activeFile.aiStatus === 'creating'
                ? `AI is creating ${activeFile.name}...`
                : `AI is editing ${activeFile.name}...`}
            </span>
          </div>
        )}

        {activeFile.aiStatus === 'pending-review' && activeFile.aiOriginalContent !== undefined && (
          <div
            data-testid="ai-diff-review-bar"
            className="flex items-center justify-between gap-2 border-b border-[#3fd4a5]/30 bg-[#15241e] px-3 py-1.5 text-[11.5px] text-[#c7f5e4] shrink-0"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="h-3.5 w-3.5 text-[#3fd4a5] shrink-0" />
              <span className="truncate font-medium">
                Review AI changes to {activeFile.name}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void workspace.acceptAIFileChanges(activeFile.path)}
                className="flex items-center gap-1 rounded bg-[#1f7a57] px-2.5 py-0.5 text-[11px] font-medium text-white hover:bg-[#259168] transition-colors"
              >
                <Check className="h-3 w-3" />
                <span>Accept</span>
              </button>
              <button
                type="button"
                onClick={() => void workspace.rejectAIFileChanges(activeFile.path)}
                className="flex items-center gap-1 rounded border border-[#4a4a4a] bg-[#2a2a2a] px-2.5 py-0.5 text-[11px] font-medium text-[#e0e0e0] hover:bg-[#3a3a3a] transition-colors"
              >
                <X className="h-3 w-3" />
                <span>Reject</span>
              </button>
            </div>
          </div>
        )}

        {showBinaryWarning ? (
          <div className="flex-1 flex flex-col items-center justify-center bg-primary p-8 text-center">
            <FileWarning className="w-12 h-12 mb-3 text-warning opacity-80" />
            <p className="text-sm font-medium text-foreground mb-1">
              {activeFile.name} is a binary file
            </p>
            <p className="text-xs text-foreground-muted max-w-md mb-5">
              The file is not displayed in the text editor because it is either binary or uses an
              unsupported binary format.
            </p>
            <button
              type="button"
              onClick={() => workspace.allowBinaryTextOpen?.(activeFile.path)}
              className="px-3.5 py-1.5 text-xs font-medium rounded bg-tertiary border border-border text-foreground hover:bg-hover transition-colors"
            >
              Open Anyway (Read-Only)
            </button>
          </div>
        ) : activeFile.aiStatus === 'pending-review' &&
          activeFile.aiOriginalContent !== undefined ? (
          <div className="flex-1 w-full min-w-0 min-h-0" data-testid="monaco-diff-editor">
            <DiffEditor
              height="100%"
              width="100%"
              original={activeFile.aiOriginalContent}
              modified={activeFile.content}
              language={activeFile.languageId}
              theme={MONACO_THEME}
              options={{
                readOnly: true,
                renderSideBySide: true,
                automaticLayout: true,
                scrollBeyondLastLine: false,
                minimap: { enabled: false },
              }}
            />
          </div>
        ) : (
          <div className="flex-1 w-full min-w-0 min-h-0" data-testid="monaco-editor">
            <Editor
              height="100%"
              width="100%"
              path={activeFile.path}
              defaultLanguage={activeFile.languageId}
              language={activeFile.languageId}
              defaultValue={activeFile.content.replace(/\0/g, '\uFFFD')}
              theme={MONACO_THEME}
              onMount={handleEditorMount}
              onChange={handleEditorChange}
            />
          </div>
        )}
      </div>
    </div>
  )
}

export { EditorComponent as Editor }
export default EditorComponent
