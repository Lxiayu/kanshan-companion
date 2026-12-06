import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_PROFILE, getBrowserStorage, normalizeProfile, PROFILE_KEY, saveProfile, loadProfile } from './profile-web.js'

test('默认资料从小白开始，默认走真实 AI 且无 AI 密钥', () => {
  assert.equal(DEFAULT_PROFILE.stageId, 'ai-basics')
  assert.equal(DEFAULT_PROFILE.aiMode, 'proxy')
  assert.equal(DEFAULT_PROFILE.aiKey, undefined)
})

test('损坏或过期资料安全回退默认值', () => {
  assert.deepEqual(normalizeProfile('{broken'), DEFAULT_PROFILE)
  assert.deepEqual(normalizeProfile({ stageId: 'unknown', petMuted: 'yes' }), DEFAULT_PROFILE)
})

test('本地存储 round-trip 保留阶段与宠物设置', () => {
  const values = new Map()
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  }
  saveProfile(storage, { stageId: 'clear-instructions', pet: { muted: true } })
  assert.equal(loadProfile(storage).stageId, 'clear-instructions')
  assert.equal(loadProfile(storage).pet.muted, true)
})

test('存储被禁用时返回内存资料而不抛错', () => {
  const storage = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
  assert.deepEqual(loadProfile(storage), DEFAULT_PROFILE)
  assert.equal(saveProfile(storage, { stageId: 'rag-workflows' }), false)
})

test('localStorage getter 本身抛错时安全回退且不白屏', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError') } })
  try {
    assert.equal(getBrowserStorage(), null)
    assert.deepEqual(loadProfile(), DEFAULT_PROFILE)
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  }
})

test('存储键使用新命名空间', () => {
  assert.equal(PROFILE_KEY, 'kanshan-sprint-v1:profile')
})
