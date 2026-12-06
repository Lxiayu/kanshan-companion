import { createServer } from 'node:http'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { existsSync, createReadStream, statSync } from 'node:fs'
import { extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const DIST = join(ROOT, 'web-app', 'dist')
const QUOTA_FILE = process.env.QUOTA_FILE || join(ROOT, '.demo-quota.json')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
}

function sendJson(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  res.end(JSON.stringify(body))
}

async function readBody(req, limit = 64 * 1024) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw new Error('PAYLOAD_TOO_LARGE')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

/* ---------------- demo AI quota ---------------- */

const DEFAULT_TOTAL_REQUESTS = Number(process.env.DEMO_AI_TOTAL_REQUESTS || 300)

function createQuotaStore({ file = QUOTA_FILE, total = DEFAULT_TOTAL_REQUESTS } = {}) {
  let state = null
  let writing = null

  async function load() {
    if (state) return state
    try {
      const raw = JSON.parse(await readFile(file, 'utf8'))
      state = {
        total: Number.isFinite(Number(raw.total)) ? Number(raw.total) : total,
        used: Number.isFinite(Number(raw.used)) ? Number(raw.used) : 0,
        updatedAt: raw.updatedAt || null,
      }
    } catch {
      state = { total, used: 0, updatedAt: null }
    }
    return state
  }

  async function persist(next) {
    state = next
    if (writing) return writing
    writing = (async () => {
      try {
        await mkdir(resolve(file, '..'), { recursive: true })
        await writeFile(file, JSON.stringify(next), 'utf8')
      } catch {
        // quota persistence is best-effort; in-memory state still applies
      } finally {
        writing = null
      }
    })()
    return writing
  }

  return {
    async snapshot() {
      const current = await load()
      return {
        total: current.total,
        used: current.used,
        remaining: Math.max(0, current.total - current.used),
        updatedAt: current.updatedAt,
      }
    },
    async consume(n = 1) {
      const current = await load()
      if (current.used + n > current.total) return { ok: false, ...(await this.snapshot()) }
      const next = { ...current, used: current.used + n, updatedAt: new Date().toISOString() }
      await persist(next)
      return { ok: true, total: next.total, used: next.used, remaining: next.total - next.used, updatedAt: next.updatedAt }
    },
  }
}

export function createMemoryQuota({ total = DEFAULT_TOTAL_REQUESTS } = {}) {
  let used = 0
  return {
    async snapshot() {
      return { total, used, remaining: Math.max(0, total - used), updatedAt: null }
    },
    async consume(n = 1) {
      if (used + n > total) return { ok: false, ...(await this.snapshot()) }
      used += n
      return { ok: true, total, used, remaining: total - used, updatedAt: null }
    },
  }
}

/* ---------------- AI proxy ---------------- */

/* 演示配置的默认值（不含任何密钥）。
 * 真实 Key 只从环境变量读取：本地写在 gitignored 的 .env.local，
 * 线上写在平台的环境变量里。源码与构建产物中永远不出现密钥。
 */
const DEFAULTS = {
  ai: {
    baseUrl: 'https://api.tu-zi.com/v1',
    model: 'deepseek-v4.1-flash-1017',
  },
}

function aiConfig(env, override = {}) {
  const base = String(override.baseUrl || env.DEMO_AI_BASE_URL || DEFAULTS.ai.baseUrl).replace(/\/+$/, '')
  const normalizedBase = /\/v\d+$/.test(base) ? base : `${base}/v1`
  return {
    base: normalizedBase,
    model: String(override.model || env.DEMO_AI_MODEL || DEFAULTS.ai.model),
    key: String(override.key || env.DEMO_AI_API_KEY || ''),
    source: override.key ? 'user' : 'demo',
  }
}

function zhihuSecret(env) {
  return env.ZHIHU_ACCESS_SECRET || ''
}

