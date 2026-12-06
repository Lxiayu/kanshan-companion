// Adapted from Curator: frontend/src/pages/Analytics.jsx
import { useEffect, useMemo, useState } from 'react'
import { Sparkles } from 'lucide-react'
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import GlassPanel from '../components/ui/GlassPanel'
import MaterialIcon from '../components/icons/MaterialIcon'
import Button from '../components/ui/Button'
import { getCurrentUserId } from '../lib/database'
import { generateAnalyticsReport, getAnalyticsOverview } from '../lib/ai'
import {
  ANALYTICS_TIME_RANGES,
  buildAnnualHeatmapCalendar,
  buildReviewPerformanceRows,
  buildStudyActivityRows,
  formatAnalyticsDateLabel,
  formatStudyDuration,
  getAnalyticsPeriodLabel,
  summarizeNumericSeries,
} from '../lib/analytics-domain'

const DAY_LABELS = ['一', '二', '三', '四', '五', '六', '日']

const HEATMAP_COLORS = [
  'var(--color-surface-container-high)',
  '#c8e6c9',
  '#81c784',
  '#43a047',
  '#1b5e20',
]
const HEATMAP_ACTIVITY_ONLY_COLOR = '#e8f5e9'
const HEATMAP_ACTIVITY_ONLY_BORDER = '#43a047'

const PHASE_COLORS = {
  explain: 'var(--color-primary)',
  example: 'var(--color-tertiary)',
  compare: 'var(--color-secondary)',
  transfer: 'var(--color-error)',
}

const RATING_COLORS = {
  again: 'var(--color-error)',
  hard: '#ff7b00',
  good: 'var(--color-primary)',
  easy: 'var(--color-tertiary)',
}

const CHART_GRID_COLOR = 'rgba(117, 118, 132, 0.22)'
const CHART_AXIS_COLOR = 'var(--color-on-surface-variant)'
const CHART_TOOLTIP_STYLE = {
  background: 'var(--color-surface-container-low)',
  border: '1px solid var(--color-outline-variant)',
  borderRadius: '8px',
  boxShadow: '0 16px 40px rgba(15, 23, 42, 0.12)',
}
const CHART_TOOLTIP_LABEL_STYLE = {
  color: 'var(--color-on-surface)',
  fontWeight: 700,
  marginBottom: 6,
}

const numberFormat = new Intl.NumberFormat('zh-CN')

function formatPercent(value) {
  if (value === null || value === undefined) return '--'
  return `${Math.round(value)}%`
}

function formatChartValue(value, unit = '') {
  if (value === null || value === undefined) return '--'
  const rounded = Math.round(Number(value) || 0)
  if (unit === '%') return `${rounded}%`
  if (!unit) return numberFormat.format(rounded)
  return `${numberFormat.format(rounded)} ${unit}`
}

function getXAxisInterval(length) {
  if (length <= 8) return 0
  if (length <= 18) return 1
  return Math.max(1, Math.ceil(length / 8) - 1)
}

function getHeatmapCellColor(day) {
  if (!day) return 'transparent'
  if (day.hasUntimedActivity) return HEATMAP_ACTIVITY_ONLY_COLOR
  return HEATMAP_COLORS[day.intensity] || HEATMAP_COLORS[0]
}

function getHeatmapCellTitle(day) {
  if (!day) return ''
  const status = day.hasUntimedActivity ? '有记录但无学习时长' : `强度 ${day.intensity}`
  return `${day.date} · ${day.minutes} 分钟 · ${day.sessions} 次学习 · ${day.reviews} 次复习 · ${status}`
}

