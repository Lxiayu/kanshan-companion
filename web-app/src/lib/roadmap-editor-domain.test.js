// Adapted from Curator: frontend/src/lib/roadmap-editor-domain.test.js
import test from 'node:test'
import assert from 'node:assert/strict'

import {
  buildRoadmapEdgeMetadataUpdate,
  buildRoadmapQuickPanelBadges,
  buildRoadmapTopControlLayout,
  toggleRoadmapQuickPanel,
  buildRoadmapPathContext,
  buildSemanticRoadmapEdges,
  buildTemplateCanvasNodeDraft,
  createRoadmapEditorHistory,
  getRoadmapNodeTemplates,
  layoutRoadmapNodes,
  materializeRoadmapGhostStage,
  normalizeRoadmapEditProposal,
  pushRoadmapEditorHistory,
  redoRoadmapEditorHistory,
  searchRoadmapNodes,
  undoRoadmapEditorHistory,
  validateRoadmapGraph,
} from './roadmap-editor-domain.js'

test('toggleRoadmapQuickPanel opens one compact tool panel at a time', () => {
  assert.equal(toggleRoadmapQuickPanel('', 'diagnostics'), 'diagnostics')
  assert.equal(toggleRoadmapQuickPanel('diagnostics', 'diagnostics'), '')
  assert.equal(toggleRoadmapQuickPanel('diagnostics', 'ai'), 'ai')
  assert.equal(toggleRoadmapQuickPanel('ai', 'unknown'), '')
})

test('buildRoadmapQuickPanelBadges summarizes compact panel indicators', () => {
  const badges = buildRoadmapQuickPanelBadges({
    diagnostics: [
      { severity: 'error' },
      { severity: 'warning' },
      { severity: 'info' },
    ],
    proposal: {
      nodes: [{}, {}],
    },
  })

  assert.deepEqual(badges, {
    diagnostics: 2,
    ai: 2,
  })
})

test('buildRoadmapTopControlLayout separates learning and edit controls', () => {
  assert.deepEqual(buildRoadmapTopControlLayout({ isEditMode: false }), {
    showTopicSwitcher: true,
    showProgress: true,
    showEditorTools: false,
  })

  assert.deepEqual(buildRoadmapTopControlLayout({ isEditMode: true }), {
    showTopicSwitcher: false,
    showProgress: false,
    showEditorTools: true,
  })
})

test('template drafts apply learning-specific defaults near the source node', () => {
  const [reviewTemplate] = getRoadmapNodeTemplates('复习')

  assert.equal(reviewTemplate.type, 'review')

  const draft = buildTemplateCanvasNodeDraft({
    templateType: 'review',
    roadmapId: 'roadmap-1',
    learningGoalId: 'goal-1',
    sourceNode: {
      id: 'node-1',
      orderIndex: 3,
      depth: 1,
      position: { x: 480, y: 180 },
    },
  })

  assert.equal(draft.roadmap_id, 'roadmap-1')
  assert.equal(draft.learning_goal_id, 'goal-1')
  assert.equal(draft.node_type, 'review')
  assert.equal(draft.review_trigger, true)
  assert.deepEqual(draft.prerequisite_node_ids, ['node-1'])
  assert.deepEqual(draft.canvas_position, { x: 800, y: 220 })
  assert.match(draft.title, /复习/)
})

test('searchRoadmapNodes ranks exact title and concept matches before loose text matches', () => {
  const nodes = [
    {
      id: 'a',
      title: '量子态',
      objective: '理解态矢量',
      keyConcepts: ['态矢量', '希尔伯特空间'],
      status: 'completed',
      nodeType: 'knowledge',
    },
    {
      id: 'b',
      title: '测量问题',
      objective: '说明量子态如何被观测',
      keyConcepts: ['坍缩'],
      status: 'pending',
      nodeType: 'checkpoint',
    },
  ]

  const results = searchRoadmapNodes(nodes, '量子态')

  assert.deepEqual(results.map(result => result.node.id), ['a', 'b'])
  assert.equal(results[0].matches.includes('标题'), true)
  assert.equal(results[0].score > results[1].score, true)
})