async function handleAiChat(req, res, { env, fetchImpl, quota }) {
  let payload
  try {
    payload = JSON.parse(await readBody(req))
  } catch {
    return sendJson(res, 400, { error: 'INVALID_JSON' })
  }

  // 评委自定义 Key：只在本次请求内存中使用，不落盘、不记录、不回显。
  const userProvider = payload.provider && typeof payload.provider === 'object'
    ? {
        key: String(payload.provider.apiKey || '').trim().slice(0, 200),
        baseUrl: String(payload.provider.baseUrl || '').trim().slice(0, 300),
        model: String(payload.provider.model || '').trim().slice(0, 120),
        temperature: payload.provider.temperature,
        reasoningEffort: payload.provider.reasoningEffort,
      }
    : null
  const usesOwnKey = Boolean(userProvider?.key)
  if (userProvider?.key && !/^https?:\/\//i.test(userProvider.baseUrl)) {
    return sendJson(res, 400, { error: 'PROVIDER_BASE_URL_INVALID' })
  }

  const config = aiConfig(env, usesOwnKey ? userProvider : {})
  if (!config.key) return sendJson(res, 503, { error: 'DEMO_AI_NOT_CONFIGURED' })

  const stage = String(payload.stage || 'ai-basics').slice(0, 40)
  const answer = String(payload.answer || '').slice(0, 2000)
  const turnIndex = Math.max(0, Number(payload.turnIndex) || 0)
  if (!answer.trim()) return sendJson(res, 400, { error: 'ANSWER_REQUIRED' })

  // 使用自带 Key 时不消耗站内演示额度。
  let consumed = { ok: true, total: 0, used: 0, remaining: 0, updatedAt: null }
  if (!usesOwnKey) {
    consumed = await quota.consume(1)
    if (!consumed.ok) return sendJson(res, 429, { error: 'DEMO_QUOTA_EXHAUSTED', quota: consumed })
  }

  const system = [
    '你是一个严谨的学习伙伴，用中文回答。',
    '你只评估学习者对概念的掌握，不替他完成作业。',
    '必须只输出 JSON，不要 markdown 代码围栏。',
    'JSON 结构：{"question": string, "feedback": string, "evidence": {"quote": string, "quality": "weak"|"partial"|"good"}, "understandingLevel": number, "concepts": string[]}',
    '规则：question 只能包含一个问号；evidence.quote 必须是学习者回答中的连续原文子串；understandingLevel 在 0 到 1 之间。',
  ].join('\n')

  const user = [
    `当前学习阶段：${stage}`,
    `这是第 ${turnIndex} 轮。`,
    `学习者刚说：${answer}`,
    '请判断他的解释是否真的成立，指出一个具体缺口，并追问一个问题。',
  ].join('\n')

  const requestedTemperature = Number(userProvider?.temperature)
  const temperature = Number.isFinite(requestedTemperature) ? Math.min(2, Math.max(0, requestedTemperature)) : 0.4

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), Number(env.DEMO_AI_TIMEOUT_MS || 20000))
  try {
    const upstream = await fetchImpl(`${config.base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.key}`,
      },
      body: JSON.stringify({
        model: config.model,
        temperature,
        max_tokens: 2000,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
      signal: controller.signal,
    })

    if (!upstream.ok) {
      const text = await upstream.text().catch(() => '')
      return sendJson(res, upstream.status === 429 ? 429 : 502, {
        error: upstream.status === 429 ? 'DEMO_AI_RATE_LIMITED' : 'DEMO_AI_UPSTREAM_ERROR',
        status: upstream.status,
        detail: text.slice(0, 300),
        quota: consumed,
      })
    }

    const data = await upstream.json()
    const choice = data?.choices?.[0]?.message || {}
    // 推理模型可能把内容放在 reasoning_content；优先 content。
    const content = String(choice.content || '').trim() || String(choice.reasoning_content || '').trim()
    let parsed = null
    try {
      const cleaned = content.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
      const start = cleaned.indexOf('{')
      const end = cleaned.lastIndexOf('}')
      parsed = JSON.parse(start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned)
    } catch {
      return sendJson(res, 502, { error: 'DEMO_AI_BAD_PAYLOAD', quota: consumed })
    }
    return sendJson(res, 200, { ...parsed, source: usesOwnKey ? 'user-api' : 'demo-api', quota: consumed })
  } catch (error) {
    return sendJson(res, 504, {
      error: error?.name === 'AbortError' ? 'DEMO_AI_TIMEOUT' : 'DEMO_AI_NETWORK',
      quota: consumed,
    })
  } finally {
    clearTimeout(timer)
  }
}

