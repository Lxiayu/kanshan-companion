// Adapted from Curator: frontend/src/lib/ai.js — local demo/provider adapter
import { createHttpProvider, generateSocraticTurn } from './ai-web.js'
import { requestDemoAiTurn } from './demo-ai.js'
import { getSessionProvider } from './session-provider.js'
import { fileManagement, getLocalWorkbenchState, sessionMessages, updateLocalWorkbench } from './database.js'
import { createCardsForStage } from './workbench-state.js'
import { buildLocalAnalyticsOverview, buildLocalAnalyticsReport } from './local-analytics.js'
import { getLearningStage } from '../../../shared/learning-path.js'

function getProvider() {
  const state = getLocalWorkbenchState()
  // 显式关闭真实 AI 时才走纯离线演示。
  if (state.aiMode === 'demo') return null
  // 自定义代理 URL 优先；否则使用站内演示 API（Key 在服务端）。
  if (state.aiProxyUrl) {
    try {
      return createHttpProvider({ url: state.aiProxyUrl })
    } catch {
      return null
    }
  }
  // 站内演示 API；若评委填了自己的 Key，则随请求带上，仅本次会话内存。
  const sessionProvider = getSessionProvider()
  return async ({ stage, answer, turnIndex }) => requestDemoAiTurn({ stage, answer, turnIndex, provider: sessionProvider || undefined })
}

function baseResponse(content, extra = {}) {
  return { userMessageId: null, messageId: null, content, phase: 'explain', understandingLevel: 0, feedback: '', concepts: [], evidence: { quote: '', quality: 'weak' }, ragMaterials: [], ...extra }
}

async function persistAssistant(sessionId, content, phase, extra = {}) {
  if (!sessionId) return null
  try {
    return await sessionMessages.create({ session_id: sessionId, role: 'assistant', content, phase, understanding_level: extra.understandingLevel || 0, metadata: { source: extra.source || 'demo', evidence: extra.evidence, ragMaterials: extra.ragMaterials || [] } })
  } catch {
    return null
  }
}

async function buildLocalRagMaterials(stageId, answer = '') {
  const state = getLocalWorkbenchState()
  const files = await fileManagement.getFiles().catch(() => [])
  const annotationGroups = await Promise.all(files.map(async (file) => [file, await fileManagement.getFileAnnotations(file._id).catch(() => [])]))
  const keywords = String(answer).split(/\s+/).filter((word) => word.length >= 2)
  const annotations = annotationGroups.flatMap(([file, items]) => items.map((item) => ({
    id: item._id,
    type: 'annotation',
    title: file.file_name,
    text: item.text,
    comment: item.comment,
    page: item.page_number,
    file_name: file.file_name,
    score: keywords.filter((word) => item.text.includes(word)).length,
  }))).sort((a, b) => b.score - a.score).slice(0, 3)
  const cards = state.cards.filter((card) => card.stageId === stageId).slice(0, 2).map((card) => ({
    id: card.id,
    type: 'review_card',
    title: card.concept,
    text: card.front,
    answer: card.back,
    score: keywords.filter((word) => `${card.front}${card.back}`.includes(word)).length,
  }))
  return [...annotations, ...cards]
}

export async function generateSocraticResponse(messages, taskCard, phase, context = {}) {
  const stageId = taskCard?.node_id || context.stageId || 'ai-basics'
  const stage = getLearningStage(stageId)
  const customNode = getLocalWorkbenchState().nodes.find((node) => node._id === stageId)
  const questions = customNode ? [
    `你能用自己的话解释「${customNode.title}」的核心目标吗？`,
    `关于「${customNode.title}」，你能举一个具体例子吗？`,
    `这个例子和「${customNode.title}」的核心目标有什么联系？`,
    `如果换一个新情境，你会怎样迁移这个方法？`,
  ] : null
  const userMessages = (messages || []).filter((message) => message.role === 'user')
  const lastUser = userMessages.at(-1)
  const answer = lastUser?.content || ''
  const phaseOrder = ['explain', 'example', 'compare', 'transfer']
  const nextPhase = phaseOrder[Math.max(1, userMessages.length) % phaseOrder.length]
  const result = await generateSocraticTurn({ stage: stageId, questions, answer, turnIndex: Math.max(1, userMessages.length), provider: getProvider() })
  let userMessageId = lastUser?.dbId || null
  if (!userMessageId && lastUser && context.sessionId) {
    try {
      userMessageId = await sessionMessages.create({ session_id: context.sessionId, role: 'user', content: lastUser.content, phase, metadata: lastUser.metadata || {} })
    } catch {
      userMessageId = null
    }
  }
  const ragMaterials = await buildLocalRagMaterials(stageId, answer)
  const messageId = await persistAssistant(context.sessionId, result.turn.content, nextPhase, { understandingLevel: result.turn.understandingLevel, evidence: result.turn.evidence, ragMaterials, source: result.source })
  return baseResponse(result.turn.content, {
    userMessageId,
    messageId,
    phase: nextPhase,
    understandingLevel: result.turn.understandingLevel,
    feedback: result.turn.feedback,
    concepts: result.turn.concepts || stage.goals,
    evidence: result.turn.evidence,
    ragMaterials,
    source: result.source,
    degraded: result.degraded,
  })
}

