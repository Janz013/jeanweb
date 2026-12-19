import { Children, Fragment, isValidElement, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'
import { labelTextFor, placePopup, popupCls, setNativeValue, triggerBase, usePopupDismiss } from './popover'

function optionsOf(children) {
  const out = []
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return
    if (c.type === 'option') out.push({ value: String(c.props.value ?? ''), label: c.props.children, disabled: !!c.props.disabled })
    else if (c.type === 'optgroup' || c.type === Fragment) out.push(...optionsOf(c.props.children))
  })
  return out
}

/**
 * Drop-in replacement for <select>: same props and <option> children, works with value/onChange and
 * with react-hook-form's register(). A hidden native select keeps the value, the label and form
 * behaviour; people see a styled button and list.
 */
export default function Select({ className = '', children, disabled, ref, onChange, onBlur, 'aria-label': ariaLabel, 'aria-invalid': ariaInvalid, ...native }) {
  const uid = useId()
  const selRef = useRef(null)
  const btnRef = useRef(null)
  const textRef = useRef(null)
  const wrapRef = useRef(null)
  const popRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [current, setCurrent] = useState('')
  const [style, setStyle] = useState(null)
  const options = optionsOf(children)

  const setRefs = (el) => {
    selRef.current = el
    if (typeof ref === 'function') ref(el)
    else if (ref) ref.current = el
  }

  // Keep the visible text in step with the native select (value prop, register(), reset()).
  const sync = () => {
    const sel = selRef.current
    if (!sel || !textRef.current) return
    textRef.current.textContent = sel.selectedOptions?.[0]?.textContent ?? ''
    if (!ariaLabel && btnRef.current) btnRef.current.setAttribute('aria-label', labelTextFor(sel, wrapRef.current) || 'Choose an option')
  }
  useLayoutEffect(sync)

  const openList = () => {
    if (disabled) return
    const v = selRef.current?.value ?? ''
    setCurrent(v)
    setActive(Math.max(0, options.findIndex((o) => o.value === v)))
    setStyle(placePopup(btnRef.current, { height: Math.min(options.length * 36 + 8, 288) }))
    setOpen(true)
  }
  const close = (refocus = true) => {
    setOpen(false)
    if (refocus) btnRef.current?.focus()
  }
  usePopupDismiss(open, () => close(false), btnRef, popRef)

  const pick = (o) => {
    if (!o || o.disabled) return
    if (selRef.current.value !== o.value) setNativeValue(selRef.current, o.value)
    sync()
    close()
  }

  const move = (from, step) => {
    let i = from
    for (let n = 0; n < options.length; n++) {
      i = (i + step + options.length) % options.length
      if (!options[i].disabled) return i
    }
    return from
  }

  const onButtonKey = (e) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault()
      openList()
    }
  }
  const onListKey = (e) => {
    const keys = { ArrowDown: () => setActive((a) => move(a, 1)), ArrowUp: () => setActive((a) => move(a, -1)), Home: () => setActive(move(-1, 1)), End: () => setActive(move(0, -1)) }
    if (keys[e.key]) {
      e.preventDefault()
      keys[e.key]()
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      pick(options[active])
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
    } else if (e.key === 'Tab') {
      close(false)
    } else if (e.key.length === 1) {
      const k = e.key.toLowerCase()
      const i = options.findIndex((o, idx) => idx > active && !o.disabled && String(o.label).toLowerCase().startsWith(k))
      const j = i >= 0 ? i : options.findIndex((o) => !o.disabled && String(o.label).toLowerCase().startsWith(k))
      if (j >= 0) setActive(j)
    }
  }

  return (
    <span ref={wrapRef} className="contents">
      <select
        ref={setRefs}
        {...native}
        disabled={disabled}
        onChange={(e) => {
          onChange?.(e)
          sync()
        }}
        onBlur={onBlur}
        onFocus={() => btnRef.current?.focus()}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
      >
        {children}
      </select>
      <span
        ref={btnRef}
        role="combobox"
        tabIndex={disabled ? -1 : 0}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${uid}-list` : undefined}
        aria-activedescendant={open && active >= 0 ? `${uid}-${active}` : undefined}
        aria-disabled={disabled || undefined}
        aria-invalid={ariaInvalid}
        aria-label={ariaLabel}
        onClick={(e) => {
          e.preventDefault()
          if (open) close()
          else openList()
        }}
        onKeyDown={open ? onListKey : onButtonKey}
        onBlur={() => !open && selRef.current && onBlur?.({ target: selRef.current, type: 'blur' })}
        className={`${triggerBase} ${className} ${open ? 'border-sea-400 ring-2 ring-sea-100' : ''}`}
      >
        <span ref={textRef} className="min-w-0 flex-1 truncate" />
        <ChevronDown size={16} className={`shrink-0 text-slate-400 transition ${open ? 'rotate-180 text-sea-600' : ''}`} aria-hidden />
      </span>
      {open &&
        createPortal(
          <ul ref={popRef} id={`${uid}-list`} role="listbox" style={{ ...style, maxWidth: 'min(24rem, calc(100vw - 16px))' }} className={popupCls} onMouseDown={(e) => e.preventDefault()}>
            {options.map((o, i) => {
              const selected = o.value === current
              return (
                <li
                  key={`${o.value}-${i}`}
                  id={`${uid}-${i}`}
                  role="option"
                  aria-selected={selected}
                  aria-disabled={o.disabled || undefined}
                  onMouseEnter={() => !o.disabled && setActive(i)}
                  onClick={() => pick(o)}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 ${o.disabled ? 'cursor-not-allowed text-slate-300' : i === active ? 'bg-sea-50 text-brand-800' : 'text-slate-700'} ${selected ? 'font-semibold' : ''}`}
                >
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {selected && <Check size={15} className="shrink-0 text-sea-600" aria-hidden />}
                </li>
              )
            })}
          </ul>,
          document.body,
        )}
    </span>
  )
}
