#!/usr/bin/env python3
"""
Convertit un jeu « Fashion Product Images » au format Parquet (copies Hugging Face) en dossier d'images + styles.csv,
le format attendu par `npm run ai:eval:public`.

    python3 scripts/ai-eval/parquet_to_images.py --parquet fichier1.parquet [fichier2.parquet ...] --out ~/datasets/fashion-out

Prérequis : python3 -m pip install --user pyarrow
On garde au plus --per-type images par type d'article (8 par défaut) pour ne pas remplir le disque.
Les images sont écrites telles quelles (octets d'origine) sous le nom <numéro>.jpg ; le format réel n'a pas d'importance
pour le banc d'essai, qui lit le contenu des fichiers.
"""
import argparse
import csv
import os
import sys

try:
    import pyarrow.parquet as pq
except ImportError:
    sys.exit("pyarrow est requis : python3 -m pip install --user pyarrow")

ap = argparse.ArgumentParser()
ap.add_argument("--parquet", nargs="+", required=True, help="un ou plusieurs fichiers .parquet")
ap.add_argument("--out", required=True, help="dossier de sortie")
ap.add_argument("--per-type", type=int, default=8)
args = ap.parse_args()

images_dir = os.path.join(args.out, "images")
os.makedirs(images_dir, exist_ok=True)

counts = {}
rows = []
next_id = 1
columns_seen = None

def check_real_parquet(path: str) -> None:
    """Détecte les « pointeurs Git LFS » (petits fichiers texte) obtenus en clonant un dépôt Hugging Face sans git-lfs."""
    with open(path, "rb") as f:
        head = f.read(200)
    if head.startswith(b"version https://git-lfs"):
        sys.exit(
            f"{path} n'est pas un vrai fichier Parquet : c'est un pointeur Git LFS ({os.path.getsize(path)} octets).\n"
            "Le dépôt a été cloné sans git-lfs. Télécharge les vrais fichiers (bouton de téléchargement sur le site, ou "
            "`git lfs install && git lfs pull` dans le dépôt cloné)."
        )
    if head[:4] != b"PAR1":
        sys.exit(f"{path} n'est pas un fichier Parquet (il devrait commencer par « PAR1 »).")


for path in args.parquet:
    check_real_parquet(path)
    pf = pq.ParquetFile(path)
    names = pf.schema_arrow.names
    columns_seen = names
    lower = {n.lower(): n for n in names}
    type_col = lower.get("articletype")
    sub_col = lower.get("subcategory")
    colour_col = lower.get("basecolour")
    image_col = lower.get("image") or next((n for n in names if "image" in n.lower() and "struct" in str(pf.schema_arrow.field(n).type)), None)
    key_col = type_col or sub_col  # copies sans « articleType » : on se rabat sur la sous-catégorie (plus grossière)
    if not key_col or not image_col:
        sys.exit(f"Colonnes attendues introuvables dans {path}. Colonnes présentes : {', '.join(names)}")

    wanted = [c for c in (type_col, sub_col, colour_col, image_col) if c]
    for batch in pf.iter_batches(batch_size=256, columns=wanted):
        data = batch.to_pydict()
        for i in range(batch.num_rows):
            article = (data[key_col][i] or "").strip()
            img = data[image_col][i]
            raw = img.get("bytes") if isinstance(img, dict) else img
            if not article or not raw or counts.get(article, 0) >= args.per_type:
                continue
            counts[article] = counts.get(article, 0) + 1
            with open(os.path.join(images_dir, f"{next_id}.jpg"), "wb") as f:
                f.write(raw)
            rows.append((
                next_id,
                (data[type_col][i] if type_col else "") or "",
                (data[sub_col][i] if sub_col else "") or "",
                (data[colour_col][i] if colour_col else "") or "",
            ))
            next_id += 1

with open(os.path.join(args.out, "styles.csv"), "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["id", "articleType", "subCategory", "baseColour"])
    w.writerows(rows)

print(f"{len(rows)} images exportées dans {images_dir} ({len(counts)} types d'articles).")
print(f"Fichier : {os.path.join(args.out, 'styles.csv')}")
if columns_seen:
    print("Colonnes du fichier source :", ", ".join(columns_seen))
