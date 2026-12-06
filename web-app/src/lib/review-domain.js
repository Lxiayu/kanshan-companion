// Adapted from Curator: frontend/src/lib/review-domain.js
export const normalizeReviewTask = (task = {}) => {
  const { data, ...outer } = task || {}
  return {
    ...(data && typeof data === 'object' ? data : {}),
    ...outer,
  }
}

export const resolveReviewAnswer = (task = {}) => {
  const normalized = normalizeReviewTask(task)
  const explicitAnswer = normalized.answer || normalized.correctAnswer || normalized.correct_answer
  if (typeof explicitAnswer === 'string' && explicitAnswer.trim()) {
    return explicitAnswer.trim()
  }

  const criteria = Array.isArray(normalized.criteria) ? normalized.criteria.filter(Boolean) : []
  return criteria.join('\n')
}

const DAY_MS = 24 * 60 * 60 * 1000

const startOfLocalDay = (date) => {
  const time = toFiniteTime(date)
  if (time === null) return 0
  const safeDate = new Date(time)
  return new Date(safeDate.getFullYear(), safeDate.getMonth(), safeDate.getDate()).getTime()
}

const toFiniteTime = (value) => {
  if (!value) return null
  // CloudBase $date 格式: {"$date": {"$numberLong": "1780295427036"}}
  if (typeof value === 'object' && value.$date) {
    const ts = value.$date.$numberLong || value.$date
    return Number(ts) || null
  }
  // ISO 字符串或时间戳
  const time = new Date(value).getTime()
  return Number.isFinite(time) ? time : null
}

const normalizeDifficulty = (difficulty) => {
  if (difficulty === 3) return 'hard'
  if (difficulty === 2) return 'medium'
  if (difficulty === 1) return 'easy'
  return difficulty || 'medium'
}

export const buildReviewQueueItem = (task, now = new Date()) => {
  const normalized = normalizeReviewTask(task)
  const dueValue = normalized.due_at || normalized.dueAt
  const dueTime = toFiniteTime(dueValue)
  const nowDate = new Date(now)
  const todayStart = startOfLocalDay(nowDate)
  const dueDayStart = dueTime === null ? null : startOfLocalDay(dueValue)
  const overdueDays = dueDayStart === null ? 0 : Math.max(0, Math.floor((todayStart - dueDayStart) / DAY_MS))
  const isDueToday = dueDayStart === todayStart
  const difficulty = normalizeDifficulty(normalized.difficulty)
  const reviewCount = normalized.review_count || 0
  const lapses = normalized.lapses || 0
  const easeFactor = normalized.ease_factor ?? normalized.easeFactor ?? 2.5
  const masteryLevel = normalized.mastery_level || 'new'
  const reasons = []

  let priority = 0
  let dueBucket = 'due_today'

  if (overdueDays > 0) {
    priority += 18 + overdueDays * 4
    dueBucket = 'overdue'
    reasons.push(`已逾期 ${overdueDays} 天`)
  } else if (isDueToday) {
    priority += 14
    reasons.push('今天到期')
  }

  if (reviewCount === 0) {
    priority += 8
    reasons.push('新生成任务')
  }

  if (lapses > 0) {
    priority += lapses * 10
    reasons.push(`曾经答错 ${lapses} 次`)
  }

  if (easeFactor <= 1.8) {
    priority += Math.round((1.9 - easeFactor) * 10)
    reasons.push('稳定性偏低')
  }

  if (difficulty === 'hard') {
    priority += 6
    reasons.push('困难卡片')
  } else if (difficulty === 'medium') {
    priority += 3
  }

  if (masteryLevel === 'learning') priority += 6
  if (masteryLevel === 'review') priority += 3
  if (masteryLevel === 'mastered') priority -= 16

  return {
    ...normalized,
    difficulty,
    due_bucket: dueBucket,
    review_priority: priority,
    review_priority_reasons: reasons.length > 0 ? reasons : ['按计划复习'],
  }
}

