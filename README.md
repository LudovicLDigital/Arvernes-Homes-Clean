# Arvernes Homes Clean

Application web (PWA, installable sur iPhone) pour gérer des locations courte durée
en remplacement d'une partie de SuperHote : logements, réservations Airbnb / Booking /
directes, missions des prestataires ménage avec photos et vidéos horodatées.

> Architecture, choix techniques et points critiques : voir [ARCHITECTURE.md](./ARCHITECTURE.md).

## Environnements

| Environnement | Branche   | URL                                   | Base Supabase          |
|---------------|-----------|---------------------------------------|------------------------|
| Production    | `main`    | `https://<projet>.pages.dev`          | projet `ahc-prod`      |
| Staging       | `staging` | `https://staging.<projet>.pages.dev`  | projet `ahc-staging`   |

(URLs exactes à compléter une fois Cloudflare Pages branché.)

## Lancer en local

```bash
npm install
cp .env.example .env.local   # puis remplir avec l'URL et la clé anon Supabase
npm run dev                  # http://localhost:5173
```

## Variables d'environnement

| Variable                 | Où la trouver                                   | Secrète ? |
|--------------------------|-------------------------------------------------|-----------|
| `VITE_SUPABASE_URL`      | Supabase › Project Settings › API › Project URL | Non       |
| `VITE_SUPABASE_ANON_KEY` | Supabase › Project Settings › API › `anon` key  | Non (publique par conception, la sécurité est dans la RLS) |

Variables **côté serveur** (fonctions Cloudflare du dossier `functions/`), à saisir dans
Cloudflare Pages › Settings › Variables and Secrets, type **Secret** :

| Variable                    | Où la trouver / quoi mettre                                   |
|-----------------------------|---------------------------------------------------------------|
| `SUPABASE_URL`              | Même valeur que `VITE_SUPABASE_URL`                           |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase › Project Settings › API › `service_role` key (**secrète**) |
| `CRON_SECRET`               | Une longue chaîne aléatoire inventée (sert à la synchro automatique) |

La clé `service_role` ne doit **jamais** apparaître dans ce repo ni dans le front.
En local, ces variables vont dans `.dev.vars` (ignoré par Git) pour `npx wrangler pages dev dist`.

## Commandes

| Commande          | Rôle                                                            |
|-------------------|-----------------------------------------------------------------|
| `npm run dev`     | Serveur de dev                                                  |
| `npm run build`   | Vérification TypeScript + build de production dans `dist/`      |
| `npm run lint`    | Lint (oxlint)                                                   |
| `npm test`        | Tests unitaires (Vitest)                                        |
| `npm run test:db` | Tests SQL des migrations et des droits (RLS), Postgres requis   |

`npm run test:db` utilise les variables standard `PGHOST`, `PGPORT`, `PGUSER`
(ex. `PGHOST=localhost PGUSER=postgres npm run test:db`). La CI GitHub le lance
automatiquement avec un Postgres jetable.

## Mise en place initiale (une seule fois par environnement)

### 1. Supabase (gratuit)

1. Créer un projet sur <https://supabase.com> (région Europe, ex. Paris/Francfort).
2. **SQL Editor** › coller puis exécuter, dans l'ordre, chaque fichier de `supabase/migrations/`.
3. **Authentication › Providers › Email** : désactiver « Allow new users to sign up »
   (seul le manager crée les comptes) et désactiver « Confirm email ».
4. **Authentication › URL Configuration** : `Site URL` = URL de l'app (prod ou staging).
5. Créer ton compte : **Authentication › Users › Add user › Create new user**
   (e-mail + mot de passe, « Auto confirm user » coché).
6. Te passer admin : **SQL Editor** :
   ```sql
   update public.profiles set role = 'admin'
   where id = (select id from auth.users where email = 'TON_EMAIL');
   ```

### 2. Cloudflare Pages (gratuit, usage commercial autorisé)

1. Cloudflare › Workers & Pages › Create › Pages › Connect to Git › ce repo.
2. Build command : `npm run build` — Output directory : `dist` — Branche de prod : `main`.
3. Settings › Environment variables : renseigner les 2 variables `VITE_…`
   - **Production** → projet Supabase prod ;
   - **Preview** → projet Supabase staging (utilisé par la branche `staging`).
4. Settings › Builds › Preview branches : inclure `staging`.

### 3. Synchronisation automatique Airbnb / Booking (toutes les 30 min)

Dans Supabase › **SQL Editor**, en remplaçant l'URL du site et le `CRON_SECRET` :

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'sync-ical',
  '*/30 * * * *',
  $$ select net.http_post(
       url := 'https://TON-SITE.pages.dev/api/sync-ical',
       headers := '{"Content-Type": "application/json", "x-cron-secret": "TON_CRON_SECRET"}'::jsonb,
       body := '{}'::jsonb
     ) $$
);
```

`pg_cron` (tâches planifiées) et `pg_net` (requêtes HTTP depuis la base) sont inclus
dans le plan gratuit. Pour arrêter : `select cron.unschedule('sync-ical');`

## Relier un logement à Airbnb / Booking

1. **Import** (Airbnb/Booking → app) :
   - Airbnb : Annonce › Disponibilités › Synchroniser les calendriers › **Exporter le calendrier** → copier le lien.
   - Booking : Extranet › Tarifs et disponibilités › Synchroniser les calendriers › **Exporter** → copier le lien.
   - Coller chaque lien dans la fiche du logement (Logements › Modifier).
2. **Export** (app → Airbnb/Booking, pour bloquer les réservations directes) :
   dans Logements › Modifier, « Copier le lien pour Airbnb » puis le coller dans
   Airbnb › Importer un calendrier ; idem pour Booking.
3. **Ménage automatique** : dans Logements › Modifier, choisir le **prestataire par défaut** et l'**heure du
   ménage**. Chaque réservation créera alors sa mission de ménage, déjà attribuée.

## Ajouter une personne de l'équipe

Dashboard Supabase › Authentication › Users › **Add user** (e-mail + mot de passe
provisoire, « Auto confirm user »). Elle apparaît dans l'onglet **Équipe** comme
prestataire ; tu peux la passer manager depuis l'app. Elle pourra changer son mot
de passe dans **Profil**.

## Workflow Git

- `feat/<nom>` depuis `main` → mergée dans `staging` (déploiement staging) → PR vers `main`.
- Seul Ludovic merge dans `main` (production).
- Commits en français : `feat: …`, `fix: …`, `docs: …`, `chore: …`.
