import test from 'node:test'
import assert from 'node:assert/strict'

const { createAppServer, createMemoryQuota } = await import('./index.js')

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)))
}

function fakeFetch({ ok = true, status = 200, payload = { choices: [{ message: { content: JSON.stringify({ question: '那如果只给任务呢？', feedback: '你区分了提示词和上下文。', evidence: { quote: '提示词说明任务', quality: 'good' }, understandingLevel: 0.6, concepts: ['上下文'] }) } }] } } = {}) {
  const calls = []
  const impl = async (url, init) => {
    calls.push({ url: String(url), init })
    return {
      ok,
      status,
      json: async () => payload,
      text: async () => JSON.stringify(payload),
    }
  }
  impl.calls = calls
  return impl
}

// 测试统一显式注入演示配置：服务端不再内置任何密钥。
const DEMO_ENV = { DEMO_AI_API_KEY: 'test-key-from-env', ZHIHU_ACCESS_SECRET: 'test-secret' }

const postChat = (port, body) => fetch(`http://127.0.0.1:${port}/api/ai/chat`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

test('服务端 Key 只从环境变量读取，源码不含密钥', async () => {
  const fetchImpl = fakeFetch()
  const env = { DEMO_AI_API_KEY: 'test-key-from-env', DEMO_AI_BASE_URL: 'https://api.tu-zi.com/v1', DEMO_AI_MODEL: 'deepseek-v4.1-flash-1017' }
  const server = createAppServer({ env, fetchImpl, quota: createMemoryQuota(), serveFrontend: false })
  const port = await listen(server)
  try {
    const res = await postChat(port, { stage: 'ai-basics', answer: '提示词说明任务和输出要求' })
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.source, 'demo-api')
    assert.equal(fetchImpl.calls.length, 1)
    assert.match(fetchImpl.calls[0].url, /api\.tu-zi\.com/)
    assert.equal(fetchImpl.calls[0].init.headers.Authorization, 'Bearer test-key-from-env')
    const upstream = JSON.parse(fetchImpl.calls[0].init.body)
    assert.equal(upstream.model, 'deepseek-v4.1-flash-1017')
  } finally {
    server.close()
  }
})

test('没有配置 Key 时不发起上游请求，明确返回未配置', async () => {
  const fetchImpl = fakeFetch()
  const server = createAppServer({ env: {}, fetchImpl, quota: createMemoryQuota(), serveFrontend: false })
  const port = await listen(server)
  try {
    const res = await postChat(port, { stage: 'ai-basics', answer: '提示词说明任务和输出要求' })
    assert.equal(res.status, 503)
    assert.equal((await res.json()).error, 'DEMO_AI_NOT_CONFIGURED')
    assert.equal(fetchImpl.calls.length, 0)
  } finally {
    server.close()
  }
})

test('演示 AI 成功后消耗一次额度，并只把清洗后的 JSON 返回前端', async () => {
  const fetchImpl = fakeFetch()
  const server = createAppServer({ env: DEMO_ENV, fetchImpl, quota: createMemoryQuota({ total: 3 }), serveFrontend: false })
  const port = await listen(server)
  try {
    const res = await postChat(port, { stage: 'ai-basics', answer: '提示词说明任务和输出要求' })
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.quota.used, 1)
    assert.equal(body.quota.remaining, 2)
    assert.equal(body.evidence.quote, '提示词说明任务')

    const upstream = JSON.parse(fetchImpl.calls[0].init.body)
    assert.equal(upstream.messages.length, 2)

    const quota = (await (await fetch(`http://127.0.0.1:${port}/api/ai/quota`)).json()).quota
    assert.equal(quota.used, 1)
    assert.equal(quota.total, 3)
  } finally {
    server.close()
  }
})

test('额度耗尽后拒绝继续调用上游', async () => {
  const fetchImpl = fakeFetch()
  const server = createAppServer({ env: DEMO_ENV, fetchImpl, quota: createMemoryQuota({ total: 1 }), serveFrontend: false })
  const port = await listen(server)
  try {
    assert.equal((await postChat(port, { stage: 'ai-basics', answer: '一个足够长的回答内容' })).status, 200)
    const second = await postChat(port, { stage: 'ai-basics', answer: '一个足够长的回答内容' })
    assert.equal(second.status, 429)
    assert.equal((await second.json()).error, 'DEMO_QUOTA_EXHAUSTED')
    assert.equal(fetchImpl.calls.length, 1)
  } finally {
    server.close()
  }
})

test('空回答在消耗额度前被拒绝', async () => {
  const fetchImpl = fakeFetch()
  const server = createAppServer({ env: DEMO_ENV, fetchImpl, quota: createMemoryQuota({ total: 5 }), serveFrontend: false })
  const port = await listen(server)
  try {
    const res = await postChat(port, { stage: 'ai-basics', answer: '   ' })
    assert.equal(res.status, 400)
    assert.equal(fetchImpl.calls.length, 0)
    const quota = (await (await fetch(`http://127.0.0.1:${port}/api/ai/quota`)).json()).quota
    assert.equal(quota.used, 0)
  } finally {
    server.close()
  }
})

