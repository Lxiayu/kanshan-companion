import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'
import { act, createElement, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { createServer } from 'vite'

function installDom() {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost/' })
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  globalThis.HTMLElement = dom.window.HTMLElement
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  return dom
}

test('topic actions stay stable so synchronization effects do not re-run for the same topic', async () => {
  const server = await createServer({
    root: fileURLToPath(new URL('../../', import.meta.url)),
    server: { middlewareMode: true, ws: false },
    appType: 'custom',
  })
  const { TopicProvider, useTopic } = await server.ssrLoadModule('/src/contexts/TopicContext.jsx')
  const dom = installDom()
  const container = document.getElementById('root')
  const root = createRoot(container)
  const observations = []
  let context

  function Probe() {
    context = useTopic()
    const { topicTitle, setTopic, clearTopic } = context
    useEffect(() => {
      observations.push(topicTitle)
    }, [topicTitle, setTopic, clearTopic])
    return null
  }

  try {
    await act(async () => {
      root.render(createElement(TopicProvider, null, createElement(Probe)))
    })
    assert.deepEqual(observations, [''])
    const initialSetTopic = context.setTopic
    const initialClearTopic = context.clearTopic

    await act(async () => {
      context.setTopic('AI 学习', 'L1 AI 小白')
    })
    assert.equal(context.topicTitle, 'AI 学习')
    assert.equal(context.stageTitle, 'L1 AI 小白')
    assert.equal(context.setTopic, initialSetTopic)
    assert.equal(context.clearTopic, initialClearTopic)
    assert.deepEqual(observations, ['', 'AI 学习'])
  } finally {
    await act(async () => root.unmount())
    dom.window.close()
    await server.close()
  }
})
