/* Éditeur photo de l'album — Alexis Événementiel 83
   Ajuster (exposition, contraste…), filtres, recadrage / redressement / rotation / miroir.
   Tout le calcul se fait dans le navigateur ; l'enregistrement passe par le service Best of
   (Apps Script) qui garde chaque version remplacée dans « _historique » avec un journal. */

const A = () => window.ALB;
const $e = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const MAX_PX = IOS ? 16e6 : 60e6;          // limite de taille des canvas (Safari iOS : 16,7 Mpx)

const ADJ = [
  ["expo", "Exposition", "☀︎"], ["bril", "Éclat", "✦"], ["hl", "Hautes lumières", "◓"], ["sh", "Ombres", "◒"],
  ["con", "Contraste", "◐"], ["lum", "Luminosité", "☼"], ["noir", "Point noir", "●"], ["sat", "Saturation", "◉"],
  ["vib", "Vibrance", "❋"], ["chaleur", "Chaleur", "🌡"], ["teinte", "Teinte", "◈"], ["net", "Netteté", "△"], ["vign", "Vignette", "◎"]
];
/* ombT / hautT : teinte des ombres / des hautes lumières (+ chaud, − bleu-vert) ; grain : grain de pellicule */
const PREDEF = [
  ["Essentiels", [["vif", "Vif", { sat: .25, con: .12, vib: .1 }], ["vifchaud", "Vif chaud", { sat: .2, con: .1, chaleur: .3 }], ["viffroid", "Vif froid", { sat: .2, con: .1, chaleur: -.3 }], ["spect", "Spectaculaire", { con: .35, sh: .25, hl: -.3, vib: .1 }], ["doux", "Doux", { con: -.2, sh: .2, bril: .2, sat: -.1 }]]],
  ["Mariage", [["mlum", "Lumineux", { lum: .2, sh: .2, hl: -.15, sat: -.05, chaleur: .08 }], ["mpast", "Pastel", { lum: .18, con: -.18, sat: -.18, noir: -.35, hautT: .15 }], ["mrom", "Romantique", { chaleur: .15, bril: .15, sat: -.08, ombT: .12, noir: -.2 }], ["mchamp", "Champêtre", { chaleur: .22, vib: .15, sh: .12, ombT: -.1, hautT: .2 }], ["mor", "Heure dorée", { chaleur: .38, hautT: .35, vib: .15, sh: .1 }], ["meleg", "Élégant", { con: .15, sat: -.15, hl: -.2, noir: .1 }]]],
  ["Subtil", [["tnat", "Naturel", { sh: .1, hl: -.1, vib: .08 }], ["tclair", "Clair", { lum: .1, sh: .1, noir: -.08 }], ["tchaud", "Tiède", { chaleur: .1, vib: .06 }], ["tfroid", "Frais", { chaleur: -.1, vib: .06 }], ["tmat", "Voile mat", { noir: -.2, con: .06 }]]],
  ["HDR", [["hdoux", "HDR léger", { sh: .3, hl: -.3, vib: .12, net: .15 }], ["hdr", "HDR", { sh: .55, hl: -.55, con: .12, vib: .2, net: .3 }], ["hchaud", "HDR chaud", { sh: .5, hl: -.5, con: .12, chaleur: .22, net: .25 }], ["hfroid", "HDR froid", { sh: .5, hl: -.5, con: .12, chaleur: -.25, net: .25 }]]],
  ["Chaud et froid", [["qmiel", "Miel", { chaleur: .3, hautT: .25, noir: -.12 }], ["qbraise", "Braise", { chaleur: .3, ombT: .3, con: .2, lum: -.06 }], ["qazur", "Azur", { chaleur: -.3, vib: .15, lum: .06 }], ["qacier", "Acier", { chaleur: -.25, ombT: -.4, sat: -.25, con: .2 }]]],
  ["Cinéma", [["cbo", "Bleu-orangé", { con: .18, ombT: -.5, hautT: .35, sat: -.05 }], ["cdoux", "Film doux", { con: -.05, noir: -.4, ombT: -.2, hautT: .2, sat: -.12 }], ["cdram", "Dramatique", { con: .35, hl: -.3, sat: -.2, ombT: -.25, vign: .35 }], ["cnuit", "Nuit", { lum: -.15, chaleur: -.25, ombT: -.4, con: .15 }]]],
  ["Vintage", [["v70", "Années 70", { noir: -.5, chaleur: .25, hautT: .3, ombT: -.15, sat: -.12, grain: .35 }], ["vfane", "Fané", { noir: -.7, con: -.15, sat: -.3, grain: .2 }], ["vpola", "Instantané", { noir: -.4, hautT: .4, ombT: -.35, con: .1 }], ["vsepia", "Sépia", { sat: -1, ombT: .5, hautT: .5, con: .1 }]]],
  ["Saisons", [["sprin", "Printemps", { lum: .12, vib: .25, teinte: -.08 }], ["sete", "Été", { chaleur: .15, vib: .3, con: .1, lum: .08 }], ["saut", "Automne", { chaleur: .32, sat: .05, ombT: .2 }], ["shiv", "Hiver", { chaleur: -.25, lum: .1, sat: -.15 }]]],
  ["Soirée", [["nneon", "Néon", { sat: .2, vib: .2, ombT: -.3, con: .2 }], ["nchaud", "Ambiance", { chaleur: .2, sh: .25, vib: .15 }], ["nnet", "Peaux neutres", { chaleur: -.22, sh: .25, hl: -.25, sat: -.1 }]]],
  ["Noir et blanc", [["mono", "Mono", { sat: -1, con: .05 }], ["argent", "Argentique", { sat: -1, con: .25, noir: .15, sh: .1 }], ["noir", "Noir", { sat: -1, con: .5, noir: .25, hl: -.1 }], ["bdoux", "Doux", { sat: -1, con: -.1, noir: -.25, sh: .15 }], ["bmat", "Mat", { sat: -1, noir: -.5, con: .1, grain: .25 }], ["bgrain", "Pellicule", { sat: -1, con: .3, grain: .6 }]]]
];
const FILTRES = [["", "Original", {}], ...PREDEF.flatMap(c => c[1])];
const ASPECTS = [["libre", "Libre"], ["original", "Original"], ["carre", "Carré", 1], ["4:3", "4:3", 4/3], ["3:2", "3:2", 3/2], ["16:9", "16:9", 16/9], ["5:4", "5:4", 5/4]];

const fresh = () => ({ adj: Object.fromEntries(ADJ.map(a => [a[0], 0])), filtre: "", rot: 0, flip: false, angle: 0, crop: { x: 0, y: 0, w: 1, h: 1 }, aspect: "libre", portrait: false });
const clone = o => JSON.parse(JSON.stringify(o));
const perspOn = P => Math.abs(P.pv || 0) > .002 || Math.abs(P.ph || 0) > .002;
const geoChanged = P => perspOn(P) || P.rot || P.flip || Math.abs(P.angle) > .01 || P.crop.x > .001 || P.crop.y > .001 || P.crop.w < .999 || P.crop.h < .999;
const adjChanged = P => P.filtre || Object.values(P.adj).some(v => Math.abs(v) > .001) || !!(P.lights && P.lights.length) || !!(P.courbe && P.courbe.force > .001) || cielOn(P) || sujetOn(P) || masquesOn(P) || decorOn(P);

/* ⌫ gomme (gomme.js) : P.gomme = [clés] ; les morceaux réparés sont gardés ici, posés sur la photo avant tout autre réglage (JPEG seulement) */
const gommeOn = P => !!(P.gomme && P.gomme.length), MORCEAUX = new Map(), morceaux = P => (P.gomme || []).map(k => MORCEAUX.get(k)).filter(Boolean);
let GOM = null; const gom = () => GOM ? Promise.resolve(GOM) : import("./gomme.js?v=" + ((A() && A().EDV) || "")).then(m => GOM = m);
/* détection d'objet et remplissage par IA (gomme-ia.js) ; un GROUPE = les variantes d'un même effacement : { keys, noms, base, zone, trait } */
let GIA = null; const gia = () => GIA ? Promise.resolve(GIA) : import("./gomme-ia.js?v=" + ((A() && A().EDV) || "")).then(m => GIA = m); const GROUPES = new Map();
const gomPref = (k, v) => { try{ if(v === undefined) return localStorage.getItem("ed_gomme_" + k) !== "non"; localStorage.setItem("ed_gomme_" + k, v ? "oui" : "non"); }catch(e){ return true; } };
/* ◍ profondeur de champ (profondeur.js) : P.flou = { k, zone, avant, min, max, src, pt } ; calculée sur la photo avant recadrage et réglages */
const flouOn = P => !!(P.flou && P.flou.k > .001);
let PDC = null; const pdc = () => PDC ? Promise.resolve(PDC) : import("./profondeur.js?v=" + ((A() && A().EDV) || "")).then(m => PDC = m);
const flouTxt = k => k <= .001 ? "aucun" : "f/" + (8 * Math.pow(2, -3 * k)).toFixed(1).replace(".", ",").replace(",0", "");

/* ☺ portrait (visage.js) : P.visage = { peau, yeux, dents } de 0 à 1, sur tous les visages reconnus ; calculé sur la photo, avant le flou et les réglages */
const visageOn = P => !!(P.visage && (P.visage.peau > .001 || P.visage.yeux > .001 || P.visage.dents > .001));
let VSG = null; const vsg = () => VSG ? Promise.resolve(VSG) : import("./visage.js?v=" + ((A() && A().EDV) || "")).then(m => VSG = m);

/* ◐ masques : P.masques = [{ t: sujet | fond | ciel | cercle | degrade | pinceau | couleur, inv, adj, … }] ; un réglage qui n'agit que dans une zone.
   Les positions sont en 0-1 dans la photo d'origine (a = largeur / hauteur) et suivent donc le recadrage, la rotation et la perspective. */
const MASQ = { sujet: ["Premier plan", "◎"], fond: ["Arrière-plan", "▒"], ciel: ["Ciel", "☁︎"], cercle: ["Cercle", "◯"], degrade: ["Dégradé", "▤"], pinceau: ["Pinceau", "✎"], couleur: ["Baguette", "🪄"] }, MAUTO = { sujet: 1, fond: 1, ciel: 1 };
const MADJ = ADJ.map(a => a[0]).filter(k => k !== "vign"), masqueOn = m => MADJ.some(k => Math.abs((m.adj || {})[k] || 0) > .001), masquesOn = P => (P.masques || []).some(masqueOn);
const masquesCarte = (P, blanc) => (P.masques || []).some(m => ((m.t === "sujet" || m.t === "fond") && !m.p) || (m.t === "ciel" && blanc));

/* 👤 personnes détourées (fond.js) : zones « premier plan » et « arrière-plan » (masque avec p: 1), et 🏞 fond remplacé : P.decor = { id }.
   Le nouveau fond est posé avant les réglages : ils agissent sur lui comme sur un vrai, et chaque zone se règle à part. P.gens = clé du détourage. */
let FND = null; const fnd = () => FND ? Promise.resolve(FND) : import("./fond.js?v=" + ((A() && A().EDV) || "")).then(m => FND = m);
const decorOn = P => !!(P.decor && P.decor.id), gensUtile = P => decorOn(P) || (P.masques || []).some(m => m.p), GENSM = new Map(), DIMG = new Map(); let DIMGN = 0;
async function gensDe(src, cle, st){
  const C = await (await fnd()).contours(src, st, IOS ? 1100 : 1400); if(C.place < .004) return null; const met = f => { const c = document.createElement("canvas"); c.width = C.w; c.height = C.h; const g = c.getContext("2d"), d = g.createImageData(C.w, C.h); f(d.data); g.putImageData(d, 0, 0); return c; };
  GENSM.set(cle, { a: met(d => { for(let i = 0; i < C.A.length; i++){ d[i*4] = C.A[i] * 255; d[i*4+1] = C.poids[i]; d[i*4+3] = 255; } }), c: met(d => d.set(C.lisere)) }); while(GENSM.size > 6) GENSM.delete(GENSM.keys().next().value); return { cle }; }
let GVUE = null;
function gensVue(P){ const M = P.gens && GENSM.get(P.gens); if(!M) return null; const Q = { rot: P.rot || 0, flip: !!P.flip, angle: P.angle || 0, pv: P.pv || 0, ph: P.ph || 0, crop: P.crop || { x: 0, y: 0, w: 1, h: 1 } }, k = P.gens + JSON.stringify(Q); if(GVUE && GVUE.k === k) return GVUE;
  const lit = c => { const o = cropCanvas(drawGeo(c, Q, 1), Q); return o.getContext("2d").getImageData(0, 0, o.width, o.height); }, a = lit(M.a), n = a.width * a.height, d = new Uint8Array(n), p = new Uint8Array(n); for(let i = 0; i < n; i++){ d[i] = a.data[i*4]; p[i] = a.data[i*4+1]; }
  return GVUE = { k, w: a.width, h: a.height, d, p, c: lit(M.c).data }; }
const DCACHE = new Map();
function decorVue(img, P, G){ const id = P.decor.id, W = img.width, H = img.height, a = img.data;
  if(id === "flou"){ const q = Math.min(1, 480 / Math.max(W, H)), w = Math.max(1, Math.round(W * q)), h = Math.max(1, Math.round(H * q)), d = new Uint8ClampedArray(w * h * 4), A2 = new Uint8Array(w * h), L = lisCarte(G, w, h); for(let y = 0, j = 0; y < h; y++) for(let x = 0; x < w; x++, j++){ A2[j] = L(x, y) * 255; let r = 0, g = 0, b = 0; for(let u = 0; u < 9; u++){ const i = (Math.min(H - 1, (y + (((u / 3) | 0) + .5) / 3) * H / h | 0) * W + Math.min(W - 1, (x + (u % 3 + .5) / 3) * W / w | 0)) * 4; r += a[i]; g += a[i+1]; b += a[i+2]; } d[j*4] = r / 9; d[j*4+1] = g / 9; d[j*4+2] = b / 9; }
    return FND.flouFond(d, A2, w, h).getContext("2d").getImageData(0, 0, w, h); }
  const q = Math.min(1, (IOS ? 1800 : 2800) / Math.max(W, H)), w = Math.max(1, Math.round(W * q)), h = Math.max(1, Math.round(H * q)), k = id + "|" + w + "|" + h; let D = DCACHE.get(k); if(!D){ D = FND.decor(DIMG.get(id) || id, w, h).getContext("2d").getImageData(0, 0, w, h); DCACHE.set(k, D); while(DCACHE.size > 14) DCACHE.delete(DCACHE.keys().next().value); } return D; }
function decorAdjust(img, P){
  const G = FND && gensVue(P); if(!G) return img; const W = img.width, H = img.height, a = img.data, gris = P.decor.id === "gris", D = gris ? null : decorVue(img, P, G), dd = D && D.data, meme = D && D.width === W && D.height === H, gx = G.w / W, gy = G.h / H, dx = D ? D.width / W : 0, dy = D ? D.height / H : 0, N = [0, 0, 0];
  for(let y = 0, i = 0; y < H; y++){ const v = clamp((y + .5) * gy - .5, 0, G.h - 1.01), b = v | 0, t = v - b, dv = D && !meme ? clamp((y + .5) * dy - .5, 0, D.height - 1.01) : 0, db = dv | 0, dt = dv - db;
    for(let x = 0; x < W; x++, i += 4){ const u = clamp((x + .5) * gx - .5, 0, G.w - 1.01), e = u | 0, s = u - e, j = b * G.w + e, E = G.w > 1 ? 1 : 0, F = G.h > 1 ? G.w : 0, m0 = (1 - s) * (1 - t), m1 = s * (1 - t), m2 = (1 - s) * t, m3 = s * t, al = (G.d[j] * m0 + G.d[j+E] * m1 + G.d[j+F] * m2 + G.d[j+F+E] * m3) / 255, po = (G.p[j] * m0 + G.p[j+E] * m1 + G.p[j+F] * m2 + G.p[j+F+E] * m3) / 255;
      if(al > .997 && po < .004) continue;
      if(gris) N[0] = N[1] = N[2] = (.2126 * a[i] + .7152 * a[i+1] + .0722 * a[i+2]) * .85; else if(meme){ N[0] = dd[i]; N[1] = dd[i+1]; N[2] = dd[i+2]; }
      else { const du = clamp((x + .5) * dx - .5, 0, D.width - 1.01), de = du | 0, q = du - de, o = (db * D.width + de) * 4, X = D.width > 1 ? 4 : 0, Y = D.height > 1 ? D.width * 4 : 0; for(let z = 0; z < 3; z++) N[z] = (dd[o+z] * (1 - q) + dd[o+X+z] * q) * (1 - dt) + (dd[o+Y+z] * (1 - q) + dd[o+Y+X+z] * q) * dt; }
      for(let z = 0; z < 3; z++){ let f = a[i+z]; if(po > .004 && al > .004 && !gris) f += (G.c[j*4+z] - f) * po; a[i+z] = N[z] + (f - N[z]) * al; } } }
  return img; }

/* ☁ ciel : P.ciel = { ref: [clarté, bleu, rouge] ou null, nom, force, clair, bleu }.
   Le ciel bleu est reconnu par sa couleur et parce qu'il touche le haut de l'image (de proche en proche, y compris à travers les feuillages) ;
   sa couleur médiane est amenée sur celle de référence, le dégradé et les nuages sont gardés. Calcul fait sur l'image déjà réglée : le même réglage collé
   sur plusieurs photos donne le même bleu. */
const cielOn = P => { const C = P.ciel; return !!(C && ((C.ref && C.force > .001) || Math.abs(C.clair) > .001 || Math.abs(C.bleu) > .001)); };
const CIELK = "ed_ciel", cielMem = () => { try{ return JSON.parse(localStorage.getItem(CIELK) || "null"); }catch(e){ return null; } };
/* 0-1 : ce point a-t-il une couleur de ciel bleu ? */
function bleuite(r, g, b){
  if(b <= r || b < 38) return 0; const mx = b > g ? b : g, mn = r < g ? r : g, d = mx - mn; if(d < 8 || mx !== b && b < g * .97) return 0;
  const h = mx === b ? 240 + 60 * (r - g) / d : 120 + 60 * (b - r) / d;   /* teinte en degrés */
  return smooth(180, 194, h) * (1 - smooth(238, 252, h)) * smooth(.13, .27, d / mx);
}
function cielZone(img){
  const W = img.width, H = img.height, a = img.data, q = Math.min(1, 320 / Math.max(W, H)), w = Math.max(1, Math.round(W * q)), h = Math.max(1, Math.round(H * q)), n = w * h;
  const p = new Float32Array(n), Y = new Float32Array(n), U = new Float32Array(n), V = new Float32Array(n);
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ let r = 0, g = 0, b = 0;
    for(let k = 0; k < 9; k++){ const i = (Math.min(H - 1, ((y + (k / 3 | 0) / 3 + .16) / h * H) | 0) * W + Math.min(W - 1, ((x + k % 3 / 3 + .16) / w * W) | 0)) * 4; r += a[i]; g += a[i+1]; b += a[i+2]; }
    r /= 9; g /= 9; b /= 9; const j = y * w + x, l = .2126 * r + .7152 * g + .0722 * b; p[j] = bleuite(r, g, b); Y[j] = l; U[j] = b - l; V[j] = r - l; }
  /* de proche en proche depuis le haut, en sautant les petites interruptions (branches, fils) */
  const Z = new Uint8Array(n), s = Math.max(2, Math.round(Math.max(w, h) * .012)), haut = Math.max(1, Math.round(h * .04)), B = [];
  for(let y = 0; y < haut; y++) for(let x = 0; x < w; x++){ const j0 = y * w + x; if(!(p[j0] > .5) || Z[j0]) continue;
    const F = [j0], l = [j0]; Z[j0] = 1;
    while(F.length){ const j = F.pop(), x0 = j % w, y0 = (j / w) | 0; for(let v = Math.max(0, y0 - s); v <= Math.min(h - 1, y0 + s); v++) for(let u = Math.max(0, x0 - s); u <= Math.min(w - 1, x0 + s); u++){ const m = v * w + u; if(!Z[m] && p[m] > .5){ Z[m] = 1; F.push(m); l.push(m); } } }
    B.push(l); }
  if(!B.length) return null;
  const mediane = l => { const f = l.filter(j => p[j] > .8), I = f.length ? f : l; return [Y, U, V].map(T => { const v = Float32Array.from(I, j => T[j]).sort(); return v[v.length >> 1]; }); };
  /* le plus grand morceau est le ciel ; les petits ne sont gardés que s'ils ont la même teinte (un volet bleu en haut de l'image n'est pas du ciel) */
  B.sort((a, b) => b.length - a.length); if(B[0].length < n * .003) return null;
  const c = mediane(B[0]), tc = Math.atan2(c[2], c[1]); let nb = B[0].length;
  B.slice(1).forEach(l => { const q = mediane(l); if(Math.abs(Math.atan2(q[2], q[1]) - tc) < .16 && Math.abs(Math.log(q[0] / c[0])) < .4 && l.length > 2) nb += l.length; else l.forEach(j => { Z[j] = 0; }); });
  /* zone élargie de quelques points puis adoucie : la limite fine est donnée par la couleur de chaque point */
  let m = new Float32Array(n); const e = s + 1;
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++) if(Z[y * w + x]) for(let v = Math.max(0, y - e); v <= Math.min(h - 1, y + e); v++) for(let u = Math.max(0, x - e); u <= Math.min(w - 1, x + e); u++) m[v * w + u] = 1;
  return { w, h, m, c, part: nb / n };
}
function cielAdjust(img, C){
  const z = cielZone(img); if(!z) return img;
  const [mY, mU, mV] = z.c, f = C.ref ? clamp(C.force, 0, 1) : 0, R = C.ref || z.c, sb = 1 + (C.bleu || 0) * .8;
  const tY = clamp((mY + (R[0] - mY) * f) * Math.pow(2, (C.clair || 0) * .8), 8, 235), tU = (mU + (R[1] - mU) * f) * sb, tV = (mV + (R[2] - mV) * f) * sb;
  /* couleur : rotation + agrandissement qui amènent la médiane sur la cible (les zones pâles restent pâles) */
  const d = mU * mU + mV * mV || 1; let ka = (tU * mU + tV * mV) / d, kb = (tV * mU - tU * mV) / d; const kk = Math.hypot(ka, kb); if(kk > 3){ ka *= 3 / kk; kb *= 3 / kk; }
  const gy = clamp(tY / mY, .55, 1.5), W = img.width, H = img.height, a = img.data;
  for(let y = 0, i = 0; y < H; y++){ const L = Math.min(z.h - 1, ((y + .5) / H * z.h) | 0) * z.w;
    for(let x = 0; x < W; x++, i += 4){ if(!z.m[L + Math.min(z.w - 1, ((x + .5) / W * z.w) | 0)]) continue;
      const r = a[i], g = a[i+1], b = a[i+2], k = bleuite(r, g, b); if(!k) continue;
      const l = .2126 * r + .7152 * g + .0722 * b, u = b - l, v = r - l, l2 = tY + (l - mY) * gy, u2 = ka * u - kb * v, v2 = kb * u + ka * v;
      const r2 = l2 + v2, b2 = l2 + u2, g2 = l2 - (.2126 * v2 + .0722 * u2) / .7152;
      a[i] = r + (r2 - r) * k; a[i+1] = g + (g2 - g) * k; a[i+2] = b + (b2 - b) * k; } }
  return img;
}
/* Carte des distances d'une photo (profondeur.js), gardée en petit : sert au ciel blanc et à la mise en valeur du sujet. P.carte = sa clé. */
const CARTEM = new Map();
async function carteDe(src, cle, st){
  const m = await pdc(), C = await m.carte(src, st); st && st("Recherche des visages…"); await new Promise(r => setTimeout(r, 30));
  let fs = []; try{ fs = await findFaces(src); }catch(e){}
  const g = fs.length ? Math.max(...fs.map(f => f.w * f.h)) : 0;   /* les tout petits visages du fond ne comptent pas */
  const vis = fs.filter(f => f.w * f.h > g * .2).map(f => ({ x0: f.x0 + f.w * .25, x1: f.x1 - f.w * .25, y0: f.y0 + f.h * .3, y1: f.y1 - f.h * .2 }));
  const c = document.createElement("canvas"); c.width = C.w; c.height = C.h; const x = c.getContext("2d"), d = x.createImageData(C.w, C.h);
  for(let i = 0; i < C.d.length; i++){ d.data[i*4] = d.data[i*4+1] = d.data[i*4+2] = C.d[i] * 255; d.data[i*4+3] = 255; } x.putImageData(d, 0, 0);
  CARTEM.set(cle, { c, min: Math.min(...m.distance(C, vis.length ? vis : [{ x0: .4, x1: .6, y0: .45, y1: .75 }])) });
  while(CARTEM.size > 8) CARTEM.delete(CARTEM.keys().next().value);
  return { C, vis, cle };
}
let VUE = null;   /* la carte, tournée et recadrée comme la photo */
function carteVue(P){
  const M = P.carte && CARTEM.get(P.carte); if(!M) return null; const Q = { rot: P.rot || 0, flip: !!P.flip, angle: P.angle || 0, pv: P.pv || 0, ph: P.ph || 0, crop: P.crop || { x: 0, y: 0, w: 1, h: 1 } }, k = P.carte + JSON.stringify(Q);
  if(VUE && VUE.k === k) return VUE;
  const c = cropCanvas(drawGeo(M.c, Q, 1), Q), a = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, d = new Uint8Array(c.width * c.height); for(let i = 0; i < d.length; i++) d[i] = a[i*4];
  return VUE = { k, w: c.width, h: c.height, d, min: M.min };
}
/* lecture adoucie entre les points de la carte (0-1) */
const lisCarte = (V, W, H) => { const kx = V.w / W, ky = V.h / H; return (x, y) => { const u = clamp((x + .5) * kx - .5, 0, V.w - 1.01), v = clamp((y + .5) * ky - .5, 0, V.h - 1.01), a = u | 0, b = v | 0, p = u - a, q = v - b, i = b * V.w + a, D = V.d, e = V.w > 1 ? 1 : 0, f = V.h > 1 ? V.w : 0;
  return ((D[i] * (1 - p) + D[i+e] * p) * (1 - q) + (D[i+f] * (1 - p) + D[i+f+e] * p) * q) / 255; }; };
/* ciel blanc, gris ou très pâle : clair et peu coloré, comme une façade au soleil. Ce qui les sépare est la distance : le ciel est au plus loin de la carte, une façade jamais.
   1) départ sur le ciel certain (distance nulle), relié au haut de l'image ; 2) sa couleur, lue sur place ; 3) les bords et les trouées des feuillages ne sont ajoutés que s'ils ont cette couleur. */
const paleur = (r, g, b) => { const mx = Math.max(r, g, b), l = .2126 * r + .7152 * g + .0722 * b; return l < 135 ? 0 : smooth(135, 200, l) * (1 - smooth(.2, .38, (mx - Math.min(r, g, b)) / mx)); };
const LOIN = .0035;
let PALE = [];   /* zones déjà calculées : même image, mêmes réglages → rien à refaire quand on bouge les curseurs du ciel */
function cielPale(img, V){
  if(!V) return null; const a = img.data; let q = 7; for(let i = 0; i < a.length; i += 388) q = (Math.imul(q, 31) + a[i] + (a[i+1] << 8) + (a[i+2] << 16)) | 0;
  const k = [img.width, img.height, V.k, V.min, q].join("|"), d = PALE.find(x => x.k === k); if(d) return d.z;
  const z = cielPaleCalc(img, V); PALE = [{ k, z }, ...PALE].slice(0, 3); return z;
}
function cielPaleCalc(img, V){
  if(!V) return null; const W = img.width, H = img.height, a = img.data, q = Math.min(1, 400 / Math.max(W, H)), w = Math.max(2, Math.round(W * q)), h = Math.max(2, Math.round(H * q)), n = w * h, L = lisCarte(V, w, h);
  const P = new Uint8Array(n), D = new Float32Array(n), Z = new Uint8Array(n), F = [], s = Math.max(2, Math.round(Math.max(w, h) * .014)), R = [], G = [], B = [], T = [0, 1, 2, 3].map(() => new Float32Array(n)); let nb = 0, bas = 0, np = 0;
  const px = (x, y) => (Math.min(H - 1, ((y + .5) / h * H) | 0) * W + Math.min(W - 1, ((x + .5) / w * W) | 0)) * 4;
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ const i = px(x, y), j = y * w + x; D[j] = L(x, y); if(paleur(a[i], a[i+1], a[i+2]) > .5) P[j] = 1; }
  const gagne = () => { while(F.length){ const j = F.pop(), x0 = j % w, y0 = (j / w) | 0; for(let y = Math.max(0, y0 - s); y <= Math.min(h - 1, y0 + s); y++) for(let x = Math.max(0, x0 - s); x <= Math.min(w - 1, x0 + s); x++){ const m = y * w + x; if(!Z[m] && P[m] && D[m] < LOIN){ Z[m] = 1; F.push(m); } } } };
  for(let y = 0; y < Math.max(1, h * .05); y++) for(let x = 0; x < w; x++){ const j = y * w + x; if(P[j] && D[j] < LOIN && !Z[j]){ Z[j] = 1; F.push(j); } }
  gagne();
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ const j = y * w + x; if(!Z[j]) continue; nb++; const i = px(x, y); T[3][j] = 1; for(let c = 0; c < 3; c++) T[c][j] = a[i+c]; R.push(a[i]); G.push(a[i+1]); B.push(a[i+2]); }
  if(nb < n * .008) return null;
  /* couleur du ciel sur place : moyenne large des points certains, étendue à toute l'image */
  const med = v => v.sort((x, y) => x - y)[v.length >> 1], c = [med(R), med(G), med(B)], r = Math.max(3, Math.round(Math.max(w, h) * .05));
  T.forEach(t => { for(let k = 0; k < 2; k++) moyenne(t, w, h, r); }); const loc = new Float32Array(n * 3); for(let j = 0; j < n; j++){ const u = T[3][j], e = u / (u + .02); for(let k = 0; k < 3; k++) loc[j*3+k] = c[k] + (u > 1e-5 ? T[k][j] / u - c[k] : 0) * e; }
  const pareil = (r, g, b, j) => proche(r, g, b, loc[j*3], loc[j*3+1], loc[j*3+2]);
  /* bords et trouées */
  for(let j = 0; j < n; j++) if(P[j] && !Z[j]){ const i = px(j % w, (j / w) | 0); if(pareil(a[i], a[i+1], a[i+2], j) < .5) P[j] = 0; }
  /* Près d'un bord franc (toit, bras, tête, feuille), la carte déborde un peu sur le ciel : le ciel avance donc, point par point et sur une courte distance, jusqu'au vrai contour de couleur, sinon il resterait un liseré blanc.
     Une façade brûlée par le soleil a exactement la couleur du ciel, mais elle est derrière un contour et sa distance est unie : elle n'est pas prise. */
  const lim = new Float32Array(n), X = new Float32Array(n), haut = (A, O, dx, r) => { for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ let v = 0; const q = dx ? x : y, t = dx ? w : h; for(let u = Math.max(0, q - r); u <= Math.min(t - 1, q + r); u++){ const z = A[dx ? y * w + u : u * w + x]; if(z > v) v = z; } O[y * w + x] = v; } };
  haut(D, X, true, 3); haut(X, lim, false, 3);
  const qf = Math.min(1, 1100 / Math.max(W, H)), wf = Math.max(2, Math.round(W * qf)), hf = Math.max(2, Math.round(H * qf)), m = new Float32Array(wf * hf), pas = new Uint8Array(wf * hf), rang = new Uint32Array(h), Lf = lisCarte(V, wf, hf), M = Math.max(2, Math.round(Math.max(wf, hf) * .02)), Q = [], pers = V.min * .8, trou = clamp(V.min * .62, .1, .32);
  /* exactement la couleur du ciel voisin ? */
  const egal = (i, j) => { const l = (a[i] + a[i+1] + a[i+2]) / 3, L0 = (loc[j*3] + loc[j*3+1] + loc[j*3+2]) / 3; return Math.abs(l - L0) < 7 && Math.abs(a[i] - a[i+2] - loc[j*3] + loc[j*3+2]) + Math.abs(a[i+1] - l - loc[j*3+1] + L0) * 2 < 5; };
  const gros = (x, y) => Math.min(h - 1, ((y + .5) / hf * h) | 0) * w + Math.min(w - 1, ((x + .5) / wf * w) | 0), pf = (x, y) => (Math.min(H - 1, ((y + .5) / hf * H) | 0) * W + Math.min(W - 1, ((x + .5) / wf * W) | 0)) * 4;
  const zone = new Float32Array(n); haut(Float32Array.from(Z), X, true, 3); haut(X, zone, false, 3); const large = new Float32Array(n); haut(zone, X, true, 6); haut(X, large, false, 6);
  for(let y = 0, o = 0; y < hf; y++) for(let x = 0; x < wf; x++, o++) { const j = gros(x, y); if(!large[j]) continue; const d = Lf(x, y); if(d < LOIN ? zone[j] : d > .07 && d < trou && egal(pf(x, y), j)){ m[o] = 1; pas[o] = d < LOIN ? 1 : M; } }   /* le second cas : trouées dans les feuillages */
  for(let y = 0, o = 0; y < hf; y++) for(let x = 0; x < wf; x++, o++) if(m[o] && ((x && !m[o-1]) || (x < wf - 1 && !m[o+1]) || (y && !m[o-wf]) || (y < hf - 1 && !m[o+wf]))) Q.push(o);
  for(let k = 0; k < Q.length; k++){ const o = Q[k], x0 = o % wf, y0 = (o / wf) | 0; if(pas[o] > M) continue; for(let v = 0; v < 4; v++){ const x = x0 + (v === 0) - (v === 1), y = y0 + (v === 2) - (v === 3); if(x < 0 || y < 0 || x >= wf || y >= hf) continue; const u = y * wf + x; if(m[u]) continue; const j = gros(x, y), lm = lim[j], d = Lf(x, y), i = pf(x, y); if(!(paleur(a[i], a[i+1], a[i+2]) > .2)) continue;
    if(!(d < pers && pas[o] * 2 <= M && egal(i, j)) && (d > lm * .85 || proche(a[i], a[i+1], a[i+2], loc[j*3], loc[j*3+1], loc[j*3+2], lm > .16 ? 2.6 : 1) < .3)) continue; m[u] = 1; pas[u] = pas[o] + 1; Q.push(u); } }
  nb = 0; for(let y = 0; y < h; y++) for(let x = 0; x < w; x++) if(Z[y * w + x]){ rang[y]++; nb++; }
  /* un point de plus, puis bord adouci */
  { const B = m.slice(); for(let y = 0, o = 0; y < hf; y++) for(let x = 0; x < wf; x++, o++) if(!B[o] && ((x && B[o-1]) || (x < wf - 1 && B[o+1]) || (y && B[o-wf]) || (y < hf - 1 && B[o+wf]))) m[o] = 1; }
  let t = 0; for(let y = 0; y < h; y++){ t += rang[y]; if(t >= nb * .97){ bas = y + 1; break; } }
  /* feuillages : jusqu'où descend le ciel vu entre les feuilles, puis où il est déjà bleu (les petits éclats restés blancs au milieu y seront repris) */
  const { f, pres } = feuillage(img, V, w, h, L), mur = murs(img, D, w, h, c, pres), z = { w: wf, h: hf, m, bas: Math.max(.05, bas / h), c, loc, lim, gw: w, gh: h, f, mur, pers, plein: null }; z.basF = z.bas;
  for(let y = Math.ceil(z.bas * h), vide = 0; y < Math.min(h * .62, (z.bas + .28) * h) && vide < 4; y++){ let k = 0; for(let x = 0; x < w; x++){ const j = y * w + x, i = px(x, y); if(f[j] > .28 && mur[j] < .2 && D[j] < pers * .8 && pareil(a[i], a[i+1], a[i+2], j) > .7) k++; } if(k > w * .012){ z.basF = (y + 1) / h; vide = 0; } else vide++; }
  const S = new Float32Array(n), La = lisCarte(V, W, H); for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ const i = px(x, y), X = (i / 4) % W, Y = (i / 4 / W) | 0; S[y * w + x] = Math.max(partCiel(z, La, a, i, X, Y, W, H), trouee(z, La, a, i, X, Y, W, H)); }
  moyenne(S, w, h, 4); z.plein = S; return z;
}
/* 🍃 où y a-t-il du feuillage ? part (0-1) de points jaunes, verts ou sombres autour de chaque endroit, personnes exclues : le blanc qu'on y voit est du ciel */
function feuillage(img, V, w, h, L){
  const W = img.width, H = img.height, a = img.data, n = w * h, F = new Float32Array(n), N = new Float32Array(n), r = Math.max(3, Math.round(Math.max(w, h) * .022)), pers = V.min * .8;
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ if(L(x, y) > pers) continue; const j = y * w + x; let f = 0;
    for(let k = 0; k < 4; k++){ const i = (Math.min(H - 1, ((y + (k >> 1) / 2 + .25) / h * H) | 0) * W + Math.min(W - 1, ((x + (k & 1) / 2 + .25) / w * W) | 0)) * 4, R = a[i], G = a[i+1], B = a[i+2], mx = Math.max(R, G), t = mx - B;
      if(B <= Math.min(R, G) && t > mx * .24 && G > R * .74) f++; }   /* du jaune doré au vert ; ni peau, ni brique */
    F[j] = f / 4; N[j] = 1; }
  const F2 = F.slice(), N2 = N.slice(), g = r * 2.4 | 0;   /* deux portées : la seconde remplit le cœur des grandes trouées */
  for(let k = 0; k < 2; k++){ moyenne(F, w, h, r); moyenne(N, w, h, r); moyenne(F2, w, h, g); moyenne(N2, w, h, g); }
  const f = new Float32Array(n); for(let j = 0; j < n; j++){ F[j] = N[j] > .05 ? F[j] / N[j] : 0; f[j] = Math.max(F[j], N2[j] > .05 ? F2[j] / N2[j] : 0); } return { f, pres: F };
}
/* murs et toits : un plan net, à distance presque constante, alors qu'un feuillage est irrégulier. Une trouée large et floue est plate aussi, mais elle a la couleur du ciel. Rend 0 (rien) à 1 (mur). */
function murs(img, D, w, h, ciel, F){
  const W = img.width, H = img.height, a = img.data, n = w * h, N = () => new Float32Array(n), X = N(), G = N(), g = N(), ext = (A, O, dx, r, s) => { for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ let v = -9; const q = dx ? x : y, t = dx ? w : h; for(let u = Math.max(0, q - r); u <= Math.min(t - 1, q + r); u++){ const z = s * A[dx ? y * w + u : u * w + x]; if(z > v) v = z; } O[y * w + x] = s * v; } };
  ext(D, X, true, 4, 1); ext(X, G, false, 4, 1); ext(D, X, true, 4, -1); ext(X, g, false, 4, -1);
  const k = N(), T = N(), Q = N(), c0 = ciel[0] - ciel[2]; for(let j = 0; j < n; j++) k[j] = D[j] > .02 && G[j] - g[j] < D[j] * .2 ? 1 : 0; const plat = k.slice();
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ const i = (Math.min(H - 1, ((y + .5) / h * H) | 0) * W + Math.min(W - 1, ((x + .5) / w * W) | 0)) * 4, l = (a[i] + a[i+1] + a[i+2]) / 3; if(l > 150){ const j = y * w + x; Q[j] = 1; T[j] = Math.min(60, Math.abs(a[i] - a[i+2] - c0)) + Math.max(0, (ciel[0] + ciel[1] + ciel[2]) / 3 - l) * .5; } }
  moyenne(k, w, h, 4); moyenne(T, w, h, 4); moyenne(Q, w, h, 4);
  const f = N(), o = N(); for(let j = 0; j < n; j++) if(plat[j] && k[j] > .5 && F[j] < .5 && (D[j] > .15 || Q[j] < .05 || T[j] / Q[j] > 14)) f[j] = D[j];
  ext(f, X, true, 10, 1); ext(X, o, false, 10, 1); for(let j = 0; j < n; j++) o[j] = o[j] ? 1 - smooth(.25, .5, Math.abs(D[j] - o[j]) / o[j]) : 0, o[j] *= 1 - smooth(.42, .55, F[j]);
  moyenne(o, w, h, 2); return o;
}
/* lecture adoucie dans une petite grille */
const lisGrille = (A, z, x, y, W, H) => { const u = clamp((x + .5) / W * z.gw - .5, 0, z.gw - 1.001), v = clamp((y + .5) / H * z.gh - .5, 0, z.gh - 1.001), a = u | 0, b = v | 0, p = u - a, q = v - b, i = b * z.gw + a, w = z.gw; return (A[i] * (1 - p) + A[i+1] * p) * (1 - q) + (A[i+w] * (1 - p) + A[i+w+1] * p) * q; };
/* part de ciel (0-1) dans un feuillage. Une feuille, jaune ou verte, renvoie très peu de bleu ; le ciel blanc beaucoup : le canal bleu dit donc combien de ciel se mélange à la feuille, même dans un fond flou.
   Entouré de feuilles, pas plus bas que le ciel, jamais sur un mur ni sur une personne. */
