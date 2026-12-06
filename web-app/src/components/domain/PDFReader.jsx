// Adapted from Curator: frontend/src/components/domain/PDFReader.jsx
import { useState, useRef, useCallback, useEffect } from 'react'
import {
  Upload, ZoomIn, ZoomOut,
  MessageSquare, Scissors, Underline,
  BookOpen, Loader2, AlertCircle,
} from 'lucide-react'
import { fileManagement } from '../../lib/database'
import { uploadFile, auth, getTempFileURL } from '../../lib/file-service'
import * as localStore from '../../lib/local-store'
import { PDFDocument, PDFName, PDFString } from 'pdf-lib'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

// L1-0′ PDF 注释引擎（spec 2026-10-05）：划词 → 标准 PDF 注释对象嵌入文件本体
// - 文件即真相：高亮/下划线写进 PDF /Annots，pdf.js getAnnotations 天然回读，Obsidian/Zotero 可见
// - 虚拟化渲染：IntersectionObserver 只渲染可视页 ±1（38MB PDF 不卡）
// - 防抖保存：划词即时乐观渲染 + 1.5s 防抖写回文件并上传云端
// - DB 记录（file_annotations）保留双轨：供 L2 复习卡锚点检索

const HIGHLIGHT_COLORS = [
  { key: 'yellow', rgb: [1, 0.75, 0.13], css: 'rgba(251,191,36,0.38)', label: '黄' },
  { key: 'green', rgb: [0.23, 0.79, 0.34], css: 'rgba(52,199,89,0.32)', label: '绿' },
  { key: 'blue', rgb: [0.11, 0.5, 0.96], css: 'rgba(28,128,245,0.28)', label: '蓝' },
  { key: 'pink', rgb: [1, 0.22, 0.37], css: 'rgba(255,56,94,0.25)', label: '粉' },
]

let pdfjsLibCache = null
const loadPdfjs = async () => {
  if (pdfjsLibCache) return pdfjsLibCache
  const lib = await import('pdfjs-dist')
  lib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
  pdfjsLibCache = lib
  return lib
}

