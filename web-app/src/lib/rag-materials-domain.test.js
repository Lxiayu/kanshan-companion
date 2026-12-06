// Adapted from Curator: frontend/src/lib/rag-materials-domain.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  describeMaterialType,
  normalizeRagMaterials,
  countMaterialsByType,
} from './rag-materials-domain.js'

test('normalizeRagMaterials sanitizes backend material views for display', () => {
  const materials = normalizeRagMaterials([
    {
      id: 'ann-1',
      type: 'annotation',
      title: '《JS红宝书.pdf》P123',
      text: '闭包是函数+其词法环境',
      comment: '记住外层变量',
      page: 123,
      file_name: 'JS红宝书.pdf',
      score: 2,
      matched_terms: ['闭包'],
    },
    {
      id: 'task-1',
      type: 'review_card',
      title: '解释闭包',
      answer: '函数+词法环境',
      status: 'pending',
      user_id: 'should-not-leak',
    },
  ])

  assert.equal(materials.length, 2)
  assert.deepEqual(materials[0], {
    id: 'ann-1',
    type: 'annotation',
    title: '《JS红宝书.pdf》P123',
    text: '闭包是函数+其词法环境',
    comment: '记住外层变量',
    answer: null,
    page: 123,
    file_name: 'JS红宝书.pdf',
  })
  assert.equal(materials[1].answer, '函数+词法环境')
  assert.equal(materials[1].user_id, undefined)
})

test('normalizeRagMaterials tolerates empty or malformed input', () => {
  assert.deepEqual(normalizeRagMaterials(null), [])
  assert.deepEqual(normalizeRagMaterials('x'), [])
  assert.deepEqual(normalizeRagMaterials([null, 3, { id: 'ok', type: 'annotation', title: 't' }]).map((m) => m.id), ['ok'])
})

test('normalizeRagMaterials truncates overlong snippets and caps count', () => {
  const long = '字'.repeat(300)
  const list = Array.from({ length: 15 }, (_, i) => ({ id: `m${i}`, type: 'annotation', title: 't', text: long }))
  const materials = normalizeRagMaterials(list)
  assert.equal(materials.length, 10)
  assert.ok(materials[0].text.length <= 161)
})

test('describeMaterialType and countMaterialsByType cover known types', () => {
  assert.equal(describeMaterialType('annotation').label, 'PDF 划线/批注')
  assert.equal(describeMaterialType('review_card').label, '复习卡')
  assert.equal(describeMaterialType('unknown').label, '学习材料')

  const counts = countMaterialsByType([
    { id: '1', type: 'annotation' },
    { id: '2', type: 'annotation' },
    { id: '3', type: 'review_card' },
  ])
  assert.deepEqual(counts, { annotation: 2, review_card: 1 })
})
