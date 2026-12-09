import { useId, useState } from 'react'

/**
 * A labelled form control with an error line.
 *   <Field label="Name" value=... onChange=... />                      text input
 *   <Field label="Password" type="password" ... />                     input with a show/hide button
 *   <Field label="Address" as="textarea" rows={3} ... />               textarea
 *   <Field label="Farm" as="select" ...><option>..</option></Field>    dropdown
 */
export default function Field({ label, error, type = 'text', as: Control = 'input', children, ...controlProps }) {
  const id = useId()
  const [shown, setShown] = useState(false)
  const isInput = Control === 'input'
  const isPassword = isInput && type === 'password'

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input-wrap">
        <Control
          id={id}
          {...(isInput ? { type: isPassword && shown ? 'text' : type } : {})}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          {...controlProps}
        >
          {children}
        </Control>
        {isPassword && (
          <button type="button" className="toggle" onClick={() => setShown((s) => !s)}>
            {shown ? 'Hide' : 'Show'}
          </button>
        )}
      </div>
      {error && <p className="field-error" id={`${id}-error`}>{error}</p>}
    </div>
  )
}
