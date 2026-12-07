-- Tests de la migration « Drive voyageur ».
-- Réutilise les données de 10_rls_test.sql : mission 3…02 → prestataire B (c2).

-- Le dossier Drive d'un logement doit ressembler à un identifiant Drive.
do $$ begin
  begin
    update public.properties set drive_folder_id = 'pas bon!' where id = '10000000-0000-0000-0000-000000000002';
    raise exception 'ÉCHEC: identifiant de dossier invalide accepté';
  exception when check_violation then null;
  end;
end $$;
update public.properties set drive_folder_id = '1rBEdznFEFQUelnROexnqGJlJALn4f8Yy' where id = '10000000-0000-0000-0000-000000000002';

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c2';
-- B ne peut pas enregistrer lui-même un média « drive » (il pourrait viser n'importe quel fichier du Drive).
do $$ begin
  begin
    insert into public.mission_media (mission_id, kind, storage, storage_path)
      values ('30000000-0000-0000-0000-000000000002', 'video', 'drive', 'idDeFichierQuelconque');
    raise exception 'ÉCHEC: média drive créé par un prestataire';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.mission_media (mission_id, kind, storage_path, drive_folder_id)
      values ('30000000-0000-0000-0000-000000000002', 'video', '30000000-0000-0000-0000-000000000002/v.mp4', 'xxxxxxxxxxxx');
    raise exception 'ÉCHEC: dossier drive posé par un prestataire';
  exception when insufficient_privilege then null;
  end;
end $$;
-- Un média Supabase classique reste possible (stockage par défaut).
insert into public.mission_media (mission_id, kind, storage_path)
  values ('30000000-0000-0000-0000-000000000002', 'photo', '30000000-0000-0000-0000-000000000002/p.jpg');
do $$ begin
  assert (select storage from public.mission_media where storage_path = '30000000-0000-0000-0000-000000000002/p.jpg') = 'supabase',
    'stockage par défaut = supabase';
end $$;
rollback;

-- Le serveur (pas d'utilisateur, clé service_role) peut enregistrer un média Drive
-- en indiquant l'auteur.
insert into public.mission_media (mission_id, kind, storage, storage_path, drive_folder_id, uploaded_by)
  values ('30000000-0000-0000-0000-000000000002', 'video', 'drive', 'fichierDrive123', '1rBEdznFEFQUelnROexnqGJlJALn4f8Yy',
          '00000000-0000-0000-0000-0000000000c2');
do $$ begin
  assert (select uploaded_by from public.mission_media where storage_path = 'fichierDrive123') = '00000000-0000-0000-0000-0000000000c2',
    'auteur conservé pour un envoi serveur';
end $$;

-- B voit ce média (lecture inchangée) mais ne peut pas le transformer.
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c2';
do $$ begin
  assert (select count(*) from public.mission_media where storage = 'drive') = 1, 'B doit voir son média drive';
end $$;
rollback;
