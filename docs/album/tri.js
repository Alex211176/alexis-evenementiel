/* Tri automatique des négatifs (façon Aftershoot) — Alexis Événementiel 81
   Tout se calcule dans le navigateur, à partir des aperçus intégrés aux RAW :
   - netteté (variance du laplacien, globale et sur les visages),
   - visages et yeux fermés (MediaPipe Face Landmarker, modèle chargé une fois, rien n'est envoyé),
   - exposition (moyenne, hautes lumières et ombres bouchées),
   - rafales / doublons (heure de prise de vue + empreinte perceptuelle),
   puis on garde les meilleures selon un objectif (nombre ou pourcentage).
   Les rejets sont seulement marqués : aucun fichier ne bouge. Réservé au photographe. */

const A = () => window.ALB;
const MP = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0";
const MODEL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const REASON = { floue: "floue", yeux: "yeux fermés", rafale: "rafale", note: "note basse", scene: "scène déjà couverte", attente: "à analyser" };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

let FL = null, FLtry = false;
async function faceModel(st){
  if(FL || FLtry) return FL; FLtry = true;
  try{
    st("Chargement du détecteur de visages…");
    const v = await import(MP + "/vision_bundle.mjs");
    const fs = await v.FilesetResolver.forVisionTasks(MP + "/wasm");
    const opt = d => ({ baseOptions: { modelAssetPath: MODEL, delegate: d }, runningMode: "IMAGE", numFaces: 8,
      outputFaceBlendshapes: true, minFaceDetectionConfidence: .4, minFacePresenceConfidence: .4 });
    try{ FL = await v.FaceLandmarker.createFromOptions(fs, opt("GPU")); }catch(e){ FL = await v.FaceLandmarker.createFromOptions(fs, opt("CPU")); }
  }catch(e){ console.warn("visages indisponibles", e); FL = null; }
  return FL;
}

/* heure de prise de vue lue dans le nom « 2026-09-26 14.03.21-1.cr3 » */
function shotTime(name){
  const m = name.match(/(\d{4})-(\d{2})-(\d{2})[ _T]+(\d{2})[.:h-]?(\d{2})[.:m-]?(\d{2})(?:-(\d+))?/);
  if(!m) return null;
  return Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) / 1000 + (m[7] ? +m[7] * .01 : 0);
}

async function getBlob(p){
  if(p.__blob) return p.__blob;
  const a = A();
  if(a.rawTh(p.id)){ try{ const r = await fetch(a.thumb(p.id, 1024)); if(r.ok) return await r.blob(); }catch(e){} }
  return (await a.rawPreview(p.id, true)).blob;
}

const CV = document.createElement("canvas"), TINY = document.createElement("canvas");
TINY.width = 9; TINY.height = 8;
function lapVar(gray, w, x0, y0, x1, y1){
  let s = 0, s2 = 0, n = 0;
  x0 = Math.max(1, x0 | 0); y0 = Math.max(1, y0 | 0); x1 = Math.min(w - 2, x1 | 0); y1 = Math.min(gray.length / w - 2, y1 | 0);
  for(let y = y0; y <= y1; y++){ const o = y * w; for(let x = x0; x <= x1; x++){ const i = o + x;
    const L = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w]; s += L; s2 += L * L; n++; } }
  return n ? s2 / n - (s / n) ** 2 : 0;
}
async function analyse(p){
  const bm = await createImageBitmap(await getBlob(p));
  const sc = Math.min(1, 1024 / Math.max(bm.width, bm.height)), w = Math.round(bm.width * sc), h = Math.round(bm.height * sc);
  CV.width = w; CV.height = h; const g = CV.getContext("2d", { willReadFrequently: true }); g.drawImage(bm, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, gray = new Float32Array(w * h);
  let mu = 0, hi = 0, lo = 0;
  for(let i = 0, j = 0; j < gray.length; i += 4, j++){ const y = .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]; gray[j] = y; mu += y; if(y >= 250) hi++; else if(y <= 5) lo++; }
  mu /= gray.length; hi /= gray.length; lo /= gray.length;
  /* netteté : moyenne des 3 zones les plus nettes d'une grille 8×8 (le sujet, pas le fond) */
  const tv = [], TX = 8, TY = 8;
  for(let ty = 0; ty < TY; ty++) for(let tx = 0; tx < TX; tx++) tv.push(lapVar(gray, w, tx * w / TX, ty * h / TY, (tx + 1) * w / TX - 1, (ty + 1) * h / TY - 1));
  tv.sort((a, b) => b - a); const ls = Math.log1p((tv[0] + tv[1] + tv[2]) / 3);
  /* empreinte perceptuelle 64 bits (dHash) */
  const tg = TINY.getContext("2d", { willReadFrequently: true }); tg.drawImage(bm, 0, 0, 9, 8); const td = tg.getImageData(0, 0, 9, 8).data;
  let hash = ""; for(let y = 0; y < 8; y++){ let nib = 0; for(let x = 0; x < 8; x++){ const a = (y * 9 + x) * 4, b = a + 4;
    const la = td[a] + td[a + 1] + td[a + 2], lb = td[b] + td[b + 1] + td[b + 2]; nib = (nib << 1) | (la > lb ? 1 : 0); if(x === 3 || x === 7){ hash += nib.toString(16); nib = 0; } } }
  /* visages */
  let nf = 0, nc = 0, fa = 0, fs = null;
  if(FL){ try{ const res = FL.detect(CV); let bigF = null;
    (res.faceLandmarks || []).forEach((lm, k) => {
      let x0 = 1, y0 = 1, x1 = 0, y1 = 0; lm.forEach(q => { if(q.x < x0) x0 = q.x; if(q.x > x1) x1 = q.x; if(q.y < y0) y0 = q.y; if(q.y > y1) y1 = q.y; });
      const fw = x1 - x0, area = fw * (y1 - y0); if(fw < .04) return; // visages lointains ignorés
      nf++; const cat = ((res.faceBlendshapes || [])[k] || {}).categories || [], bs = n => (cat.find(c => c.categoryName === n) || {}).score || 0;
      if((bs("eyeBlinkLeft") + bs("eyeBlinkRight")) / 2 > .5) nc++;
      if(area > fa){ fa = area; bigF = [x0, y0, x1, y1]; } });
    if(bigF) fs = Math.log1p(lapVar(gray, w, bigF[0] * w, bigF[1] * h, bigF[2] * w, bigF[3] * h)); }catch(e){ console.warn("visages", e); } }
  if(bm.close) bm.close();
  const r3 = x => Math.round(x * 1000) / 1000;
  return [shotTime(p.name), hash, r3(ls), fs == null ? null : r3(fs), Math.round(mu), r3(hi), r3(lo), nf, nc, r3(fa)];
}

/* ---------- notes, rafales, sélection ---------- */
const ham = (a, b) => { let n = 0; for(let i = 0; i < 16; i++){ let x = parseInt(a[i], 16) ^ parseInt(b[i], 16); while(x){ n += x & 1; x >>= 1; } } return n; };
function stats(v){ const s = v.slice().sort((a, b) => a - b), med = s[s.length >> 1] || 0, mad = (v.map(x => Math.abs(x - med)).sort((a, b) => a - b)[v.length >> 1]) || .1;
  return { s, med, mad, rank: x => { let lo = 0, hi = s.length; while(lo < hi){ const m = (lo + hi) >> 1; if(s[m] <= x) lo = m + 1; else hi = m; } return s.length ? lo / s.length : .5; } }; }

