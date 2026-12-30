/* 🖨 Planche de cartes QR des invités (galerie, « Photos des invités et QR codes », Alexis seul) : plusieurs cartes par feuille, sans trait de coupe.
   PLANCHEQR.monte(boîte, { appel, carte }) — appel(corps) → réponse du service (album et mot de passe compris) ; carte() → { qr, court, haut, bas } ou null.
   10×15 : la planche est rangée dans _apercus (jamais dans la galerie) puis entre dans la file de la DNP, comme une photo de la galerie. A4 : fenêtre d'impression de l'appareil.
   La feuille est partagée en cases égales, une carte au milieu de chaque case : on coupe droit, en parts égales. */
window.PLANCHEQR = (() => {
  /* w, h : feuille debout en mm ; m : blanc autour de chaque carte (la DNP rogne 2 à 3 mm au bord) ; min : largeur de carte sous laquelle le QR et la date deviennent trop petits */
  const PAPIERS = { dnp: { w: 101.6, h: 152.4, m: 3.5, min: 26, n0: 4, nom: "10×15 (DNP)" }, a4: { w: 210, h: 297, m: 5, min: 26, n0: 9, nom: "A4" } }, DPI = 300, EX = 10;
  const T = '"Carte titre","Cormorant Garamond",Georgia,serif', X = '"Carte texte",Jost,system-ui,sans-serif';
  const cx0 = document.createElement("canvas").getContext("2d");
  /* mêmes proportions que carte-qr.js, pour une carte large de 100 */
  function mesure(c){
    const lg = (t, f) => { cx0.font = f; return cx0.measureText(t).width; };
    const haut = c.haut.split("\n"), th = Math.min(12.4, 12.4 * 94 / Math.max(...haut.map(t => lg(t, `600 12.4px ${T}`)))), mots = c.bas.split(/ +/).filter(Boolean), fb = `400 4.55px ${X}`;
    const coupe = l => { const L = []; mots.forEach(m => { const d = L.length - 1; if(d >= 0 && lg(L[d] + " " + m, fb) <= l) L[d] += " " + m; else L.push(m); }); return L; };
    let bas = coupe(94); if(bas.length > 1) for(let l = 40; l < 94; l += 2){ const L = coupe(l); if(L.length === bas.length && L.every(t => lg(t, fb) <= 94)){ bas = L; break; } }   // lignes équilibrées
    return { haut, th, bas, h: 4.5 + haut.length * 12.4 * .95 + 77.8 + bas.length * 4.55 * 1.3 + 5 };
  }
  function dessine(g, c, M, q, x, y, w){   // en pixels
    const u = w / 100; g.fillStyle = "#111"; g.textAlign = "center"; g.textBaseline = "middle"; let yy = y + 4.5 * u;
    M.haut.forEach(t => { g.font = `600 ${M.th * u}px ${T}`; g.fillText(t, x + w / 2, yy + 12.4 * .95 * u / 2); yy += 12.4 * .95 * u; });
    /* modules posés sur des pixels entiers : bords nets */
    const n = q.getModuleCount(), p = Math.max(1, Math.floor(77.8 * u / (n + 6))), cote = p * n, qx = Math.round(x + (w - cote) / 2), qy = Math.round(yy + (77.8 * u - cote) / 2);
    for(let r = 0; r < n; r++) for(let k = 0; k < n; k++) if(q.isDark(r, k)) g.fillRect(qx + k * p, qy + r * p, p, p);
    yy += 77.8 * u; g.fillStyle = "#8a6414"; g.font = `400 ${4.55 * u}px ${X}`;
    M.bas.forEach(t => { g.fillText(t, x + w / 2, yy + 4.55 * 1.3 * u / 2); yy += 4.55 * 1.3 * u; });
  }
  /* nombres de cartes proposés : seulement des feuilles pleines, et jamais un nombre quand un plus grand donne des cartes aussi larges */
  function grilles(P, r){
    const B = {}; [[P.w, P.h, false], [P.h, P.w, true]].forEach(([W, H, couche]) => { for(let c = 1; c <= 8; c++) for(let l = 1; l <= 8; l++){
      const w = Math.min(W / c - 2 * P.m, (H / l - 2 * P.m) / r); if(w >= P.min && (!B[c * l] || w > B[c * l].w + .01)) B[c * l] = { n: c * l, c, l, w, couche, W, H }; } });
    const L = Object.values(B).sort((a, b) => a.n - b.n); return L.filter(a => !L.some(b => b.n > a.n && b.w >= a.w - .01));
  }
  function feuille(c, M, G, dpi){
    const k = dpi / 25.4, cv = document.createElement("canvas"), g = cv.getContext("2d"), q = qrcode(0, "M"); q.addData(c.qr, c.court ? "Alphanumeric" : "Byte"); q.make();
    cv.width = Math.round(G.W * k); cv.height = Math.round(G.H * k); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);
    const cw = cv.width / G.c, ch = cv.height / G.l, w = G.w * k, h = w * M.h / 100;
    for(let i = 0; i < G.n; i++) dessine(g, c, M, q, (i % G.c) * cw + (cw - w) / 2, Math.floor(i / G.c) * ch + (ch - h) / 2, w);
    return cv;
  }
  /* pour l'imprimante, la feuille est toujours debout */
  const debout = cv => { if(cv.width < cv.height) return cv; const d = document.createElement("canvas"); d.width = cv.height; d.height = cv.width; const g = d.getContext("2d"); g.translate(d.width, 0); g.rotate(Math.PI / 2); g.drawImage(cv, 0, 0); return d; };
  const polices = c => Promise.all([document.fonts.load(`600 40px "Carte titre"`, c.haut), document.fonts.load(`400 20px "Carte texte"`, c.bas)]).catch(() => {});
  const s = n => n > 1 ? "s" : "", CLE = "planche_qr";

  function monte(el, { appel, carte }){
    let R = {}; try { R = JSON.parse(localStorage.getItem(CLE) || "{}"); } catch(e) {}
    const S = { p: R.p === "a4" ? "a4" : "dnp", n: Object.assign({ dnp: PAPIERS.dnp.n0, a4: PAPIERS.a4.n0 }, R.n), ex: 1 }, envoyees = {};
    let C = null, M = null, L = [], G = null, tour = 0, occupe = false;
    el.innerHTML = `<style>.pq{margin:12px auto 0;max-width:340px;padding:12px 10px;border:1px solid var(--line,#ddd);border-radius:12px;text-align:center}.pq b{display:block;margin-bottom:8px}
.pq .pp,.pq .li{display:flex;gap:8px;align-items:center;justify-content:center}.pq .pp button{flex:1;justify-content:center;padding:0 8px}.pq .pp [aria-pressed=true],.pq .go{background:var(--ink,#222);color:var(--bg,#fff);border-color:var(--ink,#222)}
.pq .li{margin-top:10px;justify-content:space-between;text-align:left;font-size:15px;white-space:nowrap}.pq .li>div{display:flex;align-items:center;gap:2px}.pq .li button{flex:none;width:46px;height:46px;padding:0;justify-content:center;font-size:24px;line-height:1}.pq .li button:disabled{opacity:.3}
.pq output{min-width:32px;text-align:center;font-size:20px;font-weight:500}.pq canvas{display:block;margin:12px auto 0;max-width:100%;max-height:230px;border:1px solid var(--line,#ddd);border-radius:4px;background:#fff}
.pq .go{width:100%;justify-content:center;margin-top:12px;min-height:50px;font-size:16px;font-weight:500}.pq .go:disabled{opacity:.6}.pq p{font-size:13px;margin:8px 0 0;line-height:1.4}</style>
<div class="pq"><b>🖨 Imprimer la carte en planche</b><div class="pp"><button type="button" class="btn" data-p="dnp">10×15 (DNP)</button><button type="button" class="btn" data-p="a4">A4</button></div>
<div class="li"><span>Cartes par planche</span><div><button type="button" class="btn" data-n="-1" aria-label="Moins de cartes par planche">−</button><output data-vn></output><button type="button" class="btn" data-n="1" aria-label="Plus de cartes par planche">+</button></div></div>
<div class="li"><span>Planches</span><div><button type="button" class="btn" data-e="-1" aria-label="Moins de planches">−</button><output data-ve></output><button type="button" class="btn" data-e="1" aria-label="Plus de planches">+</button></div></div>
<div data-ap></div><p data-info style="opacity:.75"></p><button type="button" class="btn go" data-go></button><p data-st role="status"></p></div>`;
    const $ = q => el.querySelector(q), dit = t => { $("[data-st]").textContent = t; };
    function vue(){
      const pret = !!G, i = L.indexOf(G); el.querySelectorAll("[data-p]").forEach(b => b.setAttribute("aria-pressed", b.dataset.p === S.p));
      $("[data-vn]").textContent = pret ? G.n : "…"; $("[data-ve]").textContent = S.ex;
      $('[data-n="-1"]').disabled = !pret || i <= 0; $('[data-n="1"]').disabled = !pret || i >= L.length - 1; $('[data-e="-1"]').disabled = S.ex <= 1; $('[data-e="1"]').disabled = S.ex >= EX;
      const b = $("[data-go]"); b.disabled = !pret || occupe; b.textContent = occupe ? "⏳ Envoi…" : pret ? `🖨 Imprimer ${G.n * S.ex} carte${s(G.n * S.ex)}` : "Préparation…";
      const ap = $("[data-ap]"), info = $("[data-info]"); ap.textContent = ""; if(!pret){ info.textContent = ""; return; }
      const cv = feuille(C, M, G, S.p === "a4" ? 72 : 150); cv.setAttribute("role", "img"); cv.setAttribute("aria-label", `Aperçu : ${G.n} carte${s(G.n)} par planche`); ap.appendChild(cv);
      const mm = v => Math.round(v / 10 * 10) / 10; info.textContent = `Cartes de ${String(mm(G.w)).replace(".", ",")} × ${String(mm(G.w * M.h / 100)).replace(".", ",")} cm` + (G.n > 1 ? ", à couper en parts égales." : ".");
    }
    function choix(){ if(!M) { G = null; return vue(); } L = grilles(PAPIERS[S.p], M.h / 100); G = L.reduce((a, b) => Math.abs(b.n - S.n[S.p]) < Math.abs(a.n - S.n[S.p]) ? b : a); vue(); }
    const garde = () => { try { localStorage.setItem(CLE, JSON.stringify({ p: S.p, n: S.n })); } catch(e) {} };
    /* la carte a changé (lien, nom, journée ou soirée) */
    async function maj(){ const t = ++tour, c = carte(); if(!c) return; await polices(c); if(t !== tour) return; C = c; M = mesure(c); choix(); }

    async function dnp(){
      const ex = S.ex, nb = G.n * ex, cle = JSON.stringify([C, G.n]); occupe = true; vue(); dit("");
      try {
        if(!envoyees[cle]){ const data = debout(feuille(C, M, G, DPI)).toDataURL("image/jpeg", .95).split(",")[1], r = await appel({ action: "portmodele", hote: "planche cartes QR", mime: "image/jpeg", data }); if(!r.ok) throw new Error(r.error); envoyees[cle] = r.id; }
        const id = envoyees[cle], j = await appel({ action: "impdemg", id, n: ex });
        if(!j.ok){ dit(j.error === "déjà en cours" ? "Cette planche est déjà dans la file de l'imprimante. Attends qu'elle sorte pour en relancer." : j.error === "file pleine" ? "La file de l'imprimante est pleine : réessaie dans un instant." : "Impression impossible (" + j.error + ")."); return; }
        dit(`✓ Envoyé : ${ex} planche${s(ex)}, ${nb} cartes.`.replace("1 cartes", "1 carte")); suis(id, ex);
      } catch(e) { dit("Envoi impossible (" + (e.message || e) + "). Réessaie : rien ne sortira en double."); }
      finally { occupe = false; vue(); }
    }
    /* sortie réelle : lue dans la file, sans bloquer la page */
    async function suis(id, ex){
      const moi = suis.n = (suis.n || 0) + 1; for(let i = 0; i < 25; i++){ await new Promise(ok => setTimeout(ok, 4000)); if(moi !== suis.n || !el.isConnected) return;
        let e; try { e = await appel({ action: "impget" }); } catch(x) { continue; } if(moi !== suis.n) return; if(!e.ok) continue;
        if(!e.q.some(x => x.id === id)){ const h = (e.hist || []).find(x => x.id === id); return dit(h && !h.ok ? "⚠️ L'imprimante a refusé la planche" + (h.err ? " : " + h.err : "") + "." : `✓ ${ex > 1 ? ex + " planches transmises" : "Planche transmise"} à l'imprimante.`); }
        const m = e.mac; dit(!m || m.s > 30 ? "⚠️ En attente : le programme d'impression du Mac ne répond pas. La planche sortira dès qu'il sera lancé." : /[❌⏸]/u.test(m.etat || "") ? "⚠️ En attente : " + m.etat : "⏳ Impression en cours…"); }
    }
    function a4(){
      const w = window.open("", "_blank"); if(!w){ dit("Autorise les fenêtres pour ce site, puis réessaie."); return; }
      const u = debout(feuille(C, M, G, DPI)).toDataURL("image/png");
      w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Cartes QR</title><style>@page{size:A4 portrait;margin:0}html,body{margin:0;background:#fff}img{display:block;margin:0 auto;max-width:100%;max-height:99.8vh;break-after:page}img:last-child{break-after:auto}</style></head><body>${`<img src="${u}" alt="">`.repeat(S.ex)}</body></html>`);
      w.document.close(); const im = [...w.document.images]; Promise.all(im.map(i => i.decode().catch(() => {}))).then(() => setTimeout(() => { w.focus(); w.print(); }, 200));
      dit("Fenêtre d'impression ouverte : papier A4, échelle 100 %, sans marges.");
    }
    el.addEventListener("click", e => { const b = e.target.closest("button"); if(!b || b.disabled) return; const d = b.dataset;
      if(d.p){ S.p = d.p; dit(""); garde(); choix(); }
      else if(d.n){ G = L[L.indexOf(G) + +d.n]; S.n[S.p] = G.n; dit(""); garde(); vue(); }
      else if(d.e){ S.ex += +d.e; dit(""); vue(); }
      else if("go" in d) S.p === "a4" ? a4() : dnp(); });
    vue(); maj(); return { maj };
  }
  return { monte, grilles, mesure, PAPIERS };
})();
