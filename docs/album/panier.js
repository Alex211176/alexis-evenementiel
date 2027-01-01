/* 🛒 Panier d'impression : les clients connectés choisissent leurs tirages, Alexis reçoit la commande et l'imprime sur la DNP.
   Chargé après la galerie, à laquelle il parle par window.ALB. Côté service : actions tir* (apps-script/best-of/Code.gs).
   Une seule liste par album, commune à tous les téléphones des clients. Le 4x6 est le seul format ouvert ; le 6x8 s'ajoutera
   dans FORMATS et dans TIR_FORMATS côté service, avec le choix du cadrage. */
(() => {
const A = window.ALB; if(!A) return;
const BO = A.BO, F = "4x6", EX = 10, R46 = 1.5;
const T = { d: null, role: null, m: null, tour: 0, envoi: false };
const esc = A.escD, s_ = n => n > 1 ? "s" : "";
const cle = (id, bw) => id + (bw ? "|bw" : "");
const client = () => BO.role === "couple", admin = () => BO.role === "admin";
/* chariot dessiné : l'emoji 🛒 est gris foncé sur iPhone, illisible sur une photo ou un bouton sombre */
const ICO = '<svg viewBox="0 0 24 24" width="1.35em" height="1.35em" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;vertical-align:-.3em"><path d="M2 3h3l2.6 12.2h11L21 7H6"/><circle cx="9" cy="20" r="1.4" fill="currentColor"/><circle cx="17" cy="20" r="1.4" fill="currentColor"/></svg>';
/* 🎁 codes promo : tirages offerts par Alexis, propres à l'album (en vue Clients, Alexis ne compte que les codes déjà saisis) */
const actifs = () => (T.d.promos || []).filter(p => p.act), offerts = () => actifs().reduce((a, p) => a + p.n, 0), restants = () => actifs().reduce((a, p) => a + Math.max(0, p.n - p.u), 0);
const deOf = c => (c.of || []).reduce((a, o) => a + o.n, 0);
const cadeau = c => { const o = deOf(c); return o ? ` · 🎁 ${o >= c.nb ? (c.nb > 1 ? "tous offerts" : "offert") : `${o} offert${s_(o)}, ${c.nb - o} au-delà`}` : ""; };
/* 💶 prix en centimes ; même calcul que tirTotal_ côté service. Tant qu'Alexis ne les a pas ouverts, personne n'en voit en vue Clients */
const prixOn = () => !!(T.d.prix && T.d.prix.on), total = (P, n) => n < 1 ? 0 : Math.min(...[[1, P.pu], ...P.pal].map(x => Math.max(n, x[0]) * x[1]));
const eur = c => (c / 100).toLocaleString("fr-FR", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 }) + " €";
const du = c => (c.liv ? ` · 📮 envoi postal${c.port ? ` (port ${eur(c.port)})` : " (port offert)"}` : "") + (c.prix === undefined ? "" : c.prix ? ` · ${eur(c.prix)} à régler` : " · rien à régler");
/* 📮 envoi postal : même calcul que tirPort_ côté service ; null = trop lourd */
const poids = (o, n) => Math.ceil(o.g * n + o.emb), port = (o, n) => { const x = o.gr.find(y => poids(o, n) <= y[0]); return x ? x[1] : null; };
const etat = c => c.liv && c.st === "remise" ? "Expédiée" : ETAT[c.st];
const nbL = l => l.reduce((a, x) => a + x.n, 0);
const ETAT = { envoyee: "Envoyée", impression: "En cours d'impression", imprimee: "Imprimée", remise: "Remise", annulee: "Annulée" };

/* la photo d'une ligne telle qu'elle est aujourd'hui (une retouche change son identifiant, pas son nom) */
function photo(l){ const p = A.PH.get(l.id); if(p) return p; for(const q of A.PH.values()) if(q.name === l.nom && l.d && A.dossier(q.id) === l.d) return q; return null; }
/* photos imprimables : JPEG ou PNG, ni négatif, ni bande photobooth (deux bandes par feuille, autre découpe) */
function imprimable(p){
  if(!p || A.isRawName(p.name) || !/^image\/(jpeg|png)$/i.test(p.mimeType || "") || String(p.id).startsWith("tmp-")) return false;
  const [w, h] = A.dims(p); return !(w && h) || Math.max(w, h) / Math.min(w, h) <= 2.5;
}
/* effet du 4x6 sur la photo : le pilote remplit la feuille (3:2) ; un carré sort entier avec du blanc (impression.py) */
function coupe(p, bord){
  const [w, h] = p ? A.dims(p) : [3, 2], r = Math.max(w, h) / Math.min(w, h); if(!isFinite(r)) return "";
  if(bord) return r > 1.46 && r < 1.65 ? "bord blanc de 5 mm" : "photo entière, bord blanc";
  if(r < 1.053) return "photo entière, bords blancs";
  const c = Math.round((1 - Math.min(r, R46) / Math.max(r, R46)) * 100);
  return c <= 2 ? "photo entière" : `bords coupés (${c} % ${r > R46 ? "de la longueur" : "de la largeur"})`;
}

/* ---------- état ---------- */
function prend(j){ T.d = { conf: j.conf, panier: j.panier, cmd: j.cmd || [], max: j.max || 500, notif: j.notif, cle: j.cle, mac: j.mac, promos: j.promos, code: j.code, prix: j.prix }; }
async function charge(){
  const role = BO.role, tour = ++T.tour, j = await A.boCall({ action: "tirget", pw: BO.pw });
  if(tour !== T.tour || role !== BO.role) return false; if(!j.ok) throw new Error(j.error); if(!ATT.size && !T.vol) prend(j); return true;
}
function sync(){   // appelé par la galerie à chaque changement de connexion ou de vue
  if(T.role === BO.role) return; T.role = BO.role; T.tour++; T.d = null; ATT.clear(); ferme(); barre();
  if(!BO.role) return;
  charge().then(ok => { if(!ok) return; barre(); if(client() && T.d.conf.on) A.voirDansGrille(); lb(); if(location.hash === "#tirages" && !T.vu){ T.vu = true; ouvre(); } }).catch(e => console.warn("panier", e));   // service pas encore à jour : le panier reste caché
}
const ouvert = () => client() && !!T.d && T.d.conf.on;
const ligne = (id, bw) => T.d.panier.l.find(x => x.id === id && !!x.bw === !!bw);
const nb = (p, bw) => { const l = ouvert() && ligne(p.id, bw); return l ? l.n : 0; };
const lb = () => { try{ if(TIR.lbUpd) TIR.lbUpd(); }catch(e){} };

/* envoi en tâche de fond : l'écran change tout de suite, les gestes rapprochés partent ensemble */
const ATT = new Map(); let minut = 0;
function pose(L){   // L = [{ p, bw, n }] ou lignes existantes { l, n }
  L.forEach(x => { const l0 = x.l || ligne(x.p.id, x.bw), id = x.l ? x.l.id : x.p.id, bw = x.l ? !!x.l.bw : !!x.bw;
    if(l0) x.n ? l0.n = x.n : T.d.panier.l.splice(T.d.panier.l.indexOf(l0), 1);
    else if(x.n) T.d.panier.l.push(Object.assign({ id, n: x.n, f: F, nom: x.p.name, d: A.dossier(id) }, bw ? { bw: true } : {}));
    const l = ligne(id, bw); ATT.set(cle(id, bw), Object.assign({ id, bw, f: F, n: x.n }, l ? { nom: l.nom, d: l.d } : {})); });
  maj(); clearTimeout(minut); minut = setTimeout(() => vide().catch(() => {}), 700);
}
async function vide(muet){
  clearTimeout(minut); if(T.vol) await T.vol.catch(() => {}); if(!ATT.size && T.mot === undefined && T.bord === undefined) return;
  const l = [...ATT.values()], mot = T.mot, bord = T.bord; ATT.clear(); T.mot = T.bord = undefined;
  T.vol = A.boSend(Object.assign({ action: "tirput", l }, mot === undefined ? {} : { mot }, bord === undefined ? {} : { bord }));
  try{ const j = await T.vol; T.vol = null; if(!ATT.size && T.mot === undefined && T.bord === undefined && T.d){ prend(j); maj(); } }
  catch(e){ T.vol = null; const f = l.length || mot !== undefined || bord !== undefined; try{ await charge(); }catch(x){} maj(); if(f && !muet) alert("Le panier n'a pas pu être enregistré (" + A.boErr(e) + "). Vérifiez-le avant de l'envoyer."); throw e; }
}
addEventListener("pagehide", () => { if((ATT.size || T.mot !== undefined || T.bord !== undefined) && BO.pw) vide().catch(() => {}); });

/* ---------- boutons ---------- */
const css = document.createElement("style"); css.textContent = `
.tirb{position:absolute;right:6px;bottom:6px;z-index:2;display:inline-flex;align-items:center;justify-content:center;gap:4px;min-width:44px;height:44px;padding:0 11px;border:0;border-radius:22px;background:rgba(255,255,255,.95);color:#1b1f1d;font:600 16px/1 Jost,system-ui;box-shadow:0 1px 6px rgba(0,0,0,.45);cursor:pointer}
.tirb b{font-weight:600}.tirb.on{background:#f2c14e;color:#1b1b1b}

#tirf{position:fixed;right:12px;bottom:calc(72px + env(safe-area-inset-bottom));z-index:45;border:0;border-radius:99px;min-height:48px;padding:0 18px;background:#1b1d1c;color:#fff;font:600 16px/1 Jost,system-ui;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.3)}
#tirm{z-index:100001}#tirm form{width:min(560px,100%)}
#tirm .tl{display:flex;gap:12px;align-items:center;padding:10px 0;border-bottom:1px solid var(--line)}
#tirm .tl img{width:64px;height:64px;object-fit:contain;background:rgba(128,128,128,.12);border-radius:6px;flex:none}
#tirm .tl img.nb{filter:grayscale(1)}
#tirm .tl>div{flex:1;min-width:0;font-size:15px}#tirm small{display:block;color:var(--soft);font-size:13px;line-height:1.35}
#tirm .tl .im{width:66px;height:66px;flex:none;display:grid;place-items:center}
#tirm .tl img.bd{box-sizing:border-box;height:auto;max-height:64px;width:auto;max-width:64px;padding:4px;background:#fff;border-radius:1px;box-shadow:0 0 0 1px rgba(0,0,0,.18),0 1px 4px rgba(0,0,0,.2)}
#tirm .ck{display:flex;gap:10px;align-items:center;min-height:44px;cursor:pointer}#tirm .ck input{width:20px;height:20px;flex:none}
#tirm .pm{display:flex;align-items:center;gap:4px}#tirm .pm b{min-width:24px;text-align:center}
#tirm .pm button{width:44px;height:44px;border:1px solid var(--line);border-radius:50%;background:none;color:inherit;font:500 20px/1 system-ui;cursor:pointer}
#tirm textarea{font:inherit;font-size:16px;width:100%;box-sizing:border-box;padding:10px 14px;border:1px solid var(--line);border-radius:10px;background:none;color:inherit;resize:vertical}
#tirm .go{background:var(--ink);color:var(--bg);justify-content:center;min-height:50px;font-size:16px}#tirm .btn:disabled{opacity:.4;cursor:default}
#tirm .cm{border:1px solid var(--line);border-radius:12px;padding:12px 14px;display:grid;gap:8px}#tirm .li{max-height:46vh;overflow:auto}
#tirm .of{border:1px solid #d9b45a;background:rgba(242,193,78,.14);border-radius:12px;padding:12px 14px;display:grid;gap:8px}
#tirm .of i{display:block;height:6px;border-radius:9px;background:rgba(128,128,128,.25);overflow:hidden}#tirm .of i::before{content:"";display:block;height:100%;width:var(--p);background:#e0a92e}
#tirm .px>div{display:flex;justify-content:space-between;gap:12px}
#tirm .ad{font:inherit;font-size:16px;width:100%;min-height:44px;box-sizing:border-box;padding:0 14px;border:1px solid var(--line);border-radius:10px;background:none;color:var(--ink)}
#tirm .ch{display:flex;gap:8px}#tirm .ch label{flex:1;min-width:0;font-size:13px;color:var(--soft)}
#tirm .ch input{font:inherit;font-size:16px;width:100%;min-height:44px;box-sizing:border-box;padding:0 14px;border:1px solid var(--line);border-radius:10px;background:none;color:var(--ink)}#tirm .cd{text-transform:uppercase}#tirm .cd::placeholder{text-transform:none}
#tirm .er{color:#c0392b;margin:0;font-size:14px}`;
document.head.appendChild(css);
function bouton(p, bw){
  if(!ouvert() || !imprimable(p)) return null;
  const b = document.createElement("button"); b.type = "button"; b.className = "tirb";
  b._maj = () => { const n = nb(p, bw); b.classList.toggle("on", !!n); b.innerHTML = ICO + `<b>${n || "+"}</b>`; b.title = n ? `${n} tirage${s_(n)} au panier : toucher pour changer` : "Ajouter au panier d'impression"; b.setAttribute("aria-label", b.title); };
  b.onclick = e => { e.stopPropagation(); touche(p, bw); }; b._maj(); return b;
}
function touche(p, bw){ if(nb(p, bw)) return choix(p, bw); if(nbL(T.d.panier.l) >= T.d.max) return alert(`Une commande contient ${T.d.max} tirages au plus.`); pose([{ p, bw, n: 1 }]); }
function barre(){
  let b = document.getElementById("tirf"), t = "";
  if(ouvert()){ const n = nbL(T.d.panier.l); t = ICO + (n ? ` ${n} tirage${s_(n)}` : restants() ? ` ${restants()} tirage${s_(restants())} offert${s_(restants())}` : " Mes tirages"); }
  else if(admin() && T.d){ const n = T.d.cmd.filter(c => c.st === "envoyee").length, i = T.d.cmd.some(c => c.st === "impression"); t = n ? `${ICO} ${n} commande${s_(n)}` : i ? "🖨 Commande en cours" : ""; }
  if(!t){ if(b) b.remove(); } else { if(!b){ b = document.createElement("button"); b.id = "tirf"; b.type = "button"; b.onclick = ouvre; document.body.appendChild(b); } b.innerHTML = t; }
  reglages();
}
function maj(){ barre(); document.querySelectorAll(".tirb").forEach(b => b._maj()); lb(); if(T.m) dessine(); }

/* ---------- fenêtres ---------- */
function fenetre(){ ferme(); const m = document.createElement("div"); m.className = "bom"; m.id = "tirm"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.innerHTML = "<form></form>"; m.firstChild.onsubmit = e => e.preventDefault();
  ["click", "pointerdown", "pointerup", "touchstart", "mousedown", "wheel"].forEach(t => m.addEventListener(t, e => { e.stopPropagation(); if(t === "click" && e.target === m) ferme(); }));
  document.body.appendChild(m); T.m = m; return m.firstChild; }
function ferme(){ clearInterval(T.veille); if(T.m){ T.m.remove(); T.m = null; T.vue = null; } }
document.addEventListener("keydown", e => { if(!T.m) return; e.stopPropagation(); if(e.key === "Escape") ferme(); }, true);
const pm = (k, n) => `<div class="pm"><button type="button" data-m="${esc(k)}" aria-label="Un de moins">−</button><b>${n}</b><button type="button" data-p="${esc(k)}" aria-label="Un de plus">+</button></div>`;
function change(l, d){ const n = l.n + d; if(d > 0 && (n > EX || nbL(T.d.panier.l) >= T.d.max)) return alert(n > EX ? `${EX} exemplaires au plus par photo.` : `Une commande contient ${T.d.max} tirages au plus.`); pose([{ l, n: Math.max(0, n) }]); }
function relie(f){ const de = k => T.d.panier.l.find(x => cle(x.id, x.bw) === k);
  f.querySelectorAll("[data-m],[data-p]").forEach(b => b.onclick = () => { const l = de(b.dataset.m || b.dataset.p); if(l) change(l, b.dataset.p ? 1 : -1); });
  f.querySelectorAll("[data-x]").forEach(b => b.onclick = ferme); }
function choix(p, bw){ const f = fenetre(); T.vue = () => { const l = ligne(p.id, bw); if(!l) return ferme();
    f.innerHTML = `<h3>Mes tirages</h3><div class="tl"><img alt="" class="${bw ? "nb" : ""}" src="${esc(A.thumb(p.id, 300))}"><div>4x6 (10x15 cm)<small>${coupe(p, T.d.panier.bord)}</small></div>${pm(cle(p.id, bw), l.n)}</div><div class="row"><button type="button" class="btn" data-t>Voir le panier</button><button type="button" class="btn" data-x>Fermer</button></div>`;
    relie(f); f.querySelector("[data-t]").onclick = ouvre; }; dessine(); }
function dessine(){ if(!T.vue || !T.d) return; const li = T.m.querySelector(".li"), y = li ? li.scrollTop : 0; T.vue(); const l2 = T.m && T.m.querySelector(".li"); if(l2) l2.scrollTop = y; }
function ouvre(){
  const f = fenetre(); T.vue = () => admin() ? vueAlexis(f) : vueClient(f); dessine();
  const relit = () => { if(!T.envoi) charge().then(() => { if(T.m && T.m.firstChild === f && !f.contains(document.activeElement && document.activeElement.closest("textarea,input:not([type=checkbox])"))) maj(); }).catch(() => {}); };
  relit(); T.veille = setInterval(() => { if(T.d && T.d.cmd.some(c => c.st === "impression") && !document.hidden) relit(); }, 8000);
}
function rangee(l, droite, plus, bord){ const p = photo(l); return `<div class="tl"><span class="im"><img alt="" loading="lazy" class="${l.bw ? "nb" : ""}${bord ? " bd" : ""}" ${p ? `src="${esc(A.thumb(p.id, 300))}"` : ""}></span><div>4x6<small>${p ? coupe(p, bord) : "photo retirée de l'album"}${l.bw ? " · noir et blanc" : ""}</small>${plus || ""}</div>${droite}</div>`; }

/* 📮 remise par Alexis ou envoi postal ; l'adresse n'est demandée que pour un envoi, gardée ici le temps de la page, et montrée à Alexis seul */
const ADR = [["nom", "Nom et prénom", "name", 80], ["rue", "Numéro et rue", "address-line1", 120], ["plus", "Complément (facultatif)", "address-line2", 120], ["cp", "Code postal", "postal-code", 5], ["ville", "Ville", "address-level2", 80]];
const livraison = (o, poste, pb, pd) => `<div class="cm"><b>Comment recevoir vos tirages</b>
  ${o.main ? `<label class="ck"><input type="radio" name="tliv" value="main" ${poste ? "" : "checked"}> <span>Remis par Alexis<small>Gratuit</small></span></label>` : ""}
  <label class="ck"><input type="radio" name="tliv" value="port" ${poste ? "checked" : ""}> <span>Envoi postal suivi<small>${pb === null ? "Commande trop lourde pour un envoi" : pd ? eur(pd) + " pour cette commande" : "Offert"}</small></span></label>
  ${poste ? ADR.map(a => `<input class="ad" data-ad="${a[0]}" type="text" ${a[0] === "cp" ? 'inputmode="numeric"' : ""} autocomplete="${a[2]}" maxlength="${a[3]}" placeholder="${a[1]}" aria-label="${a[1]}">`).join("") + "<small>France métropolitaine. Votre adresse sert seulement à cet envoi, Alexis est le seul à la voir.</small>" : ""}</div>`;
const adrBonne = a => !!(a.nom || "").trim() && !!(a.rue || "").trim() && !!(a.ville || "").trim() && /^(?!9[78])\d{5}$/.test((a.cp || "").trim());
const tarif = P => `Tirage 4x6 : ${eur(P.pu)} l'unité${P.pal.map(x => `, ${eur(x[1])} à partir de ${x[0]}`).join("")}.`;
function vueClient(f){
  const L = T.d.panier.l, n = nbL(L), ta = f.querySelector("textarea"), mot = ta ? ta.value : T.d.panier.mot;
  const c0 = f.querySelector("[data-cd]"), saisi = c0 ? c0.value : "", O = offerts(), R = restants(), stop = !!T.d.conf.stop, trop = stop && n > R, P = prixOn() && !(stop && !O) ? T.d.prix : null, pay = Math.max(0, n - R), op = P && P.port && P.port.on ? P.port : null, poste = !!op && (!op.main || T.liv === "port"), pb = op && n ? port(op, n) : 0, pd = op && op.cad && R ? 0 : pb, du1 = P ? total(P, pay) + (poste ? pd : 0) : 0, aSaisir = T.d.promos && T.d.promos.some(p => !p.act) || T.d.code;
  const b = A.bestSet(), bo = b ? b.photos.filter(imprimable).map(p => ({ p, bw: BO.bw.has(p.id) && !A.CP.has(p.id), n: 1 })).filter(x => !ligne(x.p.id, x.bw)) : [], place = T.d.max - n;
  f.innerHTML = `<h3>Mes tirages</h3>
    ${O ? `<div class="of"><div>🎁 <b>${O} tirage${s_(O)} offert${s_(O)} par Alexis</b><small>${R ? `Il vous en reste ${R}${n ? `, dont ${Math.min(n, R)} dans ce panier` : ""}` : "Tous utilisés"}</small></div><i style="--p:${Math.min(100, Math.round((O - R + Math.min(n, R)) / O * 100))}%"></i></div>` : ""}
    ${L.length ? `<div class="li">${L.map(l => rangee(l, pm(cle(l.id, l.bw), l.n), "", T.d.panier.bord)).join("")}</div>` : `<p>Touchez ${ICO} sur une photo pour l'ajouter. Alexis imprime votre commande et vous la remet.</p>${P && !stop ? `<p>${tarif(P)}</p>` : ""}`}
    ${bo.length ? `<button type="button" class="btn" data-bo ${bo.length > place ? "disabled" : ""}>＋ Tout le Best of (${bo.length} photo${s_(bo.length)})</button>${bo.length > place ? `<p>Le Best of dépasse la limite de ${T.d.max} tirages par commande.</p>` : ""}` : ""}
    ${aSaisir ? `<div class="ch"><input class="cd" data-cd type="text" maxlength="30" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Code promo" aria-label="Code promo"><button type="button" class="btn" data-cv>Valider</button></div>${T.er ? `<p class="er" role="alert">${esc(T.er)}</p>` : ""}` : ""}
    ${L.length ? `<p>${n} tirage${s_(n)} 4x6 (10x15 cm)${O && n > R && !stop && !P ? `<br>${R ? `${R} offert${s_(R)} et ${n - R}` : n} au-delà de votre cadeau : Alexis verra avec vous.` : ""}</p>${P && !trop ? `<div class="of px">${R && O ? `<div><span>🎁 ${Math.min(n, R)} offert${s_(Math.min(n, R))}</span><span>0 €</span></div>` : ""}${pay ? `<div><span>${pay} tirage${s_(pay)} à ${eur(total(P, pay) / pay)}</span><span>${eur(total(P, pay))}</span></div>` : ""}${poste ? `<div><span>📮 Envoi suivi</span><span>${pb === null ? "indisponible" : pd ? eur(pd) : "offert"}</span></div>` : ""}<div><b>Total</b><b>${eur(du1)}</b></div>${du1 ? `<small>À régler à Alexis, rien à payer ici.</small>` : ""}</div>` : ""}${P && !stop ? `<small>${tarif(P)}</small>` : ""}${op ? livraison(op, poste, pb, pd) : ""}${trop ? `<p class="er">${R ? `Il vous reste ${R} tirage${s_(R)} offert${s_(R)} : retirez-en ${n - R} pour envoyer.` : O ? "Vos tirages offerts sont tous utilisés." : "Saisissez votre code promo pour envoyer la commande."}</p>` : ""}<label class="ck"><input type="checkbox" data-b ${T.d.panier.bord ? "checked" : ""}> <span>Bord blanc autour des photos<small>Style tirage d'art, pour toute la commande</small></span></label><textarea rows="2" maxlength="600" placeholder="Un mot pour Alexis" aria-label="Un mot pour Alexis"></textarea><button type="button" class="btn go" data-go ${trop ? "disabled" : ""}>Envoyer à Alexis</button>` : ""}
    ${T.d.cmd.length ? `<b>Vos commandes</b>${T.d.cmd.slice().reverse().map(c => `<div class="cm"><div>Commande ${c.no} · <b>${etat(c)}</b><small>${c.nb} tirage${s_(c.nb)}${c.bord ? " · bord blanc" : ""}${c.st === "annulee" ? "" : cadeau(c) + du(c)} · ${date(c.le)}</small></div></div>`).join("")}` : ""}
    <div class="row"><button type="button" class="btn" data-x>Fermer</button></div>`;
  relie(f); const t2 = f.querySelector("textarea"); if(t2){ t2.value = mot; t2.onchange = () => { T.d.panier.mot = T.mot = t2.value; vide().catch(() => {}); }; }
  const bd = f.querySelector("[data-b]"); if(bd) bd.onchange = () => { T.d.panier.bord = T.bord = bd.checked; maj(); vide().catch(() => {}); };
  const cd = f.querySelector("[data-cd]"); if(cd){ cd.value = saisi; const cv = f.querySelector("[data-cv]");
    const va = async () => { const code = cd.value.trim(); if(!code) return cd.focus(); cv.disabled = true; cv.textContent = "…"; T.envoi = true; T.er = ""; const av = offerts();
      try{ await vide(true); prend(await A.boSend({ action: "tircode", code })); const c1 = f.querySelector("[data-cd]"); if(c1) c1.value = ""; if(offerts() === av) T.er = "Ce code est déjà enregistré."; }
      catch(e){ T.er = e.message === "code inconnu" ? "Ce code n'existe pas pour cet album. Vérifiez-le auprès d'Alexis." : "Le code n'a pas pu être vérifié (" + A.boErr(e) + ")."; }
      T.envoi = false; maj(); T.er = ""; };
    cv.onclick = va; cd.onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); va(); } }; }
  const bb = f.querySelector("[data-bo]"); if(bb) bb.onclick = () => pose(bo);
  T.adr = T.adr || {}; f.querySelectorAll("[name=tliv]").forEach(i => i.onchange = () => { T.liv = i.value; dessine(); });
  f.querySelectorAll("[data-ad]").forEach(i => { i.value = T.adr[i.dataset.ad] || ""; i.oninput = () => { T.adr[i.dataset.ad] = i.value; }; });
  const go = f.querySelector("[data-go]"); if(go) go.onclick = async () => {
    if(poste && pb === null) return alert("Cette commande est trop lourde pour un envoi postal : retirez des tirages ou voyez avec Alexis.");
    if(poste && !adrBonne(T.adr)) return alert("Complétez votre adresse : nom, rue, code postal de France métropolitaine et ville.");
    const m = t2.value; const px = !prixOn() ? undefined : P ? du1 : 0;
    if(!confirm(`Envoyer ${n} tirage${s_(n)} à Alexis${px === undefined ? "" : px ? ` pour ${eur(px)}` : ", sans rien à régler"} ?`)) return;
    go.disabled = true; go.textContent = "Envoi…"; T.envoi = true;
    try{ await vide(true); prend(await A.boSend({ action: "tirenv", nb: n, mot: m, prix: px, ...(poste ? { liv: "port", adr: T.adr } : {}) })); T.envoi = false; maj(); if(T.m) T.m.querySelector("h3").insertAdjacentHTML("afterend", '<p class="ok">✓ Votre commande est envoyée à Alexis.</p>'); }
    catch(e){ T.envoi = false; const c = e.message === "panier changé", q = e.message === "tirages offerts dépassés", pc = e.message === "prix changé"; try{ await charge(); }catch(x){} maj(); alert(pc ? "Le total a changé entre-temps : votre commande n'est pas partie. Vérifiez-le puis renvoyez-la." : q ? "Cette commande dépasse vos tirages offerts : elle n'est pas partie." : c ? "Le panier a changé entre-temps, peut-être depuis un autre téléphone. Vérifiez-le puis renvoyez-le." : "La commande n'est peut-être pas partie (" + A.boErr(e) + "). Regardez la liste de vos commandes avant de la renvoyer."); } };
}
const adrTxt = a => [a.nom, a.rue, a.plus, a.cp + " " + a.ville].filter(Boolean).join("\n");
const date = le => { const m = /^(\d+)-(\d+)-(\d+) (\d+)h(\d+)/.exec(le || ""); return m ? `${m[3]}/${m[2]} à ${m[4]}h${m[5]}` : ""; };
const macTxt = () => { const m = T.d.mac; return !m || m.s > 60 ? "⚠️ Le programme d'impression du Mac ne répond pas. Les tirages attendront qu'il soit ouvert." : esc(m.etat) + (!m.bord && T.d.cmd.some(c => c.bord && /envoyee|impression/.test(c.st)) ? "<br>⚠️ Le programme du Mac doit être mis à jour pour le bord blanc : ces tirages l'attendront." : ""); };
function vueAlexis(f){
  const C = T.d.cmd.slice().reverse(), S = { ok: "✓ imprimée", file: "🖨 en file", absente: "⚠️ photo introuvable", annulee: "✕ retirée de la file" };
  const ouvertes = new Set([...f.querySelectorAll("details[open]")].map(d => d.dataset.no));
  f.innerHTML = `<h3>Commandes de tirages</h3>${C.length ? `<p>${macTxt()}</p>` : "<p>Aucune commande pour l'instant.</p>"}
    ${C.map(c => { const ok = nbL(c.l.filter(l => l.s === "ok")), nbw = c.l.filter(l => l.bw).length;
      return `<div class="cm"><div>Commande ${c.no} · <b>${etat(c)}</b>${c.st === "impression" ? ` ${ok}/${c.nb}` : ""}<small>${esc(c.par)} · ${date(c.le)} · ${c.nb} tirage${s_(c.nb)} 4x6${c.bord ? " · bord blanc" : ""}${c.st === "annulee" ? "" : cadeau(c) + du(c)}</small></div>
      ${c.mot ? `<p>« ${esc(c.mot)} »</p>` : ""}
      ${c.liv && c.st !== "annulee" ? `<div class="of"><div style="white-space:pre-line">${c.adr ? esc(adrTxt(c.adr)) : "Adresse indisponible"}</div><small>Environ ${c.g} g</small>${c.adr ? `<button type="button" class="btn" data-ca="${c.no}">Copier l'adresse</button>` : ""}</div>` : ""}
      <details data-no="${c.no}" ${ouvertes.has(String(c.no)) ? "open" : ""}><summary>Voir les photos</summary><div class="li">${c.l.map(l => rangee(l, `<b>× ${l.n}</b>`, l.s ? `<small>${S[l.s]}</small>` : "", c.bord)).join("")}</div></details>
      ${nbw && c.st !== "annulee" ? `<small>${nbw} photo${s_(nbw)} en noir et blanc : la version N&amp;B sera créée dans l'album avant l'impression.</small>` : ""}
      ${c.st === "envoyee" ? `<label class="ck"><input type="checkbox" data-bc="${c.no}" ${c.bord ? "checked" : ""}> <span>Bord blanc autour des photos</span></label>` : ""}
      <div class="row" style="justify-content:flex-start">
      ${c.st === "envoyee" || (c.st === "imprimee" && c.l.some(l => l.s !== "ok")) ? `<button type="button" class="btn go" data-a="impression" data-no="${c.no}">🖨 ${c.l.some(l => l.s) ? "Reprendre l'impression" : `Imprimer toute la commande (${c.nb})`}</button>` : ""}
      ${c.st === "impression" ? `<button type="button" class="btn" data-a="envoyee" data-no="${c.no}">⏸ Arrêter</button>` : ""}
      ${c.st === "imprimee" || (c.st === "envoyee" && c.l.every(l => l.s === "ok")) ? `<button type="button" class="btn" data-a="remise" data-no="${c.no}">✓ ${c.liv ? "Expédiée" : "Remise"}</button>` : ""}
      ${c.st === "envoyee" ? `<button type="button" class="btn" data-a="annulee" data-no="${c.no}">Annuler</button>` : ""}</div></div>`; }).join("")}
    <div class="row">${T.d.prix ? '<button type="button" class="btn" data-px>💶 Prix</button>' : ""}${T.d.promos ? '<button type="button" class="btn" data-pr>🎁 Codes promo</button>' : ""}${C.length || T.d.panier.l.length || actifs().length ? '<button type="button" class="btn" data-z>🗑 Tout remettre à zéro</button>' : ""}<button type="button" class="btn" data-x>Fermer</button></div>`;
  const pr = f.querySelector("[data-pr]"); if(pr) pr.onclick = ouvrePromos; const bp = f.querySelector("[data-px]"); if(bp) bp.onclick = ouvrePrix;
  const z = f.querySelector("[data-z]"); if(z) z.onclick = () => raz(z);
  f.querySelectorAll("[data-ca]").forEach(b => b.onclick = async () => { const t = adrTxt(T.d.cmd.find(c => c.no === +b.dataset.ca).adr); try{ await navigator.clipboard.writeText(t); b.textContent = "✓ Adresse copiée"; }catch(e){ prompt("Adresse à copier :", t); } });
  f.querySelectorAll("[data-bc]").forEach(i => i.onchange = async () => { i.disabled = true; T.envoi = true;
    try{ prend(await A.boSend({ action: "tirbord", no: +i.dataset.bc, on: i.checked })); }catch(e){ alert("Impossible (" + A.boErr(e) + ")."); try{ T.envoi = false; await charge(); }catch(x){} }
    T.envoi = false; maj(); });
  relie(f); f.querySelectorAll("[data-a]").forEach(b => b.onclick = () => etape(T.d.cmd.find(c => c.no === +b.dataset.no), b.dataset.a, b));
}
/* 🗑 repartir à vide après un essai : commandes et panier en cours ; refusé côté service si quelque chose est arrivé depuis l'affichage */
async function raz(b){
  const nc = T.d.cmd.length, np = nbL(T.d.panier.l), quoi = [nc ? `${nc} commande${s_(nc)} (${[...new Set(T.d.cmd.map(c => c.par))].join(", ")})` : "", np ? `${np} tirage${s_(np)} encore au panier` : "", actifs().length ? "la saisie des codes promo (les codes restent valables)" : ""].filter(Boolean).join(", ");
  if(!confirm(`Effacer ${quoi} ? Les clients retrouveront un panier vide. C'est définitif ; les photos de l'album ne changent pas.`)) return;
  b.disabled = true; T.envoi = true;
  try{ prend(await A.boSend({ action: "tirraz", nc, np })); }
  catch(e){ T.envoi = false; try{ await charge(); }catch(x){} alert(/changées/.test(e.message || e) ? "Une commande ou une photo vient d'arriver : rien n'a été effacé. Regarde la liste avant de recommencer." : "Impossible (" + A.boErr(e) + ")."); }
  T.envoi = false; maj();
}
/* 🎁 codes promo de l'album (Alexis) : créer, envoyer aux clients, changer le nombre, supprimer */
const codeNet = v => v.normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 20);
/* « 2026-09-12 Mariage Céline et Virgile » → CELINE */
const prenom = () => { const t = (document.getElementById("title") || {}).textContent || "", w = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^A-Za-z]+/).filter(x => x.length > 2 && !/^(mariage|anniversaire|bapteme|soiree|photos?|album|galerie|les|des|ans|pour|chez|avec|fete|samedi|dimanche|vendredi|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)$/i.test(x)); return codeNet(w[0] || "CADEAU").slice(0, 14); };
const msgPromo = p => `Bonjour ! 🎁 Je vous offre ${p.n} tirage${s_(p.n)} photo 4x6 (10x15 cm). Connectez-vous à votre galerie, touchez « Mes tirages », puis saisissez le code ${p.c} :\nhttps://alexisevenementiel.fr/album/?g=${encodeURIComponent(A.album)}#tirages`;
function ouvrePromos(){ const f = fenetre(); T.vue = () => vuePromos(f); dessine(); charge().then(() => { if(T.m && T.m.firstChild === f && !f.contains(document.activeElement)) maj(); }).catch(() => {}); }
function vuePromos(f){
  const P = T.d.promos || [], v = k => { const e = f.querySelector(`[data-${k}]`); return e ? e.value : null; }, n0 = v("nn") || "50", c0 = v("nc");
  f.innerHTML = `<h3>Codes promo</h3><p>Chaque code offre des tirages 4x6 aux clients de cet album seulement.</p>
    ${T.d.conf.on ? "" : `<p class="er">Le panier est fermé : les clients ne peuvent pas encore saisir de code.</p><button type="button" class="btn" data-ov>Ouvrir le panier aux clients</button>`}
    ${P.map(p => `<div class="cm"><div><b>${esc(p.c)}</b> · ${p.n} tirage${s_(p.n)} offert${s_(p.n)}<small>${p.act ? `Saisi par ${esc(p.par)} · ${date(p.act)} · ${p.u} utilisé${s_(p.u)}, reste ${Math.max(0, p.n - p.u)}` : "Pas encore saisi par les clients"}</small></div>
      <div class="row" style="justify-content:flex-start"><button type="button" class="btn" data-se="${p.i}">📤 Envoyer</button><button type="button" class="btn" data-mo="${p.i}">Changer le nombre</button><button type="button" class="btn" data-su="${p.i}">Supprimer</button></div></div>`).join("")}
    <b>Nouveau code</b><div class="ch"><label>Tirages offerts<input data-nn type="number" inputmode="numeric" min="1" max="5000"></label><label style="flex:2">Code<input class="cd" data-nc type="text" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false"></label></div>
    <button type="button" class="btn go" data-cr>🎁 Créer le code</button>
    <label class="ck"><input type="checkbox" data-st ${T.d.conf.stop ? "checked" : ""}> <span>Bloquer au-delà des tirages offerts<small>Décoché : les clients peuvent en demander plus, et tu vois combien dépassent. Coché : il faut un code pour commander.</small></span></label>
    <div class="row"><button type="button" class="btn" data-x>Fermer</button></div>`;
  relie(f); const $ = k => f.querySelector(`[data-${k}]`), nn = $("nn"), nc = $("nc"), propose = () => { let c = prenom() + (Math.floor(+nn.value) || ""), i = 2; const b = c; while(P.some(p => p.c === c)) c = b + "X" + i++; return c; };
  nn.value = n0; nc.value = c0 === null || !T.main ? propose() : c0; if(c0 === null) T.main = false;
  nn.oninput = () => { if(!T.main) nc.value = propose(); }; nc.oninput = () => { T.main = !!nc.value; };
  const fait = async (b, corps, apres) => { b.disabled = true; T.envoi = true; try{ prend(await A.boSend(corps)); if(apres) apres(); }catch(e){ alert("Impossible : " + A.boErr(e) + "."); try{ await charge(); }catch(x){} } T.envoi = false; maj(); };
  const de = k => P.find(p => p.i === k), nombre = t => { const n = Math.floor(+t); if(n >= 1 && n <= 5000) return n; alert("Indique un nombre de tirages entre 1 et 5000."); return 0; };
  $("cr").onclick = e => { const n = nombre(nn.value), c = codeNet(nc.value); if(!n) return; if(c.length < 4) return alert("Le code doit contenir au moins 4 lettres ou chiffres."); fait(e.currentTarget, { action: "tirpromo", c, n }, () => { T.main = false; }); };
  $("st").onchange = e => fait(e.target, { action: "tirconf", set: { stop: e.target.checked } });
  if($("ov")) $("ov").onclick = e => fait(e.currentTarget, { action: "tirconf", set: { on: true } });
  f.querySelectorAll("[data-mo]").forEach(b => b.onclick = () => { const p = de(b.dataset.mo), t = prompt(`Nombre de tirages offerts avec ${p.c} :`, p.n); if(t === null) return; const n = nombre(t); if(n) fait(b, { action: "tirpromo", i: p.i, n }); });
  f.querySelectorAll("[data-su]").forEach(b => b.onclick = () => { const p = de(b.dataset.su); if(confirm(`Supprimer le code ${p.c} ?${p.act ? " Les clients perdent les tirages offerts qui restent ; leurs commandes ne changent pas." : ""}`)) fait(b, { action: "tirpromo", op: "del", i: p.i }); });
  f.querySelectorAll("[data-se]").forEach(b => b.onclick = async () => { const t = msgPromo(de(b.dataset.se)); if(navigator.share && matchMedia("(pointer:coarse)").matches){ navigator.share({ text: t }).catch(() => {}); return; }
    try{ await navigator.clipboard.writeText(t); b.textContent = "✓ Message copié"; }catch(e){ prompt("Message à copier :", t); } });
}
/* 💶 prix des tirages, les mêmes pour tous les albums (Alexis) */
function ouvrePrix(){
  const f = fenetre(), P = T.d.prix, O = P.port, e = c => (c / 100).toFixed(2).replace(".", ","), L = [0, 1, 2].map(i => P.pal[i] || ["", ""]);
  f.innerHTML = `<h3>Prix des tirages 4x6</h3><p>Les mêmes pour tous tes albums. Laisse un palier vide pour ne pas t'en servir.</p>
    <div class="ch"><label>L'unité (€)<input data-pu inputmode="decimal" value="${e(P.pu)}"></label></div>
    ${L.map(x => `<div class="ch" data-l><label>À partir de<input inputmode="numeric" value="${x[0]}" placeholder="nombre"></label><label>L'unité (€)<input inputmode="decimal" value="${x[1] && e(x[1])}" placeholder="prix"></label></div>`).join("")}
    <div class="of" data-ap></div>
    <label class="ck"><input type="checkbox" data-on ${P.on ? "checked" : ""}> <span>Montrer les prix aux clients<small>Sur tous les albums où le panier est ouvert</small></span></label>
    ${O ? `<label class="ck"><input type="checkbox" data-po ${O.on ? "checked" : ""}> <span>📮 Proposer l'envoi postal<small>Port ajouté selon le poids ; l'adresse n'est visible que de toi</small></span></label>
    <details class="sec"><summary>Réglages de l'envoi postal</summary><div style="display:grid;gap:10px;padding-bottom:12px">
      <label class="ck"><input type="checkbox" data-pm ${O.main ? "checked" : ""}> <span>Garder la remise en main propre, sans port</span></label>
      <label class="ck"><input type="checkbox" data-pc ${O.cad ? "checked" : ""}> <span>Offrir le port quand un code promo sert</span></label>
      <div class="ch"><label>Poids d'un tirage (g)<input data-pg inputmode="decimal" value="${String(O.g).replace(".", ",")}"></label><label>Emballage (g)<input data-pe inputmode="numeric" value="${O.emb}"></label></div>
      <small>Tarifs La Poste 2027, envoi suivi le moins cher. Laisse une ligne vide pour ne pas t'en servir.</small>
      ${O.gr.concat([["", ""]]).map(x => `<div class="ch" data-g><label>Jusqu'à (g)<input inputmode="numeric" value="${x[0]}"></label><label>Port (€)<input inputmode="decimal" value="${x[1] && e(x[1])}"></label></div>`).join("")}</div></details>` : ""}
    <button type="button" class="btn go" data-ok>Enregistrer</button><div class="row"><button type="button" class="btn" data-x>Fermer</button></div>`;
  relie(f); const ct = v => Math.round(parseFloat(String(v).replace(",", ".")) * 100), $ = k => f.querySelector(`[data-${k}]`);
  const lit = () => { const pu = ct($("pu").value), pal = []; let er = pu >= 1 && pu <= 10000 ? "" : "Indique le prix à l'unité.";
    f.querySelectorAll("[data-l]").forEach(d => { const [a, b] = [...d.querySelectorAll("input")].map(i => i.value.trim()); if(!a && !b) return; const n = +a, c = ct(b); if(!(Number.isInteger(n) && n > 1 && c >= 1)) er = er || "Un palier est incomplet."; pal.push([n, c]); });
    pal.sort((x, y) => x[0] - y[0]); if(!er && pal.some((x, i) => x[1] >= (i ? pal[i - 1][1] : pu) || (i && x[0] === pal[i - 1][0]))) er = "Chaque palier doit coûter moins cher à l'unité que le précédent.";
    if(!O) return { pu, pal, er }; const gr = [], q = { on: $("po").checked, main: $("pm").checked, cad: $("pc").checked, g: parseFloat($("pg").value.replace(",", ".")), emb: +$("pe").value, gr };
    f.querySelectorAll("[data-g]").forEach(d => { const [a, b] = [...d.querySelectorAll("input")].map(i => i.value.trim()); if(!a && !b) return; if(!(Number.isInteger(+a) && +a > 0 && ct(b) >= 1)) er = er || "Une ligne du port est incomplète."; gr.push([+a, ct(b)]); });
    gr.sort((x, y) => x[0] - y[0]); if(!er && !(q.g > 0 && q.g < 100 && Number.isInteger(q.emb) && q.emb >= 0)) er = "Vérifie le poids d'un tirage et de l'emballage.";
    if(!er && (!gr.length || gr.some((x, i) => i && (x[0] === gr[i - 1][0] || x[1] < gr[i - 1][1])))) er = "Le port doit augmenter avec le poids."; return { pu, pal, er, port: q }; };
  const ap = () => { const r = lit(); $("ok").disabled = !!r.er; $("ap").innerHTML = r.er ? `<p class="er">${r.er}</p>` : `<div>${[1, 10, 20, 50, 100, 200].map(n => `${n} : <b>${eur(total(r, n))}</b>`).join(" · ")}</div><small>Un client ne paie jamais plus que le palier suivant.</small>${r.port && r.port.on ? `<div>📮 ${[10, 20, 50, 100].map(n => `${n} : <b>${port(r.port, n) === null ? "trop lourd" : eur(port(r.port, n))}</b>`).join(" · ")}</div>` : ""}`; };
  f.oninput = ap; ap();
  $("ok").onclick = async b => { const r = lit(), on = $("on").checked; if(r.er) return; b = $("ok"); b.disabled = true; b.textContent = "…";
    try{ prend(await A.boSend({ action: "tirprix", pu: r.pu, pal: r.pal, on, port: r.port })); b.textContent = on ? "✓ Enregistré, visible des clients" : "✓ Enregistré, caché aux clients"; }catch(x){ b.textContent = "Enregistrer"; alert("Impossible : " + A.boErr(x) + "."); } b.disabled = false; barre(); };
}
async function etape(c, st, b){
  if(st === "annulee" && !confirm(`Annuler la commande ${c.no} ? Les clients la verront annulée.`)) return;
  b.disabled = true; T.envoi = true;
  try{
    if(st === "impression"){ const L = c.l.filter(l => l.bw); for(let i = 0; i < L.length; i++){ b.textContent = `N&B ${i + 1}/${L.length}…`; prend(await A.boSend({ action: "tirfix", no: c.no, id: L[i].id, nid: await nbDe(L[i]) })); } b.textContent = "…"; }
    prend(await A.boSend({ action: "tirst", no: c.no, st }));
  }catch(e){ alert("Impossible (" + A.boErr(e) + ")."); try{ T.envoi = false; await charge(); }catch(x){} }
  T.envoi = false; maj();
}
/* version N&B d'une photo couleur : celle de l'album, sinon créée avec le même rendu que la galerie */
async function nbDe(l){
  const p = photo(l); if(!p) throw new Error("photo introuvable : " + l.nom); if(A.CP.has(p.id) && A.KIND.get(p.id) === "c") return A.CP.get(p.id);
  const r = await fetch(A.media(p.id)); if(!r.ok) throw new Error("téléchargement de " + p.name);
  const blob = await A.toBW(await r.arrayBuffer()), data = await new Promise((ok, ko) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(",")[1]); fr.onerror = ko; fr.readAsDataURL(blob); });
  const j = await A.boSend({ action: "addbw", fileId: p.id, name: p.name, data }); if(!j.id) throw new Error("un N&B du même nom existe déjà : recharge la page"); return j.id;
}

/* ---------- réglages (Gérer l'album, Alexis) ---------- */
function reglages(){
  const c = document.getElementById("boTirC"); if(!c || !admin()) return; if(!T.d){ c.innerHTML = "<p>Indisponible pour l'instant.</p>"; return; }
  c.innerHTML = `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-c ${T.d.conf.on ? "checked" : ""}> Ouvrir le panier d'impression aux clients</label>
    <div class="row" style="justify-content:flex-start;margin-top:10px"><button type="button" class="btn" data-v>🛒 Voir les commandes (${T.d.cmd.length})</button>${T.d.promos ? `<button type="button" class="btn" data-pr>🎁 Codes promo (${T.d.promos.length})</button>` : ""}${T.d.prix ? `<button type="button" class="btn" data-px>💶 Prix${T.d.prix.on ? "" : " (cachés)"}</button>` : ""}<button type="button" class="btn" data-n>🔔 Me prévenir sur cet appareil</button></div><p data-s style="font-size:13px;margin:6px 0 0"></p>`;
  const st = t => { const e = c.querySelector("[data-s]"); if(e) e.textContent = t; };
  c.querySelector("[data-c]").onchange = async e => { const i = e.target, on = i.checked;
    st("Enregistrement…"); try{ prend(await A.boSend({ action: "tirconf", set: { on } })); barre(); c.querySelector("[data-s]").textContent = on ? "✓ Les clients connectés voient le panier." : "✓ Panier fermé."; }catch(e){ i.checked = !on; st("Échec : " + A.boErr(e)); } };
  c.querySelector("[data-v]").onclick = () => { document.getElementById("bom").hidden = true; ouvre(); };
  const pr = c.querySelector("[data-pr]"); if(pr) pr.onclick = () => { document.getElementById("bom").hidden = true; ouvrePromos(); };
  const bp = c.querySelector("[data-px]"); if(bp) bp.onclick = () => { document.getElementById("bom").hidden = true; ouvrePrix(); };
  c.querySelector("[data-n]").onclick = async () => {
    if(/iP(hone|ad|od)/.test(navigator.userAgent) && !(matchMedia("(display-mode: standalone)").matches || navigator.standalone)) return st("Sur iPhone : ajoute d'abord l'album à l'écran d'accueil, ouvre-le depuis son icône, puis touche 🔔.");
    st("…"); try{ if(!T.d.cle) throw new Error("clé OneSignal à enregistrer dans « Notifications du chat »"); await A.osTir(T.d.notif); try{ localStorage.setItem("tir_notif", "1"); }catch(e){} st("✓ Tu seras prévenu ici des commandes de tous tes albums."); }catch(e){ st("Impossible : " + (e.message || e)); } };
}
/* 💌 pour courrier.js : ce que les clients auront dans leur panier (codes encore à saisir, offerts restants, tarif et envoi s'ils sont montrés) */
async function courrier(){
  await charge(); if(!T.d || !T.d.promos) throw new Error("panier illisible");
  const P = prixOn() ? T.d.prix : null, o = P && P.port && P.port.on ? P.port : null;
  return { on: T.d.conf.on, stop: !!T.d.conf.stop, codes: T.d.promos.filter(p => !p.act).map(p => ({ c: p.c, n: p.n })), reste: restants(), tarif: P ? tarif(P) : "", poste: !!o, main: !!(o && o.main) };
}
/* ☑︎ sélection de la galerie : un tirage de chaque photo qui n'est pas déjà au panier, dans la limite d'une commande */
function lot(L){ const N = L.filter(x => imprimable(x.p) && !nb(x.p, x.bw)), P = N.slice(0, Math.max(0, T.d.max - nbL(T.d.panier.l))); if(P.length) pose(P.map(x => ({ ...x, n: 1 }))); return { n: P.length, trop: N.length - P.length, max: T.d.max }; }
const TIR = window.TIR = { ICO, lot, courrier, sync, bouton, ok: p => ouvert() && imprimable(p), nb, touche, lbUpd: null };
sync();
})();
