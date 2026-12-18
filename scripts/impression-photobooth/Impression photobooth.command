#!/bin/bash
# Double-clic = le Mac imprime les photos du photobooth sur l'imprimante branchée en USB (DNP DS620).
# Le Mac reste éveillé tant que la fenêtre est ouverte. Fermer la fenêtre = arrêter.
cd "$(dirname "$0")" || exit 1
echo "============================================"
echo "   Impression photobooth (DNP DS620)"
echo "============================================"
caffeinate -dimsu python3 impression.py "$@"
echo; read -n1 -s -p "Touche pour fermer..."
