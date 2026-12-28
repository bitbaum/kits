// scripts/publish-report.mjs against stand-ins for GitHub, npm's registry and
// Telegram. No test sends a message. The fleet's owner-alert.mjs is the real
// one, handed over as OWNER_ALERT (scripts/fetch-owner-alert.sh fetches it).
//
//   OWNER_ALERT=/path/to/owner-alert.mjs node --test scripts/publish-report.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { TITLE, messageText, parseResults, report } from './publish-report.mjs'

const alert = await import(pathToFileURL(process.env.OWNER_ALERT).href)

const REPO = 'bitbaum/kits'
const PACKAGES = [
  { folder: 'alpha', name: '@test/alpha', version: '1.1.0' },
  { folder: 'beta', name: '@test/beta', version: '2.0.0' },
  { folder: 'gamma', name: '@test/gamma', version: '0.3.0' },
]
const NOON = new Date('2026-12-28T11:00:00Z') // 12:00 in Zurich

// `npm`: the versions it has. `runs`: other publish runs. `telegram`: 200,
// another status, or absent secrets through `keys`.
function world({ npm = ['@test/alpha@1.1.0', '@test/beta@2.0.0', '@test/gamma@0.3.0'], runs = [], telegram = 200 } = {}) {
  const w = { npm: new Set(npm), runs, telegram, issues: [], sent: [], order: [], said: [] }
  let next = 1
  w.fetch = async (url, init = {}) => {
    const method = init.method ?? 'GET'
    const body = init.body ? JSON.parse(init.body) : undefined
    if (url.startsWith('https://api.telegram.org/')) {
      w.order.push('telegram')
      if (w.telegram === 200) w.sent.push(body)
      return { ok: w.telegram === 200, status: w.telegram, json: async () => ({}) }
    }
    if (url.startsWith('https://registry.npmjs.org/')) {
      const [name, version] = url.replace('https://registry.npmjs.org/', '').replace('%2f', '/').split(/\/(?=[^/]*$)/)
      const has = w.npm.has(`${name}@${version}`)
      return { ok: has, status: w.npm.has('down') ? 503 : has ? 200 : 404, json: async () => ({}) }
    }
    const path = url.replace(`https://api.github.com/repos/${REPO}`, '')
    if (path.startsWith('/actions/workflows/publish.yml/runs'))
      return { ok: true, status: 200, json: async () => ({ workflow_runs: [{ id: 7, status: 'in_progress' }, ...w.runs] }) }
    if (method === 'GET' && path.startsWith('/issues?'))
      return { ok: true, status: 200, json: async () => w.issues.filter((i) => i.state === 'open') }
    if (method === 'POST' && path === '/issues') {
      const made = { number: next++, state: 'open', title: body.title, body: body.body, labels: [], user: { login: 'github-actions[bot]' } }
      made.html_url = `https://github.com/${REPO}/issues/${made.number}`
      w.issues.push(made)
      w.order.push('issue opened')
      return { ok: true, status: 201, json: async () => made }
    }
    const patch = /^\/issues\/(\d+)$/.exec(path)
    if (method === 'PATCH' && patch) {
      const issue = w.issues.find((i) => i.number === Number(patch[1]))
      Object.assign(issue, body)
      w.order.push(body.state === 'closed' ? 'issue closed' : 'issue written')
      return { ok: true, status: 200, json: async () => issue }
    }
    return { ok: false, status: 500, json: async () => ({}) }
  }
  return w
}
const KEYS = { GH_TOKEN: 'gh', TG_TOKEN: 'secret-token', TG_CHAT: '42' }
// One publish run, as the `tell` job sees it: what the script noted, and how the job ended.
const run = (w, lines, more = {}) =>
  report({
    alert,
    results: parseResults(lines.join('\n')),
    outcome: lines.some((l) => /^(trust|failed)\t/.test(l)) ? 'failure' : 'success',
    packages: PACKAGES,
    repo: REPO,
    runId: 7,
    env: KEYS,
    fetch: w.fetch,
    now: NOON,
    log: (line) => w.said.push(line),
    pause: async () => w.pause?.(),
    ...more,
  })
const NO_TRUST = 'trust\talpha\t@test/alpha\t1.1.0'
const without = (...gone) => ['@test/alpha@1.1.0', '@test/beta@2.0.0', '@test/gamma@0.3.0'].filter((v) => !gone.some((g) => v.startsWith(g)))

