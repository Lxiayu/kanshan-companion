// Adapted from Curator: frontend/src/components/domain/PrepLessonCard.jsx
import { Sparkles, HelpCircle, ClipboardList, AlertTriangle, TrendingDown } from 'lucide-react'
import Button from '../ui/Button'

// AI 教学大脑阶段 B：今日备课计划卡（prep_lessons 产物，spec 2026-10-12 §4.1 PrepLessonCard）
const PrepLessonCard = ({ view, onStart }) => {
  if (!view) return null

  return (
    <div className="rounded-2xl border border-primary/25 bg-primary-container/20 p-5">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-primary text-on-primary flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-on-surface">今日备课已就绪</h4>
            <p className="text-[11px] text-on-surface-variant">
              {view.date || '今日'}
              {view.estimatedMinutes ? ` · 预计 ${view.estimatedMinutes} 分钟` : ''}
            </p>
          </div>
        </div>
        {!view.rest && onStart && (
          <Button variant="primary" size="sm" onClick={onStart}>
            开始学习
          </Button>
        )}
      </div>

      <p className="text-sm text-on-surface font-medium mb-3 leading-relaxed">
        {view.rest ? `🌿 ${view.goal}` : `📋 ${view.goal}`}
      </p>

      {!view.rest && (
        <>
          <div className="flex flex-wrap items-center gap-2 mb-3 text-[11px] text-on-surface-variant">
            {view.guideQuestions.length > 0 && (
              <span className="px-2 py-1 rounded-lg bg-surface flex items-center gap-1">
                <HelpCircle className="w-3 h-3" />
                {view.guideQuestions.length} 个引导问题
              </span>
            )}
            {view.quizCount > 0 && (
              <span className="px-2 py-1 rounded-lg bg-surface flex items-center gap-1">
                <ClipboardList className="w-3 h-3" />
                {view.quizCount} 题小测
              </span>
            )}
          </div>

          {view.weakConcepts.length > 0 && (
            <div className="mb-2">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-on-surface-variant mb-1">
                <TrendingDown className="w-3 h-3" />
                优先巩固
              </div>
              <div className="flex flex-wrap gap-1.5">
                {view.weakConcepts.map((w) => (
                  <span key={w.concept} className="px-2 py-0.5 rounded-full bg-surface text-xs text-on-surface border border-outline-variant/40">
                    {w.concept}{w.pMastery != null ? ` ${(w.pMastery * 100).toFixed(0)}%` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}

          {view.forgettingWarnings.length > 0 && (
            <div>
              <div className="flex items-center gap-1 text-[11px] font-semibold text-on-surface-variant mb-1">
                <AlertTriangle className="w-3 h-3" />
                遗忘预警
              </div>
              <div className="flex flex-wrap gap-1.5">
                {view.forgettingWarnings.map((w) => (
                  <span key={w.concept} className="px-2 py-0.5 rounded-full bg-surface text-xs text-secondary border border-secondary/30">
                    {w.concept}{w.retrievability != null ? ` R=${w.retrievability}` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default PrepLessonCard
