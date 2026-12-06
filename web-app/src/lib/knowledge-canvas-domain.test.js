// Adapted from Curator: frontend/src/lib/knowledge-canvas-domain.test.js
import test from 'node:test'
import assert from 'node:assert/strict'

import {
  buildCanvasEdges,
  buildConnectionUpdate,
  buildDeleteCanvasNodeOperations,
  buildMergeCanvasNodeOperations,
  buildRemoveConnectionUpdate,
  buildNodeTaskCard,
  buildSeedKnowledgeNodes,
  canEditKnowledgeNode,
  createCanvasNodeDraft,
  createSplitCanvasNodeDraft,
  evaluateNodeMasteryProgress,
  inferEvidenceSignal,
  normalizeKnowledgeNodes,
  reduceCanvasNodeRuntimeState,
  shouldGenerateReviewForNode,
  findReviewableCompletedNode,
} from './knowledge-canvas-domain.js'

test('completed knowledge nodes are locked against edits', () => {
  assert.equal(canEditKnowledgeNode({ status: 'completed' }), false)
  assert.equal(canEditKnowledgeNode({ status: 'locked' }), false)
  assert.equal(canEditKnowledgeNode({ locked_at: '2026-06-15T00:00:00.000Z' }), false)
  assert.equal(canEditKnowledgeNode({ status: 'pending' }), true)
  assert.equal(canEditKnowledgeNode({ status: 'active' }), true)
})

test('mastery cannot jump to node cap before evidence requirements are met', () => {
  const result = evaluateNodeMasteryProgress({
    node: {
      evidence_required: ['explain', 'example'],
      mastery_cap: 0.45,
    },
    currentLevel: 0.2,
    aiSuggestedLevel: 0.9,
    evidenceSignal: { explain: true },
  })

  assert.equal(result.isNodeComplete, false)
  assert.equal(result.nextUnderstandingLevel <= 0.3, true)
})

test('mastery may rise to node cap after all evidence is collected', () => {
  const result = evaluateNodeMasteryProgress({
    node: {
      evidence_required: ['explain', 'example'],
      mastery_cap: 0.45,
      evidence_collected: { explain: true },
    },
    currentLevel: 0.25,
    aiSuggestedLevel: 0.9,
    evidenceSignal: { example: true },
  })

  assert.equal(result.isNodeComplete, true)
  assert.equal(result.nextUnderstandingLevel, 0.45)
})

test('review generation requires a completed node with review trigger enabled', () => {
  assert.equal(shouldGenerateReviewForNode({ review_trigger: true, status: 'active' }), false)
  assert.equal(shouldGenerateReviewForNode({ review_trigger: false, status: 'completed' }), false)
  assert.equal(shouldGenerateReviewForNode({ review_trigger: true, status: 'completed' }), true)
  assert.equal(
    shouldGenerateReviewForNode({
      review_trigger: true,
      status: 'completed',
      review_generated_at: '2026-06-15T00:00:00.000Z',
    }),
    false,
  )
})

test('buildNodeTaskCard scopes chat to the selected knowledge node', () => {
  const card = buildNodeTaskCard({
    sessionId: 'session-1',
    roadmap: { _id: 'roadmap-1', learning_goal_id: 'goal-1', title: '量子力学' },
    node: {
      _id: 'node-1',
      title: '态与叠加',
      objective: '解释态叠加',
      completion_criteria: '能用例子解释叠加',
      key_concepts: ['态', '叠加'],
      evidence_required: ['explain', 'example'],
      mastery_cap: 0.45,
      node_type: 'checkpoint',
      prerequisite_node_ids: ['intro'],
      prompt_policy: '先讲清态矢量，再检查叠加理解',
      review_policy: '完成主干后生成比较型复习',
    },
  })

  assert.equal(card.node_id, 'node-1')
  assert.equal(card.roadmap_id, 'roadmap-1')
  assert.equal(card.learning_goal_id, 'goal-1')
  assert.equal(card.stage_title, '态与叠加')
  assert.equal(card.objective, '解释态叠加')
  assert.equal(card.success_criteria, '能用例子解释叠加')
  assert.deepEqual(card.key_concepts, ['态', '叠加'])
  assert.deepEqual(card.evidence_required, ['explain', 'example'])
  assert.equal(card.mastery_cap, 0.45)
  assert.equal(card.node_type, 'checkpoint')
  assert.deepEqual(card.prerequisite_node_ids, ['intro'])
  assert.equal(card.prompt_policy, '先讲清态矢量，再检查叠加理解')
  assert.equal(card.review_policy, '完成主干后生成比较型复习')
})