test('评委自带 Key 时不消耗站内额度，并使用自己的 base/model', async () => {
  const fetchImpl = fakeFetch()
  const server = createAppServer({ env: DEMO_ENV, fetchImpl, quota: createMemoryQuota({ total: 2 }), serveFrontend: false })
  const port = await listen(server)
  try {
    const res = await postChat(port, {
      stage: 'ai-basics',
      answer: '提示词说明任务和输出要求',
      provider: { apiKey: 'sk-judge-own-key', baseUrl: 'https://judge.example.com/v1', model: 'judge-model' },
    })
    assert.equal(res.status, 200)
    assert.equal(fetchImpl.calls[0].url, 'https://judge.example.com/v1/chat/completions')
    const upstream = JSON.parse(fetchImpl.calls[0].init.body)
    assert.equal(upstream.model, 'judge-model')
    assert.equal(fetchImpl.calls[0].init.headers.Authorization, 'Bearer sk-judge-own-key')

    const quota = (await (await fetch(`http://127.0.0.1:${port}/api/ai/quota`)).json()).quota
    assert.equal(quota.used, 0)
  } finally {
    server.close()
  }
})

test('评委 Key 的 Base URL 非 http(s) 时拒绝，不发起请求', async () => {
  const fetchImpl = fakeFetch()
  const server = createAppServer({ env: DEMO_ENV, fetchImpl, quota: createMemoryQuota(), serveFrontend: false })
  const port = await listen(server)
  try {
    const res = await postChat(port, {
      stage: 'ai-basics',
      answer: '提示词说明任务和输出要求',
      provider: { apiKey: 'sk-x', baseUrl: 'file:///etc/passwd', model: 'm' },
    })
    assert.equal(res.status, 400)
    assert.equal((await res.json()).error, 'PROVIDER_BASE_URL_INVALID')
    assert.equal(fetchImpl.calls.length, 0)
  } finally {
    server.close()
  }
})

test('未知 API 路由返回 404 JSON，不落到前端 index.html', async () => {
  const server = createAppServer({ env: DEMO_ENV, fetchImpl: fakeFetch(), quota: createMemoryQuota(), serveFrontend: false })
  const port = await listen(server)
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/unknown`)
    assert.equal(res.status, 404)
    assert.equal((await res.json()).error, 'NOT_FOUND')
  } finally {
    server.close()
  }
})

test('真正的静态资源缺失时返回 404，不回退成 HTML', async () => {
  const server = createAppServer({ env: DEMO_ENV, fetchImpl: fakeFetch(), quota: createMemoryQuota() })
  const port = await listen(server)
  const base = `http://127.0.0.1:${port}`
  try {
    // 带扩展名的缺失资源必须 404：回退 HTML 会让浏览器报 MIME 错误，掩盖真实问题。
    const missing = await fetch(`${base}/assets/definitely-missing.js`)
    assert.equal(missing.status, 404)
    assert.equal((await missing.json()).error, 'NOT_FOUND')

    // 前端路由仍然回退到 index.html。
    const route = await fetch(`${base}/lab`)
    assert.equal(route.status, 200)
    assert.match(route.headers.get('content-type') || '', /text\/html/)

    // 真实存在的产物正常返回，并带长缓存。
    const asset = await fetch(`${base}/favicon.svg`)
    assert.equal(asset.status, 200)
  } finally {
    server.close()
  }
})

test('根路径与目录请求返回页面而不是崩溃（EISDIR 回归）', async () => {
  const server = createAppServer({ env: DEMO_ENV, fetchImpl: fakeFetch(), quota: createMemoryQuota() })
  const port = await listen(server)
  const base = `http://127.0.0.1:${port}`
  try {
    // "/" 会解析到 dist 目录：曾经因把目录当文件读而抛 EISDIR，进程直接退出。
    const home = await fetch(`${base}/`)
    assert.equal(home.status, 200)
    assert.match(home.headers.get('content-type') || '', /text\/html/)
    await home.text()

    // 目录型路径同样回退到 index.html，不应抛错。
    const dir = await fetch(`${base}/assets`)
    assert.equal(dir.status, 200)
    assert.match(dir.headers.get('content-type') || '', /text\/html/)
    await dir.text()

    // 服务仍然活着。
    assert.equal((await fetch(`${base}/api/health`)).status, 200)
  } finally {
    server.close()
  }
})

test('健康检查显示 AI 与知乎均已配置', async () => {
  const server = createAppServer({ env: { DEMO_AI_API_KEY: 'k', ZHIHU_ACCESS_SECRET: 's' }, fetchImpl: fakeFetch(), quota: createMemoryQuota(), serveFrontend: false })
  const port = await listen(server)
  try {
    const health = await (await fetch(`http://127.0.0.1:${port}/api/health`)).json()
    assert.equal(health.ok, true)
    assert.equal(health.ai, 'configured')
    assert.equal(health.zhihu, 'configured')
  } finally {
    server.close()
  }
})
