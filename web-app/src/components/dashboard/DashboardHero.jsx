import { ArrowRight, Compass, Layers3, Lightbulb, RotateCcw, Sparkles, X } from 'lucide-react'
import { LEARNING_STAGES } from '../../../../shared/learning-path.js'
import Button from '../ui/Button'

function DemoQuotaBadge({ quota }) {
  if (!quota) return null
  if (quota.remaining <= 0) {
    return (
      <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-secondary/25 bg-secondary-container/40 px-3 py-1.5 text-label-md font-semibold text-secondary">
        <Sparkles className="h-3.5 w-3.5" />演示 AI 额度已用完 · 仍可用离线演示模式继续学习
      </p>
    )
  }
  return (
    <p className="mt-4 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-full border border-primary/20 bg-primary-container/40 px-3 py-1.5 text-label-md font-semibold text-primary">
      <Sparkles className="h-3.5 w-3.5" />
      演示 AI 已开启
      <span className="font-normal text-on-surface-variant">剩余 {quota.remaining} / {quota.total} 次真实 AI 回复</span>
    </p>
  )
}

export default function DashboardHero({
  greeting,
  userName,
  goalTitle,
  goalDescription,
  progress,
  currentStageIndex,
  completedStageCount,
  reviewDueCount,
  activeMission,
  demoQuota,
  onContinue,
  onReview,
  onRoadmap,
  onLab,
  tipDismissed,
  onDismissTip,
}) {
  return (
    <section className="contour-backdrop relative overflow-hidden rounded-panel border border-border-subtle bg-surface/78 shadow-card">
      <div className="relative z-10 grid gap-8 p-6 md:p-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.65fr)] lg:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-label-md font-semibold text-primary">
            <span className="rounded-full bg-primary-container px-3 py-1">{greeting} · {userName}</span>
            <span className="text-on-surface-variant">{LEARNING_STAGES[currentStageIndex]?.level} · {LEARNING_STAGES[currentStageIndex]?.title}</span>
          </div>
          <h1 className="mt-5 max-w-2xl font-heading text-display-md font-semibold leading-[1.02] tracking-tight text-on-surface">
            沿着山径，<br className="hidden sm:block" />把 AI 学会。
          </h1>
          <p className="mt-3 max-w-xl text-body-lg leading-relaxed text-on-surface-variant">
            {reviewDueCount > 0
              ? `记忆里有 ${reviewDueCount} 张卡正在变淡。先用一轮回忆，把今天的路走稳。`
              : goalDescription || '今天只往前走一小段，也算真正的进步。'}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button size="lg" onClick={onContinue} icon={<ArrowRight className="h-4 w-4" />}>
              {activeMission ? '继续今日任务' : '继续主线研讨'}
            </Button>
            {reviewDueCount > 0 && (
              <Button variant="outline" size="lg" onClick={onReview} icon={<RotateCcw className="h-4 w-4" />}>
                复习 {reviewDueCount} 张
              </Button>
            )}
            {onRoadmap && (
              <button type="button" onClick={onRoadmap} className="inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-title-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-high/60 hover:text-primary">
                <Compass className="h-4 w-4" />查看山径
              </button>
            )}
            {onLab && (
              <button type="button" onClick={onLab} className="inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-title-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-high/60 hover:text-primary">
                <Layers3 className="h-4 w-4" />检查我是否真的会
              </button>
            )}
          </div>
          <DemoQuotaBadge quota={demoQuota} />
          {!tipDismissed && (
            <div className="mt-6 flex max-w-2xl items-start gap-2 border-t border-border-subtle pt-4 text-label-md leading-6 text-on-surface-variant">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-tertiary" />
              <span className="flex-1"><strong className="font-semibold text-on-surface">苏格拉底法则：</strong>真正的理解不是复述结论，而是能用自己的话为概念举出反例。</span>
              <button type="button" onClick={onDismissTip} aria-label="忽略学习提示" className="shrink-0 rounded-control p-1 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"><X className="h-3.5 w-3.5" /></button>
            </div>
          )}
        </div>

        <div className="relative min-w-0 rounded-panel border border-border-subtle bg-surface-container-low/55 p-5">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-label-md font-semibold text-on-surface-variant">当前山径</p>
              <p className="mt-1 truncate font-heading text-headline-sm font-bold text-on-surface">{goalTitle}</p>
              <p className="mt-1 text-label-sm text-on-surface-variant">已通关 {completedStageCount} / {LEARNING_STAGES.length} 站</p>
            </div>
            <div
              className="relative flex h-20 w-20 shrink-0 items-center justify-center rounded-full"
              style={{ background: `conic-gradient(var(--color-primary) ${progress * 3.6}deg, var(--color-surface-container-high) 0deg)` }}
              aria-label={`路线进度 ${progress}%`}
            >
              <div className="flex h-[62px] w-[62px] flex-col items-center justify-center rounded-full bg-surface">
                <span className="font-heading text-title-lg font-bold text-primary">{progress}%</span>
                <span className="text-[9px] text-on-surface-variant">进度</span>
              </div>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-4 gap-2">
            {LEARNING_STAGES.map((stage, index) => {
              const done = index < currentStageIndex || stage.id === LEARNING_STAGES[currentStageIndex]?.id && progress >= 100
              const active = index === currentStageIndex
              return (
                <div key={stage.id} className="min-w-0 text-center">
                  <div className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full border text-[10px] font-bold ${done ? 'border-primary bg-primary text-on-primary' : active ? 'border-primary bg-primary-container text-primary' : 'border-border-strong bg-surface text-on-surface-variant'}`}>
                    {done ? '✓' : stage.level}
                  </div>
                  <p className={`mt-1.5 truncate text-[10px] ${active ? 'font-semibold text-primary' : 'text-on-surface-variant'}`}>{stage.title}</p>
                </div>
              )
            })}
          </div>
          {activeMission && (
            <div className="mt-5 rounded-control border border-primary/15 bg-primary-container/45 px-3 py-2.5">
              <p className="truncate text-title-sm font-semibold text-on-primary-container">{activeMission.title}</p>
              <p className="mt-0.5 text-label-sm text-on-surface-variant">{activeMission.durationMinutes} 分钟 · {activeMission.steps[0]}</p>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
