/**
 * Photos / vidéos de mission : envoi dans Supabase Storage ou dans le dossier
 * Google Drive « voyageurs » du logement, liste avec URL d'affichage,
 * suppression, et activation du lien voyageur.
 */
import { supabase } from '../../lib/supabase'
import type { MediaStorage, MissionMedia } from '../../types/database'
import { driveFileUrl, driveThumbnailUrl, MAX_DRIVE_BYTES } from './driveRules'
import { extensionFor, MAX_VIDEO_BYTES, processPhoto, stampText } from './imageProcessing'

export const BUCKET = 'mission-media'
/** Durée de validité des URL d'affichage (les fichiers restent privés). */
const SIGNED_URL_SECONDS = 60 * 60

/**
 * Média + URL pour l'afficher.
 * - Supabase : `url` = URL temporaire du fichier (affichage et ouverture).
 * - Drive : `url` = vignette Google, `href` = page Drive du fichier.
 */
export type MediaWithUrl = MissionMedia & { url: string | null; href: string | null }

/** Liste les médias d'une mission (du plus ancien au plus récent) avec leurs URL. */
export async function listMedia(missionId: string): Promise<MediaWithUrl[]> {
  const { data, error } = await supabase.from('mission_media').select('*').eq('mission_id', missionId).order('uploaded_at')
  if (error) throw new Error('Impossible de charger les photos.')
  const inSupabase = data.filter((m) => m.storage === 'supabase')
  const urls = new Map<string, string>()
  if (inSupabase.length > 0) {
    const { data: signed, error: signError } = await supabase.storage
      .from(BUCKET)
      .createSignedUrls(
        inSupabase.map((m) => m.storage_path),
        SIGNED_URL_SECONDS,
      )
    if (signError) throw new Error('Impossible de charger les photos.')
    for (const s of signed) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl)
  }
  return data.map((m) => {
    if (m.storage === 'drive') return { ...m, url: driveThumbnailUrl(m.storage_path), href: driveFileUrl(m.storage_path) }
    const url = urls.get(m.storage_path) ?? null
    return { ...m, url, href: url }
  })
}

/** Jeton de la session en cours, pour appeler les fonctions serveur. */
async function accessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Session expirée, reconnecte-toi.')
  return token
}

/** Message d'erreur renvoyé par une fonction serveur (champ « error »), sinon `fallback`. */
async function serverError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string }
    return body.error ?? fallback
  } catch {
    return fallback
  }
}

/** Résultat d'un envoi : nombre d'anciens fichiers Drive mis à la corbeille. */
export type UploadResult = { cleaned: number; cleanupError: string | null }

/**
 * Envoie une photo ou une vidéo pour une mission, dans Supabase ou dans Drive.
 * Photos : réduites + bandeau horodaté. Vidéos : envoyées telles quelles
 * (50 Mo max vers Supabase, 95 Mo max vers Drive).
 */
export async function uploadMedia(
  missionId: string,
  propertyName: string,
  file: File,
  target: MediaStorage = 'supabase',
): Promise<UploadResult> {
  const isVideo = file.type.startsWith('video/')
  const isImage = file.type.startsWith('image/')
  if (!isVideo && !isImage) throw new Error(`« ${file.name} » n'est ni une photo ni une vidéo.`)
  if (isVideo && target === 'supabase' && file.size > MAX_VIDEO_BYTES) {
    throw new Error('Vidéo trop lourde (50 Mo max, soit ~30 s en 1080p). Filme plus court ou envoie-la sur Drive.')
  }
  if (isVideo && target === 'drive' && file.size > MAX_DRIVE_BYTES) {
    throw new Error('Vidéo trop lourde (95 Mo max, soit ~1 min en 1080p). Filme plus court.')
  }

  const takenAt = new Date(file.lastModified || Date.now())
  const blob = isImage ? await processPhoto(file, stampText(propertyName, new Date())) : file
  const contentType = isImage ? 'image/jpeg' : file.type
  if (target === 'drive') return uploadToDrive(missionId, blob, contentType, takenAt)

  const path = `${missionId}/${crypto.randomUUID()}.${extensionFor(contentType)}`

  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType })
  if (uploadError) throw new Error("Envoi impossible. Vérifie ta connexion et réessaie.")

  const { error } = await supabase.from('mission_media').insert({
    mission_id: missionId,
    kind: isVideo ? 'video' : 'photo',
    storage_path: path,
    taken_at: takenAt.toISOString(),
    size_bytes: blob.size,
  })
  if (error) {
    // On évite un fichier orphelin si l'enregistrement en base échoue.
    await supabase.storage.from(BUCKET).remove([path])
    throw new Error('Enregistrement impossible.')
  }
  return { cleaned: 0, cleanupError: null }
}

/**
 * Envoi vers Drive : passe par la fonction serveur /api/drive-media, qui
 * détient les accès Google, renomme le fichier et nettoie le dossier.
 */
async function uploadToDrive(missionId: string, blob: Blob, contentType: string, takenAt: Date): Promise<UploadResult> {
  const params = new URLSearchParams({ mission: missionId, ext: extensionFor(contentType), takenAt: takenAt.toISOString() })
  let res: Response
  try {
    res = await fetch(`/api/drive-media?${params}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': contentType },
      body: blob,
    })
  } catch {
    throw new Error('Envoi impossible. Vérifie ta connexion et réessaie.')
  }
  if (!res.ok) throw new Error(await serverError(res, `Envoi vers Drive impossible (${res.status}).`))
  const body = (await res.json()) as UploadResult
  return { cleaned: body.cleaned ?? 0, cleanupError: body.cleanupError ?? null }
}

/** Supprime un média (fichier + ligne). Refusé si la mission est terminée (prestataire). */
export async function deleteMedia(media: MissionMedia): Promise<void> {
  if (media.storage === 'drive') {
    const res = await fetch(`/api/drive-media?id=${media.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${await accessToken()}` },
    }).catch(() => null)
    if (!res) throw new Error('Pas de connexion internet.')
    if (!res.ok) throw new Error(await serverError(res, 'Suppression impossible.'))
    return
  }
  const { data, error } = await supabase.from('mission_media').delete().eq('id', media.id).select('id')
  if (error || data.length === 0) throw new Error('Suppression impossible.')
  await supabase.storage.from(BUCKET).remove([media.storage_path])
}

/** Active / désactive le lien public « état des lieux » (admin). */
export async function setShareEnabled(missionId: string, enabled: boolean): Promise<void> {
  const { error } = await supabase.from('missions').update({ share_enabled: enabled }).eq('id', missionId)
  if (error) throw new Error('Modification impossible.')
}

/** URL publique à envoyer au voyageur. */
export function shareUrl(shareToken: string): string {
  return `${window.location.origin}/etat-des-lieux/${shareToken}`
}
