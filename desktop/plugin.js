// The window's half of the Platform plugin for Hermes: the card in the chat, the side panel,
// and the settings page. Hermes loads this file as it is, so there is no JSX and no build, and
// one file is all it may be.
//
// The other half is `dashboard/plugin_api.py`. This one sends it a card's id, never a path, and
// gets back an address for the frame, or the code of a notice. All text from a page, a file name
// or the other half is drawn as text. Messages from the frame are never listened to.

import {
  Button,
  Codicon,
  CopyButton,
  host,
  Loader,
  SandboxedFrame,
  SETTINGS_PLUGINS_AREA,
  TOOL_MEDIA_RENDERER_AREA,
  useValue
} from '@hermes/plugin-sdk'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'

export const SERVER = { name: 'pl4m', url: 'https://app.pl4m.com/mcp' }
export const HERE_MS = 60_000
const OPEN_MS = 130_000
const PROBE_TRIES = 3

// --- small things --------------------------------------------------------------

const randomId = prefix =>
  prefix + [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join('')

/** The card's id out of the snapshot's path, which is what the chat names. */
export function cardIdIn(path) {
  return /[\\/]cards[\\/](c_[0-9a-f]{32})[\\/][^\\/]+$/.exec(String(path ?? ''))?.[1] ?? null
}

/** A value that components can watch. */
export function store(value) {
  const listeners = new Set()

  return {
    get: () => value,
    set(next) {
      value = next
      listeners.forEach(listener => listener())
    },
    subscribe(listener) {
      listeners.add(listener)

      return () => listeners.delete(listener)
    }
  }
}

const useStore = one => useSyncExternalStore(one.subscribe, one.get)

// --- the words -------------------------------------------------------------------

/** What stands in the page's place. `tool` is set when the command-line tool is missing or too old. */
export function noticeFor(code, { local = false, tool = null } = {}) {
  switch (code) {
    case 'CLEANED_UP':
      return {
        title: 'This preview was cleaned up',
        text: 'The page is no longer where it was, and its copy was deleted to save space. Ask Hermes to make or show it again.'
      }
    case 'NEEDS_BUILD':
      return {
        title: 'This page needs to be published before it can be shown',
        text: 'It is a React page. An .html page can be shown right away.'
      }
    case 'NOT_A_PAGE':
      return { title: 'This is not a page', text: 'Hermes can show an .html file, or a folder with an index.html.' }
    case 'TOO_BIG':
      return {
        title: 'Too big to show here',
        text: tool
          ? 'With the Platform command-line tool, Hermes can show bigger pages.'
          : local
            ? 'It is bigger than what can be published. Make it smaller, then open it again.'
            : 'It can be shown in Hermes on the computer it is on.'
      }
    case 'NEEDS_FILES':
      return {
        title: 'This page needs its other files',
        text: tool
          ? 'With the Platform command-line tool, Hermes can show pages that have more than one file.'
          : 'They are on another computer. It can be shown in Hermes on that computer.'
      }
    case 'REFUSED':
    case 'REFUSED_PATH':
      return {
        title: 'This page can’t be shown from where it is',
        text: 'Pages in hidden folders, in Hermes’ own folder or outside your home folder aren’t shown. Copy it to an ordinary folder and ask Hermes to show it again.'
      }
    case 'NOT_FOUND':
      return { title: 'The page is gone', text: 'It was moved or deleted a moment ago.' }
    case 'SLOW':
      return { title: 'This is taking too long', text: 'The computer may be busy, or the page has very many files.' }
    case 'VIEWER_STOPPED':
      return { title: 'The preview stopped', text: 'The program that shows pages ended. Your file is unchanged.' }
    default:
      return { title: 'The page could not be shown', text: 'Something went wrong. Your file is unchanged.' }
  }
}

/** What to do about the command-line tool, or `null` when it works. */
export function toolNotice(code, version) {
  switch (code) {
    case 'CLI_MISSING':
      return {
        title: 'Install the Platform command-line tool',
        text: 'Hermes uses it to show pages with more than one file, and to show your changes as you make them. Single pages show without it.',
        install: true
      }
    case 'CLI_OLD':
      return {
        title: 'Update the Platform command-line tool',
        text: `${version ? `This is version ${version}. ` : ''}It can’t show pages in Hermes yet. Single pages still show.`,
        install: true
      }
    case 'CLI_BEHIND':
      return {
        title: 'Update the Platform command-line tool',
        text: 'It is older than this plugin. Pages show, and an update keeps the two the same.',
        install: true
      }
    case 'CLI_BROKEN':
      return {
        title: 'The Platform command-line tool doesn’t start',
        text: 'It needs Node.js, and Hermes may not find it. Install the tool again, or set its path in this plugin’s settings.',
        install: true
      }
    case 'CLI_SLOW':
      return {
        title: 'The Platform command-line tool takes long to start',
        text: 'The computer may be busy. This is the page by itself. Hermes tries again in a minute.'
      }
    case 'PLUGIN_OLD':
      return {
        title: 'Update the Platform plugin in Hermes',
        text: 'The Platform command-line tool is newer than this plugin. Single pages still show.'
      }
    case 'PLUGIN_BEHIND':
      return {
        title: 'Update the Platform plugin in Hermes',
        text: 'The Platform command-line tool is newer than this plugin. Pages show, and an update keeps the two the same.'
      }
    case 'VIEWER_STOPPED':
      return { title: 'The preview stopped', text: 'The program that shows pages ended. This is the page by itself.' }
    default:
      return null
  }
}

const leftOut = (count, names) => ({
  title: count === 1 ? '1 file was left out' : `${count} files were left out`,
  text: `Publishing leaves ${count === 1 ? 'it' : 'them'} out too.`,
  list: names.slice(0, 20).map(({ path, why }) => `${path}: ${why}`)
})

/** The lines above a page that shows. */
export function stripsFor(view) {
  const strips = []

  if (view.original_gone) {
    strips.push({ key: 'gone', title: 'The original file is gone.', text: 'This is the copy from when the page was made.' })
  }

  if (!view.local && !view.tool) {
    strips.push({
      key: 'remote',
      title: 'This file is on another computer.',
      text: 'This is a copy of the page. Links inside it to its own sections don’t work here.'
    })
  }

  if (view.saves_data) {
    strips.push({
      key: 'data',
      title: 'This page may save data, which doesn’t work here.',
      text: view.local ? 'Open it in your browser to use that.' : ''
    })
  }

  if (view.skipped_count > 0) {
    strips.push({ key: 'skipped', ...leftOut(view.skipped_count, view.skipped ?? []) })
  }

  return strips
}

// --- talking to the other half ----------------------------------------------------

export function createApp(ctx) {
  const window_ = randomId('w_')
  const post = (path, body = {}, timeoutMs) => ctx.rest(path, { method: 'POST', body, ...(timeoutMs ? { timeoutMs } : {}) })
  const app = {
    ctx,
    window: window_,
    /** The address the frame has to load to show that this window is on the gateway's computer. */
    probe: store(null),
    /** Is this window on the gateway's computer? `null` while nobody knows, and without the command-line tool. */
    local: store(null),
    /** Did the frame of the check load at all? One that is off screen or in a hidden window doesn't. */
    tried: false,
    /** The card in the side panel. */
    shown: store(null),
    /** Cards that can be seen now, by mounted card. */
    visible: store(new Map()),
    /** Goes up when a card was made, so that older cards look if they are still the newest. */
    made: store(0),
    connecting: store({ busy: null, error: null }),
    changed: new Set(),
    closePanel: null
  }
  let asking = null

  /**
   * One try. The gateway says whether the address was asked for, and the frame whether it tried. Only both
   * together make a "no": a frame that never loaded, or a viewer that ended meanwhile, leaves it open.
   */
  app.findOut = () =>
    (asking ??= (async () => {
      try {
        const found = await post(`/windows/${window_}/probe`, {}, OPEN_MS)

        if (!found.url) {
          return
        }

        app.tried = false
        app.probe.set(found.url)
        const { local } = await post(`/windows/${window_}/probe/${found.probe}`)

        if (local === true || (local === false && app.tried)) {
          app.local.set(local)
        }
      } finally {
        app.probe.set(null)
        asking = null
      }
    })())

  app.card = id => ctx.rest(`/cards/${id}`)

  /**
   * `insist` is for the panel, which somebody is looking at: without an answer after three tries it gets the
   * copy that shows everywhere. A card waits (`waiting`) and asks again when the window is looked at.
   */
  app.open = async (id, holder, insist = false) => {
    const ask = elsewhere => post(`/cards/${id}/open`, { window: window_, holder, elsewhere }, OPEN_MS)

    for (let tries = 0; ; tries++) {
      const view = await ask(app.local.get() === false || (insist && tries === PROBE_TRIES))

      if (view.state !== 'probe') {
        if (view.local === true) {
          app.local.set(true)
        }

        return view
      }

      if (tries === (insist ? PROBE_TRIES : 1)) {
        return { state: 'waiting' }
      }

      // Forgotten by a gateway that was restarted, or never asked.
      app.local.set(null)
      await app.findOut()
    }
  }

  app.here = (page, holder) => post(`/pages/${page}/here`, { holder })
  app.release = (page, holder) => void post(`/pages/${page}/release`, { holder }).catch(() => undefined)
  app.status = again => (again ? post('/check-again', {}, OPEN_MS) : ctx.rest('/status', { timeoutMs: OPEN_MS }))

  app.openInBrowser = async page => {
    const { url } = await post(`/pages/${page}/browser`, { window: window_ }).catch(() => ({ url: null }))

    if (!url || !(await ctx.os.openExternal(url))) {
      host.notify({ kind: 'error', message: 'The page could not be opened in the browser.' })
    }
  }

  app.show = id => {
    app.shown.set(id)
    app.closePanel = host.openWorkspace('pl4m', {
      title: 'Platform',
      surface: 'tool-panel',
      minWidth: '22rem',
      tabLead: () => jsx(Codicon, { name: 'globe' }),
      render: () => jsx(Panel, { app }),
      onClose: () => app.shown.set(null)
    })
  }

  return app
}

/** Which mounted card runs its page: the newest of those on screen. */
export function runnerOf(visible) {
  let best = null

  for (const [key, { made, newest }] of visible) {
    if (newest && (!best || made > best.made)) {
      best = { key, made }
    }
  }

  return best?.key ?? null
}

/**
 * Keeps a card's page open while `active`, and says so every minute. `view` is `null` while it
 * opens. `version` goes up when the frame has to load again.
 */
function usePage(app, cardId, active, insist = false) {
  const [state, setState] = useState({ view: null, version: 0 })
  const again = useRef(() => undefined)

  useEffect(() => {
    if (!active || !cardId) {
      setState({ view: null, version: 0 })

      return undefined
    }

    const holder = randomId('h_')
    let live = true
    let shown = null
    // The page that the card is about. It is kept while it is gone, because a build that empties its
    // folder brings it back, and only an open page tells.
    let original = null
    let working = null
    let wanted = false
    // Somebody asked, or the file changed. Without it, this only looks if all is still well.
    let loud = false
    let drawn = false

    const letGo = page => page && app.release(page, holder)

    const openOnce = async mayKeep => {
      // `null` is no answer, as from a gateway that is starting again.
      const answer = await app.open(cardId, holder, insist).catch(() => null)
      const view = answer ?? { state: 'notice', notice: 'INTERNAL' }

      if (!live) {
        letGo(view.page)

        return
      }

      if (mayKeep && drawn && (!answer || view.state === 'waiting')) {
        return
      }

      const before = new Set([shown, original])
      shown = view.page ?? null

      if (view.state === 'page' && !view.original_gone) {
        original = shown
      }

      before.forEach(page => page !== shown && page !== original && letGo(page))
      drawn = view.state !== 'waiting'
      setState(old => ({
        view: drawn ? view : null,
        // The same copy again is the page that is there, perhaps with a form half filled in. An address of the
        // viewer stays the same when the file changes, so there the frame always loads again.
        version: old.version + (view.url?.startsWith('data:') && view.url === old.view?.url ? 0 : 1)
      }))
    }

    /** One at a time. What comes in between is one more time afterwards. */
    const open = (quiet = false) => {
      wanted = true
      loud ||= !quiet

      return (working ??= (async () => {
        try {
          while (wanted && live) {
            const mayKeep = !loud
            wanted = loud = false
            await openOnce(mayKeep)
          }
        } finally {
          working = null
        }
      })())
    }

    let asking = false
    const here = async () => {
      if (asking || working) {
        return
      }

      asking = true

      try {
        const pages = [...new Set([shown, original])].filter(Boolean)
        const answers = await Promise.all(pages.map(page => app.here(page, holder).catch(() => null)))

        // Closed meanwhile, after a sleep or a restart. Or nobody could say yet where this window is.
        if (live && (answers.some(answer => answer?.open === false) || !pages.length)) {
          await open(true)
        }
      } finally {
        asking = false
      }
    }

    const onChanged = id => void (id && (id === shown || id === original) && open())
    const onAwake = () => void (document.visibilityState === 'visible' && here())

    again.current = () => {
      setState(old => ({ view: null, version: old.version }))
      void open()
    }
    app.changed.add(onChanged)
    document.addEventListener('visibilitychange', onAwake)
    window.addEventListener('focus', onAwake)
    const timer = setInterval(() => void ((shown || original) && here()), HERE_MS)
    void open()

    return () => {
      live = false
      clearInterval(timer)
      app.changed.delete(onChanged)
      document.removeEventListener('visibilitychange', onAwake)
      window.removeEventListener('focus', onAwake)
      new Set([shown, original]).forEach(letGo)
    }
  }, [app, cardId, active, insist])

  return { ...state, again: () => again.current() }
}

// --- drawing ------------------------------------------------------------------------

const LINE = '1px solid var(--ui-stroke-secondary)'
const DASHED = '1px dashed color-mix(in srgb, var(--ui-blue) 45%, transparent)'
const QUIET = { color: 'var(--ui-text-secondary)', fontSize: 13, lineHeight: 1.45 }
const column = (gap, more) => ({ display: 'flex', flexDirection: 'column', gap, minWidth: 0, ...more })
const row = (gap, more) => ({ display: 'flex', alignItems: 'center', gap, minWidth: 0, ...more })
const CUT = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }
const MONO = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: 12 }

