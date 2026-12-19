/* Livre d'or audio — Alexis Événementiel 81
   Dossier « Audio » (ou « Livre d'or ») de l'album : un message par fichier (MP3, M4A, WAV…).
   Transcriptions, noms et masquage dans « _livredor.json » du même dossier (écrit par le service Best of).
   Transcription automatique : Whisper, exécuté dans le navigateur (rien n'est envoyé ailleurs). */

const A = () => window.ALB;
const TF = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2";
const MODEL = "onnx-community/whisper-small";
const esc = s => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const mmss = s => s == null || isNaN(s) ? "" : Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0");
const isOGM = f => /\bOGM\b|annonce|accueil/i.test(f.name);
/* « 0041 - Jenny et sa petite-fille.MP3 » → « Jenny et sa petite-fille » */
const nice = n => n.replace(/\.[^.]+$/, "").replace(/^\s*\d+\s*[-–_.]\s*/, "").trim() || n;
const prive = f => { try{ return !!JSON.parse(f.description || "{}").prive; }catch(e){ return false; } };
const num = n => (n.match(/^\s*(\d+)/) || [])[1] || "";

/* Certains répondeurs enregistrent en MPEG Layer II (« MP2 ») avec l'extension .MP3 : ni Safari ni Chrome ne savent le lire.
   On décode alors avec mpg123 (WebAssembly) et on fournit un WAV, lisible partout. */
const PB = new Map();
function wav(ch, sr){
  const n = ch.length, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
  for(let i = 0; i < n; i++){ const x = Math.max(-1, Math.min(1, ch[i])); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7FFF, true); }
  return new Blob([b], { type: "audio/wav" });
}
async function decodePcm(u8){
  try{ const ctx = new (window.AudioContext || window.webkitAudioContext)(), ab = await ctx.decodeAudioData(u8.buffer.slice(0)); ctx.close(); return { native: true, ch: ab.getChannelData(0), sr: ab.sampleRate }; }
  catch(e){ const M = await import("https://cdn.jsdelivr.net/npm/mpg123-decoder@1.0.3/+esm"), d = new M.MPEGDecoder(); await d.ready; const r = d.decode(u8); d.free();
    if(!r.samplesDecoded) throw new Error("format audio non reconnu"); return { native: false, ch: r.channelData[0], sr: r.sampleRate }; }
}
/* { blob, name, ch, sr } : le fichier d'origine s'il est lisible, sinon un WAV converti */
async function playable(f){
  if(PB.has(f.id)) return PB.get(f.id);
  const p = (async () => { const r = await fetch(A().media(f.id)); if(!r.ok) throw new Error("HTTP " + r.status);
    const u8 = new Uint8Array(await r.arrayBuffer()), d = await decodePcm(u8);
    return d.native ? { blob: new Blob([u8], { type: r.headers.get("content-type") || "audio/mpeg" }), name: f.name, ch: d.ch, sr: d.sr }
      : { blob: wav(d.ch, d.sr), name: f.name.replace(/\.[^.]+$/, "") + ".wav", ch: d.ch, sr: d.sr }; })();
  PB.set(f.id, p); p.catch(() => PB.delete(f.id)); return p;
}

