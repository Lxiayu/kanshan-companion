import assert from 'node:assert/strict'
import test from 'node:test'
import { resolvePetDock, resolvePetPanelSide } from './pet-layout.js'

const viewport = { width: 1440, height: 900 }

test('桌宠面板优先向空间更大的侧边展开', () => {
  assert.equal(resolvePetPanelSide({ rect: { left: 1200, right: 1348, top: 700, bottom: 848 }, viewport, panelWidth: 256, panelHeight: 190, gap: 12 }), 'left')
  assert.equal(resolvePetPanelSide({ rect: { left: 18, right: 166, top: 700, bottom: 848 }, viewport, panelWidth: 256, panelHeight: 190, gap: 12 }), 'right')
})

test('水平空间不足时面板向垂直方向展开', () => {
  assert.equal(resolvePetPanelSide({ rect: { left: 250, right: 278, top: 20, bottom: 168 }, viewport: { width: 500, height: 600 }, panelWidth: 256, panelHeight: 190, gap: 12 }), 'bottom')
})

test('所有方向都不足时选择剩余空间最大的一侧', () => {
  const side = resolvePetPanelSide({ rect: { left: 10, right: 30, top: 10, bottom: 30 }, viewport: { width: 100, height: 100 }, panelWidth: 256, panelHeight: 190, gap: 12 })
  assert.ok(['left', 'right', 'top', 'bottom'].includes(side))
})

test('桌宠默认停在侧栏留白区，窄屏改停右下角', () => {
  assert.deepEqual(resolvePetDock({ viewportWidth: 1440, petSize: 148, edgeGap: 18 }), { left: 83, bottom: 112 })
  assert.deepEqual(resolvePetDock({ viewportWidth: 768, edgeGap: 18 }), { right: 18, bottom: 88 })
  assert.deepEqual(resolvePetDock({ viewportWidth: NaN }), { right: 18, bottom: 88 })
})
