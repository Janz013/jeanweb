import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'

const CLAMP = { 3: 'max-sm:line-clamp-3', 4: 'max-sm:line-clamp-4', 5: 'max-sm:line-clamp-5' }

/** The phone-only "Read more" / "Show all" button. */
export function MoreButton({ open, onToggle, controls, more = 'Read more', less = 'Show less', about }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={controls}
      className="mt-1 inline-flex items-center gap-1 py-2 text-sm font-semibold text-sea-700 hover:underline sm:hidden"
    >
      {open ? less : more}
      {about && ' '}
      {about && <span className="sr-only">about {about}</span>}
      <ChevronDown size={16} className={`transition ${open ? 'rotate-180' : ''}`} aria-hidden />
    </button>
  )
}

/**
 * Long text shortened to a few lines on phones, with "Read more" when some of it is hidden.
 * From tablets up the whole text always shows.
 */
export default function ReadMore({ children, lines = 4, className = '', as: Tag = 'p', about }) {
  const id = useId()
  const ref = useRef(null)
  const [open, setOpen] = useState(false)
  const [cut, setCut] = useState(false)

  useEffect(() => {
    const el = ref.current
    // While open nothing is cut off, so keep the last answer: the button must stay to close it.
    if (!el || open || typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(() => setCut(el.scrollHeight > el.clientHeight + 1))
    ro.observe(el)
    return () => ro.disconnect()
  }, [open, children])

  return (
    <>
      <Tag id={id} ref={ref} className={`${className} ${open ? '' : CLAMP[lines]}`}>
        {children}
      </Tag>
      {cut && <MoreButton open={open} onToggle={() => setOpen((v) => !v)} controls={id} about={about} />}
    </>
  )
}
