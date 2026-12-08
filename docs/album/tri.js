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
const REASON = { floue: "floue", yeux: "yeux fermés", rafale: "rafale", note: "note basse", attente: "à analyser" };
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
  const P = photos.filter(p => R[p.id]);
  const S = stats(P.map(p => R[p.id][2])), F = stats(P.filter(p => R[p.id][3] != null).map(p => R[p.id][3]));
  const info = new Map();
  for(const p of photos){ const t = R[p.id] && R[p.id][0] != null ? R[p.id][0] : shotTime(p.name);
    if(!R[p.id]){ info.set(p.id, { sc: null, t }); continue; }
    const [, hash, ls, fs, mu, hi, lo, nf, nc, fa] = R[p.id];
    const sharp = fs != null && F.s.length > 5 ? .5 * S.rank(ls) + .5 * F.rank(fs) : S.rank(ls);
    const floue = ls < S.med - 2.5 * S.mad || (fs != null && F.s.length > 5 && fs < F.med - 2.5 * F.mad);
    const eyes = nf ? (nf - nc) / nf : .6;
    const expo = clamp(1 - Math.max(0, Math.abs(mu - 118) - 45) / 80 - Math.min(.5, hi * 4) - Math.min(.5, lo * 3), 0, 1);
    let sc = .45 * sharp + .30 * eyes + .15 * expo + .10 * (nf ? Math.min(1, .5 + fa * 8) : .3);
    if(floue) sc *= .5; if(nc && nc === nf) sc *= .8;
    info.set(p.id, { sc, floue, yeux: nc > 0, nf, nc, t, hash }); }
  /* rafales : regroupement sur l'heure de prise de vue (à la seconde), écart réglable entre deux déclenchements */
  const gap = par.gap ?? 2;
  const ord = photos.slice().sort((a, b) => (info.get(a.id).t ?? 1e12) - (info.get(b.id).t ?? 1e12) || a.name.localeCompare(b.name));
  const groups = []; let gp = null;
  for(const p of ord){ const x = info.get(p.id);
    if(gp){ const y = info.get(gp[gp.length - 1].id); if(x.t != null && y.t != null && x.t - y.t <= gap + .05){ gp.push(p); x.g = groups.length - 1; continue; } }
    gp = [p]; groups.push(gp); x.g = groups.length - 1; }
  const scv = p => info.get(p.id).sc ?? -1;
  const winners = groups.map(g => g.find(p => pick[p.id]) || (g.some(p => info.get(p.id).sc != null) ? g.reduce((a, b) => scv(b) > scv(a) ? b : a) : null));
  const N = Math.max(1, Math.min(P.length || 1, par.mode === "p" ? Math.round(P.length * par.val / 100) : Math.round(par.val)));
  const keep = new Set(winners.filter(p => p && pick[p.id]).map(p => p.id));
  winners.filter(p => p && !pick[p.id]).sort((a, b) => scv(b) - scv(a)).forEach(p => { if(keep.size < N) keep.add(p.id); });
  if(keep.size < N){ const wid = new Set(winners.filter(Boolean).map(p => p.id)); P.filter(p => !wid.has(p.id) && !groups[info.get(p.id).g].some(q => pick[q.id])).sort((a, b) => scv(b) - scv(a)).slice(0, N - keep.size).forEach(p => keep.add(p.id)); }
  for(const [id, v] of Object.entries(man)) if(info.has(id)){ if(v) keep.add(id); else keep.delete(id); }
  const rej = {};
  for(const p of photos) if(!keep.has(p.id)){ const x = info.get(p.id), inB = groups[x.g].length > 1 && winners[x.g] !== p;
    rej[p.id] = x.sc == null ? (inB && winners[x.g] ? "rafale" : "attente") : x.floue ? "floue" : x.yeux ? "yeux" : inB ? "rafale" : "note"; }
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
.tri .gr{flex:1;overflow:auto;padding:6px 10px 40px;display:flex;flex-wrap:wrap;gap:8px;align-content:flex-start;-webkit-overflow-scrolling:touch}
.tri .grp{display:flex;flex-wrap:wrap;gap:4px;padding:3px;border-radius:8px}
.tri .grp.multi{background:#262626;outline:1px dashed #555}
.tri .grp.row{flex-basis:100%}
.tri .gh{flex-basis:100%;font-size:12px;opacity:.8;padding:2px 4px 4px}
.tri .it.star{box-shadow:inset 0 0 0 3px #d9a441}.tri .it.star b{background:#d9a441;color:#111}
.tri .it{position:relative;width:96px;height:96px;border-radius:6px;overflow:hidden;background:#222;border:0;padding:0;cursor:pointer}
@media (min-width:900px){.tri .it{width:132px;height:132px}}
.tri .it img{width:100%;height:100%;object-fit:cover;display:block}
.tri .it.no img{opacity:.28;filter:grayscale(.7)}
.tri .it.ok{box-shadow:inset 0 0 0 3px #4caf50}
.tri .it b{position:absolute;left:3px;bottom:3px;font:600 10px/1 system-ui;background:rgba(0,0,0,.75);color:#fff;border-radius:6px;padding:3px 5px}
.tri .it.ok b{background:#4caf50}
.tri .it i{position:absolute;right:3px;top:3px;font:600 10px/1 system-ui;background:rgba(0,0,0,.6);border-radius:6px;padding:3px 4px;font-style:normal}
.tri .it.man::after{content:"✋";position:absolute;left:3px;top:2px;font-size:12px}
.tri header h2 small{font-size:12px;font-weight:400;opacity:.6;margin-left:6px}
.tri [data-cfg]{display:none}
@media (max-width:700px){
 .tri header{padding:8px 10px;gap:6px}.tri header h2{font-size:15px}.tri header button{padding:5px 11px;font-size:13px}
 .tri [data-cfg]{display:inline-block}.tri:not(.cfg) .set{display:none}.tri.cfg [data-cfg]{background:#eee;color:#111}
 .tri .set{padding:8px 10px;gap:8px 12px;font-size:13px}
 .tri .st{padding:4px 10px;font-size:12px;min-height:0}
 .tri .chips{flex-wrap:nowrap;overflow-x:auto;padding:2px 10px 6px;scrollbar-width:none}.tri .chips::-webkit-scrollbar{display:none}
 .tri .chips button{flex:0 0 auto;font-size:12px;padding:3px 9px}.tri .chips span{display:none}
 .tri .gr{padding:4px 6px 30px;gap:6px}
 .tri .it{width:calc((100vw - 40px) / 4);height:calc((100vw - 40px) / 4)}
 .tri .it b{font-size:9px;padding:2px 4px}
 .tri .ft{padding:8px 10px;padding-bottom:max(8px,env(safe-area-inset-bottom))}.tri .ft button{padding:6px 12px;font-size:13px}
}
.tri .ft{display:flex;gap:10px;justify-content:flex-end;padding:10px 14px;padding-bottom:max(10px,env(safe-area-inset-bottom));border-top:1px solid #333}
`;

export async function openTri(){
  const a = A(), rs = a.rawSet(); if(!rs){ alert("Cet album n'a pas d'onglet Négatifs."); return; }
  if(!document.getElementById("tricss")){ const s = document.createElement("style"); s.id = "tricss"; s.textContent = CSS; document.head.appendChild(s); }
  const photos = rs.photos, LK = "tri_" + a.album;
  let D = a.getTri() || null;
  if(!D){ try{ const j = await a.boCall({ action: "triget", pw: a.BO.pw }); if(j.ok && j.data) D = j.data; }catch(e){} }
  let loc = null; try{ loc = JSON.parse(localStorage.getItem(LK) || "null"); }catch(e){}
  D = D || { v: 1, r: {}, man: {}, par: { mode: "p", val: 25, flow: "valider" } };
  if(loc && loc.r && Object.keys(loc.r).length > Object.keys(D.r).length) D.r = Object.assign({}, loc.r, D.r);
  D.man = D.man || {}; D.pick = D.pick || {}; D.par = Object.assign({ mode: "p", val: 25, flow: "valider", gap: 2 }, D.par || {});

  const ov = document.createElement("div"); ov.className = "tri";
  ov.innerHTML = `<header><h2>Tri automatique <small>${photos.length} négatifs</small></h2><button type="button" data-cfg>⚙︎ Réglages</button><button type="button" data-x>Fermer</button></header>
  <div class="set">
    <label>Garder <input type="number" min="1" data-v> <select data-m><option value="p">% des photos</option><option value="n">photos</option></select></label>
    <label>Rafale : écart ≤ <input type="number" min="0" max="30" step="0.5" data-gap style="width:58px"> s</label>
    <label>Après le tri <select data-f><option value="valider">je valide la grille</option><option value="auto">développer directement (étape 2, bientôt)</option></select></label>
  </div>
  <div class="bar"><i></i></div><div class="st"></div><div class="chips"></div><div class="gr"></div>
  <div class="ft"><button type="button" class="pri" data-go>Analyser</button><button type="button" data-stop hidden>Pause</button><span style="flex:1"></span><button type="button" data-save class="pri" disabled>Enregistrer</button></div>`;
  document.body.appendChild(ov); document.documentElement.style.overflow = "hidden";
  const q = s => ov.querySelector(s), st = t => q(".st").textContent = t;
  q("[data-v]").value = D.par.val; q("[data-gap]").value = D.par.gap ?? 2; q("[data-m]").value = D.par.mode; q("[data-f]").value = D.par.flow;
  let C = null, filt = "all", stop = false, running = false, dirty = false, wake = null;

  const done = () => photos.filter(p => D.r[p.id]).length;
  const refreshGo = () => { const n = done(); q("[data-go]").textContent = n === 0 ? "Analyser" : n < photos.length ? `Reprendre l'analyse (${n}/${photos.length})` : "Réanalyser tout"; q(".bar i").style.width = (100 * n / photos.length) + "%"; };
  const close = () => { if(running){ if(!confirm("L'analyse est en cours. Fermer quand même ? (elle reprendra où elle s'est arrêtée)")) return; stop = true; }
    if(dirty && !confirm("La sélection n'est pas enregistrée. Fermer quand même ?")) return;
    ov.remove(); document.documentElement.style.overflow = ""; };
  q("[data-x]").onclick = close; q("[data-cfg]").onclick = () => ov.classList.toggle("cfg");

  const par = () => ({ mode: q("[data-m]").value, val: Math.max(1, +q("[data-v]").value || 1), flow: q("[data-f]").value, gap: Math.max(0, +q("[data-gap]").value || 0) });
  q("[data-f]").onchange = () => { if(q("[data-f]").value === "auto"){ alert("Le développement automatique arrive à l'étape 2. Pour l'instant, la sélection est enregistrée et tu la valides dans la grille."); q("[data-f]").value = "valider"; } };
  const touched = () => { dirty = true; q("[data-save]").disabled = false; };
  const recompute = () => { D.par = par(); C = compute(photos, D.r, D.par, D.man, D.pick); draw(); };
  q("[data-v]").oninput = () => { recompute(); touched(); };
  q("[data-gap]").oninput = () => { recompute(); touched(); };
  q("[data-m]").onchange = () => { q("[data-v]").value = q("[data-m]").value === "p" ? Math.round(100 * (C ? C.N : 25) / Math.max(1, C ? C.nA : photos.length)) || 25 : (C ? C.N : 100); recompute(); touched(); };

  function chips(){
    if(!C){ q(".chips").innerHTML = ""; return; }
    const bursts = C.groups.filter(g => g.length > 1), cnt = { all: photos.length, ok: C.keep.size, no: Object.values(C.rej).filter(r => r !== "attente").length, floue: 0, yeux: 0, raf: bursts.length };
    Object.values(C.rej).forEach(r => { if(cnt[r] != null) cnt[r]++; });
    const L = [["all", "Toutes"], ["ok", "Gardées"], ["no", "Rejetées"], ["floue", "Floues"], ["yeux", "Yeux fermés"], ["raf", "Rafales"]];
    q(".chips").innerHTML = L.map(([k, t]) => `<button type="button" data-c="${k}" aria-pressed="${filt === k}">${t} ${cnt[k]}</button>`).join("") +
      `<span style="align-self:center;font-size:12px;opacity:.7;margin-left:6px">${filt === "raf" ? `${bursts.reduce((n, g) => n + g.length, 0)} photos en rafale · touche la photo à retenir dans chaque rafale (★)` : "touche une photo pour inverser le choix (✋) · retouche-la pour revenir au choix automatique"}</span>`;
    q(".chips").querySelectorAll("[data-c]").forEach(b => b.onclick = () => { filt = b.dataset.c; draw(); q(".gr").scrollTop = 0; });
  }
  const io = new IntersectionObserver(es => es.forEach(e => { if(!e.isIntersecting) return; io.unobserve(e.target); const img = e.target, id = img.dataset.id;
    if(a.rawTh(id)) img.src = a.thumb(id, 280); else a.rawPreview(id, false).then(r => img.src = URL.createObjectURL(r.blob)).catch(() => {}); }), { root: null, rootMargin: "400px" });
  const hhmmss = t => t == null ? "" : new Date(t * 1000).toISOString().slice(11, 19).replace(/:/g, ".");
  function redraw(){ const gr = q(".gr"), y = gr.scrollTop; recompute(); gr.scrollTop = y; touched(); }
  function draw(){
    chips(); const gr = q(".gr"); gr.innerHTML = ""; if(!C) return;
    const raf = filt === "raf";
    const show = id => filt === "all" || raf || (filt === "ok" ? C.keep.has(id) : filt === "no" ? !C.keep.has(id) && C.rej[id] !== "attente" : C.rej[id] === filt);
    const frag = document.createDocumentFragment();
    C.groups.forEach((g, gi) => { if(raf && g.length < 2) return; const m = g.filter(p => show(p.id)); if(!m.length) return;
      const box = document.createElement("div"); box.className = "grp" + (g.length > 1 ? " multi" : "") + (raf ? " row" : "");
      if(raf){ const w = C.winners[gi], h = document.createElement("div"); h.className = "gh";
        h.textContent = `Rafale de ${g.length} · ${hhmmss(C.info.get(g[0].id).t)}` + (w ? (D.pick[w.id] ? " · ★ ton choix" : " · ★ choix automatique") : " · à analyser pour un choix automatique"); box.appendChild(h); }
      m.forEach(p => { const x = C.info.get(p.id), ok = C.keep.has(p.id), star = raf && C.winners[gi] === p, b = document.createElement("button"); b.type = "button";
        b.className = "it " + (ok ? "ok" : "no") + (p.id in D.man || D.pick[p.id] ? " man" : "") + (star ? " star" : ""); b.title = p.name;
        const lab = star ? "★ " + (x.sc != null ? Math.round(x.sc * 100) : "") : ok ? "✓ " + (x.sc != null ? Math.round(x.sc * 100) : "") : REASON[C.rej[p.id]];
        b.innerHTML = `<img alt="" loading="lazy" data-id="${p.id}"><b>${lab}</b>${x.nf ? `<i>${x.nc ? "😑" : "🙂"}${x.nf > 1 ? x.nf : ""}</i>` : ""}`;
        b.onclick = () => {
          if(raf){ const was = !!D.pick[p.id]; g.forEach(q2 => { delete D.pick[q2.id]; delete D.man[q2.id]; }); if(!was) D.pick[p.id] = 1; }
          else if(p.id in D.man) delete D.man[p.id]; else D.man[p.id] = !C.keep.has(p.id);
          redraw(); };
        io.observe(b.firstChild); box.appendChild(b); });
      frag.appendChild(box); });
    gr.appendChild(frag);
    const nm = Object.keys(D.man).length + Object.keys(D.pick).length;
    st(`${C.keep.size} gardées sur ${C.nA} analysées` + (C.nA < photos.length ? ` (${photos.length - C.nA} restent à analyser)` : "") + ` · ${C.groups.filter(g => g.length > 1).length} rafales` + (nm ? ` · ${nm} choix manuels` : ""));
  }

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

  refreshGo(); recompute(); if(!done()) st("Les rafales sont déjà regroupées (onglet Rafales) : tu peux y choisir tes photos avant l'analyse. Choisis l'objectif puis lance l'analyse. Laisse l'écran allumé ; tu peux mettre en pause et reprendre plus tard.");
}