function trouee(z, L, a, i, x, y, W, H){
  const B = a[i+2]; if(B < 105) return 0; const v = (y + .5) / H, b = 1 - smooth(z.basF, z.basF + .07, v); if(!b) return 0;
  const m = clamp((B - 105) / Math.max(60, z.c[2] - 14 - 105), 0, 1), c = m * Math.sqrt(m) * smooth(125, 185, .2126 * a[i] + .7152 * a[i+1] + .0722 * B); if(c < .01) return 0;
  const f = smooth(.08, .28, lisGrille(z.f, z, x, y, W, H)), t = f && c * b * f * (1 - lisGrille(z.mur, z, x, y, W, H)) * (1 - smooth(z.pers * .85, z.pers, L(x, y))); if(!z.plein || t > .95) return t;
  const e = smooth(.35, .6, lisGrille(z.plein, z, x, y, W, H)); return e ? Math.max(t, e * b * proche(a[i], a[i+1], B, z.c[0], z.c[1], z.c[2])) : t;
}
/* moyenne glissante sur place */
function moyenne(a, w, h, r){
  const L = new Float32Array(Math.max(w, h)), f = (o, p, n) => { let s = 0, k = 0; for(let i = 0; i < Math.min(r, n); i++){ s += a[o + i * p]; k++; } for(let i = 0; i < n; i++){ if(i + r < n){ s += a[o + (i + r) * p]; k++; } if(i - r - 1 >= 0){ s -= a[o + (i - r - 1) * p]; k--; } L[i] = s / k; } for(let i = 0; i < n; i++) a[o + i * p] = L[i]; };
  for(let y = 0; y < h; y++) f(y * w, 1, w); for(let x = 0; x < w; x++) f(x, w, h);
}
/* même couleur que le ciel voisin ? la teinte compte plus que la clarté */
const proche = (r, g, b, R, G, B, e = 1) => { const l = (r + g + b) / 3, M = (R + G + B) / 3, t = Math.abs((r - b) - (R - B)) + Math.abs((g - l) - (G - M)) * 2; return (1 - smooth(7, 20 * e, t)) * (1 - smooth(14, 40 * e, M - l)); };   /* e : tolérance, plus large sur les bords flous d'un sujet proche (mélange de ciel et de feuille) */
/* part de ciel (0-1) d'un point : la zone d'abord, puis la clarté et la couleur du point */
function partCiel(z, L, a, i, x, y, W, H){
  const u = clamp((x + .5) / W * z.w - .5, 0, z.w - 1.001), v = clamp((y + .5) / H * z.h - .5, 0, z.h - 1.001), x0 = u | 0, y0 = v | 0, p = u - x0, q = v - y0, o = y0 * z.w + x0, w = z.w, m = (z.m[o] * (1 - p) + z.m[o+1] * p) * (1 - q) + (z.m[o+w] * (1 - p) + z.m[o+w+1] * p) * q;
  if(m < .02) return 0; const k = paleur(a[i], a[i+1], a[i+2]) * m; if(!k) return 0; if(L(x, y) < LOIN) return k;
  const j = Math.min(z.gh - 1, ((y + .5) / H * z.gh) | 0) * z.gw + Math.min(z.gw - 1, ((x + .5) / W * z.gw) | 0); return k * proche(a[i], a[i+1], a[i+2], z.loc[j*3], z.loc[j*3+1], z.loc[j*3+2], 2.6);
}
const rvb = ([l, u, v]) => [l + v, l - (.2126 * v + .0722 * u) / .7152, l + u];
function cielBlancAdjust(img, C, V){
  const z = cielPale(img, V); if(!z) return img;
  const f = C.ref ? clamp(C.force, 0, 1) : 0, sb = 1 + (C.bleu || 0) * .8, base = C.ref || (C.bleu > 0 ? [205, 38, -30] : null), g0 = Math.pow(2, (C.clair || 0) * .8);
  const cib = base ? rvb([base[0], base[1] * sb, base[2] * sb]) : z.c, dose = C.ref ? f : C.bleu > 0 ? C.bleu : 0;
  /* multiplication : les bords de feuilles et de cheveux gardent leur dessin ; l'horizon reste plus clair */
  const K = z.c.map((v, i) => clamp(cib[i], 4, 255) / Math.max(60, v)), W = img.width, H = img.height, a = img.data, L = lisCarte(V, W, H);
  for(let y = 0, i = 0; y < H; y++){ const d = dose * (1 - .6 * smooth(.1, 1, y / H / (C.feuilles === 0 ? z.bas : z.basF)));
    for(let x = 0; x < W; x++, i += 4){ const k = partCiel(z, L, a, i, x, y, W, H), t = k < 1 && C.feuilles !== 0 ? trouee(z, L, a, i, x, y, W, H) : 0; if(!k && !t) continue;
      for(let c = 0; c < 3; c++){ const q = (1 + (K[c] - 1) * d) * g0 - 1; a[i+c] = t > k ? a[i+c] + q * t * Math.min(a[i+c] * 1.15, z.c[c]) : a[i+c] * (1 + q * k); } } }   /* trouée : le blanc du ciel est retiré, le bleu mis à sa place, la feuille reste */
  return img;
}
/* ◎ sujet en valeur : P.sujet = { k } ; les personnes un peu éclaircies, le reste assombri et légèrement désaturé */
const sujetOn = P => !!(P.sujet && P.sujet.k > .001);
function sujetAdjust(img, k, V){
  if(!V) return img; const W = img.width, H = img.height, a = img.data, L = lisCarte(V, W, H), m0 = V.min - Math.min(.2, V.min * .45), m1 = V.min - Math.min(.06, V.min * .15);
  for(let y = 0, i = 0; y < H; y++) for(let x = 0; x < W; x++, i += 4){
    const s = smooth(m0, m1, L(x, y)), r = a[i], g = a[i+1], b = a[i+2], l = .2126 * r + .7152 * g + .0722 * b, v = l / 255;
    const e = (1 - s) * (1 - .5 * k * (1 - .75 * smooth(.72, .95, v))) + s * (1 + .5 * k * (1 - v) * (1 - v)), q = 1 - .3 * k * (1 - s);
    a[i] = (l + (r - l) * q) * e; a[i+1] = (l + (g - l) * q) * e; a[i+2] = (l + (b - l) * q) * e; }
  return img;
}
/* ciel bleu d'abord ; sinon ciel blanc (il faut la carte des distances) */
function finition(img, P, mc){
  const V = sujetOn(P) || cielOn(P) ? carteVue(P) : null;
  if(sujetOn(P)) sujetAdjust(img, P.sujet.k, V);   /* avant le ciel, pour ne pas en changer le bleu */
  if(cielOn(P)){ if(cielZone(img)) cielAdjust(img, P.ciel); else cielBlancAdjust(img, P.ciel, V); }
  if(masquesOn(P)) masquesAdjust(img, P, mc);
  return img;
}
const CIELS = [["Naturel", [172, 54, -42]], ["Éclatant", [146, 80, -72]], ["Profond", [98, 72, -58]], ["Heure bleue", [112, 62, -18]], ["Doré", [196, -52, 40]], ["Orageux", [122, 16, -10]]];
const cielDe = c => { const z = cielZone(c.getContext("2d").getImageData(0, 0, c.width, c.height)); return z && z.c.map(v => +v.toFixed(1)); };

/* ---------- calcul ---------- */
function effAdj(P){ const e = { ...P.adj }, f = (FILTRES.find(x => x[0] === P.filtre) || FILTRES[0])[2]; const kf = P.filtreF == null ? 1 : P.filtreF; for(const k in f) e[k] = (e[k] || 0) + f[k] * kf; return e; }
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function toneLUT(e){
  const L = new Float32Array(256);
  for(let i = 0; i < 256; i++){
    let v = i / 255;
    if(e.expo) v = Math.pow(Math.pow(v, 2.2) * Math.pow(2, e.expo * 1.6), 1 / 2.2);
    if(e.bril) v += e.bril * .45 * v * (1 - v) * (1 - v) - e.bril * .12 * smooth(.75, 1, v) * (v - .75);
    if(e.hl){ const w = smooth(.45, 1, v); v += e.hl > 0 ? e.hl * .3 * w * (1 - v) : e.hl * .4 * w * (v - .45); }
    if(e.sh){ const w = 1 - smooth(0, .55, v); v += e.sh > 0 ? e.sh * .45 * w * (.55 - v) * 1.2 : e.sh * .35 * w * v; }
    if(e.lum) v = Math.pow(clamp(v, 0, 1), Math.pow(2, -e.lum * .9));
    if(e.con){ const c = e.con * .9; v = v + c * (v - .5) * (e.con > 0 ? (1 - Math.abs(v - .5) * .6) : 1); }
    if(e.noir){ const n = e.noir * .15; v = n > 0 ? (v - n) / (1 - n) : v * (1 + n) - n; }
    L[i] = clamp(v, 0, 1) * 255;
  }
  return L;
}
/* Ajuste une ImageData sur place. */
/* zone de ciel lue sur les couleurs d'origine, avant tout réglage */
function alphaCiel(img, V){
  const W = img.width, H = img.height, a = img.data, z = cielZone(img), p = z ? null : cielPale(img, V), o = new Uint8Array(W * H); if(!z && !p) return null; const Z = z || p, L = p && lisCarte(V, W, H);
  for(let y = 0, i = 0, j = 0; y < H; y++){ const l = Math.min(Z.h - 1, ((y + .5) / H * Z.h) | 0) * Z.w; for(let x = 0; x < W; x++, i += 4, j++) if(p || Z.m[l + Math.min(Z.w - 1, ((x + .5) / W * Z.w) | 0)]) o[j] = 255 * (z ? bleuite(a[i], a[i+1], a[i+2]) : partCiel(p, L, a, i, x, y, W, H)); }
  return o;
}
/* 🪄 baguette : m.pts = points touchés ({ x, y, ef }), m.tol = précision 0-100, m.part = partout dans la photo.
   m.z = zone trouvée (longueurs alternées vide / plein), m.c = couleurs touchées ; tous deux recalculés s'ils manquent. */
const LINS = Float32Array.from({ length: 256 }, (_, i) => i <= 10 ? i / 3294.6 : Math.pow((i / 255 + .055) / 1.055, 2.4));
function okl(r, g, b, o, j){ r = LINS[r]; g = LINS[g]; b = LINS[b]; const l = Math.cbrt(.4122 * r + .5363 * g + .0515 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .63 * b);
  o[j] = .2105 * l + .7936 * m - .0041 * s; o[j+1] = 1.978 * l - 2.4286 * m + .4506 * s; o[j+2] = .0259 * l + .7828 * m - .8087 * s; }
/* écart à une couleur touchée : à l'ombre, une même matière garde sa teinte (a et b suivent la clarté) ; la clarté ne compte vraiment que pour les gris, blancs et noirs */
const cible = C => { const l = Math.max(.05, C[0]), v = Math.hypot(C[1], C[2]) / l, w = .75 - .5 * smooth(.05, .2, v); return { l, a: C[1] / l, b: C[2] / l, w: w * w }; };
const ecart2 = (T, o, j) => { const d = o[j] - T.l, e = o[j] * .7 + T.l * .3, a = o[j+1] - T.a * e, b = o[j+2] - T.b * e; return T.w * d * d + 2.2 * (a * a + b * b); };
const ecartTol = t => .3 * Math.pow(.1, clamp(t == null ? 50 : t, 0, 100) / 100), grilleM = a => a >= 1 ? [640, Math.round(640 / a)] : [Math.round(640 * a), 640];
const OKG = new WeakMap();
function baguette(m, src){
  const [w, h] = grilleM(m.a || 1.5), n = w * h; let G = OKG.get(src);
  if(!G){ let c = src; while(c.width > w * 2){ const q = document.createElement("canvas"); q.width = Math.round(c.width / 2); q.height = Math.round(c.height / 2); q.getContext("2d").drawImage(c, 0, 0, q.width, q.height); c = q; }
    const q = document.createElement("canvas"); q.width = w; q.height = h; const g = q.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(c, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data; G = new Float32Array(n * 3); for(let i = 0; i < n; i++) okl(d[i*4], d[i*4+1], d[i*4+2], G, i * 3);
    const B = G.bord = new Float32Array(n); for(let y = 1; y < h - 1; y++) for(let x = 1; x < w - 1; x++){ const i = y * w + x; let e = 0; for(const [q, k] of [[1, 3], [w, w * 3]]){ const a = (i - q) * 3, b = (i + q) * 3; e = Math.max(e, .4 * Math.abs(G[a] - G[b]) + 1.5 * Math.hypot(G[a+1] - G[b+1], G[a+2] - G[b+2])); } B[i] = e * .5; }   /* contours nets : la zone s'y arrête */
    OKG.set(src, G); }
  const tt = ecartTol(m.tol), B = G.bord; let F = new Uint8Array(n); m.c = [];
  m.pts.forEach(p => { const x = clamp(p.x * w | 0, 1, w - 2), y = clamp(p.y * h | 0, 1, h - 2), s = y * w + x, C = [0, 0, 0]; for(const k of [-w-1, -w, -w+1, -1, 0, 1, w-1, w, w+1]) for(let q = 0; q < 3; q++) C[q] += G[(s + k) * 3 + q] / 9;
    const v = p.ef ? 0 : 1, T = cible(C), ok = i => { const q = tt - B[i]; return q > 0 && ecart2(T, G, i * 3) <= q * q; }; if(v) m.c.push(C.map(z => +z.toFixed(4)));
    if(m.part){ for(let i = 0; i < n; i++) if(ok(i)) F[i] = v; return; }
    const vu = new Uint8Array(n), P = new Int32Array(n); let k = 0; for(const j of [s, s-1, s+1, s-w, s+w]){ vu[j] = 1; P[k++] = j; }
    while(k){ const i = P[--k], X = i % w; F[i] = v; if(X && !vu[i-1]){ vu[i-1] = 1; if(ok(i-1)) P[k++] = i-1; } if(X < w-1 && !vu[i+1]){ vu[i+1] = 1; if(ok(i+1)) P[k++] = i+1; } if(i >= w && !vu[i-w]){ vu[i-w] = 1; if(ok(i-w)) P[k++] = i-w; } if(i < n-w && !vu[i+w]){ vu[i+w] = 1; if(ok(i+w)) P[k++] = i+w; } } });
  /* petits trous bouchés et points isolés retirés */
  { const vu = new Uint8Array(n), P = new Int32Array(n); for(let i0 = 0; i0 < n; i0++) if(!vu[i0]){ const v = F[i0]; let a = 0, b = 0; P[b++] = i0; vu[i0] = 1; while(a < b){ const i = P[a++], X = i % w; for(const j of [X ? i-1 : -1, X < w-1 ? i+1 : -1, i-w, i+w]) if(j >= 0 && j < n && !vu[j] && F[j] === v){ vu[j] = 1; P[b++] = j; } } if(b < (v ? 6 : 40)) for(let q = 0; q < b; q++) F[P[q]] = 1 - v; } }
  const L = []; let v = 0, k = 0; for(let i = 0; i < n; i++){ if(F[i] === v) k++; else { L.push(k.toString(36)); v = F[i]; k = 1; } } L.push(k.toString(36)); m.z = L.join(" ");
  return m;
}
const baguettes = (P, src) => (P.masques || []).forEach(m => { if(m.t === "couleur" && m.pts.length && !m.z) baguette(m, src); });
const sansZone = L => L ? L.map(m => { if(m.t !== "couleur") return m; const o = { ...m }; delete o.z; delete o.c; return o; }) : null;
/* contour repris sur les vraies couleurs de l'image : l'intérieur reste plein, seul le bord est affiné */
function zoneCouleur(img, P, m){
  if(!m.z) return null; const W = img.width, H = img.height, a = img.data, L = lisCarte(masqueVue(P, m), W, H), o = new Uint8Array(W * H), t = Math.max(.045, ecartTol(m.tol)), t0 = t * .9, t1 = t * 1.45, C = (m.c || []).map(c => { const T = cible(c), v = Math.hypot(T.a, T.b); T.w *= 1 - .8 * smooth(.1, .25, v); return T; }), q = new Float32Array(3);
  /* au bord d'une couleur vive, un liseré au soleil ou à l'ombre appartient encore à la matière : la clarté y compte très peu */
  for(let y = 0, i = 0, j = 0; y < H; y++) for(let x = 0; x < W; x++, i += 4, j++){ const v = L(x, y); if(v < .08) continue; if(v > .97){ o[j] = 255; continue; }
    okl(a[i], a[i+1], a[i+2], q, 0); let d = 9; for(const c of C) d = Math.min(d, ecart2(c, q, 0)); d = Math.sqrt(d); o[j] = 255 * Math.max(smooth(.8, .97, v), smooth(.08, .45, v) * (1 - smooth(t0, t1, d))); }
  return o;
}
/* zone dessinée (cercle, dégradé, pinceau), calculée en petit dans la photo d'origine puis tournée et recadrée comme elle */
const MCARTES = new Map();
function masqueVue(P, m){
  const Q = { rot: P.rot || 0, flip: !!P.flip, angle: P.angle || 0, pv: P.pv || 0, ph: P.ph || 0, crop: P.crop || { x: 0, y: 0, w: 1, h: 1 } }, k0 = JSON.stringify({ ...m, adj: 0, inv: 0 }), k = k0 + JSON.stringify(Q); if(MCARTES.has(k)) return MCARTES.get(k);
  const a = m.a || 1.5, w = a >= 1 ? 640 : Math.round(640 * a), h = a >= 1 ? Math.round(640 / a) : 640, F = new Float32Array(w * h);
  if(m.t === "cercle"){ const cx = m.x * w, cy = m.y * h, r = Math.max(2, m.r * w), e = m.e || 1, f = 1 - clamp(m.doux == null ? .6 : m.doux, .02, 1); for(let y = 0, i = 0; y < h; y++) for(let x = 0; x < w; x++, i++) F[i] = 1 - smooth(f, 1, Math.hypot(x - cx, (y - cy) / e) / r); }
  else if(m.t === "degrade"){ const x0 = m.x * w, y0 = m.y * h, dx = m.x2 * w - x0, dy = m.y2 * h - y0, l = dx * dx + dy * dy || 1; for(let y = 0, i = 0; y < h; y++) for(let x = 0; x < w; x++, i++) F[i] = 1 - smooth(0, 1, ((x - x0) * dx + (y - y0) * dy) / l); }
  else if(m.t === "couleur"){ let i = 0, v = 0; (m.z || "").split(" ").forEach(k => { const e = i + parseInt(k || "0", 36); if(v) F.fill(1, i, e); i = e; v = 1 - v; });
    const T = new Float32Array(F.length), R = 2; for(let n = 0; n < 2; n++){ for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ let q = 0; for(let d = -R; d <= R; d++) q += F[y * w + clamp(x + d, 0, w - 1)]; T[y * w + x] = q / 5; } for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ let q = 0; for(let d = -R; d <= R; d++) q += T[clamp(y + d, 0, h - 1) * w + x]; F[y * w + x] = q / 5; } } }
  else (m.traits || []).forEach(T => { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"), r = Math.max(1, T.r * w), N = 6; const p = T.p;
    /* bord adouci : passages de plus en plus fins, le plus opaque gagne */
    for(let n = 0; n < N; n++){ const o = document.createElement("canvas"); o.width = w; o.height = h; const z = o.getContext("2d"), q = r * (1 - .6 * n / (N - 1)); z.strokeStyle = z.fillStyle = "#fff"; z.lineWidth = q * 2; z.lineCap = z.lineJoin = "round"; z.beginPath(); p.forEach((u, i) => i ? z.lineTo(u[0] * w, u[1] * h) : z.moveTo(u[0] * w, u[1] * h)); if(p.length > 1) z.stroke(); else { z.arc(p[0][0] * w, p[0][1] * h, q, 0, 7); z.fill(); }
      g.globalAlpha = 1 / (N - n); g.drawImage(o, 0, 0); }
    const d = g.getImageData(0, 0, w, h).data; for(let i = 0; i < F.length; i++){ const v = d[i*4+3] / 255; if(v) F[i] = T.ef ? Math.min(F[i], 1 - v) : Math.max(F[i], v); } });
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"), im = g.createImageData(w, h); for(let i = 0; i < F.length; i++){ im.data[i*4] = im.data[i*4+1] = im.data[i*4+2] = F[i] * 255; im.data[i*4+3] = 255; } g.putImageData(im, 0, 0);
  const o = cropCanvas(drawGeo(c, Q, 1), Q), D = o.getContext("2d").getImageData(0, 0, o.width, o.height).data, d = new Uint8Array(o.width * o.height); for(let i = 0; i < d.length; i++) d[i] = D[i*4];
  const V = { w: o.width, h: o.height, d }; MCARTES.set(k, V); while(MCARTES.size > 16) MCARTES.delete(MCARTES.keys().next().value); return V;
}
/* force 0-1 du masque en chaque point ; null si la zone n'existe pas sur cette photo */
function masqueForce(P, m, W, H, zone){
  let f = null;
  if(m.t === "ciel" || m.t === "couleur") f = zone && ((x, y) => zone[y * W + x] / 255);
  else if((m.t === "sujet" || m.t === "fond") && (m.p || decorOn(P)) && P.gens){ const G = gensVue(P); if(G){ const L = lisCarte(G, W, H); f = m.t === "sujet" ? L : (x, y) => 1 - L(x, y); } }
  else if((m.t === "sujet" || m.t === "fond") && !m.p){ const V = carteVue(P); if(V){ const L = lisCarte(V, W, H), m0 = V.min - Math.min(.2, V.min * .45), m1 = V.min - Math.min(.06, V.min * .15), s = m.t === "sujet"; f = (x, y) => { const v = smooth(m0, m1, L(x, y)); return s ? v : 1 - v; }; } }
  else if(m.t !== "pinceau" || (m.traits || []).length) f = lisCarte(masqueVue(P, m), W, H);
  return f && m.inv ? (x, y) => 1 - f(x, y) : f;
}
function masquesAdjust(img, P, zones){
  const W = img.width, H = img.height, a = img.data;
  P.masques.forEach(m => { if(!masqueOn(m)) return; const f = masqueForce(P, m, W, H, zones && zones.get(m)); if(!f) return;
    const L = toneLUT(m.adj), c = m.adj.chaleur || 0, kr = 1 + c * .12, kb = 1 - c * .12, kg = 1 - (m.adj.teinte || 0) * .08, vib = m.adj.vib || 0, st0 = 1 + (m.adj.sat || 0), net = m.adj.net > .01 ? m.adj.net * 1.2 : 0;
    for(let y = 0, i = 0; y < H; y++) for(let x = 0; x < W; x++, i += 4){ const k = f(x, y); if(k < .004) continue; const r0 = a[i], g0 = a[i+1], b0 = a[i+2]; let r = L[r0] * kr, g = L[g0] * kg, b = L[b0] * kb, st = st0; if(vib){ const mx = Math.max(r, g, b); st *= 1 + vib * (mx > 0 ? Math.min(r, g, b) / mx : 1) * 1.2; } if(st !== 1){ const l = .2126 * r + .7152 * g + .0722 * b; r = l + (r - l) * st; g = l + (g - l) * st; b = l + (b - l) * st; }
      a[i] = r0 + (clamp(r, 0, 255) - r0) * k; a[i+1] = g0 + (clamp(g, 0, 255) - g0) * k; a[i+2] = b0 + (clamp(b, 0, 255) - b0) * k; }
    if(net){ let av = a.slice(0, W * 4), ici = a.slice(0, W * 4); for(let y = 0; y < H; y++){ const o = y * W * 4, ap = y < H - 1 ? a.slice(o + W * 4, o + W * 8) : ici; if(y && y < H - 1) for(let x = 1; x < W - 1; x++){ const k = f(x, y); if(k < .004) continue; for(let z = 0; z < 3; z++){ const j = x * 4 + z, s = ici[j]; a[o + j] = s + (s - (ici[j-4] + ici[j+4] + av[j] + ap[j] + s) / 5) * net * k; } } av = ici; ici = ap; } } });
  return img;
}
const zoneLue = (img, P, m) => m.t === "ciel" ? alphaCiel(img, P.carte ? carteVue(P) : null) : m.t === "couleur" ? zoneCouleur(img, P, m) : null;
function adjust(img, P){
  /* zones lues sur les couleurs d'origine, avant tout réglage */
  let mc = null; (P.masques || []).forEach(m => { if(!masqueOn(m) || (m.t !== "ciel" && m.t !== "couleur")) return; mc = mc || new Map(); mc.set(m, zoneLue(img, P, m)); });
  if(decorOn(P)) decorAdjust(img, P);
  const e = effAdj(P), LT = P.lights || [], S = P.courbe && P.courbe.force > .001 ? P.courbe : null;
  if(!LT.length && !S && !Object.values(e).some(v => Math.abs(v) > .001)) return finition(img, P, mc);
  const L = toneLUT(e), a = img.data, w = img.width, h = img.height;
  /* 🎨 style appris (avant / après) : courbes par canal appliquées en premier, puis saturation, le tout dosé par l'intensité */
  const CL = S ? styleLUT(S) : null, CR = CL && CL[0], CG = CL && CL[1], CB = CL && CL[2], ksat = S ? 1 + S.force * ((S.sat || 1) - 1) : 1;
  /* « lumière visage » : éclaircissement doux autour des visages (coordonnées dans l'image avant recadrage) */
  const cr = P.crop || { x: 0, y: 0, w: 1, h: 1 }, lts = LT.map(l => ({ x: (l.x - cr.x) / cr.w * w, y: (l.y - cr.y) / cr.h * h, r2: Math.pow(l.r * Math.hypot(w / cr.w, h / cr.h), 2), g: Math.pow(1 + l.k, 1 / 2.2) - 1 }));
  const kr = 1 + (e.chaleur || 0) * .12, kb = 1 - (e.chaleur || 0) * .12, kg = 1 - (e.teinte || 0) * .08;
  const sat = clamp(1 + (e.sat || 0), 0, 3), vib = e.vib || 0, vg = e.vign || 0, oT = e.ombT || 0, hT = e.hautT || 0, gr = (e.grain || 0) * 42, gc = Math.max(1, Math.max(w, h) / 1600);
  const cx = w / 2, cy = h / 2, rr = 1 / Math.hypot(cx, cy);
  for(let y = 0, i = 0; y < h; y++){
    const dy = (y - cy) * (y - cy);
    for(let x = 0; x < w; x++, i += 4){
      let r, g, b;
      if(CL){ r = L[CR[a[i]]] * kr; g = L[CG[a[i+1]]] * kg; b = L[CB[a[i+2]]] * kb; } else { r = L[a[i]] * kr; g = L[a[i+1]] * kg; b = L[a[i+2]] * kb; }
      const l = .2126 * r + .7152 * g + .0722 * b;
      let k = sat * ksat;
      if(vib){ const mx = Math.max(r, g, b), mn = Math.min(r, g, b), cs = mx > 0 ? (mx - mn) / mx : 0; k *= 1 + vib * (1 - cs) * 1.2; }
      if(k !== 1){ r = l + (r - l) * k; g = l + (g - l) * k; b = l + (b - l) * k; }
      if(oT || hT){ const v = clamp(l / 255, 0, 1), o = oT * (1 - v) * (1 - v) * 34 * smooth(0, .12, v), t = hT * v * v * 26 * (1 - smooth(.9, 1, v) * .6); r += o + t; g += o * .1 + t * .35; b -= o * .8 + t; }
      if(gr){ const hz = Math.sin(((x / gc) | 0) * 12.9898 + ((y / gc) | 0) * 78.233) * 43758.5453, q = (hz - Math.floor(hz) - .5) * gr * (1 - Math.abs(l / 128 - 1) * .6); r += q; g += q; b += q; }
      if(vg){ const d = Math.sqrt((x - cx) * (x - cx) + dy) * rr, f = 1 - vg * .7 * smooth(.35, 1.05, d); r *= f; g *= f; b *= f; }
      if(lts.length){ let m = 1; for(const l of lts){ const d2 = (x - l.x) * (x - l.x) + (y - l.y) * (y - l.y); if(d2 < l.r2 * 4) m += l.g * Math.exp(-d2 / l.r2); }
        if(m !== 1){ const mx = Math.max(r, g, b), lim = mx * m > 250 ? Math.max(1, 250 / mx) : m; r *= lim; g *= lim; b *= lim; } }
      a[i] = r; a[i+1] = g; a[i+2] = b;
    }
  }
  finition(img, P, mc);
  if(e.net > .01) sharpen(img, e.net);
  return img;
}
function sharpen(img, amt){
  const w = img.width, h = img.height, s = new Uint8ClampedArray(img.data), a = img.data, k = amt * 1.2;
  for(let y = 1; y < h - 1; y++) for(let x = 1; x < w - 1; x++){
    const i = (y * w + x) * 4;
    for(let c = 0; c < 3; c++){
      const j = i + c, bl = (s[j-4] + s[j+4] + s[j-w*4] + s[j+w*4] + s[j]) / 5;
      a[j] = s[j] + (s[j] - bl) * k;
    }
  }
}
/* Géométrie : rotation 90°, miroir, redressement (agrandi pour ne jamais laisser de coins vides). */
function frameSize(W, H, P){ return P.rot % 2 ? [H, W] : [W, H]; }
function drawGeo(src, P, scale){
  const W = src.width * scale, H = src.height * scale, [FW, FH] = frameSize(W, H, P);
  const c = document.createElement("canvas"); c.width = Math.round(FW); c.height = Math.round(FH);
  const g = c.getContext("2d"); g.imageSmoothingQuality = "high";
  const t = P.angle * Math.PI / 180, ct = Math.abs(Math.cos(t)), st = Math.abs(Math.sin(t));
  const z = Math.max((FW * ct + FH * st) / FW, (FW * st + FH * ct) / FH);
  g.translate(c.width / 2, c.height / 2); g.rotate(t); g.scale(z, z);
  g.rotate(-P.rot * Math.PI / 2); if(P.flip) g.scale(-1, 1);
  g.drawImage(src, -W / 2, -H / 2, W, H);
  return perspOn(P) ? perspective(c, P) : c;
}
/* ⏢ perspective : P.pv (verticale), P.ph (horizontale) de -1 à 1. Renvoie, pour un point du résultat (-1 à 1 depuis le centre), sa place dans l'image de départ.
   L'échelle est choisie pour ne jamais laisser de coin vide et garder le centre de la partie utile. */
