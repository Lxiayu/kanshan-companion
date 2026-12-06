// Adapted from Curator: frontend/src/lib/database.js — local-only repository adapter
import { applyReviewRating } from '../../../shared/companion-core.js'
import { getLearningStage, LEARNING_STAGES } from '../../../shared/learning-path.js'
import { PROFILE_KEY, getBrowserStorage } from './profile-web.js'
import { createInitialWorkbench, normalizeWorkbench, selectDueCards } from './workbench-state.js'

const ROADMAP_ID = 'ai-learning-path'
const GOAL_ID = 'goal-ai-learning'
const FILES_KEY = 'kanshan-sprint-v1:files'
const ANNOTATIONS_KEY = 'kanshan-sprint-v1:annotations'
const makeId = (prefix) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

function readState() {
  try {
    return normalizeWorkbench(JSON.parse(getBrowserStorage()?.getItem(PROFILE_KEY) || 'null'))
  } catch {
    return createInitialWorkbench()
  }
}

function writeState(next) {
  const normalized = normalizeWorkbench(next)
  getBrowserStorage()?.setItem(PROFILE_KEY, JSON.stringify(normalized))
  window.dispatchEvent(new Event('kanshan-workbench-update'))
  return normalized
}

function mutate(updater) {
  return writeState(updater(readState()))
}

export function getLocalWorkbenchState() {
  return readState()
}

export function updateLocalWorkbench(updater) {
  return mutate(updater)
}

function readJson(key, fallback = []) {
  try {
    const value = JSON.parse(getBrowserStorage()?.getItem(key) || 'null')
    return Array.isArray(value) ? value : fallback
  } catch {
    return fallback
  }
}

function writeJson(key, value) {
  getBrowserStorage()?.setItem(key, JSON.stringify(value))
}

const roadmap = {
  _id: ROADMAP_ID,
  title: 'AI 学习：从小白到大师',
  description: '从认识 AI 能力与边界，到设计可靠的智能体与评估体系。',
  current_level: 'novice',
  target_outcome: '独立使用 AI 完成真实任务',
  status: 'active',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
}

const goal = {
  _id: GOAL_ID,
  topic: roadmap.title,
  description: roadmap.description,
  current_level: 'novice',
  target_outcome: roadmap.target_outcome,
  status: 'active',
}

function getRoadmap(state = readState()) {
  return { ...roadmap, title: state.roadmapTitle || roadmap.title, description: state.roadmapDescription || roadmap.description, updated_at: state.nodes[0]?.updated_at || roadmap.updated_at }
}

function getGoal(state = readState()) {
  return { ...goal, topic: state.roadmapTitle || goal.topic, description: state.roadmapDescription || goal.description }
}

function toReviewTask(card) {
  return {
    _id: card.id,
    prompt: card.front,
    answer: card.back,
    correctAnswer: card.back,
    criteria: card.criteria?.length ? card.criteria : [card.back],
    cognitive_level: card.cognitiveLevel,
    category: card.cognitiveLevel,
    difficulty: card.difficulty,
    due_at: card.dueAt,
    interval: card.interval || 0,
    ease_factor: card.easeFactor || 2.5,
    review_count: card.reviews || 0,
    repetitions: card.repetitions || 0,
    streak: card.streak || 0,
    lapses: card.lapses || 0,
    flagged: card.flagged === true,
    concept: card.concept,
    mastery_level: card.masteryLevel || 'new',
    status: 'pending',
    stage_id: card.stageId,
    session_id: `session-${card.stageId}`,
    source_topic_id: card.stageId,
    created_at: card.createdAt,
    updated_at: card.updatedAt,
  }
}

