import test from 'node:test'
import assert from 'node:assert/strict'
import { buildZhihuQuery, searchZhihu } from './zhihu.js'

test('检索词使用当前节点与关键概念，而不是泛化的主题名', () => {
  assert.equal(buildZhihuQuery({ nodeTitle: 'L2 指令结构', concepts: ['指令结构', '约束', '输出格式'], topic: 'AI 学习' }), '指令结构 约束 输出格式')
  assert.equal(buildZhihuQuery({ nodeTitle: '', concepts: [], topic: 'AI 学习' }), 'AI 学习')
  assert.equal(buildZhihuQuery({}), '人工智能 学习方法')
  assert.ok(buildZhihuQuery({ nodeTitle: 'x'.repeat(200) }).length <= 120)
})

test('检索词去掉空白、层级前缀与包含关系的重复概念', () => {
  assert.equal(buildZhihuQuery({ nodeTitle: '  RAG 检索  ', concepts: ['  ', '检索', '检索'], topic: '主题' }), 'RAG 检索')
})

function memoryStorage() {
  const values = new Map()
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
}

test('代理成功返回清洗后的引用并写本地缓存', async () => {
  const storage = memoryStorage()
  const result = await searchZhihu('AI 学习', { proxyUrl: 'https://proxy.example.test', storage, fetchImpl: async () => new Response(JSON.stringify({ items: [{ id: '1', title: '标题', author: '作者', url: 'https://www.zhihu.com/question/1', excerpt: '摘要', source: '知乎' }], cached: false })) })
  assert.equal(result.items[0].title, '标题')
  assert.equal(result.cached, false)
  assert.ok(storage.getItem('kanshan-sprint-v1:zhihu-cache'))
})

test('默认走同源内置接口，部署后无需额外代理服务', async () => {
  const storage = memoryStorage()
  let requested = null
  const result = await searchZhihu('指令结构 约束', {
    storage,
    fetchImpl: async (url) => {
      requested = String(url)
      return new Response(JSON.stringify({ items: [{ id: '1', title: '标题', url: 'https://www.zhihu.com/question/1', excerpt: '摘要' }] }))
    },
  })
  assert.ok(requested.startsWith('http://localhost/api/zhihu/search'), requested)
  assert.ok(requested.includes('q=%E6%8C%87%E4%BB%A4%E7%BB%93%E6%9E%84'), requested)
  assert.equal(result.items.length, 1)
})

test('自建代理地址保留自身路径，不重复拼接 /api/search', async () => {
  const calls = []
  const fetchImpl = async (url) => {
    calls.push(String(url))
    return new Response(JSON.stringify({ items: [{ id: '1', title: '标题', url: 'https://www.zhihu.com/question/1', excerpt: '摘要' }] }))
  }
  await searchZhihu('a', { proxyUrl: 'http://127.0.0.1:8787', storage: memoryStorage(), fetchImpl })
  await searchZhihu('b', { proxyUrl: 'http://127.0.0.1:8787/api/search', storage: memoryStorage(), fetchImpl })
  assert.ok(calls[0].includes('/api/search?q=a'), calls[0])
  assert.ok(calls[1].includes('/api/search?q=b'), calls[1])
  assert.ok(!calls[1].includes('/api/search/api/search'), calls[1])
})

test('代理失败时使用本地缓存', async () => {
  const storage = memoryStorage()
  const first = await searchZhihu('AI 学习', { proxyUrl: 'https://proxy.example.test', storage, fetchImpl: async () => new Response(JSON.stringify({ items: [{ id: '1', title: '标题', url: 'https://www.zhihu.com/question/1', excerpt: '摘要' }] })) })
  const second = await searchZhihu('AI 学习', { proxyUrl: 'https://proxy.example.test', storage, fetchImpl: async () => { throw new Error('offline') } })
  assert.equal(second.items[0].id, first.items[0].id)
  assert.equal(second.cached, true)
})

test('非法代理地址在请求前被拒绝', async () => {
  await assert.rejects(() => searchZhihu('AI', { proxyUrl: 'file:///etc/passwd', storage: memoryStorage() }), /HTTP/)
})
