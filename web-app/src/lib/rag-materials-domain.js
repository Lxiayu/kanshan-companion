// Adapted from Curator: frontend/src/lib/rag-materials-domain.js
// AI 教学大脑阶段 A：RAG 材料展示域（纯函数，供 MaterialSidebar 与 chat 状态使用）

const MATERIAL_TYPE_META = {
  annotation: { label: 'PDF 划线/批注', shortLabel: '划线' },
  review_card: { label: '复习卡', shortLabel: '复习卡' },
}

export const describeMaterialType = (type) => MATERIAL_TYPE_META[type] || { label: '学习材料', shortLabel: '材料' }

const toDisplayText = (value, max = 160) => {
  const text = String(value == null ? '' : value).replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max)}…` : text
}

// 后端 material-search 的客户端安全视图 → 侧边栏展示模型（防御式清洗，容忍旧响应缺字段）
export const normalizeRagMaterials = (list) => {
  if (!Array.isArray(list)) return []
  return list
    .filter((item) => item && typeof item === 'object')
    .slice(0, 10)
    .map((item, index) => ({
      id: String(item.id || `rag-${index}`),
      type: item.type === 'review_card' ? 'review_card' : 'annotation',
      title: toDisplayText(item.title, 80) || describeMaterialType(item.type).label,
      text: toDisplayText(item.text),
      comment: toDisplayText(item.comment, 80) || null,
      answer: toDisplayText(item.answer, 80) || null,
      page: Number.isFinite(item.page) ? item.page : null,
      file_name: toDisplayText(item.file_name, 80) || null,
    }))
}

export const countMaterialsByType = (materials) => {
  const counts = { annotation: 0, review_card: 0 }
  for (const item of normalizeRagMaterials(materials)) {
    counts[item.type] = (counts[item.type] || 0) + 1
  }
  return counts
}
