# Cahier des charges fonctionnel — Stylist

> Statut : **proposition v1, en attente de validation**.
> Les hypothèses sont marquées **[H]**. Les points à arbitrer sont regroupés dans `docs/DECISIONS.md`.

## 1. Vision

Stylist est un styliste personnel numérique, privé, pour deux personnes. Il aide à :

1. numériser son dressing ;
2. comprendre son style et ses préférences ;
3. recevoir des tenues adaptées au dressing réel, à la météo et à l'occasion ;
4. apprendre à mieux s'habiller grâce à des explications claires ;
5. identifier les manques, les redondances et les bons prochains achats ;
6. composer des tenues coordonnées à deux.

Le produit n'a pas d'objectif commercial : pas d'abonnement, pas de fonctionnalité sociale, pas de recherche de produits marchands.

### Principes produit

| Principe | Conséquence concrète |
|---|---|
| **Réalisme** | Une tenue n'est composée que de pièces existantes, disponibles et que la personne est autorisée à porter. |
| **Explicabilité** | Chaque suggestion affiche ses raisons : couleurs, formalité, météo, style, historique. Le moteur de recommandation est déterministe et fondé sur des règles traçables. |
| **Honnêteté** | Ce qui vient de l'IA est marqué comme estimé, avec un niveau de confiance. La matière n'est jamais affirmée à partir d'une photo. La colorimétrie est présentée comme indicative. |
| **Contrôle** | Toute donnée détectée par l'IA peut être corrigée. Une correction humaine prévaut toujours. |
| **Isolation des profils** | Le feedback d'une personne ne modifie jamais le profil de l'autre. |
| **Calme** | Peu de chiffres, beaucoup d'images. On montre une ou trois bonnes tenues plutôt que vingt. |

## 2. Utilisateurs et profils

