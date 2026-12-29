/* Gomme, partie « intelligente » — Alexis Événementiel 81
   1) objet() : on peint grossièrement, l'objet est détecté (MediaPipe « magic touch », Apache 2.0, 6 Mo) ;
   2) devine() : l'IA imagine ce qu'il y a derrière (LaMa, Apache 2.0, 37 Mo ; MI-GAN, MIT, 28 Mo, plus léger pour les téléphones).
   Tout est calculé dans le navigateur : la photo ne quitte pas l'appareil. Les modèles sont téléchargés à la première utilisation, puis gardés. */
const ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/", MP = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0";
const TOUCHE = "https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/1/magic_touch.tflite";
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const MOD = {
  lama: { u: "https://huggingface.co/othytenk/lama-int4-int8/resolve/b52ebb642126086fe3da1524a3b1d7629ae4c6a9/lama_int4_int8_r4.onnx", n: 36931151 },
  migan: { u: "https://huggingface.co/FreeHugsForRobots/ps-inpaint-migan/resolve/main/migan-512-generator.onnx", n: 28098112 }
};
const cnv = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
async function fichier(m, st){
  let c = null; try{ c = await caches.open("gomme-1"); const r = await c.match(m.u); if(r) return new Uint8Array(await r.arrayBuffer()); }catch(e){}
  const r = await fetch(m.u); if(!r.ok) throw new Error("modèle indisponible (" + r.status + ")");
  const rd = r.body.getReader(), u = new Uint8Array(m.n); let n = 0;
  for(;;){ const { done, value } = await rd.read(); if(done) break; if(n + value.length > m.n) throw new Error("modèle inattendu"); u.set(value, n); n += value.length; st && st("Première utilisation : téléchargement… " + Math.min(99, Math.round(n / m.n * 100)) + " %"); }
  if(n !== m.n) throw new Error("téléchargement incomplet");
  try{ if(c) await c.put(m.u, new Response(u, { headers: { "content-type": "application/octet-stream" } })); }catch(e){}
  return u;
}
/* — fil de calcul : l'écran reste fluide, et sur téléphone la mémoire est rendue en fermant le fil — */
if(typeof document === "undefined"){
  let ort = null, ses = null, pour = "";
  const charge = async (nom, ep, st) => { if(ses && pour === nom + ep) return; ses = null; pour = "";
    ort = ort || await import(ORT + (ep === "webgpu" ? "ort.webgpu.min.mjs" : "ort.wasm.min.mjs")); ort.env.wasm.wasmPaths = ORT; ort.env.wasm.numThreads = 1; ort.env.logLevel = "error"; const u = await fichier(MOD[nom], st); st("Préparation de l'IA…");
    ses = await ort.InferenceSession.create(u, { executionProviders: [ep], graphOptimizationLevel: "all", ...(nom === "lama" ? { extra: { session: { disable_quant_qdq: "1" } } } : {}) }); pour = nom + ep; };
  self.onmessage = async e => { const { d, T, nom, ep } = e.data, N = 512 * 512, st = t => self.postMessage({ t });
    try{ await charge(nom, ep, st); st("L'IA imagine le décor…"); const l = nom === "lama", F = (a, k) => new ort.Tensor("float32", a, [1, k, 512, 512]); let f;
      if(l){ const x = new Float32Array(3 * N), m = new Float32Array(N); for(let i = 0; i < N; i++){ m[i] = T[i]; for(let c = 0; c < 3; c++) x[c*N+i] = d[i*4+c] / 255; } f = { [ses.inputNames[0]]: F(x, 3), [ses.inputNames[1]]: F(m, 1) }; }
      else { const x = new Float32Array(4 * N); for(let i = 0; i < N; i++){ const g = T[i] ? 0 : 1; x[i] = g - .5; for(let c = 0; c < 3; c++) x[(c+1)*N+i] = (d[i*4+c] / 127.5 - 1) * g; } f = { [ses.inputNames[0]]: F(x, 4) }; }
      const v = (await ses.run(f))[ses.outputNames[0]].data, r = new Float32Array(3 * N); for(let i = 0; i < N; i++) for(let c = 0; c < 3; c++){ const z = v[c*N+i]; r[i*3+c] = Math.max(0, Math.min(255, l ? z : z * 127.5 + 127.5)); }
      self.postMessage({ r }, [r.buffer]); }catch(x){ self.postMessage({ x: String(x && x.message || x) }); } };
}
/* LaMa (le plus naturel) demande la carte graphique et de la mémoire : ordinateurs seulement. Ailleurs, MI-GAN. */
let gpu = null; const TEL = IOS || /Android|Mobile/.test(navigator.userAgent), FIL = {};
export const moteurs = () => gpu || (gpu = (async () => { let g = null; try{ g = !TEL && navigator.gpu && await navigator.gpu.requestAdapter(); }catch(e){} return g ? ["lama", "migan"] : ["migan"]; })());
let file = Promise.resolve();
export const devine = (nom, st) => (d, T) => { const p = file.then(() => new Promise((ok, ko) => {
  const f = FIL[nom] || (FIL[nom] = new Worker(import.meta.url, { type: "module" })), fin = () => { f.onmessage = f.onerror = null; }, tuer = () => { fin(); f.terminate(); delete FIL[nom]; };
  f.onmessage = e => { const m = e.data; if(m.t) st && st(m.t); else if(m.r){ fin(); if(TEL) tuer(); ok(m.r); } else { tuer(); ko(new Error(m.x)); } }; f.onerror = e => { tuer(); ko(new Error(e.message || "calcul interrompu")); };
  f.postMessage({ d, T, nom, ep: nom === "lama" ? "webgpu" : "wasm" }); })); file = p.catch(() => {}); return p; };
