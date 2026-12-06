// Adapted from Curator: frontend/src/lib/roadmap-editor-domain.js
import { createCanvasNodeDraft } from './knowledge-canvas-domain.js'

const DEFAULT_HISTORY_LIMIT = 30
const DEFAULT_COLUMN_GAP = 360
const DEFAULT_LANE_GAP = 200
const DEFAULT_EDGE_TYPE = 'prerequisite'
const MAX_GHOST_NODES = 6
const VALID_EVIDENCE_TYPES = new Set(['explain', 'example', 'compare', 'transfer'])
const QUICK_PANEL_IDS = new Set(['diagnostics', 'ai'])

const clone = (value) => {
  if (typeof structuredClone === 'function') return structuredClone(value)
  return JSON.parse(JSON.stringify(value))
}

const normalizeText = (value = '') => String(value || '').trim().toLowerCase()

const toSearchText = (values = []) => values.map(normalizeText).filter(Boolean).join(' ')

const asNumber = (value, fallback = 0) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value))

const toArray = (value) => {
  if (Array.isArray(value)) return value.filter(Boolean)
  if (typeof value === 'string') {
    return value
      .split(/[、,\n]/)
      .map(item => item.trim())
      .filter(Boolean)
  }
  return []
}

const readNodePosition = (node = {}) => {
  const position = node.position || node.canvas_position || node.canvasPosition
  if (position && typeof position === 'object') {
    return {
      x: asNumber(position.x, 0),
      y: asNumber(position.y, 0),
    }
  }
  return { x: 0, y: 0 }
}

export const toggleRoadmapQuickPanel = (currentPanel = '', nextPanel = '') => {
  if (!QUICK_PANEL_IDS.has(nextPanel)) return ''
  return currentPanel === nextPanel ? '' : nextPanel
}

export const buildRoadmapQuickPanelBadges = ({
  diagnostics = [],
  proposal = null,
} = {}) => {
  const actionableDiagnostics = (diagnostics || [])
    .filter(issue => issue?.severity === 'error' || issue?.severity === 'warning')
    .length
  const ghostNodeCount = Array.isArray(proposal?.nodes) ? proposal.nodes.length : 0

  return {
    diagnostics: actionableDiagnostics,
    ai: ghostNodeCount,
  }
}

export const buildRoadmapTopControlLayout = ({ isEditMode = false } = {}) => ({
  showTopicSwitcher: !isEditMode,
  showProgress: !isEditMode,
  showEditorTools: Boolean(isEditMode),
})

export const ROADMAP_EDGE_TYPES = [
  {
    type: 'prerequisite',
    label: '主线前置',
    icon: 'arrow_forward',
    description: '必须先完成的主线学习顺序。',
    color: '#24389c',
  },
  {
    type: 'optional',
    label: '可选分支',
    icon: 'alt_route',
    description: '可探索但不阻塞主线推进的方向。',
    color: '#0e7490',
  },
  {
    type: 'remedial',
    label: '补救路径',
    icon: 'healing',
    description: '理解薄弱时进入的补充学习路径。',
    color: '#b45309',
  },
  {
    type: 'review',
    label: '复习回路',
    icon: 'restart_alt',
    description: '完成阶段后回看、复习或巩固的路径。',
    color: '#236727',
  },
]

export const getRoadmapEdgeTypeConfig = (type = DEFAULT_EDGE_TYPE) => {
  return ROADMAP_EDGE_TYPES.find(item => item.type === type) || ROADMAP_EDGE_TYPES[0]
}

export const normalizeRoadmapEdgeType = (type = DEFAULT_EDGE_TYPE) => {
  return getRoadmapEdgeTypeConfig(type).type
}

