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
 └─ Functions (dossier functions/, petites fonctions serveur, clé service_role) :
     ├─ POST /api/sync-ical    : importe les flux iCal Airbnb / Booking
     ├─ POST|DELETE /api/drive-media : envoi / suppression de médias dans Google Drive
     └─ GET  /ical/<jeton>.ics : exporte les réservations d'un logement en iCal

Supabase pg_cron ──toutes les 30 min──▶ POST /api/sync-ical (en-tête x-cron-secret)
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
| Cloudflare Pages Functions | Petites fonctions serveur déployées automatiquement avec le site (même repo, même push). Nécessaires car le navigateur ne peut pas lire les flux iCal Airbnb/Booking (CORS) et ne doit pas avoir la clé `service_role`. |
| Synchro par **iCal** | Les API officielles Airbnb / Booking sont réservées aux partenaires agréés. L'iCal est gratuit, mais ne donne que les **dates** (pas de nom de voyageur ni de prix) et se met à jour avec 30 min à 2 h de retard côté plateformes. |
| pg_cron + pg_net (Supabase) | Déclenche la synchro toutes les 30 min sans service supplémentaire (Cloudflare Pages n'a pas de tâches planifiées). |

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

## Synchronisation iCal

- **Import** (`functions/api/sync-ical.ts` + `src/lib/ical.ts`) : pour chaque logement et chaque flux,
  les événements sont rapprochés par leur `UID` : création, mise à jour des dates, et passage en
  « annulée » des réservations **à venir** qui ont disparu du flux. Les blocages manuels Airbnb
  (« Not available ») sont ignorés. Booking ne distingue pas blocage et réservation : tout est importé.
- Les champs saisis dans l'app (nom du voyageur, nb de personnes, notes) ne sont jamais écrasés.
  Les dates et le statut d'une résa importée sont verrouillés en base (trigger `guard_imported_booking`).
- **Export** (`functions/ical/[file].ts`) : URL secrète par logement ; `?exclude=airbnb` pour le lien
  donné à Airbnb (il ne réimporte pas ses propres résas), idem Booking. Seulement des dates, aucun nom.

## Missions

- Créées par l'admin depuis l'onglet Missions ou depuis une réservation
  (« Créer une mission pour ce séjour » : logement + séjour pré-remplis, jour du départ à 11h).
- Cycle : **À faire → En cours → Terminée** (avec compte rendu). Un admin peut rouvrir.
- Le prestataire ne voit que ses missions ; l'écran lui montre adresse (lien Plans), notes du logement
  (codes d'accès…), dates du séjour, nb de voyageurs et consignes.
- Mission non attribuée = signalée en rouge dans la liste admin.

## Photos / vidéos et lien voyageur

- Stockage : **Supabase Storage**, bucket privé `mission-media`, un dossier par mission
  (`<mission_id>/<uuid>.jpg`). Les droits sur les fichiers suivent ceux des missions
  (policies sur `storage.objects`, testées dans `supabase/tests/30_preuves_test.sql`).
- **Photos** réduites à 1600 px en JPEG (~300 Ko) dans le navigateur avant envoi, avec un
  **bandeau incrusté** « logement · date heure » (`src/features/media/imageProcessing.ts`).
- **Vidéos** envoyées telles quelles, 50 Mo max par fichier (limite du plan gratuit) ≈ 30-45 s en 1080p.
- **Horodatage qui fait foi** : `mission_media.uploaded_at`, posé par le serveur (non modifiable).
- **Lien voyageur** : `/etat-des-lieux/<share_token>` (fonction `functions/etat-des-lieux/[token].ts`),
  page HTML publique, non indexée, active seulement si l'admin l'a activée. Les fichiers restent
  privés : la page génère des URL temporaires (6 h) à chaque ouverture.

## Google Drive voyageurs

- Chaque logement peut avoir un **dossier Drive « voyageurs »** (`properties.drive_folder_id`,
  saisi en collant l'URL du dossier). S'il existe, l'écran mission propose un sélecteur
  **Drive voyageur / Dans l'app** (dernier choix mémorisé sur l'appareil).
- Envoi Drive : le navigateur envoie le fichier à `functions/api/drive-media.ts`, qui le relaie
  en flux vers l'API Drive (envoi « resumable ») avec le compte Google du manager (OAuth,
  refresh token en secret Cloudflare), puis crée la ligne `mission_media` (`storage = 'drive'`,
  `storage_path` = id du fichier Drive, `drive_folder_id` = dossier).
- **Nom du fichier** = date et heure d'envoi, heure de Paris (`2026-12-07 18h42.mp4`).
- **Nettoyage à chaque envoi** (`pickDriveFilesToDelete` dans `src/features/media/driveRules.ts`,
  testé), sur les fichiers envoyés par l'app dans le même dossier :
  1. les fichiers de la mission en cours ne sont jamais supprimés ;
  2. la mission précédente (dernier envoi le plus récent) est gardée en entier ;
  3. l'avant-dernière mission et les plus anciennes : fichiers de plus de **10 jours** supprimés ;
  4. au plus **2 vidéos** des missions précédentes sont gardées (les plus anciennes partent d'abord).
  Les fichiers vont dans la **corbeille Drive** (récupérables 30 jours), pas en suppression définitive.
  Les fichiers déposés à la main dans le dossier ne sont **jamais** touchés.
- Photos : même traitement qu'avant (réduction + bandeau horodaté). Vidéos : 95 Mo max vers Drive
  (le fichier transite par Cloudflare, corps de requête limité à 100 Mo), 50 Mo vers Supabase.
- Le lien « état des lieux » affiche les médias Drive par leur vignette avec un lien vers Drive.

## Calendrier

- Onglet d'accueil de l'admin. Vues **Jour / Semaine / Mois**, tous les logements d'un coup
  (filtre optionnel). Vue, date et filtre sont dans l'URL (`?vue=mois&date=…&logement=…`).
- Semaine / Mois : frise « une ligne par logement » ; séjours en barres du milieu du jour d'arrivée
  au milieu du jour de départ (comme Airbnb), empilées si elles se chevauchent ; missions en pastilles.
  En vue Mois, la frise défile horizontalement avec la colonne des logements fixe.
- Jour : par logement, départs / arrivées / séjours en cours et missions avec heure et prestataire.
- Calculs dans `src/features/calendar/calendarUtils.ts` (testés) ; dates manipulées sans fuseau.

## Points critiques

1. **Règles RLS** (`supabase/migrations/*_socle.sql`) : une policy trop large expose toutes les
   données aux prestataires. Toute modification doit passer `npm run test:db`
   (`supabase/tests/10_rls_test.sql` vérifie chaque cas).
2. **Promotion admin** : tout nouveau compte est `cleaner`. Le premier admin est promu à la main en SQL (README).
   Si l'inscription publique n'est pas désactivée dans Supabase, n'importe qui peut créer un compte
   prestataire (il ne verrait rien sans mission, mais c'est à éviter).
3. **Types `src/types/database.ts`** écrits à la main : à tenir synchronisés avec les migrations
   (ou régénérer via `supabase gen types`).
4. **Synchro iCal** : si un flux renvoie une erreur ou autre chose que de l'iCal, la synchro de ce
   flux est abandonnée sans rien modifier (sinon toutes les résas futures seraient « annulées »).
   L'erreur s'affiche sur le logement. Si Airbnb/Booking changent leur format, c'est `src/lib/ical.ts`
   qui casse (couvert par `src/lib/ical.test.ts`).
5. **Fonctions serveur** = clé `service_role` (contourne la RLS) : chaque fonction vérifie l'appelant
   (`requireAdminOrCron`) ou un jeton secret. Toute nouvelle fonction doit faire de même.
6. **Notes du logement visibles par le prestataire** : la RLS donne accès à la ligne `properties` entière
   pour les logements où il a une mission, y compris les liens iCal. Risque faible (des dates seulement),
   à cloisonner dans une table séparée si l'app est commercialisée.
7. **Quota de stockage (1 Go)** : surtout consommé par les vidéos. Surveiller Supabase › Storage.
   Pistes si ça sature : passer les fichiers sur Cloudflare R2 (10 Go gratuits), ou purger les médias
   des missions de plus de N mois.
8. **Google Drive** (`functions/api/drive-media.ts`) : la fonction a un accès **complet** au Drive du
   manager. Seul le serveur peut créer une ligne `storage = 'drive'` (trigger `guard_media_storage`,
   testé dans `supabase/tests/40_drive_test.sql`) : sinon un prestataire pourrait faire mettre à la
   corbeille n'importe quel fichier du Drive. Les droits d'envoi / suppression sont revérifiés dans la
   fonction. Si le refresh token est révoqué ou si l'appli Google est restée en mode « Test »
   (expiration 7 jours), les envois Drive échouent avec une erreur visible ; l'envoi « Dans l'app » reste possible.
9. **Migrations appliquées à la main** (SQL Editor) pour l'instant : penser à les jouer sur staging
   puis sur prod au moment du merge.

## Limites des offres gratuites

| Service | Limite | Impact |
|---|---|---|
| Supabase Free | 500 Mo de base, 1 Go de Storage, 5 Go de bande passante/mois, 2 projets | Le stockage des vidéos sera le premier poste à saturer → compression côté client (PR « preuves »). |
| Supabase Free | Projet **mis en pause après 7 jours sans activité** | Si personne n'utilise l'app une semaine, il faut la relancer depuis le dashboard. |
| Supabase Free | E-mails d'auth très limités (quelques-uns par heure) | D'où les mots de passe créés par le manager plutôt que des invitations. |
| Cloudflare Pages Free | 500 builds/mois | Large pour ce projet. |
| Cloudflare Functions Free | Corps de requête 100 Mo max | Limite les vidéos envoyées vers Drive à 95 Mo. |
| Google Drive (compte gratuit) | 15 Go partagés avec Gmail et Photos | Le nettoyage automatique et la corbeille (vidée après 30 jours) limitent l'usage. |
| Cloudflare Functions Free | 100 000 requêtes/jour | Synchro toutes les 30 min = 48/jour + appels Airbnb/Booking à l'export : très large. |

## Feuille de route

1. **Socle** : projet, connexion, rôles, modèle de données, onglets.
2. Logements + import iCal Airbnb / Booking + réservations manuelles.
3. Missions (réservation + logement + prestataire).
4. Photos / vidéos horodatées + lien partageable au voyageur.
5. Calendrier jour / semaine / mois multi-logements.
6. (Phase 2) Notifications push à chaque réservation.
