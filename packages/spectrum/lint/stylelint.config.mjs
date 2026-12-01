import { fileURLToPath } from 'node:url'
import noUnknownToken from './stylelint-plugin.mjs'

/**
 * Shared Stylelint config for cer10 apps: colors come from tokens, not literals, and every
 * `--c10-*` reference must exist. Use as `export { default } from '@cer10ai/spectrum/stylelint'`.
 */
export default {
  // Resolved from this package so apps need no direct dependency on the base config.
  extends: [fileURLToPath(import.meta.resolve('stylelint-config-standard'))],
  plugins: [noUnknownToken],
  rules: {
    'c10/no-unknown-token': true,
    'color-no-hex': true,
    'function-disallowed-list': ['rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch'],
    'color-named': 'never',
    // Class names are `c10-*` BEM-lite; custom properties are kebab-case.
    'selector-class-pattern': null,
  },
}
