/**
 * Accès aux données « missions ».
 * Une mission = un travail (ménage, état des lieux…) sur un logement, à une
 * date, confié à un prestataire, éventuellement lié à une réservation.
 * Ce qu'un prestataire peut lire / modifier est limité par la RLS.
 */
import { supabase } from '../../lib/supabase'
import type { Mission, MissionKind, MissionStatus, Profile } from '../../types/database'

/** Colonnes lues pour afficher une mission avec son contexte (jointures). */
// Les « as unknown as » plus bas : supabase-js type mal les jointures nommées
// (!nom_de_cle) ; le type MissionWithContext décrit ce que renvoie réellement la requête.
const MISSION_SELECT = `
  *,
  property:properties!missions_property_id_fkey(id, name, color, address, notes, drive_folder_id),
  booking:bookings!missions_booking_id_fkey(id, check_in, check_out, guest_name, guests_count, source, status),
  assignee:profiles!missions_assignee_id_fkey(id, full_name)
`

/** Mission enrichie du logement, de la réservation et du prestataire. */
export type MissionWithContext = Mission & {
  property: { id: string; name: string; color: string; address: string | null; notes: string | null; drive_folder_id: string | null } | null
  booking: {
    id: string
    check_in: string
    check_out: string
    guest_name: string | null
    guests_count: number | null
    source: string
    status: string
  } | null
  assignee: { id: string; full_name: string } | null
}

/** Champs saisis dans le formulaire de mission (admin). */
export type MissionInput = {
  property_id: string
  booking_id: string | null
  assignee_id: string | null
  kind: MissionKind
  scheduled_at: string
  instructions: string | null
}

/**
 * Missions à partir d'une date (ISO), ou terminées avant si `done` est vrai.
 * Pour un prestataire, la RLS ne renvoie que les siennes.
 */
export async function listMissions(params: { done: boolean }): Promise<MissionWithContext[]> {
  let query = supabase.from('missions').select(MISSION_SELECT)
  query = params.done
    ? query.eq('status', 'done').order('scheduled_at', { ascending: false }).limit(100)
    : query.neq('status', 'done').order('scheduled_at', { ascending: true })
  const { data, error } = await query
  if (error) throw new Error('Impossible de charger les missions.')
  return data as unknown as MissionWithContext[]
}

/** Missions liées à une réservation (affichées sur la fiche réservation). */
export async function listMissionsForBooking(bookingId: string): Promise<MissionWithContext[]> {
  const { data, error } = await supabase.from('missions').select(MISSION_SELECT).eq('booking_id', bookingId).order('scheduled_at')
  if (error) throw new Error('Impossible de charger les missions.')
  return data as unknown as MissionWithContext[]
}

export async function getMission(id: string): Promise<MissionWithContext> {
  const { data, error } = await supabase.from('missions').select(MISSION_SELECT).eq('id', id).maybeSingle()
  if (error) throw new Error('Impossible de charger la mission.')
  if (!data) throw new Error('Mission introuvable.')
  return data as unknown as MissionWithContext
}

/** Crée une mission ; renvoie son id. */
export async function createMission(input: MissionInput): Promise<string> {
  const { data, error } = await supabase.from('missions').insert(input).select('id').single()
  if (error) throw new Error('Création impossible.')
  return data.id
}

export async function updateMission(id: string, input: MissionInput): Promise<void> {
  const { error } = await supabase.from('missions').update(input).eq('id', id)
  if (error) throw new Error('Enregistrement impossible.')
}

export async function deleteMission(id: string): Promise<void> {
  const { error } = await supabase.from('missions').delete().eq('id', id)
  if (error) throw new Error('Suppression impossible.')
}

/**
 * Change le statut (et le compte rendu) d'une mission.
 * Seule écriture autorisée à un prestataire, la base refuse le reste.
 */
export async function setMissionStatus(id: string, status: MissionStatus, report?: string | null): Promise<void> {
  const patch = report === undefined ? { status } : { status, report }
  const { error } = await supabase.from('missions').update(patch).eq('id', id)
  if (error) throw new Error('Mise à jour impossible.')
}

/** Prestataires (pour le choix d'attribution). Les admins peuvent aussi faire des missions. */
export async function listAssignees(): Promise<Pick<Profile, 'id' | 'full_name' | 'role'>[]> {
  const { data, error } = await supabase.from('profiles').select('id, full_name, role').order('full_name')
  if (error) throw new Error("Impossible de charger l'équipe.")
  return data
}