test('normalizeKnowledgeNodes marks ghost nodes as non-persistent previews', () => {
  const nodes = normalizeKnowledgeNodes([
    {
      _id: 'ghost-1',
      title: 'AI 建议节点',
      is_ghost: true,
      order_index: 1,
      status: 'pending',
    },
  ])

  assert.equal(nodes[0].isGhost, true)
  assert.equal(nodes[0].canEdit, false)
})

test('normalizeKnowledgeNodes maps legacy stages into canvas nodes', () => {
  const nodes = normalizeKnowledgeNodes([
    {
      _id: 'stage-1',
      title: '基础概念',
      status: 'active',
      tags: ['态', '叠加'],
      completion_criteria: '解释叠加',
      order_index: 0,
    },
  ])

  assert.equal(nodes[0].id, 'stage-1')
  assert.equal(nodes[0].status, 'active')
  assert.deepEqual(nodes[0].keyConcepts, ['态', '叠加'])
  assert.deepEqual(nodes[0].evidenceRequired, ['explain', 'example'])
  assert.equal(nodes[0].reviewTrigger, false)
})

test('normalizeKnowledgeNodes lays out legacy nodes from left to right by default', () => {
  const nodes = normalizeKnowledgeNodes([
    { _id: 'a', title: 'A', order_index: 0 },
    { _id: 'b', title: 'B', order_index: 1 },
    { _id: 'c', title: 'C', order_index: 2, depth: 1 },
  ])

  assert.deepEqual(nodes.map(node => node.position), [
    { x: 0, y: 0 },
    { x: 320, y: 0 },
    { x: 640, y: 168 },
  ])
})

test('normalizeKnowledgeNodes filters deleted stages and maps canvas metadata', () => {
  const nodes = normalizeKnowledgeNodes([
    { _id: 'deleted', title: '已删除', status: 'deleted', order_index: 0 },
    {
      _id: 'active',
      title: '画布节点',
      status: 'pending',
      order_index: 1,
      node_type: 'checkpoint',
      canvas_position: { x: 320, y: 160 },
    },
  ])

  assert.equal(nodes.length, 1)
  assert.equal(nodes[0].id, 'active')
  assert.equal(nodes[0].nodeType, 'checkpoint')
  assert.deepEqual(nodes[0].position, { x: 320, y: 160 })
})

test('normalizeKnowledgeNodes maps semantic roadmap metadata for editor panels', () => {
  const nodes = normalizeKnowledgeNodes([
    {
      _id: 'node-1',
      title: '语义节点',
      order_index: 0,
      edge_metadata: {
        root: { type: 'optional', label: '可选阅读' },
      },
      prompt_policy: '只围绕当前节点讲解',
      review_policy: '完成本章主干后复习',
    },
  ])

  assert.deepEqual(nodes[0].edgeMetadata, {
    root: { type: 'optional', label: '可选阅读' },
  })
  assert.equal(nodes[0].promptPolicy, '只围绕当前节点讲解')
  assert.equal(nodes[0].reviewPolicy, '完成本章主干后复习')
})

test('normalizeKnowledgeNodes defaults core branch endings to review triggers', () => {
  const nodes = normalizeKnowledgeNodes([
    { _id: 'a', title: '主干一', is_core: true, order_index: 0 },
    { _id: 'b', title: '主干二', is_core: true, order_index: 1 },
  ])

  assert.equal(nodes[0].reviewTrigger, false)
  assert.equal(nodes[1].reviewTrigger, true)
})

test('reduceCanvasNodeRuntimeState keeps measured dimensions even outside edit mode', () => {
  const state = reduceCanvasNodeRuntimeState({
    allowPositionChanges: false,
    changes: [
      { id: 'a', type: 'dimensions', dimensions: { width: 270.2, height: 188.7 } },
      { id: 'a', type: 'position', position: { x: 40, y: 20 } },
    ],
    dragPositions: {},
    nodeMeasurements: {},
  })

  assert.deepEqual(state.nodeMeasurements.a, { width: 270, height: 189 })
  assert.deepEqual(state.dragPositions, {})
})

test('reduceCanvasNodeRuntimeState only applies position changes in edit mode', () => {
  const state = reduceCanvasNodeRuntimeState({
    allowPositionChanges: true,
    changes: [
      { id: 'a', type: 'position', position: { x: 42.4, y: 21.6 } },
    ],
    dragPositions: {},
    nodeMeasurements: {},
  })

  assert.deepEqual(state.dragPositions.a, { x: 42, y: 22 })
})

