export default function SectionHeading({ eyebrow, title, subtitle, align = 'left', action }) {
  const centered = align === 'center'
  const layout = centered
    ? 'flex-col items-center text-center'
    : 'flex-col sm:flex-row sm:items-end sm:justify-between'
  return (
    <div className={`mb-6 flex gap-4 sm:mb-8 ${layout}`}>
      <div className={centered ? 'mx-auto max-w-2xl' : 'max-w-3xl'}>
        {eyebrow && <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-sea-600">{eyebrow}</p>}
        <h2 className="text-2xl font-bold sm:text-3xl">{title}</h2>
        {subtitle && <p className="mt-3 text-slate-600">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