function reviewData(state = readState()) {
  const allTasks = state.cards.map(toReviewTask)
  const now = Date.now()
  const dueTasks = allTasks.filter((task) => new Date(task.due_at).getTime() <= now)
  const upcomingTasks = allTasks.filter((task) => new Date(task.due_at).getTime() > now)
  const today = new Date().toDateString()
  const todayCompleted = state.reviewEvents.filter((event) => new Date(event.createdAt).toDateString() === today).length
  return {
    allTasks,
    dueTasks,
    upcomingTasks,
    stats: {
      total_tasks: allTasks.length,
      due_tasks: dueTasks.length,
      overdue_tasks: dueTasks.filter((task) => new Date(task.due_at).getTime() < now - 86400000).length,
      today_completed: todayCompleted,
      mastered_tasks: allTasks.filter((task) => task.mastery_level === 'mastered').length,
    },
  }
}

export async function getCurrentUserId() {
  return 'local-learner'
}

export const roadmaps = {
  getAll: async () => [getRoadmap()],
  getById: async (id) => id === ROADMAP_ID ? getRoadmap() : null,
  archive: async () => true,
}

export const learningGoals = {
  getAll: async () => [getGoal()],
  getById: async (id) => id === GOAL_ID ? getGoal() : null,
}

export const learningContexts = {
  get: async () => {
    const state = readState()
    return { active_goal_id: GOAL_ID, active_roadmap_id: ROADMAP_ID, current_stage_id: state.stageId, active_session_id: `session-${state.stageId}` }
  },
  upsert: async (context) => {
    if (context.current_stage_id) mutate((state) => {
      const requested = context.current_stage_id
      const stageId = state.nodes.some((node) => node._id === requested) ? requested : getLearningStage(requested).id
      return { ...state, stageId, nodes: state.nodes.map((node) => ({ ...node, status: state.completedStages.includes(node._id) ? 'completed' : node._id === stageId ? 'active' : 'pending' })) }
    })
    return context
  },
}

export const roadmapStages = {
  getByRoadmaps: async (ids) => {
    const nodes = readState().nodes
    return Object.fromEntries(ids.map((id) => [id, nodes.filter((node) => node.roadmap_id === id)]))
  },
  getByRoadmap: async (id) => readState().nodes.filter((node) => node.roadmap_id === id),
  create: async (draft) => {
    const id = draft._id || draft.id || makeId('node')
    mutate((state) => ({ ...state, nodes: [...state.nodes, { ...draft, _id: id, id, roadmap_id: draft.roadmap_id || ROADMAP_ID }] }))
    return id
  },
  update: async (id, updates) => {
    mutate((state) => ({ ...state, nodes: state.nodes.map((node) => node._id === id ? { ...node, ...updates, _id: id, id, updated_at: new Date().toISOString() } : node) }))
    return { _id: id, ...updates }
  },
  advanceRoadmap: async (_roadmapId, stageId) => {
    let result = { success: true, completedStageId: stageId, nextStageId: null, roadmapCompleted: true }
    mutate((state) => {
      const ordered = [...state.nodes].sort((a, b) => (a.order_index || 0) - (b.order_index || 0))
      const index = ordered.findIndex((node) => node._id === stageId)
      const next = ordered[index + 1] || null
      result = { success: true, completedStageId: stageId, nextStageId: next?._id || null, roadmapCompleted: !next }
      return {
        ...state,
        completedStages: [...new Set([...state.completedStages, stageId])],
        stageId: next?._id || state.stageId,
        nodes: state.nodes.map((node) => node._id === stageId ? { ...node, status: 'completed' } : node._id === next?._id ? { ...node, status: 'active' } : node),
        sessions: state.sessions.map((session) => (session.stage_id || session.current_stage_id) === stageId ? { ...session, status: 'completed', updated_at: new Date().toISOString() } : session),
      }
    })
    return result
  },
}

