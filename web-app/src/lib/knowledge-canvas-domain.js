// Adapted from Curator: frontend/src/lib/knowledge-canvas-domain.js
const DEFAULT_EVIDENCE_REQUIRED = ['explain', 'example']
const DEFAULT_MASTERY_CAP = 1
const MAX_INCOMPLETE_GROWTH = 0.08
const CANVAS_X_GAP = 320
const CANVAS_Y_GAP = 168
const EVIDENCE_TYPES = new Set(['explain', 'example', 'compare', 'transfer'])
const EVIDENCE_LABELS = {
  explain: '解释',
  example: '举例',
  compare: '比较',
  transfer: '迁移',
}
const READINESS_ONLY_REPLIES = new Set([
  '准备好了',
  '我准备好了',
  '看完了',
  '我看完了',
  '继续',
  '可以继续',
  '开始吧',
  '好的',
  '好',
  'ok',
  'ready',
  '懂了',
  '我懂了',
  '明白了',
  '我明白了',
])
export const CANVAS_NODE_TYPES = ['knowledge', 'checkpoint', 'review', 'branch', 'resource']

const asNumber = (value, fallback = 0) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value, min = 0, max = 1) => {
  return Math.min(max, Math.max(min, value))
}

const roundLevel = (value) => Math.round(value * 10000) / 10000

export const canEditKnowledgeNode = (node = {}) => {
  if (!node) return false
  if (node.is_ghost || node.isGhost) return false
  if (node.locked_at || node.lockedAt) return false
  return !['completed', 'locked'].includes(node.status)
}

const getEvidenceRequired = (node = {}) => {
  const required = node.evidence_required || node.evidenceRequired
  if (!Array.isArray(required) || required.length === 0) {
    return DEFAULT_EVIDENCE_REQUIRED
  }
  return required.filter(Boolean)
}

const getEvidenceCollected = (node = {}) => {
  const collected = node.evidence_collected || node.evidenceCollected || {}
  return collected && typeof collected === 'object' ? collected : {}
}

const getMasteryCap = (node = {}) => {
  return clamp(asNumber(node.mastery_cap ?? node.masteryCap, DEFAULT_MASTERY_CAP))
}

const getNodeId = (node = {}) => node._id || node.id || node.node_id || node.nodeId || null

const getNodeTitle = (node = {}) => {
  return node.title || node.stage_title || node.stageTitle || '当前学习节点'
}

const getNodeKeyConcepts = (node = {}) => {
  const concepts = node.key_concepts || node.keyConcepts || node.tags || []
  return Array.isArray(concepts) ? concepts.filter(Boolean) : []
}

const getOrderIndex = (node = {}) => asNumber(node.order_index ?? node.orderIndex, 0)

const readBoolean = (value, fallback = false) => {
  if (value === true || value === false) return value
  return fallback
}

const getReviewTrigger = (node = {}, fallback = false) => {
  return readBoolean(node.review_trigger ?? node.reviewTrigger, fallback)
}

const normalizeNodeType = (value) => {
  return CANVAS_NODE_TYPES.includes(value) ? value : 'knowledge'
}

const getCanvasPosition = (node = {}, index = 0) => {
  const position = node.canvas_position || node.canvasPosition || node.position
  if (position && typeof position === 'object') {
    const x = asNumber(position.x, null)
    const y = asNumber(position.y, null)
    if (x !== null && y !== null) return { x, y }
  }

  const x = node.position_x ?? node.positionX ?? node.canvas_x ?? node.canvasX
  const y = node.position_y ?? node.positionY ?? node.canvas_y ?? node.canvasY
  if (x !== undefined && y !== undefined) {
    return { x: asNumber(x), y: asNumber(y) }
  }

  return {
    x: index * CANVAS_X_GAP,
    y: asNumber(node.depth, 0) * CANVAS_Y_GAP,
  }
}

const getPrerequisiteIds = (node = {}) => {
  const value = node.prerequisite_node_ids || node.prerequisiteNodeIds || []
  return Array.isArray(value) ? value.filter(Boolean) : []
}

const getObjectField = (value) => {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
}

const unique = (items = []) => {
  return [...new Set(items.filter(Boolean))]
}

