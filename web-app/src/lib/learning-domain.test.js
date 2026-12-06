// Adapted from Curator: frontend/src/lib/learning-domain.test.js
import test from 'node:test'
import assert from 'node:assert/strict'

import {
  calculateLevelProgress,
  calculateRoadmapProgress,
  buildNodeTransitionMessage,
  buildSessionTaskCard,
  isMeaningfulSession,
  resolveChatTaskTopic,
  resolveNextLearningNode,
  resolveRoadmapTitle,
  resolveGoalTitle,
  selectRoadmap,
  selectResumeSession,
  selectResumeSessionWithMessageCounts,
  sortConversationHistory,
  buildStageProgression,
  buildRoadmapArchiveUpdate,
  buildArchivedRoadmapRestoreUpdate,
  buildRoadmapSoftDeleteUpdate,
  dedupeReviewTasks,
  buildChatSearchParams,
  resolveActiveRoadmapId,
  resolveActiveLearningContext,
  resolveArchivedRoadmapRestoreStatus,
} from './learning-domain.js'

test('calculateLevelProgress uses 1000 XP per level', () => {
  assert.deepEqual(calculateLevelProgress(300), {
    level: 1,
    xpIntoLevel: 300,
    xpForNextLevel: 1000,
    xpRemaining: 700,
    percentage: 30,
  })

  assert.deepEqual(calculateLevelProgress(1250), {
    level: 2,
    xpIntoLevel: 250,
    xpForNextLevel: 1000,
    xpRemaining: 750,
    percentage: 25,
  })
})

test('selectResumeSession ignores empty active sessions', () => {
  const sessions = [
    {
      _id: 'empty-active',
      status: 'active',
      topic: null,
      message_count: 0,
      created_at: '2026-06-02T10:00:00.000Z',
    },
    {
      _id: 'completed-topic',
      status: 'completed',
      topic: '量子力学',
      message_count: 22,
      created_at: '2026-06-01T10:00:00.000Z',
    },
  ]

  assert.equal(isMeaningfulSession(sessions[0]), false)
  assert.equal(selectResumeSession(sessions)?._id, 'completed-topic')
})

test('selectResumeSession ignores a topic-only shell session', () => {
  const sessions = [
    {
      _id: 'topic-shell',
      status: 'active',
      topic: '量子力学',
      message_count: 0,
      updated_at: '2026-06-02T11:00:00.000Z',
    },
    {
      _id: 'real-history',
      status: 'completed',
      topic: '机器学习',
      messageCount: 12,
      updated_at: '2026-06-02T10:00:00.000Z',
    },
  ]

  assert.equal(isMeaningfulSession(sessions[0]), false)
  assert.equal(selectResumeSession(sessions)?._id, 'real-history')
})

test('selectResumeSession returns the latest real conversation regardless of status', () => {
  const sessions = [
    {
      _id: 'older-active',
      status: 'active',
      message_count: 4,
      updated_at: '2026-06-01T10:00:00.000Z',
    },
    {
      _id: 'latest-completed',
      status: 'completed',
      message_count: 8,
      updated_at: '2026-06-02T10:00:00.000Z',
    },
  ]

  assert.equal(selectResumeSession(sessions)?._id, 'latest-completed')
})

test('sortConversationHistory orders real conversations by their latest activity', () => {
  const sessions = [
    { _id: 'older', status: 'completed', message_count: 4, updated_at: '2026-06-01T10:00:00.000Z' },
    { _id: 'shell', status: 'active', topic: '空壳主题', message_count: 0, updated_at: '2026-06-03T10:00:00.000Z' },
    { _id: 'latest', status: 'active', message_count: 2, updated_at: '2026-06-02T10:00:00.000Z' },
  ]

  assert.deepEqual(sortConversationHistory(sessions).map(session => session._id), ['latest', 'older'])
})

