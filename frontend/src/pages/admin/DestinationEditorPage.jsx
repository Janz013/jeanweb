import { useId, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useForm, useWatch } from 'react-hook-form'
import { ArrowRight, Eye, ExternalLink, FileText, Map as MapIcon, MapPin, Trash2 } from 'lucide-react'
import api from '../../lib/api'
import useApi from '../../hooks/useApi'
import usePageTitle from '../../hooks/usePageTitle'
import { useToast } from '../../context/toast'
import { Btn } from '../../components/admin/ui'
import { CharCount, EditorChecklist, EditorHero, FeatureToggle, Section, StatusPicker } from '../../components/admin/editor'
import Photo from '../../components/ui/Photo'
import { stagedCount, uploadStagedPhotos } from '../../lib/photoUpload'
import ImageManager from '../../components/admin/ImageManager'
import { Field, FormAlert } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import { ErrorState, Loading } from '../../components/ui/States'
import AdminNotFound from './AdminNotFound'
import { applyServerErrors } from '../../lib/formErrors'
import { openEditorSections } from '../../lib/editorSections'
import { useConfirm } from '../../context/confirm'

const toForm = (d) => ({
  name: d?.name ?? '',
  country: d?.country ?? 'Philippines',
  region: d?.region ?? '',
  city: d?.city ?? '',
  shortDescription: d?.shortDescription ?? '',
  description: d?.description ?? '',
  isFeatured: d?.isFeatured ?? false,
  status: d?.status ?? 'ACTIVE',
})
const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Active', text: 'Shown on the website' },
  { value: 'INACTIVE', label: 'Inactive', text: 'Hidden from the website' },
  { value: 'ARCHIVED', label: 'Archived', text: 'Retired, history kept' },
]
const darkBtn = 'inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/20'
const FIELDS = ['name', 'country', 'region', 'city', 'shortDescription', 'description', 'status']

