const variants = {
  primary: 'bg-primary text-on-primary shadow-card hover:bg-primary/92 active:scale-[0.98] transition-all duration-200',
  secondary: 'bg-secondary text-on-secondary shadow-card hover:bg-secondary/92 active:scale-[0.98] transition-all duration-200',
  subtle: 'bg-primary-container text-on-primary-container hover:bg-primary-container/78 transition-colors duration-200',
  outline: 'bg-surface/72 text-primary border border-border-strong hover:border-primary hover:bg-primary-container/28 transition-all duration-200',
  ghost: 'bg-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high/58 transition-colors duration-200',
}

const sizes = {
  sm: 'min-h-9 px-3.5 py-2 rounded-control text-label-md font-semibold',
  md: 'min-h-11 px-5 py-2.5 rounded-control text-title-sm font-semibold',
  // lg 只加高度与字号，不强制全宽；需要通栏的地方自己加 w-full。
  lg: 'min-h-12 px-6 py-3.5 rounded-control text-title-md font-bold',
}

export default function Button({ variant = 'primary', size = 'md', icon, children, className = '', ...props }) {
  return (
    <button
      type="button"
      className={`inline-flex cursor-pointer items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 focus-visible:ring-offset-2 focus-visible:ring-offset-background ${variants[variant] || variants.primary} ${sizes[size] || sizes.md} ${className}`}
      {...props}
    >
      {icon}
      {children}
    </button>
  )
}
