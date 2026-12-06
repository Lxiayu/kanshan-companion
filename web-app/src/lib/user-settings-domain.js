// Adapted from Curator: frontend/src/lib/user-settings-domain.js
const REVIEW_NOTIFICATION_TYPES = new Set(['review', 'review_due'])
const ACHIEVEMENT_NOTIFICATION_TYPES = new Set(['achievement'])
const ROADMAP_NOTIFICATION_TYPES = new Set(['roadmap_update'])
const STREAK_NOTIFICATION_TYPES = new Set(['streak'])

const firstGrapheme = (value) => {
  const text = String(value || '').trim()
  if (!text) return 'U'
  return Array.from(text)[0].toUpperCase()
}

export const resolveUserAvatar = (user = {}, presetAvatars = []) => {
  const label = user.name || user.username || user.email || '用户'

  if (user.avatar_type === 'upload' && user.avatar_url) {
    return {
      type: 'image',
      src: user.avatar_url,
      label,
    }
  }

  if (user.avatar_type === 'preset' && user.avatar_preset) {
    const preset = presetAvatars.find(avatar => avatar.id === user.avatar_preset)
    if (preset) {
      return {
        type: 'preset',
        preset,
        label,
      }
    }
  }

  return {
    type: 'initial',
    initial: firstGrapheme(label),
    label,
  }
}

export const shouldCreateInAppNotification = (
  type,
  { preferences = {}, learningSettings = {} } = {},
) => {
  if (REVIEW_NOTIFICATION_TYPES.has(type)) {
    return preferences.notifications !== false
  }
  if (ACHIEVEMENT_NOTIFICATION_TYPES.has(type)) {
    return preferences.achievementNotifications !== false
  }
  if (ROADMAP_NOTIFICATION_TYPES.has(type)) {
    return preferences.roadmapUpdates !== false
  }
  if (STREAK_NOTIFICATION_TYPES.has(type)) {
    return learningSettings.streak_reminder !== false
  }
  return true
}

export const resolveHeaderStreak = (freshStreak, user = {}, analyticsOverview = null) => {
  const activeDays = Number(analyticsOverview?.summary?.activeDays)
  if (Number.isFinite(activeDays)) return activeDays

  const fresh = Number(freshStreak?.current)
  if (Number.isFinite(fresh)) return fresh

  const fallback = Number(user?.streak)
  return Number.isFinite(fallback) ? fallback : 0
}

export const buildUserDataExport = ({
  user,
  preferences,
  learningSettings,
  collections,
  exportedAt = new Date().toISOString(),
}) => ({
  version: 1,
  exportedAt,
  user,
  preferences,
  learningSettings,
  collections,
})
