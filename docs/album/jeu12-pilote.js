/* 📅 Jeu des 12 mois : les commandes (gros bouton Suivant, gages, réponses, photo, son).
   Les mêmes sur l'ordinateur et sur le téléphone : envoyer(commande, valeur) agit sur place ou part par la liaison. */
(function(racine){ "use strict";
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const duree = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
let tm; const toast = t => { let e = document.querySelector(".toast"); if(!e){ e = document.createElement("div"); e.className = "toast"; e.setAttribute("role", "status"); document.body.append(e); } e.textContent = t; e.classList.add("on"); clearTimeout(tm); tm = setTimeout(() => e.classList.remove("on"), 3200); };
const fenetre = (titre, html) => { const v = document.createElement("div"); v.className = "voile"; v.innerHTML = `<div class="fen" role="dialog" aria-label="${esc(titre)}"><div class="tete"><b>${esc(titre)}</b><button data-x aria-label="Fermer">✕</button></div>${html}</div>`; document.body.append(v); v.ferme = () => v.remove(); v.addEventListener("click", e => { if(e.target === v || e.target.closest("[data-x]")) v.ferme(); }); return v; };
/* photo du téléphone -> JPEG léger, dans le bon sens */
async function reduire(f, max){ const u = URL.createObjectURL(f); try{ const i = new Image(); await new Promise((ok, ko) => { i.onload = ok; i.onerror = () => ko(new Error("photo illisible")); i.src = u; }); const k = Math.min(1, (max || 1600) / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas"); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); return await new Promise((ok, ko) => c.toBlob(b => b ? ok(b) : ko(new Error("photo illisible")), "image/jpeg", .86)); } finally { URL.revokeObjectURL(u); } }
/* l'appareil ne se met pas en veille pendant le jeu */
function eveil(){ let v = null; const f = async () => { if(v || !navigator.wakeLock || document.visibilityState !== "visible") return; try{ v = await navigator.wakeLock.request("screen"); v.addEventListener("release", () => v = null); }catch(e){} }; f(); document.addEventListener("visibilitychange", f); document.addEventListener("pointerdown", f); }

class Pilote {
  /* envoyer(c, a) -> promesse de réponse ; envoyerPhoto(blob, but) ; miniature(id) -> adresse ou "" */
  constructor(zone, o){ this.o = o; this.V = null; this.el = zone; this.glisse = 0;
    zone.innerHTML = `<div class="pilote">
      <button class="bandeau" data-c="couper" data-a="0" hidden>🔇 Son coupé : toucher pour le remettre</button>
      <button class="bandeau or" data-c="projeter" data-a="" hidden>📺 Photo à l'écran : toucher pour la retirer</button>
      <div class="p-haut"><div class="p-l1"><span class="man"></span><b class="bdg b-pause" hidden>PAUSE</b><b class="bdg b-par" hidden>PAROLE</b><b class="bdg b-rep" hidden>RÉPÉTITION</b><span class="chr"></span></div>
        <div class="p-act"></div><div class="p-pro"><span>Ensuite :</span> <em style="font-style:normal"></em></div><button class="p-mus" data-f="mus"><span></span><b>Changer</b></button></div>
      <button class="p-suiv"><span></span><small></small></button>
      <div class="p-gs" hidden></div>
      <div class="p-r r-rep" hidden><button class="ok" data-c="rep" data-a="1">✅ Bonne</button><button class="ko" data-c="rep" data-a="">❌ Mauvaise</button></div>
      <div class="p-r r-nom" hidden><button data-f="nom"></button></div>
      <div class="p-r"><button data-c="retour">↩︎ Retour</button><button data-c="pause"></button><button data-c="plus">+30 s</button><button data-f="photo">📷 Photo</button></div>
      <div class="p-r"><button data-c="parole">🎤 Parole</button><button data-c="couper" data-a="1">🔇 Couper</button><button data-c="rejouer">🔁 Annonce</button><button data-c="diapo" title="Diaporama de l'événement à l'écran">🖼 Diapo</button></div>
      <label class="p-vol"><span aria-hidden="true">🔊</span><input type="range" min="0" max="100" class="v-gen" aria-label="Volume général"><span class="n-gen"></span></label>
      <label class="p-vol l-pis"><span aria-hidden="true">🎚</span><input type="range" min="0" max="100" class="v-pis" aria-label="Volume de ce morceau"><span class="n-pis"></span></label>
      <div class="msg" role="status" hidden></div><input type="file" accept="image/*" capture="environment" class="f-ph" hidden><input type="file" accept="image/*" multiple class="f-lib" hidden></div>`;
    this.q = s => zone.querySelector(s); zone.addEventListener("click", e => this.clic(e));
    const vol = (s, c) => { const i = this.q(s); let t = 0; i.oninput = () => { this.glisse = Date.now(); i.closest("label").lastElementChild.textContent = i.value; clearTimeout(t); t = setTimeout(() => this.env(c, +i.value), 60); }; }; vol(".v-gen", "volume"); vol(".v-pis", "volpiste");
    this.q(".f-ph").onchange = e => this.photos(e, this.but); this.q(".f-lib").onchange = e => this.photos(e, "souvenir"); setInterval(() => this.chrono(), 200); }
  async env(c, a){ try{ return await this.o.envoyer(c, a); }catch(e){ toast(e.message || "Non reçu"); return null; } }
  async photos(e, but){ const F = [...e.target.files]; e.target.value = ""; for(const f of F) try{ toast("Photo en cours…"); await this.o.envoyerPhoto(await reduire(f), but); toast(but === "souvenir" ? "📺 Photo à l'écran" : "Photo ajoutée"); }catch(err){ toast("Photo non envoyée (" + err.message + ")"); } }
  async suivant(){ const b = this.q(".p-suiv"); if(!this.V || b.disabled || Date.now() - (this.dernier || 0) < 350) return; this.dernier = Date.now();   // double appui : un seul pas
    try{ await this.o.envoyer("suivant", this.V.ver); }catch(e){ b.classList.add("non"); b.lastElementChild.textContent = "Non reçu : touchez encore"; setTimeout(() => { b.classList.remove("non"); this.maj(this.V); }, 1800); } }
  clic(e){ const b = e.target.closest("button"); if(!b) return; if(b.classList.contains("p-suiv")) return this.suivant();
    const gm = e.target.closest("[data-gm]"); if(gm) return this.musiques(+gm.dataset.gm);
    if(b.dataset.g) return this.env("gage", +b.dataset.g); if(b.dataset.c) return this.env(b.dataset.c, b.dataset.a);
    const f = b.dataset.f; if(f === "mus") this.musiques(0); if(f === "nom") this.nom(); if(f === "photo") this.souvenirs(); if(f === "gages") this.gages(); }
  chrono(){ const V = this.V; if(!V) return; const c = V.chrono, t = c.t + (c.marche ? (performance.now() - this.recu) / 1000 : 0), e = this.q(".chr"); e.textContent = V.phase !== "COURSE" ? "" : c.minuteur ? duree(Math.ceil(Math.max(0, c.duree - t))) : duree(t); }
  maj(V){ this.V = V; this.recu = performance.now(); const q = this.q, S = V.son || {}, set = (s, t) => { const x = q(s); if(x.textContent !== t) x.textContent = t; }, vis = (s, v) => q(s).hidden = !v, manche = !["ACCUEIL", "FINALE"].includes(V.phase);
    q(".p-haut").style.setProperty("--mois", manche ? V.m.coul : "#d9b45a"); set(".man", V.attente || !manche ? V.titre : V.m.emoji + " " + V.m.mois + " · " + (V.i + 1) + " / " + V.n);
    vis(".b-pause", V.pause); vis(".b-par", S.parole); vis(".b-rep", V.rep); set(".p-act", V.libelle); vis(".p-pro", !!V.prochain); set(".p-pro em", V.prochain);
    set(".p-mus span", (S.err ? "⚠️ " + S.err : S.titre ? "🎵 " + S.titre : "🎵 Pas de musique")); vis(".p-mus", !V.attente); vis("[data-c=couper][data-a='0']", S.coupe); vis("[data-c=projeter]", !!V.splash);
    const sv = q(".p-suiv"); if(!sv.classList.contains("non")){ sv.disabled = V.termine; sv.firstElementChild.textContent = V.attente ? "▶ Démarrer" : V.termine ? "🏆 Terminé" : "Suivant ▶"; sv.lastElementChild.textContent = V.attente ? "la musique d'accueil part" : V.prochain; }
    const G = q(".p-gs"), gage = V.phase === "GAGE"; G.hidden = !gage; if(gage){ const T = [V.m.g[0], V.m.g[1], V.m.has], h = T.map((t, i) => t ? `<button class="p-g${V.retenu && V.m.choix === i + 1 ? " on" : ""}${i === 2 || !V.m.g[1] && !i ? " trois" : ""}" data-g="${i + 1}"><span class="t"><b>${i === 2 ? "🎲" : i + 1}</b> ${esc(t)}</span><small data-gm="${i + 1}">🎵 ${esc((S.gages || [])[i] || "aucune")} ▾</small></button>` : "").join("") + `<button data-c="hasard">🎲 Autre gage</button><button data-f="gages">▾ Choisir</button>`; if(G.dataset.h !== h){ G.dataset.h = h; G.innerHTML = h; } }
    vis(".r-rep", gage); const nom = ["ELIMINATION", "GAGE", "TRANSITION", "FINALE"].includes(V.phase) && !V.attente, N = V.phase === "FINALE" ? V.gagnant : V.m.perdant, ph = V.phase === "FINALE" ? V.photoG : V.m.photo; vis(".r-nom", nom);
    set(".r-nom button", (N ? "✏️ " + N : V.phase === "FINALE" ? "✏️ Prénom et photo du gagnant" : "✏️ Prénom et photo du perdant") + (ph ? " · 📷 ✓" : ""));
    set("[data-c=pause]", V.pause ? "▶ Reprendre" : "⏸ Pause"); q("[data-c=retour]").disabled = !V.retour; vis("[data-c=plus]", V.chrono.minuteur); q("[data-c=plus]").disabled = V.phase !== "COURSE"; q("[data-c=rejouer]").disabled = !["COURSE", "ELIMINATION"].includes(V.phase);
    q("[data-c=parole]").classList.toggle("on2", !!S.parole); q("[data-c=couper][data-a='1']").classList.toggle("coupe", !!S.coupe); q("[data-c=diapo]").classList.toggle("on2", !!V.diapo); vis("[data-c=diapo]", V.diapoOk);
    if(Date.now() - this.glisse > 800){ [[".v-gen", ".n-gen", S.volume], [".v-pis", ".n-pis", S.vol]].forEach(([a, b, v]) => { if(v != null){ q(a).value = v; q(b).textContent = v; } }); } vis(".l-pis", !!S.titre); set(".msg", V.msg || ""); vis(".msg", !!V.msg); this.chrono(); }
  nom(){ const V = this.V, fin = V.phase === "FINALE", v = fenetre(fin ? "Le gagnant" : "Le perdant de " + V.m.mois.toLowerCase(), `<form><input type="text" maxlength="40" autocomplete="off" enterkeyhint="done" aria-label="Prénom" placeholder="Prénom" value="${esc(fin ? V.gagnant : V.m.perdant)}"></form><button data-p>📷 ${(fin ? V.photoG : V.m.photo) ? "Reprendre la photo" : "Prendre la photo"}</button><small>Facultatif. Prénom et photo donnés : le gage s'affiche tout seul.</small><button class="pri" data-ok>OK</button>`);
    const i = v.querySelector("input"), ok = () => { this.env("prenom", i.value); v.ferme(); }; i.focus(); v.querySelector("form").onsubmit = e => { e.preventDefault(); ok(); }; v.querySelector("[data-ok]").onclick = ok;
    v.querySelector("[data-p]").onclick = () => { if(i.value.trim()) this.env("prenom", i.value); this.but = fin ? "gagnant" : "perdant"; v.ferme(); this.q(".f-ph").click(); }; }
  async musiques(g){ const v = fenetre(g ? "Musique du gage " + (g === 3 ? "🎲" : g) : "Changer la musique", `<input type="search" placeholder="Chercher dans toute ma base" aria-label="Chercher un morceau"><div class="liste"><small>Chargement…</small></div>`), L = v.querySelector(".liste"), i = v.querySelector("input"); let R = [], n = 0, t = 0;
    const montre = (r, vide) => { R = (r || {}).l || []; L.innerHTML = ((r || {}).note ? `<small>${esc(r.note)}</small>` : "") + (R.length ? R.map((x, k) => `<button data-k="${k}"${x.on ? ' class="on"' : ""}${x.non ? " disabled" : ""}><span>${esc(x.titre)}</span><small>${esc([x.artiste, x.joue ? "déjà passé" : "", x.non ? "pas gardé, il faut Internet" : ""].filter(Boolean).join(" · "))}</small></button>`).join("") : `<small>${vide}</small>`); };
    montre(await this.env("liste", g), "Aucune musique prévue à cette étape. Cherchez un titre ci-dessus.");
    i.oninput = () => { clearTimeout(t); t = setTimeout(async () => { const k = ++n, r = await this.env(i.value.trim().length > 1 ? "chercher" : "liste", i.value.trim().length > 1 ? i.value : g); if(k === n) montre(r, "Aucun morceau trouvé."); }, 250); };
    L.onclick = e => { const b = e.target.closest("[data-k]"); if(b){ this.env("musique", { g, x: R[+b.dataset.k] }); v.ferme(); } }; }
  async gages(){ const v = fenetre("Proposer un autre gage", `<input type="search" placeholder="Chercher un gage" aria-label="Chercher un gage"><div class="liste"></div>`), L = v.querySelector(".liste"), i = v.querySelector("input"), R = (await this.env("gages")) || [];
    const m = () => { const n = racine.J12.cle(i.value); L.innerHTML = R.map((x, k) => !n || racine.J12.cle(x.t).includes(n) ? `<button data-k="${k}">${esc(x.t)}</button>` : "").join("") || "<small>Aucun gage trouvé.</small>"; }; m(); i.oninput = m; L.onclick = e => { const b = e.target.closest("[data-k]"); if(b){ this.env("proposer", R[+b.dataset.k]); v.ferme(); } }; }
  souvenirs(){ const S = this.V.souvenirs || [], v = fenetre("Photos à l'écran", `<div class="rg"><button class="pri" data-p style="flex:1">📷 Prendre</button><button data-l style="flex:1">🖼 Choisir</button></div><small>La photo passe à l'écran tout de suite et rejoindra la galerie. « Suivant » la retire.</small><div class="vig">${S.slice().reverse().map((x, k) => `<button data-s="${esc(x.id)}" class="${this.V.splash === x.id ? "on" : ""}" aria-label="Photo de ${esc(x.h)}">${this.o.miniature ? `<img data-i="${esc(x.id)}" alt="">` : esc(x.h)}</button>`).join("")}</div>`);
    v.querySelector("[data-p]").onclick = () => { this.but = "souvenir"; v.ferme(); this.q(".f-ph").click(); }; v.querySelector("[data-l]").onclick = () => { v.ferme(); this.q(".f-lib").click(); };
    if(this.o.miniature) v.querySelectorAll("[data-i]").forEach(async i => { i.src = await this.o.miniature(i.dataset.i); }); v.querySelector(".vig").onclick = e => { const b = e.target.closest("[data-s]"); if(b){ this.env("projeter", this.V.splash === b.dataset.s ? "" : b.dataset.s); v.ferme(); } }; }
}
Object.assign(racine.J12, { Pilote, esc, duree, toast, fenetre, reduire, eveil });
})(self);