const isReadinessOnlyReply = (value = '') => {
  const normalized = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[。.!！,，\s]/g, '')
  return READINESS_ONLY_REPLIES.has(normalized)
}

const toStageUpdates = (updates = {}) => {
  return updates
}

export const reduceCanvasNodeRuntimeState = ({
  allowPositionChanges = false,
  changes = [],
  dragPositions = {},
  nodeMeasurements = {},
} = {}) => {
  let nextDragPositions = dragPositions
  let nextNodeMeasurements = nodeMeasurements

  const ensureDragCopy = () => {
    if (nextDragPositions === dragPositions) {
      nextDragPositions = { ...dragPositions }
    }
  }

  const ensureMeasurementCopy = () => {
    if (nextNodeMeasurements === nodeMeasurements) {
      nextNodeMeasurements = { ...nodeMeasurements }
    }
  }

  for (const change of changes || []) {
    if (change.type === 'dimensions' && change.dimensions?.width && change.dimensions?.height) {
      const measured = {
        width: Math.round(asNumber(change.dimensions.width)),
        height: Math.round(asNumber(change.dimensions.height)),
      }
      const previous = nextNodeMeasurements[change.id]
      if (previous?.width !== measured.width || previous?.height !== measured.height) {
        ensureMeasurementCopy()
        nextNodeMeasurements[change.id] = measured
      }
    }

    if (allowPositionChanges && change.type === 'position' && change.position) {
      ensureDragCopy()
      nextDragPositions[change.id] = {
        x: Math.round(asNumber(change.position.x)),
        y: Math.round(asNumber(change.position.y)),
      }
    }
  }

  return {
    dragPositions: nextDragPositions,
    nodeMeasurements: nextNodeMeasurements,
  }
}

export const evaluateNodeMasteryProgress = ({
  node = {},
  currentLevel = 0,
  aiSuggestedLevel = currentLevel,
  evidenceSignal = {},
} = {}) => {
  const required = getEvidenceRequired(node)
  const current = clamp(asNumber(currentLevel))
  const suggested = clamp(asNumber(aiSuggestedLevel, current))
  const masteryCap = getMasteryCap(node)
  const evidenceCollected = {
    ...getEvidenceCollected(node),
    ...(evidenceSignal && typeof evidenceSignal === 'object' ? evidenceSignal : {}),
  }
  const isNodeComplete = required.every(item => Boolean(evidenceCollected[item]))
  const gatedLevel = isNodeComplete
    ? Math.max(current, suggested >= masteryCap ? masteryCap : Math.min(suggested, masteryCap))
    : Math.min(masteryCap, current + MAX_INCOMPLETE_GROWTH, suggested)

  return {
    evidenceCollected,
    isNodeComplete,
    nextUnderstandingLevel: roundLevel(gatedLevel),
  }
}

export const shouldGenerateReviewForNode = (node = {}) => {
  const hasGeneratedReview = Boolean(node.review_generated_at || node.reviewGeneratedAt)
  return Boolean(node.review_trigger || node.reviewTrigger)
    && node.status === 'completed'
    && !hasGeneratedReview
}

// P1-C：从已完成节点池里找可复习节点——修复「自动进阶后复习按钮 90% 时间是灰的」：
// 门槛不再只看当前指针节点（节点完成后指针已跳到下一个 pending 节点），
// 而是覆盖路线图上所有「已完成 + 配置了复习触发 + 尚未生成过复习」的节点。
export const findReviewableCompletedNode = (nodes = []) => {
  return (Array.isArray(nodes) ? nodes : [])
    .filter(node => node && shouldGenerateReviewForNode(node))
    .sort((a, b) => new Date(b.completed_at || b.completedAt || b.updated_at || 0)
      - new Date(a.completed_at || a.completedAt || a.updated_at || 0))[0] || null
}