test('selectResumeSession prefers a matching active roadmap stage', () => {
  const sessions = [
    {
      _id: 'other-completed',
      status: 'completed',
      topic: '其他主题',
      message_count: 8,
      created_at: '2026-06-02T10:00:00.000Z',
    },
    {
      _id: 'matching-active',
      status: 'active',
      topic: '量子力学',
      roadmap_id: 'roadmap-1',
      stage_id: 'stage-2',
      message_count: 3,
      created_at: '2026-06-01T10:00:00.000Z',
    },
  ]

  assert.equal(
    selectResumeSession(sessions, { roadmapId: 'roadmap-1', stageId: 'stage-2' })?._id,
    'matching-active',
  )
})

test('selectResumeSession does not resume another stage when a scope is required', () => {
  const sessions = [
    {
      _id: 'old-stage',
      status: 'completed',
      topic: '量子力学',
      roadmap_id: 'roadmap-1',
      stage_id: 'stage-1',
      message_count: 8,
    },
  ]

  assert.equal(selectResumeSession(sessions, { roadmapId: 'roadmap-1', stageId: 'stage-2' }), null)
})

test('selectResumeSessionWithMessageCounts skips newer empty shells and restores scoped real history', () => {
  const sessions = [
    {
      _id: 'new-empty-shell',
      status: 'active',
      roadmap_id: 'roadmap-1',
      stage_id: 'stage-2',
      message_count: 0,
      updated_at: '2026-06-22T11:00:00.000Z',
    },
    {
      _id: 'real-history',
      status: 'active',
      roadmap_id: 'roadmap-1',
      stage_id: 'stage-2',
      updated_at: '2026-06-22T10:00:00.000Z',
    },
    {
      _id: 'other-roadmap',
      status: 'active',
      roadmap_id: 'roadmap-2',
      stage_id: 'stage-1',
      message_count: 9,
      updated_at: '2026-06-22T12:00:00.000Z',
    },
  ]

  const selected = selectResumeSessionWithMessageCounts(
    sessions,
    { 'real-history': 4 },
    { roadmapId: 'roadmap-1', stageId: 'stage-2' },
  )

  assert.equal(selected?._id, 'real-history')
})

test('selectResumeSessionWithMessageCounts lets actual content checks override stale message_count shells', () => {
  const sessions = [
    {
      _id: 'new-shell-with-stale-count',
      status: 'active',
      roadmap_id: 'roadmap-1',
      stage_id: 'stage-2',
      message_count: 1,
      updated_at: '2026-06-22T11:00:00.000Z',
    },
    {
      _id: 'old-real-session',
      status: 'active',
      roadmap_id: 'roadmap-1',
      stage_id: 'stage-2',
      updated_at: '2026-06-22T10:00:00.000Z',
    },
  ]

  const selected = selectResumeSessionWithMessageCounts(
    sessions,
    {
      'new-shell-with-stale-count': 0,
      'old-real-session': 2,
    },
    { roadmapId: 'roadmap-1', stageId: 'stage-2' },
  )

  assert.equal(selected?._id, 'old-real-session')
})

test('selectRoadmap honors the URL selection and otherwise prefers a confirmed roadmap', () => {
  const roadmaps = [
    { _id: 'draft-newest', status: 'draft', updated_at: '2026-06-02T10:00:00.000Z' },
    { _id: 'confirmed', status: 'confirmed', updated_at: '2026-06-01T10:00:00.000Z' },
    { _id: 'completed', status: 'completed', updated_at: '2026-05-31T10:00:00.000Z' },
  ]

  assert.equal(selectRoadmap(roadmaps)?._id, 'confirmed')
  assert.equal(selectRoadmap(roadmaps, 'completed')?._id, 'completed')
  assert.equal(selectRoadmap(roadmaps, 'missing')?._id, 'confirmed')
})

test('selectRoadmap ignores archived roadmaps even when requested by URL', () => {
  const roadmaps = [
    { _id: 'archived', status: 'archived', updated_at: '2026-06-03T10:00:00.000Z' },
    { _id: 'confirmed', status: 'confirmed', updated_at: '2026-06-01T10:00:00.000Z' },
  ]

  assert.equal(selectRoadmap(roadmaps)?._id, 'confirmed')
  assert.equal(selectRoadmap(roadmaps, 'archived')?._id, 'confirmed')
})

