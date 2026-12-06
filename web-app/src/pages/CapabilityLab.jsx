import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Compass, FlaskConical, Gauge, Layers3, RefreshCcw, Target } from 'lucide-react'
import { useWorkbench } from '../hooks/useWorkbench'
import { conceptCatalog, diagnoseUnderstanding, buildTransferTasks, buildCalibrationReport, assessFreshness, compileLearningGoal, getConcept } from '../lib/learning-evidence'
import Button from '../components/ui/Button'

const TABS = [
  { id: 'diagnose', label: '概念体检', icon: FlaskConical },
  { id: 'transfer', label: '迁移训练', icon: Layers3 },
  { id: 'calibration', label: '校准', icon: Gauge },
  { id: 'freshness', label: '新鲜度', icon: RefreshCcw },
  { id: 'goal', label: '目标编译', icon: Target },
]

const FLAG_LABELS = {
  overconfident: { label: '高信心低表现', className: 'text-secondary bg-secondary-container/50 border-secondary/25' },
  underconfident: { label: '低信心已掌握', className: 'text-tertiary bg-tertiary-container/50 border-tertiary/25' },
  aligned: { label: '基本一致', className: 'text-primary bg-primary-container/45 border-primary/20' },
}

const FRESHNESS_STYLES = {
  fresh: { label: '新鲜', className: 'text-primary bg-primary-container/45 border-primary/20' },
  aging: { label: '需要复查', className: 'text-tertiary bg-tertiary-container/50 border-tertiary/25' },
  stale: { label: '可能过时', className: 'text-secondary bg-secondary-container/50 border-secondary/25' },
  unknown: { label: '缺少日期', className: 'text-on-surface-variant bg-surface-container border-border-subtle' },
}

