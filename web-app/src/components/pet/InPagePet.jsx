import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, Grip, ListChecks, MessageSquare, RotateCcw, Timer, Volume2, VolumeX, X } from 'lucide-react'
import { useWorkbench } from '../../hooks/useWorkbench'
import { buildCompanionActions } from '../../lib/companion-actions'
import { resolvePetDock, resolvePetPanelSide } from '../../lib/pet-layout'

const PET_SIZE = 148
const EDGE_GAP = 18
const PET_ASSETS = { greeting: 'greeting', idle: 'idle', computer: 'computer', sleepy: 'sleepy', sway: 'sway' }
const ACTION_ICONS = { chat: MessageSquare, review: RotateCcw, focus: Timer, today: ListChecks }
const PANEL_CLASSES = {
  left: 'right-[calc(100%+0.75rem)] top-1/2 -translate-y-1/2',
  right: 'left-[calc(100%+0.75rem)] top-1/2 -translate-y-1/2',
  top: 'bottom-[calc(100%+0.75rem)] left-1/2 -translate-x-1/2',
  bottom: 'top-[calc(100%+0.75rem)] left-1/2 -translate-x-1/2',
}

export default function InPagePet({ pet, onPetChange, animation = 'greeting', bubble = '嗨，我是看山。今天也一起学会一点吧。' }) {
  const [position, setPosition] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [imageFailed, setImageFailed] = useState(false)
  const [compact, setCompact] = useState(() => window.innerWidth < 640)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [actionOpen, setActionOpen] = useState(false)
  const [panelSide, setPanelSide] = useState('left')
  const dragRef = useRef(null)
  const suppressClickRef = useRef(false)
  const rootRef = useRef(null)
  const [mobileSlot, setMobileSlot] = useState(null)
  const navigate = useNavigate()

  const { state, dueCards, generateMission } = useWorkbench()
  const actions = buildCompanionActions({
    stageId: state.stageId,
    dueCount: dueCards.length,
    activeMission: state.activeMission,
    focusStatus: state.focusStatus,
  })

  const clampPosition = useCallback((x, y) => ({
    x: Math.min(Math.max(EDGE_GAP, x), Math.max(EDGE_GAP, window.innerWidth - PET_SIZE - EDGE_GAP)),
    y: Math.min(Math.max(EDGE_GAP, y), Math.max(EDGE_GAP, window.innerHeight - PET_SIZE - EDGE_GAP)),
  }), [])

  const updatePanelSide = useCallback(() => {
    const rect = rootRef.current?.getBoundingClientRect()
    if (!rect) return
    setPanelSide(resolvePetPanelSide({
      rect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
      viewport: { width: window.innerWidth, height: window.innerHeight },
      panelWidth: compact ? 240 : 256,
      panelHeight: compact ? 180 : 210,
      gap: 12,
    }))
  }, [compact])

  function openPanel(mobile = false) {
    updatePanelSide()
    if (mobile) setMobileOpen(true)
    else setActionOpen(true)
  }

  useEffect(() => {
    if (!compact) return undefined
    // 顶栏槽位由 TopBar 渲染，等到它挂载后再接管。桌面端不渲染紧凑版，无需清空。
    const find = () => document.getElementById('mobile-pet-slot')
    const existing = find()
    if (existing) {
      queueMicrotask(() => setMobileSlot(existing))
      return undefined
    }
    const observer = new MutationObserver(() => {
      const slot = find()
      if (slot) {
        setMobileSlot(slot)
        observer.disconnect()
      }
    })
    observer.observe(document.body, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [compact])

  useEffect(() => {
    const media = window.matchMedia('(max-width: 639px)')
    const onResize = () => {
      setCompact(media.matches)
      setPosition((current) => current ? clampPosition(current.x, current.y) : current)
      updatePanelSide()
    }
    media.addEventListener('change', onResize)
    window.addEventListener('resize', onResize)
    return () => { media.removeEventListener('change', onResize); window.removeEventListener('resize', onResize) }
  }, [clampPosition, updatePanelSide])

  useEffect(() => {
    if (!actionOpen && !mobileOpen) return undefined
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) {
        setActionOpen(false)
        setMobileOpen(false)
      }
    }
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      setActionOpen(false)
      setMobileOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [actionOpen, mobileOpen])

  function onPointerDown(event) {
    if (event.button !== 0 || event.target.closest('button')) return
    const rect = rootRef.current.getBoundingClientRect()
    dragRef.current = { pointerId: event.pointerId, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top, startX: event.clientX, startY: event.clientY, moved: false }
    suppressClickRef.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
  }

  function onPointerMove(event) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 5) drag.moved = true
    setPosition(clampPosition(event.clientX - drag.offsetX, event.clientY - drag.offsetY))
  }

  function onPointerUp(event) {
    if (dragRef.current?.pointerId !== event.pointerId) return
    suppressClickRef.current = dragRef.current.moved
    dragRef.current = null
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    if (actionOpen) updatePanelSide()
  }

  function togglePet(key) {
    onPetChange({ ...pet, [key]: !pet[key] })
  }

  function runAction(action) {
    if (action.disabled) return
    setActionOpen(false)
    setMobileOpen(false)
    if (action.intent === 'start') generateMission()
    navigate(action.path)
  }

  function renderActions(mobile = false) {
    return (
      <div className={mobile ? 'mt-2 grid grid-cols-2 gap-1' : 'mt-2 grid grid-cols-2 gap-1.5'}>
        {actions.map((action) => {
          const Icon = ACTION_ICONS[action.icon] || ListChecks
          return (
            <button
              key={action.id}
              type="button"
              disabled={action.disabled}
              onClick={() => runAction(action)}
              className="flex min-w-0 items-center gap-2 rounded-control px-2.5 py-2 text-left text-label-md font-semibold text-on-surface-variant transition-colors hover:bg-primary-container/60 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{action.label}</span>
              {action.badge > 0 && <span className="ml-auto rounded-full bg-primary px-1.5 py-0.5 text-[10px] text-on-primary">{action.badge}</span>}
            </button>
          )
        })}
      </div>
    )
  }

  if (compact) {
    const compactPet = (
      <aside ref={rootRef} aria-label="看山学习伙伴" data-testid="in-page-pet" className="relative select-none" style={{ width: 40 }}>
        {mobileOpen && (
          // 头像贴在顶栏，面板改为固定全宽抽屉，任何屏宽都不会横向越界。
          <div id="kanshan-pet-actions" className="pointer-events-auto fixed inset-x-3 top-16 z-50 rounded-panel border border-primary/15 bg-surface/96 p-3 text-xs leading-6 text-on-surface-variant shadow-floating backdrop-blur-xl" role="dialog" aria-label="看山快捷操作">
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1">{bubble}</p>
              <button type="button" onClick={() => setMobileOpen(false)} aria-label="关闭看山快捷操作" className="shrink-0 text-on-surface-variant hover:text-primary"><X className="h-3.5 w-3.5" /></button>
            </div>
            {state.activeMission && <p className="mt-1 truncate rounded-control bg-primary-container/50 px-2 py-1 text-[11px] text-primary">{state.activeMission.title}</p>}
            {renderActions(true)}
          </div>
        )}
        <button type="button" onClick={() => mobileOpen ? setMobileOpen(false) : openPanel(true)} aria-label={mobileOpen ? '收起看山快捷操作' : '打开看山快捷操作'} aria-expanded={mobileOpen} aria-controls="kanshan-pet-actions" className="pointer-events-auto flex h-10 w-10 items-center justify-center overflow-hidden rounded-full">
          {imageFailed ? <span className="font-heading text-[10px] text-primary">看山</span> : <img key={animation} src={`/kanshan/${PET_ASSETS[animation] || 'greeting'}.gif`} alt="刘看山学习伙伴" draggable={false} className="h-10 w-10" onError={() => setImageFailed(true)} />}
        </button>
      </aside>
    )
    // 槽位就绪后交给顶栏；就绪前不渲染，避免闪出一个浮动副本。
    return mobileSlot ? createPortal(compactPet, mobileSlot) : null
  }

  return (
    <aside
      ref={rootRef}
      aria-label="看山学习伙伴"
      data-testid="in-page-pet"
      className={`pointer-events-none fixed z-40 select-none ${dragging ? 'pet-dragging' : ''}`}
      style={position
        ? { left: position.x, top: position.y, width: PET_SIZE }
        : { ...resolvePetDock({ viewportWidth: window.innerWidth, petSize: PET_SIZE, edgeGap: EDGE_GAP }), width: PET_SIZE }}
    >
      {actionOpen && (
        <div id="kanshan-pet-actions" className={`pointer-events-auto absolute z-50 w-64 rounded-panel border border-primary/15 bg-surface/95 p-3 text-xs leading-6 text-on-surface-variant shadow-floating backdrop-blur-xl ${PANEL_CLASSES[panelSide]}`} role="dialog" aria-label="看山快捷操作">
          <div className="flex items-start gap-2">
            <p className="min-w-0 flex-1">{bubble}</p>
            <button type="button" onClick={() => setActionOpen(false)} aria-label="关闭看山快捷操作" className="shrink-0 text-on-surface-variant hover:text-primary"><X className="h-3.5 w-3.5" /></button>
          </div>
          {state.activeMission && <p className="mt-1 truncate rounded-control bg-primary-container/50 px-2 py-1 text-[11px] text-primary">{state.activeMission.title}</p>}
          {renderActions()}
        </div>
      )}
      {!pet.collapsed && !actionOpen && (
        <div className="pointer-events-none mb-1 mr-2 rounded-2xl rounded-br-sm border border-primary/15 bg-surface/95 px-3 py-2 text-xs leading-relaxed text-on-surface-variant shadow-card" role="status">
          {bubble}
        </div>
      )}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={() => {
          if (suppressClickRef.current) {
            suppressClickRef.current = false
            return
          }
          if (actionOpen) setActionOpen(false)
          else openPanel(false)
        }}
        onDoubleClick={() => togglePet('collapsed')}
        role="button"
        tabIndex={0}
        aria-label="打开看山快捷操作"
        aria-expanded={actionOpen}
        aria-controls="kanshan-pet-actions"
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            if (actionOpen) setActionOpen(false)
            else openPanel(false)
          }
        }}
        className="group pointer-events-auto relative flex touch-none items-end justify-center rounded-[28px] transition-opacity"
        style={{ width: PET_SIZE, height: PET_SIZE, display: pet.collapsed ? 'none' : undefined }}
        title="单击打开快捷操作；拖动移动；双击收起"
      >
        {imageFailed ? (
          <div className="flex h-32 w-32 items-center justify-center rounded-full bg-primary-container font-heading text-2xl text-primary">看山</div>
        ) : (
          <img
            key={animation}
            src={`/kanshan/${PET_ASSETS[animation] || 'greeting'}.gif`}
            alt="刘看山学习伙伴"
            draggable={false}
            onError={() => setImageFailed(true)}
            className="pet-gif pointer-events-none h-36 w-36 drop-shadow-[0_18px_16px_rgba(23,35,30,0.2)]"
          />
        )}
        <Grip className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-primary/35 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
        <div className="absolute -top-2 right-1 flex gap-1 opacity-90">
          <button type="button" disabled aria-label="静音（语音尚未启用）" title="语音尚未启用" className="flex h-8 w-8 cursor-not-allowed items-center justify-center rounded-full border border-border-subtle bg-surface/90 text-on-surface-variant/50 shadow-card">
            {pet.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button type="button" onClick={(event) => { event.stopPropagation(); togglePet('collapsed') }} aria-label="收起看山" title="收起看山" className="flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle bg-surface/90 text-on-surface-variant shadow-card hover:text-primary">
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>
      </div>
      {pet.collapsed && (
        <button type="button" onClick={() => togglePet('collapsed')} aria-label="展开看山" className="pointer-events-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-full">
          {imageFailed ? <span className="font-heading text-primary">看山</span> : <img key={animation} src={`/kanshan/${PET_ASSETS[animation] || 'greeting'}.gif`} alt="展开刘看山" draggable={false} className="h-16 w-16 drop-shadow-[0_10px_10px_rgba(23,35,30,0.2)]" onError={() => setImageFailed(true)} />}
        </button>
      )}
    </aside>
  )
}
