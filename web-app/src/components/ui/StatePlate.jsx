import { AlertTriangle, Compass, Loader2 } from 'lucide-react'
import Button from './Button'

export default function StatePlate({
  type = 'empty',
  title,
  description,
  actionLabel,
  onAction,
  className = '',
}) {
  if (type === 'loading') {
    return (
      <div className={`flex flex-col items-center justify-center p-12 text-center ${className}`}>
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <div className="mt-4 font-heading text-headline-sm text-on-surface">
          {title || '正在整理学习脉络…'}
        </div>
        {description && (
          <p className="mt-1 max-w-sm text-body-sm text-on-surface-variant">
            {description}
          </p>
        )}
      </div>
    )
  }

  if (type === 'error') {
    return (
      <div className={`flex flex-col items-center justify-center rounded-panel border border-error/20 bg-error-container/18 p-10 text-center ${className}`}>
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-error-container text-error">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div className="mt-3 font-heading text-headline-sm text-on-error-container">
          {title || '这一步暂时卡住了'}
        </div>
        <p className="mt-1 max-w-md text-body-sm text-on-surface-variant">
          {description || '学习记录还在，重新试一次即可继续。'}
        </p>
        {onAction && (
          <Button variant="outline" size="sm" onClick={onAction} className="mt-4">
            {actionLabel || '重新尝试'}
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className={`contour-backdrop flex flex-col items-center justify-center rounded-panel border border-dashed border-border-strong/70 bg-surface-container-low/35 p-12 text-center ${className}`}>
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-container text-primary">
        <Compass className="h-6 w-6" />
      </div>
      <div className="mt-3 font-heading text-headline-sm text-on-surface">
        {title || '这里还没有学习记录'}
      </div>
      <p className="mt-1 max-w-md leading-relaxed text-on-surface-variant text-body-sm">
        {description || '从一个小问题开始，看山会陪你把它学清楚。'}
      </p>
      {onAction && (
        <Button variant="primary" size="sm" onClick={onAction} className="mt-4">
          {actionLabel || '开始探索'}
        </Button>
      )}
    </div>
  )
}
