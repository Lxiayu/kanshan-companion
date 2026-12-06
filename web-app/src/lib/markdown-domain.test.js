// Adapted from Curator: frontend/src/lib/markdown-domain.test.js
import test from 'node:test'
import assert from 'node:assert/strict'

import {
  getMarkdownCodeLanguage,
  safeMarkdownUrl,
} from './markdown-domain.js'

test('getMarkdownCodeLanguage extracts a readable fenced-code language label', () => {
  assert.equal(getMarkdownCodeLanguage('language-js'), 'js')
  assert.equal(getMarkdownCodeLanguage('hljs language-python'), 'python')
  assert.equal(getMarkdownCodeLanguage(''), 'text')
})

test('safeMarkdownUrl allows common safe protocols and blocks script URLs', () => {
  assert.equal(safeMarkdownUrl('https://example.com/docs'), 'https://example.com/docs')
  assert.equal(safeMarkdownUrl('mailto:test@example.com'), 'mailto:test@example.com')
  assert.equal(safeMarkdownUrl('/roadmap'), '/roadmap')
  assert.equal(safeMarkdownUrl('javascript:alert(1)'), '')
  assert.equal(safeMarkdownUrl('data:text/html,boom'), '')
})
