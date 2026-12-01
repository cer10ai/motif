import brand from '../brand/brand.config.json'
import { cssVar } from '../dist/ts/tokens'

type LogoProps = { href?: string; label?: string }

const { aperturePath, wavePath, strokeWidth } = brand.symbol

/** The Aperture Flow mark. Colors follow the active theme through the brand mark tokens. */
export function Logo({ href = '/', label = 'cer10' }: LogoProps) {
  return (
    <a className="c10-logo" href={href}>
      <svg viewBox="-10 -12 135 136" aria-hidden="true" focusable="false">
        <g fill="none" strokeWidth={strokeWidth} strokeLinecap="butt" strokeLinejoin="miter">
          <path d={aperturePath} style={{ stroke: cssVar('brand.mark.aperture') }} />
          <path d={wavePath} style={{ stroke: cssVar('brand.mark.wave') }} />
        </g>
      </svg>
      <span>{label}</span>
    </a>
  )
}
