import { flushSync } from 'react-dom'

export const OPEN_SECTIONS = 'editor:open-sections'

/** Opens every section of an editor (phones show them closed), so a field with an error can be seen and focused. */
export function openEditorSections() {
  flushSync(() => window.dispatchEvent(new Event(OPEN_SECTIONS)))
}