test('a package npm does not trust the job for: an issue with the line to run, and one message', async () => {
  const w = world({ npm: without('@test/alpha') })
  const did = await run(w, [NO_TRUST])
  assert.equal(w.issues.length, 1)
  assert.equal(w.issues[0].title, TITLE)
  assert.match(
    w.issues[0].body,
    /^- \*\*@test\/alpha 1\.1\.0\*\*: npm does not trust the GitHub job for it yet\. On the laptop, in kits: `scripts\/trust-github\.sh alpha`, then `gh workflow run publish\.yml -R bitbaum\/kits -f packages=alpha`\.$/m
  )
  assert.equal(w.sent.length, 1)
  assert.equal(
    w.sent[0].text,
    'Not on npm: @test/alpha 1.1.0. npm does not trust the GitHub job for it yet. The issue has the one line to run.'
  )
  // One button, and it opens the issue.
  assert.deepEqual(w.sent[0].reply_markup.inline_keyboard, [
    [{ text: 'See what to do', url: 'https://github.com/bitbaum/kits/issues/1' }],
  ])
  assert.equal(did.told, true)
})

test('the list is recorded as told only after the message was delivered', async () => {
  const w = world({ npm: without('@test/alpha') })
  await run(w, [NO_TRUST])
  assert.deepEqual(w.order, ['issue opened', 'telegram', 'issue written'])
  assert.deepEqual(alert.recordedSet(w.issues[0].body), ['@test/alpha@1.1.0'])
})

test('the same package stuck at the next run: the issue is kept, and no second message', async () => {
  const w = world({ npm: without('@test/alpha') })
  await run(w, [NO_TRUST])
  await run(w, [NO_TRUST])
  // A run for another package that goes through does not change the list either.
  await run(w, ['published\tbeta\t@test/beta\t2.0.0'])
  assert.equal(w.sent.length, 1)
  assert.equal(w.issues.length, 1)
  assert.equal(w.issues[0].state, 'open')
  assert.match(w.issues[0].body, /@test\/alpha 1\.1\.0/)
})

test('a second package stuck is news, and the message names both', async () => {
  const w = world({ npm: without('@test/alpha') })
  await run(w, [NO_TRUST])
  // beta is raised, and its publish fails for another reason.
  const raised = PACKAGES.map((p) => (p.folder === 'beta' ? { ...p, version: '2.1.0' } : p))
  await run(w, ['failed\tbeta\t@test/beta\t2.1.0'], { packages: raised })
  assert.equal(w.sent.length, 2)
  assert.equal(
    w.sent[1].text,
    'Not on npm: @test/alpha 1.1.0, @test/beta 2.1.0. For @test/alpha 1.1.0 npm does not trust the GitHub job yet. The issue says what to do for each.'
  )
  assert.match(w.issues[0].body, /^- \*\*@test\/beta 2\.1\.0\*\*: the publish failed\. See \[the run\]\(https:\/\/github\.com\/bitbaum\/kits\/actions\/runs\/7\)\.$/m)
  assert.equal(w.issues.length, 1, 'one issue for both')
})

test('a message that did not go is not recorded, the job fails, and the next run sends it', async () => {
  const w = world({ npm: without('@test/alpha'), telegram: 502 })
  const did = await run(w, [NO_TRUST])
  assert.deepEqual([did.told, did.why], [false, 'nobody was told: Telegram answered 502'])
  assert.ok(w.said.includes('nobody was told: Telegram answered 502'))
  assert.deepEqual(alert.recordedSet(w.issues[0].body), [])
  w.telegram = 200
  const again = await run(w, [NO_TRUST])
  assert.equal(again.told, true)
  assert.equal(w.sent.length, 1)
  assert.deepEqual(alert.recordedSet(w.issues[0].body), ['@test/alpha@1.1.0'])
})

test('without the Telegram secrets the issue is still written, and the job says nobody was told', async () => {
  const w = world({ npm: without('@test/alpha') })
  const did = await run(w, [NO_TRUST], { env: { GH_TOKEN: 'gh' } })
  assert.equal(w.issues.length, 1)
  assert.match(w.issues[0].body, /scripts\/trust-github\.sh alpha/)
  assert.equal(did.told, false)
  assert.ok(w.said.includes('nobody was told: the Telegram secrets are missing'))
  assert.equal(w.sent.length, 0)
})

test('a later run that publishes it closes the issue, without a message', async () => {
  const w = world({ npm: without('@test/alpha') })
  await run(w, [NO_TRUST])
  w.npm.add('@test/alpha@1.1.0')
  const did = await run(w, ['published\talpha\t@test/alpha\t1.1.0'])
  assert.equal(w.issues[0].state, 'closed')
  assert.match(w.issues[0].body, /^All of them are on npm\./)
  assert.equal(w.sent.length, 1)
  assert.deepEqual(did.stuck, [])
})

test('published by the other CI meanwhile: any later run finds it there and closes the issue', async () => {
  const w = world({ npm: without('@test/alpha') })
  await run(w, [NO_TRUST])
  w.npm.add('@test/alpha@1.1.0')
  await run(w, ['already\tbeta\t@test/beta\t2.0.0'])
  assert.equal(w.issues[0].state, 'closed')
})