export const ROADMAP_NODE_TEMPLATES = [
  {
    type: 'knowledge',
    label: '知识节点',
    icon: 'psychology',
    description: '承载一个清晰的概念、原理或技能点。',
    keywords: ['知识', '概念', '学习', '主线'],
    defaults: {
      title: '新的知识节点',
      description: '补充这个节点要解决的问题、概念边界和学习目标。',
      objective: '明确这个节点的学习目标',
      completion_criteria: '能够用自己的话解释这个节点的核心概念',
      evidence_required: ['explain', 'example'],
      mastery_cap: 0.6,
      review_trigger: false,
      node_type: 'knowledge',
      prompt_policy: '围绕当前节点的学习目标讲解，先给出必要知识，再通过问题确认理解。',
      review_policy: '默认不生成复习，除非用户或路线图开启复习触发。',
    },
  },
  {
    type: 'checkpoint',
    label: '检查点',
    icon: 'fact_check',
    description: '验证学习者是否真的具备进入下一段的理解证据。',
    keywords: ['检查', '测验', '完成标准', '验证'],
    defaults: {
      title: '新的检查点',
      description: '用一个小任务检查当前阶段是否已经掌握。',
      objective: '验证当前知识链条的关键理解',
      completion_criteria: '能够独立完成检查任务并解释判断过程',
      evidence_required: ['explain', 'transfer'],
      mastery_cap: 0.75,
      review_trigger: false,
      node_type: 'checkpoint',
      prompt_policy: '围绕检查任务提问，要求学习者给出解释、例子或迁移证明。',
      review_policy: '检查点不默认生成复习，可在阶段末尾开启。',
    },
  },
  {
    type: 'review',
    label: '复习触发',
    icon: 'quiz',
    description: '在重要阶段末尾生成复习，用于巩固主干路线。',
    keywords: ['复习', '回顾', '巩固', '卡片'],
    defaults: {
      title: '新的复习节点',
      description: '回顾前面主干路径的关键概念和易错点。',
      objective: '巩固近期学习内容并暴露薄弱理解',
      completion_criteria: '能够回答复习问题并修正错误理解',
      evidence_required: ['explain', 'compare', 'transfer'],
      mastery_cap: 0.85,
      review_trigger: true,
      node_type: 'review',
      prompt_policy: '先回顾关联主干，再用问题暴露薄弱点，不引入无关新主题。',
      review_policy: '完成后生成复习卡片，优先覆盖主干关键概念和易错点。',
    },
  },
  {
    type: 'branch',
    label: '分支节点',
    icon: 'alt_route',
    description: '承载可选方向、补充背景或个性化探索。',
    keywords: ['分支', '可选', '扩展', '补线'],
    defaults: {
      title: '新的分支节点',
      description: '说明这个分支为什么值得学习，以及它和主线的关系。',
      objective: '补足或扩展当前学习路径',
      completion_criteria: '能够说明这个分支如何服务于主线理解',
      evidence_required: ['explain', 'example'],
      mastery_cap: 0.55,
      review_trigger: false,
      node_type: 'branch',
      is_core: false,
      prompt_policy: '明确说明这是分支内容，并持续回扣它与主线节点的关系。',
      review_policy: '默认不生成复习，除非这个分支承担补救或关键扩展作用。',
    },
  },
  {
    type: 'resource',
    label: '资料节点',
    icon: 'menu_book',
    description: '记录外部材料、例题、图示或阅读任务。',
    keywords: ['资料', '资源', '阅读', '材料'],
    defaults: {
      title: '新的资料节点',
      description: '补充推荐阅读、例题、图示或参考材料。',
      objective: '通过材料辅助理解当前知识点',
      completion_criteria: '能够提炼材料中的关键结论并连接到主线',
      evidence_required: ['example'],
      mastery_cap: 0.45,
      review_trigger: false,
      node_type: 'resource',
      is_core: false,
      prompt_policy: '引导学习者提炼材料结论，而不是展开成新的主线课程。',
      review_policy: '资料节点默认不生成复习。',
    },
  },
]