export const buildNodeTaskCard = ({
  sessionId,
  roadmap = {},
  node = {},
  existingCard = {},
  topic,
} = {}) => {
  const nodeTitle = getNodeTitle(node)
  const resolvedTopic = topic || existingCard.topic || roadmap.title || nodeTitle
  const keyConcepts = getNodeKeyConcepts(node)
  const evidenceRequired = getEvidenceRequired(node)
  const masteryCap = getMasteryCap(node)

  return {
    session_id: sessionId,
    node_id: getNodeId(node),
    roadmap_id: roadmap._id || roadmap.id || existingCard.roadmap_id || null,
    learning_goal_id: roadmap.learning_goal_id || roadmap.learningGoalId || existingCard.learning_goal_id || null,
    topic: resolvedTopic,
    objective: node.objective || existingCard.objective || '完成当前知识节点的核心理解',
    stage_title: nodeTitle,
    phase: existingCard.phase || 'explore',
    question_focus: node.question_focus || node.questionFocus || node.objective || nodeTitle,
    success_criteria: node.completion_criteria
      || node.completionCriteria
      || existingCard.success_criteria
      || `能够解释${nodeTitle}的核心概念`,
    key_concepts: keyConcepts,
    evidence_required: evidenceRequired,
    evidence_collected: getEvidenceCollected(node),
    mastery_cap: masteryCap,
    review_trigger: Boolean(node.review_trigger || node.reviewTrigger),
    node_type: normalizeNodeType(node.node_type || node.nodeType),
    prerequisite_node_ids: getPrerequisiteIds(node),
    prompt_policy: node.prompt_policy || node.promptPolicy || existingCard.prompt_policy || '',
    review_policy: node.review_policy || node.reviewPolicy || existingCard.review_policy || '',
  }
}

export const normalizeKnowledgeNodes = (stages = []) => {
  const ordered = [...(stages || [])]
    .filter(Boolean)
    .filter(node => node.status !== 'deleted')
    .sort((a, b) => getOrderIndex(a) - getOrderIndex(b))
  const explicitCoreNodes = ordered.filter(node => Boolean(node.is_core || node.isCore))
  const coreNodes = explicitCoreNodes.length > 0 ? explicitCoreNodes : ordered
  const finalCoreId = getNodeId(coreNodes[coreNodes.length - 1] || {})

  return ordered.map((node, index) => {
    const id = getNodeId(node)
    const isGhost = Boolean(node.is_ghost || node.isGhost)
    const keyConcepts = getNodeKeyConcepts(node)
    const isCore = explicitCoreNodes.length > 0 ? Boolean(node.is_core || node.isCore) : true
    const defaultReviewTrigger = Boolean(isCore && id && id === finalCoreId && ordered.length > 1)

    return {
      id,
      raw: node,
      title: getNodeTitle(node),
      description: node.description || node.objective || '',
      objective: node.objective || node.description || '',
      completionCriteria: node.completion_criteria || node.completionCriteria || '',
      status: node.status || (index === 0 ? 'active' : 'pending'),
      keyConcepts,
      evidenceRequired: getEvidenceRequired(node),
      evidenceCollected: getEvidenceCollected(node),
      masteryCap: getMasteryCap(node),
      masteryWeight: asNumber(node.mastery_weight ?? node.masteryWeight, 1),
      reviewTrigger: getReviewTrigger(node, defaultReviewTrigger),
      reviewGeneratedAt: node.review_generated_at || node.reviewGeneratedAt || null,
      parentId: node.parent_id || node.parentId || null,
      prerequisiteNodeIds: getPrerequisiteIds(node),
      orderIndex: getOrderIndex(node),
      depth: asNumber(node.depth, 0),
      isCore,
      nodeType: normalizeNodeType(node.node_type || node.nodeType),
      position: getCanvasPosition(node, index),
      connectionsManual: Boolean(node.connections_manual || node.connectionsManual),
      edgeMetadata: getObjectField(node.edge_metadata || node.edgeMetadata),
      promptPolicy: node.prompt_policy || node.promptPolicy || '',
      reviewPolicy: node.review_policy || node.reviewPolicy || '',
      isGhost,
      canEdit: !isGhost && canEditKnowledgeNode(node),
    }
  })
}

export const buildCanvasEdges = (nodes = []) => {
  const availableIds = new Set((nodes || []).map(node => node.id).filter(Boolean))

  return (nodes || []).flatMap((node, index) => {
    const explicitSources = (node.prerequisiteNodeIds || [])
      .filter(source => availableIds.has(source) && source !== node.id)
    const sources = explicitSources.length > 0 || node.connectionsManual
      ? explicitSources
      : [nodes[index - 1]?.id].filter(Boolean)

    return sources
      .filter(source => availableIds.has(source) && source !== node.id)
      .map(source => ({
        id: `${source}->${node.id}`,
        source,
        target: node.id,
        type: 'smoothstep',
      }))
  })
}