export const learningSessions = {
  getAll: async () => readState().sessions,
  getById: async (id) => readState().sessions.find((session) => session._id === id) || null,
  getResumeCandidate: async () => readState().sessions.find((session) => session.status === 'active') || readState().sessions[0] || null,
  create: async (draft) => {
    const id = draft._id || makeId('session')
    mutate((state) => ({ ...state, sessions: [...state.sessions, { ...draft, _id: id, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }] }))
    return id
  },
  update: async (id, updates) => {
    mutate((state) => ({ ...state, sessions: state.sessions.map((session) => session._id === id ? { ...session, ...updates, updated_at: new Date().toISOString() } : session) }))
    return { _id: id, ...updates }
  },
  complete: async (id, updates) => {
    mutate((state) => ({ ...state, sessions: state.sessions.map((session) => session._id === id ? { ...session, ...updates, status: 'completed', updated_at: new Date().toISOString() } : session) }))
    return { _id: id, status: 'completed' }
  },
  softDelete: async (id) => {
    mutate((state) => ({ ...state, sessions: state.sessions.map((session) => session._id === id ? { ...session, status: 'deleted' } : session) }))
    return true
  },
}

function stageIdFromSession(sessionId) {
  return String(sessionId || '').replace(/^session-/, '')
}

export const sessionMessages = {
  getBySession: async (sessionId) => {
    const stageId = stageIdFromSession(sessionId)
    return readState().messages.filter((message) => message.stageId === stageId && !message.deleted).map((message) => ({ _id: message.id, session_id: sessionId, user_id: 'local-learner', role: message.role, content: message.content, phase: message.phase, understanding_level: message.understandingLevel, metadata: message.metadata, status: message.status, created_at: message.createdAt }))
  },
  create: async (message) => {
    const id = message._id || makeId('message')
    const stageId = message.stageId || stageIdFromSession(message.session_id)
    mutate((state) => ({
      ...state,
      messages: [...state.messages, { ...message, id, stageId, understandingLevel: message.understandingLevel ?? message.understanding_level ?? 0, createdAt: message.created_at || new Date().toISOString() }],
      sessions: state.sessions.map((session) => session._id === message.session_id ? { ...session, message_count: (session.message_count || 0) + 1, updated_at: new Date().toISOString() } : session),
    }))
    return id
  },
  softDeleteMany: async (ids, options = {}) => {
    const target = new Set(ids)
    mutate((state) => ({ ...state, messages: state.messages.map((message) => target.has(message.id) ? { ...message, deleted: true, status: 'deleted', metadata: { ...message.metadata, deletedReason: options.deletedReason, replacementContent: options.replacementContent } } : message) }))
    return true
  },
  restoreMany: async (ids) => {
    const target = new Set(ids)
    mutate((state) => ({ ...state, messages: state.messages.map((message) => target.has(message.id) ? { ...message, deleted: false, status: 'active' } : message) }))
    return true
  },
}

export const sessionTaskCards = {
  getBySession: async (sessionId) => readState().taskCards.find((card) => card.session_id === sessionId) || null,
  getByRoadmap: async () => readState().taskCards[0] || null,
  create: async (draft) => {
    const id = draft._id || makeId('task')
    mutate((state) => ({ ...state, taskCards: [...state.taskCards, { ...draft, _id: id }] }))
    return id
  },
  update: async (id, updates) => {
    mutate((state) => ({ ...state, taskCards: state.taskCards.map((card) => card._id === id ? { ...card, ...updates } : card) }))
    return { _id: id, ...updates }
  },
}

