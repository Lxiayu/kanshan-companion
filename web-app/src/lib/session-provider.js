// 评委自定义 AI Provider（仅本次会话内存，不写入 localStorage、不发送到除 /api/ai/chat 之外的任何地方）
let sessionProvider = null

export function getSessionProvider() {
  return sessionProvider
}

export function setSessionProvider(provider) {
  const apiKey = String(provider?.apiKey || '').trim()
  const baseUrl = String(provider?.baseUrl || '').trim()
  const model = String(provider?.model || '').trim()
  if (!apiKey || !/^https?:\/\//i.test(baseUrl) || !model) {
    sessionProvider = null
    return null
  }
  const temperature = Number(provider?.temperature)
  const reasoningEffort = ['off', 'low', 'high', 'max'].includes(provider?.reasoningEffort) ? provider.reasoningEffort : 'off'
  sessionProvider = {
    apiKey: apiKey.slice(0, 200),
    baseUrl: baseUrl.slice(0, 300),
    model: model.slice(0, 120),
    ...(Number.isFinite(temperature) ? { temperature: Math.min(2, Math.max(0, temperature)) } : {}),
    reasoningEffort,
  }
  return sessionProvider
}

export function clearSessionProvider() {
  sessionProvider = null
}

export function describeProvider(provider = sessionProvider) {
  if (!provider) return { active: false, baseUrl: '', model: '', reasoningEffort: 'off' }
  let host
  try { host = new URL(provider.baseUrl).host } catch { host = provider.baseUrl }
  return { active: true, baseUrl: host, model: provider.model, reasoningEffort: provider.reasoningEffort || 'off' }
}
