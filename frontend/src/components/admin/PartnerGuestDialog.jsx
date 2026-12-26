import { useNavigate } from 'react-router-dom'
import { useForm, useWatch } from 'react-hook-form'
import api from '../../lib/api'
import { useToast } from '../../context/toast'
import { addDaysYmd, todayYmd } from '../../lib/dates'
import { applyServerErrors } from '../../lib/formErrors'
import useApi from '../../hooks/useApi'
import { Field, FormAlert } from '../ui/Form'
import { inputCls } from '../ui/inputCls'
import Select from '../ui/Select'
import DateInput from '../ui/DateInput'
import { Btn, Modal } from './ui'

/** Same limit as the server: a recent tour can still be added, so the guest can review it. */
const PAST_DAYS = 90
const FIELDS = ['partnerAgency', 'tourPackageId', 'travelDate', 'departureTime', 'tourType', 'numTravelers', 'contact.name', 'contact.email', 'contact.phone', 'meetingPlace', 'adminNotes']

/**
 * Add a guest from another agency who joins one of our tours. They count on the departure list; no amounts
 * or payments are tracked, and no emails go out except the "Completed" one inviting a review.
 */
export default function PartnerGuestDialog({ onClose }) {
  const navigate = useNavigate()
  const { notify } = useToast()
  const { data: tours } = useApi('/admin/tours', { limit: 100 })
  const { data: agencies } = useApi('/admin/partner-agencies')
  const { register, handleSubmit, setError, control, formState } = useForm({
    defaultValues: { partnerAgency: '', tourPackageId: '', travelDate: todayYmd(), departureTime: '', tourType: '', numTravelers: 1, contact: { name: '', email: '', phone: '' }, meetingPlace: '', adminNotes: '' },
  })
  const tourId = useWatch({ control, name: 'tourPackageId' })
  const { data: tour } = useApi(tourId ? `/admin/tours/${tourId}` : null)
  const times = tour?.dailyDepartures ? (tour.dailyDepartureTimes?.length ? tour.dailyDepartureTimes : [tour.dailyDepartureTime].filter(Boolean)) : []
  const bothTypes = tour && tour.offersJoiners && tour.offersPrivate
  const e = formState.errors
  const choices = (tours ?? []).filter((t) => t.status !== 'ARCHIVED')

  const onSubmit = async (v) => {
    const body = {
      partnerAgency: v.partnerAgency.trim(),
      tourPackageId: Number(v.tourPackageId),
      travelDate: v.travelDate,
      numTravelers: Number(v.numTravelers),
      contact: { name: v.contact.name.trim(), ...(v.contact.email.trim() && { email: v.contact.email.trim() }), ...(v.contact.phone.trim() && { phone: v.contact.phone.trim() }) },
      ...(times.length > 1 && v.departureTime && { departureTime: v.departureTime }),
      ...(bothTypes && v.tourType && { tourType: v.tourType }),
      ...(v.meetingPlace.trim() && { meetingPlace: v.meetingPlace.trim() }),
      ...(v.adminNotes.trim() && { adminNotes: v.adminNotes.trim() }),
    }
    try {
      const res = await api.post('/admin/bookings/partner', body)
      notify(`Guest added: ${res.data.data.referenceNo}`)
      navigate(`/admin/reservations/${res.data.data.id}`)
    } catch (err) {
      applyServerErrors(err, setError, FIELDS)
    }
  }

  return (
    <Modal
      title="Add a guest from another agency"
      onClose={onClose}
      size="lg"
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            Cancel
          </Btn>
          <Btn variant="accent" type="submit" form="partner-guest" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Adding…' : 'Add guest'}
          </Btn>
        </>
      }
    >
      <form id="partner-guest" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <p className="text-sm text-slate-600">For tourists booked through another agency who join one of your tours. They show on the departure list. Amounts and payments are not tracked, and they get no emails except the one inviting a review after the tour.</p>
        <FormAlert>{e.root?.message}</FormAlert>
        <Field label="Agency they came from" htmlFor="pg-agency" error={e.partnerAgency?.message}>
          <input id="pg-agency" list="pg-agencies" autoComplete="off" className={inputCls(e.partnerAgency)} {...register('partnerAgency', { validate: (v) => v.trim().length > 0 || 'Enter the agency’s name', maxLength: { value: 150, message: 'Use 150 characters or fewer' } })} />
          <datalist id="pg-agencies">
            {(agencies ?? []).map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tour or van transfer" htmlFor="pg-tour" error={e.tourPackageId?.message}>
            <Select id="pg-tour" className={inputCls(e.tourPackageId)} {...register('tourPackageId', { required: 'Choose a tour or van transfer' })}>
              <option value="">Choose…</option>
              {choices.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                  {t.kind === 'VAN' ? ' (van)' : ''}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Date" htmlFor="pg-date" hint={`Up to ${PAST_DAYS} days ago, so a guest can still review a recent tour.`} error={e.travelDate?.message}>
            <DateInput id="pg-date" min={addDaysYmd(todayYmd(), -PAST_DAYS)} className={inputCls(e.travelDate)} {...register('travelDate', { required: 'Choose the date' })} />
          </Field>
          {times.length > 1 && (
            <Field label="Departure time" htmlFor="pg-time" error={e.departureTime?.message}>
              <Select id="pg-time" className={inputCls(e.departureTime)} {...register('departureTime', { required: 'Choose the departure time' })}>
                <option value="">Choose…</option>
                {times.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {bothTypes && (
            <Field label="Tour type" htmlFor="pg-type" error={e.tourType?.message}>
              <Select id="pg-type" className={inputCls(e.tourType)} {...register('tourType')}>
                <option value="JOINERS">Joiners (shared)</option>
                <option value="PRIVATE">Private</option>
              </Select>
            </Field>
          )}
          <Field label={tour?.kind === 'VAN' ? 'Passengers' : 'Travelers'} htmlFor="pg-pax" error={e.numTravelers?.message}>
            <input id="pg-pax" type="number" min={1} max={100} inputMode="numeric" className={inputCls(e.numTravelers)} {...register('numTravelers', { required: 'Enter the number of travelers', min: { value: 1, message: 'At least 1' }, max: { value: 100, message: 'At most 100' } })} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Guest’s name" htmlFor="pg-name" error={e.contact?.name?.message}>
            <input id="pg-name" autoComplete="off" className={inputCls(e.contact?.name)} {...register('contact.name', { validate: (v) => v.trim().length > 0 || 'Enter the guest’s name', maxLength: { value: 200, message: 'Use 200 characters or fewer' } })} />
          </Field>
          <Field label="Email" htmlFor="pg-email" optional hint="Used only to send the review link after the tour." error={e.contact?.email?.message}>
            <input id="pg-email" type="email" autoComplete="off" className={inputCls(e.contact?.email)} {...register('contact.email', { pattern: { value: /^\S+@\S+\.\S+$/, message: 'Enter a valid email address' } })} />
          </Field>
          <Field label="Phone" htmlFor="pg-phone" optional error={e.contact?.phone?.message}>
            <input id="pg-phone" type="tel" autoComplete="off" className={inputCls(e.contact?.phone)} {...register('contact.phone')} />
          </Field>
          <Field label="Pick-up location" htmlFor="pg-place" optional error={e.meetingPlace?.message}>
            <input id="pg-place" autoComplete="off" className={inputCls(e.meetingPlace)} {...register('meetingPlace', { maxLength: { value: 255, message: 'Use 255 characters or fewer' } })} />
          </Field>
        </div>
        <Field label="Notes for staff" htmlFor="pg-notes" optional error={e.adminNotes?.message}>
          <textarea id="pg-notes" rows={2} className={inputCls(e.adminNotes)} {...register('adminNotes', { maxLength: { value: 5000, message: 'Use 5000 characters or fewer' } })} />
        </Field>
      </form>
    </Modal>
  )
}
