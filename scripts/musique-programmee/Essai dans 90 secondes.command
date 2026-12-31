#!/bin/bash
# Double-clic = essai : le morceau programmé part pour de vrai, comme si l'heure du moment tombait dans 90 secondes.
cd "$(dirname "$0")" || exit 1
caffeinate -dimsu python3 musique.py --essai 90
echo; read -n1 -s -p "Touche pour fermer..."
