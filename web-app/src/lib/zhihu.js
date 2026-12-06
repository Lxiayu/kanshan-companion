import fallback from './zhihu-fallback.json' with { type: 'json' }

const CACHE_KEY = 'kanshan-sprint-v1:zhihu-cache'
const CACHE_TTL_MS = 24 * 60 * 60 * 1000

function readCache(storage) {
  try { return JSON.parse(storage?.getItem(CACHE_KEY) || '{}') } catch { return {} }
}

function writeCache(storage, query, result) {
  try {
    const cache = readCache(storage)
    cache[query] = { ...result, expiresAt: Date.now() + CACHE_TTL_MS }
    storage?.setItem(CACHE_KEY, JSON.stringify(cache))
  } catch { /* cache is best-effort */ }
}

function normalizeItems(items = []) {
  return (Array.isArray(items) ? items : []).slice(0, 10).map((item, index) => ({
    id: String(item.id || `zhihu-${index}`),
    title: String(item.title || '知乎内容').slice(0, 120),
    author: String(item.author || '知乎用户').slice(0, 60),
    url: String(item.url || ''),
    excerpt: String(item.excerpt || '').slice(0, 240),
    voteUpCount: Math.max(0, Number(item.voteUpCount) || 0),
    authorityLevel: String(item.authorityLevel || ''),
    source: item.source || '知乎开放平台 · 知乎搜索 API',
  })).filter((item) => /^https:\/\/(www\.)?zhihu\.com\//.test(item.url) || /^https:\/\/zhuanlan\.zhihu\.com\//.test(item.url))
}

export function buildZhihuQuery({ nodeTitle, concepts = [], topic } = {}) {
  // 用当前节点 + 关键概念做检索词，避免只搜主题得到「如何学 AI」这类泛化结果。
  // 节点名常带「L2 」这类层级前缀，概念又常与节点名重复，都要先清理。
  const parts = [
    String(nodeTitle || '').replace(/^L\d+\s*/i, ''),
    ...concepts.map((concept) => String(concept || '')),
  ].map((part) => part.trim()).filter(Boolean)
  const unique = parts.filter((part, index) => !parts.slice(0, index).some((earlier) => earlier.includes(part)))
  const query = (unique.length > 0 ? unique.slice(0, 3).join(' ') : String(topic || '').trim()) || '人工智能 学习方法'
  return query.slice(0, 120)
}

// 未配置代理时走同源内置接口（server/index.js），部署后无需额外服务。
export const DEFAULT_ZHIHU_ENDPOINT = '/api/zhihu/search'

function resolveSearchUrl(proxyUrl, query) {
  if (!proxyUrl) {
    // 同源相对路径：用当前 origin 补全，便于用同一套校验逻辑。
    const url = new URL(DEFAULT_ZHIHU_ENDPOINT, globalThis.location?.origin || 'http://localhost')
    url.searchParams.set('q', query)
    return url
  }
  let url
  try {
    url = new URL(proxyUrl)
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('invalid')
    if (url.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('invalid')
  } catch {
    throw new Error('知乎代理地址必须使用 HTTP(S)')
  }
  // 独立代理（zhihu-proxy）暴露 /api/search；站内服务暴露 /api/zhihu/search。
  const base = url.pathname.replace(/\/$/, '')
  url.pathname = base.endsWith('/api/zhihu/search') || base.endsWith('/api/search') ? base : `${base}/api/search`
  url.searchParams.set('q', query)
  url.searchParams.set('count', '5')
  return url
}

export async function searchZhihu(query, { proxyUrl = '', storage = globalThis.localStorage, fetchImpl = globalThis.fetch } = {}) {
  const cleanQuery = String(query || '').trim().slice(0, 120)
  if (!cleanQuery) throw new Error('搜索词不能为空')
  const cached = readCache(storage)[cleanQuery]
  if (cached && cached.expiresAt > Date.now()) return { ...cached, cached: true }

  const url = resolveSearchUrl(proxyUrl, cleanQuery)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12_000)
  try {
    const response = await fetchImpl(url, { signal: controller.signal })
    if (!response.ok) throw new Error(`知乎代理 HTTP ${response.status}`)
    const payload = await response.json()
    const result = { items: normalizeItems(payload.items), cached: false, source: payload.source || 'zhihu' }
    if (!result.items.length) throw new Error('知乎没有返回可用结果')
    writeCache(storage, cleanQuery, result)
    return result
  } catch (error) {
    if (cached) return { ...cached, cached: true }
    if (/人工智能|AI\s*学习|AI 小白/i.test(cleanQuery)) {
      return { items: normalizeItems(fallback.items), cached: true, source: 'zhihu-cache', retrievedAt: fallback.items[0]?.retrievedAt }
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}
