// Local-only replacement for Curator cloud file helpers.
import * as localStore from './local-store'

const localUrl = (key) => `local://${encodeURIComponent(key)}`

export async function uploadFile({ cloudPath, filePath }) {
  const key = cloudPath || `learning-files/${Date.now()}.pdf`
  await localStore.putFile(key, filePath, { cloudPath: key })
  return { fileID: localUrl(key) }
}

export const auth = {
  getLoginState: async () => ({ user: { uid: 'local-learner' } }),
}

export async function getTempFileURL(storageUrl) {
  const match = String(storageUrl || '').match(/^local:\/\/(.+)$/)
  if (!match) return null
  const blob = await localStore.getFile(decodeURIComponent(match[1]))
  return blob ? URL.createObjectURL(blob) : null
}