export async function generateHint(taskCard, phase, sessionId) {
  const content = `先回到「${taskCard?.stage_title || '当前节点'}」的目标：你能先说出一个最简单的例子吗？`
  return baseResponse(content, { messageId: await persistAssistant(sessionId, content, phase), phase, concepts: taskCard?.key_concepts || [] })
}

export async function generateReExplanation(taskCard, phase, sessionId) {
  const content = `我们换个角度：先不看术语，用一句日常语言描述「${taskCard?.stage_title || '当前概念'}」解决了什么问题。`
  return baseResponse(content, { messageId: await persistAssistant(sessionId, content, phase), phase, concepts: taskCard?.key_concepts || [] })
}

export async function generateStillConfused(taskCard, phase, sessionId) {
  const content = '没关系，把任务缩小：现在只回答“你确定的那一部分是什么？”'
  return baseResponse(content, { messageId: await persistAssistant(sessionId, content, phase), phase, concepts: taskCard?.key_concepts || [] })
}

export async function generateAlternateExplanation(taskCard, phase, sessionId) {
  const content = `换一种讲法：把「${taskCard?.stage_title || '当前概念'}」想象成一个你熟悉的工具，它会怎样工作？`
  return baseResponse(content, { messageId: await persistAssistant(sessionId, content, phase), phase, concepts: taskCard?.key_concepts || [] })
}

export async function submitCheckletAnswer(_sessionId, _checkletId, answers) {
  const completed = answers.length > 0
  return { mean_score: completed ? 0.8 : 0, node_completed: completed, degraded: false, items: [] }
}

export async function generateReviewTasks(sessionId, summary) {
  const stageId = String(sessionId).replace(/^session-/, '') || summary?.stageId || 'ai-basics'
  updateLocalWorkbench((state) => ({ ...state, cards: state.cards.some((card) => card.stageId === stageId) ? state.cards : [...state.cards, ...createCardsForStage(stageId)] }))
  return []
}

export async function generateExamPlan({ examName, examDate }) {
  const document = {
    _id: `exam-plan-${Date.now()}`,
    exam_name: examName,
    exam_date: examDate,
    created_at: new Date().toISOString(),
    plan: {
      exam_name: examName,
      exam_date: examDate,
      goal: `围绕${examName}建立可执行的学习与复习节奏`,
      daily_minutes: 40,
      phases: [
        { name: '基础梳理', weeks: 2, focus: '整理考纲与核心概念', milestones: ['建立知识地图', '完成基础自测'] },
        { name: '专项练习', weeks: 3, focus: '按模块刷题与复盘', milestones: ['完成专项题集', '整理错题'] },
        { name: '冲刺复习', weeks: 1, focus: '模拟考试与查漏补缺', milestones: ['完成模拟卷', '复习高频错题'] },
      ],
    },
  }
  updateLocalWorkbench((state) => ({ ...state, examPlans: [document, ...state.examPlans].slice(0, 5) }))
  return document
}

export async function generateRoadmapEditProposal({ focusNode, intent = 'expand' }) {
  const title = intent === 'review' ? `${focusNode?.title || '当前节点'} · 复习检查` : intent === 'remedial' ? `${focusNode?.title || '当前节点'} · 补救练习` : `${focusNode?.title || '当前节点'} · 拓展练习`
  return {
    summary: '已生成一个待确认的本地学习节点。',
    intent,
    nodes: [{
      title,
      node_type: intent === 'review' ? 'review' : intent === 'remedial' ? 'branch' : 'knowledge',
      objective: `用自己的话解释${focusNode?.title || '当前节点'}，并给出一个例子。`,
      description: '用于巩固当前节点，确认后再写入路线图。',
      key_concepts: focusNode?.key_concepts || [],
      evidence_required: ['explain', 'example'],
      review_trigger: intent === 'review',
    }],
    warnings: [],
  }
}

export async function getAnalyticsOverview(_userId, timeRange = '30d') {
  return buildLocalAnalyticsOverview(getLocalWorkbenchState(), timeRange)
}

export async function generateAnalyticsReport(_userId, timeRange = '30d') {
  const overview = buildLocalAnalyticsOverview(getLocalWorkbenchState(), timeRange)
  return { report: buildLocalAnalyticsReport(overview) }
}
