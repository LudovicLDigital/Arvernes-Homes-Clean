/**
 * Bloc « Photos et vidéos » d'une mission : galerie + ajout.
 *
 * Deux boutons d'ajout : « Prendre une photo » ouvre directement l'appareil
 * photo (attribut capture) ; « Depuis la galerie » permet plusieurs fichiers,
 * y compris des vidéos.
 *
 * Si le logement a un dossier Google Drive « voyageurs », un sélecteur permet
 * de choisir où envoyer : dans l'app (Supabase, privé) ou dans le Drive
 * (fichier renommé avec la date d'envoi + nettoyage des anciens fichiers).
 * Le dernier choix est mémorisé sur l'appareil.
 */
import { useRef, useState, type ChangeEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../auth/AuthContext'
import type { MediaStorage } from '../../types/database'
import { deleteMedia, listMedia, uploadMedia, type MediaWithUrl } from './api'
import { driveFolderUrl } from './driveRules'

/** Clé localStorage du dernier choix de destination. */
const TARGET_KEY = 'ahc.mediaTarget'

/** Dernière destination choisie sur cet appareil (Drive par défaut). */
function initialTarget(): MediaStorage {
  try {
    return localStorage.getItem(TARGET_KEY) === 'supabase' ? 'supabase' : 'drive'
  } catch {
    return 'drive'
  }
}

const TIME_FMT = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

export function MediaSection({
  missionId,
  propertyName,
  driveFolderId,
  canAdd,
  canDeleteOwn,
}: {
  missionId: string
  propertyName: string
  /** Dossier Drive « voyageurs » du logement (null = pas de choix, envoi dans l'app) */
  driveFolderId: string | null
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
  const [uploadInfo, setUploadInfo] = useState<string | null>(null)
  const [targetChoice, setTargetChoice] = useState<MediaStorage>(initialTarget)
  const target: MediaStorage = driveFolderId ? targetChoice : 'supabase'
  const cameraInput = useRef<HTMLInputElement>(null)
  const libraryInput = useRef<HTMLInputElement>(null)

  /** Envoie les fichiers choisis un par un (évite de saturer une connexion mobile). */
  async function handleFiles(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    e.target.value = '' // permet de re-sélectionner le même fichier
    if (files.length === 0) return
    setUploadError(null)
    setUploadInfo(null)
    const errors: string[] = []
    let cleaned = 0
    for (let i = 0; i < files.length; i++) {
      setProgress({ done: i, total: files.length })
      try {
        const result = await uploadMedia(missionId, propertyName, files[i], target)
        cleaned += result.cleaned
        if (result.cleanupError) errors.push(result.cleanupError)
      } catch (err) {
        errors.push(err instanceof Error ? err.message : 'Erreur')
      }
    }
    setProgress(null)
    if (errors.length) setUploadError([...new Set(errors)].join(' '))
    if (cleaned > 0) setUploadInfo(`${cleaned} ancien${cleaned > 1 ? 's' : ''} fichier${cleaned > 1 ? 's' : ''} mis à la corbeille du Drive.`)
    reload()
  }

  /** Change la destination des prochains envois et la mémorise. */
  function chooseTarget(value: MediaStorage) {
    setTargetChoice(value)
    try {
      localStorage.setItem(TARGET_KEY, value)
    } catch {
      // Navigation privée : le choix ne sera simplement pas mémorisé.
    }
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
              <a
                href={m.href ?? undefined}
                target="_blank"
                rel="noreferrer"
                className="relative flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-zinc-200 text-xs text-zinc-500 dark:bg-zinc-800"
              >
                {m.storage === 'drive' ? (
                  <>
                    {/* La vignette Google peut mettre quelques minutes à apparaître après l'envoi. */}
                    <span>Drive</span>
                    <img
                      src={m.url ?? undefined}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={(e) => (e.currentTarget.style.display = 'none')}
                      className="absolute inset-0 size-full object-cover"
                    />
                  </>
                ) : m.kind === 'photo' ? (
                  <img src={m.url ?? undefined} alt="" loading="lazy" className="size-full object-cover" />
                ) : (
                  // #t=0.1 : affiche la 1re image de la vidéo comme vignette sur iOS
                  <video src={m.url ? `${m.url}#t=0.1` : undefined} muted playsInline preload="metadata" className="size-full object-cover" />
                )}
                {m.kind === 'video' && <span className="absolute top-1 left-1 rounded bg-black/60 px-1 text-xs text-white">▶ vidéo</span>}
                {m.storage === 'drive' && (
                  <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] text-white">Drive</span>
                )}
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
      {uploadInfo && <p className="mb-3 text-sm text-zinc-500 dark:text-zinc-400">{uploadInfo}</p>}
      {canAdd && driveFolderId && (
        <TargetPicker value={target} onChange={chooseTarget} driveFolderId={driveFolderId} disabled={!!progress} />
      )}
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

/**
 * Choix de la destination des prochains envois : l'app (privé) ou le dossier
 * Drive partagé avec les voyageurs.
 */
function TargetPicker({
  value,
  onChange,
  driveFolderId,
  disabled,
}: {
  value: MediaStorage
  onChange: (value: MediaStorage) => void
  driveFolderId: string
  disabled: boolean
}) {
  const options: { value: MediaStorage; label: string }[] = [
    { value: 'drive', label: 'Drive voyageur' },
    { value: 'supabase', label: "Dans l'app" },
  ]
  return (
    <div className="mb-3">
      <div role="radiogroup" aria-label="Où envoyer" className="grid grid-cols-2 rounded-xl bg-zinc-200 p-1 dark:bg-zinc-800">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={`min-h-11 rounded-lg text-sm font-medium ${
              value === o.value ? 'bg-white shadow-sm dark:bg-zinc-950' : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
      {value === 'drive' && (
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Nommé avec la date d'envoi. Les fichiers des anciennes missions sont nettoyés automatiquement.{' '}
          <a href={driveFolderUrl(driveFolderId)} target="_blank" rel="noreferrer" className="underline">
            Ouvrir le dossier
          </a>
        </p>
      )}
    </div>
  )
}
