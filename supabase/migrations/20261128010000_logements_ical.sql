-- =============================================================================
-- Migration « logements + iCal » : suivi de synchronisation et export iCal.
-- =============================================================================

alter table public.properties
  -- Jeton secret de l'URL d'export iCal (à coller dans Airbnb / Booking).
  -- Non devinable : quiconque a l'URL voit les dates occupées (pas les noms).
  add column ical_export_token text not null unique
    default encode(extensions.gen_random_bytes(16), 'hex'),
  -- Dernière synchronisation réussie et dernière erreur, affichées dans l'app.
  add column last_synced_at timestamptz,
  add column last_sync_error text;

-- Seules les réservations saisies à la main sont modifiables dans l'app ;
-- les réservations importées sont pilotées par la synchro (sinon elles seraient
-- écrasées au passage suivant). Les appels serveur (synchro) passent.
create function public.guard_imported_booking()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and old.source in ('airbnb', 'booking') then
    -- L'admin peut quand même compléter le nom du voyageur, le nb de personnes et les notes.
    if new.property_id is distinct from old.property_id
       or new.source is distinct from old.source
       or new.external_uid is distinct from old.external_uid
       or new.check_in is distinct from old.check_in
       or new.check_out is distinct from old.check_out
       or new.status is distinct from old.status then
      raise exception 'Réservation importée : dates et statut gérés par Airbnb / Booking';
    end if;
  end if;
  return new;
end;
$$;

create trigger bookings_guard_imported before update on public.bookings
  for each row execute function public.guard_imported_booking();