export const ferme = () => { Object.keys(FIL).forEach(k => { FIL[k].terminate(); delete FIL[k]; }); if(seg && TEL){ seg.then(s => s && s.close()).catch(() => {}); seg = null; } };

/* — détection de l'objet sous le trait — */
let seg = null;
const segmenteur = () => seg || (seg = (async () => { const v = await import(MP + "/vision_bundle.mjs"), F = await v.FilesetResolver.forVisionTasks(MP + "/wasm");
  /* la version « Legacy » : la nouvelle (30 Mo) demande 4 s par essai et 28 s au départ, celle-ci moins d'une seconde */
  return v.InteractiveSegmenterLegacy.createFromOptions(F, { baseOptions: { modelAssetPath: TOUCHE, delegate: "CPU" }, outputCategoryMask: false, outputConfidenceMasks: true }); })().catch(e => { seg = null; throw e; }));
/* src : photo ; dessine(g, W, H) : morceaux déjà réparés ; peins : voir gomme.js. Renvoie { c, x, y, w, h } (masque) ou null si rien de net n'est reconnu. */
export async function objet(src, trait, dessine, peins, boucle){
  const s = await segmenteur(), W = src.width, H = src.height, R = trait[0].r * W, xs = trait.map(p => p.x * W), ys = trait.map(p => p.y * H), x0 = Math.min(...xs) - R, x1 = Math.max(...xs) + R, y0 = Math.min(...ys) - R, y1 = Math.max(...ys) + R;
  const L = Math.max(2.4 * Math.max(x1 - x0, y1 - y0), .3 * Math.min(W, H)), lw = Math.min(W, L), lh = Math.min(H, L), lx = Math.max(0, Math.min(W - lw, (x0 + x1 - lw) / 2)), ly = Math.max(0, Math.min(H - lh, (y0 + y1 - lh) / 2)), k = 512 / Math.max(lw, lh), w = Math.round(lw * k), h = Math.round(lh * k), n = w * h;
  const met = z => { z.scale(w / lw, h / lh); z.translate(-lx, -ly); }, a = cnv(w, h), g = a.getContext("2d"); g.imageSmoothingQuality = "high"; g.save(); met(g); g.drawImage(src, 0, 0); dessine(g, W, H); g.restore();
  const b = cnv(w, h), z = b.getContext("2d", { willReadFrequently: true }); z.fillStyle = z.strokeStyle = "#fff"; z.save(); met(z); peins(z, trait, W, H, 1); z.restore(); const D = z.getImageData(0, 0, w, h), P = new Uint8Array(n); let np = 0, mx = 0, my = 0; for(let i = 0; i < n; i++) if(D.data[i*4+3] > 127){ P[i] = 1; np++; mx += i % w; my += (i / w) | 0; }
  if(!np) return null; const tour = boucle(trait, W, H), pt = (x, y) => [{ x: x / w, y: y / h }], T = trait.map(p => [(p.x * W - lx) * w / lw, (p.y * H - ly) * h / lh]).filter(p => p[0] >= 0 && p[1] >= 0 && p[0] < w && p[1] < h); mx /= np; my /= np;
  /* plusieurs façons de désigner l'objet ; on garde la forme qui colle le mieux à ce qui a été peint, et on s'arrête dès qu'elle est bonne */
  const E = [], sc = L => { const pas = Math.max(1, Math.floor(L.length / 24)); return { scribble: L.filter((_, i) => i % pas === 0).map(p => ({ x: p[0] / w, y: p[1] / h })) }; };
  if(tour){ const dx = (x1 - x0) * k, dy = (y1 - y0) * k; E.push(sc([[-.2, -.2], [-.1, -.1], [0, 0], [.1, .1], [.2, .2], [.1, -.1], [-.1, .1]].map(([u, v]) => [mx + u * dx, my + v * dy])), { keypoint: { x: mx / w, y: my / h } }, { keypoint: { x: mx / w, y: (my - .22 * dy) / h } }); }
  else { if(T.length > 2) E.push(sc(T)); E.push({ keypoint: { x: mx / w, y: my / h } }); const p = T[T.length >> 1]; if(p && T.length > 2) E.push({ keypoint: { x: p[0] / w, y: p[1] / h } }); }
  let best = null; for(const e of E){ if(best && best.note > .6) break; await new Promise(r => setTimeout(r, 10)); const r = s.segment(a, e), v = r.confidenceMasks[0].getAsFloat32Array().slice(); r.close && r.close(); const O = new Uint8Array(n); let no = 0, c = 0; for(let i = 0; i < n; i++) if(v[i] > .5){ O[i] = 1; no++; if(P[i]) c++; }
    if(!no) continue; const note = c / (no + np - c); if(!best || note > best.note) best = { O, no, c, note, dans: c / no, couvre: c / np }; }
  objet.note = best && { note: best.note, dans: best.dans, couvre: best.couvre, no: best.no, np };
  /* un petit trait dans une grande forme (bouton sur une joue) vise le détail, pas la personne */
  if(!best || best.dans < .22 || best.couvre < .2) return null;
  /* seulement ce que le trait touche : rien hors d'un objet entouré, rien de trop loin d'un objet peint */
  const O = best.O, vu = new Uint8Array(n), F = [], bx = (x1 - x0) * k, by = (y1 - y0) * k, loin = .5 * Math.min(bx, by) + R * k, pres = proche(P, w, h, tour ? 0 : loin); let q = 0; for(let i = 0; i < n; i++) if(O[i] && P[i]){ vu[i] = 1; F.push(i); }
  while(q < F.length){ const i = F[q++], x = i % w; for(const o of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if(o >= 0 && o < n && O[o] && pres[o] && !vu[o]){ vu[o] = 1; F.push(o); } }
  /* l'ombre peinte au pied de l'objet part avec lui */
  if(!tour){ let a = h, b = 0; for(let i = 0; i < n; i++) if(vu[i]){ const y = (i / w) | 0; if(y < a) a = y; if(y > b) b = y; } for(let i = Math.round(a + (b - a) * .75) * w; i < n; i++) if(P[i]) vu[i] = 1; }
  return cadre(vu, w, h, lx / W, ly / H, lw / W, lh / H);
}
/* points à moins de r du masque P (deux passes, distance approchée) */
function proche(P, w, h, r){
  const n = w * h, D = new Float32Array(n), O = new Uint8Array(n); for(let i = 0; i < n; i++) D[i] = P[i] ? 0 : 1e9; if(!r) return P;
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ const i = y * w + x; if(x) D[i] = Math.min(D[i], D[i-1] + 1); if(y){ D[i] = Math.min(D[i], D[i-w] + 1); if(x) D[i] = Math.min(D[i], D[i-w-1] + 1.41); if(x < w - 1) D[i] = Math.min(D[i], D[i-w+1] + 1.41); } }
  for(let y = h - 1; y >= 0; y--) for(let x = w - 1; x >= 0; x--){ const i = y * w + x; if(x < w - 1) D[i] = Math.min(D[i], D[i+1] + 1); if(y < h - 1){ D[i] = Math.min(D[i], D[i+w] + 1); if(x) D[i] = Math.min(D[i], D[i+w-1] + 1.41); if(x < w - 1) D[i] = Math.min(D[i], D[i+w+1] + 1.41); } O[i] = D[i] <= r ? 1 : 0; }
  return O;
}
/* masque -> canvas recadré au plus juste, placé dans la photo */
function cadre(U, w, h, X, Y, LW, LH){
  let a = w, b = 0, c = h, d = 0; for(let i = 0; i < w * h; i++) if(U[i]){ const x = i % w, y = (i / w) | 0; if(x < a) a = x; if(x > b) b = x; if(y < c) c = y; if(y > d) d = y; } if(b < a) return null;
  const W = b - a + 1, H = d - c + 1, o = cnv(W, H), g = o.getContext("2d"), D = g.createImageData(W, H); for(let y = 0; y < H; y++) for(let x = 0; x < W; x++) if(U[(y + c) * w + x + a]){ const i = (y * W + x) * 4; D.data[i] = D.data[i+1] = D.data[i+2] = D.data[i+3] = 255; } g.putImageData(D, 0, 0);
  return { c: o, x: X + a / w * LW, y: Y + c / h * LH, w: W / w * LW, h: H / h * LH };
}
/* affiner : ajoute (ou retire) un trait à la zone ; zone peut être null */
export function retouche(zone, trait, retirer, W, H, peins){
  const R = trait[0].r * W, B = trait.map(p => [p.x * W, p.y * H]); let x0 = Math.min(...B.map(p => p[0])) - R, x1 = Math.max(...B.map(p => p[0])) + R, y0 = Math.min(...B.map(p => p[1])) - R, y1 = Math.max(...B.map(p => p[1])) + R;
  if(zone){ if(retirer){ x0 = zone.x * W; y0 = zone.y * H; x1 = x0 + zone.w * W; y1 = y0 + zone.h * H; } else { x0 = Math.min(x0, zone.x * W); y0 = Math.min(y0, zone.y * H); x1 = Math.max(x1, (zone.x + zone.w) * W); y1 = Math.max(y1, (zone.y + zone.h) * H); } }
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W, x1); y1 = Math.min(H, y1); const k = Math.min(1, 700 / Math.max(x1 - x0, y1 - y0)), w = Math.max(1, Math.round((x1 - x0) * k)), h = Math.max(1, Math.round((y1 - y0) * k)), c = cnv(w, h), g = c.getContext("2d", { willReadFrequently: true });
  g.fillStyle = g.strokeStyle = "#fff"; g.scale(w / (x1 - x0), h / (y1 - y0)); g.translate(-x0, -y0); if(zone) g.drawImage(zone.c, zone.x * W, zone.y * H, zone.w * W, zone.h * H); if(retirer) g.globalCompositeOperation = "destination-out"; if(!retirer || zone) peins(g, trait, W, H, 1);
  const D = g.getImageData(0, 0, w, h).data, U = new Uint8Array(w * h); for(let i = 0; i < U.length; i++) U[i] = D[i*4+3] > 127 ? 1 : 0; return cadre(U, w, h, x0 / W, y0 / H, (x1 - x0) / W, (y1 - y0) / H);
}