test('resolveArchivedRoadmapRestoreStatus restores valid previous states with confirmed fallback', () => {
  assert.equal(resolveArchivedRoadmapRestoreStatus('draft'), 'draft')
  assert.equal(resolveArchivedRoadmapRestoreStatus('completed'), 'completed')
  assert.equal(resolveArchivedRoadmapRestoreStatus('archived'), 'confirmed')
  assert.equal(resolveArchivedRoadmapRestoreStatus(null), 'confirmed')
})

test('roadmap archive update remembers previous status', () => {
  const now = new Date('2026-06-22T08:00:00.000Z')

  assert.deepEqual(buildRoadmapArchiveUpdate({ status: 'completed' }, now), {
    status: 'archived',
    status_before_archive: 'completed',
    archived_at: now,
    updated_at: now,
  })
})

test('roadmap restore and soft delete updates use safe statuses', () => {
  const now = new Date('2026-06-22T08:00:00.000Z')

  assert.deepEqual(buildArchivedRoadmapRestoreUpdate({ status_before_archive: 'completed' }, now), {
    status: 'completed',
    status_before_archive: null,
    archived_at: null,
    restored_at: now,
    updated_at: now,
  })
  assert.deepEqual(buildRoadmapSoftDeleteUpdate(now), {
    status: 'deleted',
    deleted_at: now,
    updated_at: now,
  })
})

test('calculateRoadmapProgress reports completed stages', () => {
  assert.deepEqual(calculateRoadmapProgress([
    { status: 'completed' },
    { status: 'active' },
    { status: 'pending' },
  ]), {
    completedStages: 1,
    totalStages: 3,
    percentage: 33,
  })
})

test('resolveRoadmapTitle uses a linked learning goal for legacy roadmaps', () => {
  const goals = [
    { _id: 'goal-1', topic: '机器学习入门' },
    { _id: 'goal-2', question: '如何从零开始学习 Python 编程？' },
  ]

  assert.equal(resolveRoadmapTitle({ title: '量子力学' }, goals), '量子力学')
  assert.equal(resolveRoadmapTitle({ learning_goal_id: 'goal-1' }, goals), '机器学习入门')
  assert.equal(resolveRoadmapTitle({ learning_goal_id: 'goal-2' }, goals), '如何从零开始学习 Python 编程？')
  assert.equal(resolveRoadmapTitle({ status: 'draft' }, goals), '待完善的学习主题')
})

test('resolveChatTaskTopic prefers roadmap title for scoped roadmap entry', () => {
  assert.equal(resolveChatTaskTopic({
    hasScopedEntry: true,
    roadmap: { title: '量子力学基本原理入门' },
    sessionTopic: '核心概念掌握',
  }), '量子力学基本原理入门')
})

test('resolveChatTaskTopic keeps session topic for unscoped history entry', () => {
  assert.equal(resolveChatTaskTopic({
    hasScopedEntry: false,
    roadmap: { title: '量子力学基本原理入门' },
    sessionTopic: '核心概念掌握',
  }), '核心概念掌握')
})

test('resolveGoalTitle supports question-based learning goals', () => {
  assert.equal(resolveGoalTitle({ topic: '机器学习入门' }), '机器学习入门')
  assert.equal(resolveGoalTitle({ question: '什么是机器学习？如何入门？' }), '什么是机器学习？如何入门？')
  assert.equal(resolveGoalTitle({}), '待完善的学习主题')
})

