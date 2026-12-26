import { useEffect, useId, useRef, useState } from 'react'
import { Banknote, Check, Copy, Download, ExternalLink, Info, QrCode, X } from 'lucide-react'
import { useSettings } from '../../context/settings'
import { isWiseLink, wisePayUrl } from '../../lib/wiseLink'
import { downloadImageUrl, imageUrl, peso } from '../../lib/format'
import PaymentLogo from './PaymentLogo'

/** Copies an account or mobile number, so customers don't mistype it in their banking app. */
function CopyButton({ text, label }) {
  const [done, setDone] = useState(false)
  if (!navigator.clipboard) return null
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text.replace(/\s+/g, ''))
      setDone(true)
      setTimeout(() => setDone(false), 2000)
    } catch {
      /* the number is still on screen to copy by hand */
    }
  }
  return (
    <button type="button" onClick={copy} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold text-sea-700 hover:bg-sea-50" aria-label={done ? `${label} copied` : `Copy ${label}`}>
      {done ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />} {done ? 'Copied' : 'Copy'}
    </button>
  )
}

/** One payment option's QR code, large enough to scan, in a pop-up (Escape or the backdrop closes it). */
function QrDialog({ option, numberLabel, onClose }) {
  const titleId = useId()
  const ref = useRef(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  useEffect(() => {
    const opener = document.activeElement
    ref.current?.focus()
    const onKey = (e) => e.key === 'Escape' && closeRef.current()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      opener?.focus?.()
    }
  }, [])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-brand-950/60 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className="relative max-h-[95vh] w-full max-w-sm overflow-y-auto rounded-t-2xl bg-white p-5 text-center shadow-xl outline-none sm:rounded-2xl">
        <button type="button" onClick={onClose} className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close">
          <X size={18} aria-hidden />
        </button>
        <p className="text-xs font-semibold uppercase tracking-wider text-sea-700">Scan to pay</p>
        <h3 id={titleId} className="mt-1.5 flex items-center justify-center gap-2.5 font-display text-xl font-bold text-brand-700">
          <PaymentLogo option={option} />
          {option.label}
        </h3>
        <img src={imageUrl(option.qrUrl, 800)} alt={`${option.label} QR code`} className="mx-auto mt-4 aspect-square w-full max-w-72 rounded-xl object-contain ring-1 ring-slate-200" />
        {option.accountName && <p className="mt-3 font-medium text-slate-800">{option.accountName}</p>}
        {option.accountNumber && (
          <p className="flex items-center justify-center gap-1 text-sm text-slate-700">
            <span className="font-semibold tabular-nums tracking-wide">{option.accountNumber}</span>
            <CopyButton text={option.accountNumber} label={numberLabel} />
          </p>
        )}
        <p className="mt-3 text-xs text-slate-500">Open your {option.label} app and scan this code. On this phone? Save the picture, then use “Upload QR” in the app.</p>
        <a href={downloadImageUrl(option.qrUrl, `${option.label} QR code`)} download={`${option.label} QR code.png`} className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-slate-50">
          <Download size={15} aria-hidden /> Save picture
        </a>
      </div>
    </div>
  )
}

/**
 * "How to pay": from Website Settings. The website itself never takes a payment. Customers pay the 50% deposit
 * once we accept the reservation; with a Wise link set up they get a "Pay with Wise" button with the deposit and
 * reference filled in. The rest is paid in person on the tour day.
 */
export default function PaymentInstructions({ compact = false, booking = null }) {
  const { settings } = useSettings()
  const [showQr, setShowQr] = useState(null) // the option whose QR code is open
  const pi = settings?.payment_instructions
  const options = pi?.options ?? []
  const balance = Number(booking?.depositDue ?? 0)
  const wise = options.find((o) => o.method === 'WISE' && isWiseLink(o.paymentLink))
  const wiseUrl = wise && booking?.status === 'PENDING' && booking?.acceptedAt && balance > 0 ? wisePayUrl(wise.paymentLink, { amount: balance, reference: booking.referenceNo, prefillAmount: wise.prefillAmount !== false }) : null
  return (
    <section className="rounded-2xl bg-white px-4 py-5 ring-1 ring-slate-200 sm:p-6" aria-labelledby="pay-heading">
      <h2 id="pay-heading" className="flex items-center gap-2 text-lg font-bold">
        <Banknote size={20} className="text-sea-600" aria-hidden /> How to pay
      </h2>
      <p className="mt-2 text-sm text-slate-600">
        {pi?.intro || 'No payment is taken on this website. Once we accept your reservation, please pay the 50% deposit directly to us and keep your receipt or transaction reference.'}
      </p>
      {booking && balance > 0 && (
        <p className="mt-2 text-sm text-slate-700">
          50% deposit to pay now: <strong>{peso(balance)}</strong>. The rest is paid in person on the tour day.
        </p>
      )}
      {wiseUrl && (
        <div className="mt-4 rounded-xl bg-sea-50 p-3 ring-1 ring-sea-200 sm:p-4">
          <p className="text-sm text-slate-700">
            Pay the deposit of <strong>{peso(balance)}</strong> online from any country through Wise. Your reference <strong>{booking.referenceNo}</strong> is filled in for you.
          </p>
          <a href={wiseUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center justify-center gap-2 rounded-lg bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800">
            Pay with Wise <ExternalLink size={14} aria-hidden />
          </a>
          <p className="mt-2 text-xs text-slate-500">You pay on Wise's website. We update your reservation here once the payment reaches us.</p>
        </div>
      )}
      {!compact && options.length > 0 && (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2 sm:gap-3">
          {options.map((o, i) => {
            const lines = [o.bankName, o.accountName].filter(Boolean)
            if (o.method === 'WISE' && isWiseLink(o.paymentLink) && lines.length === 0 && !o.details) lines.push('Pay online by card or bank transfer through Wise once your reservation is accepted.')
            const numberLabel = o.method === 'GCASH' || o.method === 'MAYA' ? 'mobile number' : 'account number'
            const qr = o.method !== 'CASH' && o.method !== 'WISE' ? o.qrUrl : null
            const empty = lines.length === 0 && !o.accountNumber && !o.details && !qr
            return (
              <li key={`${o.method}-${i}`} className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 sm:p-4">
                <div className="flex items-start gap-2.5 sm:gap-3">
                  <PaymentLogo option={o} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-brand-700">{o.label}</p>
                    {o.details && <p className="mt-1 text-sm text-slate-600">{o.details}</p>}
                    {lines.map((l) => (
                      <p key={l} className="text-sm text-slate-700">
                        {l}
                      </p>
                    ))}
                    {o.accountNumber && (
                      <p className="flex flex-wrap items-center gap-1 text-sm text-slate-700">
                        <span className="font-semibold tabular-nums tracking-wide">{o.accountNumber}</span>
                        <CopyButton text={o.accountNumber} label={numberLabel} />
                      </p>
                    )}
                    {empty && <p className="mt-1 text-sm italic text-slate-500">Account details are sent with your confirmation.</p>}
                    {qr && (
                      <button type="button" onClick={() => setShowQr({ option: o, numberLabel })} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-sea-700 shadow-sm ring-1 ring-slate-200 hover:ring-sea-400">
                        <QrCode size={15} aria-hidden /> Show QR code
                      </button>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {showQr && <QrDialog option={showQr.option} numberLabel={showQr.numberLabel} onClose={() => setShowQr(null)} />}
      <p className="mt-4 flex items-start gap-2 text-xs text-slate-500">
        <Info size={14} className="mt-0.5 shrink-0" aria-hidden /> Always include your reservation reference number when you pay.
      </p>
    </section>
  )
}
