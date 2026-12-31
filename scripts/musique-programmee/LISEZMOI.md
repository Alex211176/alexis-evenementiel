# Musique programmée (Mac + VirtualDJ)

Un moment du déroulé peut lancer sa musique tout seul, calée pour qu'un instant précis du morceau tombe à l'heure du moment
(ex. « Nouvelle année » : le « Bonne année ! » du morceau à minuit pile).

## Régler (téléphone, espace de l'événement → 🗓 Déroulé)
1. Toucher le moment. « Nouvelle année » à 00h00 existe tout seul pour une fête du 31 décembre.
2. « ＋ Morceau » : discothèque ou fichier joint (Deezer et YouTube ne peuvent pas partir tout seuls).
3. « ⏰ Lancer la musique automatiquement », puis l'instant du morceau (`1:23,5`) ou ▶ Écouter et 📍 C'est ici.
4. Si le son du morceau commence plus tard (décompte muet) : l'instant où l'autre platine doit baisser (ex. `4:09`). Vide = dès le départ.
5. Le choix : VirtualDJ ou le Mac directement. L'heure de départ s'affiche.

## Avant la soirée, sur le Mac
- VirtualDJ ouvert, extension Network Control active. Double-clic sur **Essai dans 90 secondes.command** : le morceau part pour de vrai.
- Puis double-clic sur **Musique programmée.command** et laisser la fenêtre ouverte. Il relit l'espace chaque minute.

## Ce qui se passe
- 40 s avant le départ : le morceau est chargé et calé sur une platine arrêtée (1 ou 2). La laisser tranquille ; sinon il est rechargé.
- Au départ : platine lancée, mixage automatique coupé, crossfader au milieu. L'autre platine baisse en 3 s puis s'arrête, dès le départ ou à l'instant réglé ;
  jusque-là elle reste libre, et si le morceau programmé a été arrêté à la main, rien n'est coupé.
- VirtualDJ fermé ou muet : le Mac joue le morceau sur sa propre sortie audio, avec le même calage. Pour une vidéo, ce secours ne donne que le son, sans image.
- Sans Internet : les derniers réglages lus et le morceau sont gardés sur le Mac (~/Music/Musique programmée).
- L'heure vient d'un serveur de temps, pas seulement de l'horloge du Mac.

Autres options : `python3 musique.py --verifier` (liaison VirtualDJ), `--config` (mots de passe, port). Essais simulés : `scripts/essai-musique-programmee.py`, `scripts/essai-programmer.js`.
