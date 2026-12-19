import { useEffect, useState } from 'react'
import api from '../lib/api'

/**
 * GET an API path and track loading/error state.
 * Pass `null` as the path to skip the request. Changing path/params refetches;
 * stale responses from earlier requests are ignored.
 */
export default function useApi(path, params) {
  const key = path ? `${path}?${JSON.stringify(params ?? {})}` : null
  const [state, setState] = useState({ key: null, data: undefined, meta: undefined, error: null })
  const [reloadCount, setReloadCount] = useState(0)

  useEffect(() => {
    if (!key) return
    let active = true
    api
      .get(path, { params })
      .then((res) => active && setState({ key, data: res.data.data, meta: res.data.meta, error: null }))
      .catch((err) => active && setState({ key, data: undefined, meta: undefined, error: err }))
    return () => {
      active = false
    }
    // `key` captures path + params.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, reloadCount])

  const fresh = state.key === key
  return {
    data: fresh ? state.data : undefined,
    meta: fresh ? state.meta : undefined,
    error: fresh ? state.error : null,
    loading: Boolean(key) && !fresh,
    reload: () => setReloadCount((n) => n + 1),
  }
}
