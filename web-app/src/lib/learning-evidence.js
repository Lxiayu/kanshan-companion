// 学习证据引擎：诊断、迁移、校准、新鲜度与目标编译的纯逻辑。
// 设计原则：不根据“看起来像懂了”下结论；所有判断都附带验证问题或证据等级。

export const EVIDENCE_LEVELS = ['none', 'recall', 'explain', 'apply', 'transfer']

export const EVIDENCE_TYPES = ['explain', 'example', 'compare', 'transfer']

const VOLATILITY_RULES = {
  fast: { agingDays: 30, staleDays: 60, label: '快速变化' },
  medium: { agingDays: 45, staleDays: 120, label: '稳步演进' },
  stable: { agingDays: 240, staleDays: 365, label: '相对稳定' },
}

const GENERIC_TRANSFER = (label) => ({
  near: `用${label}解释一个你最近遇到的真实问题。`,
  far: `把${label}迁移到一个与学习材料完全不同的场景，并说明为什么仍然适用。`,
  boundary: `给出一个${label}不再适用的反例，并说明它的边界条件。`,
})

export const conceptCatalog = [
  {
    id: 'context',
    label: '上下文',
    domain: 'AI 基础',
    volatility: 'medium',
    summary: '上下文是任务之外的背景、限制、资料与示例；提示词是任务说明，两者不是同一个东西。',
    misconceptions: [
      {
        id: 'prompt-context-conflation',
        label: '把提示词等同于上下文',
        patterns: [/上下文.{0,6}(就是|等于|即).{0,6}提示词/, /提示词.{0,6}(就是|等于|即).{0,6}上下文/],
        correction: '提示词说明要做什么；上下文提供判断所需的背景、限制、资料与示例。',
        probe: '如果只把提示词写得更长，但不提供任何背景资料，模型凭什么知道你的具体情况？',
      },
      {
        id: 'context-is-length',
        label: '把上下文长度当成上下文质量',
        patterns: [/写长.{0,10}(就|等于).{0,8}上下文/, /字数越多.{0,8}(越|就).{0,6}好/],
        correction: '上下文的价值在于相关性与约束，不是字数。无关内容会稀释重点。',
        probe: '如果塞进十页无关资料，模型更容易抓住重点还是更容易跑偏？',
      },
    ],
    verificationProbe: '请举一个“提示词相同、上下文不同，结果完全不同”的例子。',
    transfer: {
      near: '同一个任务，分别在没有背景和有背景的情况下问 AI，比较两次输出差异。',
      far: '把这套“任务 + 背景 + 约束”的结构用到一次工作汇报或邮件写作中。',
      boundary: '什么情况下上下文越少反而越好？给出一个具体场景。',
    },
  },
  {
    id: 'rag',
    label: 'RAG',
    domain: 'AI 进阶',
    volatility: 'fast',
    summary: 'RAG 先检索相关资料，再让模型基于资料回答，并保留来源供核验。',
    misconceptions: [
      {
        id: 'rag-is-stuffing',
        label: '把 RAG 理解成把所有资料塞给模型',
        patterns: [/所有(资料|文档).{0,8}(塞|放|丢)/, /RAG.{0,6}(就是|等于).{0,6}(塞|喂)/],
        correction: 'RAG 的关键是检索相关性，而不是把全部资料堆进上下文。',
        probe: '如果资料库有一万份文档，全部塞进去会发生什么？',
      },
      {
        id: 'rag-no-citation',
        label: '忽略来源与引用',
        patterns: [/不需要.{0,6}(来源|引用)/, /RAG.{0,10}(不用|不需要).{0,6}(来源|引用)/],
        correction: '没有来源的 RAG 无法核验，也无法定位检索错误。',
        probe: '如果答案错了，没有来源时你如何判断是检索错了还是生成错了？',
      },
    ],
    verificationProbe: '请描述一次检索结果不相关时，你会怎样定位问题。',
    transfer: {
      near: '给自己的笔记库设计一个最小检索流程。',
      far: '把 RAG 思路迁移到客服知识库，说明检索粒度如何选择。',
      boundary: '哪些问题不适合用 RAG 回答？给出两个例子。',
    },
  },
  {
    id: 'prompt',
    label: '提示词',
    domain: 'AI 基础',
    volatility: 'medium',
    summary: '清晰提示词包含目标、背景、约束、输出要求与判断标准。',
    misconceptions: [
      {
        id: 'prompt-is-magic-words',
        label: '把提示词当成咒语',
        patterns: [/提示词.{0,8}(秘诀|咒语|神奇)/, /只要.{0,6}(说|写).{0,6}(请|帮我).{0,4}就(行|可以)/],
        correction: '提示词的效果来自明确约束与可验证标准，而不是固定句式。',
        probe: '同样的句式换一个任务，为什么效果会差很多？',
      },
    ],
    verificationProbe: '把“帮我总结一下”改写成包含目标、约束和判断标准的指令。',
    transfer: {
      near: '用一个真实任务写出包含四要素的提示词，并对比改进前后输出。',
      far: '把这套结构化表达迁移到给同事布置任务。',
      boundary: '什么任务不适合写很长的提示词？',
    },
  },
  {
    id: 'evaluation',
    label: '评估与迭代',
    domain: 'AI 大师',
    volatility: 'medium',
    summary: '先定义什么算成功，再针对单一变量调整并比较。',
    misconceptions: [
      {
        id: 'eval-by-feeling',
        label: '只凭感觉判断输出变好',
        patterns: [/感觉.{0,6}(更好|不错).{0,6}(就|说明)/, /看起来.{0,6}(更好|对).{0,6}(就|说明)/],
        correction: '没有固定判断标准时，单次“看起来更好”无法证明系统变好。',
        probe: '如果换一个评委，他会不会得出相反结论？你的标准能复现吗？',
      },
    ],
    verificationProbe: '为一个真实任务写出三条可检查的成功标准。',
    transfer: {
      near: '给同一任务的两个版本输出打分，并说明评分依据。',
      far: '把评估表迁移到一次课程作业或工作交付的验收。',
      boundary: '哪些质量维度难以用固定标准衡量？如何处理？',
    },
  },
  {
    id: 'agent',
    label: '智能体边界',
    domain: 'AI 大师',
    volatility: 'fast',
    summary: '智能体需要目标拆解、工具权限、人工确认与可追踪评估。',
    misconceptions: [
      {
        id: 'agent-fully-autonomous',
        label: '认为智能体可以完全自主',
        patterns: [/完全(自动|自主).{0,8}(不需要|不用).{0,6}(人|确认)/, /智能体.{0,8}(什么都能|全能)/],
        correction: '高风险动作需要最小权限、人工确认与可撤销设计。',
        probe: '如果智能体误删了重要文件，系统靠什么恢复？',
      },
    ],
    verificationProbe: '列出你的智能体设计中三个必须人工确认的节点。',
    transfer: {
      near: '为一个自动化流程画出权限边界。',
      far: '把“最小权限 + 人工确认”迁移到团队协作工具配置。',
      boundary: '哪些任务即使技术可行也不应该完全自动化？',
    },
  },
]

