// Adapted from Curator: frontend/src/lib/learning-domain.js
export const XP_PER_LEVEL = 1000

const asNumber = (value, fallback = 0) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const sessionTime = (session) => {
  const value = session?.updated_at || session?.updatedAt || session?.created_at || session?.createdAt || session?.started_at
  const timestamp = value ? new Date(value).getTime() : 0
  return Number.isFinite(timestamp) ? timestamp : 0
}

export const resolveArchivedRoadmapRestoreStatus = (status) => {
  return ['draft', 'confirmed', 'completed'].includes(status) ? status : 'confirmed'
}

export const buildRoadmapArchiveUpdate = (roadmap = {}, now = new Date()) => ({
  status: 'archived',
  status_before_archive: resolveArchivedRoadmapRestoreStatus(roadmap.status),
  archived_at: now,
  updated_at: now,
})

export const buildArchivedRoadmapRestoreUpdate = (roadmap = {}, now = new Date()) => ({
  status: resolveArchivedRoadmapRestoreStatus(roadmap.status_before_archive),
  status_before_archive: null,
  archived_at: null,
  restored_at: now,
  updated_at: now,
})

export const buildRoadmapSoftDeleteUpdate = (now = new Date()) => ({
  status: 'deleted',
  deleted_at: now,
  updated_at: now,
})

const isSameScope = (session, { roadmapId, stageId } = {}) => {
  if (stageId && session.stage_id !== stageId && session.current_stage_id !== stageId && session.stageId !== stageId && session.currentStageId !== stageId) return false
  if (roadmapId && session.roadmap_id !== roadmapId && session.roadmapId !== roadmapId) return false
  return true
}

const getSessionId = (session) => session?._id || session?.id || null

const getSessionMessageCount = (session, messageCountsBySessionId = {}) => {
  const sessionId = getSessionId(session)
  if (sessionId && Object.prototype.hasOwnProperty.call(messageCountsBySessionId, sessionId)) {
    return Math.max(0, asNumber(messageCountsBySessionId[sessionId]))
  }

  const storedCount = asNumber(session?.message_count ?? session?.messageCount)
  if (storedCount > 0) return storedCount
  return 0
}

export const calculateLevelProgress = (xpValue) => {
  const xp = Math.max(0, Math.floor(asNumber(xpValue)))
  const xpIntoLevel = xp % XP_PER_LEVEL

  return {
    level: Math.floor(xp / XP_PER_LEVEL) + 1,
    xpIntoLevel,
    xpForNextLevel: XP_PER_LEVEL,
    xpRemaining: XP_PER_LEVEL - xpIntoLevel,
    percentage: Math.round((xpIntoLevel / XP_PER_LEVEL) * 100),
  }
}

export const isMeaningfulSession = (session) => {
  if (!session || session.status === 'deleted') return false
  const messageCount = asNumber(session.message_count ?? session.messageCount)
  return messageCount > 0
}

export const sortConversationHistory = (sessions) => {
  return (sessions || [])
    .filter(isMeaningfulSession)
    .sort((a, b) => sessionTime(b) - sessionTime(a))
}

export const selectResumeSession = (sessions, scope = {}) => {
  const meaningful = sortConversationHistory(sessions)
  const hasScope = Boolean(scope.roadmapId || scope.stageId)
  return hasScope
    ? meaningful.find(session => isSameScope(session, scope)) || null
    : meaningful[0] || null
}

export const selectResumeSessionWithMessageCounts = (sessions, messageCountsBySessionId = {}, scope = {}) => {
  const hasScope = Boolean(scope.roadmapId || scope.stageId)
  return (sessions || [])
    .filter(session => session && session.status !== 'deleted')
    .filter(session => !hasScope || isSameScope(session, scope))
    .filter(session => getSessionMessageCount(session, messageCountsBySessionId) > 0)
    .sort((a, b) => sessionTime(b) - sessionTime(a))[0] || null
}

export const selectRoadmap = (roadmaps, requestedId) => {
  const available = (roadmaps || [])
    .filter(roadmap => roadmap && !['archived', 'deleted'].includes(roadmap.status))
    .sort((a, b) => sessionTime(b) - sessionTime(a))

  if (requestedId) {
    const requested = available.find(roadmap => roadmap._id === requestedId)
    if (requested) return requested
  }

  return available.find(roadmap => roadmap.status === 'confirmed') || available[0] || null
}

export const calculateRoadmapProgress = (stages) => {
  const totalStages = (stages || []).length
  const completedStages = (stages || []).filter(stage => stage.status === 'completed').length

  return {
    completedStages,
    totalStages,
    percentage: totalStages === 0 ? 0 : Math.round((completedStages / totalStages) * 100),
  }
}

export const resolveGoalTitle = (goal) => {
  const topic = typeof goal?.topic === 'string' ? goal.topic.trim() : ''
  const question = typeof goal?.question === 'string' ? goal.question.trim() : ''
  return topic || question || '待完善的学习主题'
}

