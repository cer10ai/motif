import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import stylelint from 'stylelint'

const ruleName = 'c10/no-unknown-token'
const messages = stylelint.utils.ruleMessages(ruleName, {
  unknown: (name) => `Unknown design token "${name}". Use a token from @cer10ai/spectrum or define it locally.`,
})

const TOKENS_FILE = fileURLToPath(new URL('../dist/json/css-vars.json', import.meta.url))

function knownTokens() {
  if (!existsSync(TOKENS_FILE)) {
    throw new Error('@cer10ai/spectrum is not built. Run `pnpm --filter @cer10ai/spectrum build`.')
  }
  return new Set(JSON.parse(readFileSync(TOKENS_FILE, 'utf8')))
}

/** Reports `var(--c10-*)` and `var(--motif-*)` references that are neither generated tokens nor declared in the file. */
const rule = (enabled) => (root, result) => {
  if (!enabled) return
  const known = knownTokens()
  const declared = new Set()
  root.walkDecls(/^--/, (decl) => declared.add(decl.prop))

  root.walkDecls((decl) => {
    for (const [, name] of decl.value.matchAll(/var\(\s*(--(?:c10|motif)-[\w-]+)/g)) {
      if (known.has(name) || declared.has(name)) continue
      stylelint.utils.report({
        result,
        ruleName,
        message: messages.unknown(name),
        node: decl,
        word: name,
      })
    }
  })
}

rule.ruleName = ruleName
rule.messages = messages

export default stylelint.createPlugin(ruleName, rule)
