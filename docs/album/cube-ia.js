/* ✨ L'IA du photobooth dans le mode cube. Les écrans (thèmes, attente, choix des versions) sont ceux de photobooth-ia.js ; ici, seulement ce qui est propre au cube :
     ce qui est envoyé à l'IA   vrai cube : l'intérieur, sans le bois ; planche : le carré visible dans la case
     la version IA dans sa case  vrai cube : remise dans son cadre en bois ; boîte dessinée : au fond de la boîte, avec le décor de son thème
   Chaque photo garde sa prise d'origine (envoyée comme d'habitude, et montrée sur le mur) : s._ia = ses versions IA, s._p.va = celle que l'on a retenue. Changer de décor, de format ou de place ne redemande rien à l'IA. */
const cnv = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }), larg = x => x.naturalWidth || x.width, haut = x => x.naturalHeight || x.height;
/* dessine le carré central de im dans R, qu'il remplit */
const remplit = (g, im, R) => { const w = larg(im), h = haut(im), k = Math.max(R.w / w, R.h / h); g.imageSmoothingQuality = "high"; g.drawImage(im, R.x + (R.w - w * k) / 2, R.y + (R.h - h * k) / 2, w * k, h * k); };
/* le cadre en bois sans personne devant, médiane des photos du montage. → { c, R : son ouverture } */
function bois(S, M){ const N = S.map(s => s._p.nat).filter(Boolean); if(!N.length || !M) return null; const T = larg(N[0]), v = M.cubeVide(N.map(n => { const c = cnv(T, T), g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(n, 0, 0, T, T); return g.getImageData(0, 0, T, T); })), c = cnv(T, T), b = v.bords;
  c.getContext("2d").putImageData(v, 0, 0); return { c, R: { x: b[0] * T, y: b[1] * T, w: T * (1 - b[0] - b[2]), h: T * (1 - b[1] - b[3]) } }; }
function aEnvoyer(p, B){ const a = p.nat && B ? p.nat : p.src, k = p.nat && B ? larg(p.nat) / B.c.width : 1, R = p.nat && B ? { x: B.R.x * k, y: B.R.y * k, w: B.R.w * k, h: B.R.h * k } : { x: 0, y: 0, w: larg(a), h: haut(a) }, z = Math.min(R.w, R.h), T = Math.min(1280, z), c = cnv(T, T), g = c.getContext("2d");
  g.imageSmoothingQuality = "high"; g.drawImage(a, R.x + (R.w - z) / 2, R.y + (R.h - z) / 2, z, z, 0, 0, T, T); return { url: c.toDataURL("image/jpeg", .9), ratio: "1:1", c }; }
function variante(v, p, B){ if(v.va) return v.va; const z = Math.min(1200, larg(v.img), haut(v.img)), src = cnv(z, z); remplit(src.getContext("2d"), v.img, { x: 0, y: 0, w: z, h: z }); let nat = null;
  if(p.nat && B){ nat = cnv(B.c.width, B.c.height); const g = nat.getContext("2d"); g.drawImage(B.c, 0, 0); g.save(); g.beginPath(); g.rect(B.R.x, B.R.y, B.R.w, B.R.h); g.clip(); remplit(g, src, B.R); CUBEV.vignette(g, B.R, .4, false); g.restore(); nat._r = p.nat._r; }
  return v.va = { src, nat }; }

/* photo rouverte plus tard (« ✨ Modifier ») : s._r = rang de la version IA retenue */
export function remet(S, M){ const B = bois(S, M); S.forEach(s => { if(s._r >= 0 && s._ia && s._ia[s._r]) s._p.va = variante(s._ia[s._r], s._p, B); delete s._r; }); }
/* o : { boite, S : photos du montage, c : montage affiché, F : son format, places, M : cubes-moteur.js, call, esc, veille, refait() → montage redessiné, fini() } */
export function ouvrir(o){
  const { S, F, c } = o, B = bois(S, o.M), E0 = new Map(), pos = o.places(S.map(s => s._p), F), carre = S.length === 1 && c.width === c.height, h = (F.H - F.bande) / F.H / F.y;
  const slots = S.map((s, k) => carre ? [0, 0, 1, 1] : [pos[k] % F.x / F.x, Math.floor(pos[k] / F.x) * h, 1 / F.x, h]), pose = k => { if(!E0.has(k)) E0.set(k, aEnvoyer(S[k]._p, B)); return E0.get(k); };
  const V = S.flatMap((s, k) => [{ id: "o" + k, src: k, img: pose(k).c, nom: S.length > 1 ? "Photo d'origine" : "Ma photo" }, ...(s._ia || []).map(v => Object.assign(v, { src: k }))]);   // src : la place de la photo peut avoir changé depuis
  const retient = E => S.forEach((s, k) => { const v = E.V.find(x => x.id === E.cases[k]), L = E.V.filter(x => x.ia && x.src === k); s._ia = L.length ? L : undefined; s._p.va = v && v.ia ? variante(v, s._p, B) : undefined; });
  PBIAI.ouvrir({ cube: 1, boite: o.boite, slots, shots: S, fond: c, call: o.call, esc: o.esc, veille: o.veille, pose, maj(){},
    etat: { V, cases: S.map((s, k) => { const v = s._p.va && (s._ia || []).find(x => x.va === s._p.va); return v ? v.id : "o" + k; }), sel: Math.max(0, S.findIndex(s => s._ia)) },
    montage: (L, E) => { retient(E); return o.refait(); }, fini: (L, E) => { retient(E); o.fini(); }, normal: o.fini });
}