export const getRoadmapNodeTemplates = (query = '') => {
  const normalizedQuery = normalizeText(query)
  if (!normalizedQuery) return ROADMAP_NODE_TEMPLATES

  return ROADMAP_NODE_TEMPLATES
    .map((template) => {
      const haystack = toSearchText([
        template.type,
        template.label,
        template.description,
        ...(template.keywords || []),
      ])
      const label = normalizeText(template.label)
      const score = label.includes(normalizedQuery) ? 4 : haystack.includes(normalizedQuery) ? 1 : 0
      return { template, score }
    })
    .filter(result => result.score > 0)
    .sort((a, b) => b.score - a.score || a.template.label.localeCompare(b.template.label, 'zh-CN'))
    .map(result => result.template)
}

export const getRoadmapNodeTemplate = (templateType = 'knowledge') => {
  return ROADMAP_NODE_TEMPLATES.find(template => template.type === templateType)
    || ROADMAP_NODE_TEMPLATES[0]
}

export const buildTemplateCanvasNodeDraft = ({
  templateType = 'knowledge',
  roadmapId,
  learningGoalId,
  sourceNode = null,
  position,
  orderIndex,
} = {}) => {
  const template = getRoadmapNodeTemplate(templateType)
  return {
    ...createCanvasNodeDraft({
      roadmapId,
      learningGoalId,
      sourceNode,
      position,
      orderIndex,
      nodeType: template.type,
    }),
    ...clone(template.defaults),
  }
}

const normalizeGhostEvidence = (node = {}, template = ROADMAP_NODE_TEMPLATES[0]) => {
  const evidence = toArray(node.evidence_required || node.evidenceRequired)
    .map(item => String(item).trim())
    .filter(item => VALID_EVIDENCE_TYPES.has(item))
  const defaults = template.defaults?.evidence_required || ['explain', 'example']
  return evidence.length > 0 ? evidence : defaults
}

const normalizeGhostKeyConcepts = (node = {}, title = '') => {
  const concepts = toArray(node.key_concepts || node.keyConcepts || node.tags)
  return concepts.length > 0 ? concepts.slice(0, 8) : [title].filter(Boolean)
}

const normalizeGhostPrerequisites = ({
  index,
  node,
  previousGhostId,
  focusNode,
  availableIds,
} = {}) => {
  const requested = toArray(node.prerequisite_node_ids || node.prerequisiteNodeIds || node.prerequisites)
    .filter(id => availableIds.has(id))

  if (requested.length > 0) return requested.slice(0, 6)
  if (index > 0 && previousGhostId) return [previousGhostId]
  return focusNode?.id ? [focusNode.id] : []
}