export const resolveRoadmapTitle = (roadmap, goals) => {
  const title = typeof roadmap?.title === 'string' ? roadmap.title.trim() : ''
  if (title) return title

  const linkedGoal = (goals || []).find(goal => goal._id === roadmap?.learning_goal_id)
  return resolveGoalTitle(linkedGoal)
}

export const resolveChatTaskTopic = ({
  goal = null,
  hasScopedEntry = false,
  navTopic = '',
  roadmap = null,
  sessionTopic = '',
} = {}) => {
  const fromNav = typeof navTopic === 'string' ? navTopic.trim() : ''
  if (fromNav) return fromNav

  const fromSession = typeof sessionTopic === 'string' ? sessionTopic.trim() : ''
  if (!hasScopedEntry) return fromSession

  const fromRoadmap = roadmap ? resolveRoadmapTitle(roadmap, goal ? [goal] : []) : ''
  return fromRoadmap || fromSession
}

export const buildSessionTaskCard = ({
  sessionId,
  roadmap,
  stage,
  goal,
  existingCard = {},
  topic,
}) => {
  const resolvedTopic = topic || existingCard.topic || resolveRoadmapTitle(roadmap, goal ? [goal] : [])
  const existingCriteria = typeof existingCard.success_criteria === 'string'
    ? existingCard.success_criteria.trim()
    : ''
  const keyConcepts = stage?.tags?.length
    ? stage.tags
    : existingCard.key_concepts || goal?.key_concepts?.map(concept => concept.name || concept) || []

  return {
    session_id: sessionId,
    roadmap_id: roadmap?._id || existingCard.roadmap_id || null,
    learning_goal_id: roadmap?.learning_goal_id || existingCard.learning_goal_id || goal?._id || null,
    topic: resolvedTopic,
    objective: stage?.objective || existingCard.objective || goal?.objectives?.[0] || goal?.target_outcome || '理解核心概念',
    stage_title: stage?.title || existingCard.stage_title || resolvedTopic,
    phase: existingCard.phase || 'explore',
    question_focus: existingCard.question_focus || goal?.question || resolvedTopic,
    success_criteria: stage?.completion_criteria
      || (existingCriteria && !existingCriteria.includes('undefined') ? existingCriteria : '')
      || `能够理解和解释${resolvedTopic}的核心概念`,
    key_concepts: keyConcepts,
  }
}

export const buildStageProgression = (stages, completedStageId) => {
  const orderedStages = [...(stages || [])]
    .sort((a, b) => asNumber(a.order_index) - asNumber(b.order_index))
  const completedIndex = orderedStages.findIndex(stage => stage._id === completedStageId && stage.status === 'active')

  if (completedIndex === -1) {
    return {
      completedStageId: null,
      nextStageId: null,
      roadmapCompleted: false,
    }
  }

  const nextStage = orderedStages
    .slice(completedIndex + 1)
    .find(stage => stage.status !== 'completed')

  return {
    completedStageId,
    nextStageId: nextStage?._id || null,
    roadmapCompleted: !nextStage,
  }
}

export const resolveNextLearningNode = (stages = [], progression = {}) => {
  const orderedStages = [...(stages || [])]
    .filter(stage => stage && stage.status !== 'deleted')
    .sort((a, b) => asNumber(a.order_index ?? a.orderIndex) - asNumber(b.order_index ?? b.orderIndex))

  if (progression.nextStageId) {
    const explicitNext = orderedStages.find(stage => (
      stage._id === progression.nextStageId || stage.id === progression.nextStageId
    ))
    if (explicitNext) return explicitNext
  }

  const completedIndex = orderedStages.findIndex(stage => (
    stage._id === progression.completedStageId || stage.id === progression.completedStageId
  ))
  if (completedIndex >= 0) {
    return orderedStages
      .slice(completedIndex + 1)
      .find(stage => !['completed', 'deleted'].includes(stage.status)) || null
  }

  return orderedStages.find(stage => stage.status === 'active')
    || orderedStages.find(stage => !['completed', 'deleted'].includes(stage.status))
    || null
}

const evidenceLabels = {
  explain: '解释',
  example: '举例',
  compare: '比较',
  transfer: '迁移',
}

const getNodeTitle = (node = {}) => node.title || node.stage_title || node.stageTitle || '学习节点'

const getNodeConcepts = (node = {}) => {
  const concepts = node.key_concepts || node.keyConcepts || node.tags || []
  return Array.isArray(concepts) ? concepts.filter(Boolean) : []
}

const formatEvidence = (node = {}) => {
  const evidence = node.evidence_required || node.evidenceRequired || ['explain', 'example']
  return (Array.isArray(evidence) ? evidence : ['explain', 'example'])
    .map(item => evidenceLabels[item] || item)
    .filter(Boolean)
    .join('、')
}

