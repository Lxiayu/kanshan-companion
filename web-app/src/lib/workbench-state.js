import { getLearningStage, LEARNING_STAGES } from '../../../shared/learning-path.js'
import { normalizeProfile } from './profile-web.js'

export function createDefaultNodes() {
  const now = new Date().toISOString()
  const nodes = []
  let order = 0
  LEARNING_STAGES.forEach((stage) => {
    const stageNodes = Array.isArray(stage.nodes) && stage.nodes.length > 0
      ? stage.nodes
      : [{ id: stage.id, title: `${stage.level} ${stage.title}`, objective: stage.summary, keyConcepts: stage.goals }]
    stageNodes.forEach((node, nodeIndex) => {
      order += 1
      nodes.push({
        _id: node.id,
        id: node.id,
        roadmap_id: 'ai-learning-path',
        title: nodeIndex === 0 ? `${stage.level} ${node.title}` : `${stage.level} · ${node.title}`,
        objective: node.objective,
        key_concepts: node.keyConcepts,
        order_index: order,
        status: order === 1 ? 'active' : 'pending',
        prerequisite_node_ids: order === 1 ? [] : [nodes[nodes.length - 1]._id],
        evidence_required: ['explain', 'example'],
        evidence_collected: {},
        mastery_cap: 1,
        review_trigger: nodeIndex === stageNodes.length - 1,
        node_type: 'knowledge',
        stage_id: stage.id,
        canvas_position: { x: 120 + (order - 1) * 380, y: 160 + ((order - 1) % 2) * 260 },
        created_at: now,
        updated_at: now,
      })
    })
  })
  return nodes
}

function createDefaultSessions() {
  return LEARNING_STAGES.map((stage) => ({
    _id: `session-${stage.id}`,
    roadmap_id: 'ai-learning-path',
    current_stage_id: stage.id,
    stage_id: stage.id,
    topic: 'AI 学习：从小白到大师',
    status: 'active',
    phase: 'explain',
    understanding_level: 0,
    message_count: 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }))
}

function createDefaultTaskCards() {
  return LEARNING_STAGES.map((stage) => ({
    _id: `task-${stage.id}`,
    session_id: `session-${stage.id}`,
    roadmap_id: 'ai-learning-path',
    node_id: stage.id,
    topic: 'AI 学习：从小白到大师',
    stage_title: `${stage.level} ${stage.title}`,
    objectives: stage.goals,
    key_concepts: stage.goals,
    evidence_required: ['explain', 'example'],
    evidence_collected: {},
    mastery_cap: 1,
    review_trigger: true,
  }))
}

export function createInitialWorkbench() {
  return {
    ...normalizeProfile(null),
    roadmapTitle: 'AI 学习：从小白到大师',
    roadmapDescription: '从认识 AI 能力与边界，到设计可靠的智能体与评估体系。',
    examPlans: [],
    mood: null,
    availableMinutes: 25,
    activeMission: null,
    focusStatus: 'idle',
    completedStages: [],
    understanding: {},
    cards: [],
    messages: [],
    focusSessions: [],
    activityDates: [],
    notifications: [],
    nodes: createDefaultNodes(),
    sessions: createDefaultSessions(),
    taskCards: createDefaultTaskCards(),
    reviewEvents: [],
    reflectionEvents: [],
    evidenceRecords: [],
    learningGoal: '',
    xp: 0,
  }
}

