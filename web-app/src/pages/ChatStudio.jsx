// Adapted from Curator: frontend/src/pages/ChatStudio.jsx
import { useState, useRef, useEffect, useCallback } from 'react'
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  MessageSquare,
  FileText,
  History,
  Sparkles,
  Send,
  BookOpen,
  FolderOpen,
} from 'lucide-react'
import MaterialIcon from '../components/icons/MaterialIcon'
import Button from '../components/ui/Button'
import ResizableSplitter from '../components/ui/ResizableSplitter'
import EvidenceGem from '../components/ui/EvidenceGem'
import PDFReader from '../components/domain/PDFReader'
import MaterialSidebar from '../components/domain/MaterialSidebar'
import MaterialLibrary from '../components/domain/MaterialLibrary'
import ZhihuCitationCard from '../components/zhihu/ZhihuCitationCard'
import { buildZhihuQuery, searchZhihu } from '../lib/zhihu'
import { useWorkbench } from '../hooks/useWorkbench'
import { useTopic } from '../contexts/TopicContext'
import MarkdownNotesEditor from '../components/domain/MarkdownNotesEditor'
import { useUser } from '../hooks/useUser'
import { learningContexts, learningGoals, learningSessions, sessionMessages, sessionTaskCards, roadmaps, roadmapStages, achievementChecker, getCurrentUserId } from '../lib/database'
import { buildChatSearchParams, buildNodeTransitionMessage, buildSessionTaskCard, resolveChatTaskTopic, resolveNextLearningNode, resolveRoadmapTitle } from '../lib/learning-domain'
import {
  buildNodeTaskCard,
  evaluateNodeMasteryProgress,
  findReviewableCompletedNode,
  inferEvidenceSignal,
  shouldGenerateReviewForNode,
} from '../lib/knowledge-canvas-domain'
import {
  buildEditedConversation,
  buildChatInitKey,
  buildQuickActionUserMessage,
  buildRegeneratedConversation,
  buildReviewGenerationErrorMessage,
  buildSessionWeaknessProfile,
  buildVisibleMessages,
  buildWelcomeMessage,
  canEditMessage,
  canRegenerateMessage,
  countRealSessionMessages,
  hasRealSessionContent,
  normalizeSessionMessages,
  resolveRestoredChatState,
  shouldSubmitChatInput,
} from '../lib/chat-domain'
import { getMarkdownCodeLanguage, safeMarkdownUrl } from '../lib/markdown-domain'
import { normalizeRagMaterials } from '../lib/rag-materials-domain'
import {
  generateSocraticResponse,
  submitCheckletAnswer,
  generateHint,
  generateReExplanation,
  generateStillConfused,
  generateAlternateExplanation,
  generateReviewTasks,
} from '../lib/ai'

const PHASES = [
  { id: 'explain', label: '讲解', desc: '定义核心机制' },
  { id: 'example', label: '举例', desc: '逐步演示操作' },
  { id: 'compare', label: '对比', desc: '与数组进行比较' },
  { id: 'transfer', label: '迁移', desc: '应用到新问题' },
]

const CHAT_CACHE_PREFIX = 'learn-chat-messages:'
const MARKDOWN_PLUGINS = [remarkGfm]

const markdownComponents = {
  h1(props) {
    return <h1 {...props} className="mt-4 mb-2 text-lg font-bold text-on-surface first:mt-0" />
  },
  h2(props) {
    return <h2 {...props} className="mt-4 mb-2 text-base font-bold text-on-surface first:mt-0" />
  },
  h3(props) {
    return <h3 {...props} className="mt-3 mb-2 text-sm font-bold text-primary first:mt-0" />
  },
  p(props) {
    return <p {...props} className="my-2 leading-relaxed first:mt-0 last:mb-0" />
  },
  ul(props) {
    return <ul {...props} className="my-2 list-disc space-y-1 pl-5" />
  },
  ol(props) {
    return <ol {...props} className="my-2 list-decimal space-y-1 pl-5" />
  },
  li(props) {
    return <li {...props} className="pl-1 leading-relaxed" />
  },
  strong(props) {
    return <strong {...props} className="font-semibold text-on-surface" />
  },
  em(props) {
    return <em {...props} className="text-on-surface-variant" />
  },
  blockquote(props) {
    return (
      <blockquote
        {...props}
        className="my-3 border-l-4 border-primary/30 bg-primary/5 py-2 pl-3 pr-2 text-on-surface-variant"
      />
    )
  },
  hr(props) {
    return <hr {...props} className="my-4 border-outline-variant/40" />
  },
  a(props) {
    const { href, children, node, ...rest } = props
    void node
    const safeHref = safeMarkdownUrl(href)
    if (!safeHref) return <span>{children}</span>
    return (
      <a
        {...rest}
        href={safeHref}
        target="_blank"
        rel="noreferrer"
        className="font-medium text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary"
      >
        {children}
      </a>
    )
  },
  table(props) {
    return (
      <div className="my-3 overflow-x-auto rounded-xl border border-outline-variant/20">
        <table {...props} className="min-w-full border-collapse text-left text-xs" />
      </div>
    )
  },
  th(props) {
    return <th {...props} className="border-b border-outline-variant/30 bg-surface-container px-3 py-2 font-semibold" />
  },
  td(props) {
    return <td {...props} className="border-b border-outline-variant/20 px-3 py-2 align-top last:border-b-0" />
  },
  pre(props) {
    return <>{props.children}</>
  },
  code(props) {
    const { children, className, node, ...rest } = props
    void node
    const rawCode = String(children).replace(/\n$/, '')
    const isBlock = Boolean(className?.includes('language-') || rawCode.includes('\n'))

    if (isBlock) {
      const language = getMarkdownCodeLanguage(className)
      return (
        <div className="my-3 overflow-hidden rounded-xl border border-outline-variant/20 bg-surface-container-lowest">
          <div className="flex items-center justify-between border-b border-outline-variant/20 bg-surface-container px-3 py-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
              {language}
            </span>
          </div>
          <pre className="overflow-x-auto p-3 text-xs leading-relaxed">
            <code {...rest} className="font-mono text-on-surface">
              {rawCode}
            </code>
          </pre>
        </div>
      )
    }

    return (
      <code
        {...rest}
        className="rounded-md bg-primary/8 px-1.5 py-0.5 font-mono text-[0.9em] text-primary"
      >
        {children}
      </code>
    )
  },
  img(props) {
    const { src, alt, node, ...rest } = props
    void node
    const safeSrc = safeMarkdownUrl(src)
    if (!safeSrc) return null
    return (
      <img
        {...rest}
        src={safeSrc}
        alt={alt || ''}
        loading="lazy"
        className="my-3 max-h-96 max-w-full rounded-xl border border-outline-variant/20 object-contain"
      />
    )
  },
}

