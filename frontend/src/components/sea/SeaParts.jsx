import useInView from '../../hooks/useInView'

/**
 * The pieces of the website's moving sea, taken from the logo: drifting sunset glows, rising pearls and waves.
 * Motion is CSS only (see "Home sea" in index.css). It pauses while off the screen and stops for visitors
 * who ask for reduced motion. All of it is decoration.
 */
export function Sea({ className = '', children }) {
  const [ref, inView] = useInView({ margin: '100px' })
  return (
    <div ref={ref} className={`sea pointer-events-none absolute overflow-clip ${inView ? '' : 'is-paused'} ${className}`} aria-hidden="true">
      {children}
    </div>
  )
}

/** `items`: { top, left, size, color, duration, delay } */
export function Glows({ items }) {
  return items.map((g) => (
    <span
      key={`${g.left}${g.top}`}
      className="sea-glow"
      style={{ top: g.top, left: g.left, width: g.size, height: g.size, background: `radial-gradient(circle, ${g.color} 0%, transparent 68%)`, animationDuration: g.duration, animationDelay: g.delay }}
    />
  ))
}

/** `items`: [left (%), size (px), seconds to rise, head start, sideways sway (px)]. Every second one is left out on phones. */
export function Pearls({ items }) {
  return items.map(([left, size, rise, start, sway], i) => (
    <span key={left} className={`sea-pearl-track ${i % 2 ? 'max-sm:hidden' : ''}`} style={{ left: `${left}%`, animationDuration: `${rise}s`, animationDelay: `-${start}s` }}>
      <span className="sea-pearl" style={{ width: size, height: size, '--sway': `${sway}px`, animationDelay: `-${start / 2}s` }} />
    </span>
  ))
}

// Each path repeats every 1440 units and is drawn twice, so sliding it by half its width loops without a jump.
const wave = (y, h) => `M0 ${y}${[0, 1].map((i) => `C${i * 1440 + 240} ${y - h} ${i * 1440 + 480} ${y - h} ${i * 1440 + 720} ${y}S${i * 1440 + 1200} ${y + h} ${i * 1440 + 1440} ${y}`).join('')}V160H0Z`
const BACK = { d: wave(62, 58), fill: '#ff94b8', opacity: 0.45, duration: '26s' }
const MIDDLE = { d: wave(84, 46), fill: '#fa5c92', opacity: 0.3, duration: '19s', reverse: true }
const NEAR = { d: wave(104, 36), fill: '#ffc2d8', opacity: 0.85, duration: '15s' }
const FRONT = { d: wave(126, 24), fill: '#ffffff', opacity: 1, duration: '11s', reverse: true }

function WaveLayers({ layers }) {
  return layers.map((w) => (
    <svg
      key={w.fill}
      className="sea-wave"
      viewBox="0 0 2880 160"
      preserveAspectRatio="none"
      style={{ opacity: w.opacity, animationDuration: w.duration, animationDirection: w.reverse ? 'reverse' : 'normal' }}
    >
      <path d={w.d} fill={w.fill} />
    </svg>
  ))
}

/** Waves along the bottom of the box they are in; the front one is white, to run into a white section. */
export function Waves() {
  return <WaveLayers layers={[BACK, MIDDLE, NEAR, FRONT]} />
}

/** See-through waves for the bottom of a dark panel. */
export function PanelWaves() {
  return <WaveLayers layers={[{ ...BACK, opacity: 0.25 }, { ...MIDDLE, opacity: 0.35 }, { ...FRONT, opacity: 0.1 }]} />
}

/** Waves whose front one is solid pink, for the seabed and the ribbon under page banners. */
export function SolidWaves() {
  return <WaveLayers layers={[BACK, MIDDLE, { ...NEAR, opacity: 1 }]} />
}

/**
 * The lower half of the pink ribbon under a page banner. The banner ends in <SolidWaves />; this hangs from its
 * edge over the page, which shows through below the curve.
 */
export function HangingWaves() {
  return (
    <div className="pointer-events-none relative -mb-6 -mt-px h-[var(--sea-wave-height)] [--sea-wave-height:clamp(2.25rem,4vw,3.75rem)] sm:-mb-8">
      <Sea className="inset-0 -scale-y-100">
        <WaveLayers layers={[BACK, { ...NEAR, opacity: 1 }]} />
      </Sea>
    </div>
  )
}

/** The edge between a tinted section and the white one above (`side="top"`) or below it. */
export function WaveEdge({ side = 'bottom' }) {
  return (
    <Sea className={`sea-edge inset-x-0 ${side === 'top' ? 'top-0 -scale-y-100' : 'bottom-0'}`}>
      <WaveLayers layers={[BACK, NEAR, FRONT]} />
    </Sea>
  )
}
