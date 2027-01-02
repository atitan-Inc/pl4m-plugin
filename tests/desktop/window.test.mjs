// The card, the panel and the notices as they are drawn, with the other half as plain functions.
// Elements are compared with ===: a failing `assert.equal` would print the whole window, and take minutes.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CARD, click, draw, frames, gateway, host, load, OLDER, page, PAGE, plugin, see, settle } from './support.mjs'

const { Card, Connect, createApp, HERE_MS, Panel } = plugin
const ASK = 'POST /windows/:id/probe'
const SETTLE = 'POST /windows/:id/probe/:id'
const PROBE_FRAME = 'http://probe.localhost:1/_pl4m/frame'
const FRAME = 'http://page.localhost:1/_pl4m/frame'
const OPEN = 'POST /cards/:id/open'
const HERE = 'POST /pages/:id/here'
const RELEASE = 'POST /pages/:id/release'

async function card(t, ctx, { app = createApp(ctx), cardId = CARD, seen = true } = {}) {
  const drawn = await draw(t, Card, { app, cardId, fallback: 'Hermes’ own card' })
  if (seen) await see(drawn.box)
  return { ...drawn, app, ctx }
}

async function panel(t, ctx, cardId = CARD) {
  const app = createApp(ctx)
  app.shown.set(cardId)
  return { ...(await draw(t, Panel, { app })), app, ctx }
}

// --- the card ---------------------------------------------------------------------------------

test('a card shows the page, and only Open', async t => {
  const { box } = await card(t, gateway())
  assert.deepEqual(frames(box), [FRAME])
  assert.match(box.textContent, /Spring sale.*On this computer/)
  assert.deepEqual([...box.querySelectorAll('button')].map(button => button.textContent), ['Open'])
  assert.doesNotMatch(box.textContent, /Publish|Share/)
})

test('the picture takes no clicks and no keyboard', async t => {
  const { box } = await card(t, gateway())
  const around = box.querySelector('iframe').closest('[inert]')
  assert.ok(around)
  assert.equal(around.getAttribute('aria-hidden'), 'true')
  assert.equal(around.querySelector('button'), null)
})

test('a title is text, whatever it looks like', async t => {
  const title = '<img src=x onerror=alert(1)>'
  const { box } = await card(t, gateway({ 'GET /cards/:id': () => ({ state: 'card', title, made: 1, newest: true }) }))
  assert.ok(box.textContent.includes(title))
  assert.equal(box.querySelector('img'), null)
})

test('of two cards on screen only the newest runs, and the next one when it leaves', async t => {
  const ctx = gateway({ 'GET /cards/:id': path => ({ state: 'card', title: 'x', made: path.includes(CARD) ? 2 : 1, newest: true }) })
  const app = createApp(ctx)
  const older = await card(t, ctx, { app, cardId: OLDER })
  const newest = await card(t, ctx, { app })
  assert.deepEqual([frames(older.box), frames(newest.box)], [[], [FRAME]])
  await see(newest.box, false)
  assert.deepEqual([frames(older.box), frames(newest.box)], [[FRAME], []])
})

test('a card off screen opens nothing', async t => {
  const { ctx } = await card(t, gateway(), { seen: false })
  assert.equal(ctx.count(OPEN), 0)
})

test('an older card of the same page says so, and looks again when a card is made', async t => {
  let newest = true
  const { box, app } = await card(t, gateway({ 'GET /cards/:id': () => ({ state: 'card', title: 'x', made: 1, newest }) }))
  assert.doesNotMatch(box.textContent, /newer card/)
  newest = false
  await settle(() => app.made.set(1))
  assert.match(box.textContent, /There is a newer card for this page/)
  assert.deepEqual(frames(box), [])
  assert.ok([...box.querySelectorAll('button')].some(button => button.textContent === 'Open'))
})

