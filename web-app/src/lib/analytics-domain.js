// Adapted from Curator: frontend/src/lib/analytics-domain.js
export const ANALYTICS_TIME_RANGES = [
  { key: '7d', label: '最近 7 天' },
  { key: '30d', label: '最近 30 天' },
  { key: '90d', label: '最近 90 天' },
  { key: 'all', label: '全部时间' },
]

const TIME_RANGE_LABELS = Object.fromEntries(
  ANALYTICS_TIME_RANGES.map(range => [range.key, range.label]),
)

const REQUEST_TYPE_MAP = {
  overview: 'analytics-overview',
  'ai-report': 'analytics-ai-report',
}

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const normalizeAnalyticsTimeRange = (value) => (
  TIME_RANGE_LABELS[value] ? value : '30d'
)

export const getAnalyticsPeriodLabel = (value) => (
  TIME_RANGE_LABELS[normalizeAnalyticsTimeRange(value)]
)

export const buildAnalyticsFunctionRequest = ({
  userId,
  request = 'overview',
  timeRange = '30d',
} = {}) => {
  const type = REQUEST_TYPE_MAP[request]
  if (!type) {
    throw new Error(`不支持的学习统计请求：${request}`)
  }

  return {
    userId,
    type,
    timeRange: normalizeAnalyticsTimeRange(timeRange),
  }
}

export const formatStudyDuration = (minutes) => {
  const totalMinutes = Math.max(0, Math.round(toNumber(minutes)))
  const hours = Math.floor(totalMinutes / 60)
  const remainMinutes = totalMinutes % 60

  if (hours <= 0) return `${remainMinutes} 分钟`
  if (remainMinutes === 0) return `${hours} 小时`
  return `${hours} 小时 ${remainMinutes} 分钟`
}

export const HEATMAP_INTENSITY_LEGEND = [
  { intensity: 0, label: '0 分钟', range: '未学习' },
  { intensity: 1, label: '1-15 分钟', range: '轻量学习' },
  { intensity: 2, label: '16-45 分钟', range: '稳定学习' },
  { intensity: 3, label: '46-90 分钟', range: '深度学习' },
  { intensity: 4, label: '90+ 分钟', range: '高强度学习' },
]

export const formatAnalyticsDateLabel = (dateKey) => {
  if (!dateKey) return ''
  if (dateKey.endsWith('-01')) return dateKey.slice(0, 7)
  return dateKey.slice(5)
}

const formatCount = (value, unit = '') => {
  const normalized = Math.max(0, Math.round(toNumber(value)))
  if (!unit) return `${normalized}`
  if (unit === '%') return `${normalized}%`
  return `${normalized} ${unit}`
}

const getWeekdayIndex = (dateKey, weekStartsOn = 1) => {
  const date = new Date(`${dateKey}T00:00:00.000Z`)
  if (Number.isNaN(date.getTime())) return 0
  return (date.getUTCDay() - weekStartsOn + 7) % 7
}

const getMonthLabel = (dateKey) => {
  const month = Number(dateKey.slice(5, 7))
  return `${month}月`
}

export const buildAnnualHeatmapCalendar = (annualHeatmap = {}, options = {}) => {
  const weekStartsOn = options.weekStartsOn ?? 1
  const days = Array.isArray(annualHeatmap.days) ? annualHeatmap.days : []
  const weeks = []
  let currentWeek = []
  let maxMinutes = 0
  let totalMinutes = 0
  let activeDays = 0
  let peakDay = null

  if (days.length > 0) {
    const leadingBlanks = getWeekdayIndex(days[0].date, weekStartsOn)
    currentWeek = Array.from({ length: leadingBlanks }, () => null)
  }

  for (const rawDay of days) {
    const minutes = Math.max(0, Math.round(toNumber(rawDay.minutes)))
    const sessions = Math.max(0, Math.round(toNumber(rawDay.sessions)))
    const reviews = Math.max(0, Math.round(toNumber(rawDay.reviews)))
    const intensity = Math.max(0, Math.min(4, Math.round(toNumber(rawDay.intensity))))
    const hasActivity = minutes > 0 || sessions > 0 || reviews > 0
    const hasUntimedActivity = minutes === 0 && (sessions > 0 || reviews > 0)
    const day = {
      date: rawDay.date,
      minutes,
      sessions,
      reviews,
      intensity,
      hasActivity,
      hasUntimedActivity,
    }

    maxMinutes = Math.max(maxMinutes, minutes)
    if (!peakDay || minutes > peakDay.minutes) {
      peakDay = day
    }
    totalMinutes += minutes
    if (hasActivity) activeDays += 1

    currentWeek.push(day)
    if (currentWeek.length === 7) {
      weeks.push(currentWeek)
      currentWeek = []
    }
  }

  if (currentWeek.length > 0) {
    weeks.push([
      ...currentWeek,
      ...Array.from({ length: 7 - currentWeek.length }, () => null),
    ])
  }

  const monthLabels = []
  const seenMonths = new Set()
  weeks.forEach((week, weekIndex) => {
    for (const day of week) {
      if (!day?.date) continue
      const monthKey = day.date.slice(0, 7)
      if (seenMonths.has(monthKey)) continue
      seenMonths.add(monthKey)
      monthLabels.push({
        key: monthKey,
        label: getMonthLabel(day.date),
        weekIndex,
      })
      break
    }
  })

  return {
    startDate: annualHeatmap.startDate || days[0]?.date || null,
    endDate: annualHeatmap.endDate || days[days.length - 1]?.date || null,
    weeks,
    monthLabels,
    maxMinutes,
    totalMinutes,
    activeDays,
    activeRate: days.length ? Math.round((activeDays / days.length) * 100) : 0,
    peakDay,
    intensityLegend: HEATMAP_INTENSITY_LEGEND,
    realDayCount: days.length,
  }
}