test('buildSessionTaskCard repairs legacy cards with stage context', () => {
  const taskCard = buildSessionTaskCard({
    sessionId: 'session-1',
    roadmap: {
      _id: 'roadmap-1',
      learning_goal_id: 'goal-1',
    },
    stage: {
      title: '基础概念',
      objective: '机器学习与监督学习',
      completion_criteria: '掌握机器学习与监督学习',
      tags: ['机器学习', '监督学习'],
    },
    goal: {
      _id: 'goal-1',
      question: '什么是机器学习？如何入门？',
    },
    existingCard: {
      success_criteria: '能够理解和解释undefined的核心概念',
      key_concepts: ['旧概念'],
    },
  })

  assert.deepEqual(taskCard, {
    session_id: 'session-1',
    roadmap_id: 'roadmap-1',
    learning_goal_id: 'goal-1',
    topic: '什么是机器学习？如何入门？',
    objective: '机器学习与监督学习',
    stage_title: '基础概念',
    phase: 'explore',
    question_focus: '什么是机器学习？如何入门？',
    success_criteria: '掌握机器学习与监督学习',
    key_concepts: ['机器学习', '监督学习'],
  })
})

test('buildStageProgression completes the active stage and unlocks the next one', () => {
  const stages = [
    { _id: 'stage-1', status: 'active', order_index: 0 },
    { _id: 'stage-2', status: 'pending', order_index: 1 },
    { _id: 'stage-3', status: 'pending', order_index: 2 },
  ]

  assert.deepEqual(buildStageProgression(stages, 'stage-1'), {
    completedStageId: 'stage-1',
    nextStageId: 'stage-2',
    roadmapCompleted: false,
  })

  assert.deepEqual(buildStageProgression(stages, 'stage-3'), {
    completedStageId: null,
    nextStageId: null,
    roadmapCompleted: false,
  })
})

test('resolveNextLearningNode selects the newly activated stage after node completion', () => {
  const result = resolveNextLearningNode([
    { _id: 'stage-1', status: 'completed', order_index: 0 },
    { _id: 'stage-2', status: 'active', order_index: 1, title: '下一节点' },
    { _id: 'stage-3', status: 'pending', order_index: 2 },
  ], {
    completedStageId: 'stage-1',
    nextStageId: 'stage-2',
  })

  assert.equal(result?._id, 'stage-2')
})

test('resolveNextLearningNode falls back to the next available stage by order', () => {
  const result = resolveNextLearningNode([
    { _id: 'stage-1', status: 'completed', order_index: 0 },
    { _id: 'stage-2', status: 'pending', order_index: 1 },
    { _id: 'stage-3', status: 'pending', order_index: 2 },
  ], {
    completedStageId: 'stage-1',
  })

  assert.equal(result?._id, 'stage-2')
})

test('buildNodeTransitionMessage introduces the next node as the new learning focus', () => {
  const message = buildNodeTransitionMessage({
    topic: '量子力学',
    completedNode: { title: '态与叠加' },
    nextNode: {
      title: '测量与坍缩',
      objective: '理解测量如何改变状态描述',
      key_concepts: ['测量', '坍缩'],
      evidence_required: ['explain', 'example'],
    },
  })

  assert.match(message, /态与叠加/)
  assert.match(message, /测量与坍缩/)
  assert.match(message, /新的当前节点/)
  assert.match(message, /解释、举例/)
})

test('dedupeReviewTasks keeps one task per prompt and session', () => {
  const tasks = [
    { _id: 'first', session_id: 'session-1', prompt: '什么是叠加态？' },
    { _id: 'duplicate', session_id: 'session-1', prompt: ' 什么是叠加态？ ' },
    { _id: 'other-session', session_id: 'session-2', prompt: '什么是叠加态？' },
  ]

  assert.deepEqual(dedupeReviewTasks(tasks).map(task => task._id), ['first', 'other-session'])
})

test('resolveActiveRoadmapId prefers the URL then persisted context then fallback', () => {
  assert.equal(resolveActiveRoadmapId({
    requestedRoadmapId: 'url-roadmap',
    contextRoadmapId: 'persisted-roadmap',
    fallbackRoadmapId: 'fallback-roadmap',
  }), 'url-roadmap')

  assert.equal(resolveActiveRoadmapId({
    contextRoadmapId: 'persisted-roadmap',
    fallbackRoadmapId: 'fallback-roadmap',
  }), 'persisted-roadmap')

  assert.equal(resolveActiveRoadmapId({
    fallbackRoadmapId: 'fallback-roadmap',
  }), 'fallback-roadmap')
})