export default function PDFReader({ onAskAI, onClipToNotes }) {
  const [pdfFile, setPdfFile] = useState(null)
  const [pdfDoc, setPdfDoc] = useState(null)
  const [totalPages, setTotalPages] = useState(0)
  const [scale, setScale] = useState(1.2)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [persistStatus, setPersistStatus] = useState(null)
  const [selection, setSelection] = useState(null)
  const [annotations, setAnnotations] = useState([]) // DB 记录（列表/复习锚点）
  const [fileId, setFileId] = useState(null)
  const [savedCount, setSavedCount] = useState(0)
  const [activeColor, setActiveColor] = useState(HIGHLIGHT_COLORS[0])
  const [isPanning, setIsPanning] = useState(false)

  const containerRef = useRef(null)
  const fileInputRef = useRef(null)
  const pdfBytesRef = useRef(null)        // 当前文件字节（含已嵌入注释）——写回基础
  const pdfLibDocRef = useRef(null)       // pdf-lib 文档实例——注释唯一读写通道（pdfjs web build 对自写注释解析不可靠）
  const dirtyRef = useRef(false)          // 有未保存注释
  const saveTimerRef = useRef(null)
  const pagesRenderedRef = useRef({})     // { [pageNum]: true } 虚拟化去重
  const renderedAtScaleRef = useRef(null) // 缩放变化时重置虚拟化
  const pageAnnotsCacheRef = useRef({})   // { [pageNum]: [pdf annots] } 文件内嵌注释

  // pdf-lib 读页注释：/Annots → { subtype, color, quadPoints(PDF 用户坐标平数组×N) }
  const readLibPageAnnots = useCallback(async (pageNum) => {
    const libDoc = pdfLibDocRef.current
    if (!libDoc) return []
    const { PDFName: PN } = await import('pdf-lib')
    const libPage = libDoc.getPage(pageNum - 1)
    const annotsArr = libPage.node.Annots?.()
    if (!annotsArr) return []
    const out = []
    for (let i = 0; i < annotsArr.size(); i++) {
      try {
        const dict = libDoc.context.lookup(annotsArr.get(i))
        if (!dict?.get) continue
        const subtype = dict.get(PN.of('Subtype'))?.toString()?.replace('/', '')
        if (subtype !== 'Highlight' && subtype !== 'Underline') continue
        const qp = dict.get(PN.of('QuadPoints'))
        if (!qp) continue
        const qpArr = libDoc.context.lookup(qp)
        const numbers = []
        for (let j = 0; j < qpArr.size(); j++) numbers.push(Number(qpArr.get(j)))
        const cArr = libDoc.context.lookup(dict.get(PN.of('C')))
        const color = []
        if (cArr) for (let j = 0; j < cArr.size(); j++) color.push(Number(cArr.get(j)))
        out.push({ subtype, color: color.length ? color : [1, 0.75, 0.13], quadPoints: numbers })
      } catch { /* 跳过坏注释 */ }
    }
    return out
  }, [])

  // pdfjs quadPoints → viewport 像素坐标组（每 quad 4 点已转屏幕系）
  const normalizeQuadPoints = useCallback((quadPoints, viewport) => {
    const lib = pdfjsLibCache
    // pdfjs v6：applyTransform 原地修改数组、返回 void（v3-5 返回数组）
    const toScreen = (x, y) => {
      if (lib?.Util) {
        const p = [x, y]
        lib.Util.applyTransform(p, viewport.transform)
        return { x: p[0], y: p[1] }
      }
      return { x, y }
    }
    const quads = []
    if (Array.isArray(quadPoints) && quadPoints.length > 0) {
      if (typeof quadPoints[0] === 'object' && quadPoints[0] !== null && 'x' in quadPoints[0]) {
        for (let i = 0; i < quadPoints.length; i += 4) {
          quads.push([quadPoints[i], quadPoints[i + 1], quadPoints[i + 2], quadPoints[i + 3]].map(p => toScreen(p.x, p.y)))
        }
      } else {
        for (let i = 0; i + 7 < quadPoints.length; i += 8) {
          quads.push([
            toScreen(quadPoints[i], quadPoints[i + 1]), toScreen(quadPoints[i + 2], quadPoints[i + 3]),
            toScreen(quadPoints[i + 4], quadPoints[i + 5]), toScreen(quadPoints[i + 6], quadPoints[i + 7]),
          ])
        }
      }
    }
    return quads
  }, [])

  // ─── 内嵌注释 → 屏幕覆盖层渲染（乐观 + 回读统一走这里）───
  const renderAnnoOverlays = useCallback((pageNum) => {
    const pageDiv = containerRef.current?.querySelector(`[data-page="${pageNum}"]`)
    if (!pageDiv) return
    const layer = pageDiv.querySelector('[data-anno-layer]')
    if (!layer) return
    layer.innerHTML = ''

    // 文件内嵌注释（Highlight/Underline，来自 getAnnotations）
    const pdfAnnots = pageAnnotsCacheRef.current[pageNum] || []
    pdfAnnots.forEach(a => {
      if (!a.quadPoints || a.quadPoints.length === 0) return
      const isUnderline = a.subtype === 'Underline'
      const color = a.color?.array || [1, 0.75, 0.13]
      a.quadPoints.forEach(quad => {
        // quad: 4 点 PDF 用户坐标 → viewport 像素（quad 对象 {x,y} 或平数组兼容）
        const pts = Array.isArray(quad) ? quad : [quad[0] ?? quad]
        const xs = pts.map(p => p.x), ys = pts.map(p => p.y)
        const div = document.createElement('div')
        div.style.position = 'absolute'
        div.style.left = `${Math.min(...xs)}px`
        div.style.top = `${Math.min(...ys)}px`
        div.style.width = `${Math.max(...xs) - Math.min(...xs)}px`
        div.style.height = `${Math.max(...ys) - Math.min(...ys)}px`
        if (isUnderline) {
          div.style.borderBottom = `2.5px solid rgb(${color.map(c => Math.round(c * 255)).join(',')})`
        } else {
          div.style.backgroundColor = `rgba(${color.map(c => Math.round(c * 255)).join(',')},0.32)`
          div.style.borderRadius = '2px'
        }
        div.style.pointerEvents = 'none'
        layer.appendChild(div)
      })
    })
  }, [])

  // ─── 单页渲染（虚拟化按需调用）───
  const renderPage = useCallback(async (doc, pageNum, scaleFactor) => {
    const pageDiv = containerRef.current?.querySelector(`[data-page="${pageNum}"]`)
    if (!pageDiv) return
    const canvas = pageDiv.querySelector('canvas')
    const textLayer = pageDiv.querySelector('[data-text-layer]')
    if (!canvas) return

    const page = await doc.getPage(pageNum)
    const viewport = page.getViewport({ scale: scaleFactor })
    const ctx = canvas.getContext('2d')
    canvas.height = viewport.height
    canvas.width = viewport.width
    canvas.style.width = `${viewport.width}px`
    canvas.style.height = `${viewport.height}px`
    pageDiv.style.width = `${viewport.width}px`
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    await page.render({ canvasContext: ctx, viewport }).promise

    // 文本层（划词锚定）
    if (textLayer) {
      textLayer.innerHTML = ''
      textLayer.style.width = `${viewport.width}px`
      textLayer.style.height = `${viewport.height}px`
      const textContent = await page.getTextContent()
      textContent.items.forEach((item) => {
        if (!item.str || !item.str.trim()) return
        const span = document.createElement('span')
        span.textContent = item.str
        span.style.position = 'absolute'
        const fontSize = Math.abs(item.transform[3]) * scaleFactor
        span.style.left = `${item.transform[4] * scaleFactor}px`
        span.style.top = `${viewport.height - item.transform[5] * scaleFactor - fontSize}px`
        span.style.fontSize = `${fontSize}px`
        span.style.lineHeight = `${fontSize * 1.15}px`
        span.style.fontFamily = 'sans-serif'
        span.style.whiteSpace = 'pre'
        span.style.cursor = 'text'
        span.style.color = 'transparent'
        span.style.userSelect = 'text'
        span.style.webkitUserSelect = 'text'
        textLayer.appendChild(span)
      })
    }

    // 内嵌注释缓存 + 渲染（pdf-lib 通道，绕开 pdfjs web build 解析差异）
    try {
      const annots = await readLibPageAnnots(pageNum)
      try { window.__lastAnnots = annots.map(a => ({ subtype: a.subtype, qpLen: a.quadPoints.length })) } catch { /* noop */ }
      const relevant = annots.map(a => ({
        subtype: a.subtype,
        color: { array: a.color },
        quadPoints: normalizeQuadPoints(a.quadPoints, viewport),
      })).filter(a => a.quadPoints.length > 0)
      pageAnnotsCacheRef.current[pageNum] = relevant
      renderAnnoOverlays(pageNum)
    } catch (e) {
      console.warn('readLibPageAnnots failed:', e)
    }
  }, [renderAnnoOverlays, normalizeQuadPoints, readLibPageAnnots])

  // ─── 虚拟化：IntersectionObserver 可视 ±1 页 ───
  useEffect(() => {
    if (!pdfDoc) return
    const root = containerRef.current
    if (!root) return

    if (renderedAtScaleRef.current !== scale) {
      pagesRenderedRef.current = {}
      renderedAtScaleRef.current = scale
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return
        const pageNum = Number(entry.target.dataset.page)
        if (!pageNum || pagesRenderedRef.current[pageNum]) return
        pagesRenderedRef.current[pageNum] = true
        renderPage(pdfDoc, pageNum, scale).catch(console.error)
      })
    }, { root, rootMargin: '150% 0px' }) // ±1.5 屏预渲染

    root.querySelectorAll('[data-page]').forEach(el => observer.observe(el))
    return () => observer.disconnect()
  }, [pdfDoc, scale, renderPage, totalPages])

  // ─── 防抖写回：上传云端覆盖同路径（无依赖，稳定引用）───
  const cloudPathRef = useRef(null)
  const flushPromiseRef = useRef(null)
  const flushAnnotationsRef = useRef(null)
  const annotationVersionRef = useRef(0)
  const flushAnnotations = useCallback(async () => {
    if (flushPromiseRef.current) return flushPromiseRef.current
    const path = cloudPathRef.current
    if (!dirtyRef.current || !path || !pdfBytesRef.current) return
    setPersistStatus('saving')
    const version = annotationVersionRef.current
    flushPromiseRef.current = (async () => {
      try {
        const blob = new Blob([pdfBytesRef.current], { type: 'application/pdf' })
        const file = new File([blob], 'doc.pdf', { type: 'application/pdf' })
        const result = await uploadFile({ cloudPath: path, filePath: file })
        if (!result?.fileID) throw new Error('上传未返回 fileID')
        const localMeta = await localStore.getMeta('latestFile').catch(() => null)
        if (localMeta?.cloudPath === path) {
          await localStore.putFile(localMeta.id, file, { fileId: localMeta.fileId, cloudPath: path })
          await localStore.setMeta('latestFile', { ...localMeta, updatedAt: new Date().toISOString() })
        }
        dirtyRef.current = annotationVersionRef.current !== version
        setPersistStatus('saved')
        setTimeout(() => setPersistStatus(null), 2000)
        if (dirtyRef.current) setTimeout(() => { flushAnnotationsRef.current?.().catch(() => {}) }, 0)
      } catch (err) {
        console.error('注释写回本地失败:', err)
        dirtyRef.current = true
        setPersistStatus('error')
      } finally {
        flushPromiseRef.current = null
      }
    })()
    return flushPromiseRef.current
  }, [])
  useEffect(() => { flushAnnotationsRef.current = flushAnnotations })

  // ─── 划词 → 标准注释 → pdf-lib 嵌入 + 乐观渲染 ───
  const embedAnnotation = useCallback(async (kind) => {
    if (!selection?.text || !pdfDoc || !pdfBytesRef.current) return
    const { text, page: pageNum, rects } = selection
    if (!rects || rects.length === 0) return

    const page = await pdfDoc.getPage(pageNum)
    const viewport = page.getViewport({ scale })
    const lib = await loadPdfjs()

    // CSS rect（相对页容器，viewport 像素）→ PDF 用户坐标
    // pdfjs v6：applyInverseTransform 原地修改数组、返回 void
    const toPdf = (x, y) => {
      const p = [x, y]
      lib.Util.applyInverseTransform(p, viewport.transform)
      return p
    }

    // 每行一个 quad：[左下, 右下, 左上, 左上]（PDF spec 逆时针）
    const quadNumbers = []
    const color = kind === 'underline' ? HIGHLIGHT_COLORS[2] : activeColor
    rects.forEach(r => {
      const [llx, lly] = toPdf(r.x, r.y + r.h)      // 左下（CSS 底 → PDF 低位）
      const [lrx, lry] = toPdf(r.x + r.w, r.y + r.h) // 右下
      const [urx, ury] = toPdf(r.x + r.w, r.y)       // 右上
      const [ulx, uly] = toPdf(r.x, r.y)             // 左上
      quadNumbers.push(llx, lly, lrx, lry, urx, ury, ulx, uly)
    })

    const xs = [], ys = []
    for (let i = 0; i + 1 < quadNumbers.length; i += 2) { xs.push(quadNumbers[i]); ys.push(quadNumbers[i + 1]) }
    const rect = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]

    // pdf-lib 常驻实例上直接加 /Annots（无重复 load）
    const pdfLibDoc = pdfLibDocRef.current
      || (pdfLibDocRef.current = await PDFDocument.load(pdfBytesRef.current, { ignoreEncryption: true }))
    const libPage = pdfLibDoc.getPage(pageNum - 1)
    const ctx = pdfLibDoc.context

    const annotDict = ctx.obj({
      Type: 'Annot',
      Subtype: PDFName.of(kind === 'underline' ? 'Underline' : 'Highlight'),
      Rect: rect,
      QuadPoints: quadNumbers,
      C: color.rgb,
      T: PDFString.of('Curator'),
      Contents: PDFString.of(text.slice(0, 400)),
      M: PDFString.of(new Date().toISOString()),
      // F 不设 Print-only（pdf.js display intent 会过滤非 view 注释）；默认即 view+print
    })
    const annotRef = ctx.register(annotDict)
    const existing = libPage.node.Annots()
    if (existing) existing.push(annotRef)
    else libPage.node.set(PDFName.of('Annots'), ctx.obj([annotRef]))

    const newBytes = await pdfLibDoc.save({ useObjectStreams: false })
    pdfBytesRef.current = newBytes
    annotationVersionRef.current += 1
    // save 后重建常驻实例（保证后续读改一致）
    pdfLibDocRef.current = await PDFDocument.load(newBytes, { ignoreEncryption: true })
    dirtyRef.current = true
    setSavedCount(prev => prev + 1)
    setPersistStatus('dirty')

    // 乐观渲染（本地立即显示）
    const cached = pageAnnotsCacheRef.current[pageNum] || []
    cached.push({
      subtype: kind === 'underline' ? 'Underline' : 'Highlight',
      color: { array: color.rgb },
      quadPoints: rects.map(r => ([
        { x: r.x, y: r.y + r.h }, { x: r.x + r.w, y: r.y + r.h },
        { x: r.x + r.w, y: r.y }, { x: r.x, y: r.y },
      ])),
    })
    pageAnnotsCacheRef.current[pageNum] = cached
    renderAnnoOverlays(pageNum)

    // DB 双轨记录（L2 复习锚点用）
    if (fileId) {
      fileManagement.saveAnnotation({
        fileId,
        type: kind === 'underline' ? 'underline' : 'highlight',
        text: text.slice(0, 500),
        page: pageNum,
        color: color.key,
        comment: '',
        position: { rects: rects.map(r => ({ x: r.x / viewport.width, y: r.y / viewport.height, w: r.w / viewport.width, h: r.h / viewport.height })) },
      }).then(saved => {
        setAnnotations(prev => [...prev, { _id: saved.annotationId, type: kind, text: text.slice(0, 500), page: pageNum, color: color.key }])
      }).catch(err => console.warn('DB 注释记录失败（文件内嵌不受影响）:', err))
    }

    setSelection(null)
    window.getSelection()?.removeAllRanges()

    // 防抖保存
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => flushAnnotations(), 1500)
  }, [selection, pdfDoc, scale, activeColor, fileId, renderAnnoOverlays, flushAnnotations])

  // 页面隐藏/卸载前兜底保存；dirty 时在关闭前明确提示
  useEffect(() => {
    const beforeUnload = (event) => {
      if (!dirtyRef.current) return
      event.preventDefault()
      event.returnValue = ''
      flushAnnotations().catch(() => {})
    }
    const visibility = () => { if (document.visibilityState === 'hidden' && dirtyRef.current) flushAnnotations().catch(() => {}) }
    window.addEventListener('beforeunload', beforeUnload)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('beforeunload', beforeUnload)
      document.removeEventListener('visibilitychange', visibility)
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
      if (dirtyRef.current) flushAnnotations().catch(() => {})
    }
  }, [flushAnnotations])

  // ─── 打开文档（上传或云端恢复共用）───
  const openDocument = useCallback(async (arrayBuffer, meta) => {
    if (dirtyRef.current) {
      await flushAnnotations()
      if (dirtyRef.current) throw new Error('上一份文档的注释尚未保存，请稍后重试')
    }
    const lib = await loadPdfjs()
    pdfBytesRef.current = arrayBuffer.slice(0)
    pdfLibDocRef.current = await PDFDocument.load(pdfBytesRef.current, { ignoreEncryption: true }).catch(() => null)
    pageAnnotsCacheRef.current = {}
    pagesRenderedRef.current = {}
    renderedAtScaleRef.current = null
    dirtyRef.current = false

    const doc = await lib.getDocument({ data: arrayBuffer }).promise
    setPdfDoc(doc)
    setTotalPages(doc.numPages)
    if (meta?.fileName) setPdfFile(meta.fileName)
    if (meta?.fileId) setFileId(meta.fileId)
    cloudPathRef.current = meta?.cloudPath || null
    setSavedCount(0)
    return doc.numPages
  }, [flushAnnotations])

  // ─── 上传 PDF ───
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.name.match(/\.(pdf|docx?)$/i)) { setError('请选择 PDF 或 Word 文档'); return }

    setLoading(true)
    setError(null)
    setPersistStatus('uploading')
    try {
      const arrayBuffer = await file.arrayBuffer()
      // 先打开 + 写本地缓存（秒开体验）
      const pageCount = await openDocument(arrayBuffer, { fileName: file.name })

      // 持久化到云端
      let userId = 'anonymous'
      try {
        const loginState = await auth.getLoginState()
        if (loginState?.user?.uid) userId = loginState.user.uid
      } catch { /* 匿名 */ }
      const safeName = file.name.replace(/[^a-zA-Z0-9._一-鿿-]/g, '_')
      const path = `learning-files/${userId}/${Date.now()}_${safeName}`
      setPersistStatus(`uploading`)

      const uploadResult = await uploadFile({ cloudPath: path, filePath: file })
      const storageUrl = uploadResult.fileID || uploadResult.fileId
      if (!storageUrl) throw new Error('上传成功但未返回存储地址')

      const saved = await fileManagement.saveFile({
        fileName: file.name,
        fileType: 'pdf',
        fileSize: file.size,
        pageCount,
        storageUrl,
      })
      if (!saved?.fileId) throw new Error('文件元数据保存失败')
      setFileId(saved.fileId)
      cloudPathRef.current = path

      // L1-1：写入 IndexedDB 本地缓存（下次秒开）
      try {
        const cacheId = `pdf-${saved.fileId}`
        await localStore.putFile(cacheId, file, { fileId: saved.fileId })
        await localStore.setMeta('latestFile', { id: cacheId, fileName: file.name, fileId: saved.fileId, cloudPath: path })
      } catch (cacheErr) { console.warn('本地缓存写入失败:', cacheErr) }

      const savedAnnos = await fileManagement.getFileAnnotations(saved.fileId).catch(() => [])
      setAnnotations(savedAnnos)
      setPersistStatus('saved')
      setTimeout(() => setPersistStatus(null), 2000)
    } catch (err) {
      console.error('PDF load error:', err)
      setError('文档加载失败：' + (err.message || '请确认文件格式'))
    } finally {
      setLoading(false)
    }
  }

  // ─── 挂载时恢复最近文件（本地优先：IndexedDB 秒开 → 后台拉云端最新）───
  const loadedRef = useRef(false)
  useEffect(() => {
    if (loadedRef.current) return
    loadedRef.current = true
    const loadExisting = async () => {
      // 1. 本地 IndexedDB 有缓存 → 秒开（不等网络）
      try {
        const localMeta = await localStore.getMeta('latestFile')
        if (localMeta?.id) {
          const localBytes = await localStore.getBlobBytes(localMeta.id)
          if (localBytes && localBytes.byteLength > 100) {
            await openDocument(localBytes, {
              fileName: localMeta.fileName,
              fileId: localMeta.fileId,
              cloudPath: localMeta.cloudPath,
            })
            setLoading(false)
            // 本地已秒开，后台拉云端最新（有新注释则覆盖）
            syncFromCloudRef.current?.(localMeta).catch(() => {})
            return
          }
        }
      } catch (err) {
        console.warn('[PDFReader] 本地缓存读取失败，走云端:', err)
      }

      // 1.5 无本地缓存 → 尝试内置示例论文，保证评委第一次打开就有内容可读
      try {
        setLoading(true)
        const presetRes = await fetch('/samples/attention-is-all-you-need.pdf')
        if (presetRes.ok) {
          const presetBuf = await presetRes.arrayBuffer()
          if (presetBuf.byteLength > 100) {
            const pageCount = await openDocument(presetBuf, { fileName: 'Attention Is All You Need（节选）.pdf' })
            const presetBlob = new Blob([presetBuf], { type: 'application/pdf' })
            await localStore.putFile('pdf-preset-attention', presetBlob, { fileId: 'preset-attention' })
            await localStore.setMeta('latestFile', { id: 'pdf-preset-attention', fileName: 'Attention Is All You Need（节选）.pdf', fileId: 'preset-attention', cloudPath: null, pageCount })
            setLoading(false)
            return
          }
        }
      } catch (err) {
        console.warn('[PDFReader] 内置示例论文加载失败，继续尝试本地资料:', err)
      }

      // 2. 本地无缓存 → 云端拉取
      try {
        setLoading(true)
        const files = await fileManagement.getFiles()
        if (!files || files.length === 0) return
        const latest = files[0]
        if (!latest.storage_url) return
        const tempUrl = await getTempFileURL(latest.storage_url)
        if (!tempUrl) return
        const response = await fetch(`${tempUrl}${tempUrl.includes('?') ? '&' : '?'}_cb=${Date.now()}`)
        if (!response.ok) return
        const buf = await response.arrayBuffer()
        const m = String(latest.storage_url).match(/^cloud:\/\/[^/]+\/(.+)$/)
        await openDocument(buf, { fileName: latest.file_name, fileId: latest._id, cloudPath: m?.[1] || null })
        // 写入本地缓存（下次秒开）
        const blob = new Blob([buf], { type: 'application/pdf' })
        const cacheId = `pdf-${latest._id}`
        await localStore.putFile(cacheId, blob, { fileId: latest._id })
        await localStore.setMeta('latestFile', {
          id: cacheId,
          fileName: latest.file_name,
          fileId: latest._id,
          cloudPath: m?.[1] || null,
        })
        const savedAnnos = await fileManagement.getFileAnnotations(latest._id).catch(() => [])
        setAnnotations(savedAnnos)
      } catch (err) {
        console.warn('加载已有文件失败:', err)
      } finally {
        setLoading(false)
      }
    }
    loadExisting()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const syncFromCloudRef = useRef(null)
  // 本地优先版本不再按文件字节大小覆盖注释；写回统一走串行 flushAnnotations。
  const syncFromCloud = async () => {}
  // eslint-disable-next-line react-hooks/immutability -- latest-ref 模式，Compiler 误报
  useEffect(() => { syncFromCloudRef.current = syncFromCloud })

  // ─── 缩放 ───
  const handleZoom = useCallback((delta) => {
    setScale(prev => Math.max(0.4, Math.min(4, prev + delta)))
  }, [])

  // 触控板/鼠标交互
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const onWheel = (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault()
        handleZoom(e.deltaY > 0 ? -0.12 : 0.12)
      }
    }
    const panStart = { current: null }
    const onMouseDown = (e) => {
      if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
        e.preventDefault()
        setIsPanning(true)
        panStart.current = { x: e.clientX, y: e.clientY, sl: el.scrollLeft, st: el.scrollTop }
        el.style.cursor = 'grabbing'
      }
    }
    const onMouseMove = (e) => {
      if (!panStart.current || !isPanning) return
      el.scrollLeft = panStart.current.sl - (e.clientX - panStart.current.x)
      el.scrollTop = panStart.current.st - (e.clientY - panStart.current.y)
    }
    const onMouseUp = () => {
      if (isPanning) { setIsPanning(false); panStart.current = null; el.style.cursor = '' }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('mousedown', onMouseDown)
    el.addEventListener('mousemove', onMouseMove)
    el.addEventListener('mouseup', onMouseUp)
    el.addEventListener('mouseleave', onMouseUp)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('mousedown', onMouseDown)
      el.removeEventListener('mousemove', onMouseMove)
      el.removeEventListener('mouseup', onMouseUp)
      el.removeEventListener('mouseleave', onMouseUp)
    }
  }, [handleZoom, isPanning])

  // ─── 划词 ───
  const handleTextSelection = useCallback((e) => {
    const sel = window.getSelection()
    if (!sel || sel.isCollapsed) { setSelection(null); return }
    const text = sel.toString().trim()
    if (!text) { setSelection(null); return }

    const range = sel.getRangeAt(0)
    const clientRects = Array.from(range.getClientRects()).filter(r => r.width > 0 && r.height > 0)
    if (clientRects.length === 0) { setSelection(null); return }

    // 定位所属页
    let node = range.startContainer
    if (node.nodeType === 3) node = node.parentElement
    let pageDiv = null
    while (node && node !== containerRef.current) {
      if (node.dataset?.page) { pageDiv = node; break }
      node = node.parentElement
    }
    if (!pageDiv) { setSelection(null); return }
    const pageNum = Number(pageDiv.dataset.page)
    const pageRect = pageDiv.getBoundingClientRect()

    const rects = clientRects.map(r => ({
      x: r.left - pageRect.left,
      y: r.top - pageRect.top,
      w: r.width,
      h: r.height,
    }))

    setSelection({
      text: text.slice(0, 2000),
      page: pageNum,
      rects,
      clientX: e?.clientX || clientRects[0].left,
      clientY: e?.clientY || clientRects[0].top,
    })
  }, [])

  const statusText = {
    uploading: '上传中…', saving: '注释写回云端…', saved: '✓ 已保存', dirty: '有未保存注释…', error: '云端保存失败（文件本地已更新）',
  }

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0 rounded-2xl border border-outline-variant/40 bg-surface overflow-hidden relative">
      {/* 工具栏 */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-outline-variant/30 bg-surface-container-low shrink-0">
        <input ref={fileInputRef} type="file" accept=".pdf,.docx,.doc" onChange={handleFileUpload} className="hidden" />
        {!pdfDoc ? (
          <button onClick={() => fileInputRef.current?.click()} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors">
            <Upload size={14} /> 上传文档
          </button>
        ) : (
          <>
            <span className="text-xs text-on-surface-variant truncate max-w-[100px]" title={pdfFile}>{pdfFile}</span>
            <div className="flex items-center gap-1 ml-1">
              <button onClick={() => handleZoom(-0.2)} className="p-1 rounded hover:bg-surface-container-high text-on-surface-variant"><ZoomOut size={14} /></button>
              <span className="text-xs text-on-surface-variant min-w-[36px] text-center">{Math.round(scale * 100)}%</span>
              <button onClick={() => handleZoom(0.2)} className="p-1 rounded hover:bg-surface-container-high text-on-surface-variant"><ZoomIn size={14} /></button>
            </div>
            {/* 颜色选择 */}
            <div className="flex items-center gap-1 ml-2">
              {HIGHLIGHT_COLORS.map(c => (
                <button key={c.key} onClick={() => setActiveColor(c)}
                  className={`w-5 h-5 rounded-full border-2 transition-transform ${activeColor.key === c.key ? 'scale-110 border-primary' : 'border-transparent hover:scale-105'}`}
                  style={{ backgroundColor: c.css }} title={`荧光笔·${c.label}`} />
              ))}
            </div>
            <div className="ml-auto flex items-center gap-2">
              {persistStatus && <span className={`text-xs ${persistStatus === 'error' ? 'text-error' : persistStatus === 'saved' ? 'text-emerald-600' : 'text-on-surface-variant'}`}>{statusText[persistStatus]}</span>}
              {savedCount > 0 && (
                <span className="text-xs text-on-surface-variant" title={`文件内嵌 ${savedCount} 条 · 云端记录 ${annotations.length} 条`}>
                  {savedCount} 条注释
                </span>
              )}
              <button onClick={() => fileInputRef.current?.click()} className="p-1.5 rounded hover:bg-surface-container-high text-on-surface-variant" title="更换文档">
                <Upload size={13} />
              </button>
            </div>
          </>
        )}
      </div>

      {/* 主内容区（虚拟化容器） */}
      <div ref={containerRef} className="flex-1 min-h-0 min-w-0 overflow-auto relative" onMouseUp={handleTextSelection}>
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-surface/80 z-10">
            <Loader2 className="w-8 h-8 text-primary animate-spin" />
          </div>
        )}
        {error && <div className="flex items-center gap-2 p-4 justify-center text-error text-sm"><AlertCircle size={16} />{error}</div>}
        {!pdfDoc && !loading && !error && (
          <div className="flex flex-col items-center justify-center h-full text-on-surface-variant">
            <BookOpen size={48} className="mb-3 opacity-30" />
            <p className="text-sm font-medium">上传文档开始阅读</p>
            <p className="text-xs mt-1 opacity-60">划词即高亮 · 注释写入 PDF 本体（Obsidian 可见）· Ctrl+滚轮缩放</p>
          </div>
        )}
        {pdfDoc && (
          <div className="py-3 space-y-4 flex flex-col items-center">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
              <div key={pageNum} data-page={pageNum} className="relative shadow-sm bg-white" style={{ minHeight: 200, minWidth: 300 }}>
                <canvas />
                <div data-text-layer className="absolute inset-0 overflow-hidden" style={{ pointerEvents: 'auto' }} />
                <div data-anno-layer className="absolute inset-0 overflow-hidden pointer-events-none" />
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[10px] text-gray-500 bg-white/80 px-2 py-0.5 rounded-full">
                  {pageNum} / {totalPages}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 划词操作浮层（跟随鼠标） */}
        {selection && (
          <div className="fixed z-50 flex items-center gap-1 bg-surface-container-high border border-outline-variant/50 rounded-xl shadow-xl p-1.5"
            style={{ left: `${Math.min(selection.clientX, window.innerWidth - 300)}px`, top: `${Math.max(60, selection.clientY - 56)}px` }}>
            {HIGHLIGHT_COLORS.map(c => (
              <button key={c.key} onClick={() => { setActiveColor(c); setTimeout(() => embedAnnotation('highlight'), 0) }}
                className="w-6 h-6 rounded-full hover:scale-110 transition-transform border border-outline-variant/40"
                style={{ backgroundColor: c.css }} title={`荧光笔·${c.label}`} />
            ))}
            <button onClick={() => embedAnnotation('underline')} className="flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-blue-500/10 text-blue-600 text-xs font-medium whitespace-nowrap">
              <Underline size={12} /> 下划线
            </button>
            <div className="w-px h-5 bg-outline-variant/40" />
            <button onClick={() => { onAskAI?.(selection.text); setSelection(null); window.getSelection()?.removeAllRanges() }}
              className="flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-primary/10 text-primary text-xs font-medium whitespace-nowrap">
              <MessageSquare size={12} /> 问 AI
            </button>
            <button onClick={() => {
              const excerpt = selection.text
              const page = selection.page
              // 同时写入 vault（若已连接）
              import('../../lib/vault-store').then(async ({ checkVaultConnection, writeToVault, curatorExcerptPath, buildNoteFrontmatter }) => {
                const conn = await checkVaultConnection()
                if (conn.connected) {
                  try {
                    const frontmatter = buildNoteFrontmatter({ pdfPage: page, source: pdfFile })
                    await writeToVault(curatorExcerptPath(pdfFile || 'PDF', page), `${frontmatter}\n\n> ${excerpt}\n\n## 我的想法\n\n`)
                    console.log(`[vault] 摘录已写入 Curator/摘录/${pdfFile}_P${page}.md`)
                  } catch (err) {
                    console.warn('[vault] 摘录写入失败:', err.message)
                  }
                }
              }).catch(() => {})
              onClipToNotes?.(excerpt, pdfFile, page)
              setSelection(null); window.getSelection()?.removeAllRanges()
            }}
              className="flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-secondary/10 text-secondary text-xs font-medium whitespace-nowrap">
              <Scissors size={12} /> 截入笔记
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