const CSS = `
.lo{grid-column:1/-1;width:100%;max-width:820px;margin:0 auto;display:flex;flex-direction:column;gap:14px}
.lo .lobar{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:-6px 0 6px}
.lo .lobar .chip{font:inherit;font-size:13px;border:1px solid var(--line,#ccc);background:transparent;color:inherit;border-radius:16px;padding:5px 13px;cursor:pointer}
.lo .lobar .chip:disabled{opacity:.5}
.lo .lost{text-align:center;font-size:13px;color:var(--soft,#777);min-height:1em}
.lo .card{position:relative;border:1px solid var(--line,#e5e0d8);border-radius:14px;padding:14px 16px 12px;background:var(--card,#fff)}
.lo .card.ogm{background:transparent;border-style:dashed}
.lo .card.hid{opacity:.5}
.lo .hd{display:flex;align-items:baseline;gap:8px;padding-right:40px}
.lo .hd b{font-size:16px;font-weight:600}.lo .hd small{color:var(--soft,#888)}
.lo audio{width:100%;margin:10px 0 6px;height:36px}
.lo .tx{line-height:1.55;font-size:15px;white-space:pre-wrap}
.lo .tx.none{color:var(--soft,#999);font-style:italic}
.lo .meta{display:flex;gap:12px;flex-wrap:wrap;margin-top:6px;font-size:12px;color:var(--soft,#888)}
.lo .meta button{font:inherit;font-size:12px;border:0;background:none;color:inherit;text-decoration:underline;cursor:pointer;padding:0}
.lo .hrt{top:10px;right:10px}
.lo .ed textarea,.lo .ed input{width:100%;box-sizing:border-box;font:inherit;font-size:15px;border:1px solid var(--line,#ccc);border-radius:8px;padding:8px;margin:4px 0}
.lo .ed textarea{min-height:110px}
.lo .ed .acts{display:flex;gap:8px;justify-content:flex-end}
.lo .ed button{font:inherit;font-size:13px;border:1px solid var(--line,#ccc);background:transparent;border-radius:14px;padding:5px 12px;cursor:pointer}
.lo .ed button.ok{background:#222;color:#fff;border-color:#222}
`;

function ensureCss(){ if(!document.getElementById("locss")){ const s = document.createElement("style"); s.id = "locss"; s.textContent = CSS; document.head.appendChild(s); } }
async function loadData(s){
  if(s.loData) return s.loData;
  let d = { v: 1, items: {} };
  if(s.loFile){ try{ const r = await fetch(A().media(s.loFile) + "&t=" + Date.now()); if(r.ok) d = await r.json(); }catch(e){ console.warn("livre d'or", e); } }
  d.items = d.items || {}; s.loData = d; return d;
}
const canEdit = () => !!A().BO.role;           /* Alexis et clients connectés */
const autoHidden = (f, it) => it.hide === true || (it.hide === undefined && ((it.dur != null && it.dur < 2.5) || /\b(vide|bruit|fragment|silence|cri)\b/i.test(nice(f.name)) || /^\s*\[.*\]\s*$/.test(it.t || "")));

/* 💌 prénoms des personnes fêtées (fiche de l'événement) : signent le message d'accueil (OGM) */
async function fetes(s){ if(s.fetes === undefined){ try{ const j = await A().boCall({ action: "parties" }); s.fetes = (j && j.fetes) || ""; }catch(e){ s.fetes = ""; } } return s.fetes; }
const ogmWho = (s, it) => (it.who && !/\bOGM\b|annonce|accueil/i.test(it.who) ? it.who : "") || s.fetes || "";   // « OGM » (nom du fichier) ne compte pas comme signature
const ogmHead = (s, it) => ogmWho(s, it) ? ogmWho(s, it) + " · message d'accueil" : "Annonce d'accueil";

export async function renderAudio(s, host, opts = {}){
  ensureCss(); const a = A(), d = await loadData(s);
  if(s.photos.some(isOGM)) await fetes(s);
  const files = s.photos.slice().sort((x, y) => (isOGM(y) - isOGM(x)) || x.name.localeCompare(y.name, "fr", { numeric: true }));
  const showHidden = !!s.loShowHidden, admin = a.BO.role === "admin";
  const wrap = document.createElement("div"); wrap.className = "lo"; host.appendChild(wrap);
  const hidN = files.filter(f => autoHidden(f, d.items[f.id] || {})).length;
  const visible = files.filter(f => (showHidden || !autoHidden(f, d.items[f.id] || {})) && (a.BO.role || !prive(f)));   /* messages privés : seulement pour les clients et Alexis connectés */
  if(!opts.embedded){
    const bar = document.createElement("div"); bar.className = "lobar";
    const chip = (t, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.textContent = t; b.onclick = fn; bar.appendChild(b); return b; };
    chip("⤓ Tout télécharger (MP3 + transcriptions PDF)", () => downloadAll(s, visible, d, st));
    if(admin){ const todo = files.filter(f => !(d.items[f.id] || {}).t && !(d.items[f.id] || {}).hide);
      const tb = chip(`🎙 Transcrire automatiquement${todo.length ? " (" + todo.length + ")" : ""}`, () => transcribeAll(s, files, d, st, tb)); if(!todo.length) tb.title = "Tout est déjà transcrit"; }
    if(admin && hidN) chip(showHidden ? `Cacher les ${hidN} messages vides` : `Afficher les ${hidN} messages masqués`, () => { s.loShowHidden = !showHidden; a.rerender(); });
    wrap.appendChild(bar);
  }
  const stEl = document.createElement("p"); stEl.className = "lost"; wrap.appendChild(stEl); const st = t => stEl.textContent = t;
  visible.forEach(f => wrap.appendChild(card(s, f, d)));
  if(!visible.length) st("Aucun message à afficher.");
}

