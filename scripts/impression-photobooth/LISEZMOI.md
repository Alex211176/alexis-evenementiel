# Impression photobooth (Mac + DNP DS620 en USB)

Le photobooth de la page invités envoie ses photos sur Internet ; le Mac les récupère et les imprime
sur la DNP branchée par câble, sans fenêtre à valider. Il garde aussi une copie locale de toutes
les photos photobooth : `~/Pictures/Photobooth/<album>/` (les tirages dans `Imprimées/`).

## Avant la soirée (une fois)
1. Brancher la DS620 en USB, installer le pilote DNP pour macOS, vérifier qu'elle apparaît dans
   Réglages système → Imprimantes. Y choisir le format par défaut (10x15 / 4x6) : c'est celui qu'utilise le programme.
2. Double-clic sur **Impression photobooth.command** (ce dossier). La première fois : mot de passe Alexis,
   puis choix de l'imprimante (la DNP est proposée d'office). Réglage gardé dans `~/.impression-photobooth.json`.
3. Tester : sur la télécommande, 🖨 sur une photo → elle sort.

## Pendant la soirée
- Laisser la fenêtre ouverte (le Mac ne se met pas en veille tant qu'elle l'est).
- Télécommande → carte **🖨 IMPRESSION** :
  - 🚫 Pas d'impression / ⚡ Automatique (chaque photo photobooth) / 🙋 À la demande (bouton 🖨 sur l'écran du résultat) ;
  - Nombre fixe (1 à 5) ou Au choix de l'invité (jusqu'à 5) ;
  - état du Mac et de l'imprimante, file d'attente (✕ pour annuler), derniers tirages (🔁 pour réimprimer).
- Si l'imprimante se met en pause (ruban ou papier fini) : les tirages attendent et repartent tout seuls
  quand elle est relancée (Imprimantes → Reprendre).

## Options
- `python3 impression.py --config` : refaire le réglage (autre imprimante, nouveau mot de passe).
- `python3 impression.py --essai photo.jpg` : imprimer un fichier du Mac.
- Options d'impression `lp` dans `~/.impression-photobooth.json` → `"options"` (par défaut `fit-to-page`).
