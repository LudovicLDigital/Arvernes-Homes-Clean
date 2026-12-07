/**
 * GET /etat-des-lieux/<jeton> — page publique envoyée au voyageur.
 *
 * Remplace le dossier Google Drive : affiche les photos / vidéos horodatées
 * d'une mission, sans compte, uniquement si l'admin a activé le partage.
 * Page HTML générée côté serveur (pas besoin de charger l'app) : rapide à
 * ouvrir depuis la messagerie Airbnb / Booking.
 *
 * Les fichiers restent privés : on génère des URL temporaires (6 h) à chaque
 * ouverture de la page. Les fichiers envoyés sur Google Drive sont affichés
 * par leur vignette Drive, avec un lien vers le fichier dans le dossier partagé.
 */
import { driveFileUrl, driveThumbnailUrl } from '../../src/features/media/driveRules'
import { KIND_LABEL } from '../../src/features/missions/missionUtils'
import { adminClient, type Env } from '../_lib/supabaseAdmin'

const URL_SECONDS = 6 * 60 * 60

/** Échappe le texte inséré dans le HTML (noms saisis par l'utilisateur). */
function esc(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

const DATE_FMT = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  day: '2-digit',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/** Squelette HTML commun (styles intégrés, pas de dépendance). */
function page(title: string, body: string, status = 200): Response {
  const html = `<!doctype html>
<html lang="fr"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(title)}</title>
<style>
  :root { color-scheme: light dark; --accent: #0d9488; }
  body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #fafafa; color: #18181b; }
  @media (prefers-color-scheme: dark) { body { background: #09090b; color: #f4f4f5; } .card { background: #18181b !important; } }
  main { max-width: 720px; margin: 0 auto; padding: 24px 16px 48px; }
  h1 { font-size: 1.5rem; margin: 0 0 4px; }
  .muted { color: #71717a; font-size: .9rem; margin: 0 0 20px; }
  .card { background: #fff; border-radius: 12px; overflow: hidden; margin-bottom: 16px; box-shadow: 0 0 0 1px rgba(0,0,0,.06); }
  .card img, .card video { display: block; width: 100%; height: auto; background: #000; }
  .stamp { padding: 8px 12px; font-size: .85rem; color: #71717a; }
  .brand { color: var(--accent); font-weight: 600; font-size: .85rem; margin-bottom: 16px; }
</style></head>
<body><main>${body}</main></body></html>`
  return new Response(html, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  })
}

export const onRequestGet: PagesFunction<Env, 'token'> = async ({ params, env }) => {
  const notFound = () =>
    page('Lien indisponible', '<h1>Lien indisponible</h1><p class="muted">Ce lien a expiré ou a été désactivé.</p>', 404)

  const token = String(params.token)
  if (!/^[0-9a-f]{32}$/.test(token)) return notFound()

  const db = adminClient(env)
  const { data: mission } = await db
    .from('missions')
    .select('id, kind, scheduled_at, completed_at, share_enabled, property:properties!missions_property_id_fkey(name)')
    .eq('share_token', token)
    .maybeSingle()
  if (!mission || !mission.share_enabled) return notFound()

  const { data: media } = await db
    .from('mission_media')
    .select('kind, storage, storage_path, uploaded_at')
    .eq('mission_id', mission.id)
    .order('uploaded_at')
  const files = media ?? []

  const inSupabase = files.filter((f) => f.storage === 'supabase')
  const { data: signed } = inSupabase.length
    ? await db.storage.from('mission-media').createSignedUrls(inSupabase.map((f) => f.storage_path), URL_SECONDS)
    : { data: [] }
  const urlByPath = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]))

  const property = (mission.property as unknown as { name: string } | null)?.name ?? 'Logement'
  const title = `${KIND_LABEL[mission.kind]} — ${property}`
  const items = files
    .map((f) => {
      const stamp = `Envoyé le ${esc(DATE_FMT.format(new Date(f.uploaded_at)))}`
      if (f.storage === 'drive') {
        const label = f.kind === 'video' ? 'Voir la vidéo sur Google Drive' : 'Voir la photo sur Google Drive'
        return `<div class="card"><a href="${esc(driveFileUrl(f.storage_path))}"><img src="${esc(driveThumbnailUrl(f.storage_path))}" alt="${label}" loading="lazy" referrerpolicy="no-referrer"></a><div class="stamp">${stamp} · <a href="${esc(driveFileUrl(f.storage_path))}">${label}</a></div></div>`
      }
      const url = urlByPath.get(f.storage_path)
      if (!url) return ''
      const tag =
        f.kind === 'video'
          ? `<video src="${esc(url)}#t=0.1" controls playsinline preload="metadata"></video>`
          : `<a href="${esc(url)}"><img src="${esc(url)}" alt="Photo de l'état des lieux" loading="lazy"></a>`
      return `<div class="card">${tag}<div class="stamp">${stamp}</div></div>`
    })
    .join('')

  const when = mission.completed_at ?? mission.scheduled_at
  return page(
    title,
    `<div class="brand">Arvernes Homes</div>
     <h1>${esc(title)}</h1>
     <p class="muted">${esc(DATE_FMT.format(new Date(when)))} · ${files.length} fichier${files.length > 1 ? 's' : ''}.
     Les heures affichées sont celles de réception par notre serveur et ne peuvent pas être modifiées.</p>
     ${items || '<p class="muted">Aucune photo pour le moment.</p>'}`,
  )
}
