# Journal des décisions — Stylist

Format court : décision, raison, alternatives écartées. Statut : `proposée` → `validée` → éventuellement `remplacée`.

## Décisions structurantes

| # | Décision | Statut | Raison | Alternatives écartées |
|---|---|---|---|---|
| D1 | Monolithe Next.js (App Router, TS strict), un seul processus | proposée | Full-stack simple, Server Components, écosystème | SvelteKit, React Router 7, SPA + API séparée |
| D2 | Server Actions pour les mutations UI, Route Handlers pour fichiers, images et jobs | proposée | Typage de bout en bout, moins de plomberie | Tout en Route Handlers |
| D3 | SQLite (WAL) + Prisma, sans `enum` Prisma (String + zod) | proposée | Un fichier, sauvegarde triviale ; taxonomie évolutive sans migration | PostgreSQL, Drizzle |
| D4 | Images sur disque local (`data/images`), original conservé + dérivés sharp, servies par un Route Handler authentifié | proposée | Simple, rapide, privé | Stockage objet, `next/image` |
| D5 | **L'IA perçoit, le moteur décide** : le VLM n'extrait que des attributs ; les tenues sont composées et expliquées par un moteur TypeScript déterministe | proposée | Explicabilité, fiabilité (aucune pièce inventée), latence < 1 s | LLM compositeur |
| D6 | Un seul modèle vision-langage via Ollama, choisi par banc d'essai après identification du GPU | proposée | Mémoire limitée, simplicité | Deux modèles (VLM + LLM texte) |
| D7 | Couleurs mesurées sur les pixels (OKLab), nommées par l'IA | proposée | Les hex des VLM ne sont pas fiables | Couleurs 100 % IA |
| D8 | Colorimétrie par questionnaire + mesure de pixels avec référence blanche, sans VLM, toujours avec confiance et limites | proposée | Les VLM jugent mal le sous-ton | Analyse VLM d'un selfie |
| D9 | Profil évolutif = journal de signaux par personne, demi-vie 90 jours | proposée | Explicable, réversible, isolation garantie | Profil recalculé par le LLM, embeddings |
| D10 | File de jobs persistée en SQLite + worker in-process (1 job à la fois) | proposée | Pas de Redis ni de processus séparé | BullMQ, worker séparé |
| D11 | Authentification : simple choix du profil, cookie signé HMAC, sans PIN ; changement de profil libre | **validée** | Voulu : l'autre peut changer de compte librement ; la protection réelle est le tailnet | PIN, Auth.js, en-têtes Tailscale |
| D12 | Météo : Open-Meteo (non commercial, < 10 000 appels/jour, CC BY 4.0, sans clé) | proposée | Gratuit, sans clé, conditions compatibles | MET Norway (plan B), OpenWeatherMap |
| D13 | Accès : `tailscale serve` (HTTPS MagicDNS) ; Next.js et Ollama sur 127.0.0.1 | proposée | HTTPS requis pour la PWA ; aucune exposition publique | Port ouvert sur le LAN, funnel |
| D14 | Déploiement systemd sans Docker | proposée | Accès GPU direct, simplicité | Docker Compose |
| D15 | PWA : manifeste + service worker écrit à la main, pas de hors ligne des données | proposée | Peu de dépendances, besoin hors ligne faible | Serwist / next-pwa |
| D16 | Pinterest : galerie/captures, URL d'image directe (pas de Share Target : les deux téléphones sont sur iOS) ; ni API Pinterest ni scraping | proposée | Conditions d'utilisation, simplicité | API Pinterest, scraping |
| D17 | Interface en français (tutoiement), code et clés en anglais ; prompts IA en anglais | **validée** | Fiabilité des petits modèles | Prompts en français |
| D18 | Polices : Cormorant Garamond (titres ≥ 24 px) + Instrument Sans | **validée** | Élégance éditoriale, licence OFL | Newsreader, EB Garamond, Instrument Serif / Inter Tight, Geist |
| D19 | Contraste : Taupe jamais pour du texte ; ajout de `ink-muted` #5C5A54 et `olive-deep` #5F6257 | proposée | Taupe 2,0:1 et Olive 4,1:1 sur Ivory, insuffisants pour du petit texte | — |