export function createDemoWorkbench(now = new Date()) {
  const base = createInitialWorkbench()
  const hoursAgo = (hours) => new Date(now.getTime() - hours * 3600000).toISOString()
  const daysAgo = (days, hour = 10) => {
    const date = new Date(now)
    date.setDate(date.getDate() - days)
    date.setHours(hour, 0, 0, 0)
    return date.toISOString()
  }
  const nodes = base.nodes.map((node) => ({
    ...node,
    status: node._id === 'ai-basics' ? 'completed' : node._id === 'clear-instructions' ? 'active' : 'pending',
    evidence_collected: node._id === 'ai-basics' ? { explain: true, example: true } : node._id === 'clear-instructions' ? { explain: true } : {},
    updated_at: hoursAgo(6),
  }))
  const sessions = base.sessions.map((session) => ({
    ...session,
    status: session.stage_id === 'ai-basics' ? 'completed' : 'active',
    understanding_level: session.stage_id === 'ai-basics' ? 0.86 : session.stage_id === 'clear-instructions' ? 0.58 : 0,
    message_count: session.stage_id === 'ai-basics' ? 2 : session.stage_id === 'clear-instructions' ? 4 : 0,
    updated_at: session.stage_id === 'clear-instructions' ? hoursAgo(1) : daysAgo(1),
  }))
  const taskCards = base.taskCards.map((card) => ({
    ...card,
    evidence_collected: card.node_id === 'ai-basics' ? { explain: true, example: true } : card.node_id === 'clear-instructions' ? { explain: true } : {},
  }))
  const basicCards = createCardsForStage('ai-basics', new Date(daysAgo(6))).map((card, index) => ({
    ...card,
    dueAt: new Date(now.getTime() + (21 - index) * 86400000).toISOString(),
    reviews: 4,
    repetitions: 4,
    streak: 3,
    lastRating: 'easy',
    masteryLevel: 'mastered',
    interval: 21,
    updatedAt: daysAgo(1),
  }))
  const instructionCards = createCardsForStage('clear-instructions', new Date(hoursAgo(8))).map((card, index) => ({
    ...card,
    dueAt: hoursAgo(index + 1),
    reviews: index === 0 ? 1 : index === 2 ? 2 : 0,
    repetitions: index === 0 ? 1 : index === 2 ? 2 : 0,
    lapses: index === 2 ? 1 : 0,
    flagged: index === 2,
    lastRating: index === 0 ? 'hard' : index === 2 ? 'again' : null,
    masteryLevel: index === 0 ? 'learning' : index === 2 ? 'review' : 'new',
    interval: index === 0 ? 1 : 0,
    updatedAt: hoursAgo(3),
  }))
  const upcomingCards = createCardsForStage('rag-workflows', new Date(now.getTime() + 86400000)).slice(0, 1).map((card) => ({
    ...card,
    masteryLevel: 'new',
  }))
  const messages = [
    { id: 'demo-chat-basics-user', role: 'user', content: 'AI 很会讲道理，但我怎么知道它是不是在编？', stageId: 'ai-basics', source: 'demo', phase: 'explain', understandingLevel: 0.4, createdAt: daysAgo(6, 20) },
    { id: 'demo-chat-basics-ai', role: 'assistant', content: '先把“说得顺”和“有依据”分开。模型擅长生成连贯文本，但关键事实仍要回到可靠来源核验。你可以先问它：这个结论来自哪里？有没有相反证据？', stageId: 'ai-basics', source: 'demo', phase: 'explain', understandingLevel: 0.86, createdAt: daysAgo(6, 20) },
    { id: 'demo-chat-instructions-user-1', role: 'user', content: '我不太理解提示词和上下文的区别，能用学习计划举个例子吗？', stageId: 'clear-instructions', source: 'demo', phase: 'explain', understandingLevel: 0.45, createdAt: hoursAgo(5) },
    { id: 'demo-chat-instructions-ai-1', role: 'assistant', content: '可以。提示词像“任务说明书”：告诉 AI 要做什么、输出成什么样；上下文像“桌上的资料”：提供背景、限制和参考信息。\n\n比如让 AI 帮我安排复习，提示词是“生成一份 20 分钟复习计划”，上下文则是“我学了 RAG、明天考试、最多看 3 页笔记”。两者一起用，结果才更贴近你的真实任务。\n\n你觉得如果只给任务、不给背景，AI 最可能在哪里猜错吗？', stageId: 'clear-instructions', source: 'demo', phase: 'explain', understandingLevel: 0.55, createdAt: hoursAgo(5), metadata: { ragMaterials: [{ id: 'demo-material-basics', type: 'review_card', title: 'L1 · 上下文', text: '上下文提供目标、背景、约束与示例，帮助模型理解当前任务并减少歧义。', answer: '任务说明书 + 桌面资料', file_name: 'AI 学习路线' }] } },
    { id: 'demo-chat-instructions-user-2', role: 'user', content: '所以提示词像任务说明书，上下文像桌面上的资料？那判断标准应该放在哪里？', stageId: 'clear-instructions', source: 'demo', phase: 'example', understandingLevel: 0.72, createdAt: hoursAgo(3) },
    { id: 'demo-chat-instructions-ai-2', role: 'assistant', content: '这个类比很准确。判断标准通常放在提示词的输出要求里，例如“每题不超过 80 字、给出依据、最后留一道自测题”。上下文则放你的水平、时间限制和已有资料。\n\n下一轮我们可以做个小练习：把“帮我总结一下”改写成包含目标、背景、约束和判断标准的指令。你愿意先试一版吗？', stageId: 'clear-instructions', source: 'demo', phase: 'example', understandingLevel: 0.78, createdAt: hoursAgo(3) },
  ]
  const focusSessions = [
    { id: 'demo-focus-1', stageId: 'ai-basics', durationSeconds: 1500, completed: true, startedAt: daysAgo(1, 10), endedAt: daysAgo(1, 10) },
    { id: 'demo-focus-2', stageId: 'clear-instructions', durationSeconds: 1080, completed: true, startedAt: daysAgo(2, 20), endedAt: daysAgo(2, 20) },
    { id: 'demo-focus-3', stageId: 'ai-basics', durationSeconds: 1920, completed: true, startedAt: daysAgo(3, 10), endedAt: daysAgo(3, 10) },
    { id: 'demo-focus-4', stageId: 'clear-instructions', durationSeconds: 720, completed: false, startedAt: daysAgo(5, 21), endedAt: daysAgo(5, 21) },
    { id: 'demo-focus-5', stageId: 'clear-instructions', durationSeconds: 1200, completed: true, startedAt: hoursAgo(4), endedAt: hoursAgo(4) },
  ].map((session) => ({ ...session, endedAt: new Date(new Date(session.startedAt).getTime() + session.durationSeconds * 1000).toISOString(), missionId: null }))
  const reviewEvents = [
    { id: 'demo-review-1', cardId: basicCards[0].id, stageId: 'ai-basics', rating: 'good', createdAt: daysAgo(1, 10) },
    { id: 'demo-review-2', cardId: basicCards[1].id, stageId: 'ai-basics', rating: 'easy', createdAt: daysAgo(2, 20) },
    { id: 'demo-review-3', cardId: basicCards[2].id, stageId: 'ai-basics', rating: 'hard', createdAt: daysAgo(3, 10) },
    { id: 'demo-review-4', cardId: instructionCards[0].id, stageId: 'clear-instructions', rating: 'again', createdAt: daysAgo(4, 21) },
    { id: 'demo-review-5', cardId: instructionCards[0].id, stageId: 'clear-instructions', rating: 'good', createdAt: daysAgo(1, 20) },
    { id: 'demo-review-6', cardId: instructionCards[2].id, stageId: 'clear-instructions', rating: 'hard', createdAt: hoursAgo(3) },
  ]
  const reflectionEvents = [
    { id: 'demo-reflection-1', stageId: 'ai-basics', understandingLevel: 0.86, completed: true, createdAt: daysAgo(1, 10) },
    { id: 'demo-reflection-2', stageId: 'clear-instructions', understandingLevel: 0.58, completed: false, createdAt: hoursAgo(6) },
  ]
  const activityDates = [...new Set([
    ...messages.map((message) => message.createdAt),
    ...focusSessions.map((session) => session.startedAt),
    ...reviewEvents.map((event) => event.createdAt),
    ...reflectionEvents.map((event) => event.createdAt),
  ])]

  return {
    ...base,
    stageId: 'clear-instructions',
    completedStages: ['ai-basics'],
    understanding: { 'ai-basics': 0.86, 'clear-instructions': 0.58 },
    nodes,
    sessions,
    taskCards,
    cards: [...basicCards, ...instructionCards, ...upcomingCards],
    messages,
    focusSessions,
    reviewEvents,
    reflectionEvents,
    evidenceRecords: [
      { id: 'demo-evidence-1', concept: '上下文', conceptId: 'context', type: 'explain', quality: 'good', createdAt: daysAgo(6, 20) },
      { id: 'demo-evidence-2', concept: '上下文', conceptId: 'context', type: 'example', quality: 'good', createdAt: daysAgo(4, 21) },
      { id: 'demo-evidence-3', concept: '指令结构', conceptId: 'prompt', type: 'explain', quality: 'partial', createdAt: hoursAgo(5) },
      { id: 'demo-evidence-4', concept: '指令结构', conceptId: 'prompt', type: 'example', quality: 'good', createdAt: hoursAgo(3) },
      { id: 'demo-evidence-5', concept: 'RAG', conceptId: 'rag', type: 'explain', quality: 'partial', createdAt: daysAgo(2, 10) },
    ],
    learningGoal: '三个月内独立做一个 AI 应用',
    activityDates,
    xp: 240,
  }
}

