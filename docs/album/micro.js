/* Alexis Événementiel 81 — enregistreur vocal (livre d'or audio)
   Utilisé par la page des invités (message vocal) et par l'album (message d'accueil, photographe ou clients).
   iPhone : AAC (.m4a) ; Chrome/Android : Opus (.webm). Rien ne part avant que la personne appuie sur « Envoyer ». */
const CSS = `
.mic{border:1px solid var(--line,#ddd);border-radius:14px;padding:14px;text-align:center}
.mic .big{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:54px;min-width:220px;padding:10px 22px;border-radius:999px;border:1px solid var(--ink,#222);background:var(--ink,#222);color:var(--bg,#fff);font:inherit;font-size:17px;cursor:pointer}
.mic .big.rec{background:#b3261e;border-color:#b3261e;color:#fff}
.mic .big:disabled{opacity:.45}
.mic .row2{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:10px}
.mic .sm{font:inherit;font-size:14px;border:1px solid var(--line,#ccc);background:transparent;color:inherit;border-radius:999px;padding:8px 16px;cursor:pointer}
.mic .t{font-variant-numeric:tabular-nums;font-size:15px;margin:10px 0 0;color:var(--soft,#777)}
.mic audio{width:100%;margin-top:10px}
.mic .dot{width:10px;height:10px;border-radius:50%;background:#fff;animation:micb 1s infinite}
@keyframes micb{50%{opacity:.2}}
`;
const css = () => { if(!document.getElementById("miccss")){ const s = document.createElement("style"); s.id = "miccss"; s.textContent = CSS; document.head.appendChild(s); } };
const mmss = s => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
export const ok = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
const pick = () => ["audio/mp4", "audio/mp4;codecs=mp4a.40.2", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"].find(t => { try{ return MediaRecorder.isTypeSupported(t); }catch(e){ return false; } }) || "";
export const ext = mime => /mp4|aac|m4a/.test(mime) ? "m4a" : /ogg/.test(mime) ? "ogg" : /webm/.test(mime) ? "webm" : /wav/.test(mime) ? "wav" : "m4a";
export const toB64 = async blob => { const u = new Uint8Array(await blob.arrayBuffer()); let s = ""; for(let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };

/* host : élément où dessiner ; opts : { max (s), label, send(blob, mime, dur) → Promise<bool>, done(msg) } */
export function recorder(host, opts){
  css(); const max = opts.max || 180;
  host.innerHTML = `<div class="mic"><button type="button" class="big" data-a="go">🎙 ${opts.label || "Enregistrer"}</button><p class="t"></p><div class="pv"></div><div class="row2"></div></div>`;
  const $ = s => host.querySelector(s), t = $(".t"), go = $('[data-a="go"]'), pv = $(".pv"), row = $(".row2");
  if(!ok()){ go.disabled = true; t.textContent = "L'enregistrement n'est pas possible avec ce navigateur. Essayez avec Safari ou Chrome à jour."; return; }
  let mr = null, chunks = [], t0 = 0, tick = null, stream = null, blob = null, dur = 0, mime = "";
  const stop = () => { if(mr && mr.state !== "inactive") mr.stop(); };
  go.onclick = async () => {
    if(mr && mr.state === "recording"){ stop(); return; }
    pv.innerHTML = ""; row.innerHTML = ""; blob = null;
    try{ stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch(e){ t.textContent = "Micro refusé. Autorisez le micro pour ce site dans les réglages du navigateur, puis réessayez."; return; }
    mime = pick(); chunks = []; mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); mime = mr.mimeType || mime || "audio/mp4";
    mr.ondataavailable = e => { if(e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = () => { clearInterval(tick); stream.getTracks().forEach(x => x.stop()); dur = (Date.now() - t0) / 1000;
      go.className = "big"; go.innerHTML = "🎙 Recommencer"; blob = new Blob(chunks, { type: mime.split(";")[0] });
      if(dur < 1.5){ t.textContent = "Message trop court, réessayez."; return; }
      t.textContent = "Écoutez votre message (" + mmss(dur) + "), puis envoyez-le.";
      const au = document.createElement("audio"); au.controls = true; au.src = URL.createObjectURL(blob); pv.appendChild(au);
      const sd = document.createElement("button"); sd.type = "button"; sd.className = "big"; sd.textContent = "Envoyer"; row.appendChild(sd);
      sd.onclick = async () => { sd.disabled = true; go.disabled = true; t.textContent = "Envoi…";
        let r = false; try{ r = await opts.send(blob, mime.split(";")[0], Math.round(dur)); }catch(e){ console.warn(e); }
        if(r){ pv.innerHTML = ""; row.innerHTML = ""; go.disabled = false; t.textContent = ""; opts.done && opts.done(); }
        else { sd.disabled = false; go.disabled = false; t.textContent = "L'envoi n'a pas abouti. Vérifiez votre connexion et réessayez."; } }; };
    mr.start(1000); t0 = Date.now(); go.className = "big rec"; go.innerHTML = '<span class="dot"></span> Arrêter';
    tick = setInterval(() => { const s = (Date.now() - t0) / 1000; t.textContent = "Enregistrement… " + mmss(s) + " / " + mmss(max); if(s >= max) stop(); }, 250);
  };
}