/** Loads the address of the same-computer check. Almost nothing, but on screen: hidden frames don't load. */
function Probe({ app }) {
  const url = useStore(app.probe)

  return url
    ? jsx('div', {
        'aria-hidden': true,
        inert: true,
        style: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
        children: jsx(SandboxedFrame, { src: url, title: 'Page preview', onLoad: () => (app.tried = true) })
      })
    : null
}

/** Which computer the page is on, once that is known. */
function Where({ app }) {
  const local = useStore(app.local)

  return local === null
    ? null
    : jsxs('span', {
        style: {
          ...row(5),
          alignSelf: 'flex-start',
          padding: '1px 8px',
          border: DASHED,
          borderRadius: 999,
          fontSize: 12,
          color: 'var(--ui-blue)',
          background: 'color-mix(in srgb, var(--ui-blue) 8%, transparent)'
        },
        children: [jsx(Codicon, { name: local ? 'device-desktop' : 'server', size: 12 }), local ? 'On this computer' : 'On Hermes’ computer']
      })
}

function Strip({ title, text, list, children, warn }) {
  const tone = warn ? 'var(--ui-yellow)' : 'var(--ui-blue)'

  return jsxs('div', {
    role: 'note',
    style: {
      ...column(6),
      padding: '10px 12px',
      borderRadius: 8,
      border: `1px solid color-mix(in srgb, ${tone} 35%, transparent)`,
      background: `color-mix(in srgb, ${tone} 8%, transparent)`,
      fontSize: 13,
      lineHeight: 1.45
    },
    children: [
      jsxs('div', { children: [jsx('strong', { style: { fontWeight: 600 }, children: /[.?!]$/.test(title) || !text ? title : `${title}.` }), text ? ` ${text}` : ''] }),
      list?.length
        ? jsx('ul', {
            style: { ...MONO, margin: 0, paddingLeft: 16, overflowWrap: 'anywhere' },
            children: list.map((line, index) => jsx('li', { children: line }, index))
          })
        : null,
      children
    ]
  })
}

