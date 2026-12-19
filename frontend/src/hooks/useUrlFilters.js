import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

/**
 * List filters kept in the URL (so Back, refresh and shared links keep them).
 * Changing any filter other than `page` goes back to page 1. Empty values are dropped.
 */
export default function useUrlFilters(keys) {
  const [sp, setSp] = useSearchParams()
  const filters = useMemo(() => {
    const out = {}
    for (const k of [...keys, 'page']) {
      const v = sp.get(k)
      if (v !== null && v !== '') out[k] = v
    }
    return out
    // keys is a static list per page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp])
  const setFilters = useCallback(
    (changes) => {
      setSp(
        (prev) => {
          const next = new URLSearchParams(prev)
          for (const [k, v] of Object.entries(changes)) {
            if (v === undefined || v === null || v === '') next.delete(k)
            else next.set(k, String(v))
          }
          if (!('page' in changes)) next.delete('page')
          return next
        },
        { replace: true },
      )
    },
    [setSp],
  )
  return [filters, setFilters]
}
