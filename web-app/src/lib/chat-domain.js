// Adapted from Curator: frontend/src/lib/chat-domain.js
const toTimestamp = (value) => {
  if (!value) return 0
  const timestamp = new Date(value).getTime()
  return Number.isFinite(timestamp) ? timestamp : 0
}

const getMessageId = (record = {}) => record._id || record.id

const toFiniteNumber = (value) => {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

const PLACEHOLDER_MESSAGE_TYPES = new Set(['welcome', 'node_welcome', 'node_transition'])

const getMessageContent = (record = {}) => (
  typeof record.content === 'string' ? record.content.trim() : ''
)

const isPlaceholderSessionMessage = (record = {}) => {
  const id = String(getMessageId(record) || '')
  return PLACEHOLDER_MESSAGE_TYPES.has(record.metadata?.type)
    || id === 'welcome'
    || id.startsWith('welcome-')
}

export const isActiveSessionMessageRecord = (record) => {
  return Boolean(record)
    && record.status !== 'deleted'
    && !record.deleted_at
    && !record.deletedAt
}

export const sortSessionMessageRecords = (records = []) => {
  return [...records].sort((a, b) => {
    const aTime = toTimestamp(a.created_at || a.createdAt)
    const bTime = toTimestamp(b.created_at || b.createdAt)
    if (aTime !== bTime) return aTime - bTime
    return String(getMessageId(a) || '').localeCompare(String(getMessageId(b) || ''))
  })
}

export const mergeSessionMessageQueryResults = (results = []) => {
  const seen = new Set()
  const records = []

  for (const result of results) {
    const data = Array.isArray(result) ? result : result?.data
    if (!Array.isArray(data)) continue

    for (const record of data) {
      if (!isActiveSessionMessageRecord(record)) continue
      const id = getMessageId(record)
      const dedupeKey = id || `${record.session_id || record.sessionId || ''}:${record.created_at || record.createdAt || ''}:${record.content || ''}`
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)
      records.push(record)
    }
  }

  return sortSessionMessageRecords(records)
}

export const buildSessionMessageQueries = (sessionId, userId, { includeLegacy = false } = {}) => {
  if (!sessionId || !userId) return []
  const scopedQueries = [
    { session_id: sessionId, user_id: userId },
    { sessionId: sessionId, user_id: userId },
  ]
  if (!includeLegacy) return scopedQueries

  return [
    ...scopedQueries,
    { session_id: sessionId, userId: userId },
    { sessionId: sessionId, userId: userId },
    { session_id: sessionId },
    { sessionId: sessionId },
  ]
}

export const normalizeMessageRole = (message) => {
  const role = message?.role || message?.sender
  const sender = message?.sender || message?.role
  if (role === 'assistant' || role === 'ai' || sender === 'assistant' || sender === 'ai') return 'assistant'
  if (role === 'user' || sender === 'user') return 'user'
  if (role === 'system' || sender === 'system') return 'system'
  return role || sender || 'assistant'
}

export const isRealSessionMessage = (record = {}) => {
  if (!isActiveSessionMessageRecord(record)) return false
  if (!getMessageContent(record)) return false
  if (isPlaceholderSessionMessage(record)) return false
  return ['assistant', 'user'].includes(normalizeMessageRole(record))
}

export const countRealSessionMessages = (records = []) => {
  return normalizeSessionMessages(records).filter(isRealSessionMessage).length
}

export const hasRealSessionContent = (records = []) => countRealSessionMessages(records) > 0

// —— 快捷操作用户消息的单一来源 ——
// 后端（ai.js 发送）与前端本地回显共用同一份文本，保证「当次会话看到的」
// 与「服务端落库的」逐字一致（P0-3 落库 + P1 回显补齐）
export const QUICK_ACTION_USER_MESSAGES = {
  hint: '请给我一个提示',
  're-explanation': '请用另一种方式重新讲解',
  'still-confused': '我还是没懂',
  'alternate-explanation': '换个方式讲',
}

export const buildQuickActionUserMessage = (requestType) => {
  const content = QUICK_ACTION_USER_MESSAGES[requestType]
  if (!content) return null
  return {
    id: `quick-${requestType}-${Date.now()}`,
    dbId: null,
    role: 'user',
    content,
    status: 'active',
    createdAt: new Date().toISOString(),
    metadata: { requestType },
  }
}

// —— P0-5：会话挣扎画像（weaknesses / phaseDistribution 的生产端）——
// 数据来源两种形态：① 后端已落库的快捷操作用户消息（request_type）；
// ② 前端本地追加的导师消息（metadata.source）。两者都计一次挣扎信号。
const STRUGGLE_SIGNALS = {
  'still-confused': '对当前概念仍感到困惑，需要退回更基础的讲解',
  still_confused: '对当前概念仍感到困惑，需要退回更基础的讲解',
  hint: '需要提示才能推进，独立解题证据不足',
  're-explanation': '要求重新讲解，上一轮讲解未能吸收',
  re_explanation: '要求重新讲解，上一轮讲解未能吸收',
  'alternate-explanation': '要求换一种讲法，当前表征方式不适合',
  alternate_explanation: '要求换一种讲法，当前表征方式不适合',
}

