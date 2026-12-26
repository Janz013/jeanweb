import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { Copy, Eye, EyeOff, Link2, MessageSquareReply, Pencil, Plus, RefreshCw, Star, Trash2 } from 'lucide-react'
import api from '../../lib/api'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import useUrlFilters from '../../hooks/useUrlFilters'
import { useToast } from '../../context/toast'
import { AdminHeader, Badge, Btn, Modal, Panel, NoResults } from '../../components/admin/ui'
import FilterSelect from '../../components/admin/FilterSelect'
import FilterBar from '../../components/admin/FilterBar'
import StarRating from '../../components/ui/StarRating'
import Pagination from '../../components/ui/Pagination'
import { Field, FormAlert } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import { ErrorState, Loading } from '../../components/ui/States'
import { STATUS_TONE, titleCase } from '../../lib/adminStatus'
import { applyServerErrors } from '../../lib/formErrors'
import Select from '../../components/ui/Select'
import { useConfirm } from '../../context/confirm'
import { useAuth } from '../../context/auth'

const STATUSES = [
  { value: 'PENDING', label: 'Waiting for approval' },
  { value: 'APPROVED', label: 'Approved (shown)' },
  { value: 'HIDDEN', label: 'Hidden' },
]
const SOURCES = [
  { value: 'BOOKING', label: 'From travelers' },
  { value: 'LINK', label: 'From the review link' },
  { value: 'ADMIN', label: 'Added by staff' },
]
const SOURCE_LABEL = { BOOKING: 'From a traveler', LINK: 'From the review link', ADMIN: 'Added by staff' }

/**
 * The general review link (admin only), in a window opened from the page header. Anyone the admin
 * sends it to can review a tour of their choice. "Make a new link" stops the old one working.
 */
function ReviewLinkModal({ onClose }) {
  const confirm = useConfirm()
  const { notify } = useToast()
  const { data, error, reload } = useApi('/admin/review-link')
  const [busy, setBusy] = useState(false)
  const url = data?.key ? `${window.location.origin}/review/${data.key}` : ''
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      notify('Review link copied. Paste it in a chat with the travelers.')
    } catch {
      notify('Copy the link from the box.', 'error')
    }
  }
  const renew = async () => {
    if (!(await confirm({ title: 'Make a new review link?', message: 'The link you sent before stops working. Send the new link to travelers from now on.', confirmLabel: 'Make a new link' }))) return
    setBusy(true)
    try {
      await api.post('/admin/review-link/renew')
      notify('New review link made. The old link no longer works.')
      reload()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      title="Review link for travelers"
      onClose={onClose}
      footer={
        <Btn variant="ghost" onClick={onClose}>
          Close
        </Btn>
      }
    >
      <p className="text-sm text-slate-600">Send this link to everyone on a tour, not only the lead traveler. Each of them can choose the tour they joined and leave a review. The page is not in the menu, and reviews show on the website after you approve them.</p>
      {error ? (
        <ErrorState error={error} onRetry={reload} className="mt-3" />
      ) : (
        <div className="mt-4 space-y-2">
          <label htmlFor="review-link-url" className="sr-only">
            Review link
          </label>
          <input id="review-link-url" readOnly value={url} placeholder="Loading…" onFocus={(e) => e.target.select()} className={`${inputCls(false)} w-full font-mono text-xs`} />
          <div className="flex flex-wrap gap-2">
            <Btn size="sm" onClick={copy} disabled={!url}>
              <Copy size={14} aria-hidden /> Copy link
            </Btn>
            <Btn variant="outline" size="sm" onClick={renew} disabled={!url || busy}>
              <RefreshCw size={14} aria-hidden /> {busy ? 'Making…' : 'Make a new link'}
            </Btn>
          </div>
        </div>
      )}
      <p className="mt-3 text-xs text-slate-500">Guests who booked with us also get their own group link by email when their tour is completed.</p>
    </Modal>
  )
}

