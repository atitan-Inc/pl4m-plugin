// A window to draw in, and the plugin with the stand-in for Hermes' kit.
import { registerHooks } from 'node:module'
import { JSDOM } from 'jsdom'

const sdk = new URL('sdk.mjs', import.meta.url).href
registerHooks({ resolve: (name, context, next) => (name === '@hermes/plugin-sdk' ? { url: sdk, shortCircuit: true } : next(name, context)) })

const { window } = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://127.0.0.1/', pretendToBeVisual: true })
for (const name of ['window', 'document', 'HTMLElement', 'HTMLIFrameElement', 'Node', 'Event', 'MessageEvent']) {
  globalThis[name] = name === 'window' ? window : window[name]
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

/** Each card tells its own observer whether it can be seen. */
export const observers = new Map()
globalThis.IntersectionObserver = class {
  constructor(told) {
    this.told = told
  }
  observe(element) {
    this.element = element
    observers.set(element, seen => this.told([{ isIntersecting: seen }]))
  }
  disconnect() {
    observers.delete(this.element)
  }
}

export const { act, createElement } = await import('react')
const { createRoot } = await import('react-dom/client')
export const { host } = await import('./sdk.mjs')
export const plugin = await import('../../desktop/plugin.js')

export const CARD = `c_${'1'.repeat(32)}`
export const OLDER = `c_${'2'.repeat(32)}`
export const PAGE = `p_${'1'.repeat(16)}`

/** The other half, as functions by route. `calls` has what was asked for. */
export function gateway(routes = {}) {
  const calls = []
  const answers = {
    'POST /windows/:id/probe': () => ({ url: 'http://probe.localhost:1/_pl4m/frame', probe: PAGE }),
    'POST /windows/:id/probe/:id': () => ({ local: true }),
    'GET /cards/:id': () => ({ state: 'card', title: 'Spring sale', made: 1, newest: true }),
    'POST /cards/:id/open': () => page(),
    'POST /pages/:id/here': () => ({ open: true }),
    'POST /pages/:id/release': () => ({ ok: true }),
    'POST /pages/:id/browser': () => ({ url: 'http://page.localhost:1/' }),
    'GET /status': () => ({ tool: 'OK', looked: [] }),
    'POST /check-again': () => ({ tool: 'OK', looked: [] }),
    ...routes
  }
  const stored = new Map()
  const ctx = {
    calls,
    opened: [],
    rest: async (path, { method = 'GET', body } = {}) => {
      const route = `${method} ${path.replace(/[cpwh]_[0-9a-f]+/g, ':id')}`
      calls.push({ route, path, body })

      return structuredClone(await answers[route](path, body))
    },
    os: { openExternal: async url => Boolean(ctx.opened.push(url)) },
    storage: { get: (key, other) => stored.get(key) ?? other, set: (key, value) => stored.set(key, value) },
    count: route => calls.filter(call => call.route === route).length
  }

  return ctx
}

export const page = more => ({ state: 'page', title: 'Spring sale', path: '~/spring-sale.html', local: true, page: PAGE, url: 'http://page.localhost:1/_pl4m/frame', saves_data: false, skipped: [], skipped_count: 0, ...more })

/** Draws, and waits for everything that is under way. */
export async function draw(t, component, props) {
  const box = document.createElement('div')
  document.body.append(box)
  const root = createRoot(box)
  await settle(() => root.render(createElement(component, props)))
  let there = true
  const gone = async () => {
    if (there) {
      there = false
      await settle(() => root.unmount())
      box.remove()
    }
  }
  t.after(gone)

  return { box, gone }
}

export const settle = (work = () => undefined) =>
  act(async () => {
    await work()
    for (let turn = 0; turn < 20; turn++) {
      await Promise.resolve()
      await new Promise(resolve => setImmediate(resolve))
    }
  })

export const click = (box, text) => settle(() => [...box.querySelectorAll('button')].find(button => button.textContent === text).click())
export const frames = box => [...box.querySelectorAll('iframe')].map(frame => frame.src)
/** The frames that are there have loaded. */
export const load = box => settle(() => box.querySelectorAll('iframe').forEach(frame => frame.dispatchEvent(new window.Event('load'))))
export const see = (box, seen = true) => settle(() => observers.get(box.querySelector('[data-pl4m-card]'))(seen))