// P3 跨主题交错（interleaving，spec F3 / Bjork 合意困难）：同主题/概念的卡片不相邻，
// 混合练习优于分组练习。策略：优先级排序后，同 source_topic_id 的卡片间隔 ≥2 位。
const interleaveByTopic = (sortedItems) => {
  if (sortedItems.length <= 2) return sortedItems

  const result = []
  const byTopic = new Map()
  const noTopic = []

  for (const item of sortedItems) {
    const topicId = item.source_topic_id || item.concept
    if (topicId) {
      if (!byTopic.has(topicId)) byTopic.set(topicId, [])
      byTopic.get(topicId).push(item)
    } else {
      noTopic.push(item)
    }
  }

  // 轮转提取：每轮从每个主题取一张，直到取完
  const topicQueues = Array.from(byTopic.values())
  let hasMore = true
  while (hasMore) {
    hasMore = false
    for (const queue of topicQueues) {
      if (queue.length > 0) {
        result.push(queue.shift())
        hasMore = true
      }
    }
  }

  // 无主题的卡片均匀插入
  if (noTopic.length > 0) {
    const gap = Math.max(Math.floor(result.length / (noTopic.length + 1)), 1)
    let insertAt = gap
    for (const item of noTopic) {
      result.splice(Math.min(insertAt, result.length), 0, item)
      insertAt += gap
    }
  }

  return result
}

export const buildReviewQueue = (tasks, now = new Date()) => {
  const nowTime = new Date(now).getTime()

  const sorted = (tasks || [])
    .map(normalizeReviewTask)
    .filter(task => {
      if (task.status !== 'pending') return false
      const dueTime = toFiniteTime(task.due_at || task.dueAt)
      return dueTime !== null && dueTime <= nowTime
    })
    .map(task => buildReviewQueueItem(task, now))
    .sort((a, b) => {
      if (b.review_priority !== a.review_priority) return b.review_priority - a.review_priority
      const aDue = toFiniteTime(a.due_at || a.dueAt) || 0
      const bDue = toFiniteTime(b.due_at || b.dueAt) || 0
      if (aDue !== bDue) return aDue - bDue
      return String(a._id || a.id || '').localeCompare(String(b._id || b.id || ''))
    })

  // P3：跨主题交错——同主题卡片不相邻（优于单一主题连续刷）
  return interleaveByTopic(sorted)
}

export const selectDueReviewTasks = (tasks, now = new Date()) => {
  return buildReviewQueue(tasks, now)
}

export const selectUpcomingReviewTasks = (tasks, now = new Date(), limit = 5) => {
  const nowTime = new Date(now).getTime()

  return (tasks || [])
    .map(normalizeReviewTask)
    .filter(task => {
      if (task.status !== 'pending') return false
      const dueTime = toFiniteTime(task.due_at || task.dueAt)
      return dueTime !== null && dueTime > nowTime
    })
    .map(task => buildReviewQueueItem(task, now))
    .sort((a, b) => {
      const aDue = toFiniteTime(a.due_at || a.dueAt) || 0
      const bDue = toFiniteTime(b.due_at || b.dueAt) || 0
      if (aDue !== bDue) return aDue - bDue
      if (b.review_priority !== a.review_priority) return b.review_priority - a.review_priority
      return String(a._id || a.id || '').localeCompare(String(b._id || b.id || ''))
    })
    .slice(0, limit)
}

export const clampReviewIndex = (index, total) => {
  const count = Number.isFinite(Number(total)) ? Math.max(0, Number(total)) : 0
  if (count <= 0) return 0
  const safeIndex = Number.isFinite(Number(index)) ? Number(index) : 0
  return Math.min(Math.max(0, safeIndex), count - 1)
}

// ── B3 复习重设计（spec §3.1）：错题本 + 掌握地图派生 ──

const WRONG_BOOK_MIN_LAPSES = 2