test('a card that was cleaned up, and a plugin whose other half is gone', async t => {
  const gone = await card(t, gateway({ 'GET /cards/:id': () => ({ state: 'gone' }) }), { seen: false })
  assert.match(gone.box.textContent, /cleaned up/)
  const broken = await card(t, gateway({ 'GET /cards/:id': () => Promise.reject(new Error('503')) }), { seen: false })
  assert.equal(broken.box.textContent, 'Hermes’ own card')
})

test('a new card of another page leaves the running picture alone', async t => {
  const { box, app, ctx } = await card(t, gateway())
  const frame = box.querySelector('iframe')
  await settle(() => app.made.set(1))
  assert.equal(ctx.count('GET /cards/:id'), 2)
  assert.ok(box.querySelector('iframe') === frame)
  assert.deepEqual([ctx.count(OPEN), ctx.count(RELEASE)], [1, 0])
})

// --- is the window on this computer? --------------------------------------------------------------

/** A gateway that asks until this window has loaded the address of the check. */
function asking(routes = {}) {
  let known = false
  const ctx = gateway({
    [SETTLE]: () => ((known = true), { local: true }),
    [OPEN]: (_, { elsewhere }) => (known ? page() : elsewhere ? page({ local: false, url: 'data:text/html,x' }) : { state: 'probe' }),
    ...routes
  })
  ctx.forget = () => (known = false)
  return ctx
}

test('until the check is answered neither way shows, and nothing is said about where the page is', async t => {
  let answer
  const ctx = asking({ [SETTLE]: () => new Promise(resolve => (answer = resolve)) })
  const { box } = await card(t, ctx)
  assert.deepEqual(frames(box), [PROBE_FRAME])
  assert.doesNotMatch(box.textContent, /computer/)
  await load(box)
  await settle(() => answer({ local: false }))
  assert.deepEqual(frames(box), ['data:text/html,x'])
  assert.match(box.textContent, /On Hermes’ computer/)
})

test('two cards ask once, and a forgotten answer is asked for again', async () => {
  const ctx = asking()
  const app = createApp(ctx)
  await settle(() => Promise.all([app.open(CARD, 'h_1'), app.open(OLDER, 'h_2')]))
  assert.equal(ctx.count(ASK), 1)
  ctx.forget()
  await settle(async () => assert.equal((await app.open(CARD, 'h_1')).state, 'page'))
  assert.equal(ctx.count(ASK), 2)
})

test('a frame that never loaded is no “no”: a card waits, and asks again when somebody looks', async t => {
  let local = false
  const ctx = asking({ [SETTLE]: () => ({ local }) })
  const { box, app } = await card(t, ctx)
  assert.equal(app.local.get(), null)
  assert.deepEqual(frames(box), [])
  const before = ctx.count(ASK)
  await settle(() => window.dispatchEvent(new Event('focus')))
  assert.ok(ctx.count(ASK) > before)
  local = true
  await settle(() => window.dispatchEvent(new Event('focus')))
  assert.equal(app.local.get(), true)
})

test('no answer from the viewer is no “no” either', async t => {
  const ctx = asking({ [SETTLE]: () => ({ local: null }) })
  const { box, app } = await card(t, ctx)
  await load(box)
  assert.equal(app.local.get(), null)
})

test('the panel shows a copy when the check has no answer, and remembers nothing', async t => {
  const { box, app } = await panel(t, asking({ [SETTLE]: () => ({ local: null }) }))
  assert.deepEqual(frames(box), ['data:text/html,x'])
  assert.equal(app.local.get(), null)
})

// --- the panel ----------------------------------------------------------------------------------------

test('the label and the buttons are outside the frame', async t => {
  const { box, ctx } = await panel(t, gateway())
  assert.match(box.textContent, /Page preview/)
  await click(box, 'Open in browser')
  assert.deepEqual(ctx.opened, ['http://page.localhost:1/'])
  assert.doesNotMatch(box.textContent, /Publish|Share|[Nn]ot published/)
})

