# Architecture technique — Stylist

> Statut : **proposition v1, en attente de validation**. Les hypothèses sont marquées **[H]**.

## 1. Contraintes de départ

- Hébergement sur un PC Linux personnel, 16 Go de RAM, GPU inconnu.
- Accès depuis un téléphone et un ordinateur via Tailscale.
- 0 € de coûts récurrents, aucune API payante obligatoire.
- IA locale via Ollama, appelée uniquement par le backend.
- Deux utilisateurs, faible charge, priorité à la qualité de l'expérience et à la simplicité.

## 2. Vue d'ensemble

```
 Téléphone / ordinateur (PWA)
          │  HTTPS (certificat Tailscale, MagicDNS)
          ▼
 ┌──────────────────────── PC Linux ────────────────────────┐
 │ tailscale serve :443 ──► Next.js (node, 127.0.0.1:3000)  │
 │                          ├─ UI : Server Components        │
 │                          ├─ Server Actions (mutations)    │
 │                          ├─ Route Handlers (images, jobs) │
 │                          ├─ Modules métier (src/modules)  │
 │                          ├─ Worker de jobs IA (in-process)│
 │                          ├─ Prisma ──► SQLite (data/db)   │
 │                          └─ sharp ──► data/images/        │
 │                                                           │
 │ Ollama (127.0.0.1:11434) ◄── appels HTTP du backend seul  │
 │ systemd : stylist.service, ollama.service, backup.timer   │
 └───────────────────────────────────────────────────────────┘
          │ HTTPS sortant (seul appel externe)
          ▼
   api.open-meteo.com / geocoding-api.open-meteo.com
```

Un seul processus applicatif, un seul fichier de base de données, un dossier d'images et le service Ollama. Aucun conteneur ni microservice n'est nécessaire.

## 3. Évaluation des choix proposés

### 3.1 Framework web : **Next.js (App Router) — retenu**

