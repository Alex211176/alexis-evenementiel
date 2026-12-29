# Script « Best of » (Google Apps Script)

Service web qui enregistre les favoris des albums et vérifie les mots de passe.
Il tourne avec le compte Google du photographe ; rien n'est stocké ailleurs que dans son Drive
(un dossier « Best of » par album, rempli de raccourcis vers les photos choisies).

## Installation (une seule fois)
1. https://script.google.com → **Nouveau projet** → nommer « Best of albums ».
2. Remplacer le contenu de `Code.gs` par celui de ce dossier, enregistrer.
3. ⚙ **Paramètres du projet** → **Propriétés du script** → ajouter `ADMIN_PW` = mot de passe photographe.
4. Sélectionner la fonction `autoriser` → **Exécuter** → accepter les autorisations Drive.
5. **Déployer** → **Nouveau déploiement** → type **Application Web** :
   *Exécuter en tant que* : **Moi** ; *Qui a accès* : **Tout le monde**.
6. Copier l'URL `https://script.google.com/macros/s/…/exec` dans `CONFIG.bestApi` de `docs/album/index.html`.

## Utilisation
- Sur l'album, bouton **♡ Best of** → mot de passe photographe → définir le mot de passe des clients.
- Les clients se connectent avec leur mot de passe, cochent des cœurs, retrouvent l'onglet **Best of**,
  passent des photos en N&B/couleur et téléchargent la sélection en ZIP.

## Panier d'impression
« Gérer l'album » → **🛒 Tirages des clients** : ouvrir ou fermer le panier, voir les commandes, tout remettre à zéro (après un essai).
Bord blanc : option de la commande (clients ou Alexis), réalisée par le programme du Mac.
Les commandes sont dans `_apercus/_tirages.json` ; « Imprimer les 4x6 » les envoie par petits paquets au programme
d'impression du Mac. Nouvelle propriété créée toute seule : `TIR_NOTIF` (étiquette des notifications d'Alexis).

## Mise à jour du script
Après modification de `Code.gs` : **Déployer → Gérer les déploiements → ✎ → Version : Nouvelle version**
(l'URL reste la même).
