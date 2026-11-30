type LogoProps = { href?: string; label?: string }

export function Logo({ href = '/', label = 'cer10' }: LogoProps) {
  return (
    <a className="spectrum-logo" href={href}>
      <svg viewBox="0 0 512 512" aria-hidden="true" focusable="false">
        <rect width="512" height="512" rx="112" fill="var(--spectrum-color-bg)" />
        <g fill="var(--spectrum-color-accent)">
          <rect x="96" y="232" width="52" height="48" rx="26" />
          <rect x="178" y="152" width="52" height="208" rx="26" />
          <rect x="260" y="96" width="52" height="320" rx="26" />
          <rect x="342" y="192" width="52" height="128" rx="26" />
        </g>
      </svg>
      <span>{label}</span>
    </a>
  )
}
