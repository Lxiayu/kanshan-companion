import test from 'node:test'
import assert from 'node:assert/strict'
import { buildLocalAnalyticsOverview, buildLocalAnalyticsReport } from './local-analytics.js'
import { createInitialWorkbench } from './workbench-state.js'

test('空状态返回可渲染的完整统计结构', () => {
  const overview = buildLocalAnalyticsOverview(createInitialWorkbench(), '7d', new Date('2026-12-02T10:00:00Z'))
  assert.equal(overview.summary.totalStudyMinutes, 0)
  assert.equal(overview.summary.totalSessions, 0)
  assert.deepEqual(overview.trends.studyMinutes, [])
  assert.equal(overview.annualHeatmap.days.length, 365)
})

test('专注记录聚合学习时长与活跃天', () => {
  const state = createInitialWorkbench()
  state.focusSessions = [
    { stageId: 'ai-basics', durationSeconds: 125, completed: true, startedAt: '2026-12-01T10:00:00Z', endedAt: '2026-12-01T10:02:05Z' },
    { stageId: 'ai-basics', durationSeconds: 60, completed: false, startedAt: '2026-12-01T11:00:00Z', endedAt: '2026-12-01T11:01:00Z' },
  ]
  const overview = buildLocalAnalyticsOverview(state, '7d', new Date('2026-12-02T10:00:00Z'))
  assert.equal(overview.summary.totalSessions, 2)
  assert.equal(overview.summary.totalStudyMinutes, 3)
  assert.equal(overview.summary.activeDays, 1)
})

test('复习事件映射成功率与评分分布', () => {
  const state = createInitialWorkbench()
  state.reviewEvents = [
    { stageId: 'ai-basics', rating: 'good', createdAt: '2026-12-01T10:00:00Z' },
    { stageId: 'ai-basics', rating: 'again', createdAt: '2026-12-01T11:00:00Z' },
  ]
  const overview = buildLocalAnalyticsOverview(state, '7d', new Date('2026-12-02T10:00:00Z'))
  assert.equal(overview.summary.reviewCompletionRate, 50)
  assert.equal(overview.distributions.reviewRatings.reduce((sum, item) => sum + item.count, 0), 2)
})

test('纯对话活动也计入会话与活跃天', () => {
  const state = createInitialWorkbench()
  state.messages = [{ role: 'user', content: '回答', stageId: 'ai-basics', createdAt: '2026-12-01T10:00:00Z' }]
  const overview = buildLocalAnalyticsOverview(state, '7d', new Date('2026-12-02T10:00:00Z'))
  assert.equal(overview.summary.totalSessions, 1)
  assert.equal(overview.summary.activeDays, 1)
})

test('年度热力图不受 7 天筛选影响', () => {
  const state = createInitialWorkbench()
  state.focusSessions = [{ stageId: 'ai-basics', durationSeconds: 600, completed: true, startedAt: '2026-06-01T10:00:00Z', endedAt: '2026-06-01T10:10:00Z' }]
  const overview = buildLocalAnalyticsOverview(state, '7d', new Date('2026-12-02T10:00:00Z'))
  assert.equal(overview.annualHeatmap.days.find((day) => day.date === '2026-06-01').minutes, 10)
})

test('本地报告只基于已计算统计生成', () => {
  const state = createInitialWorkbench()
  state.understanding = { 'ai-basics': 0.8 }
  const overview = buildLocalAnalyticsOverview(state, '30d', new Date('2026-12-02T10:00:00Z'))
  const report = buildLocalAnalyticsReport(overview)
  assert.ok(report.learningPattern)
  assert.ok(report.nextStep)
  assert.equal(report.actions.length, 3)
})
