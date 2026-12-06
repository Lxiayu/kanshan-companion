import { getLearningStage } from './learning-path.js'

const MOODS = {
  tired: { id: 'tired', label: '疲惫', animation: 'sleepy', bubble: '累了就先做 5 分钟，不算失败。', defaultMinutes: 5 },
  calm: { id: 'calm', label: '平静', animation: 'idle', bubble: '按自己的节奏，我们慢慢来。', defaultMinutes: 25 },
  excited: { id: 'excited', label: '兴奋', animation: 'greeting', bubble: '状态正好，今天敢不敢挑战多一点？', defaultMinutes: 40 },
}

export function resolveMoodProfile(mood) {
  return MOODS[mood] || MOODS.calm
}

export function recommendMission({ stage = 'ai-basics', stageInfo = null, mood = 'calm', availableMinutes = 25, dueCount = 0, variant = 0 } = {}) {
  const profile = resolveMoodProfile(mood)
  const stageData = stageInfo || getLearningStage(stage)
  const available = Math.max(5, Math.min(60, Number(availableMinutes) || profile.defaultMinutes))
  const target = Math.min(available, profile.defaultMinutes)
  const durationMinutes = mood === 'tired' ? Math.min(10, target) : target
  const due = Math.max(0, Number(dueCount) || 0)
  const title = mood === 'tired' ? '今天只做 5 分钟，也很好' : mood === 'excited' ? `${stageData.title} · 轻挑战任务` : `${stageData.title} · 稳步学习`
  const reviewStep = due > 0 ? `复习 ${Math.min(due, 3)} 张到期卡` : '回忆上一轮学到的一个要点'
  const safeVariant = Math.max(0, Number(variant) || 0)
  const lesson = stageData.lessons[safeVariant % stageData.lessons.length]
  const learnStep = mood === 'tired' ? `阅读「${lesson}」并写下一句理解` : `学习「${lesson}」，完成一个例子`
  return {
    id: `mission-${stageData.id}-${mood}-${Date.now()}`,
    variant: safeVariant,
    stageId: stageData.id,
    mood: profile.id,
    durationMinutes,
    dueCount: due,
    title,
    reason: due > 0 ? `你有 ${due} 张到期卡，先用回忆启动今天的学习。` : profile.bubble,
    steps: [reviewStep, learnStep, '用自己的话说出一个结论，生成复习卡'],
    concepts: stageData.goals,
  }
}

export function resolveCompanionState({ event = 'idle', mood = 'calm' } = {}) {
  const moodProfile = resolveMoodProfile(mood)
  const states = {
    focus_start: { state: 'focusing', animation: 'computer', bubble: '我在这里，慢慢来。' },
    focus_pause: { state: 'paused', animation: 'sleepy', bubble: '休息好了就继续，不着急。' },
    reflect: { state: 'reflecting', animation: 'idle', bubble: '先不用标准答案，用你自己的话说。' },
    complete: { state: 'celebrating', animation: 'sway', bubble: '这次是真的说出来了，明天再见。' },
  }
  return states[event] || { state: event === 'tired' ? 'tired' : 'idle', animation: moodProfile.animation, bubble: moodProfile.bubble }
}

export function applyReviewRating(card, rating, now = new Date()) {
  const reviews = Number(card?.reviews) || 0
  const normalizedRating = { forgot: 'again', fuzzy: 'hard', remembered: 'good' }[rating] || rating
  const intervals = { again: 10 * 60 * 1000, hard: 86400 * 1000, good: (reviews >= 1 ? 7 : 3) * 86400 * 1000, easy: (reviews >= 1 ? 21 : 7) * 86400 * 1000 }
  const safeNow = new Date(now).getTime()
  const lapses = (Number(card?.lapses) || 0) + (normalizedRating === 'again' ? 1 : 0)
  return {
    ...card,
    reviews: reviews + 1,
    lapses,
    masteryLevel: normalizedRating === 'again' ? 'learning' : reviews >= 1 || normalizedRating === 'easy' ? 'mastered' : 'learning',
    lastRating: normalizedRating,
    interval: Math.round((intervals[normalizedRating] || intervals.hard) / 86400000),
    dueAt: new Date(safeNow + (intervals[normalizedRating] || intervals.hard)).toISOString(),
    updatedAt: new Date(safeNow).toISOString(),
  }
}
