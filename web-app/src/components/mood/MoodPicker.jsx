import { BatteryLow, Circle, Zap } from 'lucide-react'

const MOODS = [
  { id: 'tired', label: '疲惫', hint: '今天轻一点', icon: BatteryLow },
  { id: 'calm', label: '平静', hint: '按节奏来', icon: Circle },
  { id: 'excited', label: '兴奋', hint: '想多挑战', icon: Zap },
]

export default function MoodPicker({ value, onChange }) {
  return (
    <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="今天的感觉">
      {MOODS.map((mood) => {
        const Icon = mood.icon
        const selected = value === mood.id
        return <button key={mood.id} type="button" role="radio" aria-checked={selected} onClick={() => onChange(mood.id)} className={`flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-center transition-all ${selected ? 'border-primary bg-primary-container text-primary ring-2 ring-primary/10' : 'border-outline-variant/60 bg-surface text-on-surface-variant hover:border-primary/30'}`}><Icon className="h-5 w-5" /><span className="text-sm font-semibold">{mood.label}</span><span className="text-[10px] opacity-75">{mood.hint}</span></button>
      })}
    </div>
  )
}
