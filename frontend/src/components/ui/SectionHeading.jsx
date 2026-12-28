export default function SectionHeading({ eyebrow, title, subtitle, align = 'left', action }) {
  const centered = align === 'center'
  const layout = centered
    ? 'flex-col items-center text-center'
    : 'flex-row flex-wrap items-end justify-between sm:flex-nowrap'
  return (
    <div className={`mb-4 flex gap-x-4 gap-y-3 sm:mb-8 ${layout}`}>
      <div className={centered ? 'mx-auto max-w-2xl' : 'max-w-3xl'}>
        {eyebrow && <p className="mb-1 text-sm font-semibold uppercase sm:mb-2 tracking-wider text-sea-600">{eyebrow}</p>}
        <h2 className="text-2xl font-bold sm:text-3xl">{title}</h2>
        {/* On phones the button sits beside the title, so the line under it is left out. */}
        {subtitle && <p className={`mt-3 text-slate-600 ${action ? 'max-sm:hidden' : ''}`}>{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
