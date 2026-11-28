/**
 * Lecture et validation des variables d'environnement du front.
 * Si une variable manque, on l'indique clairement à l'écran plutôt que
 * de laisser l'app planter avec une erreur obscure.
 */

export const env = {
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string | undefined,
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined,
}

/** Liste des variables manquantes (vide si tout est configuré). */
export function missingEnv(): string[] {
  const missing: string[] = []
  if (!env.supabaseUrl) missing.push('VITE_SUPABASE_URL')
  if (!env.supabaseAnonKey) missing.push('VITE_SUPABASE_ANON_KEY')
  return missing
}
