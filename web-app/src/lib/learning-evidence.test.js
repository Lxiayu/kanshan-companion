import assert from 'node:assert/strict'
import test from 'node:test'
import {
  EVIDENCE_LEVELS,
  conceptCatalog,
  diagnoseUnderstanding,
  buildTransferTasks,
  buildCalibrationReport,
  assessFreshness,
  compileLearningGoal,
  summarizeEvidence,
} from './learning-evidence.js'

test('概念体检：识别边界混淆并给出验证性问题，而不是直接下结论', () => {
  const result = diagnoseUnderstanding({
    conceptId: 'context',
    text: '上下文就是提示词，只要把提示词写长一点就等于给了上下文。',
  })
  assert.ok(result.signals.length >= 1)
  const boundary = result.signals.find((signal) => signal.id === 'prompt-context-conflation')
  assert.ok(boundary, '应识别提示词与上下文混淆')
  assert.equal(boundary.verificationRequired, true)
  assert.ok(result.verificationProbe.length > 0)
  assert.equal(result.verdict, 'needs-verification')
})

test('概念体检：充分解释时给出可验证的通过结论并保留证据等级', () => {
  const result = diagnoseUnderstanding({
    conceptId: 'context',
    text: '提示词说明任务和输出要求；上下文提供背景、限制、参考资料和示例，两者一起才能减少歧义。',
  })
  assert.equal(result.signals.length, 0)
  assert.equal(result.verdict, 'likely-understood')
  assert.ok(EVIDENCE_LEVELS.includes(result.evidenceLevel))
})

test('概念体检：空输入不会伪造通过', () => {
  const result = diagnoseUnderstanding({ conceptId: 'context', text: '   ' })
  assert.equal(result.verdict, 'insufficient')
  assert.equal(result.signals.length, 0)
})

test('迁移任务覆盖近迁移、远迁移与边界测试', () => {
  const tasks = buildTransferTasks({ conceptId: 'rag' })
  assert.deepEqual(tasks.map((task) => task.kind), ['near', 'far', 'boundary'])
  assert.ok(tasks.every((task) => task.prompt.length > 10))
  assert.ok(tasks.every((task) => task.evidenceRequired))
})

test('迁移任务对未知概念回退到通用模板，不返回空', () => {
  const tasks = buildTransferTasks({ conceptId: 'unknown-concept', conceptLabel: '自定义概念' })
  assert.equal(tasks.length, 3)
  assert.ok(tasks[0].prompt.includes('自定义概念'))
})

test('校准报告区分高信心低表现与低信心已掌握', () => {
  const report = buildCalibrationReport([
    { concept: 'A', predicted: 0.9, actual: 0 },
    { concept: 'A', predicted: 0.8, actual: 1 },
    { concept: 'B', predicted: 0.2, actual: 1 },
    { concept: 'B', predicted: 0.3, actual: 1 },
    { concept: 'C', predicted: 0.7, actual: 0.7 },
  ])
  assert.equal(report.total, 5)
  assert.ok(report.overconfidence > 0)
  const a = report.byConcept.find((item) => item.concept === 'A')
  assert.equal(a.flag, 'overconfident')
  const b = report.byConcept.find((item) => item.concept === 'B')
  assert.equal(b.flag, 'underconfident')
  const c = report.byConcept.find((item) => item.concept === 'C')
  assert.equal(c.flag, 'aligned')
})

test('校准报告在无样本时明确返回不可判断', () => {
  const report = buildCalibrationReport([])
  assert.equal(report.total, 0)
  assert.equal(report.verdict, 'insufficient')
  assert.equal(report.byConcept.length, 0)
})

test('新鲜度按领域波动性判断，并给出复查时间', () => {
  const now = new Date('2026-12-06T10:00:00')
  const fast = assessFreshness({ learnedAt: '2026-06-01T10:00:00', volatility: 'fast' }, now)
  assert.equal(fast.level, 'stale')
  assert.ok(fast.nextCheckAt)
  const stable = assessFreshness({ learnedAt: '2026-06-01T10:00:00', volatility: 'stable' }, now)
  assert.equal(stable.level, 'fresh')
  const medium = assessFreshness({ learnedAt: '2026-10-20T10:00:00', volatility: 'medium' }, now)
  assert.equal(medium.level, 'aging')
})

test('新鲜度对缺失或非法日期不谎报', () => {
  const result = assessFreshness({ learnedAt: null, volatility: 'fast' }, new Date('2026-12-06T10:00:00'))
  assert.equal(result.level, 'unknown')
})

test('目标编译把目标拆成能力项、前置知识与诊断问题', () => {
  const compiled = compileLearningGoal({ goal: '三个月内独立做一个 AI 应用' })
  assert.ok(compiled.capabilities.length >= 4)
  assert.ok(compiled.capabilities.every((item) => item.title && item.diagnosticQuestion))
  assert.ok(compiled.capabilities.some((item) => item.prerequisites.length > 0))
  assert.equal(compiled.matchedTemplate, 'build-ai-app')
})

test('目标编译对未匹配目标仍给出通用能力骨架', () => {
  const compiled = compileLearningGoal({ goal: '学会烘焙欧包' })
  assert.equal(compiled.matchedTemplate, 'generic')
  assert.ok(compiled.capabilities.length >= 3)
})

test('证据汇总区分解释、举例、比较、迁移四类覆盖度', () => {
  const summary = summarizeEvidence([
    { concept: 'RAG', type: 'explain', quality: 'good' },
    { concept: 'RAG', type: 'example', quality: 'partial' },
    { concept: 'RAG', type: 'transfer', quality: 'good' },
  ])
  assert.equal(summary.total, 3)
  assert.equal(summary.byType.explain, 1)
  assert.equal(summary.byType.compare, 0)
  assert.equal(summary.coverage, 75)
  assert.equal(summary.weakestType, 'compare')
})

test('概念目录包含诊断所需的反例与修复建议', () => {
  const ids = conceptCatalog.map((concept) => concept.id)
  assert.ok(ids.includes('context'))
  assert.ok(ids.includes('rag'))
  assert.ok(conceptCatalog.every((concept) => Array.isArray(concept.misconceptions)))
  assert.ok(conceptCatalog.every((concept) => concept.verificationProbe))
})
