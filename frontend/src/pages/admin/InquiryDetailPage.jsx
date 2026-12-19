import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { Archive, ArchiveRestore, Mail, Phone, Send } from 'lucide-react'
import api from '../../lib/api'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import { useToast } from '../../context/toast'
import { AdminHeader, Badge, Btn, Panel } from '../../components/admin/ui'
import { Field, FormAlert } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import { ErrorState, Loading } from '../../components/ui/States'
import AdminNotFound from './AdminNotFound'
import { INQUIRY_STATUS } from '../../lib/adminStatus'
import { applyServerErrors } from '../../lib/formErrors'
import Select from '../../components/ui/Select'

const when = (iso) => new Date(iso).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' })

function ReplyForm({ inquiry, onSent }) {
  const { register, handleSubmit, setError, reset, formState } = useForm({ defaultValues: { response: '', resolve: true } })
  const { errors, isSubmitting } = formState
  const onSubmit = async ({ response, resolve }) => {
    try {
      const res = await api.patch(`/admin/inquiries/${inquiry.id}`, { response: response.trim(), ...(resolve && { status: 'RESOLVED' }) })
      reset({ response: '', resolve: true })
      onSent(res.data.data, res.data.message)
    } catch (err) {
      applyServerErrors(err, setError, ['response'])
    }
  }
  return (
    <Panel title={inquiry.response ? 'Send another reply' : 'Reply by email'}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-3">
        <FormAlert>{errors.root?.message}</FormAlert>
        <Field label={`Message to ${inquiry.name}`} htmlFor="response" hint={`Emailed to ${inquiry.email} from the agency address.`} error={errors.response?.message}>
          <textarea
            id="response"
            rows={6}
            className={inputCls(errors.response)}
            {...register('response', { validate: (v) => v.trim().length > 0 || 'Write a reply first', maxLength: { value: 5000, message: 'Use 5000 characters or fewer' } })}
          />
        </Field>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" className="h-4 w-4 accent-sea-600" {...register('resolve')} />
          Mark as resolved after sending
        </label>
        <Btn type="submit" variant="sea" disabled={isSubmitting}>
          <Send size={16} aria-hidden /> {isSubmitting ? 'Sending…' : 'Send reply'}
        </Btn>
      </form>
    </Panel>
  )
}

export default function InquiryDetailPage() {
  const { id } = useParams()
  const { data: loaded, loading, error, reload } = useApi(`/admin/inquiries/${encodeURIComponent(id)}`)
  const { data: staff } = useApi('/admin/staff')
  const [override, setOverride] = useState(null)
  const [busy, setBusy] = useState(false)
  const { notify } = useToast()
  const i = override?.id === loaded?.id && override ? override : loaded
  usePageTitle(i ? `Inquiry: ${i.subject}` : 'Inquiry')

  if (loading) return <Loading className="min-h-[50vh]" />
  if (error?.status === 404 || error?.status === 422) return <AdminNotFound what="inquiry" />
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!i) return null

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
  // Inactive staff can't be newly assigned, but whoever is already assigned stays listed.
  const assignable = (staff ?? []).filter((u) => u.status !== 'INACTIVE' || u.id === i.assignedTo?.id)
  const selectCls = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sea-400 focus:ring-2 focus:ring-sea-100 disabled:opacity-50'

  return (
    <>
      <AdminHeader
        back={{ to: '/admin/inquiries', label: 'All inquiries' }}
        title={i.subject}
        subtitle={`Received ${when(i.createdAt)}`}
        actions={
          i.isArchived ? (
            <Btn variant="outline" disabled={busy} onClick={() => save({ archived: false }, 'Moved back to the inbox')}>
              <ArchiveRestore size={16} aria-hidden /> Unarchive
            </Btn>
          ) : (
            <Btn variant="outline" disabled={busy} onClick={() => save({ archived: true }, 'Inquiry archived')}>
              <Archive size={16} aria-hidden /> Archive
            </Btn>
          )
        }
      />
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Badge tone={INQUIRY_STATUS[i.status]?.tone}>{INQUIRY_STATUS[i.status]?.label ?? i.status}</Badge>
        {i.isArchived && <Badge>Archived {i.archivedAt && `· ${when(i.archivedAt)}`}</Badge>}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Panel title="Message">
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-800">{i.message}</p>
          </Panel>
          {i.response && (
            <Panel title="Last reply sent">
              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-800">{i.response}</p>
              {i.respondedAt && <p className="mt-3 text-xs text-slate-500">Sent {when(i.respondedAt)}</p>}
            </Panel>
          )}
          <ReplyForm
            inquiry={i}
            onSent={(updated, message) => {
              setOverride(updated)
              notify(message || 'Reply sent')
            }}
          />
        </div>

        <div className="space-y-6">
          <Panel title="From">
            <p className="font-medium text-slate-800">{i.name}</p>
            <a href={`mailto:${i.email}?subject=${encodeURIComponent(`Re: ${i.subject}`)}`} className="mt-1 flex items-center gap-2 break-all text-sm text-sea-700 hover:underline">
              <Mail size={14} aria-hidden /> {i.email}
            </a>
            {i.phone && (
              <a href={`tel:${i.phone.replace(/[^\d+]/g, '')}`} className="mt-1 flex items-center gap-2 text-sm text-sea-700 hover:underline">
                <Phone size={14} aria-hidden /> {i.phone}
              </a>
            )}
          </Panel>
          <Panel title="Handling">
            <div className="space-y-4">
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">Status</span>
                <Select className={selectCls} value={i.status} disabled={busy} onChange={(e) => save({ status: e.target.value }, 'Status updated')}>
                  {Object.entries(INQUIRY_STATUS).map(([value, s]) => (
                    <option key={value} value={value}>
                      {s.label}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">Assigned to</span>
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
          </Panel>
        </div>
      </div>
    </>
  )
}
