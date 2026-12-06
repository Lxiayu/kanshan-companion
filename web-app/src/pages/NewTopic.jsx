import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Download, Sparkles } from 'lucide-react'
import { getLocalWorkbenchState, updateLocalWorkbench } from '../lib/database'
import Button from '../components/ui/Button'
import SocraticCard from '../components/ui/SocraticCard'

const PHASES = [
  { title: '核心概念', objective: '说出这个领域的核心概念与边界', evidence: ['explain', 'example'] },
  { title: '关键方法', objective: '掌握解决这类问题的关键方法与判断标准', evidence: ['explain', 'compare'] },
  { title: '实战练习', objective: '在一个真实小任务中应用所学方法', evidence: ['example', 'transfer'] },
  { title: '复盘评估', objective: '复盘错误、总结规律并生成复习卡', evidence: ['explain', 'transfer'] },
]

export default function NewTopic() {
  const [topic, setTopic] = useState('')
  const [outcome, setOutcome] = useState('')
  const [level, setLevel] = useState('novice')
  const [backupError, setBackupError] = useState('')
  const navigate = useNavigate()

  function exportCurrentTopic() {
    const state = getLocalWorkbenchState()
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), state }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `kanshan-topic-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  function createTopic(event) {
    event.preventDefault()
    const title = topic.trim()
    if (!title) return
    const existing = getLocalWorkbenchState()
    const hasExisting = existing.messages.length > 0 || existing.focusSessions.length > 0 || existing.cards.length > 0 || existing.reviewEvents.length > 0 || existing.reflectionEvents.length > 0 || existing.activityDates.length > 0 || existing.examPlans.length > 0 || existing.completedStages.length > 0 || existing.roadmapTitle !== 'AI 学习：从小白到大师'
    if (hasExisting) {
      let backupOk = false
      try {
        const backupKey = 'kanshan-sprint-v1:topic-backup'
        const backups = JSON.parse(localStorage.getItem(backupKey) || '[]')
        backups.unshift({ savedAt: new Date().toISOString(), state: existing })
        localStorage.setItem(backupKey, JSON.stringify(backups.slice(0, 3)))
        backupOk = true
      } catch { /* export remains available */ }
      if (!backupOk) {
        setBackupError('自动备份失败，已阻止覆盖。请先点击「导出当前主题」保存数据后重试。')
        return
      }
      setBackupError('')
      if (!window.confirm('当前主题已自动备份。继续创建新主题会替换当前工作台，确定继续吗？')) return
    }
    const now = new Date().toISOString()
    const prefix = `topic-${Date.now()}`
    const nodes = PHASES.map((phase, index) => {
      const id = `${prefix}-${index + 1}`
      return {
        _id: id, id, roadmap_id: 'ai-learning-path', title: `${title} · ${phase.title}`,
        objective: phase.objective, description: outcome.trim() || `围绕${title}建立可执行的学习路径。`,
        key_concepts: [title, phase.title, '实践应用'], order_index: index + 1,
        status: index === 0 ? 'active' : 'pending', prerequisite_node_ids: index ? [`${prefix}-${index}`] : [],
        evidence_required: phase.evidence, evidence_collected: {}, mastery_cap: 1,
        review_trigger: index === PHASES.length - 1, node_type: 'knowledge',
        canvas_position: { x: 120 + index * 330, y: 160 + (index % 2) * 220 }, created_at: now, updated_at: now,
      }
    })
    const sessions = nodes.map((node) => ({ _id: `session-${node._id}`, roadmap_id: 'ai-learning-path', current_stage_id: node._id, stage_id: node._id, topic: title, status: 'active', phase: 'explain', understanding_level: 0, message_count: 0, created_at: now, updated_at: now }))
    const taskCards = nodes.map((node) => ({ _id: `task-${node._id}`, session_id: `session-${node._id}`, roadmap_id: 'ai-learning-path', node_id: node._id, topic: title, stage_title: node.title, objectives: [node.objective], key_concepts: node.key_concepts, evidence_required: node.evidence_required, evidence_collected: {}, mastery_cap: 1, review_trigger: node.review_trigger }))
    const cards = [
      { id: `card-${prefix}-1`, stageId: nodes[0]._id, front: `${title}的核心问题是什么？`, back: outcome.trim() || `用自己的话解释${title}的核心概念与适用边界。`, concept: title, dueAt: now, reviews: 0, lapses: 0, lastRating: null, masteryLevel: 'new', flagged: false, criteria: [], difficulty: 'medium', cognitiveLevel: 'understanding', interval: 0, easeFactor: 2.5, streak: 0, repetitions: 0, createdAt: now, updatedAt: now },
      { id: `card-${prefix}-2`, stageId: nodes[0]._id, front: `如何判断自己真正理解了${title}？`, back: '能解释原因、给出例子，并在一个新情境中应用。', concept: '理解检验', dueAt: now, reviews: 0, lapses: 0, lastRating: null, masteryLevel: 'new', flagged: false, criteria: [], difficulty: 'medium', cognitiveLevel: 'application', interval: 0, easeFactor: 2.5, streak: 0, repetitions: 0, createdAt: now, updatedAt: now },
    ]
    updateLocalWorkbench((state) => ({
      ...state, roadmapTitle: title, roadmapDescription: outcome.trim() || `围绕${title}建立可执行的学习路径。`,
      nodes, sessions, taskCards, cards, stageId: nodes[0]._id, completedStages: [], understanding: {}, activeMission: null,
      messages: [], focusSessions: [], reviewEvents: [], reflectionEvents: [], activityDates: [], examPlans: [],
    }))
    navigate('/roadmap')
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 py-6">
      <section className="text-center"><span className="inline-flex items-center gap-1.5 rounded-full bg-primary-container px-3 py-1 text-xs font-semibold text-primary"><Sparkles className="h-3.5 w-3.5" />本地生成 · 无需登录</span><h1 className="mt-3 font-heading text-3xl font-bold">开辟新的学习主题</h1><p className="mt-2 text-sm text-on-surface-variant">看山会把目标拆成四个可学习节点，并保存在本机。</p></section>
      <SocraticCard className="p-6">
        <form onSubmit={createTopic} className="space-y-4">
          <label className="block text-sm font-semibold">学习主题<input value={topic} onChange={(event) => setTopic(event.target.value)} placeholder="例如：机器学习、React、摄影构图" className="mt-2 w-full rounded-xl border border-outline-variant/60 bg-surface px-4 py-3 text-sm font-normal outline-none focus:border-primary" required /></label>
          <label className="block text-sm font-semibold">希望达到的结果<textarea value={outcome} onChange={(event) => setOutcome(event.target.value)} placeholder="例如：能独立完成一个小项目，并解释关键设计" rows={3} className="mt-2 w-full resize-none rounded-xl border border-outline-variant/60 bg-surface px-4 py-3 text-sm font-normal outline-none focus:border-primary" /></label>
          <div><p className="text-sm font-semibold">当前水平</p><div className="mt-2 grid grid-cols-3 gap-2">{[['novice', '零基础'], ['beginner', '初学'], ['intermediate', '进阶']].map(([key, label]) => <button key={key} type="button" onClick={() => setLevel(key)} className={`rounded-xl border px-3 py-2 text-sm ${level === key ? 'border-primary bg-primary-container text-primary' : 'border-outline-variant/60 text-on-surface-variant'}`}>{label}</button>)}</div></div>
          {backupError && <p role="alert" className="rounded-xl border border-error/20 bg-error/5 p-3 text-xs leading-6 text-error">{backupError}</p>}
          <div className="flex flex-col gap-2 sm:flex-row"><Button type="button" variant="outline" className="sm:w-auto" onClick={exportCurrentTopic} icon={<Download className="h-4 w-4" />}>导出当前主题</Button><Button type="submit" className="w-full sm:flex-1" disabled={!topic.trim()} icon={<ArrowRight className="h-4 w-4" />}>生成学习路线</Button></div>
        </form>
      </SocraticCard>
    </div>
  )
}
