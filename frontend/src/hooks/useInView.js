import { useEffect, useRef, useState } from 'react'

const supported = () => typeof IntersectionObserver !== 'undefined'

/**
 * Whether an element is on the screen: `[ref, inView]`. With `once` it stays true after the first time.
 * Always true in browsers that cannot tell, so nothing is ever left hidden.
 */
export default function useInView({ once = false, margin = '0px' } = {}) {
  const ref = useRef(null)
  const [inView, setInView] = useState(() => !supported())

  useEffect(() => {
    const el = ref.current
    if (!el || !supported()) return undefined
    const io = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.isIntersecting)
        if (once && entry.isIntersecting) io.disconnect()
      },
      { rootMargin: margin },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [once, margin])

  return [ref, inView]
}