export const createCanvasNodeDraft = ({
  roadmapId,
  learningGoalId,
  sourceNode = null,
  position,
  orderIndex,
  nodeType = 'knowledge',
} = {}) => {
  const sourcePosition = sourceNode?.position || { x: 0, y: 0 }
  const canvasPosition = position || {
    x: sourcePosition.x + CANVAS_X_GAP,
    y: sourcePosition.y + 40,
  }
  const nextOrder = orderIndex ?? asNumber(sourceNode?.orderIndex, -1) + 1

  return {
    roadmap_id: roadmapId || null,
    learning_goal_id: learningGoalId || null,
    title: '新的知识节点',
    description: '补充这个节点要解决的问题、概念边界和学习目标。',
    objective: '明确这个节点的学习目标',
    completion_criteria: '能够用自己的话解释这个节点的核心概念',
    order_index: nextOrder,
    status: 'pending',
    tags: [],
    key_concepts: [],
    prerequisite_node_ids: sourceNode?.id ? [sourceNode.id] : [],
    evidence_required: ['explain', 'example'],
    evidence_collected: {},
    mastery_cap: 0.6,
    mastery_weight: 1,
    review_trigger: false,
    is_core: false,
    parent_id: sourceNode?.parentId || null,
    depth: asNumber(sourceNode?.depth, 0) + (sourceNode ? 1 : 0),
    node_type: normalizeNodeType(nodeType),
    canvas_position: canvasPosition,
  }
}

export const createSplitCanvasNodeDraft = ({ node } = {}) => {
  const concepts = node?.keyConcepts?.length ? node.keyConcepts : [node?.title || '新概念']
  const pivot = Math.max(1, Math.ceil(concepts.length / 2))
  const sourceConcepts = concepts.slice(0, pivot)
  const newConcepts = concepts.slice(pivot)
  const childConcepts = newConcepts.length > 0 ? newConcepts : [`${node?.title || '节点'}延展`]
  const childTitle = childConcepts.join('、')
  const sourceTitle = sourceConcepts.join('、') || node?.title || '拆分后的节点'

  return {
    sourceUpdates: toStageUpdates({
      title: sourceTitle,
      key_concepts: sourceConcepts,
      tags: sourceConcepts,
      review_trigger: false,
    }),
    newNode: {
      title: childTitle,
      description: `从「${node?.title || '原节点'}」拆分出的后续学习节点。`,
      objective: `继续掌握${childTitle}`,
      completion_criteria: `能够解释${childTitle}的核心意义`,
      order_index: asNumber(node?.orderIndex, 0) + 0.5,
      status: 'pending',
      tags: childConcepts,
      key_concepts: childConcepts,
      prerequisite_node_ids: node?.id ? [node.id] : [],
      evidence_required: node?.evidenceRequired?.length ? node.evidenceRequired : ['explain', 'example'],
      evidence_collected: {},
      mastery_cap: node?.masteryCap ?? 0.7,
      mastery_weight: node?.masteryWeight ?? 1,
      review_trigger: Boolean(node?.reviewTrigger),
      is_core: Boolean(node?.isCore),
      parent_id: node?.parentId || null,
      depth: asNumber(node?.depth, 0) + 1,
      node_type: normalizeNodeType(node?.nodeType),
      canvas_position: {
        x: asNumber(node?.position?.x, 0) + CANVAS_X_GAP,
        y: asNumber(node?.position?.y, 0) + 40,
      },
    },
  }
}

