import { useEffect, useId, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Mail, MessageCircle, X } from 'lucide-react'
import { useSettings } from '../../context/settings'
import { chatLinks } from '../../lib/chat'
import ContactForm from '../contact/ContactForm'

const DOT = { messenger: 'bg-gradient-to-br from-sky-500 to-violet-500', whatsapp: 'bg-emerald-500', viber: 'bg-violet-600' }

/** "Send us a message" in a pop-up: the Contact page's form, from any page. Escape or the backdrop closes it. */
function MessageDialog({ onClose }) {
  const titleId = useId()
  const ref = useRef(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  useEffect(() => {
    const opener = document.activeElement
    ref.current?.focus()
    const onKey = (e) => e.key === 'Escape' && closeRef.current()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      opener?.focus?.()
    }
  }, [])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4 print:hidden">
      <div className="absolute inset-0 bg-brand-950/60" onClick={onClose} aria-hidden />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className="relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-white p-6 shadow-xl outline-none sm:rounded-2xl sm:p-8">
        <button type="button" onClick={onClose} className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close">
          <X size={18} aria-hidden />
        </button>
        <h2 id={titleId} className="mb-1 pr-8 text-xl font-bold">
          Send us a message
        </h2>
        <p className="mb-5 text-sm text-slate-600">We reply by email.</p>
        <ContactForm idPrefix="chat" rows={4} />
      </div>
    </div>
  )
}

/** Floating "Chat with us" button: Messenger, WhatsApp or Viber (Settings → Social), and "Send us a message". */
export default function ChatButton() {
  const { settings } = useSettings()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [writing, setWriting] = useState(false)
  const ref = useRef(null)
  const links = chatLinks(settings?.social)
  // The Contact page already shows the form.
  const offerForm = pathname !== '/contact'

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
  if ((!links.length && !offerForm) || pathname.startsWith('/book/') || pathname === '/trip') return null

  return (
    <>
      <div ref={ref} className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 print:hidden">
        {open && (
          <ul className="w-60 overflow-hidden rounded-2xl bg-white p-1.5 shadow-2xl shadow-brand-950/20 ring-1 ring-slate-200 animate-[popIn_.12s_ease-out]" aria-label="Chat with us">
            {links.length > 0 && <li className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Chat with us</li>}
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
            {offerForm && (
              <li className={links.length ? 'mt-1 border-t border-slate-100 pt-1' : ''}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    setWriting(true)
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-700 text-white">
                    <Mail size={16} aria-hidden />
                  </span>
                  Send us a message
                </button>
              </li>
            )}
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
      {writing && <MessageDialog onClose={() => setWriting(false)} />}
    </>
  )
}