| Option | Pour | Contre |
|---|---|---|
| **Next.js 15+/16, App Router** | Full-stack en un seul projet, Server Components (peu de JS côté client, rendu rapide des grilles d'images), Server Actions, écosystème shadcn/ui, très bien connu de Claude Code. | Framework lourd, évolutions fréquentes, cache parfois déroutant. |
| SvelteKit | Plus léger, très agréable. | Écosystème de composants plus restreint ; s'écarte de la préférence exprimée sans gain décisif. |
| React Router 7 (ex-Remix) | Modèle loader/action simple et explicite. | Moins d'outillage PWA et d'images prêts à l'emploi. |
| SPA Vite + API Hono/Fastify | Séparation claire, très léger. | Deux projets, deux builds, plus de code « plomberie » : contraire au besoin de simplicité. |

**Décision** : Next.js, App Router, TypeScript strict. Exécution avec `next start` en mode `node` (pas d'edge runtime). Les points de vigilance sur le cache sont traités par une règle simple : les pages qui lisent des données personnelles sont dynamiques (`export const dynamic = 'force-dynamic'` au niveau du layout applicatif). Le gain de performance du cache est négligeable pour deux utilisateurs.

### 3.2 Route Handlers vs Server Actions : **les deux, avec une règle claire**

Tout faire en Route Handlers oblige à écrire des appels `fetch` et du typage manuel côté client. Tout faire en Server Actions ne convient pas aux fichiers binaires ni au polling.

| Usage | Mécanisme |
|---|---|
| Lecture de données pour une page | Server Component appelant directement un service du module. |
| Mutation déclenchée par l'UI (formulaire, like, remplacement) | **Server Action** fine qui valide avec zod, puis appelle le service. |
| Téléversement de photos (multipart, gros fichiers) | **Route Handler** `POST /api/uploads`. |
| Service des images (contrôle d'accès, cache) | **Route Handler** `GET /api/images/[...path]`. |
| Suivi des jobs IA | **Route Handler** `GET /api/jobs/[id]` (polling). |

Les Server Actions et les Route Handlers ne contiennent pas de logique métier : ils authentifient, valident et délèguent aux modules.

### 3.3 UI : **Tailwind CSS v4 + shadcn/ui sélectif — retenu**

- Tailwind v4 avec les design tokens déclarés en CSS (`@theme`). Pas de fichier de configuration JS.
- shadcn/ui n'est pas une dépendance mais du code copié dans `src/components/ui`. On ne copie que les primitives utiles (Dialog, Sheet/Drawer, Popover, Select, Tabs, Toast, Slider, Checkbox, RadioGroup) et **on les restyle entièrement**. Le style par défaut de shadcn est justement « template SaaS » : il ne doit pas transparaître.
- Icônes : `lucide-react` avec `strokeWidth={1.25}`. Alternative possible : Phosphor « light ».
- Animations : transitions CSS et View Transitions API (navigation). Pas de bibliothèque d'animation au départ. Ajouter `motion` seulement si un besoin réel apparaît (par exemple le geste de balayage des tenues).

### 3.4 Base de données : **SQLite + Prisma — retenu, avec réserves**

| Option | Pour | Contre |
|---|---|---|
| **SQLite** | Un fichier, zéro service, sauvegarde triviale, performances largement suffisantes pour 2 utilisateurs. Mode WAL. | Écritures concurrentes limitées (sans importance ici). |
| PostgreSQL | Types riches. | Un service de plus à administrer, sans bénéfice à cette échelle. |

| ORM | Pour | Contre |
|---|---|---|
| **Prisma (v6.x/7, adaptateur `better-sqlite3`)** | Schéma lisible, migrations robustes, client typé, très bien maîtrisé par Claude Code. | Génération de client, dépendance plus lourde. |
| Drizzle | Très léger, proche du SQL. | Migrations moins guidées. Différence marginale ici. |

**Décision** : Prisma, puisque c'est ta préférence et qu'aucune raison forte ne justifie d'en changer.

Règles :

- **Pas d'`enum` Prisma** : les valeurs fermées (catégories, statuts, occasions…) sont stockées en `String` et validées par des constantes TypeScript et des schémas zod dans `src/modules/*/constants.ts`. La taxonomie pourra évoluer sans migration et on évite les différences de support entre versions de Prisma sur SQLite.
- Les données semi-structurées (réponses au questionnaire, sorties brutes de l'IA, explications) sont stockées en JSON (`Json` si supporté par la version retenue, sinon `String` + zod). Elles sont toujours validées par zod à la lecture.
- Ce qui sert au filtrage (catégorie, couleurs, saisons, occasions, porteurs) est normalisé en colonnes ou tables de liaison, jamais enfoui dans du JSON.
- Pragmas au démarrage : `journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000`.

### 3.5 Stockage des images : **système de fichiers local + sharp — retenu**

```
data/
  stylist.db
  images/
    original/<uuid>.<ext>     # octets d'origine, jamais modifiés
    display/<uuid>.webp       # 1600 px max, orientation corrigée, EXIF retirés
    thumb/<uuid>.webp         # 480 px
    ai/<uuid>.jpg             # 1024 px max, entrée du modèle
```

- `sharp` : décodage, rotation EXIF, redimensionnement, conversion WebP, extraction des pixels pour l'analyse des couleurs.
- Les dérivés retirent les métadonnées, notamment le GPS. L'original est conservé intact.
- Les images sont servies par un Route Handler qui vérifie la session et répond avec `Cache-Control: private, max-age=31536000, immutable`. Les noms sont des UUID et ne changent jamais.
- `next/image` n'est pas utilisé pour ces images : les dérivés sont déjà générés et l'optimiseur ajouterait un second cache inutile. On utilise `<img>` avec `srcset` thumb/display, `loading="lazy"` et `decoding="async"`.
- **HEIC (iPhone, les deux téléphones sont concernés)** : `sharp` ne décode pas le HEIC dans ses binaires précompilés. Safari convertit en JPEG quand l'input déclare `accept="image/jpeg,image/png,image/webp"` et que l'image vient de l'appareil photo. Pour la galerie, la conversion n'est pas garantie : **le test sur un vrai iPhone est un critère de L1-05**. Plan B : conversion côté serveur avec `heif-convert` (paquet `libheif-examples`) ou un décodeur WASM, ajouté seulement si le test échoue (risque R6).

### 3.6 IA : **Ollama local, appelé en HTTP par le backend — retenu**

Détails dans `AI_ARCHITECTURE.md`. Points d'architecture :

- Ollama écoute **uniquement** sur `127.0.0.1:11434` (valeur par défaut, à ne pas changer). Il n'est donc jamais joignable depuis le tailnet ni depuis le navigateur.
- Le backend l'appelle avec `fetch` derrière une interface `AiProvider`. Aucun SDK n'est nécessaire. Une implémentation factice (`MockAiProvider`) permet de développer et de tester sans Ollama.
- Les analyses d'images passent par une file de jobs persistée en base (§ 5).

### 3.7 Authentification : **simple choix du profil, cookie signé — validé**

Le tailnet Tailscale est le périmètre de sécurité : seuls tes appareils (et ceux que tu y ajoutes) peuvent joindre l'application. L'authentification sert surtout à savoir **qui** utilise l'application, et à éviter que l'un agisse involontairement en tant que l'autre.

| Option | Pour | Contre |
|---|---|---|
| **Choix du profil, cookie de session signé (HMAC via `node:crypto`)** | Le plus simple, aucune dépendance. | N'importe quel appareil du tailnet peut choisir n'importe quel profil, ce qui est voulu. |
| Profil + PIN | Évite l'usurpation entre vous. | Écarté : vous voulez pouvoir changer de compte librement. |
| Auth.js / Lucia / Better Auth | Standard. | Surdimensionné pour 2 comptes connus. |
| En-têtes d'identité Tailscale (`Tailscale-User-Login` via `tailscale serve`) | Connexion transparente. | Ne distingue pas deux personnes si vous partagez un compte tailnet ou un appareil. |

**Décision** : écran « Qui es-tu ? » avec deux portraits, sans code. Le cookie `HttpOnly; Secure; SameSite=Lax` (90 jours glissants) est signé en HMAC-SHA256 avec un secret dans `.env` ; il évite qu'un identifiant arbitraire soit accepté. Le changement de profil est libre depuis l'onglet Profil. La séparation des données entre les deux personnes est donc un confort d'usage, pas une barrière de sécurité : la protection réelle est le tailnet Tailscale.

Règle d'autorisation centrale : **l'identité vient toujours de la session**, jamais d'un paramètre envoyé par le client. Chaque service reçoit `actorId` et vérifie les droits (propriétaire, porteur, lecture seule).

### 3.8 PWA : **manifeste + service worker minimal, écrits à la main — retenu**

- `app/manifest.ts` : nom, icônes, `display: standalone`, `theme_color` Ivory. Pas de `share_target` (inexistant sur iOS).
- Service worker minimal (`public/sw.js`, une cinquantaine de lignes) : mise en cache des assets statiques et page hors ligne soignée. Pas de cache des données personnelles.
- Pas de `next-pwa` ni de Serwist au départ : le besoin hors ligne est faible et cela évite une dépendance de build. À reconsidérer si le hors ligne devient un besoin.
- **HTTPS obligatoire** pour le service worker, l'installation, la caméra et la géolocalisation. `tailscale serve` fournit un certificat valide sur `https://<machine>.<tailnet>.ts.net`. C'est un prérequis.

### 3.9 Météo : **Open-Meteo — retenu**

Vérification des conditions (décembre 2026) :

- API gratuite **pour un usage non commercial**, sans clé ni inscription. C'est notre cas.
- Limites : moins de 10 000 appels par jour, 5 000 par heure, 600 par minute. Nous en ferons quelques dizaines par jour.
- Données sous licence **CC BY 4.0** : attribution obligatoire, affichée dans l'écran météo et dans « À propos ».
- Aucune garantie de service : on prévoit un mode dégradé sans météo.

| Alternative | Raison du rejet |
|---|---|
| MET Norway (api.met.no) | Gratuit et excellent, mais exige un User-Agent identifiant le client et un respect strict du cache. Bon plan B, non nécessaire. |
| OpenWeatherMap | Clé obligatoire, quotas, offre gratuite changeante. |
| WeatherAPI, Tomorrow.io | Clé obligatoire, conditions commerciales. |

Implémentation : `GET https://api.open-meteo.com/v1/forecast` avec `hourly=temperature_2m,apparent_temperature,precipitation_probability,weather_code,wind_speed_10m`, `daily=...`, `timezone=auto`, `forecast_days=3`. Cache mémoire par (lat, lon arrondis à 0,1°) pendant 30 min. Géocodage de la ville par `geocoding-api.open-meteo.com`, une seule fois au réglage.

### 3.10 Validation et utilitaires

- **zod** : formulaires, entrées des Server Actions, sorties de l'IA, JSON stocké.
- **Couleurs** : petit module maison (conversion sRGB → OKLab/OKLCH, ΔE OK, k-means sur les pixels). Une centaine de lignes, testées, plutôt qu'une dépendance. Repli sur `culori` si cela s'avère coûteux.
- Dates : `Intl` et `Temporal` si disponible, sinon les fonctions natives. Pas de `moment` ni de `date-fns` au départ.

### 3.11 Tests

- **Vitest** pour les modules métier, en priorité le moteur de tenues, les couleurs, la météo → besoins de chaleur, les règles d'autorisation et l'isolation des profils.
- **Playwright** pour quelques parcours de bout en bout (connexion, ajout d'une pièce avec le mock IA, génération d'une tenue). Lancé avec `--trace off` par défaut.
- Banc d'essai IA séparé (`scripts/ai-eval`), lancé manuellement sur la machine cible.

## 4. Organisation du code

```
/
├─ CLAUDE.md
├─ docs/
├─ prisma/
│  ├─ schema.prisma
│  ├─ migrations/
│  └─ seed.ts                  # 2 profils + pièces de démonstration (mode dev)
├─ public/                     # icônes PWA, sw.js, page hors ligne
├─ scripts/
│  ├─ ai-eval/                 # banc d'essai des modèles
│  ├─ backup.sh
│  └─ create-user.ts
├─ data/                       # ignoré par git : base + images
└─ src/
   ├─ app/
   │  ├─ (auth)/login/
   │  ├─ (app)/layout.tsx       # navigation, session obligatoire
   │  ├─ (app)/page.tsx         # Home
   │  ├─ (app)/wardrobe/        # liste, [id], new, review/[id]
   │  ├─ (app)/outfits/         # [id], journal, compose
   │  ├─ (app)/discover/        # style, inspirations, colors
   │  ├─ (app)/shopping/        # insights, wishlist, evaluate
   │  ├─ (app)/profile/
   │  ├─ api/uploads/route.ts
   │  ├─ api/images/[...path]/route.ts
   │  ├─ api/jobs/[id]/route.ts
   │  └─ manifest.ts
   ├─ modules/                  # domaine, code serveur uniquement ("server-only")
   │  ├─ auth/                  # session, getActor()
   │  ├─ users/
   │  ├─ garments/              # CRUD, droits, disponibilité, filtres
   │  ├─ images/                # stockage, dérivés, extraction des couleurs
   │  ├─ ai/                    # AiProvider, ollama.ts, mock.ts, prompts/, schemas
   │  ├─ jobs/                  # file persistée + worker
   │  ├─ weather/
   │  ├─ styling/               # moteur de tenues (pur, sans I/O)
   │  ├─ outfits/               # persistance des tenues, feedback, journal
   │  ├─ profile/               # questionnaire, signaux, profil dérivé
   │  ├─ inspirations/
   │  ├─ colors/                # OKLCH, harmonie, palettes saisonnières, colorimétrie
   │  ├─ shopping/              # manques, redondances, polyvalence, wishlist
   │  └─ couple/
   ├─ components/
   │  ├─ ui/                    # primitives restylées (shadcn)
   │  ├─ layout/                # navigation, en-têtes éditoriaux
   │  ├─ garment/               # GarmentTile, GarmentForm, ColorChips…
   │  ├─ outfit/                # OutfitBoard, ExplanationText, SwapSheet…
   │  └─ empty/                 # états vides
   ├─ lib/                      # db.ts, env.ts, utils génériques
   └─ styles/globals.css        # tokens @theme
```

Convention d'un module :

```
modules/garments/
  constants.ts     # valeurs fermées (catégories…), libellés FR
  schemas.ts       # zod
  service.ts       # logique métier, reçoit actorId, accède à Prisma
  actions.ts       # Server Actions ("use server"), fines
  types.ts
  *.test.ts
```

Le module `styling` est **pur** : il reçoit des données en mémoire (pièces, profil, météo, occasion, historique) et renvoie des tenues notées et leurs raisons. Il ne touche ni Prisma ni le réseau. C'est ce qui le rend testable et explicable.

## 5. Traitements asynchrones : file de jobs en base

L'analyse d'une photo peut prendre jusqu'à environ 2 minutes sur CPU. Elle ne peut pas bloquer une requête HTTP.

- Table `AiJob` : `type`, `status` (`queued | running | done | failed`), `payload`, `result`, `error`, `attempts`, horodatages.
- Le worker démarre dans `instrumentation.ts` (`register()`, uniquement si `NEXT_RUNTIME === 'nodejs'`). Il traite **un job à la fois** (la RAM et Ollama ne gagnent rien au parallélisme) : il prend le plus ancien job `queued`, le passe à `running`, l'exécute, puis enregistre le résultat. Au démarrage, les jobs restés `running` repassent à `queued`.
- Jusqu'à 2 nouvelles tentatives, puis `failed` avec un message lisible. L'utilisateur peut relancer l'analyse ou remplir la fiche à la main.
- Le client interroge `GET /api/jobs/:id` toutes les 2 s tant que l'écran est ouvert. C'est plus simple que du SSE et suffisant.
- Pas de Redis, BullMQ ni processus séparé.

**Hypothèse** : un seul processus Next.js (`next start`), donc un seul worker. Si un jour l'application tourne en plusieurs instances, la prise de job devra passer par un `UPDATE … WHERE status='queued'` atomique (déjà prévu).

## 6. Déploiement et exploitation

**Proposé : systemd sans Docker.**

| Option | Pour | Contre |
|---|---|---|
| **systemd + Node + Ollama natif** | Accès GPU direct, aucune couche en plus, journaux via `journalctl`. | Installer Node sur l'hôte. |
| Docker Compose | Reproductible. | Passthrough GPU (NVIDIA Container Toolkit, ROCm) plus délicat, volumes à gérer. Peu utile pour une seule machine. |

Étapes (détaillées dans le Lot 1) :

1. Installer Node LTS, Ollama (service systemd officiel) et Tailscale.
2. `git clone`, `npm ci`, `npx prisma migrate deploy`, `npm run build`.
3. Service `stylist.service` : `next start -H 127.0.0.1 -p 3000`, `Restart=always`, utilisateur dédié.
4. `tailscale serve --bg 3000` : HTTPS sur `https://<machine>.<tailnet>.ts.net`.
5. Variables Ollama : `OLLAMA_KEEP_ALIVE=10m`, `OLLAMA_MAX_LOADED_MODELS=1`, `OLLAMA_NUM_PARALLEL=1`.
6. `backup.timer` quotidien : `sqlite3 data/stylist.db ".backup data/backups/stylist-YYYYMMDD.db"` + copie des images (rsync incrémental) vers un second disque ou un cloud gratuit au choix. Rotation sur 14 jours.
7. Mise à jour : `git pull && npm ci && npx prisma migrate deploy && npm run build && systemctl restart stylist`, dans `scripts/deploy.sh`.

**Décision** : le PC est allumé en permanence. Désactiver la mise en veille automatique (`systemctl mask sleep.target suspend.target`) ; si le PC s'éteint malgré tout, la PWA affiche sa page hors ligne.

## 7. Budget mémoire (16 Go)

| Composant | Estimation |
|---|---|
| Système et bureau | 2 à 4 Go |
| Next.js en production | 0,3 à 0,6 Go |
| Ollama + modèle vision 4B quantifié Q4 | ~3,5 à 5 Go (poids + encodeur d'image + contexte) |
| Ollama + modèle vision 8-9B Q4 | ~6,5 à 8 Go |
| Marge | ≥ 3 Go |

Sans GPU, un modèle de 8-9B tient en RAM mais devient lent. Un modèle de 4B est le point de départ raisonnable sur CPU. Avec un GPU, le modèle va en VRAM et la RAM système est libérée. Le modèle est déchargé après 10 minutes d'inactivité (`keep_alive`).

## 8. Sécurité

- Exposition : uniquement le tailnet. Next.js écoute sur `127.0.0.1` ; seul `tailscale serve` le publie. Ollama reste sur `127.0.0.1`.
- Pas de `tailscale funnel`, donc pas d'accès public.
- Session : cookie signé, `Secure`, `HttpOnly`. Server Actions protégées par la vérification d'origine intégrée à Next.js.
- Téléversements : liste blanche de types MIME vérifiée sur le contenu (sharp), taille maximale de 20 Mo, noms générés côté serveur (UUID), aucun chemin fourni par le client.
- Service des images : chemin validé par regex (`^(original|display|thumb)/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$`), pas de traversée de répertoire.
- Téléchargement d'image par URL (inspirations) : uniquement `https`, refus des IP privées ou locales (protection SSRF), taille maximale, délai d'expiration, type vérifié.
- Secrets : `.env` non versionné, `.env.example` versionné.

## 9. Import Pinterest : ce qui est possible

- L'API Pinterest exige une application approuvée et un compte développeur. C'est disproportionné pour deux personnes, et les conditions évoluent.
- Le scraping des pages Pinterest est contraire à leurs conditions d'utilisation et fragile.
- **Retenu** : (1) téléversement depuis la galerie, dont les captures d'écran ; (2) collage d'une URL **d'image directe**. Le lien d'une épingle n'est pas résolu automatiquement.

## 10. Dépendances prévues

| Paquet | Rôle |
|---|---|
| next, react, react-dom, typescript | Socle |
| tailwindcss v4 | Styles |
| @radix-ui/* (via shadcn, au cas par cas) | Primitives accessibles |
| lucide-react | Icônes |
| prisma, @prisma/client, adaptateur better-sqlite3 | Données |
| zod | Validation |
| sharp | Images |
| vitest, @playwright/test | Tests (dev) |

Toute nouvelle dépendance doit être justifiée dans `docs/DECISIONS.md`.
