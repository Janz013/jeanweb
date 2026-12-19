/**
 * Animated Palawan seascape for the home hero and page banners: rolling waves, drifting clouds
 * and birds, a bobbing bangka, glowing sun and sparkles on the water.
 * Pure SVG + CSS (see the "Scenery motion" block in index.css): no video or GIF to download,
 * sharp at any size, and it holds still for visitors who ask for reduced motion.
 */
const W = 160 // viewBox width (16:9)
const SEA = 64 // waterline

/** A periodic wave band twice the viewBox wide, so sliding it by W loops seamlessly. */
function wave(y, amp, period) {
  let d = `M0 ${y}`
  for (let x = 0; x < W * 2; x += period) d += ` Q${x + period / 4} ${y - amp} ${x + period / 2} ${y} T${x + period} ${y}`
  return `${d} L${W * 2} 90 L0 90 Z`
}

function karst(x, top, w) {
  const l = x - w / 2
  const r = x + w / 2
  return `M${l} ${SEA + 1} C${l + w * 0.05} ${top + 10} ${l + w * 0.2} ${top} ${x - w * 0.1} ${top}
          C${x + w * 0.05} ${top - 3} ${r - w * 0.2} ${top + 4} ${r - w * 0.1} ${top + 14} L${r} ${SEA + 1} Z`
}

function Cloud({ x, y, s = 1, className, opacity = 0.5 }) {
  return (
    <g className={className} opacity={opacity}>
      <g transform={`translate(${x} ${y}) scale(${s})`} fill="#e8f1f7">
        <ellipse cx="0" cy="0" rx="9" ry="2.6" />
        <ellipse cx="-3" cy="-1.8" rx="4.5" ry="2.6" />
        <ellipse cx="3" cy="-2.2" rx="5" ry="3" />
      </g>
    </g>
  )
}

function Bird({ x, y, s = 1 }) {
  return <path d={`M${x - 1.6 * s} ${y} q${0.8 * s} ${-0.9 * s} ${1.6 * s} 0 q${0.8 * s} ${-0.9 * s} ${1.6 * s} 0`} stroke="#eef5f9" strokeWidth="0.32" fill="none" strokeLinecap="round" />
}

/**
 * Drifting clouds and birds. Drawn as their own layer, pinned to the top of the banner and placed above
 * its dark text-shading, so they stay visible whatever the banner's height (the scenery below is cropped
 * to fit, which used to cut the sky off on short or wide banners).
 */
export function HeroSky({ className = '' }) {
  return (
    <svg viewBox="0 0 160 30" preserveAspectRatio="xMidYMin slice" className={`scenery pointer-events-none ${className}`} aria-hidden="true">
      <Cloud className="sc-drift sc-slow" x={22} y={9} s={0.6} opacity={0.4} />
      <Cloud className="sc-drift sc-slower" x={96} y={6} s={0.45} opacity={0.32} />
      <Cloud className="sc-drift sc-slowest" x={140} y={12} s={0.55} opacity={0.36} />
      <g className="sc-birds" opacity="0.8">
        <Bird x={60} y={13} />
        <Bird x={64} y={11} s={0.8} />
        <Bird x={67} y={14.5} s={0.7} />
      </g>
    </svg>
  )
}

export default function HeroScenery({ className = '' }) {
  return (
    <svg viewBox={`0 0 ${W} 90`} preserveAspectRatio="xMidYMid slice" className={`scenery ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id="hs-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#082437" />
          <stop offset="0.5" stopColor="#1a4e73" />
          <stop offset="1" stopColor="#7fd9d2" />
        </linearGradient>
        <radialGradient id="hs-sun">
          <stop offset="0" stopColor="#ffa395" />
          <stop offset="0.6" stopColor="#fd8a76" />
          <stop offset="1" stopColor="#fd735c" />
        </radialGradient>
        <radialGradient id="hs-glow">
          <stop offset="0" stopColor="#fd8a76" stopOpacity="0.45" />
          <stop offset="1" stopColor="#fd8a76" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width={W} height="90" fill="url(#hs-sky)" />

      {/* Sun */}
      <circle className="sc-glow" cx="122" cy="24" r="22" fill="url(#hs-glow)" />
      <circle cx="122" cy="24" r="9" fill="url(#hs-sun)" />

      {/* Clouds and birds: see HeroSky, a separate layer pinned to the top so they are never cropped */}

      {/* Far karsts (hazy), then near ones */}
      <g fill="#2c6189" opacity="0.55">
        {[[18, 44, 16], [48, 50, 14], [100, 46, 18], [146, 52, 14]].map(([x, t, w]) => (
          <path key={x} d={karst(x, t, w)} />
        ))}
      </g>
      {[[6, 42, 22], [30, 50, 16], [74, 46, 20], [136, 44, 24]].map(([x, t, w], i) => (
        <path key={x} d={karst(x, t, w)} fill={i % 2 ? '#0e3d5c' : '#0b3049'} />
      ))}

      {/* Sea */}
      <rect y={SEA} width={W} height={90 - SEA} fill="#08b0a5" />
      {/* Sun's reflection: soft streaks that shimmer */}
      {[[122, 0.8, 9], [121, 2.4, 7], [123, 4.2, 5], [122, 6.4, 3.5]].map(([x, dy, rx], i) => (
        <ellipse key={dy} className="sc-shimmer" style={{ animationDelay: `${i * 0.6}s` }} cx={x} cy={SEA + dy} rx={rx} ry="0.45" fill="#ffa395" opacity={0.7 - i * 0.12} />
      ))}
      <path className="sc-wave sc-wave-1" d={wave(SEA + 1, 0.8, 20)} fill="#0acabd" opacity="0.7" />

      {/* Bangka (outrigger boat) bobbing between the wave bands */}
      <g className="sc-boat">
        <g transform="translate(96 66.5)">
          <path d="M-7 0 Q0 2.6 7 0 L5.5 1.6 Q0 3.2 -5.5 1.6 Z" fill="#f8fafc" />
          <path d="M-5.5 1.6 Q0 3.2 5.5 1.6" stroke="#fd735c" strokeWidth="0.5" fill="none" />
          <path d="M-1.5 0.4 L-1.5 -6 L3.5 0.2 Z" fill="#fd8a76" opacity="0.95" />
          <path d="M-9 2.6 L9 2.6 M-6 0.8 L-7.5 2.6 M6 0.8 L7.5 2.6" stroke="#0b3049" strokeWidth="0.35" />
        </g>
      </g>

      <path className="sc-wave sc-wave-2" d={wave(SEA + 6, 1.1, 32)} fill="#08b0a5" opacity="0.85" />
      <path className="sc-wave sc-wave-3" d={wave(SEA + 12, 1.3, 40)} fill="#078e86" opacity="0.9" />
      <path className="sc-wave sc-wave-4" d={wave(SEA + 18, 1.5, 53.333)} fill="#08716b" />

      {/* Sparkles on the water */}
      {[[30, 70], [58, 74], [110, 72], [140, 77], [80, 80]].map(([x, y], i) => (
        <ellipse key={x} className="sc-sparkle" style={{ animationDelay: `${i * 0.9}s` }} cx={x} cy={y} rx="1.6" ry="0.25" fill="#ffffff" />
      ))}
    </svg>
  )
}
