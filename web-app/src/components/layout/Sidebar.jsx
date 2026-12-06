// Adapted from Curator: frontend/src/components/layout/Sidebar.jsx
import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { Home, MessageSquare, Network, RotateCcw, BarChart3, Settings, ChevronLeft, ChevronRight, Play, FlaskConical } from 'lucide-react'
import { getMainNavItems } from '../../lib/navigation-domain'

const ICON_MAP = { home: Home, chat: MessageSquare, route: Network, quiz: RotateCcw, lab: FlaskConical, analytics: BarChart3, settings: Settings }

export default function Sidebar({ isOpen, onClose }) {
  const [collapsed, setCollapsed] = useState(false)
  const navigate = useNavigate()
  return (
    <>
      {isOpen && <div className="fixed inset-0 z-40 bg-inverse-surface/25 backdrop-blur-xs lg:hidden" onClick={onClose} />}
      <aside data-app-sidebar className={`fixed top-0 left-0 z-50 flex h-full flex-col border-r border-border-subtle bg-surface/88 backdrop-blur-xl transition-all duration-300 ease-in-out lg:translate-x-0 lg:static lg:z-auto ${isOpen ? 'translate-x-0' : '-translate-x-full'} ${collapsed ? 'w-20' : 'w-64'}`}>
        <div className={`flex items-center gap-3 px-5 py-6 ${collapsed ? 'justify-center' : ''}`}>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-primary text-on-primary shadow-card">
            <Home className="h-5 w-5" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <span className="block font-heading text-headline-sm font-bold leading-tight tracking-tight">看山学伴</span>
              <span className="mt-0.5 block text-[10px] font-semibold tracking-[0.16em] text-on-surface-variant">AI LEARNING WORKBENCH</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            className={`flex h-8 w-8 items-center justify-center rounded-control text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface ${collapsed ? 'ml-0' : 'ml-auto'}`}
            title={collapsed ? '展开侧边栏' : '折叠侧边栏'}
            aria-label={collapsed ? '展开侧边栏' : '折叠侧边栏'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <div className="px-5 pb-2">
          <div className="h-px bg-border-subtle" />
          {!collapsed && <p className="mt-4 text-label-sm font-semibold tracking-[0.12em] text-on-surface-variant/70">学习工作台</p>}
        </div>

        <nav className="flex-1 space-y-1 px-3 py-2" aria-label="工作台导航">
          {getMainNavItems().map((item) => {
            const Icon = ICON_MAP[item.icon] || Home
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                onClick={onClose}
                className={({ isActive }) => `group relative flex items-center gap-3 rounded-control px-3.5 py-3 text-title-sm font-medium transition-all duration-150 ${collapsed ? 'justify-center' : ''} ${isActive ? 'bg-primary-container/75 font-semibold text-primary shadow-xs' : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'}`}
              >
                {({ isActive }) => (
                  <>
                    {isActive && <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-primary" />}
                    <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-primary' : 'text-on-surface-variant'}`} strokeWidth={isActive ? 2.2 : 1.75} />
                    {!collapsed && <span>{item.label}</span>}
                  </>
                )}
              </NavLink>
            )
          })}
        </nav>

        <div className={`px-3 pb-6 ${collapsed ? 'px-2' : ''}`}>
          <div className="mb-3 h-px bg-border-subtle" />
          <button
            type="button"
            onClick={() => { navigate('/'); onClose() }}
            className={`flex w-full items-center justify-center gap-2 rounded-control bg-primary px-4 py-3 text-title-sm font-semibold text-on-primary shadow-card transition-all hover:bg-primary/92 active:scale-[0.98] ${collapsed ? 'px-0' : ''}`}
            title="开始今日学习"
          >
            <Play className="h-4 w-4" />
            {!collapsed && <span>开始今日学习</span>}
          </button>
        </div>
      </aside>
    </>
  )
}
