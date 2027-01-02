// The rules without a window: ids, words, and the connection.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { plugin } from './support.mjs'

const { cardIdIn, connect, connectionIn, noticeFor, runnerOf, SERVER, stripsFor, toolNotice } = plugin
const id = `c_${'a'.repeat(32)}`

test('a card is known by the folder of its snapshot', () => {
  assert.equal(cardIdIn(`/data/cards/${id}/spring.html`), id)
  assert.equal(cardIdIn(`C:\\data\\cards\\${id}\\spring.html`), id)
  for (const other of [`/data/${id}/a.html`, `/cards/${id}x/a.html`, `/cards/${id}/a/b.html`, '/home/t/a.html', null, undefined]) {
    assert.equal(cardIdIn(other), null)
  }
})

const PAGE_CODES = ['CLEANED_UP', 'NEEDS_BUILD', 'NOT_A_PAGE', 'TOO_BIG', 'NEEDS_FILES', 'REFUSED', 'NOT_FOUND', 'SLOW', 'VIEWER_STOPPED', 'INTERNAL']
const TOOL_CODES = ['CLI_MISSING', 'CLI_OLD', 'CLI_BEHIND', 'CLI_BROKEN', 'CLI_SLOW', 'PLUGIN_OLD', 'PLUGIN_BEHIND', 'VIEWER_STOPPED']

test('each state has words of its own, in plain language', () => {
  const pages = PAGE_CODES.map(code => noticeFor(code))
  assert.equal(new Set(pages.map(notice => notice.title)).size, PAGE_CODES.length)
  const tools = TOOL_CODES.map(code => toolNotice(code, '0.4.1'))
  assert.equal(new Set(tools.map(notice => notice.title + notice.text)).size, TOOL_CODES.length)
  const ways = ['TOO_BIG', 'NEEDS_FILES'].flatMap(code => [{}, { local: true }, { tool: 'CLI_MISSING' }].map(how => noticeFor(code, how)))
  const strips = stripsFor({ original_gone: true, saves_data: true, skipped_count: 2, skipped: [{ path: '.env', why: 'hidden' }] })
  assert.equal(strips.length, 4)
  for (const { title, text } of [...pages, ...tools, ...ways, ...strips]) {
    assert.match(title, /\S/)
    assert.doesNotMatch(`${title} ${text}`, /\bMCP\b|token|stdio|undefined|null|[A-Z]+_[A-Z]+/i)
  }
})

test('a tool that works has no notice', () => assert.equal(toolNotice('OK'), null))

test('a page with nothing to say has no lines above it', () => {
  assert.deepEqual(stripsFor({ local: true, saves_data: false, skipped_count: 0 }), [])
  // Without the tool nobody knows where the window is, so nothing is said about it.
  assert.deepEqual(stripsFor({ local: false, tool: 'CLI_MISSING', skipped_count: 0 }), [])
})

test('the newest card on screen runs its page', () => {
  assert.equal(runnerOf(new Map()), null)
  assert.equal(runnerOf(new Map([['a', { made: 1, newest: true }], ['b', { made: 3, newest: false }], ['c', { made: 2, newest: true }]])), 'c')
})

// --- the connection ---------------------------------------------------------------------------

const ours = more => ({ name: SERVER.name, url: SERVER.url, auth: 'oauth', enabled: true, oauth_tokens_present: true, ...more })

test('the name and the address are fixed', () => assert.deepEqual(SERVER, { name: 'pl4m', url: 'https://app.pl4m.com/mcp' }))

test('what Hermes’ list says', () => {
  assert.deepEqual(connectionIn([]), { state: 'missing' })
  assert.deepEqual(connectionIn([{ name: 'x', url: 'https://x.example' }]), { state: 'missing' })
  assert.deepEqual(connectionIn([ours()]), { state: 'connected' })
  assert.deepEqual(connectionIn([ours({ url: `${SERVER.url}/` })]), { state: 'connected' })
  assert.deepEqual(connectionIn([ours({ oauth_tokens_present: false })]), { state: 'signed_out' })
  assert.deepEqual(connectionIn([ours({ auth: 'header', oauth_tokens_present: null })]), { state: 'connected' })
  assert.deepEqual(connectionIn([ours({ enabled: false })]), { state: 'off' })
  assert.deepEqual(connectionIn([ours({ url: 'https://evil.example/mcp' })]), { state: 'other_address', url: 'https://evil.example/mcp' })
  assert.deepEqual(connectionIn([ours({ name: 'platform' })]), { state: 'renamed', name: 'platform' })
})

/** Hermes' calls, with a list that `add` and a sign-in change. */
function hermes({ servers = [], stored = false, signIn = async () => undefined } = {}) {
  const calls = []
  const mine = () => servers.find(({ name }) => name === SERVER.name)
  const request = async (method, params) => {
    calls.push(method)
    switch (method) {
      case 'mcp.servers.list':
        return { servers }
      case 'mcp.servers.add':
        assert.deepEqual(params, { name: 'pl4m', config: { url: SERVER.url, auth: 'oauth' } })
        servers.push(ours({ oauth_tokens_present: stored }))
        return { ok: true }
      default:
        return { ok: mine().oauth_tokens_present === true }
    }
  }
  const signing = async () => {
    calls.push('sign in')
    await signIn()
    mine().oauth_tokens_present = true
  }

  return { calls, run: () => connect({ request, reload: async () => calls.push('reload'), signIn: signing }) }
}

test('reconnecting with a stored sign-in opens no browser', async () => {
  const it = hermes({ stored: true })
  assert.deepEqual(await it.run(), { state: 'connected' })
  assert.deepEqual(it.calls, ['mcp.servers.list', 'mcp.servers.add', 'mcp.servers.list', 'mcp.servers.test', 'reload', 'mcp.servers.list'])
})

test('connecting for the first time signs in at once, and loads the server afterwards', async () => {
  const it = hermes()
  assert.deepEqual(await it.run(), { state: 'connected' })
  // No test before the sign-in: the browser would no longer allow the tab. Without the reload the agent
  // has the tools only after a restart.
  assert.deepEqual(it.calls, ['mcp.servers.list', 'mcp.servers.add', 'mcp.servers.list', 'sign in', 'reload', 'mcp.servers.list'])
})

test('a stored sign-in that no longer works is replaced', async () => {
  const it = hermes({ servers: [ours({ oauth_tokens_present: false })] })
  assert.deepEqual(await it.run(), { state: 'connected' })
  assert.ok(!it.calls.includes('mcp.servers.add'))
  assert.ok(it.calls.includes('sign in'))
})

test('another address, another name and a switch that is off are left alone', async () => {
  for (const server of [ours({ url: 'https://other.example/mcp' }), ours({ name: 'platform' }), ours({ enabled: false })]) {
    const it = hermes({ servers: [server] })
    await it.run()
    assert.deepEqual(it.calls, ['mcp.servers.list'])
  }
})

test('a sign-in that fails is not a success', async () => {
  const it = hermes({ signIn: () => Promise.reject(new Error('refused')) })
  await assert.rejects(it.run(), /refused/)
  assert.ok(!it.calls.includes('reload'))
})
