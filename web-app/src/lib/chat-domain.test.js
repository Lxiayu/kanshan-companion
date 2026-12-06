// Adapted from Curator: frontend/src/lib/chat-domain.test.js
import test from 'node:test'
import assert from 'node:assert/strict'

import {
  buildEditedConversation,
  buildChatInitKey,
  buildRegeneratedConversation,
  buildReviewGenerationErrorMessage,
  shouldSubmitChatInput,
  buildVisibleMessages,
  buildWelcomeMessage,
  canEditMessage,
  canRegenerateMessage,
  buildSessionMessageQueries,
  buildSessionWeaknessProfile,
  countRealSessionMessages,
  mergeSessionMessageQueryResults,
  getLastUserMessage,
  hasRealSessionContent,
  normalizeSessionMessages,
  resolveRestoredChatState,
} from './chat-domain.js'

test('normalizeSessionMessages maps CloudBase ai sender to assistant and filters deleted branches', () => {
  const records = [
    { _id: '3', sender: 'ai', role: 'assistant', content: '已作废', status: 'deleted', created_at: '2026-06-04T10:02:00.000Z' },
    { _id: '2', sender: 'ai', role: 'assistant', content: '回答', created_at: '2026-06-04T10:01:00.000Z' },
    { _id: '1', sender: 'user', content: '问题', created_at: '2026-06-04T10:00:00.000Z' },
  ]

  assert.deepEqual(normalizeSessionMessages(records).map(message => [message.id, message.role, message.content]), [
    ['1', 'user', '问题'],
    ['2', 'assistant', '回答'],
  ])
})

test('buildVisibleMessages only uses welcome fallback when no persisted messages exist', () => {
  const welcome = buildWelcomeMessage({ topic: '机器学习', id: 'welcome-fixed' })

  assert.deepEqual(buildVisibleMessages([], welcome), [welcome])
  assert.equal(buildVisibleMessages([{ _id: '1', sender: 'user', content: '继续', created_at: '2026-06-04T10:00:00.000Z' }], welcome).length, 1)
  assert.equal(buildVisibleMessages([{ _id: '1', sender: 'user', content: '继续', created_at: '2026-06-04T10:00:00.000Z' }], welcome)[0].content, '继续')
})

test('mergeSessionMessageQueryResults keeps fallback session_id records when an earlier query is empty', () => {
  const records = mergeSessionMessageQueryResults([
    { data: [] },
    {
      data: [
        { _id: '2', sender: 'ai', content: '回答', created_at: '2026-06-04T10:01:00.000Z' },
        { _id: '1', sender: 'user', content: '问题', created_at: '2026-06-04T10:00:00.000Z' },
      ],
    },
  ])

  assert.deepEqual(records.map(record => record._id), ['1', '2'])
})

test('buildSessionMessageQueries scopes browser history reads to the current user', () => {
  assert.deepEqual(buildSessionMessageQueries('session-1', 'user-1'), [
    { session_id: 'session-1', user_id: 'user-1' },
    { sessionId: 'session-1', user_id: 'user-1' },
  ])
})

test('buildSessionMessageQueries can include legacy message shapes after session ownership is known', () => {
  assert.deepEqual(buildSessionMessageQueries('session-1', 'user-1', { includeLegacy: true }), [
    { session_id: 'session-1', user_id: 'user-1' },
    { sessionId: 'session-1', user_id: 'user-1' },
    { session_id: 'session-1', userId: 'user-1' },
    { sessionId: 'session-1', userId: 'user-1' },
    { session_id: 'session-1' },
    { sessionId: 'session-1' },
  ])
})

test('resolveRestoredChatState restores progress from the latest persisted assistant message', () => {
  const state = resolveRestoredChatState({
    session: {
      phase: 'explain',
      understanding_level: 0,
    },
    messages: [
      { _id: 'u1', role: 'user', content: '我准备好了', phase: 'explain', created_at: '2026-06-22T10:00:00.000Z' },
      { _id: 'a1', role: 'assistant', content: '继续', phase: 'example', understandingLevel: 0.52, created_at: '2026-06-22T10:01:00.000Z' },
    ],
  })

  assert.deepEqual(state, {
    phase: 'example',
    understandingLevel: 0.52,
  })
})

test('resolveRestoredChatState ignores welcome placeholders when restoring progress', () => {
  const state = resolveRestoredChatState({
    session: {
      phase: 'compare',
      understanding_level: 0.64,
    },
    messages: [
      {
        id: 'welcome-session-1',
        role: 'assistant',
        content: '欢迎回来',
        phase: 'explain',
        understandingLevel: 0.1,
        metadata: { type: 'welcome' },
      },
    ],
  })

  assert.deepEqual(state, {
    phase: 'compare',
    understandingLevel: 0.64,
  })
})