export function compute(photos, R, par, man, pick){
  man = man || {}; pick = pick || {};
  const P = photos.filter(p => R[p.id]), tOf = p => R[p.id] && R[p.id][0] != null ? R[p.id][0] : shotTime(p.name);
  /* tranches horaires (≈ 1 h, au moins 40 photos) : netteté et exposition sont jugées par rapport au même moment de la journée,
     pour que la soirée (plus sombre, plus de bruit) ne soit pas écrasée par les photos de jour */
  const PO = P.slice().sort((x, y) => (tOf(x) ?? 0) - (tOf(y) ?? 0)), slots = []; let cur = null;
  for(const p of PO){ const t = tOf(p) ?? 0; if(!cur || (t - cur.t0 > 3600 && cur.ps.length >= 40)){ cur = { t0: t, ps: [] }; slots.push(cur); } cur.ps.push(p); }
  if(slots.length > 1 && slots[slots.length - 1].ps.length < 40){ const l = slots.pop(); slots[slots.length - 1].ps.push(...l.ps); }
  const slotOf = new Map(); slots.forEach((sl, k) => { sl.S = stats(sl.ps.map(p => R[p.id][2])); sl.F = stats(sl.ps.filter(p => R[p.id][3] != null).map(p => R[p.id][3]));
    sl.mu = clamp(stats(sl.ps.map(p => R[p.id][4])).med, 55, 125); sl.ps.forEach(p => slotOf.set(p.id, k)); });
  const info = new Map();
  for(const p of photos){ const t = tOf(p);
    if(!R[p.id]){ info.set(p.id, { sc: null, t }); continue; }
    const [, hash, ls, fs, mu, hi, lo, nf, nc, fa] = R[p.id], sl = slots[slotOf.get(p.id)], S = sl.S, F = sl.F;
    const sharp = fs != null && F.s.length > 5 ? .5 * S.rank(ls) + .5 * F.rank(fs) : S.rank(ls);
    const floue = ls < S.med - 2.5 * S.mad || (fs != null && F.s.length > 5 && fs < F.med - 2.5 * F.mad);
    const eyes = nf ? (nf - nc) / nf : .6;
    const expo = clamp(1 - Math.max(0, Math.abs(mu - sl.mu) - 40) / 70 - Math.min(.5, hi * 4) - Math.min(.4, Math.max(0, lo - .05) * 3), 0, 1);
    let sc = .45 * sharp + .30 * eyes + .15 * expo + .10 * (nf ? Math.min(1, .5 + fa * 8) : .3);
    if(floue) sc *= .5; if(nc && nc === nf) sc *= .8;
    info.set(p.id, { sc, floue, yeux: nc > 0, nf, nc, t, hash, slot: slotOf.get(p.id) }); }
  /* rafales : regroupement sur l'heure de prise de vue (à la seconde), écart réglable entre deux déclenchements */
  const gap = par.gap ?? 2;
  const ord = photos.slice().sort((a, b) => (info.get(a.id).t ?? 1e12) - (info.get(b.id).t ?? 1e12) || a.name.localeCompare(b.name));
  const groups = []; let gp = null;
  for(const p of ord){ const x = info.get(p.id);
    if(gp){ const y = info.get(gp[gp.length - 1].id); if(x.t != null && y.t != null && x.t - y.t <= gap + .05){ gp.push(p); x.g = groups.length - 1; continue; } }
    gp = [p]; groups.push(gp); x.g = groups.length - 1; }
  const scv = p => info.get(p.id).sc ?? -1;
  /* une photo écartée à la main ne revient jamais, même si l'objectif augmente : elle n'est plus candidate */
  const cand = g => g.filter(p => man[p.id] !== false);
  const winners = groups.map(g => g.find(p => pick[p.id]) || (cand(g).some(p => info.get(p.id).sc != null) ? cand(g).reduce((a, b) => scv(b) > scv(a) ? b : a) : null));
  const W = winners.filter(p => p && info.get(p.id).sc != null);
  const keep = new Set(winners.filter(p => p && pick[p.id]).map(p => p.id));
  let N;
  if(par.mode === "s"){
    /* « selon les scènes » : les meilleures des rafales, puis une seule par scène (photos voisines dans le temps et qui se ressemblent),
       un peu plus quand la scène dure ; le nombre final en découle */
    const WO = W.slice().sort((a, b) => (info.get(a.id).t ?? 0) - (info.get(b.id).t ?? 0)), scenes = []; let sc0 = null;
    for(const p of WO){ const x = info.get(p.id), y = sc0 && info.get(sc0[sc0.length - 1].id);
      if(y && x.slot === y.slot && x.t - y.t <= 120 && ham(x.hash, y.hash) <= 18) sc0.push(p); else { sc0 = [p]; scenes.push(sc0); } }
    scenes.forEach(g => { const best = g.filter(p => !info.get(p.id).floue).sort((a, b) => scv(b) - scv(a)), k = 1 + Math.floor(g.length / 8);
      (best.length ? best : g.slice().sort((a, b) => scv(b) - scv(a))).slice(0, k).forEach(p => keep.add(p.id)); });
    N = keep.size;
  } else {
    N = Math.max(1, Math.min(P.length || 1, par.mode === "p" ? Math.round(P.length * par.val / 100) : Math.round(par.val)));
    /* échantillon de tout l'événement : l'objectif est réparti entre les tranches horaires, au prorata de leurs rafales */
    const bySlot = slots.map(() => []); W.forEach(p => bySlot[info.get(p.id).slot].push(p));
    const tot = W.length || 1, quota = bySlot.map(l => N * l.length / tot), q0 = quota.map(Math.floor);
    let rest = N - q0.reduce((a, b) => a + b, 0); quota.map((q, k) => [q - q0[k], k]).sort((a, b) => b[0] - a[0]).forEach(([, k]) => { if(rest > 0){ q0[k]++; rest--; } });
    bySlot.forEach((l, k) => { const already = l.filter(p => keep.has(p.id)).length;
      l.filter(p => !keep.has(p.id)).sort((a, b) => scv(b) - scv(a)).slice(0, Math.max(0, q0[k] - already)).forEach(p => keep.add(p.id)); });
    if(keep.size < N){ const wid = new Set(W.map(p => p.id)); P.filter(p => !wid.has(p.id) && !keep.has(p.id) && man[p.id] !== false && !groups[info.get(p.id).g].some(q => pick[q.id])).sort((a, b) => scv(b) - scv(a)).slice(0, N - keep.size).forEach(p => keep.add(p.id)); }
  }
  for(const [id, v] of Object.entries(man)) if(info.has(id)){ if(v) keep.add(id); else keep.delete(id); }
  const rej = {};
  for(const p of photos) if(!keep.has(p.id)){ const x = info.get(p.id), inB = groups[x.g].length > 1 && winners[x.g] !== p;
    rej[p.id] = x.sc == null ? (inB && winners[x.g] ? "rafale" : "attente") : x.floue ? "floue" : x.yeux ? "yeux" : inB ? "rafale" : par.mode === "s" ? "scene" : "note"; }
  return { info, groups, winners, keep, rej, N, nA: P.length };
}