/** How the destination will look as a card on the website, updated while typing. */
function DestinationPreview({ v, cover, stagedCover, variant, count }) {
  return (
    <div className="overflow-hidden admin-card">
      <p className="flex items-center gap-1.5 border-b border-slate-100 px-5 py-3 text-xs font-semibold text-slate-600">
        <Eye size={14} aria-hidden /> Card preview
      </p>
      <div className="p-4">
        <div className="relative aspect-[4/3] overflow-hidden rounded-xl shadow-sm ring-1 ring-slate-200">
          {stagedCover ? <img src={stagedCover.url} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <Photo src={cover} alt="" width={480} variant={variant} className="absolute inset-0 h-full w-full" />}
          <div className="absolute inset-0 bg-gradient-to-t from-brand-950/90 via-brand-900/30 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-5 text-white">
            {(v.city?.trim() || v.region?.trim()) && <p className="text-[11px] font-semibold text-sea-300">{v.city?.trim() || v.region?.trim()}</p>}
            <p className="mt-1 font-display text-xl font-bold">{v.name?.trim() || 'Destination name'}</p>
            {v.shortDescription?.trim() && <p className="mt-1 line-clamp-2 text-sm text-brand-100">{v.shortDescription}</p>}
            <p className="mt-2 inline-flex items-center gap-1 text-sm font-semibold">
              {count} {count === 1 ? 'tour' : 'tours'} <ArrowRight size={14} aria-hidden />
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Preview + checklist. They watch the form on their own, so typing does not re-render the whole page. */
function DestinationSide({ control, current, staged }) {
  const v = useWatch({ control })
  const editing = Boolean(current)
  const checklist = [
    { label: 'Name', done: Boolean(v.name?.trim()), href: '#details' },
    { label: 'City or region', done: Boolean(v.city?.trim() || v.region?.trim()), href: '#details', optional: true },
    { label: 'Short description', done: Boolean(v.shortDescription?.trim()), href: '#details', optional: true },
    { label: 'Cover photo', done: editing ? Boolean(current.coverImageUrl) : Boolean(staged.cover), href: '#photos' },
    { label: 'Set to Active', done: v.status === 'ACTIVE', href: '#visibility' },
  ]
  return (
    <>
      <DestinationPreview v={v} cover={current?.coverImageUrl} stagedCover={staged.cover} variant={current?.id ?? 0} count={current?.packageCount ?? 0} />
      <EditorChecklist items={checklist} />
    </>
  )
}

function DestinationForm({ destination }) {
  const confirm = useConfirm()
  const editing = Boolean(destination)
  const navigate = useNavigate()
  const { notify } = useToast()
  const formId = useId()
  const [current, setCurrent] = useState(destination)
  const [staged, setStaged] = useState({ cover: null, images: [] })
  const { register, control, handleSubmit, setError, formState } = useForm({ defaultValues: toForm(destination) })
  const e = formState.errors

  const onSubmit = async (v) => {
    const body = {
      name: v.name.trim(),
      country: v.country.trim() || null,
      region: v.region.trim() || null,
      city: v.city.trim() || null,
      shortDescription: v.shortDescription.trim() || null,
      description: v.description.trim() || null,
      isFeatured: v.isFeatured,
      status: v.status,
    }
    let saved
    try {
      const res = editing ? await api.patch(`/admin/destinations/${destination.id}`, body) : await api.post('/admin/destinations', body)
      saved = res.data.data
    } catch (err) {
      openEditorSections()
      return applyServerErrors(err, setError, FIELDS)
    }
    // Saving closes the form and goes back to the list.
    if (editing) {
      notify('Destination saved')
      return navigate('/admin/destinations')
    }
    const photos = stagedCount(staged)
    const failed = photos ? await uploadStagedPhotos('destination', saved.id, staged) : 0
    if (failed) {
      notify(`Destination created, but ${failed} photo(s) did not upload. Try adding them again here.`, 'error')
      return navigate(`/admin/destinations/${saved.id}`, { replace: true })
    }
    notify(photos ? `Destination created with ${photos} photo(s)` : 'Destination created')
    navigate('/admin/destinations', { replace: true })
  }

  const onDelete = async () => {
    if (!(await confirm({ title: `Delete "${current.name}"?`, message: 'The destination and its photos are removed from the website. This cannot be undone.', confirmLabel: 'Delete destination' }))) return
    try {
      await api.delete(`/admin/destinations/${current.id}`)
      notify('Destination deleted')
      navigate('/admin/destinations', { replace: true })
    } catch (err) {
      notify(err.message, 'error')
    }
  }


  return (
    <>
      <EditorHero
        icon={MapIcon}
        eyebrow={editing ? 'Edit destination' : 'Catalogue · New'}
        back={{ to: '/admin/destinations', label: 'All destinations' }}
        title={editing ? current.name : 'New destination'}
        subtitle={editing ? `${current.packageCount ?? 0} tour package(s)` : 'A place your tours go to, with its own page and photos.'}
        actions={
          editing &&
          current.status === 'ACTIVE' && (
            <a href={`/destinations/${current.slug}`} target="_blank" rel="noreferrer" className={darkBtn}>
              View on website <ExternalLink size={14} aria-hidden />
            </a>
          )
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px] xl:items-start">
        <div className="min-w-0 space-y-3 sm:space-y-6">
          <FormAlert>{e.root?.message}</FormAlert>
          <Section id="details" startOpen icon={FileText} title="Details" description="The name and location shown on the website.">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="md:col-span-3">
                <Field label="Name" htmlFor="d-name" error={e.name?.message}>
                  <input id="d-name" placeholder="e.g. El Nido" className={inputCls(e.name)} {...register('name', { required: 'Enter a name', maxLength: { value: 150, message: 'Use 150 characters or fewer' } })} />
                </Field>
              </div>
              <Field label="City / area" htmlFor="d-city" optional>
                <div className="relative">
                  <MapPin size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
                  <input id="d-city" placeholder="e.g. Puerto Princesa City" className={`${inputCls(false)} pl-9`} {...register('city', { maxLength: 100 })} />
                </div>
              </Field>
              <Field label="Region" htmlFor="d-region" optional>
                <input id="d-region" placeholder="e.g. Palawan" className={inputCls(false)} {...register('region', { maxLength: 100 })} />
              </Field>
              <Field label="Country" htmlFor="d-country" optional>
                <input id="d-country" className={inputCls(false)} {...register('country', { maxLength: 100 })} />
              </Field>
              <div className="md:col-span-3">
                <Field label="Short description" htmlFor="d-short" optional hint={<>Shown on destination cards. <CharCount control={control} name="shortDescription" max={500} /></>} error={e.shortDescription?.message}>
                  <textarea id="d-short" rows={2} placeholder="e.g. Limestone cliffs, hidden lagoons and white-sand beaches." className={inputCls(e.shortDescription)} {...register('shortDescription', { maxLength: { value: 500, message: 'Use 500 characters or fewer' } })} />
                </Field>
              </div>
              <div className="md:col-span-3">
                <Field label="Full description" htmlFor="d-desc" optional>
                  <textarea id="d-desc" rows={6} placeholder="What makes this place special, and when to visit." className={inputCls(false)} {...register('description')} />
                </Field>
              </div>
            </div>
          </Section>

          {editing ? (
            <ImageManager
              type="destination"
              parentId={current.id}
              coverImageUrl={current.coverImageUrl}
              images={current.images ?? []}
              onCoverChanged={(coverImageUrl) => setCurrent((c) => ({ ...c, coverImageUrl }))}
              onImagesChanged={(images) => setCurrent((c) => ({ ...c, images }))}
            />
          ) : (
            <ImageManager type="destination" staged={staged} onStagedChange={setStaged} />
          )}

          <Section id="visibility" icon={Eye} title="Visibility" description="Whether guests can see this destination.">
            <div className="space-y-4">
              <StatusPicker name="status" register={register} options={STATUS_OPTIONS} />
              <FeatureToggle register={register} text="Show it in the Places worth the trip section of the home page." />
            </div>
          </Section>

          {/* The save bar is the form itself (see TourEditorPage). */}
          <form id={formId} onSubmit={handleSubmit(onSubmit, openEditorSections)} noValidate className="sticky bottom-0 z-10 -mx-4 flex items-center justify-between gap-3 border-t border-brand-200 bg-white px-4 py-3 sm:mx-0 sm:flex-wrap sm:rounded-lg sm:border sm:px-5">
            {editing && !current.packageCount ? (
              <Btn variant="danger" onClick={onDelete}>
                <Trash2 size={16} aria-hidden /> Delete<span className="max-sm:sr-only"> destination</span>
              </Btn>
            ) : (
              <span className="text-xs text-slate-500 max-sm:hidden">{editing ? 'Destinations with tours cannot be deleted.' : ''}</span>
            )}
            <div className="flex items-center gap-3 max-sm:flex-1 max-sm:justify-end">
              {formState.isDirty && (
                <span className="flex items-center gap-1.5 text-xs font-medium text-amber-700 max-sm:hidden">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden /> Unsaved changes
                </span>
              )}
              <Link to="/admin/destinations" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">
                Cancel
              </Link>
              <Btn type="submit" disabled={formState.isSubmitting || (editing && !formState.isDirty)}>
                {formState.isSubmitting ? (editing ? 'Saving…' : 'Creating…') : editing ? 'Save changes' : 'Create destination'}
              </Btn>
            </div>
          </form>
        </div>

        <aside className="hidden space-y-4 xl:sticky xl:top-20 xl:block" aria-label="Preview and checklist">
          <DestinationSide control={control} current={current} staged={staged} />
        </aside>
      </div>
    </>
  )
}

export default function DestinationEditorPage() {
  const { id } = useParams()
  const isNew = id === undefined
  const { data, loading, error, reload } = useApi(isNew ? null : `/admin/destinations/${encodeURIComponent(id)}`)
  usePageTitle(isNew ? 'New destination' : data?.name ?? 'Destination')
  if (error?.status === 404 || error?.status === 422) return <AdminNotFound what="destination" />
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (loading || (!isNew && !data)) return <Loading className="min-h-[50vh]" />
  return <DestinationForm key={data?.id ?? 'new'} destination={data} />
}
