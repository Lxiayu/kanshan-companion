import test from 'node:test'
import assert from 'node:assert/strict'
import { LEARNING_STAGES, getLearningStage, resolveLearningStage } from './learning-path.js'

test('路线恰好包含四个递进阶段，并有原创学习目标', () => {
  assert.deepEqual(LEARNING_STAGES.map((stage) => stage.id), ['ai-basics', 'clear-instructions', 'rag-workflows', 'agent-systems'])
  for (const stage of LEARNING_STAGES) {
    assert.ok(stage.title.length > 0)
    assert.ok(stage.summary.length >= 100)
    assert.ok(stage.goals.length >= 3)
  }
})

test('新用户默认解锁小白，评委可直接预览后续阶段', () => {
  assert.equal(resolveLearningStage({ completedStages: [] }).id, 'ai-basics')
  assert.equal(getLearningStage('rag-workflows').previewable, true)
  assert.equal(getLearningStage('agent-systems').previewable, true)
})

test('完成前一阶段且理解度达标后解锁下一阶段', () => {
  assert.equal(resolveLearningStage({ completedStages: ['ai-basics'], understanding: { 'ai-basics': 0.6 } }).id, 'clear-instructions')
})

test('理解度不足时保留当前阶段，不提前解锁', () => {
  assert.equal(resolveLearningStage({ completedStages: ['ai-basics'], understanding: { 'ai-basics': 0.3 } }).id, 'ai-basics')
})

test('非法阶段标识回退到小白', () => {
  assert.equal(getLearningStage('not-a-stage').id, 'ai-basics')
  assert.equal(getLearningStage().id, 'ai-basics')
})
