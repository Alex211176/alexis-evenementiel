#!/bin/bash
# Alexis Événementiel 81 — versions « (web) » des vidéos pour la lecture sur téléphone.
#
# Parcourt un dossier ET tous ses sous-dossiers (ex. le dossier Drive « Photos » synchronisé sur le Mac),
# et crée à côté de chaque vidéo trop lourde une copie « … (web).mp4 » :
#   - vidéo 360° (rapport 2:1)  → 3840×1920, H.264 20 Mb/s
#   - vidéo classique « à plat » → 1920 px max (proportions gardées), H.264 8 Mb/s
#     (seulement si elle est plus grande que 1920 px, en HEVC/ProRes, ou au-dessus de 15 Mb/s)
# Lecture progressive (faststart). L'original n'est jamais modifié : la galerie lit la version (web)
# et propose toujours l'original au téléchargement.
#
# Utilisation (Mac) :
#   bash videos-web.sh "/chemin/du/dossier"       (glisser le dossier dans le Terminal pour coller son chemin)
#   bash videos-web.sh "/chemin/du/dossier" --test   (liste ce qui serait fait, sans rien encoder)
set -u
ROOT="${1:-.}"; TEST="${2:-}"
command -v ffmpeg >/dev/null || { echo "ffmpeg manquant : brew install ffmpeg"; exit 1; }
[ -d "$ROOT" ] || { echo "Dossier introuvable : $ROOT"; exit 1; }

n360=0; nflat=0; nskip=0; nerr=0
probe(){ ffprobe -v error -select_streams v:0 -show_entries "$2" -of default=nw=1:nk=1 "$1" 2>/dev/null | head -1; }

while IFS= read -r -d '' f; do
  name=$(basename "$f"); dir=$(dirname "$f")
  case "$name" in *"(web)"*|._*) continue;; esac
  out="$dir/${name%.*} (web).mp4"
  [ -f "$out" ] && { echo "✓  déjà fait : $name"; nskip=$((nskip+1)); continue; }

  w=$(probe "$f" stream=width); h=$(probe "$f" stream=height)
  codec=$(probe "$f" stream=codec_name)
  rot=$(ffprobe -v error -select_streams v:0 -show_entries stream_side_data=rotation -of default=nw=1:nk=1 "$f" 2>/dev/null | head -1)
  br=$(ffprobe -v error -show_entries format=bit_rate -of default=nw=1:nk=1 "$f" 2>/dev/null | head -1)
  [ -z "$w" ] || [ -z "$h" ] && { echo "⚠  illisible : $name"; nerr=$((nerr+1)); continue; }
  case "${rot#-}" in 90|270) t=$w; w=$h; h=$t;; esac
  br=${br:-0}; [ "$br" = "N/A" ] && br=0

  # 360° = rapport largeur/hauteur de 2 (à 4 % près)
  if [ $(( w * 100 / h )) -ge 192 ] && [ $(( w * 100 / h )) -le 208 ]; then
    if [ "$w" -le 3840 ] && [ "$codec" = "h264" ]; then echo "⏭  360° déjà léger : $name"; nskip=$((nskip+1)); continue; fi
    kind="360°"; vf="scale='min(3840,iw)':-2:flags=lanczos,format=yuv420p"; vb=20M; mx=25M; lvl=5.1
  else
    long=$(( w > h ? w : h ))
    if [ "$long" -le 1920 ] && [ "$codec" = "h264" ] && [ "$br" -le 15000000 ]; then echo "⏭  vidéo à plat déjà légère : $name"; nskip=$((nskip+1)); continue; fi
    kind="à plat"; vf="scale='if(gte(iw,ih),min(1920,iw),-2)':'if(gte(iw,ih),-2,min(1920,ih))':flags=lanczos,format=yuv420p"; vb=8M; mx=10M; lvl=4.2
  fi

  echo "▶  [$kind] $name  (${w}×${h}, $codec)"
  [ -n "$TEST" ] && continue
  # encodage dans un dossier temporaire du Mac (hors Drive), puis copie à côté de l'original une fois terminé
  tmp="${TMPDIR:-/tmp}/web-en-cours-$$.mp4"
  # </dev/null : sinon ffmpeg « mange » la liste des fichiers suivants
  if ffmpeg -nostdin -hide_banner -loglevel error -stats -i "$f" -vf "$vf" \
       -c:v h264_videotoolbox -b:v $vb -maxrate $mx -bufsize $mx -profile:v high -level $lvl \
       -c:a aac -b:a 160k -movflags +faststart -map_metadata 0 -y "$tmp" </dev/null; then
    mv -f "$tmp" "$out" && touch "$out"; [ "$kind" = "360°" ] && n360=$((n360+1)) || nflat=$((nflat+1))
  else
    rm -f "$tmp"; echo "⚠  échec : $name"; nerr=$((nerr+1))
  fi
done < <(find "$ROOT" -type f \( -iname '*.mp4' -o -iname '*.mov' \) -not -path '*/_historique/*' -print0 | sort -z)

echo
echo "Terminé : $n360 vidéo(s) 360° et $nflat vidéo(s) à plat converties, $nskip ignorée(s), $nerr problème(s)."
[ -n "$TEST" ] && echo "(mode test : rien n'a été encodé)"
