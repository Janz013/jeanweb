import { useId, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { CalendarCheck, CalendarDays, Car, ChevronDown, ChevronUp, CircleHelp, Clock, Eye, ExternalLink, FileText, ListChecks, MapPin, Package, Plus, Route, Trash2, Wallet } from 'lucide-react'
import api from '../../lib/api'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import { useToast } from '../../context/toast'
import { Btn } from '../../components/admin/ui'
import { CharCount, EditorChecklist, EditorHero, EmptyHint, FeatureToggle, Section, StatusPicker } from '../../components/admin/editor'
import ImageManager from '../../components/admin/ImageManager'
import { Field, FormAlert } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import { ErrorState, Loading } from '../../components/ui/States'
import AdminNotFound from './AdminNotFound'
import { duration, lines, peso } from '../../lib/format'
import Photo from '../../components/ui/Photo'
import { stagedCount, uploadStagedPhotos } from '../../lib/photoUpload'
import { applyServerErrors } from '../../lib/formErrors'
import { openEditorSections } from '../../lib/editorSections'
import Select from '../../components/ui/Select'
import { useConfirm } from '../../context/confirm'

const priceError = (val, label) => {
  const t = String(val ?? '').trim()
  if (!t) return `Enter the ${label}`
  return PRICE_RE.test(t) || 'Enter an amount like 2500 or 2500.50'
}

function PesoInput({ id, error, ...rest }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-semibold text-slate-400" aria-hidden>
        ₱
      </span>
      <input id={id} inputMode="decimal" placeholder="2500" className={`${inputCls(error)} pl-7`} {...rest} />
    </div>
  )
}

/** Filled-in vehicle rows (blank rows are ignored). */
const vehicleRows = (rows) => (rows ?? []).filter((r) => String(r.name ?? '').trim() || String(r.price ?? '').trim())
/** The cheapest vehicle's price: the private "from" price. */
const cheapest = (rows) => vehicleRows(rows).reduce((min, r) => (min == null || Number(r.price) < Number(min) ? String(r.price).trim() : min), null)

/** Private groups choose a vehicle, each one price for the whole vehicle. */
function VehicleFields({ register, control, errors: e }) {
  const { fields, append, remove } = useFieldArray({ control, name: 'privateVehicles' })
  return (
    <div className="space-y-2 sm:col-span-2">
      <p className="text-sm font-medium text-slate-700">
        Vehicles for private groups <span className="font-normal text-slate-500">(optional)</span>
      </p>
      <p className="text-xs text-slate-500">Add the vehicles a private group can choose, for example "Sedan (up to 3)" or "Van (up to 12)". Each has one price for the whole vehicle, whatever the group size. Without vehicles, one private price is used.</p>
      {fields.map((f, i) => (
        <div key={f.id} className="grid grid-cols-[1fr_auto] items-start gap-2 border-b border-slate-100 pb-3 sm:grid-cols-[1fr_8rem_auto] sm:border-0 sm:pb-0">
          {/* On phones the name gets its own line, so it is never cut off. */}
          <div className="col-span-2 sm:col-span-1">
            <label htmlFor={`veh-name-${i}`} className="sr-only">{`Vehicle ${i + 1} name`}</label>
            <input id={`veh-name-${i}`} placeholder="Van (up to 12)" maxLength={100} className={inputCls(e.privateVehicles?.[i]?.name)} {...register(`privateVehicles.${i}.name`, { validate: (val, all) => !all.offersPrivate || Boolean(String(val ?? '').trim()) || 'Enter the vehicle name' })} />
            {e.privateVehicles?.[i]?.name && <p className="mt-1 text-xs text-rose-700">{e.privateVehicles[i].name.message}</p>}
          </div>
          <div>
            <label htmlFor={`veh-price-${i}`} className="sr-only">{`Vehicle ${i + 1} price for the whole vehicle`}</label>
            <PesoInput id={`veh-price-${i}`} error={e.privateVehicles?.[i]?.price} {...register(`privateVehicles.${i}.price`, { validate: (val, all) => !all.offersPrivate || priceError(val, 'price') })} />
            {e.privateVehicles?.[i]?.price && <p className="mt-1 text-xs text-rose-700">{e.privateVehicles[i].price.message}</p>}
          </div>
          <Btn variant="ghost" onClick={() => remove(i)} aria-label={`Remove vehicle ${i + 1}`}>
            <Trash2 size={16} aria-hidden />
          </Btn>
        </div>
      ))}
      {e.privateVehicles?.message && (
        <p className="text-sm text-rose-700" role="alert">
          {e.privateVehicles.message}
        </p>
      )}
      {fields.length < 10 && (
        <Btn variant="outline" size="sm" onClick={() => append({ vehicleId: '', name: '', price: '' })}>
          <Car size={14} aria-hidden /> Add vehicle
        </Btn>
      )}
    </div>
  )
}