const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const isText = (value) => typeof value === 'string' && value.trim().length > 0
const isDate = (value) => Number.isFinite(new Date(value).getTime())

function normalizeMission(value) {
  if (!isRecord(value) || !isText(value.title) || !isText(value.reason)) return null
  if (!Array.isArray(value.steps) || value.steps.length !== 3 || !value.steps.every(isText)) return null
  if (!Number.isFinite(Number(value.durationMinutes)) || !Array.isArray(value.concepts) || !value.concepts.every(isText)) return null
  return {
    id: isText(value.id) ? value.id : `mission-${Date.now()}`,
    variant: Number.isFinite(Number(value.variant)) ? Number(value.variant) : 0,
    stageId: isText(value.stageId) ? value.stageId : 'ai-basics',
    mood: ['tired', 'calm', 'excited'].includes(value.mood) ? value.mood : 'calm',
    durationMinutes: Number(value.durationMinutes),
    dueCount: Number.isFinite(Number(value.dueCount)) ? Number(value.dueCount) : 0,
    title: value.title,
    reason: value.reason,
    steps: [...value.steps],
    concepts: [...value.concepts],
  }
}

function normalizeCard(value) {
  if (!isRecord(value) || !isText(value.id) || !isText(value.front) || !isText(value.back) || !isDate(value.dueAt)) return null
  return {
    id: value.id,
    stageId: isText(value.stageId) ? value.stageId : 'ai-basics',
    front: value.front,
    back: value.back,
    concept: isText(value.concept) ? value.concept : '未分组',
    dueAt: new Date(value.dueAt).toISOString(),
    reviews: Number.isFinite(Number(value.reviews)) ? Number(value.reviews) : 0,
    lapses: Number.isFinite(Number(value.lapses)) ? Number(value.lapses) : 0,
    lastRating: ['forgot', 'fuzzy', 'remembered', 'again', 'hard', 'good', 'easy'].includes(value.lastRating) ? value.lastRating : null,
    masteryLevel: ['new', 'learning', 'review', 'mastered'].includes(value.masteryLevel) ? value.masteryLevel : 'new',
    flagged: value.flagged === true,
    criteria: Array.isArray(value.criteria) ? value.criteria.filter(isText) : [],
    difficulty: ['easy', 'medium', 'hard'].includes(value.difficulty) ? value.difficulty : 'medium',
    cognitiveLevel: ['recall', 'understanding', 'application', 'analysis'].includes(value.cognitiveLevel) ? value.cognitiveLevel : 'understanding',
    interval: Number.isFinite(Number(value.interval)) ? Number(value.interval) : 0,
    easeFactor: Number.isFinite(Number(value.easeFactor)) ? Number(value.easeFactor) : 2.5,
    streak: Number.isFinite(Number(value.streak)) ? Number(value.streak) : 0,
    repetitions: Number.isFinite(Number(value.repetitions)) ? Number(value.repetitions) : 0,
    createdAt: isDate(value.createdAt) ? new Date(value.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: isDate(value.updatedAt) ? new Date(value.updatedAt).toISOString() : new Date().toISOString(),
  }
}

function normalizeMessage(value) {
  if (!isRecord(value) || !isText(value.content) || !['user', 'assistant'].includes(value.role)) return null
  if (value.feedback !== undefined && typeof value.feedback !== 'string') return null
  if (value.evidence !== undefined && value.evidence !== null && (!isRecord(value.evidence) || typeof value.evidence.quote !== 'string')) return null
  const evidence = isRecord(value.evidence) ? value.evidence : null
  return {
    id: isText(value.id) ? value.id : `message-${Date.now()}`,
    role: value.role,
    content: value.content,
    stageId: isText(value.stageId) ? value.stageId : null,
    feedback: isText(value.feedback) ? value.feedback : '',
    evidence: evidence ? { quote: typeof evidence.quote === 'string' ? evidence.quote : '', quality: ['weak', 'partial', 'good'].includes(evidence.quality) ? evidence.quality : 'weak' } : null,
    understandingLevel: Number.isFinite(Number(value.understandingLevel)) ? Math.max(0, Math.min(1, Number(value.understandingLevel))) : 0,
    source: value.source === 'ai' ? 'ai' : 'demo',
    degraded: value.degraded === true,
    phase: isText(value.phase) ? value.phase : null,
    status: value.status === 'deleted' ? 'deleted' : 'active',
    deleted: value.deleted === true || value.status === 'deleted',
    metadata: isRecord(value.metadata) ? value.metadata : {},
    createdAt: isDate(value.createdAt) ? new Date(value.createdAt).toISOString() : new Date().toISOString(),
  }
}

function normalizeNode(value) {
  if (!isRecord(value) || !isText(value._id || value.id) || !isText(value.title)) return null
  return { ...value, _id: value._id || value.id, id: value._id || value.id, title: value.title, objective: isText(value.objective) ? value.objective : '', key_concepts: Array.isArray(value.key_concepts) ? value.key_concepts.filter(isText) : [], prerequisite_node_ids: Array.isArray(value.prerequisite_node_ids) ? value.prerequisite_node_ids.filter(isText) : [], evidence_required: Array.isArray(value.evidence_required) ? value.evidence_required.filter(isText) : [], evidence_collected: isRecord(value.evidence_collected) ? value.evidence_collected : {}, canvas_position: isRecord(value.canvas_position) ? value.canvas_position : { x: 0, y: 0 } }
}

function normalizeSession(value) {
  if (!isRecord(value) || !isText(value._id)) return null
  return { ...value, _id: value._id, topic: isText(value.topic) ? value.topic : 'AI 学习', status: isText(value.status) ? value.status : 'active', phase: isText(value.phase) ? value.phase : 'explain', understanding_level: Number.isFinite(Number(value.understanding_level)) ? Number(value.understanding_level) : 0, message_count: Number.isFinite(Number(value.message_count)) ? Number(value.message_count) : 0 }
}

function normalizeTaskCard(value) {
  if (!isRecord(value) || !isText(value._id)) return null
  return { ...value, _id: value._id, topic: isText(value.topic) ? value.topic : 'AI 学习', stage_title: isText(value.stage_title) ? value.stage_title : '', objectives: Array.isArray(value.objectives) ? value.objectives.filter(isText) : [], key_concepts: Array.isArray(value.key_concepts) ? value.key_concepts.filter(isText) : [], evidence_required: Array.isArray(value.evidence_required) ? value.evidence_required.filter(isText) : [], evidence_collected: isRecord(value.evidence_collected) ? value.evidence_collected : {} }
}

export function normalizeWorkbench(value) {
  const base = createInitialWorkbench()
  if (!isRecord(value)) return base
  const profile = normalizeProfile(value)
  const hasCustomStage = isText(value.stageId) && Array.isArray(value.nodes) && value.nodes.some((node) => isRecord(node) && (node._id || node.id) === value.stageId)
  const stageId = hasCustomStage || LEARNING_STAGES.some((stage) => stage.id === value.stageId) ? value.stageId : profile.stageId
  const nodeIds = new Set(Array.isArray(value.nodes) ? value.nodes.filter(isRecord).map((node) => node._id || node.id).filter(Boolean) : [])
  return {
    ...base,
    ...profile,
    stageId,
    roadmapTitle: isText(value.roadmapTitle) ? value.roadmapTitle : base.roadmapTitle,
    roadmapDescription: isText(value.roadmapDescription) ? value.roadmapDescription : base.roadmapDescription,
    examPlans: Array.isArray(value.examPlans) ? value.examPlans.filter(isRecord) : [],
    mood: ['tired', 'calm', 'excited'].includes(value.mood) ? value.mood : null,
    availableMinutes: [10, 25, 40].includes(Number(value.availableMinutes)) ? Number(value.availableMinutes) : 25,
    activeMission: normalizeMission(value.activeMission),
    focusStatus: ['idle', 'focusing', 'paused', 'completed'].includes(value.focusStatus) ? value.focusStatus : 'idle',
    completedStages: Array.isArray(value.completedStages) ? value.completedStages.filter((id) => isText(id) && (nodeIds.has(id) || LEARNING_STAGES.some((stage) => stage.id === id))) : [],
    understanding: isRecord(value.understanding) ? value.understanding : {},
    cards: Array.isArray(value.cards) ? value.cards.map(normalizeCard).filter(Boolean) : [],
    messages: Array.isArray(value.messages) ? value.messages.map(normalizeMessage).filter(Boolean) : [],
    focusSessions: Array.isArray(value.focusSessions) ? value.focusSessions.filter(isRecord) : [],
    activityDates: Array.isArray(value.activityDates) ? value.activityDates.filter(isDate) : [],
    notifications: Array.isArray(value.notifications) ? value.notifications.filter(isRecord) : [],
    nodes: Array.isArray(value.nodes) ? value.nodes.map(normalizeNode).filter(Boolean) : base.nodes,
    sessions: Array.isArray(value.sessions) ? value.sessions.map(normalizeSession).filter(Boolean) : base.sessions,
    taskCards: Array.isArray(value.taskCards) ? value.taskCards.map(normalizeTaskCard).filter(Boolean) : base.taskCards,
    reviewEvents: Array.isArray(value.reviewEvents) ? value.reviewEvents.filter(isRecord) : [],
    reflectionEvents: Array.isArray(value.reflectionEvents) ? value.reflectionEvents.filter(isRecord) : [],
    evidenceRecords: Array.isArray(value.evidenceRecords) ? value.evidenceRecords.filter(isRecord) : [],
    learningGoal: isText(value.learningGoal) ? value.learningGoal.slice(0, 200) : '',
    xp: Number.isFinite(Number(value.xp)) ? Number(value.xp) : 0,
  }
}

export function createCardsForStage(stageId, now = new Date()) {
  const stage = getLearningStage(stageId)
  return stage.cards.map((card, index) => ({
    id: `card-${stage.id}-${index + 1}`,
    stageId: LEARNING_STAGES.some((item) => item.id === stageId) ? stage.id : stageId,
    front: card.front,
    back: card.back,
    concept: card.concept,
    dueAt: now.toISOString(),
    reviews: 0,
    lapses: 0,
    lastRating: null,
    masteryLevel: 'new',
    flagged: false,
    criteria: [card.back],
    difficulty: 'medium',
    cognitiveLevel: 'understanding',
    interval: 0,
    easeFactor: 2.5,
    streak: 0,
    repetitions: 0,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  }))
}

export function selectDueCards(cards = [], now = new Date()) {
  const nowTime = new Date(now).getTime()
  return cards
    .filter((card) => new Date(card.dueAt).getTime() <= nowTime)
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())
}

function localDateKey(date) {
  const value = new Date(date)
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
}

export function streakFromDates(dates = [], now = new Date()) {
  const unique = new Set(dates.map(localDateKey))
  const cursor = new Date(now)
  if (!unique.has(localDateKey(cursor))) cursor.setDate(cursor.getDate() - 1)
  let streak = 0
  while (unique.has(localDateKey(cursor))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}
