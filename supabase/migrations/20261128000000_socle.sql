-- =============================================================================
-- Migration « socle » : profils + rôles, logements, réservations, missions,
-- médias de mission, et les règles d'accès (RLS) associées.
--
-- Principe de sécurité : TOUT passe par la Row Level Security de Postgres.
-- Le front n'a que la clé publique « anon » : si une règle manque ici, la
-- donnée n'est pas accessible (fermé par défaut). C'est LE point critique
-- de l'app : une policy trop large = une femme de ménage voit tout.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Types énumérés
-- -----------------------------------------------------------------------------

-- Rôle applicatif : 'admin' = toi (manager), 'cleaner' = prestataire ménage.
create type public.app_role as enum ('admin', 'cleaner');

-- Provenance d'une réservation. 'manual' = saisie à la main dans l'app.
create type public.booking_source as enum ('airbnb', 'booking', 'manual', 'other');

create type public.booking_status as enum ('confirmed', 'cancelled');

-- Type de mission confiée à un prestataire.
create type public.mission_kind as enum ('cleaning', 'checkin_inspection', 'checkout_inspection', 'other');

create type public.mission_status as enum ('todo', 'in_progress', 'done');

create type public.media_kind as enum ('photo', 'video');

-- -----------------------------------------------------------------------------
-- Profils : 1 ligne par utilisateur Supabase Auth, porte le rôle.
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  phone text,
  -- Par défaut tout nouveau compte est prestataire : on promeut l'admin à la main
  -- (voir README). Fermé par défaut = plus sûr.
  role public.app_role not null default 'cleaner',
  created_at timestamptz not null default now()
);

