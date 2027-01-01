/* 🔒 Photobooth sur les appareils d'Alexis : iPhone ou iPad, autant qu'il veut (Alexis seul). Deux liens :
   PBVERROU.ouvrir(E, j) : celui d'un événement (page invités ouverte droit dans le photobooth, pb=1, sans bouton Quitter, verrou=1) ;
   PBVERROU.unique(E)    : le même pour tous les événements (/booth/?c=clé secrète), qui ouvre celui dont le créneau est en cours.
   unique() montre aussi les appareils déjà reconnus et, pour chacun, l'interrupteur du changement de fond (en test).
   À ouvrir sur l'appareil (QR ou lien copié), puis Partager › Sur l'écran d'accueil : l'icône s'ouvre sans onglets ni barre d'adresse. */
window.PBVERROU = (() => {
  const SITE = "https://alexisevenementiel.fr";
  const script = (src, ok) => ok() ? Promise.resolve() : new Promise((oui, non) => { const s = document.createElement("script"); s.src = src; s.onload = oui; s.onerror = non; document.head.appendChild(s); });
  /* prepare() → { u, avant (HTML), note, court, pret(q) } */
  async function fenetre(E, titre, sous, prepare){
    const d = document.createElement("dialog"); d.setAttribute("aria-labelledby", "pvT");
    d.style.cssText = "border:0;padding:0;background:none;color:var(--ink);width:min(460px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow:auto";
    d.innerHTML = `<div class="card priv" style="margin:0"><h2 id="pvT" style="margin-bottom:2px">${titre}</h2><small style="display:block;color:var(--soft)">${sous}</small>
      <div id="pvB" style="margin-top:12px"><small style="color:var(--soft)">Chargement…</small></div>
      <button class="btn" id="pvX" style="width:100%;margin-top:14px">Fermer</button></div>`;
    document.body.appendChild(d); d.addEventListener("close", () => d.remove()); d.addEventListener("click", e => { if(e.target === d) d.close(); });
    const q = id => d.querySelector("#" + id); q("pvX").onclick = () => d.close(); d.showModal();
    try{
      const { u, avant, note, court, pret } = await prepare(); if(!q("pvB")) return;
      q("pvB").innerHTML = `${avant || ""}
        <div id="pvQ" style="background:#fff;border-radius:14px;padding:16px;width:min(230px,60vw);aspect-ratio:1;margin:0 auto;box-sizing:border-box"></div>
        <p style="text-align:center;margin:8px 0 12px;font-size:14px;color:var(--soft)">Scanne-le avec l'iPhone ou l'iPad à utiliser</p>
        <div class="row" style="justify-content:center"><button class="btn pri" id="pvC">Copier le lien</button><a class="btn" id="pvO" href="${E.esc(u)}" target="_blank" rel="noopener">Ouvrir ici</a></div>
        <ol style="margin:14px 0 0;padding-left:20px;font-size:15px;line-height:1.45">
          <li>Sur cet appareil, dans Safari : <b style="font-weight:500">Partager</b> › <b style="font-weight:500">Sur l'écran d'accueil</b> (laisse « Ouvrir comme app web » activé).</li>
          <li>Ouvre la nouvelle icône et autorise la caméra.</li>
          <li>Active l'<b style="font-weight:500">Accès guidé</b> (triple clic) : sans lui, on peut encore revenir à l'écran d'accueil.</li></ol>
        <p style="margin:10px 0 0;font-size:14px;color:var(--soft)">Pour en sortir : arrête l'Accès guidé, puis appuie 3 secondes dans le coin en haut à gauche. ${note}</p>`;
      if(pret) pret(q);
      q("pvC").onclick = () => navigator.clipboard.writeText(u).then(() => { q("pvC").textContent = "✓ Lien copié"; }).catch(() => prompt("Copie ce lien :", u));
      try{
        await Promise.all([script("https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js", () => window.qrcode), court && script("/court.js?v=1", () => window.COURT).catch(() => {})]);
        const c = court && window.COURT ? await COURT(u) : { qr: u }, k = qrcode(0, "M"); k.addData(c.qr, c.qr === u ? "Byte" : "Alphanumeric"); k.make();
        if(q("pvQ")){ q("pvQ").innerHTML = k.createSvgTag({ cellSize: 8, margin: 0, scalable: true }); const s = q("pvQ").firstElementChild; s.style.cssText = "display:block;width:100%;height:100%"; s.setAttribute("role", "img"); s.setAttribute("aria-label", "QR code du lien photobooth"); }
      }catch(e){ const b = q("pvQ"); if(b) b.outerHTML = '<p style="text-align:center;color:var(--warn);margin:0">QR code indisponible sans connexion : copie le lien.</p>'; }
    }catch(e){ if(q("pvB")) q("pvB").innerHTML = `<p style="color:var(--warn);margin:0">Lien introuvable (${E.esc(e.message)}). Réessaie.</p>`; }
  }
  const alerte = t => `<p style="margin:0 0 12px;color:var(--warn)">⚠️ ${t}</p>`;
  const quand = iso => new Date(iso).toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const ouvrir = (E, j) => fenetre(E, "📸 Lien photobooth verrouillé", E.esc((j.fiche || {}).titre || "") + " · pour l'appareil laissé aux convives, sans bouton Quitter", async () => {
    const [r, t, b] = await Promise.all([E.call({ action: "guestlink", album: E.G, pw: E.pw }), E.call({ action: "tpllist", album: E.G, pw: E.pw }).catch(() => null), E.call({ action: "boothlink", pw: E.pw }).catch(() => null)]);   // ap : l'appareil qui ouvre ce lien est un de ceux d'Alexis (tirages illimités)
    if(!r.ok) throw new Error(r.error);
    const vide = t && t.ok && !(t.tpl || []).some(x => x.slots && x.slots.length);
    return { u: SITE + "/album/envoi.html?g=" + encodeURIComponent(E.G) + "&k=" + encodeURIComponent(r.k) + "&pb=1&verrou=1" + (b && b.ap ? "&ap=" + b.ap : ""), court: 1,
      avant: vide ? alerte("Aucun fond photobooth dans cet événement : le photobooth ne s'ouvrira pas tant que tu n'en as pas importé un (Photobooth › Les fonds de la soirée).") : "",
      note: "Lien propre à cet événement ; un « Nouveau lien » invités l'annule. Le lien unique, valable pour tous, est dans « Mes événements »." }; });
  /* lien direct, pour essayer tout de suite un cadre (bouton Quitter présent) : lien(E) → adresse */
  const lien = async E => { const [r, b] = await Promise.all([E.call({ action: "guestlink", album: E.G, pw: E.pw }), E.call({ action: "boothlink", pw: E.pw }).catch(() => null)]); if(!r.ok) throw new Error(r.error); return SITE + "/album/envoi.html?g=" + encodeURIComponent(E.G) + "&k=" + encodeURIComponent(r.k) + "&pb=1" + (b && b.ap ? "&ap=" + b.ap : ""); };
  /* 📱 les appareils reconnus : renommer, oublier, et 🏞 changement de fond visible ou non sur chacun */
  function appareils(E, z, L){
    let dit = "";   // affiché ici : un message de la page serait caché par la fenêtre
    const fait = async (b, x, ok) => { b.disabled = true; try{ const r = await E.call(Object.assign({ action: "boothapp", pw: E.pw }, x)); if(!r.ok) throw new Error(r.error); L = r.apps; dit = ok || ""; }catch(e){ dit = "⚠️ Non enregistré (" + e.message + ")"; } if(z.isConnected) dessine(); };
    const rond = "flex:none;width:44px;height:44px;padding:0;display:inline-flex;align-items:center;justify-content:center";
    const dessine = () => { z.innerHTML = `<h3 style="margin:0 0 4px;font-size:18px">Appareils reconnus</h3>` + (L.length ? L.map(a => `<div style="padding:10px 0;border-bottom:1px solid var(--line,rgba(128,128,128,.3))">
        <div style="display:flex;gap:8px;align-items:center"><div style="flex:1;min-width:0;overflow-wrap:anywhere"><b style="font-weight:500">${E.esc(a.nom)}</b><small style="display:block;color:var(--soft)">${E.esc(a.t === "Appareil" ? "" : a.t + " · ")}depuis le ${E.esc(String(a.le).slice(8, 10) + "/" + String(a.le).slice(5, 7))}</small></div>
          <button type="button" class="btn" data-an="${E.esc(a.id)}" aria-label="Renommer ${E.esc(a.nom)}" style="${rond}">✏️</button><button type="button" class="btn" data-ao="${E.esc(a.id)}" aria-label="Oublier ${E.esc(a.nom)}" style="${rond}">🗑</button></div>
        <label style="display:flex;gap:10px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" data-af="${E.esc(a.id)}" ${a.fond ? "checked" : ""} style="flex:none;width:22px;height:22px"><span>🏞 Changement de fond</span></label>${a.sansqr == null ? "" : `<label style="display:flex;gap:10px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" data-aq="${E.esc(a.id)}" ${a.sansqr ? "" : "checked"} style="flex:none;width:22px;height:22px"><span>📱 QR du déclencheur en attente (cube)</span></label>`}</div>`).join("")
        + `<p style="margin:8px 0 0;font-size:14px;color:var(--soft)">Coché : le bouton « 🏞 Fond » apparaît après la photo, sur cet appareil, pour tous les événements. Pour l'ouvrir à toute une soirée : l'événement › Photobooth › Animations du photobooth ; tes clients peuvent le faire aussi.</p>`
        : `<p style="margin:0;color:var(--soft)">Aucun pour l'instant. Ouvre le photobooth avec ton icône, puis reviens ici : l'appareil apparaît tout seul.</p>`) + `<p role="status" style="margin:8px 0 0;font-size:15px">${E.esc(dit)}</p>`;
      const de = id => L.find(a => a.id === id);
      z.querySelectorAll("[data-af]").forEach(b => b.onchange = () => fait(b, { id: b.dataset.af, fond: b.checked }, b.checked ? "🏞 Fond visible sur " + de(b.dataset.af).nom : "🏞 Fond masqué"));
      z.querySelectorAll("[data-aq]").forEach(b => b.onchange = () => fait(b, { id: b.dataset.aq, qr: b.checked }, (b.checked ? "📱 QR affiché sur " : "📱 QR masqué sur ") + de(b.dataset.aq).nom));
      z.querySelectorAll("[data-an]").forEach(b => b.onclick = () => { const n = prompt("Nom de l'appareil :", de(b.dataset.an).nom); if(n && n.trim()) fait(b, { id: b.dataset.an, nom: n }); });
      z.querySelectorAll("[data-ao]").forEach(b => b.onclick = () => { if(confirm("Oublier « " + de(b.dataset.ao).nom + " » ? Il sera de nouveau reconnu si tu rouvres le photobooth avec ton icône.")) fait(b, { id: b.dataset.ao, oubli: 1 }); }); };
    dessine(); }
  const unique = E => fenetre(E, "📸 Mes appareils Photobooth", "iPhone et iPad, autant que tu veux : un seul lien, qui ouvre l'événement en cours ou te laisse choisir parmi ceux à venir", async () => {
    const r = await E.call({ action: "boothlink", pw: E.pw }); if(!r.ok) throw new Error(r.error || "script à mettre à jour");
    const p = r.prochain;
    return { u: SITE + "/booth/?c=" + r.c, court: 0,
      avant: (r.titre ? `<p style="margin:0 0 12px;color:var(--ok)">● En ce moment : ${E.esc(r.titre)}</p>` : p ? `<p style="margin:0 0 12px">Prochain : <b style="font-weight:500">${E.esc(p.titre || "événement")}</b>, à partir de ${E.esc(quand(p.from))}</p>`
        : alerte("Aucun créneau à venir : il faudra choisir l'événement dans la liste. Pour l'ouvrir tout seul, enregistre Du / Au dans l'événement (⚙️ Codes et accès › Code animation).")) + (r.apps ? '<div id="pvA"></div>' : "") + (r.tel ? `<h3 style="margin:16px 0 4px;font-size:18px">📱 Déclencheur sur téléphone</h3><p style="margin:0 0 10px;font-size:15px;color:var(--soft)">Un QR à afficher près du cube, le même pour tous les événements : n'importe quel téléphone qui le scanne prend la photo sur ton photobooth ouvert.</p><div class="row"><a class="btn pri" href="/tel/affiche.html?c=${E.esc(r.tel)}" target="_blank" rel="noopener">🖨 L'affiche du QR</a><a class="btn" href="/tel/?c=${E.esc(r.tel)}" target="_blank" rel="noopener">Essayer ici</a></div>` : "") + '<h3 style="margin:16px 0 10px;font-size:18px">Ajouter un appareil</h3>',
      pret: q => r.apps && appareils(E, q("pvA"), r.apps),
      note: "Garde ce lien pour toi : il ouvre l'événement en cours sans code." }; });
  return { ouvrir, unique, lien };
})();
