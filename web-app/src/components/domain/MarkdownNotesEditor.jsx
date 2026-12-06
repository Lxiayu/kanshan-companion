// Adapted from Curator: frontend/src/components/domain/MarkdownNotesEditor.jsx
import { useState, useCallback, useRef, useEffect } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import * as localStore from '../../lib/local-store'
import {
  FileText, Plus, Trash2, Eye, Edit3, Link2, Clock, Columns,
  ChevronLeft, Search, BookMarked,
} from 'lucide-react'

// L1-1 本地优先笔记编辑器：双栏实时预览（默认）+ IndexedDB 秒开/断网可用
// 数据仍是纯 Markdown 文本（Obsidian 兼容）

const DEFAULT_NOTE = (title = '未命名笔记') => ({
  id: `note-${Date.now()}`,
  title,
  content: `# ${title}\n\n开始记录你的学习心得…\n\n`,
  tags: [],
  fsrsLinked: false,
  source: null,
  updatedAt: new Date().toISOString(),
})

function MarkdownNotesEditor({ topicTitle = '学习笔记', initialNotes = [], externalTitle, onTitleChange, externalSnippet = null }) {
  const [notes, setNotes] = useState(() =>
    initialNotes.length > 0 ? initialNotes : [DEFAULT_NOTE(`${topicTitle} · 随堂笔记`)],
  )
  const [activeNoteId, setActiveNoteId] = useState(() => notes[0]?.id)
  const [mode, setMode] = useState(() => window.innerWidth < 640 ? 'edit' : 'split') // 'edit' | 'preview' | 'split'
  const [searchQuery, setSearchQuery] = useState('')
  const lastSnippetIdRef = useRef(null)
  const notesRef = useRef(notes)

  useEffect(() => { notesRef.current = notes }, [notes])

  useEffect(() => {
    if (!externalSnippet?.id || !externalSnippet?.text || lastSnippetIdRef.current === externalSnippet.id) return
    lastSnippetIdRef.current = externalSnippet.id
    const sourceLabel = externalSnippet.source?.fileName ? `\n> 来源：${externalSnippet.source.fileName}${externalSnippet.source.page ? ` · P${externalSnippet.source.page}` : ''}\n` : ''
    setNotes((current) => current.map((note) => note.id === activeNoteId ? { ...note, content: `${note.content}\n\n> ${externalSnippet.text}\n${sourceLabel}`, source: externalSnippet.source || note.source, updatedAt: new Date().toISOString() } : note))
  }, [externalSnippet, activeNoteId])

  // L1-1 本地优先：挂载时从 IndexedDB 恢复笔记（秒开，不等云端）
  useEffect(() => {
    const loadLocal = async () => {
      try {
        const localNotes = await localStore.getAllNotes()
        if (localNotes && localNotes.length > 0) {
          const restored = localNotes.map(n => ({
            id: n.id,
            title: n.title || '未命名笔记',
            content: n.content || '',
            tags: n.tags || [],
            fsrsLinked: n.fsrsLinked || false,
            source: n.source || null,
            updatedAt: n.updatedAt || new Date().toISOString(),
          }))
          // 按 updatedAt 倒序（最近编辑的在前）
          restored.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
          setNotes(restored)
          if (restored[0]) setActiveNoteId(restored[0].id)
        }
      } catch { /* IndexedDB 不可用，走默认 */ }
    }
    loadLocal()
  }, [])

  // L1-1 本地保存：笔记变化时防抖写 IndexedDB（断网不丢）
  const localSaveTimer = useRef(null)
  const persistNotes = useCallback(async () => {
    await localStore.putNotes(notesRef.current.map(n => ({
      id: n.id,
      title: n.title,
      content: n.content,
      tags: n.tags,
      fsrsLinked: n.fsrsLinked,
      source: n.source,
      updatedAt: n.updatedAt,
    })))
  }, [])
  useEffect(() => {
    if (localSaveTimer.current) clearTimeout(localSaveTimer.current)
    localSaveTimer.current = setTimeout(() => { persistNotes().catch(() => {}) }, 800)
    return () => { if (localSaveTimer.current) clearTimeout(localSaveTimer.current) }
  }, [notes, persistNotes])
  useEffect(() => {
    const flush = () => { persistNotes().catch(() => {}) }
    window.addEventListener('beforeunload', flush)
    document.addEventListener('visibilitychange', flush)
    return () => {
      window.removeEventListener('beforeunload', flush)
      document.removeEventListener('visibilitychange', flush)
      flush()
    }
  }, [persistNotes])

  // L2-3：vault 已连接时，笔记同步写 .md 到 Obsidian
  const [vaultActive, setVaultActive] = useState(false)
  const vaultSaveTimer = useRef(null)
  useEffect(() => {
    import('../../lib/vault-store').then(async ({ checkVaultConnection }) => {
      const conn = await checkVaultConnection()
      setVaultActive(conn.connected)
    }).catch(() => setVaultActive(false))
  }, [])

  useEffect(() => {
    if (!vaultActive || notes.length === 0) return
    if (vaultSaveTimer.current) clearTimeout(vaultSaveTimer.current)
    vaultSaveTimer.current = setTimeout(async () => {
      try {
        const { writeToVault, curatorNotePath, buildNoteFrontmatter } = await import('../../lib/vault-store')
        // 只写当前活跃笔记（避免每次全量写所有笔记到磁盘）
        const note = notes.find(n => n.id === activeNoteId)
        if (!note?.content?.trim()) return
        const frontmatter = buildNoteFrontmatter({ topic: topicTitle })
        await writeToVault(curatorNotePath(topicTitle, note.title), `${frontmatter}\n\n${note.content}`)
      } catch (err) {
        // vault 写入失败不阻断编辑（可能权限过期/断开）
        console.warn('[vault] 写入失败:', err.message)
        setVaultActive(false)
      }
    }, 2000)
    return () => { if (vaultSaveTimer.current) clearTimeout(vaultSaveTimer.current) }
  }, [notes, vaultActive, activeNoteId, topicTitle])

  const [sidebarOpen, setSidebarOpen] = useState(() => {
    if (window.innerWidth < 640) return false
    try { return localStorage.getItem('notes-sidebar-open') !== 'false' } catch { return true }
  })
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    try { return parseInt(localStorage.getItem('notes-sidebar-width') || '208', 10) } catch { return 208 }
  })
  const dragRef = useRef(null)
  const textareaRef = useRef(null)

  const handleDragStart = useCallback((e) => {
    e.preventDefault()
    const startX = e.clientX
    const startWidth = sidebarWidth
    let finalWidth = sidebarWidth
    const onMove = (me) => {
      const delta = me.clientX - startX
      finalWidth = Math.max(160, Math.min(360, startWidth + delta))
      setSidebarWidth(finalWidth)
    }
    const onUp = () => {
      try { localStorage.setItem('notes-sidebar-width', String(finalWidth)) } catch { /* noop */ }
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
    }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  }, [sidebarWidth])

  const toggleSidebar = useCallback(() => {
    setSidebarOpen(prev => {
      const next = !prev
      try { localStorage.setItem('notes-sidebar-open', String(next)) } catch { /* noop */ }
      return next
    })
  }, [])

  const activeNote = notes.find(n => n.id === activeNoteId) || notes[0]

  const updateNote = useCallback((id, patch) => {
    setNotes(prev => prev.map(n => (n.id === id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n)))
  }, [])

  // 同步笔记标题到外层 Tab 栏 + 外部标题同步到笔记（单一同步锁防循环）
  const titleSyncLock = useRef(null)
  useEffect(() => {
    if (!activeNote || !onTitleChange) return
    if (titleSyncLock.current !== activeNote.title) {
      titleSyncLock.current = activeNote.title
      onTitleChange(activeNote.title)
    }
  }, [activeNote?.title]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (externalTitle === undefined || !activeNote) return
    if (titleSyncLock.current !== externalTitle) {
      titleSyncLock.current = externalTitle
      updateNote(activeNote.id, { title: externalTitle })
    }
  }, [externalTitle]) // eslint-disable-line react-hooks/exhaustive-deps

  const addNote = useCallback(() => {
    const note = DEFAULT_NOTE('新笔记')
    setNotes(prev => [note, ...prev])
    setActiveNoteId(note.id)
    setMode('edit')
  }, [])

  const deleteNote = useCallback((id) => {
    localStore.deleteNote(id).catch(() => {})
    setNotes(prev => {
      const next = prev.filter(n => n.id !== id)
      if (next.length === 0) {
        const fresh = DEFAULT_NOTE('新笔记')
        setActiveNoteId(fresh.id)
        return [fresh]
      }
      if (activeNoteId === id) setActiveNoteId(next[0].id)
      return next
    })
  }, [activeNoteId])

  // 快捷键：Ctrl/Cmd+S 保存提示、Ctrl/Cmd+Shift+N 新笔记
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault()
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === 'N') {
        e.preventDefault()
        addNote()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [addNote])

  const insertAtCursor = (text) => {
    const ta = textareaRef.current
    if (!ta || !activeNote) return
    const start = ta.selectionStart
    const end = ta.selectionEnd
    const content = activeNote.content || ''
    const newContent = content.slice(0, start) + text + content.slice(end)
    updateNote(activeNote.id, { content: newContent })
    requestAnimationFrame(() => {
      ta.focus()
      ta.setSelectionRange(start + text.length, start + text.length)
    })
  }

  const filteredNotes = searchQuery
    ? notes.filter(n =>
        n.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (n.content || '').toLowerCase().includes(searchQuery.toLowerCase()))
    : notes

  return (
    <div className="relative flex h-full min-h-0 min-w-0 flex-1 rounded-2xl border border-outline-variant/40 bg-surface overflow-hidden">
      {sidebarOpen && <button type="button" aria-label="关闭笔记列表" onClick={() => setSidebarOpen(false)} className="absolute inset-0 z-10 bg-black/20 sm:hidden" />}
      {/* 侧边栏：笔记列表 */}
      <div
        className="relative border-r border-outline-variant/30 bg-surface-container-low flex flex-col min-h-0 transition-all duration-200 max-sm:absolute max-sm:inset-y-0 max-sm:left-0 max-sm:z-20 max-sm:shadow-xl"
        style={{ width: sidebarOpen ? sidebarWidth : 0, overflow: sidebarOpen ? 'visible' : 'hidden' }}
      >
        {sidebarOpen && (
          <div
            ref={dragRef}
            onMouseDown={handleDragStart}
            className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary/30 active:bg-primary/50 transition-colors z-10"
            style={{ right: -2 }}
          />
        )}
        <div className="p-2.5 border-b border-outline-variant/30 space-y-2">
          <div className="flex items-center gap-1.5">
            <button onClick={toggleSidebar} className="p-1 rounded hover:bg-surface-container-high text-on-surface-variant">
              <ChevronLeft size={14} />
            </button>
            <span className="text-xs font-semibold text-on-surface-variant flex-1">笔记</span>
            <button onClick={addNote} className="p-1 rounded hover:bg-primary/10 text-primary" title="新笔记 (Ctrl+Shift+N)">
              <Plus size={14} />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
          {filteredNotes.map(note => (
            <button
              key={note.id}
              onClick={() => setActiveNoteId(note.id)}
              className={`w-full text-left p-2 rounded-lg text-xs transition-colors ${
                note.id === activeNoteId
                  ? 'bg-primary/10 text-primary font-medium'
                  : 'hover:bg-surface-container-high text-on-surface'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <FileText size={12} className="shrink-0 opacity-60" />
                <span className="truncate">{note.title}</span>
              </div>
              <div className="flex items-center gap-2 mt-1 text-[10px] opacity-50">
                <Clock size={9} />
                {new Date(note.updatedAt).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })}
                {note.fsrsLinked && <BookMarked size={9} title="FSRS 调度中" />}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 主编辑区 */}
      <div className="flex min-w-0 flex-1 flex-col min-h-0">
        {/* 工具栏 */}
        <div className="flex items-center gap-2 px-3 py-2 border-b border-outline-variant/30 bg-surface-container-low">
          <button
            onClick={toggleSidebar}
            className="p-1 rounded hover:bg-surface-container-high text-on-surface-variant"
            title={sidebarOpen ? '收起侧边栏' : '展开侧边栏'}
          >
            <FileText size={14} />
          </button>
          <div className="relative w-32">
            <Search size={11} className="absolute left-2 top-1/2 -translate-y-1/2 text-on-surface-variant/50" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="搜索笔记…"
              className="w-full bg-surface-container rounded-lg pl-6 pr-2 py-1 text-xs text-on-surface placeholder:text-on-surface-variant/40 outline-none border border-outline-variant/30 focus:border-primary/50"
            />
          </div>
          <div className="flex-1 text-sm text-on-surface-variant truncate">
            {activeNote?.title || ''}
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => insertAtCursor('\n> 📌 **来源引用**：')}
              className="p-1.5 rounded hover:bg-surface-container-high text-on-surface-variant"
              title="插入来源引用"
            >
              <Link2 size={13} />
            </button>
            <button
              onClick={() => insertAtCursor('\n```\n[卡片：知识点标题]\n要点一\n要点二\n```\n')}
              className="p-1.5 rounded hover:bg-surface-container-high text-on-surface-variant"
              title="插入知识卡片"
            >
              <BookMarked size={13} />
            </button>
            <button
              onClick={() => activeNote && updateNote(activeNote.id, { fsrsLinked: !activeNote.fsrsLinked })}
              className={`p-1.5 rounded ${activeNote?.fsrsLinked ? 'bg-primary/10 text-primary' : 'hover:bg-surface-container-high text-on-surface-variant'}`}
              title="标记为 FSRS 复习"
            >
              <BookMarked size={13} />
            </button>
            <div className="w-px h-4 bg-outline-variant/40" />
            <button
              onClick={() => setMode(mode === 'edit' ? 'preview' : mode === 'preview' ? 'split' : 'edit')}
              className="p-1.5 rounded hover:bg-surface-container-high text-on-surface-variant"
              title={mode === 'edit' ? '切换到预览' : mode === 'preview' ? '切换到双栏实时' : '切换到纯编辑'}
            >
              {mode === 'edit' ? <Eye size={13} /> : mode === 'preview' ? <Edit3 size={13} /> : <Columns size={13} />}
            </button>
            <button
              onClick={() => activeNote && deleteNote(activeNote.id)}
              className="p-1.5 rounded hover:bg-error/10 text-error"
              title="删除笔记"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        {/* 编辑区：split（默认实时双栏）| edit 纯编辑 | preview 纯预览 */}
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
          {mode === 'split' ? (
            <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
              <textarea
                ref={textareaRef}
                value={activeNote?.content || ''}
                onChange={e => activeNote && updateNote(activeNote.id, { content: e.target.value })}
                placeholder="用 Markdown 记录你的学习心得…（下方实时预览）"
                className="h-1/2 w-full min-h-0 p-3 bg-transparent text-xs leading-relaxed text-on-surface outline-none resize-none font-mono border-b border-outline-variant/20 sm:h-auto sm:w-1/2 sm:border-b-0 sm:border-r"
                spellCheck={false}
              />
              <div className="h-1/2 w-full min-h-0 overflow-y-auto p-3 sm:h-auto sm:w-1/2">
                <div className="markdown-preview max-w-none text-on-surface">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeNote?.content || ''}</ReactMarkdown>
                </div>
              </div>
            </div>
          ) : mode === 'edit' ? (
            <textarea
              ref={textareaRef}
              value={activeNote?.content || ''}
              onChange={e => activeNote && updateNote(activeNote.id, { content: e.target.value })}
              placeholder="用 Markdown 记录你的学习心得…"
              className="w-full h-full min-h-[200px] p-4 bg-transparent text-sm leading-relaxed text-on-surface outline-none resize-none font-mono"
              spellCheck={false}
            />
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto">
              <div className="p-4 min-h-full cursor-text" onClick={() => setMode('edit')} title="点击返回编辑">
                {activeNote?.content?.trim() ? (
                  <div className="markdown-preview max-w-none text-on-surface">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeNote.content}</ReactMarkdown>
                  </div>
                ) : (
                  <div className="text-on-surface-variant/50 text-sm p-4">空笔记 · 点击切回编辑</div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 状态栏 */}
        <div className="flex items-center gap-3 px-3 py-1.5 border-t border-outline-variant/30 bg-surface-container-low text-[10px] text-on-surface-variant">
          <span>{mode === 'edit' ? '编辑' : '预览'}</span>
          <span>·</span>
          <span>{(activeNote?.content || '').length} 字</span>
          <span>·</span>
          <span>{(activeNote?.content || '').split('\n').length} 行</span>
          {activeNote?.fsrsLinked && (
            <>
              <span>·</span>
              <span className="text-primary font-medium">FSRS 调度中</span>
            </>
          )}
          {vaultActive && (
            <>
              <span>·</span>
              <span className="text-emerald-600 font-medium">Obsidian 同步</span>
            </>
          )}
          {activeNote?.source && (
            <>
              <span>·</span>
              <span className="truncate max-w-[200px]">来源：{activeNote.source}</span>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default MarkdownNotesEditor