Deux profils fixes **[H : exactement deux comptes, créés au premier lancement ou par un script ; pas d'inscription publique]**.

Chaque profil possède en propre :

- son dressing (pièces dont il est propriétaire) ;
- son questionnaire stylistique et son profil évolutif ;
- ses inspirations ;
- sa colorimétrie physique et sa palette appréciée (deux notions distinctes) ;
- ses likes / dislikes, son historique de tenues proposées et portées ;
- ses réglages (ville pour la météo, occasions fréquentes, etc.) ;
- sa wishlist.

### Consultation croisée

- Chaque personne peut **consulter** le dressing de l'autre (lecture seule).
- Seul le **propriétaire** peut modifier ou supprimer une pièce, ou changer son partage.
- Exception : chaque personne autorisée à porter une pièce peut changer sa **disponibilité** (ex. « au lavage ») et déclarer l'avoir portée.

### Propriété, port, disponibilité, partage

Quatre notions distinctes, sans duplication en base :

| Notion | Définition | Modifiable par |
|---|---|---|
| **Propriétaire** | Personne à qui appartient la pièce. Unique. | Propriétaire (transfert possible) |
| **Porteurs autorisés** | Personnes pour qui la pièce peut entrer dans une tenue. Inclut le propriétaire par défaut. | Propriétaire |
| **Partage** | Une pièce est « partagée » dès qu'un porteur autorisé n'est pas le propriétaire. C'est une conséquence, pas un champ séparé. | — |
| **Disponibilité** | État physique : disponible, au lavage, en réparation, rangée hors saison, prêtée, archivée. | Propriétaire et porteurs |

Règle de conflit : une pièce partagée réservée par une personne pour une date (tenue acceptée ou portée ce jour-là) n'est pas proposée à l'autre pour la même date.

## 3. Périmètre fonctionnel

### 3.1 Dressing (Lot 1)

**Ajout d'une pièce**

1. Prise de photo (appareil) ou choix dans la galerie, une ou plusieurs photos à la fois.
2. La photo originale est conservée telle quelle. Des dérivés (affichage, vignette, entrée IA) sont générés.
3. Une analyse IA asynchrone est lancée. L'utilisateur voit la fiche se remplir dès que l'analyse est prête et peut continuer à naviguer en attendant.
4. L'utilisateur relit, corrige et valide. Une pièce non validée reste en état « à vérifier » mais est déjà visible dans le dressing.

**Caractéristiques d'une pièce**

| Champ | Source | Remarque |
|---|---|---|
| Catégorie / sous-catégorie | IA puis humain | Taxonomie fermée (voir `DATA_MODEL.md`). |
| Couleurs (1 à 3, avec proportion) | Extraction pixel + nom par l'IA | La couleur dominante est calculée sur l'image, pas inventée par le modèle. |
| Motif | IA puis humain | uni, rayé, carreaux, imprimé floral, etc. |
| Coupe | IA puis humain | ajustée, droite, ample, oversize, cintrée… |
| Longueur (si pertinent) | IA puis humain | courte, mi-longue, longue. |
| Style(s) | IA puis humain | 1 à 3 tags parmi une liste fermée. |
| Formalité | IA puis humain | Échelle de 1 (détente) à 5 (habillé formel). |
| Chaleur | IA puis humain | Échelle de 1 (très léger) à 5 (très chaud). |
| Saisons | IA puis humain | Multi-choix. |
| Occasions possibles | IA puis humain | Multi-choix. |
| Matière | **Humain**, ou estimation IA marquée « estimée » | Jamais affichée comme certaine si elle n'a pas été saisie par l'utilisateur (étiquette). |
| Marque, taille, notes | Humain | Optionnels. |
| Favori | Humain | |
| Propriétaire, porteurs, disponibilité | Humain | Voir § 2. |

Chaque champ issu de l'IA affiche un indicateur discret « estimé » tant qu'il n'a pas été confirmé ou modifié.

**Consultation**

- Grille d'images, filtres combinables : catégorie, couleur, saison, occasion, style, disponibilité, propriétaire, favoris, « peu portées », « à vérifier ».
- Recherche textuelle sur catégorie, couleur, marque et notes.
- Bascule « Mon dressing / Dressing de [l'autre] / Pièces que je peux porter ».
- **Peu portées** : pièce disponible jamais portée, ou pas portée depuis 90 jours **[H : seuil réglable]**, et présente depuis au moins 30 jours.

### 3.2 Profil stylistique (Lot 1 puis Lot 3)

**Questionnaire initial (Lot 1)** — environ 12 questions, 5 minutes, modifiable à tout moment :

1. Trois mots de style parmi une liste illustrée (minimaliste, classique, casual, preppy, workwear, streetwear, romantique, bohème, rock, sportswear, élégant, avant-gardiste).
2. Coupes préférées pour le haut et le bas (ajusté / droit / ample).
3. Couleurs aimées, couleurs évitées (sélection visuelle).
4. Tolérance aux motifs (aucun, discrets, volontiers).
5. Niveau de formalité habituel en semaine et le week-end.
6. Répartition des occasions d'une semaine type (travail, quotidien, sorties, sport, événements).
7. Curseur confort / allure.
8. Pièces ou formes jamais portées (liste libre et suggestions).
9. Accessoires portés (bijoux, ceintures, sacs, chapeaux, foulards).
10. Ce que je veux apprendre (oser la couleur, être plus élégant, simplifier, mieux superposer, mieux utiliser mon dressing).
11. Superpositions : aime / indifférent / évite.
12. Chaussures habituelles.

**Inspirations (Lot 1 import, Lot 3 analyse)**

- Import depuis la galerie (photos, captures d'écran Pinterest).
- Les deux utilisateurs sont sur iOS : pas de partage direct depuis Pinterest (le Web Share Target n'existe pas sur iOS). Le parcours est : capture d'écran ou « Enregistrer l'image » dans Pinterest, puis import depuis la galerie.
- Collage d'une URL d'image (le serveur télécharge l'image). Pas de connexion à l'API Pinterest ni de scraping de pages Pinterest (voir `TECHNICAL_ARCHITECTURE.md` § 9).
- Analyse : palette, silhouettes, coupes, associations, superpositions, accessoires, mots de style.
- Chaque analyse est corrigeable. Les tags extraits alimentent le profil avec un poids modéré.

**Profil évolutif (Lot 3)**

- Construit à partir de signaux horodatés : réponses au questionnaire, likes, dislikes et leurs raisons, tenues portées, inspirations, corrections manuelles.
- Les signaux récents comptent plus (demi-vie de 90 jours **[H]**).
- Écran « Mon style » : un portrait éditorial court, les styles dominants, les couleurs et associations préférées, « ce que l'application a appris récemment ». Chaque élément peut être épinglé ou rejeté.
- Isolation : un signal appartient toujours à la personne qui l'a produit.

### 3.3 Suggestions quotidiennes (Lot 2)

**Entrées** : profil de la personne, pièces portables et disponibles, météo de la journée, occasion choisie, historique.

**Sorties** : trois tenues par défaut, chacune avec :

- les pièces (photos) organisées par emplacement : haut, couche intermédiaire, bas ou robe, chaussures, vêtement d'extérieur, accessoires ;
- une explication en 2 à 4 phrases générée à partir des raisons du moteur (harmonie de couleurs, formalité, météo, cohérence de style, lien avec le profil) ;
- un indicateur discret si une pièce n'a pas été portée depuis longtemps.

**Interactions**

| Action | Effet |
|---|---|
| Remplacer une pièce | Liste des alternatives classées pour cet emplacement, les autres pièces restant fixes, avec la raison de chaque alternative. |
| Autres propositions | Nouvelles tenues, en excluant celles déjà vues pour ce contexte. |
| J'aime / Je n'aime pas | Enregistre le signal. Un dislike propose des raisons facultatives (couleurs, trop habillé, pas assez habillé, pas mon style, inconfortable, une pièce en particulier). |
| Je la porte aujourd'hui | Journalise la tenue, met à jour les dates de port, réserve les pièces partagées pour la journée. |
| Enregistrer | Ajoute la tenue aux tenues favorites, réutilisables. |
| Composer moi-même | Création manuelle d'une tenue à partir du dressing, avec évaluation et explications par le moteur. |

**Occasions** (liste fixe, extensible) : quotidien, travail, travail formel, rendez-vous, dîner, soirée, cérémonie, sport ou activité, voyage, maison. Chaque occasion a une plage de formalité.

**Météo** : température ressentie min/max sur la journée active (8 h à 20 h), probabilité de pluie, vent. Ville par défaut dans le profil, géolocalisation ponctuelle possible.

**Historique (Journal)** : tenues proposées, aimées, rejetées et portées, par date, filtrables. Statistiques légères : pièces les plus et les moins portées.

**Cas dégradés**

- Dressing trop petit pour composer une tenue complète : message explicite (« Il me faut au moins un haut, un bas et une paire de chaussures disponibles ») et lien vers l'ajout.
- Aucune tenue compatible avec la météo ou l'occasion : on propose la meilleure tenue approchante en signalant l'écart (« Un peu légère pour 6 °C : ajoute une couche si tu en as une »).
- Météo indisponible : suggestion sans météo, signalée.

### 3.4 Colorimétrie et palettes (Lot 3)

Deux notions **toujours affichées séparément** :

- **Colorimétrie physique** : couleurs qui s'harmonisent avec le teint, les cheveux et les yeux. Indicative.
- **Palette appréciée** : couleurs que la personne aime porter. Déduite du questionnaire, des likes et des inspirations, et modifiable.

**Analyse de colorimétrie**

1. Questionnaire court : couleur naturelle des cheveux et des yeux, réaction au soleil, bijoux or ou argent, couleur des veines, blanc pur ou blanc cassé.
2. Photo facultative en lumière du jour, sans maquillage si possible, avec une feuille blanche dans le cadre. L'utilisateur touche la peau, les cheveux, les yeux et la feuille blanche. Les couleurs sont mesurées sur l'image après correction de la balance des blancs.
3. Résultat : sous-ton (chaud, froid, neutre), valeur (claire, moyenne, foncée), intensité (douce, vive), contraste, puis une famille saisonnière parmi 12, avec un **niveau de confiance** (faible, moyen, élevé) et ses limites (éclairage, appareil, maquillage, cheveux colorés).
4. Tout est modifiable manuellement. On peut aussi choisir directement une palette sans analyse.

**Comparaison des deux palettes**

- **Tes alliées** : aimées et recommandées.
- **À porter loin du visage** : aimées mais non recommandées. À privilégier en bas, en chaussures ou en accessoires.
- **À explorer** : recommandées mais absentes de tes goûts et de ton dressing.

### 3.5 Shopping (Lot 3)

- **Manques** : contextes (occasion × saison) pour lesquels le dressing produit peu de tenues valides, et la catégorie qui bloque. Exemple : « Pour le travail en hiver, tu as 2 tenues possibles. Le blocage vient des chaussures habillées. »
- **Couleurs peu représentées** : comparaison entre les couleurs du dressing, la palette appréciée et la palette recommandée.
- **Redondances** : groupes de pièces très similaires (même catégorie, couleur proche, même formalité), avec leur nombre de ports.
- **Suggestions d'achat** : descriptions génériques (« Un mocassin en cuir foncé, formalité 4 »), jamais de produits marchands. Chaque suggestion indique le manque qu'elle comble et son score de polyvalence.
- **Évaluer un achat potentiel** : photo prise en magasin ou description. Le moteur calcule un **score de polyvalence (0 à 100)** justifié par les tenues réelles que la pièce permettrait, avec les photos des pièces existantes. Il signale aussi les doublons possibles.
- **Wishlist** : idée → envie → achetée (devient une pièce du dressing avec les caractéristiques préremplies) ou abandonnée.

Aucun budget, aucun prix obligatoire.

### 3.6 Mode couple (Lot 4)

Accessible depuis l'accueil (« Tenue à deux ») et depuis l'écran d'une tenue.

1. Choix de l'occasion commune et de la date.
2. Le moteur produit les meilleures tenues de chaque personne **avec son propre profil**, puis forme des paires selon :
   - une harmonie de couleurs (base neutre commune ou couleur d'écho, pas de choc) ;
   - un écart de formalité d'au plus un niveau ;
   - des styles compatibles ;
   - pas d'uniforme : pénalité si les deux portent la même couleur principale sur la même catégorie.
3. Une pièce partagée ne peut figurer que dans une des deux tenues.
4. Chaque personne réagit sur **sa** tenue. Un avis sur la paire est enregistré séparément et n'affecte aucun profil individuel.

**[H]** Le mode couple est utilisable depuis un seul téléphone : la personne connectée peut générer la paire. Le feedback sur la tenue de l'autre n'est pas possible : seule l'autre personne peut réagir à sa propre tenue.

### 3.7 Profil et réglages

- Nom affiché, avatar (photo ou initiale), changement de profil libre (pas de code : le tailnet Tailscale protège l'accès).
- Séparation : l'autre personne ne voit ni les inspirations, ni le style, ni les couleurs, ni la wishlist, ni l'historique. Seul le dressing est consultable. Changer de profil est possible à tout moment ; la séparation est un confort, pas une barrière de sécurité.
- Ville par défaut pour la météo.
- Seuil « peu portée ».
- Occasions fréquentes.
- Gestion des données : export (archive ZIP de la base et des images), état du modèle IA, état de la dernière sauvegarde.
- Mentions : attribution des données météo (Open-Meteo, CC BY 4.0).

## 4. Exigences non fonctionnelles

| Domaine | Exigence |
|---|---|
| Plateformes | PWA installable, mobile-first (iOS Safari, iOS 16.4 ou plus requis pour la PWA installée ; les deux téléphones sont des iPhone), excellente sur desktop (Chrome, Firefox, Safari). |
| Accès | Uniquement via le tailnet Tailscale, en HTTPS (`tailscale serve`). Aucune exposition publique. |
| Performance UI | Navigation interne en moins de 300 ms sur le réseau local. Grille du dressing fluide jusqu'à 1 000 pièces. |
| IA | Analyse d'une photo : asynchrone, de quelques secondes avec GPU à environ 2 minutes sur CPU (à mesurer). Suggestions quotidiennes : moins de 2 s, sans LLM sur le chemin critique. |
| Confidentialité | Aucune donnée envoyée à un tiers, hormis les coordonnées approximatives envoyées à l'API météo. |
| Coûts | 0 € récurrent. |
| Langue | Interface en français, tutoiement **[H]**. Code et identifiants en anglais. |
| Accessibilité | Contraste AA sur tous les textes, cibles tactiles d'au moins 44 px, navigation au clavier sur desktop, `prefers-reduced-motion` respecté. |
| Durabilité | Sauvegarde quotidienne automatique de la base et des images. Export complet possible. |

## 5. Hors périmètre

- Inscription publique, multi-foyer, rôles, partage social.
- Recherche ou affiliation de produits marchands, prix, budget.
- Essayage virtuel, génération d'images de tenues.
- Synchronisation hors ligne complète. L'application nécessite le serveur ; un écran hors ligne soigné suffit.
- API IA payante obligatoire.

## 6. Glossaire

| Terme | Sens |
|---|---|
| Pièce (*garment*) | Un vêtement, des chaussures ou un accessoire du dressing. |
| Porteur (*wearer*) | Personne autorisée à porter une pièce. |
| Tenue (*outfit*) | Ensemble de pièces affectées à des emplacements (*slots*). |
| Contexte | Triplet personne, météo, occasion pour lequel on génère des tenues. |
| Signal | Événement horodaté qui alimente le profil évolutif d'une personne. |
| Formalité | Échelle de 1 à 5 commune aux pièces, aux occasions et aux tenues. |
