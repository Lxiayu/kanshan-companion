import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { createServer } from 'vite'
import { PROFILE_KEY } from '../lib/profile-web.js'

function installDom() {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost/' })
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  globalThis.localStorage = dom.window.localStorage
  globalThis.HTMLElement = dom.window.HTMLElement
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  return dom
}

test('first run and reset seed a populated AI demo workbench', async () => {
  const server = await createServer({
    root: fileURLToPath(new URL('../../', import.meta.url)),
    server: { middlewareMode: true, ws: false },
    appType: 'custom',
  })
  const { WorkbenchProvider } = await server.ssrLoadModule('/src/contexts/WorkbenchContext.jsx')
  const { useWorkbench } = await server.ssrLoadModule('/src/hooks/useWorkbench.js')
  const dom = installDom()
  localStorage.clear()
  const container = document.getElementById('root')
  const root = createRoot(container)
  let context

  function Probe() {
    context = useWorkbench()
    return null
  }

  try {
    await act(async () => {
      root.render(createElement(WorkbenchProvider, null, createElement(Probe)))
    })
    assert.ok(context.state.messages.length >= 4)
    assert.ok(context.state.cards.length >= 3)
    assert.equal(context.stage.level, 'L2')
    const persisted = JSON.parse(localStorage.getItem(PROFILE_KEY))
    assert.equal(persisted.messages.length, context.state.messages.length)

    await act(async () => context.resetWorkbench())
    assert.ok(context.state.messages.length >= 4)
    assert.ok(JSON.parse(localStorage.getItem(PROFILE_KEY)).messages.length >= 4)
  } finally {
    await act(async () => root.unmount())
    dom.window.close()
    await server.close()
  }
})

test('workbench syncs changes written by another window through the storage event', async () => {
  const server = await createServer({
    root: fileURLToPath(new URL('../../', import.meta.url)),
    server: { middlewareMode: true, ws: false },
    appType: 'custom',
  })
  const { WorkbenchProvider } = await server.ssrLoadModule('/src/contexts/WorkbenchContext.jsx')
  const { useWorkbench } = await server.ssrLoadModule('/src/hooks/useWorkbench.js')
  const dom = installDom()
  localStorage.clear()
  const container = document.getElementById('root')
  const root = createRoot(container)
  let context

  function Probe() {
    context = useWorkbench()
    return null
  }

  try {
    await act(async () => {
      root.render(createElement(WorkbenchProvider, null, createElement(Probe)))
    })
    const next = { ...context.state, mood: 'excited', xp: 999 }
    const serialized = JSON.stringify(next)
    await act(async () => {
      localStorage.setItem(PROFILE_KEY, serialized)
      window.dispatchEvent(new window.StorageEvent('storage', { key: PROFILE_KEY, newValue: serialized }))
    })
    assert.equal(context.state.mood, 'excited')
    assert.equal(context.state.xp, 999)
  } finally {
    await act(async () => root.unmount())
    dom.window.close()
    await server.close()
  }
})
