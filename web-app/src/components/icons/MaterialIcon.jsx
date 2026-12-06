// Adapted from Curator: frontend/src/components/icons/MaterialIcon.jsx — self-hosted lucide mapping
import {
  Network, Plus, PlusCircle, GitBranch, BarChart3, LayoutGrid, Archive, Sparkles, Wrench,
  CalendarDays, Scissors, MessageSquare, CheckCircle2, ChevronRight, X, Trash2, Trash,
  Pencil, FileEdit, Trophy, AlertCircle, AlertTriangle, ClipboardCheck, Star, HeartPulse,
  Info, Lightbulb, Unlink, Lock, Map, BookOpen, Merge, Smile, PlayCircle, Brain, RotateCcw,
  CircleDot, RotateCw, RefreshCw, Clock, Workflow, GraduationCap, Search, Frown, Meh,
  FileText, Layers, ListChecks, GitCommit, Timer, MousePointerClick, SlidersHorizontal,
  Undo2, BadgeCheck, Circle,
} from 'lucide-react'

const ICONS = {
  account_tree: Network, add: Plus, add_circle: PlusCircle, alt_route: GitBranch,
  analytics: BarChart3, apps: LayoutGrid, archive: Archive, assistant_direction: Sparkles,
  auto_awesome: Sparkles, build: Wrench, calendar_month: CalendarDays, call_split: Scissors,
  chat: MessageSquare, check_circle: CheckCircle2, chevron_right: ChevronRight, close: X,
  delete: Trash2, delete_outline: Trash, edit: Pencil, edit_note: FileEdit,
  emoji_events: Trophy, error: AlertCircle, error_outline: AlertTriangle,
  fact_check: ClipboardCheck, fiber_new: Star, healing: HeartPulse, info: Info,
  lightbulb: Lightbulb, link_off: Unlink, lock: Lock, map: Map, menu_book: BookOpen,
  merge_type: Merge, mood: Smile, play_circle: PlayCircle, psychology: Brain,
  quiz: RotateCcw, radio_button_checked: CircleDot, redo: RotateCw, refresh: RefreshCw,
  replay: RotateCcw, schedule: Clock, schema: Workflow, school: GraduationCap,
  search: Search, sentiment_dissatisfied: Frown, sentiment_neutral: Meh,
  sentiment_satisfied: Smile, subject: FileText, swipe: Layers, sync: RefreshCw,
  task_alt: ListChecks, timeline: GitCommit, timer: Timer, touch_app: MousePointerClick,
  tune: SlidersHorizontal, undo: Undo2, verified: BadgeCheck, warning: AlertTriangle,
}

export default function MaterialIcon({ name, filled = false, className = '', ...props }) {
  const Icon = ICONS[name] || Circle
  return <Icon className={`shrink-0 ${filled ? 'fill-current/20' : ''} ${className}`} aria-hidden="true" {...props} />
}