test('hasRealSessionContent counts legacy user messages but excludes welcome and empty records', () => {
  const records = [
    {
      _id: 'welcome-1',
      sender: 'ai',
      content: '欢迎',
      metadata: { type: 'welcome' },
      created_at: '2026-06-22T10:00:00.000Z',
    },
    {
      _id: 'empty-user',
      sender: 'user',
      content: '   ',
      created_at: '2026-06-22T10:01:00.000Z',
    },
    {
      _id: 'legacy-user',
      sender: 'user',
      content: '我准备好了',
      created_at: '2026-06-22T10:02:00.000Z',
    },
  ]

  assert.equal(hasRealSessionContent(records), true)
  assert.equal(countRealSessionMessages(records), 1)
})

test('buildEditedConversation rewinds the target user message and all later messages', () => {
  const messages = [
    { id: 'm1', role: 'assistant', content: '欢迎' },
    { id: 'm2', role: 'user', content: '旧问题' },
    { id: 'm3', role: 'assistant', content: '旧回答' },
  ]

  const result = buildEditedConversation(messages, 'm2')

  assert.deepEqual(result.keptMessages.map(message => message.id), ['m1'])
  assert.deepEqual(result.removedMessages.map(message => message.id), ['m2', 'm3'])
  assert.equal(result.editableMessage.content, '旧问题')
})

test('canEditMessage only allows the latest user turn while idle', () => {
  const messages = [
    { id: 'u1', role: 'user', content: '早期问题' },
    { id: 'a1', role: 'assistant', content: '回答' },
    { id: 'u2', role: 'user', content: '最新问题' },
  ]

  assert.equal(getLastUserMessage(messages).id, 'u2')
  assert.equal(canEditMessage(messages, messages[0]), false)
  assert.equal(canEditMessage(messages, messages[2]), true)
  assert.equal(canEditMessage(messages, messages[2], { isThinking: true }), false)
})

test('buildChatInitKey changes when the routed session changes', () => {
  assert.equal(buildChatInitKey({
    sessionId: 'session-1',
    roadmapId: 'roadmap-1',
    stageId: 'stage-1',
  }), 'session-1|roadmap-1|stage-1|')

  assert.notEqual(
    buildChatInitKey({ sessionId: 'session-1', roadmapId: 'roadmap-1' }),
    buildChatInitKey({ sessionId: 'session-2', roadmapId: 'roadmap-1' }),
  )
})

test('shouldSubmitChatInput ignores Enter while IME composition is active', () => {
  assert.equal(shouldSubmitChatInput({
    key: 'Enter',
    shiftKey: false,
    nativeEvent: { isComposing: true },
  }), false)

  assert.equal(shouldSubmitChatInput({
    key: 'Enter',
    shiftKey: false,
    isComposing: true,
  }), false)

  assert.equal(shouldSubmitChatInput({
    key: 'Enter',
    shiftKey: false,
    nativeEvent: { isComposing: false },
  }), true)
})

test('canRegenerateMessage only allows the latest real assistant response', () => {
  const messages = [
    buildWelcomeMessage({ id: 'welcome-1', topic: '机器学习' }),
    { id: 'u1', role: 'user', content: '什么是监督学习？' },
    { id: 'a1', role: 'assistant', content: '旧回答' },
  ]

  assert.equal(canRegenerateMessage(messages, messages[0]), false)
  assert.equal(canRegenerateMessage(messages, messages[2]), true)
  assert.equal(canRegenerateMessage(messages, messages[2], { isThinking: true }), false)
})

test('buildRegeneratedConversation removes the target assistant response and keeps the source user turn', () => {
  const messages = [
    { id: 'u1', role: 'user', content: '什么是监督学习？', dbId: 'user-db-1' },
    { id: 'a1', role: 'assistant', content: '旧回答', dbId: 'assistant-db-1' },
  ]

  const result = buildRegeneratedConversation(messages, 'a1')

  assert.deepEqual(result.keptMessages.map(message => message.id), ['u1'])
  assert.deepEqual(result.removedMessages.map(message => message.id), ['a1'])
  assert.equal(result.sourceUserMessage.id, 'u1')
  assert.equal(result.targetAssistantMessage.id, 'a1')
})

test('buildReviewGenerationErrorMessage gives a visible retry-oriented message', () => {
  assert.equal(
    buildReviewGenerationErrorMessage(new Error('quota exceeded')),
    '复习内容生成失败：quota exceeded。请稍后重试，或先进入复习页查看已有卡片。',
  )
  assert.equal(
    buildReviewGenerationErrorMessage(null),
    '复习内容生成失败：未知错误。请稍后重试，或先进入复习页查看已有卡片。',
  )
})

