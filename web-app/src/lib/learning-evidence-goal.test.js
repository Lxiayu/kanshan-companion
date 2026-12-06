import assert from 'node:assert/strict'
import test from 'node:test'
import { compileLearningGoal } from './learning-evidence.js'

test('目标编译的前置 ID 都能在能力列表中解析为可读标题', () => {
  const compiled = compileLearningGoal({ goal: '三个月内独立做一个 AI 应用' })
  for (const capability of compiled.capabilities) {
    for (const prerequisiteId of capability.prerequisites) {
      const target = compiled.capabilities.find((item) => item.id === prerequisiteId)
      assert.ok(target, `前置 ${prerequisiteId} 应存在于能力列表`)
      assert.ok(target.title.length > 0)
      assert.doesNotMatch(target.title, /^[a-z-]+$/, '标题不应是内部 ID')
    }
  }
})
