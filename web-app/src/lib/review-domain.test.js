// Adapted from Curator: frontend/src/lib/review-domain.test.js
import test from 'node:test'
import assert from 'node:assert/strict'

import {
  buildPredictionCalibration,
  buildReviewQueue,
  clampReviewIndex,
  isRecalledRating,
  normalizeNotification,
  normalizeReviewTask,
  resolveReviewAnswer,
  selectDueReviewTasks,
  selectUpcomingReviewTasks,
} from './review-domain.js'

test('normalizeReviewTask reads legacy wrapped review tasks', () => {
  assert.deepEqual(
    normalizeReviewTask({
      data: {
        _id: 'task-1',
        status: 'pending',
        due_at: '2026-06-03T00:00:00.000Z',
        prompt: '解释监督学习',
      },
    }),
    {
      _id: 'task-1',
      status: 'pending',
      due_at: '2026-06-03T00:00:00.000Z',
      prompt: '解释监督学习',
    },
  )
})

test('resolveReviewAnswer prefers generated answer and falls back for legacy cards', () => {
  assert.equal(
    resolveReviewAnswer({
      answer: '闭包是函数和其词法环境的组合。',
      criteria: ['函数', '词法环境'],
    }),
    '闭包是函数和其词法环境的组合。',
  )

  assert.equal(
    resolveReviewAnswer({
      criteria: ['指出训练集表现好但泛化差', '说明可能过拟合'],
    }),
    '指出训练集表现好但泛化差\n说明可能过拟合',
  )
})

test('selectDueReviewTasks returns only due pending tasks in due date order', () => {
  const tasks = [
    { _id: 'future', status: 'pending', due_at: '2026-06-04T00:00:00.000Z' },
    { _id: 'due-now', status: 'pending', due_at: '2026-06-03T12:00:00.000Z' },
    { _id: 'archived', status: 'archived', due_at: '2026-06-01T00:00:00.000Z' },
    { data: { _id: 'overdue', status: 'pending', due_at: '2026-06-02T00:00:00.000Z' } },
  ]

  assert.deepEqual(
    selectDueReviewTasks(tasks, new Date('2026-06-03T12:00:00.000Z')).map(task => task._id),
    ['overdue', 'due-now'],
  )
})

test('buildReviewQueue prioritizes unstable memory over simple due date order with reasons', () => {
  const now = new Date('2026-06-03T12:00:00.000Z')
  const tasks = [
    {
      _id: 'old-mastered',
      status: 'pending',
      due_at: '2026-06-02T00:00:00.000Z',
      mastery_level: 'mastered',
      review_count: 8,
      streak: 6,
      ease_factor: 2.8,
      lapses: 0,
      difficulty: 'easy',
    },
    {
      _id: 'hard-lapsed',
      status: 'pending',
      due_at: '2026-06-03T08:00:00.000Z',
      mastery_level: 'learning',
      review_count: 2,
      streak: 0,
      ease_factor: 1.6,
      lapses: 2,
      difficulty: 'hard',
    },
    {
      _id: 'future',
      status: 'pending',
      due_at: '2026-06-04T00:00:00.000Z',
      mastery_level: 'new',
    },
  ]

  const queue = buildReviewQueue(tasks, now)

  assert.deepEqual(queue.map(task => task._id), ['hard-lapsed', 'old-mastered'])
  assert.equal(queue[0].review_priority > queue[1].review_priority, true)
  assert.deepEqual(queue[0].review_priority_reasons, [
    '今天到期',
    '曾经答错 2 次',
    '稳定性偏低',
    '困难卡片',
  ])
  assert.equal(queue[0].due_bucket, 'due_today')
})

test('selectUpcomingReviewTasks previews future pending reviews in schedule order', () => {
  const tasks = [
    { _id: 'deleted', status: 'deleted', due_at: '2026-06-04T00:00:00.000Z' },
    { _id: 'due-now', status: 'pending', due_at: '2026-06-03T12:00:00.000Z' },
    { _id: 'later', status: 'pending', due_at: '2026-06-06T00:00:00.000Z' },
    { data: { _id: 'soon', status: 'pending', due_at: '2026-06-04T00:00:00.000Z' } },
  ]

  assert.deepEqual(
    selectUpcomingReviewTasks(tasks, new Date('2026-06-03T12:00:00.000Z')).map(task => task._id),
    ['soon', 'later'],
  )
})