const conceptById = new Map(conceptCatalog.map((concept) => [concept.id, concept]))

export function getConcept(conceptId) {
  return conceptById.get(conceptId) || null
}

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

export function diagnoseUnderstanding({ conceptId, text } = {}) {
  const concept = getConcept(conceptId)
  const answer = normalizeText(text)
  if (!concept || !answer) {
    return {
      conceptId: conceptId || null,
      verdict: 'insufficient',
      evidenceLevel: 'none',
      signals: [],
      verificationProbe: concept?.verificationProbe || '',
      note: concept ? '还没有足够内容用于判断。' : '未知概念，无法诊断。',
    }
  }
  if (answer.length < 8) {
    return {
      conceptId,
      verdict: 'insufficient',
      evidenceLevel: 'none',
      signals: [],
      verificationProbe: concept.verificationProbe,
      note: '回答过短，先补充你自己的解释。',
    }
  }

  const signals = concept.misconceptions
    .filter((misconception) => misconception.patterns.some((pattern) => pattern.test(answer)))
    .map((misconception) => ({
      id: misconception.id,
      label: misconception.label,
      correction: misconception.correction,
      probe: misconception.probe,
      verificationRequired: true,
    }))

  if (signals.length > 0) {
    return {
      conceptId,
      verdict: 'needs-verification',
      evidenceLevel: 'recall',
      signals,
      verificationProbe: signals[0].probe || concept.verificationProbe,
      note: '发现了可能的认知缺口；先回答验证问题，再决定是否算掌握。',
    }
  }

  return {
    conceptId,
    verdict: 'likely-understood',
    evidenceLevel: 'explain',
    signals: [],
    verificationProbe: concept.verificationProbe,
    note: '当前解释没有发现明显混淆；还需要一次迁移任务才能确认掌握。',
  }
}

