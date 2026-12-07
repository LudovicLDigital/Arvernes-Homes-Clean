/**
 * Outils communs aux fonctions serveur Cloudflare Pages (dossier functions/).
 *
 * Ces fonctions tournent sur les serveurs Cloudflare (pas dans le navigateur) :
 * elles peuvent donc utiliser la clé secrète « service_role » de Supabase,
 * qui contourne la RLS. ⚠️ Chaque fonction doit vérifier elle-même qui l'appelle.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { AppRole, Database } from '../../src/types/database'
import type { GoogleEnv } from './googleDrive'

/** Variables d'environnement à définir dans Cloudflare Pages (Settings › Variables, en « Secret »). */
export type Env = GoogleEnv & {
  SUPABASE_URL: string
  SUPABASE_SERVICE_ROLE_KEY: string
  /** Secret partagé avec la tâche planifiée Supabase (pg_cron) qui déclenche la synchro. */
  CRON_SECRET?: string
}

export type AdminClient = SupabaseClient<Database>

/** Client Supabase « tout-puissant » (clé service_role). À n'utiliser que côté serveur. */
export function adminClient(env: Env): AdminClient {
  return createClient<Database>(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

/** Réponse JSON avec code HTTP. */
export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}

/**
 * Vérifie que l'appelant est un admin connecté (jeton Supabase dans
 * l'en-tête Authorization) OU la tâche planifiée (en-tête x-cron-secret).
 * Renvoie null si autorisé, sinon la réponse d'erreur à renvoyer.
 */
export async function requireAdminOrCron(request: Request, env: Env, db: AdminClient): Promise<Response | null> {
  const cron = request.headers.get('x-cron-secret')
  if (env.CRON_SECRET && cron && cron === env.CRON_SECRET) return null

  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'Non connecté' }, 401)
  const { data, error } = await db.auth.getUser(token)
  if (error || !data.user) return json({ error: 'Session invalide' }, 401)
  const { data: profile } = await db.from('profiles').select('role').eq('id', data.user.id).maybeSingle()
  if (profile?.role !== 'admin') return json({ error: 'Réservé au manager' }, 403)
  return null
}

/** Utilisateur connecté qui appelle une fonction. */
export type Caller = { id: string; role: AppRole }

/**
 * Identifie l'utilisateur connecté à partir de son jeton Supabase (en-tête
 * Authorization). Renvoie l'utilisateur, ou la réponse d'erreur à renvoyer.
 */
export async function getCaller(request: Request, db: AdminClient): Promise<Caller | Response> {
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'Non connecté' }, 401)
  const { data, error } = await db.auth.getUser(token)
  if (error || !data.user) return json({ error: 'Session invalide' }, 401)
  const { data: profile } = await db.from('profiles').select('role').eq('id', data.user.id).maybeSingle()
  if (!profile) return json({ error: 'Profil introuvable' }, 403)
  return { id: data.user.id, role: profile.role }
}
