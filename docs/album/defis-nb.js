/* 🎯 Défis photo : combien de personnes faut-il pour reproduire chaque modèle ? (relevé sur les modèles du dossier « _Défis photo »)
   [minimum obligatoire, maximum, pourquoi il n'est pas proposé dans le photobooth ("" = proposé)].
   Nouveau modèle ajouté par Alexis : il suffit d'écrire le nombre dans le nom du fichier, « 29 - Titre (4 pers).jpg » ou « 29 - Titre (4 à 7 pers).jpg ».
   Sans nombre connu, un défi reste sur la page invités mais n'est jamais tiré par le photobooth. */
window.DEFINB = (() => {
  const VUE = "se prend d'en bas ou d'en haut", RISQUE = "acrobatique", SOL = "se fait allongé";
  const T = {
    "1EYBAPEmBG6rfYHTgHDpS6tYeYhVZUlER": [3, 3, ""],        // 01 Le cœur avec les mains
    "1KgpzCnWmK-Xida2-j_BaYtwtxTTdM6L4": [4, 4, ""],        // 02 La pyramide des copines
    "1BXJyPBVazje3vwsVMwitJe1hnLu3rpY9": [3, 8, ""],        // 03 La rangée penchée en costume (modèle : 5)
    "1hkvSOBQlASQFt5q41AuD42j3Od1Uex2l": [3, 5, RISQUE],    // 04 Le poirier tenu par les jambes (modèle : 4)
    "1B9TFga-naHzW3rzc982PNCbWT-OdORoh": [3, 6, ""],        // 05 La grappe accroupie (modèle : 4)
    "1Ea7JIThv5-StOVGlD9n14RAxJKsslpIl": [4, 10, VUE],      // 06 Vus d'en bas, têtes rapprochées
    "1PSSCu6rRTzBf-Ad4aAAUlBUGsGBgTRA3": [6, 10, VUE],      // 07 L'étoile des mains vue d'en bas
    "1r09iaubwdtJLuseM2F_Wq2-YcYpHfV7z": [2, 2, RISQUE],    // 08 L'acrobatie à deux
    "11_xwLiS0OHm0giYxNd38BtGLHIuymyDu": [7, 9, RISQUE],    // 09 Le pont humain (modèle : 8)
    "126xRJhwjl_gufzkoMChoaneA-gwRQ3Lo": [4, 8, ""],        // 10 Le totem aux bras levés (modèle : 6)
    "1WHO0rqRqQ4vQpCiEURLcwUVVSzRX4GFd": [6, 15, VUE],      // 11 La tour allongée vue du dessus
    "16mvc6ODJyLSRjxICyQw3tSxGFmBH2teE": [4, 7, ""],        // 12 Le totem en costume (modèle : 5)
    "10pN_vZ82GCu-4LpRFCTbcEKjDPzgVtW0": [3, 8, ""],        // 13 La rangée de dos, jambe levée (modèle : 5)
    "1fJ2EYzrCo_-4lbsszqgoqKnwsvA19EGS": [2, 2, RISQUE],    // 14 Les jambes en croix
    "1dH0yeqkWvZkxCfDBW4T-RX4hF6cvyxRz": [3, 3, ""],        // 15 Les trois visages superposés
    "1nP_3-fK5kaUbX-tViAFToJXIwb9y3iLZ": [2, 2, ""],        // 16 Le saut à deux
    "1KhJUN01OGIiWPL8mic-wdvz5LZ0h8yuC": [2, 2, ""],        // 17 Dos à dos, tête en bas
    "1pnjVF597j0li5BE-tgTrN7SXz25DrBN3": [5, 12, ""],       // 18 La file qui danse (modèle : 8)
    "1AF94IoZSmazY2KqNs6wCtbi0Q2QnYRqm": [4, 4, ""],        // 19 Le nœud de bras
    "11ghrpD1jzk2QsQGRIHD3zuJGpu2BPKnp": [6, 6, ""],        // 20 Les bras en étoile
    "19cgdJAztI7fWNvAmW1FAtkj79LWUfSgW": [3, 3, ""],        // 21 Les trois têtes en colonne
    "1W1E990QR2HNIS1H2gEV2HoVFqeSsMlzR": [4, 7, ""],        // 22 Les têtes autour d'un visage (modèle : 5)
    "1WJB13hnCs_Cja26VHGqA64jfytP31iqM": [3, 5, SOL],       // 23 Les têtes empilées, allongés (modèle : 4)
    "144xiA6hEJkeQ7k3AwStfohWQn6pGb8F9": [6, 10, ""],       // 24 Le groupe en éventail (modèle : 7)
    "11puOJv8JVsuKwDzTgtjuRvIe0_cQFQ2o": [5, 5, RISQUE],    // 25 Le portrait en escalier (deux personnes sur des épaules)
    "1GHIByuqHFteruaDKNdXDIVf_TJ2vwBzz": [3, 3, ""],        // 26 Les bras qui encadrent
    "1fBuf_raJsXLgmdVWaALpPdOl_nTvYbkc": [5, 10, ""],       // 27 Le cercle de cœurs (modèle : 8)
    "1PYNeIqHI6g6westGLowj5IX4xQ_J6TwW": [2, 2, ""]         // 28 Le grand écart à deux
  };
  /* d : { id, t } → { min, max, non } ou null si le nombre n'est pas connu */
  const de = d => { const m = String(d.t || "").match(/\((\d+)(?:\s*(?:à|-|–)\s*(\d+))?\s*pers[^)]*\)/i); if(m) return { min: +m[1], max: Math.max(+m[1], +(m[2] || m[1])), non: "" }; const x = T[d.id]; return x ? { min: x[0], max: x[1], non: x[2] } : null; };
  const titre = d => String(d.t || "").replace(/\s*\(\d+[^)]*pers[^)]*\)/i, "");
  const texte = d => { const x = de(d); return !x ? "" : x.min === x.max ? x.min + " personne" + (x.min > 1 ? "s" : "") : x.min + " à " + x.max + " personnes"; };
  return { de, titre, texte };
})();
