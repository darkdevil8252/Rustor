import { lspService } from './lsp'
import { useWorkspaceStore } from '../store/workspace'
import { useSettingsStore } from '../store/settings'

type Listener = () => void

function basicFormatCode(source: string, tabSize: number, insertSpaces: boolean): string {
  const indentUnit = insertSpaces ? ' '.repeat(Math.max(1, tabSize)) : '\t'
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  const formatted: string[] = []

  for (const rawLine of lines) {
    const trimmedRight = rawLine.replace(/[ \t]+$/g, '')
    if (!trimmedRight) {
      formatted.push('')
      continue
    }
    if (insertSpaces) {
      const leadingMatch = trimmedRight.match(/^[ \t]+/)
      if (leadingMatch) {
        const expanded = leadingMatch[0].replace(/\t/g, indentUnit)
        formatted.push(expanded + trimmedRight.slice(leadingMatch[0].length))
        continue
      }
    }
    formatted.push(trimmedRight)
  }

  let result = formatted.join('\n').replace(/\n{4,}/g, '\n\n\n')
  if (result.length > 0 && !result.endsWith('\n')) {
    result += '\n'
  }
  return result
}

class EditorController {
  private editor: any = null
  private monaco: any = null
  private listeners = new Set<Listener>()
  private breakpointsByFile = new Map<string, Set<number>>()
  private decorationIdsByFile = new Map<string, string[]>()
  private aiDecorationIdsByFile = new Map<string, string[]>()

  register(editor: any, monaco: any): void {
    this.editor = editor
    this.monaco = monaco
    this.syncBreakpointDecorations()
    this.notify()
  }

  unregister(editor?: any): void {
    if (!editor || this.editor === editor) {
      this.editor = null
      this.monaco = null
      this.notify()
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener()
    }
  }

  hasActiveEditor(): boolean {
    return Boolean(this.editor && this.editor.getModel?.())
  }

  getEditor(): any {
    return this.editor
  }

  focus(): void {
    this.editor?.focus?.()
  }

  private runMonacoAction(actionId: string, fallbackTrigger?: string): void {
    if (!this.editor) return
    this.editor.focus?.()
    const action = this.editor.getAction?.(actionId)
    if (action) {
      void action.run()
      return
    }
    this.editor.trigger?.('menu', fallbackTrigger || actionId, null)
  }

  undo(): void {
    if (!this.editor) return
    this.editor.focus?.()
    const model = this.editor.getModel?.()
    if (model?.undo) {
      model.undo()
    } else {
      this.editor.trigger?.('menu', 'undo', null)
    }
  }

  redo(): void {
    if (!this.editor) return
    this.editor.focus?.()
    const model = this.editor.getModel?.()
    if (model?.redo) {
      model.redo()
    } else {
      this.editor.trigger?.('menu', 'redo', null)
    }
  }

