/* ✨ Photobooth IA : moteur des thèmes paramétrables, repris de la borne Raspberry (photoia/prompt_library.py).
   Règle unique : chaque clé a une valeur par défaut portée par le THÈME ; rien choisi = le thème décide, choisi = le choix REMPLACE.
     [[FOND: une plage au soleil]]                 clé (TENUE, FOND, EXPRESSIONS, AGE, CADRAGE, RENDU…)
     *Texte du ballon : Allez !*                   champ à remplir ; « a | b | +libre » = liste, avec saisie libre possible
     [[REPLI: façon Pixar || façon dessin animé]]  partie de droite rejouée si l'IA refuse la première
   Fonctions pures, sans page ni réseau : le même texte est copié dans Code.gs, qui compose la demande envoyée à l'IA
   et refuse les options non ouvertes aux invités (masquer un menu ne suffit pas). */
var PBIA = (() => {
  const PARAM = /\*\s*([^*:]+?)\s*:\s*([^*]*?)\s*\*/g, CLE = /\[\[\s*([A-Za-z_]+)\s*:\s*([^\]]*?)\s*\]\]/g;
  const REPLI = /\[\[\s*REPLI\s*:\s*([\s\S]*?)\s*\|\|\s*([\s\S]*?)\s*\]\]/gi;
  const CLES = { TENUE: "👕 Tenue", MAQUILLAGE: "💄 Maquillage", ACCESSOIRES: "🎁 Accessoires", FOND: "🖼️ Fond", EXPRESSIONS: "😀 Expressions", AGE: "🕰️ Âge", CADRAGE: "🖼 Cadrage", RENDU: "🎨 Rendu" };
  /* familles qui ne sont pas des thèmes mais des listes d'options → clé réglée */
  const LISTES = { fond: "FOND", expression: "EXPRESSIONS", age: "AGE", rendu: "RENDU", cadrage: "CADRAGE" };
  const a = (o, k) => Object.prototype.hasOwnProperty.call(o || {}, k), net = v => String(v == null ? "" : v).trim();

  function choix(brut){
    if(!brut.includes("|")) return { choix: [], libre: true, defaut: net(brut) };
    const p = brut.split("|").map(net).filter(Boolean), c = p.filter(x => x.toLowerCase() !== "+libre");
    return { choix: c, libre: c.length < p.length, defaut: c[0] || "" };
  }
  function champs(texte){   // → [{ nom, defaut, choix, libre }]
    const out = []; for(const m of net(texte).matchAll(PARAM)) if(!out.some(x => x.nom === m[1])) out.push(Object.assign({ nom: m[1] }, choix(m[2]))); return out;
  }
  const remplir = (texte, valeurs) => texte.replace(PARAM, (_, nom, brut) => {
    const c = choix(brut), v = a(valeurs, nom) ? net(valeurs[nom]) : "";
    return !v || (c.choix.length && !c.libre && !c.choix.includes(v)) ? c.defaut : v; });
  function cles(texte){   // clés du thème → leur valeur par défaut (REPLI n'en est pas une)
    const o = {}; for(const m of net(texte).matchAll(CLE)){ const k = m[1].toUpperCase(); if(k !== "REPLI" && !a(o, k)) o[k] = m[2]; } return o;
  }
  const aRepli = texte => net(texte).search(REPLI) >= 0;
  function brut(texte, remplace, repli){   // texte composé, champs encore visibles
    const r = {}; Object.keys(remplace || {}).forEach(k => { if(net(remplace[k])) r[k.trim().toUpperCase()] = net(remplace[k]); });
    const dedans = cles(texte);
    let t = net(texte).replace(CLE, (tout, k, d) => { k = k.toUpperCase(); return k === "REPLI" ? tout : a(r, k) ? r[k] : d; });
    Object.keys(r).forEach(k => { if(!a(dedans, k)){ t = t.trimEnd(); t += (!t || /[.!?]$/.test(t) ? "" : ".") + " " + r[k]; } });
    return t.replace(REPLI, (_, x, y) => (repli ? y : x).trim()).trim();
  }
  const composer = (texte, remplace, valeurs, repli) => remplir(brut(texte, remplace, repli), valeurs);

  const themes = B => B.filter(p => !a(LISTES, p.family || ""));
  function options(B){   // { FOND: [prompt…] } : seulement les options qui portent bien leur clé
    const o = {}; B.forEach(p => { const k = a(LISTES, p.family || "") ? LISTES[p.family] : ""; if(k && cles(p.text)[k]) (o[k] = o[k] || []).push(p); }); return o;
  }
  /* choix d'écran { FOND: id } → textes à injecter. ouvertes : clés permises (null = Alexis, tout passe).
     Une option inconnue ou fermée est ignorée : on retombe sur le thème, jamais sur une erreur pendant une soirée. */
  function surcharges(B, picks, ouvertes){
    const o = {}, L = options(B); Object.keys(picks || {}).forEach(k0 => { const k = k0.trim().toUpperCase();
      if(ouvertes && !ouvertes.includes(k)) return;
      const p = (L[k] || []).find(x => x.id === picks[k0]); if(p) o[k] = cles(p.text)[k]; }); return o;
  }
  return { CLES, LISTES, champs, cles, aRepli, brut, composer, themes, options, surcharges };
})();
if(typeof module !== "undefined") module.exports = PBIA;