/* ---------- interface ---------- */
const CSS = `
.tri{position:fixed;inset:0;z-index:9000;background:#111;color:#eee;display:flex;flex-direction:column;font:14px/1.4 system-ui,-apple-system,sans-serif}
.tri header{display:flex;align-items:center;gap:10px;padding:10px 14px;padding-top:max(10px,env(safe-area-inset-top));border-bottom:1px solid #333}
.tri header h2{font-size:17px;margin:0;flex:1}
.tri button{font:inherit;color:#eee;background:#2a2a2a;border:1px solid #444;border-radius:18px;padding:6px 14px;cursor:pointer}
.tri button.pri{background:#d9a441;border-color:#d9a441;color:#111;font-weight:600}
.tri button:disabled{opacity:.45}
.tri .set{padding:10px 14px;display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;border-bottom:1px solid #222}
.tri .set input[type=number]{width:74px;font:inherit;background:#222;color:#eee;border:1px solid #444;border-radius:8px;padding:4px 6px}
.tri select{font:inherit;background:#222;color:#eee;border:1px solid #444;border-radius:8px;padding:4px}
.tri .bar{height:4px;background:#333}.tri .bar i{display:block;height:100%;width:0;background:#d9a441;transition:width .3s}
.tri .st{padding:6px 14px;font-size:13px;opacity:.85;min-height:20px}
.tri .chips{display:flex;gap:6px;flex-wrap:wrap;padding:4px 14px 8px}
.tri .chips button{padding:3px 11px;font-size:13px}.tri .chips button[aria-pressed=true]{background:#eee;color:#111}
.tri .gr{flex:1;overflow:auto;padding:8px 10px 40px;-webkit-overflow-scrolling:touch}
.tri .mas{--gap:8px;display:grid;grid-template-columns:repeat(var(--cols,4),minmax(0,1fr));gap:var(--gap);align-items:start}
.tri .mcol{display:flex;flex-direction:column;gap:var(--gap)}
.tri .burst{margin:0 0 14px;padding:6px;border:1px dashed #555;border-radius:8px;background:#1b1b1b}
.tri .gh{font-size:12px;opacity:.8;padding:0 2px 6px}
.tri .it{position:relative;width:100%;border-radius:3px;overflow:hidden;background:#222;cursor:zoom-in}
.tri .it img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.tri .it.no img{opacity:.35;filter:grayscale(.6)}
.tri .it.ok{box-shadow:0 0 0 2px #3c9a4a}.tri .it.star{box-shadow:0 0 0 3px #d9a441}
.tri .it b{position:absolute;left:6px;bottom:6px;font:600 11px/1 system-ui,sans-serif;background:rgba(0,0,0,.65);color:#fff;border-radius:8px;padding:4px 6px;pointer-events:none;max-width:calc(100% - 12px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tri .it.ok b{background:#3c9a4a}.tri .it.star b{background:#d9a441;color:#111}
.tri .it i{position:absolute;left:6px;top:6px;font:600 11px/1 system-ui;background:rgba(0,0,0,.55);border-radius:8px;padding:3px 5px;font-style:normal;pointer-events:none}
.tri .dn{display:inline-flex;align-items:center;gap:6px}.tri .dn button{width:32px;height:32px;padding:0;border-radius:50%}.tri .dn b{min-width:14px;text-align:center}
.tri header h2 small{font-size:12px;font-weight:400;opacity:.6;margin-left:6px}
.tri [data-cfg]{display:none}
@media (max-width:700px){
 .tri header{padding:8px 10px;gap:6px}.tri header h2{font-size:15px}.tri header button{padding:5px 11px;font-size:13px}
 .tri [data-cfg]{display:inline-block}.tri:not(.cfg) .set{display:none}.tri.cfg [data-cfg]{background:#eee;color:#111}
 .tri .set{padding:8px 10px;gap:8px 12px;font-size:13px}
 .tri .st{padding:4px 10px;font-size:12px;min-height:0}
 .tri .chips{flex-wrap:nowrap;overflow-x:auto;padding:2px 10px 6px;scrollbar-width:none}.tri .chips::-webkit-scrollbar{display:none}
 .tri .chips button{flex:0 0 auto;font-size:12px;padding:3px 9px}.tri .chips span{display:none}
 .tri .gr{padding:4px 5px 30px}.tri .mas{--gap:5px}
 .tri .it b{font-size:10px;padding:3px 5px;left:4px;bottom:4px}.tri .it .tg{width:26px;height:26px;line-height:22px;right:4px;top:4px}.tri .dn button{width:28px;height:28px}
 .tri .ft{padding:8px 10px;padding-bottom:max(8px,env(safe-area-inset-bottom))}.tri .ft button{padding:6px 12px;font-size:13px}
}
.tri .it .tg{position:absolute;right:6px;top:6px;width:30px;height:30px;padding:0;border-radius:50%;border:2px solid #fff;background:rgba(0,0,0,.35);color:transparent;font:700 15px/26px system-ui;text-align:center;cursor:pointer}
.tri .it.ok .tg{background:#4caf50;border-color:#4caf50;color:#fff}.tri .it.star .tg{background:#d9a441;border-color:#d9a441;color:#111}
.tri .tv{position:absolute;inset:0;z-index:5;background:#000;display:flex;flex-direction:column}
.tri{touch-action:pan-x pan-y}
.tri .tv{touch-action:none}.tri .tv .fs{touch-action:pan-x}
.tri .tvt{display:flex;align-items:center;gap:8px;padding:8px 10px;padding-top:max(8px,env(safe-area-inset-top))}.tri .tvi{flex:1;min-width:0;font-size:12px;opacity:.85;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.tri .tvs{flex:1;position:relative;min-height:0;overflow:hidden;touch-action:none}.tri .tvs img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;transition:transform .15s;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.tri .tvs.zoom img{transition:none;cursor:grab}.tri .tvs.zoom .nav{display:none}
.tri .tvl{position:absolute;left:50%;bottom:8px;transform:translateX(-50%);font-size:12px;background:rgba(0,0,0,.6);padding:3px 8px;border-radius:8px;pointer-events:none}.tri .tvl:empty{display:none}
.tri .fs{display:flex;gap:4px;overflow-x:auto;padding:6px 10px 0;scrollbar-width:none;scroll-snap-type:x proximity}.tri .fs::-webkit-scrollbar{display:none}
.tri .fs button{flex:0 0 auto;width:52px;height:68px;padding:0;border-radius:4px;border:2px solid transparent;background:#222;position:relative;overflow:hidden;opacity:.55;scroll-snap-align:center}
.tri .fs button img{width:100%;height:100%;object-fit:cover;display:block}
.tri .fs button.ok{opacity:.85}.tri .fs button.cur{opacity:1;border-color:#fff;width:60px}
.tri .fs button.star::after{content:"★";position:absolute;right:2px;bottom:0;color:#d9a441;font-size:14px;text-shadow:0 0 3px #000}
.tri .tvs .nav{position:absolute;top:50%;transform:translateY(-50%);background:rgba(0,0,0,.35);border:0;font-size:28px;padding:10px 14px}.tri [data-p]{left:4px}.tri [data-n]{right:4px}
.tri .tva{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;padding:10px;padding-bottom:max(10px,env(safe-area-inset-bottom))}
.tri .tva .on{background:#eee;color:#111}.tri .tva [data-k].on{background:#4caf50;border-color:#4caf50;color:#fff}.tri .tva [data-s].on{background:#d9a441;border-color:#d9a441;color:#111}.tri .tvt [data-z]{padding:5px 11px;font-size:13px}
.tri .dvb{flex:1;overflow:auto;padding:4px 14px 20px;font-size:14px}.tri .dvb label{display:flex;gap:8px;align-items:center;margin:8px 0}.tri .dvb p{line-height:1.4}
.tri .dvg{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-top:10px}.tri .dvg figure{margin:0}.tri .dvg img{width:100%;aspect-ratio:3/2;object-fit:cover;border-radius:4px;background:#222}.tri .dvg figcaption{font-size:11px;opacity:.8;margin-top:3px}
.tri .cmpg{display:block}.tri .cmpr{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:0 0 16px}.tri .cmph{grid-column:1/-1;font-size:12px;opacity:.85}
.tri .cmpr figure{margin:0}.tri .cmpr img{width:100%;aspect-ratio:auto;object-fit:contain;background:#000;border-radius:3px;cursor:zoom-in}.tri .cmpr figcaption{font-size:11px;text-align:center;opacity:.85}
.tri .cmpz{position:absolute;inset:0;z-index:9;background:#000;display:flex;align-items:center;justify-content:center}.tri .cmpz img{max-width:100%;max-height:100%;object-fit:contain}
@media (max-width:700px){.tri .cmpr{grid-template-columns:repeat(2,minmax(0,1fr))}}
.tri .ft{display:flex;flex-wrap:wrap;gap:8px 10px;justify-content:flex-end;padding:10px 14px;padding-bottom:max(10px,env(safe-area-inset-bottom));border-top:1px solid #333}
@media (max-width:700px){.tri .it .tg{width:26px;height:26px;line-height:22px;right:4px;top:4px;font-size:13px}.tri header h2 small{display:none}.tri header h2{font-size:14px}}
`;