const resolveStruggleSignal = (message) => {
  const requestType = message?.request_type || message?.metadata?.requestType
  if (requestType && STRUGGLE_SIGNALS[requestType]) return requestType
  const source = message?.metadata?.source
  if (source && STRUGGLE_SIGNALS[source]) return source
  return null
}

export const buildSessionWeaknessProfile = (messages = []) => {
  const struggleCounts = new Map()
  const phaseCounts = { explain: 0, example: 0, compare: 0, transfer: 0 }

  for (const message of Array.isArray(messages) ? messages : []) {
    const signal = resolveStruggleSignal(message)
    if (signal) {
      struggleCounts.set(signal, (struggleCounts.get(signal) || 0) + 1)
    }
    const phase = message?.phase
    if (phase && phase in phaseCounts) phaseCounts[phase] += 1
  }

  const weaknesses = Array.from(struggleCounts.entries())
    .map(([signal, count]) => {
      const description = STRUGGLE_SIGNALS[signal]
      return count > 1 ? `${description}（本会话出现 ${count} 次）` : description
    })

  const totalPhases = Object.values(phaseCounts).reduce((sum, value) => sum + value, 0)
  const phaseDistribution = totalPhases === 0
    ? {}
    : Object.fromEntries(Object.entries(phaseCounts).map(([key, value]) => [key, value / totalPhases]))

  return { weaknesses, phaseDistribution }
}

export const normalizeSessionMessages = (records = []) => {
  return mergeSessionMessageQueryResults([records])
    .map(record => ({
      id: getMessageId(record),
      dbId: getMessageId(record),
      role: normalizeMessageRole(record),
      content: record.content || '',
      phase: record.phase || null,
      status: record.status || 'active',
      createdAt: record.created_at || record.createdAt || null,
      understandingLevel: toFiniteNumber(record.understanding_level ?? record.understandingLevel),
      metadata: record.metadata || {},
    }))
}

export const resolveRestoredChatState = ({
  session = {},
  messages = [],
  fallbackPhase = 'explain',
} = {}) => {
  const normalizedMessages = normalizeSessionMessages(messages)
  const restorableMessages = normalizedMessages.filter(isRealSessionMessage)
  let phase = session.phase || fallbackPhase
  let understandingLevel = toFiniteNumber(session.understanding_level ?? session.understandingLevel) ?? 0

  for (let index = restorableMessages.length - 1; index >= 0; index -= 1) {
    const message = restorableMessages[index]
    if (message.phase) {
      phase = message.phase
      break
    }
  }

  for (let index = restorableMessages.length - 1; index >= 0; index -= 1) {
    const value = toFiniteNumber(restorableMessages[index]?.understandingLevel)
    if (value !== null) {
      understandingLevel = value
      break
    }
  }

  return {
    phase,
    understandingLevel,
  }
}

export const buildVisibleMessages = (records, fallbackWelcome) => {
  const messages = normalizeSessionMessages(records)
  if (messages.length > 0) return messages
  return fallbackWelcome ? [fallbackWelcome] : []
}

export const getLastUserMessage = (messages = []) => {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]?.role === 'user') return messages[index]
  }
  return null
}

export const getLastAssistantMessage = (messages = []) => {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]?.role === 'assistant' && messages[index]?.metadata?.type !== 'welcome') {
      return messages[index]
    }
  }
  return null
}

export const canEditMessage = (messages = [], message, { isThinking = false, isSessionComplete = false } = {}) => {
  if (!message || message.role !== 'user' || isThinking || isSessionComplete) return false
  return getLastUserMessage(messages)?.id === message.id
}

export const buildEditedConversation = (messages = [], messageId) => {
  const index = messages.findIndex(message => message.id === messageId)
  if (index === -1) {
    return {
      editableMessage: null,
      keptMessages: messages,
      removedMessages: [],
    }
  }

  return {
    editableMessage: messages[index],
    keptMessages: messages.slice(0, index),
    removedMessages: messages.slice(index),
  }
}

export const canRegenerateMessage = (messages = [], message, { isThinking = false, isSessionComplete = false } = {}) => {
  if (!message || message.role !== 'assistant' || isThinking || isSessionComplete) return false
  if (message.metadata?.type === 'welcome') return false
  return getLastAssistantMessage(messages)?.id === message.id
}