export default function CapabilityLab() {
  const navigate = useNavigate()
  const { state, evidenceSummary, addEvidenceRecord, setLearningGoal } = useWorkbench()
  const [tab, setTab] = useState('diagnose')
  const [conceptId, setConceptId] = useState('context')
  const [answer, setAnswer] = useState('')
  const [diagnosis, setDiagnosis] = useState(null)
  const [transferAnswers, setTransferAnswers] = useState({})
  const [goalInput, setGoalInput] = useState(state.learningGoal || '')
  const [compiledGoal, setCompiledGoal] = useState(null)

  const concept = getConcept(conceptId)
  const transferTasks = buildTransferTasks({ conceptId })
  const calibration = buildCalibrationReport(
    state.reviewEvents
      .filter((event) => Number.isFinite(Number(event.predicted)))
      .map((event) => ({ concept: event.concept || '未分组', predicted: event.predicted, actual: event.rating === 'again' ? 0 : 1 })),
  )
  const freshness = conceptCatalog.map((item) => {
    const lastEvidence = [...state.evidenceRecords].reverse().find((record) => record.conceptId === item.id)
    return { concept: item, result: assessFreshness({ learnedAt: lastEvidence?.createdAt, volatility: item.volatility }) }
  })

  function runDiagnosis() {
    const result = diagnoseUnderstanding({ conceptId, text: answer })
    setDiagnosis(result)
    if (result.verdict === 'likely-understood') {
      addEvidenceRecord({ concept: concept.label, conceptId: concept.id, type: 'explain', quality: 'good' })
    } else if (result.verdict === 'needs-verification') {
      addEvidenceRecord({ concept: concept.label, conceptId: concept.id, type: 'explain', quality: 'partial' })
    }
  }

  function recordTransfer(kind) {
    const value = (transferAnswers[kind] || '').trim()
    if (value.length < 6) return
    addEvidenceRecord({ concept: concept.label, conceptId: concept.id, type: kind === 'boundary' ? 'compare' : kind === 'far' ? 'transfer' : 'example', quality: value.length >= 30 ? 'good' : 'partial' })
    setTransferAnswers((current) => ({ ...current, [kind]: '' }))
  }

  function compileGoal() {
    const compiled = compileLearningGoal({ goal: goalInput })
    setCompiledGoal(compiled)
    setLearningGoal(goalInput)
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="contour-backdrop overflow-hidden rounded-panel border border-border-subtle bg-surface/78 p-6 shadow-card md:p-8">
        <p className="text-label-md font-semibold text-primary">能力实验室</p>
        <h1 className="mt-2 font-heading text-display-md font-semibold tracking-tight text-on-surface">别猜自己会不会。</h1>
        <p className="mt-3 max-w-2xl text-body-lg leading-relaxed text-on-surface-variant">
          这里不给你一个模糊的掌握百分比。它检查你的解释里有没有认知缺口，用迁移任务验证，再拿真实表现校准你的信心。
        </p>
        <div className="mt-5 flex flex-wrap gap-2 text-label-md">
          <span className="rounded-full bg-primary-container/60 px-3 py-1 text-primary">证据覆盖 {evidenceSummary.coverage}%</span>
          <span className="rounded-full bg-surface-container px-3 py-1 text-on-surface-variant">最薄弱：{evidenceSummary.weakestType}</span>
          <span className="rounded-full bg-surface-container px-3 py-1 text-on-surface-variant">共 {evidenceSummary.total} 条证据</span>
        </div>
      </header>

      <div className="flex gap-1 overflow-x-auto rounded-control border border-border-subtle bg-surface/70 p-1">
        {TABS.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-control px-3 text-label-md font-semibold transition-colors ${tab === item.id ? 'bg-primary text-on-primary shadow-xs' : 'text-on-surface-variant hover:bg-surface-container-high'}`}
            >
              <Icon className="h-3.5 w-3.5" />{item.label}
            </button>
          )
        })}
      </div>

      {tab === 'diagnose' && (
        <section className="space-y-4">
          <div className="rounded-panel border border-border-subtle bg-surface/72 p-5">
            <label className="block text-label-md font-semibold text-on-surface-variant">选择概念</label>
            <div className="mt-2 flex flex-wrap gap-2">
              {conceptCatalog.map((item) => (
                <button key={item.id} type="button" onClick={() => { setConceptId(item.id); setDiagnosis(null); setAnswer('') }} className={`rounded-control border px-3 py-1.5 text-label-md font-semibold transition-colors ${conceptId === item.id ? 'border-primary bg-primary-container/60 text-primary' : 'border-border-subtle text-on-surface-variant hover:border-primary/40'}`}>{item.label}</button>
              ))}
            </div>
            <p className="mt-4 rounded-control bg-surface-container-low/60 px-3 py-2.5 text-body-sm leading-6 text-on-surface-variant">{concept.summary}</p>
            <label className="mt-4 block text-label-md font-semibold text-on-surface-variant" htmlFor="diagnose-answer">用你自己的话说一遍</label>
            <textarea
              id="diagnose-answer"
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              rows={4}
              placeholder={`例如：${concept.label}是……`}
              className="mt-2 w-full resize-none rounded-control border border-border-strong bg-surface px-3 py-2.5 text-body-md text-on-surface outline-none focus:border-primary"
            />
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between lg:pr-40">
              <p className="text-label-sm text-on-surface-variant">系统只标记可疑缺口，不会直接判定你会或不会。</p>
              <Button onClick={runDiagnosis} disabled={!answer.trim()} className="shrink-0">检查我的解释</Button>
            </div>
          </div>

          {diagnosis && (
            <div className="rounded-panel border border-border-subtle bg-surface/72 p-5" role="status">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full border px-3 py-1 text-label-sm font-semibold ${diagnosis.verdict === 'likely-understood' ? 'border-primary/25 bg-primary-container/50 text-primary' : diagnosis.verdict === 'needs-verification' ? 'border-secondary/25 bg-secondary-container/50 text-secondary' : 'border-border-subtle bg-surface-container text-on-surface-variant'}`}>
                  {diagnosis.verdict === 'likely-understood' ? '暂未发现明显混淆' : diagnosis.verdict === 'needs-verification' ? '发现可疑缺口' : '证据不足'}
                </span>
                <span className="text-label-sm text-on-surface-variant">证据等级：{diagnosis.evidenceLevel}</span>
              </div>
              <p className="mt-3 text-body-sm leading-6 text-on-surface-variant">{diagnosis.note}</p>
              {diagnosis.signals.map((signal) => (
                <div key={signal.id} className="mt-3 rounded-control border border-secondary/20 bg-secondary-container/25 p-3">
                  <p className="text-title-sm font-semibold text-on-secondary-container">{signal.label}</p>
                  <p className="mt-1 text-body-sm leading-6 text-on-surface-variant">修正：{signal.correction}</p>
                  <p className="mt-2 text-body-sm font-medium leading-6 text-on-surface">验证问题：{signal.probe}</p>
                </div>
              ))}
              {diagnosis.verificationProbe && diagnosis.signals.length === 0 && (
                <p className="mt-3 rounded-control bg-surface-container-low/60 px-3 py-2.5 text-body-sm leading-6 text-on-surface">下一步验证：{diagnosis.verificationProbe}</p>
              )}
            </div>
          )}
        </section>
      )}

      {tab === 'transfer' && (
        <section className="space-y-4">
          <div className="rounded-panel border border-border-subtle bg-surface/72 p-5">
            <h2 className="font-heading text-headline-sm font-bold text-on-surface">{concept.label} · 迁移训练</h2>
            <p className="mt-1 text-body-sm text-on-surface-variant">复述只能证明你记得；迁移才能证明你会用。</p>
          </div>
          {transferTasks.map((task) => (
            <div key={task.kind} className="rounded-panel border border-border-subtle bg-surface/72 p-5">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-surface-container px-2.5 py-1 text-label-sm font-semibold text-on-surface-variant">{task.title}</span>
                <span className="text-label-sm text-on-surface-variant">需要 {task.evidenceRequired} 证据</span>
              </div>
              <p className="mt-2 text-body-md leading-7 text-on-surface">{task.prompt}</p>
              <textarea
                value={transferAnswers[task.kind] || ''}
                onChange={(event) => setTransferAnswers((current) => ({ ...current, [task.kind]: event.target.value }))}
                rows={3}
                placeholder="写下你的答案，至少给出一个具体例子。"
                className="mt-3 w-full resize-none rounded-control border border-border-strong bg-surface px-3 py-2.5 text-body-md text-on-surface outline-none focus:border-primary"
              />
              <div className="mt-2 flex justify-end"><Button size="sm" variant="outline" onClick={() => recordTransfer(task.kind)} disabled={(transferAnswers[task.kind] || '').trim().length < 6}>记入证据</Button></div>
            </div>
          ))}
        </section>
      )}

      {tab === 'calibration' && (
        <section className="space-y-4">
          <div className="rounded-panel border border-border-subtle bg-surface/72 p-5">
            <h2 className="font-heading text-headline-sm font-bold text-on-surface">信心校准</h2>
            <p className="mt-1 text-body-sm leading-6 text-on-surface-variant">{calibration.note}</p>
            {calibration.total > 0 && (
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-control bg-surface-container-low/60 px-3 py-2.5"><p className="text-label-sm text-on-surface-variant">样本</p><p className="font-heading text-title-lg font-bold text-on-surface">{calibration.total}</p></div>
                <div className="rounded-control bg-surface-container-low/60 px-3 py-2.5"><p className="text-label-sm text-on-surface-variant">平均高估</p><p className="font-heading text-title-lg font-bold text-secondary">{calibration.overconfidence}%</p></div>
                <div className="rounded-control bg-surface-container-low/60 px-3 py-2.5"><p className="text-label-sm text-on-surface-variant">平均低估</p><p className="font-heading text-title-lg font-bold text-tertiary">{calibration.underconfidence}%</p></div>
              </div>
            )}
          </div>
          {calibration.byConcept.map((item) => (
            <div key={item.concept} className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-border-subtle bg-surface/72 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-title-sm font-semibold text-on-surface">{item.concept}</p>
                <p className="text-label-sm text-on-surface-variant">预测 {item.predicted}% · 实际 {item.actual}% · {item.samples} 次</p>
              </div>
              <span className={`rounded-full border px-3 py-1 text-label-sm font-semibold ${FLAG_LABELS[item.flag].className}`}>{FLAG_LABELS[item.flag].label}</span>
            </div>
          ))}
          {calibration.total === 0 && (
            <div className="rounded-panel border border-dashed border-border-strong/70 bg-surface-container-low/35 p-6 text-center text-body-sm text-on-surface-variant">完成几轮复习并记录预测后，这里会显示你的信心偏差。</div>
          )}
        </section>
      )}

      {tab === 'freshness' && (
        <section className="space-y-3">
          <div className="rounded-panel border border-border-subtle bg-surface/72 p-5">
            <h2 className="font-heading text-headline-sm font-bold text-on-surface">知识新鲜度</h2>
            <p className="mt-1 text-body-sm leading-6 text-on-surface-variant">快速变化领域的结论需要定期复查；稳定领域不必过度焦虑。</p>
          </div>
          {freshness.map(({ concept: item, result }) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-border-subtle bg-surface/72 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-title-sm font-semibold text-on-surface">{item.label}</p>
                <p className="text-label-sm text-on-surface-variant">{item.domain} · {result.label}{result.ageDays === null ? '' : ` · ${result.ageDays} 天前学习`}</p>
              </div>
              <span className={`rounded-full border px-3 py-1 text-label-sm font-semibold ${FRESHNESS_STYLES[result.level].className}`}>{FRESHNESS_STYLES[result.level].label}</span>
            </div>
          ))}
        </section>
      )}

      {tab === 'goal' && (
        <section className="space-y-4">
          <div className="rounded-panel border border-border-subtle bg-surface/72 p-5">
            <h2 className="font-heading text-headline-sm font-bold text-on-surface">目标编译</h2>
            <p className="mt-1 text-body-sm leading-6 text-on-surface-variant">写下一个真实目标，系统把它拆成能力项、前置关系和诊断问题，而不是先塞给你一套课程。</p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input value={goalInput} onChange={(event) => setGoalInput(event.target.value)} placeholder="例如：三个月内独立做一个 AI 应用" className="min-h-11 flex-1 rounded-control border border-border-strong bg-surface px-3 text-body-md text-on-surface outline-none focus:border-primary" />
              <Button onClick={compileGoal} disabled={!goalInput.trim()} icon={<Compass className="h-4 w-4" />}>编译能力骨架</Button>
            </div>
          </div>
          {compiledGoal && (
            <div className="space-y-3">
              <p className="text-label-sm text-on-surface-variant">{compiledGoal.note}</p>
              {compiledGoal.capabilities.map((capability, index) => {
                const prerequisiteTitles = capability.prerequisites
                  .map((id) => compiledGoal.capabilities.find((item) => item.id === id)?.title)
                  .filter(Boolean)
                return (
                  <div key={capability.id} className="rounded-panel border border-border-subtle bg-surface/72 p-4">
                    <div className="flex items-start gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-container text-label-sm font-bold text-primary">{index + 1}</span>
                      <div className="min-w-0">
                        <p className="font-heading text-title-md font-bold text-on-surface">{capability.title}</p>
                        <p className="mt-1 text-body-sm leading-6 text-on-surface-variant">诊断：{capability.diagnosticQuestion}</p>
                        {prerequisiteTitles.length > 0 && <p className="mt-1 text-label-sm text-on-surface-variant">前置：{prerequisiteTitles.join(' → ')}</p>}
                      </div>
                    </div>
                  </div>
                )
              })}
              <div className="flex justify-end"><Button variant="outline" onClick={() => navigate('/chat')} icon={<ArrowRight className="h-4 w-4" />}>开始诊断式学习</Button></div>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
