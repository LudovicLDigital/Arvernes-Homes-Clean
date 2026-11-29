-- =============================================================================
-- Tests des règles d'accès (RLS) du socle.
-- Scénario : 1 admin, 2 prestataires (A et B), 2 logements, 1 mission chacun.
-- Chaque « assert » qui échoue lève une erreur => le script s'arrête.
-- =============================================================================

-- Données de départ (en superuser, donc sans RLS).
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test', '{"full_name":"Admin"}'),
  ('00000000-0000-0000-0000-0000000000c1', 'a@test', '{"full_name":"Prestataire A"}'),
  ('00000000-0000-0000-0000-0000000000c2', 'b@test', '{}');

-- Le trigger a créé les profils, tous en 'cleaner' par défaut.
do $$ begin
  assert (select count(*) from public.profiles where role = 'cleaner') = 3, 'profils auto non créés';
  assert (select full_name from public.profiles where id = '00000000-0000-0000-0000-0000000000c1') = 'Prestataire A';
end $$;

-- Promotion manuelle de l'admin (comme dans le README).
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000a';

insert into public.properties (id, name) values
  ('10000000-0000-0000-0000-000000000001', 'Studio Centre'),
  ('10000000-0000-0000-0000-000000000002', 'T2 Gare');
insert into public.bookings (id, property_id, source, guest_name, check_in, check_out) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'manual', 'Dupont', '2026-12-01', '2026-12-03'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'manual', 'Martin', '2026-12-02', '2026-12-05');
insert into public.missions (id, property_id, booking_id, assignee_id, scheduled_at) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', '2026-12-03 11:00+01'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c2', '2026-12-05 11:00+01');

-- ---------------------------------------------------------------------------
-- Anonyme (pas connecté) : ne voit rien.
-- ---------------------------------------------------------------------------
begin;
set local role anon;
do $$ begin
  assert (select count(*) from public.properties) = 0, 'anon voit des logements';
  assert (select count(*) from public.missions) = 0, 'anon voit des missions';
  assert (select count(*) from public.profiles) = 0, 'anon voit des profils';
end $$;
rollback;

-- ---------------------------------------------------------------------------
-- Prestataire A : ne voit que SA mission, SON logement, SA réservation.
-- ---------------------------------------------------------------------------
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
do $$ begin
  assert (select count(*) from public.missions) = 1, 'A doit voir 1 mission';
  assert (select count(*) from public.properties) = 1, 'A doit voir 1 logement';
  assert (select name from public.properties) = 'Studio Centre';
  assert (select count(*) from public.bookings) = 1, 'A doit voir 1 réservation';
  assert (select count(*) from public.profiles) = 1, 'A ne doit voir que son profil';
  assert not public.is_admin(), 'A ne doit pas être admin';
end $$;

-- A ne peut pas créer de logement.
do $$ begin
  begin
    insert into public.properties (name) values ('Pirate');
    raise exception 'ÉCHEC: A a pu créer un logement';
  exception when insufficient_privilege then null; -- attendu (violation RLS)
  end;
end $$;

-- A peut passer sa mission en « terminée » + compte rendu ; completed_at est rempli.
update public.missions set status = 'done', report = 'RAS'
  where id = '30000000-0000-0000-0000-000000000001';
do $$ begin
  assert (select completed_at is not null from public.missions where id = '30000000-0000-0000-0000-000000000001'),
    'completed_at doit être rempli';
end $$;

-- A ne peut pas toucher la mission de B (0 ligne affectée, invisible).
do $$
declare n int;
begin
  update public.missions set report = 'hack' where id = '30000000-0000-0000-0000-000000000002';
  get diagnostics n = row_count;
  assert n = 0, 'A a modifié la mission de B';
end $$;

-- A ne peut pas se réattribuer / déplacer / activer le partage.
do $$ begin
  begin
    update public.missions set share_enabled = true where id = '30000000-0000-0000-0000-000000000001';
    raise exception 'ÉCHEC: A a activé le partage';
  exception when raise_exception then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
  end;
end $$;

-- A ne peut pas se promouvoir admin.
do $$ begin
  begin
    update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000c1';
    raise exception 'ÉCHEC: A s''est promu admin';
  exception when raise_exception then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
  end;
end $$;

-- A peut modifier son nom.
update public.profiles set full_name = 'Alice' where id = '00000000-0000-0000-0000-0000000000c1';

-- Média : A peut en ajouter sur sa mission ; l'horodatage client est ignoré.
insert into public.mission_media (mission_id, kind, storage_path, uploaded_at, uploaded_by)
  values ('30000000-0000-0000-0000-000000000001', 'photo', 'm1/a.jpg', '2000-01-01', '00000000-0000-0000-0000-0000000000c2');
do $$ begin
  assert (select uploaded_at > '2020-01-01' from public.mission_media where storage_path = 'm1/a.jpg'),
    'uploaded_at doit être forcé par le serveur';
  assert (select uploaded_by = '00000000-0000-0000-0000-0000000000c1' from public.mission_media where storage_path = 'm1/a.jpg'),
    'uploaded_by doit être forcé par le serveur';
end $$;

-- … mais pas sur la mission de B.
do $$ begin
  begin
    insert into public.mission_media (mission_id, kind, storage_path)
      values ('30000000-0000-0000-0000-000000000002', 'photo', 'm2/x.jpg');
    raise exception 'ÉCHEC: A a ajouté un média chez B';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Mission terminée => A ne peut plus supprimer ses médias (preuve figée).
do $$
declare n int;
begin
  delete from public.mission_media where storage_path = 'm1/a.jpg';
  get diagnostics n = row_count;
  assert n = 0, 'A a supprimé une preuve d''une mission terminée';
end $$;
commit;

-- ---------------------------------------------------------------------------
-- Admin : voit tout, peut tout modifier, peut changer un rôle.
-- ---------------------------------------------------------------------------
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  assert public.is_admin(), 'admin non reconnu';
  -- (les 2 résas ont aussi créé leur mission auto, cf. 40_missions_auto_test)
  assert (select count(*) from public.missions where not auto_created) = 2;
  assert (select count(*) from public.missions where auto_created) = 2;
  assert (select count(*) from public.properties) = 2;
  assert (select count(*) from public.profiles) = 3;
  assert (select count(*) from public.mission_media) = 1;
end $$;
update public.missions set share_enabled = true where id = '30000000-0000-0000-0000-000000000001';
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000c2';
insert into public.properties (name) values ('Nouveau');
do $$ begin
  assert (select count(*) from public.properties) = 3;
  assert (select length(share_token) = 32 from public.missions where id = '30000000-0000-0000-0000-000000000001');
end $$;
rollback;

-- Contrainte : départ après arrivée.
do $$ begin
  begin
    insert into public.bookings (property_id, check_in, check_out)
      values ('10000000-0000-0000-0000-000000000001', '2026-12-05', '2026-12-05');
    raise exception 'ÉCHEC: dates invalides acceptées';
  exception when check_violation then null;
  end;
end $$;