const readCachedSessionMessages = (sessionId) => {
  if (!sessionId || typeof window === 'undefined') return []
  try {
    const raw = window.sessionStorage.getItem(`${CHAT_CACHE_PREFIX}${sessionId}`)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

const writeCachedSessionMessages = (sessionId, messages) => {
  if (!sessionId || typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(
      `${CHAT_CACHE_PREFIX}${sessionId}`,
      JSON.stringify((messages || []).map(message => ({
        id: message.id,
        dbId: message.dbId,
        role: message.role,
        content: message.content,
        phase: message.phase || null,
        understandingLevel: message.understandingLevel,
        status: message.status || 'active',
        createdAt: message.createdAt || null,
        metadata: message.metadata || {},
      }))),
    )
  } catch {
    // Cache is a best-effort UX layer; CloudBase remains the source of truth.
  }
}

const isPersistedMessageId = (id) => {
  if (!id || typeof id !== 'string') return false
  return !id.startsWith('temp-') && !id.startsWith('welcome-') && !id.startsWith('local-')
}

export default function ChatStudio() {
  const [messages, setMessages] = useState([])
  const [inputValue, setInputValue] = useState('')
  const [isThinking, setIsThinking] = useState(false)
  const [isInitializingSession, setIsInitializingSession] = useState(true)
  const [activePhase, setActivePhase] = useState(0)
  const [, setPhaseMsgCount] = useState(0)
  const [isSessionComplete, setIsSessionComplete] = useState(false)
  const [showHistory, setShowHistory] = useState(
    () => new URLSearchParams(window.location.search).get('history') === 'true'
  )
  const [currentSession, setCurrentSession] = useState(null)
  const [taskCard, setTaskCard] = useState(null)
  const { setTopic, clearTopic } = useTopic()

  const [currentNode, setCurrentNode] = useState(null)
  const [roadmapNodes, setRoadmapNodes] = useState([])
  // 同步主题标题到全局 TopBar（使用 ref 避免 effect 中 setState 引发级联渲染）
  const topicSyncRef = useRef(null)
  useEffect(() => {
    const topicKey = `${taskCard?.topic}|${taskCard?.stage_title}|${currentNode?.title}`
    if (taskCard?.topic && topicSyncRef.current !== topicKey) {
      topicSyncRef.current = topicKey
      setTopic(taskCard.topic, taskCard.stage_title || currentNode?.title)
    }
    return () => {
      if (topicSyncRef.current) {
        clearTopic()
        topicSyncRef.current = null
      }
    }
  }, [taskCard?.topic, taskCard?.stage_title, currentNode?.title, setTopic, clearTopic])

  // P2 WS-C：通关小测（最小功能性 UI；视觉重构属 UI 专项任务）
  const [activeChecklet, setActiveChecklet] = useState(null)
  const [checkletAnswers, setCheckletAnswers] = useState({})
  const [checkletResult, setCheckletResult] = useState(null)
  const [submittingChecklet, setSubmittingChecklet] = useState(false)
  const [history, setHistory] = useState([])
  const [understandingLevel, setUnderstandingLevel] = useState(0)
  const [currentConcepts, setCurrentConcepts] = useState([])
  const [xpToast, setXpToast] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [isGeneratingReviews, setIsGeneratingReviews] = useState(false)
  const [reviewGenerationError, setReviewGenerationError] = useState('')
  const [editingMessage, setEditingMessage] = useState(null)
  const [copiedMessageId, setCopiedMessageId] = useState(null)
  const [noteTitle, setNoteTitle] = useState('')
  const [noteSnippet, setNoteSnippet] = useState(null)
  const [rightWorkbenchTab, setRightWorkbenchTab] = useState('chat') // 'chat' | 'notes' | 'materials' | 'library'
  const [mobilePane, setMobilePane] = useState('workspace')
  const [ragMaterials, setRagMaterials] = useState([]) // AI 教学大脑阶段 A：本轮 AI 引用材料
  const [zhihuResult, setZhihuResult] = useState(null)
  const [zhihuLoading, setZhihuLoading] = useState(false)
  const [zhihuError, setZhihuError] = useState('')
  const { state: workbenchState } = useWorkbench()
  const chatEndRef = useRef(null)
  const textareaRef = useRef(null)
  const messagesRef = useRef([])
  const nextIdRef = useRef(100)
  const lastInitKeyRef = useRef('')
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const { recordLearningActivity, updateXP } = useUser()
  const navState = location.state
  const requestedSessionId = searchParams.get('session') || navState?.sessionId || ''
  const requestedRoadmapId = searchParams.get('roadmap') || navState?.roadmapId || ''
  const requestedStageId = searchParams.get('stage') || navState?.stageId || ''
  const newChatFlag = searchParams.get('new') || ''
  const chatInitKey = buildChatInitKey({
    sessionId: requestedSessionId,
    roadmapId: requestedRoadmapId,
    stageId: requestedStageId,
    newFlag: newChatFlag,
  })

  useEffect(() => {
    if (newChatFlag === 'true') {
      navigate('/new-topic', { replace: true })
      return
    }
    if (lastInitKeyRef.current === chatInitKey) return
    lastInitKeyRef.current = chatInitKey

    const initSession = async () => {
      setIsInitializingSession(true)
      try {
        const persistedContext = await learningContexts.get().catch(() => null)
        const activeRequestedSessionId = requestedSessionId || persistedContext?.active_session_id
        const activeRequestedRoadmapId = requestedRoadmapId || persistedContext?.active_roadmap_id
        const activeRequestedStageId = requestedStageId || persistedContext?.active_stage_id
        const hasScopedEntry = Boolean(activeRequestedRoadmapId || activeRequestedStageId)
        const currentUserId = await getCurrentUserId().catch(() => '')
        let session = null
        let sessionSource = ''
        let card = null
        let learningContext = null

        const loadLearningContext = async (roadmapId, stageId) => {
          if (!roadmapId) return null
          const roadmap = await roadmaps.getById(roadmapId).catch(() => null)
          if (!roadmap) return null
          const stages = await roadmapStages.getByRoadmap(roadmapId).catch(() => [])
          const stage = stages.find(item => item._id === stageId)
            || stages.find(item => item.status === 'active')
            || stages[0]
            || null
          const goal = roadmap.learning_goal_id
            ? await learningGoals.getById(roadmap.learning_goal_id).catch(() => null)
            : null
          return { roadmap, stage, goal, stages }
        }

        if (activeRequestedRoadmapId) {
          learningContext = await loadLearningContext(activeRequestedRoadmapId, activeRequestedStageId)
        }

        if (activeRequestedSessionId) {
          session = await learningSessions.getById(activeRequestedSessionId).catch(() => null)
          if (session?.status === 'deleted') session = null
          if (session) sessionSource = requestedSessionId ? 'url' : 'persisted-context'
        }

        if (!session) {
          session = await learningSessions.getResumeCandidate(
            hasScopedEntry
              ? { roadmapId: activeRequestedRoadmapId, stageId: activeRequestedStageId }
              : {},
          )
          if (session) sessionSource = 'resume-candidate'
        }

        if (!session && !hasScopedEntry) {
          navigate('/new-topic', { replace: true })
          return
        }

        if (!session) {
          const currentRoadmap = learningContext?.roadmap

          if (!currentRoadmap) {
            navigate('/new-topic', { replace: true })
            return
          }

          const currentStageId = activeRequestedStageId || learningContext?.stage?._id || null
          const topic = navState?.topic || resolveRoadmapTitle(
            currentRoadmap,
            learningContext?.goal ? [learningContext.goal] : [],
          )

          const sessionId = await learningSessions.create({
            roadmap_id: currentRoadmap?._id || null,
            current_stage_id: currentStageId,
            phase: 'explain',
            topic,
          })
          session = await learningSessions.getById(sessionId)
          sessionSource = 'created'
        }

        if (!learningContext && session.roadmap_id) {
          learningContext = await loadLearningContext(
            session.roadmap_id,
            session.stage_id || session.current_stage_id,
          )
        }

        setCurrentNode(learningContext?.stage || null)
        setRoadmapNodes(learningContext?.stages || [])
        setCurrentSession(session)
        const activeRoadmapId = session.roadmap_id || activeRequestedRoadmapId || null
        const activeStageId = session.stage_id || session.current_stage_id || activeRequestedStageId || null
        await learningContexts.upsert({
          active_goal_id: learningContext?.roadmap?.learning_goal_id || persistedContext?.active_goal_id || null,
          active_roadmap_id: activeRoadmapId,
          active_stage_id: activeStageId,
          active_session_id: session._id,
        }).catch(console.error)
        setSearchParams(buildChatSearchParams({
          sessionId: session._id,
          roadmapId: activeRoadmapId,
          stageId: activeStageId,
        }), { replace: true })

        if (navState?.taskCardId) {
          try {
            const cards = await sessionTaskCards.getBySession(session._id)
            card = cards || null
            if (!card) {
              card = await sessionTaskCards.getByRoadmap(navState.roadmapId)
            }
          } catch (error) {
            console.warn('Failed to load task card:', error)
          }
        }

        if (!card) {
          card = await sessionTaskCards.getBySession(session._id)
        }

        if (!card && activeRequestedRoadmapId) {
          card = await sessionTaskCards.getByRoadmap(activeRequestedRoadmapId)
        }

        if (learningContext && (hasScopedEntry || !card?.topic || card?.success_criteria?.includes('undefined'))) {
          const scopedTopic = resolveChatTaskTopic({
            goal: learningContext.goal,
            hasScopedEntry,
            navTopic: navState?.topic,
            roadmap: learningContext.roadmap,
            sessionTopic: session.topic,
          })
          const normalizedCard = learningContext.stage
            ? buildNodeTaskCard({
              sessionId: session._id,
              roadmap: learningContext.roadmap,
              node: learningContext.stage,
              existingCard: card || {},
              topic: scopedTopic,
            })
            : buildSessionTaskCard({
              sessionId: session._id,
              roadmap: learningContext.roadmap,
              stage: learningContext.stage,
              goal: learningContext.goal,
              existingCard: card || {},
              topic: scopedTopic,
            })

          if (!card || card.session_id !== session._id) {
            const cardId = await sessionTaskCards.create(normalizedCard)
            card = { ...normalizedCard, _id: cardId }
          } else {
            await sessionTaskCards.update(card._id, normalizedCard)
            card = { ...card, ...normalizedCard }
          }

          if (normalizedCard.topic && session.topic !== normalizedCard.topic) {
            await learningSessions.update(session._id, { topic: normalizedCard.topic })
            session = { ...session, topic: normalizedCard.topic }
            setCurrentSession(session)
          }
        } else if (card && card.session_id !== session._id) {
          const cardId = await sessionTaskCards.create({
            session_id: session._id,
            roadmap_id: card.roadmap_id,
            learning_goal_id: card.learning_goal_id,
            topic: card.topic,
            objective: card.objective,
            stage_title: card.stage_title,
            phase: card.phase,
            question_focus: card.question_focus,
            success_criteria: card.success_criteria,
            key_concepts: card.key_concepts || [],
          })
          card = { ...card, _id: cardId, session_id: session._id }
        }

        setTaskCard(card)
        setCurrentConcepts(card?.key_concepts || [])

        const sessionUserId = session.user_id || session.userId || session._openid || ''
        const includeLegacyMessages = sessionSource !== 'url' || sessionUserId === currentUserId
        const historyMessages = await sessionMessages.getBySession(session._id, {
          includeLegacy: includeLegacyMessages,
          serverFallback: true,
        })
        const cachedMessages = normalizeSessionMessages(readCachedSessionMessages(session._id))
        const welcomeMessage = session.status !== 'completed'
          ? buildWelcomeMessage({
            topic: navState?.topic || card?.topic || session.topic,
            concepts: card?.key_concepts || [],
            node: learningContext?.stage || card || null,
            id: `welcome-${session._id}`,
          })
          : null
        const restoredMessages = historyMessages.length > 0 ? historyMessages : cachedMessages
        const visibleMessages = buildVisibleMessages(
          restoredMessages,
          welcomeMessage,
        )

        setMessages(visibleMessages)
        const latestAssistant = [...restoredMessages].reverse().find(message => message.role === 'assistant')
        setRagMaterials(normalizeRagMaterials(latestAssistant?.metadata?.ragMaterials))

        const restoredState = resolveRestoredChatState({ session, messages: restoredMessages })
        setUnderstandingLevel(restoredState.understandingLevel)
        const phaseIdx = PHASES.findIndex(p => p.id === restoredState.phase)
        if (phaseIdx >= 0) setActivePhase(phaseIdx)
        setIsSessionComplete(session.status === 'completed')
        setIsInitializingSession(false)
      } catch (error) {
        console.error('Failed to initialize session:', error)
        lastInitKeyRef.current = ''
        setMessages([{
          id: 1,
          role: 'assistant',
          content: '你好！欢迎开始新的学习旅程。\n\n你想学习什么？请告诉我你想深入理解的概念或问题，我会引导你一步步掌握它。',
        }])
        setIsInitializingSession(false)
      }
    }
    initSession()
  }, [chatInitKey, navigate, navState, newChatFlag, requestedRoadmapId, requestedSessionId, requestedStageId, setSearchParams])

  useEffect(() => {
    if (!showHistory) return
    const loadHistory = async () => {
      try {
        const sessions = await learningSessions.getAll()
        const filtered = sessions.filter(s => s.status !== 'deleted')

        const historyWithCounts = []
        for (const session of filtered) {
          try {
            const messages = await sessionMessages.getBySession(session._id, {
              includeLegacy: true,
              serverFallback: true,
            })
            if (hasRealSessionContent(messages)) {
              const messageDate = session.updated_at || session.updatedAt || session.created_at || session.createdAt || session.started_at
              historyWithCounts.push({
                id: session._id,
                topic: session.topic || '学习会话',
                date: messageDate ? new Date(messageDate).toLocaleDateString() : '',
                msgCount: countRealSessionMessages(messages),
                phase: session.phase,
              })
            }
          } catch (error) {
            console.warn('Failed to load messages for session:', session._id, error)
          }
        }

        setHistory(historyWithCounts)
      } catch (error) {
        console.error('Failed to load history:', error)
      }
    }
    loadHistory()
  }, [showHistory])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isThinking])

  useEffect(() => {
    messagesRef.current = messages
    if (currentSession?._id && messages.length > 0) {
      writeCachedSessionMessages(currentSession._id, messages)
    }
  }, [messages, currentSession?._id])

  useEffect(() => {
    if (!currentSession) return
    learningSessions.update(currentSession._id, {
      understanding_level: understandingLevel,
      phase: PHASES[activePhase]?.id || null,
    }).catch(console.error)
  }, [understandingLevel, activePhase, currentSession])

  const addAiMessage = useCallback((content, options = {}) => {
    const aiId = options.id || `local-ai-${nextIdRef.current++}`
    const message = {
      id: aiId,
      dbId: options.dbId || options.id || null,
      role: 'assistant',
      content,
      phase: options.phase || PHASES[activePhase]?.id || null,
      status: options.status || 'active',
      createdAt: options.createdAt || new Date().toISOString(),
      metadata: options.metadata || {},
    }
    setMessages((prev) => [...prev, message])
    return message
  }, [activePhase])

  const addPersistedAiMessage = useCallback(async (content, metadata = {}) => {
    const localMessage = addAiMessage(content, {
      status: 'pending',
      metadata,
    })

    if (!currentSession?._id) return localMessage

    try {
      const messageId = await sessionMessages.create({
        session_id: currentSession._id,
        sessionId: currentSession._id,
        sender: 'ai',
        role: 'assistant',
        content,
        phase: PHASES[activePhase]?.id || null,
        metadata,
      })
      setMessages(prev => prev.map(message => (
        message.id === localMessage.id
          ? { ...message, id: messageId, dbId: messageId, status: 'active' }
          : message
      )))
      return { ...localMessage, id: messageId, dbId: messageId, status: 'active' }
    } catch (error) {
      console.warn('[ChatStudio] 助手消息持久化失败:', error.message)
      setMessages(prev => prev.map(message => (
        message.id === localMessage.id
          ? { ...message, status: 'local-only' }
          : message
      )))
      return localMessage
    }
  }, [activePhase, addAiMessage, currentSession])

  const handleNodeComplete = useCallback(async (evidenceCollected = {}, finalUnderstandingLevel = understandingLevel) => {
    if (!currentSession || isSessionComplete) return

    updateXP(50)
    setXpToast(true)
    setTimeout(() => setXpToast(false), 2500)

    await addPersistedAiMessage(
      `🏆 当前知识节点「${taskCard?.stage_title || currentNode?.title || taskCard?.topic || '学习节点'}」已经完成。\n\n我已经记录本节点的理解证据。接下来你可以进入复习，或回到知识树继续下一个节点。`,
      {
        type: 'node_complete',
        nodeId: taskCard?.node_id || currentNode?._id || currentNode?.id || null,
        evidence: evidenceCollected,
      },
    )

    const summaryVersion = (currentSession.summary_version || 0) + 1
    // P0-5：把会话中的挣扎信号（still-confused/hint/重讲/换讲法）与阶段分布带入摘要，
    // 让复习生成端「围绕薄弱点出题」的适配（detectReviewFocus）第一次拿到真实输入
    const weaknessProfile = buildSessionWeaknessProfile(messages)
    const summary = {
      topic: taskCard?.topic || currentSession.topic || '学习主题',
      objective: taskCard?.objective || '理解核心概念',
      nodeTitle: taskCard?.stage_title || currentNode?.title || null,
      keyConcepts: currentConcepts.length > 0 ? currentConcepts : (taskCard?.key_concepts || []),
      evidenceCollected,
      understandingLevel: finalUnderstandingLevel * 10,
      weaknesses: weaknessProfile.weaknesses,
      phaseDistribution: weaknessProfile.phaseDistribution,
    }

    await learningSessions.complete(currentSession._id, {
      summary,
      summary_version: summaryVersion,
      review_generation_status: 'not_requested',
    }).catch(console.error)

    const stageId = currentSession.current_stage_id || currentSession.stage_id || taskCard?.node_id || currentNode?._id
    let progression = null
    if (currentSession.roadmap_id && stageId) {
      progression = await roadmapStages.advanceRoadmap(currentSession.roadmap_id, stageId).catch((error) => {
        console.error(error)
        return null
      })
      await roadmapStages.update(stageId, {
        evidence_collected: evidenceCollected,
        locked_at: new Date(),
      }).catch(console.error)
    }

    const completedSession = {
      ...currentSession,
      summary,
      summary_version: summaryVersion,
      review_generation_status: 'not_requested',
      status: 'completed',
    }

    if (currentSession.roadmap_id && progression?.nextStageId) {
      const [updatedStages, roadmap] = await Promise.all([
        roadmapStages.getByRoadmap(currentSession.roadmap_id).catch(() => []),
        roadmaps.getById(currentSession.roadmap_id).catch(() => null),
      ])
      setRoadmapNodes(updatedStages)
      const nextNode = resolveNextLearningNode(updatedStages, progression)

      if (nextNode) {
        const roadmapTopic = resolveRoadmapTitle(roadmap || { title: taskCard?.topic || currentSession.topic }, [])
        const allSessions = await learningSessions.getAll().catch(() => [])
        let nextSession = allSessions.find(session => (
          session
          && session.status !== 'deleted'
          && session.status !== 'completed'
          && session.roadmap_id === currentSession.roadmap_id
          && (session.stage_id || session.current_stage_id) === nextNode._id
        ))

        if (!nextSession) {
          const nextSessionId = await learningSessions.create({
            roadmap_id: currentSession.roadmap_id,
            current_stage_id: nextNode._id,
            phase: 'explain',
            topic: roadmapTopic,
          })
          nextSession = await learningSessions.getById(nextSessionId)
        }

        if (nextSession) {
          const existingNextCard = await sessionTaskCards.getBySession(nextSession._id).catch(() => null)
          const nextCardData = buildNodeTaskCard({
            sessionId: nextSession._id,
            roadmap: roadmap || {
              _id: currentSession.roadmap_id,
              learning_goal_id: taskCard?.learning_goal_id || null,
              title: roadmapTopic,
            },
            node: nextNode,
            existingCard: existingNextCard || {},
            topic: roadmapTopic,
          })
          const nextCard = existingNextCard
            ? { ...existingNextCard, ...nextCardData }
            : { ...nextCardData, _id: await sessionTaskCards.create(nextCardData) }
          if (existingNextCard) {
            await sessionTaskCards.update(existingNextCard._id, nextCardData).catch(console.error)
          }

          const nextHistoryRecords = await sessionMessages.getBySession(nextSession._id, {
            includeLegacy: true,
            serverFallback: true,
          }).catch(() => [])
          let nextVisibleMessages = normalizeSessionMessages(nextHistoryRecords)
          const isFreshNextSession = nextVisibleMessages.length === 0
          const nextPhase = isFreshNextSession ? 'explain' : (nextSession.phase || 'explain')
          const nextUnderstandingLevel = isFreshNextSession ? 0 : (nextSession.understanding_level ?? 0)

          await learningSessions.update(nextSession._id, {
            roadmap_id: currentSession.roadmap_id,
            stage_id: nextNode._id,
            phase: nextPhase,
            topic: nextCardData.topic,
            status: 'active',
            understanding_level: nextUnderstandingLevel,
          }).catch(console.error)

          if (isFreshNextSession) {
            const transitionContent = buildNodeTransitionMessage({
              topic: nextCardData.topic,
              completedNode: currentNode || taskCard,
              nextNode,
            })
            const transitionMessageId = await sessionMessages.create({
              session_id: nextSession._id,
              sessionId: nextSession._id,
              sender: 'ai',
              role: 'assistant',
              content: transitionContent,
              phase: 'explain',
              metadata: {
                type: 'node_transition',
                fromNodeId: taskCard?.node_id || currentNode?._id || currentNode?.id || null,
                toNodeId: nextNode._id || nextNode.id || null,
              },
            }).catch((error) => {
              console.warn('[ChatStudio] 新节点过渡消息持久化失败:', error.message)
              return null
            })
            nextVisibleMessages = [{
              id: transitionMessageId || `welcome-${nextSession._id}`,
              dbId: transitionMessageId || null,
              role: 'assistant',
              content: transitionContent,
              phase: 'explain',
              status: transitionMessageId ? 'active' : 'local-only',
              createdAt: new Date().toISOString(),
              metadata: {
                type: 'node_transition',
                fromNodeId: taskCard?.node_id || currentNode?._id || currentNode?.id || null,
                toNodeId: nextNode._id || nextNode.id || null,
              },
            }]
          }

          const normalizedNextSession = {
            ...nextSession,
            roadmap_id: currentSession.roadmap_id,
            stage_id: nextNode._id,
            current_stage_id: nextNode._id,
            phase: nextPhase,
            topic: nextCardData.topic,
            understanding_level: nextUnderstandingLevel,
            status: 'active',
          }
          await learningContexts.upsert({
            active_goal_id: roadmap?.learning_goal_id || taskCard?.learning_goal_id || null,
            active_roadmap_id: currentSession.roadmap_id,
            active_stage_id: nextNode._id,
            active_session_id: nextSession._id,
          }).catch(console.error)

          const nextParams = buildChatSearchParams({
            sessionId: nextSession._id,
            roadmapId: currentSession.roadmap_id,
            stageId: nextNode._id,
          })
          lastInitKeyRef.current = buildChatInitKey({
            sessionId: nextSession._id,
            roadmapId: currentSession.roadmap_id,
            stageId: nextNode._id,
          })
          setSearchParams(nextParams, { replace: true })
          setCurrentSession(normalizedNextSession)
          setTaskCard(nextCard)
          setCurrentNode(nextNode)
          setCurrentConcepts(nextCardData.key_concepts || [])
          setUnderstandingLevel(nextUnderstandingLevel)
          setActivePhase(Math.max(0, PHASES.findIndex(phase => phase.id === nextPhase)))
          setPhaseMsgCount(0)
          setIsSessionComplete(false)
          setReviewGenerationError('')
          setMessages(nextVisibleMessages)
          achievementChecker.checkAndUnlock().catch(console.error)
          return
        }
      }
    }

    setActivePhase(PHASES.length)
    setIsSessionComplete(true)
    setTaskCard(card => card ? { ...card, evidence_collected: evidenceCollected } : card)
    setCurrentNode(node => node ? {
      ...node,
      evidence_collected: evidenceCollected,
      status: 'completed',
      locked_at: new Date().toISOString(),
    } : node)
    setCurrentSession(completedSession)
    achievementChecker.checkAndUnlock().catch(console.error)
  }, [addPersistedAiMessage, currentConcepts, currentNode, currentSession, isSessionComplete, messages, setSearchParams, taskCard, understandingLevel, updateXP])

  const handleLoadSession = async (sessionId) => {
    try {
      setShowHistory(false)
      const session = await learningSessions.getById(sessionId)
      if (!session) {
        console.error('Session not found:', sessionId)
        return
      }
      setCurrentSession(session)
      const roadmapId = session.roadmap_id || null
      const stageId = session.stage_id || session.current_stage_id || null
      await learningContexts.upsert({
        active_roadmap_id: roadmapId,
        active_stage_id: stageId,
        active_session_id: sessionId,
      }).catch(console.error)
      setSearchParams(buildChatSearchParams({ sessionId, roadmapId, stageId }), { replace: true })

      const card = await sessionTaskCards.getBySession(sessionId)
      setTaskCard(card)
      setCurrentNode(card ? {
        _id: card.node_id || card.stage_id || session.stage_id || session.current_stage_id,
        title: card.stage_title || card.topic,
        objective: card.objective,
        key_concepts: card.key_concepts || [],
        evidence_required: card.evidence_required || [],
        evidence_collected: card.evidence_collected || {},
        mastery_cap: card.mastery_cap,
        review_trigger: card.review_trigger,
        review_generated_at: card.review_generated_at,
        status: session.status === 'completed' ? 'completed' : 'active',
      } : null)

      const historyMessages = await sessionMessages.getBySession(sessionId, {
        includeLegacy: true,
        serverFallback: true,
      })
      const cachedMessages = normalizeSessionMessages(readCachedSessionMessages(sessionId))
      const restoredMessages = historyMessages.length > 0 ? historyMessages : cachedMessages
      const visibleMessages = buildVisibleMessages(
        restoredMessages,
        session.status !== 'completed'
          ? buildWelcomeMessage({
            topic: card?.topic || session.topic,
            concepts: card?.key_concepts || [],
            node: card || null,
            id: `welcome-${sessionId}`,
          })
          : null,
      )
      setMessages(visibleMessages)

      const restoredState = resolveRestoredChatState({ session, messages: restoredMessages })
      setUnderstandingLevel(restoredState.understandingLevel)
      const phaseIdx = PHASES.findIndex(p => p.id === restoredState.phase)
      if (phaseIdx >= 0) setActivePhase(phaseIdx)
      setIsSessionComplete(session.status === 'completed')
      setPhaseMsgCount(0)
    } catch (error) {
      console.error('Failed to load session:', error)
    }
  }

  const handleSend = async () => {
    const text = inputValue.trim()
    if (!text || isSessionComplete || isThinking) return

    const currentMessages = messagesRef.current
    let baseMessages = currentMessages
    let removedMessages = []
    let rewoundMessageIds = []

    if (editingMessage) {
      const editState = buildEditedConversation(currentMessages, editingMessage.id)
      if (!editState.editableMessage) {
        setEditingMessage(null)
        return
      }

      baseMessages = editState.keptMessages
      removedMessages = editState.removedMessages
      setMessages(baseMessages)

      rewoundMessageIds = removedMessages
        .map(message => message.dbId || message.id)
        .filter(isPersistedMessageId)

      await sessionMessages.softDeleteMany(rewoundMessageIds, {
        deletedReason: 'user_edited_previous_turn',
        replacementContent: text,
      })
    }

    const userId = `temp-user-${nextIdRef.current++}`
    const userMsg = {
      id: userId,
      dbId: null,
      role: 'user',
      content: text,
      status: 'pending',
      createdAt: new Date().toISOString(),
      metadata: editingMessage ? { type: 'edited_resend', replacedMessageId: editingMessage.dbId || editingMessage.id } : {},
    }
    const optimisticMessages = [...baseMessages, userMsg]
    setMessages(optimisticMessages)
    setEditingMessage(null)
    setInputValue('')
    autoResize(textareaRef.current)

    setIsThinking(true)

    try {
      let switchedLearningNode = false
      if (taskCard && currentSession) {
        const response = await generateSocraticResponse(
          optimisticMessages,
          taskCard,
          PHASES[activePhase].id,
          {
            understandingLevel,
            concepts: currentConcepts,
            sessionId: currentSession._id,
          }
        )

        setMessages(prev => {
          const updatedUserMessages = prev.map(message => (
            message.id === userId
              ? {
                ...message,
                id: response.userMessageId || message.id,
                dbId: response.userMessageId || message.dbId,
                status: 'active',
              }
              : message
          ))

          return [
            ...updatedUserMessages,
            {
              id: response.messageId || `local-ai-${nextIdRef.current++}`,
              dbId: response.messageId || null,
              role: 'assistant',
              content: response.content,
              phase: response.phase || PHASES[activePhase].id,
              understandingLevel: response.understandingLevel,
              status: 'active',
              createdAt: new Date().toISOString(),
              metadata: { source: 'socratic-chat' },
            },
          ]
        })

        if (response.userMessageId) {
          recordLearningActivity('chat_answer', response.userMessageId).catch((error) => {
            console.warn('[ChatStudio] 学习活动记录失败:', error?.message || error?.errMsg || error)
          })
        }

        // P2 WS-B：后端门控返回 checklet 时，激活内嵌小测卡片（最小功能性 UI）
        if (response.checklet) {
          setActiveChecklet(response.checklet)
          setCheckletAnswers({})
          setCheckletResult(null)
        }

        // AI 教学大脑阶段 A：更新 AI 引用材料面板（本轮检索到的划线/复习卡来源）
        setRagMaterials(normalizeRagMaterials(response.ragMaterials))

        const nodeGateEnabled = Boolean(
          taskCard.node_id
          || taskCard.evidence_required
          || currentNode?._id
          || currentNode?.id
        )
        let gatedProgress = null
        if (response.understandingLevel !== undefined) {
          if (nodeGateEnabled) {
            const currentPhaseId = PHASES[activePhase]?.id
            const evidenceSignal = inferEvidenceSignal({
              phase: currentPhaseId,
              aiEvidence: response.evidence,
              shouldTransition: Boolean(response.phase && response.phase !== currentPhaseId),
              userMessage: text,
            })
            gatedProgress = evaluateNodeMasteryProgress({
              node: {
                ...(currentNode || {}),
                evidence_required: taskCard.evidence_required || currentNode?.evidence_required,
                evidence_collected: taskCard.evidence_collected || currentNode?.evidence_collected,
                mastery_cap: taskCard.mastery_cap ?? currentNode?.mastery_cap,
              },
              currentLevel: understandingLevel,
              aiSuggestedLevel: response.understandingLevel,
              evidenceSignal,
            })
            setUnderstandingLevel(gatedProgress.nextUnderstandingLevel)
            if (taskCard._id) {
              sessionTaskCards.update(taskCard._id, {
                evidence_collected: gatedProgress.evidenceCollected,
              }).catch(console.error)
            }
            setTaskCard(card => card ? {
              ...card,
              evidence_collected: gatedProgress.evidenceCollected,
            } : card)
            setCurrentNode(node => node ? {
              ...node,
              evidence_collected: gatedProgress.evidenceCollected,
            } : node)
          } else {
            setUnderstandingLevel(response.understandingLevel)
          }
        }

        if (response.concepts && response.concepts.length > 0) {
          setCurrentConcepts(prev => {
            const merged = new Set([...prev, ...response.concepts])
            return Array.from(merged)
          })
        }

        if (response.feedback) {
          setFeedback(response.feedback)
          setTimeout(() => setFeedback(null), 4000)
        }

        if (!nodeGateEnabled && response.phase) {
          const phaseIndex = PHASES.findIndex(p => p.id === response.phase)
          if (phaseIndex !== -1 && phaseIndex !== activePhase) {
            setActivePhase(phaseIndex)
            setPhaseMsgCount(0)
          }
        }

        if (nodeGateEnabled && gatedProgress?.isNodeComplete) {
          await handleNodeComplete(gatedProgress.evidenceCollected, gatedProgress.nextUnderstandingLevel)
          switchedLearningNode = true
        } else if (!nodeGateEnabled && response.isComplete) {
          setIsSessionComplete(true)
        }
      } else {
        const errorMsg = !taskCard
          ? '❌ 未找到学习任务卡，请从路线图或新建学习主题页面开始学习。'
          : !currentSession
            ? '❌ 未找到学习会话，请刷新页面或重新开始。'
            : '❌ 无法生成回复，请检查网络连接后重试。'
        addAiMessage(errorMsg)
      }

      setIsThinking(false)

      setPhaseMsgCount(count => (switchedLearningNode ? 0 : count + 1))
    } catch (error) {
      console.error('Failed to generate response:', error)
      setIsThinking(false)
      if (editingMessage && removedMessages.length > 0) {
        sessionMessages.restoreMany(rewoundMessageIds).catch(console.error)
        setMessages(currentMessages)
        setEditingMessage(editingMessage)
        setInputValue(text)
        requestAnimationFrame(() => autoResize(textareaRef.current))
      }
      const errorMsg = error.message || '未知错误'
      if (errorMsg.includes('AI 调用失败') || errorMsg.includes('AI 生成回复失败')) {
        addAiMessage(`⚠️ AI 服务暂时不可用：${errorMsg}\n\n请稍后重试，或联系管理员检查 AI 服务配置。`)
      } else if (errorMsg.includes('网络') || errorMsg.includes('timeout')) {
        addAiMessage('⚠️ 网络连接超时，请检查网络后重试。')
      } else {
        addAiMessage(`⚠️ 生成回复时出现错误：${errorMsg}`)
      }
    }
  }

  // P1：快捷操作在本地也回显用户消息（与后端落库文本逐字一致，修复「导师凭空自说自话」的 UI 不对称）
  // P2 WS-C：提交小测作答 → 服务端 Judge 判分 + 规则通过判定 + 节点完成
  const handleSubmitChecklet = async () => {
    if (!activeChecklet || submittingChecklet || !currentSession?._id) return
    const answers = (activeChecklet.items || [])
      .map(item => ({ item_id: item.item_id, text: checkletAnswers[item.item_id] || '' }))
      .filter(answer => answer.text.trim().length > 0)
    if (answers.length === 0) return

    setSubmittingChecklet(true)
    try {
      const data = await submitCheckletAnswer(currentSession._id, activeChecklet.checklet_id, answers)
      setCheckletResult(data)
      if (data.node_completed) {
        addAiMessage(`🏁 通关小测通过（均分 ${Math.round((data.mean_score || 0) * 100)}%）！当前节点已完成。你可以回到知识树继续下一个节点，或稍后生成复习卡。`, {
          metadata: { type: 'node_complete' },
        })
        setActiveChecklet(null)
      } else if (data.degraded) {
        addAiMessage('⏳ 判分服务暂时不可用，稍后重新提交即可（小测仍保留）。')
      }
    } catch (error) {
      console.error('[ChatStudio] checklet submit failed:', error)
      addAiMessage(`⚠️ 小测提交失败：${error.message || '请重试'}`)
    } finally {
      setSubmittingChecklet(false)
    }
  }

  const appendQuickActionUserMessage = async (requestType) => {
    const echo = buildQuickActionUserMessage(requestType)
    if (!echo) return null
    setMessages(prev => [...prev, echo])
    if (!currentSession?._id) return echo
    try {
      const messageId = await sessionMessages.create({ session_id: currentSession._id, role: 'user', content: echo.content, phase: PHASES[activePhase]?.id, metadata: { requestType } })
      setMessages(prev => prev.map(message => message.id === echo.id ? { ...message, id: messageId, dbId: messageId, status: 'active' } : message))
      return { ...echo, id: messageId, dbId: messageId }
    } catch {
      return echo
    }
  }

  const appendQuickTutorMessage = (response, source) => {
    addAiMessage(response.content, {
      id: response.messageId,
      dbId: response.messageId,
      phase: response.phase || PHASES[activePhase].id,
      metadata: { source },
    })
    // AI 教学大脑阶段 A：快捷操作回复同样可能引用材料
    setRagMaterials(normalizeRagMaterials(response.ragMaterials))
  }

  const handleHint = async () => {
    if (isThinking || isSessionComplete) return
    setIsThinking(true)
    try {
      if (taskCard) {
        await appendQuickActionUserMessage('hint')
        const response = await generateHint(taskCard, PHASES[activePhase].id, currentSession?._id)
        appendQuickTutorMessage(response, 'hint')
      } else {
        addAiMessage('💡 提示：尝试从不同角度思考这个问题，或者考虑它的实际应用场景。')
      }
    } catch (error) {
      console.error('Failed to generate hint:', error)
      addAiMessage('获取提示失败，请重试。')
    }
    setIsThinking(false)
  }

  const handleReExplain = async () => {
    if (isThinking || isSessionComplete) return
    setIsThinking(true)
    try {
      if (taskCard) {
        await appendQuickActionUserMessage('re-explanation')
        const response = await generateReExplanation(taskCard, PHASES[activePhase].id, currentSession?._id)
        appendQuickTutorMessage(response, 're_explanation')
      } else {
        addAiMessage('请先创建学习目标后再获取讲解。')
      }
    } catch (error) {
      console.error('Failed to generate re-explanation:', error)
      addAiMessage('生成重新讲解失败，请重试。')
    }
    setIsThinking(false)
  }

  const handleStillConfused = async () => {
    if (isThinking || isSessionComplete) return
    setIsThinking(true)
    try {
      if (taskCard) {
        await appendQuickActionUserMessage('still-confused')
        const response = await generateStillConfused(taskCard, PHASES[activePhase].id, currentSession?._id)
        appendQuickTutorMessage(response, 'still_confused')
      } else {
        addAiMessage('先建立当前学习节点后，我就能针对你卡住的位置拆得更细。')
      }
    } catch (error) {
      console.error('Failed to generate confusion support:', error)
      addAiMessage('生成补充讲解失败，请重试。')
    }
    setIsThinking(false)
  }

  const handleAlternateExplanation = async () => {
    if (isThinking || isSessionComplete) return
    setIsThinking(true)
    try {
      if (taskCard) {
        await appendQuickActionUserMessage('alternate-explanation')
        const response = await generateAlternateExplanation(taskCard, PHASES[activePhase].id, currentSession?._id)
        appendQuickTutorMessage(response, 'alternate_explanation')
      } else {
        addAiMessage('请先创建学习目标后再换一种讲法。')
      }
    } catch (error) {
      console.error('Failed to generate alternate explanation:', error)
      addAiMessage('生成换一种讲法失败，请重试。')
    }
    setIsThinking(false)
  }

  const getReviewGateNode = useCallback(() => {
    const currentNodeGate = {
      ...(currentNode || {}),
      status: currentNode?.status || currentSession?.status,
      review_trigger: taskCard?.review_trigger ?? currentNode?.review_trigger ?? currentNode?.reviewTrigger,
      review_generated_at: taskCard?.review_generated_at || currentNode?.review_generated_at || currentNode?.reviewGeneratedAt,
    }
    // P1-C：当前指针节点不满足门槛时，回退到已完成节点池——
    // 修复「节点完成自动进阶后，复习按钮因指针已跳到 pending 节点而永久禁用」
    if (shouldGenerateReviewForNode(currentNodeGate)) {
      return currentNodeGate
    }
    const reviewableNode = findReviewableCompletedNode(roadmapNodes)
    return reviewableNode || currentNodeGate
  }, [currentNode, currentSession?.status, taskCard, roadmapNodes])

  const handleSkipToReview = async () => {
    if (!currentSession?._id || isGeneratingReviews) return
    const reviewGateNode = getReviewGateNode()

    if (!shouldGenerateReviewForNode(reviewGateNode)) {
      const message = '当前节点还没有达到复习触发条件。需要完成配置了复习触发的重要节点后，才会生成复习卡。'
      setReviewGenerationError(message)
      addAiMessage(`⚠️ ${message}`, {
        metadata: { type: 'review_not_ready' },
      })
      return
    }

    setIsGeneratingReviews(true)
    setReviewGenerationError('')
    try {
      const userId = await getCurrentUserId()
      // P0-5：旧会话摘要可能没有 weaknesses/phaseDistribution，用当前消息的挣扎画像补齐
      const weaknessProfile = buildSessionWeaknessProfile(messages)

      // P1-C：门槛节点可能是「已完成节点池」里的历史节点（非当前指针节点）——
      // 此时优先用该节点自己的已完成会话摘要出题，并把 review_generated_at 标在该节点上
      const gateNodeId = reviewGateNode?._id || reviewGateNode?.id || null
      const pointerNodeId = currentNode?._id || currentNode?.id || taskCard?.node_id || null
      let summarySession = currentSession
      if (gateNodeId && pointerNodeId && gateNodeId !== pointerNodeId && currentSession.roadmap_id) {
        const allSessions = await learningSessions.getAll().catch(() => [])
        summarySession = allSessions.find(s => s
          && s.status !== 'deleted'
          && s.roadmap_id === currentSession.roadmap_id
          && (s.stage_id || s.current_stage_id) === gateNodeId
          && s.summary) || currentSession
      }

      const baseSummary = summarySession.summary || {
        topic: taskCard?.topic || currentSession.topic || '学习主题',
        objective: taskCard?.objective || '理解核心概念',
        nodeTitle: reviewGateNode?.title || taskCard?.stage_title || null,
        keyConcepts: (reviewGateNode?.key_concepts?.length ? reviewGateNode.key_concepts : null)
          || currentConcepts
          || (taskCard?.key_concepts || []),
        evidenceCollected: reviewGateNode?.evidence_collected || {},
        understandingLevel: understandingLevel * 10,
      }
      const summary = {
        ...baseSummary,
        weaknesses: Array.isArray(baseSummary.weaknesses) && baseSummary.weaknesses.length > 0
          ? baseSummary.weaknesses
          : weaknessProfile.weaknesses,
        phaseDistribution: baseSummary.phaseDistribution && Object.keys(baseSummary.phaseDistribution).length > 0
          ? baseSummary.phaseDistribution
          : weaknessProfile.phaseDistribution,
      }
      await generateReviewTasks(
        summarySession._id || currentSession._id,
        { ...summary, userId },
        5,
        summarySession.summary_version || 1,
      )
      const reviewedAt = new Date()
      const stageId = gateNodeId
        || (summarySession.current_stage_id || summarySession.stage_id || taskCard?.node_id || currentNode?._id)
      if (stageId) {
        await roadmapStages.update(stageId, { review_generated_at: reviewedAt }).catch(console.error)
      }
      setRoadmapNodes(nodes => nodes.map(node => (
        node._id === stageId ? { ...node, review_generated_at: reviewedAt.toISOString() } : node
      )))
      setCurrentNode(node => node ? { ...node, review_generated_at: reviewedAt.toISOString() } : node)
      setTaskCard(card => card ? { ...card, review_generated_at: reviewedAt.toISOString() } : card)
      navigate('/reviews', { state: { sessionId: currentSession._id } })
    } catch (error) {
      console.error('Failed to generate review tasks:', error)
      const message = buildReviewGenerationErrorMessage(error)
      setReviewGenerationError(message)
      addAiMessage(`⚠️ ${message}`, {
        metadata: { type: 'review_generation_error' },
      })
    } finally {
      setIsGeneratingReviews(false)
    }
  }

  const handleCopyMessage = async (message) => {
    try {
      await navigator.clipboard.writeText(message.content)
      setCopiedMessageId(message.id)
      setTimeout(() => setCopiedMessageId(null), 1600)
    } catch (error) {
      console.warn('[ChatStudio] 复制失败:', error.message)
    }
  }

  const handleEditMessage = (message) => {
    if (!canEditMessage(messagesRef.current, message, { isThinking, isSessionComplete })) return
    setEditingMessage({
      id: message.id,
      dbId: message.dbId,
      content: message.content,
    })
    setInputValue(message.content)
    requestAnimationFrame(() => {
      textareaRef.current?.focus()
      autoResize(textareaRef.current)
    })
  }

  const handleRegenerateMessage = async (message) => {
    const currentMessages = messagesRef.current
    if (!canRegenerateMessage(currentMessages, message, { isThinking, isSessionComplete })) return
    if (!taskCard || !currentSession?._id) {
      addAiMessage('⚠️ 当前会话缺少任务卡或会话信息，无法重新生成。')
      return
    }

    const regenerateState = buildRegeneratedConversation(currentMessages, message.id)
    if (!regenerateState.sourceUserMessage || !regenerateState.targetAssistantMessage) return

    const removedMessageIds = regenerateState.removedMessages
      .map(item => item.dbId || item.id)
      .filter(isPersistedMessageId)

    setMessages(regenerateState.keptMessages)
    await sessionMessages.softDeleteMany(removedMessageIds, {
      deletedReason: 'assistant_response_regenerated',
      sourceUserMessageId: regenerateState.sourceUserMessage.dbId || regenerateState.sourceUserMessage.id,
    })

    setIsThinking(true)
    try {
      const response = await generateSocraticResponse(
        regenerateState.keptMessages,
        taskCard,
        PHASES[activePhase].id,
        {
          understandingLevel,
          concepts: currentConcepts,
          sessionId: currentSession._id,
          requestType: 'regenerate',
          sourceMessageId: regenerateState.sourceUserMessage.dbId || regenerateState.sourceUserMessage.id,
          message: regenerateState.sourceUserMessage.content,
        },
      )

      setMessages(prev => [
        ...prev,
        {
          id: response.messageId || `local-ai-${nextIdRef.current++}`,
          dbId: response.messageId || null,
          role: 'assistant',
          content: response.content,
          phase: response.phase || PHASES[activePhase].id,
          status: 'active',
          createdAt: new Date().toISOString(),
          metadata: {
            source: 'socratic-chat',
            type: 'regenerated',
            replacedMessageId: regenerateState.targetAssistantMessage.dbId || regenerateState.targetAssistantMessage.id,
          },
        },
      ])

      if (response.understandingLevel !== undefined) {
        setUnderstandingLevel(response.understandingLevel)
      }

      if (response.concepts && response.concepts.length > 0) {
        setCurrentConcepts(prev => Array.from(new Set([...prev, ...response.concepts])))
      }

      if (response.feedback) {
        setFeedback(response.feedback)
        setTimeout(() => setFeedback(null), 4000)
      }

      if (response.phase) {
        const phaseIndex = PHASES.findIndex(p => p.id === response.phase)
        if (phaseIndex !== -1 && phaseIndex !== activePhase) {
          setActivePhase(phaseIndex)
          setPhaseMsgCount(0)
        }
      }
    } catch (error) {
      console.error('Failed to regenerate response:', error)
      await sessionMessages.restoreMany(removedMessageIds)
      setMessages(currentMessages)
      addAiMessage(`⚠️ 重新生成失败：${error.message || '未知错误'}`)
    } finally {
      setIsThinking(false)
    }
  }

  const handleCancelEdit = () => {
    setEditingMessage(null)
    setInputValue('')
    autoResize(textareaRef.current)
  }

  const handleKeyDown = (e) => {
    if (shouldSubmitChatInput(e)) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleDeleteHistory = async (sessionId, e) => {
    e.stopPropagation()
    try {
      await learningSessions.softDelete(sessionId)
      setHistory(prev => prev.filter(h => h.id !== sessionId))
    } catch (error) {
      console.error('Failed to delete session:', error)
    }
  }

  const autoResize = (el) => {
    if (!el) return
    el.style.height = '56px'
    el.style.height = Math.min(el.scrollHeight, 200) + 'px'
  }

  const handleInput = (e) => {
    setInputValue(e.target.value)
    autoResize(e.target)
  }

  const canReviewCurrentNode = shouldGenerateReviewForNode(getReviewGateNode())

  if (isInitializingSession) {
    return (
      <div className="flex h-full min-h-0 min-w-0 items-center justify-center">
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-outline-variant/20 bg-surface px-8 py-7 shadow-sm">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary/20 border-t-primary" />
          <p className="text-label-md font-semibold text-on-surface-variant">正在打开当前知识节点...</p>
        </div>
      </div>
    )
  }

  const handleAskAboutSnippet = (snippetText) => {
    setInputValue(snippetText)
    setRightWorkbenchTab('chat')
    requestAnimationFrame(() => {
      autoResize(textareaRef.current)
      textareaRef.current?.focus()
    })
  }

  const handleZhihuSearch = async () => {
    if (zhihuLoading) return
    setZhihuLoading(true)
    setZhihuError('')
    try {
      const query = buildZhihuQuery({
        nodeTitle: currentNode?.title || taskCard?.stage_title || taskCard?.topic,
        concepts: currentConcepts.length > 0 ? currentConcepts : (taskCard?.key_concepts || []),
        topic: taskCard?.topic,
      })
      const result = await searchZhihu(query, { proxyUrl: workbenchState.zhihuProxyUrl || undefined })
      setZhihuResult(result)
      setRightWorkbenchTab('materials')
    } catch (error) {
      setZhihuError(`知乎依据暂不可用：${error.message || '请稍后重试'}`)
      setRightWorkbenchTab('materials')
    } finally {
      setZhihuLoading(false)
    }
  }

  const handleClipSnippetToNotes = (snippetText, fileName, page) => {
    setRightWorkbenchTab('notes')
    setNoteSnippet({ id: `snippet-${Date.now()}`, text: snippetText, source: { type: 'pdf', fileName: fileName || 'PDF', page: page || null } })
    addAiMessage(`📌 已把该段落真正写入当前笔记：「${snippetText}」（${fileName || 'PDF'}${page ? ` · P${page}` : ''}）。`, {
      metadata: { type: 'note_clipped' },
    })
  }

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col bg-background overflow-hidden">
      {/* Socratic Studio 双联可拖拽工作台主视域 */}
      <div className="flex items-center gap-1 border-b border-outline-variant/50 bg-surface px-3 py-2 lg:hidden">
        <button type="button" onClick={() => setMobilePane('pdf')} className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${mobilePane === 'pdf' ? 'bg-primary-container text-primary' : 'text-on-surface-variant'}`}>PDF 阅读</button>
        <button type="button" onClick={() => setMobilePane('workspace')} className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${mobilePane === 'workspace' ? 'bg-primary-container text-primary' : 'text-on-surface-variant'}`}>学习工作台</button>
      </div>
      <div className="flex-1 min-h-0 relative">
        <ResizableSplitter
          leftClassName={mobilePane === 'pdf' ? 'flex' : 'hidden lg:flex'}
          rightClassName={mobilePane === 'workspace' ? 'flex' : 'hidden lg:flex'}
          initialRatio={48}
          minRatio={30}
          maxRatio={70}
          leftContent={
            <PDFReader
              onAskAI={handleAskAboutSnippet}
              onClipToNotes={handleClipSnippetToNotes}
            />
          }
          rightContent={
            <div className="flex h-full min-w-0 flex-col bg-surface overflow-hidden">
              {/* 右侧工作台切页栏 */}
              <div className="flex items-center justify-between px-4 py-2 bg-surface-container-low border-b border-outline-variant/60 shrink-0">
                <div className="flex items-center gap-1 bg-surface-container p-1 rounded-xl">
                  <button
                    onClick={() => setRightWorkbenchTab('chat')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      rightWorkbenchTab === 'chat'
                        ? 'bg-surface text-primary shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>对话</span>
                  </button>
                  <button
                    onClick={() => setRightWorkbenchTab('notes')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      rightWorkbenchTab === 'notes'
                        ? 'bg-surface text-secondary shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>笔记</span>
                  </button>
                  <button
                    onClick={() => setRightWorkbenchTab('materials')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      rightWorkbenchTab === 'materials'
                        ? 'bg-surface text-primary shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>引用</span>
                    {ragMaterials.length > 0 && (
                      <span className="px-1 rounded-full bg-primary/15 text-primary text-[10px] font-bold">{ragMaterials.length}</span>
                    )}
                  </button>
                  <button
                    onClick={() => setRightWorkbenchTab('library')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      rightWorkbenchTab === 'library'
                        ? 'bg-surface text-primary shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>资料</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowHistory(true)}
                    className="p-1.5 rounded-lg hover:bg-surface-container-high text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                    title="研讨历史记录"
                  >
                    <History className="w-3.5 h-3.5" />
                  </button>
                  {rightWorkbenchTab === 'chat' ? (
                    <UnderstandingLevelInline level={understandingLevel} activePhase={activePhase} />
                  ) : rightWorkbenchTab === 'notes' ? (
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText size={14} className="text-secondary shrink-0" />
                      <input
                        type="text"
                        value={noteTitle}
                        onChange={e => setNoteTitle(e.target.value)}
                        placeholder="笔记标题"
                        className="bg-transparent text-sm font-semibold text-on-surface outline-none truncate max-w-[300px]"
                      />
                    </div>
                  ) : rightWorkbenchTab === 'library' ? (
                    <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
                      <FolderOpen size={14} className="text-primary shrink-0" />
                      <span>我的学习资料</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
                      <BookOpen size={14} className="text-primary shrink-0" />
                      <span>AI 引用材料</span>
                    </div>
                  )}
                </div>
              </div>

              {/* 右侧面板 A: 苏格拉底研讨室 */}
              {rightWorkbenchTab === 'chat' ? (
                <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
                  <div className="shrink-0 border-b border-border-subtle bg-surface-container-low/45 px-4 py-2.5 md:px-6">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-heading text-title-md font-bold text-on-surface">{taskCard?.stage_title || currentNode?.title || workbenchState.roadmapTitle}</p>
                        <p className="mt-0.5 line-clamp-1 text-label-sm text-on-surface-variant">{taskCard?.objectives?.[0] || currentNode?.objective || workbenchState.roadmapDescription}</p>
                      </div>
                      <span className="shrink-0 rounded-full bg-primary-container px-2.5 py-1 text-[10px] font-semibold text-primary">{Math.round(understandingLevel * 100)}% 理解</span>
                    </div>
                    {currentConcepts.length > 0 && (
                      <div className="mt-2 flex gap-1.5 overflow-hidden">
                        {currentConcepts.slice(0, 3).map((concept) => <span key={concept} className="truncate rounded-control border border-border-subtle bg-surface px-2 py-0.5 text-[10px] text-on-surface-variant">{concept}</span>)}
                      </div>
                    )}
                  </div>
                  {/* 消息滚动流 */}
                  <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5">
                    {messages.map((msg) => (
                      <MessageBubble
                        key={msg.id}
                        message={msg}
                        canEdit={canEditMessage(messages, msg, { isThinking, isSessionComplete })}
                        canRegenerate={canRegenerateMessage(messages, msg, { isThinking, isSessionComplete })}
                        copied={copiedMessageId === msg.id}
                        onCopy={() => handleCopyMessage(msg)}
                        onEdit={() => handleEditMessage(msg)}
                        onRegenerate={() => handleRegenerateMessage(msg)}
                      />
                    ))}

                    {isThinking && <ThinkingIndicator />}

                    {isSessionComplete && (
                      <SessionSummaryCard
                        topic={taskCard?.topic || '学习主题'}
                        concepts={currentConcepts}
                        understandingLevel={understandingLevel}
                        phaseCount={PHASES.length}
                        onReview={handleSkipToReview}
                        isGeneratingReviews={isGeneratingReviews}
                        reviewError={reviewGenerationError}
                        canReview={canReviewCurrentNode}
                      />
                    )}

                    <div ref={chatEndRef} />
                  </div>

                  {feedback && (
                    <div className="mx-4 mb-2 flex items-start gap-2 rounded-control border border-primary/20 bg-primary-container/45 px-3 py-2 text-label-md leading-6 text-on-primary-container md:mx-6" role="status">
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <span>{feedback}</span>
                    </div>
                  )}
                  {xpToast && (
                    <div className="mx-4 mb-2 rounded-control bg-secondary-container px-3 py-1.5 text-label-md font-semibold text-on-secondary-container md:mx-6" role="status">理解证据已收集 · +10 XP</div>
                  )}

                  {/* 通关小测卡片 */}
                  {(activeChecklet || checkletResult) && (
                    <div className="shrink-0 mx-4 mb-2 rounded-2xl border border-primary/40 bg-primary-container/20 p-4 text-sm shadow-xs">
                      {!checkletResult && activeChecklet && (
                        <>
                          <div className="mb-1 font-bold text-primary flex items-center gap-2 text-sm">
                            <Sparkles className="w-4 h-4 text-primary" />
                            通关小测 · 验证理解掌握
                          </div>
                          <p className="mb-3 text-xs text-on-surface-variant">系统基于你的论述出题，独立严审作答过程。</p>
                          {(activeChecklet.items || []).map(item => (
                            <div key={item.item_id} className="mb-3">
                              <div className="mb-1 text-xs font-semibold text-on-surface">{item.prompt}</div>
                              <textarea
                                className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs outline-none focus:border-primary"
                                rows={2}
                                placeholder="用自己的话推演作答…"
                                value={checkletAnswers[item.item_id] || ''}
                                onChange={(e) => setCheckletAnswers(prev => ({ ...prev, [item.item_id]: e.target.value }))}
                                disabled={submittingChecklet}
                              />
                            </div>
                          ))}
                          <div className="flex items-center justify-between pt-1">
                            <button
                              type="button"
                              className="text-xs text-on-surface-variant hover:text-error cursor-pointer"
                              onClick={() => setActiveChecklet(null)}
                            >
                              暂不作答，继续交流
                            </button>
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={submittingChecklet}
                              onClick={handleSubmitChecklet}
                            >
                              {submittingChecklet ? '正在判分…' : '提交小测'}
                            </Button>
                          </div>
                        </>
                      )}
                      {checkletResult && !checkletResult.degraded && !checkletResult.already_finalized && (
                        <div>
                          <div className={`mb-2 font-bold text-sm ${checkletResult.passed ? 'text-primary' : 'text-secondary'}`}>
                            {checkletResult.passed ? `✓ 通过小测（均分 ${Math.round((checkletResult.mean_score || 0) * 100)}%）` : '✗ 未达到门槛 · 保持研学状态'}
                          </div>
                          {(checkletResult.per_item || []).map(item => (
                            <div key={item.item_id} className="mb-1 text-xs text-on-surface-variant">
                              · {item.comment || `判分 ${Math.round((item.score || 0) * 100)}%（${item.verdict}）`}
                            </div>
                          ))}
                          <button
                            type="button"
                            className="mt-2 text-xs text-primary font-semibold hover:underline cursor-pointer"
                            onClick={() => setCheckletResult(null)}
                          >
                            知道了
                          </button>
                        </div>
                      )}
                      {checkletResult?.degraded && (
                        <div className="text-xs text-on-surface-variant">⏳ 判分服务稍后恢复，小测保留，稍后可再次提交。</div>
                      )}
                    </div>
                  )}

                  {/* 对话底栏与快捷引导 */}
                  <div className="shrink-0 bg-surface border-t border-outline-variant/50 p-3 md:p-4 flex flex-col gap-2.5">
                    <div className="flex gap-1.5 flex-wrap">
                      <ActionButton icon="lightbulb" label="获取提示" onClick={handleHint} disabled={isThinking || isSessionComplete} />
                      <ActionButton icon="refresh" label="重新讲解" onClick={handleReExplain} disabled={isThinking || isSessionComplete} />
                      <ActionButton icon="help" label="我还是没懂" onClick={handleStillConfused} disabled={isThinking || isSessionComplete} />
                      <ActionButton icon="auto_awesome" label="换种讲法" onClick={handleAlternateExplanation} disabled={isThinking || isSessionComplete} />
                      <ActionButton icon="search" label="找知乎依据" onClick={handleZhihuSearch} disabled={zhihuLoading} />
                      <div className="flex-1" />
                      <ActionButton
                        icon="fast_forward"
                        label="跳至复习"
                        iconPosition="right"
                        onClick={handleSkipToReview}
                        disabled={!canReviewCurrentNode}
                      />
                    </div>

                    {editingMessage && (
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-primary-container px-3 py-1.5 text-xs text-primary">
                        <span>正在修改上一条回复并重新推导...</span>
                        <button onClick={handleCancelEdit} className="font-bold underline cursor-pointer">取消</button>
                      </div>
                    )}

                    <div className="relative bg-surface-container-low rounded-xl border border-outline-variant/80 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/10 transition-all">
                      <textarea
                        ref={textareaRef}
                        value={inputValue}
                        onChange={handleInput}
                        onKeyDown={handleKeyDown}
                        disabled={isSessionComplete}
                        className="w-full bg-transparent border-none resize-none py-2.5 pl-3.5 pr-12 text-sm text-on-surface min-h-[48px] max-h-[160px] placeholder:text-on-surface-variant/60 outline-none disabled:opacity-50"
                        placeholder={isSessionComplete ? '本节点已完成，可点击跳至复习' : '用你自己的话阐述推演过程...'}
                        rows={1}
                      />
                      <button
                        onClick={handleSend}
                        disabled={!inputValue.trim() || isSessionComplete || isThinking}
                        className="absolute right-1.5 bottom-1.5 w-8 h-8 rounded-lg bg-primary text-on-primary flex items-center justify-center hover:bg-primary/90 transition-all active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer shadow-xs"
                        title="发送推演回答"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ) : rightWorkbenchTab === 'materials' ? (
                /* 右侧面板 C: AI 引用材料（AI 教学大脑阶段 A） */
                <div className="flex-1 min-h-0 min-w-0 overflow-y-auto p-4 space-y-4">
                  <ZhihuCitationCard result={zhihuResult} loading={zhihuLoading} error={zhihuError} />
                  <MaterialSidebar materials={ragMaterials} />
                </div>
              ) : rightWorkbenchTab === 'library' ? (
                <MaterialLibrary />
              ) : (
                /* 右侧面板 B: 结构化双链思维笔记 */
                <MarkdownNotesEditor topicTitle={taskCard?.topic || '研学笔记'} externalTitle={noteTitle} onTitleChange={setNoteTitle} externalSnippet={noteSnippet} />
              )}
            </div>
          }
        />
      </div>

      {/* History Modal */}
      {showHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setShowHistory(false)}
          />
          <div className="relative bg-surface rounded-2xl shadow-2xl w-full max-w-md mx-4 max-h-[80vh] flex flex-col overflow-hidden border border-outline-variant/30">
            <div className="flex items-center justify-between px-5 py-4 border-b border-outline-variant/20">
              <h3 className="text-lg font-bold text-on-surface font-heading">历史记录</h3>
              <button
                onClick={() => setShowHistory(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:bg-surface-container transition-colors"
              >
                <MaterialIcon name="close" className="text-[20px]" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              {history.length > 0 ? history.map((item) => (
                <div
                  key={item.id}
                  className="w-full text-left px-4 py-3 rounded-xl hover:bg-surface-container transition-colors flex items-start gap-3 group cursor-pointer"
                  onClick={() => handleLoadSession(item.id)}
                >
                  <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 text-primary group-hover:bg-primary/20 transition-colors">
                    <MaterialIcon name="chat" className="text-[18px]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-on-surface truncate">{item.topic}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs text-on-surface-variant">{item.date}</span>
                      <span className="text-on-surface-variant/40">·</span>
                      <span className="text-xs text-on-surface-variant">{item.msgCount} 条消息</span>
                      <span className="text-on-surface-variant/40">·</span>
                      <span className="text-xs text-primary/80">{item.phase}</span>
                    </div>
                  </div>
                  <button
                    onClick={(e) => handleDeleteHistory(item.id, e)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-on-surface-variant/50 hover:bg-error/10 hover:text-error transition-colors flex-shrink-0"
                    title="删除记录"
                  >
                    <MaterialIcon name="delete_outline" className="text-[16px]" />
                  </button>
                  <MaterialIcon
                    name="chevron_right"
                    className="text-on-surface-variant/40 text-[20px] mt-1 group-hover:text-primary transition-colors"
                  />
                </div>
              )) : (
                <div className="flex items-center justify-center py-8">
                  <p className="text-sm text-on-surface-variant">暂无历史记录</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pulse animation style */}
      <style>{`
        .pulse-active {
          animation: pulse-border 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
        }
        @keyframes pulse-border {
          0%, 100% { border-color: rgba(63, 81, 181, 1); box-shadow: 0 0 0 0 rgba(63, 81, 181, 0.4); }
          50% { border-color: rgba(63, 81, 181, 0.5); box-shadow: 0 0 0 4px rgba(63, 81, 181, 0); }
        }
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
        .animate-fade-in {
          animation: fade-in 0.3s ease-out;
        }
        @keyframes fade-in {
          from { opacity: 0; transform: translateX(-50%) translateY(-8px); }
          to { opacity: 1; transform: translateX(-50%) translateY(0); }
        }
        .animate-slide-in-left {
          animation: slide-in-left 0.3s ease-out;
        }
        @keyframes slide-in-left {
          from { opacity: 0; transform: translateX(-12px); }
          to { opacity: 1; transform: translateX(0); }
        }
        .animate-slide-in-right {
          animation: slide-in-right 0.3s ease-out;
        }
        @keyframes slide-in-right {
          from { opacity: 0; transform: translateX(12px); }
          to { opacity: 1; transform: translateX(0); }
        }
      `}</style>
    </div>
  )
}

function MessageBubble({ message, canEdit, canRegenerate, copied, onCopy, onEdit, onRegenerate }) {
  const isUser = message.role === 'user'
  const isPending = message.status === 'pending'

  const actions = (
    <div className={`mt-1 flex items-center gap-1 text-[11px] opacity-0 transition-opacity group-hover:opacity-100 ${isUser ? 'justify-end' : 'justify-start'}`}>
      <button
        onClick={onCopy}
        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors"
      >
        <MaterialIcon name={copied ? 'done' : 'content_copy'} className="text-[14px]" />
        {copied ? '已复制' : '复制'}
      </button>
      {isUser && canEdit && (
        <button
          onClick={onEdit}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-on-surface-variant hover:bg-primary/10 hover:text-primary transition-colors"
        >
          <MaterialIcon name="edit" className="text-[14px]" />
          编辑重发
        </button>
      )}
      {!isUser && canRegenerate && (
        <button
          onClick={onRegenerate}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-on-surface-variant hover:bg-primary/10 hover:text-primary transition-colors"
        >
          <MaterialIcon name="refresh" className="text-[14px]" />
          重新生成
        </button>
      )}
      {isPending && (
        <span className="rounded-lg px-2 py-1 text-on-surface-variant/70">
          同步中
        </span>
      )}
    </div>
  )

  if (isUser) {
    return (
      <div className="group flex gap-3 max-w-3xl ml-auto flex-row-reverse animate-slide-in-right">
        <div className="w-8 h-8 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center flex-shrink-0 text-xs font-bold">
          我
        </div>
        <div className="flex-1 pt-1 flex flex-col items-end">
          <div className={`bg-inverse-surface text-inverse-on-surface rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm shadow-sm max-w-[85%] leading-relaxed whitespace-pre-wrap ${isPending ? 'opacity-70' : ''}`}>
            {message.content}
          </div>
          {actions}
        </div>
      </div>
    )
  }

  return (
    <div className="group flex gap-3 max-w-3xl animate-slide-in-left">
      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-primary/15 bg-primary-container/40">
        <img src="/kanshan/idle.gif" alt="看山" draggable={false} className="h-full w-full object-contain" />
      </div>
      <div className="flex-1 pt-1">
        <div className="chat-markdown text-sm text-on-surface bg-surface-container-lowest rounded-2xl rounded-tl-sm px-4 py-2.5 border border-outline-variant/10">
          <MarkdownMessage content={message.content} />
        </div>
        {actions}
      </div>
    </div>
  )
}

function MarkdownMessage({ content }) {
  return (
    <ReactMarkdown
      remarkPlugins={MARKDOWN_PLUGINS}
      skipHtml
      urlTransform={safeMarkdownUrl}
      components={markdownComponents}
    >
      {content || ''}
    </ReactMarkdown>
  )
}

function ThinkingIndicator() {
  return (
    <div className="flex gap-3 max-w-3xl">
      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-primary/15 bg-primary-container/40">
        <img src="/kanshan/idle.gif" alt="看山" draggable={false} className="h-full w-full object-contain" />
      </div>
      <div className="flex-1 pt-2">
        <div className="h-6 w-32 rounded-lg shimmer bg-surface-variant opacity-80" />
        <p className="text-xs text-primary mt-2 animate-pulse">
          正在分析你的推理……
        </p>
      </div>
    </div>
  )
}

function ActionButton({ icon, label, iconPosition = 'left', onClick, disabled = false }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`
        px-3 py-1.5 rounded-control border border-border-subtle
        bg-surface text-on-surface-variant
        text-label-sm font-medium
        hover:bg-surface-container-low hover:text-primary
        transition-colors flex items-center gap-1 active:scale-95
        ${disabled ? 'opacity-45 cursor-not-allowed hover:text-on-surface-variant hover:bg-surface-container-lowest active:scale-100' : ''}
      `}
    >
      {iconPosition === 'left' && (
        <MaterialIcon name={icon} className="text-[14px]" />
      )}
      {label}
      {iconPosition === 'right' && (
        <MaterialIcon name={icon} className="text-[14px]" />
      )}
    </button>
  )
}

function getLevelColor(level) {
  if (level < 0.3) return { bar: 'bg-error', text: 'text-error', bg: 'bg-error/10', label: '初步接触' }
  if (level < 0.6) return { bar: 'bg-primary', text: 'text-primary', bg: 'bg-primary/10', label: '基本理解' }
  if (level < 0.8) return { bar: 'bg-tertiary', text: 'text-tertiary', bg: 'bg-tertiary/10', label: '较好掌握' }
  return { bar: 'bg-tertiary', text: 'text-tertiary', bg: 'bg-tertiary/10', label: '熟练掌握' }
}

function UnderstandingLevelInline({ level, activePhase = 0 }) {
  const { bar, text, bg } = getLevelColor(level)
  const percent = Math.round(level * 100)

  return (
    <div className="flex items-center gap-2.5">
      {/* 证据四宝石（替代原「理解水平」文字标签） */}
      <div className="flex items-center gap-1">
        <EvidenceGem type="explain" collected={activePhase >= 1} size="sm" />
        <EvidenceGem type="example" collected={activePhase >= 2} size="sm" />
        <EvidenceGem type="compare" collected={activePhase >= 3} size="sm" />
        <EvidenceGem type="transfer" collected={activePhase >= 4} size="sm" />
      </div>
      <div className="flex-1 max-w-32 h-1.5 rounded-full bg-surface-dim overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 ease-out ${bar}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className={`text-[11px] font-bold ${text} ${bg} px-1.5 py-0.5 rounded`}>{percent}%</span>
    </div>
  )
}

function SessionSummaryCard({ topic, concepts, understandingLevel, phaseCount, onReview, isGeneratingReviews, reviewError, canReview }) {
  const { text, bg, label } = getLevelColor(understandingLevel)
  const percent = Math.round(understandingLevel * 100)

  return (
    <div className="flex justify-center">
      <div className="bg-surface-container rounded-2xl border border-outline-variant/30 p-6 max-w-lg w-full space-y-5 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-tertiary/10 flex items-center justify-center">
            <MaterialIcon name="emoji_events" className="text-[28px] text-tertiary" style={{ fontVariationSettings: "'FILL' 1" }} />
          </div>
          <div>
            <h3 className="text-base font-bold text-on-surface font-heading">学习完成！</h3>
            <p className="text-xs text-on-surface-variant">你已完成「{topic}」的全部学习阶段</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className={`rounded-xl p-3 ${bg}`}>
            <p className="text-[10px] font-semibold text-on-surface-variant uppercase tracking-wider mb-1">理解水平</p>
            <p className={`text-xl font-bold ${text}`}>{percent}%</p>
            <p className={`text-[11px] ${text}`}>{label}</p>
          </div>
          <div className="rounded-xl p-3 bg-primary/10">
            <p className="text-[10px] font-semibold text-on-surface-variant uppercase tracking-wider mb-1">学习阶段</p>
            <p className="text-xl font-bold text-primary">{phaseCount}/{phaseCount}</p>
            <p className="text-[11px] text-primary">全部完成</p>
          </div>
        </div>

        {concepts.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-on-surface-variant mb-2">掌握的知识点</p>
            <div className="flex flex-wrap gap-1.5">
              {concepts.map((concept, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 bg-tertiary/8 text-tertiary px-2.5 py-1 rounded-lg text-[11px] font-medium border border-tertiary/15"
                >
                  <MaterialIcon name="check_circle" className="text-[13px]" style={{ fontVariationSettings: "'FILL' 1" }} />
                  {concept}
                </span>
              ))}
            </div>
          </div>
        )}

        {reviewError && (
          <div className="rounded-xl border border-error/20 bg-error/8 px-4 py-3 text-sm text-error">
            <div className="flex items-start gap-2">
              <MaterialIcon name="error" className="text-[18px] shrink-0 mt-0.5" />
              <span>{reviewError}</span>
            </div>
          </div>
        )}

        <button
          onClick={onReview}
          disabled={isGeneratingReviews || !canReview}
          className={`w-full px-6 py-3 rounded-xl bg-tertiary-container text-on-tertiary-container font-semibold text-sm flex items-center justify-center gap-2 hover:shadow-lg transition-all active:scale-[0.98] ${isGeneratingReviews || !canReview ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          {isGeneratingReviews ? (
            <span className="flex items-center gap-2">
              <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-current"></span>
              生成复习中...
            </span>
          ) : !canReview ? (
            <>
              <MaterialIcon name="lock" className="text-[18px]" />
              当前节点不触发复习
            </>
          ) : (
            <>
              <MaterialIcon name="quiz" className="text-[18px]" />
              开始复习
            </>
          )}
        </button>
      </div>
    </div>
  )
}
