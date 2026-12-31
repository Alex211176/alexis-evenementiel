#!/bin/bash
# Ouvert tout seul par Bingo Disco (run_new.sh), ou par double-clic : le Mac lance tout seul les musiques programmées dans le déroulé (ex. minuit). Fermer la fenêtre = arrêter.
cd "$(dirname "$0")" || exit 1
echo "============================================"
echo "   Musique programmée"
echo "============================================"
if [ $# -eq 0 ] && pgrep -f "[Pp]ython[0-9.]* .*musique\.py( --minuit.*)?$" >/dev/null; then
  echo "Le programme tourne déjà dans une autre fenêtre. Tu peux fermer celle-ci."
  exit 0
fi
while true; do
  caffeinate -dimsu python3 musique.py "$@"; r=$?
  [ $# -gt 0 ] || [ $r -eq 0 ] || [ $r -ge 128 ] && break   # arrêté exprès ; sinon le programme est tombé : il repart
  echo "Le programme s'est arrêté tout seul : il repart."; sleep 3
done
echo; read -n1 -s -p "Touche pour fermer..."
