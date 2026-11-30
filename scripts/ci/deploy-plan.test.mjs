import assert from 'node:assert/strict'
import { test } from 'node:test'
import { computePlan, readVersion } from './deploy-plan.mjs'

const projects = {
  site: { root: 'apps/site', version: '0.3.0' },
  'motif-web': { root: 'apps/motif-web', version: '0.1.4' },
  'motif-api': { root: 'services/motif-api', version: '0.2.0' },
}
const sha = '0123456789abcdef'

test('a library release redeploys its dependents with a sha-suffixed tag', () => {
  const plan = computePlan({
    releasedPaths: ['packages/spectrum'],
    deployablesByPath: { 'packages/spectrum': ['site', 'motif-web'] },
    projects,
    sha,
  })
  assert.deepEqual(
    plan.map(({ name, tag }) => [name, tag]),
    [
      ['motif-web', '0.1.4-0123456'],
      ['site', '0.3.0-0123456'],
    ],
  )
})

test('a released deployable uses its plain version and is not duplicated', () => {
  const plan = computePlan({
    releasedPaths: ['apps/site', 'packages/spectrum'],
    deployablesByPath: { 'apps/site': ['site'], 'packages/spectrum': ['site', 'motif-web'] },
    projects,
    sha,
  })
  assert.equal(plan.find((entry) => entry.name === 'site')?.tag, '0.3.0')
  assert.equal(plan.length, 2)
})

test('derives image, Dockerfile and compose variable from the project name', () => {
  const [entry] = computePlan({
    releasedPaths: ['services/motif-api'],
    deployablesByPath: { 'services/motif-api': ['motif-api'] },
    projects,
    sha,
  })
  assert.equal(entry.image, 'cer10ai-motif-api')
  assert.equal(entry.dockerfile, 'infra/motif-api.Dockerfile')
  assert.equal(entry.envVar, 'MOTIF_API_TAG')
})

test('no releases means an empty plan', () => {
  assert.deepEqual(computePlan({ releasedPaths: [], deployablesByPath: {}, projects, sha }), [])
})

test('reads versions from package.json and pyproject.toml', () => {
  const files = {
    'services/motif-api/pyproject.toml': '[project]\nname = "x"\nversion = "0.4.5"\n',
  }
  const read = (file) => files[file]
  assert.equal(readVersion('services/motif-api', read), '0.4.5')
  assert.equal(readVersion('apps/site', () => '{"version":"1.2.3"}'), '1.2.3')
})