test('buildWelcomeMessage opens a routed knowledge node instead of a generic topic', () => {
  const message = buildWelcomeMessage({
    topic: '量子力学',
    node: {
      title: '态与叠加',
      objective: '能解释一个系统为何可以处于状态组合',
      key_concepts: ['态', '叠加', '概率幅'],
      evidence_required: ['explain', 'example'],
    },
    id: 'welcome-node',
  })

  assert.equal(message.id, 'welcome-node')
  assert.equal(message.metadata.type, 'node_welcome')
  assert.match(message.content, /当前节点/)
  assert.match(message.content, /态与叠加/)
  assert.match(message.content, /解释、举例/)
  assert.match(message.content, /先阅读/)
  assert.match(message.content, /自主学习/)
  assert.doesNotMatch(message.content, /当你听到/)
  assert.doesNotMatch(message.content, /你会怎样解释/)
})

test('buildWelcomeMessage tells legacy nodes the default evidence gate', () => {
  const message = buildWelcomeMessage({
    topic: '量子力学',
    node: {
      title: '波函数',
      objective: '理解波函数承载的状态信息',
      key_concepts: ['波函数', '概率幅'],
    },
    id: 'welcome-legacy-node',
  })

  assert.match(message.content, /解释、举例/)
})

test('buildSessionWeaknessProfile extracts struggle signals from both message shapes', () => {
  const messages = [
    { role: 'user', content: '我觉得...', phase: 'explain' },
    { role: 'user', content: '我还是没懂', request_type: 'still-confused', phase: 'explain' },
    { role: 'assistant', content: '...', phase: 'explain' },
    { role: 'assistant', content: '换个讲法', metadata: { source: 'alternate_explanation' }, phase: 'example' },
    { role: 'user', content: '请给我一个提示', metadata: { requestType: 'hint' }, phase: 'example' },
    { role: 'user', content: '还是不太懂', request_type: 'still-confused', phase: 'compare' },
  ]

  const profile = buildSessionWeaknessProfile(messages)

  assert.equal(profile.weaknesses.length, 3)
  assert.ok(profile.weaknesses[0].includes('仍然困惑') || profile.weaknesses[0].includes('仍感到困惑'))
  assert.ok(profile.weaknesses.some(text => text.includes('出现 2 次')))
  assert.ok(profile.weaknesses.some(text => text.includes('换一种讲法')))
  // phaseDistribution：explain 3 / example 2 / compare 1 = 6
  assert.ok(Math.abs(profile.phaseDistribution.explain - 0.5) < 1e-9)
  assert.ok(Math.abs(profile.phaseDistribution.compare - 1 / 6) < 1e-9)
})

test('buildSessionWeaknessProfile returns empty profile when there is no struggle signal', () => {
  const profile = buildSessionWeaknessProfile([
    { role: 'user', content: '向量是有方向的量', phase: 'explain' },
    { role: 'assistant', content: '很好', phase: 'explain' },
  ])

  assert.deepEqual(profile.weaknesses, [])
  assert.deepEqual(profile.phaseDistribution, { explain: 1, example: 0, compare: 0, transfer: 0 })
})

test('buildSessionWeaknessProfile tolerates empty or malformed input', () => {
  assert.deepEqual(buildSessionWeaknessProfile([]), { weaknesses: [], phaseDistribution: {} })
  assert.deepEqual(buildSessionWeaknessProfile(null), { weaknesses: [], phaseDistribution: {} })
  assert.deepEqual(buildSessionWeaknessProfile([{ role: 'assistant' }, 42, null].filter(Boolean)).weaknesses, [])
})

test('quick action user message builder mirrors backend persisted text', async () => {
  const { buildQuickActionUserMessage, QUICK_ACTION_USER_MESSAGES } = await import('../lib/chat-domain.js')

  const echo = buildQuickActionUserMessage('still-confused')
  assert.equal(echo.role, 'user')
  assert.equal(echo.content, '我还是没懂')
  assert.equal(echo.metadata.requestType, 'still-confused')
  assert.equal(echo.status, 'active')
  assert.ok(echo.id.startsWith('quick-still-confused-'))

  // 与 ai.js 发送给后端的文本同源同值（P0-3 落库与 P1 回显一致性）
  assert.equal(QUICK_ACTION_USER_MESSAGES.hint, '请给我一个提示')
  assert.equal(QUICK_ACTION_USER_MESSAGES['re-explanation'], '请用另一种方式重新讲解')
  assert.equal(QUICK_ACTION_USER_MESSAGES['alternate-explanation'], '换个方式讲')

  // 未知类型返回 null（regenerate 等不回显）
  assert.equal(buildQuickActionUserMessage('regenerate'), null)
  assert.equal(buildQuickActionUserMessage('nonsense'), null)
})
