// Adapted from Curator: frontend/src/pages/Dashboard.jsx
import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import {
  Compass,
  ArrowRight,
  Calendar,
  Layers,
  ChevronRight,
  RotateCcw,
  PlusCircle,
  BookOpen,
  AlertTriangle,
} from 'lucide-react'
import { useUser } from '../hooks/useUser'
import { useWorkbench } from '../hooks/useWorkbench'
import { LEARNING_STAGES } from '../../../shared/learning-path.js'
import Button from '../components/ui/Button'
import SocraticCard from '../components/ui/SocraticCard'
import StatePlate from '../components/ui/StatePlate'
import PrepLessonCard from '../components/domain/PrepLessonCard'
import ExamPlanCard from '../components/domain/ExamPlanCard'
import CompanionCheckIn from '../components/companion/CompanionCheckIn'
import DashboardHero from '../components/dashboard/DashboardHero'
import { learningContexts, learningGoals, learningSessions, reviewTasks, roadmaps, roadmapStages, notificationGenerator, getDashboardData } from '../lib/database'
import { buildChatSearchParams, resolveActiveLearningContext, resolveGoalTitle, sortConversationHistory } from '../lib/learning-domain'
import { buildPrepLessonView, buildMasteryOverview, buildMaterialsView, buildForgettingAlertView, buildExamPlanView } from '../lib/dashboard-domain'
import { generateExamPlan } from '../lib/ai'
import { fetchDemoQuota, readCachedQuota } from '../lib/demo-ai'

