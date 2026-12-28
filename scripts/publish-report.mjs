#!/usr/bin/env node
// When a package does not reach npm, somebody is told. Run by the `tell` job
// of .github/workflows/publish.yml after every publish run that had a package
// to publish, or that failed.
//
// WHY. On 2026-12-28 three releases sat unpublished for hours: the publish
// job was red and nobody looks at red jobs. The watch that would have said so
// ran on a timer and is off; nothing here wakes up on a timer. The job that
// fails tells, when it fails.
//
// WHAT IT DOES. It keeps ONE issue, "A package did not reach npm", that lists
// each stuck version with what to do about it, and it messages the owner
// when that list changed: one message, one button, which opens the issue.
// The issue closes by itself when everything on it is on npm. How the issue
// and the message behave (told once, recorded only after delivery, silent at
// night) is not written here: it is the fleet's scripts/ci/owner-alert.mjs,
// fetched at a pinned commit (scripts/fetch-owner-alert.sh) and handed over
// as OWNER_ALERT.
//
// WHAT IS STUCK is not only what this run failed at:
//   - what this run could not publish (no trust for the job; anything else);
//   - what the issue listed before, as long as npm still does not have it;
//   - any package whose version on main is not on npm while no publish run
//     is under way: a run that was dropped or never started reports nothing,
//     and that silence is what cost sitekit 0.16.0 its release.
// A version that main has moved past is not stuck: the newer one speaks for
// itself.
import { readFileSync, readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const TITLE = 'A package did not reach npm'
// The login a workflow's own token writes as: an issue under the same title
// from anybody else is not ours, and is not believed.
const AUTHOR = 'github-actions[bot]'
const REGISTRY = 'https://registry.npmjs.org'
const WORKFLOW = 'publish.yml'

// What ci-publish.sh noted for a package that did not get there, and the
// kind of trouble that is.
const WHY = { trust: 'trust', failed: 'other', sent: 'sent' }

const idOf = (s) => (s.why === 'run' ? 'the publish run' : `${s.name}@${s.version}`)

// One line of the issue for one stuck thing: what it is, and what to do.
export function line(s, repo) {
  const run = `https://github.com/${repo}/actions/workflows/${WORKFLOW}`
  const start = `\`gh workflow run ${WORKFLOW} -R ${repo} -f packages=${s.folder}\``
  if (s.why === 'run')
    return `- **A publish run failed before it reached a package.** See [the run](${s.run}).`
  const what = `- **${s.name} ${s.version}**`
  if (s.why === 'trust')
    return `${what}: npm does not trust the GitHub job for it yet. On the laptop, in kits: \`scripts/trust-github.sh ${s.folder}\`, then ${start}.`
  if (s.why === 'unpublished')
    return `${what}: no publish run is under way for it. See [the publish runs](${run}), and start one: ${start}.`
  if (s.why === 'sent')
    return `${what}: npm took it and does not show it. See [the run](${s.run}); if it stays missing, start another: ${start}.`
  return `${what}: the publish failed. See [the run](${s.run}).`
}

export function issueText(stuck, repo, now) {
  return [
    `These versions are not on npm. Checked ${now.toISOString()}.`,
    '',
    ...stuck.map((s) => line(s, repo)),
    '',
    'This issue closes by itself when they are on npm.',
  ].join('\n')
}

// What the phone shows. Names the versions and which kind of trouble; what
// to do is in the issue the button opens.
export function messageText(stuck) {
  const versions = stuck.filter((s) => s.why !== 'run')
  const names = (list) => list.map((s) => `${s.name} ${s.version}`).join(', ')
  const parts = []
  if (versions.length) {
    const trust = versions.filter((s) => s.why === 'trust')
    if (trust.length === versions.length)
      parts.push(
        `Not on npm: ${names(versions)}. npm does not trust the GitHub job for ${versions.length === 1 ? 'it' : 'them'} yet. The issue has the one line to run.`
      )
    else if (trust.length === 0)
      parts.push(`Not on npm: ${names(versions)}. The issue says what to do.`)
    else
      parts.push(
        `Not on npm: ${names(versions)}. For ${names(trust)} npm does not trust the GitHub job yet. The issue says what to do for each.`
      )
  }
  if (stuck.some((s) => s.why === 'run'))
    parts.push('A publish run failed before it reached a package. The issue links the run.')
  return parts.join(' ')
}

// The stuck list, from this run's results, what the issue had, and main.
//   results   what ci-publish.sh noted: { state, folder, name, version }
//   outcome   the publish job's own result: success, failure, cancelled, …
//   before    the list the issue carried
//   packages  every public package on main: { folder, name, version }
//   onNpm     (name, version) → true, false, or null when npm did not answer
//   busy      another publish run is queued or running
export async function stuckNow({ results, outcome, before, packages, onNpm, busy, runUrl }) {
  const current = new Map(packages.map((p) => [p.name, p]))
  const found = new Map()
  for (const s of before) found.set(idOf(s), s)
  for (const r of results) {
    if (!WHY[r.state]) continue
    if (!current.has(r.name)) continue
    const s = { folder: r.folder, name: r.name, version: r.version, why: WHY[r.state], run: runUrl }
    found.set(idOf(s), s)
  }
  // A run that failed and named no package: the run itself is what is wrong,
  // until one goes through.
  const named = results.some((r) => WHY[r.state] && current.has(r.name))
  if (outcome === 'success') found.delete('the publish run')
  else if (outcome === 'failure' && !named) found.set('the publish run', { why: 'run', run: runUrl })

  const stuck = []
  for (const s of found.values()) {
    if (s.why === 'run') {
      stuck.push(s)
      continue
    }
    // Main has moved past it: the version will never be published, and the
    // newer one is somebody else's line.
    if (current.get(s.name)?.version !== s.version) continue
    if ((await onNpm(s.name, s.version)) === true) continue
    stuck.push(s)
  }
  // What nobody reported: on main, not on npm, and no run that could still
  // publish it. Only when npm answered no; "did not answer" is not "missing".
  if (!busy) {
    const known = new Set(stuck.map(idOf))
    for (const p of packages) {
      if (known.has(`${p.name}@${p.version}`)) continue
      if ((await onNpm(p.name, p.version)) === false)
        stuck.push({ folder: p.folder, name: p.name, version: p.version, why: 'unpublished' })
    }
  }
  return stuck.sort((a, b) => idOf(a).localeCompare(idOf(b)))
}

export async function report({
  alert,
  results,
  outcome,
  packages,
  repo,
  runId,
  env = process.env,
  fetch = globalThis.fetch,
  now = new Date(),
  log = console.log,
  // How long a version npm took may stay unseen before it is called stuck:
  // this many looks, this far apart. Ten minutes more than the publish run
  // already waited.
  patience = 20,
  pause = () => new Promise((resolve) => setTimeout(resolve, 30_000)),
}) {
  const runUrl = `https://github.com/${repo}/actions/runs/${runId}`
  const token = env.GH_TOKEN ?? env.GITHUB_TOKEN
  const github = async (path) => {
    const res = await fetch(`https://api.github.com/repos/${repo}${path}`, {
      headers: { accept: 'application/vnd.github+json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    })
    return res.ok ? res.json() : null
  }
  const answers = new Map()
  const onNpm = async (name, version) => {
    const key = `${name}@${version}`
    if (!answers.has(key)) {
      let status = 0
      try {
        status = (await fetch(`${REGISTRY}/${name.replace('/', '%2f')}/${version}`)).status
      } catch {
        // No answer is not an answer.
      }
      answers.set(key, status === 200 ? true : status === 404 ? false : null)
    }
    return answers.get(key)
  }
  const runs = (await github(`/actions/workflows/${WORKFLOW}/runs?per_page=30`))?.workflow_runs
  // Not knowing is treated as busy: better to add nothing than to page for a
  // package another run is publishing this minute.
  const busy = runs
    ? runs.some((r) => String(r.id) !== String(runId) && r.status !== 'completed')
    : true
  // npm took a version and did not show it within the run's ten minutes:
  // that is npm being slow far more often than a version being lost, and a
  // message for it would be a false alarm (chatkit 0.71.0 was there minutes
  // after its run went red). Looked for again, for a while, before deciding.
  for (const r of results.filter((r) => r.state === 'sent')) {
    for (let look = 0; look < patience; look++) {
      answers.delete(`${r.name}@${r.version}`)
      if ((await onNpm(r.name, r.version)) === true) break
      if (look < patience - 1) await pause()
    }
  }
  const issue = await alert.findAlert({ repo, title: TITLE, author: AUTHOR, env, fetch })
  const before = alert.recordedState(issue?.body)?.stuck ?? []
  const stuck = await stuckNow({ results, outcome, before, packages, onNpm, busy, runUrl })

  const did = await alert.alertOwner({
    repo,
    title: TITLE,
    author: AUTHOR,
    ids: stuck.map(idOf),
    text: issueText(stuck, repo, now),
    message: messageText(stuck),
    button: 'See what to do',
    cleared: `All of them are on npm. Checked ${now.toISOString()}; the last publish run is [here](${runUrl}).`,
    state: { stuck },
    env,
    fetch,
    now,
  })
  log(`stuck: ${stuck.map(idOf).join(', ') || 'nothing'}`)
  log(`issue: ${did.issue}${did.url ? ` (${did.url})` : ''}; message: ${did.message ? (did.told ? 'sent' : 'NOT sent') : 'none due'}`)
  if (!did.told) log(did.why)
  return { stuck, ...did }
}

// Every public package of the working tree.
export function packagesOnDisk(root = 'packages') {
  const out = []
  for (const folder of readdirSync(root).sort()) {
    let p
    try {
      p = JSON.parse(readFileSync(`${root}/${folder}/package.json`, 'utf8'))
    } catch {
      continue
    }
    if (p.private !== true) out.push({ folder, name: p.name, version: p.version })
  }
  return out
}

// "state<TAB>folder<TAB>name<TAB>version" lines, as ci-publish.sh notes them.
export function parseResults(text) {
  return (text ?? '')
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('\t'))
    .map(([state, folder, name, version]) => ({ state, folder, name, version }))
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const alert = await import(pathToFileURL(process.env.OWNER_ALERT).href)
  const did = await report({
    alert,
    results: parseResults(process.env.PUBLISH_RESULT_LINES),
    outcome: process.env.PUBLISH_OUTCOME,
    packages: packagesOnDisk(),
    repo: process.env.GITHUB_REPOSITORY,
    runId: process.env.GITHUB_RUN_ID,
  })
  // A message that was due and did not go fails the job: a job whose work is
  // to tell, and that told nobody, is not green.
  if (!did.told) process.exit(1)
}
