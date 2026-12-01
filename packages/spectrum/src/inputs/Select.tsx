import type { SelectHTMLAttributes } from 'react'
import { Icon } from '../Icon'
import { Field, type FieldProps } from './Field'

type SelectProps = FieldProps & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'>

/** A native `<select>` (best on phones), styled. Pass `<option>` children. */
export function Select({ label, hint, error, children, ...props }: SelectProps) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(aria) => (
        <span className="c10-select">
          <select className="c10-input" {...aria} {...props}>
            {children}
          </select>
          <Icon name="chevron-down" size="sm" />
        </span>
      )}
    </Field>
  )
}