export const buildMergeCanvasNodeOperations = (nodes = [], primaryId, secondaryId) => {
  const primary = (nodes || []).find(node => node.id === primaryId)
  const secondary = (nodes || []).find(node => node.id === secondaryId)
  if (!primary || !secondary) return []

  const mergedConcepts = unique([...(primary.keyConcepts || []), ...(secondary.keyConcepts || [])])
  const mergedPrerequisites = unique([
    ...(primary.prerequisiteNodeIds || []),
    ...(secondary.prerequisiteNodeIds || []),
  ]).filter(id => id !== primary.id && id !== secondary.id)
  const primaryUpdates = {
    title: `${primary.title} / ${secondary.title}`,
    description: [primary.description, secondary.description].filter(Boolean).join('\n'),
    objective: [primary.objective, secondary.objective].filter(Boolean).join('\n'),
    completion_criteria: primary.completionCriteria || secondary.completionCriteria,
    key_concepts: mergedConcepts,
    tags: mergedConcepts,
    prerequisite_node_ids: mergedPrerequisites,
    review_trigger: Boolean(primary.reviewTrigger || secondary.reviewTrigger),
    node_type: normalizeNodeType(primary.nodeType === 'knowledge' ? secondary.nodeType : primary.nodeType),
  }

  const operations = [
    { id: primary.id, updates: primaryUpdates },
    { id: secondary.id, updates: { status: 'deleted' } },
  ]

  for (const node of nodes) {
    if (node.id === primary.id || node.id === secondary.id) continue
    if (!(node.prerequisiteNodeIds || []).includes(secondary.id)) continue
    operations.push({
      id: node.id,
      updates: {
        prerequisite_node_ids: unique(
          node.prerequisiteNodeIds.map(id => id === secondary.id ? primary.id : id),
        ),
        connections_manual: true,
      },
    })
  }

  return operations
}

export const buildDeleteCanvasNodeOperations = (nodes = [], nodeId) => {
  const target = (nodes || []).find(node => node.id === nodeId)
  if (!target) return []

  const operations = [{ id: target.id, updates: { status: 'deleted' } }]
  for (const node of nodes) {
    if (!(node.prerequisiteNodeIds || []).includes(target.id)) continue
    operations.push({
      id: node.id,
      updates: {
        prerequisite_node_ids: node.prerequisiteNodeIds.filter(id => id !== target.id),
        connections_manual: true,
      },
    })
  }
  return operations
}

export const buildConnectionUpdate = (nodes = [], sourceId, targetId) => {
  if (!sourceId || !targetId || sourceId === targetId) return null
  const target = (nodes || []).find(node => node.id === targetId)
  if (!target) return null
  return {
    id: target.id,
    updates: {
      prerequisite_node_ids: unique([...(target.prerequisiteNodeIds || []), sourceId]),
      connections_manual: true,
    },
  }
}

export const buildRemoveConnectionUpdate = (nodes = [], sourceId, targetId) => {
  const target = (nodes || []).find(node => node.id === targetId)
  if (!target) return null
  return {
    id: target.id,
    updates: {
      prerequisite_node_ids: (target.prerequisiteNodeIds || []).filter(id => id !== sourceId),
      connections_manual: true,
    },
  }
}

export const inferEvidenceSignal = ({
  phase,
  aiEvidence = null,
  shouldTransition = false,
  userMessage = '',
} = {}) => {
  if (isReadinessOnlyReply(userMessage)) {
    return {}
  }

  if (aiEvidence && typeof aiEvidence === 'object') {
    return Object.fromEntries(
      Object.entries(aiEvidence)
        .filter(([key, value]) => EVIDENCE_TYPES.has(key) && Boolean(value)),
    )
  }

  if (shouldTransition && EVIDENCE_TYPES.has(phase)) {
    return { [phase]: true }
  }

  return {}
}

const getConceptName = (concept, index) => {
  if (typeof concept === 'string') return concept.trim() || `知识节点 ${index + 1}`
  return concept?.name || concept?.title || `知识节点 ${index + 1}`
}

const getConceptSourceId = (concept, index) => {
  if (!concept || typeof concept === 'string') return `concept_${index + 1}`
  return concept.id || concept.node_id || concept.nodeId || `concept_${index + 1}`
}

const getConceptDescription = (concept, name) => {
  if (typeof concept === 'string') return `理解${name}的核心含义和使用场景`
  return concept?.definition || concept?.description || concept?.importance || `理解${name}的核心含义和使用场景`
}

const getConceptObjective = (concept, name) => {
  if (typeof concept === 'string') return `掌握${name}，并能用自己的话解释它在当前主题中的作用`
  return concept?.objective || `掌握${name}，并能用自己的话解释它在当前主题中的作用`
}

