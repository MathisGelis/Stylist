#!/usr/bin/env bash
# Mise à jour de l'application sur la machine hôte. À lancer depuis la racine du dépôt.
set -euo pipefail

git pull --ff-only
npm ci
npx prisma migrate deploy
npm run build
sudo systemctl restart stylist
echo "Déploiement terminé."
