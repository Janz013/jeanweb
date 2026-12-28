/**
 * The moving background behind the home hero, taken from the logo: sunset glows that drift, pearls that
 * float up, and layered waves along the bottom (the front one is white, so it runs into the next section).
 * Motion is CSS only (see "Home hero" in index.css) and stops for visitors who ask for reduced motion.
 * Purely decorative.
 */
const GLOWS = [
  { top: '-30%', left: '-12%', size: '44rem', color: 'rgba(255, 148, 184, 0.6)', duration: '17s', delay: '0s' },
  { top: '-15%', left: '38%', size: '38rem', color: 'rgba(255, 196, 160, 0.55)', duration: '21s', delay: '-8s' },
  { top: '15%', left: '68%', size: '42rem', color: 'rgba(250, 92, 146, 0.34)', duration: '25s', delay: '-14s' },
]

// left (%), size (px), seconds to rise, head start, sideways sway (px). Every second one is left out on phones.
const PEARLS = [
  [4, 26, 17, 3, 22],
  [12, 12, 13, 9, -16],
  [21, 18, 21, 15, 26],
  [30, 10, 15, 5, -18],
  [38, 30, 24, 19, 24],
  [46, 14, 16, 11, -22],
  [53, 22, 19, 2, 20],
  [60, 11, 14, 8, -14],
  [70, 16, 20, 13, 24],
  [79, 28, 23, 6, -26],
  [88, 13, 15, 12, 18],
  [95, 20, 18, 16, -20],
]

// Each path repeats every 1440 units and is drawn twice, so sliding it by half its width loops without a jump.
const wave = (y, h) => `M0 ${y}${[0, 1].map((i) => `C${i * 1440 + 240} ${y - h} ${i * 1440 + 480} ${y - h} ${i * 1440 + 720} ${y}S${i * 1440 + 1200} ${y + h} ${i * 1440 + 1440} ${y}`).join('')}V160H0Z`
const WAVES = [
  { d: wave(62, 58), fill: '#ff94b8', opacity: 0.45, duration: '26s' },
  { d: wave(84, 46), fill: '#fa5c92', opacity: 0.3, duration: '19s', reverse: true },
  { d: wave(104, 36), fill: '#ffc2d8', opacity: 0.85, duration: '15s' },
  { d: wave(126, 24), fill: '#ffffff', opacity: 1, duration: '11s', reverse: true },
]

export default function HeroSea() {
  return (
    <div className="hero-sea pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {GLOWS.map((g) => (
        <span
          key={g.left}
          className="hero-glow"
          style={{ top: g.top, left: g.left, width: g.size, height: g.size, background: `radial-gradient(circle, ${g.color} 0%, transparent 68%)`, animationDuration: g.duration, animationDelay: g.delay }}
        />
      ))}
      {PEARLS.map(([left, size, rise, start, sway], i) => (
        <span key={left} className={`hero-pearl-track ${i % 2 ? 'max-sm:hidden' : ''}`} style={{ left: `${left}%`, animationDuration: `${rise}s`, animationDelay: `-${start}s` }}>
          <span className="hero-pearl" style={{ width: size, height: size, '--sway': `${sway}px`, animationDelay: `-${start / 2}s` }} />
        </span>
      ))}
      {WAVES.map((w) => (
        <svg
          key={w.fill}
          className="hero-wave"
          viewBox="0 0 2880 160"
          preserveAspectRatio="none"
          style={{ opacity: w.opacity, animationDuration: w.duration, animationDirection: w.reverse ? 'reverse' : 'normal' }}
        >
          <path d={w.d} fill={w.fill} />
        </svg>
      ))}
    </div>
  )
}
