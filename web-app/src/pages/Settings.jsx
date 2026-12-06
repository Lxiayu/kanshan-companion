// Adapted from Curator: frontend/src/pages/Settings.jsx — local-only settings
import { useState } from 'react'
import { Bell, Bot, Database, KeyRound, RotateCcw, Search, ShieldCheck, Trash2 } from 'lucide-react'
import { useWorkbench } from '../hooks/useWorkbench'
import Button from '../components/ui/Button'
import SocraticCard from '../components/ui/SocraticCard'
import { clearSessionProvider, describeProvider, getSessionProvider, setSessionProvider } from '../lib/session-provider'

const inputClass = 'mt-1.5 w-full rounded-control border border-border-strong bg-surface px-3 py-2.5 text-body-md text-on-surface outline-none transition-colors focus:border-primary'

export default function Settings() {
  const { state, storageAvailable, update, resetWorkbench } = useWorkbench()
  const [ownKey, setOwnKey] = useState(() => { const p = getSessionProvider(); return p ? { apiKey: '', baseUrl: p.baseUrl, model: p.model, temperature: p.temperature ?? 0.4, reasoningEffort: p.reasoningEffort || 'off' } : { apiKey: '', baseUrl: '', model: '', temperature: 0.4, reasoningEffort: 'off' } })
  const [ownKeyStatus, setOwnKeyStatus] = useState(() => describeProvider())
  const [ownKeyError, setOwnKeyError] = useState('')
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState(null)

  async function testOwnKey() {
    setOwnKeyError('')
    setTestResult(null)
    if (!ownKey.apiKey.trim() || !ownKey.model.trim() || !/^https?:\/\//i.test(ownKey.baseUrl.trim())) {
      setOwnKeyError('请先完整填写 Key、Base URL 和模型')
      return
    }
    setTesting(true)
    try {
      const response = await fetch('/api/ai/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: ownKey.apiKey, baseUrl: ownKey.baseUrl, model: ownKey.model }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) setTestResult({ ok: false, message: data?.error || '当前部署不支持在线测试，可先启用后直接对话验证。' })
      else if (data?.ok) setTestResult({ ok: true, message: `连接成功：${data.model}` })
      else setTestResult({ ok: false, message: data?.error === 'AUTH_FAILED' ? 'Key 被拒绝（401/403），请检查是否正确。' : `上游返回 ${data?.status || '错误'}，请检查模型名与额度。` })
    } catch {
      setTestResult({ ok: false, message: '当前部署不支持在线测试，可先启用后直接对话验证。' })
    } finally {
      setTesting(false)
    }
  }

  function saveOwnKey() {
    setOwnKeyError('')
    if (!ownKey.apiKey.trim()) { setOwnKeyError('请填写 API Key'); return }
    if (!/^https?:\/\//i.test(ownKey.baseUrl.trim())) { setOwnKeyError('Base URL 必须以 http:// 或 https:// 开头'); return }
    if (!ownKey.model.trim()) { setOwnKeyError('请填写模型名'); return }
    const saved = setSessionProvider(ownKey)
    if (!saved) { setOwnKeyError('保存失败，请检查三个字段'); return }
    setOwnKeyStatus(describeProvider(saved))
    setOwnKey((current) => ({ ...current, apiKey: '' }))
    update((current) => ({ ...current, aiMode: 'proxy', aiProxyUrl: '' }))
  }

  function removeOwnKey() {
    clearSessionProvider()
    setOwnKeyStatus(describeProvider())
    setOwnKey({ apiKey: '', baseUrl: '', model: '' })
    setOwnKeyError('')
  }
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <p className="text-label-md font-semibold text-primary">偏好与隐私</p>
        <h1 className="mt-1 font-heading text-display-md font-semibold text-on-surface">设置</h1>
        <p className="mt-2 max-w-2xl text-body-lg leading-relaxed text-on-surface-variant">所有学习记录只保存在当前浏览器，不上传云端。你可以随时重置或重新开始。</p>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
        <div className="space-y-5">
          <SocraticCard variant="quiet" className="p-5 md:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-primary-container text-primary"><Bot className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-heading text-headline-sm font-bold">AI 模式</h2>
                  <span className="rounded-full bg-primary-container px-3 py-1 text-label-sm font-semibold text-primary">{state.aiMode === 'proxy' ? '真实 AI' : '离线演示'}</span>
                </div>
                <p className="mt-2 text-body-sm leading-6 text-on-surface-variant">「真实 AI」使用站内演示额度，Key 只在服务端，前端不保存任何密钥；额度用完后自动回到离线演示模式，学习闭环不中断。</p>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  <button type="button" onClick={() => update((current) => ({ ...current, aiMode: 'demo' }))} className={`rounded-control border px-3 py-2.5 text-title-sm font-semibold transition-colors ${state.aiMode === 'demo' ? 'border-primary bg-primary-container text-primary' : 'border-border-subtle bg-surface text-on-surface-variant hover:border-primary/40'}`}>离线演示</button>
                  <button type="button" onClick={() => update((current) => ({ ...current, aiMode: 'proxy' }))} className={`rounded-control border px-3 py-2.5 text-title-sm font-semibold transition-colors ${state.aiMode === 'proxy' ? 'border-primary bg-primary-container text-primary' : 'border-border-subtle bg-surface text-on-surface-variant hover:border-primary/40'}`}>真实 AI</button>
                </div>
                {state.aiMode === 'proxy' && <label className="mt-4 block text-label-md text-on-surface-variant">自定义代理 URL（可留空，留空则使用站内演示 API）<input type="url" value={state.aiProxyUrl} onChange={(event) => update((current) => ({ ...current, aiProxyUrl: event.target.value }))} placeholder="https://your-proxy.example/chat" className={inputClass} /></label>}
              </div>
            </div>
          </SocraticCard>

          <SocraticCard variant="quiet" className="p-5 md:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-surface-container text-on-surface-variant"><KeyRound className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-heading text-headline-sm font-bold">使用我自己的 API Key</h2>
                  <span className={`rounded-full px-3 py-1 text-label-sm font-semibold ${ownKeyStatus.active ? 'bg-primary-container text-primary' : 'bg-surface-container text-on-surface-variant'}`}>{ownKeyStatus.active ? '已启用' : '未启用'}</span>
                </div>
                <p className="mt-2 text-body-sm leading-6 text-on-surface-variant">填写后使用你自己的模型额度，不消耗站内演示次数。Key 只保存在本次页面内存中，刷新即失效，不会写入浏览器存储或发送到其他服务。</p>
                {ownKeyStatus.active ? (
                  <div className="mt-4 rounded-control border border-primary/20 bg-primary-container/35 px-3 py-2.5 text-body-sm text-on-secondary-container">
                    <p className="font-semibold">当前使用：{ownKeyStatus.model}</p>
                    <p className="mt-0.5 text-label-sm text-on-surface-variant">{ownKeyStatus.baseUrl} · 推理档位 {ownKeyStatus.reasoningEffort}</p>
                    <Button variant="ghost" size="sm" className="mt-2" onClick={removeOwnKey} icon={<Trash2 className="h-3.5 w-3.5" />}>移除我的 Key</Button>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    <label className="block text-label-md text-on-surface-variant">API Key<input type="password" value={ownKey.apiKey} onChange={(event) => setOwnKey((current) => ({ ...current, apiKey: event.target.value }))} placeholder="sk-..." autoComplete="off" className={inputClass} /></label>
                    <label className="block text-label-md text-on-surface-variant">Base URL<input type="url" value={ownKey.baseUrl} onChange={(event) => setOwnKey((current) => ({ ...current, baseUrl: event.target.value }))} placeholder="https://api.example.com/v1" className={inputClass} /></label>
                    <label className="block text-label-md text-on-surface-variant">模型<input value={ownKey.model} onChange={(event) => setOwnKey((current) => ({ ...current, model: event.target.value }))} placeholder="deepseek-chat" className={inputClass} /></label>
                    <label className="block text-label-md text-on-surface-variant">推理档位
                      <select value={ownKey.reasoningEffort} onChange={(event) => setOwnKey((current) => ({ ...current, reasoningEffort: event.target.value }))} className={inputClass}>
                        <option value="off">默认 / 关闭</option>
                        <option value="low">低（更快）</option>
                        <option value="high">高（更稳）</option>
                        <option value="max">最高</option>
                      </select>
                    </label>
                    <label className="block text-label-md text-on-surface-variant">Temperature（0–2，越低越稳定）<input type="number" min="0" max="2" step="0.1" value={ownKey.temperature} onChange={(event) => setOwnKey((current) => ({ ...current, temperature: event.target.value }))} className={inputClass} /></label>
                    {ownKeyError && <p role="alert" className="text-label-sm text-error">{ownKeyError}</p>}
                    {testResult && <p role="status" className={`text-label-sm ${testResult.ok ? 'text-primary' : 'text-secondary'}`}>{testResult.message}</p>}
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={testOwnKey} disabled={testing}>{testing ? '正在测试…' : '测试连接'}</Button>
                      <Button size="sm" onClick={saveOwnKey}>启用我的 Key</Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </SocraticCard>

          <SocraticCard variant="quiet" className="p-5 md:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-tertiary-container text-tertiary"><Search className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <h2 className="font-heading text-headline-sm font-bold">知乎依据</h2>
                <p className="mt-2 text-body-sm leading-6 text-on-surface-variant">默认使用站内服务端接口搜索知乎，Access Secret 只保存在服务端环境变量中；留空即可。只有自建代理时才需要填写地址。</p>
                <label className="mt-4 block text-label-md text-on-surface-variant">自定义知乎代理 URL（可留空，留空则使用站内接口）<input type="url" value={state.zhihuProxyUrl} onChange={(event) => update((current) => ({ ...current, zhihuProxyUrl: event.target.value }))} placeholder="http://localhost:8787（可选）" className={inputClass} /></label>
              </div>
            </div>
          </SocraticCard>
        </div>

        <div className="space-y-5">
          <SocraticCard variant="quiet" className="p-5 md:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-secondary-container text-secondary"><Bell className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <h2 className="font-heading text-headline-sm font-bold">学习提醒</h2>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="text-title-sm text-on-surface-variant">页面内到期提醒</span>
                  <button type="button" role="switch" aria-checked={state.notificationsEnabled} onClick={() => update((current) => ({ ...current, notificationsEnabled: !current.notificationsEnabled }))} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${state.notificationsEnabled ? 'bg-primary' : 'bg-outline-variant'}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${state.notificationsEnabled ? 'translate-x-5' : 'translate-x-0.5'}`} /></button>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                  <label className="text-label-md text-on-surface-variant">安静开始<input type="time" value={state.quietHours.start} onChange={(event) => update((current) => ({ ...current, quietHours: { ...current.quietHours, start: event.target.value } }))} className={inputClass} /></label>
                  <label className="text-label-md text-on-surface-variant">安静结束<input type="time" value={state.quietHours.end} onChange={(event) => update((current) => ({ ...current, quietHours: { ...current.quietHours, end: event.target.value } }))} className={inputClass} /></label>
                </div>
              </div>
            </div>
          </SocraticCard>

          <SocraticCard variant="quiet" className="p-5 md:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-surface-container text-on-surface-variant"><Database className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <h2 className="font-heading text-headline-sm font-bold">本地数据</h2>
                <p className="mt-2 text-body-sm leading-6 text-on-surface-variant">当前状态：{storageAvailable ? '浏览器存储可用' : '浏览器存储不可用，本次更改仅在当前页面有效'}。重置会清除阶段、情绪、任务、对话与复习卡。</p>
                <Button variant="outline" size="sm" className="mt-4" onClick={() => { if (window.confirm('确定清除所有本地学习数据并回到初始状态吗？')) resetWorkbench() }} icon={<RotateCcw className="h-4 w-4" />}>重置演示数据</Button>
              </div>
            </div>
          </SocraticCard>

          <SocraticCard variant="quiet" className="p-5 md:p-6">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <div>
                <h2 className="font-heading text-headline-sm font-bold">隐私与素材</h2>
                <p className="mt-2 text-body-sm leading-6 text-on-surface-variant">不采集通讯录、文件或位置。连接知乎后，搜索词会发送到后端。刘看山形象来自知乎官方比赛素材，仅比赛期间使用。</p>
              </div>
            </div>
          </SocraticCard>
        </div>
      </div>
    </div>
  )
}