function card(s, f, d){
  const a = A(), it = d.items[f.id] || {}, hid = autoHidden(f, it), ogm = isOGM(f);
  const c = document.createElement("article"); c.className = "card" + (ogm ? " ogm" : "") + (hid ? " hid" : ""); c.dataset.id = f.id;
  const who = it.who || nice(f.name);
  c.innerHTML = `<div class="hd"><b>${esc(ogm ? ogmHead(s, it) : who)}</b><small>${num(f.name) ? "n° " + num(f.name) : ""}${it.dur ? " · " + mmss(it.dur) : ""}</small></div>
    <audio controls preload="none"></audio>
    <div class="tx${it.t ? "" : " none"}">${it.t ? esc(it.t) : "Transcription à venir."}</div>
    <div class="meta"></div>`;
  const au = c.querySelector("audio"); au.crossOrigin = "anonymous"; au.src = a.media(f.id);
  /* lecture directe impossible (format MP2, ou iPhone) : on prépare une version lisible ; un second appui sur ▶ la lance */
  let fb = false; au.addEventListener("error", async () => { if(fb) return; fb = true;
    const note = document.createElement("small"); note.style.cssText = "display:block;color:var(--soft,#888);margin:-2px 0 4px"; note.textContent = "Préparation de l'audio…"; au.after(note);
    try{ const p = await playable(f); au.src = URL.createObjectURL(p.blob); au.load(); note.textContent = "";
      au.play().catch(() => { note.textContent = "Prêt : touchez ▶ pour écouter."; }); }
    catch(e){ console.warn("lecture", f.name, e); } });
  au.addEventListener("loadedmetadata", () => { if(!it.dur && isFinite(au.duration)){ it.dur = au.duration; c.querySelector(".hd small").textContent = (num(f.name) ? "n° " + num(f.name) + " · " : "") + mmss(au.duration); } }, { once: true });
  if(a.BO.role && !ogm) c.appendChild(a.heartBtn(f.id));
  const meta = c.querySelector(".meta");
  const dl = document.createElement("button"); dl.type = "button"; dl.textContent = "⤓ Télécharger"; dl.onclick = () => saveOne(f, dl); meta.appendChild(dl);
  if(ogm && a.BO.role){ const ob = document.createElement("button"); ob.type = "button"; ob.textContent = "⤓ OGM.MP3 pour le téléphone"; ob.title = "Fichier à copier tel quel dans le téléphone livre d'or (remplace l'ancien OGM.MP3)"; ob.onclick = () => saveOgm(f, ob); meta.appendChild(ob); }
  if(it.auto) meta.insertAdjacentHTML("beforeend", "<span>transcription automatique</span>");
  if(prive(f)) meta.insertAdjacentHTML("afterbegin", "<span title=\"Visible seulement par les organisateurs de l’événement\">🔒 privé</span>");
  if(a.BO.role){ const xb = document.createElement("button"); xb.type = "button"; xb.textContent = "🗑 Supprimer"; xb.onclick = () => a.askDelete(f.id); meta.appendChild(xb); }
  if(canEdit()){
    const eb = document.createElement("button"); eb.type = "button"; eb.textContent = "✎ Corriger"; eb.onclick = () => edit(s, f, d, c); meta.appendChild(eb);
    if(a.BO.role === "admin"){ const hb = document.createElement("button"); hb.type = "button"; hb.textContent = hid ? "Afficher ce message" : "Masquer ce message";
      hb.onclick = () => { put(s, d, { [f.id]: { hide: !hid } }).catch(err => alert("Enregistrement impossible (" + a.boErr(err) + ").")); a.rerender(); }; /* affiché tout de suite, envoi en arrière-plan */ meta.appendChild(hb); }
  }
  return c;
}

