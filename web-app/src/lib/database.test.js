import test from 'node:test'
import assert from 'node:assert/strict'
import { PROFILE_KEY } from './profile-web.js'
import { createInitialWorkbench, normalizeWorkbench } from './workbench-state.js'
import { getDashboardData, getLocalWorkbenchState, learningContexts, reviewTasks, roadmapStages, sessionMessages } from './database.js'
import { generateExamPlan, generateSocraticResponse } from './ai.js'

function installMemoryStorage() {
  const values = new Map()
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  }
  globalThis.window = new EventTarget()
  return values
}

test('复习仓库把本地卡片映射为旧工作台契约', async () => {
  const values = installMemoryStorage()
  const state = createInitialWorkbench()
  state.cards = [{ id: 'card-1', stageId: 'ai-basics', front: '问题？', back: '答案', concept: '上下文', dueAt: new Date().toISOString(), reviews: 0, masteryLevel: 'new', criteria: ['答案'], difficulty: 'medium', cognitiveLevel: 'understanding', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }]
  values.set(PROFILE_KEY, JSON.stringify(state))
  const data = await reviewTasks.getAllReviewData()
  assert.equal(data.allTasks[0].prompt, '问题？')
  assert.equal(data.allTasks[0].session_id, 'session-ai-basics')
  assert.equal(data.dueTasks.length, 1)
})

test('消息仓库持久化角色内容并更新会话消息数', async () => {
  const values = installMemoryStorage()
  values.set(PROFILE_KEY, JSON.stringify(createInitialWorkbench()))
  const id = await sessionMessages.create({ session_id: 'session-ai-basics', role: 'user', content: '我的回答' })
  const messages = await sessionMessages.getBySession('session-ai-basics')
  assert.equal(id, messages[0]._id)
  assert.equal(messages[0].content, '我的回答')
  assert.equal(getLocalWorkbenchState().sessions.find((session) => session._id === 'session-ai-basics').message_count, 1)
})

test('自定义节点 ID 不被内置阶段回退，并可自动进阶', async () => {
  const values = installMemoryStorage()
  const state = createInitialWorkbench()
  state.nodes = [
    { _id: 'custom-a', id: 'custom-a', title: '自定义 A', objective: '目标 A', order_index: 1, status: 'active', roadmap_id: 'ai-learning-path', key_concepts: [], prerequisite_node_ids: [], evidence_required: [], evidence_collected: {}, canvas_position: { x: 0, y: 0 } },
    { _id: 'custom-b', id: 'custom-b', title: '自定义 B', objective: '目标 B', order_index: 2, status: 'pending', roadmap_id: 'ai-learning-path', key_concepts: [], prerequisite_node_ids: ['custom-a'], evidence_required: [], evidence_collected: {}, canvas_position: { x: 1, y: 0 } },
  ]
  state.stageId = 'custom-a'
  values.set(PROFILE_KEY, JSON.stringify(state))
  await learningContexts.upsert({ current_stage_id: 'custom-a' })
  assert.equal(getLocalWorkbenchState().stageId, 'custom-a')
  const result = await roadmapStages.advanceRoadmap('ai-learning-path', 'custom-a')
  assert.equal(result.nextStageId, 'custom-b')
  assert.equal(getLocalWorkbenchState().stageId, 'custom-b')
})

test('自定义节点完成状态在归一化后保留', () => {
  const state = createInitialWorkbench()
  state.nodes = [{ _id: 'custom-a', id: 'custom-a', title: '自定义 A', objective: '目标', order_index: 1, status: 'completed', roadmap_id: 'ai-learning-path', key_concepts: [], prerequisite_node_ids: [], evidence_required: [], evidence_collected: {}, canvas_position: { x: 0, y: 0 } }]
  state.completedStages = ['custom-a']
  assert.deepEqual(normalizeWorkbench(state).completedStages, ['custom-a'])
})

test('考试计划写入本地状态并在刷新后保留', async () => {
  installMemoryStorage()
  await generateExamPlan({ examName: '测试考试', examDate: '2027-01-01' })
  assert.equal(getLocalWorkbenchState().examPlans.length, 1)
  assert.equal(getLocalWorkbenchState().examPlans[0].exam_name, '测试考试')
})

test('本地引用随助手消息持久化并在历史契约中保留', async () => {
  const values = installMemoryStorage()
  const state = createInitialWorkbench()
  state.cards = [{ id: 'card-custom', stageId: 'custom-a', front: '自定义问题？', back: '自定义答案', concept: '自定义', dueAt: new Date().toISOString(), reviews: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }]
  values.set(PROFILE_KEY, JSON.stringify(state))
  const response = await generateSocraticResponse([{ role: 'user', content: '因为上下文提供背景' }], { node_id: 'custom-a' }, 'explain', { sessionId: 'session-custom-a' })
  assert.equal(response.ragMaterials.length, 1)
  const messages = await sessionMessages.getBySession('session-custom-a')
  assert.equal(messages.at(-1).metadata.ragMaterials.length, 1)
})

test('空会话不会伪装成最近研习足迹', async () => {
  installMemoryStorage()
  const data = await getDashboardData()
  assert.deepEqual(data.recentSessions, [])
})