function TestimonialForm({ review, tours, onClose, onSaved }) {
  const editing = Boolean(review)
  const { register, handleSubmit, setError, formState } = useForm({
    defaultValues: { reviewerName: review?.reviewerName ?? '', rating: review?.rating ?? 5, title: review?.title ?? '', comment: review?.comment ?? '', tourPackageId: review?.tourPackage?.id ?? '', isFeatured: review?.isFeatured ?? true },
  })
  const e = formState.errors
  const onSubmit = async (v) => {
    const body = { reviewerName: v.reviewerName.trim(), rating: Number(v.rating), title: v.title.trim() || null, comment: v.comment.trim() || null, isFeatured: v.isFeatured }
    try {
      if (editing) await api.patch(`/admin/reviews/${review.id}`, body)
      else await api.post('/admin/reviews', { ...body, tourPackageId: v.tourPackageId ? Number(v.tourPackageId) : null })
      onSaved(editing ? 'Testimonial saved' : 'Testimonial added')
    } catch (err) {
      applyServerErrors(err, setError, ['reviewerName', 'rating', 'title', 'comment', 'tourPackageId'])
    }
  }
  return (
    <Modal
      title={editing ? 'Edit testimonial' : 'Add a testimonial'}
      onClose={onClose}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" form="testimonial-form" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Saving…' : 'Save'}
          </Btn>
        </>
      }
    >
      <form id="testimonial-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <p className="text-sm text-slate-600">For feedback received elsewhere (for example on Facebook). Only add real feedback, with the guest’s permission.</p>
        <FormAlert>{e.root?.message}</FormAlert>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Guest name" htmlFor="r-name" error={e.reviewerName?.message}>
            <input id="r-name" className={inputCls(e.reviewerName)} {...register('reviewerName', { required: 'Enter the guest’s name', maxLength: { value: 150, message: 'Use 150 characters or fewer' } })} />
          </Field>
          <Field label="Rating" htmlFor="r-rating">
            <Select id="r-rating" className={inputCls(false)} {...register('rating')}>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} star{n === 1 ? '' : 's'}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {!editing && (
          <Field label="Tour" htmlFor="r-tour" optional>
            <Select id="r-tour" className={inputCls(false)} {...register('tourPackageId')}>
              <option value="">General (no specific tour)</option>
              {tours.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Title" htmlFor="r-title" optional error={e.title?.message}>
          <input id="r-title" className={inputCls(e.title)} {...register('title', { maxLength: { value: 200, message: 'Use 200 characters or fewer' } })} />
        </Field>
        <Field label="Feedback" htmlFor="r-comment" optional error={e.comment?.message}>
          <textarea id="r-comment" rows={4} className={inputCls(e.comment)} {...register('comment', { maxLength: { value: 3000, message: 'Use 3000 characters or fewer' } })} />
        </Field>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" className="accent-sea-600" {...register('isFeatured')} /> Feature on the home page
        </label>
      </form>
    </Modal>
  )
}

function ReplyForm({ review, onClose, onSaved }) {
  const { register, handleSubmit, setError, formState } = useForm({ defaultValues: { adminReply: review.adminReply ?? '' } })
  const onSubmit = async ({ adminReply }) => {
    try {
      await api.patch(`/admin/reviews/${review.id}`, { adminReply: adminReply.trim() || null })
      onSaved('Reply saved')
    } catch (err) {
      applyServerErrors(err, setError, ['adminReply'])
    }
  }
  return (
    <Modal
      title={`Reply to ${review.reviewerName}`}
      onClose={onClose}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" form="reply-form" disabled={formState.isSubmitting}>
            Save reply
          </Btn>
        </>
      }
    >
      <form id="reply-form" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-3">
        <FormAlert>{formState.errors.root?.message}</FormAlert>
        <p className="text-sm text-slate-600">Shown under the review on the website. Leave empty to remove the reply.</p>
        <label htmlFor="reply" className="sr-only">
          Reply
        </label>
        <textarea id="reply" rows={4} className={inputCls(formState.errors.adminReply)} {...register('adminReply', { maxLength: { value: 3000, message: 'Use 3000 characters or fewer' } })} />
      </form>
    </Modal>
  )
}

