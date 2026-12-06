// Adapted from Curator: frontend/src/components/layout/TopBar.jsx
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Menu, Flame, Bell, Settings, BookOpen, Sparkles } from 'lucide-react'
import { useWorkbench } from '../../hooks/useWorkbench'
import { useTopic } from '../../contexts/TopicContext'

const PAGE_TITLES = {
  '/': '今日学习',
  '/chat': '学习对话',
  '/focus': '陪伴专注',
  '/roadmap': '学习路线',
  '/reviews': '复习卡片',
  '/lab': '能力实验室',
  '/analytics': '学习统计',
  '/settings': '设置',
}

export default function TopBar({ onMenuToggle }) {
  const { state, stage, streak, dueCards } = useWorkbench()
  const { topicTitle, stageTitle } = useTopic()
  const location = useLocation()
  const navigate = useNavigate()
  const [showNotifications, setShowNotifications] = useState(false)
  const notificationRef = useRef(null)
  const pageTitle = PAGE_TITLES[location.pathname] || (location.pathname.startsWith('/topic/') ? '学习路线' : '学习工作台')

  useEffect(() => {
    const close = (event) => { if (!notificationRef.current?.contains(event.target)) setShowNotifications(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-border-subtle bg-surface/86 px-4 backdrop-blur-xl lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button type="button" onClick={onMenuToggle} className="flex h-9 w-9 items-center justify-center rounded-control text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface lg:hidden" title="切换导航栏" aria-label="切换导航栏">
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0 sm:hidden">
          <p className="truncate font-heading text-title-lg font-bold text-on-surface">{pageTitle}</p>
          <p className="hidden truncate text-[10px] text-on-surface-variant min-[420px]:block">{topicTitle || stage.title}</p>
        </div>
        <div className="hidden min-w-0 items-center gap-2 sm:flex">
          <span className="font-heading text-headline-sm font-bold tracking-tight">看山学伴</span>
          <span className="rounded-full bg-primary-container px-2.5 py-1 text-[11px] font-semibold text-primary">AI 学习工作台</span>
          <div className="ml-3 flex min-w-0 items-center gap-2 border-l border-border-subtle pl-3">
            <span className="max-w-[240px] truncate font-heading text-title-md font-bold">{topicTitle || stage.title}</span>
            <span className="hidden max-w-[160px] truncate rounded-full bg-surface-container px-2.5 py-1 text-[10px] font-semibold text-on-surface-variant md:inline">{stageTitle || stage.level}</span>
          </div>
        </div>
        {/* 手机端看山挂载点：交给顶栏 flex 布局排位，避免浮动遮挡标题。 */}
        <div id="mobile-pet-slot" className="flex shrink-0 items-center sm:hidden" />
      </div>
      <div className="flex items-center gap-2 sm:gap-3">
        <div className="flex items-center gap-1.5 rounded-full bg-secondary-container px-3 py-1.5 text-label-md font-semibold text-on-secondary-container" title="本地连续学习天数">
          <Flame className="h-4 w-4 fill-secondary text-secondary" />
          <span className="hidden sm:inline">持续学习</span>
          <span>{streak} 天</span>
        </div>
        <div className="relative" ref={notificationRef}>
          <button type="button" onClick={() => setShowNotifications(!showNotifications)} className="relative flex h-9 w-9 items-center justify-center rounded-control text-on-surface-variant transition-colors hover:bg-surface-container-low hover:text-on-surface" aria-label="通知">
            <Bell className="h-4 w-4" />
            {dueCards.length > 0 && <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-secondary px-1 text-[9px] font-bold text-white">{dueCards.length}</span>}
          </button>
          {showNotifications && (
            <div className="absolute right-0 top-12 z-50 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-panel border border-border-subtle bg-surface/96 shadow-floating backdrop-blur-xl">
              <div className="border-b border-border-subtle bg-surface-container-low/70 px-4 py-3">
                <h3 className="font-heading text-title-md font-bold">学习提醒</h3>
              </div>
              <div className="max-h-80 overflow-y-auto p-3">
                {dueCards.length > 0 ? (
                  <button type="button" onClick={() => { navigate('/reviews'); setShowNotifications(false) }} className="flex w-full items-start gap-3 rounded-control p-2.5 text-left transition-colors hover:bg-surface-container-low">
                    <BookOpen className="mt-0.5 h-4 w-4 text-primary" />
                    <span>
                      <span className="block text-title-sm font-semibold">{dueCards.length} 张复习卡到期</span>
                      <span className="mt-1 block text-label-sm text-on-surface-variant">先回忆，再翻面核对。</span>
                    </span>
                  </button>
                ) : <p className="py-5 text-center text-label-md text-on-surface-variant">暂无新提醒</p>}
                {state.activeMission && (
                  <div className="mt-2 flex items-start gap-2 rounded-control bg-primary-container/45 p-3">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span className="text-label-md text-on-primary-container">今日任务：{state.activeMission.title}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
        <button type="button" onClick={() => navigate('/settings')} className="flex h-9 w-9 items-center justify-center rounded-control text-on-surface-variant transition-colors hover:bg-surface-container-low hover:text-on-surface" aria-label="打开设置">
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </header>
  )
}
