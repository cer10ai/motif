import type { CSSProperties } from 'react'

type AudioMeterProps = {
  /** Normalized signal level in 0..1. */
  level: number
  label: string
  orientation?: 'vertical' | 'horizontal'
  /** Where the meter turns amber and red. Take both from the audio engine, not from here. */
  highAt?: number
  clipAt?: number
}

export function AudioMeter({
  level,
  label,
  orientation = 'vertical',
  highAt = 0.75,
  clipAt = 0.95,
}: AudioMeterProps) {
  const value = Math.min(1, Math.max(0, Number.isFinite(level) ? level : 0))
  const zone = value >= clipAt ? 'clip' : value >= highAt ? 'high' : 'low'
  return (
    <div
      className="c10-meter"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={1}
      aria-valuenow={value}
      data-orientation={orientation}
      data-zone={zone}
    >
      <span style={{ '--c10-meter-level': value } as CSSProperties} />
    </div>
  )
}