export const reviewTasks = {
  getAllReviewData: async () => reviewData(),
  getReviewStats: async () => reviewData().stats,
  getPending: async () => reviewData().dueTasks,
  setFlagged: async (id, flagged) => {
    mutate((state) => ({ ...state, cards: state.cards.map((card) => card.id === id ? { ...card, flagged: Boolean(flagged) } : card) }))
    return true
  },
  submitRating: async (id, rating, _idempotencyKey, options = {}) => {
    let machineVerdict = null
    mutate((state) => {
      const card = state.cards.find((item) => item.id === id)
      if (!card) return state
      const now = new Date().toISOString()
      machineVerdict = { verdict: rating === 'again' ? 'incorrect' : rating === 'hard' ? 'partial' : 'correct', effective_rating: rating, actual_rating: rating }
      const predicted = Number(options.roundPrediction)
      return {
        ...state,
        cards: state.cards.map((item) => item.id === id ? applyReviewRating(item, rating) : item),
        reviewEvents: [...state.reviewEvents, {
          id: makeId('review-event'),
          cardId: id,
          stageId: card.stageId,
          concept: card.concept || '未分组',
          rating,
          ...(Number.isFinite(predicted) ? { predicted: Math.min(1, Math.max(0, predicted)) } : {}),
          createdAt: now,
        }],
      }
    })
    return { machine_verdict: machineVerdict }
  },
}

export const notifications = {
  create: async (notification) => {
    const item = { _id: makeId('notification'), read: false, created_at: new Date().toISOString(), ...notification }
    mutate((state) => ({ ...state, notifications: [...state.notifications, item] }))
    return item
  },
}

export const achievementChecker = {
  checkAndUnlock: async () => [],
}

export const notificationGenerator = {
  checkReviewReminders: async () => [],
}

export const fileManagement = {
  saveFile: async (file) => {
    const id = makeId('file')
    const record = { _id: id, file_name: file.fileName, file_type: file.fileType, file_size: file.fileSize, page_count: file.pageCount, storage_url: file.storageUrl, created_at: new Date().toISOString() }
    writeJson(FILES_KEY, [record, ...readJson(FILES_KEY)])
    return { fileId: id }
  },
  getFiles: async () => readJson(FILES_KEY),
  saveAnnotation: async (annotation) => {
    const id = makeId('annotation')
    const record = { _id: id, file_id: annotation.fileId, annotation_type: annotation.type, text: annotation.text, page_number: annotation.page, color: annotation.color, comment: annotation.comment, position: annotation.position, created_at: new Date().toISOString() }
    writeJson(ANNOTATIONS_KEY, [record, ...readJson(ANNOTATIONS_KEY)])
    return { annotationId: id }
  },
  getFileAnnotations: async (fileId) => readJson(ANNOTATIONS_KEY).filter((annotation) => annotation.file_id === fileId),
}

export async function getDashboardData() {
  const state = readState()
  const reviews = reviewData(state)
  const stages = state.nodes
  const currentStage = getLearningStage(state.stageId)
  const files = await fileManagement.getFiles()
  const annotations = readJson(ANNOTATIONS_KEY)
  const dueCards = selectDueCards(state.cards)
  const prepLesson = state.activeMission ? {
    date: new Date().toISOString().slice(0, 10),
    plan: { goal: state.activeMission.title, estimated_minutes: state.activeMission.durationMinutes, guide_questions: currentStage.questions.slice(0, 3), quiz: [] },
    insights: { weak_concepts: [], forgetting_warnings: [] },
  } : null
  return {
    context: await learningContexts.get(),
    goals: [getGoal(state)],
    roadmaps: [getRoadmap(state)],
    stagesByRoadmap: { [ROADMAP_ID]: stages },
    sessions: state.sessions,
    recentSessions: state.sessions
      .filter((session) => session.status !== 'deleted' && state.messages.some((message) => !message.deleted && message.stageId === (session.stage_id || session.current_stage_id)))
      .sort((a, b) => new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at)).slice(0, 5),
    reviewStats: reviews.stats,
    dueTasks: reviews.dueTasks.slice(0, 5),
    prepLesson,
    learner: { concepts: Object.fromEntries(LEARNING_STAGES.map((stage) => [stage.id, { p_mastery: state.understanding[stage.id] || 0 }])) },
    materials: { annotations: annotations.length, files: files.length, cards: state.cards.length },
    forgettingAlerts: dueCards.slice(0, 3),
    examPlans: state.examPlans,
  }
}
