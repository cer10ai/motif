import { useId, type ReactNode } from 'react'
import { Icon } from '../Icon'

export type FieldProps = {
  label: string
  hint?: string
  /** An error message. Shown with an icon and `aria-invalid`, so it never relies on color alone. */
  error?: string
}

/** Wires a label, hint and error message to a control through generated ids. */
export function Field({
  label,
  hint,
  error,
  children,
}: FieldProps & { children: (aria: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode }) {
  const id = useId()
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')
  return (
    <div className="c10-field" data-invalid={error ? '' : undefined}>
      <label className="c10-field-label" htmlFor={id}>
        {label}
      </label>
      {children({
        id,
        ...(describedBy && { 'aria-describedby': describedBy }),
        ...(error && { 'aria-invalid': true as const }),
      })}
      {hint && (
        <p className="c10-field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p className="c10-field-error" id={`${id}-error`}>
          <Icon name="alert-circle" size="sm" />
          {error}
        </p>
      )}
    </div>
  )
}