async function put(s, d, items, who){
  const a = A();
  Object.entries(items).forEach(([id, p]) => { d.items[id] = Object.assign({}, d.items[id] || {}, p); });
  const j = await a.boSend({ action: "lo_put", items, who: who || (a.BO.role === "admin" ? "Alexis" : "Client") });
  if(j && j.items) d.items = j.items;
  if(!s.loFile){ s.loFile = "pending"; s.loData = d; }
}

function edit(s, f, d, c){
  const it = d.items[f.id] || {}, box = document.createElement("div"); box.className = "ed";
  box.innerHTML = `<label>Signé par<input type="text" maxlength="80" value="${esc((isOGM(f) && ogmWho(s, it)) || it.who || nice(f.name))}"></label>
    <label>Transcription<textarea maxlength="5000">${esc(it.t || "")}</textarea></label>
    <div class="acts"><button type="button" data-x>Annuler</button><button type="button" class="ok" data-ok>Enregistrer</button></div>`;
  const tx = c.querySelector(".tx"), meta = c.querySelector(".meta"); tx.hidden = true; meta.hidden = true; c.appendChild(box);
  box.querySelector("[data-x]").onclick = () => { box.remove(); tx.hidden = false; meta.hidden = false; };
  box.querySelector("[data-ok]").onclick = async e => { e.target.disabled = true;
    const who = box.querySelector("input").value.trim(), t = box.querySelector("textarea").value.trim();
    put(s, d, { [f.id]: { who, t, auto: false } }).catch(err => alert("Enregistrement impossible (" + A().boErr(err) + ")."));   // envoi en arrière-plan
    A().rerender(); };
}

/* message d'accueil → « OGM.MP3 » exactement au format du téléphone (MPEG-2 Layer II, 16 kHz, mono, 80 kb/s) ; converti si besoin */
async function saveOgm(f, btn){
  const t = btn.textContent; btn.disabled = true; btn.textContent = "Préparation…";
  try{ const r = await fetch(A().media(f.id)); if(!r.ok) throw new Error("HTTP " + r.status); let b = await r.blob();
    const h = new Uint8Array(await b.slice(0, 4).arrayBuffer());
    const bon = h[0] === 0xff && (h[1] & 0xfe) === 0xf4 && (h[2] >> 4) === 9 && ((h[2] >> 2) & 3) === 2 && (h[3] >> 6) === 3;   // MPEG-2, Layer II, 80 kb/s, 16 kHz, mono
    if(!bon){ const P = await import("./mp2.js?v=1"); b = await P.versOGM(b); }
    await saveBlob(new Blob([b], { type: "audio/mpeg" }), "OGM.MP3"); }
  catch(e){ alert("Préparation impossible (" + (e.message || e) + ")."); }
  btn.disabled = false; btn.textContent = t;
}