/** A notice in the page's place. */
function InPlace({ title, text, children }) {
  return jsxs('div', {
    role: 'status',
    style: { ...column(8), alignItems: 'center', justifyContent: 'center', textAlign: 'center', flex: 1, minHeight: 180, padding: 24, border: DASHED, borderRadius: 8 },
    children: [
      jsx('div', { style: { fontSize: 15, fontWeight: 600 }, children: title }),
      text ? jsx('div', { style: { ...QUIET, maxWidth: 360 }, children: text }) : null,
      children
    ]
  })
}

/** Install or update the command-line tool. Hermes never does it. */
function Tool({ app, code, onChecked }) {
  const [status, setStatus] = useState(null)
  const [checking, setChecking] = useState(false)
  const look = async again => {
    setChecking(true)

    try {
      const found = await app.status(again)

      setStatus(found)

      if (again) {
        onChecked?.(found)
      }
    } catch {
      setStatus(old => old)
    } finally {
      setChecking(false)
    }
  }

  useEffect(() => void look(false), [app])
  const notice = toolNotice(code ?? status?.tool, status?.version)

  if (!notice) {
    return null
  }

  return jsxs(Strip, {
    title: notice.title,
    text: notice.text,
    warn: true,
    children: [
      notice.install
        ? jsxs('div', {
            style: { ...row(8), justifyContent: 'space-between', padding: '4px 4px 4px 10px', border: LINE, borderRadius: 6 },
            children: [
              jsx('code', { style: { ...MONO, ...CUT }, children: status?.install ?? 'npm install -g @pl4m/cli' }),
              jsx(CopyButton, { text: status?.install ?? 'npm install -g @pl4m/cli', label: 'Copy', showLabel: true, buttonSize: 'sm' })
            ]
          })
        : null,
      notice.install
        ? jsx('div', {
            style: { ...QUIET, fontSize: 12, overflowWrap: 'anywhere' },
            children: `Hermes doesn’t install it for you.${status?.looked?.length ? ` It looked in ${status.looked.slice(0, 8).join(', ')}.` : ''}`
          })
        : null,
      jsx('div', {
        children: jsx(Button, { size: 'sm', variant: 'secondary', disabled: checking, onClick: () => void look(true), children: checking ? 'Checking…' : 'Check again' })
      })
    ]
  })
}

