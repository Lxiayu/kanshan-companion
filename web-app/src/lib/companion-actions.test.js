import assert from 'node:assert/strict'
import test from 'node:test'
import { buildCompanionActions, isQuietHours } from './companion-actions.js'

test('看山动作包含当前阶段对话、到期复习、专注与今日任务', () => {
  const actions = buildCompanionActions({
    stageId: 'clear-instructions',
    dueCount: 3,
    activeMission: { id: 'mission-1' },
    focusStatus: 'idle',
  })
  assert.deepEqual(actions.map((action) => action.id), ['learn', 'review', 'focus', 'today'])
  assert.equal(actions[0].path, '/chat?session=session-clear-instructions&roadmap=ai-learning-path&stage=clear-instructions')
  assert.equal(actions[1].label, '复习 3 张')
  assert.equal(actions[1].badge, 3)
  assert.equal(actions[1].disabled, false)
  assert.equal(actions[2].label, '开始专注')
  assert.equal(actions[2].intent, null)
})

test('无到期卡时复习动作禁用，无任务时专注动作携带 start 意图', () => {
  const actions = buildCompanionActions({ stageId: 'ai-basics', dueCount: 0, activeMission: null, focusStatus: 'idle' })
  assert.equal(actions[1].disabled, true)
  assert.equal(actions[1].badge, 0)
  assert.equal(actions[2].intent, 'start')
})

test('专注中或暂停时看山显示查看专注', () => {
  assert.equal(buildCompanionActions({ focusStatus: 'focusing' })[2].label, '查看专注')
  assert.equal(buildCompanionActions({ focusStatus: 'paused' })[2].label, '查看专注')
})

test('安静时段支持跨夜边界并忽略非法时间', () => {
  assert.equal(isQuietHours(new Date('2026-12-02T23:00:00'), { start: '22:30', end: '08:00' }), true)
  assert.equal(isQuietHours(new Date('2026-12-02T07:59:00'), { start: '22:30', end: '08:00' }), true)
  assert.equal(isQuietHours(new Date('2026-12-02T08:00:00'), { start: '22:30', end: '08:00' }), false)
  assert.equal(isQuietHours(new Date('2026-12-02T12:00:00'), { start: '09:00', end: '18:00' }), true)
  assert.equal(isQuietHours(new Date('2026-12-02T12:00:00'), { start: 'bad', end: '18:00' }), false)
})
