#!/bin/bash
# Crée une version « (web) » allégée de chaque vidéo 360° pour la lecture sur iPhone / Android.
# Original 5760×2880 ~200 Mb/s  →  3840×1920 H.264 20 Mb/s, lecture progressive (faststart).
# L'original n'est pas modifié ; la galerie lit la version (web) et propose l'original au téléchargement.
#
# Utilisation (Mac) :
#   1. brew install ffmpeg            (une seule fois ; Homebrew : https://brew.sh)
#   2. bash videos-360-web.sh "/chemin/vers/le dossier des vidéos 360"
#   3. Déposer les fichiers « … (web).mp4 » dans le dossier Drive « … (Vidéos 360°) », à côté des originaux.
set -e
DIR="${1:-.}"
cd "$DIR"
shopt -s nullglob nocaseglob
for f in *.mp4 *.mov; do
  case "$f" in *"(web)"*) continue;; esac
  w=$(ffprobe -v error -select_streams v:0 -show_entries stream=width -of csv=p=0 "$f")
  [ "${w:-0}" -le 3840 ] && { echo "⏭  $f (déjà ≤ 3840 px)"; continue; }
  out="${f%.*} (web).mp4"
  [ -f "$out" ] && { echo "✓  $out existe déjà"; continue; }
  echo "▶  $f → $out"
  # Encodage matériel du Mac (rapide). Si erreur, remplacer la ligne -c:v par :
  #   -c:v libx264 -preset medium -crf 22 -maxrate 25M -bufsize 50M -profile:v high -level 5.1
  ffmpeg -hide_banner -loglevel warning -stats -i "$f" \
    -vf "scale=3840:1920:flags=lanczos,format=yuv420p" \
    -c:v h264_videotoolbox -b:v 20M -maxrate 25M -bufsize 50M -profile:v high -level 5.1 \
    -c:a aac -b:a 160k -movflags +faststart -map_metadata 0 "$out"
done
echo "Terminé."