test('a browser that doesn’t open is said', async t => {
  const said = []
  host.notify = message => said.push(message.message)
  const { box } = await panel(t, gateway({ 'POST /pages/:id/browser': () => Promise.reject(new Error('502')) }))
  await click(box, 'Open in browser')
  assert.deepEqual(said, ['The page could not be opened in the browser.'])
})

test('on another computer “Open in browser” is off', async t => {
  const { box } = await panel(t, gateway({ [OPEN]: () => page({ local: false, url: 'data:text/html,x' }) }))
  assert.equal([...box.querySelectorAll('button')].find(button => button.textContent === 'Open in browser').disabled, true)
  assert.match(box.textContent, /on another computer/)
})

test('a change loads the frame again, and only for its own page', async t => {
  const { box, app, ctx } = await panel(t, gateway())
  const before = box.querySelector('iframe')
  await settle(() => app.changed.forEach(listener => listener('p_other')))
  assert.ok(box.querySelector('iframe') === before)
  await settle(() => app.changed.forEach(listener => listener(PAGE)))
  assert.ok(box.querySelector('iframe') !== before)
  assert.equal(ctx.count(OPEN), 2)
  // The same page under the same holder: it must not be let go.
  assert.equal(ctx.count(RELEASE), 0)
})

test('it says every minute that it is there, and closing lets go at once', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const { ctx, gone } = await panel(t, gateway())
  for (let minute = 0; minute < 3; minute++) await settle(() => t.mock.timers.tick(HERE_MS))
  assert.equal(ctx.count(HERE), 3)
  const holders = ctx.calls.filter(call => [OPEN, HERE].includes(call.route)).map(call => call.body.holder)
  assert.equal(new Set(holders).size, 1)
  await gone()
  assert.deepEqual(ctx.calls.at(-1), { route: RELEASE, path: `/pages/${PAGE}/release`, body: { holder: holders[0] } })
  await settle(() => t.mock.timers.tick(HERE_MS * 3))
  assert.equal(ctx.count(HERE), 3)
})

test('a window that wakes up gets its page again', async t => {
  let open = true
  const { ctx } = await panel(t, gateway({ [HERE]: () => ({ open }) }))
  await settle(() => window.dispatchEvent(new Event('focus')))
  assert.equal(ctx.count(OPEN), 1)
  open = false
  await settle(() => window.dispatchEvent(new Event('focus')))
  assert.equal(ctx.count(OPEN), 2)
})

test('a page that opens after its panel was closed is let go', async t => {
  let answer
  const { ctx, gone } = await panel(t, gateway({ [OPEN]: () => new Promise(resolve => (answer = resolve)) }))
  await gone()
  await settle(() => answer(page()))
  assert.equal(ctx.count(RELEASE), 1)
})

test('two reasons at once open once more, and never let go of the page on show', async t => {
  let open = true
  const { ctx } = await panel(t, gateway({ [HERE]: () => ({ open }) }))
  open = false
  await settle(() => {
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new window.Event('visibilitychange'))
  })
  assert.deepEqual([ctx.count(OPEN), ctx.count(RELEASE)], [2, 0])
})

test('changes while it opens are one more time, in order', async t => {
  const waiting = []
  let number = 0
  const { box, app, ctx } = await panel(t, gateway({ [OPEN]: () => (number++ ? new Promise(resolve => waiting.push(resolve)) : page()) }))
  await settle(() => [1, 2, 3].forEach(() => app.changed.forEach(listener => listener(PAGE))))
  assert.equal(ctx.count(OPEN), 2)
  await settle(() => waiting.shift()(page({ title: 'two' })))
  assert.equal(ctx.count(OPEN), 3)
  await settle(() => waiting.shift()(page({ title: 'three' })))
  assert.match(box.textContent, /three/)
  assert.equal(ctx.count(OPEN), 3)
})

