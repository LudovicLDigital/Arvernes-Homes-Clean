/**
 * Liste des missions, regroupées par jour.
 * - Admin : toutes les missions + bouton « Nouvelle mission ».
 * - Prestataire : ses missions uniquement (filtrées par la RLS).
 * Deux vues : « À venir » (à faire / en cours) et « Terminées ».
 */
import { useState } from 'react'
import { PageTitle } from '../../components/PageTitle'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../auth/AuthContext'
import { listMissions } from './api'
import { dayHeading, groupByDay } from './missionUtils'
import { MissionRow } from './MissionRow'

export function MissionsPage() {
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'
  const [done, setDone] = useState(false)
  const { data, error, loading, reload } = useAsync(() => listMissions({ done }), done ? 'done' : 'todo')

  return (
    <>
      <PageTitle>{isAdmin ? 'Missions' : 'Mes missions'}</PageTitle>

      {/* Bascule À venir / Terminées */}
      <div role="tablist" className="mb-4 grid grid-cols-2 rounded-xl bg-zinc-200 p-1 dark:bg-zinc-800">
        {[
          { value: false, label: 'À venir' },
          { value: true, label: 'Terminées' },
        ].map((tab) => (
          <button
            key={tab.label}
            role="tab"
            aria-selected={done === tab.value}
            onClick={() => setDone(tab.value)}
            className={`min-h-10 rounded-lg text-sm font-semibold ${done === tab.value ? 'bg-white shadow-sm dark:bg-zinc-950' : 'text-zinc-600 dark:text-zinc-400'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isAdmin && (
        <div className="mb-4">
          <ButtonLink to="/missions/nouvelle">Nouvelle mission</ButtonLink>
        </div>
      )}

      {loading && <LoadingState />}
      {!loading && error && <ErrorState message={error} action={<Button variant="secondary" onClick={reload}>Réessayer</Button>} />}
      {!loading && data?.length === 0 && (
        <EmptyState title={done ? 'Aucune mission terminée' : 'Aucune mission à venir'}>
          {isAdmin && !done && 'Crée une mission depuis une réservation ou avec le bouton ci-dessus.'}
        </EmptyState>
      )}
      {!loading &&
        data &&
        groupByDay(data).map((group) => (
          <section key={group.day} className="mb-5">
            <h2 className="mb-2 text-sm font-semibold text-zinc-500 uppercase dark:text-zinc-400">{dayHeading(group.day)}</h2>
            <Card>
              {group.items.map((m) => (
                <MissionRow key={m.id} mission={m} showAssignee={isAdmin} />
              ))}
            </Card>
          </section>
        ))}
    </>
  )
}
