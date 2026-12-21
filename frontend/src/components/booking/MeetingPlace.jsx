import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { MapPin } from 'lucide-react'
import { Field, FormAlert } from '../ui/Form'
import { inputCls } from '../ui/inputCls'
import { applyServerErrors } from '../../lib/formErrors'
import { MEETING_PLACE_RULES } from '../../lib/meetingPlace'


/**
 * Shows the customer's pick-up location (hotel or address for pick-up) and, when allowed, lets it be changed.
 * `onSave(value)` gets the trimmed value or null, and should throw the API error if saving fails.
 */
export default function MeetingPlace({ value, editable, onSave, tourMeetingPoint, idPrefix = 'mp' }) {
  const [open, setOpen] = useState(false)
  const { register, handleSubmit, setError, reset, formState } = useForm({ defaultValues: { meetingPlace: value ?? '' } })
  const e = formState.errors
  const submit = async ({ meetingPlace }) => {
    try {
      await onSave(meetingPlace.trim() || null)
      setOpen(false)
    } catch (err) {
      applyServerErrors(err, setError, ['meetingPlace'])
    }
  }
  const start = () => {
    reset({ meetingPlace: value ?? '' })
    setOpen(true)
  }

  if (open) {
    return (
      <form onSubmit={handleSubmit(submit)} noValidate className="mt-2 space-y-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
        <FormAlert>{e.root?.message}</FormAlert>
        <Field label="Pick-up location" htmlFor={`${idPrefix}-input`} optional error={e.meetingPlace?.message} hint={tourMeetingPoint ? `For this tour: ${tourMeetingPoint}` : 'Hotel name and address, or where we should meet you.'}>
          <input id={`${idPrefix}-input`} autoFocus className={inputCls(e.meetingPlace)} placeholder="e.g. Hotel name, street, Puerto Princesa" {...register('meetingPlace', MEETING_PLACE_RULES)} />
        </Field>
        <div className="flex gap-2">
          <button type="submit" disabled={formState.isSubmitting} className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60">
            {formState.isSubmitting ? 'Saving…' : 'Save pick-up location'}
          </button>
          <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50">
            Cancel
          </button>
        </div>
      </form>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <MapPin size={16} className="text-accent-600" aria-hidden />
      <span className="text-slate-500">Pick-up location:</span>
      {value ? <span className="font-medium text-slate-800">{value}</span> : <span className="italic text-slate-500">Not given yet</span>}
      {editable && (
        <button type="button" onClick={start} className="font-semibold text-sea-700 hover:underline">
          {value ? 'Change' : 'Add'}
        </button>
      )}
    </div>
  )
}
