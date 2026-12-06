import { useNavigate } from 'react-router-dom'
import { ArrowRight, Sparkles } from 'lucide-react'
import { useWorkbench } from '../../hooks/useWorkbench'
import CompanionJourney from './CompanionJourney'
import MoodPicker from '../mood/MoodPicker'
import Button from '../ui/Button'
import SocraticCard from '../ui/SocraticCard'

export default function CompanionCheckIn() {
  const { state, setMood, setAvailableMinutes, generateMission, startMission } = useWorkbench()
  const navigate = useNavigate()
  return (
    <section className="space-y-3" aria-label="看山陪伴设置">
      <CompanionJourney />
      <SocraticCard variant="quiet" className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-label-md font-semibold text-primary"><Sparkles className="h-4 w-4" />看山陪学</p>
          <h2 className="mt-1 font-heading text-headline-sm font-bold">{state.activeMission ? state.activeMission.title : '先告诉我今天的状态'}</h2>
          <p className="mt-1 text-body-sm text-on-surface-variant">{state.activeMission ? `${state.activeMission.durationMinutes} 分钟 · ${state.activeMission.steps[0]}` : '任务会结合阶段、情绪、可用时间和到期复习。'}</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="w-full sm:w-64"><MoodPicker value={state.mood} onChange={setMood} /></div>
          <div className="flex gap-1 rounded-control bg-surface-container-low p-1">{[10, 25, 40].map((minutes) => <button key={minutes} type="button" onClick={() => setAvailableMinutes(minutes)} className={`rounded-control px-2.5 py-1.5 text-label-md font-semibold transition-colors ${state.availableMinutes === minutes ? 'bg-surface text-primary shadow-xs' : 'text-on-surface-variant hover:text-on-surface'}`}>{minutes}m</button>)}</div>
          <Button onClick={() => { if (state.activeMission) { startMission(); navigate('/focus') } else generateMission() }} icon={<ArrowRight className="h-4 w-4" />}>{state.activeMission ? '开始专注' : '生成任务'}</Button>
        </div>
      </SocraticCard>
    </section>
  )
}
