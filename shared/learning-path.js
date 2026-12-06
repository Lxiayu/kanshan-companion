export const LEARNING_STAGES = [
  {
    id: 'ai-basics',
    order: 1,
    level: 'L1',
    title: 'AI 小白',
    subtitle: '先认识 AI，再相信它',
    summary: '从一次真实提问开始，理解 AI 能做什么、为什么会出错，以及怎样判断它的回答是否值得相信。你会练习提示词、上下文、幻觉与事实核验，不背术语，而是把一次回答变得可靠。先学会问对问题，再学会检查答案；遇到不确定的信息，知道该找哪个来源确认。',
    goals: ['说清任务与背景', '识别幻觉并核验', '用上下文改善回答'],
    lessons: ['能力与边界', '提示词基础', '上下文', '核验习惯'],
    questions: ['你能用一句话说出 AI 擅长与不擅长的事情吗？', '为什么同一个问题换一种背景描述，答案会不同？', '看到 AI 给出的确定答案，你会怎样核验？', '如果 AI 承认不知道，这算缺点还是可靠的表现？'],
    cards: [
      { front: '为什么 AI 的回答需要核验？', back: '模型会生成看似合理的文本，但流畅不等于事实正确；关键事实应回到可靠来源确认。', concept: '幻觉与核验' },
      { front: '上下文在提示词中起什么作用？', back: '上下文提供目标、背景、约束与示例，帮助模型理解当前任务并减少歧义。', concept: '上下文' },
      { front: '一个清晰的提示词至少应包含什么？', back: '任务目标、必要背景、输出要求与判断标准；复杂任务再补示例。', concept: '提示词' },
    ],
    accent: 'sage',
    previewable: true,
    nodes: [
      { id: 'ai-basics', title: '能力与边界', objective: '说清 AI 擅长什么、不擅长什么，并能各举一个真实例子。', keyConcepts: ['能力边界', '生成式模型', '适用场景'] },
      { id: 'ai-basics--prompt', title: '提示词基础', objective: '把一句模糊需求改写成包含目标、背景、输出要求的指令。', keyConcepts: ['任务目标', '输出格式', '约束条件'] },
      { id: 'ai-basics--context-hallucination', title: '上下文与幻觉核验', objective: '用上下文减少歧义，并对关键事实回到来源核验。', keyConcepts: ['上下文', '幻觉', '事实核验'] },
    ],
  },
  {
    id: 'clear-instructions',
    order: 2,
    level: 'L2',
    title: 'AI 上手',
    subtitle: '把任务说清楚',
    summary: '好结果往往从好指令开始。这一站把模糊需求拆成目标、约束、示例与判断标准，再用一次小迭代打磨输出。你会在真实任务里学会给反馈，而不是反复碰运气。每次只调整一个关键条件，观察结果怎样变化，逐渐建立自己的提示词与评估方法。',
    goals: ['写清目标与约束', '给一个有效示例', '按标准评估与迭代'],
    lessons: ['指令结构', '少样本示例', '输出格式', '迭代评估'],
    questions: ['模糊的“帮我写个总结”缺了哪些关键信息？', '一个示例为什么能比三段解释更有效？', '怎样判断一次输出是否真的更好？', '如果结果不对，你会先改提示词还是先改判断标准？'],
    cards: [
      { front: '清晰指令的四要素是什么？', back: '目标、背景、约束、输出格式；再加入可验证的判断标准。', concept: '指令结构' },
      { front: '少样本示例的作用是什么？', back: '用具体输入输出展示期望风格与结构，比抽象描述更稳定。', concept: '少样本示例' },
      { front: '迭代评估应该先明确什么？', back: '先明确什么算好结果，再针对单一变量调整并比较。', concept: '迭代评估' },
    ],
    accent: 'clay',
    previewable: true,
    nodes: [
      { id: 'clear-instructions', title: '指令结构', objective: '写出包含目标、约束、输出格式的完整指令。', keyConcepts: ['指令结构', '约束', '输出格式'] },
      { id: 'clear-instructions--fewshot', title: '少样本示例', objective: '用一个输入输出示例稳定输出风格与结构。', keyConcepts: ['少样本', '示例设计', '风格控制'] },
      { id: 'clear-instructions--iterate', title: '迭代与评估', objective: '先定义判断标准，再针对单一变量迭代并比较。', keyConcepts: ['判断标准', '单变量迭代', '输出评估'] },
    ],
  },
  {
    id: 'rag-workflows',
    order: 3,
    level: 'L3',
    title: 'AI 进阶',
    subtitle: '让 AI 接入资料与工具',
    summary: '当任务超出模型记忆，就需要给它资料和行动能力。你会了解检索增强生成如何减少凭空作答，如何让模型调用工具，以及怎样把多个步骤组织成可追踪的工作流。重点是让每个结论都能回到来源，让每个动作都有明确边界，并在失败时知道怎样定位问题。',
    goals: ['理解检索与引用', '设计一次工具调用', '串联多步工作流'],
    lessons: ['RAG 检索', '来源引用', '工具调用', '工作流'],
    questions: ['为什么只靠模型记忆无法回答公司内部问题？', 'RAG 检索结果为什么要带来源？', '工具调用和直接让模型编答案有什么区别？', '一个多步工作流最值得设置哪些检查点？'],
    cards: [
      { front: 'RAG 的基本流程是什么？', back: '检索相关资料，把资料与问题一起交给模型生成，并保留来源供核验。', concept: 'RAG' },
      { front: '工具调用为什么需要边界？', back: '工具会改变外部状态，应限制参数、权限、危险操作与人工确认。', concept: '工具调用' },
      { front: '工作流中的检查点解决什么问题？', back: '把长任务拆成可观察步骤，及早发现错误并支持恢复。', concept: '工作流' },
    ],
    accent: 'ochre',
    previewable: true,
    nodes: [
      { id: 'rag-workflows', title: 'RAG 检索', objective: '检索相关资料再生成，并保留来源供核验。', keyConcepts: ['检索', '相关性', '来源引用'] },
      { id: 'rag-workflows--tools', title: '工具调用', objective: '为工具调用设置参数、权限与确认边界。', keyConcepts: ['工具调用', '参数约束', '权限边界'] },
      { id: 'rag-workflows--pipeline', title: '多步工作流', objective: '把长任务拆成可观察步骤并设置检查点。', keyConcepts: ['工作流', '检查点', '失败恢复'] },
    ],
  },
  {
    id: 'agent-systems',
    order: 4,
    level: 'L4',
    title: 'AI 大师',
    subtitle: '设计可靠的智能体',
    summary: '从会回答，到能完成任务，中间还隔着目标拆解、权限边界和效果评估。你会用一个学习助手案例，理解智能体如何规划、执行与复盘，并建立不依赖感觉的评价体系。先定义什么算成功，再观察任务轨迹，最后用人工检查兜住自动化可能带来的风险。',
    goals: ['拆解智能体任务', '设置权限与人工检查', '建立可重复评估'],
    lessons: ['Agent 规划', '自动化边界', '失败恢复', '评估体系'],
    questions: ['Agent 和一次普通问答最大的区别是什么？', '哪些步骤可以自动化，哪些必须保留人工确认？', '任务失败后，系统应该恢复还是重新规划？', '怎样用可重复的评估证明 Agent 真的变好了？'],
    cards: [
      { front: 'Agent 的核心循环是什么？', back: '理解目标、规划步骤、调用工具、观察结果、调整计划，直到完成或请求帮助。', concept: 'Agent' },
      { front: '自动化的安全边界包括什么？', back: '最小权限、危险操作确认、输入校验、日志审计与可撤销设计。', concept: '自动化边界' },
      { front: '为什么 Agent 需要评估体系？', back: '单次成功不代表稳定；需要固定任务集、成功标准与失败分类来持续比较。', concept: '评估体系' },
    ],
    accent: 'plum',
    previewable: true,
    nodes: [
      { id: 'agent-systems', title: 'Agent 规划', objective: '理解智能体的规划、执行与观察循环。', keyConcepts: ['规划', '执行', '观察'] },
      { id: 'agent-systems--boundaries', title: '自动化边界', objective: '设置最小权限、危险操作确认与可撤销设计。', keyConcepts: ['最小权限', '人工确认', '可撤销'] },
      { id: 'agent-systems--eval', title: '评估体系', objective: '用固定任务集与成功标准持续比较版本。', keyConcepts: ['评估集', '成功标准', '失败分类'] },
    ],
  },
]

export function getLearningStage(stageId) {
  return LEARNING_STAGES.find((stage) => stage.id === stageId) || LEARNING_STAGES[0]
}

export function resolveLearningStage({ completedStages = [], understanding = {} } = {}) {
  const completed = new Set(completedStages)
  for (let index = 0; index < LEARNING_STAGES.length - 1; index += 1) {
    const stage = LEARNING_STAGES[index]
    if (!completed.has(stage.id)) return stage
    if (Number(understanding[stage.id] || 0) < 0.6) return stage
  }
  return LEARNING_STAGES.at(-1)
}