function perspMap(P){
  const a = -.45 * (P.pv || 0), b = -.45 * (P.ph || 0), C = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => { const w = 1 + a * y + b * x; return [x / w, y / w]; });
  const X = C.map(c => c[0]), Y = C.map(c => c[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), s = Math.min(2 / (x1 - x0), 2 / (y1 - y0)), tx = -s * (x0 + x1) / 2, ty = -s * (y0 + y1) / 2;
  const f = (x, y) => { const w = 1 + a * y + b * x; return [x / w * s + tx, y / w * s + ty]; }; f.inv = (u, v) => { const X = (u - tx) / s, Y = (v - ty) / s, w = 1 / (1 - b * X - a * Y); return [X * w, Y * w]; }; Object.assign(f, { a, b, s, tx, ty }); return f;
}
function perspective(c, P){
  const { a, b, s, tx, ty } = perspMap(P), W = c.width, H = c.height, g = c.getContext("2d"), S = g.getImageData(0, 0, W, H).data, bande = Math.max(1, Math.min(H, Math.ceil(2e6 / W))), fin = W * H > 5e6;
  const o = document.createElement("canvas"); o.width = W; o.height = H; const og = o.getContext("2d");
  const cub = t => [((-.5 * t + 1) * t - .5) * t, (1.5 * t - 2.5) * t * t + 1, ((-1.5 * t + 2) * t + .5) * t, (.5 * t - .5) * t * t];   /* lecture fine pour le fichier final */
  for(let Y0 = 0; Y0 < H; Y0 += bande){ const h = Math.min(bande, H - Y0), im = og.createImageData(W, h), d = im.data;
    for(let j = 0, i = 0; j < h; j++){ const y = (Y0 + j + .5) / H * 2 - 1;
      for(let k = 0; k < W; k++, i += 4){ const x = (k + .5) / W * 2 - 1, w = 1 + a * y + b * x, u = clamp((x / w * s + tx + 1) * W / 2 - .5, 0, W - 1.001), v = clamp((y / w * s + ty + 1) * H / 2 - .5, 0, H - 1.001), x0 = u | 0, y0 = v | 0, p = u - x0, q = v - y0, n = (y0 * W + x0) * 4;
        if(fin && x0 > 0 && y0 > 0 && x0 < W - 2 && y0 < H - 2){ const A0 = cub(p), B0 = cub(q); for(let z = 0; z < 3; z++){ let t = 0; for(let m = 0; m < 4; m++){ const e = n + ((m - 1) * W - 1) * 4 + z; t += B0[m] * (A0[0] * S[e] + A0[1] * S[e+4] + A0[2] * S[e+8] + A0[3] * S[e+12]); } d[i+z] = t; } }
        else { const e = W > 1 ? 4 : 0, f = H > 1 ? W * 4 : 0; for(let z = 0; z < 3; z++) d[i+z] = (S[n+z] * (1 - p) + S[n+e+z] * p) * (1 - q) + (S[n+f+z] * (1 - p) + S[n+f+e+z] * p) * q; }
        d[i+3] = 255; } }
    og.putImageData(im, 0, Y0); }
  return o;
}
/* Redressement automatique : cherche l'inclinaison et la fuite verticale qui remettent d'aplomb le plus de lignes droites (murs, portes, horizon).
   c = photo tournée / en miroir, sans redressement. null s'il n'y a pas assez de lignes, ou si elles sont déjà droites. */
export function redresse(c){
  const q = Math.min(1, 640 / Math.max(c.width, c.height)), w = Math.round(c.width * q), h = Math.round(c.height * q), t = document.createElement("canvas"); t.width = w; t.height = h; const g = t.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(c, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, n = w * h, Y = new Float32Array(n); for(let i = 0; i < n; i++) Y[i] = .3 * d[i*4] + .59 * d[i*4+1] + .11 * d[i*4+2];
  /* adouci : sans cela, les bords en escalier font croire que tout est déjà droit */
  for(let k = 0; k < 3; k++){ const Z = Float32Array.from(Y); for(let y = 1; y < h - 1; y++) for(let x = 1; x < w - 1; x++){ const i = y * w + x; Y[i] = (4 * Z[i] + 2 * (Z[i-1] + Z[i+1] + Z[i-w] + Z[i+w]) + Z[i-w-1] + Z[i-w+1] + Z[i+w-1] + Z[i+w+1]) / 16; } }
  const gx = new Float32Array(n), gy = new Float32Array(n); for(let y = 1; y < h - 1; y++) for(let x = 1; x < w - 1; x++){ const i = y * w + x; gx[i] = (Y[i+1-w] + 2 * Y[i+1] + Y[i+1+w] - Y[i-1-w] - 2 * Y[i-1] - Y[i-1+w]) / 8; gy[i] = (Y[i+w-1] + 2 * Y[i+w] + Y[i+w+1] - Y[i-w-1] - 2 * Y[i-w] - Y[i-w+1]) / 8; }
  /* direction locale moyennée le long de la ligne : seules les vraies lignes droites (cohérentes sur 19 points) comptent */
  let E = []; const R = 9; for(let y = R + 1; y < h - R - 1; y += 2) for(let x = R + 1; x < w - R - 1; x += 2){ const i = y * w + x, m0 = gx[i] * gx[i] + gy[i] * gy[i]; if(m0 < 5) continue; const V = Math.abs(gx[i]) > Math.abs(gy[i]); let a = 0, b = 0, e = 0;
    for(let k = -R; k <= R; k++) for(let z = -1; z <= 1; z++){ const j = V ? i + k * w + z : i + k + z * w; a += gx[j] * gx[j]; b += gx[j] * gy[j]; e += gy[j] * gy[j]; }
    const co = Math.hypot(a - e, 2 * b) / (a + e + 1e-6); if(co < .93) continue; const th = .5 * Math.atan2(2 * b, a - e), ux = -Math.sin(th), uy = Math.cos(th), dv = Math.abs(Math.atan2(ux, uy)), v = Math.min(dv, Math.PI - dv) * 57.3; if(v < 22 || v > 78) E.push([x - w / 2, y - h / 2, ux, uy, Math.min(12, Math.sqrt(m0)), v < 22]); }
  if(E.length > 5000){ const p = E.length / 5000; E = Array.from({ length: 5000 }, (_, i) => E[(i * p) | 0]); }
  const poids = E.reduce((s, e) => s + e[4], 0); if(E.length < 80) return null;
  const note = (an, pv, sg) => { const r = an * Math.PI / 180, ct = Math.cos(r), st = Math.sin(r), z = Math.max((w * Math.abs(ct) + h * Math.abs(st)) / w, (w * Math.abs(st) + h * Math.abs(ct)) / h), M = perspMap({ pv }), H2 = (x, y) => M.inv(z * (ct * x - st * y) / w * 2, z * (st * x + ct * y) / h * 2); let s = 0;
    for(const [x, y, ux, uy, m, V] of E){ const a = H2(x - ux, y - uy), b = H2(x + ux, y + uy), dx = (b[0] - a[0]) * w, dy = (b[1] - a[1]) * h, e = (V ? Math.atan2(dx, Math.abs(dy)) * Math.sign(dy || 1) : Math.atan2(dy, Math.abs(dx)) * Math.sign(dx || 1)) * 57.3 / sg; if(Math.abs(e) < 3) s += m * (V ? 1 : .6) * Math.exp(-e * e); }
    return s * (1 - .004 * Math.abs(an) - .06 * Math.abs(pv)); };
  const cherche = PV => { let B = [-1, 0, 0]; const T = []; for(let an = -12; an <= 12; an += .5){ let mx = 0; for(const pv of PV){ const s = note(an, pv, 1.1); if(s > mx) mx = s; if(s > B[0]) B = [s, an, pv]; } T.push([an, mx]); }
    const riv = Math.max(0, ...T.filter(t => Math.abs(t[0] - B[1]) > 1.6).map(t => t[1])) / B[0];
    [[.25, .05, 3, .7], [.1, .02, 3, .5]].forEach(([pa, pp, k, sg]) => { const [, a0, v0] = B; B = [-1, a0, v0]; for(let i = -k; i <= k; i++) for(let j = PV.length > 1 ? -k : 0; j <= (PV.length > 1 ? k : 0); j++){ const an = a0 + i * pa, pv = clamp(v0 + j * pp, -1, 1), s = note(an, pv, sg); if(s > B[0]) B = [s, an, pv]; } });
    return { angle: +B[1].toFixed(1), pv: Math.abs(B[2]) < .03 ? 0 : +B[2].toFixed(2), score: B[0] / poids, gain: B[0] / Math.max(1, note(0, 0, .5)), riv }; };
  const PV = []; for(let pv = -.9; pv <= .91; pv += .15) PV.push(pv);
  /* « rival » : une autre inclinaison presque aussi bien notée = photo ambiguë. On essaie alors l'inclinaison seule, et sans certitude on ne touche à rien */
  const sure = (r, rv, fort) => r.score >= .05 && r.gain >= 1.12 && (r.riv <= rv || r.score >= fort) && (r.score >= .12 || (Math.abs(r.angle) <= 4 && Math.abs(r.pv) <= .35));
  const a = cherche(PV); if(sure(a, .8, .1)) return a; const b = cherche([0]); return sure(b, .75, .05) ? b : null;
}
function cropCanvas(geo, P){
  const cr = P.crop, x = Math.round(cr.x * geo.width), y = Math.round(cr.y * geo.height);
  const w = Math.max(1, Math.round(cr.w * geo.width)), h = Math.max(1, Math.round(cr.h * geo.height));
  if(x === 0 && y === 0 && w === geo.width && h === geo.height) return geo;
  const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(geo, x, y, w, h, 0, 0, w, h); return c;
}
function renderFull(src, P, withAdj){
  const sc = Math.min(1, Math.sqrt(MAX_PX / (src.width * src.height)));
  const out = cropCanvas(drawGeo(src, P, sc), P);
  if(withAdj && adjChanged(P)){ const g = out.getContext("2d"), d = g.getImageData(0, 0, out.width, out.height); adjust(d, P); g.putImageData(d, 0, 0); }
  return out;
}
/* JPEG avec les métadonnées d'origine (date de prise de vue…), orientation remise à 1. */
async function encode(canvas, origBuf){
  const u = new Uint8Array(origBuf), segs = []; let p = 2;
  while(p < u.length && u[p] === 0xFF){ const m = u[p+1]; if(m === 0xDA || m === 0xD9) break; const len = (u[p+2] << 8) | u[p+3]; if(m === 0xE1 || m === 0xE2) segs.push(m === 0xE1 ? A().oriTo1(u.subarray(p, p+2+len)) : u.subarray(p, p+2+len)); p += 2 + len; }
  const o = new Uint8Array(await (await new Promise(r => canvas.toBlob(r, "image/jpeg", .93))).arrayBuffer());
  let q = 2; if(o[2] === 0xFF && o[3] === 0xE0) q = 4 + ((o[4] << 8) | o[5]);
  return new Blob([o.subarray(0, 2), ...segs, o.subarray(q)], { type: "image/jpeg" });
}
const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(blob); });
async function loadFull(id){
  const pend = A().OVRB.get(id);                    /* retouche précédente pas encore envoyée : on repart d'elle */
  for(let k = 0; ; k++){
    try{
      let buf;
      if(pend) buf = await pend.arrayBuffer();
      else buf = await A().fetchFile(A().rid(id), true);
      const bmp = await createImageBitmap(new Blob([buf], { type: "image/jpeg" }));
      return { buf, bmp };
    }catch(e){ if(k >= 2) throw e; await new Promise(r => setTimeout(r, 700 * (k + 1))); }
  }
}
function opsText(P){
  const t = []; const e = P.adj;
  ADJ.forEach(([k, n]) => { if(Math.abs(e[k]) > .001) t.push(n + " " + (e[k] > 0 ? "+" : "") + Math.round(e[k] * 100)); });
  if(P.courbe && P.courbe.force > .001) t.push("style " + (P.courbe.nom ? "« " + P.courbe.nom + " » " : "") + Math.round(P.courbe.force * 100) + " %");
  if(cielOn(P)) t.push("ciel" + (P.ciel.ref && P.ciel.nom ? " (" + P.ciel.nom + ")" : ""));
  if(gommeOn(P)) t.push("gomme (" + P.gomme.length + ")");
  if(visageOn(P)) t.push("portrait (" + [["peau", "peau"], ["yeux", "yeux"], ["dents", "dents"]].filter(([k]) => P.visage[k] > .001).map(([k, n]) => n + " " + Math.round(P.visage[k] * 100)).join(", ") + ")");
  if(masquesOn(P)) t.push("masque" + (P.masques.filter(masqueOn).length > 1 ? "s " : " ") + P.masques.filter(masqueOn).map(m => MASQ[m.t][0].toLowerCase() + (m.inv ? " inversé" : "")).join(", "));
  if(decorOn(P)) t.push("fond remplacé (" + (((FND && FND.DECORS.find(d => d[0] === P.decor.id)) || [0, "image choisie"])[1]).toLowerCase() + ")");
  if(sujetOn(P)) t.push("sujet en valeur " + Math.round(P.sujet.k * 100) + " %");
  if(flouOn(P)) t.push("profondeur de champ " + flouTxt(P.flou.k));
  if(P.filtre) t.push("filtre " + (FILTRES.find(f => f[0] === P.filtre) || [0, P.filtre])[1] + (P.filtreF != null && P.filtreF < 1 ? " " + Math.round(P.filtreF * 100) + " %" : ""));
  if(P.rot) t.push("rotation " + P.rot * 90 + "°"); if(P.flip) t.push("miroir");
  if(Math.abs(P.angle) > .01) t.push("redressement " + P.angle.toFixed(1) + "°");
  if(perspOn(P)) t.push("perspective " + [P.pv && "V " + Math.round(P.pv * 100), P.ph && "H " + Math.round(P.ph * 100)].filter(Boolean).join(" / "));
  if(P.crop.w < .999 || P.crop.h < .999) t.push("recadrage " + (ASPECTS.find(a => a[0] === P.aspect) || [0, "libre"])[1]);
  return t.join(", ") || "aucune modification";
}

/* ---------- négatifs (RAW) ---------- */
/* Réglages appliqués sur les données linéaires 16 bits du négatif (plus de latitude) ; le reste passe par adjust(). */
const RAWK = ["expo", "hl", "chaleur", "teinte"];
function adjPart(P, raw){ if(!raw) return P; const a = effAdj(P); RAWK.forEach(k => a[k] = 0); return { ...P, filtre: "", adj: a }; }
const LUTN = 8192, LUTMAX = 8;
function rawLUT(e){
  const L = new Uint8ClampedArray(LUTN), ev = Math.pow(2, 1 + (e.expo || 0) * 4);
  const hl = e.hl || 0, k = .25 + Math.max(0, -hl) * 1.25 - Math.max(0, hl) * .2;
  for(let i = 0; i < LUTN; i++){
    let y = i / LUTN * LUTMAX * ev; y = y * (1 + k) / (1 + k * y); if(y > 1) y = 1;
    y = y <= .0031308 ? 12.92 * y : 1.055 * Math.pow(y, 1 / 2.4) - .055; L[i] = y * 255;
  }
  return L;
}
/* src : Float32Array RVB linéaire (0..1) ou Uint16Array (0..65535). Sortie : canvas 8 bits sRGB, redimensionné (bilinéaire) si besoin. */
function rawStage(src, w, h, e, ow, oh){
  ow = ow || w; oh = oh || h;
  const L = rawLUT(e), n = src instanceof Uint16Array ? 1 / 65535 : 1, sc = LUTN / LUTMAX;
  const gr = Math.pow(2, (e.chaleur || 0) * .6) * n * sc, gb = Math.pow(2, -(e.chaleur || 0) * .6) * n * sc, gg = Math.pow(2, -(e.teinte || 0) * .3) * n * sc, M = LUTN - 1;
  const c = document.createElement("canvas"); c.width = ow; c.height = oh;
  const g = c.getContext("2d"), img = g.createImageData(ow, oh), a = img.data;
  const sx = w / ow, sy = h / oh, same = ow === w && oh === h;
  for(let y = 0, o = 0; y < oh; y++){
    const fy = same ? y : Math.min(h - 1.001, Math.max(0, (y + .5) * sy - .5)), y0 = fy | 0, ty = fy - y0, r0 = y0 * w, r1 = Math.min(h - 1, y0 + 1) * w;
    for(let x = 0; x < ow; x++, o += 4){
      let r, gg2, b;
      if(same){ const i = (y * w + x) * 3; r = src[i]; gg2 = src[i+1]; b = src[i+2]; }
      else { const fx = Math.min(w - 1.001, Math.max(0, (x + .5) * sx - .5)), x0 = fx | 0, tx = fx - x0, x1 = Math.min(w - 1, x0 + 1);
        const i00 = (r0 + x0) * 3, i01 = (r0 + x1) * 3, i10 = (r1 + x0) * 3, i11 = (r1 + x1) * 3, w00 = (1-tx)*(1-ty), w01 = tx*(1-ty), w10 = (1-tx)*ty, w11 = tx*ty;
        r = src[i00]*w00 + src[i01]*w01 + src[i10]*w10 + src[i11]*w11; gg2 = src[i00+1]*w00 + src[i01+1]*w01 + src[i10+1]*w10 + src[i11+1]*w11; b = src[i00+2]*w00 + src[i01+2]*w01 + src[i10+2]*w10 + src[i11+2]*w11; }
      let ir = (r * gr) | 0, ig = (gg2 * gg) | 0, ib = (b * gb) | 0;
      a[o] = L[ir > M ? M : ir]; a[o+1] = L[ig > M ? M : ig]; a[o+2] = L[ib > M ? M : ib]; a[o+3] = 255;
    }
  }
  g.putImageData(img, 0, 0); return c;
}
/* Réduit le négatif décodé à la taille d'aperçu (moyenne de blocs), en flottants 0..1. */
function shrinkLin(u16, w, h, maxSide){
  const f = Math.max(1, Math.ceil(Math.max(w, h) / maxSide)), ow = Math.floor(w / f), oh = Math.floor(h / f), out = new Float32Array(ow * oh * 3), k = 1 / (f * f * 65535);
  for(let y = 0; y < oh; y++) for(let x = 0; x < ow; x++){
    let r = 0, g = 0, b = 0;
    for(let j = 0; j < f; j++){ let i = ((y * f + j) * w + x * f) * 3; for(let q = 0; q < f; q++, i += 3){ r += u16[i]; g += u16[i+1]; b += u16[i+2]; } }
    const o = (y * ow + x) * 3; out[o] = r * k; out[o+1] = g * k; out[o+2] = b * k;
  }
  return { w: ow, h: oh, data: out };
}
function decodeRaw(buf, half){
  return new Promise((res, rej) => {
    const wk = new Worker(new URL("./raw2/worker.js", import.meta.url), { type: "module" });
    wk.onmessage = ({ data }) => { wk.terminate(); data.error ? rej(new Error(data.error)) : res(data); };
    wk.onerror = e => { wk.terminate(); rej(new Error(e.message || "décodage impossible")); };
    wk.postMessage({ buf, half }, [buf]);
  });
}
/* Téléchargement avec contrôle (Drive répond parfois par une erreur JSON) et nouvel essai. */
async function fetchBuf(id, isImg){
  for(let k = 0; ; k++){
    try{ return await A().fetchFile(A().rid(id), isImg); }
    catch(e){ if(k >= 1) throw e; await new Promise(r => setTimeout(r, 1000)); }
  }
}
/* Pour le tri : négatif décodé en demi-définition (≈ 3000 px), développement neutre, rendu dans un canvas. */
export async function rawDetail(id){
  const d = await decodeRaw(await fetchBuf(id, false), true), mx = IOS ? 2400 : 3200, sc = Math.min(1, mx / Math.max(d.w, d.h));
  return rawStage(d.data, d.w, d.h, { expo: .12 }, Math.round(d.w * sc), Math.round(d.h * sc));
}
/* ✨ Auto : calcul commun à l'éditeur et au développement par lot.
   Plus retenu qu'avant sur l'éclaircissement : une scène volontairement sombre (soirée, contre-jour) reste sombre. */
function autoAdj(c, raw, prevExpo){
  const g = c.getContext("2d"), a = g.getImageData(0, 0, c.width, c.height).data, H = new Uint32Array(256); let n = 0, sum = 0;
  for(let i = 0; i < a.length; i += 4){ const l = Math.round(.2126 * a[i] + .7152 * a[i+1] + .0722 * a[i+2]); H[l]++; n++; sum += l; }
  const pct = p => { let acc = 0; for(let i = 0; i < 256; i++){ acc += H[i]; if(acc >= n * p) return i / 255; } return 1; };
  const lo = pct(.005), hi = pct(.995), mid = pct(.5), mean = sum / n / 255;
  let ev = Math.log2(Math.pow(.97, 2.2) / Math.pow(Math.max(hi, .2), 2.2));
  const lowKey = mean < .3 && hi > .75;                  /* sombre mais avec de vraies lumières : ambiance voulue */
  ev = ev > 0 ? Math.min(ev, lowKey ? .25 : mid > .45 ? .3 : .8) : ev;
  const e = {};
  e.expo = raw ? clamp((prevExpo || 0) + ev / 4, -1, 1) : clamp(ev / 1.6, -.5, .5);
  e.noir = clamp((lo - .02) / .15, -.2, .5); e.con = .1; e.vib = .15;
  e.sh = lowKey ? 0 : mean < .38 ? .2 : mean < .48 ? .08 : 0; e.hl = hi > .985 ? -.25 : 0;
  return e;
}
/* ---------- 🎨 reproduire un style ----------
   1) d'après une photo retouchée : on règle les curseurs pour rapprocher la lumière (répartition des tons), la saturation et la couleur ;
   2) d'après un avant / après de la même photo : on apprend la correction (une courbe par canal + saturation), appliquée ensuite par adjust(). */
const CTRL = 33;                                         /* points de contrôle par canal (tous les 8 niveaux) */
function styleLUT(S){
  const f = S.force == null ? 1 : S.force, out = [];
  for(const ch of ["r", "g", "b"]){
    const p = S[ch], L = new Uint8ClampedArray(256);
    for(let i = 0; i < 256; i++){ const x = Math.min(i / 8, CTRL - 1.0001), j = Math.floor(x), t = x - j, v = (p[j] + (p[j+1] - p[j]) * t) * 255; L[i] = Math.round(i + f * (v - i)); }
    out.push(L);
  }
  return out;
}
const QS = [.02, .1, .25, .4, .5, .6, .75, .9, .98];
/* Signature d'une image (ImageData de quelques centaines de pixels de côté) */
function styleStats(img){
  const a = img.data, H = new Float64Array(257); let n = 0, sr = 0, sg = 0, sb = 0, sc = 0, sl = 0;
  for(let i = 0; i < a.length; i += 4){
    const r = a[i], g = a[i+1], b = a[i+2], l = .2126 * r + .7152 * g + .0722 * b, mx = r > g ? (r > b ? r : b) : (g > b ? g : b), mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const k = Math.floor(l), t = l - k; H[k] += 1 - t; H[k+1] += t;          /* histogramme « continu » : l'optimisation ne bute pas sur des marches */
    n++; sr += r; sg += g; sb += b; sc += mx - mn; sl += l;
  }
  const q = []; let acc = 0, j = 0;
  for(const p of QS){ const want = p * n; while(j < 256 && acc + H[j] < want){ acc += H[j]; j++; } q.push((j + (H[j] ? (want - acc) / H[j] : 0)) / 255); }
  return { q, m: sl / n / 255, sat: sc / n / 255, warm: Math.log((sr + n) / (sb + n)), tint: Math.log((sg + n) / Math.sqrt((sr + n) * (sb + n))) };
}
const FITK = ["expo", "con", "sh", "hl", "noir", "sat", "chaleur", "teinte"];
const QW = [1, 1.5, 2, 2, 2, 2, 2, 1.5, 1];
function styleLoss(s, ref){
  let L = 0; for(let i = 0; i < QS.length; i++){ const d = s.q[i] - ref.q[i]; L += QW[i] * d * d; }
  const dm = s.m - ref.m, ds = (s.sat - ref.sat) * 2, dw = s.warm - ref.warm, dt = (s.tint - ref.tint) * 1.5;
  return L + 4 * dm * dm + 6 * ds * ds + 3 * dw * dw + 3 * dt * dt;
}
/* Photos de contenu très différent : on borne l'écart visé (sinon une scène sombre « copiée » sur une scène claire part à l'extrême). */
function styleCap(s0, ref){
  const lim = (v, v0, d) => clamp(v, v0 - d, v0 + d); let far = 0;
  const t = { q: ref.q.map((v, i) => { const c = lim(v, s0.q[i], .14); far = Math.max(far, Math.abs(v - c)); return c; }), m: lim(ref.m, s0.m, .12), sat: lim(ref.sat, s0.sat, .1), warm: lim(ref.warm, s0.warm, .25), tint: lim(ref.tint, s0.tint, .12) };
  far = Math.max(far, Math.abs(ref.m - t.m), Math.abs(ref.sat - t.sat), Math.abs(ref.warm - t.warm), Math.abs(ref.tint - t.tint));
  t.far = far > .03; return t;
}
/* Curseurs qui rapprochent l'image src (ImageData) de la signature ref. Recherche coordonnée par coordonnée, pas de plus en plus fins. */
function styleFit(src, ref0, keys = FITK){
  const ref = styleCap(styleStats(src), ref0);
  const buf = { data: new Uint8ClampedArray(src.data.length), width: src.width, height: src.height }, base = fresh();
  const cost = adj => { buf.data.set(src.data); adjust(buf, { ...base, adj }); let c = styleLoss(styleStats(buf), ref); for(const k of FITK) c += 2e-4 * adj[k] * adj[k]; return c; };
  let adj = { ...base.adj }, best = cost(adj);
  for(const st of [.3, .15, .08, .04, .02]){
    for(let it = 0; it < 8; it++){
      let imp = false;
      for(const k of keys) for(const sg of [1, -1]){
        const v = clamp(Math.round((adj[k] + sg * st) * 100) / 100, -1, 1); if(v === adj[k]) continue;
        const t = { ...adj, [k]: v }, c = cost(t); if(c < best - 1e-7){ best = c; adj = t; imp = true; break; }
      }
      if(!imp) break;
    }
  }
  return { adj, far: ref.far };
}
/* Correction apprise sur un avant / après. Même cadrage : correspondance pixel à pixel ; sinon, correspondance des histogrammes. */
function learnPair(bef, aft){
  const same = bef.width === aft.width && bef.height === aft.height, A0 = bef.data, B0 = aft.data;
  let corr = 0;
  if(same){   /* corrélation des luminances : la même photo, au même cadrage ? */
    let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
    for(let i = 0; i < A0.length; i += 4){ const x = .3 * A0[i] + .59 * A0[i+1] + .11 * A0[i+2], y = .3 * B0[i] + .59 * B0[i+1] + .11 * B0[i+2]; n++; sa += x; sb += y; saa += x * x; sbb += y * y; sab += x * y; }
    corr = (sab - sa * sb / n) / Math.sqrt(Math.max(1e-9, (saa - sa * sa / n) * (sbb - sb * sb / n)));
  }
  const aligned = same && corr > .85, S = { v: 1, sat: 1, force: 1, exact: aligned };
  const L3 = [];
  for(let c = 0; c < 3; c++){
    const L = new Float64Array(256);
    if(aligned){
      const sum = new Float64Array(256), cnt = new Float64Array(256);
      for(let i = c; i < A0.length; i += 4){ sum[A0[i]] += B0[i]; cnt[A0[i]]++; }
      /* niveaux voisins regroupés (±3) pour lisser le bruit, puis interpolation là où il n'y a pas de données */
      const known = [];
      for(let v = 0; v < 256; v++){ let s = 0, k = 0; for(let d = -3; d <= 3; d++){ const u = v + d; if(u >= 0 && u < 256){ const w = 4 - Math.abs(d); s += sum[u] * w; k += cnt[u] * w; } } if(k >= 12){ L[v] = s / k; known.push(v); } else L[v] = NaN; }
      if(!known.length) for(let v = 0; v < 256; v++) L[v] = v;
      else {
        const f = known[0], l = known[known.length - 1];
        for(let v = 0; v < f; v++) L[v] = Math.max(0, v + L[f] - f);
        for(let v = l + 1; v < 256; v++) L[v] = Math.min(255, v + L[l] - l);
        for(let v = f, prev = f; v <= l; v++){ if(!isNaN(L[v])){ prev = v; continue; } let nx = v; while(isNaN(L[nx])) nx++; L[v] = L[prev] + (L[nx] - L[prev]) * (v - prev) / (nx - prev); }
      }
    } else {
      const ha = new Float64Array(256), hb = new Float64Array(256);
      for(let i = c; i < A0.length; i += 4) ha[A0[i]]++;
      for(let i = c; i < B0.length; i += 4) hb[B0[i]]++;
      const na = A0.length / 4, nb = B0.length / 4; let ca = 0, cb = 0, u = 0;
      for(let v = 0; v < 256; v++){ ca += ha[v]; const want = (ca - ha[v] / 2) / na * nb; while(u < 255 && cb + hb[u] < want){ cb += hb[u]; u++; } L[v] = u + (hb[u] ? clamp((want - cb) / hb[u], 0, 1) : 0); }
    }
    for(let v = 1; v < 256; v++) if(L[v] < L[v-1]) L[v] = L[v-1];        /* courbe croissante */
    L3.push(L);
  }
  ["r", "g", "b"].forEach((ch, c) => { S[ch] = []; for(let j = 0; j < CTRL; j++){ const x = Math.min(255, j * 8); S[ch].push(Math.round(clamp(L3[c][x], 0, 255) / 255 * 1000) / 1000); } });
  /* saturation : ce que les courbes n'expliquent pas */
  const LT = styleLUT(S); let num = 0, den = 0, ca = 0, cp = 0;
  for(let i = 0; i < A0.length; i += 4){
    const r = LT[0][A0[i]], g = LT[1][A0[i+1]], b = LT[2][A0[i+2]], l = .2126 * r + .7152 * g + .0722 * b;
    if(aligned){ const r2 = B0[i], g2 = B0[i+1], b2 = B0[i+2], l2 = .2126 * r2 + .7152 * g2 + .0722 * b2;
      num += (r - l) * (r2 - l2) + (g - l) * (g2 - l2) + (b - l) * (b2 - l2); den += (r - l) * (r - l) + (g - l) * (g - l) + (b - l) * (b - l); }
    else cp += Math.max(r, g, b) - Math.min(r, g, b);
  }
  if(!aligned){ for(let i = 0; i < B0.length; i += 4) ca += Math.max(B0[i], B0[i+1], B0[i+2]) - Math.min(B0[i], B0[i+1], B0[i+2]); num = ca / (B0.length / 4); den = cp / (A0.length / 4); }
  S.sat = Math.round(clamp(den > 1e-6 ? num / den : 1, .5, 1.8) * 100) / 100;
  return S;
}
/* Horizon : orientation des lignes franches (Sobel), proches de l'horizontale ou de la verticale.
   Renvoie l'angle de correction (degrés, sens de P.angle) et une confiance 0..1 ; null si rien de net. */
