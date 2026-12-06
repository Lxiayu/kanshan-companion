import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'

const SEARCH_URL = 'https://developer.zhihu.com/api/v1/content/zhihu_search'
const CACHE_TTL_MS = 24 * 60 * 60 * 1000
const RATE_LIMIT = 60
const RATE_WINDOW_MS = 60 * 60 * 1000

function cleanText(value, max) {
  return String(value || '').replace(/<[^>]*>/g, ' ').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
}

function safeUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && (url.hostname === 'zhihu.com' || url.hostname.endsWith('.zhihu.com')) ? url.toString() : null
  } catch {
    return null
  }
}

export function normalizeSearchItems(items = []) {
  return (Array.isArray(items) ? items : []).slice(0, 10).map((item, index) => ({
    id: String(item.ContentID || `zhihu-${index}`),
    title: cleanText(item.Title, 120) || '知乎内容',
    author: cleanText(item.AuthorName, 60) || '知乎用户',
    url: safeUrl(item.Url),
    excerpt: cleanText(item.ContentText, 240),
    voteUpCount: Math.max(0, Number(item.VoteUpCount) || 0),
    authorityLevel: cleanText(item.AuthorityLevel, 10),
    source: '知乎开放平台 · 知乎搜索 API',
  })).filter((item) => item.url)
}

function send(res, status, body, origin) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': origin || 'null',
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'X-Content-Type-Options': 'nosniff',
  })
  res.end(JSON.stringify(body))
}

export function createZhihuProxy({ env = process.env, fetchImpl = globalThis.fetch, cache = new Map(), rateLimits = new Map(), now = Date.now } = {}) {
  return createServer(async (req, res) => {
    const origin = env.ALLOWED_ORIGIN || 'http://localhost:5173'
    if (req.headers.origin && req.headers.origin !== origin) return send(res, 403, { error: 'ORIGIN_NOT_ALLOWED' }, origin)
    if (req.method === 'OPTIONS') return send(res, 204, {}, origin)

    const url = new URL(req.url || '/', 'http://localhost')
    if (url.pathname === '/health') return send(res, 200, { ok: true, mode: env.ZHIHU_ACCESS_SECRET ? 'live' : 'unconfigured' }, origin)
    if (url.pathname !== '/api/search') return send(res, 404, { error: 'NOT_FOUND' }, origin)
    if (req.method !== 'GET') return send(res, 405, { error: 'METHOD_NOT_ALLOWED' }, origin)

    const secret = env.ZHIHU_ACCESS_SECRET
    if (!secret) return send(res, 503, { error: 'ZHIHU_NOT_CONFIGURED' }, origin)

    const query = cleanText(url.searchParams.get('q'), 120)
    const count = Number(url.searchParams.get('count') || 5)
    if (!query) return send(res, 400, { error: 'QUERY_REQUIRED' }, origin)
    if (!Number.isInteger(count) || count < 1 || count > 10) return send(res, 400, { error: 'INVALID_COUNT' }, origin)

    const ip = req.socket.remoteAddress || 'unknown'
    const rate = rateLimits.get(ip)
    if (!rate || now() - rate.start > RATE_WINDOW_MS) rateLimits.set(ip, { start: now(), count: 0 })
    const currentRate = rateLimits.get(ip)
    currentRate.count += 1
    if (currentRate.count > RATE_LIMIT) return send(res, 429, { error: 'RATE_LIMITED' }, origin)

    const key = `${query}:${count}`
    const cached = cache.get(key)
    if (cached && cached.expiresAt > now()) return send(res, 200, { items: cached.items, cached: true, source: 'zhihu' }, origin)

    try {
      const target = new URL(SEARCH_URL)
      target.searchParams.set('Query', query)
      target.searchParams.set('Count', String(count))
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 12_000)
      let response
      try {
        response = await fetchImpl(target, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${secret}`,
            'X-Request-Timestamp': String(Math.floor(now() / 1000)),
            'Content-Type': 'application/json',
          },
          signal: controller.signal,
        })
      } finally {
        clearTimeout(timer)
      }
      if (!response.ok) return send(res, response.status === 429 ? 429 : 502, { error: response.status === 429 ? 'ZHIHU_QUOTA_EXCEEDED' : 'ZHIHU_UPSTREAM_ERROR' }, origin)
      const payload = await response.json()
      if (Number(payload.Code) !== 0) {
        const status = Number(payload.Code) === 20001 ? 502 : Number(payload.Code) === 30001 ? 429 : 502
        return send(res, status, { error: status === 429 ? 'ZHIHU_QUOTA_EXCEEDED' : 'ZHIHU_API_ERROR', code: payload.Code }, origin)
      }
      const items = normalizeSearchItems(payload.Data?.Items)
      cache.set(key, { items, expiresAt: now() + CACHE_TTL_MS })
      if (cache.size > 100) cache.delete(cache.keys().next().value)
      return send(res, 200, { items, cached: false, source: 'zhihu' }, origin)
    } catch {
      return send(res, 502, { error: 'ZHIHU_UPSTREAM_ERROR' }, origin)
    }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 8787)
  createZhihuProxy().listen(port, '0.0.0.0', () => {
    console.log(`Zhihu proxy listening on :${port}`)
  })
}
