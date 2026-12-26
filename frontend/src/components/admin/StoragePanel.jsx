import { useState } from 'react'
import { Database, Sparkles } from 'lucide-react'
import api from '../../lib/api'
import useApi from '../../hooks/useApi'
import { useToast } from '../../context/toast'
import { Btn, Panel } from './ui'
import { FormAlert } from '../ui/Form'
import { ErrorState, Loading } from '../ui/States'
import { formatBytes } from '../../lib/format'

// Railway's Hobby plan allows up to 5 GB for the database.
const HOSTING_LIMIT_BYTES = 5 * 1024 ** 3

/** Settings → Storage: how big the database is, and a clean-up of what only piles up. */
export default function StoragePanel() {
  const { data, loading, error, reload } = useApi('/admin/storage')
  const { notify } = useToast()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(null)

  if (loading && !data) return <Loading />
  if (error) return <ErrorState error={error} onRetry={reload} />

  const { totalBytes, tables, cleanable, rules } = data
  const biggest = tables.slice(0, 8)
  const max = Math.max(1, ...biggest.map((t) => t.bytes))
  const pct = Math.min(100, (totalBytes / HOSTING_LIMIT_BYTES) * 100)
  const nothingToClean = cleanable.notifications + cleanable.activityLogs === 0

  const cleanUp = async () => {
    setBusy(true)
    setFailed(null)
    try {
      const res = await api.post('/admin/storage/clean-up')
      const { removed, freedBytes } = res.data.data
      notify(`Removed ${removed.notifications} notification(s) and ${removed.activityLogs} log entr${removed.activityLogs === 1 ? 'y' : 'ies'}${freedBytes ? `, freed ${formatBytes(freedBytes)}` : ''}`)
      reload()
    } catch (err) {
      setFailed(err.message || 'Could not clean up')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <Panel title="Database size">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-3xl font-bold tabular-nums text-slate-900" data-testid="storage-total">{formatBytes(totalBytes)}</p>
            <p className="mt-1 text-sm text-slate-600">of the 5 GB your hosting plan allows ({pct < 0.1 ? 'less than 0.1' : pct.toFixed(1)}% used)</p>
          </div>
          <Database size={28} className="text-sea-500" aria-hidden />
        </div>
        <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Database storage used" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-sea-500" style={{ width: `${Math.max(pct, 0.5)}%` }} />
        </div>
        <p className="mt-4 text-sm text-slate-600">
          Photos are stored on Cloudinary, not in the database, so they don’t count here. Storage is the smallest part of the hosting bill: most of it is the memory used to keep the website running.
        </p>
      </Panel>

      <Panel title="What takes the space">
        <ul className="space-y-3">
          {biggest.map((t) => (
            <li key={t.table}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium text-slate-800">{t.label === 'Other' ? t.table : t.label}</span>
                <span className="tabular-nums text-slate-600">
                  {formatBytes(t.bytes)} · {t.rows.toLocaleString('en-US')} row{t.rows === 1 ? '' : 's'}
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-brand-600/70" style={{ width: `${(t.bytes / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-slate-500">Row counts are estimates from MySQL.</p>
      </Panel>

      <Panel title="Clean up">
        <FormAlert>{failed}</FormAlert>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2 text-sm text-slate-600">
            <p>Removes what only piles up, and gives the space back:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Staff notifications older than {rules.notificationDays} days: <strong className="text-slate-800">{cleanable.notifications.toLocaleString('en-US')}</strong>
              </li>
              <li>
                Activity-log entries older than {Math.round(rules.activityLogDays / 365)} years: <strong className="text-slate-800">{cleanable.activityLogs.toLocaleString('en-US')}</strong>
              </li>
            </ul>
            <p>This also runs automatically every day. It never deletes reservations, payments, tours, reviews or messages. To delete past reservations yourself, use the section below. Old customers’ personal details are erased separately (Legal &amp; privacy tab).</p>
          </div>
          <Btn onClick={cleanUp} disabled={busy || nothingToClean}>
            <Sparkles size={16} aria-hidden /> {busy ? 'Cleaning…' : nothingToClean ? 'Nothing to clean' : 'Clean up now'}
          </Btn>
        </div>
      </Panel>
    </div>
  )
}
