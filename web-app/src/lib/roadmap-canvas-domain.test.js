// Adapted from Curator: frontend/src/lib/roadmap-canvas-domain.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { ROADMAP_CANVAS_INTERACTION_PROPS } from './roadmap-canvas-domain.js'

test('roadmap canvas uses trackpad gestures for free pan and pinch zoom', () => {
  assert.equal(ROADMAP_CANVAS_INTERACTION_PROPS.panOnScroll, true)
  assert.equal(ROADMAP_CANVAS_INTERACTION_PROPS.panOnScrollMode, 'free')
  assert.equal(ROADMAP_CANVAS_INTERACTION_PROPS.zoomOnPinch, true)
  assert.equal(ROADMAP_CANVAS_INTERACTION_PROPS.panOnDrag, true)
  assert.equal(ROADMAP_CANVAS_INTERACTION_PROPS.preventScrolling, true)
})
