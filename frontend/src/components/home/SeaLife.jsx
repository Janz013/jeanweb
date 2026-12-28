/**
 * Hand-drawn sea life for the home page, in the colours of the logo. Each one fills the width of the box it is in.
 * They are placed by SeaDecor.jsx, which hides them from screen readers.
 */
const at = (cx, cy, r, deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)].map((n) => n.toFixed(1)).join(' ')
const ARMS = [0, 1, 2, 3, 4].map((i) => -90 + i * 72)

const STAR = `M${ARMS.map((a, i) => `${i ? '' : `${at(50, 52, 40, a)}`}Q${at(50, 52, 21, a + 14)} ${at(50, 52, 17, a + 36)}Q${at(50, 52, 21, a + 58)} ${at(50, 52, 40, a + 72)}`).join('')}Z`
const STAR_COLORS = {
  coral: { body: '#f98f7f', edge: '#ee6f6c', dots: '#ffe3d6' },
  pink: { body: '#fb7ba6', edge: '#ec4d85', dots: '#ffe0ec' },
  peach: { body: '#ffbe98', edge: '#f79c76', dots: '#fff3ea' },
}

export function Starfish({ color = 'coral' }) {
  const c = STAR_COLORS[color]
  return (
    <svg viewBox="0 0 100 100" className="block w-full">
      <path d={STAR} fill={c.edge} stroke={c.edge} strokeWidth="13" strokeLinejoin="round" />
      <path d={STAR} fill={c.body} stroke={c.body} strokeWidth="8" strokeLinejoin="round" />
      {ARMS.map((a) => [10, 18, 26, 33, 39].map((r, i) => {
        const [x, y] = at(50, 52, r, a).split(' ')
        return <circle key={`${a}${r}`} cx={x} cy={y} r={2.6 - i * 0.35} fill={c.dots} />
      }))}
      <circle cx="50" cy="52" r="3.4" fill={c.dots} />
    </svg>
  )
}

const RIBS = [-164, -143, -122, -101, -79, -58, -37, -16]
const FAN = `M50 84L${at(50, 78, 44, RIBS[0])}${RIBS.slice(1).map((a) => `A9.5 9.5 0 0 1 ${at(50, 78, 44, a)}`).join('')}Z`

/** A scallop with a pearl resting in front, as in the logo. */
export function Shell() {
  return (
    <svg viewBox="0 0 100 100" className="block w-full">
      <path d="M33 80Q50 72 67 80L63 91Q50 95 37 91Z" fill="#f2a08c" />
      <path d={FAN} fill="#ffd3c0" stroke="#f2a08c" strokeWidth="2.5" strokeLinejoin="round" />
      {RIBS.slice(1, -1).map((a) => <path key={a} d={`M50 84L${at(50, 78, 42, a)}`} stroke="#f5ab95" strokeWidth="2" strokeLinecap="round" />)}
      <path d={`M${at(50, 78, 30, -158)}A30 30 0 0 1 ${at(50, 78, 30, -22)}`} fill="none" stroke="#fff1e9" strokeWidth="3" opacity="0.75" />
      <circle cx="50" cy="83" r="10.5" fill="#f7c3cf" />
      <circle cx="49.4" cy="82.4" r="9.4" fill="#fff0f0" />
      <circle cx="46" cy="79" r="3" fill="#ffffff" />
    </svg>
  )
}

export function SandDollar() {
  return (
    <svg viewBox="0 0 100 100" className="block w-full">
      <circle cx="50" cy="50" r="44" fill="#f6cdb8" />
      <circle cx="50" cy="49" r="42" fill="#fff0e4" />
      {ARMS.map((a) => (
        <g key={a} transform={`rotate(${a + 90} 50 50)`}>
          <path d="M50 45Q41 32 50 18Q59 32 50 45Z" fill="#fbdccb" stroke="#efb49b" strokeWidth="1.8" />
          <ellipse cx="50" cy="82" rx="2" ry="4.5" fill="#efb49b" />
        </g>
      ))}
      <circle cx="50" cy="50" r="3" fill="#efb49b" />
    </svg>
  )
}

const CORAL = 'M60 142C60 116 58 96 60 66M60 110C44 104 30 96 28 66M36 90C24 86 14 76 13 58M60 92C78 88 92 78 93 48M86 74C98 72 106 64 107 48M60 72C52 60 46 48 47 28M60 70C68 58 72 44 70 20'

