# Modèle de données — Stylist

> Statut : **proposition v1**. SQLite via Prisma. Les valeurs fermées sont des `String` validées par des constantes TypeScript et zod (pas d'`enum` Prisma, voir `TECHNICAL_ARCHITECTURE.md` § 3.4).

## 1. Vue d'ensemble

```
User ─┬─< Garment (owner)
      ├─< GarmentWearer >── Garment          porteurs autorisés (N-N)
      ├── StyleProfile (1-1)                 questionnaire + profil dérivé
      ├─< StyleSignal                        signaux horodatés du profil évolutif
      ├── ColorProfile (1-1)                 colorimétrie physique + palette appréciée
      ├─< Inspiration ──< InspirationTag
      ├─< Outfit ──< OutfitItem >── Garment
      │      └─< OutfitFeedback
      ├─< WearLog >── Garment                ports réels (par pièce et par date)
      ├─< WishlistItem
      └─< AiJob

Garment ─┬─< GarmentImage
         ├─< GarmentColor
         ├─< GarmentSeason / GarmentOccasion / GarmentStyle
         └─< GarmentAnalysis                 sortie brute de l'IA, versionnée

CouplePairing ── Outfit (A) + Outfit (B)
```

## 2. Principes

1. **Une pièce existe une seule fois.** Le partage passe par `GarmentWearer`.
2. **Valeur finale ≠ sortie IA.** `Garment` contient les valeurs retenues. `GarmentAnalysis` conserve la proposition brute du modèle (modèle, version du prompt, confiances). La provenance de chaque champ est suivie dans `Garment.fieldSources`.
3. **Tout ce qui est filtré est relationnel** (couleurs, saisons, occasions, styles, porteurs). Le JSON est réservé aux données affichées ou recalculées.
4. **Le profil évolutif est un journal de signaux** (append-only), agrégé à la lecture. Il reste réversible, explicable et strictement personnel (`userId` obligatoire).
5. **Suppression douce** des pièces (`archivedAt`) pour préserver l'historique des tenues.
6. Les identifiants sont des `cuid()` textuels. Les dates sont en UTC. Une date « jour » (`wornOn`, `forDate`) est stockée en `String` `YYYY-MM-DD` dans le fuseau du foyer, pour éviter les erreurs de fuseau.

## 3. Valeurs fermées (constantes TypeScript)

Définies dans `src/modules/*/constants.ts`, avec libellés français. Clés en anglais, stables.

**Catégories et emplacements**

| category | subcategories (exemples) | slot |
|---|---|---|
| `top` | tshirt, shirt, blouse, polo, tank, sweater, cardigan, sweatshirt, hoodie, bodysuit | `top` (cardigan, gilet : `mid`) |
| `bottom` | trousers, jeans, chinos, shorts, skirt | `bottom` |
| `dress` | dress, jumpsuit | `onepiece` |
| `outerwear` | coat, trench, jacket, blazer, parka, puffer, raincoat | `outer` (blazer : `mid` ou `outer`) |
| `shoes` | sneakers, loafers, boots, ankle_boots, heels, flats, sandals, derbies | `shoes` |
| `accessory` | bag, belt, scarf, hat, jewelry, sunglasses, tie, watch | `accessory` |
| `sport`, `loungewear`, `underwear` | … | exclus des suggestions par défaut |

**Autres valeurs**

- `pattern` : solid, stripes, checks, plaid, floral, print, dots, animal, textured, other
- `fit` : slim, regular, relaxed, oversized, tailored, cropped
- `length` : short, midi, long, null
- `style` : minimalist, classic, casual, preppy, workwear, streetwear, romantic, boho, rock, sporty, elegant, avantgarde
- `season` : spring, summer, autumn, winter
- `occasion` : everyday, work, work_formal, date, dinner, party, ceremony, active, travel, home
- `availability` : available, laundry, repair, stored, lent, archived
- `formality` : entier de 1 à 5 · `warmth` : entier de 1 à 5
- `fieldSource` : `ai` (estimé, non confirmé), `user` (saisi ou confirmé), `computed` (calculé, ex. couleurs pixel)

## 4. Entités

### User

| Champ | Type | Note |
|---|---|---|
| id | String @id | |
| name | String | « Mathis », … |
| avatarImageId | String? | |
| locationName, latitude, longitude | String?, Float?, Float? | météo |
| timezone | String | défaut `Europe/Paris` **[H]** |
| settings | Json | seuil « peu portée », occasions fréquentes… (validé zod) |
| createdAt, updatedAt | DateTime | |

### Garment

| Champ | Type | Note |
|---|---|---|
| id | String @id | |
| ownerId | String → User | propriétaire unique |
| category, subcategory | String, String? | |
| pattern, fit, length | String? | |
| formality, warmth | Int? | 1–5 |
| materialLabel | String? | saisi par l'utilisateur (étiquette) |
| materialEstimate | String? | estimation IA, **toujours affichée « estimée »** |
| brand, size, notes | String? | |
| favorite | Boolean | |
| availability | String | défaut `available` |
| status | String | `draft` (en analyse) · `to_review` · `ready` |
| fieldSources | Json | `{ category: 'user', pattern: 'ai', … }` |
| primaryImageId | String? | |
| wearCount | Int | dénormalisé, mis à jour à chaque WearLog |
| lastWornOn | String? | `YYYY-MM-DD`, dénormalisé |
| acquiredOn | String? | |
| archivedAt | DateTime? | suppression douce |
| createdAt, updatedAt | DateTime | |

Index : `(ownerId, category)`, `(availability)`, `(lastWornOn)`.

### GarmentWearer — porteurs autorisés

| Champ | Type |
|---|---|
| garmentId | → Garment |
| userId | → User |
| @@id([garmentId, userId]) | |

À la création, une ligne pour le propriétaire est insérée. « Partagée » ⇔ il existe un porteur ≠ propriétaire. Invariant applicatif : le propriétaire peut se retirer des porteurs (pièce prêtée durablement), mais au moins un porteur doit subsister.

### GarmentImage

| Champ | Type | Note |
|---|---|---|
| id | String @id | = UUID utilisé dans les chemins |
| garmentId | String? | null pour un avatar ou une photo de colorimétrie |
| ownerId | → User | |
| originalExt | String | `jpg`, `png`, `webp` |
| width, height, bytes | Int | |
| kind | String | `garment`, `inspiration`, `avatar`, `colorimetry`, `candidate` |
| sortOrder | Int | |
| createdAt | DateTime | |

En pratique, une seule table `Image` (champ `kind`) sert à toutes les images. On la nomme **`Image`** dans le schéma.

### GarmentColor

| Champ | Type | Note |
|---|---|---|
| id | String @id | |
| garmentId | → Garment | |
| hex | String | couleur mesurée (`computed`) ou choisie |
| l, c, h | Float | OKLCH, pour les calculs d'harmonie et de proximité |
| family | String | white, black, grey, navy, blue, … (dérivée) |
| name | String? | nom fin (« camel », « bordeaux »), IA ou utilisateur |
| proportion | Float | 0–1 |
| isNeutral | Boolean | dérivé (chroma faible ou neutres de mode : marine, camel, kaki, denim) |
| rank | Int | 0 = dominante |

### GarmentSeason / GarmentOccasion / GarmentStyle

Tables de liaison simples `(garmentId, value)` avec clé primaire composite. Elles permettent un filtrage SQL direct.

### GarmentAnalysis — sortie IA brute

| Champ | Type |
|---|---|
| id | String @id |
| garmentId | → Garment |
| model | String (ex. `qwen3-vl:8b`) |
| promptVersion | String (ex. `garment.v1`) |
| output | Json (sortie validée zod, avec confiances par champ) |
| durationMs | Int |
| createdAt | DateTime |

On peut relancer une analyse (nouveau modèle) sans écraser les champs confirmés par l'utilisateur.

### StyleProfile (1-1 User)

| Champ | Type | Note |
|---|---|---|
| userId | String @id → User | |
| questionnaire | Json | réponses brutes, versionnées (`version`) |
| questionnaireCompletedAt | DateTime? | |
| derived | Json | profil agrégé en cache : poids par style, couleur, coupe, paires de couleurs, catégories ; « appris récemment » |
| derivedAt | DateTime? | invalidé à chaque nouveau signal |
| portrait | String? | texte éditorial (template ou LLM) |
| pinned | Json | éléments épinglés ou rejetés par l'utilisateur |

### StyleSignal — journal du profil évolutif

| Champ | Type | Note |
|---|---|---|
| id | String @id | |
| userId | → User | **toujours l'acteur** |
| source | String | `questionnaire`, `outfit_like`, `outfit_dislike`, `outfit_worn`, `inspiration`, `garment_edit`, `manual` |
| dimension | String | `style`, `color_family`, `color_pair`, `fit`, `pattern`, `category`, `garment`, `garment_pair`, `formality` |
| key | String | ex. `minimalist`, `navy+camel`, `garment:<id>` |
| weight | Float | ex. +1 like, −1 dislike, +2 porté, +0,5 inspiration |
| refType, refId | String? | lien vers la tenue, l'inspiration… |
| createdAt | DateTime | sert à la décroissance (demi-vie de 90 jours) |

Index : `(userId, dimension, key)`, `(userId, createdAt)`.

Agrégation : `score(dimension, key) = Σ weight × 0.5^(âge_jours / 90)`, bornée et normalisée dans [−1, 1]. Le volume attendu (quelques milliers de lignes par personne) permet un calcul à la volée, avec cache dans `StyleProfile.derived`.

### ColorProfile (1-1 User)

| Champ | Type | Note |
|---|---|---|
| userId | String @id | |
| undertone | String? | warm, cool, neutral |
| value | String? | light, medium, deep |
| chroma | String? | soft, bright |
| contrast | String? | low, medium, high |
| season | String? | une des 12 familles (ex. `soft_autumn`) |
| confidence | String? | low, medium, high |
| source | String? | `questionnaire`, `photo+questionnaire`, `manual` |
| measurements | Json? | couleurs mesurées (peau, cheveux, yeux, référence blanche) et réponses |
| recommendedPalette | Json? | surcharge manuelle ; sinon palette de la saison |
| likedPalette | Json | couleurs appréciées (hex + origine : questionnaire, likes, inspirations, manuel) |
| photoImageId | String? | |
| updatedAt | DateTime | |

### Inspiration

| Champ | Type |
|---|---|
| id | String @id |
| userId | → User |
| imageId | → Image |
| source | String (`upload`, `share`, `url`) |
| sourceUrl | String? |
| note | String? |
| analysis | Json? (palette, silhouettes, coupes, superpositions, accessoires, styles, confiances) |
| analysisStatus | String (`pending`, `done`, `failed`, `edited`) |
| createdAt | DateTime |

`InspirationTag (inspirationId, dimension, key)` normalise les tags pour les filtres et l'agrégation du profil.

### Outfit

| Champ | Type | Note |
|---|---|---|
| id | String @id | |
| userId | → User | personne qui porte la tenue |
| origin | String | `suggestion`, `manual`, `couple` |
| forDate | String | `YYYY-MM-DD` |
| occasion | String | |
| weather | Json? | instantané de la météo utilisée |
| score | Float | score total du moteur |
| scoreBreakdown | Json | composantes et raisons (codes + paramètres) |
| explanation | String | texte affiché (généré depuis les raisons) |
| status | String | `proposed`, `saved`, `accepted`, `worn`, `dismissed` |
| signature | String | hash trié des `garmentId` (dédoublonnage, « déjà vue ») |
| engineVersion | String | |
| createdAt | DateTime | |

Index : `(userId, forDate)`, `(userId, signature)`.

### OutfitItem

| Champ | Type |
|---|---|
| outfitId | → Outfit |
| garmentId | → Garment |
| slot | String (`top`, `mid`, `bottom`, `onepiece`, `outer`, `shoes`, `accessory`) |
| position | Int |
| @@id([outfitId, garmentId]) | |

### OutfitFeedback

| Champ | Type | Note |
|---|---|---|
| id | String @id | |
| outfitId | → Outfit | |
| userId | → User | doit être égal à `Outfit.userId` (vérifié par le service) |
| rating | Int | +1 / −1 |
| reasons | Json | ex. `["colors", "too_formal"]`, `{ garmentId }` |
| createdAt | DateTime | |

Le feedback produit des `StyleSignal` **pour `userId` seulement**.

### WearLog

| Champ | Type |
|---|---|
| id | String @id |
| userId | → User (qui a porté) |
| garmentId | → Garment |
| outfitId | String? |
| wornOn | String `YYYY-MM-DD` |
| @@unique([userId, garmentId, wornOn]) | |

Sert au journal, aux pièces « peu portées », à la pénalité de répétition et à la réservation des pièces partagées.

### CouplePairing

| Champ | Type |
|---|---|
| id | String @id |
| createdById | → User |
| outfitAId | → Outfit (personne A) |
| outfitBId | → Outfit (personne B) |
| occasion, forDate | String |
| pairScore | Float |
| pairBreakdown | Json |
| explanation | String |
| status | String (`proposed`, `saved`, `worn`, `dismissed`) |
| createdAt | DateTime |

`PairFeedback (pairingId, userId, rating)` : avis sur la paire, sans effet sur les profils individuels.

### WishlistItem

| Champ | Type | Note |
|---|---|---|
| id | String @id | |
| userId | → User | |
| title | String | « Mocassins cuir foncé » |
| category, subcategory | String, String? | |
| colorHex, colorFamily | String? | |
| formality | Int? | |
| attributes | Json? | coupe, motif, saisons |
| imageId | String? | photo prise en magasin |
| origin | String | `gap_suggestion`, `manual`, `evaluation` |
| versatility | Json? | score + tenues justificatives (ids de pièces), avec date du calcul |
| status | String | `idea`, `wanted`, `bought`, `dropped` |
| boughtGarmentId | String? | pièce créée lors de l'achat |
| createdAt, updatedAt | DateTime | |

### AiJob

| Champ | Type |
|---|---|
| id | String @id |
| userId | → User |
| type | String (`garment_analysis`, `inspiration_analysis`, `candidate_analysis`, `portrait`) |
| status | String (`queued`, `running`, `done`, `failed`) |
| payload, result | Json |
| error | String? |
| attempts | Int |
| createdAt, startedAt, finishedAt | DateTime |

Index : `(status, createdAt)`.

## 5. Règles d'accès (appliquées dans les services)

| Ressource | Lire | Modifier |
|---|---|---|
| Garment | les deux utilisateurs | propriétaire (tous champs) ; porteur : `availability` + WearLog |
| GarmentWearer | les deux | propriétaire |
| StyleProfile, StyleSignal, ColorProfile | propriétaire du profil. **Décision : l'autre ne voit rien de ces données dans l'interface.** Le mode couple (Lot 4) les lit côté serveur pour calculer les tenues, sans jamais les afficher. | propriétaire |
| Inspiration | propriétaire (non visible par l'autre dans l'interface) | propriétaire |
| Outfit, OutfitFeedback, WearLog | propriétaire ; l'autre voit seulement les tenues de couple | propriétaire |
| WishlistItem | propriétaire (non visible par l'autre dans l'interface) | propriétaire |
| CouplePairing | les deux | les deux (statut) ; feedback individuel via OutfitFeedback |

## 6. Requête de référence : pièces portables pour une personne et une date

```sql
SELECT g.* FROM Garment g
JOIN GarmentWearer w ON w.garmentId = g.id AND w.userId = :actor
WHERE g.archivedAt IS NULL
  AND g.status IN ('to_review','ready')
  AND g.availability = 'available'
  AND g.category NOT IN ('underwear')
  AND NOT EXISTS (                         -- pièce partagée déjà réservée par l'autre ce jour-là
    SELECT 1 FROM WearLog l
    WHERE l.garmentId = g.id AND l.wornOn = :date AND l.userId <> :actor)
  AND NOT EXISTS (
    SELECT 1 FROM OutfitItem i JOIN Outfit o ON o.id = i.outfitId
    WHERE i.garmentId = g.id AND o.forDate = :date
      AND o.userId <> :actor AND o.status IN ('accepted','worn'));
```

Implémentée avec Prisma dans `modules/garments/service.ts#listWearable(actorId, date)`.

## 7. Esquisse de schéma Prisma

```prisma
datasource db { provider = "sqlite"; url = env("DATABASE_URL") }
generator client { provider = "prisma-client-js" }

model User {
  id          String   @id @default(cuid())
  name        String
  avatarImageId String?
  locationName String?
  latitude    Float?
  longitude   Float?
  timezone    String   @default("Europe/Paris")
  settings    Json     @default("{}")
  ownedGarments Garment[]       @relation("owner")
  wearable    GarmentWearer[]
  styleProfile StyleProfile?
  colorProfile ColorProfile?
  signals     StyleSignal[]
  inspirations Inspiration[]
  outfits     Outfit[]
  wearLogs    WearLog[]
  wishlist    WishlistItem[]
  jobs        AiJob[]
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}

model Garment {
  id            String   @id @default(cuid())
  ownerId       String
  owner         User     @relation("owner", fields: [ownerId], references: [id])
  category      String
  subcategory   String?
  pattern       String?
  fit           String?
  length        String?
  formality     Int?
  warmth        Int?
  materialLabel String?
  materialEstimate String?
  brand         String?
  size          String?
  notes         String?
  favorite      Boolean  @default(false)
  availability  String   @default("available")
  status        String   @default("draft")
  fieldSources  Json     @default("{}")
  primaryImageId String?
  wearCount     Int      @default(0)
  lastWornOn    String?
  acquiredOn    String?
  archivedAt    DateTime?
  wearers       GarmentWearer[]
  images        Image[]
  colors        GarmentColor[]
  seasons       GarmentSeason[]
  occasions     GarmentOccasion[]
  styles        GarmentStyle[]
  analyses      GarmentAnalysis[]
  outfitItems   OutfitItem[]
  wearLogs      WearLog[]
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
  @@index([ownerId, category])
  @@index([availability])
}

model GarmentWearer {
  garmentId String
  userId    String
  garment   Garment @relation(fields: [garmentId], references: [id], onDelete: Cascade)
  user      User    @relation(fields: [userId], references: [id])
  @@id([garmentId, userId])
}

// Image, GarmentColor, GarmentSeason, GarmentOccasion, GarmentStyle, GarmentAnalysis,
// StyleProfile, StyleSignal, ColorProfile, Inspiration, InspirationTag, Outfit, OutfitItem,
// OutfitFeedback, WearLog, CouplePairing, PairFeedback, WishlistItem, AiJob :
// à écrire tels que décrits au § 4, lors de la tâche L1-03 (puis au fil des lots).
```

Le schéma complet est écrit au fil des lots : seules les tables nécessaires au lot en cours sont créées, via des migrations successives.

## 8. Évolution et migrations

- Une migration Prisma par tâche qui modifie le schéma, nommée de façon explicite (`add_outfits`, `add_style_signals`…).
- La taxonomie (constantes TypeScript) peut évoluer sans migration. Retirer une valeur demande un script de remappage (`scripts/migrations/`).
- `engineVersion` et `promptVersion` permettent de recalculer ou de comparer sans perdre l'historique.


## Addendum (Lots 3 et 4)

Tables ajoutées : `StyleSignal`, `ColorProfile`, `WishlistItem` (Lot 3) ; `CouplePairing` (A = personne qui a généré le duo, B = l'autre ; chaque tenue est un `Outfit` d'origine `couple` appartenant à la personne qui la porte) et `PairFeedback` (Lot 4). Les suggestions écartées et l'état « Adapter à mon usage » sont dans `StyleProfile.pinned` (`dismissedSuggestions`, `ignored`, `usageOff`). Voir `prisma/schema.prisma` pour le schéma exact.
