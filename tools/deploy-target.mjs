// Which site a published release deploys to (Stuart, 31 Dec 2026):
//
//   v1.2.3-rc.N                       staging   a release candidate; its release must be a pre-release
//   v1.2.3-<any other suffix>         beta      e.g. -dev.N, -beta.N; its release must be a pre-release
//   v1.2.3, pre-release box ticked    beta
//   v1.2.3, pre-release box unticked  live      also below 1.0; and only from a commit that also carries a
//                                               v1.2.3-rc.N tag. That proves the tag exists, not that the
//                                               candidate was released or deployed to staging (#425)
//   anything else                     refused
//
// Each deploy workflow (deploy.yml, deploy-staging.yml, deploy-live.yml) asks this and runs only for its own target,
// so a release is deployed by exactly one of them.
//
//   node tools/deploy-target.mjs --tag TAG --prerelease true|false [--tags-at-commit "TAG TAG ..."]
//
// prints beta, staging or live and exits 0, or prints why on stderr and exits 1. --tags-at-commit is every tag on
// the release's commit (git tag --points-at); it is needed only for live.
import { isMain } from './is-main.mjs'

const TAG = /^v(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?$/
const RC = /^-rc\.\d+$/

export class Refused extends Error {}

export function deployTarget({ tag, prerelease, tagsAtCommit = [] }) {
  const m = TAG.exec(tag ?? '')
  if (!m) throw new Refused(`${tag} is not a release tag (vMAJOR.MINOR.PATCH[-suffix])`)
  if (typeof prerelease !== 'boolean') throw new Refused(`the pre-release flag of ${tag} is not known`)
  const suffix = m[4]
  if (suffix !== undefined) {
    if (!prerelease) throw new Refused(`${tag} has a suffix, so its release must have the pre-release box ticked`)
    return RC.test(suffix) ? 'staging' : 'beta'
  }
  if (prerelease) return 'beta'
  const rc = new RegExp(`^${tag.replace(/\./g, '\\.')}-rc\\.\\d+$`)
  if (!tagsAtCommit.some((t) => rc.test(t))) {
    throw new Refused(`${tag} goes to live only from a commit that also carries a ${tag}-rc.N tag; this one has none`)
  }
  return 'live'
}

function parseArgs(argv) {
  const args = {}
  for (let i = 0; i < argv.length; i += 2) {
    const [key, value] = [argv[i], argv[i + 1]]
    if (!['--tag', '--prerelease', '--tags-at-commit'].includes(key) || value === undefined) {
      throw new Refused(`usage: node tools/deploy-target.mjs --tag TAG --prerelease true|false [--tags-at-commit "TAGS"]`)
    }
    args[key.slice(2)] = value
  }
  const prerelease = { true: true, false: false }[args.prerelease]
  const tagsAtCommit = (args['tags-at-commit'] ?? '').split(/\s+/).filter(Boolean)
  return { tag: args.tag, prerelease, tagsAtCommit }
}

if (isMain(import.meta.url)) {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    console.log('usage: node tools/deploy-target.mjs --tag TAG --prerelease true|false [--tags-at-commit "TAG TAG ..."]')
    console.log('prints beta, staging or live (see the comment at the top of this file)')
    process.exit(0)
  }
  try {
    console.log(deployTarget(parseArgs(process.argv.slice(2))))
  } catch (error) {
    if (!(error instanceof Refused)) throw error
    console.error(error.message)
    process.exit(1)
  }
}