export function Coral({ color = '#fb7ba6', light = '#ffc2d8' }) {
  return (
    <svg viewBox="0 0 120 140" className="block w-full overflow-visible" fill="none" strokeLinecap="round">
      <path d={CORAL} stroke={color} strokeWidth="11" />
      <path d={CORAL} stroke={light} strokeWidth="2.5" strokeDasharray="0.1 9" />
    </svg>
  )
}

const FLIPPERS = [
  { d: 'M40 36C30 20 18 10 6 12C8 26 20 40 34 46Z', className: 'sea-flipper', origin: '38px 42px' },
  { d: 'M80 36C90 20 102 10 114 12C112 26 100 40 86 46Z', className: 'sea-flipper sea-flipper-right', origin: '82px 42px' },
  { d: 'M42 86C34 92 28 102 30 112C40 110 48 102 50 92Z', className: 'sea-flipper sea-flipper-right', origin: '46px 88px' },
  { d: 'M78 86C86 92 92 102 90 112C80 110 72 102 70 92Z', className: 'sea-flipper', origin: '74px 88px' },
]

/** A sea turtle from above, heading up; its flippers paddle. */
export function Turtle() {
  return (
    <svg viewBox="0 0 120 124" className="block w-full overflow-visible">
      {FLIPPERS.map((f) => <path key={f.d} d={f.d} fill="#8dbfa6" className={f.className} style={{ transformOrigin: f.origin }} />)}
      <path d="M60 104L56 116L60 114L64 116Z" fill="#8dbfa6" />
      <ellipse cx="60" cy="18" rx="11" ry="14" fill="#9fcdb5" />
      <circle cx="54" cy="13" r="1.8" fill="#380e24" />
      <circle cx="66" cy="13" r="1.8" fill="#380e24" />
      <ellipse cx="60" cy="64" rx="31" ry="38" fill="#4f8f78" />
      <ellipse cx="60" cy="63" rx="27" ry="34" fill="#6fae93" />
      <g fill="#8fc7ad" stroke="#4f8f78" strokeWidth="2" strokeLinejoin="round">
        <path d="M60 34L70 42L66 54H54L50 42Z" />
        <path d="M54 56H66L73 65L66 75H54L47 65Z" />
        <path d="M54 77H66L69 86L60 95L51 86Z" />
      </g>
    </svg>
  )
}

export function Fish({ body = '#fb7ba6', fin = '#ec4d85', stripe = '#ffe0ec' }) {
  return (
    <svg viewBox="0 0 100 60" className="block w-full">
      <path d="M26 30L4 12Q11 30 4 48Z" fill={fin} />
      <path d="M44 14Q56 0 70 12ZM48 46Q56 58 66 47Z" fill={fin} />
      <path d="M20 30Q40 6 68 10Q90 14 97 30Q90 46 68 50Q40 54 20 30Z" fill={body} />
      <path d="M46 14Q53 30 46 46M60 11Q68 30 60 49" stroke={stripe} strokeWidth="4.5" strokeLinecap="round" fill="none" />
      <circle cx="82" cy="25" r="4.2" fill="#ffffff" />
      <circle cx="83" cy="25" r="2.2" fill="#380e24" />
    </svg>
  )
}

// A leaf stem that curves down, with a pair of narrow leaflets at every step, shorter towards the tip.
const LEAFLETS = Array.from({ length: 15 }, (_, i) => {
  const t = (i + 1.5) / 16
  const x = 2 * (1 - t) * t * 90 + t * t * 190
  const y = (1 - t) * (1 - t) * 20 + 2 * (1 - t) * t * 10 + t * t * 92
  const angle = (Math.atan2(2 * (1 - t) * -10 + 2 * t * 82, 2 * (1 - t) * 90 + 2 * t * 100) * 180) / Math.PI
  return { x: x.toFixed(1), y: y.toFixed(1), angle, length: 62 * (1 - t * 0.6) * Math.min(1, 0.55 + t * 2) }
})

export function PalmLeaf({ color = '#6fae93', dark = '#4f8f78' }) {
  return (
    <svg viewBox="0 0 220 160" className="block w-full overflow-visible">
      {LEAFLETS.map((l) => [-48, 52].map((spread) => (
        <path
          key={`${l.x}${spread}`}
          d={`M0 0Q${(l.length * 0.45).toFixed(1)} -6 ${l.length.toFixed(1)} 0Q${(l.length * 0.45).toFixed(1)} 6 0 0Z`}
          fill={spread < 0 ? color : dark}
          transform={`translate(${l.x} ${l.y}) rotate(${(l.angle + spread).toFixed(1)})`}
        />
      )))}
      <path d="M0 20Q90 10 190 92" fill="none" stroke={dark} strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  )
}
