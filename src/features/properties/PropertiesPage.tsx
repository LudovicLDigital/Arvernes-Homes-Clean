/**
 * Liste des logements (admin) avec état de la synchro Airbnb / Booking.
 * Action principale : ajouter un logement. Action secondaire : synchroniser.
 */
import { useState } from 'react'
import { Link } from 'react-router'
import { PageTitle } from '../../components/PageTitle'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useAsync } from '../../hooks/useAsync'
import { timeAgo } from '../../lib/dates'
import type { Property } from '../../types/database'
import { listProperties, summarizeSync, syncIcal } from './api'

/** Texte d'état de synchro d'un logement. */
function syncLabel(p: Property): { text: string; error: boolean } | null {
  if (!p.ical_airbnb_url && !p.ical_booking_url) return { text: 'Saisie manuelle', error: false }
  if (p.last_sync_error) return { text: p.last_sync_error, error: true }
  if (p.last_synced_at) return { text: `Synchro ${timeAgo(p.last_synced_at)}`, error: false }
  return { text: 'Jamais synchronisé', error: false }
}

export function PropertiesPage() {
  const { data, error, loading, reload } = useAsync(listProperties, 'properties')
  const [syncing, setSyncing] = useState(false)
  const [syncMessage, setSyncMessage] = useState<{ ok: boolean; text: string } | null>(null)

  async function handleSync() {
    setSyncing(true)
    setSyncMessage(null)
    try {
      setSyncMessage({ ok: true, text: summarizeSync(await syncIcal()) })
      reload()
    } catch (e) {
      setSyncMessage({ ok: false, text: e instanceof Error ? e.message : 'Erreur' })
    } finally {
      setSyncing(false)
    }
  }

  const hasFeeds = data?.some((p) => p.ical_airbnb_url || p.ical_booking_url)

  return (
    <>
      <PageTitle>Logements</PageTitle>
      {loading && !data && <LoadingState />}
      {error && <ErrorState message={error} action={<Button variant="secondary" onClick={reload}>Réessayer</Button>} />}
      {data?.length === 0 && (
        <EmptyState
          title="Aucun logement"
          action={
            <ButtonLink to="/logements/nouveau">Ajouter un logement</ButtonLink>
          }
        >
          Ajoute ton premier logement, avec ses liens iCal Airbnb / Booking si tu les as.
        </EmptyState>
      )}
      {data && data.length > 0 && (
        <div className="flex flex-col gap-4">
          <Card>
            {data.map((p) => {
              const sync = syncLabel(p)
              return (
                <Link key={p.id} to={`/logements/${p.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-zinc-50 dark:active:bg-zinc-800">
                  <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{p.name}</p>
                    {sync && (
                      <p className={`truncate text-sm ${sync.error ? 'text-red-600 dark:text-red-400' : 'text-zinc-500 dark:text-zinc-400'}`}>
                        {sync.text}
                      </p>
                    )}
                  </div>
                  <span aria-hidden className="text-zinc-400">›</span>
                </Link>
              )
            })}
          </Card>
          <ButtonLink to="/logements/nouveau">Ajouter un logement</ButtonLink>
          {hasFeeds && (
            <Button variant="secondary" busy={syncing} onClick={handleSync}>
              Synchroniser Airbnb / Booking
            </Button>
          )}
          {syncMessage && (
            <p className={`text-center text-sm ${syncMessage.ok ? 'text-zinc-500' : 'text-red-600 dark:text-red-400'}`}>{syncMessage.text}</p>
          )}
        </div>
      )}
    </>
  )
}
