-- =============================================================================
-- Migration « preuves » : espace de stockage des photos / vidéos de mission.
--
-- Fichiers rangés par mission : « <mission_id>/<uuid>.<ext> ».
-- Le dossier (1er segment du chemin) sert à vérifier les droits.
-- Bucket PRIVÉ : aucun fichier n'est accessible sans être connecté
-- (ou sans passer par le lien voyageur, qui génère des URL temporaires côté serveur).
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'mission-media',
  'mission-media',
  false,
  50 * 1024 * 1024, -- 50 Mo max par fichier (limite du plan gratuit Supabase)
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'video/mp4', 'video/quicktime', 'video/webm']
)
on conflict (id) do nothing;

-- Mission correspondant au chemin d'un fichier (null si chemin invalide).
create function public.media_mission_id(object_name text)
returns uuid
language plpgsql
immutable
as $$
begin
  return ((storage.foldername(object_name))[1])::uuid;
exception when others then
  return null;
end;
$$;

-- Admin : tout sur le bucket.
create policy media_files_admin on storage.objects for all to authenticated
  using (bucket_id = 'mission-media' and public.is_admin())
  with check (bucket_id = 'mission-media' and public.is_admin());

-- Prestataire : lire et déposer dans le dossier de SES missions…
create policy media_files_cleaner_select on storage.objects for select to authenticated
  using (bucket_id = 'mission-media' and public.is_my_mission(public.media_mission_id(name)));
create policy media_files_cleaner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'mission-media' and public.is_my_mission(public.media_mission_id(name)));

-- … et supprimer ses propres fichiers tant que la mission n'est pas terminée.
create policy media_files_cleaner_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'mission-media'
    and owner = auth.uid()
    and exists (
      select 1 from public.missions m
      where m.id = public.media_mission_id(name) and m.assignee_id = auth.uid() and m.status <> 'done'
    )
  );
