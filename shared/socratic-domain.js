import { getLearningStage } from './learning-path.js'

const KEYWORDS = ['因为', '所以', '例如', '比如', '上下文', '核验', '来源', '提示', '约束', '目标', '评估', '工具', '检索', '权限', '风险']

function firstQuestion(content) {
  const text = String(content || '').trim()
  const match = text.match(/^.*?[？?]/s)
  return match ? match[0] : text
}

export function createDemoTurn({ stage = 'ai-basics', questions: customQuestions = null, turnIndex = 0, answer = '' } = {}) {
  const stageInfo = getLearningStage(stage)
  const questions = Array.isArray(customQuestions) && customQuestions.length ? customQuestions : stageInfo.questions
  const question = questions[Math.max(0, Number(turnIndex) || 0) % questions.length]
  const cleanAnswer = String(answer || '').trim()
  const hits = KEYWORDS.filter((keyword) => cleanAnswer.includes(keyword)).length
  const quality = !cleanAnswer ? 'weak' : hits >= 2 ? 'good' : 'partial'
  const understandingLevel = Math.min(1, 0.2 + Math.max(0, Number(turnIndex) || 0) * 0.12 + (quality === 'good' ? 0.36 : quality === 'partial' ? 0.18 : 0))
  return {
    content: question,
    understandingLevel,
    shouldAdvance: understandingLevel >= 0.6,
    feedback: quality === 'good' ? '你把自己的理解说清楚了，而且给出了理由。' : quality === 'partial' ? '你已经说到一部分，再补一个例子或原因会更完整。' : '先试着说出一个原因，不用追求标准答案。',
    concepts: stageInfo.goals,
    evidence: { quote: quality === 'weak' ? '' : cleanAnswer, quality },
    source: 'demo',
  }
}

function normalizeUnderstanding(value) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return 0
  // 兼容模型输出 0-100 的百分制：2 表示 2%，而不是直接截断成 100%。
  const ratio = numeric > 1 ? numeric / 100 : numeric
  return Math.max(0, Math.min(1, ratio))
}

export function validateAiTurn(payload, answer = '') {
  if (!payload || typeof payload !== 'object') return null
  const content = firstQuestion(payload.content || payload.question)
  if (!content) return null
  const rawQuote = typeof payload.evidence?.quote === 'string' ? payload.evidence.quote.trim() : ''
  const quote = rawQuote && answer.includes(rawQuote) ? rawQuote : ''
  const quality = !quote ? 'weak' : ['weak', 'partial', 'good'].includes(payload.evidence?.quality) ? payload.evidence.quality : 'partial'
  const rawUnderstanding = normalizeUnderstanding(payload.understandingLevel)
  const understandingLevel = quote ? rawUnderstanding : Math.min(0.3, rawUnderstanding)
  return {
    content,
    understandingLevel,
    shouldAdvance: Boolean(quote) && quality !== 'weak' && (payload.shouldAdvance === true || understandingLevel >= 0.6),
    feedback: String(payload.feedback || '继续用自己的话说说看。').slice(0, 240),
    concepts: Array.isArray(payload.concepts) ? payload.concepts.map(String).slice(0, 6) : [],
    evidence: { quote, quality },
    source: 'ai',
  }
}
