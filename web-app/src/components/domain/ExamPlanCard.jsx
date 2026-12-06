// Adapted from Curator: frontend/src/components/domain/ExamPlanCard.jsx
import { useState } from 'react'
import { GraduationCap, CalendarDays, Plus, Loader2 } from 'lucide-react'
import Button from '../ui/Button'

// AI 教学大脑阶段 C：考试目标倒推卡（exam_plans，spec 2026-10-12 §5）
// 上半：最近考试计划（倒计时 + 分阶段）；下半：生成表单（考试名 + 可选日期）。
const ExamPlanCard = ({ view, generating, onGenerate }) => {
  const [examName, setExamName] = useState('')
  const [examDate, setExamDate] = useState('')

  const submit = () => {
    const name = examName.trim()
    if (!name || generating) return
    onGenerate({ examName: name, examDate: examDate || null })
  }

  return (
    <div className="rounded-2xl border border-outline-variant/60 bg-surface p-5 shadow-xs">
      <div className="flex items-center gap-2 mb-4">
        <GraduationCap className="w-4 h-4 text-primary" />
        <h4 className="text-sm font-bold text-on-surface">考试目标倒推</h4>
        {view?.daysLeft != null && (
          <span className="ml-auto px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-bold">
            D-{view.daysLeft}
          </span>
        )}
      </div>

      {view && (
        <div className="mb-4">
          <div className="flex items-center gap-1.5 text-xs text-on-surface-variant mb-1">
            <CalendarDays className="w-3 h-3" />
            {view.examName}{view.examDate ? ` · ${view.examDate}` : ''}
            {view.dailyMinutes ? ` · 每日 ${view.dailyMinutes} 分钟` : ''}
          </div>
          <p className="text-xs text-on-surface font-medium mb-2 leading-relaxed">{view.goal}</p>
          <div className="space-y-1.5">
            {view.phases.map((phase, index) => (
              <div key={`${phase.name}-${index}`} className="p-2 rounded-xl bg-surface-container-low text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-on-surface">{index + 1}. {phase.name}</span>
                  {phase.weeks != null && <span className="text-on-surface-variant">{phase.weeks} 周</span>}
                </div>
                {phase.focus && <p className="text-on-surface-variant mt-0.5 leading-relaxed">{phase.focus}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <input
          type="text"
          value={examName}
          onChange={(e) => setExamName(e.target.value)}
          placeholder="考试名称，如：软考-软件设计师"
          className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-outline-variant/60 text-xs text-on-surface outline-none focus:border-primary"
          disabled={generating}
        />
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
            className="flex-1 px-3 py-2 rounded-xl bg-surface-container-low border border-outline-variant/60 text-xs text-on-surface outline-none focus:border-primary"
            disabled={generating}
          />
          <Button
            variant="primary"
            size="sm"
            onClick={submit}
            disabled={generating || !examName.trim()}
            icon={generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
          >
            {generating ? '生成中…' : view ? '重新生成' : '生成计划'}
          </Button>
        </div>
      </div>
    </div>
  )
}

export default ExamPlanCard
