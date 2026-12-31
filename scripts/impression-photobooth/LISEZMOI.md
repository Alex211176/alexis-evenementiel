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

## Repris de la borne Raspberry (« Borne impression diaporama »)
- Format 10x15 : `PageSize=w288h432` (nom Gutenprint) choisi tout seul si le pilote le propose, sinon le 4x6 du pilote DNP.
- Après un changement de ruban / papier, la file se met en pause : le programme la relance tout seul (cupsenable) chaque minute.
- Sur la borne, le 10x15 sortait tête en bas : si c'est le cas sur le Mac, `python3 impression.py --retourner` (la photo est tournée de 180°).

## Sans réseau : dossier « À imprimer »
Toute photo déposée dans **Bureau → À imprimer** (JPEG, PNG ou HEIC de l'iPhone) sort en 1 tirage sur la DNP branchée,
puis passe dans `À imprimer/Imprimées`. Marche sans Internet. Avec AirDrop : la photo arrive dans Téléchargements, la glisser dans « À imprimer ».

## Bandes 2×6 et carrés
Le format est reconnu tout seul (photobooth, galerie, télécommande et dossier « À imprimer ») :
- bande 2×6 : deux bandes identiques côte à côte sur une feuille 10×15, coupées par la DNP (`Cutter=2Inch`, pour ce tirage seulement).
  Le nombre demandé est un nombre de bandes : 1 ou 2 = une feuille, 3 ou 4 = deux feuilles ;
- carré : entier au milieu de la feuille, avec du blanc en haut et en bas.

## Bord blanc (commandes de la galerie)
Option de la commande, cochée par les clients ou par Alexis : 5 mm de blanc autour de la photo. Essai papier :
`python3 impression.py --essai photo.jpg --bord`. Un programme pas à jour ne reçoit pas ces tirages, ils attendent en file.
  Cadre noir (5 mm aussi) : `--noir` à la place de `--bord`. Dans la galerie, 🖨 propose à Alexis « Sans cadre / Blanc / Noir ».

Sans Internet : dans le photobooth de l'iPhone, « 📥 Garder » → AirDrop vers le Mac, puis glisser la photo dans « À imprimer ».
Quand Internet revient, l'iPhone envoie tout seul les photos en attente (page ouverte) ; celles déjà sorties par le dossier ne sont pas réimprimées.

## Luminosité et centrage, imprimante par imprimante
Chaque DNP est reconnue à son numéro de série et garde ses réglages (`~/.impression-photobooth-dnp.json`), valables aussi sans Internet.
- **Télécommande → carte 🖨 → 🎚 Réglages par imprimante** : luminosité (0 = comme l'écran, +20 au départ), tirage d'essai, puis les quatre marges
  mesurées en mm sur cet essai : la correction du bord blanc est calculée.
- Sans Internet : double-clic sur **Luminosité des tirages.command** (luminosité seulement). Le changement le plus récent gagne.
- Pris en compte dès le tirage suivant. Seul le papier change, jamais la photo d'origine.
- Au départ : 0,3 mm vers la gauche sur la DS6C84014150 (mesurée le 29/12/2026), rien sur les autres. Bandes, carrés et 10x15 pleins ne sont pas recentrés.
- Borne Raspberry : réglage à part (numéro suivi de `@borne`), 0 au départ car sa file CUPS a déjà sa correction.

## Options
- `python3 impression.py --config` : refaire le réglage (autre imprimante, nouveau mot de passe).
- `python3 impression.py --essai photo.jpg` : imprimer un fichier du Mac.
- Options d'impression `lp` dans `~/.impression-photobooth.json` → `"options"` (par défaut `fit-to-page`).

## Sur le Raspberry de la borne (prestation photo seule, modem 4G)
Le même programme tourne sur le Raspberry (Python 3, curl, CUPS et ImageMagick y sont déjà) :
`python3 impression.py --config` puis choisir la file `DS620_direct` (celle qui imprime sans passer par le backend LumaBooth).
Pour qu'il démarre tout seul : un service systemd `ExecStart=/usr/bin/python3 /home/alex1121/impression-photobooth/impression.py`, `Restart=always`, `User=alex1121`.
Sans Internet du tout, le photobooth web ne peut rien envoyer : on garde alors la borne actuelle (LumaBooth → CUPS du Raspberry).