async function handleAiTest(req, res, { fetchImpl }) {
  let payload
  try {
    payload = JSON.parse(await readBody(req))
  } catch {
    return sendJson(res, 400, { error: 'INVALID_JSON' })
  }
  const key = String(payload.apiKey || '').trim().slice(0, 200)
  const baseUrl = String(payload.baseUrl || '').trim().slice(0, 300)
  const model = String(payload.model || '').trim().slice(0, 120)
  if (!key || !model || !/^https?:\/\//i.test(baseUrl)) return sendJson(res, 400, { error: 'PROVIDER_INVALID' })

  const base = /\/v\d+$/.test(baseUrl) ? baseUrl : `${baseUrl.replace(/\/+$/, '')}/v1`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12000)
  try {
    const response = await fetchImpl(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, max_tokens: 16, messages: [{ role: 'user', content: '回复 ok 两个字母即可。' }] }),
      signal: controller.signal,
    })
    if (!response.ok) {
      // 部分推理模型需要更大 token 预算；401/403 才是真正的鉴权失败。
      if (response.status === 401 || response.status === 403) {
        return sendJson(res, 200, { ok: false, error: 'AUTH_FAILED', status: response.status })
      }
      return sendJson(res, 200, { ok: false, error: 'UPSTREAM_ERROR', status: response.status })
    }
    return sendJson(res, 200, { ok: true, model })
  } catch {
    return sendJson(res, 200, { ok: false, error: 'NETWORK_ERROR' })
  } finally {
    clearTimeout(timer)
  }
}

/* ---------------- Zhihu proxy (reused logic) ---------------- */

const ZHIHU_SEARCH_URL = 'https://developer.zhihu.com/api/v1/content/zhihu_search'
const zhihuCache = new Map()
const zhihuRate = new Map()

function cleanText(value, max) {
  return String(value || '').replace(/<[^>]*>/g, ' ').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
}

function safeZhihuUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && (url.hostname === 'zhihu.com' || url.hostname.endsWith('.zhihu.com')) ? url.toString() : null
  } catch {
    return null
  }
}

function normalizeZhihuItems(items = []) {
  return (Array.isArray(items) ? items : []).slice(0, 10).map((item, index) => ({
    id: String(item.ContentID || `zhihu-${index}`),
    title: cleanText(item.Title, 120) || '知乎内容',
    author: cleanText(item.AuthorName, 60) || '知乎用户',
    url: safeZhihuUrl(item.Url),
    excerpt: cleanText(item.ContentText, 240),
    voteUpCount: Math.max(0, Number(item.VoteUpCount) || 0),
    authorityLevel: cleanText(item.AuthorityLevel, 10),
    source: '知乎开放平台 · 知乎搜索 API',
  })).filter((item) => item.url)
}

