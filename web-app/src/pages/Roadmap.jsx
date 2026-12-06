// Adapted from Curator: frontend/src/pages/Roadmap.jsx
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { learningContexts, learningGoals, learningSessions, notifications, roadmaps, roadmapStages } from '../lib/database'
import {
  buildChatSearchParams,
  calculateRoadmapProgress,
  resolveActiveLearningContext,
  resolveRoadmapTitle,
  selectRoadmap,
  selectResumeSession,
} from '../lib/learning-domain'
import { ROADMAP_CANVAS_INTERACTION_PROPS } from '../lib/roadmap-canvas-domain'
import {
  ROADMAP_EDGE_TYPES,
  buildRoadmapEdgeMetadataUpdate,
  buildRoadmapPathContext,
  buildRoadmapQuickPanelBadges,
  buildRoadmapTopControlLayout,
  buildSemanticRoadmapEdges,
  buildTemplateCanvasNodeDraft,
  createRoadmapEditorHistory,
  getRoadmapEdgeTypeConfig,
  getRoadmapNodeTemplates,
  layoutRoadmapNodes,
  materializeRoadmapGhostStage,
  normalizeRoadmapEditProposal,
  pushRoadmapEditorHistory,
  redoRoadmapEditorHistory,
  searchRoadmapNodes,
  toggleRoadmapQuickPanel,
  undoRoadmapEditorHistory,
  validateRoadmapGraph,
} from '../lib/roadmap-editor-domain'
import {
  CANVAS_NODE_TYPES,
  buildCanvasEdges,
  buildConnectionUpdate,
  buildDeleteCanvasNodeOperations,
  buildMergeCanvasNodeOperations,
  buildRemoveConnectionUpdate,
  canEditKnowledgeNode,
  createSplitCanvasNodeDraft,
  normalizeKnowledgeNodes,
  reduceCanvasNodeRuntimeState,
} from '../lib/knowledge-canvas-domain'
import { generateRoadmapEditProposal } from '../lib/ai'
import Button from '../components/ui/Button'
import MaterialIcon from '../components/icons/MaterialIcon'
import LevelStreamView from '../components/domain/LevelStreamView'

const roadmapStatusConfig = {
  confirmed: { label: '学习中', className: 'bg-primary/10 text-primary' },
  completed: { label: '已完成', className: 'bg-tertiary/10 text-tertiary' },
  draft: { label: '待完善', className: 'bg-surface-container-high text-on-surface-variant' },
}

const nodeStatusConfig = {
  completed: {
    label: '已学锁定',
    icon: 'lock',
    className: 'border-tertiary-fixed-dim bg-tertiary-fixed/35 text-tertiary-container',
  },
  active: {
    label: '当前节点',
    icon: 'radio_button_checked',
    className: 'border-primary bg-primary/10 text-primary shadow-[0_0_0_3px_rgba(36,56,156,0.08)]',
  },
  available: {
    label: '可学习',
    icon: 'play_circle',
    className: 'border-secondary-container bg-secondary-container/25 text-secondary',
  },
  pending: {
    label: '未学习',
    icon: 'edit',
    className: 'border-outline-variant bg-surface-container-low text-on-surface-variant',
  },
  locked: {
    label: '未解锁',
    icon: 'lock',
    className: 'border-outline-variant bg-surface-container text-outline',
  },
}

const nodeTypeConfig = {
  knowledge: {
    label: '知识',
    icon: 'psychology',
    className: 'bg-primary/10 text-primary border-primary/20',
    miniMapColor: '#24389c',
  },
  checkpoint: {
    label: '检查点',
    icon: 'fact_check',
    className: 'bg-amber-100 text-amber-800 border-amber-200',
    miniMapColor: '#b45309',
  },
  review: {
    label: '复习',
    icon: 'quiz',
    className: 'bg-tertiary-fixed/50 text-tertiary-container border-tertiary-fixed-dim',
    miniMapColor: '#236727',
  },
  branch: {
    label: '分支',
    icon: 'alt_route',
    className: 'bg-cyan-100 text-cyan-800 border-cyan-200',
    miniMapColor: '#0e7490',
  },
  resource: {
    label: '资料',
    icon: 'menu_book',
    className: 'bg-rose-100 text-rose-800 border-rose-200',
    miniMapColor: '#be123c',
  },
}

const evidenceLabels = {
  explain: '解释',
  example: '举例',
  compare: '比较',
  transfer: '迁移',
}

const inspectorTabs = [
  { key: 'base', label: '基础', icon: 'subject' },
  { key: 'rules', label: '规则', icon: 'tune' },
  { key: 'prompt', label: '约束', icon: 'assistant_direction' },
  { key: 'runtime', label: '运行', icon: 'timeline' },
]

const diagnosticSeverityConfig = {
  error: { label: '错误', className: 'bg-error-container text-on-error-container', icon: 'error' },
  warning: { label: '提醒', className: 'bg-amber-100 text-amber-800', icon: 'warning' },
  info: { label: '建议', className: 'bg-primary/10 text-primary', icon: 'info' },
}

const aiEditIntentOptions = [
  { value: 'expand', label: '扩展后续', icon: 'account_tree' },
  { value: 'remedial', label: '补救分支', icon: 'healing' },
  { value: 'review-anchor', label: '复习锚点', icon: 'quiz' },
  { value: 'split', label: '拆分当前', icon: 'call_split' },
]

const inputClass = 'mt-1 w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-body-md text-on-surface outline-none focus:border-primary'
const textareaClass = `${inputClass} min-h-24 resize-none`

const formatDate = (value) => {
  if (!value) return '暂无学习记录'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '暂无学习记录'
  return `最近更新于 ${date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })}`
}

const splitConcepts = (value) => {
  return String(value || '')
    .split(/[、,\n]/)
    .map(item => item.trim())
    .filter(Boolean)
}

const createDraftFromNode = (node) => ({
  nodeId: node?.id || '',
  title: node?.title || '',
  objective: node?.objective || node?.description || '',
  completionCriteria: node?.completionCriteria || '',
  keyConcepts: node?.keyConcepts?.join('、') || '',
  evidenceRequired: node?.evidenceRequired?.join('、') || '解释、举例',
  masteryCap: String(node?.masteryCap ?? 0.6),
  reviewTrigger: Boolean(node?.reviewTrigger),
  nodeType: node?.nodeType || 'knowledge',
  promptPolicy: node?.promptPolicy || '',
  reviewPolicy: node?.reviewPolicy || '',
})

const sanitizePosition = (position = {}) => ({
  x: Math.round(Number(position.x) || 0),
  y: Math.round(Number(position.y) || 0),
})

const getVisibleStages = (stages = []) => stages.filter(stage => stage.status !== 'deleted')

const applyStageUpdateToStages = (stages = [], stageId, updates = {}) => {
  return stages.map(stage => (
    stage._id === stageId
      ? { ...stage, ...updates, updated_at: new Date() }
      : stage
  ))
}

const applyStageOperationsToStages = (stages = [], operations = []) => {
  const operationMap = new Map(operations.map(operation => [operation.id, operation.updates]))
  return stages.map(stage => {
    const updates = operationMap.get(stage._id)
    return updates ? { ...stage, ...updates, updated_at: new Date() } : stage
  })
}

const stageToRestorableUpdates = (stage = {}) => {
  const updates = { ...stage }
  delete updates._id
  delete updates.user_id
  delete updates.created_at
  delete updates.updated_at
  return updates
}

const toAiRoadmapNode = (node = {}) => ({
  id: node.id,
  title: node.title,
  status: node.status,
  node_type: node.nodeType,
  objective: node.objective || node.description || '',
  key_concepts: node.keyConcepts || [],
  prerequisite_node_ids: node.prerequisiteNodeIds || [],
  evidence_required: node.evidenceRequired || [],
  mastery_cap: node.masteryCap,
  review_trigger: Boolean(node.reviewTrigger),
  is_core: Boolean(node.isCore),
  order_index: node.orderIndex,
  depth: node.depth,
})

function EvidencePills({ evidence = [] }) {
  const items = evidence.length > 0 ? evidence : ['explain']
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map(item => (
        <span key={item} className="px-2 py-1 rounded-md bg-surface-container text-[11px] text-on-surface-variant">
          {evidenceLabels[item] || item}
        </span>
      ))}
    </div>
  )
}

function CanvasNode({ data, selected }) {
  const { node, isEditMode, onStart, pathRole } = data
  const isGhost = Boolean(node.isGhost)
  const status = nodeStatusConfig[node.status] || nodeStatusConfig.pending
  const type = nodeTypeConfig[node.nodeType] || nodeTypeConfig.knowledge
  const editable = isEditMode && node.canEdit && !isGhost
  const pathClass = pathRole === 'focus'
    ? 'ring-2 ring-primary ring-offset-2 ring-offset-surface'
    : pathRole === 'prerequisite'
      ? 'shadow-[0_0_0_3px_rgba(36,56,156,0.08)]'
      : pathRole === 'downstream'
        ? 'shadow-[0_0_0_3px_rgba(35,103,39,0.10)]'
        : ''
  const pathLabel = pathRole === 'prerequisite'
    ? '上游'
    : pathRole === 'downstream'
      ? '后续'
      : pathRole === 'focus'
        ? '聚焦'
        : ''

  return (
    <div
      className={`group relative w-[270px] rounded-xl border-2 bg-surface px-4 py-3 text-left shadow-sm transition-all ${
        selected ? 'ring-2 ring-primary ring-offset-2 ring-offset-surface' : ''
      } ${pathClass} ${status.className} ${isGhost ? 'border-dashed opacity-90 shadow-[0_0_0_4px_rgba(36,56,156,0.08)]' : ''}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        isConnectable={editable}
        className={`!h-3 !w-3 !border-2 !border-surface ${editable ? '!bg-primary' : '!bg-outline-variant'}`}
      />
      <Handle
        type="source"
        position={Position.Right}
        isConnectable={editable}
        className={`!h-3 !w-3 !border-2 !border-surface ${editable ? '!bg-primary' : '!bg-outline-variant'}`}
      />

      <div className="mb-3 flex items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-semibold ${type.className}`}>
          <MaterialIcon name={type.icon} className="text-[14px]" />
          {type.label}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-2 py-1 text-[11px] font-semibold">
          <MaterialIcon name={isGhost ? 'auto_awesome' : status.icon} className="text-[14px]" />
          {isGhost ? '待确认' : status.label}
        </span>
      </div>
      {isGhost && (
        <span className="absolute -left-2 -top-2 rounded-full bg-primary px-2 py-1 text-[10px] font-semibold text-on-primary shadow-sm">
          AI 预览
        </span>
      )}
      {pathLabel && (
        <span className="absolute -right-2 -top-2 rounded-full bg-inverse-surface px-2 py-1 text-[10px] font-semibold text-inverse-on-surface shadow-sm">
          {pathLabel}
        </span>
      )}

      <h3 className="mb-2 font-heading text-title-md font-bold leading-snug text-on-surface line-clamp-2">
        {node.title}
      </h3>
      <p className="mb-3 text-label-sm leading-relaxed text-on-surface-variant line-clamp-2">
        {node.objective || node.description || '完成当前知识点的核心理解。'}
      </p>
      <EvidencePills evidence={node.evidenceRequired} />

      <div className="mt-3 flex items-center justify-between gap-2">
        {node.reviewTrigger ? (
          <span className="inline-flex items-center gap-1 rounded-md bg-tertiary-fixed/50 px-2 py-1 text-[11px] font-semibold text-tertiary-container">
            <MaterialIcon name="quiz" className="text-[14px]" />
            复习触发
          </span>
        ) : (
          <span className="text-[11px] text-on-surface-variant">不触发复习</span>
        )}
        {!isGhost && node.status !== 'completed' && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              onStart(node)
            }}
            className="rounded-md bg-primary px-2.5 py-1.5 text-[11px] font-semibold text-on-primary transition-colors hover:bg-primary-container"
          >
            {node.sessionId ? '继续' : '开始'}
          </button>
        )}
      </div>
    </div>
  )
}

