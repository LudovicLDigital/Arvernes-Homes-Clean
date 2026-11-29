-- =============================================================================
-- Missions automatiques : chaque réservation confirmée (iCal ou saisie à la
-- main) crée sa mission de ménage le jour du départ.
--   * Le logement peut avoir un prestataire par défaut : la mission lui est
--     attribuée, sinon elle reste « à attribuer » (assignee_id null).
--   * L'heure du ménage est réglable par logement (11:00 par défaut, heure de
--     Paris).
--   * Si la réservation est annulée ou supprimée, la mission auto encore « à
--     faire » disparaît. Si la date de départ change, elle suit.
--   * Une mission commencée ou terminée n'est jamais touchée automatiquement.
-- =============================================================================

alter table public.properties
  add column default_assignee_id uuid references public.profiles (id) on delete set null,
  add column cleaning_time time not null default '11:00';

alter table public.missions
  add column auto_created boolean not null default false;

-- Une seule mission auto par réservation : protège des doublons si la synchro
-- repasse plusieurs fois sur la même résa.
create unique index missions_auto_booking_uidx
  on public.missions (booking_id) where auto_created;

-- Date/heure du ménage d'une réservation pour un logement donné.
create or replace function public.auto_mission_time(p_property uuid, p_check_out date)
returns timestamptz
language sql stable
set search_path = public
as $$
  select (p_check_out + p.cleaning_time) at time zone 'Europe/Paris'
  from public.properties p where p.id = p_property;
$$;

create or replace function public.create_auto_mission(b public.bookings)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Pas de mission pour une résa passée (import de l'historique iCal).
  if b.status <> 'confirmed' or b.check_out < (now() at time zone 'Europe/Paris')::date then
    return;
  end if;
  insert into public.missions (property_id, booking_id, assignee_id, kind, scheduled_at, auto_created)
  select b.property_id, b.id, p.default_assignee_id, 'cleaning',
         public.auto_mission_time(b.property_id, b.check_out), true
  from public.properties p
  where p.id = b.property_id
  on conflict (booking_id) where auto_created do nothing;
end;
$$;

create or replace function public.sync_auto_mission()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.create_auto_mission(new);
    return new;
  end if;

  if new.status = 'cancelled' then
    delete from public.missions
      where booking_id = new.id and auto_created and status = 'todo';
    return new;
  end if;

  if old.status = 'cancelled' and new.status = 'confirmed' then
    perform public.create_auto_mission(new);
    return new;
  end if;

  if new.check_out is distinct from old.check_out then
    update public.missions
      set scheduled_at = public.auto_mission_time(new.property_id, new.check_out)
      where booking_id = new.id and auto_created and status = 'todo';
  end if;
  return new;
end;
$$;

create trigger bookings_auto_mission
  after insert or update of status, check_out on public.bookings
  for each row execute function public.sync_auto_mission();

-- Suppression d'une résa : la mission auto pas encore commencée part avec.
-- (Les autres missions gardent leur historique, booking_id passe à null.)
create or replace function public.delete_auto_mission()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.missions
    where booking_id = old.id and auto_created and status = 'todo';
  return old;
end;
$$;

create trigger bookings_delete_auto_mission
  before delete on public.bookings
  for each row execute function public.delete_auto_mission();

-- Changement du prestataire par défaut ou de l'heure du ménage d'un logement :
-- on répercute sur les missions auto à venir encore « à faire ». On n'écrase
-- jamais une attribution faite à la main.
create or replace function public.propagate_property_defaults()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.default_assignee_id is distinct from old.default_assignee_id then
    update public.missions m
      set assignee_id = new.default_assignee_id
      where m.property_id = new.id and m.auto_created and m.status = 'todo'
        and m.scheduled_at >= now()
        and (m.assignee_id is null or m.assignee_id is not distinct from old.default_assignee_id);
  end if;
  if new.cleaning_time is distinct from old.cleaning_time then
    update public.missions m
      set scheduled_at = public.auto_mission_time(new.id, b.check_out)
      from public.bookings b
      where b.id = m.booking_id and m.property_id = new.id and m.auto_created
        and m.status = 'todo' and m.scheduled_at >= now();
  end if;
  return new;
end;
$$;

create trigger properties_propagate_defaults
  after update of default_assignee_id, cleaning_time on public.properties
  for each row execute function public.propagate_property_defaults();

-- Rattrapage : les réservations à venir déjà importées reçoivent leur mission,
-- sauf si une mission de ménage existe déjà pour elles (créée à la main).
insert into public.missions (property_id, booking_id, assignee_id, kind, scheduled_at, auto_created)
select b.property_id, b.id, p.default_assignee_id, 'cleaning',
       public.auto_mission_time(b.property_id, b.check_out), true
from public.bookings b
join public.properties p on p.id = b.property_id
where b.status = 'confirmed'
  and b.check_out >= (now() at time zone 'Europe/Paris')::date
  and not exists (
    select 1 from public.missions m where m.booking_id = b.id and m.kind = 'cleaning'
  );

revoke execute on function public.create_auto_mission(public.bookings) from public, anon, authenticated;