test('layoutRoadmapNodes arranges prerequisites left-to-right and fans branches vertically', () => {
  const nodes = [
    { id: 'root', title: '根节点', prerequisiteNodeIds: [], orderIndex: 0 },
    { id: 'branch-a', title: '分支 A', prerequisiteNodeIds: ['root'], orderIndex: 1 },
    { id: 'branch-b', title: '分支 B', prerequisiteNodeIds: ['root'], orderIndex: 2 },
    { id: 'join', title: '汇合', prerequisiteNodeIds: ['branch-a', 'branch-b'], orderIndex: 3 },
  ]

  const positions = layoutRoadmapNodes(nodes)

  assert.deepEqual(positions.root, { x: 0, y: 0 })
  assert.equal(positions['branch-a'].x, 360)
  assert.equal(positions['branch-b'].x, 360)
  assert.equal(positions['branch-a'].y, -100)
  assert.equal(positions['branch-b'].y, 100)
  assert.deepEqual(positions.join, { x: 720, y: 0 })
})

test('roadmap editor history supports bounded undo and redo snapshots', () => {
  const initial = [{ _id: 'a', title: 'A' }]
  const updated = [{ _id: 'a', title: 'A1' }]
  const added = [{ _id: 'a', title: 'A1' }, { _id: 'b', title: 'B' }]

  let history = createRoadmapEditorHistory(initial, { limit: 2 })
  history = pushRoadmapEditorHistory(history, updated, 'rename')
  history = pushRoadmapEditorHistory(history, added, 'add')

  const undoAdd = undoRoadmapEditorHistory(history)
  assert.deepEqual(undoAdd.present, updated)
  assert.equal(undoAdd.future[0].label, 'add')

  const undoRename = undoRoadmapEditorHistory(undoAdd)
  assert.deepEqual(undoRename.present, initial)
  assert.equal(undoRename.past.length, 0)

  const redoRename = redoRoadmapEditorHistory(undoRename)
  assert.deepEqual(redoRename.present, updated)
  assert.equal(redoRename.past.at(-1).label, 'rename')
})

test('semantic roadmap edges use per-source metadata stored on the target node', () => {
  const nodes = [
    { id: 'root', title: '基础', prerequisiteNodeIds: [] },
    {
      id: 'branch',
      title: '数学补线',
      prerequisiteNodeIds: ['root'],
      edgeMetadata: {
        root: { type: 'remedial', label: '薄弱时补学' },
      },
    },
  ]
  const edges = [{ id: 'root->branch', source: 'root', target: 'branch' }]

  const semanticEdges = buildSemanticRoadmapEdges(edges, nodes)

  assert.equal(semanticEdges[0].semanticType, 'remedial')
  assert.equal(semanticEdges[0].semanticLabel, '薄弱时补学')
  assert.deepEqual(semanticEdges[0].data, {
    semanticType: 'remedial',
    semanticLabel: '薄弱时补学',
  })
})

test('edge metadata updates preserve other source metadata on the target node', () => {
  const nodes = [
    { id: 'a', title: 'A' },
    {
      id: 'b',
      title: 'B',
      edgeMetadata: {
        a: { type: 'prerequisite', label: '主线' },
        x: { type: 'optional', label: '额外' },
      },
    },
  ]

  const operation = buildRoadmapEdgeMetadataUpdate(nodes, {
    source: 'a',
    target: 'b',
    type: 'review',
    label: '复习回路',
  })

  assert.deepEqual(operation, {
    id: 'b',
    updates: {
      edge_metadata: {
        a: { type: 'review', label: '复习回路' },
        x: { type: 'optional', label: '额外' },
      },
      connections_manual: true,
    },
  })
})

test('path context highlights prerequisites and downstream nodes around the current node', () => {
  const nodes = [
    { id: 'root', title: '基础', prerequisiteNodeIds: [] },
    { id: 'middle', title: '中段', prerequisiteNodeIds: ['root'] },
    { id: 'branch', title: '分支', prerequisiteNodeIds: ['middle'] },
    { id: 'other', title: '旁路', prerequisiteNodeIds: [] },
  ]

  const context = buildRoadmapPathContext(nodes, 'middle')

  assert.deepEqual([...context.prerequisiteNodeIds], ['root'])
  assert.deepEqual([...context.downstreamNodeIds], ['branch'])
  assert.equal(context.pathNodeIds.has('middle'), true)
  assert.equal(context.pathNodeIds.has('other'), false)
  assert.equal(context.pathEdgeIds.has('root->middle'), true)
  assert.equal(context.pathEdgeIds.has('middle->branch'), true)
})

