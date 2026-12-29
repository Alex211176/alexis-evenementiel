#!/bin/bash
# Double-clic = rendre les tirages papier plus clairs ou plus sombres, imprimante par imprimante (galerie et écran ne changent pas).
cd "$(dirname "$0")" || exit 1
python3 impression.py --luminosite
echo; read -n1 -s -p "Touche pour fermer..."
