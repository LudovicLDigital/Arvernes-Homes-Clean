/**
 * Fonctions utilitaires d'authentification (sans React), testées unitairement.
 */
import type { AppRole } from '../../types/database'

export const MIN_PASSWORD_LENGTH = 8

/** Traduit les erreurs Supabase de connexion les plus courantes en français. */
export function loginErrorMessage(raw: string): string {
  if (/invalid login credentials/i.test(raw)) return 'E-mail ou mot de passe incorrect.'
  if (/email not confirmed/i.test(raw)) return "Ce compte n'est pas encore activé."
  if (/fetch|network/i.test(raw)) return 'Pas de connexion internet.'
  if (/rate limit|too many/i.test(raw)) return 'Trop de tentatives, réessaie dans quelques minutes.'
  // Cas imprévu : on affiche le message technique pour pouvoir diagnostiquer.
  return `Connexion impossible (${raw || 'erreur inconnue'}).`
}

/** Vérifie un nouveau mot de passe ; renvoie un message d'erreur ou null si valide. */
export function validatePassword(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Au moins ${MIN_PASSWORD_LENGTH} caractères.`
  if (password !== confirm) return 'Les deux mots de passe ne correspondent pas.'
  return null
}

/** Écran d'accueil selon le rôle. */
export function homePathForRole(role: AppRole): string {
  return role === 'admin' ? '/calendrier' : '/missions'
}