// --- the card -------------------------------------------------------------------------

const THUMB = { width: 116, height: 96 }
const PAGE_WIDTH = 820

function Picture({ app, cardId, running }) {
  const { view, version } = usePage(app, cardId, running)
  const scale = THUMB.width / PAGE_WIDTH
  const shows = running && view?.state === 'page'

  return jsxs('div', {
    'aria-hidden': true,
    // Clicks and the Tab key don't reach the page in here.
    inert: true,
    style: {
      ...THUMB,
      position: 'relative',
      flex: 'none',
      display: 'grid',
      placeItems: 'center',
      overflow: 'hidden',
      pointerEvents: 'none',
      border: DASHED,
      borderRadius: 8,
      color: 'var(--ui-text-tertiary)',
      background: shows ? '#fff' : 'var(--ui-bg-quaternary)'
    },
    children: [
      running ? jsx(Probe, { app }, 'probe') : null,
      shows
        ? jsx(
            'div',
            {
              style: { position: 'absolute', left: 0, top: 0, width: PAGE_WIDTH, height: THUMB.height / scale, transform: `scale(${scale})`, transformOrigin: '0 0' },
              children: jsx(SandboxedFrame, { src: view.url, title: 'Page preview' }, version)
            },
            'page'
          )
        : jsx(Codicon, { name: 'browser', size: 28 }, 'icon')
    ]
  })
}

