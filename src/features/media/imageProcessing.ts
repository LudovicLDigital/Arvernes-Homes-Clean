/**
 * Préparation des photos avant envoi : réduction de taille + bandeau horodaté.
 *
 * Pourquoi : le stockage gratuit est limité (1 Go). Une photo d'iPhone fait
 * 2 à 5 Mo ; réduite à 1600 px en JPEG elle fait ~300 Ko, largement lisible
 * pour un état des lieux. Le bandeau (logement + date/heure) est incrusté dans
 * l'image : il reste visible même si la photo est téléchargée ou transférée.
 */

/** Plus grand côté de l'image après réduction (en pixels). */
export const MAX_IMAGE_SIZE = 1600
/** Qualité JPEG (0–1). */
export const JPEG_QUALITY = 0.8
/** Taille max d'une vidéo (limite du plan gratuit Supabase par fichier). */
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024

/** Dimensions cibles en conservant les proportions (jamais d'agrandissement). */
export function fitWithin(width: number, height: number, max: number = MAX_IMAGE_SIZE): { width: number; height: number } {
  const ratio = Math.min(1, max / Math.max(width, height))
  return { width: Math.round(width * ratio), height: Math.round(height * ratio) }
}

const STAMP_FMT = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/** Texte du bandeau : « Studio Centre · 04/12/2026 11:32 ». */
export function stampText(propertyName: string, date: Date): string {
  return `${propertyName} · ${STAMP_FMT.format(date).replace(',', '')}`
}

/**
 * Réduit une photo et y incruste le bandeau horodaté. Renvoie un JPEG.
 * `imageOrientation: 'from-image'` respecte la rotation EXIF des photos iPhone.
 */
export async function processPhoto(file: File, stamp: string): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const { width, height } = fitWithin(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Traitement de la photo impossible.')
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  // Bandeau semi-transparent en bas, texte blanc.
  const fontSize = Math.max(14, Math.round(width / 45))
  const pad = Math.round(fontSize * 0.6)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)'
  ctx.fillRect(0, height - fontSize - pad * 2, width, fontSize + pad * 2)
  ctx.fillStyle = '#ffffff'
  ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`
  ctx.textBaseline = 'bottom'
  ctx.fillText(stamp, pad, height - pad)

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Compression impossible.'))), 'image/jpeg', JPEG_QUALITY),
  )
}

/** Extension de fichier à partir du type MIME (pour le nom stocké). */
export function extensionFor(mime: string): string {
  if (mime === 'image/jpeg') return 'jpg'
  if (mime === 'video/quicktime') return 'mov'
  return mime.split('/')[1] ?? 'bin'
}
