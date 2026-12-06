// Adapted from Curator: frontend/src/components/domain/MaterialSidebar.jsx
import { FileText, BookOpen, Quote } from 'lucide-react'
import { describeMaterialType } from '../../lib/rag-materials-domain'

// AI 教学大脑阶段 A：AI 引用材料面板（spec 2026-10-12 §4.2）
// 展示本轮导师回复实际注入的 RAG 材料来源（PDF 划线/复习卡），让学生看见「AI 根据什么在讲」。
const MaterialSourceCard = ({ material }) => {
  const meta = describeMaterialType(material.type)
  const Icon = material.type === 'review_card' ? BookOpen : Quote

  return (
    <div className="rounded-xl border border-outline-variant/30 bg-surface-container-low p-3">
      <div className="flex items-start gap-2">
        <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 text-primary">
          <Icon className="w-3.5 h-3.5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] text-on-surface-variant">
            <span className="px-1.5 py-0.5 rounded-md bg-surface-container-high">{meta.shortLabel}</span>
            {material.page != null && <span>P{material.page}</span>}
          </div>
          <div className="mt-1 text-xs font-semibold text-on-surface break-words">{material.title}</div>
          {material.text && (
            <div className="mt-1 text-xs text-on-surface-variant leading-relaxed break-words">
              「{material.text}」
            </div>
          )}
          {material.comment && (
            <div className="mt-1.5 text-xs text-secondary leading-relaxed break-words">
              你的批注：{material.comment}
            </div>
          )}
          {material.answer && (
            <div className="mt-1.5 text-xs text-secondary leading-relaxed break-words">
              答案要点：{material.answer}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

const MaterialSidebar = ({ materials = [] }) => {
  if (!materials || materials.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-12 px-6 text-center">
        <div className="w-11 h-11 rounded-2xl bg-surface-container-high flex items-center justify-center text-on-surface-variant">
          <FileText className="w-5 h-5" />
        </div>
        <div className="text-sm font-semibold text-on-surface">暂无引用材料</div>
        <div className="text-xs text-on-surface-variant leading-relaxed max-w-[240px]">
          当 AI 回答引用你的 PDF 划线、批注或复习卡时，来源会显示在这里。
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2.5 p-4 overflow-y-auto">
      <div className="text-xs text-on-surface-variant">
        本轮导师回复参考了以下 {materials.length} 条你自己的学习材料：
      </div>
      {materials.map((material) => (
        <MaterialSourceCard key={material.id} material={material} />
      ))}
    </div>
  )
}

export default MaterialSidebar
