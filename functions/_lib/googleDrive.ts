/**
 * Accès minimal à l'API Google Drive v3 depuis une fonction Cloudflare.
 *
 * Authentification : OAuth « hors ligne » du compte Google du manager.
 * Un jeton de rafraîchissement (refresh token), obtenu une seule fois (voir
 * README › Google Drive), permet d'obtenir à chaque appel un jeton d'accès
 * valable 1 h. Pas de compte de service : un compte de service n'a pas
 * d'espace de stockage et ne peut pas déposer de fichier dans le Drive
 * personnel (Gmail) du manager (erreur « storageQuotaExceeded »).
 *
 * Pas de bibliothèque Google : quelques appels HTTP suffisent et gardent la
 * fonction légère (limite de CPU du plan gratuit Cloudflare).
 */

/** Secrets Google à définir dans Cloudflare Pages (Settings › Variables and Secrets). */
export type GoogleEnv = {
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  GOOGLE_REFRESH_TOKEN?: string
}

/** Erreur Drive avec code HTTP (404 = fichier introuvable, déjà supprimé…). */
export class DriveError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

/** Vrai si les 3 secrets Google sont renseignés. */
export function driveConfigured(env: GoogleEnv): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REFRESH_TOKEN)
}

/** Échange le refresh token contre un jeton d'accès (valable ~1 h). */
export async function getAccessToken(env: GoogleEnv): Promise<string> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID ?? '',
      client_secret: env.GOOGLE_CLIENT_SECRET ?? '',
      refresh_token: env.GOOGLE_REFRESH_TOKEN ?? '',
      grant_type: 'refresh_token',
    }),
  })
  if (!res.ok) {
    // invalid_grant = jeton révoqué ou expiré (appli Google restée en mode « Test » : 7 jours).
    const detail = await res.text()
    throw new DriveError(`Connexion Google refusée (${res.status}) : ${detail.slice(0, 200)}`, res.status)
  }
  const data = (await res.json()) as { access_token: string }
  return data.access_token
}

/**
 * Dépose un fichier dans un dossier Drive et renvoie son identifiant.
 *
 * Envoi « resumable » en 2 temps : on déclare le fichier (nom, dossier),
 * Google renvoie une URL d'envoi, puis on y transmet le contenu. Le corps
 * est transmis en flux (stream) sans être chargé en mémoire.
 */
export async function uploadToDrive(
  token: string,
  file: { name: string; folderId: string; mimeType: string; size: number; body: ReadableStream },
): Promise<string> {
  const init = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': file.mimeType,
      'X-Upload-Content-Length': String(file.size),
    },
    body: JSON.stringify({ name: file.name, parents: [file.folderId] }),
  })
  const location = init.headers.get('Location')
  if (!init.ok || !location) {
    throw new DriveError(`Dossier Drive inaccessible (${init.status}) : ${(await init.text()).slice(0, 200)}`, init.status)
  }

  // FixedLengthStream : annonce la taille exacte à Google (Content-Length)
  // tout en laissant Cloudflare relayer le flux sans le copier.
  const { readable, writable } = new FixedLengthStream(file.size)
  const piping = file.body.pipeTo(writable)
  const res = await fetch(location, {
    method: 'PUT',
    headers: { 'Content-Type': file.mimeType },
    body: readable,
  })
  await piping.catch(() => {})
  if (!res.ok) throw new DriveError(`Envoi vers Drive échoué (${res.status})`, res.status)
  const data = (await res.json()) as { id: string }
  return data.id
}

/**
 * Met un fichier à la corbeille Drive (récupérable 30 jours, puis supprimé
 * par Google). Plus sûr qu'une suppression définitive en cas d'erreur de règle.
 * Un fichier déjà supprimé à la main (404) n'est pas une erreur.
 */
export async function trashDriveFile(token: string, fileId: string): Promise<void> {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ trashed: true }),
  })
  if (!res.ok && res.status !== 404) throw new DriveError(`Suppression Drive échouée (${res.status})`, res.status)
}
