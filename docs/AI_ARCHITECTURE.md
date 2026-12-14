# Architecture de l'intelligence — Stylist

> Statut : **proposition v1**. Le modèle définitif sera choisi **après** identification du GPU et passage du banc d'essai (tâche L1-06).

## 1. Principe directeur : l'IA perçoit, le moteur décide

On sépare deux natures de « intelligence » :

| Couche | Rôle | Technologie | Pourquoi |
|---|---|---|---|
| **Perception** | Transformer une image en attributs structurés (catégorie, motif, coupe, style…). | Modèle vision-langage (VLM) local via Ollama, sortie JSON contrainte. | C'est la seule tâche que des règles ne savent pas faire. |
| **Mesure** | Couleurs dominantes d'une pièce, couleurs de peau, de cheveux et d'yeux. | Calcul déterministe sur les pixels (sharp + k-means en OKLab). | Les VLM nomment correctement une couleur mais donnent des valeurs hex peu fiables. |
| **Décision** | Composer, noter, expliquer des tenues ; manques ; polyvalence ; profil évolutif ; paires couple. | **Moteur TypeScript déterministe** (`src/modules/styling`). | Explicable, rapide (< 1 s), testable, ne peut jamais inventer une pièce, fonctionne même si Ollama est arrêté. |
| **Rédaction** (optionnelle) | Portrait de style, reformulation d'explications. | Même VLM en mode texte. | Agrément, jamais sur le chemin critique. |

Conséquences :

- Une suggestion de tenue **n'appelle pas le LLM**. Elle est instantanée et reproductible.
- Les explications sont construites à partir des **raisons calculées** par le moteur (codes + paramètres) puis rendues en français par des gabarits. Elles sont donc toujours vraies par construction.
- Le LLM ne peut pas halluciner une pièce : il ne compose jamais de tenue.

### Alternative écartée : faire composer les tenues par le LLM

| | LLM compose | Moteur compose (retenu) |
|---|---|---|
| Latence | 10 s à 2 min par proposition sur machine locale | < 1 s |
| Fiabilité | Peut citer des pièces absentes ou indisponibles, ignorer la météo | Contraintes garanties par construction |
| Explication | Plausible mais pas forcément fidèle au raisonnement réel | Exacte : dérivée du calcul |
| Apprentissage du feedback | Difficile (contexte limité) | Poids explicites, inspectables |
| Petits modèles locaux (4-9B) | Raisonnement esthétique fragile | Indépendant du modèle |

## 2. Tâches confiées au modèle

| Tâche | Entrée | Sortie | Quand |
|---|---|---|---|
| `garment_analysis` | photo de pièce (1024 px) + couleurs mesurées | JSON : catégorie, sous-catégorie, motif, coupe, longueur, styles, formalité, chaleur, saisons, occasions, noms de couleurs, estimation de matière, avec une confiance par champ | Lot 1 |
| `inspiration_analysis` | photo d'inspiration | JSON : pièces visibles, silhouette, coupes, superpositions, accessoires, styles, associations de couleurs, avec une confiance par champ | Lot 1 (brute), exploitée Lot 3 |
| `candidate_analysis` | photo d'un achat potentiel | identique à `garment_analysis` | Lot 3 |
| `style_portrait` (optionnelle) | profil agrégé (JSON) | 3 à 5 phrases en français | Lot 3 |

**Colorimétrie : pas de VLM.** Les VLM jugent mal le sous-ton de peau et sont très sensibles à l'éclairage. On utilise un questionnaire et une mesure de pixels avec référence blanche (§ 6).

## 3. Choix du modèle

### 3.1 Un seul modèle ?

**Oui.** Un VLM récent sait aussi produire du texte. Comme le raisonnement stylistique est confié au moteur, un modèle texte séparé n'apporte rien. Avantages : un seul modèle chargé en mémoire (contrainte des 16 Go), pas de bascule coûteuse, configuration simple (`AI_MODEL=...`).

Une configuration à deux modèles (petit VLM + LLM texte plus gros) ne se justifierait que si le portrait éditorial devenait central, ce qui n'est pas le cas.

### 3.2 Candidats (Ollama, fin 2026)

Tailles indiquées par le registre Ollama ou des sources secondaires, quantification par défaut (~Q4). **À vérifier sur `ollama.com/library` au moment de l'installation.** Les besoins mémoire réels ajoutent l'encodeur d'image et le contexte (+1 à 3 Go).