test('normalizeKnowledgeNodes treats the last legacy stage as the default review trigger', () => {
  const nodes = normalizeKnowledgeNodes([
    { _id: 'a', title: '基础', order_index: 0 },
    { _id: 'b', title: '应用', order_index: 1 },
  ])

  assert.equal(nodes[0].reviewTrigger, false)
  assert.equal(nodes[1].reviewTrigger, true)
})

test('inferEvidenceSignal accepts explicit AI evidence and falls back to current phase', () => {
  assert.deepEqual(inferEvidenceSignal({
    phase: 'example',
    aiEvidence: { example: true },
  }), { example: true })

  assert.deepEqual(inferEvidenceSignal({
    phase: 'compare',
    shouldTransition: true,
  }), { compare: true })
})

test('inferEvidenceSignal ignores readiness-only learner replies', () => {
  assert.deepEqual(inferEvidenceSignal({
    phase: 'example',
    aiEvidence: { explain: true, example: true },
    userMessage: '我准备好了',
  }), {})

  assert.deepEqual(inferEvidenceSignal({
    phase: 'explain',
    shouldTransition: true,
    userMessage: '继续',
  }), {})
})

test('buildSeedKnowledgeNodes creates core modules and marks the final core node for review', () => {
  const nodes = buildSeedKnowledgeNodes({
    concepts: [
      { name: '态' },
      { name: '叠加' },
      { name: '测量' },
      { name: '算符' },
      { name: '薛定谔方程' },
    ],
    durationDays: 14,
  })

  assert.equal(nodes.length >= 5, true)
  assert.equal(nodes[0].status, 'active')
  assert.equal(nodes.at(-1).review_trigger, true)
  assert.deepEqual(nodes[0].evidence_required, ['explain', 'example'])
  assert.equal(nodes[0].is_core, true)
  assert.equal(nodes[0].node_type, 'knowledge')
  assert.deepEqual(nodes[0].canvas_position, { x: 0, y: 0 })
  assert.deepEqual(nodes[1].canvas_position, { x: 320, y: 0 })
})

test('buildSeedKnowledgeNodes preserves AI canvas node metadata for branches', () => {
  const nodes = buildSeedKnowledgeNodes({
    concepts: [
      { id: 'core-1', title: '基础', is_core: true },
      {
        id: 'branch-1',
        title: '数学补线',
        node_type: 'branch',
        is_core: false,
        depth: 1,
        prerequisite_node_ids: ['core-1'],
        review_trigger: true,
      },
    ],
  })

  assert.equal(nodes[1].source_id, 'branch-1')
  assert.equal(nodes[1].node_type, 'branch')
  assert.equal(nodes[1].is_core, false)
  assert.deepEqual(nodes[1].prerequisite_node_ids, ['core-1'])
  assert.equal(nodes[1].review_trigger, true)
  assert.deepEqual(nodes[1].canvas_position, { x: 320, y: 168 })
})

test('buildCanvasEdges derives explicit prerequisites and legacy fallback edges', () => {
  const explicitNodes = normalizeKnowledgeNodes([
    { _id: 'a', title: 'A', order_index: 0 },
    { _id: 'b', title: 'B', order_index: 1, prerequisite_node_ids: ['a'] },
    { _id: 'c', title: 'C', order_index: 2, prerequisite_node_ids: ['b'] },
  ])

  assert.deepEqual(
    buildCanvasEdges(explicitNodes).map(edge => [edge.source, edge.target]),
    [['a', 'b'], ['b', 'c']],
  )

  const legacyNodes = normalizeKnowledgeNodes([
    { _id: 'a', title: 'A', order_index: 0 },
    { _id: 'b', title: 'B', order_index: 1 },
  ])

  assert.deepEqual(
    buildCanvasEdges(legacyNodes).map(edge => [edge.source, edge.target]),
    [['a', 'b']],
  )
})

test('manual connection edits prevent deleted legacy fallback edges from reappearing', () => {
  const nodes = normalizeKnowledgeNodes([
    { _id: 'a', title: 'A', order_index: 0 },
    { _id: 'b', title: 'B', order_index: 1, connections_manual: true },
    { _id: 'c', title: 'C', order_index: 2 },
  ])

  assert.deepEqual(
    buildCanvasEdges(nodes).map(edge => [edge.source, edge.target]),
    [['b', 'c']],
  )

  assert.deepEqual(
    buildConnectionUpdate(nodes, 'a', 'b'),
    { id: 'b', updates: { prerequisite_node_ids: ['a'], connections_manual: true } },
  )
  assert.deepEqual(
    buildRemoveConnectionUpdate([
      { ...nodes[1], prerequisiteNodeIds: ['a'] },
    ], 'a', 'b'),
    { id: 'b', updates: { prerequisite_node_ids: [], connections_manual: true } },
  )
})

