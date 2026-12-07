-- =============================================================================
-- Migration « Drive voyageur » : un média de mission peut être stocké soit dans
-- Supabase Storage (comme avant), soit dans le dossier Google Drive partagé
-- avec les voyageurs du logement.
--
-- Pour un média Drive, `storage_path` contient l'identifiant du fichier Drive
-- et `drive_folder_id` le dossier où il a été déposé (sert au nettoyage
-- automatique des anciens fichiers, dossier par dossier).
-- =============================================================================

-- Dossier Google Drive « voyageurs » du logement (identifiant extrait de l'URL
-- du dossier). Null = pas de Drive pour ce logement : seul Supabase est proposé.
alter table public.properties
  add column drive_folder_id text
    check (drive_folder_id is null or drive_folder_id ~ '^[A-Za-z0-9_-]{10,}$');

create type public.media_storage as enum ('supabase', 'drive');

alter table public.mission_media
  add column storage public.media_storage not null default 'supabase',
  add column drive_folder_id text;

create index mission_media_drive_folder_idx on public.mission_media (drive_folder_id, uploaded_at)
  where storage = 'drive';

-- Seul le serveur (fonction /api/drive-media, clé service_role) peut créer ou
-- modifier une ligne « drive ». Sinon un prestataire pourrait enregistrer
-- l'identifiant de N'IMPORTE QUEL fichier du Drive du manager, puis le faire
-- mettre à la corbeille en « supprimant » ce média.
create function public.guard_media_storage()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is null then
    return new; -- serveur (service_role) ou éditeur SQL : de confiance
  end if;
  if tg_op = 'INSERT' then
    if new.storage <> 'supabase' or new.drive_folder_id is not null then
      raise exception 'Les médias Google Drive sont enregistrés uniquement par le serveur'
        using errcode = 'insufficient_privilege';
    end if;
  elsif new.storage is distinct from old.storage
     or new.storage_path is distinct from old.storage_path
     or new.drive_folder_id is distinct from old.drive_folder_id then
    -- En modification (admin) : on peut changer la légende, pas l'emplacement du fichier.
    raise exception 'Emplacement d''un média non modifiable' using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;

create trigger mission_media_guard_storage before insert or update on public.mission_media
  for each row execute function public.guard_media_storage();
