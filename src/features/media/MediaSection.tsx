/**
 * Bloc « Photos et vidéos » d'une mission : galerie + ajout.
 *
 * Deux boutons d'ajout : « Prendre une photo » ouvre directement l'appareil
 * photo (attribut capture) ; « Depuis la galerie » permet plusieurs fichiers,
 * y compris des vidéos.
 */
import { useRef, useState, type ChangeEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../auth/AuthContext'
import { deleteMedia, listMedia, uploadMedia, type MediaWithUrl } from './api'

const TIME_FMT = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

export function MediaSection({
  missionId,
  propertyName,
  canAdd,
  canDeleteOwn,
}: {
  missionId: string
  propertyName: string
  /** Ajout autorisé (mission pas terminée, ou admin) */
  canAdd: boolean
  /** Le prestataire peut supprimer ses propres médias (mission pas terminée) */
  canDeleteOwn: boolean
}) {
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'
  const { data, error, loading, reload } = useAsync(() => listMedia(missionId), missionId)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const cameraInput = useRef<HTMLInputElement>(null)
  const libraryInput = useRef<HTMLInputElement>(null)

  /** Envoie les fichiers choisis un par un (évite de saturer une connexion mobile). */
  async function handleFiles(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    e.target.value = '' // permet de re-sélectionner le même fichier
    if (files.length === 0) return
    setUploadError(null)
    const errors: string[] = []
    for (let i = 0; i < files.length; i++) {
      setProgress({ done: i, total: files.length })
      try {
        await uploadMedia(missionId, propertyName, files[i])
      } catch (err) {
        errors.push(err instanceof Error ? err.message : 'Erreur')
      }
    }
    setProgress(null)
    if (errors.length) setUploadError(errors.join(' '))
    reload()
  }

  async function handleDelete(media: MediaWithUrl) {
    if (!window.confirm('Supprimer ce fichier ?')) return
    try {
      await deleteMedia(media)
      reload()
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erreur')
    }
  }

  return (
    <section className="mb-6">
      <h2 className="mb-2 text-lg font-semibold">Photos et vidéos {data?.length ? `(${data.length})` : ''}</h2>
      {loading && !data && <p className="text-sm text-zinc-500">Chargement…</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {data?.length === 0 && <p className="mb-3 text-sm text-zinc-500 dark:text-zinc-400">Aucune photo pour l'instant.</p>}
      {data && data.length > 0 && (
        <ul className="mb-3 grid grid-cols-3 gap-2">
          {data.map((m) => (
            <li key={m.id} className="relative">
              <a href={m.url ?? undefined} target="_blank" rel="noreferrer" className="block aspect-square overflow-hidden rounded-lg bg-zinc-200 dark:bg-zinc-800">
                {m.kind === 'photo' ? (
                  <img src={m.url ?? undefined} alt="" loading="lazy" className="size-full object-cover" />
                ) : (
                  // #t=0.1 : affiche la 1re image de la vidéo comme vignette sur iOS
                  <video src={m.url ? `${m.url}#t=0.1` : undefined} muted playsInline preload="metadata" className="size-full object-cover" />
                )}
                {m.kind === 'video' && <span className="absolute top-1 left-1 rounded bg-black/60 px-1 text-xs text-white">▶ vidéo</span>}
              </a>
              <span className="mt-0.5 block text-center text-[11px] text-zinc-500 tabular-nums">{TIME_FMT.format(new Date(m.uploaded_at))}</span>
              {(isAdmin || (canDeleteOwn && m.uploaded_by === profile?.id)) && (
                <button
                  onClick={() => handleDelete(m)}
                  aria-label="Supprimer"
                  className="absolute top-1 right-1 flex size-8 items-center justify-center rounded-full bg-black/60 text-white"
                >
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {progress && (
        <p className="mb-3 text-sm text-accent-700 dark:text-accent-500">
          Envoi {progress.done + 1} / {progress.total}…
        </p>
      )}
      {uploadError && <p className="mb-3 text-sm text-red-600 dark:text-red-400">{uploadError}</p>}
      {canAdd && (
        <div className="grid grid-cols-2 gap-3">
          <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={handleFiles} />
          <input ref={libraryInput} type="file" accept="image/*,video/*" multiple hidden onChange={handleFiles} />
          <Button variant="secondary" disabled={!!progress} onClick={() => cameraInput.current?.click()}>
            📷 Photo
          </Button>
          <Button variant="secondary" disabled={!!progress} onClick={() => libraryInput.current?.click()}>
            🖼️ Galerie / vidéo
          </Button>
        </div>
      )}
    </section>
  )
}
