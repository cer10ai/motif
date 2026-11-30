// Plans a production deploy from Release Please output.
//
// A deploy contains every deployable (tag `deployable` in Nx) that was released itself or that
// depends on a released component (for example a `spectrum` release redeploys `site` and
// `motif-web`). A component that was not released itself is tagged `<version>-<short sha>`.
//
// Usage (CI): PATHS_RELEASED='["packages/spectrum"]' GITHUB_SHA=... node scripts/ci/deploy-plan.mjs
// Manual full deploy: PLAN_ALL=true node scripts/ci/deploy-plan.mjs
// Writes `matrix` (JSON array) and `any` (true/false) to $GITHUB_OUTPUT, or prints them.
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export function readVersion(root, readText = (file) => readFileSync(file, 'utf8')) {
  const packageJson = join(root, 'package.json')
  if (existsSync(packageJson)) return JSON.parse(readText(packageJson)).version
  const match = /^version\s*=\s*"([^"]+)"/m.exec(readText(join(root, 'pyproject.toml')))
  if (!match) throw new Error(`No version found in ${root}`)
  return match[1]
}

/**
 * @param {object} input
 * @param {string[]} input.releasedPaths Project roots released by Release Please.
 * @param {Record<string, string[]>} input.deployablesByPath Deployables affected by each released root.
 * @param {Record<string, {root: string, version: string}>} input.projects Deployable details by name.
 * @param {string} input.sha Commit being deployed.
 */
export function computePlan({ releasedPaths, deployablesByPath, projects, sha }) {
  const names = [...new Set(releasedPaths.flatMap((path) => deployablesByPath[path] ?? []))].sort()
  return names.map((name) => {
    const { root, version } = projects[name]
    const released = releasedPaths.includes(root)
    return {
      name,
      image: `cer10ai-${name}`,
      dockerfile: `infra/${name}.Dockerfile`,
      envVar: `${name.toUpperCase().replaceAll('-', '_')}_TAG`,
      version,
      tag: released ? version : `${version}-${sha.slice(0, 7)}`,
    }
  })
}

function nx(...args) {
  return execFileSync('pnpm', ['exec', 'nx', ...args], {
    encoding: 'utf8',
    env: { ...process.env, NX_DAEMON: 'false' },
  })
}

function main() {
  const sha = process.env.GITHUB_SHA ?? 'local000'
  const all = process.env.PLAN_ALL === 'true'

  let releasedPaths
  const deployablesByPath = {}
  const projects = {}
  const describe = (name) => {
    const { root } = JSON.parse(nx('show', 'project', name, '--json'))
    projects[name] = { root, version: readVersion(root) }
    return root
  }

  if (all) {
    // Manual run: every deployable at its current version (first deploy, infra-only changes).
    const names = JSON.parse(nx('show', 'projects', '--projects', 'tag:deployable', '--json'))
    releasedPaths = names.map((name) => {
      const root = describe(name)
      deployablesByPath[root] = [name]
      return root
    })
  } else {
    releasedPaths = JSON.parse(process.env.PATHS_RELEASED ?? '[]')
    for (const path of releasedPaths) {
      deployablesByPath[path] = JSON.parse(
        nx('show', 'projects', '--affected', `--files=${path}/CHANGELOG.md`, '--projects', 'tag:deployable', '--json'),
      )
    }
    for (const name of new Set(Object.values(deployablesByPath).flat())) describe(name)
  }

  const matrix = computePlan({ releasedPaths, deployablesByPath, projects, sha })
  const lines = [`matrix=${JSON.stringify(matrix)}`, `any=${matrix.length > 0}`]
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join('\n')}\n`)
  else console.log(lines.join('\n'))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
