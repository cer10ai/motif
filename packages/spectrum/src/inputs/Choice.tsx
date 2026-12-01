import { useId, type InputHTMLAttributes } from 'react'

type ChoiceProps = { label: string; hint?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'id'>

function Choice({ kind, label, hint, ...props }: ChoiceProps & { kind: 'checkbox' | 'switch' }) {
  const id = useId()
  return (
    <div className="c10-choice">
      <input
        className={kind === 'switch' ? 'c10-switch' : 'c10-checkbox'}
        id={id}
        type="checkbox"
        role={kind === 'switch' ? 'switch' : undefined}
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...props}
      />
      <label htmlFor={id}>{label}</label>
      {hint && (
        <p className="c10-field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  )
}

export const Checkbox = (props: ChoiceProps) => <Choice kind="checkbox" {...props} />

/** A binary setting that applies immediately (use a Checkbox for values submitted later). */
export const Switch = (props: ChoiceProps) => <Choice kind="switch" {...props} />
