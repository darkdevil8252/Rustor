import type { OpenFile } from '../store/workspace'

export type UnsavedDecision = 'save' | 'discard' | 'cancel'
export type UnsavedConfirmHandler = (file: OpenFile) => Promise<UnsavedDecision>
export type SaveAsDialogHandler = (file: OpenFile) => Promise<string | null>

let unsavedConfirmHandler: UnsavedConfirmHandler | null = null
let saveAsDialogHandler: SaveAsDialogHandler | null = null

export function registerUnsavedConfirmHandler(handler: UnsavedConfirmHandler | null): void {
  unsavedConfirmHandler = handler
}

export function getUnsavedConfirmHandler(): UnsavedConfirmHandler | null {
  return unsavedConfirmHandler
}

export function registerSaveAsDialogHandler(handler: SaveAsDialogHandler | null): void {
  saveAsDialogHandler = handler
}

export function getSaveAsDialogHandler(): SaveAsDialogHandler | null {
  return saveAsDialogHandler
}
