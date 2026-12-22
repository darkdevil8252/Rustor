import { useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import type { OpenFile } from '../store/workspace'
import {
  UnsavedDecision,
  registerSaveAsDialogHandler,
  registerUnsavedConfirmHandler,
} from '../services/unsavedConfirm'
import { promptSaveAsDialog } from '../services/commands'

interface PendingPrompt {
  file: OpenFile
  resolve: (decision: UnsavedDecision) => void
}

export function UnsavedChangesModal() {
  const [queue, setQueue] = useState<PendingPrompt[]>([])
  const current = queue[0] ?? null

  useEffect(() => {
    registerUnsavedConfirmHandler(file => {
      return new Promise<UnsavedDecision>(resolve => {
        setQueue(prev => [...prev, { file, resolve }])
      })
    })
    registerSaveAsDialogHandler(async file => {
      return promptSaveAsDialog(file.path)
    })

    return () => {
      registerUnsavedConfirmHandler(null)
      registerSaveAsDialogHandler(null)
    }
  }, [])

  const handleDecision = (decision: UnsavedDecision) => {
    if (!current) return
    current.resolve(decision)
    setQueue(prev => prev.slice(1))
  }

  useEffect(() => {
    if (!current) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        handleDecision('cancel')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [current])

  if (!current) return null

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-[1px]"
      onClick={() => handleDecision('cancel')}
      role="dialog"
      aria-modal="true"
      aria-labelledby="unsaved-dialog-title"
    >
      <div
        className="w-full max-w-md mx-4 rounded-lg border border-border bg-secondary p-5 shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start gap-3.5">
          <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 id="unsaved-dialog-title" className="text-sm font-semibold text-foreground">
              Do you want to save the changes you made to {current.file.name}?
            </h3>
            <p className="mt-1.5 text-xs text-foreground-muted leading-relaxed">
              Your changes will be lost if you don&apos;t save them.
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            autoFocus
            onClick={() => handleDecision('save')}
            className="px-3.5 py-1.5 rounded text-xs font-medium bg-accent-blue text-white hover:bg-accent-blue-hover transition-colors focus-ring"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => handleDecision('discard')}
            className="px-3.5 py-1.5 rounded text-xs font-medium bg-tertiary text-foreground hover:bg-error/20 hover:text-error border border-border transition-colors focus-ring"
          >
            Don&apos;t Save
          </button>
          <button
            type="button"
            onClick={() => handleDecision('cancel')}
            className="px-3.5 py-1.5 rounded text-xs font-medium bg-tertiary text-foreground-secondary hover:bg-hover border border-border transition-colors focus-ring"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}

export default UnsavedChangesModal
