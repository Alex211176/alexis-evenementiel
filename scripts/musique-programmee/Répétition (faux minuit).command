#!/bin/bash
# Double-clic = répétition : tout se passe comme le soir, mais minuit tombe à l'heure choisie. La révélation photos est remise à la fin.
cd "$(dirname "$0")" || exit 1
if pgrep -f "[Pp]ython[0-9.]* musique\.py" >/dev/null; then
  echo "« Musique programmée » ou un essai est déjà ouvert : ferme d'abord sa fenêtre, puis relance la répétition."
else
  caffeinate -dimsu python3 musique.py --minuit
fi
echo; read -n1 -s -p "Touche pour fermer..."
