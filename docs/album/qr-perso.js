/* 📲 QR personnel du photobooth : une fois la photo acceptée, un QR s'affiche dans un coin de l'écran, sans arrêter le photobooth.
   L'invité le scanne avec son téléphone et ouvre SA photo (page /p/). Un toucher l'agrandit ; il disparaît à la photo suivante ou après 45 s.
   Le QR ne dépend pas du serveur : il contient l'album et l'heure de la photo (reprise dans le nom du fichier). Il est donc prêt tout de suite, même avant la fin de l'envoi ;
   la page /p/ attend la photo si besoin. Adresse volontairement très courte : moins de carrés, lecture plus facile sur un petit écran. */
window.PBQR = (() => {
  const $ = x => document.getElementById(x), DUREE = 45000;
  let P = null, tm = 0;   // P : photo à proposer { le, u, c, tk, vu }
  const css = () => { if($("qpcss")) return; document.head.insertAdjacentHTML("beforeend", `<style id="qpcss">
    #pbm .qpc{position:absolute;left:8px;bottom:8px;z-index:1;display:flex;align-items:center;background:#fff;color:#111;border-radius:16px;box-shadow:0 6px 24px rgba(0,0,0,.5);max-width:calc(100% - 16px);box-sizing:border-box}
    #pbm .qpc .ou{display:flex;align-items:center;gap:4px;border:0;background:none;color:inherit;font:400 16px/1.25 Jost,system-ui,sans-serif;text-align:left;padding:0 0 0 2px;cursor:pointer} #pbm .qpc svg{display:block;width:136px;height:136px;flex:none;border-radius:16px}
    #pbm .qpc b{display:block;font-size:19px;font-weight:500;line-height:1.15;margin-bottom:4px} #pbm .qpc .fe{align-self:flex-start;flex:none;width:44px;height:44px;border:0;background:none;color:#111;font-size:18px;cursor:pointer}
    #pbm .qpc.haut{bottom:66px}   /* au-dessus de la case « Enchaîner » */
    #pbm .qpg{position:absolute;inset:0;z-index:5;background:#0d0e0e;display:flex;align-items:center;justify-content:center;gap:clamp(14px,3vw,40px);box-sizing:border-box;padding:max(12px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left))}
    #pbm .qpg .ph{flex:0 1 auto;min-width:0;min-height:0;max-width:44%;max-height:100%;object-fit:contain;border-radius:12px}
    #pbm .qpg .dr{flex:none;display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center} #pbm .qpg .q{background:#fff;border-radius:18px;overflow:hidden;width:min(42vw,62vh,420px)} #pbm .qpg svg{display:block;width:100%;height:auto}
    #pbm .qpg h2{font:500 26px/1.2 Jost,system-ui,sans-serif;margin:0} #pbm .qpg p{margin:0;font-size:17px;max-width:24em} #pbm .qpg .b{background:#fff;color:#111;font-weight:500;font-size:19px;min-height:54px;padding:8px 26px}
    @media (orientation:portrait){#pbm .qpg{flex-direction:column} #pbm .qpg .ph{max-width:100%;flex:0 1 38%} #pbm .qpg .q{width:min(72vw,40vh,440px)}}
    @media (min-width:700px) and (min-height:600px){#pbm .qpc svg{width:210px;height:210px} #pbm .qpc .ou{font-size:19px} #pbm .qpc b{font-size:24px}}
    /* téléphone en paysage : le texte passe sous le QR (la carte reste étroite), et en grand le bouton passe à côté */
    @media (orientation:landscape) and (max-height:430px){#pbm .qpc .ou{flex-direction:column;gap:0;padding:0 0 6px;text-align:center;font-size:14px} #pbm .qpc b{font-size:16px;margin:0} #pbm .qpc svg{width:140px;height:140px} #pbm .qpc .ex{display:none}
      #pbm .qpc .fe{position:absolute;left:100%;top:0;margin-left:4px;border-radius:50%;background:rgba(0,0,0,.65);color:#fff}
      #pbm .qpg .ph{max-width:32%} #pbm .qpg .dr{display:grid;grid-template-columns:auto minmax(0,220px);column-gap:18px;row-gap:8px;align-content:center;text-align:left;justify-items:start} #pbm .qpg .q{grid-row:1/4;width:min(34vw,82vh)} #pbm .qpg h2{font-size:21px;align-self:end} #pbm .qpg p{font-size:15px} #pbm .qpg .b{min-height:48px;font-size:17px;padding:6px 20px;align-self:start}}
  </style>`); };
  const lien = (album, le) => "https://alexisevenementiel.fr/p/?" + album + "." + le.toString(36);
  /* correction « L » : assez pour un écran net, et des carrés plus gros */
  const svg = t => { const q = qrcode(0, "L"); q.addData(t, "Byte"); q.make(); return q.createSvgTag({ cellSize: 4, margin: 12, scalable: true }); };
  const oublie = () => { P = null; clearTimeout(tm); document.querySelectorAll("#pbm .qpc").forEach(x => x.remove()); };
  /* la photo vient d'être acceptée */
  const nouvelle = h => { oublie(); P = h; h.vu = 0; };
  /* sur l'écran de prise de vue ; o : { album, horsLigne(h), haut } */
  function coin(S, o){ clearTimeout(tm); S.querySelectorAll(".qpc").forEach(x => x.remove()); if(!P || !window.qrcode) return; const h = P;
    h.vu = h.vu || Date.now(); const reste = DUREE - (Date.now() - h.vu); if(reste < 2000) return oublie();
    css(); const d = document.createElement("div"); d.className = "qpc" + (o.haut ? " haut" : ""); let s; try{ s = svg(lien(o.album, h.le)); }catch(e){ return; }
    d.innerHTML = `<button type="button" class="ou" aria-label="Agrandir le QR code de votre photo">${s}<span><b>Votre photo</b>Scannez-moi<span class="ex"> avec votre téléphone</span></span></button><button type="button" class="fe" aria-label="Fermer le QR code">✕</button>`;
    d.querySelector(".fe").onclick = oublie; d.querySelector(".ou").onclick = () => grand(h, o); S.appendChild(d); tm = setTimeout(oublie, reste); }
  /* en grand, avec la photo ; retour seul après 40 s */
  function grand(h, o){ const m = $("pbm"); if(!m || !window.qrcode) return; css(); const g = document.createElement("div"); let f = 0; g.className = "qpg"; g.setAttribute("role", "dialog"); g.setAttribute("aria-label", "QR code de votre photo");
    const ko = o.horsLigne(h);
    g.innerHTML = `<img class="ph" src="${h.c.toDataURL("image/jpeg", .8)}" alt="Votre photo"><div class="dr"><div class="q">${svg(lien(o.album, h.le))}</div><h2>📲 Emportez votre photo</h2><p>${ko ? "Scannez avec l'appareil photo de votre téléphone. Le réseau est coupé ici : la photo s'affichera dès qu'il revient." : "Scannez avec l'appareil photo de votre téléphone."}</p><button type="button" class="b">📸 Retour</button></div>`;
    const fin = () => { clearTimeout(f); g.remove(); if(o.fin) o.fin(); }; f = setTimeout(fin, 40000); g.querySelector(".b").onclick = fin; m.appendChild(g); }
  return { nouvelle, coin, grand, oublie, lien };
})();
