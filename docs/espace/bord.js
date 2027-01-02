/* 🖼 Bord blanc ou noir de tous les tirages d'un événement (fiche, Alexis seul). Même réglage que dans la télécommande, carte 🖨 IMPRESSION (impset, conf.bord).
     BORDTIR.carte(E, el) : el = bloc à remplir ; le bloc entier est retiré si le service ne connaît pas encore ce réglage. */
window.BORDTIR = (() => {
  const L = ["Sans bord", "Blanc", "Noir"];
  function carte(E, el){
    const A = b => E.call(Object.assign({ album: E.G, pw: E.pw }, b)).then(r => { if(!r.ok) throw new Error(r.error); return r.conf; }); let c = 0, n = 0;
    const draw = () => { el.innerHTML = `<div class="row" style="gap:16px;align-items:center;flex-wrap:nowrap"><div aria-hidden="true" style="flex:none;width:56px;height:84px;box-sizing:border-box;border:${c ? 5 : 0}px solid ${c === 2 ? "#000" : "#fff"};box-shadow:0 0 0 1px var(--line),0 2px 6px rgba(0,0,0,.18);background:linear-gradient(#5b7fb8,#c9a24a)"></div>
      <div class="chips" role="group" aria-label="Bord des tirages">${L.map((t, i) => `<button type="button" class="chip${i === c ? " on" : ""}" aria-pressed="${i === c}" data-b="${i}" style="min-height:44px;font:inherit;font-size:15px;color:inherit">${t}</button>`).join("")}</div></div>`; };
    el.onclick = async e => { const b = e.target.closest("[data-b]"); if(!b || +b.dataset.b === c) return; const av = c, k = ++n; c = +b.dataset.b; draw();
      try{ await A({ action: "impset", set: { bord: c } }); if(k === n) E.toast(c ? "Bord " + L[c].toLowerCase() + " sur tous les tirages" : "Tirages sans bord"); }catch(err){ if(k === n){ c = av; draw(); } E.toast("Non enregistré (" + err.message + ")"); } };
    A({ action: "impget" }).then(x => { if(!("bord" in x)) throw 0; c = x.bord; draw(); }).catch(() => { const k = el.closest(".card"); k && k.remove(); });
  }
  return { carte };
})();
