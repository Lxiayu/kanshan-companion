// Adapted from Curator: frontend/src/components/domain/LevelStreamView.jsx
import { CheckCircle2, PlayCircle, Lock, ArrowRight } from 'lucide-react'

export default function LevelStreamView({
  nodes = [],
  onSelectNode,
  onStart,
  activeNodeId = '',
}) {
  return (
    <div className="flex flex-col gap-3 p-4 bg-background">
      <div className="flex items-center justify-between pb-2 border-b border-outline-variant/40">
        <div>
          <h3 className="text-sm font-bold text-on-surface">关卡地铁流 (Level Path Stream)</h3>
          <p className="text-[11px] text-on-surface-variant">针对移动端定制的垂直探险线路</p>
        </div>
        <span className="text-xs bg-primary-container text-primary font-bold px-2 py-0.5 rounded-full">
          {nodes.filter(n => (n.data?.status || n.status) === 'completed').length} / {nodes.length} 通关
        </span>
      </div>

      <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-outline-variant/60">
        {nodes.map((node, index) => {
          const nodeId = node._id || node.id
          const status = node.data?.status || node.status || 'pending'
          const isActive = nodeId === activeNodeId || status === 'active'
          const isCompleted = status === 'completed'
          const isLocked = status === 'locked'
          const concepts = node.data?.key_concepts || node.key_concepts || []
          const evidence = node.data?.evidence_required || node.evidence_required || []

          return (
            <div
              key={nodeId}
              onClick={() => onSelectNode(nodeId)}
              className={`
                relative p-3.5 rounded-xl border transition-all cursor-pointer bg-surface
                ${isActive
                  ? 'border-primary ring-2 ring-primary/20 shadow-sm'
                  : isCompleted
                    ? 'border-primary/30 bg-primary-container/10'
                    : 'border-outline-variant/60'
                }
              `}
            >
              {/* Timeline marker */}
              <div
                className={`
                  absolute -left-6 top-4 w-5 h-5 rounded-full -translate-x-1/2 flex items-center justify-center text-[10px] font-bold border-2
                  ${isCompleted
                    ? 'bg-primary border-primary text-on-primary'
                    : isActive
                      ? 'bg-secondary border-secondary text-on-secondary animate-pulse'
                      : 'bg-surface border-outline-variant text-on-surface-variant'
                  }
                `}
              >
                {isCompleted ? '✓' : index + 1}
              </div>

              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="text-xs font-bold text-on-surface truncate">
                      {node.data?.label || node.data?.title || node.title || `关卡 ${index + 1}`}
                    </span>
                    {isActive && (
                      <span className="text-[10px] bg-secondary-container text-secondary font-bold px-1.5 py-0.2 rounded">
                        正在研学
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-on-surface-variant line-clamp-2">
                    {node.data?.summary || node.data?.objective || node.objective || node.summary || '第一性原理推演与苏格拉底小测通关'}
                  </p>
                  {concepts.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {concepts.slice(0, 3).map((concept) => <span key={concept} className="rounded-control border border-border-subtle bg-surface-container-low px-1.5 py-0.5 text-[9px] text-on-surface-variant">{concept}</span>)}
                    </div>
                  )}
                  {evidence.length > 0 && <p className="mt-1.5 text-[9px] text-on-surface-variant/75">需要证据：{evidence.join(' · ')}</p>}
                  {isActive && onStart && (
                    <button type="button" onClick={(event) => { event.stopPropagation(); onStart(nodeId) }} className="mt-2 rounded-lg bg-primary px-3 py-1.5 text-[11px] font-semibold text-on-primary">开始学习</button>
                  )}
                </div>

                <div className="shrink-0 flex items-center">
                  {isCompleted ? (
                    <CheckCircle2 className="w-4 h-4 text-primary" />
                  ) : isActive ? (
                    <PlayCircle className="w-4 h-4 text-secondary" />
                  ) : isLocked ? (
                    <Lock className="w-4 h-4 text-on-surface-variant/40" />
                  ) : (
                    <ArrowRight className="w-4 h-4 text-on-surface-variant/40" />
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
