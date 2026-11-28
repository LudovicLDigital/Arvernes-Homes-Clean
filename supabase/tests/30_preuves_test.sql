-- Tests des droits sur le stockage des photos / vidéos.
-- Réutilise les données de 10_rls_test.sql : mission 3…01 → prestataire A (terminée), 3…02 → B.
update public.missions set status = 'in_progress' where id = '30000000-0000-0000-0000-000000000001';

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
-- A peut déposer dans le dossier de sa mission.
insert into storage.objects (bucket_id, name) values ('mission-media', '30000000-0000-0000-0000-000000000001/a.jpg');
-- … pas dans celui de B, ni avec un chemin invalide.
do $$ begin
  begin
    insert into storage.objects (bucket_id, name) values ('mission-media', '30000000-0000-0000-0000-000000000002/x.jpg');
    raise exception 'ÉCHEC: A a déposé chez B';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects (bucket_id, name) values ('mission-media', 'pas-un-uuid/x.jpg');
    raise exception 'ÉCHEC: chemin invalide accepté';
  exception when insufficient_privilege then null;
  end;
end $$;
do $$ begin
  assert (select count(*) from storage.objects) = 1, 'A doit voir son seul fichier';
end $$;
commit;

-- Fichier de B, déposé en superuser.
insert into storage.objects (bucket_id, name, owner)
  values ('mission-media', '30000000-0000-0000-0000-000000000002/b.jpg', '00000000-0000-0000-0000-0000000000c2');

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
do $$ begin
  assert (select count(*) from storage.objects where name like '30000000-0000-0000-0000-000000000002/%') = 0,
    'A voit les fichiers de B';
end $$;
-- Mission terminée => suppression impossible.
update public.missions set status = 'done' where id = '30000000-0000-0000-0000-000000000001';
do $$
declare n int;
begin
  delete from storage.objects where name = '30000000-0000-0000-0000-000000000001/a.jpg';
  get diagnostics n = row_count;
  assert n = 0, 'A a supprimé une preuve d''une mission terminée';
end $$;
commit;

begin;
set local role anon;
do $$ begin
  assert (select count(*) from storage.objects) = 0, 'anon voit des fichiers';
end $$;
rollback;

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  assert (select count(*) from storage.objects) = 2, 'admin doit tout voir';
end $$;
rollback;