function MetricCard({ icon, label, value, sub, tone = 'primary' }) {
  const toneClasses = {
    primary: 'text-primary bg-primary/10',
    tertiary: 'text-tertiary bg-tertiary/10',
    secondary: 'text-secondary bg-secondary/10',
    error: 'text-error bg-error/10',
  }
  const classes = toneClasses[tone] || toneClasses.primary

  return (
    <div className="rounded-card border border-border-subtle bg-surface/72 p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-label-sm text-on-surface-variant">{label}</p>
          <p className="mt-2 text-[30px] leading-none font-bold text-on-surface">{value}</p>
          {sub && <p className="mt-2 text-label-sm text-on-surface-variant">{sub}</p>}
        </div>
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${classes}`}>
          <MaterialIcon name={icon} filled className="text-[24px]" />
        </div>
      </div>
    </div>
  )
}

function LoadingState() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="text-center">
        <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-primary/20 border-t-primary" />
        <p className="text-body-md text-on-surface-variant">正在加载学习统计...</p>
      </div>
    </div>
  )
}

function EmptyState() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="text-center">
        <MaterialIcon name="analytics" className="mx-auto mb-4 text-6xl text-on-surface-variant" />
        <h2 className="mb-2 text-headline-md font-semibold text-on-surface">暂无学习统计</h2>
        <p className="mb-6 text-body-lg text-on-surface-variant">完成有效学习会话后，这里会显示你的学习节奏、掌握度和复习表现。</p>
        <div className="flex justify-center">
          <Button variant="primary" onClick={() => { window.location.href = '/chat' }}>
            开始学习
          </Button>
        </div>
      </div>
    </div>
  )
}

function ErrorState({ message, onRetry }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <GlassPanel className="max-w-lg rounded-lg p-8 text-center">
        <MaterialIcon name="error" className="mx-auto mb-4 text-5xl text-error" />
        <h2 className="mb-2 text-headline-md font-semibold text-on-surface">统计加载失败</h2>
        <p className="mb-6 text-body-md text-on-surface-variant">{message || '请稍后重试'}</p>
        <div className="flex justify-center">
          <Button variant="primary" onClick={onRetry}>重新加载</Button>
        </div>
      </GlassPanel>
    </div>
  )
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  const rows = payload.filter(item => item.value !== null && item.value !== undefined)
  if (rows.length === 0) return null

  return (
    <div className="min-w-40 rounded-lg px-3 py-2 text-label-sm" style={CHART_TOOLTIP_STYLE}>
      <p style={CHART_TOOLTIP_LABEL_STYLE}>{label}</p>
      <div className="space-y-1">
        {rows.map(item => {
          const dataKey = String(item.dataKey)
          const labelValue = item.payload?.[`${dataKey}Label`]
          const value = labelValue || formatChartValue(item.value, item.unit)
          return (
            <div key={`${dataKey}-${item.name}`} className="flex items-center justify-between gap-5">
              <span className="flex items-center gap-2 text-on-surface-variant">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: item.color }} />
                {item.name}
              </span>
              <span className="font-semibold text-on-surface">{value}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function ChartEmptyState({ message }) {
  return (
    <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-outline-variant/70 bg-surface-container-low/30 text-body-md text-on-surface-variant">
      {message}
    </div>
  )
}

function ChartStats({ items }) {
  const gridClass = items.length === 3 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 xl:grid-cols-4'

  return (
    <div className={`mt-5 grid ${gridClass} gap-4 border-t border-outline-variant/40 pt-4`}>
      {items.map(item => (
        <div key={item.label} className="min-w-0">
          <p className="text-label-sm text-on-surface-variant">{item.label}</p>
          <p className="mt-1 truncate text-title-md font-bold text-on-surface">{item.value}</p>
          {item.sub && <p className="mt-1 truncate text-label-sm text-on-surface-variant">{item.sub}</p>}
        </div>
      ))}
    </div>
  )
}

function ChartHeader({ title, subtitle }) {
  return (
    <div className="mb-5">
      <h2 className="font-heading text-title-lg font-semibold text-on-surface">{title}</h2>
      <p className="mt-1 text-label-md text-on-surface-variant">{subtitle}</p>
    </div>
  )
}

function StudyActivityChart({ studyMinutes, sessionCounts }) {
  const rows = useMemo(() => buildStudyActivityRows({ studyMinutes, sessionCounts }), [studyMinutes, sessionCounts])
  const minuteSummary = useMemo(() => (
    summarizeNumericSeries(rows, { valueKey: 'minutes', unit: '分钟' })
  ), [rows])
  const sessionSummary = useMemo(() => (
    summarizeNumericSeries(rows, { valueKey: 'sessions', unit: '次' })
  ), [rows])
  const hasSignal = rows.some(row => row.minutes > 0 || row.sessions > 0)

  return (
    <GlassPanel className="rounded-lg p-6">
      <ChartHeader
        title="学习强度趋势"
        subtitle="柱形为学习时长，折线为有效学习次数"
      />

      <div className="h-72">
        {hasSignal ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
              <CartesianGrid stroke={CHART_GRID_COLOR} strokeDasharray="4 4" vertical={false} />
              <XAxis
                dataKey="label"
                interval={getXAxisInterval(rows.length)}
                tick={{ fill: CHART_AXIS_COLOR, fontSize: 12 }}
                tickLine={false}
                axisLine={{ stroke: CHART_GRID_COLOR }}
              />
              <YAxis
                yAxisId="minutes"
                width={48}
                tick={{ fill: CHART_AXIS_COLOR, fontSize: 12 }}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <YAxis
                yAxisId="sessions"
                orientation="right"
                width={40}
                tick={{ fill: CHART_AXIS_COLOR, fontSize: 12 }}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip content={<ChartTooltip />} />
              <Legend wrapperStyle={{ paddingTop: 10, fontSize: 12 }} />
              <Bar
                yAxisId="minutes"
                dataKey="minutes"
                name="学习时长"
                unit="分钟"
                fill="var(--color-primary)"
                fillOpacity={0.72}
                radius={[5, 5, 0, 0]}
                maxBarSize={28}
              />
              <Line
                yAxisId="sessions"
                type="monotone"
                dataKey="sessions"
                name="学习次数"
                unit="次"
                stroke="var(--color-tertiary)"
                strokeWidth={2.5}
                dot={{ r: 3, strokeWidth: 2, fill: 'var(--color-surface)' }}
                activeDot={{ r: 5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <ChartEmptyState message="当前范围暂无学习强度数据" />
        )}
      </div>

      <ChartStats
        items={[
          {
            label: '总学习时长',
            value: formatStudyDuration(minuteSummary.total),
            sub: `${numberFormat.format(sessionSummary.total)} 次会话`,
          },
          {
            label: '最高学习日',
            value: minuteSummary.peak?.formatted || '--',
            sub: minuteSummary.peak?.label || '--',
          },
          {
            label: '最新记录',
            value: minuteSummary.latest?.formatted || '--',
            sub: `${minuteSummary.latest?.label || '--'} · ${sessionSummary.latest?.formatted || '--'}`,
          },
          {
            label: '统计点数',
            value: `${rows.length} 个`,
            sub: '按当前范围聚合',
          },
        ]}
      />
    </GlassPanel>
  )
}

function UnderstandingTrendChart({ data }) {
  const rows = useMemo(() => (
    (Array.isArray(data) ? data : []).map(item => {
      const level = Math.max(0, Math.min(100, Math.round(Number(item.level) || 0)))
      return {
        date: item.date,
        label: formatAnalyticsDateLabel(item.date),
        level,
        levelLabel: `${level}%`,
      }
    })
  ), [data])
  const summary = useMemo(() => (
    summarizeNumericSeries(rows, { valueKey: 'level', unit: '%' })
  ), [rows])

  return (
    <GlassPanel className="rounded-lg p-6">
      <ChartHeader
        title="理解水平趋势"
        subtitle="只统计有理解度样本的学习日，范围为 0-100%"
      />

      <div className="h-72">
        {rows.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 8, right: 6, bottom: 0, left: -10 }}>
              <defs>
                <linearGradient id="understanding-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-secondary)" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="var(--color-secondary)" stopOpacity={0.03} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={CHART_GRID_COLOR} strokeDasharray="4 4" vertical={false} />
              <XAxis
                dataKey="label"
                interval={getXAxisInterval(rows.length)}
                tick={{ fill: CHART_AXIS_COLOR, fontSize: 12 }}
                tickLine={false}
                axisLine={{ stroke: CHART_GRID_COLOR }}
              />
              <YAxis
                domain={[0, 100]}
                ticks={[0, 25, 50, 75, 100]}
                tickFormatter={value => `${value}%`}
                width={48}
                tick={{ fill: CHART_AXIS_COLOR, fontSize: 12 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip content={<ChartTooltip />} />
              <Legend wrapperStyle={{ paddingTop: 10, fontSize: 12 }} />
              <Area
                type="monotone"
                dataKey="level"
                name="理解水平"
                unit="%"
                stroke="var(--color-secondary)"
                strokeWidth={2.5}
                fill="url(#understanding-area)"
                dot={{ r: 3, strokeWidth: 2, fill: 'var(--color-surface)' }}
                activeDot={{ r: 5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <ChartEmptyState message="当前范围暂无理解水平样本" />
        )}
      </div>

      <ChartStats
        items={[
          { label: '平均理解', value: formatPercent(rows.length ? summary.average : null), sub: `${rows.length} 个样本日` },
          { label: '最高理解', value: summary.peak?.formatted || '--', sub: summary.peak?.label || '--' },
          { label: '最新理解', value: summary.latest?.formatted || '--', sub: summary.latest?.label || '--' },
          { label: '样本状态', value: rows.length > 0 ? '可观察' : '不足', sub: '不自动补零' },
        ]}
      />
    </GlassPanel>
  )
}

function ReviewPerformanceChart({ performance, ratings }) {
  const rows = useMemo(() => buildReviewPerformanceRows(performance), [performance])
  const totalReviews = rows.reduce((sum, row) => sum + row.total, 0)
  const successfulReviews = rows.reduce((sum, row) => sum + row.successful, 0)
  const successRate = totalReviews ? Math.round((successfulReviews / totalReviews) * 100) : null
  const ratingItems = Array.isArray(ratings) ? ratings : []

  return (
    <GlassPanel className="rounded-lg p-6">
      <ChartHeader
        title="复习表现"
        subtitle="柱形区分已掌握与待巩固，折线展示复习成功率"
      />

      <div className="h-72">
        {totalReviews > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
              <CartesianGrid stroke={CHART_GRID_COLOR} strokeDasharray="4 4" vertical={false} />
              <XAxis
                dataKey="label"
                interval={getXAxisInterval(rows.length)}
                tick={{ fill: CHART_AXIS_COLOR, fontSize: 12 }}
                tickLine={false}
                axisLine={{ stroke: CHART_GRID_COLOR }}
              />
              <YAxis
                yAxisId="count"
                width={44}
                tick={{ fill: CHART_AXIS_COLOR, fontSize: 12 }}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <YAxis
                yAxisId="rate"
                orientation="right"
                domain={[0, 100]}
                tickFormatter={value => `${value}%`}
                width={46}
                tick={{ fill: CHART_AXIS_COLOR, fontSize: 12 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip content={<ChartTooltip />} />
              <Legend wrapperStyle={{ paddingTop: 10, fontSize: 12 }} />
              <Bar yAxisId="count" dataKey="successful" stackId="reviews" name="已掌握" unit="次" fill="var(--color-tertiary)" maxBarSize={28} />
              <Bar yAxisId="count" dataKey="missed" stackId="reviews" name="待巩固" unit="次" fill="var(--color-error)" fillOpacity={0.72} radius={[5, 5, 0, 0]} maxBarSize={28} />
              <Line
                yAxisId="rate"
                type="monotone"
                dataKey="successRate"
                name="成功率"
                unit="%"
                stroke="var(--color-primary)"
                strokeWidth={2.5}
                connectNulls
                dot={{ r: 3, strokeWidth: 2, fill: 'var(--color-surface)' }}
                activeDot={{ r: 5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <ChartEmptyState message="当前范围暂无复习表现数据" />
        )}
      </div>

      <ChartStats
        items={[
          { label: '总复习次数', value: `${numberFormat.format(totalReviews)} 次`, sub: '按当前范围聚合' },
          { label: '已掌握', value: `${numberFormat.format(successfulReviews)} 次`, sub: `${numberFormat.format(Math.max(0, totalReviews - successfulReviews))} 次待巩固` },
          { label: '整体成功率', value: formatPercent(successRate), sub: 'good/easy 视为掌握' },
          { label: '评分样本', value: `${numberFormat.format(ratingItems.reduce((sum, item) => sum + (item.count || 0), 0))} 次`, sub: '复习反馈分布' },
        ]}
      />

      {ratingItems.length > 0 && (
        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-outline-variant/40 pt-4 sm:grid-cols-4">
          {ratingItems.map(item => (
            <div key={item.key} className="min-w-0 border-l-2 pl-3" style={{ borderColor: RATING_COLORS[item.key] || 'var(--color-primary)' }}>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-label-md text-on-surface">{item.label}</span>
                <span className="text-label-sm font-semibold text-on-surface">{item.percentage}%</span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-surface-container-high">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${item.percentage}%`,
                    backgroundColor: RATING_COLORS[item.key] || 'var(--color-primary)',
                  }}
                />
              </div>
              <p className="mt-1 text-label-sm text-on-surface-variant">{numberFormat.format(item.count || 0)} 次</p>
            </div>
          ))}
        </div>
      )}
    </GlassPanel>
  )
}

