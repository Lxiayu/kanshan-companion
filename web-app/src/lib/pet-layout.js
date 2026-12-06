export function resolvePetPanelSide({
  rect,
  viewport,
  panelWidth = 256,
  panelHeight = 190,
  gap = 12,
} = {}) {
  if (!rect || !viewport) return 'top'
  const spaces = {
    left: Math.max(0, rect.left),
    right: Math.max(0, viewport.width - rect.right),
    top: Math.max(0, rect.top),
    bottom: Math.max(0, viewport.height - rect.bottom),
  }
  if (spaces.left >= panelWidth + gap) return 'left'
  if (spaces.right >= panelWidth + gap) return 'right'
  if (spaces.top >= panelHeight + gap) return 'top'
  if (spaces.bottom >= panelHeight + gap) return 'bottom'
  return Object.entries(spaces).sort((a, b) => b[1] - a[1])[0][0]
}

// 桌宠默认停在侧栏与工作区之间的留白处；用户拖动后以用户位置为准。
export function resolvePetDock({ viewportWidth, petSize = 148, edgeGap = 18, bottomOffset = 88 } = {}) {
  if (Number.isFinite(viewportWidth) && viewportWidth >= 1024) {
    return { left: Math.round(petSize / 2) + edgeGap / 2, bottom: bottomOffset + 24 }
  }
  // 平板以下没有常驻侧栏，默认靠右下角并让开底部导航。
  return { right: edgeGap, bottom: bottomOffset }
}
