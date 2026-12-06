// Adapted from Curator: frontend/src/components/ui/EvidenceGem.jsx
const EVIDENCE_MAP = {
  explain: { label: '解释', desc: '阐明本质原理', classes: 'text-evidence-explain bg-evidence-explain-bg border-evidence-explain/35', dot: 'bg-evidence-explain' },
  example: { label: '举例', desc: '给出落地实例', classes: 'text-evidence-example bg-evidence-example-bg border-evidence-example/35', dot: 'bg-evidence-example' },
  compare: { label: '比较', desc: '维度辨析异同', classes: 'text-evidence-compare bg-evidence-compare-bg border-evidence-compare/35', dot: 'bg-evidence-compare' },
  transfer: { label: '迁移', desc: '新情境中应用', classes: 'text-evidence-transfer bg-evidence-transfer-bg border-evidence-transfer/35', dot: 'bg-evidence-transfer' },
}

export default function EvidenceGem({ type = 'explain', collected = false, detail = '', size = 'md', onClick }) {
  const meta = EVIDENCE_MAP[type] || EVIDENCE_MAP.explain
  const sizeClasses = { sm: 'px-2 py-0.5 text-label-sm gap-1', md: 'px-2.5 py-1 text-label-sm gap-1.5', lg: 'px-3 py-1.5 text-label-lg gap-2' }[size] || 'px-2.5 py-1 text-label-sm gap-1.5'
  return (
    <div
      onClick={onClick}
      className={`inline-flex items-center rounded-control border font-medium transition-all duration-300 ${collected ? `${meta.classes} shadow-xs font-semibold` : 'border-dashed border-border-strong/70 text-on-surface-variant/65 opacity-75'} ${sizeClasses}`}
      title={detail || meta.desc}
    >
      <span className={`h-2 w-2 shrink-0 rounded-full transition-all duration-300 ${collected ? meta.dot : 'bg-outline/45'}`} />
      <span>{meta.label}</span>
      {collected && <span className="text-[10px] opacity-80" aria-label="已收集">✓</span>}
    </div>
  )
}