async function handleZhihuSearch(req, res, { env, fetchImpl, now, query }) {
  const secret = zhihuSecret(env)
  if (!secret) return sendJson(res, 503, { error: 'ZHIHU_NOT_CONFIGURED' })

  const q = cleanText(query, 120)
  const count = 5
  if (!q) return sendJson(res, 400, { error: 'QUERY_REQUIRED' })

  const ip = req.socket.remoteAddress || 'unknown'
  const rate = zhihuRate.get(ip)
  if (!rate || now() - rate.start > 3600_000) zhihuRate.set(ip, { start: now(), count: 0 })
  const currentRate = zhihuRate.get(ip)
  currentRate.count += 1
  if (currentRate.count > 60) return sendJson(res, 429, { error: 'RATE_LIMITED' })

  const key = `${q}:${count}`
  const cached = zhihuCache.get(key)
  if (cached && cached.expiresAt > now()) return sendJson(res, 200, { items: cached.items, cached: true })

  try {
    const target = new URL(ZHIHU_SEARCH_URL)
    target.searchParams.set('Query', q)
    target.searchParams.set('Count', String(count))
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 12000)
    let response
    try {
      response = await fetchImpl(target, {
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
    if (!response.ok) return sendJson(res, response.status === 429 ? 429 : 502, { error: 'ZHIHU_UPSTREAM_ERROR' })
    const payload = await response.json()
    if (Number(payload.Code) !== 0) return sendJson(res, 502, { error: 'ZHIHU_API_ERROR', code: payload.Code })
    const items = normalizeZhihuItems(payload.Data?.Items)
    zhihuCache.set(key, { items, expiresAt: now() + 86400_000 })
    return sendJson(res, 200, { items, cached: false })
  } catch {
    return sendJson(res, 502, { error: 'ZHIHU_UPSTREAM_ERROR' })
  }
}

/* ---------------- static files ---------------- */

async function serveStatic(req, res, pathname) {
  if (!existsSync(DIST)) {
    return sendJson(res, 503, { error: 'DIST_NOT_BUILT', hint: 'Run npm --prefix web-app run build first.' })
  }
  const decoded = decodeURIComponent(pathname.split('?')[0])
  const target = normalize(join(DIST, decoded))
  if (!target.startsWith(DIST)) return sendJson(res, 403, { error: 'FORBIDDEN' })

  // 必须区分「文件」与「目录」：/ 和 /assets 会解析到目录，
  // 直接 createReadStream 目录会抛 EISDIR 并让整个进程退出。
  const isFile = (candidate) => {
    try {
      return statSync(candidate).isFile()
    } catch {
      return false
    }
  }

  // 只有「看起来是前端路由」的请求才回退到 index.html。
  // 带扩展名的请求（/assets/xxx.js、/logo.png）缺失时必须 404：
  // 否则浏览器在 nosniff 下报 MIME 错误，把「资源没发上去」伪装成「页面脚本坏了」。
  const hasFile = isFile(target)
  const requestedExt = extname(target).toLowerCase()
  const isPageRequest = !requestedExt || requestedExt === '.html'
  if (!hasFile && !isPageRequest) {
    return sendJson(res, 404, { error: 'NOT_FOUND' })
  }

  const filePath = hasFile ? target : join(DIST, 'index.html')
  if (!isFile(filePath)) {
    return sendJson(res, 503, { error: 'DIST_NOT_BUILT', hint: 'Run npm --prefix web-app run build first.' })
  }
  const type = MIME[extname(filePath).toLowerCase()] || 'application/octet-stream'
  const isHtml = type.startsWith('text/html')
  res.writeHead(200, {
    'Content-Type': type,
    'Cache-Control': isHtml ? 'no-cache' : 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  })
  const stream = createReadStream(filePath)
  stream.on('error', () => {
    // 读取中途失败时不要把进程带崩，尽力返回 500。
    if (!res.headersSent) sendJson(res, 500, { error: 'READ_FAILED' })
    else res.destroy()
  })
  stream.pipe(res)
}

/* ---------------- server ---------------- */

export function createAppServer({
  env = process.env,
  fetchImpl = globalThis.fetch,
  now = Date.now,
  quota = createQuotaStore({ file: env.QUOTA_FILE || QUOTA_FILE, total: Number(env.DEMO_AI_TOTAL_REQUESTS || DEFAULT_TOTAL_REQUESTS) }),
  serveFrontend = true,
} = {}) {
  return createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost')

    if (url.pathname === '/api/health') {
      const config = aiConfig(env)
      return sendJson(res, 200, {
        ok: true,
        ai: config.key ? 'configured' : 'unconfigured',
        zhihu: zhihuSecret(env) ? 'configured' : 'unconfigured',
      })
    }

    if (url.pathname === '/api/ai/quota') {
      return sendJson(res, 200, { quota: await quota.snapshot() })
    }

    if (url.pathname === '/api/ai/chat') {
      if (req.method !== 'POST') return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED' })
      return handleAiChat(req, res, { env, fetchImpl, quota })
    }

    if (url.pathname === '/api/ai/test') {
      if (req.method !== 'POST') return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED' })
      return handleAiTest(req, res, { fetchImpl })
    }

    if (url.pathname === '/api/zhihu/search') {
      if (req.method !== 'GET') return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED' })
      return handleZhihuSearch(req, res, { env, fetchImpl, now, query: url.searchParams.get('q') })
    }

    if (url.pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'NOT_FOUND' })

    if (!serveFrontend) return sendJson(res, 404, { error: 'NOT_FOUND' })
    return serveStatic(req, res, url.pathname)
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 8080)
  createAppServer().listen(port, '0.0.0.0', () => {
    console.log(`Kanshan server listening on :${port}`)
  })
}
