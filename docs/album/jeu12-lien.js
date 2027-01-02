/* 📅 Jeu des 12 mois : liaison directe entre le téléphone et l'ordinateur du jeu (WebRTC, chiffrée).
   Le script de la galerie ne sert qu'à les présenter l'un à l'autre (action j12sig, code d'Alexis) ; ensuite tout passe
   d'un appareil à l'autre, et la liaison tient même si Internet coupe. */
(function(racine){ "use strict";
const ICE = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] }, BLOC = 12000;
const attendreIce = pc => new Promise(ok => { if(pc.iceGatheringState === "complete") return ok(); const t = setTimeout(ok, 2500); pc.addEventListener("icegatheringstatechange", () => { if(pc.iceGatheringState === "complete"){ clearTimeout(t); ok(); } }); });
const dormir = ms => new Promise(ok => setTimeout(ok, ms));
/* un canal : objets JSON, et photos découpées en petits blocs */
class Canal {
  constructor(dc, recu, etat){ this.dc = dc; this.recus = new Map(); dc.onmessage = e => { let x; try{ x = JSON.parse(e.data); }catch(err){ return; }
      if(x.bloc){ const b = this.recus.get(x.bloc) || []; b[x.i] = x.d; if(x.avec) b.avec = x.avec; this.recus.set(x.bloc, b); if(b.filter(y => y != null).length === x.n){ this.recus.delete(x.bloc); const s = atob(b.join("")), u = new Uint8Array(s.length); for(let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); recu(Object.assign({}, b.avec, { blob: new Blob([u], { type: "image/jpeg" }) }), this); } return; }
      recu(x, this); };
    dc.onopen = () => etat(true, this); dc.onclose = () => etat(false, this); if(dc.readyState === "open") etat(true, this); }
  get ouvert(){ return this.dc.readyState === "open"; }
  dire(x){ if(!this.ouvert) return false; try{ this.dc.send(JSON.stringify(x)); return true; }catch(e){ return false; } }
  async photo(blob, avec){ const u = new Uint8Array(await blob.arrayBuffer()); let s = ""; for(let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); const b = btoa(s), n = Math.ceil(b.length / BLOC), id = Math.random().toString(36).slice(2);
    for(let i = 0; i < n; i++){ while(this.ouvert && this.dc.bufferedAmount > 6e4) await dormir(20); if(!this.dire({ bloc: id, i, n, d: b.slice(i * BLOC, (i + 1) * BLOC), avec: i ? undefined : avec })) throw new Error("liaison coupée"); } }
}
/* ordinateur : guette les téléphones (toutes les 3 s tant qu'aucun n'est relié, puis plus rarement) */
class Hote {
  constructor(appel, recu, etat){ Object.assign(this, { appel, recu, etat, C: new Set(), vus: new Set(), actif: false, err: "" }); }
  get nb(){ return [...this.C].filter(c => c.ouvert).length; }
  dire(x){ this.C.forEach(c => c.dire(x)); }
  arreter(){ this.actif = false; }
  async guetter(){ if(this.actif) return; this.actif = true; while(this.actif){
      if(navigator.onLine) try{ const r = await this.appel({ action: "j12sig", op: "lire" }); this.err = r.ok ? "" : "script"; if(r.ok && r.inv != null) this.C.forEach(c => { if(c.inv && c.inv !== r.inv) c.dc.close(); });   // lien invité changé ou coupé
        if(r.ok) for(const o of r.l || []) if(!this.vus.has(o.id)){ this.vus.add(o.id); this.repondre(o).catch(() => {}); } if(!r.ok) this.etat(); if(!r.ok && ++this.rates > 4){ this.actif = false; return; } }catch(e){}
      await dormir(this.nb ? 6000 : 3000); } }
  async repondre(o){ const pc = new RTCPeerConnection(ICE); let c = null;
    pc.ondatachannel = e => { c = new Canal(e.channel, this.recu, (oui, k) => { k.inv = o.t || ""; if(oui) this.C.add(k); else this.C.delete(k); this.etat(oui && k); }); };
    pc.onconnectionstatechange = () => { if(["failed", "closed"].includes(pc.connectionState)){ if(c) this.C.delete(c); pc.close(); this.etat(); } };
    await pc.setRemoteDescription({ type: "offer", sdp: o.sdp }); await pc.setLocalDescription(await pc.createAnswer()); await attendreIce(pc); await this.appel({ action: "j12sig", op: "repond", id: o.id, sdp: pc.localDescription.sdp }); }
}
Hote.prototype.rates = 0;
/* téléphone : se présente, puis se relie de nouveau tout seul si la liaison tombe */
class Tel {
  constructor(appel, recu, etat){ Object.assign(this, { appel, recu, etat, c: null, essai: false }); }
  get ouvert(){ return !!this.c && this.c.ouvert; }
  async relier(){ if(this.essai || this.ouvert) return; this.essai = true; let pause = 1500;
    while(!this.ouvert){ try{ await this.tenter(); }catch(e){ this.etat("attente", e.message); if(e.message === "lien") return; } if(this.ouvert) break; await dormir(pause); pause = Math.min(12000, pause * 1.6); } this.essai = false; }
  async tenter(){ if(this.pc) this.pc.close(); const pc = this.pc = new RTCPeerConnection(ICE), id = Math.random().toString(36).slice(2, 12), dc = pc.createDataChannel("j12"); this.etat("attente", "");
    const perdu = () => { if(this.pc !== pc) return; this.c = null; this.etat("perdu", ""); this.relier(); };
    const ouvert = new Promise(ok => { new Canal(dc, this.recu, (oui, k) => { if(oui){ this.c = k; this.etat("ok", ""); ok(true); } else if(this.c === k) perdu(); }); });
    pc.onconnectionstatechange = () => { if(pc.connectionState === "failed"){ pc.close(); if(this.c) perdu(); } };
    await pc.setLocalDescription(await pc.createOffer()); await attendreIce(pc); let r = await this.appel({ action: "j12sig", op: "offre", id, sdp: pc.localDescription.sdp }); if(!r.ok) throw new Error(r.error || "script");
    for(let i = 0; i < 14; i++){ await dormir(1500); r = await this.appel({ action: "j12sig", op: "reponse", id }); if(r.ok && r.sdp){ await pc.setRemoteDescription({ type: "answer", sdp: r.sdp }); if(await Promise.race([ouvert, dormir(12000)])) return; throw new Error("reseau"); } }
    throw new Error("ordinateur"); }
}
Object.assign(racine.J12, { Hote, Tel });
})(self);
