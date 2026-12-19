import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, CalendarCheck, MessageSquare, Info } from 'lucide-react'
import api from '../../lib/api'

const POLL_MS = 60_000
const ICONS = { BOOKING: CalendarCheck, INQUIRY: MessageSquare }

function ago(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return new Date(iso).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' })
}

/**
 * Staff in-app notifications (new reservations, cancellations, inquiries, reviews).
 * Checks every minute while the tab is visible; the list loads when opened.
 */
export default function NotificationBell() {
  const [unread, setUnread] = useState(0)
  const [items, setItems] = useState(null)
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const wrap = useRef(null)
  const navigate = useNavigate()

  const loadList = async () => {
    try {
      const res = await api.get('/notifications', { params: { limit: 10 } })
      setUnread(res.data.meta?.unread ?? 0)
      setItems(res.data.data)
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }

  // Unread count: now, then every minute while the tab is visible.
  useEffect(() => {
    let active = true
    const check = () =>
      Promise.resolve()
        .then(() => api.get('/notifications', { params: { limit: 1 } }))
        .then((res) => active && setUnread(res.data.meta?.unread ?? 0))
        .catch(() => {})
    check()
    const t = setInterval(() => document.visibilityState === 'visible' && check(), POLL_MS)
    return () => {
      active = false
      clearInterval(t)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const onDown = (e) => wrap.current && !wrap.current.contains(e.target) && setOpen(false)
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const toggle = () => {
    if (!open) loadList()
    setOpen(!open)
  }

  const openItem = async (n) => {
    setOpen(false)
    if (!n.readAt) {
      setUnread((u) => Math.max(0, u - 1))
      setItems((list) => list?.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)))
      api.patch(`/notifications/${n.id}/read`).catch(() => {})
    }
    // Only follow in-app links.
    if (n.link?.startsWith('/') && !n.link.startsWith('//')) navigate(n.link)
  }

  const readAll = async () => {
    try {
      await api.patch('/notifications/read-all')
      setUnread(0)
      setItems((list) => list?.map((x) => ({ ...x, readAt: x.readAt ?? new Date().toISOString() })))
    } catch {
      /* keep the current state; the next check will correct it */
    }
  }

  const label = unread ? `Notifications, ${unread} unread` : 'Notifications'
  return (
    <div ref={wrap} className="relative">
      <button type="button" onClick={toggle} aria-expanded={open} aria-haspopup="true" aria-label={label} className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-brand-700">
        <Bell size={20} aria-hidden />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent-600 px-1 text-[10px] font-bold text-white" aria-hidden>
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="fixed inset-x-4 top-16 z-40 overflow-hidden sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[22rem] rounded-2xl bg-white shadow-xl ring-1 ring-slate-200" role="region" aria-label="Notifications">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-bold text-brand-700">Notifications</p>
            {unread > 0 && (
              <button type="button" onClick={readAll} className="text-xs font-semibold text-sea-700 hover:underline">
                Mark all as read
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {failed ? (
              <p className="p-6 text-center text-sm text-slate-500">Could not load notifications.</p>
            ) : items === null ? (
              <p className="p-6 text-center text-sm text-slate-500">Loading…</p>
            ) : items.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">You’re all caught up.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {items.map((n) => {
                  const Icon = ICONS[n.type] ?? Info
                  return (
                    <li key={n.id}>
                      <button type="button" onClick={() => openItem(n)} className={`flex w-full gap-3 px-4 py-3 text-left hover:bg-slate-50 ${n.readAt ? '' : 'bg-sea-50/60'}`}>
                        <Icon size={18} className="mt-0.5 shrink-0 text-sea-600" aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                            {n.title}
                            {!n.readAt && <span className="h-2 w-2 rounded-full bg-accent-600" aria-label="unread" />}
                          </span>
                          <span className="block truncate text-xs text-slate-600">{n.message}</span>
                          <span className="block text-[11px] text-slate-400">{ago(n.createdAt)}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
