import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { deployTarget, Refused } from './deploy-target.mjs'

const SCRIPT = fileURLToPath(new URL('./deploy-target.mjs', import.meta.url))

test('a release candidate goes to staging, below and above 1.0', () => {
  assert.equal(deployTarget({ tag: 'v0.32.0-rc.1', prerelease: true }), 'staging')
  assert.equal(deployTarget({ tag: 'v1.0.0-rc.12', prerelease: true }), 'staging')
})

test('any other suffix goes to beta', () => {
  for (const tag of ['v0.32.0-dev.3', 'v1.2.3-beta.1', 'v0.1.0-rc', 'v0.1.0-rc.1.1', 'v0.1.0-rcx.1', 'v0.1.0-RC.1']) {
    assert.equal(deployTarget({ tag, prerelease: true }), 'beta', tag)
  }
})

test('a suffix with the pre-release box unticked is refused', () => {
  for (const tag of ['v0.32.0-rc.1', 'v0.32.0-dev.1']) {
    assert.throws(() => deployTarget({ tag, prerelease: false }), Refused, tag)
  }
})

test('no suffix with the box ticked goes to beta', () => {
  assert.equal(deployTarget({ tag: 'v0.31.0', prerelease: true }), 'beta')
  assert.equal(deployTarget({ tag: 'v2.0.0', prerelease: true }), 'beta')
})

test('no suffix with the box unticked goes to live, below 1.0 too, once the commit was a release candidate', () => {
  assert.equal(deployTarget({ tag: 'v0.32.0', prerelease: false, tagsAtCommit: ['v0.32.0', 'v0.32.0-rc.2'] }), 'live')
  assert.equal(deployTarget({ tag: 'v1.0.0', prerelease: false, tagsAtCommit: ['v1.0.0-rc.1'] }), 'live')
})

test('live is refused when the commit carries no candidate tag for that version', () => {
  const cases = [
    [],
    ['v0.32.0'],
    ['v0.31.0-rc.1'], // a different version's candidate
    ['v0.32.0-dev.1'], // not a candidate
    ['v0.32.0-rc.'], // no number
    ['v0x32x0-rc.1'], // the dots are literal
    ['xv0.32.0-rc.1'],
    ['v0.32.0-rc.1x'],
  ]
  for (const tagsAtCommit of cases) {
    assert.throws(
      () => deployTarget({ tag: 'v0.32.0', prerelease: false, tagsAtCommit }),
      Refused,
      JSON.stringify(tagsAtCommit),
    )
  }
})

test('a tag that is not a release tag is refused', () => {
  for (const tag of ['', undefined, '0.32.0', 'v0.32', 'v0.32.0.1', 'v0.32.0-', 'v0.32.0+meta', 'release-1', 'v0.32.0-rc.1 ']) {
    assert.throws(() => deployTarget({ tag, prerelease: true }), Refused, String(tag))
  }
})

test('an unknown pre-release flag is refused', () => {
  for (const prerelease of [undefined, 'true', null]) {
    assert.throws(() => deployTarget({ tag: 'v0.32.0-rc.1', prerelease }), Refused, String(prerelease))
  }
})

test('the command prints the target, and refuses with exit 1 and a reason', () => {
  const ok = execFileSync('node', [SCRIPT, '--tag', 'v0.32.0', '--prerelease', 'false', '--tags-at-commit', 'v0.32.0 v0.32.0-rc.1'])
  assert.equal(ok.toString(), 'live\n')
  const refused = spawnSync('node', [SCRIPT, '--tag', 'v0.32.0', '--prerelease', 'false'])
  assert.equal(refused.status, 1)
  assert.equal(refused.stdout.toString(), '')
  assert.match(refused.stderr.toString(), /-rc\.N tag; this one has none/)
  const badFlag = spawnSync('node', [SCRIPT, '--tag', 'v0.32.0-rc.1', '--prerelease', 'yes'])
  assert.equal(badFlag.status, 1)
  const badArg = spawnSync('node', [SCRIPT, '--tag'])
  assert.equal(badArg.status, 1)
  assert.match(badArg.stderr.toString(), /usage/)
})

test('--help prints usage and exits 0', () => {
  const help = spawnSync('node', [SCRIPT, '--help'])
  assert.equal(help.status, 0)
  assert.match(help.stdout.toString(), /usage/)
})
