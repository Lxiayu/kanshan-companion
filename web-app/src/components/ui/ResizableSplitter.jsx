// Adapted from Curator: frontend/src/components/ui/ResizableSplitter.jsx
import { useState, useEffect, useRef, useCallback } from 'react'

export default function ResizableSplitter({ leftContent, rightContent, initialRatio = 50, minRatio = 25, maxRatio = 75, className = '', leftClassName = '', rightClassName = '', resizerClassName = '' }) {
  const [ratio, setRatio] = useState(initialRatio)
  const [isDragging, setIsDragging] = useState(false)
  const containerRef = useRef(null)
  const handleMouseDown = useCallback((event) => { event.preventDefault(); setIsDragging(true) }, [])
  const handleDoubleClick = useCallback(() => setRatio(50), [])

  useEffect(() => {
    if (!isDragging) return undefined
    const move = (event) => {
      const rect = containerRef.current?.getBoundingClientRect()
      if (!rect) return
      const next = ((event.clientX - rect.left) / rect.width) * 100
      if (next >= minRatio && next <= maxRatio) setRatio(next)
    }
    const up = () => setIsDragging(false)
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
    return () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
  }, [isDragging, minRatio, maxRatio])

  return (
    <div ref={containerRef} className={`relative flex h-full min-h-0 min-w-0 select-text overflow-hidden ${isDragging ? 'select-none' : ''} ${className}`}>
      <div style={{ width: `${ratio}%` }} className={`flex h-full min-h-0 min-w-0 shrink-0 flex-col overflow-hidden max-lg:!w-full ${leftClassName}`}>{leftContent}</div>
      <div onMouseDown={handleMouseDown} onDoubleClick={handleDoubleClick} title="拖动调整比例，双击恢复 50:50" className={`group relative z-30 -mx-1.5 hidden h-full w-3 cursor-col-resize select-none items-center justify-center lg:flex ${resizerClassName}`}><div className={`h-full w-1 rounded-full ${isDragging ? 'bg-primary' : 'bg-outline-variant/60 group-hover:bg-primary/70'}`} /><div className="absolute flex h-8 w-5 flex-col items-center justify-center gap-0.5 rounded-lg border border-outline-variant bg-surface shadow-xs"><span className="h-1 w-1 rounded-full bg-outline" /><span className="h-1 w-1 rounded-full bg-outline" /><span className="h-1 w-1 rounded-full bg-outline" /></div></div>
      <div style={{ width: `${100 - ratio}%` }} className={`flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden max-lg:!w-full ${rightClassName}`}>{rightContent}</div>
    </div>
  )
}
