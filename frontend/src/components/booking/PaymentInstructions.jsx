import { Banknote, ExternalLink, Info } from 'lucide-react'
import { useSettings } from '../../context/settings'
import { isWiseLink, wisePayUrl } from '../../lib/wiseLink'
import { peso } from '../../lib/format'

/**
 * "How to pay": from Website Settings. The website itself never takes a payment. With a Wise link set up,
 * a confirmed reservation gets a "Pay with Wise" button that opens Wise with the balance and reference filled in.
 */
export default function PaymentInstructions({ compact = false, booking = null }) {
  const { settings } = useSettings()
  const pi = settings?.payment_instructions
  const options = pi?.options ?? []
  const balance = Number(booking?.balance ?? 0)
  const wise = options.find((o) => o.method === 'WISE' && isWiseLink(o.paymentLink))
  const wiseUrl = wise && booking?.status === 'CONFIRMED' && balance > 0 ? wisePayUrl(wise.paymentLink, { amount: balance, reference: booking.referenceNo, prefillAmount: wise.prefillAmount !== false }) : null
  return (
    <section className="rounded-2xl bg-white p-6 ring-1 ring-slate-200" aria-labelledby="pay-heading">
      <h2 id="pay-heading" className="flex items-center gap-2 text-lg font-bold">
        <Banknote size={20} className="text-sea-600" aria-hidden /> How to pay
      </h2>
      <p className="mt-2 text-sm text-slate-600">
        {pi?.intro || 'No payment is taken on this website. After we confirm your reservation, please pay us directly and keep your receipt or transaction reference.'}
      </p>
      {wiseUrl && (
        <div className="mt-4 rounded-xl bg-sea-50 p-4 ring-1 ring-sea-200">
          <p className="text-sm text-slate-700">
            Pay the balance of <strong>{peso(balance)}</strong> online from any country through Wise. Your reference <strong>{booking.referenceNo}</strong> is filled in for you.
          </p>
          <a href={wiseUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800">
            Pay with Wise <ExternalLink size={14} aria-hidden />
          </a>
          <p className="mt-2 text-xs text-slate-500">You pay on Wise's website. We update your balance here once the payment reaches us.</p>
        </div>
      )}
      {!compact && options.length > 0 && (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {options.map((o) => {
            const lines = [o.bankName, o.accountName, o.accountNumber].filter(Boolean)
            if (o.method === 'WISE' && isWiseLink(o.paymentLink) && lines.length === 0 && !o.details) lines.push('Pay online by card or bank transfer through Wise once your reservation is confirmed.')
            return (
              <li key={o.method} className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
                <p className="font-semibold text-brand-700">{o.label}</p>
                {o.details && <p className="mt-1 text-sm text-slate-600">{o.details}</p>}
                {lines.length > 0 ? (
                  lines.map((l) => (
                    <p key={l} className="text-sm text-slate-700">
                      {l}
                    </p>
                  ))
                ) : (
                  !o.details && <p className="mt-1 text-sm italic text-slate-500">Account details are sent with your confirmation.</p>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <p className="mt-4 flex items-start gap-2 text-xs text-slate-500">
        <Info size={14} className="mt-0.5 shrink-0" aria-hidden /> Always include your reservation reference number when you pay.
      </p>
    </section>
  )
}