-- Crée automatiquement le profil quand un compte est créé dans Supabase Auth
-- (invitation ou création depuis le dashboard).
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Vrai si l'utilisateur connecté est admin.
-- « security definer » : la fonction lit profiles sans repasser par la RLS
-- (sinon la policy de profiles s'appellerait elle-même en boucle).
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- -----------------------------------------------------------------------------
-- Logements
-- -----------------------------------------------------------------------------
create table public.properties (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  address text,
  -- Couleur d'affichage dans le calendrier multi-logements (hex #RRGGBB).
  color text not null default '#0d9488' check (color ~ '^#[0-9a-fA-F]{6}$'),
  -- URLs iCal d'import (Airbnb / Booking). Remplies dans la PR « logements ».
  ical_airbnb_url text,
  ical_booking_url text,
  notes text,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Réservations (importées par iCal ou saisies à la main)
-- -----------------------------------------------------------------------------
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  source public.booking_source not null default 'manual',
  -- Identifiant fourni par le flux iCal (UID). Sert à ne pas créer de doublon
  -- à chaque synchronisation. Null pour une saisie manuelle.
  external_uid text,
  guest_name text,
  check_in date not null,
  check_out date not null,
  guests_count integer check (guests_count is null or guests_count > 0),
  notes text,
  status public.booking_status not null default 'confirmed',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookings_dates_check check (check_out > check_in),
  constraint bookings_external_uid_unique unique (property_id, source, external_uid)
);

create index bookings_property_dates_idx on public.bookings (property_id, check_in, check_out);

-- -----------------------------------------------------------------------------
-- Missions : un travail pour un prestataire, sur un logement, éventuellement
-- rattaché à une réservation.
-- -----------------------------------------------------------------------------
create table public.missions (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  booking_id uuid references public.bookings (id) on delete set null,
  -- Null = mission pas encore attribuée.
  assignee_id uuid references public.profiles (id) on delete set null,
  kind public.mission_kind not null default 'cleaning',
  scheduled_at timestamptz not null,
  status public.mission_status not null default 'todo',
  instructions text,          -- consignes de l'admin
  report text,                -- compte rendu du prestataire
  completed_at timestamptz,
  -- Lien public « état des lieux » envoyé au voyageur (PR « preuves »).
  -- Jeton aléatoire non devinable ; le partage est désactivé par défaut.
  share_token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  share_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index missions_assignee_idx on public.missions (assignee_id, scheduled_at);
create index missions_property_idx on public.missions (property_id, scheduled_at);

-- -----------------------------------------------------------------------------
-- Médias (photos / vidéos) d'une mission. Le fichier lui-même est dans
-- Supabase Storage ; ici on garde le chemin et l'horodatage.
-- -----------------------------------------------------------------------------
create table public.mission_media (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.missions (id) on delete cascade,
  uploaded_by uuid references public.profiles (id) on delete set null default auth.uid(),
  kind public.media_kind not null,
  storage_path text not null unique,
  -- Heure de prise de vue (lue sur le fichier côté appareil, peut être absente).
  taken_at timestamptz,
  -- Heure de réception par le serveur : NON falsifiable par le client
  -- (forcée par le trigger plus bas). C'est l'horodatage qui fait foi.
  uploaded_at timestamptz not null default now(),
  size_bytes bigint,
  caption text
);

create index mission_media_mission_idx on public.mission_media (mission_id, uploaded_at);

-- -----------------------------------------------------------------------------
-- Triggers utilitaires
-- -----------------------------------------------------------------------------

-- Tient updated_at à jour.
create function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger bookings_touch before update on public.bookings
  for each row execute function public.touch_updated_at();
create trigger missions_touch before update on public.missions
  for each row execute function public.touch_updated_at();

-- Vrai pour un appel « de confiance » : admin connecté, OU appel sans
-- utilisateur (éditeur SQL du dashboard, clé service_role côté serveur).
-- Les visiteurs anonymes n'arrivent jamais jusque-là : la RLS les bloque avant.
create function public.is_privileged()
returns boolean
language sql
stable
set search_path = ''
as $$
  select auth.uid() is null or public.is_admin();
$$;

-- Empêche un non-admin de changer son propre rôle (ou celui d'un autre).
create function public.guard_profile_role()
returns trigger
language plpgsql
as $$
begin
  if new.role is distinct from old.role and not public.is_privileged() then
    raise exception 'Seul un admin peut changer un rôle';
  end if;
  return new;
end;
$$;

create trigger profiles_guard_role before update on public.profiles
  for each row execute function public.guard_profile_role();

-- Un prestataire ne peut modifier QUE le statut et le compte rendu de sa
-- mission (pas le logement, la date, l'attribution, le partage…).
-- La RLS dit « quelle ligne », ce trigger dit « quelles colonnes ».
create function public.guard_mission_update()
returns trigger
language plpgsql
as $$
begin
  if public.is_privileged() then
    -- Renseigne/efface completed_at automatiquement selon le statut.
    if new.status = 'done' and old.status <> 'done' then
      new.completed_at = now();
    elsif new.status <> 'done' then
      new.completed_at = null;
    end if;
    return new;
  end if;

  if new.property_id is distinct from old.property_id
     or new.booking_id is distinct from old.booking_id
     or new.assignee_id is distinct from old.assignee_id
     or new.kind is distinct from old.kind
     or new.scheduled_at is distinct from old.scheduled_at
     or new.instructions is distinct from old.instructions
     or new.share_token is distinct from old.share_token
     or new.share_enabled is distinct from old.share_enabled then
    raise exception 'Un prestataire ne peut modifier que le statut et le compte rendu';
  end if;

  if new.status = 'done' and old.status <> 'done' then
    new.completed_at = now();
  elsif new.status <> 'done' then
    new.completed_at = null;
  else
    new.completed_at = old.completed_at;
  end if;
  return new;
end;
$$;

create trigger missions_guard before update on public.missions
  for each row execute function public.guard_mission_update();

-- Force l'horodatage serveur et l'auteur d'un média, quoi qu'envoie le client.
create function public.stamp_mission_media()
returns trigger
language plpgsql
as $$
begin
  new.uploaded_at = now();
  new.uploaded_by = coalesce(auth.uid(), new.uploaded_by);
  return new;
end;
$$;

create trigger mission_media_stamp before insert on public.mission_media
  for each row execute function public.stamp_mission_media();

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.properties enable row level security;
alter table public.bookings enable row level security;
alter table public.missions enable row level security;
alter table public.mission_media enable row level security;

-- Vrai si la mission appartient à l'utilisateur connecté.
create function public.is_my_mission(p_mission_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.missions
    where id = p_mission_id and assignee_id = auth.uid()
  );
$$;

-- PROFILS : chacun voit/modifie le sien ; l'admin voit et gère tout le monde.
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- LOGEMENTS : admin = tout ; prestataire = lecture seule des logements où il a
-- au moins une mission (pour afficher nom/adresse).
create policy properties_admin on public.properties for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy properties_cleaner_select on public.properties for select to authenticated
  using (exists (
    select 1 from public.missions m
    where m.property_id = properties.id and m.assignee_id = auth.uid()
  ));

-- RÉSERVATIONS : admin = tout ; prestataire = lecture des réservations liées à
-- ses missions (dates, nb de voyageurs).
create policy bookings_admin on public.bookings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy bookings_cleaner_select on public.bookings for select to authenticated
  using (exists (
    select 1 from public.missions m
    where m.booking_id = bookings.id and m.assignee_id = auth.uid()
  ));

-- MISSIONS : admin = tout ; prestataire = lecture + mise à jour de SES missions
-- (colonnes limitées par le trigger guard_mission_update).
create policy missions_admin on public.missions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy missions_cleaner_select on public.missions for select to authenticated
  using (assignee_id = auth.uid());
create policy missions_cleaner_update on public.missions for update to authenticated
  using (assignee_id = auth.uid()) with check (assignee_id = auth.uid());

-- MÉDIAS : admin = tout ; prestataire = voir/ajouter sur ses missions, et
-- supprimer uniquement ce qu'il a lui-même envoyé tant que la mission n'est pas terminée.
create policy media_admin on public.mission_media for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy media_cleaner_select on public.mission_media for select to authenticated
  using (public.is_my_mission(mission_id));
create policy media_cleaner_insert on public.mission_media for insert to authenticated
  with check (public.is_my_mission(mission_id));
create policy media_cleaner_delete on public.mission_media for delete to authenticated
  using (
    uploaded_by = auth.uid()
    and exists (
      select 1 from public.missions m
      where m.id = mission_id and m.assignee_id = auth.uid() and m.status <> 'done'
    )
  );
