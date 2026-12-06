// Adapted from Curator: frontend/src/hooks/useUser.js
import { useWorkbench } from './useWorkbench'

export function useUser() {
  const { state, updateXP } = useWorkbench()
  return {
    user: { id: 'local-learner', name: '研学者', email: '', level: Math.max(1, Math.floor(state.xp / 100) + 1), xp: state.xp },
    updateXP,
    recordLearningActivity: async () => {},
    logout: () => {},
  }
}
