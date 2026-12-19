import { useEffect, useRef } from 'react'

/**
 * Sets a native <select>/<input>'s value the way a user would, so React's onChange and
 * react-hook-form's register() both see it (React tracks the last value it rendered, so a
 * plain `.value =` would be ignored).
 */
export function setNativeValue(el, value) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value)
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
  if (!(el instanceof HTMLSelectElement)) el.dispatchEvent(new Event('change', { bubbles: true }))
}

/** Fixed position for a popup under (or, when there is no room, above) its trigger. */
export function placePopup(anchor, { width, height }) {
  const r = anchor.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  const w = Math.max(width ?? 0, r.width)
  const left = Math.max(8, Math.min(r.left, vw - w - 8))
  const below = vh - r.bottom
  const style = { position: 'fixed', left, minWidth: r.width }
  if (below >= Math.min(height, 260) || below >= r.top) {
    style.top = r.bottom + 6
    style.maxHeight = Math.max(160, below - 16)
  } else {
    style.bottom = vh - r.top + 6
    style.maxHeight = Math.max(160, r.top - 16)
  }
  return style
}

/** Closes an open popup on outside press, page scroll or resize. */
export function usePopupDismiss(open, onClose, anchorRef, popRef) {
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  useEffect(() => {
    if (!open) return
    const inside = (t) => anchorRef.current?.contains(t) || popRef.current?.contains(t)
    const down = (e) => !inside(e.target) && closeRef.current()
    const scroll = (e) => !popRef.current?.contains(e.target) && closeRef.current()
    const resize = () => closeRef.current()
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('scroll', scroll, true)
    window.addEventListener('resize', resize)
    return () => {
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('scroll', scroll, true)
      window.removeEventListener('resize', resize)
    }
  }, [open, anchorRef, popRef])
}

/** Visible name for a custom trigger: the text of the field's <label>, without the options inside it. */
export function labelTextFor(field, wrapper) {
  const label = field.labels?.[0]
  if (!label) return ''
  return [...label.childNodes]
    .filter((n) => !n.contains(wrapper))
    .map((n) => n.textContent)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export const triggerBase = 'inline-flex cursor-pointer items-center gap-2 text-left select-none aria-disabled:cursor-not-allowed aria-disabled:opacity-60'
export const popupCls = 'z-[60] overflow-auto rounded-xl bg-white p-1 text-sm shadow-xl shadow-brand-950/10 ring-1 ring-slate-200 animate-[popIn_.12s_ease-out]'
