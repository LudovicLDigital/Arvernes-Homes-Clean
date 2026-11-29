/**
 * Règles et constantes du formulaire logement (sans React, testées unitairement).
 */
import type { PropertyInput } from './api'

/** Palette proposée pour distinguer les logements dans le calendrier. */
export const PROPERTY_COLORS = ['#0d9488', '#2563eb', '#7c3aed', '#db2777', '#ea580c', '#ca8a04', '#16a34a', '#475569']

/** Chaîne vide ou espaces => null (pour stocker « pas de valeur » en base). */
function clean(value: string | null): string | null {
  const v = value?.trim() ?? ''
  return v === '' ? null : v
}

/** Vérifie qu'un lien iCal ressemble à une URL https. */
function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

/**
 * Nettoie et valide la saisie. Renvoie soit les données prêtes à enregistrer,
 * soit un message d'erreur.
 */
export function validatePropertyInput(form: PropertyInput): { input: PropertyInput; error: string | null } {
  const input: PropertyInput = {
    name: form.name.trim(),
    address: clean(form.address),
    color: form.color,
    // webcal:// est parfois proposé par les plateformes : c'est la même URL en https.
    ical_airbnb_url: clean(form.ical_airbnb_url)?.replace(/^webcal:/i, 'https:') ?? null,
    ical_booking_url: clean(form.ical_booking_url)?.replace(/^webcal:/i, 'https:') ?? null,
    notes: clean(form.notes),
    default_assignee_id: form.default_assignee_id || null,
    cleaning_time: form.cleaning_time.slice(0, 5),
  }
  if (!input.name) return { input, error: 'Le nom est obligatoire.' }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.cleaning_time)) return { input, error: "L'heure du ménage est invalide." }
  for (const url of [input.ical_airbnb_url, input.ical_booking_url]) {
    if (url && !isHttpsUrl(url)) return { input, error: 'Un lien iCal doit commencer par https://' }
  }
  return { input, error: null }
}
