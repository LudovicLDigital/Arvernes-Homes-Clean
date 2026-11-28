/**
 * Onglets de navigation selon le rôle.
 */
import type { AppRole } from '../types/database'

export type Tab = {
  to: string
  label: string
  icon: string // emoji : zéro dépendance d'icônes pour le MVP
}

/** Onglets visibles selon le rôle. Exporté pour les tests. */
export function tabsForRole(role: AppRole): Tab[] {
  if (role === 'admin') {
    return [
      { to: '/calendrier', label: 'Calendrier', icon: '📅' },
      { to: '/missions', label: 'Missions', icon: '🧹' },
      { to: '/logements', label: 'Logements', icon: '🏠' },
      { to: '/equipe', label: 'Équipe', icon: '👥' },
      { to: '/profil', label: 'Profil', icon: '👤' },
    ]
  }
  return [
    { to: '/missions', label: 'Mes missions', icon: '🧹' },
    { to: '/profil', label: 'Profil', icon: '👤' },
  ]
}
