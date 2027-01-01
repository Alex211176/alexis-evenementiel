#!/bin/bash
# Double-clic = répétition : tout se passe comme le soir, mais minuit tombe à l'heure choisie. À la fin, la révélation photos est remise et le programme continue pour la soirée.
cd "$(dirname "$0")" || exit 1
M="[Pp]ython[0-9.]* (.*/)?musique\.py"
if pgrep -f "$M.*--minuit" >/dev/null; then
  echo "Une répétition est déjà en cours : laisse-la finir."; echo; read -n1 -s -p "Touche pour fermer..."; exit
fi
D=$(date -v+7M +%H:%M 2>/dev/null || date -d "+7 min" +%H:%M)
read -r -p "À quelle heure fait-on tomber minuit ? [$D] : " H
pkill -INT -f "$M"; for i in 1 2 3 4 5 6 7 8 9 10; do pgrep -f "$M" >/dev/null || break; sleep .5; done   # le programme de la soirée laisse la place, il revient après
pkill -f "$M"; caffeinate -dimsu python3 musique.py --minuit "${H:-$D}"
echo; read -n1 -s -p "Touche pour fermer..."
