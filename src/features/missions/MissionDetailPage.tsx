/**
 * Détail d'une mission.
 * - Prestataire : infos utiles sur place (adresse, codes, voyageurs, consignes)
 *   et une seule action principale selon l'étape : Commencer → Terminer.
 * - Admin : la même vue + modifier / rouvrir.
 */
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { BackLink } from '../../components/BackLink'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { TextArea } from '../../components/ui/TextArea'
import { useAsync } from '../../hooks/useAsync'
import { formatStay } from '../../lib/dates'
import type { MissionStatus } from '../../types/database'
import { useAuth } from '../auth/AuthContext'
import { MediaSection } from '../media/MediaSection'
import { ShareSection } from '../media/ShareSection'
import { getMission, setMissionStatus, type MissionWithContext } from './api'
import { dayHeading, formatTime, guestsLabel, KIND_LABEL, localDayKey, STATUS_LABEL } from './missionUtils'

export function MissionDetailPage() {
  const { id = '' } = useParams()
  const { data, error, loading, reload } = useAsync(() => getMission(id), id)
  if (loading && !data) return <LoadingState />
  if (error || !data) return <ErrorState message={error ?? 'Erreur'} action={<Button variant="secondary" onClick={reload}>Réessayer</Button>} />
  return <MissionDetail key={data.updated_at} mission={data} onChanged={reload} />
}

/** Bloc titre + contenu dans la fiche. */
function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="px-4 py-3">
      <p className="text-xs font-semibold text-zinc-500 uppercase dark:text-zinc-400">{label}</p>
      <div className="mt-0.5 whitespace-pre-line">{children}</div>
    </div>
  )
}

function MissionDetail({ mission, onChanged }: { mission: MissionWithContext; onChanged: () => void }) {
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'
  const [report, setReport] = useState(mission.report ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  /** Change le statut puis recharge la fiche. */
  async function changeStatus(status: MissionStatus, withReport?: boolean) {
    setBusy(true)
    setError(null)
    try {
      await setMissionStatus(mission.id, status, withReport ? report.trim() || null : undefined)
      onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur')
      setBusy(false)
    }
  }

  const p = mission.property
  const b = mission.booking
  const mapsUrl = p?.address ? `https://maps.apple.com/?q=${encodeURIComponent(p.address)}` : null

  return (
    <>
      <BackLink to="/missions" label="Missions" />
      <div className="mb-1 flex items-start gap-3">
        <h1 className="flex-1 text-2xl font-bold">{KIND_LABEL[mission.kind]}</h1>
        {isAdmin && (
          <Link to={`/missions/${mission.id}/modifier`} className="min-h-11 px-2 py-2 font-medium text-accent-700 dark:text-accent-500">
            Modifier
          </Link>
        )}
      </div>
      <p className="mb-4 text-zinc-600 dark:text-zinc-300">
        {dayHeading(localDayKey(mission.scheduled_at))} à {formatTime(mission.scheduled_at)} · {STATUS_LABEL[mission.status]}
      </p>

      <Card className="mb-6">
        <Info label="Logement">
          <span className="flex items-center gap-2">
            <span className="size-3 rounded-full" style={{ backgroundColor: p?.color }} />
            {p?.name}
          </span>
          {mapsUrl && (
            <a href={mapsUrl} className="mt-1 block text-accent-700 underline-offset-4 active:underline dark:text-accent-500">
              {p?.address}
            </a>
          )}
        </Info>
        {p?.notes && <Info label="Infos logement">{p.notes}</Info>}
        {b && (
          <Info label="Séjour">
            {formatStay(b.check_in, b.check_out)}
            {b.guest_name && <span className="block text-sm text-zinc-500 dark:text-zinc-400">{b.guest_name}</span>}
          </Info>
        )}
        {b && (
          <Info label="Voyageurs">
            {b.guests_count ? (
              <span className="text-lg font-semibold">{guestsLabel(b.guests_count)}</span>
            ) : (
              <span className="text-zinc-500 dark:text-zinc-400">Nombre non renseigné</span>
            )}
            {!b.guests_count && isAdmin && (
              <Link
                to={`/logements/${mission.property_id}/reservations/${b.id}`}
                className="mt-1 block text-accent-700 underline-offset-4 active:underline dark:text-accent-500"
              >
                Renseigner le nombre de voyageurs
              </Link>
            )}
            {b.status === 'cancelled' && <span className="block text-sm font-medium text-red-600">Réservation annulée</span>}
          </Info>
        )}
        {isAdmin && <Info label="Prestataire">{mission.assignee?.full_name || 'À attribuer'}</Info>}
        {mission.instructions && <Info label="Consignes">{mission.instructions}</Info>}
      </Card>

      <MediaSection
        missionId={mission.id}
        propertyName={p?.name ?? ''}
        canAdd={isAdmin || mission.status !== 'done'}
        canDeleteOwn={mission.status !== 'done'}
      />


      {mission.status === 'todo' && (
        <Button busy={busy} onClick={() => changeStatus('in_progress')}>
          Commencer la mission
        </Button>
      )}

      {mission.status === 'in_progress' && (
        <div className="flex flex-col gap-4">
          <TextArea
            label="Compte rendu (optionnel)"
            placeholder="Linge manquant, casse, objet oublié…"
            value={report}
            onChange={(e) => setReport(e.target.value)}
          />
          <Button busy={busy} onClick={() => changeStatus('done', true)}>
            Terminer la mission
          </Button>
        </div>
      )}

      {mission.status === 'done' && (
        <div className="flex flex-col gap-4">
          <Card>
            <Info label="Compte rendu">{mission.report || 'Aucun commentaire.'}</Info>
          </Card>
          {isAdmin && (
            <Button variant="secondary" busy={busy} onClick={() => changeStatus('in_progress')}>
              Rouvrir la mission
            </Button>
          )}
        </div>
      )}
      {error && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}

      {/* Partage voyageur en bas : l'action principale de l'écran reste le statut. */}
      {isAdmin && (
        <div className="mt-8">
          <ShareSection missionId={mission.id} shareToken={mission.share_token} enabled={mission.share_enabled} onChanged={onChanged} />
        </div>
      )}
    </>
  )
}
