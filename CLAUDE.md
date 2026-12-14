# CLAUDE.md — Stylist

Application personnelle de stylisme pour deux personnes, auto-hébergée sur un PC Linux, accessible via Tailscale. Privée, sans coûts récurrents, IA locale via Ollama.

**Avant toute tâche, lire la section concernée dans `docs/` :**
`PRODUCT_SPEC.md` (quoi) · `TECHNICAL_ARCHITECTURE.md` (comment) · `DATA_MODEL.md` (données) · `AI_ARCHITECTURE.md` (IA et moteur) · `UX_AND_DESIGN.md` (écrans, direction artistique) · `IMPLEMENTATION_PLAN.md` (tâches L*-**) · `DECISIONS.md` (décisions et points ouverts).

## Stack

Next.js (App Router, runtime Node) · React · TypeScript strict · Tailwind CSS v4 (tokens dans `src/styles/globals.css`) · primitives shadcn/ui restylées · Prisma + SQLite (WAL) · zod · sharp · Ollama (HTTP local) · Open-Meteo · Vitest · Playwright.
Pas de nouvelle dépendance sans justification dans `docs/DECISIONS.md`.

## Commandes

```bash
npm run dev          # développement (AI_PROVIDER=mock possible)
npm run lint
npm run typecheck
npm test             # vitest
npm run e2e          # playwright (--trace off par défaut)
npm run build
npx prisma migrate dev --name <nom>
npm run ai:eval -- --model <tag>
```

## Règles non négociables

1. **Une tenue ne contient que des pièces existantes, disponibles et portables par la personne.** Garanti par `listWearable(actorId, date)` et par le moteur. Ne jamais contourner.
2. **Le LLM ne compose jamais de tenue.** Il extrait des attributs d'images (et rédige éventuellement un portrait). Composition, notation, explications, manques et polyvalence : `src/modules/styling` et `src/modules/shopping`, en code déterministe.
3. **Les explications sont dérivées des raisons calculées** (codes + paramètres → gabarits français). Jamais de texte libre non fondé.
4. **Isolation des profils** : `StyleSignal.userId`, `OutfitFeedback.userId` et toute écriture de préférence utilisent l'`actorId` de la session. Aucun code ne crée de signal pour une autre personne, y compris en mode couple.
5. **L'identité vient de la session** (`getActor()`), jamais d'un paramètre envoyé par le client. Chaque service vérifie les droits (propriétaire / porteur / lecture).
6. **Honnêteté de l'IA** : tout champ issu de l'IA est marqué `ai` dans `fieldSources` et affiché « estimé ». La matière n'est jamais affichée comme certaine sans saisie de l'utilisateur (`materialEstimate` ≠ `materialLabel`). La colorimétrie affiche toujours sa confiance et ses limites. Une valeur `user` n'est jamais écrasée par une analyse.
7. **Ollama n'est appelé que par le backend** (`src/modules/ai`), sur `127.0.0.1:11434`. Jamais depuis le navigateur ; jamais exposé sur le réseau.
8. **L'original d'une photo est conservé intact.** Les dérivés retirent les métadonnées.
9. **Pas de sur-ingénierie** : un processus, un fichier SQLite, pas de microservice, de Redis ni de file externe.

## Architecture du code

