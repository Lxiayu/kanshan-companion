// Adapted from Curator: frontend/src/lib/local-store.js
// L1-1 本地优先存储层（spec 2026-10-05 §L1）
// IndexedDB 为主存储 → 秒开 + 断网可用 → 后台同步云端
// 对象仓库：files(PDF blob) / notes(md) / meta(kv) / queue(变更队列)

const DB_NAME = 'kanshan-companion-local'
const DB_VERSION = 1

let _db = null

const open = () => new Promise((resolve, reject) => {
  if (_db) return resolve(_db)
  const req = indexedDB.open(DB_NAME, DB_VERSION)

  req.onupgradeneeded = (e) => {
    const db = e.target.result
    if (!db.objectStoreNames.contains('files')) {
      db.createObjectStore('files', { keyPath: 'id' })
    }
    if (!db.objectStoreNames.contains('notes')) {
      db.createObjectStore('notes', { keyPath: 'id' })
    }
    if (!db.objectStoreNames.contains('meta')) {
      db.createObjectStore('meta', { keyPath: 'key' })
    }
    if (!db.objectStoreNames.contains('queue')) {
      db.createObjectStore('queue', { keyPath: 'id', autoIncrement: true })
    }
  }
  req.onsuccess = () => { _db = req.result; resolve(_db) }
  req.onerror = () => reject(req.error)
})

const tx = async (store, mode, fn) => {
  const db = await open()
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode)
    const s = t.objectStore(store)
    const req = fn(s)
    t.oncomplete = () => resolve(req?.result)
    t.onerror = () => reject(t.error)
  })
}

// ── files（PDF blob 等）──
export const putFile = (id, blob, meta = {}) =>
  tx('files', 'readwrite', s => s.put({ id, blob, savedAt: Date.now(), ...meta }))

export const getFile = (id) =>
  tx('files', 'readonly', s => s.get(id))

export const deleteFile = (id) =>
  tx('files', 'readwrite', s => s.delete(id))

export const listFiles = () =>
  tx('files', 'readonly', s => s.getAll())

// ── notes（markdown 全文）──
export const putNote = (id, content, meta = {}) =>
  tx('notes', 'readwrite', s => s.put({ id, content, savedAt: Date.now(), ...meta }))

export const getNote = (id) =>
  tx('notes', 'readonly', s => s.get(id))

export const putNotes = (notes) =>
  tx('notes', 'readwrite', s => { notes.forEach(n => s.put(n)); return notes.length })

export const getAllNotes = () =>
  tx('notes', 'readonly', s => s.getAll())

export const deleteNote = (id) =>
  tx('notes', 'readwrite', s => s.delete(id))

// ── meta（键值：设置 / 同步状态等）──
export const setMeta = (key, value) =>
  tx('meta', 'readwrite', s => s.put({ key, value }))

export const getMeta = (key) =>
  tx('meta', 'readonly', s => s.get(key)).then(r => r?.value ?? null)

// ── queue（变更队列：记录待同步到云端的操作）──
export const enqueue = (op) =>
  tx('queue', 'readwrite', s => s.add({
    type: op.type,      // 'file_save' | 'note_save' | 'note_delete' | 'file_delete'
    payload: op.payload,
    createdAt: Date.now(),
    attempts: 0,
  }))

export const dequeue = (id) =>
  tx('queue', 'readwrite', s => s.delete(id))

export const getQueue = () =>
  tx('queue', 'readonly', s => s.getAll())

export const queueLength = () =>
  tx('queue', 'readonly', s => s.count())

// ── 便捷工具 ──
export const getBlobBytes = async (id) => {
  const record = await getFile(id)
  if (!record?.blob) return null
  return record.blob.arrayBuffer()
}

export const estimateUsage = async () => {
  if (navigator.storage?.estimate) {
    const { usage, quota } = await navigator.storage.estimate()
    return { usageMB: Math.round(usage / 1048576), quotaMB: Math.round(quota / 1048576) }
  }
  return null
}
