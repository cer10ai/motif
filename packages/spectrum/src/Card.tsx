import { useId, type HTMLAttributes } from 'react'
import { cx } from './cx'
import { Icon, type IconName } from './Icon'
import { Panel } from './Panel'

type CardProps = {
  title: string
  icon?: IconName
} & Omit<HTMLAttributes<HTMLElement>, 'title'>

export function Card({ title, icon, className, children, ...props }: CardProps) {
  const headingId = useId()
  return (
    <Panel className={cx('c10-card', className)} aria-labelledby={headingId} {...props}>
      <div className="c10-card-heading">
        {icon && <Icon name={icon} size="lg" />}
        <h2 id={headingId}>{title}</h2>
      </div>
      {children}
    </Panel>
  )
}
