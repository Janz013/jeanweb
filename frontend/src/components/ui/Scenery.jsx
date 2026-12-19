/**
 * Illustrated Palawan seascape (limestone karsts, sea, sun) in brand colours.
 * Used as the hero art and as a stand-in wherever a photo has not been uploaded yet.
 * `variant` shifts the composition so neighbouring cards do not look identical.
 */
const VARIANTS = [
  { sun: [78, 26], karsts: [[8, 62, 22], [26, 54, 18], [62, 58, 20], [86, 66, 14]] },
  { sun: [22, 24], karsts: [[14, 64, 16], [44, 52, 24], [70, 60, 18], [92, 58, 16]] },
  { sun: [55, 20], karsts: [[4, 58, 20], [30, 64, 14], [58, 50, 22], [84, 62, 20]] },
]

function karstPath(x, top, w) {
  // A rounded, slightly lumpy limestone pillar rising from the waterline (y = 72).
  const l = x - w / 2
  const r = x + w / 2
  return `M${l} 72 C${l + w * 0.05} ${top + 10} ${l + w * 0.2} ${top} ${x - w * 0.1} ${top}
          C${x + w * 0.05} ${top - 3} ${r - w * 0.2} ${top + 4} ${r - w * 0.1} ${top + 14} L${r} 72 Z`
}

export default function Scenery({ variant = 0, className = '', label }) {
  const v = VARIANTS[Math.abs(variant) % VARIANTS.length]
  const id = `sc${Math.abs(variant) % VARIANTS.length}`
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid slice"
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b3049" />
          <stop offset="0.55" stopColor="#2c6189" />
          <stop offset="1" stopColor="#7dd3fc" />
        </linearGradient>
        <linearGradient id={`${id}-sea`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#38bdf8" />
          <stop offset="1" stopColor="#0369a1" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#${id}-sky)`} />
      <circle cx={v.sun[0]} cy={v.sun[1]} r="8" fill="#fcd34d" opacity="0.9" />
      <circle cx={v.sun[0]} cy={v.sun[1]} r="13" fill="#fcd34d" opacity="0.15" />
      {v.karsts.map(([x, top, w], i) => (
        <path key={i} d={karstPath(x, top, w)} fill={i % 2 ? '#0e3d5c' : '#0b3049'} opacity={0.85 + (i % 2) * 0.1} />
      ))}
      <rect y="72" width="100" height="28" fill={`url(#${id}-sea)`} />
      <path d="M0 78 Q12 76 25 78 T50 78 T75 78 T100 78" stroke="#e0f2fe" strokeWidth="0.6" fill="none" opacity="0.6" />
      <path d="M0 86 Q12 84 25 86 T50 86 T75 86 T100 86" stroke="#e0f2fe" strokeWidth="0.5" fill="none" opacity="0.4" />
    </svg>
  )
}