const getConceptKeyConcepts = (concept, name) => {
  if (!concept || typeof concept === 'string') return [name]
  const keyConcepts = concept.key_concepts || concept.keyConcepts || concept.tags
  if (Array.isArray(keyConcepts) && keyConcepts.length > 0) {
    return keyConcepts.filter(Boolean)
  }
  return [concept.name || concept.title || name].filter(Boolean)
}

const getConceptPrerequisites = (concept = {}) => {
  if (!concept || typeof concept === 'string') return []
  const ids = concept.prerequisite_node_ids
    || concept.prerequisiteNodeIds
    || concept.prerequisites
    || concept.depends_on
    || concept.dependsOn
    || []
  return Array.isArray(ids) ? ids.filter(Boolean) : []
}

const getConceptDepth = (concept, index) => {
  if (!concept || typeof concept === 'string') return 0
  if (concept.depth !== undefined) return asNumber(concept.depth, 0)
  if (concept.lane !== undefined) return asNumber(concept.lane, 0)
  return concept.is_core === false || concept.isCore === false ? (index % 2 === 0 ? 1 : -1) : 0
}

const getConceptPosition = (concept, index, depth) => {
  const position = concept?.canvas_position || concept?.canvasPosition || concept?.position
  if (position && typeof position === 'object') {
    return {
      x: asNumber(position.x, index * CANVAS_X_GAP),
      y: asNumber(position.y, depth * CANVAS_Y_GAP),
    }
  }
  return {
    x: index * CANVAS_X_GAP,
    y: depth * CANVAS_Y_GAP,
  }
}

const getSeedEvidenceRequired = (index, total) => {
  if (index <= 1) return ['explain', 'example']
  if (index < total - 1) return ['explain', 'example', 'compare']
  return ['explain', 'example', 'transfer']
}

export const buildSeedKnowledgeNodes = ({
  concepts = [],
  durationDays = 7,
} = {}) => {
  const sourceConcepts = Array.isArray(concepts) && concepts.length > 0
    ? concepts
    : ['基础概念', '核心理解', '应用迁移']
  const total = sourceConcepts.length
  const estimatedDays = Math.max(1, Math.ceil(asNumber(durationDays, total) / total))

  return sourceConcepts.map((concept, index) => {
    const name = getConceptName(concept, index)
    const sourceId = getConceptSourceId(concept, index)
    const keyConcepts = getConceptKeyConcepts(concept, name)
    const depth = getConceptDepth(concept, index)
    const explicitReviewTrigger = concept && typeof concept === 'object'
      ? concept.review_trigger ?? concept.reviewTrigger
      : undefined
    const masteryCap = roundLevel(Math.min(0.95, Math.max(0.25, ((index + 1) / total) * 0.85)))
    const evidenceRequired = Array.isArray(concept?.evidence_required || concept?.evidenceRequired)
      ? (concept.evidence_required || concept.evidenceRequired).filter(Boolean)
      : getSeedEvidenceRequired(index, total)
    const isCore = concept && typeof concept === 'object'
      ? readBoolean(concept.is_core ?? concept.isCore, true)
      : true

    return {
      source_id: sourceId,
      title: name,
      description: getConceptDescription(concept, name),
      objective: getConceptObjective(concept, name),
      completion_criteria: `完成${evidenceRequired.map(item => EVIDENCE_LABELS[item] || item).join('、')}后，能说明${name}的核心意义`,
      order_index: index,
      status: index === 0 ? 'active' : 'pending',
      estimated_days: estimatedDays,
      tags: keyConcepts,
      key_concepts: keyConcepts,
      prerequisite_node_ids: getConceptPrerequisites(concept),
      evidence_required: evidenceRequired,
      evidence_collected: {},
      mastery_cap: concept?.mastery_cap ?? concept?.masteryCap ?? masteryCap,
      mastery_weight: roundLevel(1 / total),
      review_trigger: explicitReviewTrigger === undefined ? index === total - 1 : Boolean(explicitReviewTrigger),
      is_core: isCore,
      parent_id: concept?.parent_id || concept?.parentId || null,
      depth,
      node_type: normalizeNodeType(concept?.node_type || concept?.nodeType),
      canvas_position: getConceptPosition(concept, index, depth),
    }
  })
}
