-- =============================================================================
-- Imite le minimum de l'environnement Supabase dans un Postgres « nu »
-- pour pouvoir tester les migrations + la RLS sans Docker.
-- NE PAS exécuter sur un vrai projet Supabase (tout ceci y existe déjà).
-- =============================================================================
-- Les rôles sont globaux au serveur : on ne les crée que s'ils manquent.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;

create schema extensions;
create extension pgcrypto schema extensions;

create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb default '{}'::jsonb
);
-- Supabase lit l'utilisateur courant dans le JWT ; ici dans un réglage de session.
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth, extensions to anon, authenticated;

-- Supabase donne ces droits par défaut sur public ; la RLS fait le tri.
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
