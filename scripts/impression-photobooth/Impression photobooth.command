#!/bin/bash
# Double-clic = le Mac imprime les photos du photobooth sur l'imprimante branchée en USB (DNP DS620).
# Le Mac reste éveillé tant que la fenêtre est ouverte. Fermer la fenêtre = arrêter.
cd "$(dirname "$0")" || exit 1
echo "============================================"
echo "   Impression photobooth (DNP DS620)"
echo "============================================"
# Déjà lancé (démarrage automatique ou autre fenêtre) : jamais deux copies, sinon chaque photo sortirait deux fois.
if [ $# -eq 0 ] && pgrep -f "^[^ ]*[Pp]ython[0-9.]* impression\.py" >/dev/null; then
  echo "Le programme d'impression tourne déjà dans une autre fenêtre. Tu peux fermer celle-ci."
  exit 0
fi
caffeinate -dimsu python3 impression.py "$@"
echo; read -n1 -s -p "Touche pour fermer..."