export const normalizeRoadmapEditProposal = (proposal = {}, {
  focusNode = null,
  learningGoalId = null,
  nodes = [],
  roadmapId = null,
} = {}) => {
  const rawNodes = Array.isArray(proposal.nodes)
    ? proposal.nodes
    : Array.isArray(proposal.stages)
      ? proposal.stages
      : []
  const availableIds = new Set((nodes || []).map(node => node.id).filter(Boolean))
  if (focusNode?.id) availableIds.add(focusNode.id)

  const sourcePosition = readNodePosition(focusNode)
  let previousGhostId = ''
  const ghostNodes = rawNodes.slice(0, MAX_GHOST_NODES).map((rawNode, index) => {
    const node = rawNode && typeof rawNode === 'object' ? rawNode : { title: String(rawNode || '') }
    const template = getRoadmapNodeTemplate(node.node_type || node.nodeType || 'knowledge')
    const title = String(node.title || template.defaults.title || `AI 建议节点 ${index + 1}`).trim()
    const keyConcepts = normalizeGhostKeyConcepts(node, title)
    const ghostId = `ghost-${Date.now().toString(36)}-${index + 1}`
    const prerequisites = normalizeGhostPrerequisites({
      index,
      node,
      previousGhostId,
      focusNode,
      availableIds,
    })
    const edgeType = normalizeRoadmapEdgeType(node.edge_type || node.edgeType || (
      template.type === 'review' ? 'review' : template.type === 'branch' ? 'optional' : DEFAULT_EDGE_TYPE
    ))
    const edgeLabel = node.edge_label || node.edgeLabel || getRoadmapEdgeTypeConfig(edgeType).label
    const depth = node.depth !== undefined || node.lane !== undefined
      ? asNumber(node.depth ?? node.lane, asNumber(focusNode?.depth, 0))
      : asNumber(focusNode?.depth, 0) + (index % 2 === 0 ? -0.5 : 0.5)
    const explicitPosition = node.canvas_position || node.canvasPosition || node.position
    const canvasPosition = explicitPosition && typeof explicitPosition === 'object'
      ? {
        x: Math.round(asNumber(explicitPosition.x, sourcePosition.x + DEFAULT_COLUMN_GAP * (index + 1))),
        y: Math.round(asNumber(explicitPosition.y, depth * DEFAULT_LANE_GAP)),
      }
      : {
        x: Math.round(sourcePosition.x + DEFAULT_COLUMN_GAP * (index + 1)),
        y: Math.round(depth * DEFAULT_LANE_GAP),
      }

    previousGhostId = ghostId

    return {
      _id: ghostId,
      source_id: node.id || node.source_id || node.sourceId || ghostId,
      roadmap_id: roadmapId,
      learning_goal_id: learningGoalId,
      title,
      description: node.description || template.defaults.description || node.objective || '',
      objective: node.objective || template.defaults.objective || `掌握${title}`,
      completion_criteria: node.completion_criteria
        || node.completionCriteria
        || template.defaults.completion_criteria
        || `能够解释${title}的核心概念`,
      order_index: asNumber(node.order_index ?? node.orderIndex, asNumber(focusNode?.orderIndex, nodes.length) + index + 1),
      status: 'pending',
      tags: keyConcepts,
      key_concepts: keyConcepts,
      prerequisite_node_ids: prerequisites,
      evidence_required: normalizeGhostEvidence(node, template),
      evidence_collected: {},
      mastery_cap: clamp(asNumber(node.mastery_cap ?? node.masteryCap, template.defaults.mastery_cap ?? 0.6), 0.1, 0.95),
      mastery_weight: clamp(asNumber(node.mastery_weight ?? node.masteryWeight, 1), 0.05, 1),
      review_trigger: Boolean(node.review_trigger ?? node.reviewTrigger ?? template.defaults.review_trigger ?? false),
      is_core: Boolean(node.is_core ?? node.isCore ?? template.defaults.is_core ?? template.type !== 'branch'),
      parent_id: node.parent_id || node.parentId || focusNode?.parentId || null,
      depth,
      node_type: template.type,
      canvas_position: canvasPosition,
      connections_manual: true,
      edge_metadata: Object.fromEntries(prerequisites.map(sourceId => [
        sourceId,
        {
          type: edgeType,
          label: edgeLabel,
        },
      ])),
      prompt_policy: node.prompt_policy || node.promptPolicy || template.defaults.prompt_policy || '',
      review_policy: node.review_policy || node.reviewPolicy || template.defaults.review_policy || '',
      is_ghost: true,
    }
  })

  return {
    summary: proposal.summary || proposal.reasoning || 'AI 已生成一组待确认的学习节点。',
    intent: proposal.intent || 'expand',
    nodes: ghostNodes,
    warnings: Array.isArray(proposal.warnings) ? proposal.warnings.filter(Boolean) : [],
  }
}

export const materializeRoadmapGhostStage = (ghostStage = {}) => {
  const stage = clone(ghostStage)
  delete stage._id
  delete stage.id
  delete stage.is_ghost
  delete stage.isGhost
  delete stage.source_id
  delete stage.sourceId
  return {
    ...stage,
    status: stage.status || 'pending',
  }
}

