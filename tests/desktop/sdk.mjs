// A stand-in for `@hermes/plugin-sdk`, which only Hermes has: the parts that `desktop/plugin.js`
// uses, as plain elements. The real ones are looked at in Hermes, not here.
import { createElement } from 'react'

const plain = tag => ({ children, onClick, disabled }) => createElement(tag, { onClick, disabled }, children)

export const Button = plain('button')
export const Codicon = ({ name }) => createElement('i', { 'data-icon': name })
export const CopyButton = ({ text, label }) => createElement('button', { 'data-copies': text }, label)
export const Loader = () => createElement('i', { 'data-icon': 'loader' })
export const SandboxedFrame = ({ src, title, onLoad }) => createElement('iframe', { src, title, onLoad, sandbox: 'allow-scripts' })
export const TOOL_MEDIA_RENDERER_AREA = 'transcript.toolMedia'
export const SETTINGS_PLUGINS_AREA = 'settings.plugins'

export const useValue = atom => atom.get()

/** The tests put their own functions in here. */
export const host = { state: { profile: { get: () => 'default' }, focusedSessionId: { get: () => 's_1' } }, request: async () => ({ servers: [] }), notify() {}, openWorkspace() {}, completeMcpOAuth: async () => ({}) }
