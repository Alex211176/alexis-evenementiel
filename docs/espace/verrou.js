/* 🔒 Photobooth de l'iPad laissé aux convives (Alexis seul). Deux liens :
   PBVERROU.ouvrir(E, j) : celui d'un événement (page invités ouverte droit dans le photobooth, pb=1, sans bouton Quitter, verrou=1) ;
   PBVERROU.unique(E)    : le même pour tous les événements (/booth/?c=clé secrète), qui ouvre celui dont le créneau est en cours.
   À ouvrir sur l'iPad (QR ou lien copié), puis Partager › Sur l'écran d'accueil : l'icône s'ouvre sans onglets ni barre d'adresse. */
window.PBVERROU = (() => {
  const SITE = "https://alexisevenementiel.fr";
  const script = (src, ok) => ok() ? Promise.resolve() : new Promise((oui, non) => { const s = document.createElement("script"); s.src = src; s.onload = oui; s.onerror = non; document.head.appendChild(s); });
  /* prepare() → { u, avant (HTML), note, court } */
  async function fenetre(E, titre, sous, prepare){
    const d = document.createElement("dialog"); d.setAttribute("aria-labelledby", "pvT");
    d.style.cssText = "border:0;padding:0;background:none;color:var(--ink);width:min(460px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow:auto";
    d.innerHTML = `<div class="card priv" style="margin:0"><h2 id="pvT" style="margin-bottom:2px">${titre}</h2><small style="display:block;color:var(--soft)">${sous}</small>
      <div id="pvB" style="margin-top:12px"><small style="color:var(--soft)">Chargement…</small></div>
      <button class="btn" id="pvX" style="width:100%;margin-top:14px">Fermer</button></div>`;
    document.body.appendChild(d); d.addEventListener("close", () => d.remove()); d.addEventListener("click", e => { if(e.target === d) d.close(); });
    const q = id => d.querySelector("#" + id); q("pvX").onclick = () => d.close(); d.showModal();
    try{
      const { u, avant, note, court } = await prepare(); if(!q("pvB")) return;
      q("pvB").innerHTML = `${avant || ""}
        <div id="pvQ" style="background:#fff;border-radius:14px;padding:16px;width:min(230px,60vw);aspect-ratio:1;margin:0 auto;box-sizing:border-box"></div>
        <p style="text-align:center;margin:8px 0 12px;font-size:14px;color:var(--soft)">Scanne-le avec l'appareil photo de l'iPad</p>
        <div class="row" style="justify-content:center"><button class="btn pri" id="pvC">Copier le lien</button><a class="btn" id="pvO" href="${E.esc(u)}" target="_blank" rel="noopener">Ouvrir ici</a></div>
        <ol style="margin:14px 0 0;padding-left:20px;font-size:15px;line-height:1.45">
          <li>Sur l'iPad, dans Safari : <b style="font-weight:500">Partager</b> › <b style="font-weight:500">Sur l'écran d'accueil</b> (laisse « Ouvrir comme app web » activé).</li>
          <li>Ouvre la nouvelle icône et autorise la caméra.</li>
          <li>Active l'<b style="font-weight:500">Accès guidé</b> (triple clic) : sans lui, on peut encore revenir à l'écran d'accueil de l'iPad.</li></ol>
        <p style="margin:10px 0 0;font-size:14px;color:var(--soft)">Pour en sortir : arrête l'Accès guidé, puis appuie 3 secondes dans le coin en haut à gauche. ${note}</p>`;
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
  const ouvrir = (E, j) => fenetre(E, "📸 Lien photobooth verrouillé", E.esc((j.fiche || {}).titre || "") + " · pour l'iPad laissé aux convives, sans bouton Quitter", async () => {
    const [r, t, b] = await Promise.all([E.call({ action: "guestlink", album: E.G, pw: E.pw }), E.call({ action: "tpllist", album: E.G, pw: E.pw }).catch(() => null), E.call({ action: "boothlink", pw: E.pw }).catch(() => null)]);   // ap : l'appareil qui ouvre ce lien est un de ceux d'Alexis (tirages illimités)
    if(!r.ok) throw new Error(r.error);
    const vide = t && t.ok && !(t.tpl || []).some(x => x.slots && x.slots.length);
    return { u: SITE + "/album/envoi.html?g=" + encodeURIComponent(E.G) + "&k=" + encodeURIComponent(r.k) + "&pb=1&verrou=1" + (b && b.ap ? "&ap=" + b.ap : ""), court: 1,
      avant: vide ? alerte("Aucun fond photobooth dans cet événement : le photobooth ne s'ouvrira pas tant que tu n'en as pas importé un (Photobooth › Les fonds de la soirée).") : "",
      note: "Lien propre à cet événement ; un « Nouveau lien » invités l'annule. Le lien unique, valable pour tous, est dans « Mes événements »." }; });
  const unique = E => fenetre(E, "📸 Photobooth : lien unique", "Le même pour tous : l'icône ouvre l'événement en cours, ou te laisse choisir parmi ceux à venir", async () => {
    const r = await E.call({ action: "boothlink", pw: E.pw }); if(!r.ok) throw new Error(r.error || "script à mettre à jour");
    const p = r.prochain;
    return { u: SITE + "/booth/?c=" + r.c, court: 0,
      avant: r.titre ? `<p style="margin:0 0 12px;color:var(--ok)">● En ce moment : ${E.esc(r.titre)}</p>` : p ? `<p style="margin:0 0 12px">Prochain : <b style="font-weight:500">${E.esc(p.titre || "événement")}</b>, à partir de ${E.esc(quand(p.from))}</p>`
        : alerte("Aucun créneau à venir : il faudra choisir l'événement dans la liste. Pour l'ouvrir tout seul, enregistre Du / Au dans l'événement (⚙️ Codes et accès › Code animation)."),
      note: "Garde ce lien pour toi : il ouvre l'événement en cours sans code." }; });
  return { ouvrir, unique };
})();
