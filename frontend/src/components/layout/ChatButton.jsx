import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { MessageCircle, X } from 'lucide-react'
import { useSettings } from '../../context/settings'
import { chatLinks } from '../../lib/chat'

const DOT = { messenger: 'bg-gradient-to-br from-sky-500 to-violet-500', whatsapp: 'bg-emerald-500', viber: 'bg-violet-600' }

/** Floating "Chat with us" button: Messenger, WhatsApp or Viber, from Settings → Social. */
export default function ChatButton() {
  const { settings } = useSettings()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const links = chatLinks(settings?.social)

  useEffect(() => {
    if (!open) return
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false)
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', esc)
    }
  }, [open])

  // Booking forms have their own buttons at the bottom of the screen.
  if (!links.length || pathname.startsWith('/book/') || pathname === '/trip') return null

  return (
    <div ref={ref} className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 print:hidden">
      {open && (
        <ul className="w-56 overflow-hidden rounded-2xl bg-white p-1.5 shadow-2xl shadow-brand-950/20 ring-1 ring-slate-200 animate-[popIn_.12s_ease-out]" aria-label="Chat with us">
          <li className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Chat with us</li>
          {links.map((l) => (
            <li key={l.id}>
              <a href={l.href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                <span className={`grid h-8 w-8 place-items-center rounded-full text-white ${DOT[l.id]}`}>
                  <MessageCircle size={16} aria-hidden />
                </span>
                {l.label}
              </a>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? 'Close chat options' : 'Chat with us'}
        className="grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-sea-500 to-sea-700 text-white shadow-xl shadow-sea-900/30 ring-4 ring-white transition hover:scale-105"
      >
        {open ? <X size={24} aria-hidden /> : <MessageCircle size={26} aria-hidden />}
      </button>
    </div>
  )
}