- `src/app/` : routes. Les pages lisent via les services ; les **Server Actions** (`modules/*/actions.ts`) et les **Route Handlers** (`app/api/*`) sont fins : authentification → validation zod → appel du service. Aucune logique métier dedans.
- `src/modules/<domaine>/` : `constants.ts` (valeurs fermées + libellés FR), `schemas.ts` (zod), `service.ts` (logique, reçoit `actorId`), `actions.ts`, `types.ts`, `*.test.ts`. Fichiers serveur marqués `import 'server-only'`.
- `src/modules/styling/` est **pur** (pas de Prisma, de fetch ni de date implicite : la date est passée en paramètre). Versionné par `ENGINE_VERSION`.
- `src/modules/ai/prompts/*.vN.ts` : prompts versionnés ; toute modification significative crée une nouvelle version.
- `src/components/ui/` : primitives ; `components/<domaine>/` : composants métier.
- Valeurs fermées en `String` + constantes TS + zod (pas d'`enum` Prisma). JSON stocké toujours validé par zod à la lecture.
- Dates « jour » en `YYYY-MM-DD` (fuseau de l'utilisateur), horodatages en UTC.

## Conventions

- Code, identifiants, clés de base et commits en **anglais** ; interface en **français**, tutoiement, sans emoji ni point d'exclamation.
- Libellés d'interface centralisés dans les `constants.ts` des modules ou à côté du composant ; pas de chaîne de valeur fermée affichée brute.
- Nommage : `camelCase` (variables, fonctions), `PascalCase` (composants, types), `kebab-case` (fichiers de composants), `SCREAMING_SNAKE_CASE` (constantes de configuration).
- Commits : `type(scope): message` (`feat`, `fix`, `refactor`, `test`, `docs`, `chore`), une tâche du plan par commit ou par petite série.
- Tests prioritaires : moteur de tenues, couleurs, règles d'accès, isolation des profils, fusion des analyses IA.

## Direction artistique (rappel)

Premium, minimaliste, éditorial (esprit COS, ARKET, The Row, sans les copier).
- Couleurs : `ivory #F5F2EC` (fond), `ink #242421` (texte), `stone #DAD5CB`, `taupe #B7AA98` (**jamais pour du texte**), `olive #74776B` (accent), `ink-muted #5C5A54`, `olive-deep #5F6257`.
- Serif éditoriale pour les titres (≥ 24 px), sans-serif contemporaine pour l'interface. Icônes lucide, trait de 1,25.
- Espace plutôt que bordures ; images 4:5 sur fond `stone-soft` ; coins de 6 px ; animations de 150 à 400 ms, discrètes, `prefers-reduced-motion` respecté.
- **Interdits** : dégradés, violet, glassmorphism, gros boutons colorés, tuiles de statistiques, cartes imbriquées, look template SaaS.
- Chaque écran est livré avec ses états vides, de chargement et d'erreur, vérifiés en 390 px et 1440 px.

## Environnement

- `.env` : `DATABASE_URL=file:../data/stylist.db`, `SESSION_SECRET`, `AI_PROVIDER=ollama|mock`, `AI_MODEL`, `OLLAMA_URL=http://127.0.0.1:11434`, `AI_TIMEOUT_MS`, `DATA_DIR=./data`.
- `data/` (base, images, sauvegardes) n'est jamais versionné.
- Production : `next start -H 127.0.0.1 -p 3000` via systemd, publié par `tailscale serve` en HTTPS.

## État du projet

Conception validée (arbitrages dans `docs/DECISIONS.md`). **Lots 1 à 4 développés** (avancement détaillé dans `docs/IMPLEMENTATION_PLAN.md`) ; le détourage des photos (L4-03) est volontairement non réalisé (D38). Restent : L1-06 (choix du modèle sur le GPU de l'hôte), tests sur iPhone, recettes en usage réel (L1-14, L2-11, L3-11 et lot 4), vérification de la météo en réel et de la colorimétrie sur de vraies photos.

Modules clés : `styling` (moteur pur, `ENGINE_VERSION` ; `pair.ts` pour les duos), `outfits` (persistance, `listWearable` = seule source des pièces portables), `couple` (duos : génération, avis, rendu selon qui regarde), `profile` (questionnaire, signaux, profil appris, `usage.ts` = ajustement borné des poids), `colors`, `shopping`. Sauvegarde : `npm run export` / `npm run restore` (`src/lib/export.ts`). Poids et seuils : `styling/constants.ts`. Installation sur l'hôte : `docs/OPERATIONS.md`.

Règles d'or : tout signal d'apprentissage et tout avis est lié à `userId = actorId` (tests dans `profile/learning.test.ts` et `couple/couple.test.ts`) ; l'avis sur un duo n'alimente jamais un profil individuel ; l'audit d'accessibilité (`e2e/a11y.spec.ts`) doit rester vert.

Décisions utilisateur à respecter : deux iPhone (pas de Share Target, HEIC à tester) · authentification = simple choix du profil, **sans PIN**, changement de profil libre · l'autre personne ne voit que le dressing (le reste est privé dans l'interface) · PC allumé en permanence · GPU de gamme moyenne (modèle à fixer par banc d'essai) · tutoiement.

Pièges connus : `npm run db:seed` efface la base ciblée (dev uniquement, serveur arrêté) ; les scripts `tsx` utilisent `--conditions=react-server` à cause de `server-only` ; Prisma 7 exige `npx prisma generate` (fait au `postinstall` et au `build`) ; pas de `@default` sur les champs `Json` ; en e2e, `PW_CHROMIUM=<chemin> npm run e2e` si Playwright ne peut pas télécharger son navigateur ; ne pas mettre de liste `overflow-x-auto` dans un enfant de grille sans `min-w-0` (provoque un zoom arrière sur mobile).