const getGreeting = (hour = new Date().getHours()) => {
  if (hour < 5) return '夜深了'
  if (hour < 9) return '晨光初现'
  if (hour < 12) return '上午好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

const LEVEL_MAP = {
  novice: '零基础入门',
  beginner: '初学求索',
  intermediate: '深层融会',
  advanced: '精通贯通',
}

const GOAL_MAP = {
  understand: '掌握第一性原理',
  apply: '能够迁移实战',
  master: '建立深层思维模型',
}

const mapLabel = (val, map) => map[val] || val || ''

export default function Dashboard() {
  const [tipDismissed, setTipDismissed] = useState(false)
  const navigate = useNavigate()
  const { user } = useUser()
  const { state } = useWorkbench()
  const [currentGoal, setCurrentGoal] = useState(null)
  const [roadmapProgress, setRoadmapProgress] = useState(0)
  const [currentChatPath, setCurrentChatPath] = useState('/chat')
  const [activeRoadmapId, setActiveRoadmapId] = useState(null)
  const [recentActivities, setRecentActivities] = useState([])
  const [reviewStats, setReviewStats] = useState(null)
  const [todayReviews, setTodayReviews] = useState([])
  const [prepLessonView, setPrepLessonView] = useState(null)
  const [masteryOverview, setMasteryOverview] = useState(null)
  const [materialsView, setMaterialsView] = useState(null)
  const [forgettingViews, setForgettingViews] = useState([])
  const [examPlanView, setExamPlanView] = useState(null)
  const [examPlanGenerating, setExamPlanGenerating] = useState(false)
  const [loading, setLoading] = useState(true)
  const [demoQuota, setDemoQuota] = useState(() => readCachedQuota())

  const loadCurrentGoal = async () => {
    try {
      const [context, goals, roadmapsList, sessions] = await Promise.all([
        learningContexts.get().catch(() => null),
        learningGoals.getAll(),
        roadmaps.getAll(),
        learningSessions.getAll(),
      ])
      // 批量查询所有 roadmap 的 stages（替代 N+1）
      const roadmapIds = roadmapsList.map(r => r._id)
      const stagesByRoadmap = await roadmapStages.getByRoadmaps(roadmapIds).catch(() => ({}))
      const activeContext = resolveActiveLearningContext({
        persistedContext: context,
        roadmaps: roadmapsList,
        stagesByRoadmap,
        sessions,
      })
      const activeGoal = goals.find(goal => goal._id === activeContext.goalId)
        || goals.find(goal => goal._id === context?.active_goal_id)
        || (!activeContext.roadmap ? goals.find(goal => goal.status === 'active') : null)
      const displayGoal = activeGoal || (activeContext.roadmap
        ? {
            _id: activeContext.goalId || activeContext.roadmapId,
            topic: activeContext.roadmap.title,
            description: activeContext.roadmap.description || activeContext.roadmap.summary,
            current_level: activeContext.roadmap.current_level,
            target_outcome: activeContext.roadmap.target_outcome,
          }
        : null)
      setCurrentGoal(displayGoal)

      if (activeContext.roadmap) {
        const chatParams = buildChatSearchParams({
          sessionId: activeContext.sessionId,
          roadmapId: activeContext.roadmapId,
          stageId: activeContext.stageId,
        })
        setCurrentChatPath(`/chat?${chatParams.toString()}`)
        setActiveRoadmapId(activeContext.roadmapId)
        const stages = stagesByRoadmap[activeContext.roadmapId] || []
        const completedStages = stages.filter(s => s.status === 'completed').length
        setRoadmapProgress(stages.length ? Math.round((completedStages / stages.length) * 100) : 0)
      } else {
        const latestSession = sortConversationHistory(sessions)[0]
        if (latestSession) {
          const chatParams = buildChatSearchParams({
            sessionId: latestSession._id,
            roadmapId: latestSession.roadmap_id,
            stageId: latestSession.current_stage_id,
          })
          setCurrentChatPath(`/chat?${chatParams.toString()}`)
        } else {
          setCurrentChatPath('/chat')
        }
        setActiveRoadmapId(null)
        setRoadmapProgress(0)
      }
    } catch (error) {
      console.error('Failed to load current goal:', error)
    }
  }

  const loadRecentActivities = async () => {
    try {
      const sessions = await learningSessions.getAll()
      const sorted = sortConversationHistory(sessions).slice(0, 5)
      setRecentActivities(sorted)
    } catch (error) {
      console.error('Failed to load recent activities:', error)
    }
  }

  const loadReviewStats = async () => {
    try {
      const stats = await reviewTasks.getReviewStats()
      setReviewStats(stats)
      const dueTasks = await reviewTasks.getPending()
      setTodayReviews(dueTasks.slice(0, 5))
      // 用 getPending（已到期）作为显示数字，而非 analytics 全量 pending
      setReviewStats(prev => ({ ...prev, due_tasks: dueTasks.length }))
    } catch (error) {
      console.error('Failed to load review stats:', error)
    }
  }

  const handleGenerateExamPlan = async ({ examName, examDate }) => {
    setExamPlanGenerating(true)
    try {
      const created = await generateExamPlan({ examName, examDate })
      setExamPlanView(buildExamPlanView(created))
    } catch (error) {
      console.error('Failed to generate exam plan:', error)
    } finally {
      setExamPlanGenerating(false)
    }
  }

  useEffect(() => {
    const init = async () => {
      setLoading(true)
      try {
        // 优先使用聚合接口（一次获取全部数据）
        const aggregated = await getDashboardData()
        if (aggregated) {
          // 聚合数据直接处理
          const { context, goals, roadmaps: roadmapsList, stagesByRoadmap, sessions, recentSessions, reviewStats, dueTasks } = aggregated
          const activeContext = resolveActiveLearningContext({
            persistedContext: context,
            roadmaps: roadmapsList,
            stagesByRoadmap,
            sessions,
          })
          const activeGoal = goals.find(goal => goal._id === activeContext.goalId)
            || goals.find(goal => goal._id === context?.active_goal_id)
            || (!activeContext.roadmap ? goals.find(goal => goal.status === 'active') : null)
          const displayGoal = activeGoal || (activeContext.roadmap
            ? {
                _id: activeContext.goalId || activeContext.roadmapId,
                topic: activeContext.roadmap.title,
                description: activeContext.roadmap.description || activeContext.roadmap.summary,
                current_level: activeContext.roadmap.current_level,
                target_outcome: activeContext.roadmap.target_outcome,
              }
            : null)
          setCurrentGoal(displayGoal)

          if (activeContext.roadmap) {
            const chatParams = buildChatSearchParams({
              sessionId: activeContext.sessionId,
              roadmapId: activeContext.roadmapId,
              stageId: activeContext.stageId,
            })
            setCurrentChatPath(`/chat?${chatParams.toString()}`)
            setActiveRoadmapId(activeContext.roadmapId)
            const stages = stagesByRoadmap[activeContext.roadmapId] || []
            const completedStages = stages.filter(s => s.status === 'completed').length
            setRoadmapProgress(stages.length ? Math.round((completedStages / stages.length) * 100) : 0)
          } else {
            const latestSession = sortConversationHistory(sessions)[0]
            if (latestSession) {
              const chatParams = buildChatSearchParams({
                sessionId: latestSession._id,
                roadmapId: latestSession.roadmap_id,
                stageId: latestSession.current_stage_id,
              })
              setCurrentChatPath(`/chat?${chatParams.toString()}`)
            } else {
              setCurrentChatPath('/chat')
            }
            setActiveRoadmapId(null)
            setRoadmapProgress(0)
          }

          setRecentActivities(recentSessions || [])
          setReviewStats(reviewStats)
          setTodayReviews(dueTasks || [])
          // AI 教学大脑阶段 B：备课计划 / 掌握度 / 材料 / 遗忘预警（缺数据为 null，按可选渲染）
          setPrepLessonView(buildPrepLessonView(aggregated.prepLesson))
          setMasteryOverview(buildMasteryOverview(aggregated.learner?.concepts))
          setMaterialsView(buildMaterialsView(aggregated.materials))
          setForgettingViews(buildForgettingAlertView(aggregated.forgettingAlerts))
          setExamPlanView(buildExamPlanView((aggregated.examPlans || [])[0]))
          setLoading(false)
          return
        }

        // 降级：分散查询（聚合接口不可用时）
        await Promise.all([
          loadCurrentGoal(),
          loadRecentActivities(),
          loadReviewStats(),
          notificationGenerator.checkReviewReminders().catch(() => {}),
        ])
      } catch (error) {
        console.error('Dashboard init failed:', error)
      } finally {
        // 兜底：任何数据加载失败都不阻塞首页渲染
        setLoading(false)
      }
    }
    init()
    fetchDemoQuota().then((quota) => { if (quota) setDemoQuota(quota) }).catch(() => {})
  }, [])

  const formatActivityTime = (date) => {
    if (!date) return ''
    const now = new Date()
    const activityDate = new Date(date)
    const diffHours = Math.floor((now - activityDate) / (1000 * 60 * 60))
    if (diffHours < 1) return '刚刚'
    if (diffHours < 24) return `${diffHours}小时前`
    const diffDays = Math.floor(diffHours / 24)
    if (diffDays < 7) return `${diffDays}天前`
    return activityDate.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
  }

  const formatDueDate = (date) => {
    if (!date) return ''
    const now = new Date()
    const dueDate = new Date(date)
    const diffDays = Math.ceil((dueDate - now) / (1000 * 60 * 60 * 24))
    if (diffDays < 0) return `逾期 ${Math.abs(diffDays)} 天`
    if (diffDays === 0) return '今日到期'
    return `${diffDays}天后`
  }

  if (loading) {
    return <StatePlate type="loading" title="正在整理你的认知林苑..." description="调取 FSRS 记忆曲线与研讨进度" />
  }

  const reviewDueCount = reviewStats?.due_tasks || 0
  const reviewCompletedToday = reviewStats?.today_completed || 0
  const reviewProgressTotal = reviewDueCount + reviewCompletedToday
  const reviewProgress = reviewProgressTotal
    ? Math.round(reviewCompletedToday / reviewProgressTotal * 100)
    : 0
  const currentStageIndex = Math.max(0, LEARNING_STAGES.findIndex((stage) => stage.id === state.stageId))
  const completedStageCount = LEARNING_STAGES.filter((stage) => state.completedStages.includes(stage.id)).length

  return (
    <div className="space-y-6">
      <DashboardHero
        greeting={getGreeting()}
        userName={user.name || '研学者'}
        goalTitle={currentGoal ? resolveGoalTitle(currentGoal) : 'AI 学习：从小白到大师'}
        goalDescription={currentGoal?.description}
        progress={roadmapProgress}
        currentStageIndex={currentStageIndex}
        completedStageCount={completedStageCount}
        reviewDueCount={reviewDueCount}
        activeMission={state.activeMission}
        demoQuota={demoQuota}
        onContinue={() => navigate(state.activeMission ? '/focus' : currentChatPath)}
        onReview={() => navigate('/reviews')}
        onRoadmap={activeRoadmapId ? () => navigate(`/topic/${activeRoadmapId}`) : null}
        onLab={() => navigate('/lab')}
        tipDismissed={tipDismissed}
        onDismissTip={() => setTipDismissed(true)}
      />

      <CompanionCheckIn />

      {/* 主面板两列布局 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.85fr)]">
        
        {/* 左侧 2 栏：今日备课、当前核心主题与认知脉络 */}
        <div className="space-y-5">
          {prepLessonView && (
            <PrepLessonCard view={prepLessonView} onStart={() => navigate(currentChatPath)} />
          )}
          <SocraticCard highlight={!!currentGoal} className="relative">
            {currentGoal ? (
              <>
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <span className="text-xs font-semibold text-primary uppercase tracking-wider block mb-1">
                      正在探索的知识林苑
                    </span>
                    <h3 className="font-heading text-xl font-bold text-on-surface">
                      {resolveGoalTitle(currentGoal)}
                    </h3>
                  </div>
                  <span className="px-2.5 py-1 bg-surface-container text-on-surface-variant text-xs font-semibold rounded-lg">
                    {mapLabel(currentGoal.current_level, LEVEL_MAP) || '深入攻坚中'}
                  </span>
                </div>

                <p className="text-sm text-on-surface-variant mb-6 leading-relaxed">
                  {mapLabel(currentGoal.target_outcome, GOAL_MAP) || currentGoal.description || '逐节点收集 4 阶证据，建立坚不可摧的认知结构。'}
                </p>

                {/* 掌握度进度条 */}
                <div className="space-y-2 mb-6 bg-surface-container-low p-4 rounded-xl border border-outline-variant/40">
                  <div className="flex justify-between text-xs font-medium">
                    <span className="text-on-surface-variant">知识树通关进度</span>
                    <span className="text-primary font-bold">{roadmapProgress}%</span>
                  </div>
                  <div className="h-2 w-full bg-surface-container-high rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all duration-700 ease-out"
                      style={{ width: `${roadmapProgress}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    variant="primary"
                    size="md"
                    icon={<ArrowRight className="w-4 h-4" />}
                    onClick={() => navigate(currentChatPath)}
                  >
                    进入苏格拉底研讨
                  </Button>
                  {activeRoadmapId && (
                    <Button
                      variant="outline"
                      size="md"
                      icon={<Compass className="w-4 h-4" />}
                      onClick={() => navigate(`/topic/${activeRoadmapId}`)}
                    >
                      查看路线图全景
                    </Button>
                  )}
                </div>
              </>
            ) : (
              <StatePlate
                type="empty"
                title="尚未开辟学习主题"
                description="选择一个你想要彻底学透的硬核领域（如机器学习、Transformer、React），苏格拉底学伴将为你梳理脉络并全程推演。"
                actionLabel="创建研习路线图"
                onAction={() => navigate('/onboarding')}
              />
            )}
          </SocraticCard>

          {/* 最近研习足迹 */}
          <SocraticCard variant="quiet">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-primary" />
                <h2 className="text-sm font-bold text-on-surface">最近研习足迹</h2>
              </div>
              <span className="text-xs text-on-surface-variant">近 5 次思辨</span>
            </div>

            {recentActivities.length > 0 ? (
              <div className="space-y-2">
                {recentActivities.map((session) => (
                  <div
                    key={session._id}
                    onClick={() => {
                      const chatParams = buildChatSearchParams({
                        sessionId: session._id,
                        roadmapId: session.roadmap_id,
                        stageId: session.current_stage_id,
                      })
                      navigate(`/chat?${chatParams.toString()}`)
                    }}
                    className="flex items-center justify-between p-3 rounded-xl border border-outline-variant/30 hover:border-primary/40 hover:bg-surface-container-low transition-all cursor-pointer group"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="text-sm font-semibold text-on-surface truncate group-hover:text-primary transition-colors">
                        {session.topic || '思辨研讨节点'}
                      </p>
                      <p className="text-xs text-on-surface-variant mt-0.5">
                        {session.message_count ? `${session.message_count} 轮交互 · ` : ''}
                        {formatActivityTime(session.updated_at || session.created_at)}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-on-surface-variant group-hover:text-primary transition-colors shrink-0" />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-on-surface-variant py-4 text-center">
                暂无历史足迹，开启你的首次对话吧
              </p>
            )}
          </SocraticCard>
        </div>

        {/* 右侧 1 栏：记忆蓄水池 (FSRS Hub) 与日程 */}
        <div className="space-y-5">
          <SocraticCard variant="quiet">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-secondary" />
                <h2 className="text-sm font-bold text-on-surface">记忆蓄水池 (FSRS)</h2>
              </div>
              <Link to="/reviews" className="text-xs text-primary font-semibold hover:underline">
                进入闪卡池
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-2 mb-4">
              <div className="text-center p-2.5 rounded-xl bg-primary-container/40">
                <div className="text-xl font-extrabold text-primary leading-tight">
                  {reviewDueCount}
                </div>
                <div className="text-[11px] text-on-surface-variant mt-0.5">待复习</div>
              </div>
              <div className="text-center p-2.5 rounded-xl bg-surface-container">
                <div className="text-xl font-extrabold text-on-surface leading-tight">
                  {reviewCompletedToday}
                </div>
                <div className="text-[11px] text-on-surface-variant mt-0.5">今日巩固</div>
              </div>
              <div className="text-center p-2.5 rounded-xl bg-secondary-container/40">
                <div className="text-xl font-extrabold text-secondary leading-tight">
                  {reviewStats?.overdue_tasks || 0}
                </div>
                <div className="text-[11px] text-on-surface-variant mt-0.5">临界遗忘</div>
              </div>
            </div>

            {/* 今日完成度 */}
            <div className="mb-4">
              <div className="flex justify-between text-xs mb-1.5 font-medium">
                <span className="text-on-surface-variant">今日抗遗忘率</span>
                <span className="text-primary font-bold">{reviewProgress}%</span>
              </div>
              <div className="w-full bg-surface-container-high rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-secondary h-full rounded-full transition-all duration-500 ease-out"
                  style={{ width: `${reviewProgress}%` }}
                />
              </div>
            </div>

            {todayReviews.length > 0 ? (
              <div className="space-y-2 mb-4">
                <span className="text-xs font-semibold text-on-surface-variant block mb-1">
                  优先唤醒卡片：
                </span>
                {todayReviews.map((task) => (
                  <div
                    key={task._id}
                    onClick={() => navigate('/reviews')}
                    className="flex items-center justify-between p-2.5 bg-surface-container-low/80 hover:bg-surface-container rounded-xl cursor-pointer transition-colors text-xs"
                  >
                    <span className="text-on-surface font-medium truncate mr-2">
                      {task.concept}
                    </span>
                    <span className="text-secondary font-bold shrink-0">
                      {formatDueDate(task.due_at)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-surface-container-low text-center text-xs text-on-surface-variant mb-4">
                ✨ 暂无紧急到期卡片，记忆网络处于稳定区
              </div>
            )}

            <Button
              variant="secondary"
              size="md"
              className="w-full"
              onClick={() => navigate('/reviews')}
              icon={<RotateCcw className="w-4 h-4" />}
            >
              开启 FSRS 闪卡复盘
            </Button>
          </SocraticCard>

          {/* AI 教学大脑阶段 B：学习状态速览（掌握度 / 材料 / 遗忘预警） */}
          {(masteryOverview || materialsView || forgettingViews.length > 0) && (
            <SocraticCard variant="quiet">
              <div className="flex items-center gap-2 mb-4">
                <BookOpen className="w-4 h-4 text-primary" />
                <h2 className="text-sm font-bold text-on-surface">学习状态速览</h2>
              </div>

              {masteryOverview && masteryOverview.total > 0 && (
                <div className="mb-4">
                  <div className="flex justify-between text-xs mb-1.5 font-medium">
                    <span className="text-on-surface-variant">概念掌握度</span>
                    <span className="text-primary font-bold">{masteryOverview.averagePercent}%</span>
                  </div>
                  <div className="flex h-2 w-full rounded-full overflow-hidden bg-surface-container-high">
                    <div className="bg-primary" style={{ width: `${(masteryOverview.mastered / masteryOverview.total) * 100}%` }} />
                    <div className="bg-secondary" style={{ width: `${(masteryOverview.learning / masteryOverview.total) * 100}%` }} />
                    <div className="bg-tertiary" style={{ width: `${(masteryOverview.weak / masteryOverview.total) * 100}%` }} />
                  </div>
                  <div className="flex justify-between text-[11px] text-on-surface-variant mt-1.5">
                    <span>已掌握 {masteryOverview.mastered}</span>
                    <span>学习中 {masteryOverview.learning}</span>
                    <span>薄弱 {masteryOverview.weak}</span>
                  </div>
                </div>
              )}

              {materialsView && (
                <div className="grid grid-cols-3 gap-2 mb-4">
                  <div className="text-center p-2.5 rounded-xl bg-surface-container">
                    <div className="text-lg font-extrabold text-on-surface leading-tight">{materialsView.annotations}</div>
                    <div className="text-[11px] text-on-surface-variant mt-0.5">PDF 划线</div>
                  </div>
                  <div className="text-center p-2.5 rounded-xl bg-surface-container">
                    <div className="text-lg font-extrabold text-on-surface leading-tight">{materialsView.files}</div>
                    <div className="text-[11px] text-on-surface-variant mt-0.5">学习文件</div>
                  </div>
                  <div className="text-center p-2.5 rounded-xl bg-surface-container">
                    <div className="text-lg font-extrabold text-on-surface leading-tight">{materialsView.cards}</div>
                    <div className="text-[11px] text-on-surface-variant mt-0.5">复习卡</div>
                  </div>
                </div>
              )}

              {forgettingViews.length > 0 && (
                <div>
                  <div className="flex items-center gap-1 text-xs font-semibold text-on-surface-variant mb-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-secondary" />
                    遗忘预警
                  </div>
                  <div className="space-y-1.5">
                    {forgettingViews.map((alert) => (
                      <div
                        key={alert.id}
                        onClick={() => navigate('/reviews')}
                        className="flex items-center justify-between p-2.5 bg-surface-container-low/80 hover:bg-surface-container rounded-xl cursor-pointer transition-colors text-xs"
                      >
                        <span className="text-on-surface font-medium truncate mr-2">{alert.concept}</span>
                        <span className="text-secondary font-bold shrink-0">
                          {alert.retrievabilityPercent != null ? `R=${alert.retrievabilityPercent}%` : '待复习'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </SocraticCard>
          )}

          {/* AI 教学大脑阶段 C：考试目标倒推 */}
          <ExamPlanCard
            view={examPlanView}
            generating={examPlanGenerating}
            onGenerate={handleGenerateExamPlan}
          />

          {/* 快捷开辟新主题 */}
          <div
            onClick={() => navigate('/new-topic')}
            className="p-4 rounded-2xl border border-dashed border-outline-variant hover:border-primary/60 bg-surface-container-low/40 hover:bg-surface transition-all cursor-pointer flex items-center justify-between group"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-primary-container text-primary flex items-center justify-center">
                <PlusCircle className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-on-surface group-hover:text-primary transition-colors">
                  开辟全新领域路线
                </p>
                <p className="text-[11px] text-on-surface-variant">AI 自动生成依赖树</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-on-surface-variant group-hover:text-primary transition-colors" />
          </div>
        </div>

      </div>
    </div>
  )
}
