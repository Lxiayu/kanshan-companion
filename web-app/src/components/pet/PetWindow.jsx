import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { useWorkbench } from '../../hooks/useWorkbench'
import { resolveCompanionState, resolveMoodProfile } from '../../../../shared/companion-core.js'

export default function PetWindow() {
  const { state } = useWorkbench()
  const [visible, setVisible] = useState(true)
  const [error, setError] = useState('')
  const mood = resolveMoodProfile(state.mood)
  const companion = state.focusStatus === 'focusing'
    ? resolveCompanionState({ event: 'focus_start', mood: state.mood })
    : state.focusStatus === 'paused'
      ? resolveCompanionState({ event: 'focus_pause', mood: state.mood })
      : state.focusStatus === 'completed'
        ? resolveCompanionState({ event: 'complete', mood: state.mood })
        : mood

  useEffect(() => {
    document.documentElement.style.background = 'transparent'
    document.body.style.background = 'transparent'
    return () => { document.documentElement.style.background = ''; document.body.style.background = '' }
  }, [])

  async function hide() {
    try {
      const { invoke } = await import('@tauri-apps/api/core')
      await invoke('hide_pet')
    } catch {
      setVisible(false)
    }
  }

  async function togglePanel() {
    setError('')
    try {
      const { invoke } = await import('@tauri-apps/api/core')
      await invoke('toggle_pet_panel')
    } catch {
      setError('请在桌面版打开看山面板')
    }
  }

  if (!visible) return null
  return (
    <main className="relative flex h-screen w-screen select-none items-center justify-center overflow-hidden bg-transparent" aria-label="看山桌面宠物">
      <button type="button" onClick={hide} aria-label="隐藏桌面看山" className="absolute right-1 top-1 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-surface/90 text-on-surface-variant shadow-card hover:text-primary"><X className="h-3.5 w-3.5" /></button>
      <div data-tauri-drag-region onClick={togglePanel} role="button" tabIndex={0} aria-label="打开看山快捷操作" onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') togglePanel() }} className="flex h-[160px] w-[160px] cursor-grab items-center justify-center active:cursor-grabbing">
        <img src={`/kanshan/${companion.animation || 'idle'}.gif`} alt="刘看山桌面宠物" draggable={false} className="pointer-events-none h-[156px] w-[156px] drop-shadow-[0_18px_16px_rgba(23,35,30,0.22)]" />
      </div>
      {error && <p role="status" className="absolute bottom-1 left-1/2 w-[150px] -translate-x-1/2 text-center text-[9px] text-on-surface-variant">{error}</p>}
    </main>
  )
}
