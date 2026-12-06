// Adapted from Curator: frontend/src/lib/dashboard-domain.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildPrepLessonView,
  buildMasteryOverview,
  buildMaterialsView,
  buildForgettingAlertView,
  buildExamPlanView,
  daysUntilExam,
} from './dashboard-domain.js'

test('buildPrepLessonView maps prep lesson to display model', () => {
  const view = buildPrepLessonView({
    date: '2026-10-17',
    plan: {
      goal: '巩固「闭包」',
      estimated_minutes: 25,
      guide_questions: ['闭包为什么会记住外层变量？', '问题2', '问题3', '问题4'],
      quiz: [{ prompt: 'q1' }, { prompt: 'q2' }],
    },
    insights: {
      weak_concepts: [{ concept: 'topicA:闭包', p_mastery: 0.3 }],
      forgetting_warnings: [{ concept_key: 'topicA:作用域', retrievability: 0.65, days_since: 3.2 }],
    },
  })

  assert.equal(view.goal, '巩固「闭包」')
  assert.equal(view.guideQuestions.length, 3) // 截到 3
  assert.equal(view.quizCount, 2)
  assert.deepEqual(view.weakConcepts[0], { concept: '闭包', pMastery: 0.3 })
  assert.deepEqual(view.forgettingWarnings[0], { concept: '作用域', retrievability: 0.7, daysSince: 3.2 })

  assert.equal(buildPrepLessonView(null), null)
  assert.equal(buildPrepLessonView({ plan: null }), null)

  const restView = buildPrepLessonView({ plan: { goal: '今日休息', rest: true } })
  assert.equal(restView.rest, true)
})

test('buildMasteryOverview buckets states and averages mastery', () => {
  const overview = buildMasteryOverview({
    a: { p_mastery: 0.9 },
    b: { p_mastery: 0.6 },
    c: { p_mastery: 0.3 },
    d: { p_mastery: 0.8 },
  })
  assert.deepEqual(overview, { total: 4, mastered: 2, learning: 1, weak: 1, averagePercent: 65 })
  assert.deepEqual(buildMasteryOverview({}), { total: 0, mastered: 0, learning: 0, weak: 0, averagePercent: 0 })
})

test('buildMaterialsView normalizes counts', () => {
  assert.deepEqual(buildMaterialsView({ annotations: 12, files: 3, cards: 24 }), { annotations: 12, files: 3, cards: 24 })
  assert.deepEqual(buildMaterialsView(null), { annotations: 0, files: 0, cards: 0 })
  assert.deepEqual(buildMaterialsView({ annotations: 'x' }), { annotations: 0, files: 0, cards: 0 })
})

test('buildForgettingAlertView caps list and formats retrievability', () => {
  const alerts = buildForgettingAlertView([
    { _id: 't1', concept: '闭包', prompt: '解释闭包', retrievability: 0.42, due_at: '2026-10-18' },
    { _id: 't2', retrievability: 0.6 },
    { _id: 't3', retrievability: 0.61 },
    { _id: 't4', retrievability: 0.62 },
  ])
  assert.equal(alerts.length, 3)
  assert.deepEqual(alerts[0], {
    id: 't1',
    concept: '闭包',
    prompt: '解释闭包',
    retrievabilityPercent: 42,
    dueAt: '2026-10-18',
  })
  assert.equal(alerts[1].concept, '复习卡') // 无 concept/prompt 兜底
  assert.deepEqual(buildForgettingAlertView(undefined), [])
})

test('daysUntilExam and buildExamPlanView power the exam countdown (阶段 C)', () => {
  const now = new Date('2026-10-17T10:00:00')
  assert.equal(daysUntilExam('2026-11-08', now), 22) // 日历日差
  assert.equal(daysUntilExam('2026-10-17', now), 0) // 考试当天
  assert.equal(daysUntilExam('2026-10-10', now), 0) // 已过期封 0
  assert.equal(daysUntilExam(null, now), null)

  const view = buildExamPlanView({
    _id: 'p1',
    exam_name: '软考-软件设计师',
    exam_date: '2026-11-08',
    plan: {
      goal: '通过软件设计师考试',
      daily_minutes: 90,
      phases: [
        { name: '基础', weeks: 3, focus: '数据结构与操作系统', milestones: ['过一遍教材'] },
        { name: '刷题', weeks: 2, focus: '真题', milestones: [] },
      ],
    },
  }, now)

  assert.equal(view.examName, '软考-软件设计师')
  assert.equal(view.daysLeft, 22)
  assert.equal(view.phases.length, 2)
  assert.equal(view.phases[0].name, '基础')
  assert.deepEqual(view.phases[0].milestones, ['过一遍教材'])
  assert.equal(buildExamPlanView(null), null)
  assert.equal(buildExamPlanView({ exam_name: 'x' }), null) // 无 plan
})
