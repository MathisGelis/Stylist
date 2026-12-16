# Installation et exploitation — Stylist

Machine hôte : PC Linux allumé en permanence (mise en veille désactivée), 16 Go de RAM, GPU de gamme moyenne.
Accès : uniquement via Tailscale, en HTTPS (`tailscale serve`). Rien n'est exposé sur Internet.

## 1. Prérequis (Lot 0)

```bash
# Informations matérielles à reporter dans docs/DECISIONS.md
lspci | grep -iE 'vga|3d'; nvidia-smi; free -h; lscpu | head -20

# Node.js ≥ 22, outils de sauvegarde
node -v
sudo apt install -y sqlite3 rsync git

# Ollama (service systemd officiel) et Tailscale
curl -fsSL https://ollama.com/install.sh | sh
curl -fsSL https://tailscale.com/install.sh | sh && sudo tailscale up
```

Dans la console Tailscale : activer **MagicDNS** et **HTTPS Certificates**.

Réglages Ollama (`sudo systemctl edit ollama`) :

```ini
[Service]
Environment="OLLAMA_KEEP_ALIVE=10m"
Environment="OLLAMA_MAX_LOADED_MODELS=1"
Environment="OLLAMA_NUM_PARALLEL=1"
```

Ollama doit rester sur `127.0.0.1:11434` (valeur par défaut) : ne jamais définir `OLLAMA_HOST` vers `0.0.0.0`.

Désactiver la veille : `sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target`.

## 2. Choisir le modèle IA (tâche L1-06)

1. Déposer 25 à 30 photos de vos pièces dans `scripts/ai-eval/dataset/` avec un `ground-truth.json` (voir le README du dossier).
2. Télécharger un ou deux candidats puis lancer le banc d'essai :

```bash
ollama pull qwen3-vl:8b
npm run ai:eval -- --model qwen3-vl:8b
```

```bash
ollama pull qwen3-vl:4b
npm run ai:eval -- --model qwen3-vl:4b
```

3. Pendant l'essai, relever la mémoire avec `ollama ps` (la colonne PROCESSOR indique la part GPU/CPU).
4. Retenir le plus petit modèle atteignant les cibles affichées (catégorie ≥ 90 %, sous-catégorie et motif ≥ 75 %, JSON valide 100 %), puis renseigner `AI_MODEL` dans `.env` et le consigner dans `docs/DECISIONS.md`.

### Variante : tri rapide sur un jeu public

Pour écarter vite un modèle sans étiqueter 30 photos à la main, on peut tirer un échantillon du jeu public « Fashion Product Images » (Kaggle, `styles.csv` et dossier `images/`) :

```bash
npm run ai:eval:public -- --csv <chemin>/styles.csv --images <chemin>/images --n 36
npm run ai:eval -- --model qwen3-vl:4b --dir scripts/ai-eval/dataset-public
```

Si le jeu est au format Parquet (copies Hugging Face), le convertir d'abord : `python3 -m pip install --user pyarrow` puis `python3 scripts/ai-eval/parquet_to_images.py --parquet <fichiers .parquet> --out ~/datasets/fashion-out`, et utiliser `~/datasets/fashion-out/styles.csv` et `~/datasets/fashion-out/images` ci-dessus.