test('a version main has moved past is not stuck any more', async () => {
  const w = world({ npm: without('@test/alpha') })
  await run(w, [NO_TRUST])
  const moved = PACKAGES.map((p) => (p.folder === 'alpha' ? { ...p, version: '1.2.0' } : p))
  w.npm.add('@test/alpha@1.2.0')
  await run(w, ['published\talpha\t@test/alpha\t1.2.0'], { packages: moved })
  assert.equal(w.issues[0].state, 'closed')
})

test('at night the message arrives without a sound', async () => {
  const w = world({ npm: without('@test/alpha') })
  await run(w, [NO_TRUST], { now: new Date('2026-12-28T23:30:00Z') })
  assert.equal(w.sent[0].disable_notification, true)
  const day = world({ npm: without('@test/alpha') })
  await run(day, [NO_TRUST])
  assert.equal(day.sent[0].disable_notification, false)
})

test('a version on main that no run reported and no run is publishing is found', async () => {
  // gamma's run was dropped: nothing noted it, and it is not on npm.
  const w = world({ npm: without('@test/gamma') })
  await run(w, ['published\tbeta\t@test/beta\t2.0.0'])
  assert.match(w.issues[0].body, /^- \*\*@test\/gamma 0\.3\.0\*\*: no publish run is under way for it\. .* start one: `gh workflow run publish\.yml -R bitbaum\/kits -f packages=gamma`\.$/m)
  assert.equal(w.sent[0].text, 'Not on npm: @test/gamma 0.3.0. The issue says what to do.')
})

test('but not while another publish run is under way, or when npm does not answer', async () => {
  const busy = world({ npm: without('@test/gamma'), runs: [{ id: 8, status: 'queued' }] })
  await run(busy, ['published\tbeta\t@test/beta\t2.0.0'])
  assert.equal(busy.issues.length, 0, 'the other run will speak for its own packages')
  const silent = world({ npm: ['down'] })
  await run(silent, ['published\tbeta\t@test/beta\t2.0.0'])
  assert.equal(silent.issues.length, 0, 'no answer is not "missing"')
  assert.equal(silent.sent.length, 0)
})

test('a run that failed before it reached a package is told once, and cleared by a run that goes through', async () => {
  const w = world()
  await run(w, [], { outcome: 'failure' })
  assert.equal(w.sent[0].text, 'A publish run failed before it reached a package. The issue links the run.')
  assert.match(w.issues[0].body, /^- \*\*A publish run failed before it reached a package\.\*\* See \[the run\]\(/m)
  await run(w, [], { outcome: 'failure' })
  assert.equal(w.sent.length, 1)
  await run(w, ['already\tbeta\t@test/beta\t2.0.0'])
  assert.equal(w.issues[0].state, 'closed')
})

test('npm took a version and shows it a little later: nobody is told, and no issue is opened', async () => {
  const w = world({ npm: without('@test/alpha') })
  let waited = 0
  // It appears while the job waits for it, at the third look.
  w.pause = () => {
    if (++waited === 2) w.npm.add('@test/alpha@1.1.0')
  }
  const did = await run(w, ['sent\talpha\t@test/alpha\t1.1.0'], { outcome: 'failure' })
  assert.equal(waited, 2)
  assert.deepEqual([did.stuck.length, w.issues.length, w.sent.length], [0, 0, 0])
})

test('npm took a version and never shows it: after the wait it is stuck, and said so', async () => {
  const w = world({ npm: without('@test/alpha') })
  let waited = 0
  w.pause = () => void waited++
  await run(w, ['sent\talpha\t@test/alpha\t1.1.0'], { outcome: 'failure' })
  assert.equal(waited, 19, 'twenty looks, nineteen waits between them')
  assert.match(w.issues[0].body, /^- \*\*@test\/alpha 1\.1\.0\*\*: npm took it and does not show it\. See \[the run\]/m)
  assert.equal(w.sent[0].text, 'Not on npm: @test/alpha 1.1.0. The issue says what to do.')
})

test('nothing stuck and no issue: nothing is written and nobody is told', async () => {
  const w = world()
  const did = await run(w, ['published\tbeta\t@test/beta\t2.0.0'])
  assert.deepEqual([did.issue, did.message, w.issues.length, w.sent.length], ['none', false, 0, 0])
})

test('the issue and the message quote no output and no name of a person', async () => {
  const w = world({ npm: without('@test/alpha', '@test/beta') })
  await run(w, [NO_TRUST, 'failed\tbeta\t@test/beta\t2.0.0'])
  const visible = w.issues[0].body.replace(/<!--[\s\S]*?-->/g, '')
  assert.ok(!/npm error|ENEEDAUTH|secret-token/.test(visible + w.sent[0].text))
  assert.equal(messageText([]), '')
})
