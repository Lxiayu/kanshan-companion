// Adapted from Curator: frontend/src/components/ui/SocraticCard.jsx
const surfaces = {
  default: 'bg-surface/68 border-border-subtle/85',
  highlight: 'bg-surface border-primary/25 shadow-card',
  quiet: 'bg-surface-container-low/45 border-transparent',
  glass: 'glass-card',
}

export default function SocraticCard({ children, className = '', highlight = false, interactive = false, padding = 'p-5', variant = 'default', ...props }) {
  const surface = highlight ? surfaces.highlight : surfaces[variant] || surfaces.default
  return (
    <div
      className={`relative rounded-card border transition-all duration-200 ${surface} ${interactive ? 'cursor-pointer hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-card' : ''} ${padding} ${className}`}
      {...props}
    >
      {children}
    </div>
  )
}
