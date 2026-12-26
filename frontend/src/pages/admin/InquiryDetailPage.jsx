import { Fragment, useEffect, useRef, useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { Archive, ArchiveRestore, Mail, Phone, SendHorizontal } from 'lucide-react'
import api from '../../lib/api'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import { useToast } from '../../context/toast'
import { AdminHeader, Badge, Btn } from '../../components/admin/ui'
import { FormAlert } from '../../components/ui/Form'
import { ErrorState, Loading } from '../../components/ui/States'
import AdminNotFound from './AdminNotFound'
import InquiryList from '../../components/admin/inquiries/InquiryList'
import { INQUIRY_STATUS } from '../../lib/adminStatus'
import { applyServerErrors } from '../../lib/formErrors'
import { dayKey, dayLabel, initials, threadOf, timeOf } from '../../lib/inquiryChat'
import Select from '../../components/ui/Select'

/** One message: the customer's on the left (white), our replies on the right (brand colour). */
function Bubble({ m, inquiry }) {
  const mine = m.from === 'staff'
  return (
    <div className={`flex items-end gap-2 ${mine ? 'justify-end' : ''}`}>
      {!mine && (
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700" aria-hidden>
          {initials(inquiry.name)}
        </span>
      )}
      <div className={`flex max-w-[85%] flex-col sm:max-w-[70%] ${mine ? 'items-end' : 'items-start'}`}>
        <div className={`whitespace-pre-line break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${mine ? 'rounded-br-md bg-brand-700 text-white' : 'rounded-bl-md bg-white text-slate-800 ring-1 ring-slate-200'}`}>
          {!mine && <p className="mb-1 font-semibold text-slate-900">{inquiry.subject}</p>}
          {m.body}
        </div>
        <p className="mt-1 px-1 text-[11px] text-slate-500">
          {mine ? `${m.sentBy ? `${m.sentBy} · ` : ''}Emailed ${timeOf(m.createdAt)}` : `${inquiry.name} · ${timeOf(m.createdAt)}`}
        </p>
      </div>
    </div>
  )
}

/** The message box at the bottom: write, send (emailed), and optionally mark resolved. */
function Composer({ inquiry, onSent }) {
  const { register, handleSubmit, setError, reset, formState } = useForm({ defaultValues: { response: '', resolve: true } })
  const { errors, isSubmitting } = formState
  const onSubmit = async ({ response, resolve }) => {
    try {
      const res = await api.patch(`/admin/inquiries/${inquiry.id}`, { response: response.trim(), ...(resolve && { status: 'RESOLVED' }) })
      reset({ response: '', resolve })
      onSent(res.data.data, res.data.message)
    } catch (err) {
      applyServerErrors(err, setError, ['response'])
    }
  }
  const field = register('response', { validate: (v) => v.trim().length > 0 || 'Write a reply first', maxLength: { value: 5000, message: 'Use 5000 characters or fewer' } })
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="border-t border-slate-200 bg-white p-3">
      <FormAlert>{errors.root?.message}</FormAlert>
      <div className="flex items-end gap-2">
        <label htmlFor="response" className="sr-only">
          Message to {inquiry.name}
        </label>
        <textarea
          id="response"
          rows={2}
          placeholder={`Reply to ${inquiry.name.split(' ')[0]}…`}
          aria-invalid={errors.response ? 'true' : undefined}
          aria-describedby="response-hint"
          className={`max-h-48 min-h-[44px] flex-1 resize-y rounded-2xl border bg-slate-50 px-3.5 py-2.5 text-base outline-none transition focus:bg-white focus:ring-2 sm:text-sm ${errors.response ? 'border-rose-300 focus:ring-rose-100' : 'border-slate-200 focus:border-sea-400 focus:ring-sea-100'}`}
          {...field}
          onKeyDown={(e) => {
            // Ctrl+Enter (Cmd+Enter on a Mac) sends; Enter alone starts a new line, as in an email.
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleSubmit(onSubmit)()
          }}
        />
        <button
          type="submit"
          disabled={isSubmitting}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-700 text-white transition hover:bg-brand-800 disabled:opacity-60"
          aria-label={isSubmitting ? 'Sending reply' : 'Send reply'}
        >
          <SendHorizontal size={18} aria-hidden />
        </button>
      </div>
      {errors.response && (
        <p className="mt-1 text-sm text-rose-700" role="alert">
          {errors.response.message}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <label className="flex items-center gap-2 text-xs text-slate-600">
          <input type="checkbox" className="h-4 w-4 accent-sea-600" {...register('resolve')} />
          Mark as resolved after sending
        </label>
        <p id="response-hint" className="text-[11px] text-slate-500">
          Emailed to {inquiry.email}<span className="hidden sm:inline"> · Ctrl+Enter to send</span>
        </p>
      </div>
    </form>
  )
}

export default function InquiryDetailPage() {
  const { id } = useParams()
  const { search } = useLocation()
  const { data: loaded, loading, error, reload } = useApi(`/admin/inquiries/${encodeURIComponent(id)}`)
  const { data: staff } = useApi('/admin/staff')
  const [override, setOverride] = useState(null)
  const [busy, setBusy] = useState(false)
  const { notify } = useToast()
  const scroller = useRef(null)
  const i = override?.id === loaded?.id && override ? override : loaded
  const thread = i ? threadOf(i) : []
  usePageTitle(i ? `Inquiry: ${i.subject}` : 'Inquiry')

  // Open at the newest message, and follow new replies.
  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
  }, [thread.length, i?.id])

  const save = async (patch, done = 'Inquiry updated') => {
    setBusy(true)
    try {
      const res = patch.archived === undefined ? await api.patch(`/admin/inquiries/${i.id}`, patch) : await api.patch(`/admin/inquiries/${i.id}/archive`, patch)
      setOverride(res.data.data)
      notify(done)
    } catch (err) {
      notify(err.message || 'Could not save', 'error')
    } finally {
      setBusy(false)
    }
  }

  let pane
  if (loading) pane = <Loading className="min-h-[50vh]" />
  else if (error?.status === 404 || error?.status === 422) pane = <AdminNotFound what="inquiry" />
  else if (error) pane = <ErrorState error={error} onRetry={reload} className="m-6" />
  else if (i) {
    // Inactive staff can't be newly assigned, but whoever is already assigned stays listed.
    const assignable = (staff ?? []).filter((u) => u.status !== 'INACTIVE' || u.id === i.assignedTo?.id)
    const selectCls = 'w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-sea-400 focus:ring-2 focus:ring-sea-100 disabled:opacity-50'
    pane = (
      <div className="flex h-full min-h-0 flex-col">
        {/* Who it is, and how it is being handled. */}
        <section aria-label="Inquiry details" className="border-b border-slate-200 bg-white px-3 py-3 sm:px-4">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-700 text-sm font-semibold text-white" aria-hidden>
              {initials(i.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-slate-900">{i.name}</p>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
                <a href={`mailto:${i.email}?subject=${encodeURIComponent(`Re: ${i.subject}`)}`} className="flex min-w-0 items-center gap-1 break-all text-sea-700 hover:underline">
                  <Mail size={12} aria-hidden /> {i.email}
                </a>
                {i.phone && (
                  <a href={`tel:${i.phone.replace(/[^\d+]/g, '')}`} className="flex items-center gap-1 text-sea-700 hover:underline">
                    <Phone size={12} aria-hidden /> {i.phone}
                  </a>
                )}
              </div>
            </div>
            {i.isArchived ? (
              <Btn variant="outline" size="sm" disabled={busy} onClick={() => save({ archived: false }, 'Moved back to the inbox')}>
                <ArchiveRestore size={14} aria-hidden /> <span className="hidden sm:inline">Unarchive</span>
                <span className="sr-only sm:hidden">Unarchive</span>
              </Btn>
            ) : (
              <Btn variant="outline" size="sm" disabled={busy} onClick={() => save({ archived: true }, 'Inquiry archived')}>
                <Archive size={14} aria-hidden /> <span className="hidden sm:inline">Archive</span>
                <span className="sr-only sm:hidden">Archive</span>
              </Btn>
            )}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:max-w-md">
            <label className="block text-xs">
              <span className="mb-0.5 block font-medium text-slate-600">Status</span>
              <Select className={selectCls} value={i.status} disabled={busy} onChange={(e) => save({ status: e.target.value }, 'Status updated')}>
                {Object.entries(INQUIRY_STATUS).map(([value, s]) => (
                  <option key={value} value={value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className="block text-xs">
              <span className="mb-0.5 block font-medium text-slate-600">Assigned to</span>
              <Select className={selectCls} value={i.assignedTo?.id ?? ''} disabled={busy} onChange={(e) => save({ assignedToId: e.target.value ? Number(e.target.value) : null }, e.target.value ? 'Inquiry assigned' : 'Unassigned')}>
                <option value="">Unassigned</option>
                {assignable.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName}
                  </option>
                ))}
              </Select>
            </label>
          </div>
          {i.isArchived && (
            <p className="mt-2">
              <Badge>Archived</Badge>
            </p>
          )}
        </section>

        {/* The conversation, oldest at the top. */}
        <div ref={scroller} className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50 px-3 py-4 sm:px-5" aria-label="Conversation" role="log">
          {thread.map((m, n) => (
            <Fragment key={m.id}>
              {(n === 0 || dayKey(m.createdAt) !== dayKey(thread[n - 1].createdAt)) && (
                <p className="text-center text-[11px] font-medium text-slate-500">
                  <span className="rounded-full bg-white px-2.5 py-0.5 ring-1 ring-slate-200">{dayLabel(m.createdAt)}</span>
                </p>
              )}
              <Bubble m={m} inquiry={i} />
            </Fragment>
          ))}
        </div>

        <Composer
          inquiry={i}
          onSent={(updated, message) => {
            setOverride(updated)
            notify(message || 'Reply sent')
          }}
        />
      </div>
    )
  }

  return (
    <>
      <AdminHeader back={{ to: `/admin/inquiries${search}`, label: 'All inquiries' }} title={i ? i.name : 'Inquiry'} subtitle={i?.subject} />
      {/* Messenger layout: the conversations stay on the left on a computer; a phone shows only this one. */}
      <div className="admin-card -mx-4 -my-5 h-[calc(100dvh-4rem)] overflow-hidden rounded-none sm:mx-0 sm:my-0 sm:h-[calc(100dvh-7.5rem)] sm:rounded-xl lg:grid lg:h-[calc(100dvh-7rem)] lg:grid-cols-[340px_1fr]">
        <InquiryList activeId={id} className="hidden lg:flex lg:border-r lg:border-slate-200" />
        {pane}
      </div>
    </>
  )
}