export async function openTri(){
  const a = A(), rs = a.rawSet(); if(!rs){ alert("Cet album n'a pas d'onglet Négatifs."); return; }
  if(!document.getElementById("tricss")){ const s = document.createElement("style"); s.id = "tricss"; s.textContent = CSS; document.head.appendChild(s); }
  const photos = rs.photos, LK = "tri_" + a.album;
  /* colonnes partagées avec l'album (repli si la page de l'album est une version plus ancienne, encore en cache) */
  const mc = () => a.maxCols ? a.maxCols() : (innerWidth < 600 ? 4 : innerWidth < 1000 ? 5 : 8);
  let lcols = Math.min(mc(), +(localStorage.getItem("albumCols") || 4));
  const gc = () => a.getCols ? a.getCols() : lcols;
  const sc = n => { if(a.setCols) a.setCols(n); else { lcols = Math.max(1, Math.min(mc(), n)); try{ localStorage.setItem("albumCols", lcols); }catch(e){} } };
  const dm = p => { if(a.dims) return a.dims(p); const r = a.rawTh(p.id) ? null : null; return [3, 2]; };
  let D = a.getTri() || null;
  if(!D){ try{ const j = await a.boCall({ action: "triget", pw: a.BO.pw }); if(j.ok && j.data) D = j.data; }catch(e){} }
  let loc = null; try{ loc = JSON.parse(localStorage.getItem(LK) || "null"); }catch(e){}
  D = D || { v: 1, r: {}, man: {}, par: { mode: "p", val: 25, flow: "valider" } };
  if(loc && loc.r && Object.keys(loc.r).length > Object.keys(D.r).length) D.r = Object.assign({}, loc.r, D.r);
  D.man = D.man || {}; D.pick = D.pick || {}; D.par = Object.assign({ mode: "s", val: 25, flow: "valider", gap: 2 }, D.par || {});

  const ov = document.createElement("div"); ov.className = "tri";
  ov.innerHTML = `<header><h2>Tri automatique <small>${photos.length} négatifs</small></h2><span class="dn"><button type="button" data-dm aria-label="Moins de photos par ligne">−</button><b data-dv></b><button type="button" data-dp aria-label="Plus de photos par ligne">+</button></span><button type="button" data-cfg>⚙︎ Réglages</button><button type="button" data-x>Fermer</button></header>
  <div class="set">
    <label>Garder <input type="number" min="1" data-v> <select data-m><option value="s">selon les scènes (auto)</option><option value="p">% des photos</option><option value="n">photos</option></select></label>
    <label>Rafale : écart ≤ <input type="number" min="0" max="30" step="0.5" data-gap style="width:58px"> s</label>
    <label>Après le tri <select data-f><option value="valider">je valide la grille</option><option value="auto">développer directement (étape 2, bientôt)</option></select></label>
  </div>
  <div class="bar"><i></i></div><div class="st"></div><div class="chips"></div><div class="gr"></div>
  <div class="ft"><button type="button" class="pri" data-go>Analyser</button><button type="button" data-stop hidden>Pause</button><span style="flex:1"></span><button type="button" data-fx hidden>🔄 Aperçus flous</button><button type="button" data-mv hidden>📁 Ranger les rejetés</button><button type="button" data-dev>🎞 Développer</button><button type="button" data-save class="pri" disabled>Enregistrer</button></div>`;
  document.body.appendChild(ov); document.documentElement.style.overflow = "hidden";
  ["gesturestart", "gesturechange", "gestureend"].forEach(t => ov.addEventListener(t, e => e.preventDefault()));
  const q = s => ov.querySelector(s), st = t => q(".st").textContent = t;
  q("[data-v]").value = D.par.val; q("[data-gap]").value = D.par.gap ?? 2; q("[data-m]").value = D.par.mode; q("[data-f]").value = D.par.flow;
  let C = null, filt = "all", stop = false, running = false, dirty = false, wake = null;

  const done = () => photos.filter(p => D.r[p.id]).length;
  const refreshGo = () => { const n = done(); q("[data-go]").textContent = n === 0 ? "Analyser" : n < photos.length ? `Reprendre l'analyse (${n}/${photos.length})` : "Réanalyser tout"; q(".bar i").style.width = (100 * n / photos.length) + "%"; };
  const close = () => { if(running){ if(!confirm("L'analyse est en cours. Fermer quand même ? (elle reprendra où elle s'est arrêtée)")) return; stop = true; }
    if(dirty && !confirm("La sélection n'est pas enregistrée. Fermer quand même ?")) return;
    ov.remove(); document.documentElement.style.overflow = ""; };
  q("[data-dm]").onclick = () => { sc(gc() - 1); const gr = q(".gr"), y = gr.scrollTop; draw(); gr.scrollTop = y; };
  q("[data-dp]").onclick = () => { sc(gc() + 1); const gr = q(".gr"), y = gr.scrollTop; draw(); gr.scrollTop = y; };
  q("[data-x]").onclick = close; q("[data-cfg]").onclick = () => ov.classList.toggle("cfg");

  const par = () => ({ mode: q("[data-m]").value, val: Math.max(1, +q("[data-v]").value || 1), flow: q("[data-f]").value, gap: Math.max(0, +q("[data-gap]").value || 0) });
  q("[data-f]").onchange = () => { if(q("[data-f]").value === "auto"){ alert("Le développement automatique arrive à l'étape 2. Pour l'instant, la sélection est enregistrée et tu la valides dans la grille."); q("[data-f]").value = "valider"; } };
  const touched = () => { dirty = true; q("[data-save]").disabled = false; };
  const recompute = () => { D.par = par(); C = compute(photos, D.r, D.par, D.man, D.pick); draw(); mvLabel(); };
  q("[data-v]").oninput = () => { recompute(); touched(); };
  q("[data-gap]").oninput = () => { recompute(); touched(); };
  const vState = () => { const sm = q("[data-m]").value === "s"; q("[data-v]").hidden = sm; };
  vState();
  q("[data-m]").onchange = () => { vState(); if(q("[data-m]").value === "s"){ recompute(); touched(); return; } q("[data-v]").value = q("[data-m]").value === "p" ? Math.round(100 * (C ? C.N : 25) / Math.max(1, C ? C.nA : photos.length)) || 25 : (C ? C.N : 100); recompute(); touched(); };

  function chips(){
    if(!C){ q(".chips").innerHTML = ""; return; }
    const bursts = C.groups.filter(g => g.length > 1), cnt = { all: photos.length, ok: C.keep.size, no: Object.values(C.rej).filter(r => r !== "attente").length, floue: 0, yeux: 0, raf: bursts.length };
    Object.values(C.rej).forEach(r => { if(cnt[r] != null) cnt[r]++; });
    const L = [["all", "Toutes"], ["ok", "Gardées"], ["no", "Rejetées"], ["floue", "Floues"], ["yeux", "Yeux fermés"], ["raf", "Rafales"], ["man", "✋ Mes choix"]]; cnt.man = Object.keys(D.man).length + Object.keys(D.pick).length;
    q(".chips").innerHTML = L.map(([k, t]) => `<button type="button" data-c="${k}" aria-pressed="${filt === k}">${t} ${cnt[k]}</button>`).join("") +
      `<span style="align-self:center;font-size:12px;opacity:.7;margin-left:6px">${filt === "raf" ? `${bursts.reduce((n, g) => n + g.length, 0)} photos en rafale · le rond ★ choisit la photo retenue de la rafale` : "touche une photo pour l'agrandir · le rond ✓ en haut à droite inverse le choix (✋), retouché il revient à l'automatique"}</span>`;
    q(".chips").querySelectorAll("[data-c]").forEach(b => b.onclick = () => { filt = b.dataset.c; draw(); q(".gr").scrollTop = 0; });
  }
  const io = new IntersectionObserver(es => es.forEach(e => { if(!e.isIntersecting) return; io.unobserve(e.target); const img = e.target, id = img.dataset.id;
    if(a.rawTh(id)) img.src = a.thumb(id, 280); else a.rawPreview(id, false).then(r => img.src = URL.createObjectURL(r.blob)).catch(() => {}); }), { root: null, rootMargin: "400px" });
  const hhmmss = t => t == null ? "" : new Date(t * 1000).toISOString().slice(11, 19).replace(/:/g, ".");
  function redraw(){ const gr = q(".gr"), y = gr.scrollTop; recompute(); gr.scrollTop = y; touched(); }
  /* même grille que l'album : colonnes (− / +, réglage partagé), photos à leurs proportions */
  function masonry(host, items, mk){
    const n = gc(), colEls = [], hs = [];
    host.className = "mas"; host.style.setProperty("--cols", n);
    for(let k = 0; k < n; k++){ const d = document.createElement("div"); d.className = "mcol"; host.appendChild(d); colEls.push(d); hs.push(0); }
    items.forEach(p => { const [w, h] = dm(p), k = hs.indexOf(Math.min(...hs)); colEls[k].appendChild(mk(p, w, h)); hs[k] += h / w; });
  }
  function draw(){
    chips(); const gr = q(".gr"); gr.innerHTML = ""; if(!C) return;
    q("[data-dv]").textContent = gc(); q("[data-dm]").disabled = gc() <= 1; q("[data-dp]").disabled = gc() >= mc();
    const raf = filt === "raf";
    const show = id => filt === "all" || raf || (filt === "ok" ? C.keep.has(id) : filt === "no" ? !C.keep.has(id) && C.rej[id] !== "attente" : filt === "man" ? (id in D.man || !!D.pick[id]) : C.rej[id] === filt);
    const order = [];
    const mk = (p, w, h) => { const x = C.info.get(p.id), gi = x.g, ok = C.keep.has(p.id), star = raf && C.winners[gi] === p, man = p.id in D.man || !!D.pick[p.id];
      const b = document.createElement("div"); b.className = "it " + (ok ? "ok" : "no") + (star ? " star" : ""); b.style.aspectRatio = w + " / " + h; b.title = p.name;
      const sc = x.sc != null ? " · " + Math.round(x.sc * 100) : "";
      const lab = (man ? "✋ " : "") + (star ? "★ choisie" + sc : ok ? "✓ gardée" + sc : "× " + REASON[C.rej[p.id]]);
      b.innerHTML = `<img alt="" data-id="${p.id}"><b>${lab}</b>${x.nf ? `<i>${x.nc ? "😑" : "🙂"}${x.nf > 1 ? x.nf : ""}</i>` : ""}<button type="button" class="tg" aria-label="${raf ? "Choisir dans la rafale" : "Garder / écarter"}">${raf ? "★" : "✓"}</button>`;
      const k = order.length; order.push(p);
      b.onclick = e => { if(e.target.closest(".tg")){ quick(p); redraw(); } else viewer(order, k); };
      io.observe(b.firstChild); return b; };
    if(raf){ C.groups.forEach((g, gi) => { if(g.length < 2) return; const w = C.winners[gi], box = document.createElement("section"); box.className = "burst";
        const h = document.createElement("div"); h.className = "gh"; h.textContent = `Rafale de ${g.length} · ${hhmmss(C.info.get(g[0].id).t)}` + (w ? (D.pick[w.id] ? " · ★ ton choix" : " · ★ choix automatique") : " · à analyser");
        const m = document.createElement("div"); masonry(m, g, mk); box.append(h, m); gr.appendChild(box); }); }
    else { const items = []; C.groups.forEach(g => g.forEach(p => { if(show(p.id)) items.push(p); })); const m = document.createElement("div"); masonry(m, items, mk); gr.appendChild(m); }
    const nm = Object.keys(D.man).length + Object.keys(D.pick).length;
    st(`${C.keep.size} gardées sur ${C.nA} analysées` + (C.nA < photos.length ? ` (${photos.length - C.nA} restent à analyser)` : "") + ` · ${C.groups.filter(g => g.length > 1).length} rafales` + (nm ? ` · ${nm} choix manuels` : ""));
  }

  /* choix rapide (rond en bas à droite) : rafale = choisir cette photo ; sinon inverser, puis retour à l'automatique */
  function quick(p){ const raf = filt === "raf", g = C.groups[C.info.get(p.id).g];
    if(raf){ const was = !!D.pick[p.id]; g.forEach(q2 => { delete D.pick[q2.id]; delete D.man[q2.id]; }); if(!was) D.pick[p.id] = 1; }
    else if(p.id in D.man) delete D.man[p.id]; else D.man[p.id] = !C.keep.has(p.id); }
  /* visionneuse plein écran : la liste reste figée pendant qu'on décide, la grille se met à jour à la fermeture.
     Image : aperçu rapide, puis l'aperçu 1600 px du négatif ; « 🔍 Détail » décode le RAW pour juger la netteté.
     Rafale : pellicule en bas, comme sur iPhone — on fait défiler, on touche, « ★ Retenir celle-ci ». */
  function viewer(list, i){
    const v = document.createElement("div"); v.className = "tv";
    v.innerHTML = `<div class="tvt"><span class="tvi"></span><button type="button" data-z>🔍 Détail</button><button type="button" data-c>Fermer</button></div>
      <div class="tvs"><img alt="" draggable="false"><button type="button" class="nav" data-p>‹</button><button type="button" class="nav" data-n>›</button><span class="tvl"></span></div>
      <div class="fs"></div>
      <div class="tva"><button type="button" data-k>✓ Garder</button><button type="button" data-r>✕ Écarter</button><button type="button" data-a>Auto</button><button type="button" data-s>★ Retenir celle-ci</button></div>`;
    ov.appendChild(v); const vq = x => v.querySelector(x), img = vq("img"), stage = vq(".tvs");
    let cur = list[i], tok = 0, Z = { s: 1, x: 0, y: 0 };
    const setZ = () => { img.style.transform = Z.s > 1 ? `translate(${Z.x}px,${Z.y}px) scale(${Z.s})` : ""; stage.classList.toggle("zoom", Z.s > 1); };
    const resetZ = () => { Z = { s: 1, x: 0, y: 0 }; setZ(); };
    const load = p => { const t = ++tok; vq(".tvl").textContent = ""; resetZ();
      img.src = a.rawTh(p.id) ? a.thumb(p.id, 1600) : ""; if(!img.getAttribute("src")) img.removeAttribute("src");
      a.rawPreview(p.id, true).then(r => { if(t === tok) img.src = URL.createObjectURL(r.blob); }).catch(() => {}); };
    const strip = g => { const fs = vq(".fs"); if(g.length < 2){ fs.hidden = true; fs.innerHTML = ""; return; }
      fs.hidden = false;
      if(fs.dataset.g !== String(C.info.get(g[0].id).g)){ fs.dataset.g = C.info.get(g[0].id).g; fs.innerHTML = "";
        g.forEach(p => { const b = document.createElement("button"); b.type = "button"; b.dataset.id = p.id; b.innerHTML = `<img alt="" loading="lazy">`;
          const im = b.firstChild; if(a.rawTh(p.id)) im.src = a.thumb(p.id, 240); else a.rawPreview(p.id, false).then(r => im.src = URL.createObjectURL(r.blob)).catch(() => {});
          b.onclick = () => { cur = p; const k = list.indexOf(p); if(k >= 0) i = k; show(); }; fs.appendChild(b); }); }
      const w = C.winners[C.info.get(g[0].id).g];
      fs.querySelectorAll("button").forEach(b => { b.classList.toggle("cur", b.dataset.id === cur.id); b.classList.toggle("star", !!w && b.dataset.id === w.id); b.classList.toggle("ok", C.keep.has(b.dataset.id)); });
      const c = fs.querySelector(".cur"); if(c) c.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" }); };
    const show = () => { const p = cur, x = C.info.get(p.id), g = C.groups[x.g], ok = C.keep.has(p.id), man = p.id in D.man || !!D.pick[p.id], w = C.winners[x.g];
      const pos = list.indexOf(p) >= 0 ? `${list.indexOf(p) + 1}/${list.length}` : "rafale";
      vq(".tvi").textContent = `${pos} · ${p.name.replace(/^\d{4}-\d{2}-\d{2}\s*/, "").replace(/\.cr3$/i, "")} · ` + (ok ? "gardée" : "écartée (" + REASON[C.rej[p.id]] + ")") + (x.sc != null ? " · note " + Math.round(x.sc * 100) : "") + (man ? " · ✋ ton choix" : " · automatique") + (g.length > 1 ? ` · rafale ${g.indexOf(p) + 1}/${g.length}` + (w === p ? " ★" : "") : "");
      vq("[data-k]").classList.toggle("on", ok); vq("[data-r]").classList.toggle("on", !ok); vq("[data-a]").disabled = !man;
      vq("[data-s]").hidden = g.length < 2; vq("[data-s]").classList.toggle("on", w === p); vq("[data-s]").textContent = w === p ? "★ Retenue dans la rafale" : "★ Retenir celle-ci";
      if(img.dataset.id !== p.id){ img.dataset.id = p.id; load(p); } strip(g); };
    const upd = () => { C = compute(photos, D.r, D.par, D.man, D.pick); touched(); show(); };
    const go = d => { i = (Math.max(0, list.indexOf(cur)) + d + list.length) % list.length; cur = list[i]; show(); };
    const goB = d => { const g = C.groups[C.info.get(cur.id).g]; if(g.length < 2) return go(d); const k = g.indexOf(cur) + d; if(k < 0 || k >= g.length) return go(d); cur = g[k]; const j = list.indexOf(cur); if(j >= 0) i = j; show(); };
    vq("[data-p]").onclick = () => go(-1); vq("[data-n]").onclick = () => go(1);
    vq("[data-k]").onclick = () => { D.man[cur.id] = true; upd(); };
    vq("[data-r]").onclick = () => { delete D.pick[cur.id]; D.man[cur.id] = false; upd(); };
    vq("[data-a]").onclick = () => { delete D.man[cur.id]; delete D.pick[cur.id]; upd(); };
    vq("[data-s]").onclick = () => { const g = C.groups[C.info.get(cur.id).g], was = !!D.pick[cur.id]; g.forEach(q2 => { delete D.pick[q2.id]; delete D.man[q2.id]; }); if(!was) D.pick[cur.id] = 1; upd(); };
    vq("[data-z]").onclick = async () => { const p = cur, t = tok, b = vq("[data-z]"); b.disabled = true; vq(".tvl").textContent = "Chargement du négatif… (20 à 40 s)";
      try{ const m = await import("./editeur.js?v=" + (a.EDV || "")), c = await m.rawDetail(p.id); if(t !== tok) return;
        img.src = await new Promise(r => c.toBlob(bl => r(URL.createObjectURL(bl)), "image/jpeg", .9)); vq(".tvl").textContent = "Négatif · double-touche pour zoomer"; }
      catch(e){ if(t === tok) vq(".tvl").textContent = "Négatif illisible (" + (e.message || e) + ")"; }
      b.disabled = false; };
    const key = e => { if(e.key === "ArrowLeft") goB(-1); else if(e.key === "ArrowRight") goB(1); else if(e.key === "ArrowUp") go(-1); else if(e.key === "ArrowDown") go(1); else if(e.key === "Escape") closeV(); };
    const closeV = () => { v.remove(); removeEventListener("keydown", key); const gr = q(".gr"), y = gr.scrollTop; recompute(); gr.scrollTop = y; };
    vq("[data-c]").onclick = closeV; addEventListener("keydown", key);
    /* gestes : glisser = photo suivante (dans la rafale d'abord), double-touche / double-clic = zoom ×3 au point touché, puis glisser pour se déplacer */
    let t0 = 0, p0 = null, z0 = null; const P = new Map(); let pin = null;
    /* Safari iOS : empêcher le zoom de la page entière (sinon la pellicule et les boutons sortent de l'écran) */
    ["gesturestart", "gesturechange", "gestureend"].forEach(t => v.addEventListener(t, e => e.preventDefault()));
    const zoomAt = (cx, cy) => { if(Z.s > 1){ resetZ(); return; } const r = stage.getBoundingClientRect(), s = 3; Z = { s, x: (r.width / 2 - (cx - r.left)) * (s - 1), y: (r.height / 2 - (cy - r.top)) * (s - 1) }; setZ(); };
    stage.addEventListener("dblclick", e => { if(!e.target.closest(".nav")) zoomAt(e.clientX, e.clientY); });
    stage.addEventListener("pointerdown", e => { if(e.target.closest(".nav")) return; P.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if(P.size === 2){ const [a1, b1] = [...P.values()]; pin = { d: Math.hypot(a1.x - b1.x, a1.y - b1.y), s: Z.s, x: Z.x, y: Z.y, mx: (a1.x + b1.x) / 2, my: (a1.y + b1.y) / 2 }; p0 = null; return; }
      p0 = { x: e.clientX, y: e.clientY }; z0 = { x: Z.x, y: Z.y };
      if(e.pointerType === "touch"){ const now = Date.now(); if(now - t0 < 300){ zoomAt(e.clientX, e.clientY); p0 = null; } t0 = now; } });
    stage.addEventListener("pointermove", e => { if(P.has(e.pointerId)) P.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if(pin && P.size === 2){ const [a1, b1] = [...P.values()], d = Math.hypot(a1.x - b1.x, a1.y - b1.y), r = stage.getBoundingClientRect();
        const s = Math.max(1, Math.min(6, pin.s * d / pin.d)), k = s / pin.s, cx = pin.mx - r.left - r.width / 2, cy = pin.my - r.top - r.height / 2;
        Z = s === 1 ? { s: 1, x: 0, y: 0 } : { s, x: cx - (cx - pin.x) * k + ((a1.x + b1.x) / 2 - pin.mx), y: cy - (cy - pin.y) * k + ((a1.y + b1.y) / 2 - pin.my) }; setZ(); return; }
      if(!p0 || Z.s === 1) return; Z.x = z0.x + e.clientX - p0.x; Z.y = z0.y + e.clientY - p0.y; setZ(); });
    const lift = e => { P.delete(e.pointerId); if(P.size < 2) pin = null; };
    stage.addEventListener("pointercancel", e => { lift(e); p0 = null; });
    stage.addEventListener("pointerup", e => { lift(e); if(!p0) return; const dx = e.clientX - p0.x, dy = e.clientY - p0.y; p0 = null; if(Z.s === 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) goB(dx < 0 ? 1 : -1); });
    show();
  }

  /* ---------- développement par lot : négatifs → photos couleur (✨ Auto, horizon), recette gardée pour pouvoir tout rouvrir ---------- */
  q("[data-dev]").onclick = () => devDialog();
  function devDialog(){
    if(!C || !C.keep.size){ alert("Lance d'abord l'analyse du tri : le développement part des photos gardées."); return; }
    const keepL = photos.filter(p => C.keep.has(p.id)).sort((x, y) => (C.info.get(x.id).t ?? 0) - (C.info.get(y.id).t ?? 0));
    const favL = photos.filter(p => a.BO.favs && a.BO.favs.has(p.id));
    const sample = n => { if(keepL.length <= n) return keepL.slice(); const out = []; for(let k = 0; k < n; k++) out.push(keepL[Math.floor((k + .5) * keepL.length / n)]); return out; };
    const v = document.createElement("div"); v.className = "tv dv";
    v.innerHTML = `<div class="tvt"><b style="flex:1">Développer en couleur</b><button type="button" data-c>Fermer</button></div>
      <div class="dvb">
        <p>Chaque négatif est développé en pleine définition puis ajouté à l'onglet <b>Couleur</b>. Les réglages restent modifiables : en ouvrant la photo dans l'éditeur, le négatif est repris avec ces réglages et ✨ Auto peut être désactivé.</p>
        <label><input type="radio" name="src" value="s" checked> Échantillon : 20 photos réparties sur la journée</label>
        <label><input type="radio" name="src" value="f"> Mes favoris ♥ (${favL.length})</label>
        <label><input type="radio" name="src" value="k"> Toutes les gardées (${keepL.length})</label>
        <label>Correction <select name="mode"><option value="ia">✨ Auto IA (visages, carnations, lumière)</option><option value="auto">✨ Auto simple (exposition, contraste)</option><option value="">Aucune (neutre)</option></select></label>
        <label>Proposition IA <select name="prop"><option value="naturel">Naturel</option><option value="recadre">Recadré sur les sujets</option><option value="eclat">Éclatant</option></select></label>
        <label><input type="checkbox" name="hz" checked> Redresser l'horizon quand une ligne nette est penchée (0,5° à 8°)</label>
        <p class="dvs" style="opacity:.8"></p>
        <div class="dvg"></div>
      </div>
      <div class="tva"><button type="button" data-cmp>🧪 Comparer sur 8 photos (rien n'est enregistré)</button><button type="button" class="pri" data-go>Lancer</button><button type="button" data-stop hidden>Pause</button></div>`;
    ov.appendChild(v); const vq = x => v.querySelector(x), st = t => vq(".dvs").textContent = t;
    let stop = false, running = false;
    vq("[data-c]").onclick = () => { if(running && !confirm("Le développement est en cours. Arrêter et fermer ?")) return; stop = true; v.remove(); };
    vq("[data-stop]").onclick = () => { stop = true; vq("[data-stop]").disabled = true; st("Pause après la photo en cours…"); };
    /* comparaison : ✨ Auto simple et les 3 propositions IA, côte à côte, sans rien envoyer */
    vq("[data-cmp]").onclick = async () => {
      if(running) return; running = true; stop = false; vq("[data-cmp]").disabled = true; vq("[data-go]").disabled = true; vq("[data-stop]").hidden = false; vq("[data-stop]").disabled = false;
      let wake = null; try{ wake = await navigator.wakeLock.request("screen"); }catch(e){}
      const m = await import("./editeur.js?v=" + (a.EDV || "")), list = sample(8), g = vq(".dvg"); g.innerHTML = ""; g.className = "dvg cmpg";
      for(let k = 0; k < list.length && !stop; k++){
        const p = list[k]; st(`Comparaison ${k + 1}/${list.length} · ${p.name} (téléchargement et décodage du négatif…)`);
        try{ const r = await m.compareRaw(p, { horizon: vq('[name="hz"]').checked });
          const row = document.createElement("div"); row.className = "cmpr";
          const nm = p.name.replace(/^\d{4}-\d{2}-\d{2}\s*/, "").replace(/\.cr3$/i, "");
          row.innerHTML = `<div class="cmph">${nm} · ${r.info.faces} visage(s)` + (r.info.peau ? ` · peau : chaleur ${r.info.peau.chaleur > 0 ? "+" : ""}${r.info.peau.chaleur}, teinte ${r.info.peau.teinte > 0 ? "+" : ""}${r.info.peau.teinte}` : "") + (r.info.ev != null ? ` · visages ${r.info.ev > 0 ? "+" : ""}${r.info.ev} IL` : "") + `</div>`;
          [["✨ Auto simple", r.v1], ...r.props.map(x => [x.label, x.c])].forEach(([lb, c]) => { const fg = document.createElement("figure"), im = new Image();
            c.toBlob(b => im.src = URL.createObjectURL(b), "image/jpeg", .85); fg.appendChild(im); const cp = document.createElement("figcaption"); cp.textContent = lb; fg.appendChild(cp);
            im.onclick = () => { const z = document.createElement("div"); z.className = "cmpz"; const zi = new Image(); zi.src = im.src; z.appendChild(zi); z.onclick = () => z.remove(); v.appendChild(z); };
            row.appendChild(fg); });
          g.appendChild(row); }
        catch(e){ console.warn("comparaison", p.name, e); }
      }
      running = false; try{ wake && wake.release(); }catch(e){}
      vq("[data-cmp]").disabled = false; vq("[data-go]").disabled = false; vq("[data-stop]").hidden = true;
      st("Comparaison terminée. Touche une image pour l'agrandir. Choisis ensuite la proposition qui te plaît pour le développement.");
    };
    vq("[data-go]").onclick = async () => {
      const src = v.querySelector('input[name="src"]:checked').value, md = vq('[name="mode"]').value, opts = { auto: md === "auto", ia: md === "ia" ? vq('[name="prop"]').value : "", horizon: vq('[name="hz"]').checked };
      const list = (src === "s" ? sample(20) : src === "f" ? favL : keepL).filter(p => !(a.colourFor && a.colourFor(p)));
      if(!list.length){ st("Rien à développer : ces négatifs ont déjà leur photo couleur."); return; }
      running = true; stop = false; vq("[data-go]").disabled = true; vq("[data-stop]").hidden = false; vq("[data-stop]").disabled = false;
      let wake = null; try{ wake = await navigator.wakeLock.request("screen"); }catch(e){}
      const m = await import("./editeur.js?v=" + (a.EDV || "")), t0 = Date.now(); let ok = 0, ko = 0, hz = 0, pending = null;
      /* les 2 négatifs suivants se téléchargent pendant le développement du courant (Drive est le goulot) */
      const pre = new Map(), ahead = k => { for(let j = k; j < Math.min(list.length, k + 3); j++) if(!pre.has(list[j].id)){ const pr = m.fetchRaw(list[j].id); pr.catch(() => {}); pre.set(list[j].id, pr); } };
      for(let k = 0; k < list.length && !stop; k++){
        const p = list[k]; ahead(k); st(`Développement ${k + 1}/${list.length} · ${p.name}` + (k ? ` · environ ${Math.round((Date.now() - t0) / k * (list.length - k) / 60000)} min restantes` : ""));
        try{
          const buf = pre.get(p.id); pre.delete(p.id);
          const r = await m.developRaw(p, { ...opts, buf });
          if(r.horizon) hz++;
          const card = document.createElement("figure"); card.innerHTML = `<img alt=""><figcaption>${p.name.replace(/^\d{4}-\d{2}-\d{2}\s*/, "").replace(/\.cr3$/i, "")}${r.horizon ? ` · ↻ ${r.horizon.angle > 0 ? "+" : ""}${r.horizon.angle}°` : ""}<span> · envoi…</span></figcaption>`;
          card.firstChild.src = URL.createObjectURL(r.preview.blob); vq(".dvg").prepend(card);
          if(pending) await pending;
          const cap = card.querySelector("span");
          pending = a.boSend({ action: "create", who: "Photographe", ops: r.ops, data: r.data, fileId: p.id, name: p.name.replace(/\.[^.]+$/, "") + ".jpg", recette: r.recette, skipExisting: true })
            .then(j => { ok++; cap.textContent = j.skipped ? " · existait déjà" : " · ✓"; }).catch(e => { ko++; cap.textContent = " · échec de l'envoi"; console.warn(e); });
        }catch(e){ ko++; console.warn("développement", p.name, e); }
      }
      if(pending) await pending;
      running = false; try{ wake && wake.release(); }catch(e){}
      vq("[data-go]").disabled = false; vq("[data-go]").textContent = "Continuer"; vq("[data-stop]").hidden = true;
      st(`${ok} photo(s) couleur créée(s)` + (hz ? `, dont ${hz} redressée(s)` : "") + (ko ? ` · ${ko} échec(s)` : "") + (stop ? " · en pause" : "") + ". Recharge la page pour les voir dans l'onglet Couleur.");
    };
  }

  /* ---------- ranger les négatifs rejetés dans « Négatifs/Rejetés » : le dossier racine ne garde que la sélection ---------- */
  const rejIds = () => C ? Object.entries(C.rej).filter(([, r]) => r !== "attente").map(([id]) => id) : [];
  function mvLabel(){ const b = q("[data-mv]"); if(!b) return; const n = rejIds().length;
    if(n){ b.hidden = false; b.dataset.k = "out"; b.textContent = `📁 Ranger les rejetés (${n})`; }
    else if(D.range && D.range.n){ b.hidden = false; b.dataset.k = "back"; b.textContent = "↩ Remettre les rejetés"; }
    else b.hidden = true; }
  q("[data-mv]").onclick = async () => {
    const b = q("[data-mv]"); if(running) return;
    if(b.dataset.k === "back"){
      if(!confirm(`Remettre les ${D.range.n} négatifs du dossier « Rejetés » dans le dossier Négatifs ? Ils reviennent dans l'album et dans le tri.`)) return;
      b.disabled = true; let n = 0;
      try{ for(;;){ st(`Remise en place… ${n}`); const j = await a.boSend({ action: "rawmove", folder: rs.id, back: true }); n += j.moved.length; if(!j.more) break; }
        const pv = (D.range && D.range.par) || { mode: "p", val: 25 }; D.range = null; D.par.mode = pv.mode; D.par.val = pv.val; await save(true); alert(`${n} négatif(s) remis dans le dossier Négatifs. La page va se recharger.`); location.reload(); }
      catch(e){ alert("Remise impossible : " + a.boErr(e)); b.disabled = false; }
      return; }
    const ids = rejIds();
    if(C.nA < photos.length && !confirm(`${photos.length - C.nA} négatifs ne sont pas encore analysés : ils resteront dans le dossier. Continuer ?`)) return;
    if(!confirm(`Déplacer les ${ids.length} négatifs rejetés dans le sous-dossier « Rejetés » du dossier Négatifs ?\n\nLe dossier Négatifs ne contiendra plus que tes ${C.keep.size} photos gardées. Rien n'est supprimé, et le bouton « Remettre les rejetés » les ramène à tout moment.`)) return;
    if(dirty) await save(true);
    running = true; b.disabled = true; const keepN = C.keep.size, moved = new Set(); let ko = 0;
    try{
      /* petits paquets (Drive déplace ≈ 1 fichier/s) ; un paquet refusé est retenté deux fois */
      let left = ids.slice(), fails = 0;
      while(left.length){
        st(`Rangement des rejetés… ${moved.size}/${ids.length}`); q(".bar i").style.width = (100 * moved.size / ids.length) + "%";
        b.textContent = `⏳ Rangement… ${moved.size}/${ids.length}`;
        if(moved.size && moved.size % 60 < 15){ D.job = { quoi: "Rangement des rejetés", fait: moved.size, total: ids.length, le: new Date().toISOString() }; save(true).catch(() => {}); }
        const part = left.slice(0, 15);
        try{ const j = await a.boSend({ action: "rawmove", folder: rs.id, ids: part }); j.moved.forEach(id => moved.add(id)); left = left.slice(part.length); ko += part.length - j.moved.length; fails = 0; }
        catch(e){ if(++fails > 2) throw e; await new Promise(r => setTimeout(r, 4000 * fails)); }
      }
    }catch(e){ alert("Rangement interrompu : " + a.boErr(e) + `\n${moved.size} négatif(s) déjà rangé(s) ; relance le bouton pour finir.`); }
    running = false; b.disabled = false; D.job = null;
    for(let k = photos.length - 1; k >= 0; k--) if(moved.has(photos[k].id)) photos.splice(k, 1);
    moved.forEach(id => { delete D.man[id]; delete D.pick[id]; });
    if(!moved.size){ running = false; b.disabled = false; st("Aucun négatif déplacé : la sélection n'a pas changé."); return; }
    D.range = { n: ((D.range && D.range.n) || 0) + moved.size, le: new Date().toISOString(), par: (D.range && D.range.par) || { mode: D.par.mode, val: D.par.val } };
    /* l'objectif devient le nombre de photos gardées : la sélection reste la même, même si une partie des rejetés est encore là */
    q("[data-m]").value = "n"; q("[data-v]").value = keepN; recompute(); await save(true);
    q("header small").textContent = photos.length + " négatifs"; refreshGo(); try{ a.rerender && a.rerender(); }catch(e){}
    st(`${moved.size} négatif(s) rangé(s) dans « Négatifs/Rejetés »` + (ko ? ` · ${ko} non déplacé(s)` : "") + ` · le dossier Négatifs contient tes ${keepN} photos gardées.`);
  };

  async function save(quiet){
    D.par = par(); if(C){ D.keep = [...C.keep]; D.rej = Object.fromEntries(Object.entries(C.rej).filter(([, r]) => r !== "attente")); } D.at = new Date().toISOString();
    try{ localStorage.setItem(LK, JSON.stringify({ r: D.r })); }catch(e){}
    try{ await a.boSend({ action: "triput", data: D }); a.setTri(D); dirty = false; q("[data-save]").disabled = true; if(!quiet) st("Sélection enregistrée ✓ — visible dans l'onglet Négatifs (filtres Gardées / Rejetées)."); }
    catch(e){ if(!quiet) alert("Enregistrement impossible : " + a.boErr(e)); }
  }
  q("[data-save]").onclick = () => save(false);

  q("[data-stop]").onclick = () => { stop = true; q("[data-stop]").disabled = true; st("Pause demandée…"); };
  q("[data-go]").onclick = async () => {
    if(done() === photos.length){ if(!confirm("Tout réanalyser ? (les choix manuels sont conservés)")) return; D.r = {}; }
    running = true; stop = false; q("[data-go]").disabled = true; q("[data-go]").textContent = "Analyse en cours…"; q("[data-stop]").hidden = false; q("[data-stop]").disabled = false;
    try{ wake = await navigator.wakeLock.request("screen"); }catch(e){}
    await faceModel(st); if(!FL) st("Détecteur de visages indisponible : tri sur la netteté, l'exposition et les rafales seulement.");
    const todo = photos.filter(p => !D.r[p.id]), t0 = Date.now(); let i = 0, ko = 0;
    const pre = new Map(), fetchAhead = k => { for(let j = k; j < Math.min(todo.length, k + 3); j++){ const p = todo[j]; if(!pre.has(p.id)) pre.set(p.id, getBlob(p).catch(e => e)); } };
    for(; i < todo.length && !stop; i++){
      const p = todo[i]; fetchAhead(i + 1);
      try{ const pb = pre.get(p.id); pre.delete(p.id);
        const b = await (pb || getBlob(p)); if(b instanceof Error) throw b;
        D.r[p.id] = await analyse(Object.assign({}, p, { __blob: b })); }
      catch(e){ ko++; console.warn("tri", p.name, e); }
      if(i % 5 === 4 || i === todo.length - 1){ const n = done(), sp = (Date.now() - t0) / (i + 1) / 1000, rest = Math.round((todo.length - i - 1) * sp / 60);
        q(".bar i").style.width = (100 * n / photos.length) + "%"; st(`Analyse ${n}/${photos.length} · ${p.name.replace(/^\d{4}-\d{2}-\d{2}\s*/, "")}` + (rest ? ` · environ ${rest} min restantes` : "") + (ko ? ` · ${ko} illisible(s)` : "")); }
      if(i % 100 === 99){ try{ localStorage.setItem(LK, JSON.stringify({ r: D.r })); }catch(e){} recompute(); }
      if(i % 200 === 199) await save(true);
    }
    try{ localStorage.setItem(LK, JSON.stringify({ r: D.r })); }catch(e){}
    running = false; q("[data-go]").disabled = false; q("[data-stop]").hidden = true; try{ wake && wake.release(); }catch(e){}
    refreshGo(); recompute(); await save(true); if(!stop && ko) st(q(".st").textContent + ` · ${ko} négatif(s) illisible(s)`);
  };

  /* ---------- aperçus flous : l'ancienne version prenait parfois la vignette 160 px du CR3 ; on les refait et on réanalyse ---------- */
  let BAD = [];
  (async () => { if(!a.badPreview) return; const out = [];
    for(let k = 0; k < photos.length; k += 50) (await Promise.all(photos.slice(k, k + 50).map(p => a.badPreview(p.id)))).forEach((b, j) => { if(b) out.push(photos[k + j]); });
    BAD = out; const b = q("[data-fx]"); if(BAD.length){ b.hidden = false; b.textContent = `🔄 Refaire ${BAD.length} aperçus flous`; } })();
  q("[data-fx]").onclick = async () => {
    if(running || !BAD.length) return;
    if(!confirm(`${BAD.length} négatifs ont été analysés sur une vignette floue (160 px). Refaire leur aperçu en 1620 px depuis le CR3, l'enregistrer dans Drive, puis les réanalyser ?\n\nTes choix manuels sont conservés. Laisse l'écran allumé.`)) return;
    const b = q("[data-fx]"); b.disabled = true; running = true; stop = false; let ok = 0, ko = 0, next = 0, pack = [];
    try{ wake = await navigator.wakeLock.request("screen"); }catch(e){}
    const flush = async () => { if(!pack.length) return; const it = pack; pack = []; try{ await a.putThumbs(it); }catch(e){ console.warn("aperçus", e); } };
    const worker = async () => { while(next < BAD.length && !stop){ const p = BAD[next++];
      try{ const r = await a.rawPreview(p.id, true); if(Math.max(r.w, r.h) < 1000) throw new Error("toujours petit");
        const data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(",")[1]); fr.onerror = rej; fr.readAsDataURL(r.blob); });
        pack.push({ rawId: p.id, name: p.name, data }); a.clearBad && a.clearBad(p.id); delete D.r[p.id]; ok++; if(pack.length >= 8) await flush();
        if(ok % 40 === 0){ D.job = { quoi: "Réfection des aperçus flous", fait: ok, total: BAD.length, le: new Date().toISOString() }; await save(true); } }
      catch(e){ ko++; console.warn(p.name, e); }
      st(`Aperçus refaits ${ok + ko}/${BAD.length}` + (ko ? ` · ${ko} échec(s)` : "") + ` · ${p.name}`); q(".bar i").style.width = (100 * (ok + ko) / BAD.length) + "%"; b.textContent = `⏳ Aperçus ${ok + ko}/${BAD.length}`; } };
    await Promise.all([worker(), worker(), worker(), worker()]); await flush();
    running = false; b.hidden = true; BAD = []; D.job = null;
    try{ localStorage.setItem(LK, JSON.stringify({ r: D.r })); }catch(e){}
    refreshGo(); recompute(); touched();
    st(`${ok} aperçu(s) refait(s) en 1620 px` + (ko ? `, ${ko} échec(s)` : "") + ". Réanalyse de ces photos…");
    q("[data-go]").onclick();
  };

  /* travail lancé depuis un autre appareil (ex. le Mac) : on le signale, avec son avancement et l'heure du dernier point */
  if(D.job && D.job.le){ const mn = Math.round((Date.now() - new Date(D.job.le)) / 60000);
    if(mn < 15) setTimeout(() => st(`⏳ ${D.job.quoi} en cours sur un autre appareil : ${D.job.fait}/${D.job.total} (point il y a ${mn ? mn + " min" : "moins d'1 min"}). Laisse-le finir avant de modifier la sélection.`), 300); }
  refreshGo(); recompute(); if(!done()) st("Les rafales sont déjà regroupées (onglet Rafales) : tu peux y choisir tes photos avant l'analyse. Choisis l'objectif puis lance l'analyse. Laisse l'écran allumé ; tu peux mettre en pause et reprendre plus tard.");
}
