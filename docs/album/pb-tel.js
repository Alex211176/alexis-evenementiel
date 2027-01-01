/* 📱 Déclencheur, côté photobooth (seulement sur les appareils d'Alexis : lien avec ap=). Un téléphone qui a scanné le QR permanent (/tel/) touche ici les boutons à distance.
   Le script (action pbtel) les présente l'un à l'autre et sert de secours ; dès que possible, liaison directe d'appareil à appareil (WebRTC) : réaction immédiate, même si Internet coupe ensuite.
   📲 En mode cube, quand personne n'est là : le QR en grand, et « 📸 » pour prendre la photo sans téléphone. Il laisse la place à la caméra dès qu'un téléphone est relié ou que l'on touche l'écran.
   Masquable appareil par appareil (espace › Mes appareils Photobooth), si le QR est imprimé à côté.
   lance({ api, ap, moi() → numéro de l'appareil, etat() → ce qui est à l'écran, faire(action, secondes) → rien, ou { g, k, h } pour « mt » (montage sur le téléphone), temps(suivant) → secondes du bouton manuel }) ; s'arrête tout seul quand le photobooth est fermé. */
export const ICE = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
export const dormir = ms => new Promise(ok => setTimeout(ok, ms));
export const glace = pc => pc.iceGatheringState === "complete" ? Promise.resolve() : Promise.race([dormir(1500), new Promise(ok => pc.addEventListener("icegatheringstatechange", () => pc.iceGatheringState === "complete" && ok()))]);
let tour = 0;
export async function lance(o){
  const moi = ++tour, la = () => moi === tour && !!document.getElementById("pbm"), b = await o.moi(), canaux = new Set(), faits = new Map();   // faits : ordres déjà exécutés, et ce qu'ils ont rendu
  let cle = "", su = 0, calme = 0, demande = 0;   // cle : clé du QR ; su : dernière réponse du script ; calme : pas de QR avant cette heure
  /* mode photobooth (cadres) : pas de QR en attente, un petit bouton « 📱 » le montre à la demande, tant qu'aucun téléphone n'est relié */
  const bouton = e => { const on = !e.cub && cle && window.qrcode && !canaux.size && Date.now() - su < 60000, ou = !on ? null : e.e === "pret" ? document.getElementById("pbS") : e.e === "choix" ? document.querySelector(innerWidth > innerHeight ? "#pbB .chq" : "#pbm .hd") : null; let x = document.getElementById("telB"); if(!ou){ if(x) x.remove(); return; } if(x && x.parentNode === ou) return; if(x) x.remove();
    x = document.createElement("button"); x.type = "button"; x.id = "telB"; x.className = "b"; x.setAttribute("aria-label", "Prendre la photo avec un téléphone"); x.textContent = "📱" + (ou.id === "pbS" ? "" : " Télécommande"); x.style.cssText = ou.id === "pbS" ? "position:absolute;left:10px;bottom:10px;z-index:2;width:56px;height:56px;padding:0;font-size:26px;background:rgba(0,0,0,.72)" : "margin:0 auto 0 0;padding:8px 14px"; x.onclick = y => { y.stopPropagation(); demande = Date.now() + 60000; attente(); }; if(ou.className === "hd") ou.insertBefore(x, ou.lastElementChild); else ou.prepend(x); };
  const occupe = s => { demande = 0; calme = Math.max(calme, Date.now() + s * 1000); const q = document.getElementById("telQ"); if(q) q.remove(); };
  const attente = () => { const e = o.etat(), pret = e.e === "pret" && e.cub && !e.n, voulu = !e.cub && /^(pret|choix)$/.test(e.e) && Date.now() < demande; bouton(e);
    const q = document.getElementById("telQ"), on = (voulu || pret && Date.now() > calme) && cle && window.qrcode && !canaux.size && Date.now() - su < 60000; if(!on){ if(q) q.remove(); return; } if(q && q.dataset.c === cle) return; if(q) q.remove();
    if(!document.getElementById("telcss")) document.head.insertAdjacentHTML("beforeend", `<style id="telcss">#telQ{position:absolute;inset:0;z-index:3;background:#0d0e0e;color:#f1efea;display:flex;align-items:center;justify-content:center;gap:clamp(16px,4vmin,48px);padding:max(16px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));text-align:center}
      #telQ .q{flex:none;background:#fff;border-radius:20px;overflow:hidden;width:min(50vw,82vh,620px)} #telQ svg{display:block;width:100%;height:auto} #telQ .d{display:flex;flex-direction:column;align-items:center;gap:clamp(8px,2.4vmin,20px);max-width:420px}
      #telQ h2{font:400 clamp(28px,5.4vmin,48px)/1.08 Cormorant,Georgia,serif;margin:0;text-wrap:balance} #telQ p{margin:0;font-size:clamp(17px,2.6vmin,22px);text-wrap:balance} #telQ .bs{display:flex;gap:10px;justify-content:center} #telQ .tp{background:none!important;color:inherit!important;border:1px solid #6a6e6b!important;padding:8px 18px!important} #telQ button{white-space:nowrap;font:inherit;font-size:clamp(18px,2.8vmin,24px);font-weight:500;min-height:64px;padding:8px 26px;border-radius:99px;border:0;background:#e8c46a;color:#111312}
      @media (orientation:portrait){#telQ{flex-direction:column} #telQ .q{width:min(82vw,54vh)}}</style>`);
    const k = qrcode(0, "M"), d = document.createElement("div"); k.addData("https://alexisevenementiel.fr/tel/?c=" + cle + "&b=" + b, "Byte"); k.make(); d.id = "telQ"; d.dataset.c = cle;
    d.innerHTML = `<div class="q">${k.createSvgTag({ cellSize: 4, margin: 14, scalable: true })}</div><div class="d"><h2>Prenez la photo avec votre téléphone</h2><p>${voulu ? "Scannez, reculez, touchez 📸. Pratique pour les grands groupes !" : "Scannez, placez-vous dans le cube, touchez 📸"}</p>${voulu ? `<div class="bs"><button type="button" class="man">Fermer</button></div>` : `<p>ou</p><div class="bs"><button type="button" class="man">📸 Sans téléphone</button><button type="button" class="tp" aria-label="Temps avant la photo"></button></div>`}</div>`;
    if(voulu){ d.onclick = () => occupe(1); document.getElementById("pbm").append(d); return; }
    const tp = d.querySelector(".tp"), dit = () => { tp.textContent = "⏱ " + o.temps() + " s"; }; dit();   // le même réglage que le « ⏱ » du mode cube, gardé sur l'appareil
    d.onclick = x => { if(x.target.closest(".tp")){ o.temps(1); return dit(); } const b = x.target.closest(".man"); occupe(20); if(b) o.faire("go"); }; document.getElementById("pbm").append(d); };
  const touche = e => { if(la() && !(e.target.closest && e.target.closest("#telQ,#telB"))) occupe(20); }; document.addEventListener("pointerdown", touche, true);
  /* un ordre n'est exécuté qu'une fois, même s'il arrive par les deux chemins */
  const ordre = m => { occupe(60); if(!m.a) return; if(faits.has(m.id)) return faits.get(m.id); faits.set(m.id); if(m.de) faits.set(m.de);   /* annulé avant d'être arrivé */ if(faits.size > 200) faits.delete(faits.keys().next().value); const r = o.faire(m.a, m.d, m.t); if(r) faits.set(m.id, r); return r; };
  const repond = async m => { occupe(60); try{
      if(!m.sdp){ const mt = ordre(m); await dormir(60); const ph = o.photos && o.photos(m.t); return { id: m.id, e: o.etat(), ...(mt ? { mt } : {}), ...(ph ? { ph } : {}) }; }   // ph : ses photos, série finie
      const pc = new RTCPeerConnection(ICE); let dc = null; const ferme = () => { canaux.delete(dc); pc.close(); };
      pc.ondatachannel = e => { dc = e.channel; dc.onmessage = x => { let y; try{ y = JSON.parse(x.data); }catch(r){ return; } if(!la()) return; if(y.t) dc._tel = y.t; const mt = ordre(y); if(mt) try{ dc.send(JSON.stringify({ mt })); }catch(r){} };   /* mt : les photos confiées, seulement au téléphone qui les demande */ dc.onopen = () => { dc._vu = ""; canaux.add(dc); }; dc.onclose = ferme; if(dc.readyState === "open") dc.onopen(); };
      pc.onconnectionstatechange = () => { if(pc.connectionState === "failed") ferme(); }; setTimeout(() => { if(!canaux.has(dc)) ferme(); }, 30000);
      await pc.setRemoteDescription({ type: "offer", sdp: m.sdp }); await pc.setLocalDescription(await pc.createAnswer()); await glace(pc); return { id: m.id, sdp: pc.localDescription.sdp, e: o.etat() };
    }catch(e){ console.warn("déclencheur", e); return { id: m.id, e: o.etat() }; } };
  /* l'écran du photobooth suivi en direct sur les téléphones reliés */
  const iv = setInterval(() => { if(!la()){ clearInterval(iv); document.removeEventListener("pointerdown", touche, true); [...canaux].forEach(c => c.close()); return; } attente(); if(!canaux.size) return; const t = JSON.stringify(o.etat()); canaux.forEach(c => { const ph = c._tel && o.photos && JSON.stringify(o.photos(c._tel)); if(ph && ph !== "null" && ph !== c._ph && c.readyState === "open") try{ c.send(`{"ph":${ph}}`); c._ph = ph; }catch(e){} if(c._vu !== t && c.readyState === "open") try{ c.send(t); c._vu = t; }catch(e){} }); }, 200);
  let rep = [], pause = 2000;
  while(la()){
    if(document.hidden || !navigator.onLine){ await dormir(1500); continue; }
    const ac = new AbortController(), h = setTimeout(() => ac.abort(), 40000), envoi = rep; rep = [];
    try{ const j = await (await fetch(o.api, { method: "POST", signal: ac.signal, body: JSON.stringify({ action: "pbtel", op: "booth", b, ap: o.ap, cub: o.etat().cub, un: su ? 0 : 1, rep: envoi }) })).json();
      if(!j.ok) throw new Error(j.error); pause = 2000; cle = j.tel || ""; su = Date.now(); if(la()) rep = await Promise.all((j.m || []).map(repond)); }
    catch(e){ await dormir(pause); pause = Math.min(60000, pause * 2); }   // ancien script ou réseau absent : essais de plus en plus espacés
    finally{ clearTimeout(h); }
  }
}