const nodeTypes = { learningNode: CanvasNode }

function TopicSwitcher({
  currentRoadmap,
  archivingRoadmapId,
  isOpen,
  onArchive,
  onToggle,
  onSelect,
  progressByRoadmap,
  roadmapList,
}) {
  const currentProgress = progressByRoadmap[currentRoadmap._id] || calculateRoadmapProgress([])

  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        className="flex min-w-[260px] max-w-[420px] items-center gap-3 rounded-xl border border-outline-variant/30 bg-surface/95 px-4 py-3 text-left shadow-sm backdrop-blur"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <MaterialIcon name="account_tree" className="text-[22px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold text-on-surface-variant">当前知识树</span>
          <span className="block truncate font-heading text-title-md font-bold text-on-surface">
            {currentRoadmap.title || '未命名学习主题'}
          </span>
        </span>
        <span className="font-heading text-title-md font-bold text-tertiary">{currentProgress.percentage}%</span>
        <MaterialIcon name={isOpen ? 'expand_less' : 'expand_more'} className="text-[20px] text-on-surface-variant" />
      </button>

      {isOpen && (
        <div className="absolute left-0 top-[calc(100%+8px)] z-40 w-[520px] max-w-[calc(100vw-32px)] rounded-xl border border-outline-variant/25 bg-surface p-3 shadow-xl">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-heading text-title-md font-bold text-on-surface">切换学习主题</h3>
            <button
              type="button"
              onClick={() => onSelect(null)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-label-md font-semibold text-primary hover:bg-primary/10"
            >
              <MaterialIcon name="add" className="text-[18px]" />
              新建主题
            </button>
          </div>
          <div className="max-h-[420px] space-y-2 overflow-auto pr-1">
            {roadmapList.map((roadmap) => {
              const progress = progressByRoadmap[roadmap._id] || calculateRoadmapProgress([])
              const status = roadmapStatusConfig[roadmap.status] || roadmapStatusConfig.draft
              const isSelected = roadmap._id === currentRoadmap._id
              const isArchiving = archivingRoadmapId === roadmap._id

              return (
                <div
                  key={roadmap._id}
                  className={`relative rounded-lg border transition-colors ${
                    isSelected
                      ? 'border-primary/60 bg-primary/10'
                      : 'border-outline-variant/25 bg-surface-container-low hover:border-primary/30'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(roadmap._id)}
                    className="w-full p-3 pb-10 text-left"
                  >
                    <div className="mb-2 flex items-start justify-between gap-3">
                      <h4 className="text-label-md font-semibold text-on-surface line-clamp-2">
                        {roadmap.title || '未命名学习主题'}
                      </h4>
                      <span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${status.className}`}>
                        {status.label}
                      </span>
                    </div>
                    <div className="mb-2 flex items-center justify-between text-label-sm text-on-surface-variant">
                      <span>{progress.completedStages}/{progress.totalStages || 0} 个节点</span>
                      <span>{progress.percentage}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-surface-variant">
                      <div className="h-full rounded-full bg-tertiary" style={{ width: `${progress.percentage}%` }} />
                    </div>
                    <p className="mt-2 text-[11px] text-on-surface-variant">{formatDate(roadmap.updated_at)}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onArchive(roadmap)}
                    disabled={isArchiving}
                    title="归档路线图"
                    className="absolute bottom-2 right-2 inline-flex h-7 w-7 items-center justify-center rounded-md text-on-surface-variant transition-colors hover:bg-primary/10 hover:text-primary disabled:opacity-50"
                  >
                    <MaterialIcon
                      name={isArchiving ? 'sync' : 'archive'}
                      className={`text-[17px] ${isArchiving ? 'animate-spin' : ''}`}
                    />
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function ArchiveRoadmapDialog({ roadmap, busy, onCancel, onConfirm }) {
  if (!roadmap) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-surface shadow-xl">
        <div className="border-b border-outline-variant/20 p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
              <MaterialIcon name="archive" className="text-[24px] text-primary" />
            </div>
            <div>
              <h3 className="text-title-lg font-semibold text-on-surface">归档路线图</h3>
              <p className="text-label-sm text-on-surface-variant">归档后可在设置中恢复或删除</p>
            </div>
          </div>
        </div>

        <div className="space-y-3 p-6">
          <p className="text-body-md text-on-surface-variant">
            确认归档「<span className="font-semibold text-on-surface">{roadmap.title || '未命名学习主题'}</span>」吗？
          </p>
          <p className="text-label-sm text-on-surface-variant">
            归档不会删除学习节点和记录，只会把它从当前路线图列表中移出。
          </p>
        </div>

        <div className="flex justify-end gap-3 border-t border-outline-variant/20 p-6">
          <Button variant="outline" onClick={onCancel} disabled={busy}>取消</Button>
          <Button
            variant="primary"
            onClick={onConfirm}
            disabled={busy}
            icon={busy ? <MaterialIcon name="sync" className="text-[18px] animate-spin" /> : <MaterialIcon name="archive" className="text-[18px]" />}
          >
            {busy ? '归档中...' : '确认归档'}
          </Button>
        </div>
      </div>
    </div>
  )
}

function TemplatePickerPanel({
  isOpen,
  onClose,
  onQueryChange,
  onSelectTemplate,
  query,
}) {
  const templates = getRoadmapNodeTemplates(query)
  if (!isOpen) return null

  return (
    <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-[360px] rounded-xl border border-outline-variant/25 bg-surface p-3 shadow-xl">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h3 className="font-heading text-title-md font-bold text-on-surface">添加节点</h3>
          <p className="text-label-sm text-on-surface-variant">从模板开始，后续可在右侧面板精修。</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
          title="关闭模板面板"
        >
          <MaterialIcon name="close" className="text-[20px]" />
        </button>
      </div>
      <label className="mb-3 block">
        <span className="sr-only">搜索节点模板</span>
        <input
          className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-body-md text-on-surface outline-none focus:border-primary"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="搜索模板，例如 复习、分支、资料"
        />
      </label>
      <div className="max-h-[360px] space-y-2 overflow-auto pr-1">
        {templates.map(template => (
          <button
            type="button"
            key={template.type}
            onClick={() => onSelectTemplate(template.type)}
            className="w-full rounded-lg border border-outline-variant/25 bg-surface-container-low p-3 text-left transition-colors hover:border-primary/45 hover:bg-primary/8"
          >
            <div className="mb-1 flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <MaterialIcon name={template.icon} className="text-[18px]" />
              </span>
              <span className="font-heading text-title-sm font-bold text-on-surface">{template.label}</span>
            </div>
            <p className="text-label-sm leading-relaxed text-on-surface-variant">{template.description}</p>
          </button>
        ))}
      </div>
    </div>
  )
}

function QuickToolButton({
  active,
  badge = 0,
  disabled = false,
  icon,
  label,
  onClick,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-colors ${
        active
          ? 'border-primary bg-primary text-on-primary shadow-sm'
          : 'border-outline-variant/30 bg-surface-container-high text-on-surface-variant hover:border-primary/35 hover:text-primary'
      } disabled:cursor-not-allowed disabled:opacity-40`}
      title={label}
      aria-label={label}
    >
      <MaterialIcon name={icon} className="text-[20px]" />
      {badge > 0 && (
        <span className="absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-error-container px-1 text-center text-[10px] font-bold leading-5 text-on-error-container">
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </button>
  )
}

function NodeSearchPanel({
  activeToolPanel,
  aiBadge,
  className = '',
  diagnosticsBadge,
  isEditMode,
  isGeneratingAiProposal,
  nodes,
  onFocusNode,
  onQueryChange,
  onToggleToolPanel,
  query,
  toolPanel,
}) {
  const results = searchRoadmapNodes(nodes, query)

  return (
    <div className={`relative min-w-[360px] max-w-[520px] ${className || 'w-[520px]'}`}>
      <div className="rounded-xl border border-outline-variant/30 bg-surface/95 p-3 shadow-sm backdrop-blur">
        <div className="flex items-center gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-outline-variant/35 bg-surface px-3 py-2">
            <MaterialIcon name="search" className="text-[18px] text-on-surface-variant" />
            <input
              className="min-w-0 flex-1 bg-transparent text-body-md text-on-surface outline-none"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="搜索节点、概念、目标"
            />
          </label>
          <QuickToolButton
            active={activeToolPanel === 'diagnostics'}
            badge={diagnosticsBadge}
            icon="health_and_safety"
            label="路线体检"
            onClick={() => onToggleToolPanel('diagnostics')}
          />
          <QuickToolButton
            active={activeToolPanel === 'ai'}
            badge={aiBadge}
            disabled={!isEditMode && !aiBadge}
            icon={isGeneratingAiProposal ? 'hourglass_top' : 'auto_awesome'}
            label="AI 路线编辑"
            onClick={() => onToggleToolPanel('ai')}
          />
        </div>
        {query.trim() && (
          <div className="mt-2 max-h-[260px] space-y-1 overflow-auto">
            {results.length > 0 ? results.map(result => (
              <button
                type="button"
                key={result.node.id}
                onClick={() => onFocusNode(result.node.id)}
                className="w-full rounded-lg px-3 py-2 text-left transition-colors hover:bg-primary/8"
              >
                <span className="block truncate text-label-md font-semibold text-on-surface">{result.node.title}</span>
                <span className="mt-0.5 block text-[11px] text-on-surface-variant">
                  {result.matches.join('、') || '相关节点'}
                </span>
              </button>
            )) : (
              <p className="rounded-lg bg-surface-container-low px-3 py-2 text-label-sm text-on-surface-variant">
                没找到相关节点
              </p>
            )}
          </div>
        )}
      </div>
      {toolPanel && (
        <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-[390px]">
          {toolPanel}
        </div>
      )}
    </div>
  )
}

function GraphDiagnosticsPanel({ diagnostics, onFocusNode, pathContext }) {
  const errorCount = diagnostics.filter(issue => issue.severity === 'error').length
  const warningCount = diagnostics.filter(issue => issue.severity === 'warning').length

  return (
    <aside className="w-full rounded-xl border border-outline-variant/25 bg-surface/95 p-4 shadow-xl backdrop-blur">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-heading text-title-md font-bold text-on-surface">路线体检</h3>
          <p className="text-label-sm text-on-surface-variant">
            {errorCount > 0 || warningCount > 0
              ? `${errorCount} 个错误，${warningCount} 个提醒`
              : '当前结构没有明显阻塞点'}
          </p>
        </div>
        <span className="rounded-full bg-primary/10 px-3 py-1 text-label-sm font-semibold text-primary">
          路径 {pathContext.pathNodeIds.size || 0}
        </span>
      </div>
      <div className="mb-3 grid grid-cols-2 gap-2 text-label-sm">
        <div className="rounded-lg bg-surface-container-low px-3 py-2">
          <span className="block text-on-surface-variant">上游</span>
          <strong className="font-heading text-title-md text-on-surface">{pathContext.prerequisiteNodeIds.size}</strong>
        </div>
        <div className="rounded-lg bg-surface-container-low px-3 py-2">
          <span className="block text-on-surface-variant">后续</span>
          <strong className="font-heading text-title-md text-on-surface">{pathContext.downstreamNodeIds.size}</strong>
        </div>
      </div>
      <div className="max-h-[220px] space-y-2 overflow-auto pr-1">
        {diagnostics.length > 0 ? diagnostics.slice(0, 6).map((issue, index) => {
          const severity = diagnosticSeverityConfig[issue.severity] || diagnosticSeverityConfig.info
          return (
            <button
              type="button"
              key={`${issue.code}-${issue.nodeId || index}`}
              onClick={() => issue.nodeId && onFocusNode(issue.nodeId)}
              className="w-full rounded-lg border border-outline-variant/20 bg-surface-container-low px-3 py-2 text-left transition-colors hover:border-primary/35"
            >
              <span className={`mb-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${severity.className}`}>
                <MaterialIcon name={severity.icon} className="text-[14px]" />
                {severity.label}
              </span>
              <span className="block text-label-md font-semibold text-on-surface">{issue.title}</span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-on-surface-variant">{issue.message}</span>
            </button>
          )
        }) : (
          <p className="rounded-lg bg-surface-container-low px-3 py-3 text-label-sm text-on-surface-variant">
            主线、分支和复习锚点目前没有明显结构问题。
          </p>
        )}
      </div>
    </aside>
  )
}

function RoadmapAiProposalPanel({
  intent,
  isBusy,
  isEditMode,
  onConfirm,
  onFocusGhost,
  onGenerate,
  onIntentChange,
  onReject,
  proposal,
}) {
  if (!isEditMode && !proposal) return null
  const ghostNodes = proposal?.nodes || []

  return (
    <aside className="w-full rounded-xl border border-outline-variant/25 bg-surface/95 p-4 shadow-xl backdrop-blur">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-heading text-title-md font-bold text-on-surface">AI 路线编辑</h3>
          <p className="text-label-sm text-on-surface-variant">生成的节点会先作为 ghost 预览。</p>
        </div>
        {proposal && (
          <button
            type="button"
            onClick={onReject}
            className="rounded-lg p-1.5 text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
            title="清空 AI 预览"
          >
            <MaterialIcon name="close" className="text-[20px]" />
          </button>
        )}
      </div>
      <div className="mb-3 grid grid-cols-2 gap-2">
        {aiEditIntentOptions.map(option => (
          <button
            type="button"
            key={option.value}
            onClick={() => onIntentChange(option.value)}
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-label-sm font-semibold transition-colors ${
              intent === option.value
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-outline-variant/30 bg-surface-container-low text-on-surface-variant hover:border-primary/30'
            }`}
          >
            <MaterialIcon name={option.icon} className="text-[17px]" />
            {option.label}
          </button>
        ))}
      </div>
      <Button
        variant="primary"
        size="sm"
        icon={<MaterialIcon name="auto_awesome" className="text-[18px]" />}
        onClick={onGenerate}
        disabled={!isEditMode || isBusy}
        className="w-full justify-center"
      >
        {isBusy ? '生成中...' : '生成待确认节点'}
      </Button>
      {proposal && (
        <div className="mt-4 space-y-3">
          <p className="rounded-lg bg-primary/8 px-3 py-2 text-label-sm leading-relaxed text-on-surface-variant">
            {proposal.summary}
          </p>
          <div className="max-h-[260px] space-y-2 overflow-auto pr-1">
            {ghostNodes.map((node, index) => (
              <button
                type="button"
                key={node._id}
                onClick={() => onFocusGhost(node._id)}
                className="w-full rounded-lg border border-dashed border-primary/35 bg-surface-container-low px-3 py-2 text-left transition-colors hover:bg-primary/8"
              >
                <span className="mb-1 flex items-center justify-between gap-2">
                  <span className="truncate text-label-md font-semibold text-on-surface">
                    {index + 1}. {node.title}
                  </span>
                  {node.review_trigger && (
                    <span className="shrink-0 rounded-full bg-tertiary-fixed/50 px-2 py-0.5 text-[11px] font-semibold text-tertiary-container">
                      复习
                    </span>
                  )}
                </span>
                <span className="block text-[11px] leading-relaxed text-on-surface-variant line-clamp-2">
                  {node.objective}
                </span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="primary" size="sm" onClick={onConfirm} disabled={!ghostNodes.length}>
              确认写入
            </Button>
            <Button variant="outline" size="sm" onClick={onReject}>
              清空预览
            </Button>
          </div>
        </div>
      )}
    </aside>
  )
}

function EdgeTypeSelector({ value, onChange }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {ROADMAP_EDGE_TYPES.map((type) => {
        const selected = value === type.type
        return (
          <button
            type="button"
            key={type.type}
            onClick={() => onChange(type.type)}
            className={`rounded-lg border px-3 py-2 text-left transition-colors ${
              selected
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-outline-variant/30 bg-surface-container-low text-on-surface-variant hover:border-primary/30'
            }`}
          >
            <span className="mb-1 flex items-center gap-2 text-label-md font-semibold">
              <MaterialIcon name={type.icon} className="text-[18px]" />
              {type.label}
            </span>
            <span className="block text-[11px] leading-snug">{type.description}</span>
          </button>
        )
      })}
    </div>
  )
}

function EdgeInspector({
  edge,
  isEditMode,
  onChange,
  onClose,
  onDelete,
  sourceNode,
  targetNode,
}) {
  const [draftType, setDraftType] = useState(edge?.semanticType || 'prerequisite')
  const [draftLabel, setDraftLabel] = useState(edge?.semanticLabel || '')

  if (!edge) return null
  const config = getRoadmapEdgeTypeConfig(draftType)

  return (
    <aside className="absolute right-4 top-1/2 z-20 flex max-h-[calc(100vh-150px)] w-[390px] -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-outline-variant/25 bg-surface/95 shadow-xl backdrop-blur">
      <div className="border-b border-outline-variant/20 px-5 py-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-label-sm font-semibold text-primary">
            <MaterialIcon name={config.icon} className="text-[16px]" />
            {config.label}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
            title="关闭连线面板"
          >
            <MaterialIcon name="close" className="text-[20px]" />
          </button>
        </div>
        <h2 className="font-heading text-headline-sm font-bold leading-tight text-on-surface">连线属性</h2>
        <p className="mt-1 text-label-sm text-on-surface-variant">
          {sourceNode?.title || edge.source} → {targetNode?.title || edge.target}
        </p>
      </div>
      <div className="flex-1 space-y-5 overflow-auto px-5 py-5">
        <section className="space-y-3">
          <h3 className="font-heading text-title-md font-bold text-on-surface">连线类型</h3>
          <EdgeTypeSelector
            value={draftType}
            onChange={(type) => {
              setDraftType(type)
              setDraftLabel(getRoadmapEdgeTypeConfig(type).label)
            }}
          />
        </section>
        <section>
          <label className="block">
            <span className="text-label-sm font-semibold text-on-surface-variant">连线标签</span>
            <input
              className={inputClass}
              disabled={!isEditMode}
              value={draftLabel}
              onChange={(event) => setDraftLabel(event.target.value)}
            />
          </label>
        </section>
      </div>
      <div className="grid grid-cols-2 gap-2 border-t border-outline-variant/20 px-5 py-4">
        <Button
          variant="primary"
          size="sm"
          onClick={() => onChange({ type: draftType, label: draftLabel })}
          disabled={!isEditMode}
        >
          保存连线
        </Button>
        <Button variant="outline" size="sm" onClick={onDelete} disabled={!isEditMode}>删除连线</Button>
        <Button variant="outline" size="sm" onClick={onClose} className="col-span-2">关闭</Button>
      </div>
    </aside>
  )
}

function CanvasToolbar({
  canRedo,
  canUndo,
  currentRoadmap,
  isEditMode,
  onAddNode,
  onAutoLayout,
  onDeleteNode,
  onDeleteEdge,
  onMergeNode,
  onRedo,
  onSplitNode,
  onToggleEditMode,
  onUndo,
  selectedEdge,
  selectedNode,
  showEditorTools = true,
  templatePanel,
}) {
  const editableNode = selectedNode?.canEdit

  return (
    <div className={`relative flex flex-nowrap items-center gap-2 rounded-xl border border-outline-variant/30 bg-surface/95 px-3 py-3 shadow-sm backdrop-blur ${showEditorTools ? 'min-w-[560px]' : 'w-fit'}`}>
      <span className={`shrink-0 rounded-full px-3 py-1 text-label-sm font-semibold ${
        (roadmapStatusConfig[currentRoadmap.status] || roadmapStatusConfig.draft).className
      }`}>
        {(roadmapStatusConfig[currentRoadmap.status] || roadmapStatusConfig.draft).label}
      </span>
      <button
        type="button"
        onClick={onToggleEditMode}
        className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-3 text-label-md font-semibold transition-colors ${
          isEditMode ? 'bg-primary text-on-primary' : 'bg-surface-container-high text-on-surface'
        }`}
      >
        <MaterialIcon name={isEditMode ? 'visibility' : 'edit'} className="text-[18px]" />
        {isEditMode ? '学习模式' : '高级编辑'}
      </button>
      {showEditorTools && (
        <>
          <button
            type="button"
            onClick={onAddNode}
            disabled={!isEditMode}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-primary transition-colors enabled:hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40"
            title="添加节点"
          >
            <MaterialIcon name="add_circle" className="text-[20px]" />
          </button>
          {templatePanel}
          <button
            type="button"
            onClick={onUndo}
            disabled={!isEditMode || !canUndo}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-on-surface transition-colors enabled:hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40"
            title="撤销"
          >
            <MaterialIcon name="undo" className="text-[20px]" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!isEditMode || !canRedo}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-on-surface transition-colors enabled:hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40"
            title="重做"
          >
            <MaterialIcon name="redo" className="text-[20px]" />
          </button>
          <button
            type="button"
            onClick={onAutoLayout}
            disabled={!isEditMode}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-on-surface transition-colors enabled:hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40"
            title="自动布局"
          >
            <MaterialIcon name="schema" className="text-[20px]" />
          </button>
          <button
            type="button"
            onClick={onSplitNode}
            disabled={!isEditMode || !editableNode}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-on-surface transition-colors enabled:hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40"
            title="拆分节点"
          >
            <MaterialIcon name="call_split" className="text-[20px]" />
          </button>
          <button
            type="button"
            onClick={onMergeNode}
            disabled={!isEditMode || !editableNode}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-on-surface transition-colors enabled:hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40"
            title="合并后续节点"
          >
            <MaterialIcon name="merge_type" className="text-[20px]" />
          </button>
          <button
            type="button"
            onClick={onDeleteEdge}
            disabled={!isEditMode || !selectedEdge}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-on-surface transition-colors enabled:hover:bg-error-container enabled:hover:text-on-error-container disabled:cursor-not-allowed disabled:opacity-40"
            title="删除连线"
          >
            <MaterialIcon name="link_off" className="text-[20px]" />
          </button>
          <button
            type="button"
            onClick={onDeleteNode}
            disabled={!isEditMode || !editableNode}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-on-surface transition-colors enabled:hover:bg-error-container enabled:hover:text-on-error-container disabled:cursor-not-allowed disabled:opacity-40"
            title="删除节点"
          >
            <MaterialIcon name="delete" className="text-[20px]" />
          </button>
        </>
      )}
    </div>
  )
}

function NodeTypeSelector({ value, onChange }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {CANVAS_NODE_TYPES.map((type) => {
        const config = nodeTypeConfig[type] || nodeTypeConfig.knowledge
        const selected = value === type
        return (
          <button
            type="button"
            key={type}
            onClick={() => onChange(type)}
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-label-md font-semibold transition-colors ${
              selected
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-outline-variant/30 bg-surface-container-low text-on-surface-variant hover:border-primary/30'
            }`}
          >
            <MaterialIcon name={config.icon} className="text-[18px]" />
            {config.label}
          </button>
        )
      })}
    </div>
  )
}

