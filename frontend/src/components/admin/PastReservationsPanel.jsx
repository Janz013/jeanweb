import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Trash2 } from 'lucide-react'
import api from '../../lib/api'
import useApi from '../../hooks/useApi'
import { useToast } from '../../context/toast'
import { Btn, Modal, Panel, Table } from './ui'
import { FormAlert } from '../ui/Form'
import { ErrorState, Loading } from '../ui/States'
import { inputCls } from '../ui/inputCls'
import StatusBadge from '../booking/StatusBadge'
import { formatDate, plural } from '../../lib/format'
import { addDaysYmd, todayYmd } from '../../lib/dates'

/**
 * Settings → Storage: delete past reservations for good. Pick the trip dates, tick reservations, delete.
 * Only reservations whose trip date has passed are listed (and the server refuses any other).
 */
export default function PastReservationsPanel() {
  const yesterday = addDaysYmd(todayYmd(), -1)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState(yesterday)
  const badRange = Boolean(from && to && from > to)

  return (
    <Panel title="Delete past reservations">
      <p className="max-w-3xl text-sm text-slate-600">
        Removes reservations whose trip date has passed, <strong className="text-slate-800">for good</strong>. Their travelers, history and recorded payments are deleted with them, so they also leave your reports. Guest reviews stay on the tour page.
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="past-from" className="mb-1 block text-sm font-medium text-slate-700">
            Trip date from <span className="font-normal text-slate-500">(optional)</span>
          </label>
          <input id="past-from" type="date" max={yesterday} value={from} onChange={(e) => setFrom(e.target.value)} className={`${inputCls(badRange)} w-44`} />
        </div>
        <div>
          <label htmlFor="past-to" className="mb-1 block text-sm font-medium text-slate-700">
            to
          </label>
          <input id="past-to" type="date" max={yesterday} value={to} onChange={(e) => setTo(e.target.value)} className={`${inputCls(badRange || !to)} w-44`} />
        </div>
      </div>
      {badRange ? (
        <p className="mt-3 text-sm text-rose-700">The first date must be on or before the second.</p>
      ) : !to ? (
        <p className="mt-3 text-sm text-rose-700">Choose the last trip date to include.</p>
      ) : (
        <PastList key={`${from}|${to}`} from={from} to={to} />
      )}
    </Panel>
  )
}

/** The reservations for one date range, with checkboxes. Remounted when the dates change, so ticks reset. */
function PastList({ from, to }) {
  const { data, loading, error, reload } = useApi('/admin/past-reservations', { ...(from && { from }), to })
  const { notify } = useToast()
  const [picked, setPicked] = useState(() => new Set())
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(null)

  if (loading && !data) return <Loading />
  if (error) return <ErrorState error={error} onRetry={reload} />

  const { items, total, limit } = data
  const ids = items.map((b) => b.id)
  const allPicked = ids.length > 0 && ids.every((id) => picked.has(id))
  const chosen = items.filter((b) => picked.has(b.id))
  const withPayments = chosen.filter((b) => b.payments > 0).length

  const toggle = (id) =>
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const toggleAll = () => setPicked(allPicked ? new Set() : new Set(ids))

  const remove = async () => {
    setBusy(true)
    setFailed(null)
    try {
      const res = await api.post('/admin/past-reservations/delete', { ids: chosen.map((b) => b.id) })
      notify(res.data.message || 'Reservations deleted')
      setConfirming(false)
      setPicked(new Set())
      reload()
    } catch (err) {
      setFailed(err.message || 'Could not delete the reservations')
    } finally {
      setBusy(false)
    }
  }

  if (items.length === 0) return <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No reservations with a trip date in this range.</p>

  return (
    <div className="mt-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600" aria-live="polite">
          {total > limit ? `Showing the first ${limit} of ${total} reservations. ` : `${plural(total, 'reservation')} found. `}
          <strong className="text-slate-800">{chosen.length} ticked</strong>
        </p>
        <div className="flex flex-wrap gap-2">
          {/* On phones the table headings (with their "Tick all" box) are hidden. */}
          <Btn variant="outline" className="sm:hidden" onClick={toggleAll}>
            {allPicked ? 'Untick all' : 'Tick all'}
          </Btn>
          <Btn variant="dangerSolid" disabled={chosen.length === 0} onClick={() => setConfirming(true)}>
            <Trash2 size={16} aria-hidden /> Delete ticked{chosen.length ? ` (${chosen.length})` : ''}
          </Btn>
        </div>
      </div>
      <div className="overflow-hidden rounded-lg border border-slate-200">
        <Table
          caption="Past reservations"
          head={[
            {
              label: (
                <input type="checkbox" checked={allPicked} onChange={toggleAll} aria-label={allPicked ? 'Untick all' : 'Tick all'} className="h-4 w-4 accent-rose-600" />
              ),
              className: 'w-10',
            },
            'Reference',
            'Guest',
            'Tour',
            'Trip date',
            'Status',
            'Will also delete',
          ]}
        >
          {items.map((b) => (
            <tr key={b.id} className={picked.has(b.id) ? 'bg-rose-50/60' : ''}>
              <td className="rt-check px-4 py-2.5">
                <input type="checkbox" checked={picked.has(b.id)} onChange={() => toggle(b.id)} aria-label={`Tick ${b.referenceNo}`} className="h-4 w-4 accent-rose-600" />
              </td>
              <td className="rt-title px-4 py-2.5 font-mono text-xs">
                <Link to={`/admin/reservations/${b.id}`} className="text-brand-700 hover:underline">
                  {b.referenceNo}
                </Link>
              </td>
              <td className="px-4 py-2.5">
                {b.contactName}
                {b.partnerAgency && <span className="block text-xs text-slate-500">via {b.partnerAgency}</span>}
              </td>
              <td className="px-4 py-2.5 text-slate-700">{b.tourTitle}</td>
              <td className="whitespace-nowrap px-4 py-2.5 tabular-nums">{formatDate(b.travelDate)}</td>
              <td className="rt-corner px-4 py-2.5">
                <StatusBadge status={b.status} />
              </td>
              <td className="px-4 py-2.5 text-xs text-slate-600">
                {plural(b.numTravelers, 'traveler')}
                {b.payments > 0 && `, ${plural(b.payments, 'payment')}`}
                {b.hasReview && <span className="block text-slate-500">Review kept</span>}
              </td>
            </tr>
          ))}
        </Table>
      </div>

      {confirming && (
        <Modal
          title={`Delete ${plural(chosen.length, 'reservation')}?`}
          size="sm"
          onClose={() => !busy && setConfirming(false)}
          footer={
            <>
              <Btn variant="outline" onClick={() => setConfirming(false)} disabled={busy}>
                Keep them
              </Btn>
              <Btn variant="dangerSolid" onClick={remove} disabled={busy}>
                <Trash2 size={16} aria-hidden /> {busy ? 'Deleting…' : 'Delete for good'}
              </Btn>
            </>
          }
        >
          <FormAlert>{failed}</FormAlert>
          <div className="space-y-2 text-sm text-slate-600">
            <p>
              {chosen.length === 1 ? `${chosen[0].referenceNo} (${chosen[0].contactName})` : `${chosen.length} reservations`} will be removed from the database. This cannot be undone.
            </p>
            {withPayments > 0 && <p className="font-medium text-rose-700">{plural(withPayments, 'of them has', 'of them have')} recorded payments, which will be deleted too and no longer appear in reports.</p>}
          </div>
        </Modal>
      )}
    </div>
  )
}
