/* 🎶 Grandes phases musicales de la fête (onglet Musique) et conduite de la soirée (Alexis seul).
   Le client répond à une seule question, « Sur quoi voulez-vous danser ? » ; s'il le souhaite, il précise (sous-styles, titres, ordre) et personnalise les autres phases.
   J.phases = [{ id: accueil|repas|dessert|danse|fin, par: "client"|"alexis", styles: [codes d'AutoMix IA], titres: [morceaux], mode: "ia"|"mix"|"liste", h?, a?: { ambiance, max4, evt, raz } }]
     seulement les phases touchées ; codes : style (« disco »), sous-genre (« g:funk »), époque (« an:1980 »), « variete+fr », « variete+int ».
   J.reel = { retard (min), phase, le (ms), main, annule: [id de moment], maj (ms) } : ce qu'Alexis déclare pendant la soirée.
   Le programme du Mac lit ces deux blocs et règle AutoMix IA ; un moment fixe (m.fixe, d'office pour minuit et la révélation) ne se décale jamais. */
window.PHASES = (() => {
  const LISTE = [["accueil", "🥂", "Accueil et apéritif"], ["repas", "🍽", "Repas"], ["dessert", "🍰", "Dessert"], ["danse", "💃", "Soirée dansante"], ["fin", "🌙", "Fin de soirée"]];
  const HEURE = { accueil: ["vh_deb", 0], repas: ["table_h", 0], dessert: ["gateau_h", 0], danse: ["bal_h", 0], fin: ["fin", -45] };
  const nomP = id => (LISTE.find(x => x[0] === id) || ["", "", id])[2], icP = id => (LISTE.find(x => x[0] === id) || ["", "🎵"])[1];
  /* catégories montrées au client → codes d'AutoMix IA ; « v » = réponse équivalente du questionnaire (avant devis) */
  const CAT = [
    { id: "fr", ic: "🇫🇷", n: "Variété française", c: ["variete+fr"], v: "Variété française", s: [["Grands classiques", "g:variete francaise"], ["Chanson", "g:chanson francaise"]] },
    { id: "pop", ic: "🌟", n: "Pop internationale", c: ["variete+int"], v: "Hits actuels", s: [["Tubes internationaux", "g:variete internationnale"], ["Pop", "g:pop"], ["Les divas", "g:les divas"], ["Boys & girls bands", "g:boys & girls bands"]] },
    { id: "disco", ic: "🪩", n: "Disco et funk", c: ["disco"], v: "Disco / Funk", s: [["Funk", "g:funk"], ["Disco", "g:disco"], ["Soul", "g:soul"]] },
    { id: "electro", ic: "🎛", n: "Dance et électro", c: ["electro"], v: "Électro / Dance", s: [["Dancefloor", "g:dancefloor"], ["Funky house", "g:funky house"], ["Dance", "g:dance"], ["Électro", "g:electro"], ["House", "g:house"], ["Techno", "g:techno"]] },
    { id: "rock", ic: "🎸", n: "Rock", c: ["rock"], v: "Rock", s: [["Rock moderne international", "g:rock moderne internationnal"], ["Rock moderne français", "g:rock moderne francais"], ["Classiques du rock", "g:rock"], ["Alternatif", "g:alternative"]] },
    { id: "rnr", ic: "🕺", n: "Rock'n'roll", c: ["rocknroll"], v: "Années 60 / Rock'n'roll", s: [["Rock'n'roll", "g:rock'n'roll"], ["Rockabilly", "g:rock a billy"], ["Rock qui bouge", "g:rock qui bouge"], ["Lindy hop", "g:rock lindy hop"]] },
    { id: "rap", ic: "🎤", n: "Rap et RnB", c: ["rap"], v: "Rap / RnB", s: [["Rap", "g:rap"], ["Hip-hop", "g:hip hop"], ["RnB", "g:r&b"]] },
    { id: "reg", ic: "🔥", n: "Reggaeton", c: ["reggaeton"], v: "Latino / Salsa", s: [] },
    { id: "latin", ic: "💃", n: "Salsa, bachata, kizomba", c: ["salsa", "bachata", "kizomba", "merengue"], v: "Latino / Salsa", s: [["Salsa", "salsa"], ["Bachata", "bachata"], ["Kizomba", "kizomba"], ["Merengue", "merengue"]] },
    { id: "iles", ic: "🌴", n: "Zouk, afro, reggae", c: ["zouk", "afro", "reggae"], v: "Zouk / Kompa", s: [["Zouk et kompa", "zouk"], ["Afro", "afro"], ["Reggae et ska", "reggae"]] },
    { id: "orient", ic: "🌙", n: "Oriental et raï", c: ["oriental"], s: [["Raï", "g:rai"], ["Musique arabe", "g:arabe"]] },
    { id: "musette", ic: "🪗", n: "Musette", c: ["musette"], s: [] },
    { id: "slow", ic: "❤️", n: "Slows", c: ["slow"], v: "Slows", s: [["Slows français", "g:slow francais"], ["Slows internationaux", "g:slow internationnaux"]] },
    { id: "disney", ic: "🏰", n: "Disney", c: ["disney"], s: [] } ];
  const EPO = [[1960, "60", "Années 60 / Rock'n'roll"], [1970, "70", "Années 70-80"], [1980, "80", "Années 70-80"], [1990, "90", "Années 90"], [2000, "2000", "Années 2000"], [2010, "2010"], [2020, "Actuel", "Hits actuels"]];
  const ANCIENS = { "Années 60 / Rock'n'roll": ["rocknroll", "an:1960"], "Années 70-80": ["an:1970", "an:1980"], "Années 90": ["an:1990"], "Années 2000": ["an:2000"], "Hits actuels": ["an:2020"], "Variété française": ["variete+fr"], "Disco / Funk": ["disco"], "Rock": ["rock"], "Électro / Dance": ["electro"], "Rap / RnB": ["rap"], "Latino / Salsa": ["salsa", "bachata", "kizomba", "merengue"], "Zouk / Kompa": ["zouk"], "Slows": ["slow"] };
  const codesCat = c => c.c.concat(c.s.map(x => x[1]));

  /* ---- classement d'un titre : même règle qu'AutoMix IA (automix_ia_fiches.py), à partir des tags de la discothèque ---- */
  const PREF = { variete: ["variete", "chanson", "pop", "les divas", "boys & girls", "synth-pop", "slow", "comedie musicale"], rock: ["rock", "alternative", "metal", "air guitar"], rocknroll: ["rock'n'roll", "rock a billy", "rock lindy", "rock qui bouge", "rockabilly", "swing"],
    disco: ["funk", "disco", "soul", "house & nu disco"], electro: ["dance", "dancefloor", "electro", "house", "techno", "trance", "banger", "afro house", "funky house"], rap: ["rap", "hip hop", "hip-hop", "r&b", "rnb"], reggaeton: ["reggaeton", "raggaeton", "salsaton"], salsa: ["salsa", "rueda"], bachata: ["bachata"], merengue: ["merengue"],
    kizomba: ["kizomba", "semba"], zouk: ["zouk", "kompa"], afro: ["afro"], reggae: ["reggae", "ska"], oriental: ["rai", "arabe"], musette: ["musette"], bretagne: ["bretagne"], disney: ["disney"] };
  const EXCLUS = new Set(["karaoke", "kara jumelage", "jingle", "generique", "instrumental", "kizomba instrumental", "paroles", "introductions", "mix", "people & blogs"]);
  const nz = t => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/’/g, "'").trim();
  const styleG = g => { let b = 0, r = ""; for(const s in PREF) for(const p of PREF[s]) if((g === p || g.startsWith(p + " ")) && p.length > b){ b = p.length; r = s; } return r; };
  const decG = g => { const m = g.match(/^annees (\d{4}|\d{2})\b/); if(!m) return 0; const n = +m[1]; return n >= 1900 ? n : n >= 30 ? 1900 + n : 2000 + n; };
  const FR = /^(francais|variete francaise|chanson francaise|slow francais|rock moderne francais|musette)( |$)/;
  /* prépare la base une fois : x.co = Set de codes, x.no = non jouable */
  const classer = B => { if(B.classee) return B; const G = (B.tags || []).map(t => nz(t).split(/[;/,]/).map(x => x.trim()).filter(Boolean)), S = new Map(), sg = g => { if(!S.has(g)) S.set(g, styleG(g)); return S.get(g); };
    B.t.forEach(x => { const g = [...new Set((x[6] || []).flatMap(i => G[i] || []))], C = new Set(), fr = g.some(v => FR.test(v)); let dec = 0;
      g.forEach(v => { const s = sg(v); if(s) C.add(s); C.add("g:" + v); if(/^slow( |$)/.test(v)) C.add("slow"); dec = dec || decG(v); });
      if(!Object.keys(PREF).some(s => C.has(s)) && g.some(v => v === "francais" || v === "internationnal")) C.add("variete");
      if(C.has("variete")) C.add(fr ? "variete+fr" : "variete+int");
      const an = x[7] >= 1950 ? Math.floor(x[7] / 10) * 10 : dec; if(an) C.add("an:" + (an < 1960 ? 1960 : an));
      x.co = C; x.no = g.some(v => EXCLUS.has(v)) || !(x[4] >= 100 && x[4] <= 480) || /karaok|instrumental|megamix|jingle|playback/.test(nz(x[2] + " " + x[1])) || !/\.(mp3|m4a|aac|wav|flac|ogg)$/i.test(x[1]); });
    B.classee = true; return B; };
  const etoiles = x => !x[5] ? 0 : Math.min(5, Math.round(x[5] / (x[5] > 5 ? 20 : 1)));
  const melange = t => { let h = 7; for(const c of String(t)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 997; };
  /* titres d'une sélection : un des styles ET une des époques ; les plus sûrs d'abord, artistes variés */
  const titresDe = (B, styles) => { classer(B); const ep = styles.filter(s => /^an:/.test(s)), st = styles.filter(s => !/^an:/.test(s)); if(!ep.length && !st.length) return [];
    const L = B.t.filter(x => !x.no && (!st.length || st.some(s => x.co.has(s))) && (!ep.length || ep.some(s => x.co.has(s)))).sort((a, b) => etoiles(b) - etoiles(a) || melange(a[1]) - melange(b[1])), vus = new Set(), n = {}, R = [];
    L.forEach(x => { const k = nz(x[3] + "|" + x[2]).replace(/[([].*?[)\]]/g, "").replace(/[^a-z0-9|]/g, ""); if(vus.has(k)) return; vus.add(k); const a = nz(x[3]); n[a] = (n[a] || 0) + 1; R.push([Math.floor((n[a] - 1)), x]); });
    return R.map((r, i) => [r[0] * 40 + i, r[1]]).sort((a, b) => a[0] - b[0]).map(r => r[1]); };   /* le 2e titre d'un même artiste recule d'une page */

  /* ---- données ---- */
  const lireP = (J, id) => (J.phases || []).find(p => p.id === id);
  /* ce que l'écran montre : la phase enregistrée ; sinon, pour la danse, les réponses du questionnaire et les anciens coups de cœur */
  const vueP = (j, J, id) => { const p = lireP(J, id); if(p) return p; if(id !== "danse") return { id, styles: [], titres: [], mode: "ia" };
    const r = (j.rep || {}).mstyles, t = (J.coeur || []).slice(); return { id, styles: Array.isArray(r) ? [...new Set(r.flatMap(x => ANCIENS[x] || []))] : [], titres: t, mode: t.length ? "mix" : "ia", par: Array.isArray(r) && r.length || t.length ? "client" : undefined }; };
  const poseP = (j, J, id) => { let p = lireP(J, id); if(!p){ p = JSON.parse(JSON.stringify(vueP(j, J, id))); J.phases = (J.phases || []).concat(p); J.phases.sort((a, b) => LISTE.findIndex(x => x[0] === a.id) - LISTE.findIndex(x => x[0] === b.id)); } return p; };
  const videP = p => !p.styles.length && !p.titres.length && !p.h && !(p.a && Object.keys(p.a).length);
  /* après chaque geste : mode cohérent, phase vide retirée ; J.coeur et J.styles suivent (playlist M3U, liste à préparer, questionnaire) */
  const range = (J, p, admin) => { if(!p.titres.length) p.mode = "ia"; else if(p.mode === "ia") p.mode = "mix"; p.par = admin ? p.par || "alexis" : "client";
    J.phases = J.phases.filter(x => !videP(x)); const vus = new Set(); J.coeur = J.phases.flatMap(x => x.titres).filter(x => { const k = x.p || x.id || x.lien || x.artiste + "|" + x.titre; return !vus.has(k) && vus.add(k); });
    if(p.id === "danse") J.styles = [...new Set(CAT.filter(c => c.v && codesCat(c).some(s => p.styles.includes(s)) && !(c.id === "pop")).map(c => c.v).concat(EPO.filter(e => e[2] && p.styles.includes("an:" + e[0])).map(e => e[2])))]; };

  /* ---- la soirée : heures, phase en cours, départs automatiques (minutes depuis minuit du jour J) ---- */
  const fixe = m => m.fixe != null ? !!m.fixe : m.lien === "nouvelan" || m.lien === "revel";
  const hPhase = (p, id, R) => { const LM = window.LIENS_MUS; if(p && p.h){ const n = LM.min(p.h); if(n != null) return n; } const [q, d] = HEURE[id], n = LM.min((R || {})[q]); return n == null ? null : n + d; };
  const minAbs = (ms, date) => { const d = new Date(ms), z = n => String(n).padStart(2, "0"); const n = window.LIENS_MUS.duJour(`${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`, date); return n == null ? null : n + d.getSeconds() / 60; };
  function plan(j, ms){ const J = (j.jeux || {}).musique || {}, R = j.rep || {}, date = (j.fiche || {}).date, r = J.reel || {}, ret = +r.retard || 0, t = minAbs(ms, date), LM = window.LIENS_MUS, PG = window.PROGMUS;
    const ph = LISTE.map(([id]) => { const p = lireP(J, id), h = hPhase(p, id, R); return { id, p, h, hr: h == null ? null : h + ret }; }), le = r.phase && r.le ? minAbs(r.le, date) : null;
    let cur = le != null ? { id: r.phase, depuis: le } : null;
    ph.forEach(x => { if(x.p && x.hr != null && x.hr <= t && (le == null || x.hr > le) && (!cur || x.hr > cur.depuis)) cur = { id: x.id, depuis: x.hr }; });
    const mo = (J.moments || []).map(m => { const n = LM.cle(m, R); if(n == null) return null; const f = fixe(m), hr = n + (f ? 0 : ret), auto = !!(m.pg && m.pg.on), e = auto ? PG.etat(m, hr) : null;
      return { m, f, h: n, hr, auto, ok: !!(e && e.ok), pb: e && !e.ok ? e.msg : "", dep: e && e.ok ? e.depart / 60 : null, x: PG.morceau(m), annule: (r.annule || []).includes(m.id) }; }).filter(Boolean).sort((a, b) => a.hr - b.hr);
    /* un moment mobile qui arrive pendant un moment fixe (5 min avant, jusqu'à la fin du morceau) attend : le fixe passe d'abord */
    mo.forEach(x => { if(x.f || x.hr < t) return; const g = mo.find(y => y.f && y.auto && !y.annule && x.hr >= y.hr - 5 && x.hr < Math.max(y.hr + 2, y.dep != null && y.x && y.x.dur ? y.dep + (y.x.dur - (+y.x.d || 0)) / 60 : y.hr + 2)); if(g) x.gene = g.m; });
    const S = mo.filter(x => x.auto && x.ok && x.dep > t && (x.f || !r.main)).map(x => ({ k: "m", t: x.dep, id: x.m.id, ic: x.f ? "📌" : "🎵", n: x.x.titre + (x.x.artiste ? " · " + x.x.artiste : ""), l: x.m.l, annule: x.annule }));
    if(!r.main) ph.forEach(x => { if(x.p && x.hr != null && x.hr > t && (le == null || x.hr > le) && !(cur && cur.id === x.id)) S.push({ k: "p", t: x.hr, id: x.id, ic: icP(x.id), n: nomP(x.id), l: "la phase commence" }); });
    S.sort((a, b) => a.t - b.t); return { t, ret, main: !!r.main, cur, ph, mo, suite: S }; }

  /* ---- écran ---- */
  const css = () => { if(document.getElementById("phcss")) return; const s = document.createElement("style"); s.id = "phcss"; s.textContent = `
    .ph-g{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}@media(min-width:620px){.ph-g{grid-template-columns:repeat(3,1fr)}}
    .ph-t{font:inherit;font-size:16px;line-height:1.2;display:flex;align-items:center;gap:9px;text-align:left;min-height:60px;padding:8px 10px;border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--ink);cursor:pointer;min-width:0}
    .ph-t i{font-style:normal;font-size:22px;flex:none}.ph-t span{min-width:0;overflow-wrap:anywhere}.ph-t.on{border-color:var(--acc);box-shadow:inset 0 0 0 1px var(--acc);background:color-mix(in srgb,var(--acc) 12%,var(--card))}.ph-t[disabled]{cursor:default}
    .ph-e{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.ph-c{font:inherit;font-size:15px;min-height:42px;padding:6px 13px;border:1px solid var(--line);border-radius:999px;background:var(--card);color:var(--ink);cursor:pointer}.ph-c.on{border-color:var(--acc);background:color-mix(in srgb,var(--acc) 12%,var(--card))}
    .ph-ok{margin-top:14px;padding:12px;border-radius:12px;background:color-mix(in srgb,var(--ok) 12%,var(--card));font-size:16px}.ph-ok .btn{margin-top:10px;min-height:44px}
    .ph-l{display:flex;align-items:center;gap:8px;border-top:1px solid var(--line);padding:7px 0}.ph-l>span{flex:1;min-width:0;overflow-wrap:anywhere;font-size:16px;line-height:1.25}.ph-l small{display:block;color:var(--soft);font-size:13px}
    .ph-b{font:inherit;font-size:17px;flex:none;width:44px;height:44px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink);cursor:pointer;padding:0}.ph-b.on{background:var(--ok);border-color:var(--ok);color:#fff}
    .ph-r{display:flex;align-items:center;gap:10px;width:100%;text-align:left;font:inherit;font-size:16px;color:var(--ink);background:none;border:0;border-top:1px solid var(--line);padding:12px 0;min-height:52px;cursor:pointer}.ph-r i{font-style:normal;font-size:22px;flex:none}.ph-r span{flex:1;min-width:0}.ph-r small{display:block;color:var(--soft);font-size:13px}
    .ph-m{display:grid;gap:8px;margin:12px 0}.ph-m .ph-t small{display:block;color:var(--soft);font-size:13px;margin-top:2px}
    .ph-s{font-size:15px;color:var(--soft);margin:14px 0 0}.ph-par{font-size:13px;color:var(--soft);font-weight:400}
    .so-b{font:inherit;width:100%;border:0;border-radius:18px;padding:18px 14px;color:#fff;font-size:23px;line-height:1.2;cursor:pointer;background:#2c7a4b;min-height:92px}.so-b.main{background:#b45309}.so-b small{display:block;font-size:15px;margin-top:5px}
    .so-n{margin:12px 0;padding:14px;border:1px solid var(--line);border-radius:16px;background:var(--card)}.so-n b{display:block;font-size:20px;line-height:1.3;font-weight:500}.so-n small{color:var(--soft);font-size:14px}.so-n.vite{border:3px solid #b45309}.so-n .btn{min-height:46px;margin-top:10px}
    .so-c{font-size:22px;margin:0}.so-x{color:var(--warn);font-size:15px;margin:4px 0 0}.so-p .btn{min-height:46px}.so-d{opacity:.55}`; document.head.appendChild(s); };
  const mm = s => Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0"), dureeT = L => { const n = Math.round(L.reduce((s, x) => s + (+x.dur || 210), 0) / 60); return n >= 60 ? Math.floor(n / 60) + " h " + String(n % 60).padStart(2, "0") : n + " min"; };
  const hm = n => { n = ((Math.round(n) % 1440) + 1440) % 1440; return String(Math.floor(n / 60)).padStart(2, "0") + "h" + String(n % 60).padStart(2, "0"); };
  const attr = (E, s) => E.esc(s).replace(/'/g, "&#39;");
  const catOn = (p, c) => codesCat(c).some(s => p.styles.includes(s)), resume = p => { const C = CAT.filter(c => catOn(p, c)).map(c => c.n), e = EPO.filter(x => p.styles.includes("an:" + x[0])).map(x => x[0] === 2020 ? "titres actuels" : "années " + x[1]); return C.concat(e).join(", "); };
  const parTxt = (p, admin) => !admin ? "" : p.par === "client" ? "✓ choisi par le client" : p.par ? "✓ choisi par toi" : "par défaut : AutoMix IA avec tes réglages";

  /* o : { j, J, R, admin, lock, save(resume), rep(champs), redessine(haut), jouer(x), picker(where), base() } ; vue : null (page Musique), { id, v: "styles"|"titres" } ou { v: "soiree" } */
  function creer(E, o){ css(); const { j, J, admin, lock } = o; let vue = null, cat = null, lim = 25, B = null, err = "", tick = 0, joue = "", ann = null; const dis = lock ? " disabled" : "";
    const V = id => vueP(j, J, id);
    const change = (id, f, txt) => { const p = poseP(j, J, id); f(p); range(J, p, admin); o.save("🎶 " + nomP(id) + " : " + txt); if(id === "danse") o.rep({ mstyles: J.styles }); };
    const charge = () => { if(B || err === "…") return; err = "…"; o.base().then(b => { B = classer(b); err = ""; vue && liste(); }).catch(e => { err = "Discothèque indisponible (" + e.message + ")."; vue && liste(); }); };
    const tuiles = id => { const p = V(id); return `<div class="ph-g">${CAT.map(c => `<button type="button" class="ph-t${catOn(p, c) ? " on" : ""}" data-pht="${id}|${c.id}" aria-pressed="${catOn(p, c)}"${dis}><i>${c.ic}</i><span>${E.esc(c.n)}</span></button>`).join("")}</div>
      <p class="ph-s">Une époque en particulier ?</p><div class="ph-e">${EPO.map(([a, l]) => `<button type="button" class="ph-c${p.styles.includes("an:" + a) ? " on" : ""}" data-phe="${id}|${a}" aria-pressed="${p.styles.includes("an:" + a)}"${dis}>${l}</button>`).join("")}</div>`; };
    const suiteHTML = id => { const p = V(id), n = p.titres.length, r = resume(p); return `<div class="ph-ok" id="phok">${p.styles.length || n ? `✓ C'est parfait, Alexis s'occupe du reste.${n ? `<br><small>${n} titre${n > 1 ? "s" : ""} choisi${n > 1 ? "s" : ""}, ${p.mode === "liste" ? "dans votre ordre" : "au milieu du mix"}.</small>` : ""}` : "Sans choix de votre part, Alexis s'adapte à vos invités et à l'ambiance."}
      ${p.styles.length || n ? `<br><button type="button" class="btn" data-phv="${id}|titres">${n ? "Revoir mes titres" : "Aller plus loin : choisir des titres"}</button>` : ""}</div>${admin ? `<p class="ph-par" id="phpar">${parTxt(p, admin)}</p>` : ""}`; };
    /* 1re vue : une seule question ; les autres phases ensuite, facultatives */
    const page = () => { charge(); return `${admin ? `<button type="button" class="btn pri" data-phv="|soiree" style="width:100%;min-height:52px;margin:14px 0">🎚 Conduire la soirée</button>` : ""}
      <div class="card"><h2 style="margin:0">Sur quoi voulez-vous danser ?</h2><p class="sub" style="margin:4px 0 0">Touchez ce que vous aimez, c'est tout.</p>${tuiles("danse")}<div id="phs">${suiteHTML("danse")}</div>${reglages("danse")}</div>
      <div class="card"><h2 style="margin:0">Les autres moments de la fête</h2><p class="sub" style="margin:4px 0 8px">Facultatif : sans choix de votre part, Alexis s'en occupe.</p>${LISTE.filter(x => x[0] !== "danse").map(([id, ic, n]) => { const p = V(id), t = p.titres.length, r = resume(p); return `<button type="button" class="ph-r" data-phv="${id}|styles"><i>${ic}</i><span>${n}<small>${E.esc([r, t ? t + " titre" + (t > 1 ? "s" : "") + (p.mode === "liste" ? " dans l'ordre" : "") : ""].filter(Boolean).join(" · ") || (admin && p.par ? "réglé par toi" : "Alexis s'en occupe"))}${admin && p.par === "client" ? " · choisi par le client" : ""}</small></span><span style="flex:none;color:var(--soft);font-size:20px">›</span></button>`; }).join("")}</div>`; };
    /* réglages d'Alexis pour une phase (jamais montrés au client) */
    const AMB = [["", "Automatique"], ["detente", "Détente"], ["romantique", "Romantique"], ["nostalgique", "Nostalgique"], ["euphorique", "Euphorique"], ["energie", "Énergie"], ["intense", "Intense"]];
    const reglages = id => { if(!admin) return ""; const p = V(id), a = p.a || {}, n = hPhase(p, id, o.R), q = lireP(J, id);
      return `<details class="card priv" data-phd${vue && vue.a ? " open" : ""} style="margin:14px 0 0"><summary style="cursor:pointer;min-height:44px;display:flex;align-items:center">🎛 Mes réglages · ${n == null ? "sans heure" : hm(n)}</summary>
        <label class="pgl" style="display:block;margin:10px 0 6px">Heure prévue${!p.h && n != null ? " (questionnaire)" : ""}</label>${window.LIENS_MUS.dtHtml(`data-phh="${id}"`, (q || {}).h || "")}
        <span style="display:block;margin:14px 0 6px">Ambiance</span><div class="ph-e">${AMB.map(([k, l]) => `<button type="button" class="ph-c${(a.ambiance || "") === k ? " on" : ""}" data-pha="${id}|ambiance|${k}">${l}</button>`).join("")}</div>
        <div class="ph-e" style="margin-top:12px"><button type="button" class="ph-c${a.max4 ? " on" : ""}" data-pha="${id}|max4|${a.max4 ? "" : 1}">${a.max4 ? "✓ " : ""}Garder les 5★ pour plus tard</button><button type="button" class="ph-c${a.raz ? " on" : ""}" data-pha="${id}|raz|${a.raz ? "" : 1}">${a.raz ? "✓ " : ""}Reproposer les titres déjà joués</button></div>
        <label style="display:block;margin:14px 0 6px" for="phevt-${id}">Réglages enregistrés à rappeler</label><input id="phevt-${id}" data-phx="${id}" maxlength="80" autocomplete="off" value="${attr(E, a.evt || "")}" placeholder="Nom donné dans AutoMix IA"></details>`; };
    /* 2e niveau : catégories d'une autre phase */
    const pageStyles = id => `<button class="btn sm" data-phv="|">← Musique</button><h1 style="margin-top:14px">${icP(id)} ${nomP(id)}</h1><p class="sub">Quelle musique pour ce moment ? <span class="saved" id="musv"></span></p><div class="card">${tuiles(id)}<div id="phs">${suiteHTML(id)}</div>
        ${!V(id).titres.length ? `<button type="button" class="btn sm" data-phv="${id}|titres" style="margin-top:12px;min-height:44px">🎵 J'ai déjà des titres en tête</button>` : ""}${reglages(id)}</div>`;
    /* 3e niveau : sous-catégories, titres à écouter et à valider, demande d'un titre absent, ordre */
    const pageTitres = id => { charge(); const p = V(id), C = CAT.filter(c => catOn(p, c)); if(!C.some(c => c.id === cat)) cat = C[0] ? C[0].id : null; const c = CAT.find(x => x.id === cat);
      return `<button class="btn sm" data-phv="${id === "danse" ? "|" : id + "|styles"}">← ${id === "danse" ? "Musique" : nomP(id)}</button><h1 style="margin-top:14px">${icP(id)} Vos titres</h1><p class="sub">Écoutez, puis touchez ＋ pour garder un titre. <span class="saved" id="musv"></span></p>
      <div class="card" id="phmes">${mesTitres(id)}</div>
      ${C.length || p.styles.length ? `<div class="card">${C.length > 1 ? `<div class="ph-e" style="margin:0 0 6px">${C.map(x => `<button type="button" class="ph-c${x.id === cat ? " on" : ""}" data-phc="${x.id}">${x.ic} ${E.esc(x.n)}</button>`).join("")}</div>` : c ? `<h2 style="margin:0">${c.ic} ${E.esc(c.n)}</h2>` : ""}
        ${c && c.s.length ? `<p class="ph-s" style="margin-top:8px">Plus précisément ?</p><div class="ph-e">${[["Tout", ""]].concat(c.s).map(([l, k]) => { const on = k ? p.styles.includes(k) : c.c.every(s => p.styles.includes(s)); return `<button type="button" class="ph-c${on ? " on" : ""}" data-phg="${id}|${c.id}|${attr(E, k)}" aria-pressed="${on}"${dis}>${E.esc(l)}</button>`; }).join("")}</div>` : ""}
        <div id="phl" style="margin-top:10px">${lignes(id)}</div></div>` : ""}
      <audio id="muau" controls preload="none" style="width:100%;display:none;position:sticky;bottom:8px"></audio>`; };
    const cleT = x => x.p || x.id || x.lien || x.artiste + "|" + x.titre;
    const lignes = id => { if(err && err !== "…") return `<p class="sub">${E.esc(err)}</p>`; if(!B) return '<p class="sub">Chargement des titres…</p>'; const p = V(id), c = CAT.find(x => x.id === cat), st = c ? codesCat(c).filter(s => p.styles.includes(s)) : [], ep = p.styles.filter(s => /^an:/.test(s));
      const L = titresDe(B, st.concat(ep)), pris = new Set(p.titres.map(cleT)); if(!L.length) return `<p class="sub">Aucun titre de ce style${ep.length ? " à cette époque" : ""} dans la discothèque.</p>`;
      return L.slice(0, lim).map(x => { const k = B.dirs[x[0]] + "/" + x[1], on = pris.has(k); return `<div class="ph-l"><button type="button" class="ph-b" data-phj="${x.k}" aria-label="Écouter">${joue === k ? "⏸" : "▶"}</button><span>${E.esc(x[2] || x[1].replace(/\.[^.]+$/, ""))}<small>${E.esc(x[3] || "")}</small></span><button type="button" class="ph-b${on ? " on" : ""}" data-phk="${id}|${x.k}" aria-pressed="${on}" aria-label="${on ? "Retirer" : "Garder ce titre"}"${dis}>${on ? "✓" : "＋"}</button></div>`; }).join("") + (L.length > lim ? `<button type="button" class="btn" data-phn="1" style="width:100%;margin-top:10px;min-height:46px">En voir d'autres</button>` : ""); };
    const liste = () => { const z = document.getElementById("phl"); if(z && vue && vue.v === "titres") z.innerHTML = lignes(vue.id); };
    const mesTitres = id => { const p = V(id), n = p.titres.length, abs = p.titres.filter(x => x.src !== "alexis" && x.src !== "fichier").length; return `<div class="row" style="justify-content:space-between;flex-wrap:nowrap;gap:8px"><h2 style="margin:0">${n ? n + " titre" + (n > 1 ? "s" : "") + " · " + dureeT(p.titres) : "Aucun titre gardé"}</h2>${lock ? "" : `<button type="button" class="btn sm" data-php="${id}" style="min-height:44px;flex:none">🔎 Chercher</button>`}</div>
      ${!n ? `<p class="sub" style="margin:6px 0 0">Un titre précis en tête ? Cherchez-le. S'il n'est pas dans la discothèque, Alexis le trouvera.</p>` : `<div class="ph-m">${[["mix", "Au milieu du mix", "Vos titres passent parmi les choix d'Alexis."], ["liste", "Ma playlist, dans cet ordre", "Alexis complète si elle est trop courte."]].map(([k, l, s]) => `<button type="button" class="ph-t${p.mode === k ? " on" : ""}" data-phm="${id}|${k}" aria-pressed="${p.mode === k}"${dis}><span>${p.mode === k ? "✓ " : ""}${l}<small>${s}</small></span></button>`).join("")}</div>
      ${abs ? `<p class="ph-s" style="margin:0 0 8px">${abs} titre${abs > 1 ? "s" : ""} à trouver par Alexis.</p>` : ""}<details${p.mode === "liste" || n <= 6 ? " open" : ""}><summary style="cursor:pointer;min-height:40px;display:flex;align-items:center;color:var(--soft)">Voir la liste</summary>${p.titres.map((x, i) => `<div class="ph-l">${p.mode === "liste" && !lock ? `<button type="button" class="ph-b" data-phu="${id}|${i}" aria-label="Monter"${i ? "" : " disabled style=\"opacity:.3\""}>↑</button>` : ""}<span>${p.mode === "liste" ? i + 1 + ". " : ""}${E.esc(x.titre)}<small>${E.esc(x.artiste || "")}${x.src === "alexis" || x.src === "fichier" ? "" : (x.artiste ? " · " : "") + "à trouver"}</small></span>${lock ? "" : `<button type="button" class="ph-b" data-phz="${id}|${i}" aria-label="Retirer">✕</button>`}</div>`).join("")}</details>`}`; };

    /* ---- 🎚 conduite de la soirée (Alexis) : un seul bouton, la prochaine chose automatique, la phase en cours ---- */
    const now = () => window.__maintenant || Date.now();
    const dans = d => d < 1 ? "dans " + Math.max(0, Math.round(d * 60)) + " s" : d < 90 ? "dans " + Math.round(d) + " min" : "dans " + Math.floor(d / 60) + " h " + String(Math.round(d % 60)).padStart(2, "0");
    const prochain = P => { const s = P.suite[0]; if(!s) return `<div class="so-n"><small>Prochaine chose automatique</small><b>Rien de prévu</b><small>Rien ne partira tout seul.</small></div>`; const d = s.t - P.t, h = s.k === "m" ? window.PROGMUS.horloge(Math.round(s.t * 60)).replace(/,\d$/, "") : hm(s.t), vite = d <= 5 && !s.annule;
      return `<div class="so-n${vite ? " vite" : ""}"><small>${vite ? "⚠️ BIENTÔT, TOUT SEUL" : "Prochaine chose automatique"}</small><b${s.annule ? ' style="text-decoration:line-through"' : ""}>${h} · ${E.esc(s.n)}</b><small>${s.ic} ${E.esc(s.l)}, ${dans(d)}${s.k === "m" ? ". Bingo Disco se tait, puis reprend." : ""}</small><br>${s.annule ? `<button type="button" class="btn" data-son="${attr(E, s.id)}">Annulé. Remettre ce départ</button>` : s.k === "m" ? `<button type="button" class="btn" data-soa="${attr(E, s.id)}">${ann === s.id ? "Toucher encore pour annuler" : "Annuler ce départ"}</button>` : `<button type="button" class="btn" data-sor="15">Retarder de 15 min</button>`}</div>`; };
    const soiree = () => { const P = plan(j, now()), prete = P.t != null, cur = P.cur, i = cur ? LISTE.findIndex(x => x[0] === cur.id) : -1, av = P.mo.filter(x => x.hr > P.t - 1);
      return `<button class="btn sm" data-phv="|">← Musique</button> <span class="saved" id="musv"></span><h1 style="margin:14px 0 10px">🎚 Conduire la soirée</h1>${!prete ? '<div class="card"><p class="sub" style="margin:0">Donne d\'abord une date à cet événement.</p></div>' : `
      <button type="button" class="so-b${P.main ? " main" : ""}" data-som="1">${P.main ? "🟠 TU AS LA MAIN" : "🟢 AUTOMATIQUE"}<small>${P.main ? "Seuls les moments 📌 partent seuls. Toucher pour revenir en automatique." : "Les choix du client sont suivis. Toucher pour prendre la main."}</small></button>
      <div id="sonx">${prochain(P)}</div>
      <div class="card so-p"><p class="so-c">${cur ? icP(cur.id) + " " + nomP(cur.id) : "Aucune phase commencée"}</p><small style="color:var(--soft);font-size:14px">${cur ? "depuis " + hm(cur.depuis) : "Touche celle qui commence."}${P.ret ? " · la suite glisse de " + (P.ret > 0 ? "+" : "−") + Math.abs(P.ret) + " min" : ""}</small>
        <div class="ph-e"><button type="button" class="ph-c" data-sor="-15">−15 min</button><button type="button" class="ph-c" data-sor="15">+15 min</button>${P.ret ? '<button type="button" class="ph-c" data-sor="0">Heures prévues</button>' : ""}</div>
        <p class="ph-s">Une phase commence maintenant :</p>${P.ph.map((x, k) => { const ici = cur && cur.id === x.id; return `<div class="ph-l${k < i ? " so-d" : ""}"><span>${icP(x.id)} ${nomP(x.id)}<small>${x.hr == null ? "sans heure" : hm(x.hr) + (x.hr !== x.h ? " au lieu de " + hm(x.h) : "")} · ${x.p ? (x.p.par === "client" ? "choix du client" : "tes choix") : "tes réglages AutoMix IA"}</small></span>${ici ? '<span style="flex:none;color:var(--ok)">en cours</span>' : `<button type="button" class="btn sm" data-sop="${x.id}">▶ Commence</button>`}</div>`; }).join("")}</div>
      <div class="card"><h2 style="margin:0 0 6px">Les moments à venir</h2>${av.map(x => `<button type="button" class="ph-r" data-soo="${attr(E, x.m.id)}"><span>${hm(x.hr)} · ${E.esc(x.m.l)} ${x.f ? "📌" : ""}<small>${x.annule ? "départ automatique annulé" : P.main && !x.f && x.x ? "🎵 " + E.esc(x.x.titre) + ", à lancer toi-même (tu as la main)" : x.auto && x.ok ? "🎵 " + E.esc(x.x.titre) + ", part tout seul" : x.auto ? "⚠️ " + E.esc(x.pb) : x.x ? "🎵 " + E.esc(x.x.titre) + ", à lancer toi-même" : "sans musique"}${x.f ? " · heure fixe" : x.hr !== x.h ? " · prévu " + hm(x.h) : ""}</small>${x.gene ? `<span class="so-x">⚠️ En même temps que « ${E.esc(x.gene.l)} », qui passe d'abord.</span>` : ""}</span><span style="flex:none;color:var(--soft);font-size:20px">›</span></button>`).join("") || '<p class="sub" style="margin:0">Aucun moment avec une heure.</p>'}<small style="display:block;color:var(--soft);margin-top:8px">📌 = heure fixe, ne se décale jamais.</small></div>
      <small style="display:block;color:var(--soft);margin:0 4px 20px">Effet sur le Mac au titre suivant. Le programme « Musique programmée » doit y être ouvert. Les mêmes boutons sont dans la régie de Bingo Disco : ce que tu fais là-bas ne se voit pas ici, garde un seul des deux écrans pendant la soirée.</small>`}`; };
    const horloge = () => { clearInterval(tick); tick = setInterval(() => { const z = document.getElementById("sonx"); if(!z){ clearInterval(tick); return; } const P = plan(j, now()); if(P.t == null) return; const s = (P.cur || {}).id + "|" + P.suite.length; if(horloge.s != null && s !== horloge.s){ horloge.s = s; o.redessine(); return; } horloge.s = s; z.innerHTML = prochain(P); }, 1000); };
    /* la fiche est relue juste avant d'écrire : une modification faite entre-temps par le client n'est jamais écrasée */
    let file = Promise.resolve(); const declarer = (f, txt) => { const r = Object.assign({ retard: 0 }, J.reel || {}); f(r); r.maj = now(); J.reel = r; ann = null; o.redessine();
      file = file.then(async () => { const x = await E.call({ action: "espget", album: E.G, pw: E.pw }); if(!x.ok) throw new Error(x.error); const M = (x.jeux || {}).musique; if(!M) throw new Error("fiche illisible"); M.reel = J.reel; const y = await E.call({ action: "espjeu", album: E.G, pw: E.pw, g: "musique", data: M, resume: "🎚 " + txt, who: "Alexis" }); if(!y.ok) throw new Error(y.error); const s = document.getElementById("musv"); if(s){ s.textContent = "✓ " + txt; setTimeout(() => s.textContent = "", 2500); } })
        .catch(e => E.toast("⚠️ Pas envoyé au Mac (" + e.message + "). Réessaie.")); };
    const va = (id, v) => { vue = v ? { id, v } : null; cat = null; lim = 25; joue = ""; clearInterval(tick); horloge.s = null; o.redessine(true); if(v === "soiree") horloge(); };
    const rafr = id => { const y = scrollY; o.redessine(); scrollTo(0, y); };

    const click = e => { const T = s => e.target.closest("[data-" + s + "]"); let b;
      if(b = T("phv")){ const [id, v] = b.dataset.phv.split("|"); va(id, v); return true; }
      if((b = T("pht")) && !lock){ const [id, c] = b.dataset.pht.split("|"), C = CAT.find(x => x.id === c), on = catOn(V(id), C); change(id, p => { p.styles = p.styles.filter(s => !codesCat(C).includes(s)).concat(on ? [] : C.c); }, (on ? "− " : "＋ ") + C.n); rafr(); return true; }
      if((b = T("phe")) && !lock){ const [id, a] = b.dataset.phe.split("|"), k = "an:" + a, on = V(id).styles.includes(k); change(id, p => { p.styles = on ? p.styles.filter(s => s !== k) : p.styles.concat(k); }, (on ? "− " : "＋ ") + "années " + a); rafr(); return true; }
      if(b = T("phc")){ cat = b.dataset.phc; lim = 25; rafr(); return true; }
      if((b = T("phg")) && !lock){ const [id, c, k] = b.dataset.phg.split("|"), C = CAT.find(x => x.id === c); lim = 25; change(id, p => { const S = C.s.map(x => x[1]), tout = C.c.every(s => p.styles.includes(s)); let L = tout ? [] : S.filter(s => p.styles.includes(s)); if(!k) L = C.c; else L = L.includes(k) ? L.filter(s => s !== k) : L.concat(k); if(!L.length) L = C.c; p.styles = p.styles.filter(s => !codesCat(C).includes(s)).concat(L); }, C.n + " précisé"); rafr(); return true; }
      if(T("phn")){ lim += 25; liste(); return true; }
      if(b = T("phj")){ const x = B.t[+b.dataset.phj], k = B.dirs[x[0]] + "/" + x[1], au = document.getElementById("muau"); if(joue === k && !au.paused){ au.pause(); joue = ""; } else { joue = k; au.onpause = au.onended = () => { if(joue === k && au.paused){ joue = ""; liste(); } }; o.jouer({ src: "alexis", p: k, titre: x[2], artiste: x[3] }); } liste(); return true; }
      if((b = T("phk")) && !lock){ const [id, n] = b.dataset.phk.split("|"), x = B.t[+n], k = B.dirs[x[0]] + "/" + x[1], ti = x[2] || x[1].replace(/\.[^.]+$/, ""), on = V(id).titres.some(t => t.p === k); if(!on && V(id).titres.length >= 80){ E.toast("80 titres au plus pour ce moment"); return true; }
        change(id, p => { p.titres = on ? p.titres.filter(t => t.p !== k) : p.titres.concat({ src: "alexis", p: k, titre: ti, artiste: x[3] || "", dur: x[4] }); }, (on ? "− " : "＋ ") + ti); b.classList.toggle("on", !on); b.textContent = on ? "＋" : "✓"; b.setAttribute("aria-pressed", !on); const h = document.getElementById("phmes"), a = h.offsetHeight; h.innerHTML = mesTitres(id); scrollBy(0, h.offsetHeight - a); return true; }
      if((b = T("phz")) && !lock){ const [id, i] = b.dataset.phz.split("|"); change(id, p => p.titres.splice(+i, 1), "un titre retiré"); rafr(); return true; }
      if((b = T("phu")) && !lock){ const [id, i] = b.dataset.phu.split("|"); change(id, p => p.titres.splice(+i - 1, 0, p.titres.splice(+i, 1)[0]), "ordre des titres"); rafr(); return true; }
      if((b = T("phm")) && !lock){ const [id, m] = b.dataset.phm.split("|"); change(id, p => p.mode = m, m === "liste" ? "playlist dans l'ordre" : "titres au milieu du mix"); rafr(); return true; }
      if((b = T("php")) && !lock){ o.picker("p:" + b.dataset.php); return true; }
      if(!admin) return false;
      if(b = T("pha")){ const [id, k, v] = b.dataset.pha.split("|"); if(vue) vue.a = true; change(id, p => { p.a = Object.assign({}, p.a); if(v) p.a[k] = k === "ambiance" ? v : true; else delete p.a[k]; if(!Object.keys(p.a).length) delete p.a; }, "réglages d'Alexis"); rafr(); const d = document.querySelector("[data-phd]"); d && (d.open = true); return true; }
      if(T("som")){ const m = !(J.reel || {}).main; declarer(r => { if(m) r.main = true; else delete r.main; }, m ? "Tu as la main" : "Automatique"); return true; }
      if(b = T("sop")){ const id = b.dataset.sop, P = plan(j, now()), x = P.ph.find(y => y.id === id); declarer(r => { r.phase = id; r.le = now(); if(x.h != null) r.retard = Math.round(P.t - x.h); }, nomP(id) + " commence"); return true; }
      if(b = T("sor")){ const n = +b.dataset.sor; declarer(r => { r.retard = n ? (+r.retard || 0) + n : 0; }, n ? (n > 0 ? "+" : "−") + Math.abs(n) + " min" : "Heures prévues"); return true; }
      if(b = T("soa")){ const id = b.dataset.soa; if(ann !== id){ ann = id; b.textContent = "Toucher encore pour annuler"; setTimeout(() => { if(ann === id) ann = null; }, 5000); return true; } declarer(r => { r.annule = (r.annule || []).filter(x => x !== id).concat(id); }, "Départ annulé"); return true; }
      if(b = T("son")){ const id = b.dataset.son; declarer(r => { r.annule = (r.annule || []).filter(x => x !== id); if(!r.annule.length) delete r.annule; }, "Départ remis"); return true; }
      if(b = T("soo")){ clearInterval(tick); o.moment(b.dataset.soo); return true; }
      return false; };
    const chg = e => { const t = e.target; if(!admin) return false;
      if(t.dataset.phh){ const v = window.LIENS_MUS.dtVal(t), id = t.dataset.phh; change(id, p => { if(v) p.h = v; else delete p.h; }, "heure " + (v || "retirée")); return true; }   /* pas de redessin : le sélecteur de l'iPhone est peut-être encore ouvert */
      if(t.dataset.phx){ const v = t.value.trim(), id = t.dataset.phx; change(id, p => { p.a = Object.assign({}, p.a); if(v) p.a.evt = v; else delete p.a.evt; if(!Object.keys(p.a).length) delete p.a; }, "réglages enregistrés : " + (v || "aucun")); return true; }
      return false; };
    return { click, change: chg, ouvert: () => !!vue, html: () => vue ? (vue.v === "soiree" ? soiree() : vue.v === "titres" ? pageTitres(vue.id) : pageStyles(vue.id)) : page(), retour: () => { if(!vue) return false; va("", ""); return true; }, fin: () => clearInterval(tick), va,
      cible: id => ({ titre: nomP(id), push: x => { change(id, p => { if(!p.titres.some(t => cleT(t) === cleT(x))) p.titres.push(x); }, "＋ " + x.titre); } }) }; }
  return { LISTE, CAT, EPO, creer, plan, fixe, classer, titresDe, nomP, icP, vueP };
})();
