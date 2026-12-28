/**
 * Slow-drifting pink and rose glows behind the whole site, so the light sections
 * are not flat. Radial gradients (no blur filter) and transform-only motion keep it cheap;
 * it is fixed behind the content and ignored by screen readers.
 */
const BLOBS = [
  { top: '8%', left: '-12%', size: '46vmax', color: 'rgba(250, 92, 146, 0.14)', delay: '0s', duration: '30s' },
  { top: '45%', left: '62%', size: '42vmax', color: 'rgba(249, 163, 198, 0.22)', delay: '-10s', duration: '36s' },
  { top: '70%', left: '-8%', size: '38vmax', color: 'rgba(150, 66, 106, 0.10)', delay: '-20s', duration: '42s' },
]

export default function AmbientBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      {BLOBS.map((b, i) => (
        <span
          key={i}
          className="ambient-blob"
          style={{ top: b.top, left: b.left, width: b.size, height: b.size, background: `radial-gradient(circle, ${b.color} 0%, transparent 70%)`, animationDelay: b.delay, animationDuration: b.duration }}
        />
      ))}
    </div>
  )
}