test('buildChatSearchParams keeps roadmap and stage when a session exists', () => {
  assert.equal(buildChatSearchParams({
    sessionId: 'session-1',
    roadmapId: 'roadmap-1',
    stageId: 'stage-1',
  }).toString(), 'session=session-1&roadmap=roadmap-1&stage=stage-1')
})

test('resolveActiveLearningContext keeps the persisted active roadmap ahead of a default confirmed roadmap', () => {
  const result = resolveActiveLearningContext({
    persistedContext: {
      active_roadmap_id: 'machine-roadmap',
      active_stage_id: 'machine-stage',
      active_session_id: 'machine-shell-session',
    },
    roadmaps: [
      { _id: 'quantum-roadmap', status: 'confirmed', updated_at: '2026-06-12T08:00:00.000Z' },
      { _id: 'machine-roadmap', status: 'confirmed', updated_at: '2026-06-11T08:00:00.000Z' },
    ],
    stagesByRoadmap: {
      'quantum-roadmap': [{ _id: 'quantum-stage', status: 'active', order_index: 0 }],
      'machine-roadmap': [{ _id: 'machine-stage', status: 'active', order_index: 0 }],
    },
    sessions: [
      {
        _id: 'quantum-history',
        roadmap_id: 'quantum-roadmap',
        stage_id: 'quantum-stage',
        status: 'active',
        message_count: 8,
      },
      {
        _id: 'machine-shell-session',
        roadmap_id: 'machine-roadmap',
        stage_id: 'machine-stage',
        status: 'active',
        message_count: 0,
      },
    ],
  })

  assert.deepEqual(result, {
    goalId: null,
    roadmapId: 'machine-roadmap',
    stageId: 'machine-stage',
    sessionId: 'machine-shell-session',
    roadmap: { _id: 'machine-roadmap', status: 'confirmed', updated_at: '2026-06-11T08:00:00.000Z' },
    stage: { _id: 'machine-stage', status: 'active', order_index: 0 },
    session: {
      _id: 'machine-shell-session',
      roadmap_id: 'machine-roadmap',
      stage_id: 'machine-stage',
      status: 'active',
      message_count: 0,
    },
    source: {
      roadmap: 'persisted-context',
      stage: 'persisted-context',
      session: 'persisted-context',
    },
  })
})

test('resolveActiveLearningContext ignores a stale persisted session from another roadmap', () => {
  const result = resolveActiveLearningContext({
    requestedRoadmapId: 'machine-roadmap',
    persistedContext: {
      active_roadmap_id: 'quantum-roadmap',
      active_stage_id: 'quantum-stage',
      active_session_id: 'quantum-history',
    },
    roadmaps: [
      { _id: 'quantum-roadmap', status: 'confirmed' },
      { _id: 'machine-roadmap', status: 'confirmed' },
    ],
    stagesByRoadmap: {
      'machine-roadmap': [{ _id: 'machine-stage', status: 'active', order_index: 0 }],
    },
    sessions: [
      {
        _id: 'quantum-history',
        roadmap_id: 'quantum-roadmap',
        stage_id: 'quantum-stage',
        status: 'active',
        message_count: 8,
      },
      {
        _id: 'machine-history',
        roadmap_id: 'machine-roadmap',
        stage_id: 'machine-stage',
        status: 'active',
        message_count: 6,
      },
    ],
  })

  assert.equal(result.roadmapId, 'machine-roadmap')
  assert.equal(result.stageId, 'machine-stage')
  assert.equal(result.sessionId, 'machine-history')
  assert.equal(result.source.roadmap, 'url')
  assert.equal(result.source.session, 'resume-candidate')
})
