import { buildChatSearchParams } from './learning-domain.js'

function parseTime(value) {
  if (typeof value !== 'string') return null
  const match = /^(\d{2}):(\d{2})$/.exec(value)
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours > 23 || minutes > 59) return null
  return hours * 60 + minutes
}

export function isQuietHours(date = new Date(), quietHours = {}) {
  const start = parseTime(quietHours?.start)
  const end = parseTime(quietHours?.end)
  if (start === null || end === null || start === end) return false
  const current = new Date(date)
  if (Number.isNaN(current.getTime())) return false
  const minutes = current.getHours() * 60 + current.getMinutes()
  return start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end
}

export function buildCompanionActions({
  stageId = 'ai-basics',
  roadmapId = 'ai-learning-path',
  dueCount = 0,
  activeMission = null,
  focusStatus = 'idle',
} = {}) {
  const due = Math.max(0, Number(dueCount) || 0)
  const params = buildChatSearchParams({
    sessionId: `session-${stageId}`,
    roadmapId,
    stageId,
  })
  const focusActive = focusStatus === 'focusing' || focusStatus === 'paused'
  return [
    { id: 'learn', label: '继续学习', path: `/chat?${params.toString()}`, icon: 'chat', intent: null, disabled: false },
    { id: 'review', label: due > 0 ? `复习 ${due} 张` : '暂无到期复习', path: '/reviews', icon: 'review', badge: due, intent: null, disabled: due === 0 },
    { id: 'focus', label: focusActive ? '查看专注' : activeMission ? '开始专注' : '生成任务并专注', path: '/focus', icon: 'focus', intent: activeMission || focusActive ? null : 'start', disabled: false },
    { id: 'today', label: '今日任务', path: '/', icon: 'today', intent: null, disabled: false },
  ]
}
