// Adapted from Curator: frontend/src/pages/Dashboard.jsx — focused companion session
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, BookOpen, Clock3, Sparkles } from 'lucide-react'
import { useWorkbench } from '../hooks/useWorkbench'
import CompanionJourney from '../components/companion/CompanionJourney'
import FocusHUD from '../components/focus/FocusHUD'
import Button from '../components/ui/Button'
import SocraticCard from '../components/ui/SocraticCard'

export default function FocusSession() {
  const { state, stage } = useWorkbench()
  const navigate = useNavigate()
  const mission = state.activeMission

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <CompanionJourney />
      <div className="flex items-center justify-between gap-3"><button type="button" onClick={() => navigate('/')} className="flex items-center gap-1 text-xs font-semibold text-on-surface-variant hover:text-primary"><ArrowLeft className="h-4 w-4" />返回今日任务</button><span className="rounded-full bg-primary-container px-3 py-1 text-xs font-semibold text-primary">{stage.level} · {stage.title}</span></div>
      {mission ? <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]"><FocusHUD mission={mission} onFinish={() => navigate('/chat')} /><aside className="space-y-5"><SocraticCard highlight className="p-5"><p className="flex items-center gap-1.5 text-xs font-semibold text-primary"><Sparkles className="h-4 w-4" />这段时间要做什么</p><h1 className="mt-2 font-heading text-xl font-bold">{mission.title}</h1><p className="mt-2 flex items-center gap-1 text-xs text-on-surface-variant"><Clock3 className="h-3.5 w-3.5" />{mission.durationMinutes} 分钟</p><ol className="mt-4 space-y-3">{mission.steps.map((step, index) => <li key={step} className="flex gap-2 text-xs leading-6"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface-container font-bold text-primary">{index + 1}</span><span>{step}</span></li>)}</ol></SocraticCard><SocraticCard className="p-5"><div className="flex items-center gap-2"><BookOpen className="h-4 w-4 text-primary" /><h2 className="text-sm font-semibold">本轮材料</h2></div><p className="mt-2 text-sm font-semibold">{stage.subtitle}</p><p className="mt-2 line-clamp-4 text-xs leading-6 text-on-surface-variant">{stage.summary}</p></SocraticCard></aside></div> : <SocraticCard className="p-10 text-center"><h1 className="font-heading text-2xl font-bold">还没有生成今日任务</h1><p className="mt-3 text-sm text-on-surface-variant">先完成情绪签到，看山会为你准备一段合适的专注时间。</p><Button className="mt-5" onClick={() => navigate('/')}>去生成任务</Button></SocraticCard>}
    </div>
  )
}
