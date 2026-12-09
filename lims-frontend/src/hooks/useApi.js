import { useEffect, useState } from 'react'
import { describeError } from '../api/client'

/**
 * Runs `fetcher()` whenever `deps` change and returns { data, loading, error }.
 * Older answers that arrive late are ignored, so quickly changing a filter never shows stale rows.
 */
export function useApi(fetcher, deps) {
  const [state, setState] = useState({ data: null, loading: true, error: '' })

  useEffect(() => {
    let cancelled = false
    setState((s) => ({ ...s, loading: true }))
    fetcher()
      .then((data) => { if (!cancelled) setState({ data, loading: false, error: '' }) })
      .catch((err) => { if (!cancelled) setState((s) => ({ ...s, loading: false, error: describeError(err).message })) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return state
}
