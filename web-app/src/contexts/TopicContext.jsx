// Adapted from Curator: frontend/src/contexts/TopicContext.jsx
import { createContext, useCallback, useContext, useMemo, useState } from 'react'

const TopicContext = createContext(null)

export function TopicProvider({ children }) {
  const [topic, setTopicState] = useState({ title: '', stageTitle: '' })
  const setTopic = useCallback((title, stageTitle = '') => setTopicState({ title, stageTitle }), [])
  const clearTopic = useCallback(() => setTopicState({ title: '', stageTitle: '' }), [])
  const value = useMemo(() => ({
    topicTitle: topic.title,
    stageTitle: topic.stageTitle,
    setTopic,
    clearTopic,
  }), [topic.title, topic.stageTitle, setTopic, clearTopic])
  return <TopicContext.Provider value={value}>{children}</TopicContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTopic() {
  const context = useContext(TopicContext)
  if (!context) throw new Error('useTopic must be used inside TopicProvider')
  return context
}
