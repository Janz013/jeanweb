import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useForm, useWatch } from 'react-hook-form'
import { CheckCircle2, Star } from 'lucide-react'
import api from '../../lib/api'
import Container from '../../components/ui/Container'
import Select from '../../components/ui/Select'
import { Field, FormAlert } from '../../components/ui/Form'
import { inputCls } from '../../components/ui/inputCls'
import { ErrorState, PageSkeleton } from '../../components/ui/States'
import usePageTitle from '../../hooks/usePageTitle'
import { applyServerErrors } from '../../lib/formErrors'
import { formatDate } from '../../lib/format'

const EMPTY = { tourPackageId: '', rating: 0, reviewerName: '', title: '', comment: '', website: '' }

/** Search engines must not list this page: only people the admin gave the link to should find it. */
function useNoIndex() {
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])
}

/**
 * The hidden review page (/review/<key>), for two kinds of link:
 * - the admin's general link: the traveler chooses the tour they joined;
 * - a reservation's group link (sent to the lead traveler after the tour, shared with the group): the
 *   tour is already known, and it takes one review per traveler.
 */
export default function ReviewLinkPage() {
  const { key } = useParams()
  usePageTitle('Review your tour')
  useNoIndex()
  const [state, setState] = useState({ link: null, error: null })
  const [thanks, setThanks] = useState(null)
  const { register, handleSubmit, setError, setValue, reset, control, formState } = useForm({ defaultValues: EMPTY })
  const rating = useWatch({ control, name: 'rating' })
  const e = formState.errors

  useEffect(() => {
    let live = true
    api.get(`/review-link/${encodeURIComponent(key)}`).then(
      (res) => live && setState({ link: res.data.data, error: null }),
      (err) => live && setState({ link: null, error: err })
    )
    return () => {
      live = false
    }
  }, [key])

  const link = state.link
  const group = link?.mode === 'BOOKING'
  const full = group && link.reviewed >= link.travelers

  const onSubmit = async (v) => {
    try {
      const body = { ...(!group && { tourPackageId: Number(v.tourPackageId) }), rating: v.rating, reviewerName: v.reviewerName.trim(), ...(v.title.trim() && { title: v.title.trim() }), ...(v.comment.trim() && { comment: v.comment.trim() }), ...(v.website && { website: v.website }) }
      const res = await api.post(`/review-link/${encodeURIComponent(key)}/reviews`, body)
      setThanks(res.data.message || 'Thank you! Your review will appear once approved.')
      reset(EMPTY)
      if (group) setState((st) => ({ ...st, link: { ...st.link, reviewed: st.link.reviewed + 1 } }))
    } catch (err) {
      applyServerErrors(err, setError, ['tourPackageId', 'rating', 'reviewerName', 'title', 'comment'])
    }
  }

  if (state.error) {
    return (
      <Container className="py-12 sm:py-16">
        <ErrorState error={state.error} className="max-w-lg" />
      </Container>
    )
  }
  if (!link) return <PageSkeleton />

  return (
    <Container className="py-8 sm:py-14">
      <div className="mx-auto max-w-xl">
        <h1 className="text-2xl font-extrabold sm:text-3xl">How was your tour?</h1>
        {group ? (
          <p className="mt-2 text-slate-600">
            Thank you for joining <strong className="font-semibold text-slate-800">{link.tour.title}</strong> on {formatDate(link.travelDate)}.
            {link.travelers > 1 && ' Everyone in your group can send their own review.'}
          </p>
        ) : (
          <p className="mt-2 text-slate-600">Thank you for travelling with us. Choose the tour you joined and tell us about it. Everyone in your group can send their own review.</p>
        )}
        {group && link.travelers > 1 && (
          <p className="mt-2 text-sm text-slate-500" data-testid="review-count">
            {link.reviewed} of {link.travelers} travelers have reviewed.
          </p>
        )}

        {thanks ? (
          <div className="mt-6 rounded-2xl bg-white px-4 py-6 text-center ring-1 ring-slate-200 sm:p-8" role="status">
            <CheckCircle2 size={36} className="mx-auto text-sea-700" aria-hidden />
            <p className="mt-3 font-semibold text-slate-800">{thanks}</p>
            {!full && (
              <button type="button" onClick={() => setThanks(null)} className="mt-5 rounded-lg px-4 py-2 text-sm font-semibold text-brand-700 ring-1 ring-slate-300 hover:bg-slate-50">
                {group ? 'Send a review for another traveler' : 'Review another tour'}
              </button>
            )}
          </div>
        ) : full ? (
          <div className="mt-6 rounded-2xl bg-white px-4 py-6 text-center ring-1 ring-slate-200 sm:p-8" role="status">
            <CheckCircle2 size={36} className="mx-auto text-sea-700" aria-hidden />
            <p className="mt-3 font-semibold text-slate-800">Everyone in your group has left a review. Thank you!</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-5 rounded-2xl bg-white px-4 py-5 ring-1 ring-slate-200 sm:p-8">
            <FormAlert>{e.root?.message}</FormAlert>
            {!group && (
              <Field label="Tour" htmlFor="rl-tour" error={e.tourPackageId?.message}>
                <Select id="rl-tour" className={inputCls(e.tourPackageId)} {...register('tourPackageId', { required: 'Choose the tour you joined' })}>
                  <option value="">Choose the tour you joined</option>
                  {link.tours.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.kind === 'VAN' ? `${t.title} (van transfer)` : t.title}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <div>
              <p className="text-sm font-medium text-slate-700" id="rl-rating">
                Your rating
              </p>
              <input type="hidden" {...register('rating', { validate: (v) => v >= 1 || 'Please choose a rating' })} />
              <div className="mt-1 flex gap-1" role="radiogroup" aria-labelledby="rl-rating">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n === 1 ? '' : 's'}`} onClick={() => setValue('rating', n, { shouldValidate: true })} className="p-1">
                    <Star size={30} className={n <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'} aria-hidden />
                  </button>
                ))}
              </div>
              {e.rating && (
                <p className="mt-1 text-sm text-rose-700" role="alert">
                  {e.rating.message}
                </p>
              )}
            </div>
            <Field label="Your name" htmlFor="rl-name" hint="Shown with your review." error={e.reviewerName?.message}>
              <input id="rl-name" autoComplete="name" className={inputCls(e.reviewerName)} {...register('reviewerName', { required: 'Please enter your name', validate: (v) => v.trim().length > 0 || 'Please enter your name', maxLength: { value: 150, message: 'Use 150 characters or fewer' } })} />
            </Field>
            <Field label="Title" htmlFor="rl-title" optional error={e.title?.message}>
              <input id="rl-title" className={inputCls(e.title)} {...register('title', { maxLength: { value: 200, message: 'Use 200 characters or fewer' } })} />
            </Field>
            <Field label="Your review" htmlFor="rl-comment" optional error={e.comment?.message}>
              <textarea id="rl-comment" rows={5} className={inputCls(e.comment)} {...register('comment', { maxLength: { value: 3000, message: 'Use 3000 characters or fewer' } })} />
            </Field>
            {/* Honeypot: people never see or fill this. */}
            <div className="hidden" aria-hidden="true">
              <label htmlFor="rl-website">Website</label>
              <input id="rl-website" tabIndex={-1} autoComplete="off" {...register('website')} />
            </div>
            <button type="submit" disabled={formState.isSubmitting} className="w-full rounded-lg bg-brand-700 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60 sm:w-auto">
              {formState.isSubmitting ? 'Sending…' : 'Send review'}
            </button>
            <p className="text-xs text-slate-500">Your review shows on our website after we check it.</p>
          </form>
        )}
      </div>
    </Container>
  )
}
