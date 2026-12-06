import test from 'node:test'
import assert from 'node:assert/strict'
import { createDemoTurn, validateAiTurn } from './socratic-domain.js'

test('演示模式每次只问一个问题', () => {
  for (const stage of ['ai-basics', 'clear-instructions', 'rag-workflows', 'agent-systems']) {
    const turn = createDemoTurn({ stage, turnIndex: 0, answer: '' })
    assert.equal((turn.content.match(/[？?]/g) || []).length, 1)
    assert.ok(tendency(turn) >= 0 && turn.understandingLevel <= 1)
  }
})

function tendency(turn) { return turn.understandingLevel }

test('演示模式回答后推进到下一个问题', () => {
  const first = createDemoTurn({ stage: 'ai-basics', turnIndex: 0, answer: '' })
  const second = createDemoTurn({ stage: 'ai-basics', turnIndex: 1, answer: '上下文提供背景' })
  assert.notEqual(first.content, second.content)
})

test('演示模式命中关键词时引用学生原话并提高理解度', () => {
  const answer = '因为上下文能提供背景，但输出仍需要核验'
  const turn = createDemoTurn({ stage: 'ai-basics', turnIndex: 1, answer })
  assert.equal(turn.evidence.quote, answer)
  assert.equal(turn.evidence.quality, 'good')
  assert.ok(turn.understandingLevel >= 0.6)
})

test('AI 返回多个问题时只保留第一个', () => {
  const result = validateAiTurn({ content: '你怎么理解上下文？它能解决幻觉吗？', understandingLevel: 0.5 }, '上下文')
  assert.equal(result.content, '你怎么理解上下文？')
})

test('AI evidence 不是学生原话子串时丢弃 quote', () => {
  const result = validateAiTurn({ content: '你怎么理解上下文？', evidence: { quote: '完全无关的话', quality: 'good' } }, '上下文提供背景')
  assert.equal(result.evidence.quote, '')
})

test('无效 evidence 不能保留 good 或推进', () => {
  const result = validateAiTurn({ content: '你怎么理解上下文？', understandingLevel: 0.9, shouldAdvance: true, evidence: { quote: '无关内容', quality: 'good' } }, '上下文提供背景')
  assert.equal(result.evidence.quote, '')
  assert.equal(result.evidence.quality, 'weak')
  assert.equal(result.shouldAdvance, false)
  assert.ok(result.understandingLevel <= 0.3)
})

test('非法 AI 输出返回 null，交给调用方降级', () => {
  assert.equal(validateAiTurn({ content: '' }, '回答'), null)
  assert.equal(validateAiTurn(null, '回答'), null)
})
