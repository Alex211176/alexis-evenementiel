#!/bin/bash
# Lance videos-web.sh sur tous les dossiers d'album du Google Drive synchronisé sur le Mac.
pkill -f "videos-web.sh" 2>/dev/null; pkill -x ffmpeg 2>/dev/null; sleep 1
echo "Fichiers « (web) » créés hors de Google Drive depuis 1 h (lancement sans dossier, à supprimer si besoin) :"
find "$HOME" -maxdepth 6 -name '*(web).mp4' -mmin -60 -not -path '*/Library/*' 2>/dev/null | sed 's/^/   /'
find "$HOME" -maxdepth 6 -name '.*.web-en-cours.mp4' -not -path '*/Library/*' -delete 2>/dev/null
echo
DRIVE=""
for d in "$HOME"/Library/CloudStorage/GoogleDrive-*/"Mon Drive" "$HOME"/Library/CloudStorage/GoogleDrive-*/"My Drive"; do [ -d "$d" ] && { DRIVE="$d"; break; }; done
[ -n "$DRIVE" ] || { echo "Google Drive introuvable dans ~/Library/CloudStorage (l'application Google Drive est-elle ouverte ?)"; exit 1; }
echo "Google Drive : $DRIVE"
# Tous les dossiers d'album (« AAAA-MM-JJ … ») du Drive, sous-dossiers compris :
# le script décide vidéo par vidéo d'après sa résolution (2:1 = 360°, sinon à plat), pas d'après les noms.
found=0
while IFS= read -r -d '' dir; do
  found=1; echo; echo "═══ $(basename "$dir")"
  bash "$HOME/videos-web.sh" "$dir" </dev/null
done < <(find "$DRIVE" -maxdepth 4 -type d -name '20[0-9][0-9]-[0-9][0-9]-[0-9][0-9]*' -not -path '*/_historique/*' -prune -print0 2>/dev/null | sort -z)
[ $found = 1 ] || echo "Aucun dossier d'album (AAAA-MM-JJ …) trouvé dans le Drive."
echo; echo "Tout est terminé. Vous pouvez fermer cette fenêtre."
