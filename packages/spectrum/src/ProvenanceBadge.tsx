export type Provenance = 'human' | 'ai'

const LABELS: Record<Provenance, string> = { human: 'Human', ai: 'AI' }

/** Marks who produced a piece of content. Never rely on color alone: the label and icon stay. */
export function ProvenanceBadge({ source }: { source: Provenance }) {
  return (
    <span className="c10-badge" data-source={source}>
      <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false" fill="currentColor">
        {source === 'ai' ? (
          <path d="M6 0l1.4 4.6L12 6 7.4 7.4 6 12 4.6 7.4 0 6l4.6-1.4z" />
        ) : (
          <path d="M6 6a3 3 0 100-6 3 3 0 000 6zm0 1.5c-3 0-5 1.5-5 3.5v1h10v-1c0-2-2-3.5-5-3.5z" />
        )}
      </svg>
      {LABELS[source]}
    </span>
  )
}
