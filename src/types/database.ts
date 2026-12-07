/**
 * Types TypeScript de la base Supabase (miroir de supabase/migrations).
 *
 * Écrits à la main au format de `supabase gen types typescript`.
 * Quand un projet Supabase est relié, on peut les régénérer avec :
 *   npx supabase gen types typescript --project-id <id> > src/types/database.ts
 * ⚠️ À mettre à jour à chaque nouvelle migration.
 */

export type AppRole = 'admin' | 'cleaner'
export type BookingSource = 'airbnb' | 'booking' | 'manual' | 'other'
export type BookingStatus = 'confirmed' | 'cancelled'
export type MissionKind = 'cleaning' | 'checkin_inspection' | 'checkout_inspection' | 'other'
export type MissionStatus = 'todo' | 'in_progress' | 'done'
export type MediaKind = 'photo' | 'video'
/** Où est stocké le fichier d'un média : Supabase Storage ou dossier Google Drive « voyageurs ». */
export type MediaStorage = 'supabase' | 'drive'

export type Profile = {
  id: string
  full_name: string
  phone: string | null
  role: AppRole
  created_at: string
}

export type Property = {
  id: string
  name: string
  address: string | null
  color: string
  ical_airbnb_url: string | null
  ical_booking_url: string | null
  notes: string | null
  archived: boolean
  created_at: string
  /** Jeton secret de l'URL d'export iCal */
  ical_export_token: string
  last_synced_at: string | null
  last_sync_error: string | null
  /** Dossier Google Drive « voyageurs » (identifiant), null = pas de Drive */
  drive_folder_id: string | null
}

export type Booking = {
  id: string
  property_id: string
  source: BookingSource
  external_uid: string | null
  guest_name: string | null
  /** Date d'arrivée (AAAA-MM-JJ) */
  check_in: string
  /** Date de départ (AAAA-MM-JJ), exclusive */
  check_out: string
  guests_count: number | null
  notes: string | null
  status: BookingStatus
  created_at: string
  updated_at: string
}

export type Mission = {
  id: string
  property_id: string
  booking_id: string | null
  assignee_id: string | null
  kind: MissionKind
  scheduled_at: string
  status: MissionStatus
  instructions: string | null
  report: string | null
  completed_at: string | null
  share_token: string
  share_enabled: boolean
  created_at: string
  updated_at: string
}

export type MissionMedia = {
  id: string
  mission_id: string
  uploaded_by: string | null
  kind: MediaKind
  /** 'supabase' : storage_path = chemin dans le bucket. 'drive' : storage_path = id du fichier Drive. */
  storage: MediaStorage
  storage_path: string
  /** Dossier Drive où le fichier a été déposé (médias 'drive' seulement) */
  drive_folder_id: string | null
  taken_at: string | null
  uploaded_at: string
  size_bytes: number | null
  caption: string | null
}

/**
 * Construit le triplet Row / Insert / Update attendu par supabase-js.
 * K = colonnes obligatoires à l'insertion (les autres ont une valeur par défaut).
 */
type TableDef<Row, K extends keyof Row, R extends Relationship[] = []> = {
  Row: Row
  Insert: Pick<Row, K> & Partial<Omit<Row, K>>
  Update: Partial<Row>
  Relationships: R
}

/** Clé étrangère, décrite pour que supabase-js type les jointures (select avec « table(...) »). */
type Relationship = {
  foreignKeyName: string
  columns: string[]
  isOneToOne: boolean
  referencedRelation: string
  referencedColumns: string[]
}

/** Raccourci : relation « plusieurs → un » sur la colonne `column`. */
type FK<Name extends string, Column extends string, Target extends string> = {
  foreignKeyName: Name
  columns: [Column]
  isOneToOne: false
  referencedRelation: Target
  referencedColumns: ['id']
}

export type Database = {
  public: {
    Tables: {
      profiles: TableDef<Profile, 'id'>
      properties: TableDef<Property, 'name'>
      bookings: TableDef<
        Booking,
        'property_id' | 'check_in' | 'check_out',
        [FK<'bookings_property_id_fkey', 'property_id', 'properties'>]
      >
      missions: TableDef<
        Mission,
        'property_id' | 'scheduled_at',
        [
          FK<'missions_property_id_fkey', 'property_id', 'properties'>,
          FK<'missions_booking_id_fkey', 'booking_id', 'bookings'>,
          FK<'missions_assignee_id_fkey', 'assignee_id', 'profiles'>,
        ]
      >
      mission_media: TableDef<
        MissionMedia,
        'mission_id' | 'kind' | 'storage_path',
        [FK<'mission_media_mission_id_fkey', 'mission_id', 'missions'>]
      >
    }
    Views: Record<never, never>
    Functions: {
      is_admin: { Args: Record<never, never>; Returns: boolean }
    }
    Enums: {
      app_role: AppRole
      booking_source: BookingSource
      booking_status: BookingStatus
      mission_kind: MissionKind
      mission_status: MissionStatus
      media_kind: MediaKind
      media_storage: MediaStorage
    }
    CompositeTypes: Record<never, never>
  }
}
