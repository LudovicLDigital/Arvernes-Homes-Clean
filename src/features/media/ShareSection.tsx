/**
 * Lien « état des lieux » pour le voyageur (admin uniquement).
 * Remplace le dossier Google Drive partagé : une page publique, sans compte,
 * qui montre les photos / vidéos horodatées de la mission. Désactivable à tout moment.
 */
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { setShareEnabled, shareUrl } from './api'

export function ShareSection({
  missionId,
  shareToken,
  enabled,
  onChanged,
}: {
  missionId: string
  shareToken: string
  enabled: boolean
  onChanged: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const url = shareUrl(shareToken)

  async function toggle() {
    setBusy(true)
    setFeedback(null)
    try {
      await setShareEnabled(missionId, !enabled)
      onChanged()
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'Erreur')
      setBusy(false)
    }
  }

  /** Feuille de partage iOS (Messages, WhatsApp, app Airbnb…) ou copie si indisponible. */
  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'État des lieux', url })
        return
      } catch {
        // partage annulé par l'utilisateur : on ne fait rien
        return
      }
    }
    await navigator.clipboard.writeText(url)
    setFeedback('Lien copié.')
  }

  return (
    <section className="mb-6 rounded-xl bg-white p-4 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800">
      <h2 className="mb-1 text-lg font-semibold">Lien voyageur</h2>
      <p className="mb-3 text-sm text-zinc-500 dark:text-zinc-400">
        {enabled
          ? 'Le voyageur peut voir les photos et vidéos de cette mission avec ce lien.'
          : "Active le lien pour l'envoyer au voyageur (message Airbnb / Booking) comme preuve de l'état des lieux."}
      </p>
      {enabled && <p className="mb-3 truncate rounded-lg bg-zinc-100 px-3 py-2 font-mono text-xs dark:bg-zinc-800">{url}</p>}
      <div className="flex flex-col gap-3">
        {enabled && (
          <Button variant="secondary" onClick={share}>
            Envoyer le lien
          </Button>
        )}
        <Button variant={enabled ? 'danger' : 'secondary'} busy={busy} onClick={toggle}>
          {enabled ? 'Désactiver le lien' : 'Activer le lien voyageur'}
        </Button>
      </div>
      {feedback && <p className="mt-2 text-sm text-zinc-500">{feedback}</p>}
    </section>
  )
}
