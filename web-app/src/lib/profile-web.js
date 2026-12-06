import { getLearningStage } from '../../../shared/learning-path.js'

export const PROFILE_KEY = 'kanshan-sprint-v1:profile'

export const PROFILE_VERSION = 2
export const PROFILE_VERSION_KEY = 'kanshan-sprint-v1:profile-version'

export const DEFAULT_PROFILE = Object.freeze({
  stageId: 'ai-basics',
  // 默认走真实 AI（站内演示额度）；不可用时自动降级为离线演示。
  aiMode: 'proxy',
  aiProxyUrl: '',
  zhihuProxyUrl: '',
  notificationsEnabled: false,
  quietHours: { start: '22:30', end: '08:00' },
  pet: { muted: false, collapsed: false, animated: true },
})

export function normalizeProfile(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...DEFAULT_PROFILE }
  const stage = getLearningStage(value.stageId)
  const pet = value.pet && typeof value.pet === 'object' ? value.pet : {}
  return {
    stageId: stage.id,
    aiMode: value.aiMode === 'demo' ? 'demo' : 'proxy',
    aiProxyUrl: typeof value.aiProxyUrl === 'string' ? value.aiProxyUrl.slice(0, 500) : '',
    zhihuProxyUrl: typeof value.zhihuProxyUrl === 'string' ? value.zhihuProxyUrl.slice(0, 500) : '',
    notificationsEnabled: value.notificationsEnabled === true,
    quietHours: {
      start: typeof value.quietHours?.start === 'string' ? value.quietHours.start : DEFAULT_PROFILE.quietHours.start,
      end: typeof value.quietHours?.end === 'string' ? value.quietHours.end : DEFAULT_PROFILE.quietHours.end,
    },
    pet: {
      muted: pet.muted === true,
      collapsed: pet.collapsed === true,
      animated: pet.animated !== false,
    },
  }
}

export function getBrowserStorage() {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export function loadProfile(storage) {
  try {
    const target = storage === undefined ? getBrowserStorage() : storage
    const raw = JSON.parse(target?.getItem(PROFILE_KEY) || 'null')
    // 一次性迁移：v1 时代默认 demo，而那时代码还不存在站内演示 API。
    // 升到 v2 时把残留的 demo 切到 proxy，让评委默认体验真实 AI。
    const version = Number(target?.getItem(PROFILE_VERSION_KEY) || 0)
    if (raw && typeof raw === 'object' && version < PROFILE_VERSION) {
      const migrated = normalizeProfile({ ...raw, aiMode: 'proxy' })
      target?.setItem(PROFILE_KEY, JSON.stringify(migrated))
      target?.setItem(PROFILE_VERSION_KEY, String(PROFILE_VERSION))
      return migrated
    }
    return normalizeProfile(raw)
  } catch {
    return { ...DEFAULT_PROFILE }
  }
}

export function saveProfile(storage, profile) {
  try {
    storage?.setItem(PROFILE_KEY, JSON.stringify(normalizeProfile(profile)))
    return true
  } catch {
    return false
  }
}
