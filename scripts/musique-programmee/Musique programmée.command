#!/bin/bash
# Double-clic = le Mac lance tout seul les musiques programmées dans le déroulé (ex. minuit). Fermer la fenêtre = arrêter.
cd "$(dirname "$0")" || exit 1
echo "============================================"
echo "   Musique programmée"
echo "============================================"
if [ $# -eq 0 ] && pgrep -f "[Pp]ython[0-9.]* musique\.py$" >/dev/null; then
  echo "Le programme tourne déjà dans une autre fenêtre. Tu peux fermer celle-ci."
  exit 0
fi
caffeinate -dimsu python3 musique.py "$@"
echo; read -n1 -s -p "Touche pour fermer..."
