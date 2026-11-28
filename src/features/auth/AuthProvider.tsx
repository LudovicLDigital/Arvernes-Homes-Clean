/**
 * Fournit l'état de connexion à toute l'app.
 *
 * Flux :
 * 1. Au démarrage, on récupère la session stockée (localStorage) par supabase-js.
 * 2. On écoute les changements (connexion, déconnexion, renouvellement du jeton).
 * 3. À chaque nouvel utilisateur, on charge son profil pour connaître son rôle.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { authLinkType, supabase } from '../../lib/supabase'
import type { Profile } from '../../types/database'
import { AuthContext, type AuthState } from './AuthContext'

/** Charge le profil d'un utilisateur ; renvoie une erreur lisible si échec. */
async function fetchProfile(userId: string): Promise<{ profile: Profile | null; error: string | null }> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
  if (error) return { profile: null, error: 'Impossible de charger ton profil. Vérifie ta connexion.' }
  if (!data) return { profile: null, error: 'Profil introuvable pour ce compte.' }
  return { profile: data, error: null }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  // false tant que supabase-js n'a pas relu la session stockée.
  const [sessionReady, setSessionReady] = useState(false)
  // Profil chargé + l'utilisateur auquel il correspond (évite d'afficher le
  // profil d'un compte précédent après un changement d'utilisateur).
  const [loaded, setLoaded] = useState<{ userId: string; profile: Profile | null; error: string | null } | null>(null)
  // Arrivée par un lien d'invitation ou de réinitialisation => choisir un mot de passe.
  const [mustSetPassword, setMustSetPassword] = useState(
    authLinkType === 'invite' || authLinkType === 'recovery',
  )

  const userId = session?.user.id ?? null
  const current = loaded && loaded.userId === userId ? loaded : null
  // Chargement = session pas encore lue, ou profil de l'utilisateur courant pas encore reçu.
  const loading = !sessionReady || (userId !== null && current === null)

  // Abonnement aux changements de session (unique, au montage).
  useEffect(() => {
    let mounted = true
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      setSession(data.session)
      setSessionReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, newSession) => {
      // Ne rien faire d'asynchrone ici (recommandation supabase-js) : on stocke
      // seulement la session, le profil est chargé par l'effet suivant.
      setSession(newSession)
      setSessionReady(true)
      if (event === 'PASSWORD_RECOVERY') setMustSetPassword(true)
    })
    return () => {
      mounted = false
      sub.subscription.unsubscribe()
    }
  }, [])

  // Charge le profil quand l'utilisateur change (pas à chaque refresh de jeton).
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    fetchProfile(userId).then((res) => {
      if (!cancelled) setLoaded({ userId, ...res })
    })
    return () => {
      cancelled = true
    }
  }, [userId])

  const refreshProfile = useCallback(async () => {
    if (!userId) return
    const res = await fetchProfile(userId)
    setLoaded({ userId, ...res })
  }, [userId])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
  }, [])

  const value = useMemo<AuthState>(
    () => ({
      loading,
      session,
      profile: current?.profile ?? null,
      error: current?.error ?? null,
      mustSetPassword,
      setMustSetPassword,
      refreshProfile,
      signOut,
    }),
    [loading, session, current, mustSetPassword, refreshProfile, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