export const buildStudyActivityRows = ({
  studyMinutes = [],
  sessionCounts = [],
} = {}) => {
  const rowsByDate = new Map()

  const ensureRow = (date) => {
    const key = String(date || '')
    if (!key) return null
    if (!rowsByDate.has(key)) {
      rowsByDate.set(key, {
        date: key,
        label: formatAnalyticsDateLabel(key),
        minutes: 0,
        sessions: 0,
        estimated: false,
      })
    }
    return rowsByDate.get(key)
  }

  ;(Array.isArray(studyMinutes) ? studyMinutes : []).forEach(item => {
    const row = ensureRow(item.date)
    if (!row) return
    row.minutes = Math.max(0, Math.round(toNumber(item.minutes)))
    row.estimated = Boolean(item.estimated)
  })

  ;(Array.isArray(sessionCounts) ? sessionCounts : []).forEach(item => {
    const row = ensureRow(item.date)
    if (!row) return
    row.sessions = Math.max(0, Math.round(toNumber(item.count)))
  })

  return [...rowsByDate.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(row => ({
      ...row,
      minutesLabel: formatStudyDuration(row.minutes),
      sessionsLabel: formatCount(row.sessions, '次'),
    }))
}

export const buildReviewPerformanceRows = (items = []) => (
  (Array.isArray(items) ? items : []).map(item => {
    const total = Math.max(0, Math.round(toNumber(item.total)))
    const successful = Math.max(0, Math.min(total, Math.round(toNumber(item.successful))))
    const successRate = item.successRate === null || item.successRate === undefined
      ? (total ? Math.round((successful / total) * 100) : null)
      : Math.max(0, Math.min(100, Math.round(toNumber(item.successRate))))

    return {
      date: item.date,
      label: formatAnalyticsDateLabel(item.date),
      total,
      successful,
      missed: Math.max(0, total - successful),
      successRate,
      successRateLabel: successRate === null ? '--' : `${successRate}%`,
    }
  })
)

export const summarizeNumericSeries = (items = [], {
  valueKey = 'value',
  labelKey = 'label',
  unit = '',
  formatter,
} = {}) => {
  const rows = Array.isArray(items) ? items : []
  if (rows.length === 0) {
    return {
      total: 0,
      average: 0,
      count: 0,
      latest: null,
      peak: null,
      hasSignal: false,
    }
  }

  const formatValue = value => (
    formatter ? formatter(value) : formatCount(value, unit)
  )
  const values = rows.map(item => Math.max(0, Math.round(toNumber(item[valueKey]))))
  const total = values.reduce((sum, value) => sum + value, 0)
  const peakIndex = values.reduce((currentPeakIndex, value, index) => (
    value > values[currentPeakIndex] ? index : currentPeakIndex
  ), 0)
  const latestIndex = rows.length - 1
  const buildPoint = (index) => ({
    label: rows[index][labelKey] || rows[index].date || '',
    value: values[index],
    formatted: formatValue(values[index]),
  })

  return {
    total,
    average: Math.round(total / rows.length),
    count: rows.length,
    latest: buildPoint(latestIndex),
    peak: buildPoint(peakIndex),
    hasSignal: values.some(value => value > 0),
  }
}

export const buildTrendLineSeries = (items = [], {
  valueKey = 'value',
  labelKey = 'date',
  width = 100,
  height = 100,
  minValue = 0,
} = {}) => {
  const rows = Array.isArray(items) ? items : []
  if (rows.length === 0) {
    return {
      points: [],
      path: '',
      areaPath: '',
      maxValue: 0,
      hasData: false,
    }
  }

  const values = rows.map(item => Math.max(minValue, toNumber(item[valueKey])))
  const maxValue = Math.max(...values, 1)
  const denominator = Math.max(1, rows.length - 1)
  const points = rows.map((item, index) => {
    const value = values[index]
    return {
      x: rows.length === 1 ? width / 2 : (index / denominator) * width,
      y: height - (value / maxValue) * (height - 10) - 5,
      label: String(item[labelKey] || ''),
      value,
    }
  })
  const path = points.map((point, index) => (
    `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`
  )).join(' ')
  const areaPath = points.length === 1
    ? `${path} L ${points[0].x} ${height} Z`
    : `${path} L ${points[points.length - 1].x} ${height} L ${points[0].x} ${height} Z`

  return {
    points,
    path,
    areaPath,
    maxValue,
    hasData: values.some(value => value > minValue),
  }
}
