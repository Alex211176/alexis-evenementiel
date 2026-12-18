---
name: templates-photobooth
description: Créer un template d'impression photobooth personnalisé (bandelette 2x6, 4x6 portrait ou paysage, carré 6x6) aux couleurs d'un événement Alexis Événementiel — mariage, anniversaire, soirée, entreprise — et le préparer pour l'import dans LumaBooth. Utiliser quand on demande un « template photobooth », un « cadre d'impression », une « bandelette », un « overlay LumaBooth » ou la personnalisation d'un tirage pour un client.
---

# Templates photobooth (pour LumaBooth)

Génère, à 300 dpi, un overlay PNG dont les zones photo sont transparentes, plus un
aperçu pour le client et les coordonnées des cadres à reporter dans LumaBooth.

## 1. Recueillir le brief

Demander seulement ce qui manque (une question groupée, pas une par une) :

| Info | Option | Valeurs |
|---|---|---|
| Format d'impression | `--format` | `bandelette` (2x6), `4x6-portrait`, `4x6-paysage`, `carre` (6x6) |
| Nombre de photos | `--photos` | 1 à 4 (bandelette : 3 ou 4 conseillé) |
| Texte principal | `--titre` | prénoms, « Les 40 ans de… », nom d'entreprise |
| Date / lieu | `--sous-titre` | « 14 juin 2027 · Albi » |
| Petite ligne | `--mention` | hashtag, « Alexis Événementiel »… (facultatif) |
| Ambiance | `--style` | `or-noir` (charte du site), `creme-or`, `blanc-pur`, `champetre`, `rose-poudre`, `nuit-disco` |
| Couleurs du client | `--couleur-fond`, `--couleur-accent` | `#rrggbb` |
| Logo / visuel | `--logo`, `--image-fond` | chemins de fichiers fournis par le client |
| Ratio des photos | `--ratio` | `3:2` (reflex/hybride), `4:3` (caméra iPad) ; vide = les cadres remplissent l'espace |

Par défaut : `4x6-portrait`, 3 photos, style `or-noir`.
Conseil : avec un reflex (Canon R6 du catalogue), utiliser `--ratio 3:2` pour éviter que LumaBooth ne recadre fortement.

## 2. Générer

```bash
python3 .claude/skills/templates-photobooth/scripts/generer_template.py \
  --format bandelette --photos 3 \
  --titre "Léa & Hugo" --sous-titre "14 juin 2027 · Albi" \
  --style or-noir --out templates-photobooth/lea-hugo
```

Fichiers produits (préfixe = titre + format, ou `--nom`) :

- `*_overlay.png` — calque **premier plan** (PNG transparent) à importer dans LumaBooth
- `*_fond.png` — même visuel opaque, si on préfère le mettre en arrière-plan
- `*_apercu.jpg` — rendu avec photos factices, à envoyer au client pour validation
- `*_cadres.json` — position/taille de chaque photo en pixels et en %
- `*_planche-4x6.png` — (bandelette) deux bandelettes côte à côte sur un 4x6, coupe au centre

Toujours **regarder l'aperçu** (outil Read sur le .jpg) avant de livrer : titre lisible,
rien qui déborde, contraste suffisant. Ajuster style/texte et régénérer si besoin.
Pour livrer au client ou à soi-même, envoyer l'aperçu et l'overlay (SendUserFile),
ou les déposer dans Dropbox si demandé.

## 2 bis. Style « paillettes rose gold + badge rond » (anniversaires)

Fond pailleté généré (aucune image externe), cadre noir à reflet argent, prénom en
script (Great Vibes), âge en italique (Playfair Display), date en capitales (Montserrat).
Portrait : badge rond étoilé qui mord sur le bas de la photo. Paysage : titre sur une ligne.
`--format paysage-3` : 3 photos 3:2 en grille 2x2 (cases 758x505 en 117,70 / 925,70 / 117,625), badge rond dans la 4e case.
Géométrie identique au template « Audrey 40 ans » (déc. 2026).

```bash
python3 .claude/skills/templates-photobooth/scripts/generer_paillettes.py \
  --prenom Audrey --age "40 ans" --date "19 décembre 2026" \
  --nom Audrey-40-ans --out templates-photobooth/audrey
```

Sorties par format : `_vert.png` (case vert pur), `_overlay.png` (case transparente,
badge conservé par-dessus), `_apercu.jpg`, et `_cadres.json` (px, fractions, flag `pp`,
boîte des textes, entrées prêtes au format `_templates.json`). `--graine` change le motif.

## 2 ter. Vérifier avant livraison (obligatoire)

```bash
python3 .claude/skills/templates-photobooth/scripts/verifier_template.py \
  --vert X_portrait_vert.png --overlay X_portrait_overlay.png \
  --cadres X_cadres.json --format portrait --out dossier-tests   # ou paysage, paysage-3
```

Contrôle dimensions/300 dpi, transparence de la case, vert résiduel, zone détectée comme
le fait le photobooth web (portage Python de `TPL.zones`, `docs/album/template.js` sur `main`,
validé sur les originaux Audrey : zones identiques au `_templates.json`), cohérence du flag `pp`,
zone de sécurité ≥ 3 mm pour textes et badge, netteté ; produit des montages avec une mire.
Regarder les montages avant d'envoyer.

## Deux circuits d'utilisation

- **Photobooth web du projet** (album, `apps-script/best-of/Code.gs` sur `main`) : il attend un
  fond à **case vert pur** (ou bleu/jaune unis). On l'ajoute par « Gérer l'album » > Templates :
  la page repère la case seule (`TPL.zones`), puis l'action `tplput` enregistre l'image dans
  `<album>/_apercus/` et une entrée dans `_apercus/_templates.json`
  (`{id, nom, w, h, slots:[[x,y,l,h] en fractions], pp?}`). `pp: 1` = ce qui n'est pas vert dans
  la case (badge) repasse par-dessus la photo. **Ne pas modifier `_templates.json` à la main** et
  ne pas ajouter de fond sans accord : les invités de l'album voient la liste des fonds.
- **App LumaBooth** : utiliser `_overlay.png` (transparent) comme calque de premier plan.

## 3. Importer dans LumaBooth

1. Copier `*_overlay.png` sur l'iPad (AirDrop, Fichiers, Dropbox).
2. Dans LumaBooth, créer un template personnalisé à la **même taille d'impression** (4x6, 2x6…).
3. Ajouter le PNG comme **overlay / calque de premier plan**.
4. Placer chaque cadre photo selon `*_cadres.json` (pixels sur 300 dpi, ou %) ; les trous
   transparents de l'overlay servent de repère visuel.
5. Faire un tirage test avant l'événement.

Les intitulés exacts des menus peuvent varier selon la version de LumaBooth : se fier aux
dimensions et à la logique « overlay au-dessus des photos ».

## Notes

- Polices embarquées (licence OFL, `fonts/`) : Cormorant Garamond et Jost (celles du site), Great Vibes, Playfair Display, Montserrat (style paillettes).
- Couleurs `or-noir` = charte du site (`#0a0a0c`, `#c9a55c`, `#f4efe6`).
- Pour un nouveau style, ajouter une entrée au dictionnaire `STYLES` du script.
- Ne pas reprendre de visuels protégés (logos de marques, personnages) sans accord du client qui les fournit.