function NodeInspector({
  activeTab,
  draftNode,
  incomingNodes,
  isEditMode,
  node,
  onClose,
  onDraftChange,
  onMergeNode,
  onTabChange,
  onRemoveConnection,
  onSave,
  onSplitNode,
  onStart,
  outgoingNodes,
  pathContext,
}) {
  if (!node) {
    return (
      <aside className="absolute right-4 top-1/2 z-20 w-[380px] -translate-y-1/2 rounded-xl border border-outline-variant/25 bg-surface/95 p-5 shadow-xl backdrop-blur">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-body-md text-on-surface-variant">选择节点查看属性。</p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
            title="关闭属性面板"
          >
            <MaterialIcon name="close" className="text-[20px]" />
          </button>
        </div>
      </aside>
    )
  }

  const status = nodeStatusConfig[node.status] || nodeStatusConfig.pending
  const editable = isEditMode && node.canEdit
  const locked = !node.canEdit
  const pathSummary = {
    upstream: pathContext.prerequisiteNodeIds.size,
    downstream: pathContext.downstreamNodeIds.size,
  }

  return (
    <aside className="absolute right-4 top-1/2 z-20 flex max-h-[calc(100vh-150px)] w-[390px] -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-outline-variant/25 bg-surface/95 shadow-xl backdrop-blur">
      <div className="border-b border-outline-variant/20 px-5 py-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-label-sm font-semibold ${status.className}`}>
            <MaterialIcon name={status.icon} className="text-[16px]" />
            {status.label}
          </span>
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-semibold ${
            (nodeTypeConfig[node.nodeType] || nodeTypeConfig.knowledge).className
          }`}>
            <MaterialIcon name={(nodeTypeConfig[node.nodeType] || nodeTypeConfig.knowledge).icon} className="text-[14px]" />
            {(nodeTypeConfig[node.nodeType] || nodeTypeConfig.knowledge).label}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
            title="关闭属性面板"
          >
            <MaterialIcon name="close" className="text-[20px]" />
          </button>
        </div>
        <h2 className="font-heading text-headline-md font-bold leading-tight text-on-surface line-clamp-2">{node.title}</h2>
        <div className="mt-4 grid grid-cols-4 gap-1 rounded-lg bg-surface-container-low p-1">
          {inspectorTabs.map(tab => (
            <button
              type="button"
              key={tab.key}
              onClick={() => onTabChange(tab.key)}
              className={`flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                activeTab === tab.key
                  ? 'bg-surface text-primary shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <MaterialIcon name={tab.icon} className="text-[15px]" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-auto px-5 py-5">
        {activeTab === 'base' && editable && (
          <>
            <section className="space-y-3">
              <label className="block">
                <span className="text-label-sm font-semibold text-on-surface-variant">节点标题</span>
                <input
                  className={inputClass}
                  value={draftNode.title}
                  onChange={(event) => onDraftChange({ ...draftNode, title: event.target.value })}
                />
              </label>
              <label className="block">
                <span className="text-label-sm font-semibold text-on-surface-variant">学习目标</span>
                <textarea
                  className={textareaClass}
                  value={draftNode.objective}
                  onChange={(event) => onDraftChange({ ...draftNode, objective: event.target.value })}
                />
              </label>
              <label className="block">
                <span className="text-label-sm font-semibold text-on-surface-variant">完成标准</span>
                <textarea
                  className={`${inputClass} min-h-20 resize-none`}
                  value={draftNode.completionCriteria}
                  onChange={(event) => onDraftChange({ ...draftNode, completionCriteria: event.target.value })}
                />
              </label>
              <label className="block">
                <span className="text-label-sm font-semibold text-on-surface-variant">关键概念</span>
                <input
                  className={inputClass}
                  value={draftNode.keyConcepts}
                  onChange={(event) => onDraftChange({ ...draftNode, keyConcepts: event.target.value })}
                />
              </label>
            </section>
            <section className="space-y-3">
              <h3 className="font-heading text-title-md font-bold text-on-surface">节点类型</h3>
              <NodeTypeSelector
                value={draftNode.nodeType}
                onChange={(nodeType) => onDraftChange({ ...draftNode, nodeType })}
              />
            </section>
          </>
        )}

        {activeTab === 'base' && !editable && (
          <>
            <section>
              <p className="text-body-md leading-relaxed text-on-surface-variant">
                {node.objective || node.description || '完成当前知识点的核心理解。'}
              </p>
            </section>
            <section>
              <h3 className="mb-2 font-heading text-title-md font-bold text-on-surface">关键概念</h3>
              <div className="flex flex-wrap gap-2">
                {(node.keyConcepts.length > 0 ? node.keyConcepts : ['待补充']).map(concept => (
                  <span key={concept} className="rounded-md bg-primary/8 px-2 py-1 text-label-sm text-primary">
                    {concept}
                  </span>
                ))}
              </div>
            </section>
          </>
        )}

        {activeTab === 'rules' && (
          <>
            {editable ? (
              <section className="space-y-3">
                <h3 className="font-heading text-title-md font-bold text-on-surface">学习规则</h3>
                <label className="block">
                  <span className="text-label-sm font-semibold text-on-surface-variant">理解证据</span>
                  <input
                    className={inputClass}
                    value={draftNode.evidenceRequired}
                    onChange={(event) => onDraftChange({ ...draftNode, evidenceRequired: event.target.value })}
                  />
                </label>
                <label className="block">
                  <span className="text-label-sm font-semibold text-on-surface-variant">理解度上限</span>
                  <input
                    type="range"
                    min="0.1"
                    max="1"
                    step="0.05"
                    value={draftNode.masteryCap}
                    onChange={(event) => onDraftChange({ ...draftNode, masteryCap: event.target.value })}
                    className="mt-2 w-full accent-primary"
                  />
                  <span className="mt-1 block text-label-sm text-on-surface-variant">
                    {Math.round(Number(draftNode.masteryCap || 0) * 100)}%
                  </span>
                </label>
                <label className="flex items-center justify-between gap-4 rounded-lg bg-surface-container-low px-3 py-3">
                  <span>
                    <span className="block text-label-md font-semibold text-on-surface">完成后生成复习</span>
                    <span className="block text-label-sm text-on-surface-variant">重要节点开启即可。</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={draftNode.reviewTrigger}
                    onChange={(event) => onDraftChange({ ...draftNode, reviewTrigger: event.target.checked })}
                  />
                </label>
              </section>
            ) : (
              <>
                <section>
                  <h3 className="mb-2 font-heading text-title-md font-bold text-on-surface">理解证据</h3>
                  <EvidencePills evidence={node.evidenceRequired} />
                </section>
                <section className="rounded-lg bg-surface-container-low px-3 py-3">
                  <p className="text-label-md font-semibold text-on-surface">
                    {node.reviewTrigger ? '完成后会生成复习' : '默认不生成复习'}
                  </p>
                </section>
              </>
            )}
            <section className="space-y-3">
              <h3 className="font-heading text-title-md font-bold text-on-surface">连接</h3>
              <div>
                <p className="mb-2 text-label-sm font-semibold text-on-surface-variant">前置节点</p>
                <ConnectionList
                  nodes={incomingNodes}
                  editable={editable}
                  onRemove={(sourceId) => onRemoveConnection(sourceId, node.id)}
                />
              </div>
              <div>
                <p className="mb-2 text-label-sm font-semibold text-on-surface-variant">后续节点</p>
                <ConnectionList
                  nodes={outgoingNodes}
                  editable={editable}
                  onRemove={(targetId) => onRemoveConnection(node.id, targetId)}
                />
              </div>
            </section>
          </>
        )}

        {activeTab === 'prompt' && (
          <section className="space-y-3">
            <label className="block">
              <span className="text-label-sm font-semibold text-on-surface-variant">对话边界</span>
              <textarea
                className={`${textareaClass} min-h-28`}
                disabled={!editable}
                value={editable ? draftNode.promptPolicy : node.promptPolicy || '默认围绕当前节点目标和完成标准推进。'}
                onChange={(event) => onDraftChange({ ...draftNode, promptPolicy: event.target.value })}
              />
            </label>
            <label className="block">
              <span className="text-label-sm font-semibold text-on-surface-variant">复习策略</span>
              <textarea
                className={`${textareaClass} min-h-24`}
                disabled={!editable}
                value={editable ? draftNode.reviewPolicy : node.reviewPolicy || '默认仅在复习触发节点完成后生成复习。'}
                onChange={(event) => onDraftChange({ ...draftNode, reviewPolicy: event.target.value })}
              />
            </label>
          </section>
        )}

        {activeTab === 'runtime' && (
          <section className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-surface-container-low px-3 py-3">
                <span className="block text-label-sm text-on-surface-variant">上游节点</span>
                <strong className="font-heading text-title-md text-on-surface">{pathSummary.upstream}</strong>
              </div>
              <div className="rounded-lg bg-surface-container-low px-3 py-3">
                <span className="block text-label-sm text-on-surface-variant">后续节点</span>
                <strong className="font-heading text-title-md text-on-surface">{pathSummary.downstream}</strong>
              </div>
            </div>
            <div className="rounded-lg bg-surface-container-low px-3 py-3 text-label-md text-on-surface-variant">
              <p>顺序：{node.orderIndex}</p>
              <p>位置：{Math.round(node.position?.x || 0)}, {Math.round(node.position?.y || 0)}</p>
              <p>状态：{status.label}</p>
            </div>
          </section>
        )}

        {locked && isEditMode && (
          <p className="rounded-lg bg-surface-container-low px-3 py-3 text-label-sm text-on-surface-variant">
            已完成节点不能修改。
          </p>
        )}
      </div>

      <div className="border-t border-outline-variant/20 px-5 py-4">
        {editable ? (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="primary" size="sm" onClick={onSave}>保存</Button>
            <Button variant="outline" size="sm" onClick={onSplitNode}>拆分</Button>
            <Button variant="outline" size="sm" onClick={onMergeNode}>合并后续</Button>
            <Button variant="outline" size="sm" onClick={() => onStart(node)}>进入学习</Button>
          </div>
        ) : node.status === 'completed' ? (
          <div className="rounded-lg bg-tertiary-fixed/40 px-3 py-3 text-label-md text-tertiary-container">
            已完成节点已锁定。
          </div>
        ) : (
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            icon={<MaterialIcon name={node.sessionId ? 'forum' : 'play_arrow'} className="text-[18px]" />}
            onClick={() => onStart(node)}
          >
            {node.sessionId ? '继续学习' : '开始学习'}
          </Button>
        )}
      </div>
    </aside>
  )
}

