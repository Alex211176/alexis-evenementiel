/* 📦 Mur de cubes en direct (écran, mode « cubes » de la télécommande) : chaque nouvelle photo prise dans le cube apparaît en grand au centre,
   puis rejoint le mur. Repérage et découpe par cubes-moteur.js, sur l'ordinateur de l'écran ; aucun changement côté service.
   Photobooth : l'écran reçoit le montage avec cadre ; la prise d'origine, entière et sans cadre, est lue ici dans « Photobooth (originaux) ».
   Elle ne passe que si son montage est à l'écran : une photo masquée ou en attente de validation n'entre donc jamais dans le mur.
   Exception : une prise rangée dans « Cube originaux » dont le montage a été supprimé reste sur le mur, sauf si elle est masquée (📺). */
import * as M from "./cubes-moteur.js?v=6";
import { efface } from "./cubes-equerres.js?v=2";
import * as P0 from "./cubes-reglage.js?v=2";
const S = 420;
/* 📐 colonnes, rangées et titre pour n photos dans un espace W × H (q : une case pour le QR) : les cubes les plus grands possibles, un mur qui remplit l'espace,
   un titre au milieu et lisible. Jamais plus haut que la moitié de l'écran (la découpe serait floue), jamais plus petit qu'un neuvième (au-delà : les photos les plus récentes). */
export function grille(n, W, H, q = 0){
  const m = Math.min(W, H); let b = null; n = Math.min(Math.max(n, 5 - q), 250);
  for(; !b && n > 0; n--) for(let c = 1; c <= 30; c++) for(let r = 1; r <= 30; r++) for(const t of [1, 2]){ const vides = c * r - t * t - q - n; if(vides < 0 || t > c || t > r) continue;
    const s = Math.min(W / c, H / r, m / 2); if(s < m / 9 - .5 || t * s < m * .2) continue;
    const k = s * s / (W * H), note = k * (n + .45 * vides + .8 * t * t) - ((c - t) % 2 ? .07 : 0) - ((r - t) % 2 ? .03 : 0); if(!b || note > b.note + 1e-9) b = { c, r, t, note }; }
  return b || { c: 5, r: 3, t: 1 }; }