  async cut(): Promise<void> {
    if (!this.editor) return
    this.editor.focus?.()
    const model = this.editor.getModel?.()
    const selection = this.editor.getSelection?.()
    if (!model || !selection) return

    let targetRange = selection
    if (selection.isEmpty()) {
      const line = selection.startLineNumber
      const lineCount = model.getLineCount()
      const maxCol = model.getLineMaxColumn(line)
      targetRange = this.monaco
        ? new this.monaco.Range(
            line,
            1,
            line < lineCount ? line + 1 : line,
            line < lineCount ? 1 : maxCol
          )
        : selection
    }

    const selectedText = model.getValueInRange(targetRange)
    if (selectedText && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(selectedText)
      } catch {
        // Fallback below
      }
    }
    this.editor.pushUndoStop?.()
    this.editor.executeEdits?.('menu-cut', [
      { range: targetRange, text: '', forceMoveMarkers: true },
    ])
    this.editor.pushUndoStop?.()
  }

  async copy(): Promise<void> {
    if (!this.editor) return
    this.editor.focus?.()
    const model = this.editor.getModel?.()
    const selection = this.editor.getSelection?.()
    if (!model || !selection) return

    const text = selection.isEmpty()
      ? model.getLineContent(selection.startLineNumber) + '\n'
      : model.getValueInRange(selection)

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
    } else {
      this.runMonacoAction('editor.action.clipboardCopyAction')
    }
  }

  async paste(): Promise<void> {
    if (!this.editor) return
    this.editor.focus?.()
    if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
      try {
        const text = await navigator.clipboard.readText()
        const selections =
          this.editor.getSelections?.() || [this.editor.getSelection?.()].filter(Boolean)
        if (selections.length > 0) {
          this.editor.pushUndoStop?.()
          this.editor.executeEdits?.(
            'menu-paste',
            selections.map((range: any) => ({ range, text, forceMoveMarkers: true }))
          )
          this.editor.pushUndoStop?.()
          return
        }
      } catch {
        // Fallback to Monaco paste trigger
      }
    }
    this.runMonacoAction('editor.action.clipboardPasteAction', 'paste')
  }

  find(): void {
    this.runMonacoAction('actions.find')
  }

  replace(): void {
    this.runMonacoAction('editor.action.startFindReplaceAction')
  }

  toggleLineComment(): void {
    this.runMonacoAction('editor.action.commentLine')
  }

  toggleBlockComment(): void {
    this.runMonacoAction('editor.action.blockComment')
  }

  async formatDocument(): Promise<void> {
    if (!this.editor) return
    this.editor.focus?.()
    const model = this.editor.getModel?.()
    if (!model) return

    const before = model.getValue()

    // 1. Built-in Monaco language formatter (TS/JS/JSON/CSS/HTML)
    const action = this.editor.getAction?.('editor.action.formatDocument')
    if (action) {
      await action.run()
    }

    if (model.getValue() !== before) return

    // 2. External LSP formatting if available
    const state = useWorkspaceStore.getState?.()
    const activePath = state?.activeFilePath
    const activeFile = state?.openFiles?.find(f => f.path === activePath)
    const editorCfg = useSettingsStore.getState?.()?.mergedSettings?.editor
    const tabSize = editorCfg?.tabSize ?? 4
    const insertSpaces = editorCfg?.insertSpaces ?? true

    if (activeFile && !activeFile.isUntitled && this.monaco) {
      const normalized = activeFile.path.replace(/\\/g, '/')
      const uri = `file:///${normalized.startsWith('/') ? normalized.slice(1) : normalized}`
      const edits = await lspService
        .formatting(uri, { tabSize, insertSpaces })
        .catch(() => null)
      if (edits && edits.length > 0) {
        this.editor.pushUndoStop?.()
        this.editor.executeEdits?.(
          'lsp-format',
          edits.map(edit => ({
            range: new this.monaco.Range(
              edit.range.start.line + 1,
              edit.range.start.character + 1,
              edit.range.end.line + 1,
              edit.range.end.character + 1
            ),
            text: edit.newText,
          }))
        )
        this.editor.pushUndoStop?.()
        return
      }
    }

    // 3. Built-in whitespace & indentation normalization fallback
    const formatted = basicFormatCode(before, tabSize, insertSpaces)
    if (formatted !== before && model.getFullModelRange) {
      this.editor.pushUndoStop?.()
      this.editor.executeEdits?.('fallback-format', [
        { range: model.getFullModelRange(), text: formatted },
      ])
      this.editor.pushUndoStop?.()
    }
  }

  selectAll(): void {
    if (!this.editor) return
    this.editor.focus?.()
    const model = this.editor.getModel?.()
    if (model?.getFullModelRange) {
      this.editor.setSelection(model.getFullModelRange())
    } else {
      this.runMonacoAction('editor.action.selectAll')
    }
  }

  expandSelection(): void {
    this.runMonacoAction('editor.action.smartSelect.expand')
  }

  shrinkSelection(): void {
    this.runMonacoAction('editor.action.smartSelect.shrink')
  }

  addCursorAbove(): void {
    this.runMonacoAction('editor.action.insertCursorAbove')
  }

  addCursorBelow(): void {
    this.runMonacoAction('editor.action.insertCursorBelow')
  }

  addCursorToLineEnds(): void {
    this.runMonacoAction('editor.action.insertCursorAtEndOfEachLineSelected')
  }

  addNextOccurrence(): void {
    this.runMonacoAction('editor.action.addSelectionToNextFindMatch')
  }

  selectAllOccurrences(): void {
    this.runMonacoAction('editor.action.selectHighlights')
  }

  goToSymbol(): void {
    this.runMonacoAction('editor.action.quickOutline')
  }

  goToLine(): void {
    this.runMonacoAction('editor.action.gotoLine')
  }

  goToDefinition(): void {
    this.runMonacoAction('editor.action.revealDefinition')
  }

  goToDeclaration(): void {
    this.runMonacoAction('editor.action.revealDeclaration')
  }

  goToReferences(): void {
    this.runMonacoAction('editor.action.goToReferences')
  }

  goToMatchingBracket(): void {
    this.runMonacoAction('editor.action.jumpToBracket')
  }

  revealLine(lineNumber: number, column: number = 1): void {
    if (!this.editor) return
    const position = { lineNumber, column }
    this.editor.setPosition?.(position)
    this.editor.revealPositionInCenter?.(position)
    this.editor.focus?.()
  }

  getSelectedOrCurrentLineText(): string {
    if (!this.editor) return ''
    const model = this.editor.getModel?.()
    const selection = this.editor.getSelection?.()
    if (!model || !selection) return ''

    if (!selection.isEmpty()) {
      return model.getValueInRange(selection)
    }
    return model.getLineContent(selection.startLineNumber)
  }

  toggleBreakpoint(lineOverride?: number): void {
    if (!this.editor || !this.monaco) return
    const activePath = useWorkspaceStore.getState?.()?.activeFilePath
    if (!activePath) return

    const line = lineOverride ?? this.editor.getPosition?.()?.lineNumber
    if (!line) return

    const fileSet = this.breakpointsByFile.get(activePath) ?? new Set<number>()
    if (fileSet.has(line)) {
      fileSet.delete(line)
    } else {
      fileSet.add(line)
    }
    this.breakpointsByFile.set(activePath, fileSet)
    this.syncBreakpointDecorations(activePath)
  }

  syncBreakpointDecorations(filePath?: string): void {
    if (!this.editor || !this.monaco) return
    const activePath = filePath ?? useWorkspaceStore.getState?.()?.activeFilePath
    if (!activePath) return

    const lines = Array.from(this.breakpointsByFile.get(activePath) ?? [])
    const oldDecorations = this.decorationIdsByFile.get(activePath) ?? []
    const newDecorations = lines.map(line => ({
      range: new this.monaco.Range(line, 1, line, 1),
      options: {
        isWholeLine: false,
        glyphMarginClassName: 'rustor-breakpoint-glyph',
        glyphMarginHoverMessage: { value: `Breakpoint (Line ${line})` },
      },
    }))
    const ids = this.editor.deltaDecorations?.(oldDecorations, newDecorations) ?? []
    this.decorationIdsByFile.set(activePath, ids)
  }

  /**
   * Streams content directly into the active Monaco editor model (if it matches `filePath`),
   * moves the real cursor to the write position, scrolls smoothly, and highlights the line.
   */
  applyLiveContent(filePath: string, content: string): boolean {
    if (!this.editor) return false
    const model = this.editor.getModel?.()
    if (!model) return false

    const modelPath = String(model.uri?.fsPath || model.uri?.path || '').replace(/\\/g, '/').toLowerCase()
    const targetNorm = filePath.replace(/\\/g, '/').toLowerCase()
    const isMatch =
      modelPath === targetNorm ||
      modelPath.endsWith('/' + targetNorm.replace(/^\/+/, '')) ||
      targetNorm.endsWith('/' + modelPath.replace(/^\/+/, ''))

    if (!isMatch) return false

    if (model.getValue?.() !== content) {
      const fullRange = model.getFullModelRange?.()
      if (fullRange && model.pushEditOperations) {
        model.pushEditOperations(
          [],
          [{ range: fullRange, text: content }],
          () => null
        )
      } else if (model.setValue) {
        model.setValue(content)
      }
    }

    const lastLine = Math.max(1, model.getLineCount?.() ?? 1)
    const lastCol = Math.max(1, model.getLineMaxColumn?.(lastLine) ?? 1)
    const pos = { lineNumber: lastLine, column: lastCol }
    this.editor.setPosition?.(pos)
    this.editor.revealPositionInCenterIfOutsideViewport?.(pos, 0)

    if (this.monaco?.Range && this.editor.deltaDecorations) {
      const oldIds = this.aiDecorationIdsByFile.get(targetNorm) ?? []
      const nextIds = this.editor.deltaDecorations(oldIds, [
        {
          range: new this.monaco.Range(lastLine, 1, lastLine, 1),
          options: {
            isWholeLine: true,
            className: 'rustor-ai-editing-line',
          },
        },
      ])
      this.aiDecorationIdsByFile.set(targetNorm, nextIds)
    }
    return true
  }

  clearAIDecorations(filePath?: string): void {
    if (!this.editor?.deltaDecorations) return
    if (!filePath) {
      for (const [key, ids] of this.aiDecorationIdsByFile.entries()) {
        this.editor.deltaDecorations(ids, [])
        this.aiDecorationIdsByFile.delete(key)
      }
      return
    }
    const targetNorm = filePath.replace(/\\/g, '/').toLowerCase()
    const ids = this.aiDecorationIdsByFile.get(targetNorm)
    if (ids && ids.length > 0) {
      this.editor.deltaDecorations(ids, [])
      this.aiDecorationIdsByFile.delete(targetNorm)
    }
  }
}

export const editorController = new EditorController()