export const searchRoadmapNodes = (nodes = [], query = '') => {
  const normalizedQuery = normalizeText(query)
  if (!normalizedQuery) return []

  return (nodes || [])
    .map((node) => {
      const title = normalizeText(node.title)
      const objective = normalizeText(node.objective || node.description)
      const keyConcepts = (node.keyConcepts || []).map(normalizeText)
      const status = normalizeText(node.status)
      const nodeType = normalizeText(node.nodeType)
      let score = 0
      const matches = []

      if (title === normalizedQuery) {
        score += 20
        matches.push('标题')
      } else if (title.includes(normalizedQuery) || normalizedQuery.includes(title)) {
        score += 12
        matches.push('标题')
      }

      if (keyConcepts.some(concept => concept === normalizedQuery)) {
        score += 10
        matches.push('关键概念')
      } else if (keyConcepts.some(concept => concept.includes(normalizedQuery) || normalizedQuery.includes(concept))) {
        score += 6
        matches.push('关键概念')
      }

      if (objective.includes(normalizedQuery) || normalizedQuery.includes(objective)) {
        score += 2
        matches.push('目标')
      }

      if (status.includes(normalizedQuery) || nodeType.includes(normalizedQuery)) {
        score += 1
        matches.push('状态')
      }

      return {
        node,
        score,
        matches: [...new Set(matches)],
      }
    })
    .filter(result => result.score > 0)
    .sort((a, b) => b.score - a.score || (a.node.orderIndex ?? 0) - (b.node.orderIndex ?? 0))
}

const getNodeById = (nodes = []) => new Map((nodes || []).map(node => [node.id, node]))

const getEdgeMetadata = (targetNode = {}, sourceId) => {
  const metadata = targetNode.edgeMetadata || {}
  const sourceMetadata = sourceId ? metadata[sourceId] : null
  if (!sourceMetadata || typeof sourceMetadata !== 'object') {
    return {
      type: DEFAULT_EDGE_TYPE,
      label: getRoadmapEdgeTypeConfig(DEFAULT_EDGE_TYPE).label,
    }
  }
  const type = normalizeRoadmapEdgeType(sourceMetadata.type)
  return {
    type,
    label: sourceMetadata.label || getRoadmapEdgeTypeConfig(type).label,
  }
}

export const buildSemanticRoadmapEdges = (edges = [], nodes = []) => {
  const nodeMap = getNodeById(nodes)
  return (edges || []).map((edge) => {
    const targetNode = nodeMap.get(edge.target)
    const metadata = getEdgeMetadata(targetNode, edge.source)
    return {
      ...edge,
      semanticType: metadata.type,
      semanticLabel: metadata.label,
      data: {
        ...(edge.data || {}),
        semanticType: metadata.type,
        semanticLabel: metadata.label,
      },
    }
  })
}

export const buildRoadmapEdgeMetadataUpdate = (nodes = [], {
  source,
  target,
  type = DEFAULT_EDGE_TYPE,
  label = '',
} = {}) => {
  if (!source || !target || source === target) return null
  const targetNode = (nodes || []).find(node => node.id === target)
  if (!targetNode) return null

  const nextType = normalizeRoadmapEdgeType(type)
  return {
    id: target,
    updates: {
      edge_metadata: {
        ...(targetNode.edgeMetadata || {}),
        [source]: {
          type: nextType,
          label: label || getRoadmapEdgeTypeConfig(nextType).label,
        },
      },
      connections_manual: true,
    },
  }
}

const buildGraphIndexes = (nodes = []) => {
  const nodeMap = getNodeById(nodes)
  const incoming = new Map()
  const outgoing = new Map()

  for (const node of nodes || []) {
    incoming.set(node.id, [])
    outgoing.set(node.id, [])
  }

  for (const node of nodes || []) {
    for (const sourceId of node.prerequisiteNodeIds || []) {
      if (!nodeMap.has(sourceId) || sourceId === node.id) continue
      incoming.set(node.id, [...(incoming.get(node.id) || []), sourceId])
      outgoing.set(sourceId, [...(outgoing.get(sourceId) || []), node.id])
    }
  }

  return { incoming, nodeMap, outgoing }
}