| D20 | Visibilité : l'autre personne ne voit que le dressing. Style, inspirations, couleurs, wishlist et historique sont privés dans l'interface ; le changement de profil reste libre | **validée** | Décision utilisateur ; confort d'usage, pas barrière de sécurité | Visibilité mutuelle |
| D21 | PC allumé en permanence, mise en veille désactivée | **validée** | Décision utilisateur | Wake-on-LAN |
| D22 | Deux iPhone (iOS 16.4+) : pas de Share Target, import Pinterest par capture/galerie, HEIC à tester dès L1-05 | **validée** | Contrainte plateforme | — |
| D23 | Polices auto-hébergées via les paquets npm `@fontsource/*` (pas `next/font/google`) | **validée** | Aucun appel à Google, même au build ; fonctionne hors ligne et derrière un proxy | `next/font/google` |
| D24 | Prisma épinglé en 7.10.1 (stable) ; la balise `latest` de npm pointe sur une RC 8. Pas de `@default` sur les champs `Json` (génère un SQL invalide en SQLite) : valeurs fournies par le code | **validée** | Stabilité | Prisma 8 RC |
| D25 | Anti-SSRF des imports d'URL : https uniquement, `lookup` DNS filtré au moment de la connexion, 3 redirections revalidées, 20 Mo | **validée** | Les URL viennent des utilisateurs | `fetch` direct |
| D26 | Moteur de tenues (`engine.v1`) : formalité stricte pour haut, bas et robe (±1 pour chaussures, couches, accessoires), assouplie de 1 puis 2 niveaux seulement si rien ne convient (et dite dans l'explication) ; signature d'une tenue = pièces principales sans accessoires ; une tenue rejetée n'est plus reproposée pendant 30 jours ; sport, détente et sous-vêtements exclus ; résultat déterministe (bruit de départage fixé par la date) | **validée** | Réalisme, explicabilité, variété d'un jour à l'autre | LLM compositeur |
| D27 | Une pièce partagée n'est réservée que par un port effectif (« Je la porte ») ; la tenue enregistrée ou proposée ne réserve rien | **validée** | Simplicité ; évite les blocages mutuels | Réservation à l'enregistrement |
| D28 | « Tenue à deux » : absente de l'accueil jusqu'au Lot 4 | **validée** | Périmètre du lot | — |
| D29 | Profil évolutif : journal de signaux par personne, demi-vie 90 jours, normalisation par tanh, recalculé à la lecture (pas de cache). Like = +1, refus = −0,5 (sans raison) ou −1 ciblé, port = +2, inspiration = +0,5 par étiquette, questionnaire = +3 / +1,5 / −3. « Pas vraiment » écarte une clé (réversible), « C'est juste » ajoute un signal manuel | **validée** | Explicable, réversible, isolé | Profil généré par LLM |
| D30 | Portrait de style par gabarits (pas de LLM) ; le LLM de rédaction reste optionnel et n'est pas branché | **validée** | Fiabilité, rapidité, 0 dépendance au modèle | `style_portrait` par LLM |
| D31 | Colorimétrie : questionnaire (7 questions) + mesure de pixels avec référence blanche, fusion 0,6 / 0,4 ; confiance « élevée » seulement si les deux sources concordent, sans défaut de photo et questionnaire complet ; questionnaire seul plafonné à « moyenne » ; choix manuel prioritaire. Aucune IA vision. Composante `colorimetry` du moteur pondérée selon la confiance (poids 0,05) | **validée** | Les VLM jugent mal le sous-ton ; honnêteté | Analyse VLM d'un selfie |
| D32 | Score de polyvalence = 100 × (0,6 × nouvelles tenues normalisées + 0,3 × part des contextes améliorés de ≥ 2 tenues + 0,1 × compatibilité de palette), calculé en régénérant les tenues avec la pièce ajoutée. Contextes = 2 occasions du questionnaire × 4 saisons. Justifié par des tenues réelles contenant la pièce | **validée** | Vérifiable, fondé sur le moteur | Heuristique de couleurs |
| D33 | Moteur `engine.v2` : poids harmonie .25, formalité .15, météo .15, style .14, affinité .12, motifs .06, silhouette .05, nouveauté .03, colorimétrie .05 | **validée** | Ajout de la colorimétrie | — |
| D34 | Conseils d'achat : au moins 10 pièces ; sans vrai manque (≤ 3 tenues), on propose les contextes où le dressing offre le moins de choix | **validée** | Éviter une page vide pour un dressing correct | — |
| D35 | Tenue à deux : chacun est noté avec SON profil ; total = 0,35 × note A + 0,35 × note B + 0,30 × harmonie du duo (base commune, échos, chocs, uniforme, écart d'habillé, styles voisins) ; une pièce partagée n'est jamais des deux côtés (génération de l'autre côté sans les pièces déjà prises). L'avis sur le duo n'alimente aucun profil ; chacun réagit sur sa propre tenue | **validée** | Spécification du lot 4 | — |
| D36 | Dans un duo, on ne peut remplacer que les pièces de sa propre tenue (jamais celles de l'autre, même « pour proposer ») ; « Pas ce duo » l'écarte pour les deux ; écarter sa propre tenue écarte le duo | **à confirmer à l'usage** | Évite qu'une personne modifie la tenue de l'autre | Remplacement croisé |
| D37 | Optimisation selon l'usage : corrélation (Pearson) entre la note de chaque composante du moteur et l'issue (aimée ou portée contre écartée) ; multiplicateur 1 + 0,3 × r × confiance, borné à 0,7–1,3, poids renormalisés ; actif dès 12 tenues dont ≥ 3 de chaque sorte ; confiance pleine à 40 ; personnel, désactivable (réversible) | **validée** | Borné, explicable, réversible | Réglage libre des poids |
| D38 | Détourage automatique des photos : **non réalisé**. Il exigerait un modèle de segmentation local (runtime ONNX et poids : dépendance lourde, mémoire sur 16 Go partagés) pour un gain limité ; les vignettes `object-contain` sur fond `stone-soft` sont déjà soignées. À reprendre si la qualité des vignettes devient un vrai frein | **validée** | Simplicité, peu de dépendances | Modèle de segmentation |
| D39 | Export complet en `.tar.gz` (base copiée par l'API de sauvegarde SQLite + photos), restauration validée qui met l'existant de côté. Scripts `npm run export` et `npm run restore`, pas d'écran dans l'application (l'export contiendrait les données privées de l'autre profil) | **validée** | `tar` est partout sous Linux, pas de dépendance ; confidentialité | ZIP, export depuis l'interface |
| D40 | Mode sombre : non réalisé (les tokens sont nommés par rôle pour le permettre) ; audit d'accessibilité automatisé (axe, WCAG 2 A/AA) intégré aux tests e2e sur tous les écrans, en mobile et desktop | **validée** | Direction artistique ivoire ; qualité mesurée | Lighthouse manuel |

## Arbitrages rendus (utilisateur)

1. GPU : **moyen** (VRAM exacte à relever en L0-01). Hypothèse de travail : 6 à 12 Go de VRAM → candidats `qwen3-vl:8b` et `qwen3.5:9b`, repli sur le 4B si le modèle déborde sur le CPU. Choix final par banc d'essai (L1-06).
2. Téléphones : deux iOS.
3. Authentification : simple choix du profil.
4. PC : allumé en permanence.
5. Visibilité : l'autre ne voit rien hors dressing, mais peut changer de compte librement.
6. Polices : validées. 7. Tutoiement : validé.

## Points restant ouverts

- Modèle de GPU et VRAM exacte (L0-01) : conditionne uniquement le choix du modèle.
- Test HEIC sur iPhone (L1-05).
- Version d'iOS des deux téléphones (≥ 16.4 requis pour la PWA installée).

## Matériel (à compléter en L0-01)

- CPU :
- RAM : 16 Go
- GPU / VRAM : « moyen » (à préciser)
- Disque libre :
- Distribution Linux :

## Modèle IA retenu (à compléter en L1-06)

- Modèle :
- Résultats du banc d'essai :
- Date :
