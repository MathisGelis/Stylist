# UX et direction artistique — Stylist

> Statut : **proposition v1**. La direction artistique est une priorité absolue : en cas de doute, on retire un élément plutôt que d'en ajouter un.

## 1. Intention

Un magazine de mode calme, pas un tableau de bord. Les photographies de vêtements sont le contenu principal. Le texte est rare, précis, éditorial. L'interface se retire derrière les images.

Trois mots : **sobre, tactile, posé.**

### Ce que l'on fait

- De grandes images au format 4:5 sur fond Stone clair, sans cadre.
- Des titres en serif, grands, avec de l'air.
- Des listes et des grilles séparées par l'espace plutôt que par des bordures.
- Un seul appel à l'action principal par écran, en texte souligné ou en bouton Ink plein, de taille modeste.
- Des chiffres rares, toujours en phrase (« Porté 4 fois cet automne ») plutôt qu'en graphique.

### Ce que l'on ne fait jamais

- Dégradés, violet, néon, glassmorphism.
- Ombres portées marquées. Une ombre de 1 px très diffuse est tolérée sur les éléments flottants (sheets).
- Cartes imbriquées, bordures autour de tout, badges colorés.
- Grands boutons pleins colorés, icônes remplies, illustrations 3D « startup ».
- Statistiques en tuiles, jauges, camemberts.

## 2. Système visuel

### 2.1 Couleurs

| Token | Hex | Usage |
|---|---|---|
| `ivory` | `#F5F2EC` | Fond principal |
| `paper` | `#FBF9F5` | Surfaces surélevées (sheets, menus) |
| `stone` | `#DAD5CB` | Séparateurs, fonds d'image, états désactivés |
| `stone-soft` | `#E8E4DC` | Fond des vignettes de vêtements |
| `taupe` | `#B7AA98` | Décoratif uniquement : filets, puces, placeholders. **Jamais pour du texte** (contraste 2,0:1 sur Ivory). |
| `olive` | `#74776B` | Accent : sélection, focus, indicateurs. Texte uniquement ≥ 18 px (contraste 4,1:1). |
| `olive-deep` | `#5F6257` | Liens et accent textuel de petite taille (5,6:1) |
| `ink` | `#242421` | Texte principal, boutons primaires (14:1) |
| `ink-muted` | `#5C5A54` | Texte secondaire (6,2:1) |
| `danger` | `#8A4B3A` | Erreurs, suppression (brique éteinte) |

Mode sombre : non prévu au Lot 1 **[H]**. Les tokens sont nommés par rôle (`bg`, `fg`, `fg-muted`, `accent`, `line`) pour pouvoir l'ajouter plus tard.

### 2.2 Typographie

Polices auto-hébergées via `next/font` (Google Fonts, licence OFL), sans appel réseau à l'exécution.

| Rôle | Proposition | Alternatives | Usage |
|---|---|---|---|
| Display serif | **Cormorant Garamond** (500, 600) | Newsreader, EB Garamond, Instrument Serif | Titres d'écran, titres de tenue, citations. **Uniquement ≥ 24 px** : trop fine en petit. |
| Interface sans | **Instrument Sans** (400, 500) | Inter Tight, Geist, DM Sans | Tout le reste |

Échelle (mobile / desktop) :

| Style | Police | Taille | Interligne | Remarque |
|---|---|---|---|---|
| `display-xl` | serif 500 | 40 / 64 px | 1,05 | Titre d'accueil (« Mardi, 11 °C ») |
| `display-l` | serif 500 | 32 / 44 px | 1,1 | Titre d'écran |
| `display-m` | serif 500 | 24 / 30 px | 1,15 | Titre de section, nom de tenue |
| `body` | sans 400 | 16 px | 1,5 | |
| `body-s` | sans 400 | 14 px | 1,45 | Métadonnées |
| `label` | sans 500 | 11–12 px | 1,2 | MAJUSCULES, interlettrage +0,08em : filtres, onglets, étiquettes |

### 2.3 Espacement, grille, formes

- Base 4 px. Échelle : 4, 8, 12, 16, 24, 32, 48, 64, 96.
- Marges de page : 20 px (mobile), 48 px (tablette), 80 px (desktop) ; largeur de contenu max 1280 px ; texte courant max 64 caractères.
- Grille dressing : 2 colonnes (mobile), 3 (tablette), 4–5 (desktop) ; gouttière de 12 / 16 / 24 px.
- Rayons : 6 px pour les images et les champs, 10 px pour les sheets, pas de pilules sauf pour les chips de filtre (rayon complet, 32 px de haut).
- Séparateurs : 1 px `stone`, utilisés avec parcimonie (listes de réglages).

