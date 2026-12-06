// Adapted from Curator: frontend/src/components/layout/Layout.jsx
import { useCallback, useState } from 'react'
import { Outlet, NavLink, useLocation } from 'react-router-dom'
import { Home, MessageSquare, Network, RotateCcw, BarChart3, FlaskConical } from 'lucide-react'
import Sidebar from './Sidebar'
import TopBar from './TopBar'
import InPagePet from '../pet/InPagePet'
import { useWorkbench } from '../../hooks/useWorkbench'
import { resolveCompanionState, resolveMoodProfile } from '../../../../shared/companion-core.js'
import { TopicProvider } from '../../contexts/TopicContext'

const bottomNavItems = [
  { path: '/', icon: Home, label: '学习' },
  { path: '/chat', icon: MessageSquare, label: '对话' },
  { path: '/roadmap', icon: Network, label: '路线' },
  { path: '/reviews', icon: RotateCcw, label: '复习' },
  { path: '/lab', icon: FlaskConical, label: '实验' },
  { path: '/analytics', icon: BarChart3, label: '统计' },
]

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { state, update } = useWorkbench()
  const location = useLocation()
  const closeSidebar = useCallback(() => setSidebarOpen(false), [])
  const mood = resolveMoodProfile(state.mood)
  const fullBleed = ['/chat', '/roadmap'].includes(location.pathname) || location.pathname.startsWith('/topic/')
  const companion = location.pathname === '/chat'
    ? resolveCompanionState({ event: 'reflect', mood: state.mood })
    : location.pathname === '/focus'
      ? resolveCompanionState({ event: state.focusStatus === 'paused' ? 'focus_pause' : state.focusStatus === 'completed' ? 'complete' : 'focus_start', mood: state.mood })
      : mood

  return (
    <TopicProvider>
    <div className="flex h-dvh overflow-hidden bg-background text-on-background">
      <Sidebar isOpen={sidebarOpen} onClose={closeSidebar} />
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="relative z-40 shrink-0"><TopBar onMenuToggle={() => setSidebarOpen((open) => !open)} /></div>
        <main className={`flex-1 min-h-0 min-w-0 overflow-y-auto pb-20 lg:pb-0 ${fullBleed ? 'overflow-hidden' : ''}`}><div className={`${fullBleed ? 'h-full min-h-0 min-w-0' : 'mx-auto max-w-[1440px] px-4 py-6 lg:px-8 lg:py-8'}`}><Outlet /></div></main>
      </div>
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-outline-variant/60 bg-surface/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden" aria-label="移动端导航">
        {bottomNavItems.map((item) => {
          const Icon = item.icon
          return <NavLink key={item.path} to={item.path} end={item.path === '/'} className={({ isActive }) => `flex flex-col items-center gap-1 px-3 py-2 text-xs font-medium ${isActive ? 'font-semibold text-primary' : 'text-on-surface-variant'}`}>{({ isActive }) => <><Icon className={`h-5 w-5 ${isActive ? 'text-primary' : 'text-on-surface-variant'}`} /><span>{item.label}</span></>}</NavLink>
        })}
      </nav>
      <InPagePet pet={state.pet} onPetChange={(pet) => update((current) => ({ ...current, pet }))} animation={companion.animation} bubble={companion.bubble} />
    </div>
    </TopicProvider>
  )
}