export function Card({ app, cardId, fallback }) {
  const [card, setCard] = useState(null)
  const [seen, setSeen] = useState(false)
  const made = useStore(app.made)
  const visible = useStore(app.visible)
  const box = useRef(null)
  const [key] = useState(() => randomId('k_'))

  useEffect(() => {
    let live = true

    app.card(cardId).then(
      found => live && setCard(found),
      () => live && setCard(old => old ?? { state: 'failed' })
    )

    return () => {
      live = false
    }
  }, [app, cardId, made])

  const there = card?.state === 'card'

  useEffect(() => {
    if (!there) {
      return undefined
    }

    const watcher = new IntersectionObserver(entries => setSeen(entries.at(-1).isIntersecting))

    watcher.observe(box.current)

    return () => watcher.disconnect()
  }, [there])

  // Changed in place: a card that left the list for a moment would close its page and open it again.
  useEffect(() => {
    const next = new Map(app.visible.get())

    if (there && seen) {
      next.set(key, { made: card.made, newest: card.newest })
    } else if (!next.delete(key)) {
      return
    }

    app.visible.set(next)
  }, [app, key, there, seen, card?.made, card?.newest])

  useEffect(
    () => () => {
      const next = new Map(app.visible.get())

      next.delete(key)
      app.visible.set(next)
    },
    [app, key]
  )

  // The plugin's other half isn't there: Hermes' own file card is better than a broken one.
  if (card?.state === 'failed') {
    return fallback ?? null
  }

  if (card?.state === 'gone') {
    return jsx('div', { 'data-pl4m-card': 'gone', style: { maxWidth: 560 }, children: jsx(Strip, noticeFor('CLEANED_UP')) })
  }

  const older = card && !card.newest

  return jsxs('div', {
    ref: box,
    'data-pl4m-card': older ? 'older' : 'newest',
    style: { position: 'relative', display: 'flex', gap: 14, maxWidth: 560, padding: 12, border: LINE, borderRadius: 12, background: 'var(--ui-bg-card)' },
    children: [
      jsx(Picture, { app, cardId, running: runnerOf(visible) === key }),
      jsxs('div', {
        style: column(6, { flex: 1 }),
        children: [
          jsx('div', { style: { ...CUT, fontSize: 14, fontWeight: 600 }, children: card?.title ?? 'Page' }),
          jsx(Where, { app }),
          jsx('div', { style: QUIET, children: older ? 'There is a newer card for this page.' : 'Made in Hermes' }),
          jsx('div', {
            style: { marginTop: 'auto', paddingTop: 4 },
            children: jsx(Button, { size: 'sm', variant: 'secondary', onClick: () => app.show(cardId), children: 'Open' })
          })
        ]
      })
    ]
  })
}

