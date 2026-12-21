import { Banknote, Globe, Landmark, Smartphone, Wallet } from 'lucide-react'
import { imageUrl } from '../../lib/format'

const ICONS = { GCASH: Smartphone, MAYA: Smartphone, BANK_TRANSFER: Landmark, WISE: Globe, CASH: Banknote }

/** A payment option's logo (uploaded in Website Settings → Payments), or an icon for its kind of payment. */
export default function PaymentLogo({ option, size = 'md' }) {
  const box = size === 'lg' ? 'size-14 rounded-xl' : 'size-11 rounded-lg'
  if (option?.logoUrl) {
    return (
      <span className={`flex shrink-0 items-center justify-center overflow-hidden bg-white p-1 ring-1 ring-slate-200 ${box}`}>
        <img src={imageUrl(option.logoUrl, 160)} alt="" className="size-full object-contain" loading="lazy" />
      </span>
    )
  }
  const Icon = ICONS[option?.method] ?? Wallet
  return (
    <span className={`flex shrink-0 items-center justify-center bg-sea-50 text-sea-700 ring-1 ring-sea-100 ${box}`} aria-hidden>
      <Icon size={size === 'lg' ? 26 : 20} />
    </span>
  )
}
