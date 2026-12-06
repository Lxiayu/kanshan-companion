import { useEffect, useRef, useState } from 'react'
import { applyReviewRating, recommendMission } from '../../../shared/companion-core.js'
import { getLearningStage, LEARNING_STAGES } from '../../../shared/learning-path.js'
import { buildCalibrationReport, summarizeEvidence } from '../lib/learning-evidence.js'
import { PROFILE_KEY, getBrowserStorage } from '../lib/profile-web.js'
import { createCardsForStage, createDemoWorkbench, normalizeWorkbench, selectDueCards, streakFromDates } from '../lib/workbench-state.js'
import { createHttpProvider } from '../lib/ai-web.js'

import { WorkbenchContext } from './workbench-context'

function readWorkbench() {
  try {
    const storage = getBrowserStorage()
    const raw = storage?.getItem(PROFILE_KEY)
    if (raw) return normalizeWorkbench(JSON.parse(raw))
    const initial = createDemoWorkbench()
    storage?.setItem(PROFILE_KEY, JSON.stringify(initial))
    return initial
  } catch {
    return createDemoWorkbench()
  }
}

export function WorkbenchProvider({ children }) {
  const [state, setState] = useState(readWorkbench)
  const stateRef = useRef(state)
  const [storageAvailable, setStorageAvailable] = useState(true)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const sync = () => {
      const next = readWorkbench()
      stateRef.current = next
      setState(next)
    }
    const onStorage = (event) => {
      if (event.key === PROFILE_KEY || event.key === null) sync()
    }
    window.addEventListener('kanshan-workbench-update', sync)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('kanshan-workbench-update', sync)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000)
    return () => window.clearInterval(timer)
  }, [])

  function update(updater) {
    const next = normalizeWorkbench(typeof updater === 'function' ? updater(stateRef.current) : updater)
    stateRef.current = next
    try {
      const storage = getBrowserStorage()
      if (!storage) throw new Error('storage unavailable')
      storage.setItem(PROFILE_KEY, JSON.stringify(next))
      setStorageAvailable(true)
    } catch {
      setStorageAvailable(false)
    }
    setState(next)
  }

  function selectStage(stageId) {
    update((current) => {
      const nextStageId = current.nodes.some((node) => node._id === stageId) ? stageId : getLearningStage(stageId).id
      return {
        ...current,
        stageId: nextStageId,
        activeMission: null,
        nodes: current.nodes.map((node) => ({ ...node, status: current.completedStages.includes(node._id) ? 'completed' : node._id === nextStageId ? 'active' : 'pending' })),
      }
    })
  }

  function setMood(mood) {
    update((current) => ({ ...current, mood, activeMission: null }))
  }

  function setAvailableMinutes(availableMinutes) {
    update((current) => ({ ...current, availableMinutes, activeMission: null }))
  }

  function generateMission() {
    const variant = state.activeMission ? (state.activeMission.variant || 0) + 1 : 0
    const mission = recommendMission({ stage: state.stageId, stageInfo: stage, mood: state.mood || 'calm', availableMinutes: state.availableMinutes, dueCount: selectDueCards(state.cards).length, variant })
    update((current) => ({ ...current, activeMission: mission }))
    return mission
  }

  function startMission() {
    const mission = state.activeMission || recommendMission({ stage: state.stageId, stageInfo: stage, mood: state.mood || 'calm', availableMinutes: state.availableMinutes, dueCount: selectDueCards(state.cards).length })
    update((current) => ({
      ...current,
      activeMission: mission,
      cards: current.cards.some((card) => card.stageId === current.stageId) ? current.cards : [...current.cards, ...createCardsForStage(current.stageId)],
      activityDates: [...new Set([...current.activityDates, new Date().toISOString()])],
    }))
    return mission
  }

  function setFocusStatus(focusStatus) {
    update((current) => ({ ...current, focusStatus }))
  }

  function recordFocusSession({ durationSeconds = 0, completed = false, startedAt = null, stageId = null, missionId = null }) {
    update((current) => ({
      ...current,
      focusStatus: completed ? 'completed' : 'idle',
      focusSessions: [...current.focusSessions, { id: `focus-${Date.now()}`, stageId: stageId || current.stageId, missionId: missionId === null ? current.activeMission?.id || null : missionId, durationSeconds: Math.max(0, Number(durationSeconds) || 0), completed, startedAt: startedAt || new Date().toISOString(), endedAt: new Date().toISOString() }],
      activityDates: [...new Set([...current.activityDates, new Date().toISOString()])],
    }))
  }

  function appendMessage(message) {
    update((current) => ({ ...current, messages: [...current.messages, { id: `message-${Date.now()}-${current.messages.length}`, createdAt: new Date().toISOString(), stageId: current.stageId, ...message }] }))
  }

  function rateCard(cardId, rating) {
    update((current) => {
      const target = current.cards.find((card) => card.id === cardId)
      if (!target) return current
      const now = new Date().toISOString()
      return {
        ...current,
        cards: current.cards.map((card) => card.id === cardId ? applyReviewRating(card, rating) : card),
        reviewEvents: [...current.reviewEvents, { id: `review-event-${Date.now()}`, cardId, stageId: target.stageId, rating, createdAt: now }],
        xp: current.xp + 10,
        activityDates: [...new Set([...current.activityDates, now])],
      }
    })
  }

  function updateXP(amount) {
    update((current) => ({ ...current, xp: current.xp + Math.max(0, Number(amount) || 0) }))
  }

  function setFlagged(cardId, flagged) {
    update((current) => ({ ...current, cards: current.cards.map((card) => card.id === cardId ? { ...card, flagged: Boolean(flagged), updatedAt: new Date().toISOString() } : card) }))
  }

  function completeReflection(stageId, understandingLevel) {
    update((current) => {
      if (stageId !== current.stageId) return current
      const stage = current.nodes.find((node) => node._id === current.stageId) || getLearningStage(current.stageId)
      const completed = understandingLevel >= 0.6
      const now = new Date().toISOString()
      return {
        ...current,
        understanding: { ...current.understanding, [stage.id]: Math.max(current.understanding[stage.id] || 0, understandingLevel) },
        completedStages: completed ? [...new Set([...current.completedStages, stage.id])] : current.completedStages,
        nodes: current.nodes.map((node) => node._id === stage.id ? { ...node, status: completed ? 'completed' : 'active', evidence_collected: { ...node.evidence_collected, explain: true, example: true }, updated_at: now } : node),
        cards: current.cards.some((card) => card.stageId === stage.id) ? current.cards : [...current.cards, ...createCardsForStage(stage.id)],
        reflectionEvents: [...current.reflectionEvents, { id: `reflection-event-${Date.now()}`, stageId: stage.id, understandingLevel, completed, createdAt: now }],
        xp: current.xp + (completed ? 50 : 10),
        activityDates: [...new Set([...current.activityDates, now])],
      }
    })
  }

  function resetWorkbench() {
    update(createDemoWorkbench())
  }

  function addEvidenceRecord(record) {
    if (!record || typeof record !== 'object') return
    update((current) => ({
      ...current,
      evidenceRecords: [...current.evidenceRecords, {
        id: `evidence-${Date.now()}-${current.evidenceRecords.length}`,
        concept: String(record.concept || '未分组').slice(0, 80),
        conceptId: record.conceptId || null,
        type: record.type || 'explain',
        quality: record.quality || 'partial',
        createdAt: new Date().toISOString(),
      }],
      activityDates: [...new Set([...current.activityDates, new Date().toISOString()])],
      xp: current.xp + 5,
    }))
  }

  function setLearningGoal(learningGoal) {
    update((current) => ({ ...current, learningGoal: String(learningGoal || '').slice(0, 200) }))
  }

  let aiProvider = null
  if (state.aiMode === 'proxy' && state.aiProxyUrl) {
    try {
      aiProvider = createHttpProvider({ url: state.aiProxyUrl })
    } catch {
      aiProvider = null
    }
  }

  const baseStage = getLearningStage(state.stageId)
  const builtInStage = LEARNING_STAGES.some((stage) => stage.id === state.stageId)
  const customNode = builtInStage ? null : state.nodes.find((node) => node._id === state.stageId)
  const stage = customNode ? {
    ...baseStage,
    id: customNode._id,
    title: customNode.title,
    level: '自定义',
    subtitle: customNode.title,
    summary: customNode.objective || customNode.description || baseStage.summary,
    goals: customNode.key_concepts?.length ? customNode.key_concepts : baseStage.goals,
    lessons: customNode.key_concepts?.length ? customNode.key_concepts : baseStage.lessons,
  } : baseStage

  const value = {
    state,
    aiProvider,
    storageAvailable,
    stage,
    dueCards: selectDueCards(state.cards, new Date(now)),
    streak: streakFromDates(state.activityDates),
    evidenceSummary: summarizeEvidence(state.evidenceRecords),
    calibration: buildCalibrationReport(state.reviewEvents.filter((event) => Number.isFinite(Number(event.predicted))).map((event) => ({ concept: event.concept || '未分组', predicted: event.predicted, actual: Number(event.rating !== 'again') }))),
    update,
    selectStage,
    setMood,
    setAvailableMinutes,
    generateMission,
    startMission,
    setFocusStatus,
    recordFocusSession,
    appendMessage,
    rateCard,
    updateXP,
    setFlagged,
    completeReflection,
    resetWorkbench,
    addEvidenceRecord,
    setLearningGoal,
  }

  return <WorkbenchContext.Provider value={value}>{children}</WorkbenchContext.Provider>
}
