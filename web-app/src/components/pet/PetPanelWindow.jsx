import PetActionPanel from './PetActionPanel'

export default function PetPanelWindow() {
  async function hide() {
    try {
      const { invoke } = await import('@tauri-apps/api/core')
      await invoke('toggle_pet_panel')
    } catch {
      /* browser preview keeps the panel visible */
    }
  }

  return (
    <main className="flex h-screen w-screen items-center justify-center overflow-hidden bg-transparent" aria-label="看山桌面宠物面板">
      <PetActionPanel standalone onHide={hide} />
    </main>
  )
}