test('validateRoadmapGraph reports cycles, orphan nodes and missing review anchors', () => {
  const nodes = [
    { id: 'a', title: 'A', orderIndex: 0, prerequisiteNodeIds: ['c'], reviewTrigger: false, keyConcepts: ['A'] },
    { id: 'b', title: 'B', orderIndex: 1, prerequisiteNodeIds: ['a'], reviewTrigger: false, keyConcepts: ['B'] },
    { id: 'c', title: 'C', orderIndex: 2, prerequisiteNodeIds: ['b'], reviewTrigger: false, keyConcepts: ['C'] },
    { id: 'orphan', title: '孤立', orderIndex: 3, prerequisiteNodeIds: [], reviewTrigger: false, keyConcepts: [] },
  ]

  const diagnostics = validateRoadmapGraph(nodes)

  assert.equal(diagnostics.some(issue => issue.code === 'cycle'), true)
  assert.equal(diagnostics.some(issue => issue.code === 'orphan-node' && issue.nodeId === 'orphan'), true)
  assert.equal(diagnostics.some(issue => issue.code === 'missing-review-anchor'), true)
  assert.equal(diagnostics.some(issue => issue.code === 'thin-node' && issue.nodeId === 'orphan'), true)
})

test('normalizeRoadmapEditProposal turns AI output into ghost nodes anchored to the focus node', () => {
  const proposal = normalizeRoadmapEditProposal({
    summary: '补一条数学预备分支，再进入测量。',
    nodes: [
      {
        title: '线性代数补线',
        objective: '补足态矢量需要的向量空间直觉',
        completion_criteria: '能解释基、向量和线性组合的关系',
        key_concepts: ['基', '线性组合'],
        node_type: 'branch',
        evidence_required: ['explain', 'example'],
        mastery_cap: 0.5,
        edge_type: 'remedial',
        edge_label: '薄弱时补线',
      },
      {
        title: '测量直觉',
        objective: '理解测量为什么改变状态描述',
        key_concepts: ['测量', '坍缩'],
        review_trigger: true,
      },
    ],
  }, {
    roadmapId: 'roadmap-1',
    learningGoalId: 'goal-1',
    focusNode: {
      id: 'node-1',
      title: '态与叠加',
      orderIndex: 2,
      depth: 0,
      position: { x: 720, y: 0 },
    },
  })

  assert.equal(proposal.summary, '补一条数学预备分支，再进入测量。')
  assert.equal(proposal.nodes.length, 2)
  assert.equal(proposal.nodes[0].is_ghost, true)
  assert.equal(proposal.nodes[0].roadmap_id, 'roadmap-1')
  assert.equal(proposal.nodes[0].learning_goal_id, 'goal-1')
  assert.deepEqual(proposal.nodes[0].prerequisite_node_ids, ['node-1'])
  assert.equal(proposal.nodes[0].edge_metadata['node-1'].type, 'remedial')
  assert.deepEqual(proposal.nodes[0].canvas_position, { x: 1080, y: -100 })
  assert.deepEqual(proposal.nodes[1].prerequisite_node_ids, [proposal.nodes[0]._id])
  assert.equal(proposal.nodes[1].review_trigger, true)
})

test('materializeRoadmapGhostStage removes preview-only fields before persistence', () => {
  const stage = materializeRoadmapGhostStage({
    _id: 'ghost-1',
    is_ghost: true,
    roadmap_id: 'roadmap-1',
    title: '待确认节点',
    status: 'pending',
    source_id: 'ai-1',
  })

  assert.equal(stage._id, undefined)
  assert.equal(stage.is_ghost, undefined)
  assert.equal(stage.source_id, undefined)
  assert.equal(stage.status, 'pending')
  assert.equal(stage.title, '待确认节点')
})