export function buildTransferTasks({ conceptId, conceptLabel } = {}) {
  const concept = getConcept(conceptId)
  const label = concept?.label || normalizeText(conceptLabel) || '这个概念'
  const prompts = concept?.transfer || GENERIC_TRANSFER(label)
  return [
    { kind: 'near', title: '近迁移', prompt: prompts.near, evidenceRequired: 'example' },
    { kind: 'far', title: '远迁移', prompt: prompts.far, evidenceRequired: 'transfer' },
    { kind: 'boundary', title: '边界测试', prompt: prompts.boundary, evidenceRequired: 'compare' },
  ]
}

function normalizeSample(sample) {
  if (!sample || typeof sample !== 'object') return null
  const predicted = Number(sample.predicted)
  const actual = Number(sample.actual)
  if (!Number.isFinite(predicted) || !Number.isFinite(actual)) return null
  const concept = normalizeText(sample.concept) || '未分组'
  return { concept, predicted: Math.min(1, Math.max(0, predicted)), actual: Math.min(1, Math.max(0, actual)) }
}

export function buildCalibrationReport(samples = []) {
  const normalized = (Array.isArray(samples) ? samples : []).map(normalizeSample).filter(Boolean)
  if (normalized.length === 0) {
    return { total: 0, verdict: 'insufficient', overconfidence: 0, underconfidence: 0, byConcept: [], note: '还没有足够的预测与结果样本。' }
  }

  const groups = new Map()
  for (const sample of normalized) {
    if (!groups.has(sample.concept)) groups.set(sample.concept, [])
    groups.get(sample.concept).push(sample)
  }

  const byConcept = [...groups.entries()].map(([concept, items]) => {
    const predicted = items.reduce((sum, item) => sum + item.predicted, 0) / items.length
    const actual = items.reduce((sum, item) => sum + item.actual, 0) / items.length
    const gap = predicted - actual
    const flag = gap > 0.15 ? 'overconfident' : gap < -0.15 ? 'underconfident' : 'aligned'
    return {
      concept,
      samples: items.length,
      predicted: Math.round(predicted * 100),
      actual: Math.round(actual * 100),
      gap: Math.round(gap * 100),
      flag,
    }
  })

  const positiveGaps = normalized.map((sample) => sample.predicted - sample.actual).filter((gap) => gap > 0)
  const negativeGaps = normalized.map((sample) => sample.actual - sample.predicted).filter((gap) => gap > 0)
  const overconfidence = positiveGaps.length ? positiveGaps.reduce((sum, gap) => sum + gap, 0) / positiveGaps.length : 0
  const underconfidence = negativeGaps.length ? negativeGaps.reduce((sum, gap) => sum + gap, 0) / negativeGaps.length : 0

  return {
    total: normalized.length,
    verdict: byConcept.some((item) => item.flag === 'overconfident') ? 'has-overconfidence' : 'aligned',
    overconfidence: Math.round(overconfidence * 100),
    underconfidence: Math.round(underconfidence * 100),
    byConcept,
    note: '信心与表现差距超过 15 个百分点时会被标记。',
  }
}

function toTime(value) {
  if (!value) return null
  const time = new Date(value).getTime()
  return Number.isFinite(time) ? time : null
}

export function assessFreshness({ learnedAt, volatility = 'medium' } = {}, now = new Date()) {
  const learned = toTime(learnedAt)
  const rules = VOLATILITY_RULES[volatility] || VOLATILITY_RULES.medium
  if (learned === null) {
    return { level: 'unknown', ageDays: null, nextCheckAt: null, volatility, label: rules.label }
  }
  const ageDays = Math.max(0, Math.floor((new Date(now).getTime() - learned) / 86400000))
  const level = ageDays >= rules.staleDays ? 'stale' : ageDays >= rules.agingDays ? 'aging' : 'fresh'
  const nextCheckAt = new Date(learned + rules.agingDays * 86400000).toISOString()
  return { level, ageDays, nextCheckAt, volatility, label: rules.label }
}

