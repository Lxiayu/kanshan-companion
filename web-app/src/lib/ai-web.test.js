import test from 'node:test'
import assert from 'node:assert/strict'
import { createHttpProvider, generateSocraticTurn, parseJsonPayload } from './ai-web.js'

test('未配置 Provider 时走演示模式', async () => {
  const result = await generateSocraticTurn({ stage: 'ai-basics', answer: '上下文提供背景', turnIndex: 0 })
  assert.equal(result.source, 'demo')
  assert.equal(result.degraded, false)
  assert.equal((result.turn.content.match(/[？?]/g) || []).length, 1)
})

test('Provider 返回合法 JSON 时采用真实 AI 结果', async () => {
  const payload = { content: '你怎么理解上下文？它能解决幻觉吗？', understandingLevel: 0.7, shouldAdvance: true, feedback: '你提到了背景', evidence: { quote: '上下文提供背景', quality: 'good' } }
  const result = await generateSocraticTurn({ stage: 'ai-basics', answer: '上下文提供背景', turnIndex: 0, provider: async () => payload })
  assert.equal(result.source, 'ai')
  assert.equal(result.turn.content, '你怎么理解上下文？')
  assert.equal(result.turn.evidence.quote, '上下文提供背景')
})

test('Provider 失败后重试一次，仍失败降级演示', async () => {
  let calls = 0
  const result = await generateSocraticTurn({ stage: 'ai-basics', answer: '上下文提供背景', turnIndex: 0, provider: async () => { calls += 1; throw new Error('offline') } })
  assert.equal(calls, 2)
  assert.equal(result.source, 'demo')
  assert.equal(result.degraded, true)
})

test('Provider 返回非法 JSON 时重试并降级', async () => {
  let calls = 0
  const result = await generateSocraticTurn({ stage: 'ai-basics', answer: '回答', turnIndex: 0, provider: async () => { calls += 1; return 'not json' } })
  assert.equal(calls, 2)
  assert.equal(result.source, 'demo')
  assert.equal(result.degraded, true)
})

test('HTTP Provider 超时会中止请求并在重试后降级', async () => {
  let calls = 0
  const provider = createHttpProvider({ url: 'https://proxy.example.test/chat', timeoutMs: 10, fetchImpl: (_url, options) => new Promise((_resolve, reject) => { calls += 1; options.signal.addEventListener('abort', () => reject(new Error('aborted'))) }) })
  const result = await generateSocraticTurn({ stage: 'ai-basics', answer: '回答', turnIndex: 0, provider })
  assert.equal(calls, 2)
  assert.equal(result.source, 'demo')
  assert.equal(result.degraded, true)
})

test('HTTP Provider 拒绝非 HTTP(S) 地址', () => {
  assert.throws(() => createHttpProvider({ url: 'file:///etc/passwd' }), /HTTP/)
})

test('额度耗尽不重试，立即降级并保留错误码', async () => {
  let calls = 0
  const provider = async () => {
    calls += 1
    const error = new Error('DEMO_QUOTA_EXHAUSTED')
    error.code = 'DEMO_QUOTA_EXHAUSTED'
    throw error
  }
  const result = await generateSocraticTurn({ stage: 'ai-basics', answer: '上下文提供背景', turnIndex: 0, provider })
  assert.equal(calls, 1)
  assert.equal(result.source, 'demo')
  assert.equal(result.degraded, true)
  assert.equal(result.aiError, 'DEMO_QUOTA_EXHAUSTED')
})

test('演示 AI 未配置时同样立即降级，不空转重试', async () => {
  let calls = 0
  const provider = async () => {
    calls += 1
    const error = new Error('DEMO_AI_NOT_CONFIGURED')
    error.code = 'DEMO_AI_NOT_CONFIGURED'
    throw error
  }
  const result = await generateSocraticTurn({ stage: 'ai-basics', answer: '上下文提供背景', turnIndex: 0, provider })
  assert.equal(calls, 1)
  assert.equal(result.aiError, 'DEMO_AI_NOT_CONFIGURED')
  assert.equal(result.source, 'demo')
})

test('JSON 解析支持 markdown 代码围栏', () => {
  assert.deepEqual(parseJsonPayload('```json\n{"content":"问题？"}\n```'), { content: '问题？' })
  assert.equal(parseJsonPayload('not json'), null)
})

test('模型用 question 字段返回时也能解析', async () => {
  const result = await generateSocraticTurn({
    stage: 'ai-basics',
    answer: '上下文提供背景和资料',
    turnIndex: 0,
    provider: async () => ({ question: '那背景资料和提示词有什么区别？', feedback: '有区分。', evidence: { quote: '上下文提供背景', quality: 'good' }, understandingLevel: 0.6, concepts: ['上下文'] }),
  })
  assert.equal(result.source, 'ai')
  assert.match(result.turn.content, /背景资料和提示词/)
})

test('百分制 understandingLevel 被归一化，不会误判为满分', async () => {
  const result = await generateSocraticTurn({
    stage: 'ai-basics',
    answer: '上下文提供背景和资料',
    turnIndex: 0,
    provider: async () => ({ content: '那约束条件呢？', feedback: '尚可。', evidence: { quote: '上下文提供背景', quality: 'weak' }, understandingLevel: 2, concepts: [] }),
  })
  assert.equal(result.turn.understandingLevel, 0.02)
})

test('多问号回答只保留第一个问题', async () => {
  const result = await generateSocraticTurn({
    stage: 'ai-basics',
    answer: '上下文提供背景和资料',
    turnIndex: 0,
    provider: async () => ({ content: '第一个问题？第二个问题？', feedback: 'ok', evidence: { quote: '上下文提供背景', quality: 'good' }, understandingLevel: 0.5, concepts: [] }),
  })
  assert.equal(result.turn.content, '第一个问题？')
})
