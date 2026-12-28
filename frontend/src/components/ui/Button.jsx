import { Link } from 'react-router-dom'

const VARIANTS = {
  primary: 'bg-accent-600 text-white hover:bg-accent-700 focus-visible:outline-accent-600',
  plum: 'bg-brand-700 text-white hover:bg-brand-800 focus-visible:outline-brand-700',
  outline: 'border border-brand-200 bg-white text-brand-700 hover:bg-brand-50 focus-visible:outline-brand-700',
  ghost: 'text-brand-700 hover:bg-brand-50 focus-visible:outline-brand-700',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 focus-visible:outline-rose-600',
  light: 'bg-white text-brand-800 hover:bg-brand-50 focus-visible:outline-white',
}
const SIZES = { sm: 'px-3 py-1.5 text-sm', md: 'px-5 py-2.5 text-sm', lg: 'px-6 py-3 text-base' }

/** Renders a <Link> when `to` is given, otherwise a <button>. */
export default function Button({ to, variant = 'primary', size = 'md', className = '', children, ...props }) {
  const cls = `inline-flex items-center justify-center gap-2 rounded-full font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${VARIANTS[variant]} ${SIZES[size]} ${className}`
  if (to) {
    return (
      <Link to={to} className={cls} {...props}>
        {children}
      </Link>
    )
  }
  return (
    <button type="button" className={cls} {...props}>
      {children}
    </button>
  )
}
