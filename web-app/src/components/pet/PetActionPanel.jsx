import { useState } from 'react'
import { ListChecks, MessageSquare, RotateCcw, Timer, X } from 'lucide-react'
import { useWorkbench } from '../../hooks/useWorkbench'
import { buildCompanionActions } from '../../lib/companion-actions'
import { resolveCompanionState, resolveMoodProfile } from '../../../../shared/companion-core.js'

const ACTION_ICONS = { chat: MessageSquare, review: RotateCcw, focus: Timer, today: ListChecks }
const TARGET_BY_ACTION = { learn: 'learn', review: 'review', focus: 'focus', today: 'today' }

export default function PetActionPanel({ onHide, standalone = false }) {
  const { state, dueCards, generateMission } = useWorkbench()
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const mood = resolveMoodProfile(state.mood)
  const companion = state.focusStatus === 'focusing'
    ? resolveCompanionState({ event: 'focus_start', mood: state.mood })
    : state.focusStatus === 'paused'
      ? resolveCompanionState({ event: 'focus_pause', mood: state.mood })
      : state.focusStatus === 'completed'
        ? resolveCompanionState({ event: 'complete', mood: state.mood })
        : mood
  const actions = buildCompanionActions({
    stageId: state.stageId,
    dueCount: dueCards.length,
    activeMission: state.activeMission,
    focusStatus: state.focusStatus,
  })

  async function openMain(action) {
    if (action.disabled || busy) return
    setBusy(action.id)
    setError('')
    try {
      if (action.intent === 'start') generateMission()
      const { invoke } = await import('@tauri-apps/api/core')
      await invoke('open_main_window', { target: TARGET_BY_ACTION[action.id] })
    } catch {
      setError('暂时无法打开主窗口，请从托盘恢复。')
    } finally {
      setBusy(null)
    }
  }

  const statusText = dueCards.length > 0
    ? `你有 ${dueCards.length} 张到期卡。${state.activeMission ? `今日任务：${state.activeMission.title}` : '要不要先复习一轮？'}`
    : state.activeMission?.title || companion.bubble

  return (
    <section className={`${standalone ? 'w-screen p-2' : 'w-[300px]'} text-on-surface-variant`} aria-label="看山快捷操作">
      <div className="rounded-panel border border-primary/15 bg-surface/95 p-3 shadow-floating backdrop-blur-xl">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-label-sm font-semibold text-primary">看山学伴</p>
            <p className="mt-1 text-xs leading-5">{statusText}</p>
          </div>
          {onHide && <button type="button" onClick={onHide} aria-label="关闭看山快捷操作" className="shrink-0 rounded-control p-1 text-on-surface-variant hover:bg-surface-container-high hover:text-primary"><X className="h-4 w-4" /></button>}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-1">
          {actions.map((action) => {
            const Icon = ACTION_ICONS[action.icon] || ListChecks
            const label = action.id === 'today' ? '打开主窗口' : action.label
            return (
              <button
                key={action.id}
                type="button"
                disabled={action.disabled || Boolean(busy)}
                onClick={() => openMain(action)}
                className="flex min-w-0 items-center gap-1.5 rounded-control px-2 py-2 text-left text-[11px] font-semibold text-on-surface-variant transition-colors hover:bg-primary-container/60 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{busy === action.id ? '正在打开…' : label}</span>
                {action.badge > 0 && <span className="ml-auto rounded-full bg-primary px-1.5 text-[9px] text-on-primary">{action.badge}</span>}
              </button>
            )
          })}
        </div>
        {error && <p role="alert" className="mt-2 text-[10px] leading-4 text-error">{error}</p>}
      </div>
    </section>
  )
}
