import { Component } from 'react'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="max-w-md rounded-3xl border border-outline-variant/60 bg-surface p-8 text-center shadow-sm">
          <h1 className="font-heading text-2xl font-bold">学习工作台暂时没有打开</h1>
          <p className="mt-3 text-sm leading-7 text-on-surface-variant">本地数据可能损坏。你的原始记录不会被上传；可以重新加载工作台，必要时在设置中重置演示数据。</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-6 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary">重新加载</button>
        </div>
      </div>
    )
  }
}
