import test from 'node:test'
import assert from 'node:assert/strict'
import { createZhihuProxy } from './index.js'

async function withServer(handler, run) {
  const server = createZhihuProxy(handler)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    await run(`http://127.0.0.1:${server.address().port}`)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

test('未配置 secret 时返回明确错误且不调用知乎', async () => {
  let calls = 0
  await withServer({ env: {}, fetchImpl: async () => { calls += 1; throw new Error('should not call') } }, async (base) => {
    const response = await fetch(`${base}/api/search?q=AI`)
    assert.equal(response.status, 503)
    assert.equal((await response.json()).error, 'ZHIHU_NOT_CONFIGURED')
    assert.equal(calls, 0)
  })
})

test('知乎搜索响应被清洗为短摘要与链接，并写入缓存', async () => {
  let calls = 0
  const cache = new Map()
  await withServer({
    env: { ZHIHU_ACCESS_SECRET: 'test-secret', ALLOWED_ORIGIN: 'http://localhost:5173' },
    cache,
    fetchImpl: async (url, options) => {
      calls += 1
      assert.match(String(url), /developer\.zhihu\.com\/api\/v1\/content\/zhihu_search/)
      assert.equal(options.headers.Authorization, 'Bearer test-secret')
      assert.ok(Number(options.headers['X-Request-Timestamp']) > 0)
      return new Response(JSON.stringify({ Code: 0, Data: { Items: [{ Title: '标题', ContentText: '摘要'.repeat(200), Url: 'https://www.zhihu.com/question/1', AuthorName: '作者', VoteUpCount: 5, AuthorityLevel: '3' }] } }), { status: 200 })
    },
  }, async (base) => {
    const first = await (await fetch(`${base}/api/search?q=AI&count=5`)).json()
    assert.equal(first.items[0].title, '标题')
    assert.ok(first.items[0].excerpt.length <= 240)
    assert.equal(first.cached, false)
    const second = await (await fetch(`${base}/api/search?q=AI&count=5`)).json()
    assert.equal(second.cached, true)
    assert.equal(calls, 1)
  })
})

test('空查询与非法数量被拒绝', async () => {
  await withServer({ env: { ZHIHU_ACCESS_SECRET: 'test-secret' }, fetchImpl: async () => new Response('{}') }, async (base) => {
    assert.equal((await fetch(`${base}/api/search?q=`)).status, 400)
    assert.equal((await fetch(`${base}/api/search?q=AI&count=99`)).status, 400)
  })
})
