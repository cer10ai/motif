import { useId } from 'react'
import { Icon, type IconName } from './Icon'
import { useTheme, type ThemePreference } from './theme/theme'

const OPTIONS: readonly { value: ThemePreference; label: string; icon: IconName }[] = [
  { value: 'system', label: 'System', icon: 'monitor' },
  { value: 'light', label: 'Light', icon: 'sun' },
  { value: 'dark', label: 'Dark', icon: 'moon' },
]

export function ThemeToggle() {
  const [preference, setPreference] = useTheme()
  const name = useId()
  return (
    <div className="c10-theme-toggle" role="radiogroup" aria-label="Theme">
      {OPTIONS.map(({ value, label, icon }) => (
        <label key={value}>
          <input
            className="c10-visually-hidden"
            type="radio"
            name={name}
            value={value}
            checked={preference === value}
            onChange={() => setPreference(value)}
          />
          <Icon name={icon} size="sm" />
          {label}
        </label>
      ))}
    </div>
  )
}
