import { useEffect, useState } from 'react'

/** Returns `value`, but only after it has stopped changing for `delay` ms (so searching does not fire on every key). */
export function useDebouncedValue(value, delay = 300) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}
