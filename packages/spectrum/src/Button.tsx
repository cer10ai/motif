import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary'

type ButtonProps = { variant?: Variant } & (
  | ({ href: string } & AnchorHTMLAttributes<HTMLAnchorElement>)
  | ({ href?: undefined } & ButtonHTMLAttributes<HTMLButtonElement>)
)

/** Renders a link when `href` is set (navigation) and a button otherwise (action). */
export function Button({ variant = 'primary', ...props }: ButtonProps) {
  if (props.href !== undefined) {
    return <a className="spectrum-button" data-variant={variant} {...props} />
  }
  return <button type="button" className="spectrum-button" data-variant={variant} {...props} />
}
