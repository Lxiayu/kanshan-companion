export function buildFocusPlan(durationMinutes) {
  const minutes = Math.max(5, Math.min(90, Number(durationMinutes) || 25))
  return { durationMinutes: minutes, totalSeconds: minutes * 60, checkpoints: [0, 25, 50, 75, 100] }
}

export function formatFocusTime(totalSeconds) {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = seconds % 60
  const pad = (value) => String(value).padStart(2, '0')
  return hours > 0 ? `${pad(hours)}:${pad(minutes)}:${pad(rest)}` : `${pad(minutes)}:${pad(rest)}`
}

const BUBBLES = {
  0: { bubble: '开始了。我在这里，慢慢来。', animation: 'computer' },
  25: { bubble: '已经走过四分之一，保持自己的节奏。', animation: 'computer' },
  50: { bubble: '过半了。喝口水，再继续一小段。', animation: 'computer' },
  75: { bubble: '快完成了。最后这一段，我陪你。', animation: 'computer' },
  100: { bubble: '这一段完成了。接下来，把学到的话说出来。', animation: 'sway' },
}

export function nextFocusBubble({ progress = 0, emitted = [], mood = 'calm' } = {}) {
  const checkpoints = mood === 'tired' ? [0, 100] : [0, 25, 50, 75, 100]
  const next = checkpoints.find((point) => point <= progress && !emitted.includes(point))
  return next === undefined ? null : { progress: next, ...BUBBLES[next] }
}
