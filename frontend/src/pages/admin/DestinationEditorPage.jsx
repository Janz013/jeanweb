import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { ExternalLink, Trash2 } from 'lucide-react'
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
import { applyServerErrors } from '../../lib/formErrors'
import Select from '../../components/ui/Select'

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
const FIELDS = ['name', 'country', 'region', 'city', 'shortDescription', 'description', 'status']

function DestinationForm({ destination }) {
  const editing = Boolean(destination)
  const navigate = useNavigate()
  const { notify } = useToast()
  const [current, setCurrent] = useState(destination)
  const { register, handleSubmit, setError, reset, formState } = useForm({ defaultValues: toForm(destination) })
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
    try {
      const res = editing ? await api.patch(`/admin/destinations/${destination.id}`, body) : await api.post('/admin/destinations', body)
      if (editing) {
        setCurrent(res.data.data)
        reset(toForm(res.data.data))
        notify('Destination saved')
      } else {
        notify('Destination created. You can add photos now.')
        navigate(`/admin/destinations/${res.data.data.id}`, { replace: true })
      }
    } catch (err) {
      applyServerErrors(err, setError, FIELDS)
    }
  }

  const onDelete = async () => {
    if (!window.confirm(`Delete "${current.name}"? This cannot be undone.`)) return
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
      <AdminHeader
        back={{ to: '/admin/destinations', label: 'All destinations' }}
        title={editing ? current.name : 'New destination'}
        subtitle={editing ? `${current.packageCount ?? 0} tour package(s)` : undefined}
        actions={
          editing &&
          current.status === 'ACTIVE' && (
            <a href={`/destinations/${current.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-slate-50">
              View on website <ExternalLink size={14} aria-hidden />
            </a>
          )
        }
      />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        <FormAlert>{e.root?.message}</FormAlert>
        <Panel title="Details">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="md:col-span-3">
              <Field label="Name" htmlFor="d-name" error={e.name?.message}>
                <input id="d-name" className={inputCls(e.name)} {...register('name', { required: 'Enter a name', maxLength: { value: 150, message: 'Use 150 characters or fewer' } })} />
              </Field>
            </div>
            <Field label="City / area" htmlFor="d-city" optional>
              <input id="d-city" className={inputCls(false)} {...register('city', { maxLength: 100 })} />
            </Field>
            <Field label="Region" htmlFor="d-region" optional>
              <input id="d-region" className={inputCls(false)} {...register('region', { maxLength: 100 })} />
            </Field>
            <Field label="Country" htmlFor="d-country" optional>
              <input id="d-country" className={inputCls(false)} {...register('country', { maxLength: 100 })} />
            </Field>
            <div className="md:col-span-3">
              <Field label="Short description" htmlFor="d-short" optional hint="Shown on destination cards." error={e.shortDescription?.message}>
                <textarea id="d-short" rows={2} className={inputCls(e.shortDescription)} {...register('shortDescription', { maxLength: { value: 500, message: 'Use 500 characters or fewer' } })} />
              </Field>
            </div>
            <div className="md:col-span-3">
              <Field label="Full description" htmlFor="d-desc" optional>
                <textarea id="d-desc" rows={6} className={inputCls(false)} {...register('description')} />
              </Field>
            </div>
            <Field label="Status" htmlFor="d-status">
              <Select id="d-status" className={inputCls(false)} {...register('status')}>
                <option value="ACTIVE">Active: shown on the website</option>
                <option value="INACTIVE">Inactive: hidden</option>
                <option value="ARCHIVED">Archived</option>
              </Select>
            </Field>
            <label className="flex items-center gap-2 self-end pb-2.5 text-sm text-slate-700 md:col-span-2">
              <input type="checkbox" className="h-4 w-4 accent-sea-600" {...register('isFeatured')} /> Feature on the home page
            </label>
          </div>
        </Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {editing && !current.packageCount ? (
            <Btn variant="danger" onClick={onDelete}>
              <Trash2 size={16} aria-hidden /> Delete destination
            </Btn>
          ) : (
            <span />
          )}
          <Btn type="submit" disabled={formState.isSubmitting || (editing && !formState.isDirty)}>
            {formState.isSubmitting ? 'Saving…' : editing ? 'Save changes' : 'Create destination'}
          </Btn>
        </div>
      </form>
      {editing && (
        <div className="mt-6">
          <ImageManager
            type="destination"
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
