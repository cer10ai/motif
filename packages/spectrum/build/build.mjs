import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import StyleDictionary from 'style-dictionary'
import { DIST, ROOT, authoredStyles, cssSets, figmaThemes, productSets, products, views } from './config.mjs'
import { registerAll } from './register.mjs'

const abs = (patterns) => patterns.map((pattern) => `${ROOT}${pattern}`)

// Overlay sets intentionally collide with the tokens they override, and `include` tokens are
// referenced without being emitted, so both warnings are expected. Broken references still throw,
// and tokens.test.ts checks the overlay structure.
const log = {
  warnings: 'disabled',
  verbosity: process.env.C10_VERBOSE ? 'verbose' : 'default',
  errors: { brokenReferences: 'throw' },
}

async function buildCssSet(set) {
  const sd = new StyleDictionary({
    source: abs(set.source),
    include: abs(set.include),
    log,
    platforms: {
      css: {
        transformGroup: 'c10/css',
        buildPath: `${DIST}/css/parts/`,
        files: [
          {
            destination: `${set.id}.css`,
            format: 'c10/css/rules',
            filter: 'c10/css-source',
            options: { rules: set.rules, colorScheme: set.colorScheme },
          },
        ],
      },
    },
  })
  await sd.buildAllPlatforms()
}

async function buildView(view) {
  const files = [
    { destination: `tokens.${view.id}.json`, format: 'c10/json/resolved' },
  ]
  const sd = new StyleDictionary({
    source: abs(view.source),
    log,
    platforms: {
      json: { transformGroup: 'c10/css', buildPath: `${DIST}/json/`, files },
      ...(view.native && {
        swift: {
          transformGroup: 'c10/swift',
          buildPath: `${DIST}/swift/`,
          files: [
            {
              destination: `${view.native}.swift`,
              format: 'ios-swift/any.swift',
              filter: 'c10/native-token',
              options: { className: view.native, objectType: 'enum', accessControl: 'public', import: ['SwiftUI'] },
            },
          ],
        },
        compose: {
          transformGroup: 'c10/compose',
          buildPath: `${DIST}/kotlin/`,
          files: [
            {
              destination: `${view.native}.kt`,
              format: 'compose/object',
              filter: 'c10/native-token',
              options: { className: view.native, packageName: 'ai.cer10.spectrum', accessControl: 'public' },
            },
          ],
        },
      }),
      ...(view.ts && {
        ts: {
          transformGroup: 'c10/css',
            buildPath: `${DIST}/ts/`,
          files: [{ destination: 'tokens.ts', format: 'c10/ts/css-vars', filter: 'c10/css-token' }],
        },
      }),
    },
  })
  await sd.buildAllPlatforms()
}

const FIGMA = `${ROOT}figma`

async function buildFigmaSet(set) {
  const sd = new StyleDictionary({
    source: abs(set.source),
    include: abs(set.include),
    log,
    platforms: {
      figma: {
        transformGroup: 'c10/css',
        buildPath: `${FIGMA}/`,
        files: [{ destination: `${set.id}.json`, format: 'c10/tokens-studio', filter: 'c10/css-source' }],
      },
    },
  })
  await sd.buildAllPlatforms()
}

/** Tokens Studio sync files: one set per rule set plus theme and set-order metadata. */
async function buildFigma(sets) {
  await rm(FIGMA, { recursive: true, force: true })
  await Promise.all(sets.map(buildFigmaSet))
  const order = sets.map((set) => set.id).filter((id) => id !== 'core')
  const themes = figmaThemes.map(({ name, sets: enabled }) => ({
    id: name.toLowerCase().replaceAll(' ', '-'),
    name,
    selectedTokenSets: {
      core: 'source',
      ...Object.fromEntries(order.map((id) => [id, enabled.includes(id) ? 'enabled' : 'disabled'])),
    },
  }))
  await writeFile(`${FIGMA}/$metadata.json`, `${JSON.stringify({ tokenSetOrder: ['core', ...order] }, null, 2)}\n`)
  await writeFile(`${FIGMA}/$themes.json`, `${JSON.stringify(themes, null, 2)}\n`)
}

const readPart = (id) => readFile(`${DIST}/css/parts/${id}.css`, 'utf8')
const readSrc = (name) => readFile(`${ROOT}src/styles/${name}.css`, 'utf8')

async function bundle(file, chunks) {
  const target = `${DIST}/css/${file}`
  await mkdir(new URL('.', pathToFileURL(target)), { recursive: true })
  await writeFile(target, chunks.join('\n'))
}

export async function build() {
  registerAll()
  await rm(DIST, { recursive: true, force: true })

  const sets = [...cssSets, ...products.flatMap(productSets)]
  await Promise.all([...sets.map(buildCssSet), ...views().map(buildView), buildFigma(sets)])

  const tokenParts = await Promise.all(cssSets.map((set) => readPart(set.id)))
  const read = (names) => Promise.all(names.map(readSrc))
  const [layers, base, components] = await Promise.all([readSrc('layers'), read(authoredStyles.base), read(authoredStyles.components)])
  await bundle('tokens.css', [layers, ...tokenParts])
  await bundle('styles.css', [layers, ...tokenParts, ...base, ...components])

  for (const product of products) {
    const parts = await Promise.all(productSets(product).map((set) => readPart(set.id)))
    await bundle(`products/${product}.css`, parts)
  }
  await rm(`${DIST}/css/parts`, { recursive: true })

  const dark = JSON.parse(await readFile(`${DIST}/json/tokens.all.json`, 'utf8'))
  const names = Object.values(dark).map((token) => token.cssVar).filter(Boolean).sort()
  await writeFile(`${DIST}/json/css-vars.json`, `${JSON.stringify(names, null, 2)}\n`)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await build()
}
