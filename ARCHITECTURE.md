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

- **Ménage automatique** : chaque réservation confirmée à venir (iCal ou saisie à la main) crée sa
  mission de ménage le jour du départ, à l'heure réglée sur le logement (11h par défaut, heure de Paris),
  attribuée au **prestataire par défaut** du logement, sinon « À attribuer ». Tout se fait en base
  (triggers de `20261129000000_missions_auto.sql`), donc ça marche pour la synchro comme pour l'app :
  - résa annulée ou supprimée → la mission auto encore « À faire » est supprimée ; reconfirmée → recréée ;
  - date de départ modifiée → la mission suit ;
  - prestataire par défaut / heure changés sur le logement → répercutés sur les missions auto à venir
    encore « À faire » (une attribution faite à la main n'est pas écrasée) ;
  - une mission commencée ou terminée n'est jamais modifiée automatiquement ;
  - une seule mission auto par résa (index unique), les résas passées n'en créent pas.
- Missions supplémentaires créées par l'admin depuis l'onglet Missions ou depuis une réservation
  (« Créer une mission pour ce séjour » : logement + séjour pré-remplis, jour du départ à 11h).
- **Nombre de voyageurs** : iCal ne le donne pas. L'admin le saisit sur la réservation ; il s'affiche
  en gros sur la mission (« 4 voyageurs ») et dans les listes (« · 4 pers. »). S'il manque, la mission
  propose à l'admin un lien « Renseigner le nombre de voyageurs ».
- Cycle : **À faire → En cours → Terminée** (avec compte rendu). Un admin peut rouvrir.
- Le prestataire ne voit que ses missions ; l'écran lui montre adresse (lien Plans), notes du logement
  (codes d'accès…), dates du séjour, nb de voyageurs et consignes.
- Mission « À attribuer » = signalée en rouge dans la liste admin.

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
8. **Migrations appliquées à la main** (SQL Editor) pour l'instant : penser à les jouer sur staging
   puis sur prod au moment du merge.

## Limites des offres gratuites

| Service | Limite | Impact |
|---|---|---|
| Supabase Free | 500 Mo de base, 1 Go de Storage, 5 Go de bande passante/mois, 2 projets | Le stockage des vidéos sera le premier poste à saturer → compression côté client (PR « preuves »). |
| Supabase Free | Projet **mis en pause après 7 jours sans activité** | Si personne n'utilise l'app une semaine, il faut la relancer depuis le dashboard. |
| Supabase Free | E-mails d'auth très limités (quelques-uns par heure) | D'où les mots de passe créés par le manager plutôt que des invitations. |
| Cloudflare Pages Free | 500 builds/mois | Large pour ce projet. |
| Cloudflare Functions Free | 100 000 requêtes/jour | Synchro toutes les 30 min = 48/jour + appels Airbnb/Booking à l'export : très large. |

## Feuille de route

1. **Socle** : projet, connexion, rôles, modèle de données, onglets.
2. Logements + import iCal Airbnb / Booking + réservations manuelles.
3. Missions (réservation + logement + prestataire).
4. Photos / vidéos horodatées + lien partageable au voyageur.
5. Calendrier jour / semaine / mois multi-logements.
6. (Phase 2) Notifications push à chaque réservation.
