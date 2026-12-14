/* Questionnaire de l'espace client — reprise du formulaire V2, rendue générique (tout type d'événement).
   Chaque question : k (clé stockée), t (type), l (libellé), o (choix), si ([clé, [valeurs]] : n'apparaît que si…),
   pour (types d'événement concernés, sinon tous), v2 (titre de la colonne du formulaire V2), old (n° de colonne de l'ancien formulaire), a (aide).
   Types : t texte court, p texte long, n nombre, h heure, r choix unique, c choix multiples.
   Types d'événement : mariage, bapteme, anniv, entreprise, privee, autre. */
window.QUEST = (() => {
  const ON = ["Oui", "Non"], ONS = ["Oui", "Non", "Je veux en savoir plus"], POUR = ["Surprises", "Jeux", "Discours", "Logistique / horaires", "Musique"];
  const CER = ["mariage", "bapteme", "autre"];
  const ceremonie = (k, nom, pour, v, old, avecMairie) => [
    { k, t: "r", l: `Y a-t-il une ${nom} ?`, o: ON, pour, v2: `Y a-t-il une ${nom} ?`, old: old && old[0] },
    { k: k + "_h", t: "h", l: "Horaire", si: [k, ["Oui"]], pour, v2: v + " — Horaire", old: old && old[1] },
    { k: k + "_l", t: "t", l: "Lieu et adresse", si: [k, ["Oui"]], pour, v2: avecMairie ? v + " — Lieu" : v + " — Lieu et adresse", old: old && old[2] },
    { k: k + "_maps", t: "t", l: "Lien Google Maps", si: [k, ["Oui"]], pour, v2: v + " — Lien Google Maps" },
    { k: k + "_photo", t: "r", l: "Photographie de ce moment", o: ON, si: [k, ["Oui"]], pour, v2: v + " — Photographie de ce moment", old: old && old[5] },
    { k: k + "_360", t: "r", l: "Captation 360°", o: ONS, si: [k, ["Oui"]], pour, v2: v + " — Captation 360°", old: old && old[6] },
  ];
  const musiqueCer = (k, v, old) => [
    { k: k + "_mus", t: "r", l: "Souhaitez-vous de la musique ?", o: ["Oui", "Non", "À définir ensemble"], si: [k, ["Oui"]], v2: v + " — Souhaitez-vous de la musique ?", old: old && old[3] },
    { k: k + "_e1", t: "t", l: "Musique de la première entrée", si: [k + "_mus", ["Oui"]], v2: v + " — Musique d'entrée du marié", a: "Titre – artiste ou lien" },
    { k: k + "_e2", t: "t", l: "Musique de la seconde entrée", si: [k + "_mus", ["Oui"]], v2: v + " — Musique d'entrée de la mariée" },
    { k: k + "_sortie", t: "t", l: "Musique de sortie", si: [k + "_mus", ["Oui"]], v2: v + " — Musique de sortie" },
    { k: k + "_autres", t: "p", l: "Autres moments musicaux", si: [k + "_mus", ["Oui"]], v2: v + " — Autres moments musicaux", old: old && old[4] },
  ];
  const contact = n => [
    { k: "c" + n, t: "t", l: `Contact ${n} — prénom, lien et téléphone`, a: n === 1 ? "Ex. : Aude, sœur de Julie, 06 12 34 56 78" : "", v2: `Contact ${n} — Prénom, lien et téléphone` },
    { k: "c" + n + "_pour", t: "c", l: "À contacter pour", o: POUR, si: ["c" + n, "*"], v2: `Contact ${n} — À contacter pour` },
  ];
  const trad = (k, l) => ({ k: "trad_" + k, t: "r", l, o: ["Oui", "Non", "À définir"], pour: ["mariage"], v2: `Traditions [${l}]` });
  const opt = (k, l, v2, old) => ({ k: "opt_" + k, t: "r", l, o: ["Oui", "Non", "J'aimerais en savoir plus"], v2: v2 ? `Options souhaitées [${v2}]` : undefined, old });

  return [
    { id: "evt", ic: "🎉", t: "L'événement", q: [
      { k: "fete1", t: "t", l: "Personne fêtée ou organisatrice — prénom", a: "Sert à personnaliser les jeux (gages, objets…) avec vos prénoms.", v2: "Prénom de la mariée / du marié 1" },
      { k: "fete1_s", t: "r", l: "Elle ou il ?", o: ["Femme", "Homme"], nodef: true, si: ["fete1", "*"] },
      { k: "fete2", t: "t", l: "Deuxième personne fêtée ou organisatrice — prénom", a: "Facultatif", si: ["fete1", "*"], v2: "Prénom du marié / de la mariée 2" },
      { k: "fete2_s", t: "r", l: "Elle ou il ?", o: ["Femme", "Homme"], nodef: true, si: ["fete2", "*"] },
      { k: "fete3", t: "t", l: "Troisième personne — prénom", a: "Facultatif", si: ["fete2", "*"] },
      { k: "fete3_s", t: "r", l: "Elle ou il ?", o: ["Femme", "Homme"], nodef: true, si: ["fete3", "*"] },
      { k: "theme", t: "t", l: "Thème ou couleurs", a: "Ex. : champêtre, bohème, couleur pêche", v2: "Thème ou couleurs du mariage", old: 4 },
      { k: "tel2", t: "t", l: "Second téléphone (autre organisateur)", v2: "Téléphone marié(e) 2" },
    ] },
    { id: "inv", ic: "👥", t: "Les invités", q: [
      { k: "ad_vh", t: "n", l: "Adultes au vin d'honneur / à l'apéritif", a: "Approximatif", v2: "Nombre d'adultes au vin d'honneur" },
      { k: "ad_repas", t: "n", l: "Adultes au repas", a: "Approximatif", v2: "Nombre d'adultes au repas", old: 9 },
      { k: "tables", t: "n", l: "Nombre de tables", a: "Utile pour le Bingo Disco et le blind test par table", v2: "Nombre de tables" },
      { k: "connaissent", t: "r", l: "Vos invités se connaissent-ils bien ?", o: ["Oui", "La plupart", "Peu", "Pas du tout"], v2: "Les deux familles se connaissent-elles bien ?", old: 6 },
      { k: "enfants", t: "r", l: "Y aura-t-il des enfants ?", o: ON, v2: "Y aura-t-il des enfants ?" },
      { k: "enf4", t: "n", l: "Enfants de moins de 4 ans", si: ["enfants", ["Oui"]], v2: "Nombre d'enfants de moins de 4 ans" },
      { k: "enf10", t: "n", l: "Enfants de 4 à 10 ans", si: ["enfants", ["Oui"]], v2: "Nombre d'enfants de 4 à 10 ans", old: 10 },
      { k: "enf15", t: "n", l: "Ados de 11 à 15 ans", si: ["enfants", ["Oui"]], v2: "Nombre d'ados de 11 à 15 ans" },
    ] },
    { id: "con", ic: "📇", t: "Vos proches à contacter", a: "Les personnes que je pourrai appeler pour préparer les surprises, les jeux ou la logistique.", q: [
      ...contact(1), ...contact(2), ...contact(3), ...contact(4),
      { k: "temoins", t: "p", l: "Autres proches impliqués (témoins, parrains, amis…)", v2: "Autres témoins, demoiselles ou garçons d'honneur", old: 12 },
      { k: "implique", t: "t", l: "Qui est le plus impliqué dans la préparation ?", v2: "Qui est le plus impliqué dans la préparation ?", old: 13 },
    ] },
    { id: "cer", ic: "💍", t: "Cérémonies", pour: CER, q: [
      ...ceremonie("mairie", "cérémonie à la mairie", ["mariage"], "Mairie", [14, 15, 16, 17, 18, 19, 20], true),
      ...musiqueCer("mairie", "Mairie", [14, 15, 16, 17, 18]).map(x => Object.assign(x, { pour: ["mariage"] })),
      ...ceremonie("eglise", "cérémonie à l'église", CER, "Église", [21, 22, 23, 24, 25, 26, 27], true),
      ...musiqueCer("eglise", "Église", [21, 22, 23, 24, 25]).map(x => Object.assign(x, { pour: CER })),
      ...ceremonie("laique", "cérémonie laïque", CER, "Cérémonie laïque", [28, 29, 30, 31, 32, 33, 34]),
      { k: "laique_off", t: "t", l: "Officiant (prénom et téléphone)", si: ["laique", ["Oui"]], pour: CER, v2: "Cérémonie laïque — Officiant (prénom et téléphone)" },
      { k: "laique_micros", t: "r", l: "Nombre de micros nécessaires", o: ["1", "2", "3 ou plus", "À définir"], si: ["laique", ["Oui"]], pour: CER, v2: "Cérémonie laïque — Nombre de micros nécessaires" },
      { k: "laique_cortege", t: "p", l: "Ordre du cortège et musiques", si: ["laique", ["Oui"]], pour: CER, v2: "Cérémonie laïque — Ordre du cortège et musiques", old: 32 },
      { k: "laique_amb", t: "t", l: "Musique d'ambiance pendant la cérémonie", si: ["laique", ["Oui"]], pour: CER, v2: "Cérémonie laïque — Musique d'ambiance pendant la cérémonie" },
      { k: "laique_sortie", t: "t", l: "Musique de sortie", si: ["laique", ["Oui"]], pour: CER, v2: "Cérémonie laïque — Musique de sortie" },
    ] },
    { id: "pho", ic: "📷", t: "Photos", q: [
      { k: "photos", t: "r", l: "Souhaitez-vous que je m'occupe de photos posées ?", o: ON, v2: "Souhaitez-vous que je m'occupe de photos (préparatifs, couple, groupe) ?" },
      { k: "photos_quoi", t: "c", l: "Quelles photos ?", o: ["Préparatifs", "Photos de vous (couple, personne fêtée)", "Photos de groupe"], si: ["photos", ["Oui"]], v2: "Quelles photos souhaitez-vous ?" },
      { k: "prep_hl", t: "t", l: "Préparatifs : heure et lieu", si: ["photos", ["Oui"]], v2: "Heure et lieu des préparatifs" },
      { k: "couple_h", t: "h", l: "Photos de vous : heure", si: ["photos", ["Oui"]], v2: "Heure des photos de couple", old: 39 },
      { k: "couple_l", t: "t", l: "Photos de vous : lieu (+ lien Maps)", si: ["photos", ["Oui"]], v2: "Lieu des photos de couple (+ lien Maps)", old: 40 },
      { k: "groupe_h", t: "h", l: "Photos de groupe : heure", si: ["photos", ["Oui"]], v2: "Heure des photos de groupe", old: 36 },
      { k: "groupe_l", t: "t", l: "Photos de groupe : lieu (+ lien Maps)", si: ["photos", ["Oui"]], v2: "Lieu des photos de groupe (+ lien Maps)", old: 37 },
    ] },
    { id: "lie", ic: "📍", t: "Lieux et horaires", q: [
      { k: "vh_deb", t: "h", l: "Début du vin d'honneur / de l'apéritif", v2: "Heure de début du vin d'honneur", old: 41 },
      { k: "vh_fin", t: "h", l: "Fin du vin d'honneur / de l'apéritif", v2: "Heure de fin du vin d'honneur" },
      { k: "vh_lieu", t: "t", l: "Lieu du vin d'honneur / de l'apéritif (+ lien Maps)", v2: "Lieu du vin d'honneur (+ lien Maps)", old: 42 },
      { k: "sirop", t: "r", l: "Bar à sirop ?", o: ON, v2: "Bar à sirop ?" },
      { k: "salle", t: "t", l: "Nom du lieu de réception", v2: "Nom du lieu de réception" },
      { k: "salle_adr", t: "t", l: "Adresse du lieu de réception (+ lien Maps)", v2: "Adresse du lieu de réception (+ lien Maps)" },
      { k: "gerant", t: "t", l: "Contact du gérant (nom et téléphone)", v2: "Contact du gérant (nom et téléphone)" },
      { k: "install", t: "h", l: "Heure d'installation possible", v2: "Heure d'installation possible" },
      { k: "fin", t: "h", l: "Heure de fin imposée par la salle", v2: "Heure de fin imposée par la salle" },
      { k: "limiteur", t: "r", l: "Limiteur de son ou contraintes particulières ?", o: ["Non", "Oui (précisez dans le dernier écran)", "Je ne sais pas"], v2: "Limiteur de son ou contraintes particulières ?" },
      { k: "inout", t: "r", l: "Repas et soirée en intérieur ou en extérieur ?", o: ["Intérieur", "Extérieur", "Les deux"], v2: "Repas et soirée en intérieur ou en extérieur ?" },
    ] },
    { id: "der", ic: "🕰", t: "Déroulé", q: [
      { k: "table_h", t: "h", l: "Heure du passage à table", v2: "Heure du passage à table" },
      { k: "entree_h", t: "h", l: "Heure de votre entrée dans la salle", v2: "Heure de l'entrée des mariés dans la salle" },
      { k: "discours", t: "p", l: "Discours : qui, et à quel moment ?", v2: "Discours : qui, et à quel moment ?" },
      { k: "gateau_h", t: "h", l: "Heure du gâteau ou de la pièce montée", v2: "Heure du gâteau ou de la pièce montée" },
      { k: "bal_h", t: "h", l: "Heure de l'ouverture de bal", pour: ["mariage"], v2: "Heure de l'ouverture de bal" },
      { k: "traiteur", t: "t", l: "Traiteur (nom et téléphone)", v2: "Traiteur (nom et téléphone)", old: 46 },
      { k: "repas", t: "r", l: "Type de repas", o: ["Assis", "Buffet", "Cocktail dînatoire", "Autre"], v2: "Type de repas", old: 47 },
      { k: "repas_der", t: "p", l: "Déroulé du repas", v2: "Déroulé du repas", old: 48 },
      trad("bouquet", "Lancer du bouquet"), trad("jarretiere", "Jarretière"), trad("saucisson", "Lancer du saucisson"),
      trad("bouteille", "Course à la bouteille"), trad("ruban", "Jeu du ruban"), trad("chaussure", "Jeu de la chaussure"),
      { k: "trad_txt", t: "p", l: "Musiques et précisions pour les traditions", pour: ["mariage"], v2: "Musiques et précisions pour les traditions" },
      { k: "surprises", t: "p", l: "Surprises préparées par vos proches", v2: "Surprises préparées par vos proches" },
      { k: "presta", t: "p", l: "Autres prestataires ou animations (musiciens, magicien…)", v2: "Prestataires externes", old: 43 },
    ] },
    { id: "mus", ic: "🎵", t: "Musique", a: "La recherche de titres avec extrait arrive bientôt ; en attendant, écrivez « titre – artiste » ou collez un lien.", q: [
      { k: "entree_mode", t: "r", l: "Votre entrée dans la salle", o: ["Musique choisie (précisez ci-dessous)", "Surprise préparée par des proches", "À définir ensemble"], v2: "Entrée des mariés" },
      { k: "entree_mus", t: "t", l: "Musique de votre entrée", v2: "Musique d'entrée des mariés", old: 49 },
      { k: "dessert", t: "p", l: "Musiques du dessert (2 ou 3)", v2: "Musiques du dessert (2 ou 3)", old: 50 },
      { k: "bal_mus", t: "t", l: "Ouverture de bal", pour: ["mariage"], v2: "Ouverture de bal", old: 51 },
      { k: "choree", t: "r", l: "Danse ou chorégraphie préparée ?", o: ["Non", "Oui, musique prête", "Oui, besoin d'un montage audio"], v2: "Danse ou chorégraphie préparée ?" },
      { k: "choree_lien", t: "t", l: "Lien de la musique de la chorégraphie", si: ["choree", ["Oui, musique prête", "Oui, besoin d'un montage audio"]], v2: "Lien de la musique de la chorégraphie" },
      { k: "styles_ok", t: "p", l: "Styles ou artistes souhaités", v2: "Styles ou artistes souhaités", old: [44, 53] },
      { k: "styles_ko", t: "p", l: "Styles ou artistes à éviter", v2: "Styles ou artistes à éviter", old: 52 },
      { k: "playlists", t: "p", l: "Liens de vos playlists", v2: "Liens de vos playlists", old: 45 },
    ] },
    { id: "ani", ic: "🎲", t: "Animations", q: [
      { k: "jeux", t: "r", l: "Souhaitez-vous des jeux ?", o: ["Oui", "Quelques-uns, sans excès", "Non"], v2: "Souhaitez-vous des jeux pendant votre mariage ?", old: 5 },
      { k: "jeux_autres", t: "c", l: "Jeux qui vous tentent", o: ["Blind test personnalisé", "Jeu des différences", "Quiz sur vous"], si: ["jeux", ["Oui", "Quelques-uns, sans excès"]], v2: "Autres jeux qui vous tentent" },
      { k: "jeux_txt", t: "p", l: "Autres envies de jeux", si: ["jeux", ["Oui", "Quelques-uns, sans excès"]], old: [7, 8] },
      { k: "blindtest", t: "p", l: "Pour le blind test : années ou souvenirs marquants", si: ["jeux", ["Oui", "Quelques-uns, sans excès"]], v2: "Pour le blind test : années ou souvenirs marquants" },
      { k: "jeux_moment", t: "c", l: "À quel moment préférez-vous les jeux ?", o: ["Vin d'honneur", "Entre les plats", "Au dessert", "En soirée"], si: ["jeux", ["Oui", "Quelques-uns, sans excès"]], v2: "À quel moment préférez-vous les jeux ?" },
      { k: "binomes", t: "r", l: "Jeu des binômes ?", o: ["Oui", "Non", "Présentez-le-moi au rendez-vous"], si: ["jeux", ["Oui", "Quelques-uns, sans excès"]], v2: "Jeu des binômes ?" },
      { k: "bin_univers", t: "c", l: "Univers préférés", o: ["Bande dessinée", "Cinéma", "Dessins animés", "Humoristes", "Jeux vidéo", "Littérature", "Histoire", "Peu importe"], si: ["binomes", ["Oui"]], v2: "Univers préférés" },
      { k: "bin_texte", t: "t", l: "Texte sur les étiquettes", si: ["binomes", ["Oui"]], v2: "Texte sur les étiquettes" },
      { k: "bin_duos", t: "p", l: "Duos personnalisés", si: ["binomes", ["Oui"]], v2: "Duos personnalisés" },
      { k: "bin_eviter", t: "p", l: "Personnages ou univers à éviter", si: ["binomes", ["Oui"]], v2: "Personnages ou univers à éviter" },
      { k: "bin_moment", t: "r", l: "Moment du jeu des binômes", o: ["Vin d'honneur", "Début du repas", "À définir"], si: ["binomes", ["Oui"]], v2: "Jeu des binômes — Moment du jeu" },
      { k: "m12", t: "r", l: "Jeu des 12 mois ?", o: ["Oui", "Non", "Présentez-le-moi au rendez-vous"], si: ["jeux", ["Oui", "Quelques-uns, sans excès"]], v2: "Jeu des 12 mois ?" },
      { k: "m12_texte", t: "t", l: "Texte sur les cartes", si: ["m12", ["Oui"]], v2: "Texte sur les cartes" },
      { k: "m12_gages", t: "r", l: "Type de gages", o: ["Sur place (réalisés tout de suite)", "Dans l'année (une invitation ou un cadeau pendant le mois de la carte)", "Mélange des deux"], si: ["m12", ["Oui"]], v2: "Type de gages" },
      { k: "m12_public", t: "r", l: "Public", o: ["Tous publics", "Gages adultes acceptés"], si: ["m12", ["Oui"]], v2: "Public" },
      { k: "m12_cadeau", t: "t", l: "Cadeau du gagnant", si: ["m12", ["Oui"]], v2: "Cadeau du gagnant" },
      { k: "m12_objets", t: "p", l: "Objets ou gages souhaités ou à éviter", si: ["m12", ["Oui"]], v2: "Objets ou gages souhaités ou à éviter" },
      { k: "bingo", t: "r", l: "Bingo Disco ?", o: ["Oui", "Non", "Présentez-le-moi au rendez-vous"], si: ["jeux", ["Oui", "Quelques-uns, sans excès"]], v2: "Bingo Disco ?" },
      { k: "bingo_format", t: "r", l: "Format", o: ["Une grille par table", "Une grille par invité", "Sur smartphone", "À définir"], si: ["bingo", ["Oui"]], v2: "Bingo Disco — Format" },
      { k: "bingo_moment", t: "r", l: "Moment", o: ["Entre les plats", "Au dessert", "En soirée", "À définir"], si: ["bingo", ["Oui"]], v2: "Bingo Disco — Moment" },
      { k: "bingo_titres", t: "p", l: "Titres à glisser dans les grilles", si: ["bingo", ["Oui"]], v2: "Titres à glisser dans les grilles" },
      { k: "bingo_lots", t: "r", l: "Lots", o: ["Nous les fournissons", "À définir ensemble"], si: ["bingo", ["Oui"]], v2: "Bingo Disco — Lots" },
      { k: "ballons", t: "r", l: "Sculpture sur ballons ?", o: ["Oui", "Non", "À définir"], si: ["enfants", ["Oui"]], v2: "Sculpture sur ballons ?", old: 11 },
      { k: "enf_jeux", t: "c", l: "Jeux pour les enfants ?", o: ["Chaises musicales", "Danse des enfants", "Je ne sais pas, proposez-moi"], si: ["enfants", ["Oui"]], v2: "Jeux pour les enfants ?" },
      { k: "enf_moment", t: "r", l: "Moment préféré pour les enfants", o: ["Vin d'honneur", "Entre les plats", "Début de soirée"], si: ["enfants", ["Oui"]], v2: "Moment préféré pour les enfants" },
      { k: "enf_anim", t: "t", l: "Espace ou animateur enfants prévu par ailleurs ?", si: ["enfants", ["Oui"]], v2: "Espace ou animateur enfants prévu par ailleurs ?" },
      { k: "pb", t: "r", l: "Photobooth ?", o: ["Oui", "Non", "J'aimerais en savoir plus"], v2: "Photobooth ?", old: 58 },
      { k: "pb_tpl", t: "t", l: "Template(s) choisi(s)", a: "Ouvrez la galerie, puis notez ici le nom du ou des templates qui vous plaisent.", url: ["/templates-photobooth.html", "🖼 Voir les templates photobooth"], si: ["pb", ["Oui"]], v2: "Template(s) choisi(s)" },
      { k: "pb_texte", t: "t", l: "Texte à afficher sur les photos", si: ["pb", ["Oui"]], v2: "Texte à afficher sur les photos" },
      { k: "pb_impr", t: "r", l: "Impression", o: ["Illimitée", "Sans impression (galerie en ligne)", "À définir"], si: ["pb", ["Oui"]], v2: "Impression" },
      { k: "pb_envie", t: "p", l: "Une envie particulière pour le photobooth ?", si: ["pb", ["Oui"]], v2: "Photobooth — Une envie particulière ?" },
    ] },
    { id: "opt", ic: "✨", t: "Options et infos", q: [
      opt("video", "Vidéoprojecteur et écran géant (diaporama, photos de la soirée, paroles)", "Vidéoprojecteur ultra courte focale et écran géant (diaporama, photos de la soirée, chorégraphies, paroles)", 54),
      opt("eclairage", "Éclairage d'ambiance (8 projecteurs sur batterie)", "Éclairage d'ambiance (8 projecteurs sur batterie)", 55),
      opt("boule", "Boule à facettes + projecteur (ambiance disco)", "Boule à facettes + projecteur (ambiance disco années 70)", 56),
      opt("360", "Captation 360° des moments clés", "Captation 360° des moments clés de la soirée", 59),
      opt("livre", "Livre d'or audio", "Livre d'or audio"),
      { k: "projet", t: "p", l: "Un projet particulier ou une info à me transmettre ?", v2: "Un projet particulier ou une info à me transmettre ?", old: 60 },
      { k: "connu", t: "r", l: "Comment m'avez-vous connu ?", o: ["Bouche-à-oreille", "Lieu de réception", "Facebook / Instagram", "Site internet", "Salon"], v2: "Comment m'avez-vous connu ?" },
    ] },
  ];
})();
/* clé de type d'événement à partir du libellé de la fiche */
window.QTYPE = t => { const s = String(t || "").toLowerCase();
  return /mariage|vœux|voeux/.test(s) ? "mariage" : /bapt/.test(s) ? "bapteme" : /anniv/.test(s) ? "anniv" : /entreprise/.test(s) ? "entreprise" : /priv/.test(s) ? "privee" : "autre"; };
