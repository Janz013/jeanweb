import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useFieldArray, useForm } from 'react-hook-form'
import { ExternalLink, Plus, Trash2 } from 'lucide-react'
import api from '../../lib/api'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import { useToast } from '../../context/toast'
import { AdminHeader, Btn, Panel } from '../../components/admin/ui'
import ImageManager from '../../components/admin/ImageManager'
import { Field, FormAlert } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import { ErrorState, Loading } from '../../components/ui/States'
import AdminNotFound from './AdminNotFound'
import { lines } from '../../lib/format'
import { applyServerErrors } from '../../lib/formErrors'
import Select from '../../components/ui/Select'

const toForm = (t) => ({
  title: t?.title ?? '',
  destinationId: t?.destinationId ?? t?.destination?.id ?? '',
  categoryId: t?.categoryId ?? t?.category?.id ?? '',
  price: t?.price ?? '',
  durationDays: t?.durationDays ?? 1,
  durationNights: t?.durationNights ?? 0,
  minTravelers: t?.minTravelers ?? 1,
  maxTravelersPerBooking: t?.maxTravelersPerBooking ?? 20,
  cancellationCutoffDays: t?.cancellationCutoffDays ?? 1,
  meetingPoint: t?.meetingPoint ?? '',
  shortDescription: t?.shortDescription ?? '',
  description: t?.description ?? '',
  travelRequirements: t?.travelRequirements ?? '',
  whatToBring: t?.whatToBring ?? '',
  faqs: (t?.faqs ?? []).map((f) => ({ question: f.question, answer: f.answer })),
  inclusions: (t?.inclusions ?? []).join('\n'),
  exclusions: (t?.exclusions ?? []).join('\n'),
  itinerary: (t?.itinerary ?? []).map((d) => ({ title: d.title, description: d.description ?? '', meals: d.meals ?? '', accommodation: d.accommodation ?? '' })),
  isFeatured: t?.isFeatured ?? false,
  status: t?.status ?? 'INACTIVE',
})

const FIELDS = ['title', 'destinationId', 'categoryId', 'price', 'durationDays', 'durationNights', 'minTravelers', 'maxTravelersPerBooking', 'cancellationCutoffDays', 'meetingPoint', 'shortDescription', 'description', 'travelRequirements', 'whatToBring', 'status']
const num = (label, min, max) => ({ required: `Enter ${label}`, min: { value: min, message: `At least ${min}` }, max: { value: max, message: `At most ${max}` } })