test('a build that empties the folder brings its page back', async t => {
  let there = true
  const { box, app, ctx } = await panel(t, gateway({ [OPEN]: () => (there ? page() : { state: 'notice', notice: 'NOT_A_PAGE', title: 'x', path: '~/x' }) }))
  there = false
  await settle(() => app.changed.forEach(listener => listener(PAGE)))
  assert.match(box.textContent, /not a page.*Try again/)
  assert.equal(ctx.count(RELEASE), 0)
  there = true
  await settle(() => app.changed.forEach(listener => listener(PAGE)))
  assert.deepEqual(frames(box), [FRAME])
})

test('messages from the page do nothing', async t => {
  const { ctx, box } = await panel(t, gateway())
  const before = [ctx.calls.length, box.innerHTML]
  for (const data of ['open', { type: 'page_changed', page: PAGE }, { type: 'plugin.pl4m.page_changed', payload: { page: PAGE } }, { do: 'close', page: PAGE }]) {
    await settle(() => window.dispatchEvent(new window.MessageEvent('message', { data, origin: 'null' })))
  }
  assert.deepEqual([ctx.calls.length, box.innerHTML], before)
})

test('notices stand in the page’s place, and “Try again” tries again', async t => {
  let notice = 'SLOW'
  const { box, ctx } = await panel(t, gateway({ [OPEN]: () => (notice ? { state: 'notice', notice, title: 'x', path: '~/x' } : page()) }))
  assert.match(box.textContent, /taking too long/)
  assert.deepEqual(frames(box), [])
  notice = null
  await click(box, 'Try again')
  assert.deepEqual(frames(box), [FRAME])
  assert.equal(ctx.count(OPEN), 2)
})

test('names of files are text', async t => {
  const skipped = [{ path: '<img src=x>.env', why: '<b>hidden</b>' }]
  const { box } = await panel(t, gateway({ [OPEN]: () => page({ skipped, skipped_count: 1, path: '~/<img src=y>' }) }))
  assert.match(box.textContent, /1 file was left out/)
  assert.ok(box.textContent.includes('<img src=x>.env: <b>hidden</b>'))
  assert.equal(box.querySelector('img'), null)
})

test('without the tool the page still shows, with the command to copy', async t => {
  let tool = 'CLI_MISSING'
  const ctx = gateway({
    [OPEN]: () => (tool ? page({ tool, page: undefined, local: false, url: 'data:text/html,x' }) : page()),
    'GET /status': () => ({ tool, install: 'npm install -g @pl4m/cli', looked: ['/usr/bin'] }),
    'POST /check-again': () => ((tool = null), { tool: 'OK', looked: [] })
  })
  const { box } = await panel(t, ctx)
  assert.deepEqual(frames(box), ['data:text/html,x'])
  assert.match(box.textContent, /Install the Platform command-line tool.*doesn’t install it for you.*\/usr\/bin/)
  assert.equal(box.querySelector('[data-copies]').dataset.copies, 'npm install -g @pl4m/cli')
  await click(box, 'Check again')
  assert.deepEqual(frames(box), [FRAME])
})

// --- a page without the command-line tool ------------------------------------------------------------

const focus = () => settle(() => window.dispatchEvent(new Event('focus')))

/** A panel whose page has no id. `say(...)` changes what the next open answers, or throws. */
async function toolless(t) {
  let answer = () => page({ tool: 'CLI_MISSING', page: undefined, local: false, url: 'data:text/html,one' })
  const ctx = gateway({ [OPEN]: () => answer(), 'GET /status': () => ({ tool: 'CLI_MISSING', looked: [] }), 'POST /check-again': () => ({ tool: 'CLI_MISSING', looked: [] }) })
  return { ...(await panel(t, ctx)), say: next => (answer = next) }
}

