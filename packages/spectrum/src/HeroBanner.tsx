import { useId, type HTMLAttributes } from 'react'
import { cx } from './cx'

type HeroBannerProps = {
  title: string
  description: string
  imageSrc: string
  imageWidth: number
  imageHeight: number
} & Omit<HTMLAttributes<HTMLElement>, 'title'>

export function HeroBanner({
  title,
  description,
  imageSrc,
  imageWidth,
  imageHeight,
  className,
  ...props
}: HeroBannerProps) {
  const headingId = useId()
  return (
    <section className={cx('c10-hero-banner', className)} aria-labelledby={headingId} {...props}>
      <h1 id={headingId} className="c10-visually-hidden">{title}</h1>
      <p className="c10-visually-hidden">{description}</p>
      <img src={imageSrc} alt="" width={imageWidth} height={imageHeight} fetchPriority="high" />
    </section>
  )
}
