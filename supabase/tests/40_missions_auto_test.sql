-- Tests des missions automatiques créées à partir des réservations.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c5', 'presta-auto@test');
insert into public.properties (id, name, default_assignee_id, cleaning_time) values
  ('60000000-0000-0000-0000-000000000001', 'Avec presta', '00000000-0000-0000-0000-0000000000c5', '10:30'),
  ('60000000-0000-0000-0000-000000000002', 'Sans presta', null, '11:00');

-- 1. Résa iCal à venir sur un logement avec presta par défaut → mission attribuée.
insert into public.bookings (id, property_id, source, external_uid, check_in, check_out, guests_count) values
  ('70000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'airbnb', 'a1',
   current_date + 3, current_date + 5, 3);
do $$ declare m public.missions; begin
  select * into m from public.missions where booking_id = '70000000-0000-0000-0000-000000000001';
  assert m.id is not null, 'mission auto non créée';
  assert m.auto_created and m.kind = 'cleaning' and m.status = 'todo', 'mission auto mal typée';
  assert m.assignee_id = '00000000-0000-0000-0000-0000000000c5', 'presta par défaut non attribué';
  assert m.scheduled_at = ((current_date + 5) + time '10:30') at time zone 'Europe/Paris', 'heure du ménage fausse';
end $$;

-- 2. Résa manuelle sur un logement sans presta → mission « à attribuer ».
insert into public.bookings (id, property_id, source, check_in, check_out) values
  ('70000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000002', 'manual',
   current_date + 1, current_date + 2);
do $$ begin
  assert (select assignee_id is null from public.missions where booking_id = '70000000-0000-0000-0000-000000000002'),
    'mission sans presta devrait rester à attribuer';
end $$;

-- 3. Résa passée (historique iCal) → pas de mission.
insert into public.bookings (id, property_id, source, external_uid, check_in, check_out) values
  ('70000000-0000-0000-0000-000000000003', '60000000-0000-0000-0000-000000000001', 'booking', 'old',
   current_date - 10, current_date - 8);
do $$ begin
  assert not exists (select 1 from public.missions where booking_id = '70000000-0000-0000-0000-000000000003'),
    'mission créée pour une résa passée';
end $$;

-- 4. Pas de doublon quand la synchro repasse (upsert sur la même résa).
update public.bookings set guest_name = 'Martin' where id = '70000000-0000-0000-0000-000000000001';
insert into public.bookings (property_id, source, external_uid, check_in, check_out)
  values ('60000000-0000-0000-0000-000000000001', 'airbnb', 'a1', current_date + 3, current_date + 5)
  on conflict (property_id, source, external_uid) do update set check_in = excluded.check_in;
do $$ begin
  assert (select count(*) from public.missions where booking_id = '70000000-0000-0000-0000-000000000001') = 1,
    'doublon de mission auto';
end $$;

-- 5. Départ décalé → la mission suit.
update public.bookings set check_out = current_date + 6 where id = '70000000-0000-0000-0000-000000000001';
do $$ begin
  assert (select scheduled_at from public.missions where booking_id = '70000000-0000-0000-0000-000000000001')
    = ((current_date + 6) + time '10:30') at time zone 'Europe/Paris', 'mission non décalée';
end $$;

-- 6. Le logement reçoit un presta par défaut → les missions à attribuer lui vont.
update public.properties set default_assignee_id = '00000000-0000-0000-0000-0000000000c5'
  where id = '60000000-0000-0000-0000-000000000002';
do $$ begin
  assert (select assignee_id from public.missions where booking_id = '70000000-0000-0000-0000-000000000002')
    = '00000000-0000-0000-0000-0000000000c5', 'presta par défaut non propagé';
end $$;

-- 7. Changement d'heure du ménage → répercuté.
update public.properties set cleaning_time = '12:00' where id = '60000000-0000-0000-0000-000000000001';
do $$ begin
  assert (select scheduled_at from public.missions where booking_id = '70000000-0000-0000-0000-000000000001')
    = ((current_date + 6) + time '12:00') at time zone 'Europe/Paris', 'heure non répercutée';
end $$;

-- 8. Annulation → mission auto supprimée ; reconfirmation → recréée.
update public.bookings set status = 'cancelled' where id = '70000000-0000-0000-0000-000000000001';
do $$ begin
  assert not exists (select 1 from public.missions where booking_id = '70000000-0000-0000-0000-000000000001'),
    'mission auto non supprimée à l''annulation';
end $$;
update public.bookings set status = 'confirmed' where id = '70000000-0000-0000-0000-000000000001';
do $$ begin
  assert (select count(*) from public.missions where booking_id = '70000000-0000-0000-0000-000000000001') = 1,
    'mission non recréée à la reconfirmation';
end $$;

-- 9. Une mission commencée n'est jamais supprimée automatiquement.
update public.missions set status = 'in_progress' where booking_id = '70000000-0000-0000-0000-000000000002';
update public.bookings set status = 'cancelled' where id = '70000000-0000-0000-0000-000000000002';
do $$ begin
  assert exists (select 1 from public.missions where booking_id = '70000000-0000-0000-0000-000000000002'),
    'mission commencée supprimée';
end $$;

-- 10. Suppression d'une résa → mission auto « à faire » supprimée.
delete from public.bookings where id = '70000000-0000-0000-0000-000000000001';
do $$ begin
  assert not exists (select 1 from public.missions m where m.auto_created and m.booking_id is null and m.status = 'todo'),
    'mission auto orpheline après suppression';
end $$;

-- 11. Un admin connecté qui crée une résa déclenche aussi la mission.
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ad';
insert into public.bookings (id, property_id, source, check_in, check_out) values
  ('70000000-0000-0000-0000-000000000004', '60000000-0000-0000-0000-000000000002', 'manual',
   current_date + 7, current_date + 9);
do $$ begin
  assert exists (select 1 from public.missions where booking_id = '70000000-0000-0000-0000-000000000004'),
    'mission non créée pour une résa saisie par l''admin';
end $$;
commit;

-- 12. Un prestataire ne peut pas appeler la fonction interne.
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c5';
do $$ begin
  begin
    perform public.create_auto_mission(b) from public.bookings b limit 1;
    raise exception 'ÉCHEC: create_auto_mission appelable';
  exception when insufficient_privilege then null;
  end;
end $$;
commit;
