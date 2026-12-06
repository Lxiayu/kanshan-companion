// Adapted from Curator: frontend/src/lib/dashboard-domain.js
// AI 教学大脑阶段 B：首页（Dashboard）视图模型（纯函数，供 Dashboard.jsx 消费）

const round1 = (value) => Math.round(Number(value) * 10) / 10

// 备课计划卡片视图（prep_lessons 文档 → 展示模型）
export const buildPrepLessonView = (lesson) => {
  if (!lesson || !lesson.plan) return null
  const plan = lesson.plan
  const insights = lesson.insights || {}
  return {
    date: lesson.date || null,
    rest: Boolean(plan.rest),
    goal: String(plan.goal || '').slice(0, 60),
    estimatedMinutes: Number.isFinite(plan.estimated_minutes) ? plan.estimated_minutes : null,
    guideQuestions: (Array.isArray(plan.guide_questions) ? plan.guide_questions : [])
      .slice(0, 3)
      .map((q) => String(q).slice(0, 80)),
    quizCount: (Array.isArray(plan.quiz) ? plan.quiz : []).length,
    weakConcepts: (Array.isArray(insights.weak_concepts) ? insights.weak_concepts : [])
      .slice(0, 3)
      .map((w) => ({
        concept: String(w.concept || '').split(':').pop(),
        pMastery: Number.isFinite(w.p_mastery) ? round1(w.p_mastery) : null,
      })),
    forgettingWarnings: (Array.isArray(insights.forgetting_warnings) ? insights.forgetting_warnings : [])
      .slice(0, 3)
      .map((w) => ({
        concept: String(w.concept_key || '').split(':').pop(),
        retrievability: Number.isFinite(w.retrievability) ? round1(w.retrievability) : null,
        daysSince: Number.isFinite(w.days_since) ? round1(w.days_since) : null,
      })),
  }
}

// 掌握度总览：learner_model.concepts → 计数分布 + 平均掌握度
export const buildMasteryOverview = (concepts = {}) => {
  const states = Object.values(concepts || {}).filter(Boolean)
  const total = states.length
  if (total === 0) return { total: 0, mastered: 0, learning: 0, weak: 0, averagePercent: 0 }

  let mastered = 0
  let learning = 0
  let weak = 0
  let sum = 0
  for (const state of states) {
    const p = Number.isFinite(state.p_mastery) ? state.p_mastery : 0
    sum += p
    if (p >= 0.8) mastered += 1
    else if (p >= 0.5) learning += 1
    else weak += 1
  }
  return {
    total,
    mastered,
    learning,
    weak,
    averagePercent: Math.round((sum / total) * 100),
  }
}

export const buildMaterialsView = (materials = {}) => {
  const source = materials || {}
  return {
    annotations: Number(source.annotations) || 0,
    files: Number(source.files) || 0,
    cards: Number(source.cards) || 0,
  }
}

// 遗忘预警列表视图（get-dashboard-data.forgettingAlerts → 展示模型）
export const buildForgettingAlertView = (alerts = []) => (Array.isArray(alerts) ? alerts : [])
  .slice(0, 3)
  .map((alert) => ({
    id: String(alert._id || alert.id || ''),
    concept: String(alert.concept || alert.prompt || '复习卡').slice(0, 20),
    prompt: String(alert.prompt || '').slice(0, 40),
    retrievabilityPercent: Number.isFinite(alert.retrievability)
      ? Math.round(alert.retrievability * 100)
      : null,
    dueAt: alert.due_at || null,
  }))

// 考试倒计时（阶段 C）：日历日差，考试当天=0，已过期封 0，无日期为 null
export const daysUntilExam = (examDate, now = new Date()) => {
  if (!examDate) return null
  const target = new Date(`${String(examDate).slice(0, 10)}T00:00:00`)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const ms = target.getTime() - today.getTime()
  if (!Number.isFinite(ms)) return null
  return Math.max(0, Math.round(ms / (24 * 60 * 60 * 1000)))
}

// 考试计划卡片视图（exam_plans 文档 → 展示模型）
export const buildExamPlanView = (planDoc, now = new Date()) => {
  if (!planDoc || !planDoc.plan) return null
  const plan = planDoc.plan
  return {
    id: String(planDoc._id || planDoc.id || ''),
    examName: String(planDoc.exam_name || '考试').slice(0, 40),
    examDate: planDoc.exam_date ? String(planDoc.exam_date).slice(0, 10) : null,
    daysLeft: daysUntilExam(planDoc.exam_date, now),
    goal: String(plan.goal || '').slice(0, 80),
    dailyMinutes: Number.isFinite(plan.daily_minutes) ? plan.daily_minutes : null,
    phases: (Array.isArray(plan.phases) ? plan.phases : []).slice(0, 5).map((phase) => ({
      name: String(phase?.name || '阶段').slice(0, 20),
      weeks: Number.isFinite(phase?.weeks) ? phase.weeks : null,
      focus: String(phase?.focus || '').slice(0, 60),
      milestones: (Array.isArray(phase?.milestones) ? phase.milestones : []).slice(0, 3),
    })),
  }
}
