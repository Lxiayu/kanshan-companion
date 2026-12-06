import { Check, MessageSquare, RotateCcw, Sparkles, Timer, UserRound } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useWorkbench } from '../../hooks/useWorkbench'

const STEPS = [
  { id: 'stage', label: '选阶段', path: '/roadmap', icon: Sparkles },
  { id: 'mood', label: '情绪签到', path: '/', icon: UserRound },
  { id: 'mission', label: '今日任务', path: '/', icon: Check },
  { id: 'focus', label: '陪伴专注', path: '/focus', icon: Timer },
  { id: 'reflect', label: '说出理解', path: '/chat', icon: MessageSquare },
  { id: 'review', label: '复习沉淀', path: '/reviews', icon: RotateCcw },
]

export default function CompanionJourney() {
  const { state, stage, dueCards } = useWorkbench()
  const navigate = useNavigate()
  const hasFocus = state.focusSessions.some((session) => session.stageId === stage.id)
  const hasReflection = state.messages.some((message) => message.stageId === stage.id && message.role === 'assistant')
  const hasReview = state.cards.some((card) => card.stageId === stage.id && (card.reviews || 0) > 0)
  const done = { stage: true, mood: Boolean(state.mood), mission: Boolean(state.activeMission), focus: hasFocus, reflect: hasReflection, review: hasReview }
  const current = STEPS.find((step) => !done[step.id])?.id || 'review'

  return (
    <nav aria-label="陪伴学习旅程" data-testid="companion-journey" className="rounded-panel border border-border-subtle bg-surface/55 px-3 py-2.5">
      <ol className="flex items-center justify-between gap-1 overflow-x-auto">
        {STEPS.map((step, index) => {
          const Icon = step.icon
          const isDone = done[step.id]
          const isCurrent = step.id === current
          return <li key={step.id} className="flex min-w-0 flex-1 items-center gap-1"><button type="button" onClick={() => navigate(step.path)} className={`flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-center ${isCurrent ? 'bg-primary-container text-primary' : 'text-on-surface-variant'}`} aria-current={isCurrent ? 'step' : undefined}><span className={`flex h-7 w-7 items-center justify-center rounded-full ${isDone ? 'bg-primary text-on-primary' : isCurrent ? 'bg-surface text-primary ring-1 ring-primary/30' : 'bg-surface-container'}`}>{isDone ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}</span><span className="truncate text-[10px] font-semibold sm:text-xs">{step.label}</span></button>{index < STEPS.length - 1 && <span className={`h-px w-2 shrink-0 sm:w-4 ${isDone ? 'bg-primary/40' : 'bg-outline-variant/50'}`} />}</li>
        })}
      </ol>
      {dueCards.length > 0 && <p className="mt-1 text-center text-[10px] text-on-surface-variant">当前有 {dueCards.length} 张到期卡，复盘后可以直接完成复习。</p>}
    </nav>
  )
}