async function saveBlob(blob, name){
  const file = new File([blob], name, { type: blob.type || "application/octet-stream" });
  if(navigator.canShare && /iP(hone|ad|od)/.test(navigator.userAgent) && navigator.canShare({ files: [file] })){ try{ await navigator.share({ files: [file] }); return; }catch(e){ if(e.name === "AbortError") return; } }
  const u = URL.createObjectURL(blob), l = document.createElement("a"); l.href = u; l.download = name; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
async function saveOne(f, btn){
  const t = btn.textContent; btn.textContent = "Téléchargement…"; btn.disabled = true;
  try{ const p = await playable(f); await saveBlob(p.blob, p.name); }
  catch(e){ alert("Téléchargement impossible (" + (e.message || e) + ")."); }
  btn.textContent = t; btn.disabled = false;
}
/* bouton « Tout télécharger » de la barre de l'album */
export async function downloadSet(s){
  const d = await loadData(s), files = s.photos.filter(f => s.loShowHidden || !autoHidden(f, d.items[f.id] || {}));
  const st = document.querySelector(".lo .lost"); await downloadAll(s, files, d, t => { if(st) st.textContent = t; });
}

/* ---------- transcription automatique (Whisper dans le navigateur) ---------- */
let ASR = null;
async function asr(st){
  if(ASR) return ASR;
  st("Chargement du modèle de transcription (≈ 400 Mo la première fois, ensuite gardé en cache par le navigateur)…");
  const { pipeline, env } = await import(TF);
  env.allowLocalModels = false;
  let gpu = false, f16 = false; try{ const ad = navigator.gpu && await navigator.gpu.requestAdapter(); gpu = !!ad; f16 = !!ad && ad.features.has("shader-f16"); }catch(e){}
  const progress = p => { if(p.status === "progress" && p.total) st(`Chargement du modèle : ${Math.round(p.loaded / p.total * 100)} % (${p.file})`); };
  try{ ASR = await pipeline("automatic-speech-recognition", MODEL, gpu ? { device: "webgpu", dtype: { encoder_model: f16 ? "fp16" : "fp32", decoder_model_merged: "q4" }, progress_callback: progress } : { dtype: "q8", progress_callback: progress }); }
  catch(e){ console.warn("WebGPU indisponible, passage au mode standard", e); ASR = await pipeline("automatic-speech-recognition", MODEL, { dtype: "q8", progress_callback: progress }); }
  return ASR;
}
async function pcm16k(f){
  const p = await playable(f), dur = p.ch.length / p.sr;
  if(p.sr === 16000) return { pcm: p.ch, dur };
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(dur * 16000)), 16000), ab = off.createBuffer(1, p.ch.length, p.sr);
  ab.copyToChannel(p.ch, 0); const src = off.createBufferSource(); src.buffer = ab; src.connect(off.destination); src.start();
  return { pcm: (await off.startRendering()).getChannelData(0), dur };
}
/* transcription automatique, sans question : lancée par l'album quand Alexis l'ouvre sur son ordinateur (comme l'analyse des visages) */
export async function autoTranscribe(s, st){
  const d = await loadData(s), todo = s.photos.filter(f => { const it = d.items[f.id] || {}; return !it.t && !it.hide && !it.tried; });
  if(!todo.length) return 0;
  await transcribeAll(s, s.photos, d, st, null, true); return todo.length;
}
async function transcribeAll(s, files, d, st, btn, auto){
  const todo = files.filter(f => { const it = d.items[f.id] || {}; return !it.t && !it.hide && !(auto && it.tried); });
  if(!todo.length){ st("Tous les messages ont déjà une transcription."); return; }
  if(!auto && !confirm(`Transcrire automatiquement ${todo.length} message(s) ? Le modèle tourne sur cet appareil (Mac conseillé) ; garde la page ouverte.`)) return;
  if(btn) btn.disabled = true; let wake = null; try{ wake = await navigator.wakeLock.request("screen"); }catch(e){}
  try{
    const run = await asr(st); let k = 0, batch = {};
    for(const f of todo){
      k++; st(`Transcription ${k}/${todo.length} : ${nice(f.name)}…`);
      try{
        const { pcm, dur } = await pcm16k(f);
        let t = "";
        if(dur >= 1){ const r = await run(pcm, { language: "french", task: "transcribe", chunk_length_s: 30, stride_length_s: 5 }); t = String((r && r.text) || "").trim(); }
        const empty = !t || dur < 1.5 || /^[\s.…,!?-]*$/.test(t);
        batch[f.id] = { t: empty ? "" : "« " + t.replace(/^["«\s]+|["»\s]+$/g, "") + " »", dur, auto: true, tried: true, ...(empty && !isOGM(f) ? { hide: true } : {}) };
        const c = document.querySelector(`.lo .card[data-id="${f.id}"] .tx`); if(c && !empty){ c.textContent = batch[f.id].t; c.classList.remove("none"); }
      }catch(e){ console.warn("transcription", f.name, e); }
      if(Object.keys(batch).length >= 5 || k === todo.length){ if(Object.keys(batch).length) await put(s, d, batch, "Transcription automatique"); batch = {}; }
    }
    st(`Transcription terminée (${todo.length} message(s)). Relis et corrige si besoin avec ✎ Corriger.`);
  }catch(e){ console.error(e); st("Transcription impossible sur cet appareil (" + (e.message || e) + "). Essaie depuis Chrome sur le Mac."); }
  try{ wake && wake.release(); }catch(e){}
  if(btn) btn.disabled = false; setTimeout(() => A().rerender(), 1500);
}

