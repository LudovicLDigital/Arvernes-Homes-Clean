/**
 * Contexte d'authentification : session Supabase + profil (rôle) de l'utilisateur.
 * Séparé du Provider pour respecter la règle « un fichier = des composants OU du code ».
 */
import { createContext, useContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Profile } from '../../types/database'

export interface AuthState {
  /** true tant qu'on ne sait pas encore si l'utilisateur est connecté */
  loading: boolean
  session: Session | null
  /** Profil applicatif (null si non connecté ou profil introuvable) */
  profile: Profile | null
  /** Erreur de chargement du profil (réseau, profil manquant…) */
  error: string | null
  /** true si l'utilisateur doit (re)définir son mot de passe (invitation / oubli) */
  mustSetPassword: boolean
  setMustSetPassword: (value: boolean) => void
  /** Recharge le profil (après modification du nom, par ex.) */
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

/** Accès au contexte d'auth ; doit être utilisé sous <AuthProvider>. */
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth doit être utilisé dans <AuthProvider>')
  return ctx
}
