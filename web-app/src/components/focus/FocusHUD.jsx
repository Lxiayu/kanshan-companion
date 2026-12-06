import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Pause, Play, Square } from 'lucide-react'
import { useWorkbench } from '../../hooks/useWorkbench'
import { buildFocusPlan, formatFocusTime, nextFocusBubble } from '../../../../shared/focus-domain.js'
import Button from '../ui/Button'

export default function FocusHUD({ mission, onFinish }) {
  const { state, setFocusStatus, recordFocusSession } = useWorkbench()
  const plan = buildFocusPlan(mission?.durationMinutes || state.availableMinutes)
  const [remaining, setRemaining] = useState(plan.totalSeconds)
  const [status, setStatus] = useState('idle')
  const [bubble, setBubble] = useState('')
  const endsAtRef = useRef(0)
  const startedAtRef = useRef(null)
  const snapshotRef = useRef(null)
  const statusRef = useRef(status)
  const remainingRef = useRef(remaining)
  const persistIncompleteRef = useRef(null)
  const recordFocusSessionRef = useRef(recordFocusSession)
  const emittedRef = useRef([])
  const finishedRef = useRef(false)
  const progress = plan.totalSeconds > 0 ? ((plan.totalSeconds - remaining) / plan.totalSeconds) * 100 : 0

  useEffect(() => {
    statusRef.current = status
    remainingRef.current = remaining
  }, [status, remaining])

  useEffect(() => {
    recordFocusSessionRef.current = recordFocusSession
    persistIncompleteRef.current = () => {
      if (finishedRef.current || !['running', 'paused'].includes(statusRef.current) || !snapshotRef.current) return
      finishedRef.current = true
      recordFocusSessionRef.current({ durationSeconds: plan.totalSeconds - remainingRef.current, completed: false, ...snapshotRef.current })
    }
  })

  useEffect(() => {
    const persist = () => persistIncompleteRef.current?.()
    window.addEventListener('pagehide', persist)
    return () => { window.removeEventListener('pagehide', persist); persist() }
  }, [])

  useEffect(() => {
    if (status !== 'running') return undefined
    const tick = () => setRemaining(Math.max(0, Math.ceil((endsAtRef.current - Date.now()) / 1000)))
    const timer = window.setInterval(tick, 250)
    return () => window.clearInterval(timer)
  }, [status])

  useEffect(() => {
    if (status !== 'running' || remaining > 0 || finishedRef.current) return
    finishedRef.current = true
    setStatus('completed')
    setFocusStatus('completed')
    setBubble('这一段完成了。接下来，把学到的话说出来。')
    recordFocusSession({ durationSeconds: plan.totalSeconds, completed: true, ...snapshotRef.current })
  }, [remaining, status, plan.totalSeconds, recordFocusSession, setFocusStatus])

  useEffect(() => {
    if (status !== 'running') return
    const next = nextFocusBubble({ progress, emitted: emittedRef.current, mood: state.mood })
    if (!next) return
    emittedRef.current.push(next.progress)
    setBubble(next.bubble)
  }, [progress, state.mood, status])

  function start() {
    const resetRemaining = status === 'completed' ? plan.totalSeconds : remaining
    if (status === 'completed') {
      setRemaining(resetRemaining)
      emittedRef.current = []
      finishedRef.current = false
      startedAtRef.current = new Date().toISOString()
    } else if (!startedAtRef.current) {
      startedAtRef.current = new Date().toISOString()
    }
    snapshotRef.current = { stageId: state.stageId, missionId: mission?.id || state.activeMission?.id || null, startedAt: startedAtRef.current }
    endsAtRef.current = Date.now() + resetRemaining * 1000
    setStatus('running')
    setFocusStatus('focusing')
  }

  function pause() {
    setRemaining(Math.max(0, Math.ceil((endsAtRef.current - Date.now()) / 1000)))
    setStatus('paused')
    setFocusStatus('paused')
    setBubble('休息好了就继续，不着急。')
  }

  function finishEarly() {
    if (finishedRef.current) return
    finishedRef.current = true
    const durationSeconds = plan.totalSeconds - remaining
    setStatus('completed')
    setFocusStatus('completed')
    setBubble('先停在这里也很好。把刚刚学到的说出来，就算完成。')
    recordFocusSession({ durationSeconds, completed: false, ...snapshotRef.current })
  }

  return (
    <section className="rounded-3xl border border-primary/15 bg-surface p-6 shadow-sm sm:p-8" aria-label="陪伴专注计时">
      <div className="flex flex-col items-center">
        <div className="relative flex h-56 w-56 items-center justify-center rounded-full" style={{ background: `conic-gradient(var(--color-primary) ${progress * 3.6}deg, var(--color-surface-container) 0deg)` }}>
          <div className="flex h-[208px] w-[208px] flex-col items-center justify-center rounded-full bg-surface">
            <p className="text-xs font-semibold tracking-widest text-primary">{status === 'running' ? '看山正在陪你' : status === 'paused' ? '休息一下' : status === 'completed' ? '这一段完成了' : '准备好就开始'}</p>
            <p className="mt-2 font-heading text-5xl font-bold tabular-nums" data-testid="focus-time">{formatFocusTime(remaining)}</p>
            <p className="mt-2 text-xs text-on-surface-variant">共 {plan.durationMinutes} 分钟 · {Math.round(progress)}%</p>
          </div>
        </div>
        <p className="mt-5 min-h-12 max-w-md text-center text-sm leading-7 text-on-surface-variant" role="status">{bubble || '我在这里，慢慢来。'}</p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {status === 'running' ? <Button variant="outline" onClick={pause} icon={<Pause className="h-4 w-4" />}>暂停</Button> : status !== 'completed' ? <Button onClick={start} icon={<Play className="h-4 w-4" />}>{status === 'paused' ? '继续专注' : '开始陪伴专注'}</Button> : <Button onClick={onFinish} icon={<ArrowRight className="h-4 w-4" />}>进入苏格拉底复盘</Button>}
          {(status === 'running' || status === 'paused') && <Button variant="ghost" onClick={finishEarly} icon={<Square className="h-4 w-4" />}>提前结束</Button>}
        </div>
      </div>
    </section>
  )
}