/* ---------- tout télécharger : MP3 + un PDF avec toutes les transcriptions ---------- */
async function downloadAll(s, files, d, st){
  try{
    st("Préparation du PDF…");
    if(!window.jspdf) await new Promise((res, rej) => { const sc = document.createElement("script"); sc.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
    const { jsPDF } = window.jspdf, pdf = new jsPDF({ unit: "mm", format: "a4" }), W = 170, title = document.getElementById("title").textContent || "Livre d'or audio";
    const clean = t => String(t || "").replace(/[^\u0000-ÿ«»’…–—œŒ€]/g, "");
    let y = 22; pdf.setFont("helvetica", "bold"); pdf.setFontSize(18); pdf.text(clean(title) + " — Livre d'or audio", 20, y); y += 12;
    files.forEach(f => { const it = d.items[f.id] || {}; const head = (isOGM(f) ? clean(ogmHead(s, it)) : clean(it.who || nice(f.name))) + (it.dur ? "  (" + mmss(it.dur) + ")" : "");
      const body = pdf.splitTextToSize(clean(it.t || "(sans transcription)"), W);
      if(y + 8 + body.length * 5.2 > 280){ pdf.addPage(); y = 20; }
      pdf.setFont("helvetica", "bold"); pdf.setFontSize(12); pdf.text(head, 20, y); y += 6;
      pdf.setFont("helvetica", "normal"); pdf.setFontSize(11); pdf.text(body, 20, y); y += body.length * 5.2 + 6; });
    const pdfBlob = pdf.output("blob");
    st("Téléchargement des messages…");
    const { downloadZip } = await import("https://cdn.jsdelivr.net/npm/client-zip@2.4.5/index.js");
    const items = [{ name: "Livre d'or - transcriptions.pdf", input: pdfBlob }];
    const it0 = f => d.items[f.id] || {};   // le fichier du téléphone garde son nom OGM.MP3 dans Drive ; seule la copie du ZIP porte les prénoms
    let k = 0; for(const f of files){ k++; st(`Préparation des messages ${k}/${files.length}…`); try{ const p = await playable(f); items.push({ name: isOGM(f) && ogmWho(s, it0(f)) ? "000 - " + ogmWho(s, it0(f)).replace(/[\\/:*?"<>|]/g, " ") + " (message d'accueil)." + (p.name.split(".").pop() || "mp3").toLowerCase() : p.name, input: p.blob }); }catch(e){ console.warn(f.name, e); } }
    st("Création du fichier ZIP…");
    const blob = await downloadZip(items).blob();
    const zip = new Blob([blob], { type: "application/zip" }), zn = (title + " - Livre d'or audio.zip").replace(/[\\/:*?"<>|]/g, "-");
    const lost = document.querySelector(".lo .lost");
    if(/iP(hone|ad|od)/.test(navigator.userAgent) && lost){   /* iPhone : l'enregistrement doit partir d'un appui */
      st(""); const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.textContent = "⤓ Enregistrer le fichier ZIP (" + Math.round(zip.size / 1e6) + " Mo)";
      b.style.cssText = "font:inherit;border:1px solid #222;background:#222;color:#fff;border-radius:16px;padding:6px 14px"; b.onclick = () => saveBlob(zip, zn); lost.appendChild(b); lost.scrollIntoView({ block: "center" });
    } else { await saveBlob(zip, zn); st(""); }
  }catch(e){ console.error(e); st("Téléchargement impossible (" + (e.message || e) + ")."); }
}