| Modèle | Taille sur disque | Points forts | Réserves |
|---|---|---|---|
| `qwen3-vl:4b` | ~3,3 Go | Très bon rapport qualité/taille en vision, JSON fiable | Mode « réflexion » à désactiver |
| `qwen3-vl:8b` | ~6,1 Go | Référence pour 8-12 Go de VRAM | Lent sur CPU |
| `qwen3.5:4b` / `qwen3.5:9b` | ~3,4 Go / ~6-7 Go | Génération plus récente, vision native, bon multilingue | Raisonnement à désactiver ; tailles à confirmer |
| `gemma4:e4b` (`e2b`) | ~10 Go / plus petit (selon tag) | Efficace en tokens par image, bon en français | Nomenclature et tailles à confirmer |
| `gemma3:4b` / `gemma3:12b` | ~3,3 Go / ~8 Go | Éprouvé, bonne qualité de description | Génération précédente |
| `llama3.2-vision:11b` | ~8 Go | Connu | Plus ancien, moins bon en sortie structurée |
| `moondream`, `llava` | petits | Très rapides | Trop imprécis pour une taxonomie fine |

### 3.3 Scénarios matériels

| Matériel | Modèle de départ suggéré | Temps estimé par photo* | Remarques |
|---|---|---|---|
| **CPU seul**, 16 Go RAM | `qwen3-vl:4b` ou `qwen3.5:4b` (ou `gemma4:e2b`) | ~30 s à 2 min | Acceptable car asynchrone. Import en lot à lancer le soir. |
| **GPU moyen (cas de l'utilisateur, à préciser)** — NVIDIA 6-8 Go | `qwen3-vl:8b` ou `qwen3.5:9b` si ça tient, sinon 4b | ~3 à 10 s | Vérifier qu'aucune couche ne déborde sur le CPU (`ollama ps`). |
| GPU NVIDIA 10-16 Go | `qwen3.5:9b`, `gemma3:12b` ou modèle Gemma 4 moyen | ~2 à 6 s | Confortable. |
| GPU AMD | Selon support ROCm ou Vulkan de la carte | variable | À tester tôt. |
| iGPU Intel / AMD intégré | Traiter comme CPU seul | | |

\* Ordres de grandeur, **à mesurer** avec le banc d'essai. Le premier appel ajoute le chargement du modèle (5 à 30 s).

### 3.4 Protocole de sélection (tâche L1-06)

1. Constituer un jeu de 25 à 30 photos réelles de vos pièces, variées (catégories, motifs, éclairages), avec une vérité terrain saisie à la main (`scripts/ai-eval/dataset.json`).
2. Pour chaque modèle candidat compatible avec la machine, lancer `npm run ai:eval -- --model <tag>`.
3. Mesures : exactitude par champ (catégorie, sous-catégorie, motif, coupe, formalité ±1, saisons en F1), taux de JSON valide, latence p50/p95, mémoire de pointe (`ollama ps`).
4. Règle de décision : le plus petit modèle qui atteint ≥ 90 % sur la catégorie, ≥ 75 % sur la sous-catégorie et le motif, 100 % de JSON valide après une nouvelle tentative, avec une latence p95 acceptable (cible : < 30 s sur GPU, < 120 s sur CPU).
5. Le modèle retenu est consigné dans `docs/DECISIONS.md` et dans `.env` (`AI_MODEL`).

## 4. Intégration technique

### 4.1 Interface

```ts
// src/modules/ai/provider.ts
export interface AiProvider {
  analyzeGarment(input: { imagePath: string; measuredColors: MeasuredColor[] }): Promise<GarmentAnalysisResult>;
  analyzeInspiration(input: { imagePath: string }): Promise<InspirationAnalysisResult>;
  writePortrait(input: AggregatedProfile): Promise<string>;
  health(): Promise<{ ok: boolean; model: string; loaded: boolean }>;
}
```

Implémentations : `OllamaProvider` (production) et `MockAiProvider` (dev, tests, CI). Choix par `AI_PROVIDER=ollama|mock`.

### 4.2 Appel Ollama

- `POST http://127.0.0.1:11434/api/chat` avec `stream: false`, `images: [base64]`, `format: <JSON Schema>` (sorties structurées), `options: { temperature: 0, num_ctx: 4096 }`, `think: false` pour les modèles à raisonnement, `keep_alive: "10m"`.
- Le JSON Schema est dérivé du schéma zod (`z.toJSONSchema` en zod v4). La réponse est validée par zod. En cas d'échec : une nouvelle tentative avec le message d'erreur zod en retour, puis job `failed`.
- Délai d'expiration : 180 s sur CPU, 60 s sur GPU (`AI_TIMEOUT_MS`).
- **Prompts en anglais, clés de sortie fermées en anglais.** L'interface traduit avec les libellés des constantes. Les petits modèles sont plus fiables en anglais, et l'on évite les problèmes de traduction dans le JSON.

### 4.3 Prompts versionnés

`src/modules/ai/prompts/garment.v1.ts` exporte `{ version, system, buildUser(input), schema }`. Toute modification significative crée une nouvelle version. `GarmentAnalysis.promptVersion` garde la trace.

Extrait de prompt système (`garment.v1`) :

```
You are a precise fashion cataloguing assistant. You see ONE garment photo.
Return ONLY JSON matching the schema. Use only the allowed values.
For every field, give a confidence between 0 and 1.
Never claim a fabric with certainty: "material_estimate" is a visual guess,
set confidence ≤ 0.5 unless a care label is clearly readable.
If several garments are visible, describe the most prominent one and set "multiple_items": true.
Measured dominant colours (from pixels) are provided; name them, do not invent new hex codes.
```

### 4.4 Pipeline `garment_analysis`

```
upload ─► sharp : original conservé, dérivés display/thumb/ai
       ─► mesure des couleurs (k-means OKLab sur la zone centrale, fond clair ou uniforme écarté)
       ─► Garment(status=draft) + AiJob(queued)
worker ─► OllamaProvider.analyzeGarment(ai.jpg, couleurs mesurées)
       ─► zod ─► GarmentAnalysis (brut)
       ─► fusion dans Garment : uniquement les champs encore `ai` ou vides (jamais ceux marqués `user`)
       ─► Garment.status = to_review
UI     ─► écran de vérification : champs pré-remplis, badge « estimé » et confiance faible mise en évidence
```

Champs à faible confiance (< 0,6) : affichés en premier dans l'écran de vérification, avec le libellé « À confirmer ».

**Matière** : stockée dans `materialEstimate`, toujours affichée « Matière estimée : laine ? ». Elle n'est utilisée par le moteur que si l'utilisateur la confirme (`materialLabel`).

### 4.5 Extraction des couleurs (déterministe)

1. Image `ai` réduite à 256 px. Masque de fond : pixels proches de la couleur médiane des bords (ΔE OK < 0,08) écartés. Si le masque retire plus de 85 % de l'image, on garde la zone centrale (60 %).
2. k-means (k = 5) en OKLab, fusion des centres proches (ΔE < 0,05), conservation des clusters > 8 %.
3. Pour chaque couleur : hex, OKLCH, famille (table de régions OKLCH), drapeau neutre.
4. Le VLM reçoit ces couleurs et propose un nom fin (« camel », « bleu marine »). L'utilisateur peut tout remplacer par une pipette ou un nuancier.

**[H]** Conseiller dans l'interface de photographier la pièce à plat ou sur cintre, sur fond uni, à la lumière du jour. La suppression automatique de fond (modèle de segmentation) est reportée au Lot 4, si les résultats l'exigent.

## 5. Moteur de tenues (`src/modules/styling`)

Module pur, versionné (`ENGINE_VERSION`), testé.

### 5.1 Entrées

```ts
type StylingContext = {
  person: { id; derivedProfile; colorProfile; questionnaire };
  garments: WearableGarment[];          // déjà filtrées : portables, disponibles, non réservées
  weather?: { feelsMin; feelsMax; rainProb; wind; condition };
  occasion: OccasionKey;
  history: { recentWears: WearLog[]; recentSuggestions: string[]; dislikedSignatures; pairScores };
  constraints?: { lockedItems?: Record<Slot, garmentId>; excludeSignatures?: string[] };
};
```

### 5.2 Étapes

1. **Filtres durs** (exclusion) :
   - formalité de la pièce compatible avec la plage de l'occasion (±1 toléré pour les chaussures et les accessoires) ;
   - saison ou chaleur compatible avec la météo ;
   - catégories exclues par le questionnaire (« jamais de shorts ») ;
   - pièce déjà portée hier si l'utilisateur l'a demandé (réglage).
2. **Gabarits de tenue** (structures valides) :
   - `top + bottom + shoes [+ mid] [+ outer] [+ accessory ≤ 2]`
   - `onepiece + shoes [+ mid] [+ outer] [+ accessory ≤ 2]`
   - L'extérieur devient obligatoire si `feelsMin < 14 °C` ou `rainProb > 50 %` (seuils en constantes).
3. **Besoin de chaleur** : la cible est fonction de `feelsMin`/`feelsMax`. Exemple : > 24 °C → somme des chaleurs ≈ 2–3 ; 18–24 → 3–5 ; 12–18 → 5–7 ; 5–12 → 7–10 ; < 5 → ≥ 10. Le score décroît avec l'écart.
4. **Recherche** : beam search par emplacement (ordre : bas/robe → haut → chaussures → couche → extérieur → accessoires), faisceau de 30, élagage par borne de score. Avec 300 pièces, le calcul reste en dizaines de millisecondes.
5. **Notation** : somme pondérée de composantes dans [−1, 1], chacune produisant des **raisons** :

| Composante | Calcul (résumé) | Exemple de raison |
|---|---|---|
| `color_harmony` | Au plus 3 couleurs non neutres ; relations OKLCH (camaïeu, analogues ±30°, complémentaires adoucies, neutre + 1 accent) ; pénalité pour 2 couleurs vives qui s'opposent | `NEUTRAL_BASE_WITH_ACCENT {accent: "terracotta"}` |
| `pattern_balance` | Au plus 1 motif marqué ; les motifs discrets sont tolérés | `SINGLE_PATTERN_FOCUS {garment}` |
| `formality_coherence` | Écart-type des formalités ; centre proche de la cible de l'occasion | `FORMALITY_MATCH {occasion, level: 3}` |
| `style_coherence` | Recouvrement des styles des pièces ; affinité avec les styles du profil | `STYLE_MATCH {style: "minimalist"}` |
| `weather_fit` | Écart à la chaleur cible ; pluie (extérieur adapté, pas de daim confirmé) | `WARM_ENOUGH {feelsMin: 6}` |
| `silhouette` | Équilibre des volumes : ample + ajusté favorisé, ample + ample pénalisé légèrement, sauf préférence explicite | `BALANCED_VOLUMES` |
| `personal_affinity` | Scores du profil (couleurs, paires, pièces, coupes) | `YOU_LIKED_PAIR {pair: "navy+camel"}` |
| `colorimetry` | Pièces proches du visage (haut, couche, écharpe) dans la palette recommandée | `FLATTERING_NEAR_FACE {color}` |
| `novelty` | Pénalité si portée récemment, bonus léger si peu portée, pénalité si la signature a déjà été proposée ou rejetée | `RARELY_WORN {garment, days: 64}` |

Poids initiaux (constantes, ajustables en Lot 4) : harmonie 0,25 · formalité 0,15 · météo 0,15 · style 0,15 · affinité 0,12 · motifs 0,06 · silhouette 0,05 · colorimétrie 0,04 · nouveauté 0,03.

6. **Diversification** : sélection des 3 tenues finales par MMR (maximal marginal relevance). Deux tenues proposées partagent au plus une pièce principale.
7. **Explication** : les 2 à 4 raisons au plus fort impact positif sont transformées en phrases par des gabarits français (`modules/styling/explain.ts`). Une raison négative tolérée est signalée honnêtement (« Un peu juste pour 6 °C »).

Exemple de rendu : *« Le pull écru et le pantalon marine forment une base neutre. Les mocassins cognac apportent la seule touche chaude, une association que tu as aimée trois fois ce mois-ci. Coupe ample en haut et droite en bas : la silhouette reste équilibrée. Ton trench suffit pour 11 °C sans pluie. »*

### 5.3 Remplacer une pièce

On fixe toutes les autres pièces (`lockedItems`), on évalue toutes les pièces candidates pour l'emplacement visé, puis on renvoie les 8 meilleures avec le delta de score et la raison principale de chacune.

### 5.4 Composition manuelle

L'utilisateur assemble des pièces. Le moteur évalue la tenue (même notation) et affiche les raisons et les éventuels points d'attention, sans bloquer.

## 6. Colorimétrie (indicative, sans VLM)

1. **Questionnaire** (6 questions) → scores de sous-ton, valeur, intensité et contraste.
2. **Photo facultative** : l'utilisateur touche la peau (joue), les cheveux, l'iris et une feuille blanche. La balance des blancs est corrigée à partir de la référence (mise à l'échelle des canaux), puis chaque zone est mesurée en OKLCH (médiane d'un disque de 15 px).
   - Sous-ton : teinte de la peau (h plus jaune ou plus rosé), croisée avec le questionnaire.
   - Valeur : luminance de la peau et des cheveux.
   - Contraste : écart de luminance entre peau, cheveux et yeux.
3. **Fusion** : moyenne pondérée questionnaire (0,6) / photo (0,4). Confiance élevée seulement si les deux sources concordent et si la photo passe les contrôles (référence blanche présente, pas de saturation, luminosité suffisante). Sinon, confiance moyenne ou faible.
4. **Saison** : correspondance (sous-ton, valeur, intensité) → 12 familles. Les palettes de référence sont des données statiques (`modules/colors/palettes.ts`, environ 24 couleurs par famille, plus les neutres conseillés).
5. Messages de limites toujours visibles : éclairage, appareil photo, maquillage, coloration capillaire, bronzage. « Ce résultat est un point de départ, pas un verdict. »

## 7. Profil évolutif

- Chaque interaction produit des `StyleSignal` **pour la personne qui agit** :
  - like d'une tenue : +1 pour chaque style, paire de couleurs et paire de pièces de la tenue ;
  - dislike : −1, ciblé si une raison est donnée (« couleurs » → paires de couleurs seulement ; « une pièce » → cette pièce seulement) ;
  - tenue portée : +2 ;
  - inspiration analysée : +0,5 par tag ;
  - questionnaire : poids de base +3, qui décroissent comme les autres signaux mais restent consultables.
- Agrégation avec demi-vie de 90 jours, puis normalisation → `derived`.
- « Appris récemment » : les plus fortes variations sur 30 jours, affichées en clair et annulables (signal `manual` de neutralisation).
- **Isolation** : `StyleSignal.userId` est toujours l'`actorId` de la session. Un test d'intégration vérifie qu'aucun parcours (y compris le mode couple) ne crée de signal pour l'autre personne.

## 8. Shopping

- **Couverture** : pour chaque contexte (occasion fréquente × saison, pondéré par la semaine type du questionnaire), le moteur compte les tenues valides au-dessus d'un seuil de score (plafonné à 20). Une couverture faible signale un manque. L'emplacement goulot est celui qui a le moins de candidats après filtrage.
- **Couleurs** : histogramme des familles du dressing comparé aux palettes appréciée et recommandée.
- **Redondances** : regroupement des pièces de même sous-catégorie, couleur proche (ΔE OK < 0,06) et formalité ±1. Affiché avec le nombre de ports.
- **Suggestions** : pièces génériques construites à partir des goulots (catégorie, famille de couleur choisie parmi les palettes, formalité cible).
- **Score de polyvalence** d'une pièce hypothétique `h` : on ajoute `h` au dressing, on régénère la couverture, puis
  `score = 100 × (0,6 × nouvelles tenues valides normalisées + 0,3 × contextes débloqués + 0,1 × compatibilité palette)`.
  Justification : les 3 à 5 meilleures tenues contenant `h`, affichées avec les photos des pièces existantes. Un doublon proche est signalé.

## 9. Mode couple (Lot 4)

1. Génération indépendante des K = 15 meilleures tenues pour chaque personne, chacune avec **son** profil.
2. Contrainte : une pièce partagée ne peut apparaître que dans l'une des deux tenues.
3. Score de paire : harmonie entre les deux tenues (neutre commun ou couleur d'écho, pas de choc de couleurs vives), écart de formalité ≤ 1, compatibilité des styles (matrice statique), pénalité « uniforme ».
4. `pairTotal = 0,35 × scoreA + 0,35 × scoreB + 0,30 × pairScore`. Sélection des 3 meilleures paires par MMR.
5. Explication de la paire par des gabarits : « Vous partagez une base marine. Le terracotta de sa chemise répond à ton écharpe rouille. »

## 10. Limites de la génération locale

| Limite | Effet | Parade |
|---|---|---|
| Précision des petits VLM | Sous-catégorie ou coupe parfois fausses | Écran de vérification, confiance affichée, corrections prioritaires |
| Couleurs | Valeurs hex inventées | Mesure pixel, le modèle ne fait que nommer |
| Matière | Non identifiable visuellement | Champ « estimé », non utilisé par le moteur sans confirmation |
| Latence CPU | Jusqu'à environ 2 min par photo | Asynchrone, file de jobs, import en lot |
| Mémoire | Concurrence avec le reste du PC | Un seul modèle, `keep_alive` court, 4B par défaut sans GPU |
| Non-déterminisme | Résultats variables | `temperature: 0`, sorties structurées, prompts versionnés |
| Français des petits modèles | Formulations maladroites | Prompts et clés en anglais ; textes affichés issus de gabarits |
| Mode réflexion | Latence fortement accrue | `think: false` |
| Évolution des modèles | Résultats qui changent après mise à jour | Tag de modèle épinglé, banc d'essai relancé avant tout changement |
