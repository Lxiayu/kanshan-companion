// Adapted from Curator: frontend/src/lib/vault-store.js
// L2-3 Obsidian Vault 联动（spec 2026-10-05 §L2-3）
// File System Access API 直接读写 Obsidian vault 目录
// Chrome/Edge 完整支持；目录 handle 存 IndexedDB 持久化（每次访问需 requestPermission 重新授权）

const DB_NAME = 'curator-vault'
const DB_VERSION = 1
const STORE = 'handles'
let _db = null

const openDB = () => new Promise((resolve, reject) => {
  if (_db) return resolve(_db)
  const req = indexedDB.open(DB_NAME, DB_VERSION)
  req.onupgradeneeded = () => {
    req.result.createObjectStore(STORE)
  }
  req.onsuccess = () => { _db = req.result; resolve(_db) }
  req.onerror = () => reject(req.error)
})

const idbGet = async (key) => {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const req = tx.objectStore(STORE).get(key)
    tx.oncomplete = () => resolve(req.result)
    tx.onerror = () => reject(tx.error)
  })
}

const idbSet = async (key, value) => {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(value, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

const idbDelete = async (key) => {
  const db = await openDB()
  return new Promise((resolve) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).delete(key)
    tx.oncomplete = () => resolve()
  })
}

// ── 核心操作 ──

// 用户选择 vault 目录（弹出文件选择器）
export const pickVaultDirectory = async () => {
  if (!window.showDirectoryPicker) {
    throw new Error('当前浏览器不支持目录选择（需 Chrome/Edge）')
  }
  const handle = await window.showDirectoryPicker({ mode: 'readwrite' })
  await idbSet('vaultHandle', handle)
  return {
    name: handle.name,
    connected: true,
  }
}

// 获取已存储的 vault handle（需用户授权）
export const getVaultHandle = async ({ requestPermission = true } = {}) => {
  const handle = await idbGet('vaultHandle')
  if (!handle) return null

  if (requestPermission) {
    const perm = await handle.requestPermission({ mode: 'readwrite' })
    if (perm !== 'granted') return null
  }
  return handle
}

// 检查是否已连接 vault（不弹授权）
export const checkVaultConnection = async () => {
  const handle = await idbGet('vaultHandle')
  if (!handle) return { connected: false }
  const perm = await handle.queryPermission({ mode: 'readwrite' })
  return {
    connected: perm === 'granted',
    needsPermission: perm === 'prompt',
    name: handle.name,
  }
}

// 断开 vault
export const disconnectVault = async () => {
  await idbDelete('vaultHandle')
}

// ── 文件读写 ──

// 递归获取子目录 handle（自动创建）
const getSubDirectory = async (dirHandle, path) => {
  const parts = path.split('/').filter(Boolean)
  let current = dirHandle
  for (const part of parts) {
    current = await current.getDirectoryHandle(part, { create: true })
  }
  return current
}

// 写 .md 文件到 vault 指定路径
export const writeToVault = async (filePath, content) => {
  const vault = await getVaultHandle()
  if (!vault) throw new Error('Vault 未连接或未授权')

  const lastSlash = filePath.lastIndexOf('/')
  const fileName = lastSlash >= 0 ? filePath.slice(lastSlash + 1) : filePath
  const dirPath = lastSlash >= 0 ? filePath.slice(0, lastSlash) : ''

  const dir = dirPath ? await getSubDirectory(vault, dirPath) : vault
  const fileHandle = await dir.getFileHandle(fileName, { create: true })
  const writable = await fileHandle.createWritable()
  await writable.write(content)
  await writable.close()
  return { path: filePath, bytes: new Blob([content]).size }
}

// 从 vault 读取文件
export const readFromVault = async (filePath) => {
  const vault = await getVaultHandle()
  if (!vault) throw new Error('Vault 未连接或未授权')

  const lastSlash = filePath.lastIndexOf('/')
  const fileName = lastSlash >= 0 ? filePath.slice(lastSlash + 1) : filePath
  const dirPath = lastSlash >= 0 ? filePath.slice(0, lastSlash) : ''

  const dir = dirPath ? await getSubDirectory(vault, dirPath) : vault
  const fileHandle = await dir.getFileHandle(fileName)
  const file = await fileHandle.getFile()
  return {
    content: await file.text(),
    lastModified: file.lastModified,
    size: file.size,
  }
}

// 列出 vault 内指定目录的 .md 文件
export const listVaultNotes = async (subPath = '') => {
  const vault = await getVaultHandle()
  if (!vault) throw new Error('Vault 未连接或未授权')

  const dir = subPath ? await getSubDirectory(vault, subPath) : vault
  const files = []
  for await (const [name, handle] of dir.entries()) {
    if (handle.kind === 'file' && name.endsWith('.md')) {
      const file = await handle.getFile()
      files.push({
        name,
        path: subPath ? `${subPath}/${name}` : name,
        size: file.size,
        lastModified: file.lastModified,
      })
    }
  }
  files.sort((a, b) => b.lastModified - a.lastModified)
  return files
}

// 删除 vault 文件
export const deleteFromVault = async (filePath) => {
  const vault = await getVaultHandle()
  if (!vault) throw new Error('Vault 未连接或未授权')

  const lastSlash = filePath.lastIndexOf('/')
  const fileName = lastSlash >= 0 ? filePath.slice(lastSlash + 1) : filePath
  const dirPath = lastSlash >= 0 ? filePath.slice(0, lastSlash) : ''

  const dir = dirPath ? await getSubDirectory(vault, dirPath) : vault
  await dir.removeEntry(fileName)
}

// ── Curator 工作区约定 ──
// vault/Curator/<主题>/<笔记>.md

export const curatorNotePath = (topicTitle, noteTitle) => {
  const safeTopic = topicTitle.replace(/[\\/:*?"<>|]/g, '_').substring(0, 40)
  const safeNote = noteTitle.replace(/[\\/:*?"<>|]/g, '_').substring(0, 50)
  return `Curator/${safeTopic}/${safeNote}.md`
}

export const curatorExcerptPath = (pdfName, page) => {
  const safeName = pdfName.replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]/g, '_').substring(0, 30)
  return `Curator/摘录/${safeName}_P${page}.md`
}

// 笔记 frontmatter（Obsidian 兼容）
export const buildNoteFrontmatter = (meta = {}) => {
  const lines = ['---']
  if (meta.source) lines.push(`source: "${meta.source}"`)
  if (meta.pdfPage) lines.push(`pdf_page: ${meta.pdfPage}`)
  if (meta.topic) lines.push(`topic: "${meta.topic}"`)
  if (meta.reviewLinked) lines.push(`review_linked: true`)
  lines.push(`created: ${new Date().toISOString()}`)
  lines.push('---')
  return lines.join('\n')
}