export function creer(box, o){   // o : { album, cle, liste(), qr(), titre(), vignette(id, w), arret(), pret() : la liste est arrivée }
  const VU = new Map(), T = [], PB = { orig: [], mont: new Map(), t: 0 }; let debut = true, actif = false, occupe = false, visible = false, sig = "", videC = null, file = [];
  const LS = "cubes:" + o.album; let memo = {}, REG = { mod: null, q: new Map(), o: new Set() }, MOD = null, cle = "", tReg = 0; const relit = () => { try{ memo = JSON.parse(localStorage.getItem(LS + cle) || "{}") || {}; }catch(e){ memo = {}; } }; relit();   // déjà analysées : après un rechargement, le mur revient tout de suite
  const retient = (id, v) => { memo[id] = v; const k = Object.keys(memo); if(k.length > 1500) k.slice(0, 500).forEach(x => delete memo[x]); try{ localStorage.setItem(LS + cle, JSON.stringify(memo)); }catch(e){} };
  const st = document.createElement("style"); st.textContent = `#cub{position:fixed;inset:2.5vh 2.5vw;z-index:1}#cub[hidden]{display:none}body.bandeau #cub{bottom:7vh}#cub>div{position:absolute;transition:left 1.3s cubic-bezier(.3,.8,.3,1),top 1.3s cubic-bezier(.3,.8,.3,1),width 1.3s cubic-bezier(.3,.8,.3,1),height 1.3s cubic-bezier(.3,.8,.3,1);overflow:hidden}#cub canvas{width:100%;height:100%;display:block}
    #cub .neuf{z-index:4;box-shadow:0 0 0 .5vh #f2dfc0,0 2vh 9vh #000;animation:cubin .7s ease}@keyframes cubin{from{transform:scale(.3);opacity:0}}#cub .brut{background:#0a0908;border:solid #b98452;border-width:min(1.6vw,2.4vh);box-sizing:border-box;box-shadow:inset 0 0 3vh #000}
    #cub .txt{position:absolute;inset:14%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#f2dfc0;font:600 1em/1.08 "Carte titre",Georgia,serif}#cub .txt small{font:400 .42em/1.25 "Carte texte",system-ui,sans-serif;margin-top:.6em;opacity:.85}#cub .q{background:#fff;border-radius:1vh;display:flex;align-items:center;justify-content:center;container-type:size}#cub .q>.cqr{width:min(100cqw,85cqh)}`;
  document.head.appendChild(st);
  async function lit(id){ const r = await fetch(o.vignette(id, 1600)); if(!r.ok) throw new Error("photo"); const bm = await createImageBitmap(await r.blob()), px = w => { const z = Math.min(1, w / Math.max(bm.width, bm.height)), c = document.createElement("canvas"); c.width = Math.round(bm.width * z); c.height = Math.round(bm.height * z); const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(bm, 0, 0, c.width, c.height); return g.getImageData(0, 0, c.width, c.height); }; return px; }
  const PL = M.places(o.album), FAITS = new Set();
  /* photobooth : noms des montages et des prises d'origine (« … photobooth-<heure>.jpg » ↔ « … booth-<heure moins 1 à 4>.jpg ») */
  async function dossiers(){ if(Date.now() - PB.t < 6000) return; PB.t = Date.now(); const api = async (q, f) => { const L = []; let pt = ""; do{ const r = await fetch("https://www.googleapis.com/drive/v3/files?" + new URLSearchParams({ q, fields: "nextPageToken," + f, pageSize: "1000", orderBy: "createdTime", key: o.cle, supportsAllDrives: "true", includeItemsFromAllDrives: "true", ...(pt ? { pageToken: pt } : {}) })); if(!r.ok) throw new Error("dossier"); const j = await r.json(); L.push(...(j.files || [])); pt = j.nextPageToken; }while(pt); return L; };
    /* montages déjà faits (onglet « Cubes photos ») : des photos habituelles pour l'écran, jamais des cubes à découper */
    try{ if(!PB.murs && Date.now() - (PB.tm || 0) > 5000){ PB.tm = Date.now(); const d = await api(`'${o.album}' in parents and name='Cubes photos' and mimeType='application/vnd.google-apps.folder' and trashed=false`, "files(id,name)"); PB.murs = (d.find(x => x.name.trim().toLowerCase() === "cubes photos") || {}).id; }
      if(PB.murs) (await api(`'${PB.murs}' in parents and trashed=false`, "files(id)")).forEach(x => { if(!FAITS.has(x.id)){ FAITS.add(x.id); delete memo[x.id]; note({ id: x.id }, 0); } }); PB.lus = Date.now(); }catch(e){ console.warn("cubes : montages", e); }
    try{ if(!PB.ids){ const D = await api(`'${o.album}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`, "files(id,name)"), de = n => (D.find(x => x.name.trim().toLowerCase() === n) || {}).id, a = de("photobooth (originaux)"), b = de("photobooth"); if(!a || !b) return; PB.ids = [a, b]; }
      const [a, b] = await Promise.all(PB.ids.map(id => api(`'${id}' in parents and trashed=false`, "files(id,name,description)"))); PB.mont = new Map(); b.forEach(x => { const m = /photobooth-(\d{10,})\.jpe?g$/i.exec(x.name); if(m) PB.mont.set(+m[1], x.id); });
      PB.orig = a.map(x => { const m = /booth-(\d{10,})\.jpe?g$/i.exec(x.name); let d = {}; try{ d = JSON.parse(x.description || "{}"); }catch(e){} return m && !d.prive ? { id: x.id, h: +m[1], cube: /cube-booth-/i.test(x.name) } : null; }).filter(Boolean); }catch(e){ console.warn("cubes : originaux", e); } }
  /* 📐 cube placé à la main par Alexis (photo modèle, photos ajoutées) : relu toutes les 10 s ; un nouveau modèle fait tout réexaminer */
  async function reglage(){ if(Date.now() - tReg < 10000) return; tReg = Date.now(); try{ const n = await P0.lire(o.album, o.cle), k = n.mod ? ":" + n.mod.id + n.mod.t : ""; let mod = MOD; REG = { mod: REG.mod, q: n.q, o: n.o }; if(k !== cle && n.mod) mod = M.apprend((await lit(n.mod.id))(960), n.mod.q); REG = n;
      if(k !== cle){ MOD = n.mod ? mod : null; cle = k; M.bord(MOD && MOD.bord); relit(); VU.clear(); SAIT.clear(); FAITS.forEach(id => SAIT.set(id, 0)); T.splice(0).forEach(x => x.el.remove()); peindre(true); debut = true; } }catch(e){ console.warn("cubes : réglage", e); } }
  /* ce que le mur sait de chaque photo de l'écran (prise d'origine et montage du photobooth) : 1 = prise dans le cube, 0 = photo habituelle, absent = pas encore regardée */
  const SAIT = new Map(), note = (x, v) => { const av = SAIT.get(x.id) + "|" + SAIT.get(x.m); SAIT.set(x.id, v); if(x.m && (v || SAIT.get(x.m) !== 1)) SAIT.set(x.m, v); if(av !== SAIT.get(x.id) + "|" + SAIT.get(x.m) && o.change) o.change(); };
  function permises(){ const L = o.liste().filter(x => !x.txt && !x.v), ids = new Set(L.map(x => x.id)), P = L.filter(x => x.k !== "photobooth" && x.k !== "binome" && !FAITS.has(x.id)).map(x => ({ id: x.id, h: Date.parse(String(x.le || "").replace(/ (\d\d)h(\d\d)(?:m(\d\d))?$/, (m, a, b, c) => `T${a}:${b}:${c || "00"}`)) || 0 }));
    PB.orig.forEach(x => { for(let n = 1; n <= 8; n++){ const m = PB.mont.get(x.h + n); if(m){ if(ids.has(m)) P.push({ ...x, m }); return; } }
      const e = (o.ecr && o.ecr()) || {}; if((x.cube || REG.o.has(x.id)) && Date.now() - x.h > 60000 && !(e.ko || []).includes(x.id) && (!e.mod || (e.ok || []).includes(x.id))) P.push({ ...x }); }); return P.sort((a, b) => a.h - b.h); }
  const toile = im => { const c = document.createElement("canvas"); c.width = c.height = im.width; c.getContext("2d").putImageData(im, 0, 0); return c; };
  function peindre(tout){ if(!T.length){ videC = null; return; } if(tout || T.length < 12){ const t = T.map(x => x.t), cb = M.mediane(t); T.forEach(x => { x.im = M.teinter(x.brut, M.gains(x.t, cb)); x.el.replaceChildren(toile(x.im)); }); videC = M.cubeVide(T.map(x => x.im)); }
    else { const cb = M.mediane(T.map(x => x.t)); T.filter(x => !x.im).forEach(x => { x.im = M.teinter(x.brut, M.gains(x.t, cb)); x.el.replaceChildren(toile(x.im)); }); } sig = ""; }
  /* cases du centre vers les bords : les cubes vides restent autour, en attente */
  function plan(W, H){ const q = o.qr() ? 1 : 0, { c, r, t } = grille(T.length, W, H, q), tx = Math.floor((c - t) / 2), ty = Math.floor((r - t) / 2), L = [];
    for(let y = 0; y < r; y++) for(let x = 0; x < c; x++) if(!(x >= tx && x < tx + t && y >= ty && y < ty + t) && !(q && x === c - 1 && y === r - 1)) L.push([x, y]);
    const d = ([x, y]) => Math.max(Math.abs(x + .5 - tx - t / 2) * r / c, Math.abs(y + .5 - ty - t / 2)) + Math.hypot(x + .5 - tx - t / 2, y + .5 - ty - t / 2) * .01; L.sort((a, b) => d(a) - d(b)); return { c, r, t, tx, ty, L, q }; }
  function poser(){ const W = box.clientWidth, H = box.clientHeight; if(!W) return; const P = plan(W, H), s = Math.floor(Math.min(W / P.c, H / P.r, Math.min(W, H) / 2)), X = (W - s * P.c) / 2, Y = (H - s * P.r) / 2, met = (el, x, y, k) => { el.style.left = X + x * s + "px"; el.style.top = Y + y * s + "px"; el.style.width = el.style.height = k * s + "px"; };
    const vus = T.slice(-P.L.length), g = s * P.r * .62; T.forEach(x => { if(!vus.includes(x)) x.el.remove(); });
    vus.forEach((x, i) => { if(!x.el.isConnected) box.appendChild(x.el); if(x.grand){ x.el.className = "neuf"; x.el.style.left = (W - g) / 2 + "px"; x.el.style.top = (H - g) / 2 + "px"; x.el.style.width = x.el.style.height = g + "px"; } else { x.el.className = ""; met(x.el, ...P.L[i], 1); } });
    const [t, sous] = o.titre(), n = [P.c, P.r, P.t, vus.length, s, X, Y, t, sous, !!videC, P.q && o.qr(), vus.findIndex(x => x.grand)].join("|"); if(n === sig) return; sig = n;
    box.querySelectorAll(".fixe").forEach(x => x.remove()); const vide = () => { const e = document.createElement("div"); e.className = "fixe" + (videC ? "" : " brut"); if(videC) e.appendChild(toile(videC)); box.prepend(e); return e; };
    P.L.forEach((z, i) => { if(!vus[i] || vus[i].grand) met(vide(), ...z, 1); }); const e = vide(); met(e, P.tx, P.ty, P.t); const x = document.createElement("div"); x.className = "txt"; if(videC && videC.bords) x.style.inset = [1, 2, 3, 0].map(i => (videC.bords[i] + .02) * 100 + "%").join(" "); x.textContent = T.length ? t : "Glissez-vous dans le cube !"; const mot = Math.max(...x.textContent.split(/\s+/).map(m => m.length), 5); x.style.fontSize = Math.min(P.t * s * .72 / (mot * .5), P.t * s * .72 / (Math.ceil(x.textContent.length * .5 / 5) * 1.1 + 1), P.t * s * .17) + "px"; if(sous && T.length){ const b = document.createElement("small"); b.textContent = sous; x.appendChild(b); } e.appendChild(x);
    if(P.q){ const e = document.createElement("div"); e.className = "fixe q"; e.innerHTML = o.qr(); box.appendChild(e); met(e, P.c - 1, P.r - 1, 1); } }
  const dort = ms => new Promise(r => setTimeout(r, ms));
  async function enGrand(e){ e.grand = true; poser(); await dort(4200); e.grand = false; poser(); await dort(1500); }
  /* arrivées pendant que l'écran montrait autre chose : au retour du mur, les 4 dernières passent en grand, les autres sont déjà dans leur case */
  async function rattrape(){ const Q = T.filter(x => x.att); Q.slice(0, -4).forEach(x => { x.att = false; }); for(const x of Q.slice(-4)){ if(!visible || !actif) return; x.att = false; if(T.includes(x)) await enGrand(x); } }
  async function tour(){ if(!actif || occupe) return; occupe = true;
    try{ await Promise.all([dossiers(), reglage()]); let P = permises(); if(P.some(x => !x.m && !VU.has(x.id))){ if(Date.now() - (PB.lus || 0) > 1000){ PB.t = PB.tm = 0; await dossiers(); } P = permises().filter(x => x.m || PB.lus); } const ok = new Set(P.map(x => x.id)), av = T.length; for(let i = T.length - 1; i >= 0; i--) if(!ok.has(T[i].id)){ T[i].el.remove(); T.splice(i, 1); }   // masquée depuis la télécommande : elle quitte le mur
      if(T.length !== av) peindre(true); if(visible) await rattrape(); const premier = debut, neufs = P.filter(x => !VU.has(x.id) || (REG.q.has(x.id) && !T.some(t => t.id === x.id)) || (VU.get(x.id) === 1 && !T.some(t => t.id === x.id))); poser(); let lot = 0;
      for(const x of neufs){ if(!actif) break; const m = REG.q.get(x.id) || memo[x.id]; if(m === 0){ VU.set(x.id, 0); note(x, 0); continue; }
        const essai = VU.get(x.id + "!") || { n: 0, t: 0 }; if(essai.n && Date.now() - essai.t < Math.min(60000, 4000 * essai.n)) continue;
        try{ const px = await lit(x.id), r = m ? { q: m, sur: true } : M.cherche(px(960), MOD, PL); if(PL.n){ PL.n = 0; P.forEach(y => { if(y.id !== x.id && VU.get(y.id) === 0 && !FAITS.has(y.id) && Math.abs(y.h - x.h) < 27e5){ VU.delete(y.id); delete memo[y.id]; } }); }   /* nouvelle place du cube : les photos voisines, peut-être manquées à cause d'un bras, sont relues une fois */
          if(!r || !r.sur){ VU.set(x.id, 0); retient(x.id, 0); note(x, 0); await dort(30); continue; }
          VU.set(x.id, 1); note(x, 1); retient(x.id, r.q.map(p => p.map(v => +v.toFixed(5)))); const brut = efface(M.decoupe(px(1600), r.q, S)), e = { id: x.id, h: x.h, brut, t: M.teinteCadre(brut), el: document.createElement("div"), grand: false }, grand = !premier && !o.arret(); e.att = grand && !visible;
          T.push(e); T.sort((a, b) => a.h - b.h); if(grand && visible){ e.grand = true; peindre(); await enGrand(e); } else if(++lot % 6 === 0){ peindre(); poser(); await dort(30); } }
        catch(err){ VU.set(x.id + "!", { n: essai.n + 1, t: Date.now() }); } }   // pas encore prête chez Google, ou coupure : on réessaie
      if(lot) peindre(true); poser(); if(o.pret()) debut = false; }
    catch(e){ console.warn("mur de cubes", e); } finally{ occupe = false; } }
  setInterval(() => tour(), 2500); addEventListener("resize", () => { sig = ""; if(actif) poser(); });
  return { allumer(v){ if(v === actif) return; actif = v; if(!v){ visible = false; box.hidden = true; } else tour(); }, voir(v){ v = !!v && actif; if(v === visible) return; visible = v; box.hidden = !v; if(v){ sig = ""; poser(); } }, etat: id => SAIT.get(id), enCours: () => T.some(x => x.grand || x.att), maj(){ if(actif) poser(); }, nb: () => T.length };
}
