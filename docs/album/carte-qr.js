/* 🎟 Carte QR des invités, la même partout (galerie, QR en grand, écran en direct, révélation, affiche) : le texte, le QR, le nom et la date de l'événement.
   Modèle validé par Alexis : carte blanche à découper (54 × 62 mm). Pour changer le texte partout : TEXTE ci-dessous.
   Balises propres à la carte (cq-…) : les styles header, footer… des pages ne la déforment pas. Tout est proportionnel à la largeur de la carte ; les polices sont hébergées ici pour que l'écran en direct les garde hors ligne. */
window.CARTEQR = (() => {
  const TEXTE = "Votre soirée\nest cachée ici\u00a0!!!";
  const esc = s => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const st = document.createElement("style");
  st.textContent = `@font-face{font-family:"Carte titre";src:url(/album/polices/carte-titre.woff2) format("woff2");font-weight:600;font-display:swap}
@font-face{font-family:"Carte texte";src:url(/album/polices/carte-texte.woff2) format("woff2");font-weight:400;font-display:swap}
.cqr{display:block;box-sizing:border-box;width:100%;container-type:inline-size;background:#fff;color:#111;text-align:center}
.cqr cq-carte{display:flex;flex-direction:column;align-items:center;padding:4.5cqw 3cqw 5cqw}
.cqr cq-haut{display:block;font:600 12.4cqw/.95 "Carte titre","Cormorant Garamond",Georgia,serif;white-space:pre-line;letter-spacing:0}
.cqr cq-code{display:block;width:77.8cqw;aspect-ratio:1;margin:0;background:#fff}
.cqr cq-code svg{display:block;width:100%;height:100%}
.cqr cq-bas{display:block;font:400 4.55cqw/1.3 "Carte texte",Jost,system-ui,sans-serif;color:#8a6414;max-width:94cqw;text-wrap:balance;letter-spacing:0}`;
  document.head.appendChild(st);
  /* mode « Alphanumeric » pour les liens courts en majuscules (QR plus simple, lisible de plus loin) ; marge blanche de 3 modules comprise */
  const svg = (texte, court) => { const q = qrcode(0, "M"); q.addData(texte, court ? "Alphanumeric" : "Byte"); q.make(); return q.createSvgTag({ cellSize: 4, margin: 12, scalable: true }); };
  const pied = (titre, date) => [titre, date].filter(Boolean).join(" · ");
  const html = (qr, bas, texte) => `<section class="cqr"><cq-carte><cq-haut>${esc(texte === undefined ? TEXTE : texte)}</cq-haut><cq-code role="img" aria-label="QR code de la page des invités">${qr}</cq-code><cq-bas>${esc(bas)}</cq-bas></cq-carte></section>`;
  return { TEXTE, svg, pied, html };
})();
