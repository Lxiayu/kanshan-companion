import { useEffect } from 'react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import Layout from './components/layout/Layout'
import Dashboard from './pages/Dashboard'
import ChatStudio from './pages/ChatStudio'
import FocusSession from './pages/FocusSession'
import Roadmap from './pages/Roadmap'
import Reviews from './pages/Reviews'
import Analytics from './pages/Analytics'
import NewTopic from './pages/NewTopic'
import Settings from './pages/Settings'
import CapabilityLab from './pages/CapabilityLab'

const COMPANION_ROUTES = new Set(['/', '/chat', '/reviews', '/focus'])

function PetNavigationListener() {
  const navigate = useNavigate()

  useEffect(() => {
    if (!window.__TAURI_INTERNALS__) return undefined
    let unlisten
    let active = true
    import('@tauri-apps/api/event')
      .then(({ listen }) => listen('pet:navigate', (event) => {
        if (active && COMPANION_ROUTES.has(event.payload)) navigate(event.payload)
      }))
      .then((cleanup) => {
        if (active) unlisten = cleanup
        else cleanup()
      })
      .catch(() => {})
    return () => {
      active = false
      unlisten?.()
    }
  }, [navigate])

  return null
}

export default function App() {
  return (
    <>
      <PetNavigationListener />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="chat" element={<ChatStudio />} />
          <Route path="focus" element={<FocusSession />} />
          <Route path="roadmap" element={<Roadmap />} />
          <Route path="reviews" element={<Reviews />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="lab" element={<CapabilityLab />} />
          <Route path="settings" element={<Settings />} />
          <Route path="topic/:id" element={<Roadmap />} />
          <Route path="new-topic" element={<NewTopic />} />
          <Route path="onboarding" element={<NewTopic />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </>
  )
}