function TourForm({ tour, destinations, categories }) {
  const editing = Boolean(tour)
  const navigate = useNavigate()
  const { notify } = useToast()
  const [current, setCurrent] = useState(tour)
  const { register, control, handleSubmit, setError, reset, formState } = useForm({ defaultValues: toForm(tour) })
  const { fields, append, remove, move } = useFieldArray({ control, name: 'itinerary' })
  const faq = useFieldArray({ control, name: 'faqs' })
  const e = formState.errors

  const onSubmit = async (v) => {
    const body = {
      title: v.title.trim(),
      destinationId: Number(v.destinationId),
      categoryId: Number(v.categoryId),
      price: String(v.price).trim(),
      durationDays: Number(v.durationDays),
      durationNights: Number(v.durationNights),
      minTravelers: Number(v.minTravelers),
      maxTravelersPerBooking: Number(v.maxTravelersPerBooking),
      cancellationCutoffDays: Number(v.cancellationCutoffDays),
      meetingPoint: v.meetingPoint.trim() || null,
      shortDescription: v.shortDescription.trim() || null,
      description: v.description.trim() || null,
      travelRequirements: v.travelRequirements.trim() || null,
      whatToBring: v.whatToBring.trim() || null,
      faqs: v.faqs.map((f) => ({ question: f.question.trim(), answer: f.answer.trim() })).filter((f) => f.question && f.answer),
      inclusions: lines(v.inclusions),
      exclusions: lines(v.exclusions),
      itinerary: v.itinerary.map((d, i) => ({ dayNumber: i + 1, title: d.title.trim(), description: d.description.trim() || null, meals: d.meals.trim() || null, accommodation: d.accommodation.trim() || null })),
      isFeatured: v.isFeatured,
      status: v.status,
    }
    try {
      const res = editing ? await api.patch(`/admin/tours/${tour.id}`, body) : await api.post('/admin/tours', body)
      const saved = res.data.data
      if (editing) {
        setCurrent(saved)
        reset(toForm(saved))
        notify('Tour saved')
      } else {
        notify('Tour created. Now add photos and departure dates.')
        navigate(`/admin/tours/${saved.id}`, { replace: true })
      }
    } catch (err) {
      applyServerErrors(err, setError, FIELDS)
    }
  }

  const onDelete = async () => {
    if (!window.confirm(`Delete "${tour.title}"? Its departures without reservations are deleted too. This cannot be undone.`)) return
    try {
      await api.delete(`/admin/tours/${tour.id}`)
      notify('Tour deleted')
      navigate('/admin/tours', { replace: true })
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  return (
    <>
      <AdminHeader
        back={{ to: '/admin/tours', label: 'All tours' }}
        title={editing ? current.title : 'New tour package'}
        subtitle={editing ? `${current.scheduleCount} departure(s) · ${current.bookingCount} reservation(s)` : 'Saved as Inactive until you set it to Active.'}
        actions={
          editing && (
            <>
              {current.status === 'ACTIVE' && (
                <a href={`/tours/${current.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-slate-50">
                  View on website <ExternalLink size={14} aria-hidden />
                </a>
              )}
              <Link to={`/admin/schedules?tourPackageId=${current.id}`} className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-slate-50">
                Departures
              </Link>
            </>
          )
        }
      />

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        <FormAlert>{e.root?.message}</FormAlert>

        <Panel title="Basics">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <Field label="Title" htmlFor="t-title" error={e.title?.message}>
                <input id="t-title" className={inputCls(e.title)} {...register('title', { required: 'Enter a title', maxLength: { value: 200, message: 'Use 200 characters or fewer' } })} />
              </Field>
            </div>
            <Field label="Destination" htmlFor="t-dest" error={e.destinationId?.message}>
              <Select id="t-dest" className={inputCls(e.destinationId)} {...register('destinationId', { required: 'Choose a destination' })}>
                <option value="">Choose…</option>
                {destinations.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Category" htmlFor="t-cat" error={e.categoryId?.message}>
              <Select id="t-cat" className={inputCls(e.categoryId)} {...register('categoryId', { required: 'Choose a category' })}>
                <option value="">Choose…</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="md:col-span-2">
              <Field label="Short description" htmlFor="t-short" optional error={e.shortDescription?.message} hint="One or two sentences shown on tour cards.">
                <textarea id="t-short" rows={2} className={inputCls(e.shortDescription)} {...register('shortDescription', { maxLength: { value: 500, message: 'Use 500 characters or fewer' } })} />
              </Field>
            </div>
            <div className="md:col-span-2">
              <Field label="Full description" htmlFor="t-desc" optional error={e.description?.message}>
                <textarea id="t-desc" rows={6} className={inputCls(e.description)} {...register('description', { maxLength: { value: 20000, message: 'Too long' } })} />
              </Field>
            </div>
          </div>
        </Panel>

        <Panel title="Price, length and group size">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Price per person (₱)" htmlFor="t-price" error={e.price?.message}>
              <input id="t-price" inputMode="decimal" className={inputCls(e.price)} {...register('price', { required: 'Enter the price', pattern: { value: /^\d{1,10}(\.\d{1,2})?$/, message: 'Enter an amount like 2500 or 2500.50' } })} />
            </Field>
            <Field label="Days" htmlFor="t-days" error={e.durationDays?.message}>
              <input id="t-days" type="number" className={inputCls(e.durationDays)} {...register('durationDays', num('the number of days', 1, 60))} />
            </Field>
            <Field label="Nights" htmlFor="t-nights" error={e.durationNights?.message}>
              <input id="t-nights" type="number" className={inputCls(e.durationNights)} {...register('durationNights', num('the number of nights', 0, 60))} />
            </Field>
            <Field label="Minimum travelers per reservation" htmlFor="t-min" error={e.minTravelers?.message}>
              <input id="t-min" type="number" className={inputCls(e.minTravelers)} {...register('minTravelers', { ...num('a number', 1, 50), validate: (v, all) => Number(v) <= Number(all.maxTravelersPerBooking) || 'Cannot be more than the maximum' })} />
            </Field>
            <Field label="Maximum travelers per reservation" htmlFor="t-max" error={e.maxTravelersPerBooking?.message}>
              <input id="t-max" type="number" className={inputCls(e.maxTravelersPerBooking)} {...register('maxTravelersPerBooking', num('a number', 1, 50))} />
            </Field>
            <Field label="Online cancellation cutoff (days)" htmlFor="t-cut" error={e.cancellationCutoffDays?.message} hint="Confirmed reservations can be cancelled online until this many days before departure.">
              <input id="t-cut" type="number" className={inputCls(e.cancellationCutoffDays)} {...register('cancellationCutoffDays', num('a number', 0, 90))} />
            </Field>
            <div className="sm:col-span-2 lg:col-span-3">
              <Field label="Meeting point / pick-up" htmlFor="t-meet" optional error={e.meetingPoint?.message}>
                <input id="t-meet" className={inputCls(e.meetingPoint)} {...register('meetingPoint', { maxLength: { value: 255, message: 'Use 255 characters or fewer' } })} />
              </Field>
            </div>
          </div>
        </Panel>

        <Panel title="What's included">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Inclusions" htmlFor="t-inc" optional hint="One per line.">
              <textarea id="t-inc" rows={8} className={inputCls(false)} {...register('inclusions')} />
            </Field>
            <Field label="Exclusions" htmlFor="t-exc" optional hint="One per line.">
              <textarea id="t-exc" rows={8} className={inputCls(false)} {...register('exclusions')} />
            </Field>
            <div className="md:col-span-2">
              <Field label="Travel requirements" htmlFor="t-req" optional hint="One per line. Shown on the tour page and in the reservation form." error={e.travelRequirements?.message}>
                <textarea id="t-req" rows={4} className={inputCls(e.travelRequirements)} {...register('travelRequirements', { maxLength: { value: 5000, message: 'Too long' } })} />
              </Field>
            </div>
            <div className="md:col-span-2">
              <Field label="What to bring" htmlFor="t-bring" optional hint="One per line, e.g. Valid ID, Sunscreen, Swimwear. Shown on the tour page." error={e.whatToBring?.message}>
                <textarea id="t-bring" rows={4} className={inputCls(e.whatToBring)} {...register('whatToBring', { maxLength: { value: 3000, message: 'Too long' } })} />
              </Field>
            </div>
          </div>
        </Panel>

        <Panel
          title="Itinerary"
          actions={
            <Btn variant="outline" size="sm" onClick={() => append({ title: '', description: '', meals: '', accommodation: '' })}>
              <Plus size={14} aria-hidden /> Add day
            </Btn>
          }
        >
          {fields.length === 0 && <p className="text-sm text-slate-500">No itinerary yet.</p>}
          <ol className="space-y-4">
            {fields.map((f, i) => (
              <li key={f.id} className="rounded-xl border border-slate-200 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <p className="font-semibold text-brand-700">Day {i + 1}</p>
                  <div className="flex gap-1">
                    <Btn variant="ghost" size="sm" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Move day ${i + 1} up`}>
                      ↑
                    </Btn>
                    <Btn variant="ghost" size="sm" onClick={() => move(i, i + 1)} disabled={i === fields.length - 1} aria-label={`Move day ${i + 1} down`}>
                      ↓
                    </Btn>
                    <Btn variant="ghost" size="sm" onClick={() => remove(i)} aria-label={`Remove day ${i + 1}`}>
                      <Trash2 size={14} aria-hidden />
                    </Btn>
                  </div>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="md:col-span-2">
                    <Field label="Title" htmlFor={`it-${i}-title`} error={e.itinerary?.[i]?.title?.message}>
                      <input id={`it-${i}-title`} className={inputCls(e.itinerary?.[i]?.title)} {...register(`itinerary.${i}.title`, { required: 'Each day needs a title', maxLength: { value: 200, message: 'Use 200 characters or fewer' } })} />
                    </Field>
                  </div>
                  <div className="md:col-span-2">
                    <Field label="What happens" htmlFor={`it-${i}-desc`} optional>
                      <textarea id={`it-${i}-desc`} rows={3} className={inputCls(false)} {...register(`itinerary.${i}.description`)} />
                    </Field>
                  </div>
                  <Field label="Meals" htmlFor={`it-${i}-meals`} optional>
                    <input id={`it-${i}-meals`} className={inputCls(false)} {...register(`itinerary.${i}.meals`, { maxLength: 100 })} />
                  </Field>
                  <Field label="Accommodation" htmlFor={`it-${i}-acc`} optional>
                    <input id={`it-${i}-acc`} className={inputCls(false)} {...register(`itinerary.${i}.accommodation`, { maxLength: 200 })} />
                  </Field>
                </div>
              </li>
            ))}
          </ol>
        </Panel>

        <Panel
          title="Frequently asked questions"
          actions={
            <Btn variant="outline" size="sm" onClick={() => faq.append({ question: '', answer: '' })} disabled={faq.fields.length >= 30}>
              <Plus size={14} aria-hidden /> Add question
            </Btn>
          }
        >
          {faq.fields.length === 0 && <p className="text-sm text-slate-500">No questions yet. Common ones: Is lunch included? Is it suitable for kids? What if it rains?</p>}
          <ol className="space-y-4">
            {faq.fields.map((f, i) => (
              <li key={f.id} className="rounded-xl border border-slate-200 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <p className="font-semibold text-brand-700">Question {i + 1}</p>
                  <Btn variant="ghost" size="sm" onClick={() => faq.remove(i)} aria-label={`Remove question ${i + 1}`}>
                    <Trash2 size={14} aria-hidden />
                  </Btn>
                </div>
                <div className="space-y-3">
                  <Field label="Question" htmlFor={`faq-${i}-q`} error={e.faqs?.[i]?.question?.message}>
                    <input id={`faq-${i}-q`} className={inputCls(e.faqs?.[i]?.question)} {...register(`faqs.${i}.question`, { required: 'Enter the question', maxLength: { value: 300, message: 'Use 300 characters or fewer' } })} />
                  </Field>
                  <Field label="Answer" htmlFor={`faq-${i}-a`} error={e.faqs?.[i]?.answer?.message}>
                    <textarea id={`faq-${i}-a`} rows={2} className={inputCls(e.faqs?.[i]?.answer)} {...register(`faqs.${i}.answer`, { required: 'Enter the answer', maxLength: { value: 3000, message: 'Use 3000 characters or fewer' } })} />
                  </Field>
                </div>
              </li>
            ))}
          </ol>
        </Panel>

        <Panel title="Visibility">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Status" htmlFor="t-status">
              <Select id="t-status" className={inputCls(false)} {...register('status')}>
                <option value="ACTIVE">Active: shown on the website and bookable</option>
                <option value="INACTIVE">Inactive: hidden from the website</option>
                <option value="ARCHIVED">Archived: retired, history kept</option>
              </Select>
            </Field>
            <label className="flex items-center gap-2 self-end pb-2.5 text-sm text-slate-700">
              <input type="checkbox" className="h-4 w-4 accent-sea-600" {...register('isFeatured')} /> Feature on the home page
            </label>
          </div>
        </Panel>

        <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-5">
          {editing && current.bookingCount === 0 ? (
            <Btn variant="danger" onClick={onDelete}>
              <Trash2 size={16} aria-hidden /> Delete tour
            </Btn>
          ) : (
            <span className="text-xs text-slate-500">{editing ? 'Tours with reservations can be archived but not deleted.' : ''}</span>
          )}
          <div className="flex items-center gap-3">
            {formState.isDirty && <span className="text-xs text-amber-700">Unsaved changes</span>}
            <Btn type="submit" disabled={formState.isSubmitting || (editing && !formState.isDirty)}>
              {formState.isSubmitting ? 'Saving…' : editing ? 'Save changes' : 'Create tour'}
            </Btn>
          </div>
        </div>
      </form>

      {editing && (
        <div className="mt-6">
          <ImageManager
            type="tour"
            parentId={current.id}
            coverImageUrl={current.coverImageUrl}
            images={current.images ?? []}
            onCoverChanged={(coverImageUrl) => setCurrent((c) => ({ ...c, coverImageUrl }))}
            onImagesChanged={(images) => setCurrent((c) => ({ ...c, images }))}
          />
        </div>
      )}
    </>
  )
}

export default function TourEditorPage() {
  const { id } = useParams()
  const isNew = id === undefined
  const tour = useApi(isNew ? null : `/admin/tours/${encodeURIComponent(id)}`)
  const destinations = useApi('/admin/destinations', { limit: 100 })
  const categories = useApi('/admin/categories')
  usePageTitle(isNew ? 'New tour' : tour.data?.title ?? 'Tour')

  const failed = tour.error || destinations.error || categories.error
  if (tour.error?.status === 404 || tour.error?.status === 422) return <AdminNotFound what="tour" />
  if (failed) return <ErrorState error={failed} onRetry={() => [tour, destinations, categories].forEach((x) => x.reload())} />
  if (tour.loading || destinations.loading || categories.loading || (!isNew && !tour.data)) return <Loading className="min-h-[50vh]" />
  return <TourForm key={tour.data?.id ?? 'new'} tour={tour.data} destinations={destinations.data ?? []} categories={categories.data ?? []} />
}