// --- the side panel ------------------------------------------------------------------------

export function Panel({ app }) {
  const cardId = useStore(app.shown)
  const { view, version, again } = usePage(app, cardId, cardId !== null, true)
  const local = view?.local === true

  return jsxs('div', {
    'data-pl4m-panel': view?.state ?? 'opening',
    style: column(0, { height: '100%', position: 'relative' }),
    children: [
      jsx(Probe, { app }),
      jsxs('div', {
        style: column(12, { flex: 1, minHeight: 0, overflowY: 'auto', padding: '14px 16px' }),
        children: [
          view?.title
            ? jsxs('div', {
                style: column(4),
                children: [
                  jsx('div', { style: { fontSize: 16, fontWeight: 600, overflowWrap: 'anywhere' }, children: view.title }),
                  jsx('div', { title: view.path, style: { ...MONO, ...CUT, color: 'var(--ui-text-tertiary)' }, children: view.path })
                ]
              })
            : null,
          // One place in the list for all of these, so that nothing below is drawn anew when one comes or goes.
          jsx('div', {
            style: column(12),
            children: [
              view?.tool ? jsx(Tool, { app, code: view.tool, onChecked: again }, 'tool') : null,
              ...(view?.state === 'page' ? stripsFor(view).map(({ key, ...strip }) => jsx(Strip, strip, key)) : [])
            ]
          }),
          jsx(Body, { view, version, again }),
          jsx(Connect, { app, quiet: true })
        ]
      }),
      jsx('div', {
        style: { flex: 'none', padding: '10px 16px', borderTop: LINE },
        children: jsx(Button, {
          size: 'sm',
          variant: 'secondary',
          // The address is this computer's own: on another one it would lead nowhere.
          disabled: !(local && view.page && view.state === 'page'),
          onClick: () => void app.openInBrowser(view.page),
          children: 'Open in browser'
        })
      })
    ]
  })
}

function Body({ view, version, again }) {
  if (!view) {
    return jsxs('div', { role: 'status', style: { ...row(8), justifyContent: 'center', flex: 1, minHeight: 180, ...QUIET }, children: [jsx(Loader, { size: 18 }), 'Opening…'] })
  }

  if (view.state !== 'page') {
    const notice = noticeFor(view.notice, view)

    return jsx(InPlace, {
      ...notice,
      children: jsx(Button, { size: 'sm', variant: 'secondary', onClick: again, children: 'Try again' })
    })
  }

  return jsxs('div', {
    style: column(6, { flex: 1, minHeight: 320 }),
    children: [
      jsx('div', { style: { fontSize: 12, color: 'var(--ui-text-tertiary)' }, children: 'Page preview' }),
      jsx('div', {
        style: { flex: 1, minHeight: 280, overflow: 'hidden', border: DASHED, borderRadius: 8, background: '#fff' },
        children: jsx(SandboxedFrame, { src: view.url, title: 'Page preview' }, version)
      }),
      jsx('div', { style: { ...QUIET, fontSize: 12 }, children: 'Shown separately from Hermes. It can still load images from the internet.' })
    ]
  })
}

