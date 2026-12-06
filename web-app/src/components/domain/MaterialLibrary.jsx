import { useEffect, useState } from 'react'
import { ExternalLink, FileText, FolderOpen, Highlighter } from 'lucide-react'
import { fileManagement } from '../../lib/database'
import { getTempFileURL } from '../../lib/file-service'

export default function MaterialLibrary() {
  const [files, setFiles] = useState([])
  const [annotations, setAnnotations] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [fileList, annotationGroups] = await Promise.all([
          fileManagement.getFiles(),
          Promise.all((await fileManagement.getFiles()).map(async (file) => [file, await fileManagement.getFileAnnotations(file._id).catch(() => [])])),
        ])
        if (!active) return
        setFiles(fileList)
        setAnnotations(annotationGroups.flatMap(([file, items]) => items.map((item) => ({ ...item, fileName: file.file_name }))))
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => { active = false }
  }, [])

  async function openFile(file) {
    const url = await getTempFileURL(file.storage_url)
    if (url) window.open(url, '_blank', 'noopener,noreferrer')
  }

  if (loading) return <div className="p-6 text-sm text-on-surface-variant">正在整理本地资料…</div>

  return (
    <div className="flex-1 min-h-0 min-w-0 overflow-y-auto p-5">
      <div className="flex items-center gap-2"><FolderOpen className="h-4 w-4 text-primary" /><h2 className="text-sm font-bold">我的学习资料</h2></div>
      <p className="mt-1 text-xs text-on-surface-variant">全部保存在本机，不会上传到云端。</p>
      <section className="mt-5">
        <h3 className="text-xs font-semibold text-on-surface-variant">文件 · {files.length}</h3>
        <div className="mt-2 space-y-2">{files.map((file) => <div key={file._id} className="flex items-center gap-3 rounded-xl border border-outline-variant/50 p-3"><FileText className="h-4 w-4 shrink-0 text-primary" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{file.file_name}</p><p className="text-[11px] text-on-surface-variant">{file.page_count || 0} 页 · {new Date(file.created_at).toLocaleDateString('zh-CN')}</p></div><button type="button" onClick={() => openFile(file)} className="rounded-lg p-2 text-on-surface-variant hover:bg-surface-container-low hover:text-primary" aria-label={`打开 ${file.file_name}`}><ExternalLink className="h-4 w-4" /></button></div>)}{files.length === 0 && <p className="rounded-xl border border-dashed border-outline-variant/60 p-5 text-center text-xs text-on-surface-variant">还没有上传 PDF。左侧上传后会在这里出现。</p>}</div>
      </section>
      <section className="mt-6">
        <h3 className="text-xs font-semibold text-on-surface-variant">划线与批注 · {annotations.length}</h3>
        <div className="mt-2 space-y-2">{annotations.map((item) => <div key={item._id} className="rounded-xl border border-outline-variant/50 p-3"><div className="flex items-center gap-1.5 text-[11px] text-primary"><Highlighter className="h-3.5 w-3.5" />{item.file_name} · P{item.page_number}</div><p className="mt-2 text-sm leading-6">{item.text}</p>{item.comment && <p className="mt-1 text-xs text-on-surface-variant">批注：{item.comment}</p>}</div>)}{annotations.length === 0 && <p className="rounded-xl border border-dashed border-outline-variant/60 p-5 text-center text-xs text-on-surface-variant">PDF 划线后会显示在这里，并进入引用材料。</p>}</div>
      </section>
    </div>
  )
}
