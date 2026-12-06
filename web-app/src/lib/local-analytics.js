// Adapted from Curator: frontend/src/lib/analytics-domain.js — local aggregation
import { LEARNING_STAGES } from '../../../shared/learning-path.js'
import { getAnalyticsPeriodLabel, normalizeAnalyticsTimeRange } from './analytics-domain.js'

const DAY_MS = 86400000
const dateKey = (value) => {
  const date = new Date(value)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function cutoffFor(range, now) {
  const days = { '7d': 7, '30d': 30, '90d': 90 }[range]
  return days ? now.getTime() - (days - 1) * DAY_MS : 0
}

function inRange(value, cutoff) {
  const time = new Date(value).getTime()
  return Number.isFinite(time) && time >= cutoff
}

function groupByDate(items, getDate, create) {
  const map = new Map()
  for (const item of items) {
    const key = dateKey(getDate(item))
    if (!map.has(key)) map.set(key, create())
    map.get(key).push(item)
  }
  return map
}

function intensityFor(minutes) {
  if (minutes <= 0) return 0
  if (minutes <= 15) return 1
  if (minutes <= 45) return 2
  if (minutes <= 90) return 3
  return 4
}

export function buildLocalAnalyticsOverview(state, timeRange = '30d', now = new Date()) {
  const range = normalizeAnalyticsTimeRange(timeRange)
  const cutoff = cutoffFor(range, now)
  const allFocus = (state.focusSessions || []).filter((session) => Number(session.durationSeconds) > 0)
  const allReviews = state.reviewEvents || []
  const allMessages = (state.messages || []).filter((message) => !message.deleted)
  const allReflections = state.reflectionEvents || []
  const focus = allFocus.filter((session) => inRange(session.startedAt, cutoff))
  const reviews = allReviews.filter((event) => inRange(event.createdAt, cutoff))
  const messages = allMessages.filter((message) => inRange(message.createdAt, cutoff))
  const reflections = allReflections.filter((event) => inRange(event.createdAt, cutoff))

  const focusByDate = groupByDate(focus, (item) => item.startedAt, () => [])
  const reviewByDate = groupByDate(reviews, (item) => item.createdAt, () => [])
  const messageByDate = groupByDate(messages, (item) => item.createdAt, () => [])
  const annualFocusByDate = groupByDate(allFocus, (item) => item.startedAt, () => [])
  const annualReviewByDate = groupByDate(allReviews, (item) => item.createdAt, () => [])
  const conversationKeys = new Set(messages.filter((message) => message.role === 'user').map((message) => `${dateKey(message.createdAt)}:${message.stageId || 'unknown'}`))
  const conversationCounts = new Map()
  for (const key of conversationKeys) {
    const date = key.split(':')[0]
    conversationCounts.set(date, (conversationCounts.get(date) || 0) + 1)
  }
  const annualConversationKeys = new Set(allMessages.filter((message) => message.role === 'user').map((message) => `${dateKey(message.createdAt)}:${message.stageId || 'unknown'}`))
  const annualConversationCounts = new Map()
  for (const key of annualConversationKeys) {
    const date = key.split(':')[0]
    annualConversationCounts.set(date, (annualConversationCounts.get(date) || 0) + 1)
  }
  const dates = [...new Set([...focusByDate.keys(), ...reviewByDate.keys(), ...messageByDate.keys()])].sort()
  const studyMinutes = dates.map((date) => {
    const seconds = (focusByDate.get(date) || []).reduce((sum, item) => sum + Number(item.durationSeconds || 0), 0)
    return { date, minutes: Math.round(seconds / 60), estimated: false }
  }).filter((item) => item.minutes > 0)
  const sessionCounts = dates.map((date) => ({ date, count: (focusByDate.get(date) || []).length + (conversationCounts.get(date) || 0) })).filter((item) => item.count > 0)
  const understandingLevels = dates.map((date) => {
    const samples = (messageByDate.get(date) || []).filter((message) => message.role === 'assistant' && Number(message.understandingLevel) > 0)
    if (!samples.length) return null
    return { date, level: Math.round(samples.reduce((sum, message) => sum + Number(message.understandingLevel), 0) / samples.length * 100) }
  }).filter(Boolean)
  const reviewPerformance = dates.map((date) => {
    const items = reviewByDate.get(date) || []
    const successful = items.filter((item) => ['good', 'easy', 'remembered'].includes(item.rating)).length
    return { date, total: items.length, successful, successRate: items.length ? Math.round(successful / items.length * 100) : null }
  }).filter((item) => item.total > 0)

  const ratingMap = { again: { key: 'again', label: '重来' }, hard: { key: 'hard', label: '困难' }, good: { key: 'good', label: '良好' }, easy: { key: 'easy', label: '简单' } }
  const ratingCounts = Object.fromEntries(Object.keys(ratingMap).map((key) => [key, 0]))
  for (const event of reviews) {
    const key = { forgot: 'again', fuzzy: 'hard', remembered: 'good' }[event.rating] || event.rating
    if (key in ratingCounts) ratingCounts[key] += 1
  }
  const reviewRatings = Object.entries(ratingCounts).map(([key, count]) => ({ ...ratingMap[key], count, percentage: reviews.length ? Math.round(count / reviews.length * 100) : 0 }))

  const stageNodes = state.nodes?.length ? [...state.nodes].sort((a, b) => (a.order_index || 0) - (b.order_index || 0)) : LEARNING_STAGES.map((stage) => ({ _id: stage.id, title: `${stage.level} ${stage.title}`, order_index: stage.order }))
  const stageCounts = Object.fromEntries(stageNodes.map((stage) => [stage._id, 0]))
  for (const message of messages) if (message.stageId in stageCounts) stageCounts[message.stageId] += 1
  const phaseTotal = Object.values(stageCounts).reduce((sum, count) => sum + count, 0)
  const phases = stageNodes.map((stage) => ({ key: stage._id, label: stage.title, count: stageCounts[stage._id], percentage: phaseTotal ? Math.round(stageCounts[stage._id] / phaseTotal * 100) : 0 }))

  const annualStart = new Date(now)
  annualStart.setHours(0, 0, 0, 0)
  annualStart.setDate(annualStart.getDate() - 364)
  const annualDays = Array.from({ length: 365 }, (_, index) => {
    const date = new Date(annualStart.getTime() + index * DAY_MS)
    const key = dateKey(date)
    const dayFocus = annualFocusByDate.get(key) || []
    const minutes = Math.round(dayFocus.reduce((sum, item) => sum + Number(item.durationSeconds || 0), 0) / 60)
    const sessions = dayFocus.length + (annualConversationCounts.get(key) || 0)
    const dayReviews = (annualReviewByDate.get(key) || []).length
    return { date: key, minutes, sessions, reviews: dayReviews, intensity: intensityFor(minutes) }
  })

  const totalSeconds = focus.reduce((sum, item) => sum + Number(item.durationSeconds || 0), 0)
  const activeDays = new Set([...focusByDate.keys(), ...reviewByDate.keys(), ...conversationCounts.keys(), ...reflections.map((item) => dateKey(item.createdAt))]).size
  const understandingSamples = messages.filter((message) => message.role === 'assistant' && Number(message.understandingLevel) > 0)
  const averageUnderstanding = understandingSamples.length ? Math.round(understandingSamples.reduce((sum, message) => sum + Number(message.understandingLevel), 0) / understandingSamples.length * 100) : null
  const successfulReviews = reviews.filter((event) => ['good', 'easy', 'remembered'].includes(event.rating)).length

  const topics = stageNodes.map((stage) => {
    const stageMessages = messages.filter((message) => message.stageId === stage._id)
    const last = stageMessages.at(-1)
    return { topic: stage.title, level: state.understanding[stage._id] != null ? Math.round(state.understanding[stage._id] * 100) : null, sessions: stageMessages.filter((message) => message.role === 'user').length, lastStudiedAt: last?.createdAt || null }
  }).filter((topic) => topic.sessions > 0 || topic.level !== null)

  const hours = focus.map((item) => new Date(item.startedAt).getHours())
  const hourCounts = Array.from({ length: 24 }, (_, hour) => hours.filter((value) => value === hour).length)
  const bestHour = hourCounts.indexOf(Math.max(...hourCounts))
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  const weekdayCounts = Array.from({ length: 7 }, (_, day) => focus.filter((item) => new Date(item.startedAt).getDay() === day).length)
  const peakWeekday = weekdayCounts.indexOf(Math.max(...weekdayCounts))

  return {
    periodLabel: getAnalyticsPeriodLabel(range),
    summary: {
      totalStudyMinutes: Math.round(totalSeconds / 60),
      totalSessions: focus.length + conversationKeys.size,
      completedSessions: focus.filter((item) => item.completed).length + reflections.filter((item) => item.completed).length,
      activeDays,
      averageUnderstanding,
      reviewCompletionRate: reviews.length ? Math.round(successfulReviews / reviews.length * 100) : null,
    },
    trends: { studyMinutes, sessionCounts, understandingLevels, reviewPerformance },
    distributions: { phases, reviewRatings },
    mastery: { topics },
    habits: {
      bestTimeRange: hours.length ? `${String(bestHour).padStart(2, '0')}:00–${String((bestHour + 1) % 24).padStart(2, '0')}:00` : '--',
      peakWeekday: hours.length ? weekdays[peakWeekday] : '--',
      avgDailyMinutes: activeDays ? Math.round(totalSeconds / 60 / activeDays) : 0,
    },
    annualHeatmap: { startDate: dateKey(annualStart), endDate: dateKey(now), days: annualDays },
    ruleInsights: {
      strengths: [activeDays > 0 ? `当前范围有 ${activeDays} 个活跃学习日。` : '保持轻量开始，先建立第一段有效学习记录。', averageUnderstanding != null && averageUnderstanding >= 60 ? '复盘理解水平已进入可观察区间。' : '每次复盘只追问一个原因，逐步积累理解证据。'],
      risks: [reviews.length === 0 ? '暂无复习评分历史，暂时无法判断保持率。' : '评分历史已记录，可继续观察遗忘后的回忆表现。', focus.some((item) => !item.completed) ? '存在未完成的专注记录，建议缩短单次目标。' : '专注记录完成度良好。'],
      suggestions: ['先完成一轮 5 分钟轻任务，再进入复盘。', '把关键结论说成自己的话，并生成复习卡。', '在统计页查看高效时段，把重要学习安排在状态最好的时间。'],
    },
    dataQuality: { hasEnoughData: focus.length >= 3 && reviews.length >= 3, notes: [focus.length < 3 ? '专注样本偏少，趋势判断会更保守。' : '', reviews.length < 3 ? '复习样本偏少，成功率波动可能较大。' : '', messages.some((message) => message.source === 'demo') ? '当前包含演示模式回复，已在数据中标注来源。' : ''].filter(Boolean) },
  }
}

export function buildLocalAnalyticsReport(overview) {
  const summary = overview.summary
  return {
    learningPattern: summary.totalSessions > 0 ? `你在${overview.periodLabel}完成了 ${summary.totalSessions} 次专注，平均每次约 ${summary.totalSessions ? Math.round(summary.totalStudyMinutes / summary.totalSessions) : 0} 分钟。` : '尚未形成稳定的专注记录，建议从 5 分钟轻任务开始。',
    bottleneck: summary.averageUnderstanding != null && summary.averageUnderstanding < 60 ? '复盘理解度仍偏低，需要更多“原因 + 例子”证据。' : summary.reviewCompletionRate == null ? '还没有复习评分历史，无法判断长期保持情况。' : '继续保持单问题复盘与到期复习。',
    nextStep: summary.activeDays > 0 ? '在下一个高效时段完成一轮“任务 → 专注 → 复盘 → 复习”。' : '今天先完成一轮 5 分钟轻任务。',
    actions: ['选择一个当前阶段节点', '完成至少一次专注并说出理解', '评分 1 张到期卡并查看统计变化'],
  }
}
