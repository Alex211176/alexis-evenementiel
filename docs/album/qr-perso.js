/* 📤 Partager la photo du photobooth : tout est réuni derrière un seul bouton, à la demande (écran du résultat, et photo revue par la miniature). Rien ne s'affiche tout seul.
   Le panneau contient, selon les réglages de l'événement (photobooth-plus.js : qr, airdrop) :
   - 📲 le QR personnel : l'invité le scanne et ouvre SA photo (page /p/). Il contient l'album et l'heure de la photo (reprise dans le nom du fichier) : prêt tout de suite, même avant la fin de l'envoi ;
     la page /p/ attend la photo si besoin. Adresse volontairement très courte : moins de carrés, lecture plus facile sur un petit écran ;
   - 📡 AirDrop (iPhone et iPad seulement) : le menu de partage, avec la photo déjà prête ; marche sans aucun réseau ;
   - 📥 Enregistrer dans la galerie (jamais sur un photobooth verrouillé). */
window.PBQR = (() => {
  const $ = x => document.getElementById(x);
  /* AirDrop n'existe que chez Apple */
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const partage = f => { try{ return !!navigator.canShare && navigator.canShare({ files: [f || new File(["x"], "x.jpg", { type: "image/jpeg" })] }); }catch(e){ return false; } };
  /* o : { album, qr, air, save, horsLigne(h), fin(garde) } ; offre : ce que cet appareil peut vraiment proposer */
  const offre = o => ({ qr: !!o.qr && !!window.qrcode, air: !!o.air && apple && partage(), save: !!o.save }), utile = o => { const x = offre(o); return x.qr || x.air || x.save; };
  const css = () => { if($("qpcss")) return; document.head.insertAdjacentHTML("beforeend", `<style id="qpcss">
    #pbm .qpg{position:absolute;inset:0;z-index:5;background:#0d0e0e;display:flex;align-items:center;justify-content:center;gap:clamp(14px,3vw,40px);box-sizing:border-box;padding:max(12px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left))}
    #pbm .qpg .ph{flex:0 1 auto;min-width:0;min-height:0;max-width:44%;max-height:100%;object-fit:contain;border-radius:12px}
    #pbm .qpg .dr{flex:none;display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center} #pbm .qpg .q{background:#fff;border-radius:18px;overflow:hidden;width:min(42vw,56vh,420px)} #pbm .qpg svg{display:block;width:100%;height:auto}
    #pbm .qpg h2{font:500 26px/1.2 Jost,system-ui,sans-serif;margin:0} #pbm .qpg p{margin:0;font-size:17px;max-width:24em} #pbm .qpg p span{display:block;margin-top:4px}
    #pbm .qpg .bs{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;max-width:460px} #pbm .qpg .b{min-height:54px;font-size:18px;padding:6px 20px} #pbm .qpg .ad{background:#0a62d0;border-color:#0a62d0;color:#fff;font-weight:500} #pbm .qpg .re{background:#fff;color:#111;font-weight:500} #pbm .qpg .b:disabled{opacity:.5} #pbm .qpg .b:focus-visible{outline:3px solid #e8c46a;outline-offset:2px}
    @media (orientation:portrait){#pbm .qpg{flex-direction:column} #pbm .qpg .ph{max-width:100%;flex:0 1 34%} #pbm .qpg.sq .ph{flex-basis:60%} #pbm .qpg .q{width:min(68vw,36vh,440px)}}
    /* téléphone debout : les boutons sur une seule ligne, la photo garde sa place */
    @media (orientation:portrait) and (max-width:500px){#pbm .qpg p{font-size:16px;text-wrap:balance} #pbm .qpg .bs{flex-wrap:nowrap;gap:8px} #pbm .qpg .b{min-height:52px;font-size:16px;padding:4px 12px;white-space:nowrap} #pbm .qpg .lg{display:none}}
    /* téléphone en paysage : photo, QR, puis texte et boutons */
    @media (orientation:landscape) and (max-height:430px){#pbm .qpg{gap:18px} #pbm .qpg .ph{max-width:26%} #pbm .qpg.sq .ph{max-width:55%} #pbm .qpg .dr{display:grid;grid-template-columns:auto minmax(0,262px);column-gap:18px;row-gap:8px;align-content:center;text-align:left;justify-items:start} #pbm .qpg.sq .dr{display:flex;align-items:flex-start;max-width:280px} #pbm .qpg .q{grid-row:1/4;width:min(30vw,78vh)}
      #pbm .qpg h2{font-size:19px;align-self:end} #pbm .qpg p{font-size:15px;line-height:1.25} #pbm .qpg .bs{justify-content:flex-start;gap:8px;align-self:start} #pbm .qpg .b{min-height:44px;font-size:15px;padding:4px 13px;white-space:nowrap} #pbm .qpg .lg{display:none}}
  </style>`); };
  const lien = (album, le) => "https://alexisevenementiel.fr/p/?" + album + "." + le.toString(36);
  /* correction « L » : assez pour un écran net, et des carrés plus gros */
  const svg = t => { const q = qrcode(0, "L"); q.addData(t, "Byte"); q.make(); return q.createSvgTag({ cellSize: 4, margin: 12, scalable: true }); };
  /* h : la photo { c (canvas), le, tk } ; retour seul après 40 s, jamais pendant que le menu de partage est ouvert */
  function ouvrir(h, o){ const m = $("pbm"), x = offre(o); if(!m) return; css(); m.querySelectorAll(".qpg").forEach(e => e.remove());
    const g = document.createElement("div"); let tm = 0, part = 0, garde = false; g.className = "qpg" + (x.qr ? "" : " sq"); g.setAttribute("role", "dialog"); g.setAttribute("aria-label", "Partager votre photo");
    g.innerHTML = `<img class="ph" src="${h.c.toDataURL("image/jpeg", .8)}" alt="Votre photo"><div class="dr">${x.qr ? `<div class="q">${svg(lien(o.album, h.le))}</div>` : ""}<h2>Emportez votre photo</h2><p>${x.qr ? "Scannez avec l'appareil photo de votre téléphone." + (o.horsLigne(h) ? " Le réseau est coupé ici : elle s'affichera dès qu'il revient." : "") : ""}${x.air ? "<span>AirDrop : réglez votre iPhone sur «\u00a0Tout le monde\u00a0».</span>" : ""}</p>
      <div class="bs">${x.air ? `<button type="button" class="b ad" disabled>📡 AirDrop</button>` : ""}${x.save ? `<button type="button" class="b sv" disabled>📥 Enregistrer<span class="lg"> dans la galerie</span></button>` : ""}<button type="button" class="b re">📸 Retour</button></div></div>`;
    const fin = () => { clearTimeout(tm); if(!g.isConnected) return; g.remove(); o.fin(garde); }, compte = s => { clearTimeout(tm); tm = setTimeout(fin, s * 1000); }; g.querySelector(".re").onclick = fin; m.appendChild(g); compte(40);
    /* fichier préparé d'avance : l'iPad refuse un partage qui se fait attendre après le toucher */
    const B = [...g.querySelectorAll(".ad,.sv")]; if(!B.length) return; h.c.toBlob(bl => { if(!bl) return; const f = new File([bl], "photobooth-" + h.le + ".jpg", { type: "image/jpeg" });
      B.forEach(b => { b.disabled = false; b.onclick = async () => { if(part) return; part = 1; clearTimeout(tm);
        try{ if(partage(f)) await navigator.share({ files: [f] }); else { const a = document.createElement("a"), u = URL.createObjectURL(bl); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); } garde = true; }catch(e){}
        part = 0; if(g.isConnected) compte(20); }; }); }, "image/jpeg", .92); }
  return { utile, ouvrir, lien };
})();