function horizonAngle(c){
  const s = Math.min(1, 900 / Math.max(c.width, c.height)), w = Math.round(c.width * s), h = Math.round(c.height * s);
  const t = document.createElement("canvas"); t.width = w; t.height = h; const g = t.getContext("2d", { willReadFrequently: true }); g.drawImage(c, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, L = new Float32Array(w * h);
  for(let i = 0, j = 0; j < L.length; i += 4, j++) L[j] = .299 * d[i] + .587 * d[i+1] + .114 * d[i+2];
  const B = 81, hist = new Float32Array(B);                 /* -10°..+10° par pas de 0,25° */
  let total = 0;
  for(let y = 2; y < h - 2; y++) for(let x = 2; x < w - 2; x++){
    const i = y * w + x;
    const gx = L[i-w+1] + 2 * L[i+1] + L[i+w+1] - L[i-w-1] - 2 * L[i-1] - L[i+w-1];
    const gy = L[i+w-1] + 2 * L[i+w] + L[i+w+1] - L[i-w-1] - 2 * L[i-w] - L[i-w+1];
    const m = gx * gx + gy * gy; if(m < 6000) continue;
    total += m;
    let phi = Math.atan2(gy, gx) * 180 / Math.PI - 90;       /* angle de la ligne (y vers le bas) */
    while(phi <= -90) phi += 180; while(phi > 90) phi -= 180;
    let dev = phi; if(phi > 45) dev = phi - 90; else if(phi < -45) dev = phi + 90;
    if(Math.abs(dev) > 10) continue;
    const k = Math.round((dev + 10) * 4); hist[k] += m * (Math.abs(phi) > 45 ? 1.2 : 1);   /* les verticales (façades) comptent un peu plus */
  }
  const sm = hist.map((v, k) => (hist[k-2] || 0) * .5 + (hist[k-1] || 0) + v * 1.5 + (hist[k+1] || 0) + (hist[k+2] || 0) * .5);
  let best = 0; for(let k = 1; k < B; k++) if(sm[k] > sm[best]) best = k;
  const band = sm.reduce((a, b) => a + b, 0) || 1, conf = sm[best] / band * B / 9;     /* pic net = concentré */
  const dev = best / 4 - 10;
  if(total === 0 || conf < 1.4 || Math.abs(dev) < .5 || Math.abs(dev) > 8) return null;
  return { angle: Math.round(-dev * 10) / 10, conf: Math.round(conf * 100) / 100 };
}
/* ---------- ✨ Auto IA : visages, carnations, lumière sur les sujets, recadrage ---------- */
const MP = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0";
const FMODEL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
let FLP = null;
function faceModel(){
  if(!FLP) FLP = (async () => { try{
    const v = await import(MP + "/vision_bundle.mjs"), fs = await v.FilesetResolver.forVisionTasks(MP + "/wasm");
    const opt = d => ({ baseOptions: { modelAssetPath: FMODEL, delegate: d }, runningMode: "IMAGE", numFaces: 10, minFaceDetectionConfidence: .35, minFacePresenceConfidence: .35 });
    try{ return await v.FaceLandmarker.createFromOptions(fs, opt("GPU")); }catch(e){ return await v.FaceLandmarker.createFromOptions(fs, opt("CPU")); }
  }catch(e){ console.warn("visages indisponibles", e); return null; } })();
  return FLP;
}
/* Visages : image entière puis 6 tuiles qui se chevauchent (le détecteur rate les visages petits dans le cadre).
   fin (Portrait) : passe plus serrée pour les groupes et les visages lointains, chacun confirmé en gros plan (une fleur n'est pas un visage). */
async function findFaces(c, fin){
  const fl = await faceModel(); if(!fl) return [];
  const W = c.width, H = c.height, out = [], tile = document.createElement("canvas");
  const rec = (a, b) => { const ix = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)), iy = Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)); return ix * iy / Math.min(a.w * a.h, b.w * b.h); };
  const run = (sx, sy, sw, sh, K) => { const k = K || Math.min(1.6, 900 / Math.max(sw, sh)); tile.width = Math.round(sw * k); tile.height = Math.round(sh * k);
    const tg = tile.getContext("2d"); if(sx < 0 || sy < 0 || sx + sw > W || sy + sh > H){ tg.fillStyle = "#777"; tg.fillRect(0, 0, tile.width, tile.height); }
    tg.drawImage(c, sx, sy, sw, sh, 0, 0, tile.width, tile.height);
    try{ (fl.detect(tile).faceLandmarks || []).forEach(lm => { let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
      lm.forEach(q => { if(q.x < x0) x0 = q.x; if(q.x > x1) x1 = q.x; if(q.y < y0) y0 = q.y; if(q.y > y1) y1 = q.y; });
      const f = { x0: (sx + x0 * sw) / W, y0: (sy + y0 * sh) / H, x1: (sx + x1 * sw) / W, y1: (sy + y1 * sh) / H }; f.w = f.x1 - f.x0; f.h = f.y1 - f.y0; f.lm = lm.map(q => [(sx + q.x * sw) / W, (sy + q.y * sh) / H]);
      if(f.w > .012) out.push(f); }); }catch(e){ console.warn("visages", e); } };
  run(0, 0, W, H);
  const tw = W / 2.4, th = H / 1.7;
  for(let j = 0; j < 2; j++) for(let i = 0; i < 3; i++) run(Math.round(i * (W - tw) / 2), Math.round(j * (H - th)), Math.round(tw), Math.round(th));
  const n0 = out.length;
  if(fin){ const c1 = Math.max(W, H) * .27, nx = Math.max(1, Math.ceil((W - c1) / (c1 * .62)) + 1), ny = Math.max(1, Math.ceil((H - c1) / (c1 * .62)) + 1);
    for(let j = 0; j < ny; j++){ for(let i = 0; i < nx; i++) run(Math.round(nx > 1 ? i * (W - c1) / (nx - 1) : 0), Math.round(ny > 1 ? j * (H - c1) / (ny - 1) : 0), Math.round(Math.min(c1, W)), Math.round(Math.min(c1, H))); await new Promise(r => setTimeout(r)); } }
  if(fin){ const neufs = out.splice(n0), W2 = W, H2 = H;
    for(const f of neufs){ if(out.some(o => rec(o, f) > .35)) continue; const n = out.length, c2 = Math.max(f.w * W2, f.h * H2) * 2.4, x = Math.max(0, Math.min(W2 - c2, (f.x0 + f.x1) / 2 * W2 - c2 / 2)), y = Math.max(0, Math.min(H2 - c2, (f.y0 + f.y1) / 2 * H2 - c2 / 2)); run(x, y, Math.min(c2, W2), Math.min(c2, H2), 320 / c2);
      const v = out.splice(n).find(o => rec(o, f) > .5); if(v) out.push(v); } }
  const iou = (a, b) => { const ix = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)), iy = Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)), I = ix * iy; return I / Math.min(a.w * a.h, b.w * b.h); };
  const keep = []; out.sort((a, b) => b.w * b.h - a.w * a.h).forEach(f => { if(!keep.some(k => iou(k, f) > .35)) keep.push(f); });
  /* second détecteur (celui de « Où j'apparais ») : il voit les visages tournés ; chacun est repris en gros plan à plusieurs tailles.
     Vrai profil, sans repères possibles : gardé seulement s'il est net et assez grand, pour la peau seule (f.profil). Sans connexion : résultat d'avant. */
  if(fin){ let D = []; try{ D = await (await import("./visages.js?v=6")).reperer(c); }catch(e){ console.warn("second détecteur", e); }
    const q = 1600 / Math.max(W, H);
    for(const d of D){ const [a, b, e, g] = d.b, w = e - a, h = g - b, cx = (a + e) / 2, cy = (b + g) / 2, m = Math.max(w, h); if(w * q < 32) continue;
      if(keep.some(f => cx / W > f.x0 && cx / W < f.x1 && cy / H > f.y0 && cy / H < f.y1)) continue;
      const boite = { x0: a / W, y0: b / H, x1: e / W, y1: g / H, w: w / W, h: h / H }, n = out.length; let v = null;
      for(const [z, t] of [[1.5, 448], [2, 320], [2.6, 448], [1.5, 256], [3.2, 640]]){ const k = m * z; run(cx - k / 2, cy - k / 2, k, k, t / k);
        v = out.splice(n).find(f => rec(f, boite) > .5 && f.w < boite.w * 1.8 && f.w > boite.w * .55 && f.h < boite.h * 1.6); if(v) break; }
      if(!v && d.s >= .78 && w * q >= 45) v = Object.assign(boite, { profil: d.p.map(p => [p[0] / W, p[1] / H]) });
      if(v && !keep.some(k => iou(k, v) > .35)) keep.push(v);
      await new Promise(r => setTimeout(r)); }
    keep.sort((a, b) => b.w * b.h - a.w * a.h); }
  return keep;
}
/* Moyenne linéaire de la peau (centre des joues) des visages, pondérée par leur taille. */
function skinStats(c, faces){
  const g = c.getContext("2d", { willReadFrequently: true }), W = c.width, H = c.height, d = g.getImageData(0, 0, W, H).data, lin = v => Math.pow(v / 255, 2.2);
  let R = 0, G = 0, B = 0, n = 0;
  faces.slice(0, 6).forEach(f => { const wt = f.w * f.h;
    for(let y = Math.round((f.y0 + f.h * .42) * H); y < (f.y0 + f.h * .78) * H; y++) for(let x = Math.round((f.x0 + f.w * .22) * W); x < (f.x1 - f.w * .22) * W; x++){
      const i = (y * W + x) * 4, l = .3 * d[i] + .59 * d[i+1] + .11 * d[i+2]; if(l < 12 || l > 248) continue;
      R += lin(d[i]) * wt; G += lin(d[i+1]) * wt; B += lin(d[i+2]) * wt; n += wt; } });
  return n ? { R: R / n, G: G / n, B: B / n } : null;
}
/* Recadrage : sujets sur le tiers supérieur, même format que la photo, jamais moins de 62 % de chaque côté. */
function smartCrop(faces){
  if(!faces.length) return null;
  const big = faces[0].w * faces[0].h, F = faces.filter(f => f.w * f.h > big * .18);
  let x0 = 1, y0 = 1, x1 = 0, y1 = 0, cx = 0, cy = 0, tw = 0;
  F.forEach(f => { x0 = Math.min(x0, f.x0); y0 = Math.min(y0, f.y0); x1 = Math.max(x1, f.x1); y1 = Math.max(y1, f.y1); const wt = f.w * f.h; cx += (f.x0 + f.x1) / 2 * wt; cy += (f.y0 + f.y1) / 2 * wt; tw += wt; });
  cx /= tw; cy /= tw;
  const s = clamp(Math.max((x1 - x0) / .7, (y1 - y0 + faces[0].h * 2) / .8, .62), .62, .95);
  if(s > .93) return null;
  const x = clamp(cx - s / 2, 0, 1 - s), y = clamp(cy - s * .36, 0, 1 - s);
  return { x, y, w: s, h: s };
}
/* Trois propositions à partir du négatif développé « neutre » (canvas sRGB, horizon déjà redressé). */
async function iaProposals(t, P0){
  const sm = document.createElement("canvas"), k = 200 / Math.max(t.width, t.height); sm.width = Math.round(t.width * k); sm.height = Math.round(t.height * k);
  sm.getContext("2d").drawImage(t, 0, 0, sm.width, sm.height);
  const base = autoAdj(sm, true, 0), faces = await findFaces(t), info = { faces: faces.length };
  const A0 = { ...P0.adj, ...base, net: .15 }, lights = [];
  const sk0 = faces.length ? skinStats(t, faces) : null, inv = y => y / (1.25 - .25 * Math.min(y, .999)) / 2;   /* retour au signal du négatif (t : gain ×2 + courbe douce) */
  const sk = sk0 && { R: inv(sk0.R), G: inv(sk0.G), B: inv(sk0.B) };
  if(sk && sk.G > 1e-4){
    /* carnations : rapprocher la peau d'un ton chair neutre, à moitié seulement sous des éclairages colorés (ambiance gardée) */
    const rb = Math.log2(sk.R / sk.B), gn = Math.log2(sk.G / Math.sqrt(sk.R * sk.B)), tRB = 1.0, tGN = -.3;
    const s = Math.abs(rb - tRB) > 1.2 || Math.abs(gn - tGN) > .3 ? .3 : .5;
    A0.chaleur = clamp((tRB - rb) / 1.2 * s, -.4, .4); A0.teinte = clamp((gn - tGN) / .3 * s, -.25, .25);
    info.peau = { chaleur: Math.round(A0.chaleur * 100), teinte: Math.round(A0.teinte * 100) };
    /* exposition des visages : cible ≈ 55 % en sRGB ; une partie en global, le reste en lumière locale */
    const gr = Math.pow(2, A0.chaleur * .6), gb = Math.pow(2, -A0.chaleur * .6), gg = Math.pow(2, -A0.teinte * .3);
    const Y = .2126 * sk.R * gr + .7152 * sk.G * gg + .0722 * sk.B * gb;
    const need = Math.log2(.219 / Math.max(Y, 1e-4)) - 1, dEV = (need - base.expo * 4);
    const glob = dEV > 0 ? Math.min(dEV, .6) : Math.max(dEV, -.7);
    A0.expo = clamp(base.expo + glob / 4, -1, 1);
    const rest = dEV - glob;
    if(rest > .15) faces.slice(0, 6).forEach(f => { if(f.w * f.h < faces[0].w * faces[0].h * .15) return;
      lights.push({ x: (f.x0 + f.x1) / 2, y: (f.y0 + f.y1) / 2 + f.h * .15, r: Math.max(f.w, f.h) * .9 / Math.SQRT2, k: Math.min(1, Math.pow(2, rest * .8) - 1) }); });
    info.ev = Math.round(dEV * 10) / 10;
  }
  const crop = smartCrop(faces), mk = (adj, cr, lt) => ({ ...P0, adj: { ...P0.adj, ...adj }, crop: cr || { x: 0, y: 0, w: 1, h: 1 }, aspect: cr ? "original" : "libre", lights: lt });
  const naturel = mk(A0, null, lights), recadre = mk(A0, crop, lights);
  const eclat = mk({ ...A0, vib: (A0.vib || 0) + .18, con: (A0.con || 0) + .08, sh: (A0.sh || 0) + .12, sat: .06, chaleur: (A0.chaleur || 0) + .06 }, crop, lights);
  return { props: [["naturel", "Naturel", naturel], ["recadre", crop ? "Recadré" : "Naturel +", crop ? recadre : mk({ ...A0, con: (A0.con || 0) + .05 }, null, lights)], ["eclat", "Éclatant", eclat]], info };
}
/* Comparaison sans rien enregistrer : ✨ Auto actuel et les 3 propositions IA, en aperçu (≈ 1000 px). */
export async function compareRaw(raw, opts = {}){
  const dd = await decodeRaw(await fetchBuf(raw.id), true), pv = shrinkLin(dd.data, dd.w, dd.h, 1000), pd = shrinkLin(dd.data, dd.w, dd.h, 2000); dd.data = null;
  const P = fresh(); P.ratio0 = pv.w / pv.h;
  const pc = rawStage(pv.data, pv.w, pv.h, {});
  if(opts.horizon !== false){ const hz = horizonAngle(pc); if(hz) P.angle = hz.angle; }
  const t = cropCanvas(drawGeo(pc, P, 1), P), td = cropCanvas(drawGeo(rawStage(pd.data, pd.w, pd.h, {}), P, 1), P);
  const render = Q => renderFull(rawStage(pv.data, pv.w, pv.h, effAdj(Q)), adjPart(Q, true), true);
  const sm = document.createElement("canvas"), k = 200 / Math.max(t.width, t.height); sm.width = Math.round(t.width * k); sm.height = Math.round(t.height * k); sm.getContext("2d").drawImage(t, 0, 0, sm.width, sm.height);
  const v1 = { ...P, adj: { ...P.adj, ...autoAdj(sm, true, 0) } };
  const ia = await iaProposals(td, P);
  return { v1: render(v1), props: ia.props.map(([id, label, Q]) => ({ id, label, c: render(Q) })), info: ia.info };
}

/* Développement complet d'un négatif, sans interface (tri : développement par lot).
   opts : { auto, horizon }. Renvoie la photo pleine définition + la « recette » (réglages) gardée avec le fichier. */
/* téléchargement d'un négatif, pour l'anticiper pendant le développement du précédent */
export const fetchRaw = id => fetchBuf(id);
export async function developRaw(raw, opts = {}){
  const buf = opts.buf ? await opts.buf : await fetchBuf(raw.id);
  let dd; try{ dd = await decodeRaw(buf.slice(0), false); }catch(err){ console.warn("pleine définition impossible, demi-définition", err); dd = await decodeRaw(buf, true); }
  const P = fresh(); P.ratio0 = dd.w / dd.h;
  const pv = shrinkLin(dd.data, dd.w, dd.h, 1200), pc = rawStage(pv.data, pv.w, pv.h, {});
  let hz = null;
  if(opts.horizon){ hz = horizonAngle(pc); if(hz) P.angle = hz.angle; }
  let iaInfo = null;
  if(opts.ia){ const pd = shrinkLin(dd.data, dd.w, dd.h, 2000), t = cropCanvas(drawGeo(rawStage(pd.data, pd.w, pd.h, {}), P, 1), P), r = await iaProposals(t, P), pr = r.props.find(x => x[0] === opts.ia) || r.props[0];
    Object.assign(P, pr[2]); iaInfo = { ...r.info, prop: pr[1] }; }
  else if(opts.auto){ const t = cropCanvas(drawGeo(pc, P, 1), P), sc = 200 / Math.max(t.width, t.height), sm = document.createElement("canvas");
    sm.width = Math.round(t.width * sc); sm.height = Math.round(t.height * sc); sm.getContext("2d").drawImage(t, 0, 0, sm.width, sm.height);
    Object.assign(P.adj, autoAdj(sm, true, 0)); }
  const sc = Math.min(1, Math.sqrt(MAX_PX / (dd.w * dd.h)));
  const base = rawStage(dd.data, dd.w, dd.h, effAdj(P), Math.round(dd.w * sc), Math.round(dd.h * sc)); dd.data = null;
  const c = renderFull(base, adjPart(P, true), true), blob = await encode(c, new Uint8Array([0xFF, 0xD8, 0xFF, 0xD9]).buffer);
  const pvOut = document.createElement("canvas"), ps = 1200 / Math.max(c.width, c.height); pvOut.width = Math.round(c.width * ps); pvOut.height = Math.round(c.height * ps); pvOut.getContext("2d").drawImage(c, 0, 0, pvOut.width, pvOut.height);
  const preview = { blob: await new Promise(r => pvOut.toBlob(r, "image/jpeg", .88)), w: pvOut.width, h: pvOut.height };
  return { blob, data: await b64(blob), w: c.width, h: c.height, preview, P, horizon: hz,
    recette: { v: 1, raw: raw.id, auto: !!(opts.auto || opts.ia), ia: iaInfo, P: { adj: P.adj, filtre: P.filtre, rot: 0, flip: false, angle: P.angle, crop: P.crop, aspect: P.aspect || "libre", lights: P.lights || [] } },
    ops: (iaInfo ? "✨ Auto IA " + iaInfo.prop : opts.auto ? "✨ Auto" : "neutre") + (hz ? " · horizon " + (hz.angle > 0 ? "+" : "") + hz.angle + "°" : "") + " — développement par lot depuis le négatif " + raw.name };
}
const pickRaw = p => { const ex = A().rawFor && A().rawFor(p); if(ex) return ex; return pickRaw0(p); };
const pickRaw0 = p => { const r = p.raws || []; if(!r.length) return null; const base = p.name.replace(/\.[^.]+$/, "").toLowerCase(); return r.find(x => x.name.replace(/\.[^.]+$/, "").toLowerCase() === base) || r[0]; };

/* ---------- interface ---------- */
/* styles mémorisés sur l'appareil (🎨) */
const STYK = "ed_styles";
function getStyles(){ try{ const l = JSON.parse(localStorage.getItem(STYK) || "[]"); return Array.isArray(l) ? l.filter(x => x && x.nom && (x.st || x.courbe)) : []; }catch(e){ return []; } }
function putStyle(o){ const l = getStyles().filter(x => x.nom !== o.nom); l.unshift(o); try{ localStorage.setItem(STYK, JSON.stringify(l.slice(0, 12))); }catch(e){} }
function delStyle(nom){ try{ localStorage.setItem(STYK, JSON.stringify(getStyles().filter(x => x.nom !== nom))); }catch(e){} }
/* « Avant » : retrouve dans l'image du négatif (n) le cadrage de la photo (p), même recadrée ; renvoie la partie correspondante, ou null si le cadrage n'est pas retrouvé */
function caleSur(n, p){
  const gris = (c, w, h, x = 0, y = 0, sw = c.width, sh = c.height) => { const t = document.createElement("canvas"); t.width = w; t.height = h; const g = t.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(c, x, y, sw, sh, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, o = new Float32Array(w * h); for(let i = 0; i < o.length; i++) o[i] = Math.sqrt(.3 * d[i*4] + .59 * d[i*4+1] + .11 * d[i*4+2]); return o; };
  const L = 72, q = L / Math.max(n.width, n.height), W = Math.round(n.width * q), H = Math.round(n.height * q), N = gris(n, W, H), r = p.width / p.height;
  const pleine = Math.min(W, H * r), ressemble = (w, h, P, x, y) => { let a = 0, b = 0, c = 0, d = 0, e = 0; const k = w * h; for(let j = 0; j < h; j++) for(let i = 0; i < w; i++){ const u = N[(y + j) * W + x + i], v = P[j * w + i]; a += u; b += v; c += u * u; d += v * v; e += u * v; } const s = (c - a * a / k) * (d - b * b / k); return s > 0 ? (e - a * b / k) / Math.sqrt(s) : 0; };
  let m = { s: -1 }, vu = 0;
  for(let w = Math.round(pleine); w >= pleine * .4 && w > 12; w--){ const h = Math.min(H, Math.round(w / r)); if(h < 10 || h === vu && w < pleine * .5) continue; vu = h; const P = gris(p, w, h); for(let y = 0; y + h <= H; y++) for(let x = 0; x + w <= W; x++){ const s = ressemble(w, h, P, x, y); if(s > m.s) m = { s, x, y, w, h }; } }
  if(m.s < .75) return null;
  if(Math.abs(r / (n.width / n.height) - 1) < .02 && m.w >= pleine - 1.5) return { x: 0, y: 0, w: 1, h: 1, s: m.s };
  /* affinage : même recherche, plus fine, autour du résultat */
  const Z = 4, q2 = q * Z, W2 = Math.round(n.width * q2), H2 = Math.round(n.height * q2), N2 = gris(n, W2, H2); let f = { s: -1 };
  for(let w = Math.max(20, (m.w - 1) * Z); w <= Math.min(W2, (m.w + 1) * Z); w++){ const h = Math.round(w / r); if(h > H2) continue; const P = gris(p, w, h);
    for(let y = Math.max(0, (m.y - 1) * Z); y <= Math.min(H2 - h, (m.y + 2) * Z); y++) for(let x = Math.max(0, (m.x - 1) * Z); x <= Math.min(W2 - w, (m.x + 2) * Z); x++){ let a = 0, b = 0, c = 0, d = 0, e = 0, k = 0; for(let j = 0; j < h; j += 3) for(let i = j % 2; i < w; i += 3){ const u = N2[(y + j) * W2 + x + i], v = P[j * w + i]; a += u; b += v; c += u * u; d += v * v; e += u * v; k++; } const t = (c - a * a / k) * (d - b * b / k), s = t > 0 ? (e - a * b / k) / Math.sqrt(t) : 0; if(s > f.s) f = { s, x, y, w, h }; } }
  return f.s < .7 ? null : { x: f.x / W2, y: f.y / H2, w: f.w / W2, h: f.h / H2, s: f.s };
}
/* Photo (de l'album, de l'historique ou de l'appareil) réduite dans un canvas */
async function srcCanvas(src, max){
  let blob = src.file;
  if(!blob){ const buf = await A().fetchFile(src.hist ? src.id : A().rid(src.id), true); blob = new Blob([buf], { type: "image/jpeg" }); }
  let im, url = "";
  try{ im = await createImageBitmap(blob); }
  catch(e){ url = URL.createObjectURL(blob); im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("format d'image non reconnu")); i.src = url; }); }
  const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(im, 0, 0, c.width, c.height);
  try{ im.close && im.close(); }catch(e){} if(url) URL.revokeObjectURL(url);
  return c;
}
function shrinkTo(c, W, H){ const o = document.createElement("canvas"); o.width = W; o.height = H; const g = o.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(c, 0, 0, W, H); return g.getImageData(0, 0, W, H); }
const smallData = (c, max) => { const k = Math.min(1, max / Math.max(c.width, c.height)); return shrinkTo(c, Math.max(1, Math.round(c.width * k)), Math.max(1, Math.round(c.height * k))); };
/* Avant / après : même taille quand les proportions sont les mêmes (correspondance pixel à pixel possible) */
function learnFrom(cb, ca){
  const rb = cb.width / cb.height, ra = ca.width / ca.height;
  if(Math.abs(rb / ra - 1) < .02){ const W = Math.min(300, cb.width, ca.width), H = Math.max(1, Math.round(W / rb)); return learnPair(shrinkTo(cb, W, H), shrinkTo(ca, W, H)); }
  return learnPair(smallData(cb, 300), smallData(ca, 300));
}

let ED = null;
const CSS = `
#ed{position:fixed;inset:0;z-index:300000;background:#0e0e0f;color:#f2f2f2;display:grid;grid-template-rows:auto 1fr auto auto;grid-template-columns:minmax(0,1fr);font:15px Jost,system-ui,sans-serif;user-select:none;-webkit-user-select:none}
#ed button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
#ed .top{display:flex;align-items:center;gap:8px;padding:max(10px,env(safe-area-inset-top)) 12px 8px;overflow-x:auto;scrollbar-width:none}
#ed .top::-webkit-scrollbar{display:none}
#ed .top>*{flex-shrink:0}
#ed .pill{background:rgba(255,255,255,.12);border-radius:999px;padding:8px 16px}
#ed .pill:disabled{opacity:.35}
#ed .pill.on{background:#fff;color:#111}
#ed .ok{background:#ffd27a;color:#111;font-weight:600}
#ed .ic{width:40px;height:40px;border-radius:50%;background:rgba(255,255,255,.1);display:grid;place-items:center;font-size:18px}
#ed .ic:disabled{opacity:.3}
#ed .sp{flex:1}
#ed .stage{position:relative;overflow:hidden;touch-action:none;min-height:0}
#ed .stage img.avant{position:absolute;inset:0;margin:auto;max-width:calc(100% - 8px);max-height:calc(100% - 8px);display:block;pointer-events:none}
#ed .stage img.avant~.msg{place-items:end center;color:#fff;text-shadow:0 1px 4px #000,0 0 2px #000}
#ed .row.mil>:first-child{margin-left:auto}#ed .row.mil>:last-child{margin-right:auto}   /* centré, sans couper le début quand ça déborde */
#ed .rond{position:absolute;left:0;top:0;border-radius:50%;border:2px solid #fff;background:rgba(255,70,90,.28);box-shadow:0 0 0 1.5px rgba(0,0,0,.6),inset 0 0 0 1px rgba(0,0,0,.45);pointer-events:none;opacity:0;transition:opacity .3s;box-sizing:border-box;z-index:2}
#ed .rond.on{opacity:1;transition:none}
#ed .stage canvas{position:absolute;inset:0;margin:auto;max-width:calc(100% - 8px);max-height:calc(100% - 8px);display:block;-webkit-touch-callout:none;-webkit-user-select:none}
#ed .msg{position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:20px;color:#ccc;pointer-events:none}
#ed .tag{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);background:rgba(0,0,0,.55);padding:4px 10px;border-radius:6px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;pointer-events:none}
#ed .tools{padding:8px 0 4px;min-height:132px}
@media(max-height:500px) and (orientation:landscape){#ed .tools:has(.zones){display:flex;flex-wrap:wrap;align-items:center;min-height:0;padding:4px 0 0}#ed .tools:has(.zones)>*{flex:1 1 300px;min-width:0;margin:0}#ed .tools:has(.zones)>.row:not(.zones){order:-1;flex:0 0 100%}#ed .tools:has(.zones)>.zones{flex:0 0 auto;max-width:56%}#ed .tools:has(.zones) .tb span{white-space:nowrap}}   /* téléphone couché : zone et curseur sur la même ligne, la photo garde sa place */
#ed .row{display:flex;gap:10px;overflow-x:auto;padding:4px 14px;scrollbar-width:none;align-items:center}
#ed .row::-webkit-scrollbar{display:none}
#ed .tb{flex:0 0 auto;display:flex;flex-direction:column;align-items:center;gap:4px;width:64px;font-size:11px;color:#bbb}
#ed .tb i{font-style:normal;width:48px;height:48px;border-radius:50%;border:1.5px solid rgba(255,255,255,.3);display:grid;place-items:center;font-size:19px;position:relative}
#ed .tb.on i{border-color:#ffd27a;color:#ffd27a}
#ed .tb.set i::after{content:"";position:absolute;bottom:-3px;width:5px;height:5px;border-radius:50%;background:#ffd27a}
#ed .tb.on{color:#fff}
#ed .sl{display:flex;align-items:center;gap:10px;padding:6px 18px}
#ed .sl input{flex:1;accent-color:#ffd27a}
#ed .sl b{width:44px;text-align:right;font-weight:500;font-variant-numeric:tabular-nums}
#ed .chip{flex:0 0 auto;padding:6px 12px;border-radius:999px;font-size:13px;letter-spacing:.04em;color:#ccc}
#ed .chip.on{background:rgba(255,255,255,.18);color:#fff}
#ed .ft{flex:0 0 auto;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:11px;color:#bbb}
#ed .ft canvas{width:62px;height:62px;object-fit:cover;border-radius:8px;border:2px solid transparent}
#ed .ft .plus{width:62px;height:62px;border-radius:8px;border:1px dashed #777;display:grid;place-items:center;font:24px system-ui;color:#ddd}
#ed .bd-d{-webkit-mask-image:linear-gradient(to left,transparent,#000 44px);mask-image:linear-gradient(to left,transparent,#000 44px)}#ed .bd-g{-webkit-mask-image:linear-gradient(to right,transparent,#000 44px);mask-image:linear-gradient(to right,transparent,#000 44px)}#ed .bd-g.bd-d{-webkit-mask-image:linear-gradient(to right,transparent,#000 44px,#000 calc(100% - 44px),transparent);mask-image:linear-gradient(to right,transparent,#000 44px,#000 calc(100% - 44px),transparent)}
#ed .ver{position:absolute;left:8px;top:6px;z-index:2;font-size:10px;line-height:1;color:#fff;opacity:.45;text-shadow:0 0 3px #000;pointer-events:none}
#ed .rap{align-items:flex-start}#ed .rap .tb{width:74px;line-height:1.25}
@media (min-width:560px){#ed .rap{justify-content:center}}
#ed .ft.on canvas{border-color:#ffd27a}#ed .ft.on{color:#fff}
#ed .tabs{display:flex;justify-content:center;gap:6px;padding:6px 0 max(10px,env(safe-area-inset-bottom))}
#ed .tab{padding:8px 16px;border-radius:999px;color:#aaa;font-size:14px}
/* téléphone : tout le bandeau tient à l'écran ; « Enregistrer » reste collé à droite quoi qu'il arrive */
@media (max-width:480px){
#ed .top{gap:3px;padding-left:6px;padding-right:6px}
#ed .top .sp{display:none}
#ed .top .ic{width:31px;height:38px;border-radius:12px;font-size:15px}
#ed .top .pill{height:38px;padding:0 6px;border-radius:12px;font-size:12.5px;letter-spacing:0;white-space:nowrap}
#ed .top [data-a="close"]{width:34px;padding:0;font-size:0}
#ed .top [data-a="close"]::before{content:"✕";font-size:15px}
#ed .top [data-a="save"]{position:sticky;right:0;margin-left:auto;font-weight:600;box-shadow:0 0 0 3px #0e0e0f}
#ed .top [data-a="save"]:disabled{opacity:1;background:#2b2b2b;color:#8a8a8a}
}
@media (max-width:480px){#ed .tabs{gap:2px}#ed .tab{padding:8px 7px;font-size:13px}}
#ed .tab.on{color:#fff;background:rgba(255,255,255,.12)}
#ed .dlg{position:absolute;inset:0;background:rgba(0,0,0,.6);display:grid;place-items:center;z-index:5}
#ed .box{background:#1c1c1e;border-radius:16px;padding:20px;width:min(440px,92vw);max-height:86vh;overflow:auto}
#ed .box h3{margin:0 0 12px;font-weight:500;font-size:19px}
#ed .box label{display:flex;gap:10px;align-items:flex-start;padding:8px 0;line-height:1.35}
#ed .box input[type=text]{width:100%;padding:9px 10px;border-radius:8px;border:1px solid #444;background:#111;color:#fff;font:inherit}
#ed .box small{color:#999;display:block;margin-top:2px}
#ed .acts{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}
#ed .hist{display:flex;gap:10px;align-items:center;padding:8px 0;border-top:1px solid #2c2c2e}
#ed .hist img{width:64px;height:64px;object-fit:cover;border-radius:6px;background:#333}
#ed .hist div{flex:1;font-size:13px;line-height:1.35}
#ed .seg{display:flex;gap:6px;margin:0 0 10px}
#ed .seg button{flex:1;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.08);font-size:13.5px;line-height:1.25}
#ed .seg button.on{background:#ffd27a;color:#111;font-weight:600}
#ed .hint{margin:0 0 10px;color:#aaa;font-size:13px;line-height:1.4}
#ed .slots{display:flex;gap:10px}
#ed .slot{flex:1;min-width:0;background:#111;border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:6px;align-items:center;text-align:center;font-size:13px}
#ed .slot .im{width:100%;aspect-ratio:3/2;border-radius:6px;background:#2a2a2c center/contain no-repeat;display:grid;place-items:center;color:#777;font-size:12px}
#ed .slot .nm{color:#999;font-size:11.5px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#ed .slot .bt{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}
#ed .slot .bt button{padding:5px 10px;border-radius:999px;background:rgba(255,255,255,.12);font-size:12.5px}
#ed .slot .bt button:disabled{opacity:.35}
#ed .mem{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}
#ed .mem span{display:inline-flex;align-items:center;gap:4px;background:rgba(255,255,255,.1);border-radius:999px;padding:3px 4px 3px 12px;font-size:13px}
#ed .mem span button{padding:4px 2px}
#ed .mem span button.x{width:24px;height:24px;border-radius:50%;background:rgba(255,255,255,.12);font-size:12px;padding:0}
#ed .pick{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:4px;max-height:52vh;overflow:auto;margin-top:8px}
#ed .pick img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:4px;cursor:pointer;background:#2a2a2c}
#ed .box select{width:100%;padding:8px;border-radius:8px;background:#111;color:#fff;border:1px solid #444;font:inherit}
`;
function el(tag, attrs = {}, kids = []){ const e = document.createElement(tag); for(const k in attrs){ if(k === "on") for(const ev in attrs.on) e.addEventListener(ev, attrs.on[ev]); else if(k === "text") e.textContent = attrs[k]; else if(k === "html") e.innerHTML = attrs[k]; else e.setAttribute(k, attrs[k]); } kids.forEach(c => c && e.appendChild(c)); return e; }

