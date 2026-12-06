// Adapted from Curator: frontend/src/pages/Reviews.jsx
import { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Button from '../components/ui/Button'
import MaterialIcon from '../components/icons/MaterialIcon'
import { useUser } from '../hooks/useUser'
import { reviewTasks, achievementChecker, learningContexts, learningSessions, roadmapStages } from '../lib/database'
import { buildPredictionCalibration, clampReviewIndex, isRecalledRating, resolveReviewAnswer, buildWrongBook, buildMasteryMap, MASTERY_STATES } from '../lib/review-domain'
import { resolveNextLearningNode } from '../lib/learning-domain'

const COGNITIVE_LEVELS = {
  recall: { label: '知识回忆', icon: 'psychology', color: 'text-blue-500', bgColor: 'bg-blue-500/10', borderColor: 'border-blue-500/30' },
  understanding: { label: '概念理解', icon: 'lightbulb', color: 'text-amber-500', bgColor: 'bg-amber-500/10', borderColor: 'border-amber-500/30' },
  application: { label: '知识应用', icon: 'build', color: 'text-green-500', bgColor: 'bg-green-500/10', borderColor: 'border-green-500/30' },
  analysis: { label: '分析推理', icon: 'analytics', color: 'text-purple-500', bgColor: 'bg-purple-500/10', borderColor: 'border-purple-500/30' },
}

const DIFFICULTY_LEVELS = {
  easy: { label: '简单', color: 'text-green-500', bgColor: 'bg-green-500/10', icon: 'sentiment_satisfied' },
  medium: { label: '中等', color: 'text-amber-500', bgColor: 'bg-amber-500/10', icon: 'sentiment_neutral' },
  hard: { label: '困难', color: 'text-red-500', bgColor: 'bg-red-500/10', icon: 'sentiment_dissatisfied' },
}

const MASTERY_LEVELS = {
  all: { label: '全部', icon: 'apps' },
  new: { label: '新任务', icon: 'fiber_new', color: 'text-blue-500' },
  learning: { label: '学习中', icon: 'school', color: 'text-amber-500' },
  review: { label: '复习中', icon: 'replay', color: 'text-green-500' },
  mastered: { label: '已掌握', icon: 'verified', color: 'text-purple-500' },
}

const getCurrentTimestamp = () => Date.now()

const formatIntervalText = (interval) => {
  if (!interval || interval <= 0) return '今日复习'
  if (interval === 1) return '1 天后复习'
  if (interval < 7) return `${interval} 天后复习`
  if (interval < 30) return `${Math.round(interval / 7)} 周后复习`
  return `${Math.round(interval / 30)} 月后复习`
}

// eslint-disable-next-line no-unused-vars
const formatDueDate = (isoString) => {
  if (!isoString) return ''
  const date = new Date(isoString)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const diffDays = Math.floor((target - today) / 86400000)

  if (diffDays <= 0) return '今天'
  if (diffDays === 1) return '明天'
  if (diffDays < 7) return `${diffDays} 天后`
  return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
}

const ratingButtons = [
  {
    key: 'again',
    label: '重来',
    sublabel: '立刻重新复习',
    icon: 'sentiment_dissatisfied',
    iconColor: 'text-error',
    borderColor: 'border-t-error/30',
    hoverBg: 'hover:bg-error-container/20',
  },
  {
    key: 'hard',
    label: '困难',
    sublabel: '稍后再次复习',
    icon: 'sentiment_neutral',
    iconColor: 'text-[#FF9800]',
    borderColor: 'border-t-[#FFC107]/30',
    hoverBg: 'hover:bg-[#FFF5D6]/30',
  },
  {
    key: 'good',
    label: '良好',
    sublabel: '明天再复习',
    icon: 'sentiment_satisfied',
    iconColor: 'text-tertiary-container',
    borderColor: 'border-t-tertiary-container/30',
    hoverBg: 'hover:bg-tertiary-container/10',
  },
  {
    key: 'easy',
    label: '简单',
    sublabel: '一周后再复习',
    icon: 'mood',
    iconColor: 'text-primary',
    borderColor: 'border-t-primary/30',
    hoverBg: 'hover:bg-primary/5',
  },
]

const toReviewCard = (review) => {
  const criteria = Array.isArray(review.criteria) && review.criteria.length > 0
    ? review.criteria
    : ['理解概念', '能够应用']

  return {
    id: review._id,
    question: review.prompt,
    answer: resolveReviewAnswer({ ...review, criteria }),
    criteria,
    category: review.cognitive_level || review.category || 'recall',
    difficulty: typeof review.difficulty === 'number'
      ? (review.difficulty === 1 ? 'easy' : review.difficulty === 3 ? 'hard' : 'medium')
      : (review.difficulty || 'medium'),
    interval: review.interval || 1,
    easeFactor: review.ease_factor || 2.5,
    dueAt: review.due_at,
    repetitions: review.repetitions || 0,
    reviewCount: review.review_count || 0,
    streak: review.streak || 0,
    lapses: Number(review.lapses) || 0,
    flagged: Boolean(review.flagged),
    concept: review.concept || '',
    masteryLevel: review.mastery_level || 'new',
    priority: review.review_priority || 0,
    priorityReasons: review.review_priority_reasons || [],
    dueBucket: review.due_bucket || 'due_today',
    session_id: review.session_id,
  }
}

function CognitiveLevelBadge({ category }) {
  const level = COGNITIVE_LEVELS[category]
  if (!level) return null
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-label-sm font-medium ${level.bgColor} ${level.color} ${level.borderColor} border`}>
      <MaterialIcon name={level.icon} className="text-[14px]" />
      {level.label}
    </span>
  )
}

function DifficultyBadge({ difficulty }) {
  const level = DIFFICULTY_LEVELS[difficulty]
  if (!level) return null
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-label-sm font-medium ${level.bgColor} ${level.color}`}>
      <MaterialIcon name={level.icon} className="text-[14px]" />
      {level.label}
    </span>
  )
}

