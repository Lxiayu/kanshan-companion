// Adapted from Curator: frontend/src/components/ui/GlassPanel.jsx
export default function GlassPanel({ children, className = '', ...props }) {
  return (
    <div
      className={`glass-panel ${className}`}
      {...props}
    >
      {children}
    </div>
  )
}