Seules la catégorie et le type de pièce sont notés (photos de catalogue : le motif, l'habillé et les saisons ne sont pas comparables). Ce tri ne remplace pas l'essai sur vos propres photos, qui reste le critère de décision. Vérifier la taille des images téléchargées (`file images/<id>.jpg`) : sous 300 px de haut, elles sont trop petites pour juger un modèle.

## 3. Installation de l'application

```bash
sudo useradd -r -m -d /opt/stylist stylist   # ou un utilisateur existant
sudo -u stylist git clone <url du dépôt> /opt/stylist && cd /opt/stylist
cp .env.example .env     # puis éditer
```

Variables de `.env` :

| Variable | Valeur |
|---|---|
| `DATABASE_URL` | `file:./data/stylist.db` |
| `DATA_DIR` | `./data` |
| `SESSION_SECRET` | 32 caractères aléatoires minimum : `openssl rand -base64 32` |
| `AI_PROVIDER` | `ollama` |
| `AI_MODEL` | le modèle retenu au § 2 |
| `OLLAMA_URL` | `http://127.0.0.1:11434` |
| `AI_TIMEOUT_MS` | `60000` avec GPU, `180000` sur CPU |

```bash
mkdir -p data && npm ci && npx prisma migrate deploy && npm run build
npm run user:create Prénom1 && npm run user:create Prénom2
# Service systemd : générer le fichier avec TON utilisateur et TON dossier (depuis le dossier du projet)
sudo tee /etc/systemd/system/stylist.service >/dev/null <<EOF2
[Unit]
Description=Stylist (Next.js)
After=network.target

[Service]
Type=simple
User=$(whoami)
WorkingDirectory=$(pwd)
Environment=NODE_ENV=production
ExecStart=$(command -v node) $(pwd)/node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3000
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF2
sudo systemctl daemon-reload && sudo systemctl enable --now stylist
sudo tailscale serve --bg 3000
```

L'application est alors disponible sur `https://<machine>.<tailnet>.ts.net`. Sur chaque iPhone (iOS 16.4 ou plus) : ouvrir l'adresse dans Safari, puis Partager → **Sur l'écran d'accueil**.

> `npm ci` doit installer aussi les dépendances de développement (build, Prisma, `tsx`) : ne pas définir `NODE_ENV=production` ni `--omit=dev` pendant l'installation. Symptôme sinon : `tsx: command not found`.

> Ne pas lancer `npm run db:seed` sur la machine hôte : il efface toutes les données (développement uniquement).

## 4. Sauvegarde et restauration

```bash
sudo cp deploy/stylist-backup.{service,timer} /etc/systemd/system/
# éditer la destination dans stylist-backup.service (idéalement un second disque)
sudo systemctl enable --now stylist-backup.timer
```

La sauvegarde contient une copie cohérente de la base (`sqlite3 .backup`) et un miroir des images. Conservation de la base : 14 jours.

Restauration sur une machine vierge :

```bash
sudo systemctl stop stylist
cp /mnt/backup/stylist/db/stylist-AAAAMMJJ.db data/stylist.db
rsync -a /mnt/backup/stylist/images/ data/images/
sudo systemctl start stylist
```

**À faire une fois** : tester cette restauration sur une base vierge avant de s'y fier.

## 4 bis. Export complet et restauration

```bash
npm run export                       # data/exports/stylist-AAAAMMJJ-HHMM.tar.gz (base + photos)
```

Sans arrêter le service : la base est copiée par l'API de sauvegarde de SQLite. L'archive est un `.tar.gz` (pas un ZIP : `tar` est présent sur toute machine Linux, sans dépendance supplémentaire).

Restauration (service arrêté) :

```bash
sudo systemctl stop stylist
npm run restore -- chemin/vers/stylist-AAAAMMJJ-HHMM.tar.gz
sudo systemctl start stylist
```

L'archive est validée avant toute modification (chemins sûrs, base intègre, base Stylist). Les données existantes ne sont jamais supprimées : elles sont déplacées dans `data/previous-<date>`.

## 5. Mise à jour

```bash
cd /opt/stylist && scripts/deploy.sh
```

## 6. Dépannage

| `systemctl status stylist` indique | Cause |
|---|---|
| `status=217/USER` | l'utilisateur de `User=` n'existe pas |
| `status=200/CHDIR` | `WorkingDirectory=` n'existe pas |
| `status=203/EXEC` | chemin de `node` faux (Node installé via nvm ou fnm : utiliser `command -v node`) |
| `EADDRINUSE` | un `npm start` manuel tourne encore sur le port 3000 : l'arrêter |
| `Invalid environment` / SESSION_SECRET | `.env` incomplet (voir `.env.example`) |


| Symptôme | Piste |
|---|---|
| Page « hors de portée » sur le téléphone | PC éteint, Tailscale déconnecté sur le téléphone, service arrêté : `systemctl status stylist` |
| Analyses bloquées sur « Analyse… » | `systemctl status ollama`, `ollama list`, Profil → « Analyse automatique » ; relancer depuis la fiche de la pièce |
| Photo refusée (HEIC) | Réglages iPhone → Appareil photo → Formats → **Le plus compatible** |
| Mémoire saturée | Utiliser un modèle plus petit (4B) ; vérifier `ollama ps` |
| Logs | `journalctl -u stylist -f` · `journalctl -u ollama -f` |
