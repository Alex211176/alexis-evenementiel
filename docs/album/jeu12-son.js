/* 📅 Jeu des 12 mois : ce qui est gardé dans le navigateur (jeu, musiques, photos) et la lecture des musiques.
   Même principe que Bingo Disco : deux lecteurs, le morceau suivant prêt d'avance, un fondu de l'un à l'autre. */
(function(racine){ "use strict";
/* ---------- réserve (IndexedDB) : son = morceaux par chemin Dropbox, photo, jeu ---------- */
let base = null;
const ouvrir = () => base || (base = new Promise((ok, ko) => { const r = indexedDB.open("j12", 1); r.onupgradeneeded = () => ["son", "photo", "jeu"].forEach(s => r.result.createObjectStore(s)); r.onsuccess = () => ok(r.result); r.onerror = () => { base = null; ko(r.error); }; }));
const op = (s, mode, f) => ouvrir().then(b => new Promise((ok, ko) => { const t = b.transaction(s, mode), q = f(t.objectStore(s)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => ko(t.error || new Error("réserve pleine")); }));
const Reserve = { lire: (s, k) => op(s, "readonly", o => o.get(k)), ecrire: (s, k, v) => op(s, "readwrite", o => o.put(v, k)), oter: (s, k) => op(s, "readwrite", o => o.delete(k)), cles: s => op(s, "readonly", o => o.getAllKeys()) };

/* ---------- morceaux : Dropbox -> navigateur ---------- */
const TYPES = { mp3: "audio/mpeg", m4a: "audio/mp4", mp4: "audio/mp4", aac: "audio/aac", wav: "audio/wav", flac: "audio/flac", ogg: "audio/ogg" };
const PART = 6 * 1024 * 1024;
class Morceaux {
  constructor(appel){ this.appel = appel; this.la = new Set(); this.urls = new Map(); this.enCours = new Map(); this.direct = true; }
  async charger(){ try{ (await Reserve.cles("son")).forEach(k => this.la.add(k)); }catch(e){} }
  /* direct depuis Dropbox ; si le navigateur le refuse, par morceaux à travers le script de la galerie */
  async telecharger(p){ const type = TYPES[p.split(".").pop().toLowerCase()]; if(!type) throw new Error("format non lu par le navigateur");
    if(this.direct){ const r = await this.appel({ action: "dbxlink", p }); if(!r.ok) throw new Error(r.error || "Dropbox");
      let f = null; try{ f = await fetch(r.link); }catch(e){ if(!navigator.onLine) throw new Error("pas d'Internet"); this.direct = false; }
      if(f){ if(!f.ok) throw new Error("Dropbox " + f.status); return new Blob([await f.arrayBuffer()], { type }); } }
    const L = []; let de = 0, total = 1; while(de < total){ const r = await this.appel({ action: "dbxpart", p, de, n: PART }); if(!r.ok) throw new Error(/inconnue|action|pw/i.test(r.error || "") ? "Dropbox refuse le navigateur" : r.error); const b = atob(r.data), u = new Uint8Array(b.length); for(let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); if(!u.length) throw new Error("fichier vide"); L.push(u); de += u.length; total = r.total; }
    return new Blob(L, { type }); }
  garder(p){ if(this.la.has(p)) return Promise.resolve(true); let t = this.enCours.get(p);
    if(!t){ t = this.telecharger(p).then(async b => { await Reserve.ecrire("son", p, b); this.la.add(p); return true; }).finally(() => this.enCours.delete(p)); this.enCours.set(p, t); } return t; }
  async url(p){ let u = this.urls.get(p); if(u) return u; await this.garder(p); const b = await Reserve.lire("son", p); if(!b){ this.la.delete(p); throw new Error("morceau absent"); }
    u = URL.createObjectURL(b); this.urls.set(p, u); if(this.urls.size > 24){ const [k, v] = this.urls.entries().next().value; URL.revokeObjectURL(v); this.urls.delete(k); } return u; }
}

/* ---------- lecteur ---------- */
class Son {
  constructor(morceaux, dire){ this.M = morceaux; this.dire = dire || (() => {}); this.L = []; this.actif = -1; this.piste = null; this.volume = 80; this.parole = false; this.coupe = false; this.pause = false; this.jeton = 0; }
  /* à appeler dans un vrai toucher : les navigateurs interdisent le son sans geste */
  reveiller(){ if(!this.ctx){ const C = window.AudioContext || window.webkitAudioContext; this.ctx = new C(); this.general = this.ctx.createGain(); this.general.connect(this.ctx.destination); this.niveau(0);
      for(let i = 0; i < 3; i++){ const a = new Audio(), g = this.ctx.createGain(); a.preload = "auto"; this.ctx.createMediaElementSource(a).connect(g); g.connect(this.general); g.gain.value = 0; this.L.push({ a, g, p: "" });
        a.onended = () => { const l = this.L[i]; if(i < 2 && i === this.actif && this.piste && this.piste.boucle){ a.currentTime = this.piste.d || 0; a.play().catch(() => {}); } else if(i === 2) l.g.gain.value = 0; }; } }
    if(this.ctx.state !== "running") return this.ctx.resume().catch(() => {}); }
  get pret(){ return !!this.ctx && this.ctx.state === "running"; }
  rampe(g, v, s){ const t = this.ctx.currentTime, x = g.gain; x.cancelScheduledValues(t); x.setValueAtTime(x.value, t); x.linearRampToValueAtTime(v, t + Math.max(.02, s)); }
  niveau(s){ if(this.ctx) this.rampe(this.general, this.coupe ? 0 : Math.pow(this.volume / 100, 1.5) * (this.parole ? .25 : 1), s == null ? .15 : s); }
  regler(o){ Object.assign(this, o); this.niveau("parole" in o ? .5 : .1); }
  volPiste(v){ if(this.piste && this.actif >= 0){ this.piste.vol = v; this.rampe(this.L[this.actif].g, v / 100, .1); } }
  async place(l, x){ const u = await this.M.url(x.p); if(l.u !== u){ l.a.src = u; l.u = u; l.a.load(); } return u; }
  /* x = { p, d, vol, boucle } ou null (silence en fondu) ; net = coupure nette (élimination) */
  async jouer(x, net){ const j = ++this.jeton, f = net ? .05 : 1.8; if(!this.ctx) return; this.pause = false;
    const avant = this.actif >= 0 ? this.L[this.actif] : null, finir = () => { if(avant){ this.rampe(avant.g, 0, f); clearTimeout(avant.t); avant.t = setTimeout(() => avant.a.pause(), f * 1000 + 80); } };
    if(!x){ this.piste = null; this.actif = -1; finir(); return; }
    const n = this.actif === 0 ? 1 : 0, l = this.L[n];
    if(net) finir();
    try{ clearTimeout(l.t); await this.place(l, x); if(j !== this.jeton) return; clearTimeout(l.t); l.a.currentTime = x.d || 0; await l.a.play(); if(j !== this.jeton){ if(this.actif !== n) l.a.pause(); return; } }
    catch(e){ if(j === this.jeton){ this.piste = null; this.actif = -1; finir(); this.dire("Musique non jouée : " + (x.titre || x.p) + " (" + e.message + ")"); } return; }
    if(!net) finir(); this.piste = Object.assign({}, x); this.actif = n; l.g.gain.cancelScheduledValues(0); l.g.gain.value = 0; this.rampe(l.g, (x.vol == null ? 80 : x.vol) / 100, net ? .05 : 1.2); this.dire(""); }
  /* morceau suivant chargé d'avance : il part au quart de tour */
  async preparer(x){ if(!this.ctx || !x || !this.M.la.has(x.p)) return; const j = this.jeton; try{ const l = this.L[this.actif === 0 ? 1 : 0]; await this.M.url(x.p); if(j === this.jeton && l.a.paused) await this.place(l, x); }catch(e){} }
  suspendre(oui){ this.pause = oui; if(this.actif < 0) return; const l = this.L[this.actif]; if(oui){ this.rampe(l.g, 0, .25); clearTimeout(l.t); l.t = setTimeout(() => l.a.pause(), 300); } else { clearTimeout(l.t); l.a.play().catch(() => {}); this.rampe(l.g, (this.piste.vol == null ? 80 : this.piste.vol) / 100, .3); } }
  /* ✅ / ❌ par-dessus la musique : le son choisi dans l'espace, sinon un petit son fabriqué ici */
  async reponse(ok, x){ if(!this.ctx) return; if(x) try{ const l = this.L[2]; await this.place(l, x); l.a.currentTime = x.d || 0; l.g.gain.cancelScheduledValues(0); l.g.gain.value = .9; await l.a.play(); return; }catch(e){}
    const t = this.ctx.currentTime, note = (f, a, d, type, v) => { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t + a); g.gain.linearRampToValueAtTime(v, t + a + .015); g.gain.exponentialRampToValueAtTime(.001, t + a + d); o.connect(g); g.connect(this.general); o.start(t + a); o.stop(t + a + d + .05); };
    if(ok) [[659, 0], [784, .12], [1047, .24], [1319, .36]].forEach(([f, a]) => note(f, a, .6, "triangle", .5)); else { note(196, 0, .35, "sawtooth", .35); note(147, .32, .8, "sawtooth", .35); } }
}
Object.assign(racine.J12, { Reserve, Morceaux, Son });
})(self);
