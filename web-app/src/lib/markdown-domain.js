// Adapted from Curator: frontend/src/lib/markdown-domain.js
const SAFE_URL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:'])

export const getMarkdownCodeLanguage = (className = '') => {
  const match = String(className).match(/(?:^|\s)language-([^\s]+)/)
  return match?.[1] || 'text'
}

export const safeMarkdownUrl = (url = '') => {
  const value = String(url || '').trim()
  if (!value) return ''
  if (value.startsWith('/') || value.startsWith('#')) return value

  try {
    const parsed = new URL(value)
    return SAFE_URL_PROTOCOLS.has(parsed.protocol) ? value : ''
  } catch {
    return ''
  }
}
