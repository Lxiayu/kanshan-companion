import test from 'node:test'
import assert from 'node:assert/strict'
import { applyReviewRating, recommendMission, resolveCompanionState, resolveMoodProfile } from './companion-core.js'

test('疲惫用户得到 5–10 分钟轻任务，即使选择 40 分钟', () => {
  const mission = recommendMission({ stage: 'ai-basics', mood: 'tired', availableMinutes: 40, dueCount: 0 })
  assert.ok(mission.durationMinutes >= 5 && mission.durationMinutes <= 10)
  assert.equal(mission.steps.length, 3)
  assert.match(mission.title, /5 分钟|轻/)
})

test('平静用户默认 25 分钟，有到期卡时包含复习步骤', () => {
  const mission = recommendMission({ stage: 'clear-instructions', mood: 'calm', availableMinutes: 25, dueCount: 3 })
  assert.equal(mission.durationMinutes, 25)
  assert.match(mission.steps.join(' '), /复习/)
  assert.equal(mission.dueCount, 3)
})

test('兴奋用户得到挑战任务，且不超过可用时间', () => {
  const mission = recommendMission({ stage: 'rag-workflows', mood: 'excited', availableMinutes: 15, dueCount: 0 })
  assert.equal(mission.durationMinutes, 15)
  assert.match(mission.title, /挑战/)
})

test('换一个任务会轮换学习材料', () => {
  const first = recommendMission({ stage: 'ai-basics', mood: 'calm', availableMinutes: 25, dueCount: 0, variant: 0 })
  const second = recommendMission({ stage: 'ai-basics', mood: 'calm', availableMinutes: 25, dueCount: 0, variant: 1 })
  assert.notEqual(first.steps[1], second.steps[1])
})

test('任意阶段和情绪都有可执行任务与概念', () => {
  for (const stage of ['ai-basics', 'clear-instructions', 'rag-workflows', 'agent-systems']) {
    for (const mood of ['tired', 'calm', 'excited']) {
      const mission = recommendMission({ stage, mood, availableMinutes: 10, dueCount: 0 })
      assert.ok(mission.title)
      assert.ok(mission.reason)
      assert.ok(mission.concepts.length > 0)
      assert.equal(mission.steps.length, 3)
    }
  }
})

test('情绪映射到官方 GIF 与温和文案', () => {
  assert.equal(resolveMoodProfile('tired').animation, 'sleepy')
  assert.equal(resolveMoodProfile('calm').animation, 'idle')
  assert.equal(resolveMoodProfile('excited').animation, 'greeting')
  assert.equal(resolveMoodProfile('unknown').id, 'calm')
})

test('角色状态覆盖专注、暂停、复盘与庆祝', () => {
  assert.equal(resolveCompanionState({ event: 'focus_start' }).animation, 'computer')
  assert.equal(resolveCompanionState({ event: 'focus_pause' }).animation, 'sleepy')
  assert.equal(resolveCompanionState({ event: 'reflect' }).animation, 'idle')
  assert.equal(resolveCompanionState({ event: 'complete' }).animation, 'sway')
})

test('复习评分使用 10 分钟、1 天、3 天与第二次起 7 天', () => {
  const now = new Date('2026-12-01T10:00:00.000Z')
  const card = { reviews: 0 }
  assert.equal(new Date(applyReviewRating(card, 'forgot', now).dueAt).getTime() - now.getTime(), 10 * 60 * 1000)
  assert.equal(new Date(applyReviewRating(card, 'fuzzy', now).dueAt).getTime() - now.getTime(), 86400 * 1000)
  assert.equal(new Date(applyReviewRating(card, 'remembered', now).dueAt).getTime() - now.getTime(), 3 * 86400 * 1000)
  assert.equal(new Date(applyReviewRating({ reviews: 1 }, 'remembered', now).dueAt).getTime() - now.getTime(), 7 * 86400 * 1000)
})
