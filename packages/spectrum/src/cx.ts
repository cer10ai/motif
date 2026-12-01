/** Joins class names so a caller's `className` extends, rather than replaces, the component's own. */
export const cx = (...names: (string | undefined)[]) => names.filter(Boolean).join(' ')
