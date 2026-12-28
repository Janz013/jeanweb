import useInView from '../../hooks/useInView'

/**
 * Glides its content into place the first time it is scrolled into view. `delay` (ms) staggers neighbours.
 * Shown straight away for visitors who ask for reduced motion (see "Reveal" in index.css).
 */
export default function Reveal({ as: Tag = 'div', delay = 0, className = '', children }) {
  const [ref, inView] = useInView({ once: true, margin: '0px 0px -8% 0px' })
  return (
    <Tag ref={ref} className={`reveal ${inView ? 'is-in' : ''} ${className}`} style={delay ? { transitionDelay: `${delay}ms` } : undefined}>
      {children}
    </Tag>
  )
}