### 2.4 Iconographie

`lucide-react`, trait de 1,25 px, taille 20 px (24 px dans la barre de navigation), couleur `ink`. Toujours accompagnée d'un libellé dans la navigation. Pas d'icônes décoratives dans les titres.

### 2.5 Mouvement

- Durées : 150 ms (états), 250 ms (apparitions), 400 ms (transitions de page). Courbe `cubic-bezier(0.2, 0, 0, 1)`.
- Apparition des images : fondu de 0 à 1 sur 250 ms après chargement, sur un placeholder `stone-soft`.
- Transitions de page : View Transitions API (fondu croisé, image partagée de la vignette vers la fiche).
- Sheets : glissement depuis le bas (mobile), depuis la droite (desktop).
- `prefers-reduced-motion` : fondus seulement.

### 2.6 Photographie

- Vignette : ratio 4:5, `object-fit: contain` sur fond `stone-soft` (les photos non détourées restent élégantes), padding interne de 8 %.
- Fiche : image principale en grand ; galerie horizontale si plusieurs photos.
- Conseils de prise de vue affichés au premier ajout : « À plat ou sur cintre, fond uni, lumière du jour. »

### 2.7 Ton éditorial

- Tutoiement **[H]**, phrases courtes, pas d'emoji, pas de point d'exclamation.
- Les états vides et les explications parlent comme un styliste : précis, bienveillant, jamais prescriptif.
- Exemples : « Ton dressing commence ici. » · « Rien à te proposer pour l'instant : il me manque des chaussures disponibles. » · « Estimé — à confirmer. »

## 3. Navigation

**Mobile** : barre inférieure fixe, 5 entrées, icône + libellé en `label` : Aujourd'hui · Dressing · Découvrir · Shopping · Profil. Fond `ivory` avec un filet `stone` au-dessus, pas de flou. Un bouton d'ajout contextuel (« + ») apparaît en haut à droite des écrans concernés, pas de bouton flottant permanent.

**Desktop (≥ 1024 px)** : en-tête horizontal éditorial. Mot-symbole « Stylist » en serif à gauche, navigation en `label` au centre, sélecteur de profil (initiale) à droite. Pas de barre latérale de type tableau de bord.

**Sélecteur de personne** : dans Dressing et Aujourd'hui, un en-tête discret « [Moi] · [Prénom] » permet de voir le dressing de l'autre ou de passer en mode couple.

## 4. Écrans

Notation : **Composants** · **États** (chargement, vide, erreur) · **Interactions**.

### 4.0 Connexion — `/login`

- Deux portraits circulaires (photo ou initiale en serif), prénoms dessous. Toucher un portrait ouvre directement l'application : pas de code.
- Desktop : centré, beaucoup d'air, mot-symbole au-dessus.

### 4.1 Premier lancement (onboarding)

1. « Bienvenue, Mathis. » Trois phrases sur ce que fait l'application.
2. Questionnaire de style (§ 4.9), interruptible et reprenable.
3. Ville pour la météo (autocomplétion par géocodage, ou bouton « Utiliser ma position »).
4. « Ajoute tes premières pièces » : conseils photo, puis import multiple.
5. Arrivée sur l'accueil avec un état vide guidé.

### 4.2 Aujourd'hui — `/`

**Composants**

- En-tête éditorial : date (« Mardi 15 décembre ») en `label`, puis en `display-xl` la synthèse météo (« 9 °C, pluie l'après-midi »). Lien discret « Changer de jour » (aujourd'hui, demain, après-demain).
- Sélecteur d'occasion : rangée horizontale de chips en `label` (Quotidien, Travail, Dîner…). L'occasion par défaut dépend du jour (réglage).
- **Tenue principale** : grande composition des pièces en planche éditoriale (grille asymétrique : pièce principale grande, les autres plus petites, alignées), titre en serif (« Marine et cognac »), explication en 2 à 4 phrases.
- Actions sous la tenue, en texte et icônes fines : J'aime · Je n'aime pas · Remplacer · **Je la porte**.
- Deux autres propositions en vignettes horizontales (« Autres idées »), plus un lien « Encore d'autres propositions ».
- Accès rapides en bas : « Tenue à deux », « Composer moi-même », « Journal ».

**États**

