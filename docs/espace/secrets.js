/* Jeux préparés en secret par un complice (ami des personnes fêtées) : description, champs de chaque manche, idées */
window.SECRETS = {
  diff: { ic: "🕵️", t: "Jeu des différences",
    desc: "Pendant la soirée, des invités se lèvent quand ils entendent une phrase qui les concerne… et les personnes fêtées doivent deviner ce qu'ils ont en commun !",
    principe: "À chaque manche, je lis une phrase au micro : les invités concernés se lèvent. Les personnes fêtées doivent deviner ce qu'ils ont en commun. Prévoyez 3 à 6 manches, avec des points communs drôles ou touchants.",
    exemple: "Point commun « ont tous fait du camping avec Julie » · phrase lue « Levez-vous si vous avez déjà dormi sous une tente avec Julie » · qui : Marc, Léa, Sophie.",
    nb: 3, mot: "Manche",
    champs: [["point", "Le point commun (secret)", "Ex. : ont tous raté leur permis la première fois"], ["phrase", "La phrase que je lirai au micro", "Ex. : Levez-vous si vous avez passé votre permis plus d'une fois"], ["qui", "Qui va se lever ? (pour que je vérifie)", "Prénoms", "p"]] },
  ilelle: { ic: "👟", t: "Il ou elle ?",
    desc: "Dos à dos, chaussure de l'un dans une main et de l'autre dans l'autre, les personnes fêtées répondent aux questions préparées par leurs proches… Les secrets sortent, la salle rit !",
    principe: "Je pose les questions au micro ; les personnes fêtées, dos à dos, lèvent la chaussure de celui ou celle qui correspond, sans se voir. Prévoyez 8 à 15 questions, des plus tendres aux plus taquines, et la réponse que vous attendez : je la révèlerai si elles ne sont pas d'accord !",
    exemple: "« Qui a fait le premier pas ? » · réponse attendue : Thomas · anecdote : au mariage de Léa, il a renversé son verre sur elle…",
    nb: 5, mot: "Question", duo: true,
    champs: [["question", "La question", "Ex. : Qui a fait le premier pas ?"], ["reponse", "La réponse attendue selon vous", "", "noms"], ["anecdote", "Une anecdote à raconter (facultatif)", "", "p"]],
    idees: ["Qui a fait le premier pas ?", "Qui a dit « je t'aime » en premier ?", "Qui est toujours en retard ?", "Qui ronfle le plus ?", "Qui dépense le plus ?", "Qui pleure devant les films ?", "Qui cuisine le mieux ?", "Qui range le moins ?", "Qui est le plus jaloux ?", "Qui conduit le mieux ?", "Qui a le plus mauvais caractère le matin ?", "Qui se perd le plus souvent ?", "Qui a le plus de vêtements ?", "Qui monopolise la télécommande ?", "Qui s'excuse en premier après une dispute ?", "Qui fera la meilleure blague ce soir ?"] },
};