const collectReachable = (startId, adjacency) => {
  const visited = new Set()
  const stack = [...(adjacency.get(startId) || [])]

  while (stack.length > 0) {
    const nodeId = stack.pop()
    if (!nodeId || visited.has(nodeId)) continue
    visited.add(nodeId)
    stack.push(...(adjacency.get(nodeId) || []))
  }

  return visited
}

export const buildRoadmapPathContext = (nodes = [], focusNodeId) => {
  const { incoming, nodeMap, outgoing } = buildGraphIndexes(nodes)
  if (!focusNodeId || !nodeMap.has(focusNodeId)) {
    return {
      focusNodeId: null,
      prerequisiteNodeIds: new Set(),
      downstreamNodeIds: new Set(),
      pathNodeIds: new Set(),
      pathEdgeIds: new Set(),
    }
  }

  const prerequisiteNodeIds = collectReachable(focusNodeId, incoming)
  const downstreamNodeIds = collectReachable(focusNodeId, outgoing)
  const pathNodeIds = new Set([focusNodeId, ...prerequisiteNodeIds, ...downstreamNodeIds])
  const pathEdgeIds = new Set()

  for (const node of nodes || []) {
    if (!pathNodeIds.has(node.id)) continue
    for (const sourceId of node.prerequisiteNodeIds || []) {
      if (pathNodeIds.has(sourceId)) {
        pathEdgeIds.add(`${sourceId}->${node.id}`)
      }
    }
  }

  return {
    focusNodeId,
    prerequisiteNodeIds,
    downstreamNodeIds,
    pathNodeIds,
    pathEdgeIds,
  }
}

const findCycleNodeIds = (nodes = []) => {
  const { outgoing } = buildGraphIndexes(nodes)
  const visited = new Set()
  const visiting = new Set()
  const cycleNodes = new Set()

  const visit = (nodeId, trail = []) => {
    if (visiting.has(nodeId)) {
      const start = trail.indexOf(nodeId)
      const cycleTrail = start >= 0 ? trail.slice(start) : [nodeId]
      cycleTrail.forEach(id => cycleNodes.add(id))
      return
    }
    if (visited.has(nodeId)) return

    visiting.add(nodeId)
    for (const nextId of outgoing.get(nodeId) || []) {
      visit(nextId, [...trail, nodeId])
    }
    visiting.delete(nodeId)
    visited.add(nodeId)
  }

  for (const node of nodes || []) {
    visit(node.id)
  }

  return cycleNodes
}

export const validateRoadmapGraph = (nodes = []) => {
  const diagnostics = []
  const visibleNodes = (nodes || []).filter(node => node?.id)
  const nodeMap = getNodeById(visibleNodes)
  const cycleNodeIds = findCycleNodeIds(visibleNodes)
  const hasReviewAnchor = visibleNodes.some(node => Boolean(node.reviewTrigger))

  if (cycleNodeIds.size > 0) {
    diagnostics.push({
      code: 'cycle',
      severity: 'error',
      title: '存在循环依赖',
      message: '有节点互相依赖，学习路径无法稳定推进。',
      nodeIds: [...cycleNodeIds],
    })
  }

  for (const node of visibleNodes) {
    const prerequisites = (node.prerequisiteNodeIds || []).filter(id => nodeMap.has(id))
    if ((node.orderIndex ?? 0) > 0 && prerequisites.length === 0 && node.nodeType !== 'resource') {
      diagnostics.push({
        code: 'orphan-node',
        severity: 'warning',
        title: '节点没有前置连接',
        message: '这个节点可能不会被主线学习路径自然触达。',
        nodeId: node.id,
      })
    }

    const conceptCount = (node.keyConcepts || []).length
    const objectiveLength = String(node.objective || node.description || '').trim().length
    if (conceptCount === 0 || objectiveLength < 8) {
      diagnostics.push({
        code: 'thin-node',
        severity: 'info',
        title: '节点内容偏薄',
        message: '建议补充关键概念或学习目标，让 AI 更难跑偏。',
        nodeId: node.id,
      })
    }
  }

  if (visibleNodes.length > 1 && !hasReviewAnchor) {
    diagnostics.push({
      code: 'missing-review-anchor',
      severity: 'warning',
      title: '缺少复习锚点',
      message: '建议在主干阶段末尾设置至少一个复习触发节点。',
    })
  }

  return diagnostics
}

