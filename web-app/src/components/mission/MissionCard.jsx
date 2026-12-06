import { ArrowRight, Clock3, RefreshCw, Sparkles } from 'lucide-react'
import Button from '../ui/Button'
import SocraticCard from '../ui/SocraticCard'

export default function MissionCard({ mission, onStart, onRegenerate }) {
  if (!mission) return null
  return (
    <SocraticCard highlight className="p-5" data-testid="mission-card">
      <div className="flex items-start justify-between gap-3">
        <div><p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-primary"><Sparkles className="h-3.5 w-3.5" />今日任务</p><h2 className="mt-2 font-heading text-xl font-bold">{mission.title}</h2></div>
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-primary-container px-3 py-1 text-xs font-semibold text-primary"><Clock3 className="h-3.5 w-3.5" />{mission.durationMinutes} 分钟</span>
      </div>
      <p className="mt-3 text-xs leading-6 text-on-surface-variant">{mission.reason}</p>
      <ol className="mt-4 space-y-2.5">
        {mission.steps.map((step, index) => <li key={step} className="flex items-start gap-3 text-sm"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-container text-xs font-bold text-primary">{index + 1}</span><span className="pt-0.5 leading-6">{step}</span></li>)}
      </ol>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button type="button" onClick={onStart} icon={<ArrowRight className="h-4 w-4" />}>开始陪伴专注</Button>
        <Button type="button" variant="outline" onClick={onRegenerate} icon={<RefreshCw className="h-4 w-4" />}>换一个</Button>
      </div>
    </SocraticCard>
  )
}