// --- Connect and Reconnect: the agent's own sign-in, by Hermes ---------------------------------

const sameAddress = (one, other) => String(one ?? '').replace(/\/+$/, '') === other

/** What Hermes' list of servers says about Platform. */
export function connectionIn(servers) {
  const ours = servers.find(({ name }) => name === SERVER.name)

  if (ours) {
    if (!sameAddress(ours.url, SERVER.url)) {
      return { state: 'other_address', url: ours.url ?? null }
    }

    if (ours.enabled === false) {
      return { state: 'off' }
    }

    return { state: (ours.auth && ours.auth !== 'oauth') || ours.oauth_tokens_present ? 'connected' : 'signed_out' }
  }

  const renamed = servers.find(({ url }) => sameAddress(url, SERVER.url))

  return renamed ? { state: 'renamed', name: renamed.name } : { state: 'missing' }
}

/**
 * Adds our server if it is missing, and tests it. A sign-in that Hermes still has works at once.
 * Only without one does the browser open, by Hermes' own sign-in, which also works when Hermes runs
 * on another computer. Then Hermes loads the server, or the agent would get its tools only after a
 * restart. Resolves to `connectionIn`'s answer, or rejects.
 */
export async function connect({ request, reload, signIn, onBrowser = () => undefined }) {
  const look = async () => connectionIn((await request('mcp.servers.list')).servers ?? [])
  let now = await look()

  if (now.state !== 'missing' && now.state !== 'signed_out') {
    return now
  }

  if (now.state === 'missing') {
    await request('mcp.servers.add', { name: SERVER.name, config: { url: SERVER.url, auth: 'oauth' } })
    now = await look()
  }

  // Not tested without a sign-in: a browser allows the new tab only for a moment after the click.
  if (now.state !== 'connected' || !(await request('mcp.servers.test', { name: SERVER.name }, 60_000)).ok) {
    onBrowser()
    await signIn()
  }

  await reload()

  return look()
}

const WAS_CONNECTED = 'wasConnected'

/** Hermes' calls for one agent, also when the person looks at another one meanwhile. */
const requestFor = profile => (method, params = {}, timeoutMs) => host.request(method, { ...params, profile }, timeoutMs)

/** One sign-in for the whole window: two places show the button, and either can be drawn anew. */
export async function startConnecting(app) {
  if (app.connecting.get().busy) {
    return
  }

  const profile = host.state.profile.get()
  const session_id = host.state.focusedSessionId.get() ?? undefined

  app.connecting.set({ busy: 'Connecting…', error: null })

  try {
    await connect({
      request: requestFor(profile),
      reload: () => host.request('reload.mcp', { confirm: true, session_id }, 60_000).catch(() => undefined),
      signIn: () => host.completeMcpOAuth({ serverName: SERVER.name, profile }),
      onBrowser: () => app.connecting.set({ busy: 'Finish in your browser…', error: null })
    })
    app.connecting.set({ busy: null, error: null })
  } catch {
    // Hermes' own message names things that nobody here has heard of.
    app.connecting.set({ busy: null, error: 'Platform wasn’t connected. Allow this site to open a tab if your browser asks, then try again.' })
  }
}

