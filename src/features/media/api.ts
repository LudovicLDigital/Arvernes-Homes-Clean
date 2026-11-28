/**
 * Photos / vidéos de mission : envoi dans Supabase Storage, liste avec URL
 * temporaires, suppression, et activation du lien voyageur.
 */
import { supabase } from '../../lib/supabase'
import type { MissionMedia } from '../../types/database'
import { extensionFor, MAX_VIDEO_BYTES, processPhoto, stampText } from './imageProcessing'

export const BUCKET = 'mission-media'
/** Durée de validité des URL d'affichage (les fichiers restent privés). */
const SIGNED_URL_SECONDS = 60 * 60

/** Média + URL temporaire pour l'afficher. */
export type MediaWithUrl = MissionMedia & { url: string | null }

/** Liste les médias d'une mission (du plus ancien au plus récent) avec leurs URL. */
export async function listMedia(missionId: string): Promise<MediaWithUrl[]> {
  const { data, error } = await supabase.from('mission_media').select('*').eq('mission_id', missionId).order('uploaded_at')
  if (error) throw new Error('Impossible de charger les photos.')
  if (data.length === 0) return []
  const { data: signed, error: signError } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(
      data.map((m) => m.storage_path),
      SIGNED_URL_SECONDS,
    )
  if (signError) throw new Error('Impossible de charger les photos.')
  const urls = new Map(signed.map((s) => [s.path, s.signedUrl]))
  return data.map((m) => ({ ...m, url: urls.get(m.storage_path) ?? null }))
}

/**
 * Envoie une photo ou une vidéo pour une mission.
 * Photos : réduites + bandeau horodaté. Vidéos : envoyées telles quelles (50 Mo max).
 */
export async function uploadMedia(missionId: string, propertyName: string, file: File): Promise<void> {
  const isVideo = file.type.startsWith('video/')
  const isImage = file.type.startsWith('image/')
  if (!isVideo && !isImage) throw new Error(`« ${file.name} » n'est ni une photo ni une vidéo.`)
  if (isVideo && file.size > MAX_VIDEO_BYTES) {
    throw new Error('Vidéo trop lourde (50 Mo max, soit ~30 s en 1080p). Filme plus court.')
  }

  const takenAt = new Date(file.lastModified || Date.now())
  const blob = isImage ? await processPhoto(file, stampText(propertyName, new Date())) : file
  const contentType = isImage ? 'image/jpeg' : file.type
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
}

/** Supprime un média (fichier + ligne). Refusé par la base si la mission est terminée (prestataire). */
export async function deleteMedia(media: MissionMedia): Promise<void> {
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
