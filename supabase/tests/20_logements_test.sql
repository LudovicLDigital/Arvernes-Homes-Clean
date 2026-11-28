-- Tests de la migration « logements + iCal ».
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000ad', 'admin2@test');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000ad';
insert into public.properties (id, name) values ('40000000-0000-0000-0000-000000000001', 'Loft');
insert into public.bookings (id, property_id, source, external_uid, check_in, check_out) values
  ('50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'airbnb', 'uid1', '2026-12-01', '2026-12-03');

do $$ begin
  assert (select length(ical_export_token) = 32 from public.properties where id = '40000000-0000-0000-0000-000000000001'),
    'jeton d''export manquant';
end $$;

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ad';
-- L'admin peut compléter le nom du voyageur d'une résa importée…
update public.bookings set guest_name = 'Durand', guests_count = 2 where id = '50000000-0000-0000-0000-000000000001';
-- … mais pas changer ses dates.
do $$ begin
  begin
    update public.bookings set check_out = '2026-12-04' where id = '50000000-0000-0000-0000-000000000001';
    raise exception 'ÉCHEC: dates d''une résa importée modifiées';
  exception when raise_exception then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
  end;
end $$;
commit;

-- La synchro (sans utilisateur, clé service) peut tout modifier.
update public.bookings set status = 'cancelled' where id = '50000000-0000-0000-0000-000000000001';
