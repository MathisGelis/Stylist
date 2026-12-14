# Journal des décisions — Stylist

Format court : décision, raison, alternatives écartées. Statut : `proposée` → `validée` → éventuellement `remplacée`.

## Décisions structurantes

| # | Décision | Statut | Raison | Alternatives écartées |
|---|---|---|---|---|
| D1 | Monolithe Next.js (App Router, TS strict), un seul processus | proposée | Full-stack simple, Server Components, écosystème | SvelteKit, React Router 7, SPA + API séparée |
| D2 | Server Actions pour les mutations UI, Route Handlers pour fichiers, images, jobs et share target | proposée | Typage de bout en bout, moins de plomberie | Tout en Route Handlers |
| D3 | SQLite (WAL) + Prisma, sans `enum` Prisma (String + zod) | proposée | Un fichier, sauvegarde triviale ; taxonomie évolutive sans migration | PostgreSQL, Drizzle |
| D4 | Images sur disque local (`data/images`), original conservé + dérivés sharp, servies par un Route Handler authentifié | proposée | Simple, rapide, privé | Stockage objet, `next/image` |
| D5 | **L'IA perçoit, le moteur décide** : le VLM n'extrait que des attributs ; les tenues sont composées et expliquées par un moteur TypeScript déterministe | proposée | Explicabilité, fiabilité (aucune pièce inventée), latence < 1 s | LLM compositeur |
| D6 | Un seul modèle vision-langage via Ollama, choisi par banc d'essai après identification du GPU | proposée | Mémoire limitée, simplicité | Deux modèles (VLM + LLM texte) |
| D7 | Couleurs mesurées sur les pixels (OKLab), nommées par l'IA | proposée | Les hex des VLM ne sont pas fiables | Couleurs 100 % IA |
| D8 | Colorimétrie par questionnaire + mesure de pixels avec référence blanche, sans VLM, toujours avec confiance et limites | proposée | Les VLM jugent mal le sous-ton | Analyse VLM d'un selfie |
| D9 | Profil évolutif = journal de signaux par personne, demi-vie 90 jours | proposée | Explicable, réversible, isolation garantie | Profil recalculé par le LLM, embeddings |
| D10 | File de jobs persistée en SQLite + worker in-process (1 job à la fois) | proposée | Pas de Redis ni de processus séparé | BullMQ, worker séparé |
| D11 | Authentification : choix du profil + PIN, cookie HMAC, derrière Tailscale | **à arbitrer** | Simple et suffisant sur un tailnet privé | Sans auth, Auth.js, en-têtes Tailscale |
| D12 | Météo : Open-Meteo (non commercial, < 10 000 appels/jour, CC BY 4.0, sans clé) | proposée | Gratuit, sans clé, conditions compatibles | MET Norway (plan B), OpenWeatherMap |
| D13 | Accès : `tailscale serve` (HTTPS MagicDNS) ; Next.js et Ollama sur 127.0.0.1 | proposée | HTTPS requis pour la PWA ; aucune exposition publique | Port ouvert sur le LAN, funnel |
| D14 | Déploiement systemd sans Docker | proposée | Accès GPU direct, simplicité | Docker Compose |
| D15 | PWA : manifeste + service worker écrit à la main, pas de hors ligne des données | proposée | Peu de dépendances, besoin hors ligne faible | Serwist / next-pwa |
| D16 | Pinterest : galerie/captures, Web Share Target (Android), URL d'image directe ; ni API Pinterest ni scraping | proposée | Conditions d'utilisation, simplicité | API Pinterest, scraping |
| D17 | Interface en français (tutoiement), code et clés en anglais ; prompts IA en anglais | proposée | Fiabilité des petits modèles | Prompts en français |
| D18 | Polices : Cormorant Garamond (titres ≥ 24 px) + Instrument Sans | **à arbitrer** | Élégance éditoriale, licence OFL | Newsreader, EB Garamond, Instrument Serif / Inter Tight, Geist |
| D19 | Contraste : Taupe jamais pour du texte ; ajout de `ink-muted` #5C5A54 et `olive-deep` #5F6257 | proposée | Taupe 2,0:1 et Olive 4,1:1 sur Ivory, insuffisants pour du petit texte | — |

## Points ouverts (à trancher par toi)

1. **GPU** : modèle et VRAM (bloquant seulement pour L1-06, pas pour démarrer).
2. **Téléphones** : iOS, Android, ou les deux ? (Share Target, HEIC, installation PWA.)
3. **Authentification** : PIN ou simple choix de profil ?
4. **Disponibilité du PC** : allumé en permanence, veille, Wake-on-LAN ?
5. **Visibilité entre vous** : inspirations, wishlist et historique privés (proposé) ou visibles par l'autre ?
6. **Polices** : valider le couple proposé ou en préférer un autre.
7. **Ton** : tutoiement confirmé ?

## Matériel (à compléter en L0-01)

- CPU :
- RAM : 16 Go
- GPU / VRAM :
- Disque libre :
- Distribution Linux :

## Modèle IA retenu (à compléter en L1-06)

- Modèle :
- Résultats du banc d'essai :
- Date :
