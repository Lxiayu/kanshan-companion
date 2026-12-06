import { createDemoTurn, validateAiTurn } from '../../../shared/socratic-domain.js'

export function parseJsonPayload(payload) {
  if (payload && typeof payload === 'object') return payload
  if (typeof payload !== 'string') return null
  const cleaned = payload.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  try {
    return JSON.parse(cleaned)
  } catch {
    return null
  }
}

export function createHttpProvider({ url, fetchImpl = globalThis.fetch, headers = {}, timeoutMs = 8000 }) {
  const parsed = new URL(url)
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('AI provider URL must use HTTP(S)')
  return async ({ stage, answer, turnIndex }) => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), Math.max(100, Number(timeoutMs) || 8000))
    try {
      const response = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ stage, answer, turnIndex, contract: 'kanshan-socratic-v1' }),
        signal: controller.signal,
      })
      if (!response.ok) throw new Error(`AI provider HTTP ${response.status}`)
      return await response.json()
    } finally {
      clearTimeout(timer)
    }
  }
}

export async function generateSocraticTurn({ stage = 'ai-basics', questions = null, answer = '', turnIndex = 0, provider = null } = {}) {
  if (typeof provider !== 'function') {
    return { turn: createDemoTurn({ stage, questions, answer, turnIndex }), source: 'demo', degraded: false, aiError: null }
  }

  let lastError = null
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const payload = parseJsonPayload(await provider({ stage, answer, turnIndex }))
      const turn = validateAiTurn(payload, answer)
      if (!turn) throw new Error('invalid AI contract')
      return { turn, source: 'ai', degraded: false, aiError: null }
    } catch (error) {
      lastError = error
      // 额度耗尽或未配置属于确定性失败：不重试，直接降级。
      if (['DEMO_QUOTA_EXHAUSTED', 'DEMO_AI_NOT_CONFIGURED', 'DEMO_AI_RATE_LIMITED'].includes(error?.code)) break
    }
  }
  return { turn: createDemoTurn({ stage, questions, answer, turnIndex }), source: 'demo', degraded: true, aiError: lastError?.code || 'AI_UNAVAILABLE' }
}