test('normalizeNotification reads legacy is_read values', () => {
  assert.equal(normalizeNotification({ _id: 'notification-1', is_read: false }).read, false)
  assert.equal(normalizeNotification({ _id: 'notification-2', read: true, is_read: false }).read, true)
})

test('clampReviewIndex keeps the current card index inside the visible queue', () => {
  assert.equal(clampReviewIndex(2, 5), 2)
  assert.equal(clampReviewIndex(5, 5), 4)
  assert.equal(clampReviewIndex(-1, 5), 0)
  assert.equal(clampReviewIndex(3, 0), 0)
})

test('P3: review queue interleaves same-topic cards (no adjacent duplicates)', () => {
  const tasks = [
    { _id: 'a1', status: 'pending', due_at: new Date(Date.now() - 86400000), source_topic_id: 'topic-A', concept: '闭包', prompt: 'a' },
    { _id: 'a2', status: 'pending', due_at: new Date(Date.now() - 86400000), source_topic_id: 'topic-A', concept: '闭包', prompt: 'b' },
    { _id: 'a3', status: 'pending', due_at: new Date(Date.now() - 86400000), source_topic_id: 'topic-A', concept: '闭包', prompt: 'c' },
    { _id: 'b1', status: 'pending', due_at: new Date(Date.now() - 86400000), source_topic_id: 'topic-B', concept: 'Hooks', prompt: 'd' },
    { _id: 'b2', status: 'pending', due_at: new Date(Date.now() - 86400000), source_topic_id: 'topic-B', concept: 'Hooks', prompt: 'e' },
    { _id: 'c1', status: 'pending', due_at: new Date(Date.now() - 86400000), source_topic_id: 'topic-C', concept: '渲染', prompt: 'f' },
  ]

  const queue = buildReviewQueue(tasks)
  const topics = queue.map(item => item.source_topic_id)

  // 同主题不相邻（交错效果）
  for (let i = 1; i < topics.length; i++) {
    assert.notEqual(topics[i], topics[i - 1],
      `位置 ${i}: ${topics[i]} 不应紧跟 ${topics[i - 1]}`)
  }
  // 所有卡都在队列里
  assert.equal(queue.length, 6)
  // 每个主题至少出现一次
  const uniqueTopics = new Set(topics)
  assert.ok(uniqueTopics.has('topic-A'))
  assert.ok(uniqueTopics.has('topic-B'))
  assert.ok(uniqueTopics.has('topic-C'))
})

test('P3: interleaving handles single-topic and empty queues gracefully', () => {
  // 单主题队列：退化为原始排序（无法交错时不报错）
  const singleTopic = buildReviewQueue([
    { _id: 'x1', status: 'pending', due_at: new Date(Date.now() - 86400000), source_topic_id: 'only', prompt: '1' },
    { _id: 'x2', status: 'pending', due_at: new Date(Date.now() - 86400000), source_topic_id: 'only', prompt: '2' },
  ])
  assert.equal(singleTopic.length, 2)

  // 空队列
  assert.equal(buildReviewQueue([]).length, 0)
})

test('预测校准对比实际答对率，而不是完成数', () => {
  assert.equal(isRecalledRating('good'), true)
  assert.equal(isRecalledRating('easy'), true)
  assert.equal(isRecalledRating('hard'), false)
  assert.equal(isRecalledRating('again'), false)

  // 预测 70%，3 张里答对 2 张 → 67%，属于校准良好
  assert.deepEqual(buildPredictionCalibration({ predicted: 0.7, recalled: 2, total: 3 }), {
    predictedPercent: 70,
    actualPercent: 67,
    gap: -3,
    verdict: 'calibrated',
  })
  // 预测 50%，全部答对 → 低估自己
  assert.equal(buildPredictionCalibration({ predicted: 0.5, recalled: 3, total: 3 }).verdict, 'underestimated')
  // 预测 90%，只答对 1 张 → 高估自己
  assert.equal(buildPredictionCalibration({ predicted: 0.9, recalled: 1, total: 3 }).verdict, 'overestimated')
  // 缺预测或没有卡片时不显示对比
  assert.equal(buildPredictionCalibration({ predicted: null, recalled: 1, total: 3 }), null)
  assert.equal(buildPredictionCalibration({ predicted: 0.7, recalled: 0, total: 0 }), null)
})
