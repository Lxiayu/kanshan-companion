import { ExternalLink, MessageCircle, ThumbsUp } from 'lucide-react'

export default function ZhihuCitationCard({ result, loading = false, error = '' }) {
  if (loading) return <div className="rounded-2xl border border-outline-variant/50 bg-surface p-4 text-xs text-on-surface-variant">正在查找知乎依据…</div>
  if (error) return <div className="rounded-2xl border border-error/20 bg-error/5 p-4 text-xs leading-6 text-error">{error}</div>
  if (!result?.items?.length) return null
  return (
    <section className="rounded-2xl border border-primary/20 bg-primary-container/20 p-4" aria-label="知乎依据">
      <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-bold text-primary">知乎依据</h3><span className="rounded-full bg-surface px-2 py-0.5 text-[10px] text-on-surface-variant">{result.cached ? '缓存结果' : '实时搜索'} · {result.items.length} 条</span></div>
      <div className="mt-3 space-y-3">
        {result.items.map((item) => <article key={item.id} className="rounded-xl border border-outline-variant/40 bg-surface p-3"><a href={item.url} target="_blank" rel="noreferrer" className="flex items-start justify-between gap-2 text-sm font-semibold leading-6 text-on-surface hover:text-primary">{item.title}<ExternalLink className="mt-1 h-3.5 w-3.5 shrink-0 text-primary" /></a><p className="mt-1 text-[11px] text-on-surface-variant">{item.author} · {item.voteUpCount} 赞同 · 权威等级 {item.authorityLevel || '—'}</p><p className="mt-2 text-xs leading-6 text-on-surface-variant">{item.excerpt}</p></article>)}
      </div>
      <p className="mt-3 flex items-center gap-1 text-[10px] text-on-surface-variant"><MessageCircle className="h-3 w-3" />摘要来自知乎开放平台，完整内容以原文为准。</p>
    </section>
  )
}
