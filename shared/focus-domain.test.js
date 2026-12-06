import test from 'node:test'
import assert from 'node:assert/strict'
import { buildFocusPlan, formatFocusTime, nextFocusBubble } from './focus-domain.js'

test('专注计划把分钟转为秒并生成五个低频节点', () => {
  const plan = buildFocusPlan(25)
  assert.equal(plan.totalSeconds, 1500)
  assert.deepEqual(plan.checkpoints, [0, 25, 50, 75, 100])
  assert.equal(buildFocusPlan(1).totalSeconds, 300)
})

test('计时格式为 mm:ss，超过一小时保留小时', () => {
  assert.equal(formatFocusTime(0), '00:00')
  assert.equal(formatFocusTime(65), '01:05')
  assert.equal(formatFocusTime(3661), '01:01:01')
})

test('气泡节点按顺序触发且不重复', () => {
  const emitted = []
  const first = nextFocusBubble({ progress: 0, emitted, mood: 'calm' })
  assert.equal(first.progress, 0)
  emitted.push(first.progress)
  assert.equal(nextFocusBubble({ progress: 10, emitted, mood: 'calm' }), null)
  const quarter = nextFocusBubble({ progress: 50, emitted, mood: 'calm' })
  assert.equal(quarter.progress, 25)
  emitted.push(quarter.progress)
  const half = nextFocusBubble({ progress: 50, emitted, mood: 'calm' })
  assert.equal(half.progress, 50)
  emitted.push(half.progress)
  assert.equal(nextFocusBubble({ progress: 50, emitted, mood: 'calm' }), null)
  const threeQuarter = nextFocusBubble({ progress: 100, emitted, mood: 'calm' })
  assert.equal(threeQuarter.progress, 75)
  emitted.push(threeQuarter.progress)
  const done = nextFocusBubble({ progress: 100, emitted, mood: 'calm' })
  assert.equal(done.progress, 100)
  assert.equal(done.animation, 'sway')
})

test('疲惫用户只保留开始与完成气泡，减少打扰', () => {
  assert.equal(nextFocusBubble({ progress: 50, emitted: [0], mood: 'tired' }), null)
  assert.equal(nextFocusBubble({ progress: 100, emitted: [0], mood: 'tired' }).animation, 'sway')
})
