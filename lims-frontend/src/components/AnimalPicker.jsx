import { useEffect, useState } from 'react'
import Field from './Field'
import { listLivestock } from '../api/livestock'
import { useAuth } from '../auth/AuthContext'
import { useDebouncedValue } from '../hooks/useDebouncedValue'

/**
 * "Animal ID" drop-down with a search box above it (a farm can have hundreds of animals).
 * Calls onChange(animal) with the whole animal record, or null when nothing is chosen.
 */
export default function AnimalPicker({ value, onChange, error }) {
  const { user } = useAuth()
  const [text, setText] = useState('')
  const [options, setOptions] = useState([])
  const search = useDebouncedValue(text, 300)

  useEffect(() => {
    let cancelled = false
    listLivestock({ search: search || undefined, per_page: 30 })
      .then((res) => { if (!cancelled) setOptions(res.data ?? []) })
      .catch(() => { if (!cancelled) setOptions([]) })
    return () => { cancelled = true }
  }, [search])

  return (
    <>
      <Field label="Find animal (ID, name or breed)" type="search" value={text} onChange={(e) => setText(e.target.value)} />
      <Field label="Animal ID" as="select" value={value ?? ''} error={error} required
             onChange={(e) => onChange(options.find((a) => String(a.livestock_id) === e.target.value) ?? null)}>
        <option value="">Choose an animal</option>
        {options.map((a) => (
          <option key={a.livestock_id} value={a.livestock_id}>
            {a.tag_code}{a.name ? ` - ${a.name}` : ''}{user.role === 'ADMIN' ? ` (${a.farm_name})` : ''}
          </option>
        ))}
      </Field>
    </>
  )
}