const buildNodeRankMap = (nodes = []) => {
  const nodeMap = new Map((nodes || []).map(node => [node.id, node]))
  const rankMap = new Map()
  const visiting = new Set()

  const resolveRank = (node) => {
    if (!node?.id) return 0
    if (rankMap.has(node.id)) return rankMap.get(node.id)
    if (visiting.has(node.id)) return 0

    visiting.add(node.id)
    const prerequisiteRanks = (node.prerequisiteNodeIds || [])
      .map(id => nodeMap.get(id))
      .filter(Boolean)
      .map(resolveRank)
    visiting.delete(node.id)

    const rank = prerequisiteRanks.length > 0 ? Math.max(...prerequisiteRanks) + 1 : 0
    rankMap.set(node.id, rank)
    return rank
  }

  for (const node of nodes || []) {
    resolveRank(node)
  }

  return rankMap
}

export const layoutRoadmapNodes = (nodes = [], {
  columnGap = DEFAULT_COLUMN_GAP,
  laneGap = DEFAULT_LANE_GAP,
  selectedNodeIds = null,
} = {}) => {
  const selected = Array.isArray(selectedNodeIds) && selectedNodeIds.length > 0
    ? new Set(selectedNodeIds)
    : null
  const rankMap = buildNodeRankMap(nodes)
  const groups = new Map()

  for (const node of nodes || []) {
    if (!node?.id) continue
    if (selected && !selected.has(node.id)) continue
    const rank = rankMap.get(node.id) || 0
    groups.set(rank, [...(groups.get(rank) || []), node])
  }

  const positions = {}
  for (const [rank, groupNodes] of groups.entries()) {
    const sorted = [...groupNodes].sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0))
    const centerOffset = (sorted.length - 1) / 2
    sorted.forEach((node, index) => {
      positions[node.id] = {
        x: Math.round(rank * columnGap),
        y: Math.round((index - centerOffset) * laneGap),
      }
    })
  }

  return positions
}

export const createRoadmapEditorHistory = (present = [], { limit = DEFAULT_HISTORY_LIMIT } = {}) => ({
  past: [],
  present: clone(present),
  future: [],
  limit,
})

export const pushRoadmapEditorHistory = (history, nextPresent = [], label = 'edit') => {
  const limit = history?.limit || DEFAULT_HISTORY_LIMIT
  const previousPresent = clone(history?.present || [])
  const past = [...(history?.past || []), { label, snapshot: previousPresent }]
    .slice(Math.max(0, (history?.past || []).length + 1 - limit))

  return {
    past,
    present: clone(nextPresent),
    future: [],
    limit,
  }
}

export const undoRoadmapEditorHistory = (history) => {
  const past = history?.past || []
  if (past.length === 0) return history

  const previous = past[past.length - 1]
  return {
    past: past.slice(0, -1),
    present: clone(previous.snapshot),
    future: [
      {
        label: previous.label,
        snapshot: clone(history.present || []),
      },
      ...(history.future || []),
    ],
    limit: history.limit || DEFAULT_HISTORY_LIMIT,
  }
}

export const redoRoadmapEditorHistory = (history) => {
  const future = history?.future || []
  if (future.length === 0) return history

  const next = future[0]
  return {
    past: [
      ...(history.past || []),
      {
        label: next.label,
        snapshot: clone(history.present || []),
      },
    ].slice(Math.max(0, (history.past || []).length + 1 - (history.limit || DEFAULT_HISTORY_LIMIT))),
    present: clone(next.snapshot),
    future: future.slice(1),
    limit: history.limit || DEFAULT_HISTORY_LIMIT,
  }
}
