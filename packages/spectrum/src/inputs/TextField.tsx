import type { InputHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { Field, type FieldProps } from './Field'

type TextFieldProps = FieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, 'id'>

export function TextField({ label, hint, error, ...props }: TextFieldProps) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(aria) => <input className="c10-input" {...aria} {...props} />}
    </Field>
  )
}

type TextAreaProps = FieldProps & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'>

export function TextArea({ label, hint, error, rows = 4, ...props }: TextAreaProps) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(aria) => <textarea className="c10-input" rows={rows} {...aria} {...props} />}
    </Field>
  )
}