- Chargement : silhouettes `stone-soft` à la forme de la planche (pas de spinner).
- Dressing vide : grande typographie « Ton dressing commence ici. », sous-texte, bouton « Ajouter une pièce », image d'illustration en trait fin (cintre).
- Dressing insuffisant : liste des emplacements manquants (« Il te manque : chaussures »).
- Météo indisponible : « Météo indisponible — tenues proposées sans en tenir compte. »
- Tenue portée déjà enregistrée aujourd'hui : la planche affiche « Portée aujourd'hui » et propose « Demain ».

**Interactions**

- Balayage horizontal entre les propositions (mobile) ; flèches au clavier (desktop).
- « Je n'aime pas » ouvre un mini-sheet de raisons facultatives (chips), puis passe à la tenue suivante.
- « Remplacer » ouvre le sheet de remplacement (§ 4.6).
- « Je la porte » : confirmation douce (toast « Bonne journée. Tenue ajoutée au journal. »), annulable pendant 5 s.

### 4.3 Dressing — `/wardrobe`

**Composants**

- Titre `display-l` « Dressing », sous-titre en phrase (« 84 pièces, dont 6 à vérifier »).
- Bascule : Le mien · Celui de [Prénom] · Ce que je peux porter.
- Barre de recherche discrète (icône loupe ; elle s'étend au toucher).
- Rangée de filtres rapides (chips) : Catégorie, Couleur, Saison, Occasion, Favoris, Peu portées, À vérifier. « Filtres » ouvre un sheet complet.
- Grille de vignettes : image 4:5, sous l'image une ligne `body-s` (sous-catégorie · couleur), et au besoin des indicateurs fins : cœur (favori), point olive (à vérifier), icône de partage (partagée), libellé « Au lavage ».
- Regroupement facultatif par catégorie, avec titres de section en serif.

**États**

- Vide (le mien) : « Ton dressing commence ici. » + conseils photo + bouton « Ajouter des pièces ».
- Vide (le sien) : « [Prénom] n'a pas encore ajouté de pièces. »
- Filtres sans résultat : « Aucune pièce ne correspond. » + « Effacer les filtres ».
- Analyse en cours : la vignette montre la photo avec un fin trait animé en bas et le libellé « Analyse… ».

**Interactions**

- Toucher une vignette ouvre la fiche (transition d'image partagée).
- Appui long (mobile) ou survol (desktop) : actions rapides (favori, au lavage, disponible).
- « + » ouvre le parcours d'ajout.

### 4.4 Ajout de pièces — `/wardrobe/new`

1. Choix : Prendre une photo · Choisir dans la galerie (multi-sélection).
2. Aperçu des images sélectionnées. Recadrage optionnel (carré ou 4:5) pour isoler la pièce.
3. « Ajouter » : envoi avec une barre de progression fine, puis retour au dressing où les pièces apparaissent en « Analyse… ».
4. Une notification discrète (toast) signale que l'analyse est terminée : « 3 pièces prêtes à vérifier ».

### 4.5 Fiche pièce et vérification — `/wardrobe/[id]`

**Composants**

- Image principale + galerie. Ajouter une photo (étiquette de composition, dos…).
- Titre serif (« Pull col rond écru »), propriétaire et porteurs (« À toi · Partagée avec [Prénom] »).
- Bloc Disponibilité (sélecteur segmenté : Disponible, Au lavage, Réparation, Rangée, Prêtée).
- Caractéristiques en liste éditoriale (libellé en `label`, valeur en `body`). Chaque valeur estimée porte « estimé » en `ink-muted` et une pastille olive si la confiance est faible. Toucher une valeur l'édite sur place (select, chips, nuancier).
- Couleurs : pastilles avec leur nom ; pipette sur la photo pour corriger.
- Matière : « Matière estimée : laine ? » ; champ « Composition (étiquette) » pour la saisie certaine.
- Historique : « Portée 7 fois · dernière fois le 2 décembre » ; tenues récentes en petites vignettes.
- Associations : « Va bien avec » — les 6 pièces les plus souvent associées dans les tenues aimées ou portées.
- Actions : Favori, Partager avec [Prénom], Modifier, Archiver.

**Mode vérification** (status `to_review`) : en-tête « À vérifier — 3 points à confirmer », champs à faible confiance en premier, bouton « Tout est correct » en bas.

**Consultation du dressing de l'autre** : mêmes informations en lecture seule ; actions limitées à « Au lavage » et « Je la porte » si l'on est porteur.

### 4.6 Remplacement d'une pièce (sheet)

- Titre « Remplacer le pull ».
- Liste horizontale d'alternatives classées (vignettes), chacune avec une raison courte (« Même formalité, plus chaud »).
- Toucher une alternative met à jour la tenue et son explication. « Annuler » restaure l'état précédent.
- Vide : « Aucune autre pièce ne fonctionne ici avec le reste de la tenue. »

### 4.7 Tenue — `/outfits/[id]`

Planche éditoriale en grand, explication complète, détail des raisons (liste dépliable « Pourquoi ça marche », sans scores chiffrés), actions (J'aime, Enregistrer, Je la porte, Remplacer), contexte (date, occasion, météo).

### 4.8 Journal — `/outfits/journal`

- Liste chronologique par semaine, en planches compactes : date, occasion, statut (Portée, Aimée, Écartée).
- Filtres : Portées · Aimées · Enregistrées · Tenues à deux.
- Une phrase en tête de mois, sans graphique : « En novembre, tu as surtout porté du marine et du gris. »
- Vide : « Ton journal se remplira au fil des jours. »

### 4.9 Découvrir — `/discover`

Trois sections, présentées comme les rubriques d'un magazine :

**Mon style** (`/discover/style`)
- Portrait éditorial en serif (3 à 5 phrases).
- Styles dominants en mots (pas en barres) : « Minimaliste, classique, avec une touche workwear ».
- Associations préférées (paires de couleurs en pastilles doubles), coupes favorites.
- « Ce que j'ai appris récemment » : 3 éléments, chacun avec « C'est juste » / « Pas vraiment ».
- Accès au questionnaire (modifiable).

**Questionnaire** : une question par écran, choix visuels (vignettes, pastilles), progression en fine ligne, « Passer » toujours possible, sauvegarde automatique.

**Inspirations** (`/discover/inspirations`)
- Mosaïque (masonry) pleine largeur, sans légende.
- « + » : Galerie · URL d'image. Astuce affichée une fois : dans Pinterest, « Enregistrer l'image » ou capture d'écran, puis import depuis la galerie.
- Fiche inspiration : image, puis « Ce que j'y vois » (palette extraite, silhouette, coupes, superpositions, accessoires, styles), chaque élément étant corrigeable ou supprimable. « Dans ton dressing » : pièces proches du look.
- Vide : « Rassemble ici les silhouettes qui te parlent. Captures d'écran, photos, Pinterest. »

**Couleurs** (`/discover/colors`)
- Deux colonnes (ou deux sections sur mobile) : « Ce qui te flatte » (colorimétrie, avec la confiance indiquée en toutes lettres) et « Ce que tu aimes ».
- Comparaison : Tes alliées · À porter loin du visage · À explorer.
- Parcours d'analyse : questionnaire → photo facultative (guide : lumière du jour, feuille blanche) → points à toucher sur la photo → résultat avec limites → ajustement manuel (sélecteurs sous-ton, valeur, intensité, ou choix direct de la famille).
- Vide : « Découvre les couleurs qui s'accordent à ton teint. Deux minutes, sans engagement. »

### 4.10 Shopping — `/shopping`

- **À considérer** : 3 à 5 suggestions maximum, chacune en bloc éditorial — titre (« Un mocassin cuir foncé »), raison (« Débloque 9 tenues de travail en hiver »), score de polyvalence en toutes lettres et en nombre discret, aperçu de 3 tenues rendues possibles (vignettes des pièces existantes). Actions : Ajouter à mes envies · Pas intéressé.
- **Ton dressing en bref** (phrases, pas de graphiques) : manques, couleurs peu présentes, redondances (« 4 t-shirts blancs, dont 2 jamais portés »).
- **Évaluer une pièce** : photo en magasin ou description. Résultat : score, tenues possibles, doublons éventuels, compatibilité avec les palettes.
- **Mes envies** (`/shopping/wishlist`) : liste par statut (Idées, Envies, Achetées). « Je l'ai achetée » crée la pièce avec les caractéristiques préremplies et propose d'ajouter la photo.
- Vide (dressing < 15 pièces) : « Les conseils d'achat seront pertinents quand ton dressing sera mieux représenté. Ajoute encore quelques pièces. »

### 4.11 Tenue à deux — `/couple` (feuille ou page)

- Entrée depuis l'accueil et depuis une tenue.
- Choix de l'occasion et de la date ; météo commune.
- Résultat : deux planches côte à côte (desktop) ou superposées avec les prénoms (mobile), explication de la paire en serif italique.
- Actions : J'aime (ma tenue) · Remplacer (dans ma tenue) · Autre paire · Enregistrer la paire.
- Remplacer une pièce de l'autre : possible pour proposer, sans enregistrer de feedback en son nom.
- Vide : « Il faut quelques pièces de chacun pour composer une tenue à deux. »

### 4.12 Profil — `/profile`

Liste éditoriale sobre : Mon compte (nom, avatar) · Météo (ville) · Préférences (occasion par défaut selon le jour, seuil « peu portée », ne pas reproposer une pièce portée la veille) · Changer de profil · Données (exporter, dernière sauvegarde) · IA (modèle, état, file d'analyses, relancer les analyses échouées) · À propos (version, attribution Open-Meteo).

### 4.13 États transverses

- **Hors ligne / serveur injoignable** : page plein écran, mot-symbole, « Le dressing est hors de portée. Vérifie que l'ordinateur est allumé et Tailscale connecté. »
- **IA indisponible** : bannière fine dans les écrans d'ajout : « Analyse automatique en pause. Tu peux remplir la fiche toi-même. » Les suggestions continuent de fonctionner, car elles n'utilisent pas le LLM.
- **Erreurs** : message en phrase claire, action proposée, jamais de code technique.

## 5. Parcours clés

**P1 — Ajouter une pièce** : Dressing → + → Galerie → 1-n photos → Ajouter → (navigation libre) → toast « prêtes à vérifier » → fiche en mode vérification → correction de 1 à 3 champs → « Tout est correct ». Cible : < 30 s d'attention humaine par pièce.

**P2 — S'habiller le matin** : Ouvrir l'app → Aujourd'hui (météo + occasion par défaut) → tenue 1 → Remplacer les chaussures → Je la porte. Cible : < 20 s.

**P3 — Apprendre** : Je n'aime pas → raison « Couleurs » → nouvelle tenue → plus tard, « Ce que j'ai appris » reflète la préférence.

**P4 — Inspiration** : Pinterest → capture d'écran → Stylist → Inspirations → + → Galerie → inspiration créée → analyse → correction d'un tag → le profil intègre les tags.

**P5 — Colorimétrie** : Découvrir → Couleurs → questionnaire → photo + 4 touches → résultat « Automne doux, confiance moyenne » → ajustement du sous-ton → comparaison des palettes.

**P6 — Évaluer un achat en magasin** : Shopping → Évaluer → photo → analyse (attente) → score 72, 11 tenues possibles, aucun doublon → Ajouter aux envies.

**P7 — Tenue à deux** : Aujourd'hui → Tenue à deux → Dîner, samedi → paire 1 → J'aime → Enregistrer.

## 6. Composants à construire

`AppShell`, `BottomNav`, `TopNav`, `PageHeader` (titre serif + sous-titre), `Chip`, `ChipRow`, `Sheet`, `GarmentTile`, `GarmentGrid`, `GarmentField` (valeur + provenance + édition sur place), `ColorSwatch`, `ColorPicker` (nuancier + pipette), `OutfitBoard` (planche éditoriale responsive), `OutfitActions`, `ExplanationText`, `SwapSheet`, `WeatherLine`, `OccasionPicker`, `EmptyState` (titre serif, texte, action, illustration en trait), `ConfidenceNote`, `JobProgress`, `QuestionStep`, `PaletteCompare`, `Toast`.

Chaque composant est développé avec ses états (chargement, vide, erreur) et vérifié sur mobile (390 px) et desktop (1440 px) via des captures Playwright.


## Addendum (Lot 4)

- **Tenue à deux** (`/couple`) : titre du duo en serif, explication du duo en serif italique, puis deux colonnes « Toi » (tenue interactive, remplaçable) et le prénom de l'autre (tenue en lecture seule, avec la mention qu'elle réagit depuis son propre profil). Actions sur le duo séparées de celles sur sa propre tenue. L'autre personne est prévenue par un bandeau discret sur son accueil.
- **Raccourcis clavier (bureau)** : `g` puis `h`, `w`, `d`, `s`, `p`, `c`, `j` pour naviguer ; `/` pour chercher dans le dressing ; `?` pour l'aide ; flèches pour passer d'une proposition à l'autre. Lien d'évitement « Aller au contenu ».
- **Transitions** : fondu de page de 250 ms, et la photo d'une pièce glisse de la vignette à la fiche (View Transitions) ; désactivées avec `prefers-reduced-motion`.
- Mode sombre : non réalisé (voir D40).
