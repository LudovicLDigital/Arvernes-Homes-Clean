/**
 * Client Supabase unique pour toute l'app.
 *
 * Supabase = Postgres hébergé + authentification + stockage de fichiers.
 * Le front parle directement à la base ; ce sont les règles RLS
 * (supabase/migrations) qui décident qui voit quoi.
 */
import { createClient } from '@supabase/supabase-js'
import type { Database } from '../types/database'
import { env } from './env'

/**
 * Type d'arrivée via un lien e-mail Supabase (invitation ou mot de passe oublié).
 * On le lit AVANT de créer le client, car supabase-js nettoie l'URL ensuite.
 * Sert à envoyer l'utilisateur vers l'écran « choisir un mot de passe ».
 */
export const authLinkType: string | null = new URLSearchParams(
  window.location.hash.replace(/^#/, ''),
).get('type')

// Valeurs factices si non configuré : l'app affiche alors un écran d'erreur
// explicite (voir App.tsx) au lieu de planter à l'import.
export const supabase = createClient<Database>(
  env.supabaseUrl ?? 'http://localhost',
  env.supabaseAnonKey ?? 'missing',
  {
    auth: {
      persistSession: true, // reste connecté entre deux ouvertures de la PWA
      autoRefreshToken: true,
      detectSessionInUrl: true, // gère les liens d'invitation / réinitialisation
    },
  },
)
