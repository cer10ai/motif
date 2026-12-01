import type { InputHTMLAttributes } from 'react'
import { Field, type FieldProps } from './Field'

type SliderProps = FieldProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'type'> & {
    /** Text shown next to the control, e.g. `120 BPM`. Defaults to the raw value. */
    valueLabel?: string
  }

export function Slider({ label, hint, error, valueLabel, ...props }: SliderProps) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(aria) => (
        <span className="c10-slider">
          <input type="range" {...aria} {...props} />
          <output className="c10-data" htmlFor={aria.id}>
            {valueLabel ?? props.value ?? props.defaultValue}
          </output>
        </span>
      )}
    </Field>
  )
}