function ConnectionList({ editable, nodes, onRemove }) {
  if (!nodes.length) {
    return <p className="rounded-lg bg-surface-container-low px-3 py-2 text-label-sm text-on-surface-variant">暂无</p>
  }

  return (
    <div className="space-y-2">
      {nodes.map(node => (
        <div key={node.id} className="flex items-center justify-between gap-2 rounded-lg bg-surface-container-low px-3 py-2">
          <span className="min-w-0 truncate text-label-md font-semibold text-on-surface">{node.title}</span>
          {editable && (
            <button
              type="button"
              onClick={() => onRemove(node.id)}
              className="shrink-0 rounded-md p-1 text-on-surface-variant hover:bg-error-container hover:text-on-error-container"
              title="移除连接"
            >
              <MaterialIcon name="close" className="text-[18px]" />
            </button>
          )}
        </div>
      ))}
    </div>
  )
}

export default function Roadmap() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [roadmapList, setRoadmapList] = useState([])
  const [stageMap, setStageMap] = useState({})
  const [sessions, setSessions] = useState([])
  const [learningContext, setLearningContext] = useState(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [selectedNodeId, setSelectedNodeId] = useState('')
  const [selectedEdgeId, setSelectedEdgeId] = useState('')
  const [inspectorOpen, setInspectorOpen] = useState(true)
  const [inspectorTab, setInspectorTab] = useState('base')
  const [isEditMode, setIsEditMode] = useState(false)
  const [draftNode, setDraftNode] = useState(createDraftFromNode(null))
  const [dragPositions, setDragPositions] = useState({})
  const [nodeMeasurements, setNodeMeasurements] = useState({})
  const [notice, setNotice] = useState('')
  const [flowInstance, setFlowInstance] = useState(null)
  const [templatePanelOpen, setTemplatePanelOpen] = useState(false)
  const [templateQuery, setTemplateQuery] = useState('')
  const [templateSpawnPosition, setTemplateSpawnPosition] = useState(null)
  const [nodeSearchQuery, setNodeSearchQuery] = useState('')
  const [activeToolPanel, setActiveToolPanel] = useState('')
  const [aiEditIntent, setAiEditIntent] = useState('expand')
  const [aiProposal, setAiProposal] = useState(null)
  const [isGeneratingAiProposal, setIsGeneratingAiProposal] = useState(false)
  const [archiveCandidate, setArchiveCandidate] = useState(null)
  const [archivingRoadmapId, setArchivingRoadmapId] = useState('')
  const [editorHistory, setEditorHistory] = useState(() => createRoadmapEditorHistory([]))
  const [historyRoadmapId, setHistoryRoadmapId] = useState('')
  const requestedRoadmapId = searchParams.get('roadmap')

  useEffect(() => {
    let cancelled = false

    const loadRoadmaps = async () => {
      setLoading(true)
      try {
        const loadedRoadmaps = await roadmaps.getAll()
        const roadmapIds = loadedRoadmaps.map(r => r._id)
        const [goals, loadedSessions, loadedContext, stagesByRoadmap] = await Promise.all([
          learningGoals.getAll(),
          learningSessions.getAll(),
          learningContexts.get().catch(() => null),
          roadmapStages.getByRoadmaps(roadmapIds).catch(() => ({})),
        ])
        const titledRoadmaps = loadedRoadmaps.map(roadmap => ({
          ...roadmap,
          title: resolveRoadmapTitle(roadmap, goals),
        }))

        if (!cancelled) {
          setRoadmapList(titledRoadmaps)
          setSessions(loadedSessions)
          setLearningContext(loadedContext)
          setStageMap(stagesByRoadmap)
        }
      } catch (error) {
        console.error('Failed to load roadmaps:', error)
        if (!cancelled) {
          setRoadmapList([])
          setSessions([])
          setStageMap({})
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadRoadmaps()
    return () => {
      cancelled = true
    }
  }, [])

  const activeContext = useMemo(
    () => resolveActiveLearningContext({
      requestedRoadmapId,
      persistedContext: learningContext,
      roadmaps: roadmapList,
      stagesByRoadmap: stageMap,
      sessions,
    }),
    [learningContext, requestedRoadmapId, roadmapList, sessions, stageMap],
  )

  const currentRoadmap = activeContext.roadmap
  const currentRoadmapId = currentRoadmap?._id || null
  const currentLearningGoalId = currentRoadmap?.learning_goal_id || null

  const currentEditorHistory = useMemo(() => {
    if (historyRoadmapId === currentRoadmapId) return editorHistory
    return createRoadmapEditorHistory(stageMap[currentRoadmapId] || [])
  }, [currentRoadmapId, editorHistory, historyRoadmapId, stageMap])

  useEffect(() => {
    if (currentRoadmapId && requestedRoadmapId !== currentRoadmapId) {
      setSearchParams({ roadmap: currentRoadmapId }, { replace: true })
    }
  }, [currentRoadmapId, requestedRoadmapId, setSearchParams])

  const progressByRoadmap = useMemo(() => {
    return Object.fromEntries(
      roadmapList.map(roadmap => [
        roadmap._id,
        calculateRoadmapProgress(getVisibleStages(stageMap[roadmap._id] || [])),
      ]),
    )
  }, [roadmapList, stageMap])

  const nodes = useMemo(() => {
    if (!currentRoadmapId) return []
    return normalizeKnowledgeNodes(stageMap[currentRoadmapId] || []).map(node => {
      const session = selectResumeSession(sessions, {
        roadmapId: currentRoadmapId,
        stageId: node.id,
      })
      return {
        ...node,
        sessionId: session?._id || null,
      }
    })
  }, [currentRoadmapId, sessions, stageMap])

  const activeAiProposal = useMemo(() => {
    return aiProposal?.roadmapId === currentRoadmapId ? aiProposal : null
  }, [aiProposal, currentRoadmapId])

  const ghostNodes = useMemo(() => {
    return normalizeKnowledgeNodes(activeAiProposal?.nodes || [])
  }, [activeAiProposal])

  const canvasNodes = useMemo(() => {
    return [...nodes, ...ghostNodes]
  }, [ghostNodes, nodes])

  const fallbackNode = useMemo(() => nodes.find(node => node.status === 'active') || nodes[0] || null, [nodes])

  const selectedNode = useMemo(() => {
    if (!inspectorOpen) return null
    return nodes.find(node => node.id === selectedNodeId) || fallbackNode
  }, [fallbackNode, inspectorOpen, nodes, selectedNodeId])

  const selectedActionNode = selectedNode || nodes.find(node => node.id === selectedNodeId) || null

  const canvasEdges = useMemo(() => buildCanvasEdges(canvasNodes), [canvasNodes])

  const semanticCanvasEdges = useMemo(() => {
    return buildSemanticRoadmapEdges(canvasEdges, canvasNodes)
  }, [canvasEdges, canvasNodes])

  const selectedEdge = useMemo(() => {
    return semanticCanvasEdges.find(edge => (
      edge.id === selectedEdgeId
      && !edge.source.startsWith('ghost-')
      && !edge.target.startsWith('ghost-')
    )) || null
  }, [semanticCanvasEdges, selectedEdgeId])

  const selectedEdgeSourceNode = useMemo(() => {
    if (!selectedEdge) return null
    return canvasNodes.find(node => node.id === selectedEdge.source) || null
  }, [canvasNodes, selectedEdge])

  const selectedEdgeTargetNode = useMemo(() => {
    if (!selectedEdge) return null
    return canvasNodes.find(node => node.id === selectedEdge.target) || null
  }, [canvasNodes, selectedEdge])

  const pathFocusNodeId = selectedActionNode?.id || fallbackNode?.id || null
  const pathContext = useMemo(() => {
    return buildRoadmapPathContext(nodes, pathFocusNodeId)
  }, [nodes, pathFocusNodeId])

  const graphDiagnostics = useMemo(() => validateRoadmapGraph(nodes), [nodes])

  const quickPanelBadges = useMemo(() => buildRoadmapQuickPanelBadges({
    diagnostics: graphDiagnostics,
    proposal: activeAiProposal,
  }), [activeAiProposal, graphDiagnostics])

  const topControlLayout = useMemo(() => buildRoadmapTopControlLayout({
    isEditMode,
  }), [isEditMode])

  const incomingNodes = useMemo(() => {
    if (!selectedNode) return []
    const incomingIds = selectedNode.prerequisiteNodeIds || []
    return incomingIds.map(id => nodes.find(node => node.id === id)).filter(Boolean)
  }, [nodes, selectedNode])

  const outgoingNodes = useMemo(() => {
    if (!selectedNode) return []
    return nodes.filter(node => (node.prerequisiteNodeIds || []).includes(selectedNode.id))
  }, [nodes, selectedNode])

  const activeDraftNode = draftNode.nodeId === selectedNode?.id ? draftNode : createDraftFromNode(selectedNode)

  useEffect(() => {
    if (!notice) return undefined
    const timer = window.setTimeout(() => setNotice(''), 1800)
    return () => window.clearTimeout(timer)
  }, [notice])

  const handleStart = useCallback(async (node) => {
    const params = buildChatSearchParams({
      sessionId: node.sessionId,
      roadmapId: currentRoadmapId,
      stageId: node.id,
    })
    await learningContexts.upsert({
      active_goal_id: currentLearningGoalId,
      active_roadmap_id: currentRoadmapId,
      active_stage_id: node.id,
      active_session_id: node.sessionId || null,
    }).catch(console.error)

    navigate(`/chat?${params.toString()}`, {
      state: {
        roadmapId: currentRoadmapId,
        stageId: node.id,
        sessionId: node.sessionId || null,
      },
    })
  }, [currentLearningGoalId, currentRoadmapId, navigate])

  const flowNodes = useMemo(() => {
    return canvasNodes.map(node => {
      const measured = nodeMeasurements[node.id]
      const pathRole = node.id === pathContext.focusNodeId
        ? 'focus'
        : pathContext.prerequisiteNodeIds.has(node.id)
          ? 'prerequisite'
          : pathContext.downstreamNodeIds.has(node.id)
            ? 'downstream'
            : ''
      return {
        id: node.id,
        type: 'learningNode',
        position: dragPositions[node.id] || node.position,
        measured,
        draggable: isEditMode && node.canEdit && !node.isGhost,
        data: {
          node,
          isEditMode,
          onStart: handleStart,
          pathRole,
        },
      }
    })
  }, [canvasNodes, dragPositions, handleStart, isEditMode, nodeMeasurements, pathContext])

  const flowEdges = useMemo(() => {
    return semanticCanvasEdges.map(edge => {
      const edgeConfig = getRoadmapEdgeTypeConfig(edge.semanticType)
      const isGhostEdge = edge.source.startsWith('ghost-') || edge.target.startsWith('ghost-')
      const selected = selectedEdgeId === edge.id
      const inPath = pathContext.pathEdgeIds.has(edge.id)
      const stroke = selected ? 'var(--color-primary)' : inPath ? edgeConfig.color : 'var(--color-outline)'
      return {
        ...edge,
        selectable: !isGhostEdge,
        label: edge.semanticLabel,
        labelShowBg: true,
        labelBgPadding: [8, 4],
        labelBgBorderRadius: 6,
        labelStyle: {
          fill: selected || inPath ? edgeConfig.color : 'var(--color-on-surface-variant)',
          fontSize: 11,
          fontWeight: 700,
        },
        labelBgStyle: {
          fill: 'var(--color-surface)',
          fillOpacity: 0.92,
        },
        markerEnd: { type: MarkerType.ArrowClosed, color: stroke },
        selected,
        style: {
          stroke: isGhostEdge ? edgeConfig.color : stroke,
          strokeDasharray: isGhostEdge ? '6 6' : undefined,
          strokeWidth: selected ? 3 : inPath || isGhostEdge ? 2.4 : 1.6,
        },
        animated: isGhostEdge || (isEditMode && (selected || edge.semanticType === 'review')),
      }
    })
  }, [isEditMode, pathContext.pathEdgeIds, selectedEdgeId, semanticCanvasEdges])

  const commitEditorHistory = useCallback((nextStages, label) => {
    if (!currentRoadmapId) return
    setEditorHistory(current => {
      const syncedHistory = historyRoadmapId === currentRoadmapId
        ? current
        : createRoadmapEditorHistory(stageMap[currentRoadmapId] || [])
      return pushRoadmapEditorHistory(syncedHistory, nextStages, label)
    })
    setHistoryRoadmapId(currentRoadmapId)
  }, [currentRoadmapId, historyRoadmapId, stageMap])

  const persistStageUpdate = useCallback(async (stageId, updates, { historyLabel } = {}) => {
    if (!currentRoadmapId) return
    const currentStages = stageMap[currentRoadmapId] || []
    const nextStages = applyStageUpdateToStages(currentStages, stageId, updates)
    await roadmapStages.update(stageId, updates)
    setStageMap(current => ({
      ...current,
      [currentRoadmapId]: nextStages,
    }))
    if (historyLabel) commitEditorHistory(nextStages, historyLabel)
  }, [commitEditorHistory, currentRoadmapId, stageMap])

  const appendStage = useCallback((stage, { historyLabel } = {}) => {
    if (!currentRoadmapId) return
    const nextStages = [...(stageMap[currentRoadmapId] || []), stage]
    setStageMap(current => ({
      ...current,
      [currentRoadmapId]: nextStages,
    }))
    if (historyLabel) commitEditorHistory(nextStages, historyLabel)
  }, [commitEditorHistory, currentRoadmapId, stageMap])

  const persistOperations = useCallback(async (operations, { historyLabel } = {}) => {
    if (!currentRoadmapId) return
    const currentStages = stageMap[currentRoadmapId] || []
    const nextStages = applyStageOperationsToStages(currentStages, operations)
    for (const operation of operations) {
      await roadmapStages.update(operation.id, operation.updates)
    }
    setStageMap(current => ({
      ...current,
      [currentRoadmapId]: nextStages,
    }))
    if (historyLabel) commitEditorHistory(nextStages, historyLabel)
  }, [commitEditorHistory, currentRoadmapId, stageMap])

  const handleSelectRoadmap = async (roadmapId) => {
    if (!roadmapId) {
      navigate('/new-topic')
      return
    }

    const roadmap = roadmapList.find(item => item._id === roadmapId)
    const activeStage = (stageMap[roadmapId] || []).find(stage => stage.status === 'active')
      || (stageMap[roadmapId] || [])[0]
      || null
    const nextContext = {
      active_goal_id: roadmap?.learning_goal_id || null,
      active_roadmap_id: roadmapId,
      active_stage_id: activeStage?._id || null,
      active_session_id: null,
      selected_at: new Date(),
    }
    setLearningContext(current => ({ ...current, ...nextContext }))
    await learningContexts.upsert(nextContext).catch(console.error)
    setSearchParams({ roadmap: roadmapId })
    setPickerOpen(false)
    setActiveToolPanel('')
    setSelectedNodeId(activeStage?._id || '')
    setSelectedEdgeId('')
    setInspectorOpen(true)
  }

  const clearActiveRoadmapContext = useCallback(async () => {
    const nextContext = {
      active_goal_id: null,
      active_roadmap_id: null,
      active_stage_id: null,
      active_session_id: null,
      selected_at: new Date(),
    }
    setLearningContext(current => ({ ...current, ...nextContext }))
    await learningContexts.upsert(nextContext).catch(console.error)
    setSearchParams({}, { replace: true })
    setSelectedNodeId('')
    setSelectedEdgeId('')
    setActiveToolPanel('')
  }, [setSearchParams])

  const handleRequestArchiveRoadmap = useCallback((roadmap) => {
    setArchiveCandidate(roadmap)
    setActiveToolPanel('')
  }, [])

  const handleConfirmArchiveRoadmap = async () => {
    if (!archiveCandidate?._id) return

    const roadmapId = archiveCandidate._id
    setArchivingRoadmapId(roadmapId)
    try {
      await roadmaps.archive(roadmapId)
      const nextRoadmaps = roadmapList.filter(roadmap => roadmap._id !== roadmapId)
      setRoadmapList(nextRoadmaps)
      setArchiveCandidate(null)
      setPickerOpen(false)
      setNotice('路线图已归档')

      if (currentRoadmapId === roadmapId) {
        const fallbackRoadmap = selectRoadmap(nextRoadmaps)
        if (fallbackRoadmap?._id) {
          await handleSelectRoadmap(fallbackRoadmap._id)
        } else {
          await clearActiveRoadmapContext()
        }
      }
    } catch (error) {
      console.error('Archive roadmap failed:', error)
      setNotice(`归档失败：${error.message || '请稍后重试'}`)
    } finally {
      setArchivingRoadmapId('')
    }
  }

  const handleToggleToolPanel = useCallback((panelId) => {
    setActiveToolPanel(currentPanel => toggleRoadmapQuickPanel(currentPanel, panelId))
    setPickerOpen(false)
    setTemplatePanelOpen(false)
  }, [])

  const handleSaveNode = async () => {
    if (!selectedNode || !canEditKnowledgeNode(selectedNode.raw)) return
    const draft = activeDraftNode

    try {
      const updates = {
        title: draft.title.trim() || selectedNode.title,
        objective: draft.objective.trim() || selectedNode.objective,
        description: draft.objective.trim() || selectedNode.description,
        completion_criteria: draft.completionCriteria.trim() || selectedNode.completionCriteria,
        key_concepts: splitConcepts(draft.keyConcepts),
        tags: splitConcepts(draft.keyConcepts),
        evidence_required: splitConcepts(draft.evidenceRequired).map(item => (
          Object.entries(evidenceLabels).find(([, label]) => label === item)?.[0] || item
        )),
        mastery_cap: Math.min(1, Math.max(0.1, Number(draft.masteryCap) || selectedNode.masteryCap || 0.6)),
        review_trigger: draft.reviewTrigger,
        node_type: draft.nodeType,
        prompt_policy: draft.promptPolicy.trim(),
        review_policy: draft.reviewPolicy.trim(),
      }

      await persistStageUpdate(selectedNode.id, updates, { historyLabel: '保存节点' })
      setNotice('节点已保存')
    } catch (error) {
      console.error('Save roadmap node failed:', error)
      setNotice(`保存失败：${error.message || '请稍后重试'}`)
    }
  }

  const handleAddNode = async (templateType = 'knowledge', position = templateSpawnPosition) => {
    if (!isEditMode || !currentRoadmapId) return

    try {
      const draft = buildTemplateCanvasNodeDraft({
        templateType,
        roadmapId: currentRoadmapId,
        learningGoalId: currentLearningGoalId,
        sourceNode: selectedActionNode,
        position,
        orderIndex: nodes.length,
      })
      const newId = await roadmapStages.create(draft)
      const createdStage = { ...draft, _id: newId }
      appendStage(createdStage, { historyLabel: '添加节点' })
      setSelectedNodeId(newId)
      setSelectedEdgeId('')
      setInspectorOpen(true)
      setTemplatePanelOpen(false)
      setTemplateSpawnPosition(null)
      setNotice('已添加节点')
    } catch (error) {
      console.error('Add roadmap node failed:', error)
      setNotice(`添加失败：${error.message || '请稍后重试'}`)
    }
  }

  const handleDeleteNode = async () => {
    const nodeToDelete = selectedActionNode
    if (!isEditMode || !nodeToDelete?.canEdit) return
    try {
      const operations = buildDeleteCanvasNodeOperations(nodes, nodeToDelete.id)
      await persistOperations(operations, { historyLabel: '删除节点' })
      setSelectedNodeId('')
      setSelectedEdgeId('')
      setInspectorOpen(false)
      setNotice('节点已删除')
    } catch (error) {
      console.error('Delete roadmap node failed:', error)
      setNotice(`删除失败：${error.message || '请稍后重试'}`)
    }
  }

  const handleSplitNode = async () => {
    const nodeToSplit = selectedActionNode
    if (!isEditMode || !nodeToSplit?.canEdit || !currentRoadmapId) return

    try {
      const split = createSplitCanvasNodeDraft({ node: nodeToSplit })
      const newId = await roadmapStages.create({
        roadmap_id: currentRoadmapId,
        learning_goal_id: currentLearningGoalId,
        ...split.newNode,
      })
      const createdStage = {
        ...split.newNode,
        _id: newId,
        roadmap_id: currentRoadmapId,
        learning_goal_id: currentLearningGoalId,
      }

      const successors = nodes.filter(node => (node.prerequisiteNodeIds || []).includes(nodeToSplit.id))
      const successorOperations = successors
        .filter(node => node.id !== newId)
        .map(node => ({
          id: node.id,
          updates: {
            prerequisite_node_ids: [...new Set(
              node.prerequisiteNodeIds.map(id => id === nodeToSplit.id ? newId : id),
            )],
            connections_manual: true,
          },
        }))
      await roadmapStages.update(nodeToSplit.id, split.sourceUpdates)
      if (successorOperations.length > 0) {
        for (const operation of successorOperations) {
          await roadmapStages.update(operation.id, operation.updates)
        }
      }
      const currentStages = stageMap[currentRoadmapId] || []
      const nextStages = applyStageOperationsToStages(
        [...applyStageUpdateToStages(currentStages, nodeToSplit.id, split.sourceUpdates), createdStage],
        successorOperations,
      )
      setStageMap(current => ({
        ...current,
        [currentRoadmapId]: nextStages,
      }))
      commitEditorHistory(nextStages, '拆分节点')
      setSelectedNodeId(newId)
      setSelectedEdgeId('')
      setInspectorOpen(true)
      setNotice('节点已拆分')
    } catch (error) {
      console.error('Split roadmap node failed:', error)
      setNotice(`拆分失败：${error.message || '请稍后重试'}`)
    }
  }

  const handleMergeNode = async () => {
    const nodeToMerge = selectedActionNode
    if (!isEditMode || !nodeToMerge?.canEdit) return
    const successors = nodes.filter(node => (node.prerequisiteNodeIds || []).includes(nodeToMerge.id))
    const nextNode = successors.find(node => node.canEdit)
      || nodes.find(node => node.canEdit && node.orderIndex > nodeToMerge.orderIndex)
    if (!nextNode) {
      setNotice('没有可合并的后续节点')
      return
    }

    try {
      const operations = buildMergeCanvasNodeOperations(nodes, nodeToMerge.id, nextNode.id)
      await persistOperations(operations, { historyLabel: '合并节点' })
      setSelectedNodeId(nodeToMerge.id)
      setSelectedEdgeId('')
      setInspectorOpen(true)
      setNotice('节点已合并')
    } catch (error) {
      console.error('Merge roadmap nodes failed:', error)
      setNotice(`合并失败：${error.message || '请稍后重试'}`)
    }
  }

  const handleConnect = async (connection) => {
    if (!isEditMode) return
    const target = nodes.find(node => node.id === connection.target)
    if (!target?.canEdit) {
      setNotice('只能修改未完成节点的连接')
      return
    }
    try {
      const operation = buildConnectionUpdate(nodes, connection.source, connection.target)
      if (!operation) return
      await persistStageUpdate(operation.id, operation.updates, { historyLabel: '更新连线' })
      setSelectedEdgeId(`${connection.source}->${connection.target}`)
      setInspectorOpen(false)
      setNotice('连线已更新')
    } catch (error) {
      console.error('Connect roadmap nodes failed:', error)
      setNotice(`连线失败：${error.message || '请稍后重试'}`)
    }
  }

  const handleRemoveConnection = async (sourceId, targetId) => {
    if (!isEditMode) return
    const target = nodes.find(node => node.id === targetId)
    if (!target?.canEdit) {
      setNotice('只能修改未完成节点的连接')
      return
    }
    try {
      const operation = buildRemoveConnectionUpdate(nodes, sourceId, targetId)
      if (!operation) return
      await persistStageUpdate(operation.id, operation.updates, { historyLabel: '移除连线' })
      setSelectedEdgeId('')
      setNotice('连线已移除')
    } catch (error) {
      console.error('Remove roadmap connection failed:', error)
      setNotice(`移除连线失败：${error.message || '请稍后重试'}`)
    }
  }

  const handleDeleteEdge = async () => {
    if (!selectedEdge) return
    await handleRemoveConnection(selectedEdge.source, selectedEdge.target)
  }

  const handleUpdateEdgeMetadata = async ({ type, label }) => {
    if (!isEditMode || !selectedEdge) return
    const target = nodes.find(node => node.id === selectedEdge.target)
    if (!target?.canEdit) {
      setNotice('只能修改未完成节点的连线属性')
      return
    }
    try {
      const operation = buildRoadmapEdgeMetadataUpdate(nodes, {
        source: selectedEdge.source,
        target: selectedEdge.target,
        type,
        label,
      })
      if (!operation) return
      await persistStageUpdate(operation.id, operation.updates, { historyLabel: '更新连线属性' })
      setNotice('连线属性已更新')
    } catch (error) {
      console.error('Update roadmap edge metadata failed:', error)
      setNotice(`连线属性保存失败：${error.message || '请稍后重试'}`)
    }
  }

  const handleNodesChange = useCallback((changes) => {
    setNodeMeasurements(current => reduceCanvasNodeRuntimeState({
      changes,
      nodeMeasurements: current,
    }).nodeMeasurements)

    if (!isEditMode) return
    setDragPositions(current => {
      return reduceCanvasNodeRuntimeState({
        allowPositionChanges: true,
        changes,
        dragPositions: current,
      }).dragPositions
    })
  }, [isEditMode])

  const handleNodeDragStop = async (_, flowNode) => {
    if (!isEditMode) return
    const node = nodes.find(item => item.id === flowNode.id)
    if (!node?.canEdit) return
    const position = sanitizePosition(flowNode.position)
    try {
      await persistStageUpdate(flowNode.id, { canvas_position: position }, { historyLabel: '移动节点' })
    } catch (error) {
      console.error('Persist roadmap node position failed:', error)
      setNotice(`位置保存失败：${error.message || '请稍后重试'}`)
    }
  }

  const handleAutoLayout = async () => {
    if (!isEditMode || !nodes.length) return
    const positions = layoutRoadmapNodes(nodes)
    const operations = nodes
      .filter(node => node.canEdit)
      .map(node => ({
        id: node.id,
        updates: { canvas_position: positions[node.id] || node.position },
      }))
      .filter(operation => operation.updates.canvas_position)

    if (!operations.length) {
      setNotice('当前没有可自动布局的未完成节点')
      return
    }

    try {
      await persistOperations(operations, { historyLabel: '自动布局' })
      setDragPositions(current => ({
        ...current,
        ...Object.fromEntries(operations.map(operation => [operation.id, operation.updates.canvas_position])),
      }))
      setNotice('已自动布局')
    } catch (error) {
      console.error('Auto layout roadmap failed:', error)
      setNotice(`自动布局失败：${error.message || '请稍后重试'}`)
    }
  }

  const handleGenerateAiProposal = async () => {
    if (!isEditMode || !currentRoadmapId) return
    const focusNode = selectedActionNode || fallbackNode
    if (!focusNode) {
      setNotice('请先选择一个节点')
      return
    }

    setIsGeneratingAiProposal(true)
    try {
      const proposal = await generateRoadmapEditProposal({
        roadmapTitle: currentRoadmap.title,
        intent: aiEditIntent,
        focusNode: toAiRoadmapNode(focusNode),
        nodes: nodes.map(toAiRoadmapNode),
      })
      const normalized = normalizeRoadmapEditProposal(proposal, {
        nodes,
        focusNode,
        roadmapId: currentRoadmapId,
        learningGoalId: currentLearningGoalId,
      })

      if (!normalized.nodes.length) {
        setNotice('AI 没有返回可用节点')
        return
      }

      setAiProposal({ ...normalized, roadmapId: currentRoadmapId })
      setSelectedEdgeId('')
      setInspectorOpen(false)
      setActiveToolPanel('ai')
      setNotice('已生成待确认节点')
    } catch (error) {
      console.error('Generate roadmap AI proposal failed:', error)
      setNotice(`AI 建议生成失败：${error.message || '请稍后重试'}`)
    } finally {
      setIsGeneratingAiProposal(false)
    }
  }

  const focusGhostNode = useCallback((nodeId) => {
    const targetNode = ghostNodes.find(node => node.id === nodeId)
    if (!targetNode || !flowInstance) return
    const position = targetNode.position
    flowInstance.setCenter(position.x + 135, position.y + 90, {
      zoom: 1,
      duration: 320,
    })
  }, [flowInstance, ghostNodes])

  const handleRejectAiProposal = () => {
    setAiProposal(null)
    setActiveToolPanel(currentPanel => currentPanel === 'ai' ? '' : currentPanel)
    setNotice('已清空 AI 预览')
  }

  const handleConfirmAiProposal = async () => {
    if (!isEditMode || !currentRoadmapId || !activeAiProposal?.nodes?.length) return

    try {
      const createdStages = []
      const idMap = {}
      for (const ghost of activeAiProposal.nodes) {
        const originalPrerequisites = ghost.prerequisite_node_ids || []
        const mappedPrerequisites = originalPrerequisites
          .map(id => idMap[id] || id)
          .filter(id => id && !String(id).startsWith('ghost-'))
        const fallbackPrerequisites = mappedPrerequisites.length > 0
          ? mappedPrerequisites
          : [selectedActionNode?.id || fallbackNode?.id].filter(Boolean)
        const edgeMetadata = {}

        originalPrerequisites.forEach((sourceId) => {
          const mappedSourceId = idMap[sourceId] || sourceId
          if (!mappedSourceId || String(mappedSourceId).startsWith('ghost-')) return
          edgeMetadata[mappedSourceId] = ghost.edge_metadata?.[sourceId]
            || ghost.edge_metadata?.[mappedSourceId]
            || {
              type: 'prerequisite',
              label: '主线前置',
            }
        })
        const uniquePrerequisites = [...new Set(fallbackPrerequisites)]
        uniquePrerequisites.forEach(sourceId => {
          if (!edgeMetadata[sourceId]) {
            edgeMetadata[sourceId] = {
              type: 'prerequisite',
              label: '主线前置',
            }
          }
        })

        const stageDraft = {
          ...materializeRoadmapGhostStage(ghost),
          roadmap_id: currentRoadmapId,
          learning_goal_id: currentLearningGoalId,
          prerequisite_node_ids: uniquePrerequisites,
          edge_metadata: edgeMetadata,
          connections_manual: true,
        }
        const newId = await roadmapStages.create(stageDraft)
        idMap[ghost._id] = newId
        createdStages.push({ ...stageDraft, _id: newId })
      }

      const nextStages = [...(stageMap[currentRoadmapId] || []), ...createdStages]
      setStageMap(current => ({
        ...current,
        [currentRoadmapId]: nextStages,
      }))
      commitEditorHistory(nextStages, 'AI 确认节点')
      setAiProposal(null)
      setActiveToolPanel(currentPanel => currentPanel === 'ai' ? '' : currentPanel)
      setSelectedNodeId(createdStages[0]?._id || '')
      setSelectedEdgeId('')
      setInspectorOpen(true)
      setNotice(`已写入 ${createdStages.length} 个节点`)
      await notifications.create({
        type: 'roadmap_update',
        title: '路线图已更新',
        message: `「${currentRoadmap.title || '当前路线图'}」新增 ${createdStages.length} 个阶段。`,
        action_url: `/roadmap?roadmap=${currentRoadmapId}`,
      }).catch(error => {
        console.warn('Create roadmap update notification failed:', error.message)
      })
    } catch (error) {
      console.error('Confirm roadmap AI proposal failed:', error)
      setNotice(`写入失败：${error.message || '请稍后重试'}`)
    }
  }

  const focusCanvasNode = useCallback((nodeId) => {
    const targetNode = nodes.find(node => node.id === nodeId)
    if (!targetNode) return
    setSelectedNodeId(nodeId)
    setSelectedEdgeId('')
    setInspectorOpen(true)
    const position = dragPositions[nodeId] || targetNode.position
    if (flowInstance && position) {
      flowInstance.setCenter(position.x + 135, position.y + 90, {
        zoom: 1,
        duration: 360,
      })
    }
  }, [dragPositions, flowInstance, nodes])

  const restoreStageSnapshot = useCallback(async (nextHistory, noticeText) => {
    if (!currentRoadmapId) return
    const targetStages = nextHistory.present || []
    const targetIds = new Set(targetStages.map(stage => stage._id))
    const currentStages = stageMap[currentRoadmapId] || []
    const restoreOperations = [
      ...targetStages.map(stage => ({
        id: stage._id,
        updates: stageToRestorableUpdates(stage),
      })),
      ...currentStages
        .filter(stage => !targetIds.has(stage._id) && stage.status !== 'deleted')
        .map(stage => ({ id: stage._id, updates: { status: 'deleted' } })),
    ]

    try {
      for (const operation of restoreOperations) {
        await roadmapStages.update(operation.id, operation.updates)
      }
      setStageMap(current => ({
        ...current,
        [currentRoadmapId]: targetStages,
      }))
      setEditorHistory(nextHistory)
      setHistoryRoadmapId(currentRoadmapId)
      setSelectedEdgeId('')
      setDragPositions({})
      setNotice(noticeText)
    } catch (error) {
      console.error('Restore roadmap snapshot failed:', error)
      setNotice(`恢复失败：${error.message || '请稍后重试'}`)
    }
  }, [currentRoadmapId, stageMap])

  const handleUndo = async () => {
    const nextHistory = undoRoadmapEditorHistory(currentEditorHistory)
    if (nextHistory === currentEditorHistory) return
    await restoreStageSnapshot(nextHistory, '已撤销')
  }

  const handleRedo = async () => {
    const nextHistory = redoRoadmapEditorHistory(currentEditorHistory)
    if (nextHistory === currentEditorHistory) return
    await restoreStageSnapshot(nextHistory, '已重做')
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-12 w-12 animate-spin rounded-full border-b-2 border-primary" />
      </div>
    )
  }

  if (!currentRoadmap) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <MaterialIcon name="account_tree" className="mx-auto mb-4 text-6xl text-on-surface-variant" />
          <h2 className="mb-2 text-headline-md font-semibold text-on-surface">还没有知识树路线图</h2>
          <p className="mb-6 text-body-lg text-on-surface-variant">先创建一个学习主题，再开始你的进阶路径。</p>
          <div className="flex justify-center">
            <Button variant="primary" onClick={() => navigate('/new-topic')}>新建学习主题</Button>
          </div>
        </div>
      </div>
    )
  }

  const roadmapProgress = progressByRoadmap[currentRoadmap._id] || calculateRoadmapProgress([])
  const reserveInspectorSpace = inspectorOpen || Boolean(selectedEdge)

  const roadmapQuickToolPanel = activeToolPanel === 'diagnostics' ? (
    <GraphDiagnosticsPanel
      diagnostics={graphDiagnostics}
      onFocusNode={focusCanvasNode}
      pathContext={pathContext}
    />
  ) : activeToolPanel === 'ai' && (isEditMode || activeAiProposal) ? (
    <RoadmapAiProposalPanel
      intent={aiEditIntent}
      isBusy={isGeneratingAiProposal}
      isEditMode={isEditMode}
      onConfirm={handleConfirmAiProposal}
      onFocusGhost={focusGhostNode}
      onGenerate={handleGenerateAiProposal}
      onIntentChange={setAiEditIntent}
      onReject={handleRejectAiProposal}
      proposal={activeAiProposal}
    />
  ) : null

  if (currentRoadmap.status === 'draft' || nodes.length === 0) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="max-w-xl rounded-xl border border-outline-variant/25 bg-surface p-8 text-center shadow-sm">
          <MaterialIcon name="edit_note" className="mb-3 text-[48px] text-primary" />
          <h2 className="mb-2 font-heading text-headline-md font-semibold text-on-surface">这个主题还没有可用的知识节点</h2>
          <p className="mb-6 text-body-md text-on-surface-variant">创建一个新的完整学习主题，即可生成知识树和苏格拉底式对话。</p>
          <div className="flex justify-center">
            <Button variant="primary" onClick={() => navigate('/new-topic')}>新建学习主题</Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-background">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-surface/78 px-4 py-3 lg:px-6">
        <div className="min-w-0">
          <p className="text-label-md font-semibold text-primary">AI 学习山径</p>
          <h1 className="mt-0.5 truncate font-heading text-headline-md font-bold text-on-surface">{currentRoadmap?.title || 'AI 学习：从小白到大师'}</h1>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block"><p className="text-[10px] text-on-surface-variant">通关进度</p><p className="font-heading text-title-lg font-bold text-primary">{roadmapProgress.percentage}%</p></div>
          <Button variant="primary" size="sm" onClick={() => handleStart(nodes.find((node) => (node._id || node.id) === selectedNodeId) || nodes[0])}>继续学习</Button>
        </div>
      </header>
      <div className="flex-1 min-h-0">
      {/* 移动端专属：自适应展示纵向关卡流，规避双指缩放难以操作的痛点 */}
      <div className="h-full min-h-0 overflow-y-auto lg:hidden">
        <LevelStreamView
          nodes={nodes}
          activeNodeId={selectedNodeId}
          onSelectNode={(nodeId) => focusCanvasNode(nodeId)}
          onStart={(nodeId) => handleStart(nodes.find((node) => (node._id || node.id) === nodeId))}
        />
      </div>

      <div className="hidden lg:block relative h-full min-h-0 overflow-hidden border-y border-border-subtle/70 bg-surface-container-low">
        <div className="pointer-events-none absolute inset-x-4 top-4 z-30">
          <div className={`flex items-start gap-3 ${reserveInspectorSpace ? 'pr-[410px]' : ''}`}>
            {topControlLayout.showEditorTools && (
              <div className="pointer-events-auto shrink-0">
                <CanvasToolbar
                  canRedo={currentEditorHistory.future.length > 0}
                  canUndo={currentEditorHistory.past.length > 0}
                  currentRoadmap={currentRoadmap}
                  isEditMode={isEditMode}
                  onAddNode={() => {
                    setTemplateSpawnPosition(null)
                    setTemplatePanelOpen(open => !open)
                  }}
                  onAutoLayout={handleAutoLayout}
                  onDeleteEdge={handleDeleteEdge}
                  onDeleteNode={handleDeleteNode}
                  onMergeNode={handleMergeNode}
                  onRedo={handleRedo}
                  onSplitNode={handleSplitNode}
                  onToggleEditMode={() => {
                    setIsEditMode(value => !value)
                    setSelectedEdgeId('')
                    setPickerOpen(false)
                    setTemplatePanelOpen(false)
                    setActiveToolPanel('')
                  }}
                  onUndo={handleUndo}
                  selectedEdge={selectedEdge}
                  selectedNode={selectedActionNode}
                  showEditorTools={topControlLayout.showEditorTools}
                  templatePanel={(
                    <TemplatePickerPanel
                      isOpen={templatePanelOpen}
                      onClose={() => setTemplatePanelOpen(false)}
                      onQueryChange={setTemplateQuery}
                      onSelectTemplate={(templateType) => handleAddNode(templateType)}
                      query={templateQuery}
                    />
                  )}
                />
              </div>
            )}
            {topControlLayout.showTopicSwitcher && (
              <div className="pointer-events-auto shrink-0">
                <TopicSwitcher
                  archivingRoadmapId={archivingRoadmapId}
                  currentRoadmap={currentRoadmap}
                  isOpen={pickerOpen}
                  onArchive={handleRequestArchiveRoadmap}
                  onSelect={handleSelectRoadmap}
                  onToggle={() => setPickerOpen(open => !open)}
                  progressByRoadmap={progressByRoadmap}
                  roadmapList={roadmapList}
                />
              </div>
            )}
            {topControlLayout.showProgress && (
              <div className="pointer-events-auto shrink-0 rounded-xl border border-outline-variant/30 bg-surface/95 px-4 py-3 shadow-sm backdrop-blur">
                <p className="text-[11px] font-semibold text-on-surface-variant">节点进度</p>
                <p className="font-heading text-title-md font-bold text-on-surface">
                  {roadmapProgress.completedStages}/{roadmapProgress.totalStages || 0}
                </p>
              </div>
            )}
            <div className={`pointer-events-auto ${topControlLayout.showEditorTools ? 'ml-auto w-[520px] shrink' : 'min-w-[360px] max-w-[520px] flex-1'}`}>
              <NodeSearchPanel
                activeToolPanel={activeToolPanel}
                aiBadge={quickPanelBadges.ai}
                className="w-full"
                diagnosticsBadge={quickPanelBadges.diagnostics}
                isEditMode={isEditMode}
                isGeneratingAiProposal={isGeneratingAiProposal}
                nodes={nodes}
                onFocusNode={focusCanvasNode}
                onQueryChange={setNodeSearchQuery}
                onToggleToolPanel={handleToggleToolPanel}
                query={nodeSearchQuery}
                toolPanel={roadmapQuickToolPanel}
              />
            </div>
            {!topControlLayout.showEditorTools && (
              <div className="pointer-events-auto shrink-0">
                <CanvasToolbar
                  canRedo={currentEditorHistory.future.length > 0}
                  canUndo={currentEditorHistory.past.length > 0}
                  currentRoadmap={currentRoadmap}
                  isEditMode={isEditMode}
                  onAddNode={() => {
                    setTemplateSpawnPosition(null)
                    setTemplatePanelOpen(open => !open)
                  }}
                  onAutoLayout={handleAutoLayout}
                  onDeleteEdge={handleDeleteEdge}
                  onDeleteNode={handleDeleteNode}
                  onMergeNode={handleMergeNode}
                  onRedo={handleRedo}
                  onSplitNode={handleSplitNode}
                  onToggleEditMode={() => {
                    setIsEditMode(value => !value)
                    setSelectedEdgeId('')
                    setPickerOpen(false)
                    setTemplatePanelOpen(false)
                    setActiveToolPanel('')
                  }}
                  onUndo={handleUndo}
                  selectedEdge={selectedEdge}
                  selectedNode={selectedActionNode}
                  showEditorTools={topControlLayout.showEditorTools}
                  templatePanel={(
                    <TemplatePickerPanel
                      isOpen={templatePanelOpen}
                      onClose={() => setTemplatePanelOpen(false)}
                      onQueryChange={setTemplateQuery}
                      onSelectTemplate={(templateType) => handleAddNode(templateType)}
                      query={templateQuery}
                    />
                  )}
                />
              </div>
            )}
          </div>
        </div>

        {notice && (
          <div className="absolute left-1/2 top-20 z-40 -translate-x-1/2 rounded-full bg-inverse-surface px-4 py-2 text-label-md font-semibold text-inverse-on-surface shadow-lg">
            {notice}
          </div>
        )}

        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          {...ROADMAP_CANVAS_INTERACTION_PROPS}
          nodeTypes={nodeTypes}
          onInit={setFlowInstance}
          onNodesChange={handleNodesChange}
          onNodeClick={(_, node) => {
            if (node.data?.node?.isGhost) {
              setSelectedNodeId('')
              setSelectedEdgeId('')
              setInspectorOpen(false)
              setNotice('这是 AI 待确认节点，确认写入后可编辑')
              return
            }
            setSelectedNodeId(node.id)
            setSelectedEdgeId('')
            setInspectorOpen(true)
            setInspectorTab('base')
            setActiveToolPanel('')
          }}
          onEdgeClick={(_, edge) => {
            if (edge.source.startsWith('ghost-') || edge.target.startsWith('ghost-')) {
              setSelectedEdgeId('')
              setInspectorOpen(false)
              setNotice('AI 预览连线需确认写入后再编辑')
              return
            }
            setSelectedEdgeId(edge.id)
            setInspectorOpen(false)
            setActiveToolPanel('')
          }}
          onPaneClick={() => {
            setSelectedNodeId('')
            setSelectedEdgeId('')
            setInspectorOpen(false)
            setPickerOpen(false)
            setTemplatePanelOpen(false)
            setActiveToolPanel('')
          }}
          onPaneDoubleClick={(event) => {
            if (!isEditMode || !flowInstance) return
            const position = flowInstance.screenToFlowPosition({
              x: event.clientX,
              y: event.clientY,
            })
            handleAddNode('knowledge', sanitizePosition(position))
          }}
          onPaneContextMenu={(event) => {
            if (!isEditMode || !flowInstance) return
            event.preventDefault()
            setTemplateSpawnPosition(sanitizePosition(flowInstance.screenToFlowPosition({
              x: event.clientX,
              y: event.clientY,
            })))
            setTemplatePanelOpen(true)
          }}
          onConnect={handleConnect}
          onNodeDragStop={handleNodeDragStop}
          nodesDraggable={isEditMode}
          nodesConnectable={isEditMode}
          elementsSelectable
          fitView
          fitViewOptions={{ padding: 0.24, maxZoom: 1 }}
          minZoom={0.25}
          maxZoom={1.65}
          proOptions={{ hideAttribution: true }}
          className="knowledge-roadmap-flow"
        >
          <Background color="var(--color-outline-variant)" gap={28} size={1} />
          <Controls position="bottom-left" />
          <MiniMap
            pannable
            zoomable
            position="bottom-right"
            nodeColor={(node) => {
              const type = node.data?.node?.nodeType || 'knowledge'
              return (nodeTypeConfig[type] || nodeTypeConfig.knowledge).miniMapColor
            }}
            maskColor="rgba(251,248,255,0.72)"
          />
        </ReactFlow>

        {selectedEdge && (
          <EdgeInspector
            key={selectedEdge.id}
            edge={selectedEdge}
            isEditMode={isEditMode}
            onChange={handleUpdateEdgeMetadata}
            onClose={() => setSelectedEdgeId('')}
            onDelete={handleDeleteEdge}
            sourceNode={selectedEdgeSourceNode}
            targetNode={selectedEdgeTargetNode}
          />
        )}

        {inspectorOpen && (
          <NodeInspector
            activeTab={inspectorTab}
            draftNode={activeDraftNode}
            incomingNodes={incomingNodes}
            isEditMode={isEditMode}
            node={selectedNode}
            onClose={() => {
              setSelectedNodeId('')
              setInspectorOpen(false)
            }}
            onDraftChange={setDraftNode}
            onMergeNode={handleMergeNode}
            onRemoveConnection={handleRemoveConnection}
            onSave={handleSaveNode}
            onSplitNode={handleSplitNode}
            onStart={handleStart}
            onTabChange={setInspectorTab}
            outgoingNodes={outgoingNodes}
            pathContext={pathContext}
          />
        )}
      </div>
      </div>
      <ArchiveRoadmapDialog
        busy={Boolean(archivingRoadmapId)}
        onCancel={() => {
          if (!archivingRoadmapId) setArchiveCandidate(null)
        }}
        onConfirm={handleConfirmArchiveRoadmap}
        roadmap={archiveCandidate}
      />
    </div>
  )
}