const GOAL_TEMPLATES = [
  {
    id: 'build-ai-app',
    match: (goal) => /AI|人工智能|大模型|智能体/i.test(goal) && /(做|搭建|开发|应用|产品|项目|App)/i.test(goal),
    capabilities: [
      { id: 'problem-framing', title: '需求拆解与问题定义', diagnosticQuestion: '你能把这个目标拆成三个可验证的用户问题吗？', prerequisites: [] },
      { id: 'model-boundaries', title: '模型能力与边界', diagnosticQuestion: '哪些环节必须由模型完成，哪些应该由确定性代码完成？', prerequisites: ['problem-framing'] },
      { id: 'prompt-context', title: '提示词与上下文设计', diagnosticQuestion: '你会给模型哪些背景、约束和示例？', prerequisites: ['model-boundaries'] },
      { id: 'rag-tools', title: '检索与工具接入', diagnosticQuestion: '哪些结论必须回到来源核验？', prerequisites: ['prompt-context'] },
      { id: 'evaluation', title: '评估与迭代', diagnosticQuestion: '你如何证明这一版比上一版更好？', prerequisites: ['rag-tools'] },
    ],
  },
  {
    id: 'exam',
    match: (goal) => /考试|考证|软考|考研|证书|备考/.test(goal),
    capabilities: [
      { id: 'syllabus-map', title: '考纲与题型地图', diagnosticQuestion: '你能列出高频题型与对应知识点吗？', prerequisites: [] },
      { id: 'weakness-diagnosis', title: '薄弱点诊断', diagnosticQuestion: '最近三次错题分别暴露了哪个知识缺口？', prerequisites: ['syllabus-map'] },
      { id: 'timed-practice', title: '限时练习与复盘', diagnosticQuestion: '你在时间压力下最容易丢哪类分？', prerequisites: ['weakness-diagnosis'] },
      { id: 'retention', title: '长期保持', diagnosticQuestion: '哪些内容一周后仍然能独立做对？', prerequisites: ['timed-practice'] },
    ],
  },
  {
    id: 'career-transition',
    match: (goal) => /转行|求职|面试|职业|产品经理|前端|后端/.test(goal),
    capabilities: [
      { id: 'role-map', title: '目标岗位能力地图', diagnosticQuestion: '目标岗位每天都在解决什么问题？', prerequisites: [] },
      { id: 'portfolio', title: '可展示的作品证据', diagnosticQuestion: '你有一个能证明能力的真实作品吗？', prerequisites: ['role-map'] },
      { id: 'interview', title: '表达与追问应对', diagnosticQuestion: '你能用三句话讲清一个项目的取舍吗？', prerequisites: ['portfolio'] },
      { id: 'feedback-loop', title: '外部反馈与迭代', diagnosticQuestion: '谁能为你的作品提供真实反馈？', prerequisites: ['interview'] },
    ],
  },
  {
    id: 'generic',
    match: () => true,
    capabilities: [
      { id: 'goal-clarify', title: '目标澄清', diagnosticQuestion: '学会之后，你能做出什么以前做不到的事？', prerequisites: [] },
      { id: 'core-concepts', title: '核心概念与边界', diagnosticQuestion: '这个领域最容易被误解的三个概念是什么？', prerequisites: ['goal-clarify'] },
      { id: 'deliberate-practice', title: '刻意练习', diagnosticQuestion: '你会用哪个小任务检验自己真的会了？', prerequisites: ['core-concepts'] },
      { id: 'feedback', title: '反馈与复盘', diagnosticQuestion: '你如何区分“熟悉”与“掌握”？', prerequisites: ['deliberate-practice'] },
    ],
  },
]

export function compileLearningGoal({ goal } = {}) {
  const text = normalizeText(goal)
  const template = GOAL_TEMPLATES.find((item) => item.match(text)) || GOAL_TEMPLATES.at(-1)
  return {
    goal: text,
    matchedTemplate: template.id,
    capabilities: template.capabilities.map((capability) => ({ ...capability, prerequisites: [...capability.prerequisites] })),
    note: text ? '这是能力骨架，不是课程表；先用诊断问题确认缺口。' : '先写下一个真实目标，再编译能力骨架。',
  }
}

export function summarizeEvidence(records = []) {
  const items = (Array.isArray(records) ? records : []).filter((record) => record && EVIDENCE_TYPES.includes(record.type))
  const byType = Object.fromEntries(EVIDENCE_TYPES.map((type) => [type, 0]))
  for (const item of items) byType[item.type] += 1
  const coverage = Math.round((EVIDENCE_TYPES.filter((type) => byType[type] > 0).length / EVIDENCE_TYPES.length) * 100)
  const weakestType = EVIDENCE_TYPES.reduce((weakest, type) => (byType[type] < byType[weakest] ? type : weakest), EVIDENCE_TYPES[0])
  return {
    total: items.length,
    byType,
    coverage,
    weakestType,
    strongCount: items.filter((item) => item.quality === 'good').length,
    note: items.length === 0 ? '还没有证据记录。' : `当前最薄弱的证据类型是「${weakestType}」。`,
  }
}