function PhaseDistributionChart({ phases }) {
  const items = useMemo(() => (
    (Array.isArray(phases) ? phases : []).filter(item => item.count > 0 || item.percentage > 0)
  ), [phases])
  const total = items.reduce((sum, item) => sum + (item.count || 0), 0)

  return (
    <GlassPanel className="rounded-lg p-6">
      <ChartHeader
        title="学习阶段分布"
        subtitle="当前学习路线中各节点的消息与复盘投入结构"
      />

        <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-[240px_1fr]">
        <div className="relative h-64">
          {items.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Tooltip content={<ChartTooltip />} />
                  <Pie
                    data={items}
                    dataKey="count"
                    nameKey="label"
                    innerRadius={68}
                    outerRadius={92}
                    paddingAngle={2}
                    stroke="var(--color-surface)"
                    strokeWidth={2}
                  >
                    {items.map(item => (
                      <Cell key={item.key} fill={PHASE_COLORS[item.key] || 'var(--color-primary)'} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-center">
                <div>
                  <p className="text-[30px] font-bold leading-none text-on-surface">{numberFormat.format(total)}</p>
                  <p className="mt-1 text-label-sm text-on-surface-variant">阶段事件</p>
                </div>
              </div>
            </>
          ) : (
            <ChartEmptyState message="暂无阶段数据" />
          )}
        </div>

        <div className="space-y-4">
          {(phases || []).map(item => (
            <div key={item.key}>
              <div className="mb-1 flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2 text-label-md text-on-surface">
                  <span
                    className="h-3 w-3 shrink-0 rounded-sm"
                    style={{ backgroundColor: PHASE_COLORS[item.key] || 'var(--color-primary)' }}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="text-label-md font-semibold text-on-surface">
                  {numberFormat.format(item.count || 0)} 次 · {item.percentage}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-surface-container-high">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${item.percentage}%`,
                    backgroundColor: PHASE_COLORS[item.key] || 'var(--color-primary)',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </GlassPanel>
  )
}

function AnnualHeatmap({ annualHeatmap }) {
  const calendar = useMemo(() => buildAnnualHeatmapCalendar(annualHeatmap), [annualHeatmap])
  const cellSize = 15
  const cellGap = 4
  const columnWidth = cellSize + cellGap

  return (
    <GlassPanel className="rounded-lg p-6">
      <div className="mb-5 flex items-start justify-between gap-6">
        <div>
          <h2 className="font-heading text-title-lg font-semibold text-on-surface">年度学习热力图</h2>
          <p className="mt-1 text-label-md text-on-surface-variant">
            {calendar.startDate || '--'} 至 {calendar.endDate || '--'} · 365 天学习与复习强度
          </p>
        </div>
        <div className="grid grid-cols-2 gap-5 text-right sm:grid-cols-4">
          <div>
            <p className="text-title-lg font-bold text-on-surface">{calendar.activeDays}</p>
            <p className="text-label-sm text-on-surface-variant">活跃天</p>
          </div>
          <div>
            <p className="text-title-lg font-bold text-on-surface">{formatStudyDuration(calendar.totalMinutes)}</p>
            <p className="text-label-sm text-on-surface-variant">总时长</p>
          </div>
          <div>
            <p className="text-title-lg font-bold text-on-surface">{calendar.activeRate}%</p>
            <p className="text-label-sm text-on-surface-variant">活跃率</p>
          </div>
          <div>
            <p className="text-title-lg font-bold text-on-surface">{formatStudyDuration(calendar.maxMinutes)}</p>
            <p className="text-label-sm text-on-surface-variant">{calendar.peakDay?.date || '峰值日'}</p>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-outline-variant/35 bg-surface-container-low/25 px-4 py-5">
        <div className="min-w-max">
          <div className="relative ml-9 h-5" style={{ width: `${calendar.weeks.length * columnWidth}px` }}>
            {calendar.monthLabels.map(label => (
              <span
                key={label.key}
                className="absolute text-[11px] text-outline"
                style={{ left: `${label.weekIndex * columnWidth}px` }}
              >
                {label.label}
              </span>
            ))}
          </div>

          <div className="flex gap-2">
            <div className="flex w-7 flex-col gap-1 pt-0.5">
              {DAY_LABELS.map(day => (
                <div
                  key={day}
                  className="flex items-center text-[11px] text-outline"
                  style={{ height: `${cellSize}px` }}
                >
                  {day}
                </div>
              ))}
            </div>
            <div className="flex" style={{ gap: `${cellGap}px` }}>
              {calendar.weeks.map((week, weekIndex) => (
                <div key={weekIndex} className="flex flex-col" style={{ gap: `${cellGap}px` }}>
                  {week.map((day, dayIndex) => (
                    <span
                      key={day?.date || `${weekIndex}-${dayIndex}`}
                      className="relative flex items-center justify-center rounded-[4px] border border-outline-variant/20 transition-transform hover:scale-125 hover:ring-2 hover:ring-primary/30"
                      style={{
                        height: `${cellSize}px`,
                        width: `${cellSize}px`,
                        backgroundColor: getHeatmapCellColor(day),
                        borderColor: day?.hasUntimedActivity
                          ? HEATMAP_ACTIVITY_ONLY_BORDER
                          : day ? 'rgba(117, 118, 132, 0.18)' : 'transparent',
                        boxShadow: day?.hasUntimedActivity ? 'inset 0 0 0 1px rgba(67, 160, 71, 0.28)' : 'none',
                      }}
                      title={getHeatmapCellTitle(day)}
                    >
                      {day?.hasUntimedActivity && (
                        <span className="h-1.5 w-1.5 rounded-full bg-tertiary" />
                      )}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 text-label-sm text-on-surface-variant">
            <span>
              最高强度：{calendar.peakDay?.date || '--'} · {formatStudyDuration(calendar.peakDay?.minutes || 0)}
            </span>
            <div className="flex flex-wrap items-center gap-3">
              {calendar.intensityLegend.map(item => (
                <span key={item.intensity} className="flex items-center gap-1.5">
                  <span
                    className="h-3.5 w-3.5 rounded-[3px] border border-outline-variant/20"
                    style={{ backgroundColor: HEATMAP_COLORS[item.intensity] || HEATMAP_COLORS[0] }}
                  />
                  {item.label}
                </span>
              ))}
              <span className="flex items-center gap-1.5">
                <span
                  className="flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border"
                  style={{
                    backgroundColor: HEATMAP_ACTIVITY_ONLY_COLOR,
                    borderColor: HEATMAP_ACTIVITY_ONLY_BORDER,
                  }}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-tertiary" />
                </span>
                有记录无时长
              </span>
            </div>
          </div>
        </div>
      </div>
    </GlassPanel>
  )
}

function TopicMastery({ topics }) {
  const items = (topics || []).slice(0, 8)

  return (
    <GlassPanel className="rounded-lg p-6">
      <div className="mb-5">
        <h2 className="font-heading text-title-lg font-semibold text-on-surface">主题掌握度</h2>
        <p className="mt-1 text-label-md text-on-surface-variant">按最近学习主题汇总理解水平</p>
      </div>

      <div className="space-y-4">
        {items.map(topic => {
          const level = topic.level ?? 0
          return (
            <div key={`${topic.topic}-${topic.lastStudiedAt || topic.sessions}`}>
              <div className="mb-1 flex items-center justify-between gap-4">
                <span className="truncate text-label-md font-medium text-on-surface">{topic.topic}</span>
                <span className="text-label-md font-semibold text-on-surface">{topic.level === null ? '--' : `${level}%`}</span>
              </div>
              <div className="h-2.5 rounded-full bg-surface-container-high">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${level}%`,
                    backgroundColor: level >= 80 ? 'var(--color-tertiary)' : level >= 60 ? 'var(--color-primary)' : 'var(--color-error)',
                  }}
                />
              </div>
              <p className="mt-1 text-label-sm text-on-surface-variant">{topic.sessions} 次会话 · 最近 {formatAnalyticsDateLabel(topic.lastStudiedAt?.slice(0, 10)) || '--'}</p>
            </div>
          )
        })}
        {items.length === 0 && (
          <div className="rounded-lg bg-surface-container-low/60 p-6 text-center text-body-md text-on-surface-variant">
            暂无主题掌握度数据
          </div>
        )}
      </div>
    </GlassPanel>
  )
}

function HabitsPanel({ habits }) {
  const items = [
    { icon: 'schedule', label: '高效时段', value: habits?.bestTimeRange || '--' },
    { icon: 'calendar_month', label: '活跃星期', value: habits?.peakWeekday || '--' },
    { icon: 'timer', label: '单次平均', value: `${habits?.avgDailyMinutes ?? 0} 分钟` },
  ]

  return (
    <GlassPanel className="rounded-lg p-6">
      <div className="mb-5">
        <h2 className="font-heading text-title-lg font-semibold text-on-surface">学习习惯</h2>
        <p className="mt-1 text-label-md text-on-surface-variant">从真实会话中提取稳定节奏</p>
      </div>
      <div className="grid grid-cols-1 divide-y divide-border-subtle sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {items.map(item => (
          <div key={item.label} className="px-2 py-3 first:pl-0 last:pr-0">
            <MaterialIcon name={item.icon} className="mb-2 text-[20px] text-primary" />
            <p className="text-label-sm text-on-surface-variant">{item.label}</p>
            <p className="mt-1 font-heading text-title-lg font-bold text-on-surface">{item.value}</p>
          </div>
        ))}
      </div>
    </GlassPanel>
  )
}

function InsightList({ title, icon, items, tone = 'primary' }) {
  const toneClass = tone === 'error' ? 'text-error bg-error/10' : tone === 'tertiary' ? 'text-tertiary bg-tertiary/10' : 'text-primary bg-primary/10'

  return (
    <GlassPanel className="rounded-lg p-6">
      <div className="mb-4 flex items-center gap-3">
        <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${toneClass}`}>
          <MaterialIcon name={icon} className="text-[22px]" />
        </div>
        <h2 className="font-heading text-title-lg font-semibold text-on-surface">{title}</h2>
      </div>
      <div className="divide-y divide-border-subtle">
        {(items || []).map(item => (
          <div key={item} className="py-3 text-body-md leading-7 text-on-surface first:pt-0 last:pb-0">
            {item}
          </div>
        ))}
      </div>
    </GlassPanel>
  )
}

function AiReportPanel({
  report,
  loading,
  error,
  onGenerate,
  periodLabel,
}) {
  return (
    <GlassPanel className="rounded-lg p-6">
      <div className="mb-5 flex items-start justify-between gap-6">
        <div>
          <h2 className="font-heading text-title-lg font-semibold text-on-surface">AI 学习报告</h2>
          <p className="mt-1 text-label-md text-on-surface-variant">{periodLabel} · 仅在点击后生成</p>
        </div>
        <Button
          variant="primary"
          size="sm"
          disabled={loading}
          icon={<MaterialIcon name={loading ? 'hourglass_empty' : 'auto_awesome'} className="text-[18px]" />}
          onClick={onGenerate}
        >
          {loading ? '生成中...' : report ? '重新生成' : '生成报告'}
        </Button>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-error/20 bg-error/10 px-4 py-3 text-body-md text-error">
          {error}
        </div>
      )}

      {report ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-lg bg-surface-container-low/70 p-4">
            <p className="text-label-sm text-on-surface-variant">学习模式</p>
            <p className="mt-2 text-body-md text-on-surface">{report.learningPattern}</p>
          </div>
          <div className="rounded-lg bg-surface-container-low/70 p-4">
            <p className="text-label-sm text-on-surface-variant">主要瓶颈</p>
            <p className="mt-2 text-body-md text-on-surface">{report.bottleneck}</p>
          </div>
          <div className="col-span-2 rounded-lg bg-primary/5 p-4">
            <p className="text-label-sm text-on-surface-variant">下一步</p>
            <p className="mt-2 text-body-md font-medium text-on-surface">{report.nextStep}</p>
          </div>
          <div className="col-span-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(report.actions || []).map((action, index) => (
              <div key={`${action}-${index}`} className="rounded-lg bg-surface-container-low/70 p-4">
                <p className="mb-2 text-label-sm font-bold text-primary">行动 {index + 1}</p>
                <p className="text-body-md text-on-surface">{action}</p>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-lg bg-surface-container-low/70 p-6 text-body-md text-on-surface-variant">
          AI 报告会基于本页已经计算好的统计事实生成，不会在页面加载时自动消耗模型额度。
        </div>
      )}
    </GlassPanel>
  )
}

function DataQualityNotice({ dataQuality }) {
  const notes = dataQuality?.notes || []
  if (notes.length === 0 && dataQuality?.hasEnoughData) return null

  return (
    <GlassPanel className="rounded-lg border-l-4 border-l-primary p-5">
      <div className="flex items-start gap-3">
        <MaterialIcon name="info" className="mt-0.5 text-[22px] text-primary" />
        <div>
          <h2 className="font-heading text-title-md font-semibold text-on-surface">数据可信度</h2>
          <p className="mt-1 text-body-md text-on-surface-variant">
            {dataQuality?.hasEnoughData ? '当前统计可用于观察趋势。' : '当前样本偏少，趋势判断会更保守。'}
          </p>
          {notes.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {notes.map(note => (
                <span key={note} className="rounded-full bg-surface-container-high px-3 py-1 text-label-sm text-on-surface-variant">
                  {note}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </GlassPanel>
  )
}

export default function Analytics() {
  const [timeRange, setTimeRange] = useState('30d')
  const [overview, setOverview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [aiReport, setAiReport] = useState(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState(null)

  useEffect(() => {
    let cancelled = false

    async function loadOverview() {
      setLoading(true)
      setError(null)
      setAiReport(null)
      setAiError(null)
      try {
        const uid = await getCurrentUserId()
        const data = await getAnalyticsOverview(uid, timeRange)
        if (!cancelled) setOverview(data)
      } catch (loadError) {
        if (!cancelled) {
          console.error('Failed to load analytics overview:', loadError)
          setError(loadError.message || '学习统计加载失败')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadOverview()
    return () => {
      cancelled = true
    }
  }, [timeRange, reloadKey])

  const periodLabel = overview?.periodLabel || getAnalyticsPeriodLabel(timeRange)
  const summary = overview?.summary || {}
  const hasActivity = Boolean(
    (summary.totalSessions || 0) > 0
      || (summary.totalStudyMinutes || 0) > 0
      || (summary.activeDays || 0) > 0
      || (overview?.trends?.reviewPerformance || []).some(item => item.total > 0),
  )

  const handleGenerateReport = async () => {
    setAiLoading(true)
    setAiError(null)
    try {
      const uid = await getCurrentUserId()
      const data = await generateAnalyticsReport(uid, timeRange)
      setAiReport(data.report)
    } catch (reportError) {
      console.error('Failed to generate analytics report:', reportError)
      setAiError(reportError.code === 'AI_NOT_READY'
        ? 'AI 报告暂不可用，请检查模型配置或额度。'
        : reportError.message || 'AI 报告生成失败')
    } finally {
      setAiLoading(false)
    }
  }

  if (loading) return <LoadingState />
  if (error) return <ErrorState message={error} onRetry={() => setReloadKey(key => key + 1)} />
  if (!hasActivity) return <EmptyState />

  return (
    <div className="space-y-7">
      <section className="contour-backdrop relative overflow-hidden rounded-panel border border-border-subtle bg-surface/78 p-6 shadow-card md:p-8">
        <div className="relative z-10 flex flex-col items-start justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <p className="text-label-md font-semibold text-primary">学习记录 · {periodLabel}</p>
            <h1 className="mt-2 font-heading text-display-md font-semibold tracking-tight text-on-surface">看见自己的山径</h1>
            <p className="mt-2 max-w-2xl text-body-lg leading-relaxed text-on-surface-variant">不是追逐更长的学习时间，而是看清理解、记忆与节奏怎样一点点变化。</p>
          </div>
          <div className="flex flex-wrap rounded-control border border-border-subtle bg-surface/80 p-1">
            {ANALYTICS_TIME_RANGES.map(range => (
              <button
                key={range.key}
                type="button"
                onClick={() => setTimeRange(range.key)}
                className={`rounded-control px-4 py-2 text-label-md font-medium transition-colors ${
                  timeRange === range.key
                    ? 'bg-primary text-on-primary shadow-xs'
                    : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                }`}
              >
                {range.label}
              </button>
            ))}
          </div>
        </div>
        {overview?.ruleInsights?.strengths?.[0] && (
          <div className="relative z-10 mt-5 flex items-start gap-2 rounded-control border border-primary/15 bg-primary-container/40 px-4 py-3 text-label-md leading-6 text-on-primary-container">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span><strong className="font-semibold">看山怎么看：</strong>{overview.ruleInsights.strengths[0]}</span>
          </div>
        )}
        <div className="relative z-10 mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard icon="timer" label="学习时长" value={formatStudyDuration(summary.totalStudyMinutes || 0)} sub={`${numberFormat.format(summary.totalSessions || 0)} 次有效会话`} />
          <MetricCard icon="event_available" label="活跃学习天" value={`${summary.activeDays || 0} 天`} sub={`${summary.completedSessions || 0} 次完成会话`} tone="tertiary" />
          <MetricCard icon="psychology" label="平均理解水平" value={formatPercent(summary.averageUnderstanding)} sub="按会话理解度汇总" tone="secondary" />
          <MetricCard icon="fact_check" label="复习完成率" value={formatPercent(summary.reviewCompletionRate)} sub="已完成复习任务占比" tone="error" />
        </div>
      </section>

      <DataQualityNotice dataQuality={overview?.dataQuality} />

      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <StudyActivityChart
          studyMinutes={overview?.trends?.studyMinutes}
          sessionCounts={overview?.trends?.sessionCounts}
        />
        <UnderstandingTrendChart data={overview?.trends?.understandingLevels} />
      </section>

      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ReviewPerformanceChart
          performance={overview?.trends?.reviewPerformance}
          ratings={overview?.distributions?.reviewRatings}
        />
        <PhaseDistributionChart phases={overview?.distributions?.phases} />
      </section>

      <AnnualHeatmap annualHeatmap={overview?.annualHeatmap} />

      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <TopicMastery topics={overview?.mastery?.topics} />
        <HabitsPanel habits={overview?.habits} />
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <InsightList title="优势" icon="trending_up" tone="tertiary" items={overview?.ruleInsights?.strengths} />
        <InsightList title="风险" icon="warning" tone="error" items={overview?.ruleInsights?.risks} />
        <InsightList title="建议" icon="tips_and_updates" items={overview?.ruleInsights?.suggestions} />
      </section>

      <AiReportPanel
        report={aiReport}
        loading={aiLoading}
        error={aiError}
        periodLabel={periodLabel}
        onGenerate={() => void handleGenerateReport()}
      />
    </div>
  )
}
