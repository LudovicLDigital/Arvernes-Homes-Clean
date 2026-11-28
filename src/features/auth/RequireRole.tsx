/**
 * Garde de route : n'affiche l'écran que pour le rôle demandé.
 * ⚠️ C'est du confort d'affichage, PAS de la sécurité : la vraie protection
 * des données est la RLS côté base.
 */
import type { ReactNode } from 'react'
import { Navigate, Outlet } from 'react-router'
import type { AppRole } from '../../types/database'
import { useAuth } from './AuthContext'

/** Sans enfants, sert de route parente : affiche les sous-routes (<Outlet />). */
export function RequireRole({ role, children }: { role: AppRole; children?: ReactNode }) {
  const { profile } = useAuth()
  if (profile?.role !== role) return <Navigate to="/" replace />
  return children ? <>{children}</> : <Outlet />
}
