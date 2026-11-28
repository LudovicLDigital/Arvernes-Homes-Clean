# Architecture

## Vue d'ensemble

```
iPhone / navigateur (PWA React)
        │  HTTPS, clé publique « anon » + jeton de l'utilisateur connecté
        ▼
Supabase (gratuit)
 ├─ Auth      : comptes e-mail / mot de passe
 ├─ Postgres  : données + règles d'accès RLS (la vraie sécurité)
 └─ Storage   : photos / vidéos des missions (PR « preuves »)

Cloudflare Pages : héberge les fichiers statiques de l'app (main = prod, staging = staging)
```

Il n'y a **pas de serveur applicatif** : le front parle directement à Supabase.
Toute règle « qui a le droit de voir / modifier quoi » est donc écrite en SQL
dans `supabase/migrations/` et testée dans `supabase/tests/`.

## Choix techniques

| Choix | Pourquoi |
|---|---|
| React + TypeScript + Vite | Stack par défaut, proche de React Native. |
| Tailwind CSS v4 | Design system commun. v4 se configure dans le CSS (`@theme` dans `src/index.css`), plus de `tailwind.config.js`. |
| PWA (`vite-plugin-pwa`) | Installable sur l'écran d'accueil iPhone, pas d'App Store. |
| React Router v7 (`react-router`) | Navigation entre onglets. En v7 le paquet `react-router-dom` est fusionné dans `react-router`. |
| Supabase | Postgres + Auth + Storage gratuits, multi-utilisateurs. |
| Auth e-mail + mot de passe | Un « lien magique » s'ouvrirait dans Safari et pas dans la PWA installée sur iPhone ; et le plan gratuit limite fortement l'envoi d'e-mails. |
| Comptes créés par le manager (inscription publique désactivée) | Personne d'extérieur ne peut se créer un compte. |
| oxlint | Linter fourni par le gabarit Vite actuel, beaucoup plus rapide qu'ESLint. |
| Vitest | Tests unitaires, même config que Vite. |
| Cloudflare Pages | Gratuit **et** usage commercial autorisé (contrairement à Vercel Hobby). |

## Modèle de données

```
auth.users ──1:1── profiles (role: admin | cleaner)
                       │
properties ──1:n── bookings (source: airbnb | booking | manual | other)
     │                 │
     └──1:n── missions ┘ (booking_id optionnel, assignee_id → profiles)
                 │
                 └──1:n── mission_media (photo | video, horodatée)
```

- `bookings.external_uid` + `(property_id, source)` unique : évite les doublons lors des imports iCal.
- `missions.share_token` : jeton aléatoire (128 bits) pour le lien public « état des lieux » du voyageur,
  désactivé par défaut (`share_enabled`).
- `mission_media.uploaded_at` : heure **serveur**, forcée par trigger → c'est l'horodatage qui fait foi.
  `taken_at` (heure de prise de vue lue sur l'appareil) est indicatif.

## Rôles et droits (RLS)

| Table | Admin (manager) | Prestataire (cleaner) | Non connecté |
|---|---|---|---|
| profiles | tout | lire / modifier **son** profil (pas son rôle) | rien |
| properties | tout | lire les logements où il a une mission | rien |
| bookings | tout | lire les réservations liées à ses missions | rien |
| missions | tout | lire ses missions ; modifier **seulement** `status` et `report` | rien |
| mission_media | tout | lire / ajouter sur ses missions ; supprimer ses propres médias tant que la mission n'est pas terminée | rien |

La RLS choisit les **lignes** ; des triggers verrouillent les **colonnes**
(`guard_profile_role`, `guard_mission_update`).
Les appels sans utilisateur (éditeur SQL du dashboard, futures fonctions serveur avec la clé
`service_role`) sont considérés de confiance (`is_privileged()`).

Les gardes de route côté front (`RequireRole`) ne servent qu'à l'affichage : **elles ne protègent rien**.

## Points critiques

1. **Règles RLS** (`supabase/migrations/*_socle.sql`) : une policy trop large expose toutes les
   données aux prestataires. Toute modification doit passer `npm run test:db`
   (`supabase/tests/10_rls_test.sql` vérifie chaque cas).
2. **Promotion admin** : tout nouveau compte est `cleaner`. Le premier admin est promu à la main en SQL (README).
   Si l'inscription publique n'est pas désactivée dans Supabase, n'importe qui peut créer un compte
   prestataire (il ne verrait rien sans mission, mais c'est à éviter).
3. **Types `src/types/database.ts`** écrits à la main : à tenir synchronisés avec les migrations
   (ou régénérer via `supabase gen types`).
4. **Migrations appliquées à la main** (SQL Editor) pour l'instant : penser à les jouer sur staging
   puis sur prod au moment du merge.

## Limites des offres gratuites

| Service | Limite | Impact |
|---|---|---|
| Supabase Free | 500 Mo de base, 1 Go de Storage, 5 Go de bande passante/mois, 2 projets | Le stockage des vidéos sera le premier poste à saturer → compression côté client (PR « preuves »). |
| Supabase Free | Projet **mis en pause après 7 jours sans activité** | Si personne n'utilise l'app une semaine, il faut la relancer depuis le dashboard. |
| Supabase Free | E-mails d'auth très limités (quelques-uns par heure) | D'où les mots de passe créés par le manager plutôt que des invitations. |
| Cloudflare Pages Free | 500 builds/mois | Large pour ce projet. |

## Feuille de route

1. **Socle** (cette PR) : projet, connexion, rôles, modèle de données, onglets.
2. Logements + import iCal Airbnb / Booking + réservations manuelles.
3. Missions (réservation + logement + prestataire).
4. Photos / vidéos horodatées + lien partageable au voyageur.
5. Calendrier jour / semaine / mois multi-logements.
6. (Phase 2) Notifications push à chaque réservation.
