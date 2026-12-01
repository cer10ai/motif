import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from 'react'
import { cx } from './cx'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'ai' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

type ButtonProps = { variant?: ButtonVariant; size?: ButtonSize } & (
  | ({ href: string } & AnchorHTMLAttributes<HTMLAnchorElement>)
  | ({ href?: undefined } & ButtonHTMLAttributes<HTMLButtonElement>)
)

/** Renders a link when `href` is set (navigation) and a button otherwise (action). */
export function Button({ variant = 'primary', size = 'md', className, ...props }: ButtonProps) {
  const classes = cx('c10-button', className)
  if (props.href !== undefined) {
    return <a className={classes} data-variant={variant} data-size={size} {...props} />
  }
  return (
    <button
      type="button"
      className={classes}
      data-variant={variant}
      data-size={size}
      {...props}
    />
  )
}