test('looking away and back leaves a page without the tool as it is', async t => {
  const { box, ctx } = await toolless(t)
  const frame = box.querySelector('iframe')
  await focus()
  await focus()
  assert.equal(ctx.count(OPEN), 3)
  assert.ok(box.querySelector('iframe') === frame)
})

test('a changed file without the tool shows on the next look', async t => {
  const { box, say } = await toolless(t)
  const frame = box.querySelector('iframe')
  say(() => page({ tool: 'CLI_MISSING', page: undefined, local: false, url: 'data:text/html,two' }))
  await focus()
  assert.deepEqual(frames(box), ['data:text/html,two'])
  assert.ok(box.querySelector('iframe') !== frame)
})

test('asking for the page again draws it anew, also when it is the same', async t => {
  const { box } = await toolless(t)
  const frame = box.querySelector('iframe')
  await click(box, 'Check again')
  assert.deepEqual(frames(box), ['data:text/html,one'])
  assert.ok(box.querySelector('iframe') !== frame)
})

test('a gateway that doesn’t answer for a moment takes no page away, and a real answer does', async t => {
  const { box, say } = await toolless(t)
  const frame = box.querySelector('iframe')
  say(() => Promise.reject(new Error('503')))
  await focus()
  assert.ok(box.querySelector('iframe') === frame)
  say(() => ({ state: 'notice', notice: 'CLEANED_UP', title: 'x', path: '~/x' }))
  await focus()
  assert.match(box.textContent, /cleaned up/)
  assert.deepEqual(frames(box), [])
})

test('with the tool too, a page that was closed stays on screen until the gateway answers', async t => {
  let back = true
  const { box, ctx } = await panel(t, gateway({ [HERE]: () => ({ open: false }), [OPEN]: () => (back ? page() : Promise.reject(new Error('503'))) }))
  const frame = box.querySelector('iframe')
  back = false
  await focus()
  assert.equal(ctx.count(OPEN), 2)
  assert.ok(box.querySelector('iframe') === frame)
  back = true
  await focus()
  assert.ok(box.querySelector('iframe') !== frame)
})

test('when somebody asks and nobody answers, that is said', async t => {
  const { box, say } = await toolless(t)
  say(() => Promise.reject(new Error('503')))
  await click(box, 'Check again')
  assert.match(box.textContent, /could not be shown/)
  assert.deepEqual(frames(box), [])
})

// --- Connect ------------------------------------------------------------------------------------------

test('Connect says what it found, and “Reconnect” when it was connected before', async t => {
  const ctx = gateway()
  const show = async servers => {
    host.request = async () => ({ servers })
    const drawn = await draw(t, Connect, { app: createApp(ctx) })
    const text = drawn.box.textContent
    await drawn.gone()
    return text
  }
  const url = 'https://app.pl4m.com/mcp'
  assert.match(await show([]), /isn’t connected.*Connect Platform/)
  assert.match(await show([{ name: 'pl4m', url: 'https://other.example' }]), /left it as it is/)
  assert.match(await show([{ name: 'mine', url, auth: 'oauth' }]), /called “mine”/)
  assert.match(await show([{ name: 'pl4m', url, auth: 'oauth', oauth_tokens_present: true }]), /is connected/)
  assert.match(await show([]), /Reconnect Platform/)
})

test('one sign-in, for the agent it began with, also when the button is drawn anew', async t => {
  const asked = []
  let finish
  let agent = 'planner'
  host.state.profile.get = () => agent
  host.request = async (method, params) => (asked.push([method, params.profile]), { servers: [], ok: false })
  host.completeMcpOAuth = options => (asked.push(['sign in', options.profile]), new Promise((_, reject) => (finish = reject)))
  t.after(() => (host.state.profile.get = () => 'default'))
  const app = createApp(gateway())
  const first = await draw(t, Connect, { app })
  await settle(() => {
    const button = first.box.querySelector('button')
    button.click()
    button.click()
  })
  assert.equal(asked.filter(([method]) => method === 'sign in').length, 1)
  await first.gone()
  agent = 'writer'
  const second = await draw(t, Connect, { app })
  assert.match(second.box.textContent, /Finish in your browser/)
  assert.equal(second.box.querySelector('button').disabled, true)
  await settle(() => finish(new Error('MCP OAuth token refused')))
  assert.match(second.box.textContent, /wasn’t connected.*try again/)
  assert.doesNotMatch(second.box.textContent, /MCP|OAuth|token/)
  assert.ok(asked.filter(([method]) => method !== 'mcp.servers.list').every(([, profile]) => profile === 'planner'))
})

