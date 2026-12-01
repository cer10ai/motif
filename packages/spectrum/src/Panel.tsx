import type { HTMLAttributes } from 'react'
import { cx } from './cx'

type PanelProps = { elevated?: boolean } & HTMLAttributes<HTMLElement>

export function Panel({ elevated = false, className, ...props }: PanelProps) {
  return (
    <section
      className={cx('c10-panel', className)}
      data-elevated={elevated || undefined}
      {...props}
    />
  )
}