export default function ReviewsPage() {
  const confirm = useConfirm()
  usePageTitle('Reviews')
  const { user } = useAuth()
  const { notify } = useToast()
  const [filters, setFilters] = useUrlFilters(['status', 'source', 'tourPackageId'])
  const { data: tours } = useApi('/admin/tours', { limit: 100 })
  const { data, meta, loading, error, reload } = useApi('/admin/reviews', { limit: 20, ...filters })
  const [modal, setModal] = useState(null)

  const patch = async (r, body, message) => {
    try {
      await api.patch(`/admin/reviews/${r.id}`, body)
      notify(message)
      reload()
    } catch (err) {
      notify(err.message, 'error')
    }
  }
  const remove = async (r) => {
    const what = r.source === 'LINK' ? 'review' : 'testimonial'
    if (!(await confirm({ title: `Delete the ${what} from ${r.reviewerName}?`, message: 'It is removed from the website. This cannot be undone.', confirmLabel: `Delete ${what}` }))) return
    try {
      await api.delete(`/admin/reviews/${r.id}`)
      notify(what === 'review' ? 'Review deleted' : 'Testimonial deleted')
      reload()
    } catch (err) {
      notify(err.message, 'error')
    }
  }
  const saved = (m) => {
    setModal(null)
    notify(m)
    reload()
  }

  return (
    <>
      <AdminHeader
        title="Reviews"
        subtitle="Travelers can review a completed tour from their reservation link. Reviews appear on the website once approved."
        actions={
          <>
            {user?.role === 'ADMIN' && (
              <Btn variant="outline" onClick={() => setModal({ type: 'link' })}>
                <Link2 size={16} aria-hidden /> Review link
              </Btn>
            )}
            <Btn onClick={() => setModal({ type: 'testimonial' })}>
              <Plus size={16} aria-hidden /> Add testimonial
            </Btn>
          </>
        }
      />
      <Panel padded={false}>
        <FilterBar
          activeCount={['status', 'source', 'tourPackageId'].filter((k) => filters[k]).length}
          onClear={() => setFilters({ status: '', source: '', tourPackageId: '' })}
        >
          <FilterSelect label="Status" value={filters.status} onChange={(status) => setFilters({ status })} options={STATUSES} />
          <FilterSelect label="From" value={filters.source} onChange={(source) => setFilters({ source })} options={SOURCES} allLabel="Everyone" />
          <FilterSelect label="Tour" value={filters.tourPackageId} onChange={(tourPackageId) => setFilters({ tourPackageId })} options={(tours ?? []).map((t) => ({ value: String(t.id), label: t.title }))} />
        </FilterBar>
        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} className="my-8" />
        ) : data?.length === 0 ? (
          <NoResults>No reviews here yet. Travelers can review a completed tour from their reservation link, and you can add a testimonial with “Add testimonial”.</NoResults>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 p-5 lg:flex-row lg:items-start">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StarRating value={r.rating} />
                    <Badge tone={STATUS_TONE[r.status]}>{r.status === 'PENDING' ? 'Waiting for approval' : titleCase(r.status)}</Badge>
                    {r.isFeatured && <Badge tone="brand">Featured</Badge>}
                    <span className="text-xs text-slate-500">{SOURCE_LABEL[r.source] ?? 'Added by staff'}</span>
                  </div>
                  {r.title && <p className="mt-2 font-semibold text-slate-800">{r.title}</p>}
                  {r.comment && <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{r.comment}</p>}
                  <p className="mt-2 text-xs text-slate-500">
                    {r.reviewerName}
                    {r.tourPackage && ` · ${r.tourPackage.title}`}
                    {r.bookingReference && (
                      <>
                        {' · '}
                        <Link to={`/admin/reservations/${r.bookingId}`} className="whitespace-nowrap font-mono text-sea-700 hover:underline">
                          {r.bookingReference}
                        </Link>
                      </>
                    )}
                    {' · '}
                    {new Date(r.createdAt).toLocaleDateString('en-PH', { dateStyle: 'medium' })}
                  </p>
                  {r.adminReply && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">Our reply: {r.adminReply}</p>}
                </div>
                <div className="flex flex-wrap gap-2 lg:w-56 lg:justify-end">
                  {r.status !== 'APPROVED' && (
                    <Btn variant="sea" size="sm" onClick={() => patch(r, { status: 'APPROVED' }, 'Review approved')}>
                      <Eye size={14} aria-hidden /> Approve
                    </Btn>
                  )}
                  {r.status !== 'HIDDEN' && (
                    <Btn variant="outline" size="sm" onClick={() => patch(r, { status: 'HIDDEN', isFeatured: false }, 'Review hidden')}>
                      <EyeOff size={14} aria-hidden /> Hide
                    </Btn>
                  )}
                  {r.status === 'APPROVED' && (
                    <Btn variant="outline" size="sm" onClick={() => patch(r, { isFeatured: !r.isFeatured }, r.isFeatured ? 'No longer featured' : 'Featured on the home page')}>
                      <Star size={14} aria-hidden /> {r.isFeatured ? 'Unfeature' : 'Feature'}
                    </Btn>
                  )}
                  <Btn variant="outline" size="sm" onClick={() => setModal({ type: 'reply', review: r })}>
                    <MessageSquareReply size={14} aria-hidden /> Reply
                  </Btn>
                  {r.source === 'ADMIN' && (
                    <Btn variant="ghost" size="sm" onClick={() => setModal({ type: 'testimonial', review: r })} aria-label="Edit testimonial">
                      <Pencil size={14} aria-hidden />
                    </Btn>
                  )}
                  {r.source !== 'BOOKING' && (
                    <Btn variant="ghost" size="sm" onClick={() => remove(r)} aria-label={r.source === 'LINK' ? 'Delete review' : 'Delete testimonial'}>
                      <Trash2 size={14} className="text-rose-700" aria-hidden />
                    </Btn>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Pagination page={meta?.page ?? 1} totalPages={meta?.totalPages} onChange={(page) => setFilters({ page })} />
      {modal?.type === 'testimonial' && <TestimonialForm review={modal.review} tours={tours ?? []} onClose={() => setModal(null)} onSaved={saved} />}
      {modal?.type === 'reply' && <ReplyForm review={modal.review} onClose={() => setModal(null)} onSaved={saved} />}
      {modal?.type === 'link' && <ReviewLinkModal onClose={() => setModal(null)} />}
    </>
  )
}
