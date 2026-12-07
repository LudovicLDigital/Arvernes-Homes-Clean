/**
 * /api/drive-media — photos / vidéos de mission stockées dans le dossier
 * Google Drive « voyageurs » du logement (au lieu de Supabase Storage).
 *
 * POST   /api/drive-media?mission=<uuid>&ext=<mp4|jpg…>[&takenAt=<ISO>]
 *        corps = le fichier brut, Content-Type = son type (image/… ou video/…)
 *        → dépose le fichier sur Drive, nommé avec la date d'envoi
 *          (« 2026-12-07 18h42.mp4 »), l'enregistre dans mission_media, puis
 *          nettoie les anciens fichiers du dossier (règles dans driveRules.ts).
 * DELETE /api/drive-media?id=<uuid du média>
 *        → met le fichier Drive à la corbeille et supprime la ligne.
 *
 * Pourquoi côté serveur : les secrets Google ne doivent jamais être dans le
 * navigateur, et le nettoyage supprime des fichiers d'autres prestataires.
 *
 * Point critique : on utilise la clé service_role (contourne la RLS), donc les
 * droits sont revérifiés ici, à l'identique des règles SQL :
 * - envoi : admin, ou prestataire de la mission tant qu'elle n'est pas terminée ;
 * - suppression : admin, ou auteur du média si la mission n'est pas terminée.
 */
import { DRIVE_RETENTION_DAYS, driveFileName, MAX_DRIVE_BYTES, pickDriveFilesToDelete } from '../../src/features/media/driveRules'
import { driveConfigured, getAccessToken, trashDriveFile, uploadToDrive } from '../_lib/googleDrive'
import { adminClient, getCaller, json, type AdminClient, type Env } from '../_lib/supabaseAdmin'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Mission + dossier Drive de son logement. */
async function loadMission(db: AdminClient, missionId: string) {
  const { data } = await db
    .from('missions')
    .select('id, assignee_id, status, property:properties!missions_property_id_fkey(drive_folder_id)')
    .eq('id', missionId)
    .maybeSingle()
  if (!data) return null
  const property = data.property as unknown as { drive_folder_id: string | null } | null
  return { ...data, driveFolderId: property?.drive_folder_id ?? null }
}

/**
 * Applique les règles de nettoyage au dossier après un envoi.
 * Une erreur ici n'annule pas l'envoi : elle est seulement renvoyée à l'app.
 */
async function cleanupFolder(db: AdminClient, token: string, folderId: string, missionId: string, newMediaId: string) {
  const { data, error } = await db
    .from('mission_media')
    .select('id, mission_id, kind, uploaded_at, storage_path')
    .eq('storage', 'drive')
    .eq('drive_folder_id', folderId)
    .neq('id', newMediaId)
  if (error) return { deleted: 0, error: 'Nettoyage du Drive impossible (lecture).' }

  const ids = new Set(pickDriveFilesToDelete(data, missionId, new Date()))
  let deleted = 0
  for (const m of data.filter((d) => ids.has(d.id))) {
    try {
      await trashDriveFile(token, m.storage_path)
      await db.from('mission_media').delete().eq('id', m.id)
      deleted++
    } catch {
      return { deleted, error: 'Nettoyage du Drive interrompu.' }
    }
  }
  return { deleted, error: null }
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!driveConfigured(env)) return json({ error: "Google Drive n'est pas encore configuré (voir README)." }, 503)
  const db = adminClient(env)
  const caller = await getCaller(request, db)
  if (caller instanceof Response) return caller

  const url = new URL(request.url)
  const missionId = url.searchParams.get('mission') ?? ''
  const ext = (url.searchParams.get('ext') ?? '').toLowerCase()
  const takenAtParam = url.searchParams.get('takenAt')
  const takenAt = takenAtParam && !Number.isNaN(Date.parse(takenAtParam)) ? new Date(takenAtParam).toISOString() : null
  if (!UUID.test(missionId) || !/^[a-z0-9]{1,5}$/.test(ext)) return json({ error: 'Requête invalide' }, 400)

  const mimeType = request.headers.get('Content-Type') ?? ''
  const kind = mimeType.startsWith('video/') ? 'video' : mimeType.startsWith('image/') ? 'photo' : null
  if (!kind) return json({ error: "Ce fichier n'est ni une photo ni une vidéo." }, 400)
  const size = Number(request.headers.get('Content-Length'))
  if (!request.body || !Number.isFinite(size) || size <= 0) return json({ error: 'Fichier vide.' }, 400)
  if (size > MAX_DRIVE_BYTES) return json({ error: 'Fichier trop lourd pour Drive (95 Mo max).' }, 413)

  const mission = await loadMission(db, missionId)
  if (!mission) return json({ error: 'Mission introuvable' }, 404)
  const allowed = caller.role === 'admin' || (mission.assignee_id === caller.id && mission.status !== 'done')
  if (!allowed) return json({ error: 'Accès refusé' }, 403)
  if (!mission.driveFolderId) return json({ error: "Aucun dossier Drive n'est renseigné pour ce logement." }, 400)

  let token: string
  let fileId: string
  try {
    token = await getAccessToken(env)
    fileId = await uploadToDrive(token, {
      name: driveFileName(new Date(), ext),
      folderId: mission.driveFolderId,
      mimeType,
      size,
      body: request.body,
    })
  } catch (err) {
    console.error('drive-media upload', err)
    return json({ error: "Envoi vers Google Drive impossible. Réessaie ou choisis l'app." }, 502)
  }

  const { data: row, error } = await db
    .from('mission_media')
    .insert({
      mission_id: missionId,
      kind,
      storage: 'drive',
      storage_path: fileId,
      drive_folder_id: mission.driveFolderId,
      uploaded_by: caller.id,
      taken_at: takenAt,
      size_bytes: size,
    })
    .select('id')
    .single()
  if (error) {
    // On évite un fichier orphelin sur Drive si l'enregistrement échoue.
    await trashDriveFile(token, fileId).catch(() => {})
    return json({ error: 'Enregistrement impossible.' }, 500)
  }

  const cleanup = await cleanupFolder(db, token, mission.driveFolderId, missionId, row.id)
  return json({ id: row.id, fileId, cleaned: cleanup.deleted, cleanupError: cleanup.error, retentionDays: DRIVE_RETENTION_DAYS })
}

export const onRequestDelete: PagesFunction<Env> = async ({ request, env }) => {
  if (!driveConfigured(env)) return json({ error: "Google Drive n'est pas encore configuré." }, 503)
  const db = adminClient(env)
  const caller = await getCaller(request, db)
  if (caller instanceof Response) return caller

  const id = new URL(request.url).searchParams.get('id') ?? ''
  if (!UUID.test(id)) return json({ error: 'Requête invalide' }, 400)
  const { data: media } = await db
    .from('mission_media')
    .select('id, mission_id, uploaded_by, storage, storage_path')
    .eq('id', id)
    .maybeSingle()
  if (!media || media.storage !== 'drive') return json({ error: 'Média introuvable' }, 404)

  if (caller.role !== 'admin') {
    const mission = await loadMission(db, media.mission_id)
    const allowed = media.uploaded_by === caller.id && mission?.assignee_id === caller.id && mission.status !== 'done'
    if (!allowed) return json({ error: 'Accès refusé' }, 403)
  }

  try {
    await trashDriveFile(await getAccessToken(env), media.storage_path)
  } catch (err) {
    console.error('drive-media delete', err)
    return json({ error: 'Suppression sur Google Drive impossible.' }, 502)
  }
  await db.from('mission_media').delete().eq('id', id)
  return json({ ok: true })
}