export async function openEditor(photo){
  if(ED) return;
  if(!$e("edcss")){ const s = el("style", { id: "edcss" }); s.textContent = CSS; document.head.appendChild(s); }
  const root = el("div", { id: "ed", role: "dialog", "aria-label": "Modifier la photo" });
  root.innerHTML = `<div class="top">
      <button class="pill" data-a="close" title="Annuler et fermer" aria-label="Annuler et fermer">Annuler</button>
      <button class="ic" data-a="undo" title="Annuler la dernière action" aria-label="Annuler la dernière action">↶</button>
      <button class="ic" data-a="redo" title="Rétablir" aria-label="Rétablir">↷</button>
      <span class="sp"></span>
      <button class="pill" data-a="auto" title="Amélioration automatique">✨ Auto</button>
      <button class="ic" data-a="copy" title="Copier les réglages (pour les coller ensuite sur d'autres photos de la galerie)" aria-label="Copier les réglages">📋</button>
      <button class="pill" data-a="raw" title="Retoucher à partir du négatif (RAW) : plus de marge sur l'exposition, les hautes lumières et la balance des blancs" hidden>RAW</button>
      <button class="ic" data-a="hist" title="Historique des versions" aria-label="Historique des versions" hidden>🕘</button>
      <span class="sp"></span>
      <button class="pill ok" data-a="save" disabled>Enregistrer</button>
    </div>
    <div class="stage"><canvas></canvas><div class="msg">Chargement de la photo en pleine définition…</div><div class="tag" hidden></div><div class="rond" aria-hidden="true"></div><span class="ver" title="Version de l'éditeur">v${A().EDV || ""}</span></div>
    <div class="tools"></div>
    <div class="tabs"><button class="tab" data-t="rap" title="Actions rapides">⚡ Rapide</button><button class="tab on" data-t="adj">Ajuster</button><button class="tab" data-t="flt" title="Prédéfinis par thème">Filtres</button><button class="tab" data-t="crop">Recadrer</button><button class="tab" data-t="flou" title="Profondeur de champ : flouter l'arrière-plan">Profondeur</button></div>`;
  document.body.appendChild(root); document.body.style.overflow = "hidden";
  const q = s => root.querySelector(s), stage = q(".stage"), cv = q(".stage canvas"), msg = q(".msg"), tag = q(".tag"), tools = q(".tools");
  const isAdmin = A().BO.role === "admin";
  const zonesOk = !!A().BO.role;   /* zones et changement de fond : Alexis et clients, pas les invités */
  if(isAdmin) q('[data-a="hist"]').hidden = false;

  ED = { P: fresh(), undo: [], redo: [], tab: "adj", tool: "expo", photo, cmp: false };
  const close = () => { MORCEAUX.clear(); GROUPES.clear(); if(GIA) GIA.ferme(); root.remove(); document.body.style.overflow = ""; removeEventListener("keydown", onKey); ED = null; };
  const onKey = e => { if(e.key === "Escape" && !q(".dlg")) tryClose(); if((e.metaKey || e.ctrlKey) && e.key === "z"){ e.preventDefault(); e.shiftKey ? redo() : undo(); } };
  addEventListener("keydown", onKey);
  /* rangées qui défilent : le bord s'estompe du côté où il reste des boutons */
  const bords = n => { const m = n.scrollWidth - n.clientWidth; n.classList.toggle("bd-g", m > 4 && n.scrollLeft > 4); n.classList.toggle("bd-d", m > 4 && n.scrollLeft < m - 4); };
  let bdR = 0; const tousBords = () => { if(!bdR) bdR = requestAnimationFrame(() => { bdR = 0; root.querySelectorAll(".row,.top").forEach(bords); }); };
  root.addEventListener("scroll", e => { if(e.target.matches && e.target.matches(".row,.top")) bords(e.target); }, true);
  new MutationObserver(tousBords).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] }); new ResizeObserver(tousBords).observe(root); tousBords();
  const dirty = () => geoChanged(ED.P) || adjChanged(ED.P) || isRaw() || flouOn(ED.P) || gommeOn(ED.P) || visageOn(ED.P);
  const tryClose = () => { const mod = ED.openP ? JSON.stringify({ ...ED.P, carte: undefined, gens: undefined, masques: sansZone(ED.P.masques) || undefined, flou: flouOn(ED.P) ? ED.P.flou : undefined }) !== ED.openP : true; if(mod && dirty() && !confirm("Abandonner les modifications ?")) return; close(); };

  /* Négatif ouvert directement (onglet Négatifs) : l'aperçu intégré sert d'« Avant », la photo couleur du même nom (si elle existe) est la cible */
  const rawDirect = A().isRawName(photo.name), target = rawDirect ? A().colourFor(photo) : photo;
  /* la photo s'affiche tout de suite, en attendant le fichier complet */
  let avant = null; if(!rawDirect && !A().OVRB.get(photo.id)){ avant = new Image(); avant.className = "avant"; avant.alt = ""; const a = avant; a.onload = () => { if(avant === a && ED) stage.insertBefore(a, msg); }; a.src = A().thumb(photo.id, 1600); }
  const finAvant = () => { if(avant){ avant.onload = null; avant.remove(); avant.src = ""; avant = null; } };
  let full;
  try{
    if(rawDirect){ const pv = await A().rawPreview(photo.id, true); full = { buf: new Uint8Array([0xFF, 0xD8, 0xFF, 0xD9]).buffer, bmp: await createImageBitmap(pv.blob) }; }
    else full = await loadFull(photo.id);
  }
  catch(e){ finAvant(); msg.textContent = "La photo n'a pas pu être chargée."; console.error(e); q('[data-a="close"]').onclick = close; return; }
  const W0 = full.bmp.width, H0 = full.bmp.height;
  ED.P.ratio0 = W0 / H0;
  const PV = Math.min(1, (IOS ? 1400 : 1800) / Math.max(W0, H0));
  let pvSrc = document.createElement("canvas"); pvSrc.width = Math.round(W0 * PV); pvSrc.height = Math.round(H0 * PV);
  pvSrc.getContext("2d").drawImage(full.bmp, 0, 0, pvSrc.width, pvSrc.height);
  const jpgPv = pvSrc;                               /* « Avant » = la photo telle qu'elle est dans l'album */
  const rawFile = rawDirect ? photo : pickRaw(photo); let RAW = null, rawKey = "";
  /* « Avant » (appui long) : toujours le négatif, quel que soit le nombre d'enregistrements ; sans négatif, la première version gardée ; sinon la photo ouverte */
  const AV = { p: null, img: null, nom: "" }, moiA = ED;
  const chercheAvant = () => AV.p || (AV.p = (async () => { const ALB = A(), inf = (ALB.gedInfo && ALB.gedInfo(photo)) || {}, conn = !!ALB.BO.role;
    if(rawDirect) return;
    const nu = async id => { const r = await ALB.rawPreview(id, true), b = await createImageBitmap(r.blob), c = document.createElement("canvas"); c.width = b.width; c.height = b.height; c.getContext("2d").drawImage(b, 0, 0); return c; };
    const src = inf.copieDe && ALB.PH.get(inf.copieDe), neg = conn && ((src && ALB.rawFor && ALB.rawFor(src)) || rawFile);
    if(neg) try{ const c = await nu(neg.id), k = caleSur(c, jpgPv); AV.brut = c;
      if(k && (k.w < 1 || k.h < 1)){ const d = document.createElement("canvas"); d.width = Math.max(1, Math.round(k.w * c.width)); d.height = Math.max(1, Math.round(k.h * c.height)); d.getContext("2d").drawImage(c, k.x * c.width, k.y * c.height, k.w * c.width, k.h * c.height, 0, 0, d.width, d.height); AV.img = d; } else AV.img = c;
      AV.nom = "Avant · négatif"; return; }catch(e){ console.warn("avant : négatif", e); }
    if(src) try{ AV.img = await srcCanvas({ id: src.id }, 1600); AV.nom = "Avant · photo d'origine"; return; }catch(e){ console.warn("avant : origine", e); }
    if(isAdmin && (inf.retouche || inf.precedent)) try{ const j = await ALB.boCall({ action: "history", pw: ALB.BO.pw, name: photo.name }), v = (j.entries || []).filter(x => x.histId).sort((a, b) => a.le < b.le ? -1 : 1)[0]; if(v){ AV.img = await srcCanvas({ id: v.histId, hist: true }, 1600); AV.nom = "Avant · première version"; } }catch(e){ console.warn("avant : historique", e); }
  })().then(() => { AV.fini = true; if(ED === moiA && ED.cmp){ tag.textContent = AV.nom || "Avant · photo ouverte"; redraw(); } }));
  const imgAvant = () => (isRaw() && AV.brut) || AV.img || jpgPv;
  setTimeout(() => { if(ED === moiA) chercheAvant(); }, 1200);   /* prêt avant le premier appui */
  if(rawFile && A().BO.role) q('[data-a="raw"]').hidden = false;   /* invités : retouche du JPEG seulement */
  const isRaw = () => !!RAW;
  const rawRebuild = () => { if(!RAW) return; const e = effAdj(ED.P), k = RAWK.map(x => e[x] || 0).join("|"); if(k === rawKey) return; rawKey = k; (ED.P.masques || []).forEach(m => { if(m.t === "couleur") m.z = null; }); pvSrc = rawStage(RAW.pv.data, RAW.pv.w, RAW.pv.h, e); geoKey = ""; };
  msg.textContent = ""; requestAnimationFrame(() => requestAnimationFrame(finAvant));

  /* rendu de l'aperçu */
  let geo = null, geoKey = "", raf = 0;
  /* 🔍 partie visible en pleine définition, posée par-dessus l'aperçu dès que plus rien ne bouge (net.js) */
  let NET = null, netT = 0, nt = null, couche = null, coucheK = "";
  const netCache = () => { clearTimeout(netT); if(nt){ nt.remove(); nt.width = 0; nt = null; } };
  const netPlan = d => { clearTimeout(netT); if(!ED || !ED.zv) return; if(ED.zv.z < 1.15 || ED.tab === "crop") return netCache(); netT = setTimeout(netFaire, d || 200); };
  async function netFaire(){
    if(ED !== moiZ || (decorOn(ED.P) && !ED.cmp) || (ED.cmp && imgAvant() !== jpgPv) || (PTS.size && !ED.cmp) || occupe || ED.trait || (isRaw() && !ED.cmp) || raf || ED.zv.z < 1.15 || ED.tab === "crop") return;
    if(!NET){ try{ NET = await import("./net.js?v=" + ((A() && A().EDV) || "")); }catch(e){ return; } return netPlan(1); }
    const P = ED.cmp ? fresh() : ED.P, V = ED.zv, SR = stage.getBoundingClientRect(), SW = SR.width, SH = SR.height, f = Math.min(1, (SW - 8) / cv.width, (SH - 8) / cv.height), w0 = cv.width * f, h0 = cv.height * f, L = (SW - w0) / 2, T = (SH - h0) / 2;
    const bord = (S, t, d, n, m) => { const a = (-S / 2 - t) / V.z + S / 2 - d, b = (S / 2 - t) / V.z + S / 2 - d, k = (b - a) * m; return [clamp((a - k) / n, 0, 1), clamp((b + k) / n, 0, 1)]; };   /* un peu plus que l'écran, pour pouvoir déplacer */
    const [x0, x1] = bord(SW, V.x, L, w0, .12), [y0, y1] = bord(SH, V.y, T, h0, .12); if(x1 - x0 < .002 || y1 - y0 < .002) return;
    const [FW, FH] = frameSize(W0, H0, P), gw = ED.cmp ? cv.width : geo.width, gh = ED.cmp ? cv.height : geo.height, c = { x: Math.round(P.crop.x * gw) / gw, y: Math.round(P.crop.y * gh) / gh, w: cv.width / gw, h: cv.height / gh };
    const vrai = (x1 - x0) * c.w * FW, haut = (y1 - y0) * cv.height / ((x1 - x0) * cv.width), tw = Math.min((x1 - x0) * w0 * V.z * Math.min(3, devicePixelRatio || 1), vrai, Math.sqrt((IOS ? 2.2e6 : 4e6) / haut)); if(tw < (x1 - x0) * cv.width * 1.05) return;
    const M = morceaux(P), petit = ED.cmp ? jpgPv : base(P); let fl = null;
    if(flouOn(P) && CARTES[srcK()]){ const k = srcK() + JSON.stringify(P.flou); if(k !== coucheK){ couche = PDC.calque(portrait(P), CARTES[srcK()].C, P.flou, IOS ? 800 : 1000); coucheK = k; } fl = g => g.drawImage(couche, 0, 0, W0, H0); }
    const o = NET.tuile({ cv, R: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, tw, W: W0, H: H0, FW, FH, P: { ...P, crop: c }, persp: perspOn(P) ? perspMap(P) : null, flou: fl,
      fin: g => { g.drawImage(full.bmp, 0, 0, W0, H0); if(M.length) GOM.pose(g, W0, H0, M); }, bas: g => g.drawImage(petit, 0, 0, W0, H0) });
    netCache(); nt = o; o.className = "net"; const l = L + x0 * w0, t = T + y0 * h0;
    o.style.cssText = `inset:auto;margin:0;max-width:none;max-height:none;left:${l}px;top:${t}px;width:${(x1 - x0) * w0}px;height:${(y1 - y0) * h0}px;transform-origin:${SW / 2 - l}px ${SH / 2 - t}px;transform:${cv.style.transform};pointer-events:none`;
    cv.after(o);
  }
  const gkey = P => [P.rot, P.flip, P.angle, flouOn(P) && CARTES[srcK()] ? JSON.stringify(P.flou) : "", isRaw() ? "" : (P.gomme || []).join(), perspOn(P) ? P.pv + "/" + P.ph : "", visageOn(P) && VISG[srcK()] ? JSON.stringify(P.visage) : ""].join("|");
  const VISG = {}; let vis1 = null, visK = "", visS = null;   /* visages reconnus, et aperçu retouché */
  const portrait = P => { const b = base(P); if(!visageOn(P) || !VISG[srcK()] || !VSG) return b; const k = srcK() + JSON.stringify(P.visage); if(k !== visK || visS !== b){ vis1 = VSG.applique(b, VISG[srcK()], P.visage); visK = k; visS = b; } return vis1; };
  /* ◍ profondeur de champ : carte des distances gardée pour la photo et pour le négatif (cadrages différents) */
  const CARTES = {}, srcK = () => isRaw() ? "raw" : "jpg" + (ED.P.gomme || []).join(); let occupe = "";
  let propre = null, propreK = "";   /* aperçu, objets effacés */
  const base = P => { if(isRaw() || !gommeOn(P)) return pvSrc; const k = P.gomme.join(); if(k !== propreK){ propre = GOM.applique(pvSrc, morceaux(P)); propreK = k; } return propre; };
  const vue = P => flouOn(P) && CARTES[srcK()] ? PDC.applique(portrait(P), CARTES[srcK()].C, P.flou, IOS ? 800 : 1000) : portrait(P);
  const avecFlou = P => { const c = flouOn(P) && CARTES[srcK()], M = isRaw() ? [] : morceaux(P), F = visageOn(P) && VSG && VISG[srcK()]; return x => { const vide = z => { if(z.getContext) z.width = z.height = 0; };
    if(M.length){ const o = GOM.applique(x, M, MAX_PX); vide(x); x = o; } if(F){ const o = VSG.applique(x, F, P.visage, MAX_PX); vide(x); x = o; } if(c){ const o = PDC.applique(x, c.C, P.flou, 1600, MAX_PX); vide(x); x = o; } return x; }; };
  async function visages(){ const k = srcK(); if(VISG[k]) return VISG[k]; const F = await findFaces(base(ED.P), true); return VISG[k] = F; }
  async function preparerVisage(){
    const k = srcK(); if((VISG[k] && VSG) || occupe) return; occupe = "visage"; const moi = ED; updUI(); tag.hidden = false; tag.textContent = "Recherche des visages…";
    try{ await vsg(); await visages(); if(ED !== moi) return; tag.hidden = true; if(!VISG[k].length){ ED.sansVisage = true; delete ED.P.visage; if(!(await faceModel())){ delete VISG[k]; FLP = null; flash("Recherche des visages impossible : vérifiez la connexion"); } else flash("Aucun visage reconnu sur cette photo"); } }
    catch(e){ console.error(e); if(ED === moi){ delete ED.P.visage; ED.sansVisage = true; flash("Recherche des visages impossible (" + (e.message || e) + ")"); } }
    finally{ occupe = ""; if(ED === moi){ geoKey = ""; buildTools(); redraw(); } }
  }
  /* pour la gomme, une seule recherche par photo, lancée dès l'ouverture de l'outil */
  const visagesGomme = () => ED.visG || (ED.visG = findFaces(jpgPv).catch(() => []));
  /* un trait de gomme : l'objet est détecté, puis effacé sur la photo pleine définition. La première proposition s'affiche dès qu'elle est prête, les autres se calculent en tâche de fond.
     affiner = "plus" / "moins" : le trait modifie la zone du dernier effacement, qui est refait. */
  const groupe = () => { const k = (ED.P.gomme || []).slice(-1)[0]; return k && GROUPES.get(k); };
  const enPlace = G => !!(ED && G.keys.some(k => (ED.P.gomme || []).slice(-1)[0] === k));
  async function gommer(trait){
    if(occupe) return; occupe = "gomme"; const moi = ED, st = t => { if(ED === moi && occupe === "gomme"){ tag.hidden = false; tag.textContent = t; } }, avecIA = gomPref("ia"), W = full.bmp.width, H = full.bmp.height, vieux = ED.gAff && groupe(); updUI(); redraw(); let suite = null, mot = "";
    try{ st("Effacement…"); const m = await gom(), I = avecIA || gomPref("objet") || vieux ? await gia().catch(() => null) : null, base = vieux ? vieux.base : (ED.P.gomme || []).slice(), M = base.map(k => MORCEAUX.get(k)).filter(Boolean);
      const F = await Promise.race([visagesGomme(), new Promise(z => setTimeout(() => z([]), 8000))]), V = F.map(f => ({ x: f.x0 - f.w * .08, y: f.y0 - f.h * .15, w: f.w * 1.16, h: f.h * 1.2 })); let zone = null;
      if(vieux && I){ zone = I.retouche(vieux.zone || I.retouche(null, vieux.trait, false, W, H, m.peins), trait, ED.gAff === "moins", W, H, m.peins); if(!zone){ mot = "Il ne resterait rien à effacer"; return; } }
      else if(I && gomPref("objet")){ st("Recherche de l'objet…"); await new Promise(z => setTimeout(z, 30)); try{ zone = await I.objet(full.bmp, trait, (g, w, h) => m.pose(g, w, h, M), m.peins, m.boucle); }catch(e){ console.warn("détection", e); } }
      if(ED !== moi) return; if(zone){ ED.trait = null; ED.gZone = zone; redraw(); }
      const p = m.prepare(full.bmp, trait, M, V, zone), noms = avecIA && I ? await I.moteurs() : [], plan = [];
      if(noms.length){ plan.push(["IA", s => p.ia("migan", I.devine("migan", s))]); if(noms.includes("lama")) plan.push(["IA douce", s => p.ia("lama", I.devine("lama", s))]); plan.push(["IA + matière", s => p.mixte("migan", I.devine("migan", s), s)]); }
      plan.push([noms.length ? "Matière voisine" : "", s => p.matiere(s)]);
      let r = null; while(!r){ const [nom, f] = plan[0]; try{ r = await f(st); r.nom = nom; plan.shift(); }catch(e){ if(plan.length === 1) throw e; console.warn(nom, e); plan.splice(0, plan.length - 1); mot = "IA indisponible : effacement simple"; } }
      if(ED !== moi) return; const G = { keys: [], noms: [], base, zone, trait, reste: plan.length }, pose = r => { const k = "g" + Date.now() + G.keys.length; MORCEAUX.set(k, r); GROUPES.set(k, G); G.keys.push(k); G.noms.push(r.nom); return k; };
      snap(); ED.P.gomme = [...base, pose(r)]; ED.gAff = null; tag.hidden = true;
      suite = async () => { for(const [nom, f] of plan){ if(ED !== moi || !enPlace(G)) break; try{ const r = await f(null); r.nom = nom; if(ED !== moi) return; pose(r); }catch(e){ console.warn(nom, e); } G.reste--; if(ED.tab === "gomme" && !occupe && !ED.trait && enPlace(G)) buildTools(); }
        G.reste = 0; if(ED === moi && ED.tab === "gomme" && !occupe && !ED.trait) buildTools(); }; }
    catch(e){ console.error(e); if(ED === moi){ tag.hidden = true; alert("L'objet n'a pas pu être effacé (" + (e.message || e) + "). Réessayez."); } }
    finally{ occupe = ""; if(ED === moi){ tag.hidden = true; ED.trait = ED.gZone = null; geoKey = ""; buildTools(); redraw(); if(mot) flash(mot); if(suite) setTimeout(suite, 60); } }
  }
  /* autre proposition pour le dernier effacement : sans étape d'annulation, « Annuler » rend l'objet */
  function variante(d){ const G = groupe(); if(!G || occupe) return; const i = G.keys.indexOf(ED.P.gomme.slice(-1)[0]), n = G.keys.length; ED.P.gomme = [...G.base, G.keys[(i + d + n) % n]]; geoKey = ""; buildTools(); redraw(); }
  function miseAuPoint(F, pt){   /* sans point choisi : tous les visages restent nets */
    const c = CARTES[srcK()]; F.src = srcK(); F.pt = pt || null;
    const Z = pt ? [{ x0: pt[0] - .012, x1: pt[0] + .012, y0: pt[1] - .012, y1: pt[1] + .012 }] : c.vis.length ? c.vis : [{ x0: .4, x1: .6, y0: .4, y1: .7 }];
    const D = PDC.distance(c.C, Z); F.min = Math.min(...D); F.max = Math.max(...D);
  }
  async function preparer(){
    const k = srcK(); if(CARTES[k] || occupe) return; occupe = k; const moi = ED; ED.sansCarte = false; const st = t => { if(ED === moi){ tag.hidden = false; tag.textContent = t; } }; updUI();
    try{
      st("Préparation…"); const R = await carteDe(base(ED.P), photo.id + "|" + k + "|" + Date.now(), st); if(ED !== moi) return;
      CARTES[k] = R; ED.P.carte = R.cle;
      const F = ED.P.flou; if(F && (F.min == null || F.src !== k)) miseAuPoint(F, String(F.src).slice(0, 3) === k.slice(0, 3) ? F.pt : null); tag.hidden = true;
    }catch(e){ console.error(e); if(ED === moi){ ED.sansCarte = true; delete ED.P.flou; delete ED.P.sujet; if(ED.P.masques) ED.P.masques = ED.P.masques.filter(m => m.t !== "sujet" && m.t !== "fond"); if(ED.tab === "flou") ED.tab = "adj"; tag.hidden = true; alert("Les distances de la photo n'ont pas pu être calculées (" + (e.message || e) + "). Vérifiez la connexion, puis réessayez."); } }
    finally{ occupe = ""; if(ED === moi){ geoKey = ""; buildTools(); redraw(); } }
  }
  /* 👤 détourage des personnes, gardé pour la photo et pour le négatif ; personne sur la photo : la zone suit les distances, comme avant */
  const GENS = {};
  async function preparerGens(){
    const k = srcK(); if(GENS[k] || occupe) return; occupe = k; const moi = ED, st = t => { if(ED === moi){ tag.hidden = false; tag.textContent = t; } }; updUI(); let mot = "";
    try{ st("Préparation…"); const R = await gensDe(base(ED.P), "g" + photo.id + "|" + k + "|" + Date.now(), st); if(ED !== moi) return;
      if(R) GENS[k] = R; else { mot = "Aucune personne reconnue" + (decorOn(ED.P) ? " : le fond ne peut pas être remplacé" : " : zone d'après les distances"); ED.sansGens = true; delete ED.P.decor; if(ED.P.masques) ED.P.masques = ED.P.masques.map(m => { if(!m.p) return m; const o = { ...m }; delete o.p; return o; }); } }
    catch(e){ console.error(e); if(ED === moi){ delete ED.P.decor; if(ED.P.masques) ED.P.masques = ED.P.masques.filter(m => !m.p); ED.zone = ""; alert("Le détourage n'a pas pu démarrer (" + (e.message || e) + "). Vérifiez la connexion, puis réessayez."); } }
    finally{ occupe = ""; if(ED === moi){ tag.hidden = true; if(ED.tab === "adj" && ED.zone) montreZone(); buildTools(); redraw(); if(mot) flash(mot, 3500); } }
  }
  /* zone choisie dans « Ajuster » : son masque est créé au besoin, puis montré un instant */
  function montreZone(){ ED.zvoir = true; clearTimeout(ED.zvoirT); const moi = ED; ED.zvoirT = setTimeout(() => { if(ED === moi && ED.zvoir){ ED.zvoir = false; redraw(); } }, 1500); }
  function choisirZone(t){ if(occupe) return; ED.zone = t; if(t){ if(!(ED.P.masques || []).some(m => m.t === t)) ED.P.masques = [...(ED.P.masques || []), { t, adj: {}, a: pvSrc.width / pvSrc.height, ...(ED.sansGens ? {} : { p: 1 }) }]; ED.sansCarte = false; if(["ciel", "style", "vign"].includes(ED.tool)) ED.tool = "expo"; montreZone(); } buildTools(); redraw(); }
  const zoneAdj = () => ED.zone && (ED.P.masques || []).find(m => m.t === ED.zone);

  /* point touché à l'écran -> position dans la photo d'origine (avant rotation, miroir, redressement et recadrage) */
  function versPhoto(e){
    const b = cv.getBoundingClientRect(), u = (e.clientX - b.left) / b.width, v = (e.clientY - b.top) / b.height; if(u < 0 || v < 0 || u > 1 || v > 1) return null;
    const P = ED.P, c = P.crop, W = pvSrc.width, H = pvSrc.height, [FW, FH] = frameSize(W, H, P), t = P.angle * Math.PI / 180, ct = Math.abs(Math.cos(t)), sn = Math.abs(Math.sin(t)), z = Math.max((FW * ct + FH * sn) / FW, (FW * sn + FH * ct) / FH);
    let gx = c.x + u * c.w, gy = c.y + v * c.h; if(perspOn(P)){ const s = perspMap(P)(gx * 2 - 1, gy * 2 - 1); gx = (s[0] + 1) / 2; gy = (s[1] + 1) / 2; }
    const M = new DOMMatrix().translate(FW / 2, FH / 2).rotate(P.angle).scale(z, z).rotate(-P.rot * 90).scale(P.flip ? -1 : 1, 1).inverse(), p = M.transformPoint(new DOMPoint(gx * FW, gy * FH));
    return [clamp(p.x / W + .5, 0, 1), clamp(p.y / H + .5, 0, 1)];
  }
  /* curseur en mouvement : aperçu calculé en plus petit si l'appareil peine, puis en entier dès que le doigt s'arrête */
  let msP = 0, petit = null, petitK = "";
  const vif = () => { ED.vif = true; clearTimeout(ED.vifT); ED.vifT = setTimeout(finVif, 180); }, finVif = () => { if(!ED || ED !== moiZ || !ED.vif) return; clearTimeout(ED.vifT); ED.vif = false; redraw(); };
  const geoVif = q => { const k = geoKey + "|" + q; if(k !== petitK){ petit = document.createElement("canvas"); petit.width = Math.round(geo.width * q); petit.height = Math.round(geo.height * q); const z = petit.getContext("2d"); z.imageSmoothingQuality = "high"; z.drawImage(geo, 0, 0, petit.width, petit.height); petitK = k; } return petit; };
  const draw = () => { raf = 0; netPlan();
    rawRebuild();
    if(CARTES[srcK()]) ED.P.carte = CARTES[srcK()].cle; if(GENS[srcK()]) ED.P.gens = GENS[srcK()].cle; else delete ED.P.gens;
    if(gensUtile(ED.P) && !GENS[srcK()] && !occupe) setTimeout(preparerGens, 0);
    if(visageOn(ED.P) && !(VISG[srcK()] && VSG) && !occupe) setTimeout(preparerVisage, 0);
    if((flouOn(ED.P) || sujetOn(ED.P) || masquesCarte(ED.P, ED.cielBlanc) || (cielOn(ED.P) && ED.cielBlanc)) && !CARTES[srcK()] && !occupe && !ED.sansCarte) setTimeout(preparer, 0);   /* négatif ouvert, réglages repris… */
    if(flouOn(ED.P) && CARTES[srcK()] && ED.P.flou.src !== srcK()) miseAuPoint(ED.P.flou, String(ED.P.flou.src).slice(0, 3) === srcK().slice(0, 3) ? ED.P.flou.pt : null);
    const P = ED.P; if(gkey(P) !== geoKey){ geo = drawGeo(vue(P), P, 1); geoKey = gkey(P); }
    const g = cv.getContext("2d");
    if(ED.tab === "crop"){
      /* vue centrée sur le cadre (avec une marge) : quand on fait glisser la photo, le cadre reste fixe et l'image bouge, comme sur iPhone */
      const V = viewRect(), FW = geo.width, FH = geo.height, sx = V.x * FW, sy = V.y * FH, sw = Math.max(1, V.w * FW), sh = Math.max(1, V.h * FH);
      cv.width = Math.round(sw); cv.height = Math.round(sh); g.drawImage(geo, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
      const c = P.crop, x = (c.x - V.x) / V.w * cv.width, y = (c.y - V.y) / V.h * cv.height, w = c.w / V.w * cv.width, h = c.h / V.h * cv.height;
      g.fillStyle = "rgba(0,0,0,.55)"; g.beginPath(); g.rect(0, 0, cv.width, cv.height); g.rect(x, y, w, h); g.fill("evenodd");
      g.strokeStyle = "#fff"; g.lineWidth = Math.max(1, cv.width / 600); g.strokeRect(x, y, w, h);
      g.strokeStyle = "rgba(255,255,255,.35)"; g.beginPath(); for(let k = 1; k < 3; k++){ g.moveTo(x + w*k/3, y); g.lineTo(x + w*k/3, y + h); g.moveTo(x, y + h*k/3); g.lineTo(x + w, y + h*k/3); } g.stroke();
      const L = Math.max(14, cv.width / 30), T = Math.max(3, cv.width / 220); g.fillStyle = "#fff";
      [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]].forEach(([px, py, sx2, sy2]) => { g.fillRect(px, py, L * sx2, T * sy2); g.fillRect(px, py, T * sx2, L * sy2); });
      return;
    }
    const q = ED.vif && !ED.cmp && msP > 22 ? Math.max(.4, Math.round(Math.sqrt(18 / msP) * 20) / 20) : 1, src = q < 1 ? geoVif(q) : geo, t0 = performance.now(), out = cropCanvas(src, P);
    const cw = Math.max(1, Math.round(P.crop.w * geo.width)), ch = Math.max(1, Math.round(P.crop.h * geo.height)); if(cv.width !== cw || cv.height !== ch){ cv.width = cw; cv.height = ch; }
    if(ED.cmp){ const a = imgAvant(); cv.width = a.width; cv.height = a.height; g.drawImage(a, 0, 0); }
    else { const tmp = out === src ? (() => { const c = document.createElement("canvas"); c.width = src.width; c.height = src.height; c.getContext("2d").drawImage(src, 0, 0); return c; })() : out;
      const tg = (baguettes(P, base(P)), tmp.getContext("2d")), d = tg.getImageData(0, 0, tmp.width, tmp.height), sm = ED.tab === "masque" ? (P.masques || [])[ED.mq] : ED.tab === "adj" && ED.zvoir && zoneAdj(), mv = sm && (ED.mvoir || ED.mtire || ED.zvoir || (ED.tab === "masque" && !masqueOn(sm))), mc = mv ? zoneLue(d, P, sm) : null; adjust(d, adjPart(P, isRaw()));
      if(mv){ const f = masqueForce(P, sm, d.width, d.height, mc), a = d.data, [zr, zg, zb] = (sm.c || []).some(c => c[1] > .05) ? [0, 170, 255] : [255, 60, 80]; if(f) for(let y = 0, i = 0; y < d.height; y++) for(let x = 0; x < d.width; x++, i += 4){ const k = f(x, y) * .55; a[i] += (zr - a[i]) * k; a[i+1] += (zg - a[i+1]) * k; a[i+2] += (zb - a[i+2]) * k; } }   /* zone montrée en rouge, ou en bleu sur une couleur rouge ou rose */
      if(q < 1){ tg.putImageData(d, 0, 0); g.imageSmoothingQuality = "high"; g.drawImage(tmp, 0, 0, cv.width, cv.height); } else { g.putImageData(d, 0, 0); msP = performance.now() - t0; } }
    if(ED.gZone && !ED.cmp){ const z = ED.gZone, m = document.createElement("canvas"), y = m.getContext("2d"); m.width = pvSrc.width; m.height = pvSrc.height; y.drawImage(z.c, z.x * m.width, z.y * m.height, z.w * m.width, z.h * m.height); y.globalCompositeOperation = "source-in"; y.fillStyle = "rgba(255,70,90,.55)"; y.fillRect(0, 0, m.width, m.height); g.drawImage(cropCanvas(drawGeo(m, P, 1), P), 0, 0, cv.width, cv.height); }   /* objet détecté */
    if(ED.trait && !ED.cmp){ g.strokeStyle = g.fillStyle = "rgba(255,70,90,.5)"; g.lineCap = g.lineJoin = "round"; const T = ED.trait, X = p => [p.u * cv.width, p.v * cv.height], a = X(T[0]), q = T[0].ru * cv.width;
      if(T.length < 2){ g.beginPath(); g.arc(a[0], a[1], q, 0, 7); g.fill(); } else { g.lineWidth = q * 2; g.beginPath(); T.forEach((p, i) => { const z = X(p); i ? g.lineTo(z[0], z[1]) : g.moveTo(z[0], z[1]); }); g.stroke(); } }
  };
  const redraw = () => { netCache(); if(!raf) raf = requestAnimationFrame(() => { if(ED) draw(); }); updUI(); };

  /* historique local (annuler / rétablir) */
  const snap = () => { ED.undo.push(clone(ED.P)); if(ED.undo.length > 80) ED.undo.shift(); ED.redo = []; };
  const undo = () => { if(!ED.undo.length) return; ED.redo.push(clone(ED.P)); ED.P = ED.undo.pop(); buildTools(); redraw(); };
  const redo = () => { if(!ED.redo.length) return; ED.undo.push(clone(ED.P)); ED.P = ED.redo.pop(); buildTools(); redraw(); };
  const updUI = () => {
    q('[data-a="undo"]').disabled = !ED.undo.length; q('[data-a="redo"]').disabled = !ED.redo.length;
    q('[data-a="save"]').disabled = !dirty() || !!occupe;
    root.querySelectorAll(".tb[data-k]").forEach(b => b.classList.toggle("set", Math.abs(((ED.tab === "adj" && zoneAdj()) || ED.P).adj[b.dataset.k] || 0) > .001));
  };

  /* panneaux d'outils */
  const slider = (min, max, step, val, fmt, onIn, onDone, onReset) => {
    const r = el("input", { type: "range", min, max, step, value: val, "aria-label": "Réglage" }), b = el("b", { text: fmt(val) });
    let started = false, remis = 0, vr = 0;
    r.addEventListener("input", () => { if(Date.now() - remis < 350){ r.value = vr; return; } if(!started){ snap(); started = true; } vif(); onIn(+r.value); b.textContent = fmt(+r.value); redraw(); });
    r.addEventListener("change", () => { started = false; onDone && onDone(); finVif(); });
    /* double appui sur la ligne (curseur ou chiffre) : retour à la valeur neutre. L'iPhone n'envoie pas « dblclick » sur un curseur : on compte les appuis */
    const zero = () => { if(r.disabled || Date.now() - remis < 350) return; snap(); vr = onReset() || 0; remis = Date.now(); started = false; r.value = vr; b.textContent = fmt(vr); onDone && onDone(); redraw(); };
    const li = el("div", { class: "sl" }, [r, b]); let t0 = null, der = 0, dx = 0;
    li.addEventListener("dblclick", zero);
    li.addEventListener("touchstart", e => { const t = e.touches[0]; t0 = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, le: Date.now() } : null; }, { passive: true });
    li.addEventListener("touchend", e => { const t = e.changedTouches[0], n = Date.now(), tap = t0 && n - t0.le < 300 && Math.hypot(t.clientX - t0.x, t.clientY - t0.y) < 12; t0 = null;
      if(!tap){ der = 0; return; } if(n - der < 400 && Math.abs(t.clientX - dx) < 45){ der = 0; e.cancelable && e.preventDefault(); zero(); } else { der = n; dx = t.clientX; } });
    return li;
  };
  /* ◯ grandeur réelle de la gomme ou du pinceau, montrée sur la photo : au milieu pendant le réglage et le zoom, sous le pointeur d'une souris ou d'un stylet */
  const rond = root.querySelector(".rond"); let rondT = 0;
  const pinceauOn = () => ED.tab === "gomme" ? !isRaw() && (ED.gTaille || 18) : ED.tab === "masque" && ((ED.P.masques || [])[ED.mq] || {}).t === "pinceau" && (ED.mTaille || 26);
  const montreRond = (ms, e) => { clearTimeout(rondT); const R = pinceauOn(); if(!R){ rond.classList.remove("on"); return; } const b = stage.getBoundingClientRect(), x = e ? e.clientX - b.left : b.width / 2, y = e ? e.clientY - b.top : b.height / 2;
    rond.style.width = rond.style.height = R * 2 + "px"; rond.style.transform = `translate(${x - R}px,${y - R}px)`; rond.classList.add("on"); if(ms) rondT = setTimeout(() => rond.classList.remove("on"), ms); };
  const cacheRond = () => { clearTimeout(rondT); rond.classList.remove("on"); };
  stage.addEventListener("pointermove", e => { if(e.pointerType !== "touch" && !e.buttons && pinceauOn()) montreRond(0, e); });
  stage.addEventListener("pointerleave", e => { if(e.pointerType !== "touch") cacheRond(); });
  /* régler la taille ne change pas la photo : pas d'étape d'annulation */
  const tailleFin = () => { const u = ED.undo[ED.undo.length - 1]; if(u && JSON.stringify(u) === JSON.stringify(ED.P)) ED.undo.pop(); montreRond(1200); updUI(); };
  const voirZone = on => { ED.mvoir = on; const b = [...tools.querySelectorAll(".chip")].find(x => x.textContent === "Voir la zone"); b && b.classList.toggle("on", on); };
  function buildTools(){
    if(!pinceauOn()) cacheRond();
    tools.innerHTML = ""; root.querySelectorAll(".tab").forEach(t => t.classList.toggle("on", t.dataset.t === ED.tab));
    tag.hidden = true;
    if(ED.tab === "adj"){
      const row = el("div", { class: "row" }); if(ED.zone && !zoneAdj()) ED.zone = ""; const Z = zoneAdj();
      if(zonesOk) tools.appendChild(el("div", { class: "row mil zones", role: "group", "aria-label": "Zone à régler" }, [["", "Toute la photo"], ["sujet", "Premier plan"], ["fond", "Arrière-plan"]].map(([t, n]) => el("button", { class: "chip" + ((ED.zone || "") === t ? " on" : ""), "aria-pressed": String((ED.zone || "") === t), text: n + (t && (ED.P.masques || []).some(m => m.t === t && masqueOn(m)) ? " •" : ""), on: { click: () => choisirZone(t) } }))));
      if(ED.tool === "style" && !ED.P.courbe) ED.tool = "expo";
      if(ED.P.courbe && !Z) row.appendChild(el("button", { class: "tb" + (ED.tool === "style" ? " on" : ""), title: "Style appris (avant / après)", on: { click: () => { ED.tool = "style"; buildTools(); } } }, [el("i", { text: "🎨" }), el("span", { text: "Style" })]));
      if(!Z) row.appendChild(el("button", { class: "tb" + (ED.tool === "ciel" ? " on" : "") + (cielOn(ED.P) ? " set" : ""), title: "Couleur du ciel", on: { click: () => { ED.tool = "ciel"; buildTools(); } } }, [el("i", { text: "☁︎" }), el("span", { text: "Ciel" })]));
      ADJ.filter(a => !Z || a[0] !== "vign").forEach(([k, n, ic]) => row.appendChild(el("button", { class: "tb" + (ED.tool === k ? " on" : ""), "data-k": k, title: n, on: { click: () => { ED.tool = k; buildTools(); } } }, [el("i", { text: ic }), el("span", { text: n })])));
      tools.appendChild(row);
      const k = ED.tool;
      if(k === "ciel"){
        const C = ED.P.ciel || { ref: null, force: 1, clair: 0, bleu: 0 }, mem = cielMem(), moi = ED;
        const met = o => { ED.P.ciel = { ...(ED.P.ciel || { ref: null, force: 1, clair: 0, bleu: 0 }), ...o }; };
        const prend = (ref, nom) => { snap(); ED.P.ciel = { ref, nom, force: 1, clair: 0, bleu: 0, ...(C.feuilles === 0 ? { feuilles: 0 } : {}) }; buildTools(); redraw(); };
        const lig = (nom, s) => { s.prepend(el("span", { style: "flex:0 0 74px;font-size:13px;color:#bbb", text: nom })); return s; };
        const pc = v => (v > 0 ? "+" : "") + v, puce = (t, on, f, ti) => el("button", { class: "chip" + (on ? " on" : ""), text: t, title: ti || t, on: { click: f } });
        const c0 = cropCanvas(geo, ED.P), petit = max => { const k0 = max / Math.max(c0.width, c0.height), t = document.createElement("canvas"); t.width = Math.round(c0.width * k0); t.height = Math.round(c0.height * k0); t.getContext("2d").drawImage(c0, 0, 0, t.width, t.height); return t; };
        const p5 = petit(500), pd = () => p5.getContext("2d").getImageData(0, 0, p5.width, p5.height), bleu = !!cielZone(pd()), pret = !!CARTES[srcK()];
        ED.cielBlanc = !bleu; if(!bleu && !pret && !occupe && !ED.sansCarte) setTimeout(preparer, 0);
        const pale = !bleu && pret && !!cielPale(pd(), carteVue(ED.P)), p1 = petit(130);
        const autre = async () => {
            const p = await pickAlbum("Choisir la photo dont le ciel vous plaît"); if(!p || ED !== moi) return; flash("Lecture du ciel de " + p.name + "…", 60000);
            try{ const r = cielDe(await srcCanvas({ id: p.id }, 700)); if(ED !== moi) return; if(!r){ flash("Pas de ciel bleu trouvé sur " + p.name); return; }
              const nom = p.name.replace(/\.[^.]+$/, ""); try{ localStorage.setItem(CIELK, JSON.stringify({ ref: r, nom })); }catch(e){} prend(r, nom); flash("☁︎ Ciel repris de " + nom); }
            catch(e){ console.error(e); if(ED === moi) flash("La photo n'a pas pu être lue (" + (e.message || e) + ")"); } };
        const vign = (nom, ciel, on, f, ti) => { const t = document.createElement("canvas"); t.width = p1.width; t.height = p1.height; t.style.objectPosition = "50% 0"; const x = t.getContext("2d"); x.drawImage(p1, 0, 0);
          const d = x.getImageData(0, 0, t.width, t.height); adjust(d, adjPart({ ...ED.P, ciel, sujet: null }, isRaw())); x.putImageData(d, 0, 0); return el("button", { class: "ft" + (on ? " on" : ""), title: ti || nom, on: { click: f } }, [t, el("span", { text: nom })]); };
        const neuf = ref => ({ ref, force: 1, clair: 0, bleu: 0 }), row2 = el("div", { class: "row" }, [
          vign("Aucun", null, !ED.P.ciel, () => { if(!ED.P.ciel) return; snap(); delete ED.P.ciel; buildTools(); redraw(); }),
          el("button", { class: "ft", title: "Donner à cette photo le ciel d'une autre photo de l'album", on: { click: autre } }, [el("i", { class: "plus", text: "＋" }), el("span", { text: "Autre photo" })]),
          ...(mem && mem.ref ? [vign("Dernier ciel", neuf(mem.ref), !!C.ref && C.nom === mem.nom, () => prend(mem.ref, mem.nom), "Ciel de " + mem.nom)] : []),
          ...CIELS.map(([n, ref]) => vign(n, neuf(ref), !!C.ref && C.nom === n, () => prend(ref, n)))]);
        tools.appendChild(row2); requestAnimationFrame(() => { const on = row2.querySelector(".on"); on && on.scrollIntoView({ inline: "center", block: "nearest" }); });
        if(C.ref) tools.appendChild(lig("Intensité", slider(0, 100, 1, Math.round(C.force * 100), v => v + " %", v => met({ force: v / 100 }), null, () => { met({ force: 1 }); return 100; })));
        tools.append(lig("Clarté", slider(-100, 100, 1, Math.round(C.clair * 100), pc, v => met({ clair: v / 100 }), () => { if(![...tools.querySelectorAll(".chip")].some(b => /le ciel seul/.test(b.textContent)) === cielOn(ED.P)) buildTools(); }, () => met({ clair: 0 }))),
          lig("Bleu", slider(-100, 100, 1, Math.round(C.bleu * 100), pc, v => met({ bleu: v / 100 }), () => { if(![...tools.querySelectorAll(".chip")].some(b => /le ciel seul/.test(b.textContent)) === cielOn(ED.P)) buildTools(); }, () => met({ bleu: 0 }))));
        const etat = bleu ? "Ciel bleu reconnu." : pale ? "Ciel blanc reconnu." : occupe ? "Recherche du ciel… (calcul sur votre appareil)" : ED.sansCarte ? "Ciel non recherché : calcul impossible." : "Pas de ciel trouvé sur cette photo.";
        tools.appendChild(el("div", { class: "row", style: "justify-content:center;font-size:12.5px;color:#999;gap:8px" }, [el("span", { text: etat }),
          ...(ED.sansCarte && !bleu ? [puce("Réessayer", false, () => preparer())] : []),
          ...(pale && cielOn(ED.P) ? [puce("🍃 Feuillages", C.feuilles !== 0, () => { snap(); met({ feuilles: C.feuilles === 0 ? 1 : 0 }); buildTools(); redraw(); }, "Mettre aussi le ciel dans les trous des feuillages")] : []),
          ...(cielOn(ED.P) ? [puce("📋 Copier le ciel seul", false, () => { setClip({ ...fresh(), ratio0: ED.P.ratio0, ciel: ED.P.ciel }, photo.name); A().clipChanged && A().clipChanged(); flash("📋 Ciel copié"); }, "Copier uniquement le ciel, pour le coller sur une série")] : [])]));
      } else if(k === "style"){
        const S = ED.P.courbe;
        tools.appendChild(slider(0, 100, 1, Math.round(S.force * 100), v => v + "%", v => { ED.P.courbe.force = v / 100; tag.hidden = false; tag.textContent = "Intensité du style"; }, () => { tag.hidden = true; }, () => { ED.P.courbe.force = 0; }));
        tools.appendChild(el("div", { class: "row", style: "justify-content:center;gap:12px;font-size:12.5px;color:#aaa" }, [
          el("span", { text: "🎨 " + (S.nom ? "« " + S.nom + " »" : "Style appris") + (S.exact === false ? " (approché)" : "") }),
          el("button", { class: "pill", style: "padding:5px 12px;font-size:12.5px", text: "Retirer le style", on: { click: () => { snap(); delete ED.P.courbe; ED.tool = "expo"; buildTools(); redraw(); } } })]));
      } else {
      const name = ADJ.find(a => a[0] === k)[1];
      if(Z){ const met = v => { ED.zvoir = false; ED.P.masques = ED.P.masques.map(m => m.t === ED.zone ? { ...m, adj: { ...m.adj, [k]: v } } : m); }, nz = ED.zone === "sujet" ? "Premier plan" : "Arrière-plan"; tools.appendChild(slider(-100, 100, 1, Math.round((Z.adj[k] || 0) * 100), v => (v > 0 ? "+" : "") + v, v => { met(v / 100); tag.hidden = false; tag.textContent = nz + " · " + name; }, () => { tag.hidden = true; }, () => { met(0); })); }
      else tools.appendChild(slider(-100, 100, 1, Math.round(ED.P.adj[k] * 100), v => (v > 0 ? "+" : "") + v, v => { ED.P.adj[k] = v / 100; tag.hidden = false; tag.textContent = name; }, () => { tag.hidden = true; }, () => { ED.P.adj[k] = 0; }));
      }
      requestAnimationFrame(() => { const on = row.querySelector(".on"); on && on.scrollIntoView({ inline: "center", block: "nearest" }); });
    }
    else if(ED.tab === "flt"){
      const act = PREDEF.find(c => c[1].some(f => f[0] === ED.P.filtre)); if(!ED.cat) ED.cat = act ? act[0] : "Essentiels";
      const rc = el("div", { class: "row" }); PREDEF.map(c => c[0]).concat("Les vôtres").forEach(n => rc.appendChild(el("button", { class: "chip" + (ED.cat === n ? " on" : ""), text: n, on: { click: () => { ED.cat = n; buildTools(); } } }))); tools.appendChild(rc);
      const row = el("div", { class: "row" }), src = cropCanvas(geo, ED.P), s = 130 / Math.max(src.width, src.height), th = document.createElement("canvas"); th.width = Math.round(src.width * s); th.height = Math.round(src.height * s);
      th.getContext("2d").drawImage(src, 0, 0, th.width, th.height);
      const vig = Q => { const c = document.createElement("canvas"); c.width = th.width; c.height = th.height; const g = c.getContext("2d"); g.drawImage(th, 0, 0); const d = g.getImageData(0, 0, c.width, c.height); adjust(d, adjPart(Q, isRaw())); g.putImageData(d, 0, 0); return c; };
      const met = id => { snap(); ED.P.filtre = id; ED.P.filtreF = 1; const x = row.scrollLeft; buildTools(); const n = tools.querySelectorAll(".row")[1]; if(n) n.scrollLeft = x; redraw(); };
      if(ED.cat === "Les vôtres"){
        getStyles().forEach(x => row.appendChild(el("button", { class: "ft", title: x.nom, on: { click: () => applyStyle(x, x.nom) } }, [x.courbe ? vig({ ...ED.P, filtre: "", courbe: { ...x.courbe, force: 1 } }) : el("i", { class: "plus", text: "◐" }), el("span", { text: x.nom })])));
        row.appendChild(el("button", { class: "ft", title: "Créer un style d'après une photo", on: { click: () => styleDlg() } }, [el("i", { class: "plus", text: "＋" }), el("span", { text: "Créer" })]));
      } else [FILTRES[0], ...PREDEF.find(c => c[0] === ED.cat)[1]].forEach(([id, n]) => row.appendChild(el("button", { class: "ft" + ((ED.P.filtre || "") === id ? " on" : ""), title: n, on: { click: () => met(id) } }, [vig({ ...ED.P, filtre: id, filtreF: 1 }), el("span", { text: n })])));
      tools.appendChild(row);
      requestAnimationFrame(() => [rc, row].forEach(z => { const on = z.querySelector(".on"); on && on.scrollIntoView({ inline: "center", block: "nearest" }); }));
      if(ED.P.filtre){ const sl = slider(0, 100, 1, Math.round((ED.P.filtreF == null ? 1 : ED.P.filtreF) * 100), v => v + " %", v => { ED.P.filtreF = v / 100; }, null, () => { ED.P.filtreF = 1; return 100; }); sl.prepend(el("span", { style: "flex:0 0 74px;font-size:13px;color:#bbb", text: "Intensité" })); tools.appendChild(sl); }
      else tools.appendChild(el("p", { style: "margin:8px 18px 0;color:#888;font-size:12px;text-align:center", text: "S'ajoute aux réglages de l'onglet Ajuster." }));
    }
    else if(ED.tab === "rap"){
      /* ⚡ actions en un appui : un second appui retire l'effet ; le curseur règle la dernière touchée */
      const P = ED.P, row = el("div", { class: "row rap" }), carte = (id, ic, nom, on, f) => row.appendChild(el("button", { class: "tb" + (on ? " on" : ""), "aria-pressed": String(!!on), title: nom, on: { click: () => { ED.rap = id; f(); } } }, [el("i", { text: ic }), el("span", { text: nom })]));
      carte("auto", "✨", "Couleur et lumière", ED.autoOn, () => auto());
      carte("sujet", "◎", "Sujet en valeur", sujetOn(P), () => { if(occupe) return; snap(); if(sujetOn(P)) delete ED.P.sujet; else { ED.P.sujet = { k: .5 }; ED.sansCarte = false; } buildTools(); redraw(); });
      carte("flou", "◍", "Flou d'arrière-plan", flouOn(P), () => { if(occupe) return; snap(); if(flouOn(P)) delete ED.P.flou; else { ED.P.flou = { k: .45, zone: .2, avant: false }; ED.sansCarte = false; if(CARTES[srcK()]) miseAuPoint(ED.P.flou); } buildTools(); redraw(); });
      if(zonesOk) carte("decor", "🏞", "Changer le fond", decorOn(P), () => { ED.tab = "decor"; if(!GENS[srcK()] && !occupe){ ED.sansGens = false; setTimeout(preparerGens, 0); } buildTools(); redraw(); });
      carte("ciel", "☁︎", "Améliorer le ciel", cielOn(P), () => { ED.tab = "adj"; ED.tool = "ciel"; ED.sansCarte = false; buildTools(); });
      carte("gomme", "⌫", "Gommer un objet", gommeOn(P), () => { if(!isRaw()) setTimeout(() => ED && visagesGomme(), 60); ED.tab = "gomme"; buildTools(); redraw(); montreRond(1500); });
      carte("portrait", "☺︎", ED.sansVisage ? "Portrait (aucun visage)" : "Portrait", visageOn(P), () => { ED.tab = "visage"; if(!visageOn(P)){ snap(); ED.P.visage = { peau: .35, yeux: .25, dents: .25 }; ED.sansVisage = false; } buildTools(); redraw(); });
      carte("masque", "◑", "Masques", masquesOn(P), () => { ED.tab = "masque"; buildTools(); redraw(); });
      carte("style", "🎨", "Reproduire un style", !!P.courbe, () => styleDlg());
      tools.appendChild(row);
      const lig = (nom, s) => { s.prepend(el("span", { style: "flex:0 0 74px;font-size:13px;color:#bbb", text: nom })); return s; }, pct = v => v + " %";
      if(ED.rap === "sujet" && P.sujet) tools.appendChild(lig("Intensité", slider(0, 100, 1, Math.round(P.sujet.k * 100), pct, v => { ED.P.sujet = { k: v / 100 }; }, null, () => { ED.P.sujet = { k: .5 }; return 50; })));
      else if(ED.rap === "flou" && P.flou) tools.appendChild(lig("Ouverture", slider(0, 100, 1, Math.round(P.flou.k * 100), v => flouTxt(v / 100), v => { ED.P.flou.k = v / 100; }, null, () => { ED.P.flou.k = .45; return 45; })));
      else tools.appendChild(el("p", { style: "margin:10px 18px 0;color:#888;font-size:12.5px;text-align:center", text: "Un appui applique, un second appui retire." }));
    }
    else if(ED.tab === "gomme"){
      root.querySelector('.tab[data-t="rap"]').classList.add("on"); const n = (ED.P.gomme || []).length;
      const s = slider(6, 50, 1, ED.gTaille || 18, v => String(v), v => { ED.gTaille = v; montreRond(0); }, tailleFin, () => { ED.gTaille = 18; return 18; }); s.prepend(el("span", { style: "flex:0 0 74px;font-size:13px;color:#bbb", text: "Taille" })); if(isRaw()) s.querySelector("input").disabled = true;
      const G = !isRaw() && groupe(), nv = G ? G.keys.length : 0, iv = G ? G.keys.indexOf(ED.P.gomme[n - 1]) : 0, puce = (t, on, f, ti) => el("button", { class: "chip" + (on ? " on" : ""), "aria-pressed": String(!!on), text: t, title: ti || t, on: { click: f } }); if(!G) ED.gAff = null;
      const bascule = (k, t, ti) => puce(t + (gomPref(k) ? " ✓" : ""), gomPref(k), () => { if(occupe) return; gomPref(k, !gomPref(k)); buildTools(); }, ti), aff = (k, t, ti) => puce(t, ED.gAff === k, () => { if(occupe) return; ED.gAff = ED.gAff === k ? null : k; buildTools(); }, ti);
      const fl = (t, d, ti) => el("button", { class: "chip", style: "min-width:46px;font-size:20px;line-height:1", text: t, title: ti, "aria-label": ti, ...(nv < 2 ? { disabled: "" } : {}), on: { click: () => variante(d) } });
      if(!isRaw()) tools.append(s, el("div", { class: "row mil" }, [bascule("objet", "Détecter l'objet", "Le trait est ajusté à la forme de l'objet"), bascule("ia", "IA", "L'IA imagine ce qu'il y a derrière ; la photo ne quitte pas l'appareil")]));
      else tools.append(s);
      if(G && (nv > 1 || G.reste)) tools.append(el("div", { class: "row mil gvar" }, [fl("‹", -1, "Proposition précédente"), el("span", { style: "flex:0 0 auto;min-width:150px;text-align:center;font-size:13px;color:#ddd", "aria-live": "polite", text: (iv + 1) + "/" + (nv + G.reste) + " · " + (G.noms[iv] || "Matière voisine") + (G.reste ? " …" : "") }), fl("›", 1, "Proposition suivante")]));
      tools.append(el("p", { style: "margin:4px 22px 8px;color:#aaa;font-size:13px;line-height:1.4;text-align:center", text: isRaw() ? "La gomme travaille sur la photo développée : touchez RAW pour en sortir, ou enregistrez puis rouvrez la photo." : ED.gAff === "plus" ? "Passez le doigt sur ce qu'il faut effacer en plus (une ombre, un bord)." : ED.gAff === "moins" ? "Passez le doigt sur ce qui doit revenir." : G ? "Passez à un autre objet, ou affinez celui-ci." : "Coloriez ou entourez ce qui doit disparaître. Deux doigts pour zoomer." }),
        el("div", { class: "row mil", style: "gap:3px;padding:4px 4px" }, [...(G ? [aff("plus", "＋ Ajouter", "Effacer un peu plus"), aff("moins", "－ Retirer", "Effacer un peu moins")] : []), ...(n ? [el("button", { class: "chip", text: "Tout remettre", title: "Remettre " + (n > 1 ? "les " + n + " objets effacés" : "l'objet effacé"), on: { click: () => { if(occupe) return; snap(); delete ED.P.gomme; buildTools(); redraw(); } } })] : []), el("button", { class: "chip on", text: "Terminé", on: { click: () => { ED.gAff = null; ED.tab = "rap"; ED.resetZoom(); buildTools(); redraw(); } } })]));
    }
    else if(ED.tab === "visage"){
      root.querySelector('.tab[data-t="rap"]').classList.add("on"); const F = VISG[srcK()], V = ED.P.visage || { peau: 0, yeux: 0, dents: 0 }, def = { peau: 35, yeux: 25, dents: 25 };
      [["peau", "Peau"], ["yeux", "Yeux"], ["dents", "Dents"]].forEach(([k, n]) => { const s = slider(0, 100, 1, Math.round(V[k] * 100), v => v ? String(v) : "non", v => { ED.P.visage = { ...V, ...(ED.P.visage || {}), [k]: v / 100 }; }, null, () => { ED.P.visage = { ...V, ...(ED.P.visage || {}), [k]: def[k] / 100 }; return def[k]; }); s.prepend(el("span", { style: "flex:0 0 74px;font-size:13px;color:#bbb", text: n })); if(F && !F.length) s.querySelector("input").disabled = true; tools.appendChild(s); });
      tools.append(el("p", { style: "margin:2px 18px 6px;color:#888;font-size:12px;text-align:center", text: !F ? "Recherche des visages…" : F.length ? F.length + (F.length > 1 ? " visages reconnus" : " visage reconnu") + (F.some(f => f.profil) ? " (" + F.filter(f => f.profil).length + " de profil : peau seulement)" : "") + ". Les traits et le grain de la peau ne changent pas." : "Aucun visage reconnu sur cette photo." }),
        el("div", { class: "row", style: "justify-content:center" }, [...(visageOn(ED.P) ? [el("button", { class: "chip", text: "Retirer", on: { click: () => { if(occupe) return; snap(); delete ED.P.visage; ED.tab = "rap"; buildTools(); redraw(); } } })] : []), el("button", { class: "chip on", text: "Terminé", on: { click: () => { ED.tab = "rap"; ED.resetZoom(); buildTools(); redraw(); } } })]));
    }
    else if(ED.tab === "decor"){
      /* 🏞 fond remplacé derrière les personnes ; il se règle ensuite comme un vrai (Ajuster › Arrière-plan) */
      root.querySelector('.tab[data-t="rap"]').classList.add("on"); const pret = !!GENS[srcK()] && !!FND, P = ED.P, puce = (t, on, f, ti) => el("button", { class: "chip" + (on ? " on" : ""), text: t, title: ti || t, on: { click: f } });
      if(pret){ P.gens = GENS[srcK()].cle; const c = cropCanvas(geo, P), s = 150 / Math.max(c.width, c.height), th = document.createElement("canvas"); th.width = Math.round(c.width * s); th.height = Math.round(c.height * s); th.getContext("2d").drawImage(c, 0, 0, th.width, th.height);
        const vig = d => { const o = document.createElement("canvas"); o.width = th.width; o.height = th.height; const g = o.getContext("2d"); g.drawImage(th, 0, 0); const x = g.getImageData(0, 0, o.width, o.height); adjust(x, adjPart({ ...P, decor: d ? { id: d } : null }, isRaw())); g.putImageData(x, 0, 0); return o; }, moi = ED, act = (P.decor || {}).id || "";
        const met = id => { snap(); if(id) ED.P.decor = { id }; else delete ED.P.decor; const x = row.scrollLeft; buildTools(); const n = tools.querySelector(".row"); if(n) n.scrollLeft = x; redraw(); }, fi = el("input", { type: "file", accept: "image/*", style: "display:none" });
        const prend = async (src, nom) => { try{ const c = await srcCanvas(src, IOS ? 1800 : 2800); if(ED !== moi) return; const id = "perso" + ++DIMGN; DIMG.set(id, c); while(DIMG.size > 4){ const v = [...DIMG.keys()].find(k => k !== id && k !== (ED.P.decor || {}).id); DIMG.delete(v); } met(id); }catch(e){ console.error(e); if(ED === moi) flash("Cette image n'a pas pu être lue"); } };
        fi.addEventListener("change", () => { if(fi.files[0]) prend({ file: fi.files[0] }); });
        const row = el("div", { class: "row" }, [...FND.DECORS.map(([id, n]) => el("button", { class: "ft" + (act === id ? " on" : ""), title: n, on: { click: () => met(id) } }, [vig(id), el("span", { text: n })])), ...[...DIMG.keys()].map(id => el("button", { class: "ft" + (act === id ? " on" : ""), title: "Mon image", on: { click: () => met(id) } }, [vig(id), el("span", { text: "Mon image" })])),
          el("button", { class: "ft", title: "Choisir une image de cet appareil", on: { click: () => fi.click() } }, [el("i", { class: "plus", text: "＋" }), el("span", { text: "Mes images" })]), el("button", { class: "ft", title: "Choisir une photo de l'album", on: { click: async () => { const p = await pickAlbum("Choisir la photo qui servira de fond"); if(p && ED === moi){ flash("Lecture de " + p.name + "…"); prend({ id: p.id }); } } } }, [el("i", { class: "plus", text: "＋" }), el("span", { text: "De l'album" })])]);
        tools.append(row, fi); requestAnimationFrame(() => { const on = row.querySelector(".on"); on && on.scrollIntoView({ inline: "center", block: "nearest" }); }); }
      else tools.appendChild(el("p", { style: "margin:22px 22px;color:#aaa;font-size:13px;line-height:1.4;text-align:center", text: occupe ? "Détourage des personnes sur votre appareil. La première fois, un téléchargement de 16 Mo est nécessaire." : ED.sansGens ? "Aucune personne reconnue sur cette photo." : "Détourage indisponible." }));
      const vers = t => () => { ED.tab = "adj"; choisirZone(t); };
      tools.appendChild(el("div", { class: "row mil" }, [...(pret ? [puce("☀ Premier plan", false, vers("sujet"), "Régler la lumière et les couleurs des personnes seules"), puce("☀ Arrière-plan", false, vers("fond"), "Régler la lumière et les couleurs du fond seul")] : !occupe ? [puce("Réessayer", false, () => { ED.sansGens = false; preparerGens(); buildTools(); })] : []), puce("Terminé", true, () => { ED.tab = "rap"; ED.resetZoom(); buildTools(); redraw(); })]));
    }
    else if(ED.tab === "masque"){
      root.querySelector('.tab[data-t="rap"]').classList.add("on"); const L = ED.P.masques || []; if(ED.mq == null || !L[ED.mq]) ED.mq = L.length ? L.length - 1 : null; const m = L[ED.mq], puce = (t, on, f, ti) => el("button", { class: "chip" + (on ? " on" : ""), text: t, title: ti || t, on: { click: f } });
      const maj = f => { ED.P.masques = ED.P.masques.map((x, i) => i === ED.mq ? f({ ...x, adj: { ...x.adj } }) : x); }, a = pvSrc.width / pvSrc.height;
      const plus = t => { snap(); const o = { t, adj: {}, a, ...(zonesOk && !ED.sansGens && (t === "sujet" || t === "fond") ? { p: 1 } : {}) }; if(t === "cercle") Object.assign(o, { x: .5, y: .45, r: .22, e: 1, doux: .6 }); if(t === "degrade") Object.assign(o, { x: .5, y: 0, x2: .5, y2: .5 }); if(t === "pinceau") o.traits = []; if(t === "couleur") Object.assign(o, { pts: [], tol: 50 });
        if(t === "ciel"){ const d = cropCanvas(geo, ED.P), x = d.getContext("2d").getImageData(0, 0, d.width, d.height); ED.cielBlanc = !cielZone(x); } ED.sansCarte = false; ED.P.masques = [...(ED.P.masques || []), o]; ED.mq = ED.P.masques.length - 1; ED.mvoir = false; ED.mef = false; buildTools(); redraw(); };
      const r1 = el("div", { class: "row" }, [...L.map((x, i) => puce(MASQ[x.t][1] + " " + MASQ[x.t][0] + (L.filter(z => z.t === x.t).length > 1 ? " " + (L.slice(0, i + 1).filter(z => z.t === x.t).length) : ""), i === ED.mq, () => { ED.mq = i; buildTools(); redraw(); })), ...Object.entries(MASQ).filter(([t]) => !MAUTO[t] || !L.some(x => x.t === t)).map(([t, [n]]) => puce("＋ " + n, false, () => plus(t), "Ajouter un masque : " + n))]); tools.appendChild(r1);
      if(!m) tools.appendChild(el("p", { style: "margin:10px 22px;color:#aaa;font-size:13px;line-height:1.4;text-align:center", text: "Choisissez la zone à régler : le reste de la photo ne changera pas." }));
      else { const k = ED.mk || "expo", nk = ADJ.find(z => z[0] === k)[1];
        tools.appendChild(el("div", { class: "row" }, MADJ.map(z => puce(ADJ.find(q => q[0] === z)[1] + (Math.abs(m.adj[z] || 0) > .001 ? " •" : ""), z === k, () => { ED.mk = z; const x = tools.querySelectorAll(".row")[1].scrollLeft; buildTools(); tools.querySelectorAll(".row")[1].scrollLeft = x; }))));
        const sl = slider(-100, 100, 1, Math.round((m.adj[k] || 0) * 100), v => (v > 0 ? "+" : "") + v, v => { maj(x => { x.adj[k] = v / 100; return x; }); if(m.t === "couleur" && ED.mvoir) voirZone(false); }, () => {}, () => { maj(x => { x.adj[k] = 0; return x; }); return 0; }); sl.querySelector("input").setAttribute("aria-label", nk); tools.appendChild(sl);
        if(m.t === "pinceau"){ const s = slider(6, 60, 1, ED.mTaille || 26, v => String(v), v => { ED.mTaille = v; montreRond(0); }, tailleFin, () => { ED.mTaille = 26; return 26; }); s.prepend(el("span", { style: "flex:0 0 74px;font-size:13px;color:#bbb", text: "Taille" })); tools.appendChild(s); }
        if(m.t === "couleur"){ const s = slider(0, 100, 1, m.tol, v => String(v), v => { maj(x => { x.tol = v; x.z = null; return x; }); voirZone(true); }, null, () => { maj(x => { x.tol = 50; x.z = null; return x; }); voirZone(true); return 50; }); s.prepend(el("span", { style: "flex:0 0 74px;font-size:13px;color:#bbb", text: "Précision" })); s.querySelector("input").setAttribute("aria-label", "Précision"); if(!m.pts.length) s.querySelector("input").disabled = true; tools.appendChild(s); }
        if(m.t === "cercle"){ const s = slider(0, 100, 1, Math.round(m.doux * 100), v => v + " %", v => maj(x => { x.doux = v / 100; return x; }), null, () => { maj(x => { x.doux = .6; return x; }); return 60; }); s.prepend(el("span", { style: "flex:0 0 74px;font-size:13px;color:#bbb", text: "Douceur" })); tools.appendChild(s); }
        const sansCiel = () => { const c = cropCanvas(geo, ED.P), q = Math.min(1, 500 / Math.max(c.width, c.height)), t = document.createElement("canvas"); t.width = Math.round(c.width * q); t.height = Math.round(c.height * q); const x = t.getContext("2d"); x.drawImage(c, 0, 0, t.width, t.height); return !alphaCiel(x.getImageData(0, 0, t.width, t.height), ED.P.carte ? carteVue(ED.P) : null); };
        const aide = { couleur: m.t !== "couleur" ? "" : !m.pts.length ? "Touchez sur la photo la couleur à délimiter." : ED.mef ? "Touchez ce qui doit sortir de la zone." : "Touchez une autre couleur pour l'ajouter. Précision plus haute = zone plus serrée.", cercle: "Glissez dans le cercle pour le déplacer, à l'extérieur pour l'agrandir.", degrade: "Tracez du côté à régler vers le côté à laisser.", pinceau: ED.mef ? "Passez le doigt sur ce qui doit sortir de la zone." : "Passez le doigt sur la zone à régler." }[m.t] || (m.t === "ciel" && (!ED.cielBlanc || CARTES[srcK()]) ? (sansCiel() ? "Pas de ciel trouvé sur cette photo." : "Zone recalculée sur chaque photo.") : m.p ? (GENS[srcK()] ? "Personnes détourées automatiquement, zone recalculée sur chaque photo." : "Détourage des personnes sur votre appareil…") : !CARTES[srcK()] ? (ED.sansCarte ? "Calcul impossible : vérifiez la connexion." : "Calcul des distances sur votre appareil…") : "Zone recalculée sur chaque photo.");
        tools.appendChild(el("p", { style: "margin:2px 18px 4px;color:#888;font-size:12px;text-align:center", text: aide }));
        tools.appendChild(el("div", { class: "row mil" }, [...(m.t === "pinceau" ? [puce(ED.mef ? "Effacer ✓" : "Effacer", ED.mef, () => { ED.mef = !ED.mef; buildTools(); }, "Retirer des morceaux de la zone")] : []), ...(m.t === "couleur" ? [puce("Retirer", ED.mef, () => { ED.mef = !ED.mef; buildTools(); }, "Les prochains appuis retirent de la zone"), puce("Partout", !!m.part, () => { snap(); maj(x => { x.part = !x.part; x.z = null; return x; }); ED.mvoir = true; buildTools(); redraw(); }, "Prendre cette couleur dans toute la photo, pas seulement d'un seul tenant")] : []), puce("Voir la zone", !!ED.mvoir, () => { ED.mvoir = !ED.mvoir; buildTools(); redraw(); }), puce("Inverser", !!m.inv, () => { snap(); maj(x => { x.inv = !x.inv; return x; }); buildTools(); redraw(); }), puce("Supprimer", false, () => { snap(); ED.P.masques = ED.P.masques.filter((_, i) => i !== ED.mq); ED.mq = null; buildTools(); redraw(); }), puce("Terminé", false, () => { ED.tab = "rap"; ED.mvoir = false; ED.resetZoom(); buildTools(); redraw(); })])); }
      if(!m) tools.appendChild(el("div", { class: "row", style: "justify-content:center" }, [puce("Terminé", true, () => { ED.tab = "rap"; ED.resetZoom(); buildTools(); redraw(); })]));
      requestAnimationFrame(() => { const on = r1.querySelector(".on"); on && on.scrollIntoView({ inline: "center", block: "nearest" }); });
    }
    else if(ED.tab === "flou"){
      const F = ED.P.flou, pret = !!CARTES[srcK()];
      if(!pret && !occupe) setTimeout(preparer, 0);   /* seulement la carte des distances : aucun flou sans un geste */
      const G = ED.P.flou || (ED.P.flou = { k: 0, zone: .2, avant: false }); if(pret && G.min == null) miseAuPoint(G);
      const lig = (nom, s) => { s.prepend(el("span", { style: "flex:0 0 74px;font-size:13px;color:#bbb", text: nom })); if(!pret) s.querySelector("input").disabled = true; return s; };
      const cur = f => { f(ED.P.flou); };
      tools.append(
        lig("Ouverture", slider(0, 100, 1, Math.round(G.k * 100), v => flouTxt(v / 100), v => { cur(F => F.k = v / 100); }, null, () => { cur(F => F.k = 0); })),
        lig("Zone nette", slider(0, 100, 1, Math.round(G.zone * 100), v => v + " %", v => { cur(F => F.zone = v / 100); }, null, () => { cur(F => F.zone = .2); return 20; })),
        el("div", { class: "row", style: "justify-content:center" }, [
          el("button", { class: "chip" + (!G.pt ? " on" : ""), text: "Net : visages", title: "Remettre la mise au point sur les visages", on: { click: () => { if(!CARTES[srcK()]) return; snap(); ED.P.flou = { ...ED.P.flou, avant: false }; miseAuPoint(ED.P.flou); buildTools(); redraw(); } } }),
          el("button", { class: "chip" + (G.avant ? " on" : ""), text: "Premier plan flou", title: "Flouter aussi ce qui est devant les sujets", on: { click: () => { snap(); ED.P.flou = { ...ED.P.flou, avant: !ED.P.flou.avant }; if(ED.P.flou.avant && ED.P.flou.k <= .001) ED.P.flou.k = .45; buildTools(); redraw(); } } })]),
        el("p", { style: "margin:4px 18px 0;color:#888;font-size:12px;text-align:center", text: pret ? "Touchez la photo à l'endroit qui doit rester net." : "Calcul sur votre appareil : la photo n'est envoyée nulle part." }));
    }
    else {
      const asp = el("div", { class: "row" });
      ASPECTS.forEach(([id, n]) => asp.appendChild(el("button", { class: "chip" + (ED.P.aspect === id ? " on" : ""), on: { click: () => { snap(); if(id === "original" || ED.P.aspect === "libre" || ED.P.aspect === "original") ED.P.portrait = debout(); ED.P.aspect = id; fitAspect(); buildTools(); redraw(); } } }, [document.createTextNode(n.toUpperCase())])));
      const acts = el("div", { class: "row", style: "justify-content:center;gap:9px" }, [
        el("button", { class: "ic", title: "Pivoter de 90°", "aria-label": "Pivoter de 90°", text: "⟲", on: { click: () => { snap(); ED.P.rot = (ED.P.rot + 3) % 4; ED.P.portrait = !ED.P.portrait; ED.P.crop = { x: 0, y: 0, w: 1, h: 1 }; fitAspect(); redraw(); } } }),
        el("button", { class: "ic", title: "Miroir", "aria-label": "Miroir", text: "⇋", on: { click: () => { snap(); ED.P.flip = !ED.P.flip; ED.P.rot = (4 - ED.P.rot) % 4; ED.P.angle = -ED.P.angle; ED.P.ph = -(ED.P.ph || 0); const c = ED.P.crop; c.x = 1 - c.x - c.w; redraw(); } } }),
        el("button", { class: "pill", style: "white-space:nowrap;padding:0 12px;height:38px;font-size:14px", text: "✨ Droit", title: "Redresser automatiquement : horizon et murs", on: { click: () => { const R = redresse(drawGeo(base(ED.P), { ...ED.P, angle: 0, pv: 0, ph: 0 }, 1)); if(!R || (Math.abs(R.angle - ED.P.angle) < .15 && Math.abs(R.pv - (ED.P.pv || 0)) < .03)){ flash(R || geoChanged({ ...ED.P, crop: { x: 0, y: 0, w: 1, h: 1 }, rot: 0, flip: false }) ? "Rien à redresser de plus" : "Déjà droite, ou pas assez de lignes sûres : utilisez le curseur Redresser"); return; } snap(); Object.assign(ED.P, { angle: R.angle, pv: R.pv, ph: 0 }); buildTools(); redraw(); flash("Redressée : " + R.angle.toFixed(1).replace(".", ",") + "°" + (R.pv ? ", verticales corrigées" : "")); } } }),
        el("button", { class: "ic", title: "Orientation du cadre (portrait / paysage)", "aria-label": "Orientation du cadre", text: "▯▭", style: "font-size:13px", on: { click: () => { snap(); ED.P.portrait = !ED.P.portrait; fitAspect(); redraw(); } } }),
        el("button", { class: "pill", text: "Réinitialiser", on: { click: () => { snap(); Object.assign(ED.P, { rot: 0, flip: false, angle: 0, pv: 0, ph: 0, crop: { x: 0, y: 0, w: 1, h: 1 }, aspect: "libre" }); buildTools(); redraw(); } } })
      ]);
      const lig = (nom, s) => { s.prepend(el("span", { style: "flex:0 0 74px;font-size:13px;color:#bbb", text: nom })); return s; }, sg = v => (v > 0 ? "+" : "") + v;
      tools.append(asp, acts, lig("Redresser", slider(-45, 45, .1, ED.P.angle, v => (+v).toFixed(1) + "°", v => { ED.P.angle = v; }, null, () => { ED.P.angle = 0; })),
        lig("Verticales", slider(-100, 100, 1, Math.round((ED.P.pv || 0) * 100), sg, v => { ED.P.pv = v / 100; }, null, () => { ED.P.pv = 0; })), lig("Horizontales", slider(-100, 100, 1, Math.round((ED.P.ph || 0) * 100), sg, v => { ED.P.ph = v / 100; }, null, () => { ED.P.ph = 0; })));
    }
    updUI();
  }
  /* rapport largeur/hauteur visé, en pixels */
  /* photo affichée debout ? Un format choisi part dans le même sens qu'elle ; ▯▭ le retourne ensuite si on veut */
  const debout = () => { const [w, h] = frameSize(pvSrc.width, pvSrc.height, ED.P); return h > w; };
  const targetRatio = () => { const a = ASPECTS.find(x => x[0] === ED.P.aspect); let r = a && a[2]; if(ED.P.aspect === "original") r = Math.max(ED.P.ratio0, 1 / ED.P.ratio0); if(!r) return 0; const land = !ED.P.portrait; return land ? r : 1 / r; };
  function fitAspect(){
    const r = targetRatio(); if(!r || !geo){ if(geo) geoKey = ""; return; }
    if(gkey(ED.P) !== geoKey){ geo = drawGeo(vue(ED.P), ED.P, 1); geoKey = gkey(ED.P); }
    const c = ED.P.crop, FW = geo.width, FH = geo.height;
    let w = c.w * FW, h = c.h * FH, cx = (c.x + c.w / 2) * FW, cy = (c.y + c.h / 2) * FH;
    if(c.w > .999 || c.h > .999){ w = FW; h = FH; }   /* cadre encore bord à bord : on repart de la photo entière, sinon il rétrécit à chaque changement de format */
    if(w / h > r) w = h * r; else h = w / r;
    if(w > FW){ w = FW; h = w / r; } if(h > FH){ h = FH; w = h * r; }
    const x = clamp(cx - w / 2, 0, FW - w), y = clamp(cy - h / 2, 0, FH - h);
    ED.P.crop = { x: x / FW, y: y / FH, w: w / FW, h: h / FH };
  }

  /* gestes : recadrage (glisser la photo, tirer les bords, pincer), zoom d'inspection (pincer, double-toucher), appui long = Avant */
  ED.Vfix = null; ED.zv = { z: 1, x: 0, y: 0 };
  function viewRect(){
    if(ED.Vfix) return ED.Vfix;
    const c = ED.P.crop, m = .12, x0 = Math.max(0, c.x - c.w * m), y0 = Math.max(0, c.y - c.h * m), x1 = Math.min(1, c.x + c.w * (1 + m)), y1 = Math.min(1, c.y + c.h * (1 + m));
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  const ZMAX = 6, ZTAP = 2.5;
  const applyZoom = doux => { if(nt){ if(doux) netCache(); else { const z = ED.zv; nt.style.transform = `translate(${z.x}px,${z.y}px) scale(${z.z})`; } } netPlan(doux ? 300 : 200); const z = ED.zv; cv.style.transition = doux ? "transform .24s ease-out" : "none"; cv.style.transform = z.z !== 1 || z.x || z.y ? `translate(${z.x}px,${z.y}px) scale(${z.z})` : ""; };
  /* garde la photo dans l'écran : pas de vide d'un côté quand elle dépasse de l'autre */
  const zoomBorne = v => { const z = clamp(v.z, 1, ZMAX); if(z < 1.02) return { z: 1, x: 0, y: 0 };
    const mx = Math.max(0, (cv.offsetWidth * z - stage.clientWidth) / 2), my = Math.max(0, (cv.offsetHeight * z - stage.clientHeight) / 2); return { z, x: clamp(v.x, -mx, mx), y: clamp(v.y, -my, my) }; };
  /* zoom z tel que le point de la photo qui était sous « de » (avec le zoom v) arrive sous « vers » */
  const zoomSous = (v, z, de, vers) => { const b = stage.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2; return { z, x: vers.x - cx - (de.x - cx - v.x) / v.z * z, y: vers.y - cy - (de.y - cy - v.y) / v.z * z }; };
  const zoomFin = () => { const v = zoomBorne(ED.zv); if(v.z !== ED.zv.z || Math.abs(v.x - ED.zv.x) > .5 || Math.abs(v.y - ED.zv.y) > .5){ ED.zv = v; applyZoom(true); } };
  ED.resetZoom = doux => { ED.zv = { z: 1, x: 0, y: 0 }; applyZoom(doux === true); };
  const doubleAppui = pt => { if(ED.zv.z > 1.02) return ED.resetZoom(true); ED.zv = zoomBorne(zoomSous(ED.zv, ZTAP, pt, pt)); applyZoom(true); };
  new ResizeObserver(() => { if(ED === moiZ && !PTS.size) zoomFin(); }).observe(stage);
  /* doigt -> position dans la photo et rayon de la gomme (le même à l'écran quel que soit le zoom : zoomer = gommer plus fin) */
  function masqueTire(e){ const t = ED.mtire, p = versPhoto(e); if(!t || !p) return; const m = clone(t.m0), a = pvSrc.width / pvSrc.height; t.fait = true;
    if(m.t === "cercle"){ if(t.dedans){ m.x = clamp(m.x + p[0] - t.p[0], 0, 1); m.y = clamp(m.y + p[1] - t.p[1], 0, 1); } else m.r = clamp(Math.hypot(p[0] - m.x, (p[1] - m.y) / a), .03, 1.2); }
    else if(m.t === "degrade"){ if(Math.hypot(p[0] - t.p[0], (p[1] - t.p[1]) / a) < .02) return; Object.assign(m, { x: t.p[0], y: t.p[1], x2: p[0], y2: p[1] }); }
    else { t.trace = t.trace || []; t.trace.push([+p[0].toFixed(4), +p[1].toFixed(4)]); m.traits = [...m.traits, { r: t.r, ef: !!ED.mef, p: t.trace }]; }
    ED.P.masques = ED.P.masques.map((x, i) => i === ED.mq ? m : x); redraw(); }
  function pointGomme(e, taille){ const a = versPhoto(e); if(!a) return null; const b = cv.getBoundingClientRect(), R = taille || ED.gTaille || 18, d = e.clientX + 4 < b.right ? 4 : -4, z = versPhoto({ clientX: e.clientX + d, clientY: e.clientY }); if(!z) return null;
    const W = pvSrc.width, H = pvSrc.height; return { x: a[0], y: a[1], r: Math.hypot((z[0] - a[0]) * W, (z[1] - a[1]) * H) / 4 * R / W, u: (e.clientX - b.left) / b.width, v: (e.clientY - b.top) / b.height, ru: R / b.width }; }
  const PTS = new Map(); let drag = null, pinch = null, moved = false, dep = null, appui = null, attente = null;   /* dep : premier contact ; appui : dernier appui bref ; attente : action d'un appui simple, retenue le temps de voir si un second suit */
  const presAppui = t => appui && t.le - appui.le < 320 && Math.hypot(t.x - appui.x, t.y - appui.y) < 34;
  const retenir = f => { const a = { go: () => { clearTimeout(a.t); if(attente === a) attente = null; if(ED === moiZ) f(); } }; a.t = setTimeout(a.go, 330); attente = a; };
  const moiZ = ED;
  const dist = () => { const a = [...PTS.values()]; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); };
  const mid = () => { const a = [...PTS.values()]; return { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 }; };
  const toGeo = (e, V) => { const b = cv.getBoundingClientRect(); return [V.x + (e.clientX - b.left) / b.width * V.w, V.y + (e.clientY - b.top) / b.height * V.h, b]; };
  const fitCrop = (c) => { c.w = clamp(c.w, .05, 1); c.h = clamp(c.h, .05, 1); c.x = clamp(c.x, 0, 1 - c.w); c.y = clamp(c.y, 0, 1 - c.h); return c; };
  stage.addEventListener("pointerdown", e => {
    stage.setPointerCapture(e.pointerId); PTS.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if(PTS.size === 1){ moved = false; dep = { x: e.clientX, y: e.clientY, le: e.timeStamp, haut: ED.undo[ED.undo.length - 1], seul: true };
      if(attente && !presAppui(dep)) attente.go(); }
    else if(dep) dep.seul = false;
    if(PTS.size === 1) cacheRond();
    if(PTS.size === 2){   /* deux doigts : pincer */
      clearTimeout(ED.lp); if(ED.cmp){ ED.cmp = false; tag.hidden = true; }
      drag = null; ED.Vfix = null; if(ED.trait && !occupe){ ED.trait = null; redraw(); } if(ED.mtire){ ED.P = ED.mtire.avant; ED.mtire = null; redraw(); }
      pinch = { d0: dist(), m0: mid(), c0: { ...ED.P.crop }, z0: { ...ED.zv }, snapped: false };
      return;
    }
    if(PTS.size > 2) return;
    if(ED.tab === "gomme"){ if(occupe || isRaw()) return; const p = pointGomme(e); if(p){ ED.trait = [p]; redraw(); } return; }
    if(ED.tab === "masque" && (ED.P.masques || [])[ED.mq] && !MAUTO[ED.P.masques[ED.mq].t] && ED.P.masques[ED.mq].t !== "couleur"){ const m = ED.P.masques[ED.mq], p = versPhoto(e); if(!p) return; const a = pvSrc.width / pvSrc.height; ED.mtire = { p, m0: clone(m), avant: clone(ED.P), dedans: m.t === "cercle" && Math.hypot(p[0] - m.x, (p[1] - m.y) / a) < m.r * .75 };
      if(m.t === "pinceau"){ const g = pointGomme(e, ED.mTaille || 26); if(!g){ ED.mtire = null; return; } ED.mtire.r = g.r; masqueTire(e); } return; }
    if(ED.tab !== "crop"){
      drag = ED.zv.z > 1.001 ? { pan: true, sx: e.clientX, sy: e.clientY, z0: { ...ED.zv } } : null;
      clearTimeout(ED.lp); ED.lp = setTimeout(() => { if(moved || presAppui(dep)) return; ED.cmp = true; chercheAvant(); tag.hidden = false; tag.textContent = AV.fini ? AV.nom || "Avant · photo ouverte" : "Avant · chargement…"; redraw(); }, 260);
      return;
    }
    const V = viewRect(), [u, v, b] = toGeo(e, V), c = ED.P.crop, tol = 28 / b.width * V.w, tolY = 28 / b.height * V.h;
    const nl = Math.abs(u - c.x) < tol, nr = Math.abs(u - (c.x + c.w)) < tol, nt = Math.abs(v - c.y) < tolY, nb = Math.abs(v - (c.y + c.h)) < tolY;
    const inside = u > c.x && u < c.x + c.w && v > c.y && v < c.y + c.h;
    const mode = (nl || nr || nt || nb) ? { l: nl, r: nr, t: nt, b: nb } : inside ? "move" : "move";
    snap();
    if(mode === "move"){ drag = { mode, sx: e.clientX, sy: e.clientY, c: { ...c }, V, bw: b.width, bh: b.height }; }   /* glisser = déplacer la photo sous le cadre */
    else { ED.Vfix = V; drag = { mode, u, v, c: { ...c } }; }
  });
  stage.addEventListener("pointermove", e => {
    if(!PTS.has(e.pointerId)) return;
    if(PTS.size > 1 || (dep && Math.hypot(e.clientX - dep.x, e.clientY - dep.y) > 8)) moved = true;
    PTS.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if(pinch && PTS.size === 2){
      const s = dist() / Math.max(1, pinch.d0), m = mid();
      if(ED.tab === "crop"){
        if(!pinch.snapped){ snap(); pinch.snapped = true; }
        const c0 = pinch.c0, cx = c0.x + c0.w / 2, cy = c0.y + c0.h / 2; let w = c0.w / s, h = c0.h / s;
        const big = Math.max(w, h); if(big > 1){ w /= big; h /= big; } if(Math.min(w, h) < .05){ const k = .05 / Math.min(w, h); w *= k; h *= k; }
        ED.P.crop = fitCrop({ x: cx - w / 2, y: cy - h / 2, w, h }); redraw();
      } else {
        ED.zv = zoomSous(pinch.z0, clamp(pinch.z0.z * s, .8, ZMAX), pinch.m0, m); applyZoom(); montreRond(1200);   /* la photo suit les doigts ; remise en place au lâcher */
      }
      return;
    }
    if(drag && drag.pan){ if(moved){ const v = zoomBorne({ z: drag.z0.z, x: drag.z0.x + e.clientX - drag.sx, y: drag.z0.y + e.clientY - drag.sy }); ED.zv = v; applyZoom(); } return; }
    if(ED.tab === "gomme"){ if(ED.trait && !occupe && PTS.size === 1){ const p = pointGomme(e); if(p){ ED.trait.push(p); redraw(); } } return; }
    if(ED.mtire){ if(PTS.size === 1 && moved) masqueTire(e); return; }
    if(!drag) return;
    if(drag.mode === "move"){
      const du = (e.clientX - drag.sx) / drag.bw * drag.V.w, dv = (e.clientY - drag.sy) / drag.bh * drag.V.h;
      ED.P.crop = fitCrop({ ...drag.c, x: drag.c.x - du, y: drag.c.y - dv }); redraw(); return;
    }
    const [u, v] = toGeo(e, ED.Vfix || viewRect()), d = drag, c0 = d.c, du = u - d.u, dv = v - d.v; let { x, y, w, h } = c0;
    const MIN = .05;
    if(d.mode.l){ const nx = clamp(x + du, 0, x + w - MIN); w += x - nx; x = nx; }
    if(d.mode.r){ w = clamp(w + du, MIN, 1 - x); }
    if(d.mode.t){ const ny = clamp(y + dv, 0, y + h - MIN); h += y - ny; y = ny; }
    if(d.mode.b){ h = clamp(h + dv, MIN, 1 - y); }
    const r = targetRatio();
    if(r){ const FW = geo.width, FH = geo.height; let pw = w * FW, ph = h * FH;
      if(d.mode.l || d.mode.r){ ph = pw / r; } else { pw = ph * r; }
      if(ph > FH){ ph = FH; pw = ph * r; } if(pw > FW){ pw = FW; ph = pw / r; }
      const nw = pw / FW, nh = ph / FH;
      if(d.mode.l) x = c0.x + c0.w - nw; if(d.mode.t) y = c0.y + c0.h - nh;
      w = nw; h = nh; x = clamp(x, 0, 1 - w); y = clamp(y, 0, 1 - h); }
    ED.P.crop = { x, y, w, h }; redraw();
  });
  const up = e => {
    if(!PTS.delete(e.pointerId)) return;
    if(pinch && PTS.size < 2){ pinch = null; if(ED.tab !== "crop"){ const r = [...PTS.values()][0]; if(r) drag = { pan: true, sx: r.x, sy: r.y, z0: { ...ED.zv } }; } }   /* le doigt qui reste continue à déplacer la photo */
    if(PTS.size) return;
    clearTimeout(ED.lp); if(ED.tab !== "crop"){ zoomFin(); netPlan(); }
    if(drag && drag.pan) drag = null;
    const bref = e.type === "pointerup" && dep && dep.seul && !moved && e.timeStamp - dep.le < 260 && ED.tab !== "crop", d = dep; dep = null;
    if(bref && presAppui(d)){   /* second appui au même endroit : zoom ; ce que le premier avait fait est repris */
      const a = appui; appui = null; if(attente){ clearTimeout(attente.t); attente = null; } ED.trait = null; if(ED.mtire){ ED.P = ED.mtire.avant; ED.mtire = null; } ED.cmp = false; tag.hidden = !occupe;
      if(ED.tab === "masque" && ED.undo.length && ED.undo[ED.undo.length - 1] !== a.haut) ED.P = ED.undo.pop();
      doubleAppui({ x: e.clientX, y: e.clientY }); redraw(); return;
    }
    appui = bref ? d : null;
    if(ED.tab === "gomme"){ if(ED.trait && !occupe){ const go = () => { if(ED.trait && ED.tab === "gomme" && !occupe) gommer(ED.trait.map(({ x, y, r }) => ({ x, y, r }))); else if(!occupe){ ED.trait = null; redraw(); } }; if(e.type !== "pointerup"){ ED.trait = null; redraw(); } else if(bref) retenir(go); else go(); } return; }
    if(ED.tab === "masque" && !ED.cmp && bref && !occupe && ((ED.P.masques || [])[ED.mq] || {}).t === "couleur"){ const pt = versPhoto(e), n = ED.mq; if(pt) retenir(() => { const m = (ED.P.masques || [])[n]; if(ED.tab !== "masque" || ED.mq !== n || !m || m.t !== "couleur" || (ED.mef && !m.pts.length)) return; snap();
      ED.P.masques = ED.P.masques.map((x, i) => i === n ? { ...x, z: null, pts: [...x.pts, { x: +pt[0].toFixed(4), y: +pt[1].toFixed(4), ...(ED.mef ? { ef: 1 } : {}) }] } : x); ED.mvoir = true; buildTools(); redraw(); }); }
    if(ED.tab === "flou" && !ED.cmp && bref && CARTES[srcK()]){ const pt = versPhoto(e); if(pt) retenir(() => { if(ED.tab !== "flou" || !ED.P.flou) return; snap(); ED.P.flou = { ...ED.P.flou }; if(ED.P.flou.k <= .001) ED.P.flou.k = .45; const s0 = { ...ED.P.flou }; miseAuPoint(s0); miseAuPoint(ED.P.flou, pt); ED.P.flou.avant = ED.P.flou.avant || ED.P.flou.max < s0.min - .08;   /* mise au point derrière les sujets : ils deviennent flous */ buildTools(); redraw(); flash("Mise au point ici", 1200); }); }
    if(ED.mtire){ const t = ED.mtire; ED.mtire = null; if(e.type !== "pointerup") ED.P = t.avant; else if(JSON.stringify(t.avant.masques) !== JSON.stringify(ED.P.masques)){ ED.undo.push(t.avant); if(ED.undo.length > 80) ED.undo.shift(); ED.redo = []; } redraw(); return; }
    if(ED.cmp){ ED.cmp = false; tag.textContent = "Après"; redraw(); setTimeout(() => { if(!ED || !ED.cmp) tag.hidden = true; }, 700); }
    drag = null; if(ED.Vfix){ ED.Vfix = null; redraw(); } else if(ED.tab === "crop") redraw();
  };
  stage.addEventListener("contextmenu", e => e.preventDefault());
  /* iPhone : deux doigts zooment la photo, jamais la page (même si un doigt touche les outils) */
  root.addEventListener("gesturestart", e => e.preventDefault(), { passive: false });
  root.addEventListener("touchmove", e => { if(e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
  stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);

  /* amélioration automatique (un second appui annule) */
  function auto(){
    snap();
    if(ED.autoOn){ ["expo", "noir", "con", "vib", "sh", "hl"].forEach(k => ED.P.adj[k] = 0); ED.autoOn = false; q('[data-a="auto"]').classList.remove("on"); buildTools(); redraw(); return; }
    const s = 200 / Math.max(geo.width, geo.height), c = document.createElement("canvas"); c.width = Math.round(geo.width * s); c.height = Math.round(geo.height * s);
    c.getContext("2d").drawImage(cropCanvas(geo, ED.P), 0, 0, c.width, c.height);
    Object.assign(ED.P.adj, autoAdj(c, isRaw(), ED.P.adj.expo));
    ED.autoOn = true; q('[data-a="auto"]').classList.add("on"); buildTools(); redraw();
  }

  /* 📋 copier les réglages : gardés sur cet appareil, à coller ensuite sur une sélection de photos depuis la galerie */
  function copyClip(){
    if(!copiables(ED.P).length){ tag.hidden = false; tag.textContent = "Aucun réglage à copier"; setTimeout(() => { tag.hidden = true; }, 2000); return; }
    copieDlg(ED.P, photo.name, () => {
      tag.hidden = false; tag.textContent = "📋 Réglages copiés"; setTimeout(() => { tag.hidden = true; }, 2500);
      const b = q('[data-a="copy"]'); b.textContent = "✓"; setTimeout(() => { b.textContent = "📋"; }, 1500);
      A().clipChanged && A().clipChanged();
    });
  }

  /* bascule JPEG <-> négatif */
  async function toggleRaw(){ if(!RAW && !rawFile) return;
    const b = q('[data-a="raw"]');
    const sansTraits = () => { const n = (ED.P.masques || []).length; if(n) ED.P.masques = ED.P.masques.filter(m => MAUTO[m.t]); if(n && ED.P.masques.length < n) flash("Masques dessinés retirés : le négatif n'a pas le même cadrage"); };
    if(RAW){ snap(); sansTraits(); RAW = null; rawKey = ""; pvSrc = jpgPv; ED.P.crop = { x: 0, y: 0, w: 1, h: 1 }; geoKey = ""; b.classList.remove("on"); b.textContent = "RAW"; buildTools(); redraw(); return; }
    b.disabled = true; msg.textContent = "Téléchargement du négatif " + rawFile.name + "…";
    try{
      const buf = await fetchBuf(rawFile.id);
      msg.textContent = "Décodage du négatif…";
      const d = await decodeRaw(buf, true);
      snap(); sansTraits();
      RAW = { file: rawFile, pv: shrinkLin(d.data, d.w, d.h, IOS ? 1400 : 1800) };
      ED.P.crop = { x: 0, y: 0, w: 1, h: 1 }; ED.P.ratio0 = RAW.pv.w / RAW.pv.h; rawKey = ""; geoKey = "";
      b.classList.add("on"); b.textContent = "RAW ✓"; msg.textContent = "";
      tag.hidden = false; tag.textContent = "Négatif " + rawFile.name; setTimeout(() => { tag.hidden = true; }, 2500);
      buildTools(); redraw();
    }catch(e){ console.error(e); msg.textContent = ""; alert("Le négatif n'a pas pu être ouvert (" + (e.message || e) + ")."); }
    b.disabled = false;
  }

  /* enregistrement */
  function dialog(html, wire){ const d = el("div", { class: "dlg" }); d.innerHTML = `<div class="box">${html}</div>`; root.appendChild(d); wire(d, () => d.remove()); return d; }
  function askSave(){
    if(!A().BO.role) return askGuest();
    if(rawDirect && !target) return askCreate();
    const photo = target;
    const P = ED.P, ALB = A(), twin = ALB.CP.get(photo.id), kind = ALB.KIND.get(photo.id);
    const twinLabel = kind === "nb" ? "couleur" : "noir & blanc";
    const geoOn = geoChanged(P) && twin && !isRaw();
    const needName = ALB.BO.role !== "admin";
    const savedName = (() => { try{ return localStorage.getItem("ed_who") || ""; }catch(e){ return ""; } })();
    dialog(`<h3>Enregistrer la retouche</h3>
      <label><input type="radio" name="m" value="replace" checked><span>Remplacer la photo<small>La version actuelle est conservée dans l'historique : Alexis peut la récupérer à tout moment.</small></span></label>
      <label><input type="radio" name="m" value="copy"><span>Enregistrer une copie<small>La copie se place juste après l'originale dans l'album.</small></span></label>
      ${geoOn ? `<label><input type="checkbox" name="tw" checked><span>Appliquer aussi le recadrage / redressement à la version ${twinLabel}<small>Seuls la rotation, le redressement et le recadrage sont repris ; les réglages de couleur restent sur cette photo.</small></span></label>` : ""}
      ${needName ? `<label style="display:block">Votre prénom (pour l'historique)<input type="text" name="who" value="${savedName.replace(/"/g, "&quot;")}" maxlength="40"></label>` : ""}
      <p class="st" style="color:#ffd27a;min-height:1.2em;margin:8px 0 0"></p>
      <div class="acts"><button class="pill" data-x>Annuler</button><button class="pill ok" data-go>Enregistrer</button></div>`,
      (d, done) => {
        d.querySelector("[data-x]").onclick = done;
        d.querySelector("[data-go]").onclick = async () => {
          const st = d.querySelector(".st"), go = d.querySelector("[data-go]"); go.disabled = true;
          const mode = d.querySelector('input[name="m"]:checked').value, withTwin = geoOn && d.querySelector('input[name="tw"]').checked;
          let who = needName ? d.querySelector('input[name="who"]').value.trim() : "Alexis";
          if(needName){ try{ localStorage.setItem("ed_who", who); }catch(e){} who = (who || "Client") + " (client)"; }
          try{
            /* aperçu immédiat (définition écran) ; la pleine définition est calculée et envoyée en arrière-plan */
            const pv = cropCanvas(drawGeo(vue(P), P, 1), P), pg = pv === pvSrc ? null : pv.getContext("2d");
            const pc = document.createElement("canvas"); pc.width = pv.width; pc.height = pv.height; const cg = pc.getContext("2d"); cg.drawImage(pv, 0, 0);
            if(adjChanged(P)){ const d0 = cg.getImageData(0, 0, pc.width, pc.height); adjust(d0, adjPart(P, isRaw())); cg.putImageData(d0, 0, 0); }
            const preview = { blob: await new Promise(r => pc.toBlob(r, "image/jpeg", .9)), w: pc.width, h: pc.height };
            const P0 = clone(P), bmp = full.bmp, buf = full.buf, rawSrc = RAW && RAW.file, net = avecFlou(P0);
            const G = { ...fresh(), rot: P.rot, flip: P.flip, angle: P.angle, pv: P.pv || 0, ph: P.ph || 0, crop: clone(P.crop), aspect: P.aspect };
            ALB.startSave({ photo, mode, who, ops: opsText(P0) + (rawSrc ? " — depuis le négatif " + rawSrc.name : ""), preview, twinId: withTwin ? twin : "",
              recette: rawSrc ? { v: 1, raw: rawSrc.id, auto: !!ED.autoOn, P: { adj: P0.adj, filtre: P0.filtre, filtreF: P0.filtreF, rot: P0.rot, flip: P0.flip, angle: P0.angle, crop: P0.crop, aspect: P0.aspect, lights: P0.lights || [], courbe: P0.courbe || null, flou: P0.flou || null, ciel: P0.ciel || null, sujet: P0.sujet || null, pv: P0.pv || 0, ph: P0.ph || 0, masques: sansZone(P0.masques), visage: P0.visage || null, decor: decorOn(P0) && !DIMG.has(P0.decor.id) ? P0.decor : null } } : null,
              makeFull: async () => {
                let c;
                if(rawSrc){   /* négatif : décodage pleine définition (demi-définition si la mémoire manque) */
                  const rb = await fetchBuf(rawSrc.id);
                  let dd; try{ dd = await decodeRaw(rb.slice(0), false); }catch(err){ console.warn("RAW pleine définition impossible, demi-définition", err); dd = await decodeRaw(rb, true); }
                  const sc = Math.min(1, Math.sqrt(MAX_PX / (dd.w * dd.h)));
                  const base = rawStage(dd.data, dd.w, dd.h, effAdj(P0), Math.round(dd.w * sc), Math.round(dd.h * sc)); dd.data = null;
                  c = renderFull(net(base), adjPart(P0, true), true);
                } else c = renderFull(net(bmp), P0, true);
                const blob = await encode(c, buf), r = { blob, data: await b64(blob), w: c.width, h: c.height };
                if(withTwin){ const tf = await loadFull(twin), tc = renderFull(tf.bmp, G, false), tb = await encode(tc, tf.buf);
                  r.pair = { blob: tb, data: await b64(tb), w: tc.width, h: tc.height, ops: opsText(G) + " (repris de la version " + (kind === "nb" ? "N&B" : "couleur") + ")" }; }
                return r;
              } });
            close();
          }catch(e){ console.error(e); st.textContent = "Échec de la préparation (" + ALB.boErr(e) + ")."; go.disabled = false; }
        };
      });
  }
  /* ✎ invité : toujours une copie (l'original ne change pas), rangée dans « Retouches des invités » ; Alexis et les clients peuvent la garder à la place de l'original */
  function askGuest(){
    const P = ED.P, ALB = A(), name0 = ALB.guestName ? ALB.guestName() : "";
    dialog(`<h3>Enregistrer votre retouche</h3>
      <p style="margin:0 0 10px;opacity:.85;font-size:14px;line-height:1.45">Votre version est enregistrée <b>en copie</b> dans l'onglet « Retouches des invités ». La photo d'origine ne change pas. Si elle leur plaît, les personnes fêtées pourront la garder dans l'album.</p>
      <label style="display:block">Votre prénom et votre nom<input type="text" name="who" value="${name0.replace(/"/g, "&quot;")}" maxlength="60" autocomplete="name" placeholder="ex. Julie Martin"></label>
      <p class="st" style="color:#ffd27a;min-height:1.2em;margin:8px 0 0"></p>
      <div class="acts"><button class="pill" data-x>Annuler</button><button class="pill ok" data-go>Enregistrer la copie</button></div>`,
      (d, done) => {
        d.querySelector("[data-x]").onclick = done;
        d.querySelector("[data-go]").onclick = async () => {
          const st = d.querySelector(".st"), go = d.querySelector("[data-go]"), inp = d.querySelector('input[name="who"]'), who = inp.value.trim();
          if(who.length < 2){ st.textContent = "Indiquez votre nom (il s'affiche sous votre retouche)."; inp.focus(); return; }
          go.disabled = true; if(ALB.setGuestName) ALB.setGuestName(who);
          try{
            const pv = cropCanvas(drawGeo(vue(P), P, 1), P);
            const pc = document.createElement("canvas"); pc.width = pv.width; pc.height = pv.height; const cg = pc.getContext("2d"); cg.drawImage(pv, 0, 0);
            if(adjChanged(P)){ const d0 = cg.getImageData(0, 0, pc.width, pc.height); adjust(d0, adjPart(P, false)); cg.putImageData(d0, 0, 0); }
            const preview = { blob: await new Promise(r => pc.toBlob(r, "image/jpeg", .9)), w: pc.width, h: pc.height };
            const P0 = clone(P), bmp = full.bmp, buf = full.buf, net = avecFlou(P0);
            ALB.startSave({ photo, mode: "gcopy", who, ops: opsText(P0), preview,
              makeFull: async () => { const c = renderFull(net(bmp), P0, true), blob = await encode(c, buf); return { blob, data: await b64(blob), w: c.width, h: c.height }; } });
            close();
          }catch(e){ console.error(e); st.textContent = "Échec de la préparation (" + ALB.boErr(e) + ")."; go.disabled = false; }
        };
      });
  }
  /* négatif sans photo couleur : on propose de la créer */
  function askCreate(){
    const P = ED.P, ALB = A(), name = photo.name.replace(/\.[^.]+$/, "") + ".jpg";
    const needName = ALB.BO.role !== "admin", savedName = (() => { try{ return localStorage.getItem("ed_who") || ""; }catch(e){ return ""; } })();
    dialog(`<h3>Créer la photo couleur ?</h3>
      <p style="margin:0 0 8px;line-height:1.4">Ce négatif n'a pas encore de photo développée. La photo <b>${name}</b> sera créée dans l'onglet Couleur (créé s'il n'existe pas), à sa place dans la chronologie, en pleine définition.</p>
      ${needName ? `<label style="display:block">Votre prénom (pour l'historique)<input type="text" name="who" value="${savedName.replace(/"/g, "&quot;")}" maxlength="40"></label>` : ""}
      <p class="st" style="color:#ffd27a;min-height:1.2em;margin:8px 0 0"></p>
      <div class="acts"><button class="pill" data-x>Annuler</button><button class="pill ok" data-go>Créer la photo</button></div>`,
      (d, done) => {
        d.querySelector("[data-x]").onclick = done;
        d.querySelector("[data-go]").onclick = async () => {
          const st = d.querySelector(".st"), go = d.querySelector("[data-go]"); go.disabled = true;
          let who = needName ? d.querySelector('input[name="who"]').value.trim() : "Alexis";
          if(needName){ try{ localStorage.setItem("ed_who", who); }catch(e){} who = (who || "Client") + " (client)"; }
          try{
            const pv = cropCanvas(drawGeo(vue(P), P, 1), P), pc = document.createElement("canvas"); pc.width = pv.width; pc.height = pv.height; const cg = pc.getContext("2d"); cg.drawImage(pv, 0, 0);
            if(adjChanged(P)){ const d0 = cg.getImageData(0, 0, pc.width, pc.height); adjust(d0, adjPart(P, true)); cg.putImageData(d0, 0, 0); }
            const preview = { blob: await new Promise(r => pc.toBlob(r, "image/jpeg", .9)), w: pc.width, h: pc.height };
            const P0 = clone(P);
            ALB.startSave({ photo, mode: "create", name, who, ops: opsText(P0) + " — depuis le négatif " + photo.name, preview,
              recette: { v: 1, raw: photo.id, auto: !!ED.autoOn, P: { adj: P0.adj, filtre: P0.filtre, filtreF: P0.filtreF, rot: P0.rot, flip: P0.flip, angle: P0.angle, crop: P0.crop, aspect: P0.aspect, lights: P0.lights || [], courbe: P0.courbe || null, flou: P0.flou || null, ciel: P0.ciel || null, sujet: P0.sujet || null, pv: P0.pv || 0, ph: P0.ph || 0, masques: sansZone(P0.masques), visage: P0.visage || null, decor: decorOn(P0) && !DIMG.has(P0.decor.id) ? P0.decor : null } },
              makeFull: async () => {
                const rb = await fetchBuf(photo.id);
                let dd; try{ dd = await decodeRaw(rb.slice(0), false); }catch(err){ console.warn("RAW pleine définition impossible, demi-définition", err); dd = await decodeRaw(rb, true); }
                const sc = Math.min(1, Math.sqrt(MAX_PX / (dd.w * dd.h)));
                const base = rawStage(dd.data, dd.w, dd.h, effAdj(P0), Math.round(dd.w * sc), Math.round(dd.h * sc)); dd.data = null;
                const c = renderFull(net(base), adjPart(P0, true), true), blob = await encode(c, new Uint8Array([0xFF, 0xD8, 0xFF, 0xD9]).buffer);
                return { blob, data: await b64(blob), w: c.width, h: c.height };
              } });
            close();
          }catch(e){ console.error(e); st.textContent = "Échec de la préparation (" + ALB.boErr(e) + ")."; go.disabled = false; }
        };
      });
  }
  /* 🎨 reproduire un style : d'après une photo retouchée (les curseurs sont réglés) ou d'après un avant / après (la correction est apprise) */
  function flash(t, ms = 3500){ tag.hidden = false; tag.textContent = t; clearTimeout(ED.flashT); ED.flashT = setTimeout(() => { tag.hidden = true; }, ms); }
  function applyStyle(it, nom){
    snap();
    const P = ED.P, raw = isRaw();
    ADJ.forEach(([k]) => { if(!(raw && RAWK.includes(k))) P.adj[k] = 0; });     /* négatif : l'exposition et la balance du développement restent */
    if(!raw) P.filtre = ""; delete P.courbe;
    ED.autoOn = false; q('[data-a="auto"]').classList.remove("on");
    let m;
    if(it.courbe){ P.courbe = { ...clone(it.courbe), force: 1, nom: nom || "" }; ED.tool = "style"; m = "🎨 Style appliqué" + (it.courbe.exact === false ? " (cadrages différents : approché)" : "") + " · intensité réglable"; }
    else {
      rawRebuild(); geo = drawGeo(vue(P), P, 1); geoKey = gkey(P);
      const c = cropCanvas(geo, P), r = styleFit(smallData(c, 200), it.st, raw ? FITK.filter(k => !RAWK.includes(k)) : FITK);
      Object.assign(P.adj, r.adj); ED.tool = "expo";
      m = r.far ? "🎨 Photos assez différentes : style approché, ajustez les curseurs" : "🎨 Style repris : ajustez les curseurs si besoin";
    }
    ED.tab = "adj"; buildTools(); redraw(); flash(m);
  }
  function pickAlbum(title){
    return new Promise(res => {
      const sets = (A().styleSets && A().styleSets()) || [];
      if(!sets.length){ alert("Aucune photo dans l'album."); res(null); return; }
      const curN = A().curSetName ? A().curSetName() : "";
      let si = Math.max(0, sets.findIndex(x => x.name === curN));
      const d = dialog(`<h3>${title}</h3><select aria-label="Onglet de l'album"></select><div class="pick"></div><div class="acts"><button class="pill" data-x>Annuler</button></div>`,
        (d, done) => { d.querySelector("[data-x]").onclick = () => { done(); res(null); }; });
      const sel = d.querySelector("select"), grid = d.querySelector(".pick");
      sets.forEach((x, i) => sel.appendChild(el("option", { value: String(i), text: x.name + " (" + x.photos.length + ")" })));
      const show = () => { grid.innerHTML = ""; sets[si].photos.forEach(p => { const im = el("img", { src: A().thumb(p.id, 200), alt: p.name, title: p.name, loading: "lazy" }); im.onclick = () => { d.remove(); res(p); }; grid.appendChild(im); }); };
      sel.value = String(si); sel.onchange = () => { si = +sel.value; show(); }; show();
    });
  }
  function pickFile(){
    return new Promise(res => { const i = el("input", { type: "file", accept: "image/*", style: "display:none" }); root.appendChild(i);
      i.onchange = () => { const f = i.files && i.files[0]; i.remove(); res(f || null); }; i.click(); });
  }
  function styleDlg(){
    const S = { m: "ref", ref: null, bef: null, aft: null }, admin = A().BO.role === "admin";
    const LBL = { ref: "Photo retouchée", bef: "Avant", aft: "Après" };
    const d = dialog(`<h3>🎨 Reproduire un style</h3>
      <div class="seg"><button data-m="ref" class="on">D'après une photo retouchée</button><button data-m="pair">D'après un avant / après</button></div>
      <div data-p="ref"><p class="hint">Choisissez une photo dont le rendu vous plaît : les curseurs de cette photo sont réglés pour s'en rapprocher (lumière, contraste, couleurs). Vous pouvez ensuite les ajuster. Idéal entre photos d'une même série.</p>
        <div class="slots"><div class="slot" data-s="ref"></div></div></div>
      <div data-p="pair" hidden><p class="hint">Choisissez une même photo avant et après retouche : la correction est apprise, puis appliquée à cette photo avec un curseur d'intensité (outil « 🎨 Style » dans Ajuster).</p>
        <div class="slots"><div class="slot" data-s="bef"></div><div class="slot" data-s="aft"></div></div></div>
      <label><input type="checkbox" name="mem"><span>Mémoriser ce style sur cet appareil<input type="text" name="nom" maxlength="40" placeholder="Nom du style (ex. Soirée violette)"></span></label>
      <div data-memw hidden><small>Styles mémorisés (un appui l'applique) :</small><div class="mem"></div></div>
      <p class="st" style="color:#ffd27a;min-height:1.2em;margin:8px 0 0"></p>
      <div class="acts"><button class="pill" data-x>Annuler</button><button class="pill ok" data-go disabled>Appliquer</button></div>`,
      (d, done) => { d.querySelector("[data-x]").onclick = done; });
    const st = d.querySelector(".st"), go = d.querySelector("[data-go]"), nomI = d.querySelector('input[name="nom"]'), memC = d.querySelector('input[name="mem"]');
    nomI.addEventListener("input", () => { memC.checked = !!nomI.value.trim(); });
    const ready = () => S.m === "ref" ? !!S.ref : !!(S.bef && S.aft);
    const load = async (k, src, name) => {
      st.textContent = "Chargement de " + (name || "la photo") + "…";
      try{ S[k] = { c: await srcCanvas(src, 400), name, id: src.id || "", hist: !!src.hist }; st.textContent = ""; }
      catch(e){ console.error(e); st.textContent = "La photo n'a pas pu être chargée (" + (e.message || e) + ")."; }
      slots();
    };
    function slots(){
      d.querySelectorAll(".slot").forEach(sl => {
        const k = sl.dataset.s, v = S[k]; sl.innerHTML = "";
        const im = el("div", { class: "im", text: v ? "" : "aucune" }); if(v) im.style.backgroundImage = `url(${v.c.toDataURL("image/jpeg", .8)})`;
        const bt = el("div", { class: "bt" }, [
          el("button", { text: "Dans l'album", on: { click: async () => { const p = await pickAlbum(LBL[k] + " : choisir dans l'album"); if(p) load(k, { id: p.id }, p.name); } } }),
          el("button", { text: "Sur l'appareil", on: { click: async () => { const f = await pickFile(); if(f) load(k, { file: f }, f.name); } } })]);
        if(k === "bef" && admin && S.aft && S.aft.id && !S.aft.hist) bt.appendChild(el("button", { text: "Version d'origine de l'« Après »", title: "La première version de la photo « Après », gardée dans l'historique de l'album", on: { click: async () => {
          st.textContent = "Recherche dans l'historique…";
          try{ const ALB = A(), j = await ALB.boCall({ action: "history", pw: ALB.BO.pw, name: S.aft.name }); if(!j.ok) throw new Error(j.error);
            const e = (j.entries || []).find(x => x.histId); if(!e){ st.textContent = "Pas de version d'origine dans l'historique de " + S.aft.name + "."; return; }
            load("bef", { id: e.histId, hist: true }, S.aft.name + " (origine)");
          }catch(e){ st.textContent = "Historique indisponible (" + A().boErr(e) + ")."; } } } }));
        sl.append(el("b", { text: LBL[k] }), im, el("span", { class: "nm", text: v ? v.name : "" }), bt);
      });
      go.disabled = !ready();
    }
    function mems(){
      const l = getStyles(), w = d.querySelector("[data-memw]"), box = d.querySelector(".mem"); w.hidden = !l.length; box.innerHTML = "";
      l.forEach(x => box.appendChild(el("span", {}, [
        el("button", { text: (x.courbe ? "🎨 " : "◐ ") + x.nom, title: x.courbe ? "Style appris d'un avant / après" : "Style d'après une photo de référence", on: { click: () => { d.remove(); applyStyle(x, x.nom); } } }),
        el("button", { class: "x", text: "×", title: "Oublier ce style", "aria-label": "Oublier " + x.nom, on: { click: () => { if(confirm("Oublier le style « " + x.nom + " » ?")){ delStyle(x.nom); mems(); } } } })])));
    }
    d.querySelector(".seg").addEventListener("click", e => { const b = e.target.closest("[data-m]"); if(!b) return; S.m = b.dataset.m;
      d.querySelectorAll(".seg button").forEach(x => x.classList.toggle("on", x === b)); d.querySelectorAll("[data-p]").forEach(p => p.hidden = p.dataset.p !== S.m); go.disabled = !ready(); });
    go.onclick = async () => {
      go.disabled = true; st.textContent = "Analyse des photos…"; await new Promise(r => setTimeout(r, 40));
      try{
        const it = S.m === "ref" ? { st: styleStats(smallData(S.ref.c, 200)) } : { courbe: learnFrom(S.bef.c, S.aft.c) };
        const nom = memC.checked ? (nomI.value.trim() || (S.m === "ref" ? S.ref.name : S.aft.name).replace(/\.[^.]+$/, "")) : "";
        if(nom) putStyle({ nom, ...it, le: Date.now() });
        d.remove(); applyStyle(it, nom);
      }catch(e){ console.error(e); st.textContent = "Échec de l'analyse (" + (e.message || e) + ")."; go.disabled = false; }
    };
    slots(); mems();
  }
  /* historique des versions (Alexis) */
  async function showHist(){
    const ALB = A();
    const d = dialog(`<h3>Historique de cette photo</h3><div class="lst">Chargement…</div><div class="acts"><button class="pill" data-x>Fermer</button></div>`, (d, done) => { d.querySelector("[data-x]").onclick = done; });
    try{
      const j = await ALB.boCall({ action: "history", pw: ALB.BO.pw, name: (target || photo).name });
      if(!j.ok) throw new Error(j.error);
      const lst = d.querySelector(".lst"); lst.innerHTML = "";
      const es = (j.entries || []).slice().reverse();
      if(!es.length){ lst.textContent = "Aucune retouche enregistrée pour cette photo."; return; }
      es.forEach(x => {
        const row = el("div", { class: "hist" }, [
          x.histId ? el("img", { "data-h": x.histId, alt: "" }) : el("img", { alt: "" }),
          el("div", { html: `<b>${x.action}</b> · ${x.le}<br>${x.par || ""}${x.ops ? "<br><span style='color:#999'>" + x.ops + "</span>" : ""}${x.histId ? "<br><span style='color:#777'>vignette : version d'avant</span>" : ""}` })
        ]);
        if(x.histId){ const b = el("button", { class: "pill", text: "Restaurer" }); b.onclick = async () => {
          if(!confirm("Restaurer la version d'avant cette retouche (" + x.le + ") ? La version actuelle sera elle-même conservée dans l'historique.")) return;
          b.disabled = true; b.textContent = "…";
          try{ const r = await ALB.boSend({ action: "restore", histId: x.histId, who: "Alexis" }); ALB.afterSave(r.id, "replace"); }
          catch(e){ alert("Restauration impossible (" + ALB.boErr(e) + ")."); b.disabled = false; b.textContent = "Restaurer"; }
        }; row.appendChild(b); }
        lst.appendChild(row);
      });
      /* vignettes des versions d'avant : servies par le script (dossier fermé au public) ; à défaut, lien direct */
      const V = [...lst.querySelectorAll("img[data-h]")];
      for(let i = 0; i < V.length && d.isConnected; i += 8){ const L = V.slice(i, i + 8); let R = [];
        try{ const r = await ALB.boCall({ action: "histth", pw: ALB.BO.pw, ids: L.map(m => m.dataset.h) }); R = r.ok ? r.items : []; }catch(e){}
        L.forEach(m => { const r = R.find(y => y.id === m.dataset.h && y.b64); m.src = r ? "data:" + r.mime + ";base64," + r.b64 : ALB.thumb(m.dataset.h, 200); }); }
    }catch(e){ d.querySelector(".lst").textContent = "Historique indisponible (" + ALB.boErr(e) + ")."; }
  }

  root.querySelector(".top").addEventListener("click", e => {
    const a = e.target.closest("[data-a]"); if(!a) return;
    ({ close: tryClose, undo, redo, auto, save: askSave, hist: showHist, raw: toggleRaw, copy: copyClip })[a.dataset.a]();
  });
  root.querySelector(".tabs").addEventListener("click", e => { if(e.target.closest("[data-s]")){ styleDlg(); return; } const t = e.target.closest("[data-t]"); if(!t) return; ED.tab = t.dataset.t; ED.resetZoom && ED.resetZoom(); buildTools(); redraw(); });
  draw(); buildTools();
  if(rawDirect){ q('[data-a="raw"]').hidden = true; if(isAdmin && !target) q('[data-a="hist"]').hidden = true; await toggleRaw(); }
  /* photo développée depuis le négatif avec une « recette » : on rouvre le négatif avec les mêmes réglages (✨ Auto reste désactivable) */
  let rec = null; try{ rec = JSON.parse(photo.description || "{}").recette || null; }catch(e){}
  if(rec && !rawDirect && rawFile && !q('[data-a="raw"]').hidden){
    await toggleRaw();
    if(RAW){ Object.assign(ED.P, clone(rec.P), { crop: ED.P.crop, ratio0: ED.P.ratio0 }); ED.P.crop = rec.P.crop || ED.P.crop; ED.autoOn = !!rec.auto; q('[data-a="auto"]').classList.toggle("on", ED.autoOn);
      ED.undo = []; geoKey = ""; rawKey = ""; buildTools(); redraw(); tag.hidden = false; tag.textContent = "Réglages du développement repris" + (rec.auto ? " · ✨ Auto actif" : ""); setTimeout(() => { tag.hidden = true; }, 3000); }
  }
  /* réglage d'Alexis : ✨ Auto appliqué d'office (le bouton l'annule) ; un invité ouvre toujours la photo telle quelle */
  else if(A().BO.role && ((A().BO.settings) || { autoOpen: true }).autoOpen !== false){ try{ auto(); }catch(e){ console.warn("auto", e); } }
  ED.openP = JSON.stringify({ ...ED.P, carte: undefined, gens: undefined, masques: sansZone(ED.P.masques) || undefined, flou: flouOn(ED.P) ? ED.P.flou : undefined });
}

/* ---------- 📋 copier / coller les réglages sur une sélection ---------- */
const CLIPK = "ed_clip";
/* ce qui peut être copié : [clé, nom, est réglé ?, recopie dans Q] */
const LOTS = (() => { const lot = (id, nom, ks) => [id, nom, P => ks.some(k => Math.abs(P.adj[k] || 0) > .001), (Q, P) => ks.forEach(k => { Q.adj[k] = P.adj[k] || 0; }), ks]; return [
  lot("lum", "Lumière", ["expo", "bril", "hl", "sh", "con", "lum", "noir"]), lot("coul", "Couleur", ["sat", "vib", "chaleur", "teinte"]), lot("det", "Netteté et vignette", ["net", "vign"]),
  ["flt", "Filtre prédéfini", P => !!P.filtre, (Q, P) => { Q.filtre = P.filtre; Q.filtreF = P.filtreF; }],
  ["sty", "Style d'une photo", P => !!(P.courbe && P.courbe.force > .001), (Q, P) => { Q.courbe = P.courbe; }],
  ["ciel", "Ciel", P => cielOn(P), (Q, P) => { Q.ciel = P.ciel; }], ["suj", "Sujet en valeur", P => sujetOn(P), (Q, P) => { Q.sujet = P.sujet; }], ["vis", "Portrait", P => visageOn(P), (Q, P) => { Q.visage = P.visage; }], ["masq", "Masques automatiques", P => (P.masques || []).some(m => MAUTO[m.t] && masqueOn(m)), (Q, P) => { Q.masques = P.masques.filter(m => MAUTO[m.t] && masqueOn(m)); }], ["flou", "Flou d'arrière-plan", P => flouOn(P), (Q, P) => { Q.flou = P.flou; }],
  ["fnd", "Fond remplacé", P => decorOn(P) && !DIMG.has(P.decor.id), (Q, P) => { Q.decor = { ...P.decor }; }],
  ["cad", "Recadrage et rotation", P => !!P.rot || !!P.flip || P.crop.w < .999 || P.crop.h < .999, (Q, P) => Object.assign(Q, { rot: P.rot, flip: P.flip, crop: P.crop, aspect: P.aspect, portrait: P.portrait })],
  ["red", "Redressement et perspective", P => Math.abs(P.angle || 0) > .01 || perspOn(P), (Q, P) => { Q.angle = P.angle; Q.pv = P.pv || 0; Q.ph = P.ph || 0; }] ]; })();
const copiables = P => LOTS.filter(l => l[2](P)), ISOLES = { fnd: 1, ciel: 1, suj: 1, flou: 1, vis: 1, masq: 1 };
const lotCopie = (P, ids) => { const Q = { ...fresh(), ratio0: P.ratio0 }; LOTS.forEach(l => { if(ids.includes(l[0]) && l[2](P)) l[3](Q, P); }); return Q; };
/* « Copier les réglages » : une case par famille réellement réglée ; les cases décochées sont retenues d'une fois sur l'autre */
function copieDlg(P, name, fini){
  const L = copiables(P); let non = ["cad", "red"]; try{ non = JSON.parse(localStorage.getItem("ed_noncopie")) || non; }catch(e){}
  if(!$e("edpcss")){ const st = el("style", { id: "edpcss" }); st.textContent = PCSS; document.head.appendChild(st); }
  const root = el("div", { id: "edp", role: "dialog", "aria-label": "Copier les réglages" }), box = el("div", { class: "box" }); root.appendChild(box);
  const on = new Set(L.map(l => l[0]).filter(k => !non.includes(k))); if(!on.size) L.forEach(l => on.add(l[0]));
  const fermer = () => root.remove(), tout = el("button", { class: "lien" }), ok = el("button", { class: "ok", text: "Copier" });
  const cases = L.map(l => { const c = el("input", { type: "checkbox" }), d = opsText(lotCopie(P, [l[0]])); c.checked = on.has(l[0]); c.addEventListener("change", () => { c.checked ? on.add(l[0]) : on.delete(l[0]); maj(); });
    return [l[0], c, el("label", { class: "lot" }, [c, el("span", {}, [el("b", { text: l[1] }), el("small", { text: d + (ISOLES[l[0]] ? " · recalculé sur chaque photo" : l[0] === "cad" ? " · même cadre partout, à vérifier" : "") })])])]; });
  const maj = () => { ok.disabled = !on.size; tout.textContent = on.size === L.length ? "Tout décocher" : "Tout cocher"; };
  tout.addEventListener("click", () => { const v = on.size !== L.length; cases.forEach(([k, c]) => { c.checked = v; v ? on.add(k) : on.delete(k); }); maj(); });
  ok.addEventListener("click", () => { const n2 = new Set(non); L.forEach(l => on.has(l[0]) ? n2.delete(l[0]) : n2.add(l[0])); try{ localStorage.setItem("ed_noncopie", JSON.stringify([...n2])); }catch(e){} setClip(lotCopie(P, [...on]), name); fermer(); fini(); });
  box.append(el("div", { class: "tete" }, [el("h3", { text: "Copier les réglages" }), tout]), ...cases.map(c => c[2]));
  const reste = [gommeOn(P) && "la gomme", decorOn(P) && DIMG.has(P.decor.id) && "l'image de fond", P.lights && P.lights.length && "les éclairages", (P.masques || []).some(m => !MAUTO[m.t] && masqueOn(m)) && "les masques dessinés"].filter(Boolean); if(reste.length) box.appendChild(el("p", { class: "ops", text: "Propre à cette photo, donc non copié : " + reste.join(" et ") + "." }));
  box.appendChild(el("div", { class: "acts" }, [el("button", { text: "Annuler", on: { click: fermer } }), ok])); root.addEventListener("click", e => { if(e.target === root) fermer(); });
  maj(); document.body.appendChild(root);
}
export function getClip(){ try{ const c = JSON.parse(localStorage.getItem(CLIPK) || "null"); return c && c.P && c.P.adj ? c : null; }catch(e){ return null; } }
function setClip(P, name){
  const c = { P: { adj: { ...P.adj }, filtre: P.filtre || "", filtreF: P.filtreF, rot: P.rot, flip: !!P.flip, angle: P.angle, crop: { ...P.crop }, aspect: P.aspect, portrait: !!P.portrait, ratio0: P.ratio0 || 1, courbe: P.courbe ? clone(P.courbe) : null, ciel: cielOn(P) ? clone(P.ciel) : null, sujet: sujetOn(P) ? { ...P.sujet } : null, flou: flouOn(P) ? { k: P.flou.k, zone: P.flou.zone, avant: !!P.flou.avant } : null, pv: P.pv || 0, ph: P.ph || 0, visage: visageOn(P) ? { ...P.visage } : null, decor: decorOn(P) && !DIMG.has(P.decor.id) ? { ...P.decor } : null, masques: clone((P.masques || []).filter(m => MAUTO[m.t] && masqueOn(m))) }, ops: opsText({ ...P, gomme: null, masques: (P.masques || []).filter(m => MAUTO[m.t]) }), name, le: Date.now() };
  try{ localStorage.setItem(CLIPK, JSON.stringify(c)); }catch(e){}
}
const clipAdj = c => adjChanged({ ...fresh(), adj: { ...fresh().adj, ...c.P.adj }, filtre: c.P.filtre, courbe: c.P.courbe, ciel: c.P.ciel, sujet: c.P.sujet, masques: c.P.masques, decor: c.P.decor }) || flouOn(c.P) || visageOn(c.P);
const clipGeo = c => geoChanged({ ...fresh(), ...c.P, crop: { ...c.P.crop } });
/* Réglages à appliquer à une photo de W×H pixels. Le cadre garde son centre et sa taille relative ; à proportions fixes,
   il est réajusté à la photo et suit son orientation (cadre paysage sur une photo en largeur, portrait sur une photo en hauteur). */
function pasteP(c, useAdj, useGeo, W, H){
  const P = fresh();
  if(useAdj){ P.adj = { ...P.adj, ...c.P.adj }; P.filtre = c.P.filtre || ""; if(c.P.filtreF != null) P.filtreF = c.P.filtreF; if(c.P.courbe) P.courbe = clone(c.P.courbe); if(c.P.ciel) P.ciel = clone(c.P.ciel); if(c.P.sujet) P.sujet = { ...c.P.sujet }; if(c.P.flou) P.flou = { ...c.P.flou }; if(c.P.visage) P.visage = { ...c.P.visage }; if(c.P.decor) P.decor = { ...c.P.decor }; if(c.P.masques && c.P.masques.length) P.masques = clone(c.P.masques); }
  if(useGeo){
    Object.assign(P, { rot: c.P.rot || 0, flip: !!c.P.flip, angle: c.P.angle || 0, pv: c.P.pv || 0, ph: c.P.ph || 0, aspect: c.P.aspect || "libre", portrait: !!c.P.portrait, crop: { ...c.P.crop } });
    const [FW, FH] = frameSize(W, H, P), r0 = c.P.ratio0 || 1, srcLand = (P.rot % 2 ? 1 / r0 : r0) >= 1;
    if(srcLand !== FW >= FH) P.portrait = !P.portrait;
    const a = ASPECTS.find(x => x[0] === P.aspect); let r = a && a[2]; if(P.aspect === "original") r = Math.max(W / H, H / W);
    if(r){ if(P.portrait) r = 1 / r;
      const cr = P.crop, area = cr.w * FW * cr.h * FH; let w = Math.sqrt(area * r), h = w / r;
      if(w > FW){ w = FW; h = w / r; } if(h > FH){ h = FH; w = h * r; }
      const x = clamp((cr.x + cr.w / 2) * FW - w / 2, 0, FW - w), y = clamp((cr.y + cr.h / 2) * FH - h / 2, 0, FH - h);
      P.crop = { x: x / FW, y: y / FH, w: w / FW, h: h / FH }; }
  }
  return P;
}
const escH = t => String(t == null ? "" : t).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
const PCSS = `
#edp{position:fixed;inset:0;z-index:300000;background:rgba(0,0,0,.6);display:grid;place-items:center;color:#f2f2f2;font:15px Jost,system-ui,sans-serif}
#edp .box{background:#1c1c1e;border-radius:16px;padding:20px;width:min(460px,92vw);max-height:86vh;overflow:auto}
#edp h3{margin:0 0 10px;font-weight:500;font-size:19px}
#edp label{display:flex;gap:10px;align-items:flex-start;padding:8px 0;line-height:1.35}
#edp input[type=text]{width:100%;padding:9px 10px;border-radius:8px;border:1px solid #444;background:#111;color:#fff;font:inherit;margin-top:4px}
#edp small{color:#999;display:block;margin-top:2px}
#edp .ops{margin:0 0 6px;font-size:13.5px;color:#bbb;line-height:1.4}
#edp .tete{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:6px}#edp .tete h3{margin:0}#edp button.lien{background:none;padding:8px 0;color:#ffd27a;font-size:14px}
#edp .lot{align-items:center;min-height:48px;border-top:1px solid #2c2c2e;cursor:pointer}#edp .lot b{font-weight:500}#edp .lot input{width:22px;height:22px;flex:none;accent-color:#ffd27a}
@media (max-width:480px){#edp{place-items:end center}#edp .box{width:100vw;border-radius:18px 18px 0 0;padding-bottom:max(20px,env(safe-area-inset-bottom))}#edp .acts button{flex:1;min-height:46px}}
#edp .aps .ap{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin:4px 0;align-items:center;font-size:13px;color:#bbb}#edp .aps canvas{width:100%;max-height:30vh;object-fit:contain;border-radius:6px;display:block}#edp [hidden]{display:none!important}
#edp .acts{position:sticky;bottom:-20px;background:#1c1c1e;padding:10px 0 12px;margin-bottom:-12px;flex-wrap:wrap;display:flex;justify-content:flex-end;gap:8px;margin-top:14px}
#edp button{font:inherit;border:0;cursor:pointer;border-radius:999px;padding:9px 18px;background:rgba(255,255,255,.12);color:#fff}
#edp button.ok{background:#ffd27a;color:#111;font-weight:600}
#edp button:disabled{opacity:.4}
#edp .bar[hidden]{display:none}
#edp label:has(input[type=radio]:disabled:not(:checked)){display:none}
#edp .bar{height:6px;border-radius:3px;background:#333;overflow:hidden;margin-top:10px}
#edp .bar i{display:block;height:100%;width:0;background:#ffd27a;transition:width .3s}
`;
/* Dialogue « Coller les réglages » sur les photos choisies dans la galerie. Une photo à la fois (mémoire du téléphone),
   chacune enregistrée comme une retouche normale : historique pour Alexis et les clients, copie dans « Retouches des invités » pour les invités. */
const pl = (n, m) => n + " " + m + (n > 1 ? "s" : "");
/* une photo à coller : calcul de l'aperçu et de quoi faire le fichier final ; null si le ciel seul est demandé et qu'il n'y en a pas */
async function colleUne(c, p, f, dire, cielSeul){
  const W = f.bmp.width, H = f.bmp.height, P = pasteP(c, clipAdj(c), clipGeo(c), W, H); let flouter = x => x;
  let pv = cropCanvas(drawGeo(f.bmp, P, Math.min(1, 1600 / Math.max(W, H))), P);
  if(visageOn(P)){ const q0 = Math.min(1, 1800 / Math.max(W, H)), t = document.createElement("canvas"); t.width = Math.round(W * q0); t.height = Math.round(H * q0); t.getContext("2d").drawImage(f.bmp, 0, 0, t.width, t.height); dire && dire("recherche des visages…");
    const m = await vsg(); if(!(await faceModel())){ FLP = null; throw new Error("visages indisponibles"); } const F = await findFaces(t, true);
    if(F.length){ flouter = x => m.applique(x, F, P.visage, MAX_PX); pv = cropCanvas(drawGeo(m.applique(t, F, P.visage), P, Math.min(1, 1600 / Math.max(t.width, t.height))), P); } }
  if(gensUtile(P)){ const q0 = Math.min(1, 1400 / Math.max(W, H)), t = document.createElement("canvas"); t.width = Math.round(W * q0); t.height = Math.round(H * q0); t.getContext("2d").drawImage(f.bmp, 0, 0, t.width, t.height);
    const R = await gensDe(t, "gcolle|" + p.id + "|" + Date.now(), dire); if(R) P.gens = R.cle; else { delete P.decor; P.masques = (P.masques || []).map(m => { const o = { ...m }; delete o.p; return o; }); } }   /* personne : le fond reste, la zone suit les distances */
  if(sujetOn(P) || flouOn(P) || ((cielOn(P) || (P.masques || []).some(m => m.t === "ciel")) && !cielDe(pv)) || masquesCarte(P, false)){   /* flou, ciel blanc ou sujet : il faut la carte des distances */
    const q0 = Math.min(1, 1400 / Math.max(W, H)), t = document.createElement("canvas"); t.width = Math.round(W * q0); t.height = Math.round(H * q0); t.getContext("2d").drawImage(f.bmp, 0, 0, t.width, t.height); const net0 = flouter;
    const R = await carteDe(t, "colle|" + p.id + "|" + Date.now(), dire); P.carte = R.cle;
    if(flouOn(P)){ const D = PDC.distance(R.C, R.vis.length ? R.vis : [{ x0: .4, x1: .6, y0: .4, y1: .7 }]); P.flou.min = Math.min(...D); P.flou.max = Math.max(...D);
      flouter = x => PDC.applique(net0(x), R.C, P.flou, 1600, MAX_PX); const z = PDC.applique(net0(t), R.C, P.flou, IOS ? 800 : 1000); pv = cropCanvas(drawGeo(z, P, Math.min(1, 1600 / Math.max(z.width, z.height))), P); }
    if(cielSeul && !cielPale(pv.getContext("2d").getImageData(0, 0, pv.width, pv.height), carteVue(P))) return null;
  }
  if(adjChanged(P)){ const g = pv.getContext("2d"), d = g.getImageData(0, 0, pv.width, pv.height); adjust(d, P); g.putImageData(d, 0, 0); }
  return { P, pv, flouter };
}
export function pasteDialog(photos, suite){   /* suite = lot interrompu à reprendre */
  return new Promise(resolve => {
    const c = suite ? suite.c : getClip(), ALB = A(); if(!c || !photos.length){ resolve(); return; }
    if(!$e("edpcss")){ const st = el("style", { id: "edpcss" }); st.textContent = PCSS; document.head.appendChild(st); }
    const role = ALB.BO.role, guest = !role, admin = role === "admin", hasG = clipGeo(c), cielSeul = !hasG && cielOn(c.P) && !flouOn(c.P) && !visageOn(c.P) && !adjChanged({ ...pasteP(c, true, false, 3, 2), ciel: null });
    const deja = photos.filter(p => { const d = ALB.gedInfo(p); return d.retouche; }), nd = deja.length;
    const savedName = guest ? (ALB.guestName ? ALB.guestName() : "") : (() => { try{ return localStorage.getItem("ed_who") || ""; }catch(e){ return ""; } })();
    const root = el("div", { id: "edp", role: "dialog", "aria-label": "Coller les réglages" });
    root.innerHTML = `<div class="box"><h3>Coller sur ${pl(photos.length, "photo")}</h3>
      <p class="ops">Réglages${c.name ? " de <b>" + escH(c.name) + "</b>" : ""} : ${escH(c.ops)}</p>
      ${hasG ? `<p class="ops">Le cadre copié s'adapte à l'orientation de chaque photo : à vérifier ensuite.</p>` : ""}
      ${nd ? `<label class="lot"><input type="checkbox" name="saute" ${suite && !suite.saute ? "" : "checked"}><span><b>Ne pas toucher ${nd > 1 ? "aux " + nd + " photos déjà retouchées" : "à la photo déjà retouchée"}</b><small>Décochez pour coller aussi dessus : les réglages s'ajoutent à la retouche existante.</small></span></label>` : ""}
      <button type="button" class="lien" data-ap>Voir un aperçu avant / après</button><div class="aps"></div>
      ${guest ? `<p style="margin:6px 0 4px;opacity:.85;font-size:14px;line-height:1.45">Vos versions sont enregistrées <b>en copies</b> dans l'onglet « Retouches des invités ». Les photos d'origine ne changent pas.</p>
        <label style="display:block">Votre prénom et votre nom<input type="text" name="who" value="${escH(savedName)}" maxlength="60" autocomplete="name" placeholder="ex. Julie Martin"></label>`
      : `<label><input type="radio" name="m" value="replace" checked><span>Remplacer les photos<small>${admin ? "Annulable d'un geste pendant 24 h, puis photo par photo dans l'historique." : "Les versions actuelles sont conservées : Alexis peut les récupérer à tout moment."}</small></span></label>
        <label><input type="radio" name="m" value="copy"><span>Enregistrer des copies<small>Chaque copie se place juste après son originale.</small></span></label>
        ${admin ? "" : `<label style="display:block">Votre prénom (pour l'historique)<input type="text" name="who" value="${escH(savedName)}" maxlength="40"></label>`}`}
      <p class="st" role="status" style="color:#ffd27a;min-height:1.2em;margin:8px 0 0"></p><div class="bar" hidden><i></i></div>
      <div class="acts"><button type="button" data-x>Annuler</button><button type="button" class="ok" data-go></button></div></div>`;
    document.body.appendChild(root);
    const q = s => root.querySelector(s), st = q(".st"), go = q("[data-go]"), x = q("[data-x]"), ap = q("[data-ap]"), sauter = () => !!(q('input[name="saute"]') && q('input[name="saute"]').checked);
    let running = false, stop = false, fait = !!suite, reste = null, veille = null;
    if(suite){ const m = q('input[name="m"][value="' + suite.mode + '"]'); if(m) m.checked = true; root.querySelectorAll('input[name="m"]').forEach(i => i.disabled = true); q("h3").textContent = "Reprendre le collage"; }
    else if(ALB.lotReste && ALB.lotReste().length) st.textContent = "Un collage interrompu attend encore (" + pl(ALB.lotReste().length, "photo") + "). Ce nouveau collage prendra sa place.";
    const liste = () => reste || photos.filter(p => !(sauter() && deja.includes(p)));
    const maj = () => { const k = liste().length; go.disabled = !k; go.textContent = k ? "Coller sur " + pl(k, "photo") : "Aucune photo à traiter"; }; maj();
    if(nd) q('input[name="saute"]').addEventListener("change", () => { q(".aps").innerHTML = ""; ap.hidden = false; maj(); });
    const close = () => { removeEventListener("beforeunload", guard); root.remove(); resolve(); };
    const guard = e => { if(running){ e.preventDefault(); e.returnValue = ""; } };
    addEventListener("beforeunload", guard);
    x.onclick = () => { if(running){ stop = true; x.disabled = true; x.textContent = "Arrêt après cette photo…"; return; } close(); };
    /* aperçu sur trois photos réparties dans la sélection : rien n'est enregistré */
    ap.onclick = async () => {
      const L = liste(); if(running || !L.length) return; running = true; ap.hidden = true; go.disabled = true; const Z = q(".aps"); Z.innerHTML = "";
      const E = [...new Set([0, L.length >> 1, L.length - 1])].map(i => L[i]);
      for(const p of E){ if(stop) break; st.textContent = "Aperçu : " + p.name + "…"; let f = null;
        try{ f = await loadFull(p.id); const q1 = Math.min(1, 700 / Math.max(f.bmp.width, f.bmp.height)), a = document.createElement("canvas"); a.width = Math.round(f.bmp.width * q1); a.height = Math.round(f.bmp.height * q1); a.getContext("2d").drawImage(f.bmp, 0, 0, a.width, a.height);
          const r = await colleUne(c, p, f, t => { st.textContent = "Aperçu : " + t; }, cielSeul); let b = null;
          if(r){ b = document.createElement("canvas"); const k = Math.min(1, 700 / Math.max(r.pv.width, r.pv.height)); b.width = Math.round(r.pv.width * k); b.height = Math.round(r.pv.height * k); b.getContext("2d").drawImage(r.pv, 0, 0, b.width, b.height); }
          Z.appendChild(el("div", { class: "ap" }, [a, b || el("span", { text: "Pas de ciel : photo laissée telle quelle" })])); }
        catch(e){ console.error(e); Z.appendChild(el("small", { text: p.name + " : aperçu impossible" })); }
        try{ f && f.bmp.close && f.bmp.close(); }catch(e){} }
      st.textContent = ""; running = false; if(stop){ close(); return; } maj();
    };
    go.onclick = async () => {
      if(fait && !reste && !suite) return;
      const inp = q('input[name="who"]'); let who = inp ? inp.value.trim() : "Alexis";
      if(guest && who.length < 2){ st.textContent = "Indiquez votre nom (il s'affiche sous vos retouches)."; inp.focus(); return; }
      if(guest){ ALB.setGuestName && ALB.setGuestName(who); }
      else if(!admin){ try{ localStorage.setItem("ed_who", who); }catch(e){} who = (who || "Client") + " (client)"; }
      const mode = guest ? "gcopy" : q('input[name="m"]:checked').value, L = liste(), n = L.length, laisse = reste ? 0 : photos.length - n;
      root.querySelectorAll("input").forEach(i => i.disabled = true); ap.hidden = true; q(".aps").innerHTML = "";
      running = true; stop = false; go.hidden = true; x.disabled = false; x.onclick = () => { stop = true; x.disabled = true; x.textContent = "Arrêt après cette photo…"; }; x.textContent = "Arrêter"; q(".bar").hidden = false; q(".bar i").style.width = "0";
      try{ veille = navigator.wakeLock && await navigator.wakeLock.request("screen"); }catch(e){}   /* l'écran du téléphone reste allumé */
      let ok = 0, k = 0, sans = 0; const rates = [], lot = fait && ALB.lotLit && ALB.lotLit() || { le: Date.now(), ops: c.ops, mode, items: [] }, retente = fait; let serie = 0;
      Object.assign(lot, { c, saute: sauter(), reste: L.map(p => p.id) }); suite = null; const garde = () => ALB.lotSet && ALB.lotSet(lot); garde();
      for(const p of L){
        if(stop || serie >= 3) break;
        k++; const pid = p.id, pre = "Photo " + k + "/" + n + " : " + p.name; st.textContent = pre + "…"; let f = null;
        try{
          f = await loadFull(p.id);
          const r = await colleUne(c, p, f, t => { st.textContent = pre + " : " + t; }, cielSeul);
          if(!r) sans++;
          else {
            const { P, pv, flouter } = r, bmp = f.bmp, buf = f.buf, av = { desc: p.description || "", meta: p.imageMediaMetadata, prive: ALB.isPriv(p) };
            const preview = { blob: await new Promise(z => pv.toBlob(z, "image/jpeg", .9)), w: pv.width, h: pv.height };
            const o = { photo: p, mode, who, quiet: true, retente, lance: lot.le, ops: "réglages collés : " + opsText(P), preview,
              makeFull: async () => { const cv = renderFull(flouter(bmp), P, true), blob = await encode(cv, buf); return { blob, data: await b64(blob), w: cv.width, h: cv.height }; } };
            lot.encours = { id: pid, name: p.name, ...av, avant: mode !== "replace" ? ALB.copiesDe(pid) : [] }; garde();
            if(await ALB.startSave(o) === false){ rates.push(p); serie++; }
            else { ok++; serie = 0; (o.fait || []).forEach(z => lot.items.push({ from: z.from, id: z.id, name: p.name, ...av })); }
            delete lot.encours;
          }
          if(!rates.includes(p)) lot.reste = lot.reste.filter(i => i !== pid);
        }catch(e){ console.error(e); rates.push(p); serie++; }
        garde();
        try{ f && f.bmp.close && f.bmp.close(); }catch(e){}
        q(".bar i").style.width = Math.round(k / n * 100) + "%";
      }
      try{ veille && await veille.release(); }catch(e){} veille = null;
      running = false; fait = true; reste = rates.concat(L.slice(k)); if(!reste.length) reste = null;
      st.textContent = (ok ? pl(ok, "photo") + " retouchée" + (ok > 1 ? "s" : "") : "Aucune photo retouchée") + (rates.length ? ", " + pl(rates.length, "échec") : "") + (sans ? ", " + sans + " sans ciel (inchangée" + (sans > 1 ? "s" : "") + ")" : "") + (laisse ? ", " + laisse + " déjà retouchée" + (laisse > 1 ? "s" : "") + " laissée" + (laisse > 1 ? "s" : "") + " de côté" : "") + (k < n ? ", " + (n - k) + " non traitée" + (n - k > 1 ? "s" : "") : "") + "." + (serie >= 3 ? " Arrêt après 3 échecs de suite : vérifiez la connexion, puis touchez Reprendre." : "") + (mode === "gcopy" && ok ? " Elles sont dans l'onglet « Retouches des invités »." : "");
      x.disabled = false; x.textContent = "Fermer"; x.onclick = close;
      go.hidden = !reste; go.disabled = false; if(reste) go.textContent = "Reprendre (" + reste.length + ")";
      const vieux = q("[data-un]"); if(vieux) vieux.remove();
      if(admin && ALB.lotGet && ALB.lotGet() && lot.items.length){ const u = el("button", { "data-un": "", text: "↩︎ Annuler ce collage" }); q(".acts").insertBefore(u, x);
        u.onclick = async () => { running = true; u.disabled = x.disabled = go.disabled = true; const R = await ALB.lotAnnule((a, b, nm) => { st.textContent = "Retour en arrière " + a + "/" + b + " : " + nm; }); running = false; x.disabled = false; go.hidden = true; if(R){ st.textContent = ALB.lotBilan(R); if(R.ko) u.disabled = false; else u.remove(); } }; }
      if(!reste){ lot.reste = []; garde(); }
    };
  });
}
