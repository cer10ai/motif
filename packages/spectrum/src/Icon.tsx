import type { SVGAttributes } from 'react'
import { cx } from './cx'
import { iconPaths, type IconName } from './icons/paths'

type IconProps = {
  name: IconName
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  /** Accessible name. Without it the icon is decorative and hidden from assistive tech. */
  label?: string
} & Omit<SVGAttributes<SVGSVGElement>, 'name'>

export function Icon({ name, size = 'md', label, className, ...props }: IconProps) {
  return (
    <svg
      className={cx('c10-icon', className)}
      data-size={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      {...props}
    >
      {iconPaths[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

export { iconPaths, type IconName }
