/**
 * Règles « Drive voyageur » : nom des fichiers et nettoyage automatique.
 *
 * Fonctions pures (aucun appel réseau) partagées entre le front et la
 * fonction serveur /api/drive-media, et couvertes par driveRules.test.ts.
 */

/** Les fichiers des missions plus anciennes que la précédente sont supprimés après ce délai. */
export const DRIVE_RETENTION_DAYS = 10
/** Nombre maximum de vidéos des missions précédentes gardées dans le dossier. */
export const MAX_PREVIOUS_VIDEOS = 2
/**
 * Taille max d'un fichier envoyé vers Drive. Le fichier transite par une
 * fonction Cloudflare, dont le corps de requête est limité à 100 Mo (plan gratuit).
 */
export const MAX_DRIVE_BYTES = 95 * 1024 * 1024

/** Média Drive tel que lu en base, réduit à ce qui sert au nettoyage. */
export type DriveMediaRef = {
  id: string
  mission_id: string
  kind: 'photo' | 'video'
  /** Horodatage serveur ISO */
  uploaded_at: string
}

/**
 * Choisit les médias Drive à supprimer au moment d'un nouvel envoi.
 *
 * `others` = médias déjà présents dans le même dossier Drive (sans le nouveau).
 * Règles (validées par le manager) :
 * 1. Les fichiers de la mission en cours ne sont jamais supprimés.
 * 2. Les fichiers de la mission précédente (la plus récente des autres) sont gardés.
 * 3. Les fichiers des missions d'avant (avant-dernière et plus anciennes)
 *    sont supprimés seulement s'ils ont plus de 10 jours.
 * 4. Parmi les vidéos des missions précédentes encore présentes, on n'en garde
 *    que les 2 plus récentes : les plus anciennes sont supprimées en premier.
 *
 * Les missions sont ordonnées par la date de leur dernier envoi (c'est ce que
 * voit le voyageur dans le dossier), pas par la date prévue de la mission.
 */
export function pickDriveFilesToDelete(others: DriveMediaRef[], currentMissionId: string, now: Date): string[] {
  const previous = others.filter((m) => m.mission_id !== currentMissionId)
  const toDelete = new Set<string>()

  // Dernier envoi de chaque mission précédente.
  const lastUpload = new Map<string, number>()
  for (const m of previous) {
    const t = Date.parse(m.uploaded_at)
    lastUpload.set(m.mission_id, Math.max(lastUpload.get(m.mission_id) ?? 0, t))
  }
  const missionsNewestFirst = [...lastUpload.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
  const lastPreviousMission = missionsNewestFirst[0]

  // Règle 3 : avant-dernière mission et plus anciennes, fichiers de plus de 10 jours.
  const limit = now.getTime() - DRIVE_RETENTION_DAYS * 24 * 60 * 60 * 1000
  for (const m of previous) {
    if (m.mission_id !== lastPreviousMission && Date.parse(m.uploaded_at) < limit) toDelete.add(m.id)
  }

  // Règle 4 : au plus 2 vidéos des missions précédentes (les plus récentes).
  const remainingVideos = previous
    .filter((m) => m.kind === 'video' && !toDelete.has(m.id))
    .sort((a, b) => Date.parse(b.uploaded_at) - Date.parse(a.uploaded_at))
  for (const m of remainingVideos.slice(MAX_PREVIOUS_VIDEOS)) toDelete.add(m.id)

  return [...toDelete]
}

/**
 * Nom du fichier sur Drive = date et heure d'envoi, heure de Paris.
 * Ex. « 2026-12-07 18h42.mp4 » : se trie dans l'ordre chronologique dans Drive.
 */
export function driveFileName(date: Date, extension: string): string {
  const parts = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}h${get('minute')}.${extension}`
}

/**
 * Extrait l'identifiant d'un dossier Drive depuis son URL de partage
 * (ou accepte l'identifiant seul). Renvoie null si le texte n'en contient pas.
 * Ex. https://drive.google.com/drive/folders/1rBEdz…?usp=sharing → 1rBEdz…
 */
export function parseDriveFolderId(input: string): string | null {
  const text = input.trim()
  const fromUrl = text.match(/\/folders\/([A-Za-z0-9_-]{10,})/) ?? text.match(/[?&]id=([A-Za-z0-9_-]{10,})/)
  if (fromUrl) return fromUrl[1]
  return /^[A-Za-z0-9_-]{10,}$/.test(text) ? text : null
}

/** URL d'ouverture d'un dossier ou d'un fichier Drive. */
export const driveFolderUrl = (folderId: string) => `https://drive.google.com/drive/folders/${folderId}`
export const driveFileUrl = (fileId: string) => `https://drive.google.com/file/d/${fileId}/view`
/** Vignette d'un fichier Drive partagé « tous les utilisateurs disposant du lien ». */
export const driveThumbnailUrl = (fileId: string) => `https://drive.google.com/thumbnail?id=${fileId}&sz=w600`