// --- what Hermes loads ------------------------------------------------------------------------------------

/** `register` with a stand-in for Hermes, which keeps what it is given. */
function registered(routes) {
  const ctx = gateway(routes)
  const events = new Map()
  const contributions = []
  let dispose
  Object.assign(ctx, {
    register: one => contributions.push(one),
    registerSettingsPage: one => contributions.push(one),
    onEvent: (name, listener) => events.set(name, listener),
    onDispose: work => (dispose = work)
  })
  const panels = []
  host.openWorkspace = (id, options) => {
    panels.push({ id, ...options })
    return () => options.onClose()
  }
  plugin.default.register(ctx)
  const media = contributions.find(one => one.area === 'transcript.toolMedia')
  return { ctx, events, contributions, panels, media, dispose: () => dispose() }
}

const snapshot = `/data/cards/${CARD}/spring-sale.html`

test('the card belongs to our tool, and only to our snapshots', async t => {
  const { media, ctx } = registered()
  assert.deepEqual(media.data.tools, ['pl4m_show_page'])
  const Drawn = ({ path }) => media.data.render({ file: { path }, fallback: 'Hermes’ own card' })
  const other = await draw(t, Drawn, { path: '/home/t/spring-sale.html' })
  assert.equal(other.box.textContent, 'Hermes’ own card')
  const ours = await draw(t, Drawn, { path: snapshot })
  await see(ours.box)
  assert.deepEqual(frames(ours.box), [FRAME])
  assert.ok(ctx.calls.some(call => call.path === `/cards/${CARD}`))
})

test('Open shows the card in the side panel, and closing it lets the page go', async t => {
  const { media, panels, ctx, events, dispose } = registered()
  const Drawn = () => media.data.render({ file: { path: snapshot }, fallback: null })
  const drawn = await draw(t, Drawn, {})
  await click(drawn.box, 'Open')
  const [shown] = panels
  assert.deepEqual([shown.id, shown.title, shown.surface], ['pl4m', 'Platform', 'tool-panel'])
  const side = await draw(t, shown.render, {})
  assert.deepEqual(frames(side.box), [FRAME])
  const frame = side.box.querySelector('iframe')

  // Both of the other half's events arrive, each with an id only.
  await settle(() => events.get('plugin.pl4m.page_changed')({ payload: { page: PAGE } }))
  assert.ok(side.box.querySelector('iframe') !== frame)
  const before = ctx.count('GET /cards/:id')
  await settle(() => events.get('plugin.pl4m.card_made')({ payload: { card: OLDER } }))
  assert.equal(ctx.count('GET /cards/:id'), before + 1)

  const released = ctx.count(RELEASE)
  await settle(dispose)
  assert.equal(ctx.count(RELEASE), released + 1)
  assert.deepEqual(frames(side.box), [])
})

test('there is a settings page', async t => {
  host.request = async () => ({ servers: [] })
  const { contributions } = registered({ 'GET /status': () => ({ tool: 'OK', version: '0.6.0', file: '/opt/homebrew/bin/pl4m', where: 'usual', looked: [] }) })
  const { box } = await draw(t, contributions.find(one => one.id === 'settings').render, {})
  assert.match(box.textContent, /Connect Platform.*\/opt\/homebrew\/bin\/pl4m.*Version 0\.6\.0/)
})