test('createCanvasNodeDraft adds editable learning nodes near the selected node', () => {
  const draft = createCanvasNodeDraft({
    roadmapId: 'roadmap-1',
    learningGoalId: 'goal-1',
    sourceNode: {
      id: 'node-1',
      orderIndex: 2,
      depth: 1,
      position: { x: 400, y: 200 },
    },
  })

  assert.equal(draft.roadmap_id, 'roadmap-1')
  assert.equal(draft.learning_goal_id, 'goal-1')
  assert.deepEqual(draft.prerequisite_node_ids, ['node-1'])
  assert.deepEqual(draft.canvas_position, { x: 720, y: 240 })
  assert.equal(draft.node_type, 'knowledge')
})

test('createSplitCanvasNodeDraft splits concepts and moves review trigger to the new node', () => {
  const split = createSplitCanvasNodeDraft({
    node: {
      id: 'node-1',
      title: '叠加与测量',
      objective: '理解叠加和测量',
      keyConcepts: ['叠加', '测量', '坍缩'],
      prerequisiteNodeIds: ['root'],
      orderIndex: 1,
      depth: 0,
      position: { x: 200, y: 100 },
      nodeType: 'knowledge',
      reviewTrigger: true,
    },
  })

  assert.deepEqual(split.sourceUpdates.key_concepts, ['叠加', '测量'])
  assert.equal(split.sourceUpdates.review_trigger, false)
  assert.deepEqual(split.newNode.prerequisite_node_ids, ['node-1'])
  assert.deepEqual(split.newNode.key_concepts, ['坍缩'])
  assert.equal(split.newNode.review_trigger, true)
})

test('merge operations combine editable nodes and retarget successors', () => {
  const nodes = normalizeKnowledgeNodes([
    { _id: 'a', title: 'A', tags: ['态'], order_index: 0 },
    { _id: 'b', title: 'B', tags: ['叠加'], order_index: 1, prerequisite_node_ids: ['a'], review_trigger: true },
    { _id: 'c', title: 'C', order_index: 2, prerequisite_node_ids: ['b'] },
  ])

  const operations = buildMergeCanvasNodeOperations(nodes, 'a', 'b')
  const primary = operations.find(operation => operation.id === 'a')
  const secondary = operations.find(operation => operation.id === 'b')
  const successor = operations.find(operation => operation.id === 'c')

  assert.deepEqual(primary.updates.key_concepts, ['态', '叠加'])
  assert.equal(primary.updates.review_trigger, true)
  assert.equal(secondary.updates.status, 'deleted')
  assert.deepEqual(successor.updates, { prerequisite_node_ids: ['a'], connections_manual: true })
})

test('delete operations soft delete a node and remove incoming references', () => {
  const nodes = normalizeKnowledgeNodes([
    { _id: 'a', title: 'A', order_index: 0 },
    { _id: 'b', title: 'B', order_index: 1, prerequisite_node_ids: ['a'] },
  ])

  const operations = buildDeleteCanvasNodeOperations(nodes, 'a')

  assert.deepEqual(operations, [
    { id: 'a', updates: { status: 'deleted' } },
    { id: 'b', updates: { prerequisite_node_ids: [], connections_manual: true } },
  ])
})

test('P1-C: findReviewableCompletedNode picks the latest reviewable node from the completed pool', () => {
  const nodes = [
    { _id: 'a', title: 'A', review_trigger: true, status: 'completed', review_generated_at: '2026-09-01T00:00:00Z' },
    { _id: 'b', title: 'B', review_trigger: true, status: 'completed', completed_at: '2026-09-20T00:00:00Z' },
    { _id: 'c', title: 'C', review_trigger: false, status: 'completed', completed_at: '2026-09-25T00:00:00Z' },
    { _id: 'd', title: 'D', review_trigger: true, status: 'active', completed_at: '2026-09-26T00:00:00Z' },
    { _id: 'e', title: 'E', review_trigger: true, status: 'completed', completed_at: '2026-09-10T00:00:00Z' },
  ]

  // a 已生成过复习、c 没开复习触发、d 未完成 —— 只有 b/e 合格，取最新完成的 b
  const node = findReviewableCompletedNode(nodes)
  assert.equal(node._id, 'b')

  // 全部不合格时返回 null（而不是 undefined），供门槛回退当前节点
  assert.equal(findReviewableCompletedNode([
    { _id: 'x', review_trigger: true, status: 'active' },
  ]), null)
  assert.equal(findReviewableCompletedNode(null), null)
})