/** Joiners (shared tour) and/or private (the group's own vehicle or boat), each with its price. */
function TourTypeFields({ register, control, errors: e, van }) {
  const [joiners, priv, vehicles] = useWatch({ control, name: ['offersJoiners', 'offersPrivate', 'privateVehicles'] })
  const hasVehicles = vehicleRows(vehicles).length > 0
  const box = 'flex items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm'
  return (
    <div className="space-y-3 sm:col-span-2 lg:col-span-3">
      <p className="text-sm font-medium text-slate-700">{van ? 'Van options guests can choose' : 'Tour types guests can choose'}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={box}>
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-sea-600" {...register('offersJoiners', { validate: (val, all) => val || all.offersPrivate || (van ? 'Offer a shared van, a private van or both' : 'Offer at least joiners or private') })} />
          <span>
            <span className="block font-semibold text-brand-700">{van ? 'Shared van' : 'Joiners'}</span>
            <span className="text-slate-500">{van ? 'Passengers share the van with others and pay per seat.' : 'Guests share the tour with other travelers.'}</span>
          </span>
        </label>
        <label className={box}>
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-sea-600" {...register('offersPrivate')} />
          <span>
            <span className="block font-semibold text-brand-700">{van ? 'Private van' : 'Private'}</span>
            <span className="text-slate-500">{van ? 'The whole van for one group, at one price for the van.' : "Just the guest's group, with its own vehicle or boat. Never blocks joiners on the same date."}</span>
          </span>
        </label>
      </div>
      {e.offersJoiners && (
        <p className="text-sm text-rose-700" role="alert">
          {e.offersJoiners.message}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {joiners && (
          <Field label={van ? 'Shared van price per person (₱)' : priv ? 'Joiners price per person (₱)' : 'Price per person (₱)'} htmlFor="t-price" error={e.price?.message} hint={priv ? `A departure date can have its own ${van ? 'shared van' : 'joiners'} price.` : undefined}>
            <PesoInput id="t-price" error={e.price} {...register('price', { validate: (val, all) => !all.offersJoiners || priceError(val, 'price') })} />
          </Field>
        )}
        {priv && !hasVehicles && (
          <Field label={van ? 'Private van price, whole van (₱)' : 'Private price per person (₱)'} htmlFor="t-pprice" error={e.privatePrice?.message} hint={van ? 'One price for the van, whatever the group size (up to its seats). The same on every date.' : 'The same on every date.'}>
            <PesoInput id="t-pprice" error={e.privatePrice} {...register('privatePrice', { validate: (val, all) => !all.offersPrivate || vehicleRows(all.privateVehicles).length > 0 || priceError(val, 'private price') })} />
          </Field>
        )}
        {priv && <VehicleFields register={register} control={control} errors={e} />}
      </div>
    </div>
  )
}

const toForm = (t) => ({
  title: t?.title ?? '',
  destinationId: t?.destinationId ?? t?.destination?.id ?? '',
  categoryId: t?.categoryId ?? t?.category?.id ?? '',
  price: t?.price ?? '',
  offersJoiners: t?.offersJoiners ?? true,
  offersPrivate: t?.offersPrivate ?? false,
  // With vehicles it only mirrors the cheapest one: never offer that as a per-person price.
  privatePrice: t?.privateVehicles?.length ? '' : (t?.privatePrice ?? ''),
  privateVehicles: (t?.privateVehicles ?? []).map((v) => ({ vehicleId: v.id, name: v.name, price: v.price })), // not "id": useFieldArray uses that name for its own keys
  routeFrom: t?.routeFrom ?? '',
  travelTime: t?.travelTime ?? '',
  departureTimes: (t?.dailyDepartureTimes?.length ? t.dailyDepartureTimes : t?.dailyDepartureTime ? [t.dailyDepartureTime] : []).map((time) => ({ time })),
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
  itinerary: (t?.itinerary ?? []).map((d) => ({ time: d.time ?? '', title: d.title, description: d.description ?? '', meals: d.meals ?? '', accommodation: d.accommodation ?? '' })),
  isFeatured: t?.isFeatured ?? false,
  status: t?.status ?? 'INACTIVE',
  dailyDepartures: t?.dailyDepartures ?? true,
  dailyDepartureTime: t?.dailyDepartureTime ?? '',
})

const FIELDS = ['routeFrom', 'travelTime', 'dailyDepartureTimes', 'title', 'destinationId', 'categoryId', 'price', 'offersJoiners', 'privatePrice', 'privateVehicles', 'durationDays', 'durationNights', 'minTravelers', 'maxTravelersPerBooking', 'cancellationCutoffDays', 'meetingPoint', 'shortDescription', 'description', 'travelRequirements', 'whatToBring', 'status', 'dailyDepartureTime']
const PRICE_RE = /^\d{1,10}(\.\d{1,2})?$/
// The "from" price guests see: joiners if offered, otherwise the private price.
const shownPrice = (v) => (v.offersJoiners !== false ? v.price : v.offersPrivate && cheapest(v.privateVehicles) != null ? cheapest(v.privateVehicles) : v.privatePrice)
const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Active', text: 'Shown on the website and bookable' },
  { value: 'INACTIVE', label: 'Inactive', text: 'Hidden from the website' },
  { value: 'ARCHIVED', label: 'Archived', text: 'Retired, history kept' },
]
const darkBtn = 'inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/20'
const num = (label, min, max) => ({ required: `Enter ${label}`, min: { value: min, message: `At least ${min}` }, max: { value: max, message: `At most ${max}` } })

/**
 * The itinerary as the API takes it. A day tour's items carry a time and are saved in time order;
 * a longer tour's items are its days, in the order shown.
 */
function itineraryBody(items, byTime) {
  const rows = items.map((d) => ({ time: byTime ? d.time || null : null, title: d.title.trim(), description: d.description.trim() || null, meals: d.meals.trim() || null, accommodation: byTime ? null : d.accommodation.trim() || null }))
  if (byTime) rows.sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99'))
  return rows.map((d, i) => ({ dayNumber: i + 1, ...d }))
}

/** How the tour will look as a card on the website, updated while typing. */
function TourPreview({ v, destinations, cover, stagedCover, variant, van }) {
  const dest = destinations.find((d) => String(d.id) === String(v.destinationId))
  const days = Number(v.durationDays) || 1
  return (
    <div className="overflow-hidden admin-card">
      <p className="flex items-center gap-1.5 border-b border-slate-100 px-5 py-3 text-xs font-semibold text-slate-600">
        <Eye size={14} aria-hidden /> Card preview
      </p>
      <div className="p-4">
        <div className="overflow-hidden rounded-xl shadow-sm ring-1 ring-slate-200">
          <div className="relative aspect-[16/10] bg-slate-100">
            {stagedCover ? <img src={stagedCover.url} alt="" className="h-full w-full object-cover" /> : <Photo src={cover} alt="" width={480} variant={variant} className="h-full w-full" />}
            {v.isFeatured && <span className="absolute left-3 top-3 rounded-full bg-accent-600 px-2.5 py-0.5 text-xs font-semibold text-white">Featured</span>}
          </div>
          <div className="p-4">
            <p className="flex items-center gap-1 text-[11px] font-semibold text-sea-700">
              <MapPin size={12} aria-hidden /> {van ? `${v.routeFrom?.trim() || 'From'} → ${dest?.name ?? 'To'}` : dest?.name ?? 'Destination'}
            </p>
            <p className={`mt-1 line-clamp-2 font-display text-lg font-bold ${v.title?.trim() ? 'text-brand-700' : 'text-slate-300'}`}>{v.title?.trim() || (van ? 'Van transfer title' : 'Tour title')}</p>
            {v.shortDescription?.trim() && <p className="mt-1 line-clamp-2 text-sm text-slate-500">{v.shortDescription}</p>}
            <p className="mt-2 flex items-center gap-1 text-xs text-slate-500">
              <Clock size={12} aria-hidden /> {van ? v.travelTime?.trim() || 'Travel time' : duration(days, Number(v.durationNights) || 0)}
            </p>
            <div className="mt-3 border-t border-slate-100 pt-3">
              <span className="block text-xs text-slate-500">From</span>
              <span className="font-display text-xl font-bold text-brand-700">{PRICE_RE.test(String(shownPrice(v) ?? '')) ? peso(shownPrice(v)) : '₱ —'}</span>
              <span className="text-xs text-slate-500"> / {van && v.offersJoiners === false ? 'van' : 'person'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Settings for the automatic daily departures; shown only when the tour runs every day. */
function DailyFields({ control, register, e, van }) {
  const on = useWatch({ control, name: 'dailyDepartures' })
  const times = useFieldArray({ control, name: 'departureTimes' })
  if (!on)
    return (
      <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600 ring-1 ring-slate-200">
        Only the dates you add are bookable. Add them under <Link to="/admin/schedules?view=calendar" className="font-semibold text-sea-700 hover:underline">Schedules → Calendar</Link> or with “Add departure”.
      </p>
    )
  if (van)
    return (
      <div className="space-y-3">
        <p className="text-sm font-medium text-slate-700">Departure times <span className="font-normal text-slate-500">(one trip leaves at each time, every day)</span></p>
        <ul className="flex flex-wrap items-end gap-3">
          {times.fields.map((f, i) => (
            <li key={f.id} className="flex items-center gap-1">
              <input
                type="time"
                aria-label={`Departure time ${i + 1}`}
                className={`${inputCls(e.departureTimes?.[i]?.time)} w-36`}
                {...register(`departureTimes.${i}.time`, { required: 'Enter the time or remove it' })}
              />
              <Btn variant="ghost" size="sm" className="hover:!bg-rose-50 hover:!text-rose-700" onClick={() => times.remove(i)} aria-label={`Remove departure time ${i + 1}`}>
                <Trash2 size={14} aria-hidden />
              </Btn>
            </li>
          ))}
          <li>
            <Btn variant="outline" size="sm" onClick={() => times.append({ time: '' })} disabled={times.fields.length >= 12}>
              <Plus size={14} aria-hidden /> Add a time
            </Btn>
          </li>
        </ul>
        {e.departureTimes?.some?.((x) => x?.time) && (
          <p className="text-sm text-rose-700" role="alert">
            Enter each time, or remove the empty ones.
          </p>
        )}
        <p className="text-sm text-slate-500">Guests pick a date and one of these times. Every day stays open until you switch it off under Schedules.</p>
      </div>
    )
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Pick-up time" htmlFor="t-dtime" optional error={e.dailyDepartureTime?.message}>
        <input id="t-dtime" type="time" className={inputCls(e.dailyDepartureTime)} {...register('dailyDepartureTime', { pattern: { value: /^([01]\d|2[0-3]):[0-5]\d$/, message: 'Use a time like 07:00' } })} />
      </Field>
      <p className="self-end text-sm text-slate-500 sm:pb-2.5">Guests can pick any date: every day stays open until you switch it off under Schedules.</p>
    </div>
  )
}

/** Preview + checklist. They watch the form on their own, so typing does not re-render the whole page. */
function TourSide({ control, destinations, current, staged, van }) {
  const v = useWatch({ control })
  const editing = Boolean(current)
  const checklist = [
    { label: 'Title', done: Boolean(v.title?.trim()), href: '#basics' },
    van ? { label: 'Route (from and to)', done: Boolean(v.destinationId && v.routeFrom?.trim()), href: '#basics' } : { label: 'Destination and category', done: Boolean(v.destinationId && v.categoryId), href: '#basics' },
    { label: 'Cover photo', done: editing ? Boolean(current.coverImageUrl) : Boolean(staged.cover), href: '#photos' },
    { label: van ? 'Price' : 'Price per person', done: PRICE_RE.test(String(shownPrice(v) ?? '')) && (!v.offersPrivate || !v.offersJoiners || vehicleRows(v.privateVehicles).length > 0 || PRICE_RE.test(String(v.privatePrice ?? ''))), href: '#pricing' },
    { label: 'Short description', done: Boolean(v.shortDescription?.trim()), href: '#basics', optional: true },
    { label: "What's included", done: Boolean(v.inclusions?.trim()), href: '#included', optional: true },
    ...(van ? [] : [{ label: 'Itinerary', done: (v.itinerary?.length ?? 0) > 0, href: '#itinerary', optional: true }]),
    { label: 'Set to Active', done: v.status === 'ACTIVE', href: '#visibility' },
  ]
  return (
    <>
      <TourPreview v={v} destinations={destinations} cover={current?.coverImageUrl} stagedCover={staged.cover} variant={current?.id ?? 0} van={van} />
      <EditorChecklist items={checklist} />
    </>
  )
}

function TourForm({ tour, destinations, categories, van = false }) {
  const confirm = useConfirm()
  const editing = Boolean(tour)
  const navigate = useNavigate()
  const { notify } = useToast()
  const [current, setCurrent] = useState(tour)
  const formId = useId()
  const [staged, setStaged] = useState({ cover: null, images: [] })
  const { register, control, handleSubmit, setError, formState } = useForm({ defaultValues: toForm(tour) })
  const { fields, append, remove, move } = useFieldArray({ control, name: 'itinerary' })
  const faq = useFieldArray({ control, name: 'faqs' })
  const e = formState.errors
  // A day tour's itinerary is the plan for that one day, hour by hour; longer tours go day by day.
  const byTime = (Number(useWatch({ control, name: 'durationDays' })) || 1) <= 1
  const base = van ? '/admin/vans' : '/admin/tours'
  const noun = van ? 'Van transfer' : 'Tour'

  const onSubmit = async (v) => {
    const body = {
      title: v.title.trim(),
      destinationId: Number(v.destinationId),
      categoryId: van ? null : Number(v.categoryId),
      // A private-only tour's base price is its private price (the server sets it).
      price: String(shownPrice(v)).trim(),
      offersJoiners: v.offersJoiners,
      offersPrivate: v.offersPrivate,
      // With vehicles, the server sets the private price to the cheapest one.
      privatePrice: v.offersPrivate ? (cheapest(v.privateVehicles) ?? String(v.privatePrice).trim()) : null,
      ...(v.offersPrivate && { privateVehicles: vehicleRows(v.privateVehicles).map((r) => ({ ...(r.vehicleId && { id: r.vehicleId }), name: String(r.name).trim(), price: String(r.price).trim() })) }),
      durationDays: van ? 1 : Number(v.durationDays),
      durationNights: van ? 0 : Number(v.durationNights),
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
      ...(!van && { itinerary: itineraryBody(v.itinerary, Number(v.durationDays) <= 1) }),
      isFeatured: v.isFeatured,
      status: v.status,
      dailyDepartures: v.dailyDepartures,
      ...(van
        ? {
            kind: 'VAN',
            routeFrom: v.routeFrom.trim() || null,
            travelTime: v.travelTime.trim() || null,
            dailyDepartureTimes: v.departureTimes.map((t) => t.time).filter(Boolean),
            dailyDepartureTime: v.departureTimes.map((t) => t.time).filter(Boolean).sort()[0] ?? null,
          }
        : { dailyDepartureTime: v.dailyDepartureTime || null }),
    }
    let saved
    try {
      const res = editing ? await api.patch(`/admin/tours/${tour.id}`, body) : await api.post('/admin/tours', body)
      saved = res.data.data
    } catch (err) {
      openEditorSections()
      return applyServerErrors(err, setError, FIELDS)
    }
    // Saving closes the form and goes back to the list.
    if (editing) {
      notify(`${noun} saved`)
      return navigate(base)
    }
    const photos = stagedCount(staged)
    const failed = photos ? await uploadStagedPhotos('tour', saved.id, staged) : 0
    if (failed) {
      notify(`${noun} created, but ${failed} photo(s) did not upload. Try adding them again here.`, 'error')
      return navigate(`${base}/${saved.id}`, { replace: true })
    }
    notify(photos ? `${noun} created with ${photos} photo(s).` : `${noun} created.`)
    navigate(base, { replace: true })
  }

  const onDelete = async () => {
    if (!(await confirm({ title: `Delete "${tour.title}"?`, message: 'Its departures without reservations are deleted too. This cannot be undone.', confirmLabel: 'Delete tour' }))) return
    try {
      await api.delete(`/admin/tours/${tour.id}`)
      notify(`${noun} deleted`)
      navigate(base, { replace: true })
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const addDay = () => append({ time: '', title: '', description: '', meals: '', accommodation: '' })
  const addFaq = () => faq.append({ question: '', answer: '' })

  return (
    <>
      <EditorHero
        icon={Package}
        eyebrow={editing ? (van ? 'Edit van transfer' : 'Edit tour package') : 'Catalogue · New'}
        back={{ to: base, label: van ? 'All van transfers' : 'All tours' }}
        title={editing ? current.title : van ? 'New van transfer' : 'New tour package'}
        subtitle={editing ? `${current.scheduleCount} departure(s) · ${current.bookingCount} reservation(s)` : 'Fill in the details and photos. It stays hidden until you set it to Active.'}
        actions={
          editing && (
            <>
              {current.status === 'ACTIVE' && (
                <a href={`/${van ? 'vans' : 'tours'}/${current.slug}`} target="_blank" rel="noreferrer" className={darkBtn}>
                  View on website <ExternalLink size={14} aria-hidden />
                </a>
              )}
              <Link to={`/admin/schedules?tourPackageId=${current.id}`} className={darkBtn}>
                <CalendarDays size={15} aria-hidden /> Departures
              </Link>
            </>
          )
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px] xl:items-start">
        <div className="min-w-0 space-y-3 sm:space-y-6">
          <FormAlert>{e.root?.message}</FormAlert>

          <Section id="basics" startOpen icon={FileText} title="Basics" description={van ? 'The name and the route. Shown everywhere the van transfer appears.' : 'The name and where it goes. Shown everywhere the tour appears.'}>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <Field label="Title" htmlFor="t-title" error={e.title?.message}>
                  <input id="t-title" placeholder={van ? 'e.g. Puerto Princesa to El Nido van' : 'e.g. Underground River Day Tour'} className={inputCls(e.title)} {...register('title', { required: 'Enter a title', maxLength: { value: 200, message: 'Use 200 characters or fewer' } })} />
                </Field>
              </div>
              {van && (
                <Field label="Leaving from" htmlFor="t-from" error={e.routeFrom?.message} hint="The town or area where the van picks guests up, e.g. Puerto Princesa.">
                  <input id="t-from" placeholder="e.g. Puerto Princesa" className={inputCls(e.routeFrom)} {...register('routeFrom', { required: van && 'Enter where the van leaves from', maxLength: { value: 150, message: 'Use 150 characters or fewer' } })} />
                </Field>
              )}
              <Field label={van ? 'Going to' : 'Destination'} htmlFor="t-dest" error={e.destinationId?.message}>
                <Select id="t-dest" className={inputCls(e.destinationId)} {...register('destinationId', { required: 'Choose a destination' })}>
                  <option value="">Choose…</option>
                  {destinations.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </Select>
              </Field>
              {!van && (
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
              )}
              <div className="md:col-span-2">
                <Field label="Short description" htmlFor="t-short" optional error={e.shortDescription?.message} hint={<>One or two sentences shown on tour cards. <CharCount control={control} name="shortDescription" max={500} /></>}>
                  <textarea id="t-short" rows={2} placeholder={van ? 'e.g. Air-conditioned van from the airport straight to your hotel.' : 'e.g. Paddle into the Puerto Princesa Underground River, a UNESCO World Heritage Site.'} className={inputCls(e.shortDescription)} {...register('shortDescription', { maxLength: { value: 500, message: 'Use 500 characters or fewer' } })} />
                </Field>
              </div>
              <div className="md:col-span-2">
                <Field label="Full description" htmlFor="t-desc" optional error={e.description?.message}>
                  <textarea id="t-desc" rows={6} placeholder={van ? 'Describe the trip: the van, stops on the way, luggage.' : 'Describe the day: what guests will see and do.'} className={inputCls(e.description)} {...register('description', { maxLength: { value: 20000, message: 'Too long' } })} />
                </Field>
              </div>
            </div>
          </Section>

          {editing ? (
            <ImageManager
              type="tour"
              parentId={current.id}
              coverImageUrl={current.coverImageUrl}
              images={current.images ?? []}
              onCoverChanged={(coverImageUrl) => setCurrent((c) => ({ ...c, coverImageUrl }))}
              onImagesChanged={(images) => setCurrent((c) => ({ ...c, images }))}
            />
          ) : (
            <ImageManager type="tour" staged={staged} onStagedChange={setStaged} />
          )}

          <Section
            id="pricing"
            icon={Wallet}
           
            title={van ? 'Price, travel time and passengers' : 'Price, length and group size'}
            description={van ? 'What guests pay, how long the trip takes and how many fit in the van.' : 'What guests pay, how long it takes and how many can book at once.'}
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <TourTypeFields register={register} control={control} errors={e} van={van} />
              {van ? (
                <Field label="Travel time" htmlFor="t-ttime" optional error={e.travelTime?.message} hint='Shown to guests, e.g. "About 5–6 hours".'>
                  <input id="t-ttime" placeholder="e.g. About 5–6 hours" className={inputCls(e.travelTime)} {...register('travelTime', { maxLength: { value: 100, message: 'Use 100 characters or fewer' } })} />
                </Field>
              ) : (
                <>
                  <Field label="Days" htmlFor="t-days" error={e.durationDays?.message}>
                    <input id="t-days" type="number" className={inputCls(e.durationDays)} {...register('durationDays', num('the number of days', 1, 60))} />
                  </Field>
                  <Field label="Nights" htmlFor="t-nights" error={e.durationNights?.message}>
                    <input id="t-nights" type="number" className={inputCls(e.durationNights)} {...register('durationNights', num('the number of nights', 0, 60))} />
                  </Field>
                </>
              )}
              <Field label={van ? 'Minimum passengers per reservation' : 'Minimum travelers per reservation'} htmlFor="t-min" error={e.minTravelers?.message}>
                <input id="t-min" type="number" className={inputCls(e.minTravelers)} {...register('minTravelers', { ...num('a number', 1, 50), validate: (val, all) => Number(val) <= Number(all.maxTravelersPerBooking) || 'Cannot be more than the maximum' })} />
              </Field>
              <Field label={van ? 'Seats per van (most passengers per reservation)' : 'Maximum travelers per reservation'} htmlFor="t-max" error={e.maxTravelersPerBooking?.message} hint={van ? 'Not shown to guests; the passenger count stops here.' : undefined}>
                <input id="t-max" type="number" className={inputCls(e.maxTravelersPerBooking)} {...register('maxTravelersPerBooking', num('a number', 1, 50))} />
              </Field>
              <Field label="Online cancellation cutoff (days)" htmlFor="t-cut" error={e.cancellationCutoffDays?.message} hint="Confirmed reservations can be cancelled online until this many days before departure.">
                <input id="t-cut" type="number" className={inputCls(e.cancellationCutoffDays)} {...register('cancellationCutoffDays', num('a number', 0, 90))} />
              </Field>
              <div className="sm:col-span-2 lg:col-span-3">
                <Field label={van ? 'Pick-up point' : 'Meeting point / pick-up'} htmlFor="t-meet" optional error={e.meetingPoint?.message}>
                  <input id="t-meet" placeholder="e.g. Hotel pick-up within Puerto Princesa city" className={inputCls(e.meetingPoint)} {...register('meetingPoint', { maxLength: { value: 255, message: 'Use 255 characters or fewer' } })} />
                </Field>
              </div>
            </div>
          </Section>

          <Section id="departures" icon={CalendarDays} title={van ? 'Departure days and times' : 'Departure days'} description={van ? 'Which days and at what times the van leaves.' : 'Which days guests can book this tour.'}>
            <div className="space-y-4">
              <FeatureToggle
                register={register}
                name="dailyDepartures"
                label="Runs every day"
                icon={CalendarCheck}
                iconCls="text-accent-600"
                text="Every day is open for booking automatically. To close a day (weather, holiday), use Schedules → Calendar."
              />
              <DailyFields control={control} register={register} e={e} van={van} />
            </div>
          </Section>

          <Section id="included" icon={ListChecks} title="What's included" description="Lists shown on the tour page. Write one item per line.">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Inclusions" htmlFor="t-inc" optional hint="One per line.">
                <textarea id="t-inc" rows={7} placeholder={'Hotel pick-up and drop-off\nEnvironmental and entrance fees\nLunch'} className={inputCls(false)} {...register('inclusions')} />
              </Field>
              <Field label="Exclusions" htmlFor="t-exc" optional hint="One per line.">
                <textarea id="t-exc" rows={7} placeholder={'Personal expenses\nTips for the guide'} className={inputCls(false)} {...register('exclusions')} />
              </Field>
              <Field label="Travel requirements" htmlFor="t-req" optional hint="One per line. Shown on the tour page and in the reservation form." error={e.travelRequirements?.message}>
                <textarea id="t-req" rows={4} placeholder="Valid ID for every traveler" className={inputCls(e.travelRequirements)} {...register('travelRequirements', { maxLength: { value: 5000, message: 'Too long' } })} />
              </Field>
              <Field label="What to bring" htmlFor="t-bring" optional hint="One per line, e.g. Valid ID, Sunscreen, Swimwear. Shown on the tour page." error={e.whatToBring?.message}>
                <textarea id="t-bring" rows={4} placeholder={'Sunscreen\nSwimwear\nWaterproof bag'} className={inputCls(e.whatToBring)} {...register('whatToBring', { maxLength: { value: 3000, message: 'Too long' } })} />
              </Field>
            </div>
          </Section>

          {!van && (
          <Section
            id="itinerary"
            icon={Route}
           
            title="Itinerary"
            description={byTime ? 'The plan for the day, hour by hour (this is a day tour).' : 'The plan, day by day.'}
            actions={
              fields.length > 0 && (
                <Btn variant="outline" size="sm" onClick={addDay}>
                  <Plus size={14} aria-hidden /> {byTime ? 'Add a stop' : 'Add day'}
                </Btn>
              )
            }
          >
            {fields.length === 0 ? (
              <EmptyHint
                icon={Route}
                title="No itinerary yet"
                text={byTime ? 'Add each part of the day with its time, e.g. 7:00 AM hotel pick-up, 9:00 AM boat ride.' : 'Add a day to describe what happens, the meals and where guests stay.'}
                action={
                  <Btn variant="outline" size="sm" onClick={addDay}>
                    <Plus size={14} aria-hidden /> {byTime ? 'Add a stop' : 'Add day'}
                  </Btn>
                }
              />
            ) : (
              <>
                {byTime && <p className="mb-3 text-sm text-slate-500">Give each stop its time: stops are saved in time order (any without a time go last). A tour longer than one day (Days above 1) is planned day by day instead.</p>}
                <ol className="space-y-4">
                  {fields.map((f, i) => {
                    const label = byTime ? `Stop ${i + 1}` : `Day ${i + 1}`
                    return (
                      <li key={f.id} className="rounded-xl border border-slate-200 bg-slate-50/40 p-4">
                        <div className="mb-3 flex items-center justify-between">
                          <p className="flex items-center gap-2.5 font-semibold text-slate-800">
                            <span className="grid h-7 w-7 place-items-center rounded-full bg-amber-100 text-xs font-bold text-amber-800">{i + 1}</span>
                            {label}
                          </p>
                          <div className="flex gap-1">
                            <Btn variant="ghost" size="sm" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Move ${label.toLowerCase()} up`}>
                              <ChevronUp size={14} aria-hidden />
                            </Btn>
                            <Btn variant="ghost" size="sm" onClick={() => move(i, i + 1)} disabled={i === fields.length - 1} aria-label={`Move ${label.toLowerCase()} down`}>
                              <ChevronDown size={14} aria-hidden />
                            </Btn>
                            <Btn variant="ghost" size="sm" className="hover:!bg-rose-50 hover:!text-rose-700" onClick={() => remove(i)} aria-label={`Remove ${label.toLowerCase()}`}>
                              <Trash2 size={14} aria-hidden />
                            </Btn>
                          </div>
                        </div>
                        <div className={`grid gap-3 ${byTime ? 'md:grid-cols-[9rem_1fr]' : 'md:grid-cols-2'}`}>
                          {byTime && (
                            <Field label="Time" htmlFor={`it-${i}-time`} error={e.itinerary?.[i]?.time?.message}>
                              <input id={`it-${i}-time`} type="time" className={inputCls(e.itinerary?.[i]?.time)} {...register(`itinerary.${i}.time`)} />
                            </Field>
                          )}
                          <div className={byTime ? '' : 'md:col-span-2'}>
                            <Field label={byTime ? 'What happens' : 'Title'} htmlFor={`it-${i}-title`} error={e.itinerary?.[i]?.title?.message}>
                              <input id={`it-${i}-title`} placeholder={byTime ? 'e.g. Hotel pick-up' : 'e.g. Underground River and Sabang beach'} className={inputCls(e.itinerary?.[i]?.title)} {...register(`itinerary.${i}.title`, { required: byTime ? 'Each stop needs a title' : 'Each day needs a title', maxLength: { value: 200, message: 'Use 200 characters or fewer' } })} />
                            </Field>
                          </div>
                          <div className="md:col-span-2">
                            <Field label={byTime ? 'Details' : 'What happens'} htmlFor={`it-${i}-desc`} optional>
                              <textarea id={`it-${i}-desc`} rows={byTime ? 2 : 3} className={inputCls(false)} {...register(`itinerary.${i}.description`)} />
                            </Field>
                          </div>
                          <div className={byTime ? 'md:col-span-2' : ''}>
                            <Field label="Meals" htmlFor={`it-${i}-meals`} optional>
                              <input id={`it-${i}-meals`} placeholder="e.g. Lunch" className={inputCls(false)} {...register(`itinerary.${i}.meals`, { maxLength: 100 })} />
                            </Field>
                          </div>
                          {!byTime && (
                            <Field label="Accommodation" htmlFor={`it-${i}-acc`} optional>
                              <input id={`it-${i}-acc`} className={inputCls(false)} {...register(`itinerary.${i}.accommodation`, { maxLength: 200 })} />
                            </Field>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ol>
              </>
            )}
          </Section>
          )}

          <Section
            id="faqs"
            icon={CircleHelp}
           
            title="Frequently asked questions"
            description="Answers to what guests usually ask."
            actions={
              faq.fields.length > 0 && (
                <Btn variant="outline" size="sm" onClick={addFaq} disabled={faq.fields.length >= 30}>
                  <Plus size={14} aria-hidden /> Add question
                </Btn>
              )
            }
          >
            {faq.fields.length === 0 ? (
              <EmptyHint
                icon={CircleHelp}
                title="No questions yet"
                text="Common ones: Is lunch included? Is it suitable for kids? What if it rains?"
                action={
                  <Btn variant="outline" size="sm" onClick={addFaq}>
                    <Plus size={14} aria-hidden /> Add question
                  </Btn>
                }
              />
            ) : (
              <ol className="space-y-4">
                {faq.fields.map((f, i) => (
                  <li key={f.id} className="rounded-xl border border-slate-200 bg-slate-50/40 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <p className="flex items-center gap-2.5 font-semibold text-slate-800">
                        <span className="grid h-7 w-7 place-items-center rounded-full bg-slate-200 text-xs font-bold text-slate-700">{i + 1}</span>
                        Question {i + 1}
                      </p>
                      <Btn variant="ghost" size="sm" className="hover:!bg-rose-50 hover:!text-rose-700" onClick={() => faq.remove(i)} aria-label={`Remove question ${i + 1}`}>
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
            )}
          </Section>

          <Section id="visibility" icon={Eye} title="Visibility" description="Whether guests can see and book this tour.">
            <div className="space-y-4">
              <StatusPicker name="status" register={register} options={STATUS_OPTIONS} />
              <FeatureToggle register={register} text="Guest favorites on the home page are the most-booked ones. Featured tours come first among tours booked equally often (for example before any reservations)." />
            </div>
          </Section>

          {/* The save bar is the form itself: the fields above belong to it through react-hook-form,
              and the photo captions (which save on their own) can never submit it by pressing Enter. */}
          <form id={formId} onSubmit={handleSubmit(onSubmit, openEditorSections)} noValidate className="sticky bottom-0 z-10 -mx-4 flex items-center justify-between gap-3 border-t border-brand-200 bg-white px-4 py-3 sm:mx-0 sm:flex-wrap sm:rounded-lg sm:border sm:px-5">
            {editing && current.bookingCount === 0 ? (
              <Btn variant="danger" onClick={onDelete}>
                <Trash2 size={16} aria-hidden /> Delete<span className="max-sm:sr-only"> tour</span>
              </Btn>
            ) : (
              <span className="text-xs text-slate-500 max-sm:hidden">{editing ? 'Tours with reservations can be archived but not deleted.' : ''}</span>
            )}
            <div className="flex items-center gap-3 max-sm:flex-1 max-sm:justify-end">
              {formState.isDirty && (
                <span className="flex items-center gap-1.5 text-xs font-medium text-amber-700 max-sm:hidden">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden /> Unsaved changes
                </span>
              )}
              <Link to="/admin/tours" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">
                Cancel
              </Link>
              <Btn type="submit" disabled={formState.isSubmitting || (editing && !formState.isDirty)}>
                {formState.isSubmitting ? (editing ? 'Saving…' : 'Creating…') : editing ? 'Save changes' : van ? 'Create van transfer' : 'Create tour'}
              </Btn>
            </div>
          </form>
        </div>

        <aside className="hidden space-y-4 xl:sticky xl:top-20 xl:block" aria-label="Preview and checklist">
          <TourSide control={control} destinations={destinations} current={current} staged={staged} van={van} />
        </aside>
      </div>
    </>
  )
}

/** Editor for a tour package, or (kind="VAN" when creating) a van transfer. An existing one keeps its own type. */
export default function TourEditorPage({ kind = 'TOUR' }) {
  const { id } = useParams()
  const isNew = id === undefined
  const tour = useApi(isNew ? null : `/admin/tours/${encodeURIComponent(id)}`)
  const destinations = useApi('/admin/destinations', { limit: 100 })
  const categories = useApi('/admin/categories')
  const van = isNew ? kind === 'VAN' : tour.data?.kind === 'VAN'
  usePageTitle(isNew ? (van ? 'New van transfer' : 'New tour') : tour.data?.title ?? 'Tour')

  const failed = tour.error || destinations.error || categories.error
  if (tour.error?.status === 404 || tour.error?.status === 422) return <AdminNotFound what="tour" />
  if (failed) return <ErrorState error={failed} onRetry={() => [tour, destinations, categories].forEach((x) => x.reload())} />
  if (tour.loading || destinations.loading || categories.loading || (!isNew && !tour.data)) return <Loading className="min-h-[50vh]" />
  return <TourForm key={tour.data?.id ?? `new-${kind}`} tour={tour.data} destinations={destinations.data ?? []} categories={categories.data ?? []} van={van} />
}
