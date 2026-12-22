import { useEffect, useState } from 'react'
import {
  BookOpen,
  Check,
  Copy,
  FilePlus2,
  FolderOpen,
  Keyboard,
  Palette,
  Sparkles,
  X,
} from 'lucide-react'
import { useUIStore } from '../store/ui'
import { executeCommand } from '../services/commands'
import AppLogo from './AppLogo'

export function HelpModals() {
  const { activeModal, setActiveModal } = useUIStore()
  const [copied, setCopied] = useState(false)

  const isHelpModal =
    activeModal === 'welcome' ||
    activeModal === 'docs' ||
    activeModal === 'release-notes' ||
    activeModal === 'about'

  useEffect(() => {
    if (!isHelpModal) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveModal('none')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isHelpModal, setActiveModal])

  if (!isHelpModal) return null

  const close = () => setActiveModal('none')

  if (activeModal === 'about') {
    const aboutInfo = [
      'Rustor Code Editor',
      'Version: 0.1.0',
      'Engine: Tauri 2 + Rust + Monaco Editor',
      'UI: React 18 + TypeScript',
      `Platform: ${typeof navigator !== 'undefined' ? navigator.userAgent : 'Windows'}`,
    ].join('\n')

    return (
      <div
        className="fixed inset-0 z-[75] flex items-center justify-center bg-black/60 backdrop-blur-[1px]"
        onClick={close}
        role="dialog"
        aria-modal="true"
        aria-label="About Rustor"
      >
        <div
          className="w-full max-w-md mx-4 rounded-lg border border-border bg-secondary p-5 shadow-2xl"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <AppLogo className="h-10 w-10 flex-shrink-0 object-contain" />
              <div>
                <h2 className="text-base font-semibold text-foreground">Rustor</h2>
                <p className="text-xs text-foreground-muted">Version 0.1.0 • MIT License</p>
              </div>
            </div>
            <button
              type="button"
              onClick={close}
              className="p-1 text-foreground-muted hover:text-foreground rounded"
              aria-label="Close About dialog"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-4 rounded border border-border bg-tertiary/60 p-3 text-xs font-mono text-foreground-muted space-y-1">
            <div>Backend: Rust + Tauri 2</div>
            <div>Editor Core: Monaco Editor 0.48</div>
            <div>Terminal: Portable PTY + xterm.js</div>
            <div>Git Engine: libgit2</div>
          </div>

          <div className="mt-5 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard?.writeText(aboutInfo)
                setCopied(true)
                setTimeout(() => setCopied(false), 1800)
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs bg-tertiary border border-border text-foreground hover:bg-hover transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={close}
              className="px-4 py-1.5 rounded text-xs font-medium bg-accent-blue text-white hover:bg-accent-blue-hover transition-colors"
            >
              OK
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (activeModal === 'welcome') {
    return (
      <div
        className="fixed inset-0 z-[75] flex items-center justify-center bg-black/60 backdrop-blur-[1px]"
        onClick={close}
        role="dialog"
        aria-modal="true"
        aria-label="Welcome to Rustor"
      >
        <div
          className="w-full max-w-lg mx-4 rounded-lg border border-border bg-secondary p-6 shadow-2xl"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <AppLogo className="h-12 w-12 flex-shrink-0 object-contain" />
              <div>
                <h2 className="text-lg font-semibold text-foreground">Welcome to Rustor</h2>
                <p className="text-xs text-foreground-muted">
                  Fast, lightweight code editing powered by Rust &amp; Tauri
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={close}
              className="p-1 text-foreground-muted hover:text-foreground rounded"
              aria-label="Close Welcome dialog"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 mt-4">
            <button
              type="button"
              onClick={() => {
                close()
                void executeCommand('file.new')
              }}
              className="flex items-center gap-2.5 p-3 rounded border border-border bg-tertiary/60 hover:bg-hover text-left transition-colors"
            >
              <FilePlus2 className="w-4 h-4 text-accent-blue flex-shrink-0" />
              <div>
                <div className="text-xs font-medium text-foreground">New File</div>
                <div className="text-[11px] text-foreground-muted">Ctrl+N</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                close()
                void executeCommand('file.openFolder')
              }}
              className="flex items-center gap-2.5 p-3 rounded border border-border bg-tertiary/60 hover:bg-hover text-left transition-colors"
            >
              <FolderOpen className="w-4 h-4 text-accent-blue flex-shrink-0" />
              <div>
                <div className="text-xs font-medium text-foreground">Open Folder</div>
                <div className="text-[11px] text-foreground-muted">Ctrl+K Ctrl+O</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveModal('theme')
              }}
              className="flex items-center gap-2.5 p-3 rounded border border-border bg-tertiary/60 hover:bg-hover text-left transition-colors"
            >
              <Palette className="w-4 h-4 text-accent-blue flex-shrink-0" />
              <div>
                <div className="text-xs font-medium text-foreground">Color Theme</div>
                <div className="text-[11px] text-foreground-muted">Customize appearance</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveModal('keybindings')
              }}
              className="flex items-center gap-2.5 p-3 rounded border border-border bg-tertiary/60 hover:bg-hover text-left transition-colors"
            >
              <Keyboard className="w-4 h-4 text-accent-blue flex-shrink-0" />
              <div>
                <div className="text-xs font-medium text-foreground">Keyboard Shortcuts</div>
                <div className="text-[11px] text-foreground-muted">Ctrl+K Ctrl+S</div>
              </div>
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (activeModal === 'docs') {
    return (
      <div
        className="fixed inset-0 z-[75] flex items-center justify-center bg-black/60 backdrop-blur-[1px]"
        onClick={close}
        role="dialog"
        aria-modal="true"
        aria-label="Rustor Documentation"
      >
        <div
          className="w-full max-w-2xl mx-4 rounded-lg border border-border bg-secondary shadow-2xl overflow-hidden"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-tertiary/50">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-accent-blue" />
              <h2 className="text-sm font-semibold text-foreground">Rustor Documentation</h2>
            </div>
            <button
              type="button"
              onClick={close}
              className="p-1 text-foreground-muted hover:text-foreground rounded"
              aria-label="Close Documentation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 max-h-[70vh] overflow-y-auto space-y-4 text-xs text-foreground-muted leading-relaxed">
            <section>
              <h3 className="text-foreground font-semibold mb-1">Workspace &amp; Editor Tabs</h3>
              <p>
                Open files or folders from the <strong>File</strong> menu or Explorer. Tabs support
                horizontal wheel scrolling, drag-and-drop reordering, pinning, right-click context
                actions, unsaved-change protection, and an Open Editors dropdown for instant
                navigation across dozens of open files.
              </p>
            </section>
            <section>
              <h3 className="text-foreground font-semibold mb-1">Code Editing &amp; Navigation</h3>
              <p>
                Use <strong>Ctrl+Shift+P</strong> for the Command Palette, <strong>Ctrl+P</strong>{' '}
                to jump to any file, <strong>Ctrl+G</strong> to jump to a line,{' '}
                <strong>Ctrl+Shift+O</strong> for document symbols, and multi-cursor shortcuts from
                the <strong>Selection</strong> menu.
              </p>
            </section>
            <section>
              <h3 className="text-foreground font-semibold mb-1">Integrated Terminal</h3>
              <p>
                Press <strong>Ctrl+`</strong> to toggle the bottom terminal panel, run active files
                or selected text directly via the <strong>Terminal</strong> menu, and switch default
                shells (PowerShell, Command Prompt, Git Bash).
              </p>
            </section>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/60 backdrop-blur-[1px]"
      onClick={close}
      role="dialog"
      aria-modal="true"
      aria-label="Release Notes"
    >
      <div
        className="w-full max-w-lg mx-4 rounded-lg border border-border bg-secondary shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-tertiary/50">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-accent-blue" />
            <h2 className="text-sm font-semibold text-foreground">Rustor v0.1.0 — Release Notes</h2>
          </div>
          <button
            type="button"
            onClick={close}
            className="p-1 text-foreground-muted hover:text-foreground rounded"
            aria-label="Close Release Notes"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-2.5 text-xs text-foreground-muted leading-relaxed">
          <ul className="list-disc pl-4 space-y-1.5">
            <li>Full VS Code-style Application Menu Bar with keyboard &amp; submenu navigation.</li>
            <li>
              Editor Tab Overflow Management with horizontal scrolling, tab pinning, drag-and-drop
              reordering, open-editors dropdown, and unsaved-change protection.
            </li>
            <li>
              Multi-encoding file reader supporting UTF-8, UTF-8 BOM, UTF-16 LE/BE, UTF-32,
              Windows-1252, and safe binary file previews without invalid UTF-8 errors.
            </li>
            <li>Integrated PTY Terminal, LSP client diagnostics, and Git source control panel.</li>
          </ul>
        </div>
      </div>
    </div>
  )
}

export default HelpModals