export const isWrongBookTask = (task = {}) =>
  Boolean(task.flagged) || (Number(task.lapses) || 0) >= WRONG_BOOK_MIN_LAPSES

// 错题本：lapses ≥ 2 或手动标记"我不熟悉"，按概念分组
export const buildWrongBook = (tasks = []) => {
  const wrong = tasks.filter(isWrongBookTask)
  const groups = {}
  for (const task of wrong) {
    const key = (task.concept || task.prompt || '未分组').slice(0, 40)
    if (!groups[key]) groups[key] = []
    groups[key].push(task)
  }
  return {
    tasks: wrong.sort((a, b) => (Number(b.lapses) || 0) - (Number(a.lapses) || 0)),
    groups: Object.entries(groups).map(([concept, items]) => ({ concept, items })),
    total: wrong.length,
  }
}

// 掌握状态色：🟢已掌握 🟡学习中 🔴薄弱 ⚪未学
export const resolveMasteryState = (task = {}, now = new Date()) => {
  if (isWrongBookTask(task)) return 'weak'
  const level = task.mastery_level || 'new'
  if (level === 'mastered' || task.status === 'completed') return 'mastered'
  if (level === 'learning' || (Number(task.review_count) || 0) > 0) return 'learning'
  const dueTime = toFiniteTime(task.due_at)
  if (dueTime !== null && dueTime <= now.getTime()) return 'learning'
  return 'new'
}

export const MASTERY_STATES = {
  mastered: { key: 'mastered', label: '已掌握', color: '#22c55e', emoji: '🟢' },
  learning: { key: 'learning', label: '学习中', color: '#eab308', emoji: '🟡' },
  weak: { key: 'weak', label: '薄弱', color: '#ef4444', emoji: '🔴' },
  new: { key: 'new', label: '未学', color: '#9ca3af', emoji: '⚪' },
}

// 掌握地图：按概念聚合并统计四态分布
export const buildMasteryMap = (tasks = [], now = new Date()) => {
  const groups = {}
  for (const task of tasks) {
    const key = (task.concept || task.prompt || '未分组').slice(0, 40)
    if (!groups[key]) {
      groups[key] = { concept: key, total: 0, counts: { mastered: 0, learning: 0, weak: 0, new: 0 } }
    }
    const state = resolveMasteryState(task, now)
    groups[key].counts[state] += 1
    groups[key].total += 1
  }

  return Object.values(groups)
    .map(group => ({
      ...group,
      // 主状态取计数最多的（并列时优先 weak > learning > mastered > new）
      dominant: ['weak', 'learning', 'mastered', 'new']
        .reduce((best, key) => (group.counts[key] > group.counts[best] ? key : best), 'new'),
    }))
    .sort((a, b) => {
      const order = { weak: 0, learning: 1, new: 2, mastered: 3 }
      return order[a.dominant] - order[b.dominant] || b.total - a.total
    })
}

export const normalizeNotification = (notification = {}) => {
  return {
    ...notification,
    read: notification.read ?? notification.is_read ?? false,
  }
}

// 评级为良好/简单算「真正想起」，用于预测校准：只统计完成数会让对比恒为 100%。
export const isRecalledRating = (rating) => rating === 'good' || rating === 'easy'

export const buildPredictionCalibration = ({ predicted, recalled, total }) => {
  const safeTotal = Math.max(0, Number(total) || 0)
  if (predicted === null || predicted === undefined || !safeTotal) return null
  const predictedPercent = Math.round(Math.min(1, Math.max(0, Number(predicted) || 0)) * 100)
  const actualPercent = Math.round((Math.max(0, Number(recalled) || 0) / safeTotal) * 100)
  const gap = actualPercent - predictedPercent
  return {
    predictedPercent,
    actualPercent,
    gap,
    // 偏差在 ±10 个百分点内视为校准良好。
    verdict: Math.abs(gap) <= 10 ? 'calibrated' : gap > 0 ? 'underestimated' : 'overestimated',
  }
}