export const buildRegeneratedConversation = (messages = [], assistantMessageId) => {
  const index = messages.findIndex(message => message.id === assistantMessageId)
  if (index === -1 || messages[index]?.role !== 'assistant') {
    return {
      targetAssistantMessage: null,
      sourceUserMessage: null,
      keptMessages: messages,
      removedMessages: [],
    }
  }

  let sourceUserMessage = null
  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    if (messages[cursor]?.role === 'user') {
      sourceUserMessage = messages[cursor]
      break
    }
  }

  return {
    targetAssistantMessage: messages[index],
    sourceUserMessage,
    keptMessages: messages.slice(0, index),
    removedMessages: messages.slice(index),
  }
}

export const buildChatInitKey = ({
  sessionId = '',
  roadmapId = '',
  stageId = '',
  newFlag = '',
} = {}) => {
  return [sessionId || '', roadmapId || '', stageId || '', newFlag || ''].join('|')
}

export const shouldSubmitChatInput = (event = {}) => {
  if (event.key !== 'Enter' || event.shiftKey) return false
  return event.isComposing !== true && event.nativeEvent?.isComposing !== true
}

export const buildReviewGenerationErrorMessage = (error) => {
  const message = error?.message || String(error || '').trim() || '未知错误'
  return `复习内容生成失败：${message}。请稍后重试，或先进入复习页查看已有卡片。`
}

const evidenceLabels = {
  explain: '解释',
  example: '举例',
  compare: '比较',
  transfer: '迁移',
}

const getNodeConcepts = (node = {}, fallbackConcepts = []) => {
  const concepts = node.key_concepts || node.keyConcepts || fallbackConcepts
  return Array.isArray(concepts) ? concepts.filter(Boolean) : []
}

const DEFAULT_EVIDENCE_REQUIRED = ['explain', 'example']

const formatEvidenceRequirements = (node = {}) => {
  const requirements = node.evidence_required || node.evidenceRequired || DEFAULT_EVIDENCE_REQUIRED
  return (Array.isArray(requirements) ? requirements : DEFAULT_EVIDENCE_REQUIRED)
    .map(item => evidenceLabels[item] || item)
    .filter(Boolean)
    .join('、')
}

export const buildWelcomeMessage = ({ topic, concepts = [], node = null, id = 'welcome' } = {}) => {
  if (node) {
    const nodeTitle = node.title || node.stage_title || node.stageTitle || topic || '当前学习节点'
    const objective = node.objective || node.description || '完成当前节点的核心理解'
    const nodeConcepts = getNodeConcepts(node, concepts)
    const conceptStr = nodeConcepts.length > 0
      ? nodeConcepts.slice(0, 5).join('、')
      : '本轮会聚焦这个节点的核心概念。'
    const evidenceStr = formatEvidenceRequirements(node)
    const primaryConcept = nodeConcepts[0] || nodeTitle
    const secondaryConcept = nodeConcepts[1] || '相关现象'

    return {
      id,
      role: 'assistant',
      content: `我们进入「${topic || nodeTitle}」路线图里的当前节点：${nodeTitle}。\n\n目标：${objective}\n\n先阅读这一小节，给自己一轮自主学习时间：\n\n1. 核心知识：这个节点主要处理「${conceptStr}」。先把它理解成当前路线里的一个可掌握单元，而不是孤立名词。\n2. 学习边界：这一轮只围绕「${nodeTitle}」展开，暂时不跳到节点外的新主题。\n3. 直观例子：如果把「${primaryConcept}」看作主要对象，那么「${secondaryConcept}」就是帮助你观察它的切入点。\n\n完成这个节点前，我会主要确认你的「${evidenceStr}」证据。你可以先消化上面的内容，然后回复“我准备好了”，或用一句话写下你刚抓住的重点；下一轮我再用一个小问题帮你巩固。`,
      metadata: { type: 'node_welcome' },
    }
  }

  if (topic) {
    const conceptStr = concepts.length > 0 ? `（涉及：${concepts.slice(0, 3).join('、')}等核心概念）` : ''
    return {
      id,
      role: 'assistant',
      content: `你好！欢迎来到「${topic}」的学习之旅${conceptStr}。\n\n我们会采用“先讲授、再检查、再迁移”的节奏：我先给你可消化的知识输入，再用少量问题帮你巩固，而不是全程追问。\n\n先阅读这张起步地图：\n1. 先建立主题的核心概念。\n2. 再用例子把概念落地。\n3. 最后做比较和迁移，确认你真的会用。\n\n你可以先回复“我准备好了”，我会从第一个知识点开始。`,
      metadata: { type: 'welcome' },
    }
  }

  return {
    id,
    role: 'assistant',
    content: '你好！欢迎开始新的学习旅程。\n\n你想学习什么？请告诉我你想深入理解的概念或问题，我会引导你一步步掌握它。',
    metadata: { type: 'welcome' },
  }
}
