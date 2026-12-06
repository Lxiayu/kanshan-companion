// Adapted from Curator: frontend/src/lib/navigation-domain.js
const MAIN_NAV_ITEMS = [
  { path: '/', icon: 'home', label: '学习首页' },
  { path: '/chat', icon: 'chat', label: '学习对话' },
  { path: '/roadmap', icon: 'route', label: '学习路线' },
  { path: '/reviews', icon: 'quiz', label: '复习卡片' },
  { path: '/lab', icon: 'lab', label: '能力实验室' },
  { path: '/analytics', icon: 'analytics', label: '学习统计' },
  { path: '/settings', icon: 'settings', label: '设置' },
]

export const getMainNavItems = () => MAIN_NAV_ITEMS.map((item) => ({ ...item }))