export const buildNodeTransitionMessage = ({
  completedNode = null,
  nextNode = null,
  topic = '',
} = {}) => {
  const completedTitle = getNodeTitle(completedNode)
  const nextTitle = getNodeTitle(nextNode)
  const objective = nextNode?.objective || nextNode?.description || '完成这个节点的核心理解'
  const concepts = getNodeConcepts(nextNode)
  const conceptText = concepts.length > 0 ? concepts.slice(0, 5).join('、') : nextTitle
  const evidenceText = formatEvidence(nextNode)

  return `已完成「${completedTitle}」。现在自动进入新的当前节点：「${nextTitle}」。

### 新的当前节点
- 主题：${topic || nextTitle}
- 目标：${objective}
- 关键概念：${conceptText}
- 完成证据：${evidenceText}

先给自己一轮自主学习时间：把这个节点当成接下来对话的边界。你可以回复“我准备好了”，或用一句话写下你现在对「${nextTitle}」的直觉；下一轮我会围绕这个节点继续。`
}

export const dedupeReviewTasks = (tasks) => {
  const seen = new Set()

  return (tasks || []).filter(task => {
    const content = String(task.prompt || task.concept || task._id || '').trim().replace(/\s+/g, ' ')
    const key = `${task.session_id || ''}:${content}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export const resolveActiveRoadmapId = ({
  requestedRoadmapId,
  contextRoadmapId,
  fallbackRoadmapId,
} = {}) => {
  return requestedRoadmapId || contextRoadmapId || fallbackRoadmapId || null
}

export const buildChatSearchParams = ({
  sessionId,
  roadmapId,
  stageId,
} = {}) => {
  const params = new URLSearchParams()
  if (sessionId) params.set('session', sessionId)
  if (roadmapId) params.set('roadmap', roadmapId)
  if (stageId) params.set('stage', stageId)
  return params
}

const findById = (items, id) => {
  if (!id) return null
  return (items || []).find(item => item?._id === id || item?.id === id) || null
}

const getStageId = (session) => session?.stage_id || session?.current_stage_id || session?.stageId || session?.currentStageId || null

const sessionMatchesScope = (session, { roadmapId, stageId } = {}) => {
  if (!session || session.status === 'deleted') return false
  if (roadmapId && session.roadmap_id !== roadmapId && session.roadmapId !== roadmapId) return false
  const sessionStageId = getStageId(session)
  if (stageId && sessionStageId !== stageId) return false
  return true
}

const selectStageForRoadmap = ({
  stages,
  requestedStageId,
  contextStageId,
} = {}) => {
  const orderedStages = [...(stages || [])]
    .sort((a, b) => asNumber(a.order_index ?? a.orderIndex) - asNumber(b.order_index ?? b.orderIndex))

  const requested = findById(orderedStages, requestedStageId)
  if (requested) return { stage: requested, source: 'url' }

  const persisted = findById(orderedStages, contextStageId)
  if (persisted) return { stage: persisted, source: 'persisted-context' }

  return {
    stage: orderedStages.find(stage => stage.status === 'active') || orderedStages[0] || null,
    source: orderedStages.length > 0 ? 'fallback' : null,
  }
}

const selectExplicitSession = ({
  sessions,
  sessionId,
  roadmapId,
  stageId,
} = {}) => {
  const session = findById(sessions, sessionId)
  return sessionMatchesScope(session, { roadmapId, stageId }) ? session : null
}

export const resolveActiveLearningContext = ({
  requestedRoadmapId,
  requestedStageId,
  requestedSessionId,
  persistedContext = {},
  roadmaps = [],
  stagesByRoadmap = {},
  sessions = [],
} = {}) => {
  const availableRoadmaps = (roadmaps || [])
    .filter(roadmap => roadmap && !['archived', 'deleted'].includes(roadmap.status))
  let roadmap = findById(availableRoadmaps, requestedRoadmapId)
  let roadmapSource = roadmap ? 'url' : null

  if (!roadmap) {
    roadmap = findById(availableRoadmaps, persistedContext?.active_roadmap_id)
    roadmapSource = roadmap ? 'persisted-context' : null
  }

  if (!roadmap) {
    roadmap = selectRoadmap(availableRoadmaps)
    roadmapSource = roadmap ? 'fallback' : null
  }

  const roadmapId = roadmap?._id || roadmap?.id || null
  const { stage, source: stageSource } = selectStageForRoadmap({
    stages: roadmapId ? stagesByRoadmap[roadmapId] : [],
    requestedStageId,
    contextStageId: persistedContext?.active_stage_id,
  })
  const stageId = stage?._id || stage?.id || null

  let session = selectExplicitSession({
    sessions,
    sessionId: requestedSessionId,
    roadmapId,
    stageId,
  })
  let sessionSource = session ? 'url' : null

  if (!session) {
    session = selectExplicitSession({
      sessions,
      sessionId: persistedContext?.active_session_id,
      roadmapId,
      stageId,
    })
    sessionSource = session ? 'persisted-context' : null
  }

  if (!session) {
    session = selectResumeSession(sessions, { roadmapId, stageId })
    sessionSource = session ? 'resume-candidate' : null
  }

  return {
    goalId: roadmap?.learning_goal_id || null,
    roadmapId,
    stageId,
    sessionId: session?._id || session?.id || null,
    roadmap,
    stage,
    session,
    source: {
      roadmap: roadmapSource,
      stage: stageSource,
      session: sessionSource,
    },
  }
}
