// 演示 AI 客户端：同源 /api/ai/*，密钥始终只在服务端。
const QUOTA_CACHE_KEY = 'kanshan-demo-ai-quota'

export const DEMO_AI_ENABLED = typeof window !== 'undefined'

export async function fetchDemoQuota() {
  try {
    const response = await fetch('/api/ai/quota', { headers: { Accept: 'application/json' } })
    if (!response.ok) return null
    const data = await response.json()
    if (!data?.quota || !Number.isFinite(Number(data.quota.total))) return null
    const quota = {
      total: Number(data.quota.total),
      used: Number(data.quota.used) || 0,
      remaining: Number(data.quota.remaining) || 0,
      available: true,
    }
    try { localStorage.setItem(QUOTA_CACHE_KEY, JSON.stringify(quota)) } catch { /* ignore */ }
    return quota
  } catch {
    return null
  }
}

export function readCachedQuota() {
  try {
    const raw = JSON.parse(localStorage.getItem(QUOTA_CACHE_KEY) || 'null')
    if (!raw || !Number.isFinite(Number(raw.total))) return null
    return { ...raw, available: false }
  } catch {
    return null
  }
}

export async function requestDemoAiTurn({ stage, answer, turnIndex, provider = null }) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 25000)
  try {
    const response = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage, answer, turnIndex, contract: 'kanshan-socratic-v1', ...(provider ? { provider } : {}) }),
      signal: controller.signal,
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) {
      const error = new Error(data?.error || `DEMO_AI_HTTP_${response.status}`)
      error.code = data?.error || 'DEMO_AI_ERROR'
      error.quota = data?.quota || null
      throw error
    }
    if (data?.quota) {
      try { localStorage.setItem(QUOTA_CACHE_KEY, JSON.stringify({ ...data.quota, available: true })) } catch { /* ignore */ }
    }
    return { ...data, quota: data?.quota || null }
  } catch (error) {
    if (error?.name === 'AbortError') {
      const timeoutError = new Error('DEMO_AI_TIMEOUT')
      timeoutError.code = 'DEMO_AI_TIMEOUT'
      throw timeoutError
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}
