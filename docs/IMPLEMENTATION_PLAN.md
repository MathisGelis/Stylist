# Plan de développement — Stylist

> Statut : **proposition v1, en attente de validation**.
> Chaque tâche est petite (une session Claude Code), vérifiable, et se termine par : lint + typecheck + tests verts, puis un commit.
> Notation des critères : ✅ = critère de validation vérifiable.

## Avancement

| Lot | État |
|---|---|
| Lot 0 | À faire par l'utilisateur sur la machine hôte (voir `docs/OPERATIONS.md`) |
| Lot 1 | **Développé** (L1-01 à L1-13) sur l'IA factice. **Reste** : L1-06 choix du modèle par banc d'essai (nécessite le GPU de l'hôte), tests sur iPhone (HEIC, installation PWA), test de restauration de sauvegarde, L1-14 recette en usage réel |
| Lot 2 | **Développé** (L2-01 à L2-10). **Reste** : météo à vérifier en réel (Open-Meteo n'est pas joignable depuis l'environnement de développement : testée sur réponses simulées), et L2-11 recette en usage réel (deux semaines, réglage des poids dans `src/modules/styling/constants.ts`) |
| Lot 3 | **Développé** (L3-01 à L3-10). **Reste** : L3-11 recette en usage réel ; la colorimétrie par photo n'est validée que sur des images synthétiques (à essayer sur de vraies photos, à plusieurs éclairages) ; le portrait de style est généré par gabarits (le LLM optionnel n'est pas branché) |
| Lot 4 | **Développé** (L4-01, L4-02, L4-04, L4-05). **Non réalisé** : L4-03 détourage (décision D38). **Reste** : recette en usage réel (réglage des poids du duo et de l'optimisation, validation de D36), tests sur iPhone |

Tests : 248 tests unitaires et d'intégration (Vitest), 20 parcours e2e en mobile et desktop dont l'audit d'accessibilité axe sur tous les écrans (40 exécutions) (Playwright, `PW_CHROMIUM=<chemin> npm run e2e` si le navigateur ne peut pas être téléchargé).

## 0. Vue d'ensemble

```
Lot 0 Prérequis machine ──┐
Lot 1 Socle ──────────────┼─► Lot 2 Styliste quotidien ─► Lot 3 Intelligence stylistique ─► Lot 4 Expérience avancée
          └─ L1-06 banc d'essai IA (dès que le GPU est connu)
```

Règle de chaque lot : on livre une application **utilisable de bout en bout** sur le téléphone avant de passer au lot suivant.

## Lot 0 — Prérequis machine (toi, avec mon aide)

| ID | Tâche | ✅ Critères |
|---|---|---|
| L0-01 | Identifier le matériel : `lspci \| grep -iE 'vga\|3d'`, `nvidia-smi` ou `rocminfo`, `free -h`, `lscpu` | Informations reportées dans `docs/DECISIONS.md` |
| L0-02 | Installer Ollama (script officiel, service systemd) et vérifier l'accélération GPU | `ollama run qwen3-vl:4b` répond ; `ollama ps` indique GPU ou CPU |
| L0-03 | Tailscale sur le PC et les téléphones, MagicDNS et certificats HTTPS activés dans la console | `tailscale serve` sert une page de test en HTTPS depuis le téléphone |
| L0-04 | Installer Node LTS (via `fnm` ou paquet) | `node -v` ≥ 22 |

## Lot 1 — Socle

Objectif : se connecter, numériser le dressing avec analyse IA, remplir le questionnaire, importer des inspirations. Installable sur téléphone.

| ID | Tâche | Dépend de | ✅ Critères |
|---|---|---|---|
| L1-01 | **Initialisation** : Next.js (App Router, TS strict, `src/`), Tailwind v4, ESLint, Prettier, Vitest, Playwright, scripts npm (`dev`, `build`, `lint`, `typecheck`, `test`, `e2e`), `.env.example`, `.gitignore` (`data/`, `.env`) | — | `npm run lint && npm run typecheck && npm test && npm run build` passe |
| L1-02 | **Design system de base** : tokens `@theme` (couleurs, typo, espacements), polices via `next/font`, `AppShell`, `BottomNav`/`TopNav`, `PageHeader`, `EmptyState`, `Chip`, `Sheet`, `Toast` ; page `/dev/design` (dev uniquement) montrant tous les composants | L1-01 | Captures Playwright 390 px et 1440 px validées par toi ; contrastes AA vérifiés |
| L1-03 | **Base de données** : Prisma + SQLite (WAL, foreign_keys), modèles `User`, `Image`, `Garment`, `GarmentWearer`, `GarmentColor`, `GarmentSeason`, `GarmentOccasion`, `GarmentStyle`, `GarmentAnalysis`, `AiJob` ; `lib/db.ts` ; seed de dev (2 utilisateurs + 12 pièces avec images de démonstration) | L1-01 | `prisma migrate dev` OK ; seed idempotent ; test d'intégration CRUD sur une base temporaire |
| L1-04 | **Authentification** : `modules/auth` (création de profil par script, cookie HMAC, `getActor()`), page `/login` (deux portraits), layout `(app)` protégé, changement de profil libre | L1-02, L1-03 | Tests : identifiant inconnu refusé, cookie altéré refusé, route protégée redirige ; e2e : connexion |
| L1-05 | **Images** : `POST /api/uploads` (multipart, 20 Mo, MIME vérifié par sharp), génération original/display/thumb/ai, `GET /api/images/...` (session + validation du chemin + cache immuable), extraction des couleurs dominantes (OKLab k-means) dans `modules/colors` | L1-04 | Tests : traversée de chemin refusée, EXIF GPS absent des dérivés, couleurs extraites sur 5 images de test (ΔE raisonnable) |
| L1-06 | **IA — fondations et banc d'essai** : `AiProvider`, `OllamaProvider` (fetch, `format` JSON Schema, `think:false`, timeout), `MockAiProvider`, prompt `garment.v1` + schéma zod ; `scripts/ai-eval` (jeu de 25-30 photos à fournir, rapport exactitude/latence) | L1-05, L0-02 | Le banc d'essai tourne sur ≥ 2 modèles ; **modèle choisi et consigné** dans `DECISIONS.md` |
| L1-07 | **File de jobs** : `modules/jobs` (enqueue, worker in-process démarré dans `instrumentation.ts`, reprise au démarrage, 2 nouvelles tentatives), `GET /api/jobs/[id]` | L1-03 | Tests : job réussi, job en échec puis `failed`, job `running` repris au redémarrage |
| L1-08 | **Ajout de pièces** : parcours `/wardrobe/new` (caméra/galerie, multi), création `draft` + job `garment_analysis`, fusion du résultat en respectant `fieldSources` | L1-05, L1-06, L1-07 | e2e (mock IA) : 3 photos → 3 pièces `to_review` avec champs préremplis |
| L1-09 | **Fiche pièce et vérification** : `/wardrobe/[id]`, `GarmentField` (provenance, édition sur place), couleurs (nuancier + pipette), matière estimée vs étiquette, disponibilité, porteurs/partage, archivage, relancer l'analyse | L1-08 | Tests de droits : l'autre utilisateur ne peut pas modifier, mais peut changer la disponibilité s'il est porteur ; une correction passe le champ en `user` et n'est plus écrasée par une nouvelle analyse |
| L1-10 | **Dressing** : `/wardrobe` (grille, bascule le mien/le sien/portables, recherche, filtres, peu portées, à vérifier, favoris), états vides | L1-09 | Filtres combinés testés côté service ; grille fluide avec 300 pièces de seed ; captures mobile/desktop |
| L1-11 | **Questionnaire de style** : `StyleProfile`, `/discover/style/questionnaire` (une question par écran, sauvegarde auto, reprise), page « Mon style » minimale (réponses résumées) | L1-04 | e2e : questionnaire rempli, interrompu, repris ; réponses validées zod |
| L1-12 | **Inspirations (import)** : modèle `Inspiration`, upload galerie, URL d'image (garde-fous SSRF), mosaïque `/discover/inspirations`, analyse `inspiration.v1` stockée brute | L1-05, L1-07 | Tests SSRF (IP privées refusées) ; e2e upload ; import d'une capture Pinterest testé sur iPhone |
| L1-13 | **PWA et déploiement** : `manifest.ts`, icônes, `sw.js` minimal + page hors ligne, `scripts/deploy.sh`, `stylist.service`, `backup.sh` + `backup.timer`, documentation `docs/OPERATIONS.md` | L1-01 | Installation sur les deux iPhone (iOS 16.4+) via `https://<machine>.ts.net` ; sauvegarde restaurée avec succès sur une base vierge |
| L1-14 | **Recette du lot 1** | tout | Vous deux ajoutez ≥ 30 pièces chacun ; liste des corrections IA fréquentes → ajustement du prompt (`garment.v2` si besoin) |

## Lot 2 — Styliste quotidien

Objectif : chaque matin, trois tenues réalistes, expliquées et ajustables.

| ID | Tâche | Dépend de | ✅ Critères |
|---|---|---|---|
| L2-01 | **Météo** : `modules/weather` (Open-Meteo forecast + geocoding, cache 30 min, mode dégradé), réglage de la ville dans Profil, `WeatherLine`, attribution CC BY 4.0 | L1-04 | Tests avec réponses enregistrées (fixtures) ; API coupée → mode dégradé |
| L2-02 | **Occasions** : constantes (plages de formalité, indications), `OccasionPicker`, occasion par défaut selon le jour | L1-02 | — |
| L2-03 | **Moteur — noyau** : `modules/styling` pur : filtres durs, gabarits, besoin de chaleur, beam search, notation (couleurs, motifs, formalité, style, météo, silhouette), raisons codées | L1-10 | Tests unitaires par composante ; propriétés : toute tenue ne contient que des pièces de l'entrée, au plus 1 pièce par emplacement, extérieur présent si froid ou pluie ; < 200 ms pour 300 pièces |
| L2-04 | **Explications** : `explain.ts`, gabarits français pour chaque code de raison, sélection des 2 à 4 raisons majeures, mention honnête des écarts | L2-03 | Snapshots de textes ; toute raison citée correspond à une pièce de la tenue |
| L2-05 | **Persistance des tenues** : modèles `Outfit`, `OutfitItem`, `OutfitFeedback`, `WearLog` ; `listWearable(actor, date)` avec réservation des pièces partagées | L1-03 | Test : une pièce partagée portée par A aujourd'hui n'est pas proposée à B aujourd'hui |
| L2-06 | **Écran Aujourd'hui** : en-tête météo, occasions, `OutfitBoard`, autres idées, « encore d'autres » (exclusion des signatures vues), états vides et dégradés | L2-01 → L2-05 | e2e avec seed : 3 tenues affichées ; dressing incomplet → message de manque |
| L2-07 | **Remplacement de pièce** : `SwapSheet`, alternatives classées avec delta de raisons | L2-06 | Test : les autres pièces restent fixes ; alternatives triées |
| L2-08 | **Feedback** : J'aime / Je n'aime pas (+ raisons), Je la porte (WearLog, compteurs, annulation 5 s), Enregistrer | L2-06 | Tests : compteurs de port, annulation ; signatures rejetées non reproposées pendant 30 jours |
| L2-09 | **Composer moi-même** : sélection manuelle par emplacement, évaluation et raisons | L2-04 | e2e |
| L2-10 | **Journal** : `/outfits/journal`, filtres, phrase de synthèse mensuelle ; fiche tenue `/outfits/[id]` | L2-08 | — |
| L2-11 | **Recette du lot 2** : deux semaines d'usage réel, ajustement des poids et seuils | tout | Moins d'une tenue sur trois jugée « inenvisageable » (relevé informel) |

## Lot 3 — Intelligence stylistique

| ID | Tâche | Dépend de | ✅ Critères |
|---|---|---|---|
| L3-01 | **Signaux et profil évolutif** : `StyleSignal`, émission depuis questionnaire, feedback, ports, inspirations, corrections ; agrégation avec demi-vie ; cache `derived` ; branchement de `personal_affinity` dans le moteur | L2-08 | **Test d'isolation** : aucune action de A ne crée de signal pour B (tous parcours) ; un like augmente le score de la paire de couleurs concernée |
| L3-02 | **Écran Mon style** : portrait (gabarit, LLM optionnel), styles dominants, associations, « appris récemment » avec validation/annulation | L3-01 | Annuler un apprentissage neutralise son effet sur les suggestions |
| L3-03 | **Analyse des inspirations exploitée** : fiche inspiration (« Ce que j'y vois », corrections), tags normalisés, signaux, « Dans ton dressing » | L1-12, L3-01 | Corriger un tag met à jour les signaux |
| L3-04 | **Couleurs — palettes** : données des 12 familles, palette appréciée (questionnaire + likes + inspirations + manuel), écran Couleurs (deux palettes séparées) | L3-01 | Palettes modifiables manuellement et persistées |
| L3-05 | **Colorimétrie** : questionnaire, photo avec points touchés + correction de la balance des blancs, fusion, confiance, limites affichées, ajustement manuel ; composante `colorimetry` du moteur | L3-04 | Tests sur des mesures synthétiques ; confiance faible si la référence blanche est absente |
| L3-06 | **Comparaison des palettes** : alliées / loin du visage / à explorer | L3-05 | — |
| L3-07 | **Analyse du dressing** : couverture par contexte, goulots, couleurs peu représentées, redondances | L2-03 | Tests sur dressings synthétiques (manque de chaussures détecté, doublons détectés) |
| L3-08 | **Suggestions d'achat + score de polyvalence** : pièces hypothétiques, score justifié par des tenues réelles | L3-07 | Le score augmente quand la pièce débloque un contexte vide ; justification = tenues valides du moteur |
| L3-09 | **Évaluer une pièce** : photo ou description → `candidate_analysis` → score, doublons, palettes | L3-08, L1-06 | e2e (mock IA) |
| L3-10 | **Wishlist** : statuts, « Je l'ai achetée » → création de la pièce préremplie | L3-08 | — |
| L3-11 | **Recette du lot 3** | tout | — |

## Lot 4 — Expérience avancée

| ID | Tâche | Dépend de | ✅ Critères |
|---|---|---|---|
| L4-01 | **Tenues coordonnées** : `modules/couple`, `CouplePairing`, `PairFeedback`, score de paire, exclusivité des pièces partagées, écran Tenue à deux | L3-01 | Tests : pièce partagée jamais dans les deux tenues ; chaque tenue notée avec son propre profil ; feedback de paire sans signal individuel |
| L4-02 | **Optimisation selon l'usage** : ajustement automatique léger des poids du moteur par personne à partir des taux de like/port (bornes strictes, réversible), rapport « ce qui marche pour toi » | L3-01 | Ajustement borné (±30 %) ; réinitialisable |
| L4-03 | **Détourage optionnel** des photos (modèle de segmentation local) si la qualité des vignettes le justifie | L1-05 | Décision après test ; original toujours conservé |
| L4-04 | **Finitions** : transitions d'images partagées, gestes, raccourcis clavier desktop, mode sombre éventuel, audit d'accessibilité | — | Audit Lighthouse a11y ≥ 95 |
| L4-05 | **Export / import complet** (ZIP base + images) | — | Restauration complète sur une machine vierge |

## Risques, dépendances, inconnues

| # | Risque / inconnue | Impact | Probabilité | Parade |
|---|---|---|---|---|
| R1 | **GPU inconnu** ; pas de GPU → analyses lentes | Moyen | ? | File asynchrone, modèle 4B, import en lot ; choix après L1-06 |
| R2 | Qualité insuffisante des petits VLM (sous-catégorie, coupe) | Moyen | Moyenne | Vérification rapide, prompt itératif, banc d'essai, taxonomie simple |
| R3 | Mémoire saturée (16 Go partagés avec l'usage du PC) | Moyen | Moyenne | Un modèle, `keep_alive` 10 min, 4B sans GPU, une analyse à la fois |
| R4 | PC éteint ou en veille → application inaccessible | Moyen | Faible (PC allumé en permanence) | Veille désactivée, service systemd en redémarrage automatique, page hors ligne |
| R5 | HTTPS nécessaire (PWA, caméra, géolocalisation) | Bloquant si absent | Faible | `tailscale serve` + certificats MagicDNS (L0-03) |
| R6 | **Photos HEIC d'iPhone non décodées par sharp** (les deux téléphones) | Moyen | Moyenne | `accept` restreint ; test sur iPhone en L1-05 ; plan B `heif-convert` côté serveur |
| R7 | Pas de partage direct Pinterest → app sur iOS | Faible | Certaine | Capture ou « Enregistrer l'image », puis galerie |
| R14 | PWA iOS : push et stockage limités, caméra via `<input capture>` | Faible | Certaine | Pas de notifications push prévues ; toasts dans l'app ; iOS 16.4+ |
| R8 | Suggestions jugées fades ou répétitives au début | Moyen | Moyenne | Poids ajustables, nouveauté, diversification MMR, recette du lot 2 |
| R9 | Colorimétrie peu fiable | Faible (indicatif) | Élevée | Confiance affichée, questionnaire prioritaire, ajustement manuel |
| R10 | Évolutions de Next.js / Prisma | Faible | Moyenne | Versions épinglées, mises à jour volontaires |
| R11 | Perte de données (disque) | Élevé | Faible | Sauvegarde quotidienne hors disque principal, test de restauration (L1-13) |
| R12 | Conditions Open-Meteo modifiées | Faible | Faible | Interface `WeatherProvider`, plan B MET Norway |
| R13 | Volume d'images (≈ 5-10 Mo par photo originale) | Faible | — | ~10 Go pour 1 000 pièces ; affiché dans Profil > Données |

**Dépendances externes** : Ollama et ses modèles (téléchargement initial), Tailscale (offre gratuite personnelle), Open-Meteo (non commercial), Google Fonts (au build uniquement).

## Définition de « terminé » (pour chaque tâche)

1. Code conforme à `CLAUDE.md` (modules, règles d'accès, pas de logique dans les actions/handlers).
2. `npm run lint`, `npm run typecheck`, `npm test` verts ; e2e concernés verts.
3. Écrans vérifiés en 390 px et 1440 px (captures Playwright), états vides et d'erreur inclus.
4. Migration Prisma incluse si le schéma change.
5. Docs mises à jour si une décision change (`docs/DECISIONS.md`).
6. Commit avec un message clair (`feat(wardrobe): …`).
