// Adapted from Curator: frontend/src/lib/analytics-domain.test.js
import test from 'node:test'
import assert from 'node:assert/strict'

import {
  ANALYTICS_TIME_RANGES,
  buildAnalyticsFunctionRequest,
  buildAnnualHeatmapCalendar,
  buildReviewPerformanceRows,
  buildStudyActivityRows,
  buildTrendLineSeries,
  formatStudyDuration,
  getAnalyticsPeriodLabel,
  summarizeNumericSeries,
} from './analytics-domain.js'

const addDays = (dateKey, offset) => {
  const date = new Date(`${dateKey}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

test('buildAnalyticsFunctionRequest uses the single overview contract', () => {
  assert.deepEqual(
    buildAnalyticsFunctionRequest({
      userId: 'user-1',
      request: 'overview',
      timeRange: '90d',
    }),
    {
      userId: 'user-1',
      type: 'analytics-overview',
      timeRange: '90d',
    },
  )
})

test('buildAnalyticsFunctionRequest keeps AI report click-triggered', () => {
  assert.deepEqual(
    buildAnalyticsFunctionRequest({
      userId: 'user-1',
      request: 'ai-report',
      timeRange: 'all',
    }),
    {
      userId: 'user-1',
      type: 'analytics-ai-report',
      timeRange: 'all',
    },
  )
})

test('invalid analytics ranges default to 30 days with a stable label', () => {
  assert.equal(ANALYTICS_TIME_RANGES.some(range => range.key === '30d'), true)
  assert.equal(getAnalyticsPeriodLabel('bad-range'), '最近 30 天')
  assert.equal(formatStudyDuration(0), '0 分钟')
  assert.equal(formatStudyDuration(75), '1 小时 15 分钟')
})

test('buildAnnualHeatmapCalendar keeps 365 real days and aligns by weekday', () => {
  const days = Array.from({ length: 365 }, (_, index) => ({
    date: addDays('2025-06-18', index),
    minutes: index === 3 ? 120 : index % 11 === 0 ? 30 : 0,
    sessions: index % 11 === 0 ? 1 : 0,
    reviews: index % 17 === 0 ? 1 : 0,
    intensity: index === 3 ? 4 : index % 11 === 0 ? 2 : 0,
  }))

  const calendar = buildAnnualHeatmapCalendar({
    startDate: days[0].date,
    endDate: days[days.length - 1].date,
    days,
  })
  const realCells = calendar.weeks.flat().filter(Boolean)

  assert.equal(realCells.length, 365)
  assert.equal(calendar.weeks[0][0], null)
  assert.equal(calendar.weeks[0][2].date, '2025-06-18')
  assert.equal(calendar.maxMinutes, 120)
  assert.equal(calendar.activeDays, 55)
  assert.equal(calendar.monthLabels.some(label => label.label === '7月'), true)
})

test('buildAnnualHeatmapCalendar makes untimed sessions and reviews visible', () => {
  const calendar = buildAnnualHeatmapCalendar({
    startDate: '2026-06-16',
    endDate: '2026-06-19',
    days: [
      { date: '2026-06-16', minutes: 0, sessions: 0, reviews: 0, intensity: 0 },
      { date: '2026-06-17', minutes: 0, sessions: 0, reviews: 2, intensity: 0 },
      { date: '2026-06-18', minutes: 0, sessions: 1, reviews: 0, intensity: 0 },
      { date: '2026-06-19', minutes: 12, sessions: 1, reviews: 0, intensity: 1 },
    ],
  })
  const cells = calendar.weeks.flat().filter(Boolean)
  const reviewOnly = cells.find(day => day.date === '2026-06-17')
  const sessionOnly = cells.find(day => day.date === '2026-06-18')
  const timedStudy = cells.find(day => day.date === '2026-06-19')

  assert.equal(calendar.activeDays, 3)
  assert.equal(calendar.activeRate, 75)
  assert.equal(reviewOnly.hasActivity, true)
  assert.equal(reviewOnly.hasUntimedActivity, true)
  assert.equal(sessionOnly.hasActivity, true)
  assert.equal(sessionOnly.hasUntimedActivity, true)
  assert.equal(timedStudy.hasActivity, true)
  assert.equal(timedStudy.hasUntimedActivity, false)
})

test('buildTrendLineSeries avoids NaN paths for sparse data', () => {
  const singlePoint = buildTrendLineSeries([
    { date: '2026-06-17', minutes: 45 },
  ], { valueKey: 'minutes' })

  assert.equal(singlePoint.points.length, 1)
  assert.equal(singlePoint.path.includes('NaN'), false)
  assert.equal(singlePoint.areaPath.includes('NaN'), false)
  assert.equal(singlePoint.maxValue, 45)
})

test('buildStudyActivityRows merges minutes and sessions with explicit labels', () => {
  const rows = buildStudyActivityRows({
    studyMinutes: [
      { date: '2026-06-17', minutes: 95, estimated: true },
      { date: '2026-06-18', minutes: 0 },
    ],
    sessionCounts: [
      { date: '2026-06-17', count: 3 },
      { date: '2026-06-18', count: 0 },
    ],
  })

  assert.deepEqual(rows[0], {
    date: '2026-06-17',
    label: '06-17',
    minutes: 95,
    sessions: 3,
    estimated: true,
    minutesLabel: '1 小时 35 分钟',
    sessionsLabel: '3 次',
  })
  assert.equal(rows[1].minutesLabel, '0 分钟')
  assert.equal(rows[1].sessionsLabel, '0 次')
})

test('buildReviewPerformanceRows exposes totals, misses, and stable rate labels', () => {
  const rows = buildReviewPerformanceRows([
    { date: '2026-06-17', total: 5, successful: 4, successRate: 80 },
    { date: '2026-06-18', total: 0, successful: 0, successRate: null },
  ])

  assert.deepEqual(rows[0], {
    date: '2026-06-17',
    label: '06-17',
    total: 5,
    successful: 4,
    missed: 1,
    successRate: 80,
    successRateLabel: '80%',
  })
  assert.equal(rows[1].missed, 0)
  assert.equal(rows[1].successRateLabel, '--')
})

test('summarizeNumericSeries returns latest and peak values for chart cards', () => {
  const summary = summarizeNumericSeries([
    { date: '2026-06-16', label: '06-16', minutes: 30 },
    { date: '2026-06-17', label: '06-17', minutes: 95 },
    { date: '2026-06-18', label: '06-18', minutes: 0 },
  ], {
    valueKey: 'minutes',
    unit: '分钟',
  })

  assert.equal(summary.total, 125)
  assert.equal(summary.average, 42)
  assert.deepEqual(summary.latest, {
    label: '06-18',
    value: 0,
    formatted: '0 分钟',
  })
  assert.deepEqual(summary.peak, {
    label: '06-17',
    value: 95,
    formatted: '95 分钟',
  })
  assert.equal(summary.hasSignal, true)
})