/** `quiet` is for the panel: nothing to say while the agent is connected. */
export function Connect({ app, quiet = false }) {
  const [found, setFound] = useState(null)
  const { busy, error } = useStore(app.connecting)
  const agent = useValue(host.state.profile)

  const keep = next => {
    if (next.state === 'connected') {
      app.ctx.storage.set(WAS_CONNECTED, true)
    }

    setFound(next)
  }

  useEffect(() => {
    let live = true

    requestFor(agent)('mcp.servers.list').then(
      ({ servers }) => live && keep(connectionIn(servers ?? [])),
      () => undefined
    )

    return () => {
      live = false
    }
    // And again when a sign-in ended, which may have been started elsewhere on screen.
  }, [app, agent, busy])

  if (!found || (quiet && ['connected', 'renamed'].includes(found.state))) {
    return null
  }

  if (found.state === 'connected') {
    return jsx(Strip, { title: 'Platform is connected.', text: 'Hermes can publish and share pages for you.' })
  }

  if (found.state === 'renamed') {
    return jsx(Strip, { title: 'Platform is connected.', text: `In Hermes’ connections it is called “${found.name}”. That works, and nothing here changes it.` })
  }

  if (found.state === 'off') {
    return jsx(Strip, { title: 'Platform is turned off in Hermes’ connections.', text: 'Turn on “pl4m” there, and Hermes can publish again.', warn: true })
  }

  if (found.state === 'other_address') {
    return jsx(Strip, {
      title: 'Another connection is called “pl4m”.',
      text: 'It has a different address, so we left it as it is. Rename or remove it in Hermes’ connections, then connect Platform here.',
      warn: true
    })
  }

  const before = app.ctx.storage.get(WAS_CONNECTED, false) === true

  return jsx(Strip, {
    title: before ? 'Platform is no longer connected.' : 'Platform isn’t connected.',
    text: 'Hermes needs it to publish and share pages. If you have connected before, you don’t have to sign in again.',
    warn: true,
    children: jsxs('div', {
      style: column(6),
      children: [
        jsx('div', { children: jsx(Button, { size: 'sm', disabled: busy !== null, onClick: () => void startConnecting(app), children: busy ?? (before ? 'Reconnect Platform' : 'Connect Platform') }) }),
        error ? jsx('div', { role: 'alert', style: { color: 'var(--ui-red)' }, children: error }) : null
      ]
    })
  })
}

// --- the settings page ---------------------------------------------------------------------------

function Settings({ app }) {
  const [status, setStatus] = useState(null)

  useEffect(() => void app.status(false).then(setStatus, () => setStatus({ tool: 'INTERNAL' })), [app])

  return jsxs('div', {
    style: column(16, { maxWidth: 560, padding: '4px 0' }),
    children: [
      jsx('div', { style: { fontSize: 14, fontWeight: 600 }, children: 'Hermes and your Platform account' }),
      jsx(Connect, { app }),
      jsx('div', { style: { fontSize: 14, fontWeight: 600 }, children: 'Command-line tool' }),
      status === null ? jsx('div', { style: QUIET, children: 'Checking…' }) : null,
      status?.file
        ? jsxs('div', {
            style: column(2),
            children: [
              jsx('div', { style: { ...MONO, overflowWrap: 'anywhere' }, children: status.file }),
              jsx('div', {
                style: QUIET,
                children: `${status.version ? `Version ${status.version}. ` : ''}${{ setting: 'From this plugin’s settings.', path: 'Found in Hermes’ PATH.', usual: 'Found in a usual folder.' }[status.where] ?? ''}`
              })
            ]
          })
        : null,
      status && toolNotice(status.tool) ? jsx(Tool, { app, onChecked: setStatus }) : null
    ]
  })
}

// --- what Hermes loads ---------------------------------------------------------------------------

export default {
  id: 'pl4m',
  name: 'Platform',
  register(ctx) {
    const app = createApp(ctx)

    ctx.register({
      id: 'card',
      area: TOOL_MEDIA_RENDERER_AREA,
      data: {
        tools: ['pl4m_show_page'],
        render: ({ file, fallback }) => {
          const cardId = cardIdIn(file.path)

          return cardId ? jsx(Card, { app, cardId, fallback }, cardId) : fallback
        }
      }
    })
    ctx.onEvent('plugin.pl4m.page_changed', ({ payload }) => app.changed.forEach(listener => listener(payload?.page)))
    ctx.onEvent('plugin.pl4m.card_made', () => app.made.set(app.made.get() + 1))

    const settings = { id: 'settings', title: 'Platform', icon: 'globe', render: () => jsx(Settings, { app }) }

    if (ctx.registerSettingsPage) {
      ctx.registerSettingsPage(settings)
    } else {
      ctx.register({ id: settings.id, area: SETTINGS_PLUGINS_AREA, title: settings.title, render: settings.render, data: { icon: settings.icon } })
    }

    ctx.onDispose(() => app.closePanel?.())
  }
}
