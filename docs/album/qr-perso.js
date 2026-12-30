/* 📲 QR personnel du photobooth : une fois la photo acceptée, un QR s'affiche dans un coin de l'écran, sans arrêter le photobooth.
   L'invité le scanne avec son téléphone et ouvre SA photo (page /p/). Un toucher l'agrandit ; il disparaît à la photo suivante ou après 45 s.
   Le QR ne dépend pas du serveur : il contient l'album et l'heure de la photo (reprise dans le nom du fichier). Il est donc prêt tout de suite, même avant la fin de l'envoi ;
   📡 AirDrop à côté du QR (iPhone et iPad seulement) : ouvre le menu de partage avec la photo déjà prête ; marche sans aucun réseau. Réglé par événement (photobooth-plus.js : qr, airdrop).
   la page /p/ attend la photo si besoin. Adresse volontairement très courte : moins de carrés, lecture plus facile sur un petit écran. */
window.PBQR = (() => {
  const $ = x => document.getElementById(x), DUREE = 45000;
  let P = null, tm = 0;   // P : photo à proposer { le, u, c, tk, vu }
  /* AirDrop n'existe que chez Apple ; le fichier est préparé d'avance, l'iPad refuse un partage qui se fait attendre après le toucher */
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const peut = o => { try{ return !!o.air && apple && !!navigator.canShare && navigator.canShare({ files: [new File(["x"], "x.jpg", { type: "image/jpeg" })] }); }catch(e){ return false; } };
  const AIR = `<button type="button" class="ad" disabled>📡 AirDrop</button>`;
  /* debut / fin : la carte ne s'efface pas pendant que le menu de partage est ouvert */
  function airdrop(b, h, debut, fin){ let f = null, part = 0; h.c.toBlob(bl => { if(!bl) return; f = new File([bl], "photobooth-" + h.le + ".jpg", { type: "image/jpeg" }); b.disabled = false; }, "image/jpeg", .92);
    b.onclick = async () => { if(!f || part) return; part = 1; debut(); try{ await navigator.share({ files: [f] }); }catch(e){} part = 0; fin(); }; }
  const css = () => { if($("qpcss")) return; document.head.insertAdjacentHTML("beforeend", `<style id="qpcss">
    #pbm .qpc{position:absolute;left:8px;bottom:8px;z-index:1;display:grid;grid-template-columns:auto minmax(0,1fr) auto;grid-template-rows:1fr auto;align-items:center;background:#fff;color:#111;border-radius:16px;box-shadow:0 6px 24px rgba(0,0,0,.5);max-width:calc(100% - 16px);box-sizing:border-box}
    #pbm .qpc .ou{grid-row:1/3;border:0;background:none;padding:0;line-height:0;cursor:pointer} #pbm .qpc svg{display:block;width:136px;height:136px;border-radius:16px} #pbm .qpc .im{display:block;height:96px;width:auto;max-width:120px;object-fit:contain;margin:10px;border-radius:8px}
    #pbm .qpc .tx{grid-row:1/3;font:400 16px/1.25 Jost,system-ui,sans-serif;text-align:left;padding:0 0 0 4px;cursor:pointer} #pbm .qpc b{display:block;font-size:19px;font-weight:500;line-height:1.15;margin-bottom:4px} #pbm .qpc .fe{grid-column:3;grid-row:1;align-self:start;width:44px;height:44px;border:0;background:none;color:#111;font-size:18px;cursor:pointer}
    #pbm .qpc.av .tx{grid-row:1;padding-top:8px} #pbm .qpc .ad{grid-column:2/4;grid-row:2;justify-self:start;margin:6px 12px 10px 2px}
    #pbm .ad{min-height:46px;padding:4px 16px;border:0;border-radius:99px;background:#0a62d0;color:#fff;font:500 17px/1.2 Jost,system-ui,sans-serif;white-space:nowrap;cursor:pointer} #pbm .ad:disabled{opacity:.5} #pbm .ad:focus-visible{outline:3px solid #e8c46a;outline-offset:2px}
    #pbm .qpc.haut{bottom:66px}   /* au-dessus de la case « Enchaîner » */
    #pbm .qpg{position:absolute;inset:0;z-index:5;background:#0d0e0e;display:flex;align-items:center;justify-content:center;gap:clamp(14px,3vw,40px);box-sizing:border-box;padding:max(12px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left))}
    #pbm .qpg .ph{flex:0 1 auto;min-width:0;min-height:0;max-width:44%;max-height:100%;object-fit:contain;border-radius:12px}
    #pbm .qpg .dr{flex:none;display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center} #pbm .qpg .q{background:#fff;border-radius:18px;overflow:hidden;width:min(42vw,62vh,420px)} #pbm .qpg svg{display:block;width:100%;height:auto}
    #pbm .qpg h2{font:500 26px/1.2 Jost,system-ui,sans-serif;margin:0} #pbm .qpg p{margin:0;font-size:17px;max-width:24em} #pbm .qpg .b{background:#fff;color:#111;font-weight:500;font-size:19px;min-height:54px;padding:8px 26px}
    #pbm .qpg .bs{display:flex;flex-wrap:wrap;gap:10px;justify-content:center} #pbm .qpg .ad{min-height:54px;font-size:19px} #pbm .qpg .ai{display:block;margin-top:4px}
    @media (orientation:portrait){#pbm .qpg{flex-direction:column} #pbm .qpg .ph{max-width:100%;flex:0 1 38%} #pbm .qpg .q{width:min(72vw,40vh,440px)}}
    @media (min-width:700px) and (min-height:600px){#pbm .qpc svg{width:210px;height:210px} #pbm .qpc .im{height:170px;max-width:200px} #pbm .qpc .tx{font-size:19px} #pbm .ad{min-height:54px;font-size:20px;padding:6px 22px} #pbm .qpc b{font-size:24px}}
    /* téléphone en paysage : le texte passe sous le QR (la carte reste étroite), et en grand le bouton passe à côté */
    @media (orientation:landscape) and (max-height:430px){#pbm .qpc{display:flex;flex-direction:column} #pbm .qpc .tx,#pbm .qpc.av .tx{text-align:center;font-size:14px;padding:0 8px 6px} #pbm .qpc b{font-size:16px;margin:0} #pbm .qpc svg{width:140px;height:140px} #pbm .qpc.av svg{width:132px;height:132px} #pbm .qpc .ex{display:none} #pbm .qpc .ad{align-self:center;margin:0 6px 8px;min-height:44px;font-size:16px;padding:4px 12px}
      #pbm .qpc .fe{position:absolute;left:100%;top:0;margin-left:4px;border-radius:50%;background:rgba(0,0,0,.65);color:#fff}
      #pbm .qpg .ph{max-width:32%} #pbm .qpg .dr{display:grid;grid-template-columns:auto minmax(0,220px);column-gap:18px;row-gap:8px;align-content:center;text-align:left;justify-items:start} #pbm .qpg .q{grid-row:1/4;width:min(34vw,82vh)} #pbm .qpg h2{font-size:21px;align-self:end} #pbm .qpg p{font-size:15px} #pbm .qpg .b{min-height:48px;font-size:17px;padding:6px 20px;align-self:start}
      #pbm .qpg.av .ph{max-width:26%} #pbm .qpg.av .q{width:min(30vw,78vh)} #pbm .qpg.av .dr{grid-template-columns:auto minmax(0,250px)} #pbm .qpg.av h2{font-size:18px} #pbm .qpg.av .bs{flex-wrap:nowrap;justify-content:flex-start;gap:8px} #pbm .qpg.av .ad,#pbm .qpg.av .b{min-height:46px;font-size:16px;padding:4px 13px;white-space:nowrap} #pbm .qpg.sq .dr{display:flex;align-items:flex-start}}
  </style>`); };
  const lien = (album, le) => "https://alexisevenementiel.fr/p/?" + album + "." + le.toString(36);
  /* correction « L » : assez pour un écran net, et des carrés plus gros */
  const svg = t => { const q = qrcode(0, "L"); q.addData(t, "Byte"); q.make(); return q.createSvgTag({ cellSize: 4, margin: 12, scalable: true }); };
  const oublie = () => { P = null; clearTimeout(tm); document.querySelectorAll("#pbm .qpc").forEach(x => x.remove()); };
  /* la photo vient d'être acceptée */
  const nouvelle = h => { oublie(); P = h; h.vu = 0; };
  /* sur l'écran de prise de vue ; o : { album, qr, air, horsLigne(h), haut, fin } */
  function coin(S, o){ clearTimeout(tm); S.querySelectorAll(".qpc").forEach(x => x.remove()); const air = peut(o), qr = o.qr !== false && !!window.qrcode; if(!P || (!air && !qr)) return; const h = P;
    h.vu = h.vu || Date.now(); const reste = DUREE - (Date.now() - h.vu); if(reste < 2000) return oublie();
    css(); const d = document.createElement("div"); d.className = "qpc" + (o.haut ? " haut" : "") + (air ? " av" : ""); let s; try{ s = qr ? svg(lien(o.album, h.le)) : `<img class="im" src="${h.u}" alt="">`; }catch(e){ return; }
    d.innerHTML = `<button type="button" class="ou" aria-label="${qr ? "Agrandir le QR code de votre photo" : "Voir votre photo en grand"}">${s}</button><span class="tx"><b>Votre photo</b>${qr ? `Scannez-moi<span class="ex"> avec votre téléphone</span>` : "À emporter sur iPhone"}</span><button type="button" class="fe" aria-label="Fermer">✕</button>${air ? AIR : ""}`;
    const compte = ms => { clearTimeout(tm); tm = setTimeout(oublie, ms); };
    d.querySelector(".fe").onclick = oublie; d.querySelector(".ou").onclick = d.querySelector(".tx").onclick = () => grand(h, o); S.appendChild(d); compte(reste);
    if(air) airdrop(d.querySelector(".ad"), h, () => clearTimeout(tm), () => { if(d.isConnected) compte(20000); }); }
  /* en grand, avec la photo ; retour seul après 40 s */
  function grand(h, o){ const m = $("pbm"), air = peut(o), qr = o.qr !== false && !!window.qrcode; if(!m || (!air && !qr)) return; css(); const g = document.createElement("div"); let f = 0; g.className = "qpg" + (air ? " av" : "") + (qr ? "" : " sq"); g.setAttribute("role", "dialog"); g.setAttribute("aria-label", "Emporter votre photo");
    const ko = o.horsLigne(h);
    g.innerHTML = `<img class="ph" src="${h.c.toDataURL("image/jpeg", .8)}" alt="Votre photo"><div class="dr">${qr ? `<div class="q">${svg(lien(o.album, h.le))}</div>` : ""}<h2>📲 Emportez votre photo</h2><p>${qr ? "Scannez avec l'appareil photo de votre téléphone." + (ko ? " Le réseau est coupé ici : la photo s'affichera dès qu'il revient." : "") : ""}${air ? `<span class="ai">${qr ? "Ou en AirDrop, même" : "Même"} sans réseau : sur votre iPhone, réglez AirDrop sur « Tout le monde ».</span>` : ""}</p><div class="bs">${air ? AIR : ""}<button type="button" class="b">📸 Retour</button></div></div>`;
    const fin = () => { clearTimeout(f); g.remove(); if(o.fin) o.fin(); }, compte = ms => { clearTimeout(f); f = setTimeout(fin, ms); }; compte(40000); g.querySelector(".b").onclick = fin; m.appendChild(g);
    if(air) airdrop(g.querySelector(".ad"), h, () => clearTimeout(f), () => { if(g.isConnected) compte(20000); }); }
  return { nouvelle, coin, grand, oublie, lien };
})();
