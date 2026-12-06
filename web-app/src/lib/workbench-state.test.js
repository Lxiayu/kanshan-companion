import test from 'node:test'
import assert from 'node:assert/strict'
import { createCardsForStage, createDemoWorkbench, createInitialWorkbench, normalizeWorkbench, selectDueCards, streakFromDates } from './workbench-state.js'

test('新工作台有四个阶段入口和空学习状态', () => {
  const state = createInitialWorkbench()
  assert.equal(state.stageId, 'ai-basics')
  assert.equal(state.mood, null)
  assert.deepEqual(state.completedStages, [])
  assert.deepEqual(state.cards, [])
})

test('默认路线包含每个阶段的细分学习节点，而不是只有四个阶段', () => {
  const state = createInitialWorkbench()
  assert.ok(state.nodes.length >= 12, `节点数量应 >= 12，实际 ${state.nodes.length}`)
  const titles = state.nodes.map((node) => node.title)
  assert.ok(titles.some((title) => title.includes('提示词基础')))
  assert.ok(titles.some((title) => title.includes('少样本示例')))
  assert.ok(titles.some((title) => title.includes('RAG 检索')))
  assert.ok(titles.some((title) => title.includes('自动化边界')))
  // 每个节点都能追溯到所属阶段
  assert.ok(state.nodes.every((node) => Boolean(node.stage_id)))
  // 只有第一个节点处于 active
  assert.equal(state.nodes.filter((node) => node.status === 'active').length, 1)
  assert.equal(state.nodes[0].status, 'active')
})

test('阶段复习卡立即到期，包含问题答案和概念', () => {
  const cards = createCardsForStage('ai-basics', new Date('2026-12-01T10:00:00Z'))
  assert.equal(cards.length, 3)
  assert.ok(cards.every((card) => card.front && card.back && card.concept))
  assert.equal(selectDueCards(cards, new Date('2026-12-01T10:00:00Z')).length, 3)
})

test('演示工作台提供连续的 AI 对话、到期复习与学习记录', () => {
  const now = new Date('2026-12-02T10:00:00Z')
  const state = createDemoWorkbench(now)
  assert.equal(state.stageId, 'clear-instructions')
  assert.deepEqual(state.completedStages, ['ai-basics'])
  assert.ok(state.messages.length >= 4)
  assert.ok(state.messages.every((message) => message.source === 'demo'))
  assert.ok(state.messages.some((message) => message.stageId === state.stageId))
  assert.ok(selectDueCards(state.cards, now).length >= 3)
  assert.ok(state.focusSessions.length >= 3)
  assert.ok(state.reviewEvents.length >= 3)
  assert.ok(state.reflectionEvents.length >= 1)
  assert.ok(state.xp > 0)
})

test('损坏数据回退种子，不保留非法阶段', () => {
  const state = normalizeWorkbench({ stageId: 'bad-stage', cards: 'bad', mood: 'angry' })
  assert.equal(state.stageId, 'ai-basics')
  assert.deepEqual(state.cards, [])
  assert.equal(state.mood, null)
})

test('非法嵌套任务、卡片与消息被丢弃，避免渲染崩溃', () => {
  const state = normalizeWorkbench({
    activeMission: { title: '缺步骤任务' },
    cards: [{ id: 'bad', front: { text: '不是字符串' }, back: '答案' }],
    messages: [{ role: 'assistant', content: 'ok', feedback: { text: '非法' } }],
  })
  assert.equal(state.activeMission, null)
  assert.deepEqual(state.cards, [])
  assert.deepEqual(state.messages, [])
})

test('连续天数按本地日期去重并允许今天尚未学习', () => {
  assert.equal(streakFromDates(['2026-11-29', '2026-11-30', '2026-12-01'], new Date('2026-12-01T12:00:00Z')), 3)
  assert.equal(streakFromDates(['2026-11-29', '2026-11-30'], new Date('2026-12-01T12:00:00Z')), 2)
  assert.equal(streakFromDates([], new Date('2026-12-01T12:00:00Z')), 0)
})