// ── B3 复习重设计：三视图组件 ──

function ReviewTabBar({ viewMode, onChange, wrongCount = 0 }) {
  const tabs = [
    { key: 'today', label: '今日复习', icon: 'swipe' },
    { key: 'wrongbook', label: `错题本${wrongCount > 0 ? ` ${wrongCount}` : ''}`, icon: 'error_outline' },
    { key: 'map', label: '掌握地图', icon: 'map' },
  ]
  return (
    <div className="flex items-center gap-1 p-1 rounded-xl bg-surface-container-low">
      {tabs.map(tab => (
        <button
          key={tab.key}
          onClick={() => onChange(tab.key)}
          className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
            viewMode === tab.key
              ? 'bg-surface text-primary shadow-sm'
              : 'text-on-surface-variant hover:bg-surface-container'
          }`}
        >
          <MaterialIcon name={tab.icon} className="text-[16px]" />
          {tab.label}
        </button>
      ))}
    </div>
  )
}

function WrongBookView({ wrongBook, onRedo, onToggleFlag }) {
  if (wrongBook.total === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3">
        <MaterialIcon name="task_alt" className="text-5xl text-emerald-500/40" />
        <div className="text-center">
          <h2 className="text-lg font-semibold text-on-surface mb-1">错题本是空的</h2>
          <p className="text-sm text-on-surface-variant">
            复习中答"重来"两次的卡片、或手动标记"不熟悉"的卡片会出现在这里。
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-on-surface-variant">
        共 {wrongBook.total} 张薄弱卡片 · 按遗忘程度排序 · 点"去重做"立即复习
      </p>
      {wrongBook.groups.map(({ concept, items }) => (
        <div key={concept} className="rounded-2xl border border-outline-variant/30 overflow-hidden">
          <div className="px-4 py-2.5 bg-surface-container-low text-sm font-medium text-on-surface truncate">
            {concept}
            <span className="ml-2 text-xs text-on-surface-variant">({items.length} 题)</span>
          </div>
          <div className="divide-y divide-outline-variant/20">
            {items.map(task => (
              <div key={task._id} className="px-4 py-3 flex items-start gap-3 hover:bg-surface-container-low/50 transition-colors">
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-on-surface line-clamp-2 mb-1.5">
                    {(task.concept || task.prompt || '').slice(0, 100)}
                  </p>
                  <div className="flex items-center gap-2 text-xs text-on-surface-variant">
                    <span className={Number(task.lapses) >= 2 ? 'text-red-500 font-medium' : ''}>
                      ✗ 错 {Number(task.lapses) || 0} 次
                    </span>
                    {Number(task.review_count) > 0 && <span>· 复习 {task.review_count} 次</span>}
                    {task.flagged && <span className="text-red-500">· 手动标记</span>}
                    <span>· {MASTERY_STATES[task.mastery_level === 'mastered' ? 'mastered' : 'learning'].label}</span>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5 shrink-0">
                  <button
                    onClick={() => onRedo(task)}
                    className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors"
                  >
                    去重做
                  </button>
                  {task.flagged && (
                    <button
                      onClick={() => onToggleFlag(task._id, true)}
                      className="px-3 py-1 rounded-lg text-xs text-on-surface-variant hover:bg-surface-container transition-colors"
                    >
                      取消标记
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function MasteryMapView({ masteryMap }) {
  const [expanded, setExpanded] = useState(null)

  const totals = useMemo(() => {
    const counts = { mastered: 0, learning: 0, weak: 0, new: 0 }
    for (const g of masteryMap) {
      for (const key of Object.keys(counts)) counts[key] += g.counts[key]
    }
    return counts
  }, [masteryMap])

  const grandTotal = masteryMap.reduce((sum, g) => sum + g.total, 0)

  return (
    <div className="space-y-4">
      {/* 总览四态条 */}
      <div className="rounded-2xl border border-outline-variant/30 p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-semibold text-on-surface">全部概念 · {grandTotal} 张卡</span>
          <div className="flex gap-3 text-xs">
            {Object.values(MASTERY_STATES).map(state => (
              <span key={state.key} className="flex items-center gap-1 text-on-surface-variant">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: state.color }} />
                {state.label} {totals[state.key]}
              </span>
            ))}
          </div>
        </div>
        <div className="h-2.5 w-full rounded-full overflow-hidden flex">
          {Object.values(MASTERY_STATES).map(state => (
            <div
              key={state.key}
              style={{ width: `${grandTotal > 0 ? (totals[state.key] / grandTotal) * 100 : 0}%`, backgroundColor: state.color }}
              className="h-full transition-all duration-500"
            />
          ))}
        </div>
      </div>

      {/* 概念分组列表 */}
      <div className="space-y-2">
        {masteryMap.map(group => {
          const state = MASTERY_STATES[group.dominant]
          const isOpen = expanded === group.concept
          return (
            <div key={group.concept} className="rounded-xl border border-outline-variant/30 overflow-hidden">
              <button
                onClick={() => setExpanded(isOpen ? null : group.concept)}
                className="w-full flex items-center gap-3 px-4 py-3 hover:bg-surface-container-low/50 transition-colors text-left"
              >
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: state.color }} />
                <span className="flex-1 text-sm text-on-surface truncate">{group.concept}</span>
                <div className="flex gap-1.5 shrink-0">
                  {Object.entries(MASTERY_STATES).map(([key, s]) => (
                    group.counts[key] > 0 && (
                      <span key={key} className="text-xs text-on-surface-variant" title={s.label}>
                        {s.emoji} {group.counts[key]}
                      </span>
                    )
                  ))}
                </div>
                <MaterialIcon name={isOpen ? 'expand_less' : 'expand_more'} className="text-on-surface-variant text-[18px]" />
              </button>
              {isOpen && (
                <div className="px-4 pb-3 space-y-1.5 bg-surface-container-low/30">
                  {/* 展开明细可后续接 roadmap 联动，这里先显示数量分布 */}
                  <div className="flex gap-2">
                    {Object.entries(MASTERY_STATES).map(([key, s]) => (
                      <div key={key} className="flex-1 rounded-lg bg-surface-container px-3 py-2 text-center">
                        <div className="text-lg font-bold" style={{ color: s.color }}>{group.counts[key]}</div>
                        <div className="text-[11px] text-on-surface-variant">{s.label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}


export default function Reviews() {
  const { updateXP } = useUser()
  const location = useLocation()
  const navigate = useNavigate()

  const [reviewCards, setReviewCards] = useState([])
  // 本轮卡数在开始时锁定：评分会让到期卡离开队列，实时长度不可作为完成依据。
  const [roundTotalCards, setRoundTotalCards] = useState(0)
  const [upcomingCards, setUpcomingCards] = useState([])
  const [loading, setLoading] = useState(true)
  const [cognitiveFilter] = useState(null)
  const [masteryFilter, setMasteryFilter] = useState('all')
  const [reviewStats, setReviewStats] = useState(null)
  const [lastSessionId, setLastSessionId] = useState(location.state?.sessionId || null)
  // B3 三视图：今日复习 / 错题本 / 掌握地图
  const [viewMode, setViewMode] = useState('today')
  const [allRawTasks, setAllRawTasks] = useState([])

  // P1-C-2：「前往学习」不再回到刚复习完的旧会话，而是解析路线图上的下一个未学节点；
  // 找不到时回退画布（用户自行选择），避免断链
  const continueToNextLearningNode = async () => {
    try {
      const context = await learningContexts.get().catch(() => null)
      const roadmapId = context?.active_roadmap_id || context?.activeRoadmapId || null
      if (!roadmapId) return navigate('/roadmap')

      const stages = await roadmapStages.getByRoadmap(roadmapId).catch(() => [])
      const nextNode = resolveNextLearningNode(stages, null)
      if (!nextNode) return navigate('/roadmap')

      const allSessions = await learningSessions.getAll().catch(() => [])
      const nextSession = allSessions.find(s => s
        && s.status !== 'deleted'
        && s.status !== 'completed'
        && s.roadmap_id === roadmapId
        && (s.stage_id || s.current_stage_id) === (nextNode._id || nextNode.id))

      const params = new URLSearchParams({ roadmap: roadmapId, stage: nextNode._id || nextNode.id })
      if (nextSession?._id) params.set('session', nextSession._id)
      navigate(`/chat?${params.toString()}`)
    } catch (error) {
      console.warn('[Reviews] 解析下一个学习节点失败，回退默认路径:', error.message)
      navigate(lastSessionId ? `/chat?session=${lastSessionId}` : '/chat')
    }
  }

  const applyReviewData = useCallback(({ allTasks, dueTasks, upcomingTasks, stats }) => {
    setAllRawTasks(allTasks)
    let reviews
    if (masteryFilter === 'all') {
      reviews = dueTasks
    } else {
      reviews = allTasks.filter(t => {
        const level = t.mastery_level || 'new'
        if (masteryFilter === 'new') return level === 'new'
        if (masteryFilter === 'learning') return level === 'learning' || level === 'review'
        return true
      })
    }
    const upcoming = masteryFilter === 'all' ? upcomingTasks : []
    // 一轮进行中时保留本轮初始卡数：评分后到期卡会离开队列，实时长度会缩水。
    setRoundTotalCards(prev => (prev > 0 ? prev : reviews.length))
    setReviewCards(reviews.map(toReviewCard))
    setUpcomingCards(upcoming.map(toReviewCard))
    if (reviews[0]?.session_id) setLastSessionId(reviews[0].session_id)
    else if (upcoming[0]?.session_id) setLastSessionId(upcoming[0].session_id)
    setReviewStats(stats)
  }, [masteryFilter])

  useEffect(() => {
    const loadReviewCards = async () => {
      setLoading(true)
      try {
        applyReviewData(await reviewTasks.getAllReviewData())
      } catch (error) {
        console.error('Failed to load review cards:', error)
        setReviewCards([])
      } finally {
        setLoading(false)
      }
    }
    loadReviewCards()
  }, [applyReviewData])

  // B3 派生视图数据
  const wrongBook = useMemo(() => buildWrongBook(allRawTasks), [allRawTasks])
  const masteryMap = useMemo(() => buildMasteryMap(allRawTasks), [allRawTasks])

  // 手动标记"我不熟悉" / 取消
  const handleToggleFlag = async (taskId, currentFlagged) => {
    try {
      await reviewTasks.setFlagged(taskId, !currentFlagged)
      setAllRawTasks(prev => prev.map(t => (t._id === taskId ? { ...t, flagged: !currentFlagged } : t)))
      setReviewCards(prev => prev.map(c => (c.id === taskId ? { ...c, flagged: !currentFlagged } : c)))
    } catch (err) {
      console.warn('标记失败:', err)
    }
  }

  // 错题本"去重做"：切回今日视图并把该卡置顶
  const handleRedo = (task) => {
    const card = { ...toReviewCard(task) }
    setReviewCards(prev => [card, ...prev.filter(c => c.id !== card.id)])
    setCurrentIndex(0)
    setIsFlipped(false)
    setViewMode('today')
  }

  const filteredCards = useMemo(() => {
    if (!cognitiveFilter) return reviewCards
    return reviewCards.filter(c => c.category === cognitiveFilter)
  }, [reviewCards, cognitiveFilter])

  const [currentIndex, setCurrentIndex] = useState(0)
  const [isFlipped, setIsFlipped] = useState(false)
  const [reviewedCount, setReviewedCount] = useState(0)
  const [recallText, setRecallText] = useState('')
  const [isCompleted, setIsCompleted] = useState(false)
  const [elapsedMinutes, setElapsedMinutes] = useState(0)
  const startTimeRef = useRef(null)
  // P3：响应时间追踪 + 本轮预测（校准）
  const cardShownAtRef = useRef(null)
  const [roundPrediction, setRoundPrediction] = useState(null) // 0-1，开始前预测
  // 本轮真正答对（良好/简单）的卡数，用于和预测做校准对比。
  const [recalledCount, setRecalledCount] = useState(0)
  const [machineVerdict, setMachineVerdict] = useState(null) // 最近一卡的机判结果
  const [submittingRating, setSubmittingRating] = useState(false)

  useEffect(() => {
    if (isCompleted && startTimeRef.current !== null) {
      setElapsedMinutes(Math.max(1, Math.round((getCurrentTimestamp() - startTimeRef.current) / 60000)))
    }
  }, [isCompleted])

  const totalCards = filteredCards.length
  const visibleIndex = clampReviewIndex(currentIndex, totalCards)
  const currentCard = filteredCards[visibleIndex]
  // P3：卡片切换时重置计时器（响应时间追踪）
  useEffect(() => {
    if (currentCard) cardShownAtRef.current = Date.now()
  }, [currentCard])
  const progress = useMemo(
    () => Math.round((visibleIndex / totalCards) * 100),
    [visibleIndex, totalCards]
  )

  const xpEarned = reviewedCount * 10 + (isCompleted ? 50 : 0)
  const calibration = buildPredictionCalibration({ predicted: roundPrediction ?? 0.7, recalled: recalledCount, total: roundTotalCards })

  const handleRate = async (rating) => {
    if (submittingRating) return
    const cardId = currentCard.id
    setSubmittingRating(true)
    if (startTimeRef.current === null) startTimeRef.current = getCurrentTimestamp()

    // P3：响应时间 = 从卡片展示到评分的犹豫时长
    // eslint-disable-next-line react-hooks/purity -- handleRate 是事件处理器，非渲染路径
    const responseMs = cardShownAtRef.current ? Date.now() - cardShownAtRef.current : null

    try {
      const data = await reviewTasks.submitRating(cardId, rating, crypto.randomUUID(), {
        recallText: recallText.trim(),
        responseMs,
        // 滑块默认显示 70%，用户没拖动也应记录这个预测，否则完成页没有对比。
        roundPrediction: roundPrediction ?? 0.7,
      })

      // P3：展示机判结果（如果 Judge 有判定）
      setMachineVerdict(data?.machine_verdict || null)
      applyReviewData(await reviewTasks.getAllReviewData())

      // 评分后到期卡会从队列移除，filteredCards.length 会变小。
      // 所以完成判定必须用本轮开始时锁定的总数，否则会提前结束。
      const rated = reviewedCount + 1
      setReviewedCount(rated)
      if (isRecalledRating(rating)) setRecalledCount((prev) => prev + 1)
      updateXP(10)

      setIsFlipped(false)
      setRecallText('')

      if (rated >= roundTotalCards) {
        updateXP(50)
        setIsCompleted(true)
        achievementChecker.checkAndUnlock().catch(console.error)
      } else {
        setCurrentIndex(visibleIndex)
        // eslint-disable-next-line react-hooks/purity -- 事件处理器内
        cardShownAtRef.current = Date.now()
      }
    } catch (error) {
      console.error('Failed to complete review:', error)
    } finally {
      setSubmittingRating(false)
    }
  }

  const handleRestart = async () => {
    // 先清空本轮计数，再载入新一轮数据，让 roundTotalCards 记录新队列长度。
    setRoundTotalCards(0)
    setReviewedCount(0)
    setRecalledCount(0)
    setCurrentIndex(0)
    setIsFlipped(false)
    setRecallText('')
    setIsCompleted(false)
    setElapsedMinutes(0)
    startTimeRef.current = null
    applyReviewData(await reviewTasks.getAllReviewData())
  }

  const handleMasteryFilterChange = (filter) => {
    startTimeRef.current = null
    setCurrentIndex(0)
    setReviewedCount(0)
    setRecalledCount(0)
    setRoundTotalCards(0)
    setIsFlipped(false)
    setIsCompleted(false)
    setMasteryFilter(filter)
  }

  // L1-0′ 键盘流（Anki 式）：空格翻面/良好，1-4 评分，E 标记不熟悉——全程不离键盘
  useEffect(() => {
    if (viewMode !== 'today' || isCompleted) return

    const onKeyDown = (e) => {
      if (e.repeat || submittingRating) return
      // 输入框聚焦时不拦截（复述输入/搜索）
      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable) return
      if (!currentCard) return

      if (e.code === 'Space') {
        e.preventDefault()
        if (!isFlipped) setIsFlipped(true)
        else handleRate('good')
        return
      }
      if (!isFlipped) return

      const keyRatings = { '1': 'again', '2': 'hard', '3': 'good', '4': 'easy' }
      if (keyRatings[e.key]) {
        e.preventDefault()
        handleRate(keyRatings[e.key])
      } else if (e.key.toLowerCase() === 'e') {
        e.preventDefault()
        handleToggleFlag(currentCard.id, currentCard.flagged)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, isCompleted, isFlipped, currentCard, submittingRating])


  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
      </div>
    )
  }

  // B3 三视图切换
  if (viewMode === 'wrongbook') {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <ReviewTabBar viewMode={viewMode} onChange={setViewMode} wrongCount={wrongBook.total} />
        <WrongBookView
          wrongBook={wrongBook}
          onRedo={handleRedo}
          onToggleFlag={handleToggleFlag}
        />
      </div>
    )
  }

  if (viewMode === 'map') {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <ReviewTabBar viewMode={viewMode} onChange={setViewMode} wrongCount={wrongBook.total} />
        <MasteryMapView masteryMap={masteryMap} />
      </div>
    )
  }

  // 完成态要先于空态判断：评完最后一张卡后队列会清空，
  // 如果先判空就会把完成页整个跳过。
  if (isCompleted) {
    return (
      <div className="max-w-lg mx-auto space-y-5">
        <div className="text-center py-8">
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center text-3xl mx-auto mb-3">🌿</div>
          <h2 className="text-xl font-bold text-on-surface mb-1">今日复习完成</h2>
          <p className="text-sm text-on-surface-variant">
            {roundTotalCards || totalCards} 张卡已巩固 · 用时 {elapsedMinutes} 分钟 · +{xpEarned} XP
          </p>
          {calibration && (
            <div className="mt-4 rounded-control border border-border-subtle bg-surface-container-low/55 p-3">
              <div className="grid grid-cols-2 gap-2 text-center">
                <div><p className="text-[10px] text-on-surface-variant">开始前预测</p><p className="font-heading text-title-lg font-bold text-on-surface">{calibration.predictedPercent}%</p></div>
                <div><p className="text-[10px] text-on-surface-variant">实际答对（良好及以上）</p><p className="font-heading text-title-lg font-bold text-primary">{calibration.actualPercent}%</p></div>
              </div>
              <p className="mt-2 border-t border-border-subtle pt-2 text-center text-label-sm text-on-surface-variant">
                {calibration.verdict === 'calibrated'
                  ? '看山：你的判断和实际表现基本一致，这种自我评估很可靠。'
                  : calibration.verdict === 'underestimated'
                    ? `看山：你比自己以为的掌握得更好（低估了 ${Math.abs(calibration.gap)} 个百分点）。`
                    : `看山：这次预测偏高了 ${Math.abs(calibration.gap)} 个百分点，下次先回忆再估。`}
              </p>
            </div>
          )}
          <p className="mt-4 text-xs text-primary">看山：今天你把模糊的记忆说清楚了，明天再见。</p>
        </div>
        <div className="flex gap-2">
          <Button variant="primary" className="flex-1" onClick={handleRestart}>
            再来一轮
          </Button>
          <Button variant="secondary" className="flex-1" onClick={continueToNextLearningNode}>
            继续学习
          </Button>
        </div>
      </div>
    )
  }

  // 队列清空且没走完一轮（例如卡片已到期但被过滤掉）时，才提示暂无任务。
  if (reviewCards.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] gap-4">
        <MaterialIcon name="quiz" className="text-5xl text-on-surface-variant/40" />
        <div className="text-center">
          <h2 className="text-lg font-semibold text-on-surface mb-1">暂无复习任务</h2>
          <p className="text-sm text-on-surface-variant mb-4">
            当前没有到期任务。完成学习后系统会自动生成复习卡。
          </p>
          {upcomingCards.length > 0 && (
            <div className="mb-4 text-xs text-on-surface-variant">
              下一批：{upcomingCards.length} 张卡将陆续到期
            </div>
          )}
          <Button variant="primary" onClick={continueToNextLearningNode}>
            继续学习
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <p className="text-label-md font-semibold text-primary">记忆巩固</p>
          <h1 className="mt-1 font-heading text-headline-lg font-bold text-on-surface">复习卡片</h1>
          <p className="mt-1 text-body-sm text-on-surface-variant">先回忆，再核对。每一次评分都会更新下一次出现的时间。</p>
        </div>
        {reviewStats && (
          <div className="flex gap-4 rounded-control border border-border-subtle bg-surface/70 px-4 py-2.5 text-center">
            <div><p className="font-heading text-title-lg font-bold text-primary">{reviewStats.due_tasks || 0}</p><p className="text-[10px] text-on-surface-variant">到期</p></div>
            <div><p className="font-heading text-title-lg font-bold text-on-surface">{reviewStats.mastered_tasks || 0}</p><p className="text-[10px] text-on-surface-variant">已掌握</p></div>
            <div><p className="font-heading text-title-lg font-bold text-secondary">{reviewStats.today_completed || 0}</p><p className="text-[10px] text-on-surface-variant">今日完成</p></div>
          </div>
        )}
      </header>
      {/* B3 三视图 Tab */}
      <ReviewTabBar viewMode={viewMode} onChange={setViewMode} wrongCount={wrongBook.total} />

      {/* 紧凑头部：进度 + 筛选一行 */}
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <div className="flex items-center justify-between text-xs text-on-surface-variant mb-1">
            <span>复习进度</span>
            <span className="font-medium">{visibleIndex + 1} / {totalCards}</span>
          </div>
          <div className="h-1.5 w-full bg-surface-container-highest rounded-full overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
        <div className="flex gap-1">
          {Object.entries(MASTERY_LEVELS).slice(0, 3).map(([key, level]) => (
            <button
              key={key}
              onClick={() => handleMasteryFilterChange(key)}
              className={`px-2 py-1 rounded-lg text-xs font-medium transition-colors ${
                masteryFilter === key
                  ? 'bg-primary/10 text-primary'
                  : 'text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              {level.label}
            </button>
          ))}
          {/* 我不熟悉：手动加入错题本 */}
          {currentCard && (
            <button
              onClick={() => handleToggleFlag(currentCard.id, currentCard.flagged)}
              className={`px-2 py-1 rounded-lg text-xs font-medium transition-colors ${
                currentCard.flagged
                  ? 'bg-red-500/10 text-red-500'
                  : 'text-on-surface-variant hover:bg-red-500/10 hover:text-red-500'
              }`}
              title={currentCard.flagged ? '已在错题本，点击移出' : '标记我不熟悉，加入错题本'}
            >
              {currentCard.flagged ? '★ 已标记' : '☆ 不熟悉'}
            </button>
          )}
        </div>
      </div>

      {/* 校准预测（紧凑版）：显式写入 70% 初值，否则不滑动就永远不会记录预测 */}
      {roundPrediction === null && (
        <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-primary/5 border border-primary/15">
          <span className="text-xs text-on-surface-variant shrink-0">预测这轮能对几题？</span>
          <input
            type="range" min="0" max="100" defaultValue="70"
            className="flex-1 accent-primary h-1"
            onChange={(e) => {
              e.target.nextElementSibling.textContent = `${e.target.value}%`
              setRoundPrediction(Number(e.target.value) / 100)
            }}
            onPointerDown={() => { setRoundPrediction((prev) => (prev === null ? 0.7 : prev)) }}
            onKeyDown={() => { setRoundPrediction((prev) => (prev === null ? 0.7 : prev)) }}
          />
          <span className="text-xs font-bold text-primary min-w-[36px] text-right">70%</span>
        </div>
      )}

      {/* 机判结果（紧凑行） */}
      {machineVerdict && (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant/30 text-xs">
          <span className={`font-medium ${
            machineVerdict.verdict === 'correct' ? 'text-emerald-500'
            : machineVerdict.verdict === 'partial' ? 'text-amber-500'
            : 'text-red-500'
          }`}>
            {machineVerdict.verdict === 'correct' ? '✓ 复述准确' : machineVerdict.verdict === 'partial' ? '~ 部分正确' : '✗ 有误'}
          </span>
          {machineVerdict.misconceptions?.length > 0 && (
            <span className="truncate text-on-surface-variant">
              {machineVerdict.misconceptions.slice(0, 2).join('；')}
            </span>
          )}
          {machineVerdict.effective_rating && (
            <span className="ml-auto text-on-surface-variant">
              调度按「{machineVerdict.effective_rating}」
            </span>
          )}
        </div>
      )}

      {/* 卡片（紧凑设计，非 3D 翻转） */}
      {currentCard && (
        <>
          <div
            className={`rounded-2xl border transition-all cursor-pointer ${
              isFlipped
                ? 'bg-surface border-primary/30 shadow-md'
                : 'bg-surface border-outline-variant/40 hover:border-primary/20 hover:shadow-sm'
            }`}
            onClick={() => setIsFlipped(prev => !prev)}
          >
            {!isFlipped ? (
              /* 正面：问题 */
              <div className="p-6">
                <div className="flex items-center gap-2 mb-3">
                  <CognitiveLevelBadge category={currentCard.category} />
                  <DifficultyBadge difficulty={currentCard.difficulty} />
                  <span className="ml-auto text-xs text-on-surface-variant">
                    {formatIntervalText(currentCard.interval)}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-on-surface leading-relaxed">
                  {currentCard.question}
                </h3>
                <div className="mt-4 flex items-center gap-2 text-xs text-on-surface-variant">
                  <MaterialIcon name="touch_app" className="text-[14px]" />
                  点击或按
                  <kbd className="px-1.5 py-0.5 rounded border border-outline-variant/50 bg-surface-container text-[10px] font-mono">空格</kbd>
                  翻面 · 评分用
                  <kbd className="px-1.5 py-0.5 rounded border border-outline-variant/50 bg-surface-container text-[10px] font-mono">1-4</kbd>
                </div>
              </div>
            ) : (
              /* 背面：答案 */
              <div className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-primary">
                    <MaterialIcon name="verified" className="text-[18px]" />
                    <span className="text-xs font-semibold uppercase tracking-wider">参考解答</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CognitiveLevelBadge category={currentCard.category} />
                    <DifficultyBadge difficulty={currentCard.difficulty} />
                  </div>
                </div>
                <div className="text-sm text-on-surface leading-relaxed whitespace-pre-line">
                  {currentCard.answer}
                </div>
                {currentCard.criteria.length > 0 && (
                  <div className="rounded-xl bg-surface-container-low px-3.5 py-2.5">
                    <p className="text-xs font-semibold text-on-surface-variant mb-1.5">评分要点</p>
                    <ul className="space-y-1 text-xs text-on-surface-variant">
                      {currentCard.criteria.map((item, idx) => (
                        <li key={idx} className="flex gap-1.5">
                          <span className="text-primary shrink-0">✓</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 复述输入 + 评分按钮（紧凑） */}
          {isFlipped && (
            <div className="space-y-3">
              <textarea
                value={recallText}
                onChange={(e) => setRecallText(e.target.value)}
                className="w-full bg-surface-container/50 border border-outline-variant/30 focus:border-primary rounded-xl px-4 py-2.5 text-sm text-on-surface outline-none resize-none"
                rows={2}
                placeholder="写下你的关键点（选填，AI 会评判你的复述）"
              />
              <div className="grid grid-cols-4 gap-2">
                {ratingButtons.map((btn, i) => (
                  <button
                    key={btn.key}
                    onClick={() => handleRate(btn.key)}
                    className={`relative py-2.5 px-3 rounded-xl flex flex-col items-center gap-1 ${btn.hoverBg} transition-colors ${btn.borderColor} border-t-2 active:scale-95`}
                  >
                    <span className="absolute top-1.5 left-2 text-[10px] font-mono font-bold text-on-surface-variant/60">{i + 1}</span>
                    <MaterialIcon
                      name={btn.icon}
                      className={`text-[20px] ${btn.iconColor} group-hover:scale-110 transition-transform`}
                    />
                    <span className="text-xs font-semibold text-on-surface">{btn.label}</span>
                    <span className="text-[10px] text-on-surface-variant opacity-70">
                      {btn.key === 'again' ? '10 分钟后' : btn.key === 'hard' ? '1 天后' : btn.key === 'good' ? `${currentCard.reviewCount >= 1 ? 7 : 3} 天后` : `${currentCard.reviewCount >= 1 ? 21 : 7} 天后`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
