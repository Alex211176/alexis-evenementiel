/* 🖼 Bord blanc ou noir des tirages d'un événement (Alexis seul) : le même pour tous (conf.bord) ou un par type de montage (conf.bords).
     Même réglage dans la fiche et dans la télécommande, carte 🖨 IMPRESSION (impset).
     BORDTIR.html(conf) : les boutons (data-imb) ; change(conf, data-imb) : ce qu'il faut envoyer ; etat(conf) : en quelques mots.
     BORDTIR.carte(E, el) : carte de la fiche ; le bloc entier est retiré si le service ne connaît pas encore ce réglage. */
window.BORDTIR = (() => {
  const L = ["Sans bord", "Blanc", "Noir"], TYPES = [["photobooth", "📸 Photobooth"], ["cube", "📦 Cube"], ["binome", "👥 Binômes"], ["photo", "🖼 Autres photos de la galerie"]];
  const puces = (L, nom) => `<div class="chips" role="group" aria-label="${nom}">${L.map(([v, t, on]) => `<button type="button" class="chip${on ? " on" : ""}" aria-pressed="${!!on}" data-imb="${v}" style="min-height:44px;font:inherit;font-size:15px">${t}</button>`).join("")}</div>`;
  const html = c => puces([["tous", "Le même pour tous", !c.bords], ["type", "Par type de montage", c.bords]], "Réglage du bord") + (c.bords
    ? TYPES.map(([k, t]) => `<div style="margin-top:12px"><div style="font-size:15px;margin-bottom:6px">${t}</div>${puces(L.map((l, i) => [k + "-" + i, l, (c.bords[k] || 0) === i]), t.replace(/^\S+ /, ""))}</div>`).join("")
    : `<div style="margin-top:12px">${puces(L.map((l, i) => [i, l, (c.bord || 0) === i]), "Bord des tirages")}</div>`);
  const change = (c, v) => { if(v === "tous") return { bords: null }; if(v === "type") return { bords: c.bords || Object.fromEntries(TYPES.map(([k]) => [k, c.bord || 0])) };
    const m = /^(\w+)-(\d)$/.exec(v); return m ? { bords: { ...c.bords, [m[1]]: +m[2] } } : { bord: +v }; };
  const etat = c => { if(!c.bords) return c.bord ? "· bord " + L[c.bord].toLowerCase() : ""; const V = TYPES.map(([k]) => c.bords[k] || 0); return V.every(v => v === V[0]) ? (V[0] ? "· bord " + L[V[0]].toLowerCase() : "") : "· bord selon le montage"; };
  function carte(E, el){
    const A = b => E.call(Object.assign({ album: E.G, pw: E.pw }, b)).then(r => { if(!r.ok) throw new Error(r.error); return r.conf; }); let c = {}, n = 0;
    const draw = () => { el.innerHTML = "<style>#bordt .chip{color:inherit}</style>" + html(c); el.dataset.r = etat(c).replace(/^· bord /, "").replace(/^./, x => x.toUpperCase()) || L[0]; };
    el.onclick = async e => { const b = e.target.closest("[data-imb]"); if(!b || b.classList.contains("on")) return; const av = c, k = ++n, s = change(c, b.dataset.imb); c = { ...c, ...s }; draw();
      try{ await A({ action: "impset", set: s }); if(k === n) E.toast("Bord des tirages enregistré"); }catch(err){ if(k === n){ c = av; draw(); } E.toast("Non enregistré (" + err.message + ")"); } };
    A({ action: "impget" }).then(x => { if(!("bord" in x)) throw 0; c = { bord: x.bord, bords: x.bords || null }; draw(); }).catch(() => { const k = el.closest(".card"); k && k.remove(); });
  }
  return { L, TYPES, html, change, etat, carte };
})();
