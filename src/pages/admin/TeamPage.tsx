/**
 * Équipe (admin) : liste des comptes et de leur rôle, avec bascule
 * Manager / Prestataire.
 *
 * Ajouter une personne se fait pour l'instant depuis le dashboard Supabase
 * (Authentication > Users > Add user) : créer un compte demande la clé
 * secrète « service_role », qui ne doit jamais être dans le front.
 * Une invitation depuis l'app viendra plus tard via une fonction serveur.
 */
import { useCallback, useEffect, useState } from 'react'
import { PageTitle } from '../../components/PageTitle'
import { Button } from '../../components/ui/Button'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useAuth } from '../../features/auth/AuthContext'
import { supabase } from '../../lib/supabase'
import type { AppRole, Profile } from '../../types/database'

/** Lit tous les profils (la RLS ne renvoie tout qu'à un admin). */
async function fetchMembers(): Promise<{ members: Profile[]; error: string | null }> {
  const { data, error } = await supabase.from('profiles').select('*').order('full_name')
  if (error) return { members: [], error: "Impossible de charger l'équipe." }
  return { members: data, error: null }
}

export function TeamPage() {
  const { profile: me } = useAuth()
  const [members, setMembers] = useState<Profile[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)

  /** Applique le résultat d'un chargement à l'état de l'écran. */
  const apply = useCallback((res: Awaited<ReturnType<typeof fetchMembers>>) => {
    if (res.error) setError(res.error)
    else {
      setError(null)
      setMembers(res.members)
    }
  }, [])

  const load = useCallback(async () => apply(await fetchMembers()), [apply])

  // Chargement initial ; l'état n'est mis à jour qu'à la réponse du serveur.
  useEffect(() => {
    let cancelled = false
    fetchMembers().then((res) => {
      if (!cancelled) apply(res)
    })
    return () => {
      cancelled = true
    }
  }, [apply])

  /** Bascule le rôle d'un membre (impossible sur soi-même pour ne pas perdre l'accès admin). */
  async function toggleRole(member: Profile) {
    const role: AppRole = member.role === 'admin' ? 'cleaner' : 'admin'
    setSavingId(member.id)
    const { error } = await supabase.from('profiles').update({ role }).eq('id', member.id)
    setSavingId(null)
    if (error) setError('Changement de rôle impossible.')
    else await load()
  }

  return (
    <>
      <PageTitle>Équipe</PageTitle>
      {error && <ErrorState message={error} action={
            <Button
              variant="secondary"
              onClick={() => {
                setError(null)
                setMembers(null)
                void load()
              }}
            >
              Réessayer
            </Button>
          } />}
      {!error && members === null && <LoadingState />}
      {!error && members?.length === 0 && <EmptyState title="Personne pour l'instant" />}
      {!error && members && members.length > 0 && (
        <ul className="divide-y divide-zinc-200 overflow-hidden rounded-xl bg-white ring-1 ring-zinc-200 dark:divide-zinc-800 dark:bg-zinc-900 dark:ring-zinc-800">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{m.full_name || 'Sans nom'}</p>
                <p className="text-sm text-zinc-500">{m.role === 'admin' ? 'Manager' : 'Prestataire'}</p>
              </div>
              {m.id !== me?.id && (
                <button
                  onClick={() => toggleRole(m)}
                  disabled={savingId === m.id}
                  className="min-h-11 rounded-lg px-3 text-sm font-medium text-accent-700 ring-1 ring-accent-600/30 active:bg-accent-50 disabled:opacity-50 dark:text-accent-500"
                >
                  {m.role === 'admin' ? 'Passer prestataire' : 'Passer manager'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-6 text-sm text-zinc-500 dark:text-zinc-400">
        Pour ajouter une personne : dashboard Supabase › Authentication › Users › Add user. Elle apparaîtra ici
        comme prestataire.
      </p>
    </>
  )
}
