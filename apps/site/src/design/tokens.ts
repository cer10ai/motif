export type Token = {
  type: string
  value: string | number
  reference: string | null
  cssVar: string | null
  description: string | null
}

/** Resolved tokens keyed by dotted path, as emitted by `@cer10ai/spectrum` (`tokens/*.json`). */
export type TokenMap = Record<string, Token>

export function group(tokens: TokenMap, prefix: string): [string, Token][] {
  return Object.entries(tokens).filter(([path, token]) => path.startsWith(prefix) && token.cssVar)
}

export const SEMANTIC_GROUPS = ['bg', 'text', 'border', 'brand', 'accent', 'ai', 'success', 'warning', 'error', 'info']
