/* Jeux de l'espace client : jeu des binômes et jeu des 12 mois.
   Le client coche dans des écrans simples ; tout s'enregistre en tâche de fond (action espjeu).
   Alexis envoie les choix dans la copie du Sheet du jeu (action jeusync) : ses menus (tirage, PDF) restent les mêmes. */
window.JEUX = (() => {
  let CAT = null;
  const PUBI = { Enfant: "👶", Adulte: "🔞", Tous: "" };
  const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
  const MOIS_E = ["❄️", "💘", "🍀", "🐣", "🌷", "☀️", "🎆", "🏖️", "🍂", "🎃", "🍁", "🎄"];
  const occasion = t => ({ mariage: "Mariage", anniv: "Anniversaire", entreprise: "Entreprise" })[QTYPE(t)] || "Toutes";

  function css(){ if(document.getElementById("jxcss")) return; const s = document.createElement("style"); s.id = "jxcss"; s.textContent = `
    .jx-cnt{position:sticky;top:57px;z-index:3;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:10px 14px;margin:0 0 14px;display:flex;gap:16px;flex-wrap:wrap;font-size:14px}
    .jx-cnt b{font-weight:500}.jx-ok{color:var(--ok)}.jx-warn{color:var(--warn)}
    .jx-g{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--line);cursor:pointer}
    .jx-g:first-child{border-top:0}.jx-g input{width:22px;height:22px;min-height:0;margin:2px 0 0;flex:none;accent-color:var(--acc)}
    .jx-g .t{flex:1}.jx-g small{display:block;color:var(--soft);font-size:12.5px}
    .jx-tag{font-size:11.5px;color:var(--soft);border:1px solid var(--line);border-radius:999px;padding:1px 7px;margin-left:4px;white-space:nowrap}
    details.jx{border-top:1px solid var(--line)}details.jx:first-of-type{border-top:0}
    details.jx summary{list-style:none;cursor:pointer;padding:12px 0;display:flex;justify-content:space-between;gap:8px}
    details.jx summary::-webkit-details-marker{display:none}details.jx summary::after{content:"›";color:var(--soft);transition:transform .2s}
    details.jx[open] summary::after{transform:rotate(90deg)}
    .jx-add{display:flex;gap:8px;margin-top:8px}.jx-add input{flex:1}
    .jx-perso{display:flex;gap:8px;align-items:center;padding:6px 0}.jx-perso span{flex:1}
    .jx-perso button{border:0;background:none;color:var(--soft);font-size:18px;cursor:pointer}
    .jx-mois{display:flex;gap:8px;align-items:flex-start;padding:8px 0;border-top:1px solid var(--line)}.jx-mois:first-child{border-top:0}
    .jx-mois.drag{opacity:.5}.jx-mois.over{box-shadow:inset 0 3px 0 var(--acc)}
    .jx-h{cursor:grab;touch-action:none;user-select:none;font-size:20px;color:var(--soft);padding:4px 2px;line-height:1}
    .jx-mn{width:96px;flex:none;font-size:14px;padding-top:6px}.jx-sl{flex:1;display:flex;flex-direction:column;gap:5px}
    .jx-slot{font:inherit;font-size:14px;text-align:left;border:1px dashed var(--line);background:none;color:var(--soft);border-radius:10px;padding:7px 10px;cursor:pointer}
    .jx-slot.on{border-style:solid;color:var(--ink);background:var(--bg)}
    .jx-pk{position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.35);display:flex;align-items:flex-end;justify-content:center}
    .jx-pc{background:var(--card);width:100%;max-width:640px;max-height:86vh;border-radius:18px 18px 0 0;padding:14px 16px calc(14px + env(safe-area-inset-bottom));display:flex;flex-direction:column}
    .jx-ps{margin-top:10px}.jx-pr{overflow:auto;margin-top:6px;flex:1}.jx-ph{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--soft);margin:12px 0 4px}
    .jx-pi{display:block;width:100%;text-align:left;font:inherit;font-size:15px;border:0;border-top:1px solid var(--line);background:none;color:var(--ink);padding:10px 2px;cursor:pointer}
    .jx-sr{display:flex;gap:4px;align-items:stretch}.jx-sr .jx-slot{flex:1}
    .jx-slot{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}.jx-slot.drag{opacity:.45;border-style:solid;border-color:var(--acc)}.jx-slot.over{border-style:solid;border-color:var(--acc);background:rgba(0,0,0,.04)}
    .jx-mu{font:inherit;font-size:12px;border:1px solid var(--line);background:var(--card);color:var(--soft);border-radius:10px;padding:2px 8px;cursor:pointer;max-width:42%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .qsec>.jx-mu{flex:none;min-width:42px;min-height:42px;padding:2px 6px;font-size:16px;text-overflow:clip}
    .jx-mu.on{color:var(--acc);border-color:var(--acc)}
    @media (max-width:520px){.jx-mn{width:74px;font-size:13px}}`; document.head.appendChild(s); }

  async function cat(E){ if(CAT) return CAT; const r = await E.call(E.cpl ? { action: "cplcat", album: E.G, c: E.cpl } : { action: "jeucat", album: E.G, pw: E.pw }); if(!r.ok) throw new Error(r.error || "catalogue"); return CAT = r; }

  /* enregistrement en tâche de fond, avec un résumé lisible pour l'historique */
  function saver(E, j, g, resumeOf){
    let tmr = 0, last = JSON.stringify(j.jeux[g] || {}), lastObj = JSON.parse(last);
    const flush = () => { clearTimeout(tmr); const cur = JSON.stringify(j.jeux[g]); if(cur === last) return Promise.resolve();
      const resume = resumeOf(lastObj, j.jeux[g]), sv = document.getElementById("jxsv"); sv && (sv.textContent = "enregistrement…");
      return E.call(E.cpl ? { action: "cplput", album: E.G, c: E.cpl, contenu: j.jeux[g], resume } : { action: "espjeu", album: E.G, pw: E.pw, g, data: j.jeux[g], resume, who: (j.fiche || {}).prenoms || "" })
        .then(r => { if(!r.ok && r.error === "secret"){ last = cur; lastObj = JSON.parse(cur); return; }   // confié à un complice entre-temps : plus rien à écrire ici
          if(!r.ok) throw new Error(r.error === "verrou" ? "jeux clos" : r.error); last = cur; lastObj = JSON.parse(cur);
          if(resume && j.role === "admin") (j.hist = j.hist || []).push({ le: "à l'instant", par: "Alexis", champ: "jeu." + g, avant: "", apres: resume });
          const e = document.getElementById("jxsv"); if(e){ e.textContent = "✓ enregistré"; setTimeout(() => e.textContent = "", 1800); } })
        .catch(err => { E.toast("Non enregistré (" + err.message + "). Nouvel essai…"); tmr = setTimeout(flush, 5000); }); };
    addEventListener("pagehide", flush);
    return { later(){ clearTimeout(tmr); tmr = setTimeout(flush, 900); }, flush };
  }
  const diff = (a, b, lab) => { a = a || []; b = b || []; const p = b.filter(x => !a.includes(x)), m = a.filter(x => !b.includes(x)); return [p.length ? "＋ " + p.map(lab).join(", ") : "", m.length ? "− " + m.map(lab).join(", ") : ""].filter(Boolean).join(" ; "); };

  function syncBox(E, j, g){
    if(j.role !== "admin") return "";
    const J = j.jeux[g] || {};
    if(g === "bin" || g === "m12") return `<details class="card priv" style="padding-top:10px;padding-bottom:10px"><summary style="cursor:pointer;color:var(--soft);font-size:14px">📄 Copie dans le Google Sheet (facultatif)${J.sync ? " · dernier envoi " + E.esc(String(J.sync).slice(0, 16).replace(/(\d{4})-(\d{2})-(\d{2}) /, "$3/$2 ")) : ""}</summary>
      <small style="display:block;color:var(--soft);margin:6px 0 8px">Plus besoin pour le PDF. Utile seulement pour tes menus du Sheet (Bilan, Compléter automatiquement) ou comme sauvegarde.</small>
      <div class="row">${J.sid ? `<a class="btn sm" target="_blank" href="https://docs.google.com/spreadsheets/d/${E.esc(J.sid)}/edit" id="jxopen">Ouvrir</a>` : ""}<button class="btn sm" id="jxsync">⇪ Envoyer dans le Sheet</button></div></details>`;   // binômes : le PDF se fait depuis l'espace
    return `<div class="card priv"><div class="row" style="justify-content:space-between"><div><b style="font-weight:400">Préparer le matériel</b><small style="display:block;color:var(--soft)" id="jxsyt">Le client fait seulement ses choix ci-dessous. Quand il a fini, appuie ici : ses choix sont recopiés dans le Google Sheet de son jeu (créé si besoin), où tes menus font le tirage et le PDF à imprimer.${J.sync ? "<br>Dernier envoi : " + E.esc(String(J.sync).slice(0, 16).replace(/(\d{4})-(\d{2})-(\d{2}) /, "$3/$2 ")) : ""}</small></div>
      <div class="row">${J.sid ? `<a class="btn sm" target="_blank" href="https://docs.google.com/spreadsheets/d/${E.esc(J.sid)}/edit" id="jxopen">Ouvrir</a>` : ""}<button class="btn sm pri" id="jxsync">⇪ Envoyer dans le Sheet</button></div></div></div>`;
  }
  /* 🖨️ PDF à imprimer : généré par le serveur (dessin repris de la trame), chaque version est gardée */
  const PDF_OUVERT = true;   // service Slides activé le 14/12
  function pdfBox(E, j, g){
    if(!PDF_OUVERT && j.role !== "admin") return "";
    const P = (j.jeux[g] || {}).pdfs || [], lien = id => "https://drive.google.com/file/d/" + encodeURIComponent(id) + "/view";
    return `<div class="card" id="jxpdf"><div class="row" style="justify-content:space-between"><div><b style="font-weight:400">🖨️ ${g === "bin" ? "Étiquettes" : "Cartes"} à imprimer</b><small style="display:block;color:var(--soft)">Un PDF prêt à imprimer, fait à partir de vos choix enregistrés. Chaque version est gardée.</small></div>
      <button class="btn sm pri" id="jxpdfgo">Générer le PDF</button></div>
      ${P.length ? `<div style="margin-top:8px">${P.slice().reverse().map((x, k) => `<div class="row" style="padding:6px 0;border-top:1px solid var(--line);flex-wrap:nowrap"><span style="flex:1;font-size:14px">${k === 0 ? "⭐ " : ""}v${x.v} · ${E.esc(String(x.le || "").slice(0, 16).replace(/(\d{4})-(\d{2})-(\d{2}) /, "$3/$2 "))} · ${x.nb} ${g === "bin" ? "étiquettes" : "cartes"}<small style="display:block;color:var(--soft)">par ${E.esc(x.par || "")}</small></span><a class="btn sm" target="_blank" href="${lien(x.pdf)}">Ouvrir</a>${j.role === "admin" && x.slides ? `<a class="btn sm" target="_blank" href="https://docs.google.com/presentation/d/${E.esc(x.slides)}/edit" title="Version modifiable">✎</a>` : ""}</div>`).join("")}</div>` : ""}</div>`;
  }
  function wirePdf(E, j, g, sv, redraw){
    const b = document.getElementById("jxpdfgo"); if(!b) return;
    b.onclick = async () => { await sv.flush(); b.disabled = true; b.textContent = "Création… (≈ 1 min)";
      try{ const r = await E.call({ action: "jeupdf", album: E.G, pw: E.pw, g, who: (j.fiche || {}).prenoms || "" }); if(!r.ok) throw new Error(r.error);
        const J = j.jeux[g]; J.pdfs = (J.pdfs || []).concat([r.pdf]); E.toast("✓ PDF v" + r.pdf.v + " prêt : " + r.pdf.nb + " " + (g === "bin" ? "étiquettes" : "cartes") + ((r.pdf.manques || []).length ? " · incomplet : " + r.pdf.manques.join(", ") : ""));
        window.open("https://drive.google.com/file/d/" + r.pdf.pdf + "/view", "_blank"); redraw(); }
      catch(err){ E.toast("PDF impossible (" + err.message + ")"); b.disabled = false; b.textContent = "Générer le PDF"; } };
  }
  function wireSync(E, j, g, sv){
    const b = document.getElementById("jxsync"); if(!b) return;
    b.onclick = async () => { sv.flush(); b.disabled = true; b.textContent = "Envoi…";
      try{ await new Promise(r => setTimeout(r, 400)); const r = await E.call({ action: "jeusync", album: E.G, pw: E.pw, g }); if(!r.ok) throw new Error(r.error);
        Object.assign(j.jeux[g], { sid: r.sid, sync: r.sync }); E.toast("✓ Sheet mis à jour"); window.open(r.url, "_blank"); view(E, j, g); }
      catch(e){ E.toast("Envoi impossible (" + e.message + ")"); b.disabled = false; b.textContent = "⇪ Envoyer dans le Sheet"; } };
  }

  /* « Ce jeu vous tente ? » : Oui / Non / À voir, enregistré pour Alexis ; « Non » au défi photo le retire du lien invités */
  const CHX = [["oui", "👍 Oui"], ["avoir", "🤔 À voir"], ["non", "👎 Non"]];
  const badge = (j, g) => { const v = ((j.jeux || {}).choix || {})[g]; return v === "oui" ? ' <span class="jx-tag" style="color:var(--ok)">👍 oui</span>' : v === "non" ? ' <span class="jx-tag" style="color:var(--warn)">👎 non</span>' : v === "avoir" ? ' <span class="jx-tag">🤔 à voir</span>' : v === "propose" ? ' <span class="jx-tag">proposée</span>' : ""; };
  function choixBar(E, j, g, lock){ const v = ((j.jeux || {}).choix || {})[g] || "";
    return `<div class="card" id="jxchx"><b style="font-weight:400">${g === "cubes" ? "Cette animation vous tente ?" : "Ce jeu vous tente ?"}</b>${g === "defis" ? '<small style="display:block;color:var(--soft)">Si vous répondez non, les défis photo n\'apparaîtront pas sur le lien de vos invités. Si vous avez le photobooth, il continuera à proposer des défis avant la pose.</small>' : ""}<div class="chips" style="margin-top:8px">${CHX.map(([k, l]) => `<label class="chip${v === k ? " on" : ""}"><input type="radio" name="jxchx" value="${k}"${v === k ? " checked" : ""}${lock ? " disabled" : ""}>${l}</label>`).join("")}</div></div>`; }
  function wireChoix(E, j, g){ const box = document.getElementById("jxchx"); if(!box) return;
    box.onchange = e => { e.stopPropagation(); const v = e.target.value; j.jeux.choix = Object.assign({}, j.jeux.choix || {}, { [g]: v });
      box.querySelectorAll(".chip").forEach(c => c.classList.toggle("on", c.querySelector("input").checked));
      E.call({ action: "espjeu", album: E.G, pw: E.pw, g: "choix", data: j.jeux.choix, resume: g + " : " + v, who: (j.fiche || {}).prenoms || "" }).then(r => { if(!r.ok) throw new Error(r.error); E.toast("✓ Noté"); }).catch(err => E.toast("Non enregistré (" + err.message + ")"));
      if(g === "cubes" && j.role === "admin") cubeNote(E, v === "oui");
      const rk = { bin: "binomes", m12: "m12", bingo: "bingo" }[g]; if(rk && v !== "avoir"){ (j.rep = j.rep || {})[rk] = v === "oui" ? "Oui" : "Non"; E.call({ action: "esprep", album: E.G, pw: E.pw, rep: { [rk]: j.rep[rk] }, who: (j.fiche || {}).prenoms || "" }).catch(() => {}); } }; }

  /* ---------------- blind test, karaoké, Bingo Disco : questions du questionnaire, posées ici ---------------- */
  const ANIMS = [
    { g: "blind", k: "blind", ic: "🎧", t: "Blind test", d: "Des extraits à reconnaître, par équipes, avec vos années et vos souvenirs", q: ["blind_pl", "blindtest"], opt: ["blindtest"] },
    { g: "kara", k: "karaoke", ic: "🎤", t: "Karaoké", d: "Paroles sur grand écran, micro sans fil", q: ["kara_titres", "kara_moment"] },
    { g: "enf", k: "enfants", ic: "🧒", t: "Animations enfants", d: "Jeux, sculpture sur ballons, le bon moment pour les enfants", q: ["ballons", "enf_jeux", "enf_moment", "enf_anim"], si: R => R.enfants === "Oui" },
    { g: "bingo", k: "bingo", ic: "🪩", t: "Bingo Disco", d: "Le bingo musical : des grilles de titres, la salle chante et coche", q: ["bingo_format", "bingo_moment", "bingo_titres", "bingo_lots"] } ];
  const repBadge = (j, k) => { const v = (j.rep || {})[k]; return v === "Oui" ? ' <span class="jx-tag" style="color:var(--ok)">👍 oui</span>' : v === "Non" ? ' <span class="jx-tag" style="color:var(--warn)">👎 non</span>' : v ? ' <span class="jx-tag">🤔 à voir</span>' : ""; };
  function animV(E, j, an){
    const app = E.app, R = j.rep = j.rep || {}, lock = j.role !== "admin" && j.verrou, dis = lock ? " disabled" : "", tm = {};
    const Q = {}; (window.QUEST || []).forEach(sc => sc.q.forEach(q => Q[q.k] = q));
    const save = (k, v, ms) => { R[k] = v; clearTimeout(tm[k]); tm[k] = setTimeout(() => { delete tm[k]; E.call({ action: "esprep", album: E.G, pw: E.pw, rep: { [k]: v }, who: (j.fiche || {}).prenoms || "" })
      .then(x => { if(!x.ok) throw new Error(x.error); }).catch(err => E.toast("Non enregistré (" + err.message + ")")); }, ms || 0); };
    const champ = q => { const v = R[q.k];
      if(q.t === "r" || q.t === "c") return `<div class="chips" data-q="${q.k}" data-t="${q.t}">${q.o.map(o => { const on = q.t === "c" ? [].concat(v || []).includes(o) : v === o;
        return `<label class="chip${on ? " on" : ""}"><input type="${q.t === "c" ? "checkbox" : "radio"}" name="an_${q.k}" value="${E.esc(o)}"${on ? " checked" : ""}${dis}> ${E.esc(o)}</label>`; }).join("")}</div>`;
      return q.t === "p" ? `<textarea data-q="${q.k}" rows="3"${dis}>${E.esc(v || "")}</textarea>` : `<input data-q="${q.k}" value="${E.esc(v || "")}"${dis}>`; };
    const draw = () => { const oui = R[an.k] === "Oui";
      app.innerHTML = `<button class="btn sm" id="jxback">← Animations</button><h1 style="margin-top:14px">${an.ic} ${an.t}</h1><p class="sub">${an.d}.</p>
        <div class="card"><h2>Ça vous tente ?</h2>${champ(Q[an.k])}</div>
        ${oui ? `<div class="card">${an.q.filter(k => Q[k] && (!Q[k].vis || Q[k].vis(R))).map(k => `<label class="f">${E.esc(Q[k].l)}</label>${champ(Q[k])}`).join("")}</div>` : ""}`;
      document.getElementById("jxback").onclick = () => { Object.keys(tm).forEach(k => { clearTimeout(tm[k]); save(k, R[k]); }); view(E, j); }; };
    app.onchange = e => { const c = e.target.closest(".chips[data-q]"); if(!c) return; const k = c.dataset.q;
      save(k, c.dataset.t === "c" ? [...c.querySelectorAll("input:checked")].map(i => i.value) : e.target.value);
      if(k === an.k){ const y = scrollY; draw(); scrollTo(0, y); } else c.querySelectorAll(".chip").forEach(x => x.classList.toggle("on", x.querySelector("input").checked)); };
    app.oninput = e => { const k = e.target.dataset.q; if(k && /TEXTAREA|INPUT/.test(e.target.tagName) && e.target.type !== "radio" && e.target.type !== "checkbox") save(k, e.target.value, 700); };
    app.onclick = null; draw();
  }

  /* ---------------- sommaire ---------------- */
  async function view(E, j, g){
    css(); const app = E.app; app.onchange = app.onclick = app.oninput = null; j.jeux = j.jeux || {}; const lock = j.role !== "admin" && j.verrou;
    app.innerHTML = '<p class="sub">Chargement des animations…</p>';
    let C; try{ C = await cat(E); }catch(e){ app.innerHTML = `<button class="btn sm" id="jxback">← Votre espace</button><p class="sub">Jeux indisponibles pour le moment (${E.esc(e.message)}).</p>`; document.getElementById("jxback").onclick = E.back; return; }
    if(!g){
      const nb = (j.jeux.bin || {}).on, m12 = j.jeux.m12 || {};
      app.innerHTML = `<button class="btn sm" id="jxback">← Votre espace</button><h1 style="margin-top:14px">Animations</h1>
        <p class="sub">En option. Choisissez ce qui vous ressemble : je prépare le matériel à partir de vos choix.</p>
        <div class="card">${(() => { const R = j.rep || {}, C = j.jeux.choix || {}, Q = {}; (window.QUEST || []).forEach(sc => sc.q.forEach(q => Q[q.k] = q));
          /* ⭐ à travailler en haut (du plus urgent au moins urgent), puis ce qui est réglé (✓) */
          const fini = (g, suite) => C[g] === "non" || (C[g] === "oui" && suite);
          const L = [
            ["bin", fini("bin", nb && nb.length), `<a class="qsec" data-g="bin"><span class="ic">🎭</span><div class="t">Jeu des binômes${badge(j, "bin")}<small>Chacun reçoit un personnage et retrouve son ou ses partenaires${nb ? ` · ${nb.length} groupes choisis` : ""}</small></div><span style="color:var(--soft)">›</span></a>`],
            ...(((j.fiche || {}).prestations || []).includes("Photobooth") ? [["photobooth", !!(j.jeux.pbtpl || 0), `<a class="qsec" data-g="photobooth"><span class="ic">🖼</span><div class="t">Photobooth<small>Le cadre de la soirée : les photos des invités y sont mises en page, passent à l'écran et vont dans le dossier Photobooth</small></div><span style="color:var(--soft)">›</span></a>`]] : []),
            ["portrait", fini("portrait", ((j.jeux.portrait || {}).hotes || []).length), `<a class="qsec" data-g="portrait"><span class="ic">🎨</span><div class="t">Portrait-robot${badge(j, "portrait")}<small>Les invités composent sur leur téléphone le portrait des personnes fêtées ; révélation sur l'écran</small></div><span style="color:var(--soft)">›</span></a>`],
            ["missions", fini("missions", ((j.jeux.missions || {}).liste || []).length), `<a class="qsec" data-g="missions"><span class="ic">🎯</span><div class="t">Missions photo${badge(j, "missions")}<small>Des situations à prendre en photo pendant la fête, par table ou chacun pour soi, avec classement à l'écran${((j.jeux.missions || {}).liste || []).length ? " · " + j.jeux.missions.liste.length + " missions" : ""}</small></div><span style="color:var(--soft)">›</span></a>`],
            ["defis", fini("defis", true), `<a class="qsec" data-g="defis"><span class="ic">📸</span><div class="t">Défis photo${badge(j, "defis")}<small>Pendant la fête, vos invités reproduisent des photos modèles et votent pour les meilleures${(j.jeux.defis || {}).on && j.jeux.defis.on.length ? ` · ${j.jeux.defis.on.length} défis choisis` : " · tous proposés"}</small></div><span style="color:var(--soft)">›</span></a>`],
            /* ✨ révélation photos : proposée à Alexis ; les clients ne la voient que si elle est cochée */
            ...(j.role === "admin" || C.revel === "oui" ? [["revel", fini("revel", (j.jeux.revel || {}).heure || (j.jeux.revel || {}).decl === "bouton"), `<a class="qsec" data-g="revel"><span class="ic">✨</span><div class="t">Révélation photos${badge(j, "revel")}<small>Les photos des invités restent floutées, puis se dévoilent d'un coup sur l'écran${(j.jeux.revel || {}).heure ? " · " + rvQuand(j.jeux.revel.heure) : ""}</small></div><span style="color:var(--soft)">›</span></a>`]] : []),
            /* 📦 cube photo : demande du matériel, donc Alexis le propose événement par événement ; les clients ne le voient qu'une fois proposé */
            ...(j.role === "admin" || C.cubes ? [["cubes", fini("cubes", true), `<a class="qsec" data-g="cubes"><span class="ic">📦</span><div class="t">Cube photo${badge(j, "cubes")}<small>On pose dans un vrai cube ; les portraits s'assemblent en un grand mur de cubes, en direct sur l'écran${j.role === "admin" && !C.cubes ? " · 🔒 pas encore proposé à tes clients" : ""}</small></div><span style="color:var(--soft)">›</span></a>`]] : []),
            ...Object.entries(window.SECRETS || {}).map(([k, S]) => { const cp = (j.complices || []).filter(x => x.jeu === k); return [k, fini(k, cp.length), `<a class="qsec" data-g="${k}"><span class="ic">${S.ic}</span><div class="t">${S.t}${badge(j, k)}<small>Une surprise préparée en secret par un ami${cp.length ? " · confié à " + E.esc(cp.map(x => x.nom).join(", ")) : ""}</small></div><span style="color:var(--soft)">›</span></a>`]; }),
            ...ANIMS.filter(a => !a.si || a.si(R)).map(a => [a.g, R[a.k] === "Non" || (R[a.k] === "Oui" && a.q.every(k => !Q[k] || (a.opt || []).includes(k) || (Q[k].vis && !Q[k].vis(R)) || (Array.isArray(R[k]) ? R[k].length : R[k] != null && String(R[k]).trim() !== ""))), `<a class="qsec" data-g="${a.g}"><span class="ic">${a.ic}</span><div class="t">${a.t}${repBadge(j, a.k)}<small>${a.d}</small></div><span style="color:var(--soft)">›</span></a>`]),
            ["m12", fini("m12", m12.secret || ((m12.cal || []).filter(c => c && c.o).length >= 12)), `<a class="qsec" data-g="m12"><span class="ic">📅</span><div class="t">Jeu des 12 mois${badge(j, "m12")}<small>13 joueurs, un objet à rapporter par mois, des gages${m12.secret ? " · 🤫 préparé en secret" + ((j.complices || []).some(x => x.jeu === "m12") ? " par " + E.esc((j.complices || []).filter(x => x.jeu === "m12").map(x => x.nom).join(", ")) : "") : m12.objets ? ` · ${m12.objets.length + ((m12.plus || {}).objets || []).length} objets choisis` : ""}</small></div><span style="color:var(--soft)">›</span></a>`] ];
          const U = window.URG, niv = g => U ? U.niveau(j, "a:" + g) : 1;
          const CAD = (j.jeux.cadenas || {}), MQ = j.masq || [];   // 🔒 gardées secrètes : absentes pour les clients, signalées pour Alexis
          return L.filter(x => !MQ.includes(x[0])).map(x => CAD[x[0]] && j.role === "admin" ? [x[0], x[1], x[2].replace('<small>', '<span class="jx-tag" style="color:var(--warn)">🔒 secret</span><small>')] : x)
            .map((x, i) => [x[0], x[1] && !(U && U.force && U.force(j, "a:" + x[0])), x[2], i]).sort((a, b) => !!a[1] - !!b[1] || (a[1] ? 0 : niv(b[0]) - niv(a[0])) || a[3] - b[3])
            .map(([g, f, h]) => U ? h.replace('<small>', U.etoiles(j, "a:" + g, !!f) + '<small>') : h).join(""); })()}
        </div>`;
      if(j.role === "admin") app.insertAdjacentHTML("beforeend", `<div class="card priv"><h2 style="font-size:23px">Tes trames</h2><small style="display:block;color:var(--soft);margin-bottom:8px">Ce que tu coches dans les trames devient la présélection proposée à tous les clients.</small>
        <div class="row"><a class="btn sm" target="_blank" href="https://docs.google.com/spreadsheets/d/1bSMczmy79GEPpVx0aj2MHZ5c63c0Iydq7vds9ea8LMI/edit">🎭 Trame binômes</a><a class="btn sm" target="_blank" href="https://docs.google.com/spreadsheets/d/1XDNUq-WFIcvWWHmywRxHmFAN5zduffTOZmp-SpxWlIM/edit">📅 Trame 12 mois</a><a class="btn sm" target="_blank" href="https://drive.google.com/drive/folders/1Pg2da7txrMPuwMVdATRLDZXTdI5Ubdk6">📸 Défis photo</a><a class="btn sm" target="_blank" href="https://drive.google.com/drive/folders/1yh-anDvw14JtlQ32AM9mqaa6QmpvHQLM">📁 Copies des clients</a><button class="btn sm" data-diapo="1">📺 Diaporama en direct</button></div></div>`);
      document.getElementById("jxback").onclick = E.back;
      app.querySelectorAll("[data-g]").forEach(a => a.onclick = () => view(E, j, a.dataset.g));
      app.querySelectorAll("[data-diapo]").forEach(b => b.onclick = () => diapo(E));
      if(j.role === "admin"){   /* 🔒 un cadenas par animation : même cochée, elle reste invisible pour les clients (surprise) ; elle fonctionne normalement pour les invités et l'écran */
        const CAD = j.jeux.cadenas = j.jeux.cadenas || {};
        app.querySelectorAll("a.qsec[data-g]").forEach(a => { const g = a.dataset.g, b = document.createElement("button"); b.type = "button"; b.className = "jx-mu"; b.textContent = CAD[g] ? "🔒" : "🔓";
          b.title = CAD[g] ? "Secret : invisible pour les clients (toucher pour la montrer)" : "Visible par les clients (toucher pour la garder secrète)"; b.style.cssText = "flex:none;margin-left:6px;font-size:18px;width:40px;height:40px" + (CAD[g] ? ";background:var(--warn);color:#fff" : "");
          b.onclick = ev => { ev.stopPropagation(); ev.preventDefault(); if(CAD[g]) delete CAD[g]; else CAD[g] = true;
            E.call({ action: "espjeu", album: E.G, pw: E.pw, g: "cadenas", data: CAD, resume: g + (CAD[g] ? " : secrète pour les clients" : " : visible par les clients"), who: "Alexis" }).then(x => { if(!x.ok) throw new Error(x.error); }).catch(err => E.toast("Non enregistré (" + err.message + ")"));
            view(E, j); };
          a.appendChild(b); });
        app.insertAdjacentHTML("beforeend", `<small style="display:block;color:var(--soft);margin:8px 2px">🔒 / 🔓 : une animation sous cadenas reste prévue pour les invités et l'écran, mais tes clients ne la voient pas (surprise).</small>`); }
      scrollTo(0, 0); return;
    }
    const an = ANIMS.find(a => a.g === g); if(an){
      if(g === "blind"){   /* playlists cochées « public » dans l'application Bingo Disco (relues à chaque ouverture) */
        const L = window.PLAYLISTS_BD = window.PLAYLISTS_BD || [];
        try{ const r = await E.call({ action: "bdthemes", album: E.G, pw: E.pw }); if(r.ok && r.themes.length) L.splice(0, L.length, ...r.themes.map(x => x.label)); }catch(e){}
        const deja = [].concat((j.rep || {}).blind_pl || []).filter(x => !L.includes(x)); L.push(...deja);   // un choix retiré depuis reste visible
      }
      animV(E, j, an); scrollTo(0, 0); return; }
    (g === "bin" ? binomes : g === "defis" ? defisV : g === "missions" ? missionsV : g === "portrait" ? portraitV : g === "revel" ? revelV : g === "cubes" ? cubesV : g === "photobooth" ? ((E, j) => window.OPTIONS.view(E, j, "pb")) : (window.SECRETS || {})[g] ? ((E, j, C, lock) => secretV(E, j, C, lock, g)) : douze)(E, j, C, lock); scrollTo(0, 0);
  }

  /* ---------------- complices : confier un jeu en secret à un ami (lien + code à lui envoyer) ---------------- */
  function cplBox(E, j, jeu, titre, lock, apres, avant){
    const f = j.fiche || {}, CP = (j.complices || []).filter(x => x.jeu === jeu);
    const lien = c => location.origin + "/espace/?g=" + encodeURIComponent(E.G) + "&c=" + c;
    const msg = c => `Coucou ! On aimerait te confier une animation surprise pour ${f.titre || "notre fête"} : « ${titre} », avec Alexis. Tout est expliqué ici (chut, on ne verra rien) : ${lien(c)}`;
    const html = `${CP.map(x => `<div class="row" style="padding:8px 0;border-top:1px solid var(--line);flex-wrap:wrap"><span style="flex:1">🤫 <b style="font-weight:400">${E.esc(x.nom)}</b><small style="display:block;color:var(--soft)">${x.pret ? "Préparation commencée" : "Pas encore commencé"}</small></span>
          <a class="btn sm" href="sms:${E.esc((x.tel || "").replace(/[^\d+]/g, ""))}?&body=${encodeURIComponent(msg(x.code))}">💬 Lui envoyer</a><button class="btn sm" data-cp="${x.code}">Copier le lien</button></div>`).join("")}
        ${lock ? "" : `<label class="f" for="cpn">Prénom de votre complice</label>${(() => { const deja = new Set(CP.map(x => x.nom.toLowerCase())), vus = new Set();
          const D = (j.complices || []).filter(x => x.jeu !== jeu && !deja.has(x.nom.toLowerCase()) && !vus.has(x.nom.toLowerCase()) && vus.add(x.nom.toLowerCase()));
          return D.length ? `<small style="display:block;color:var(--soft);margin:-2px 0 6px">Déjà complice d'un autre jeu : touchez son prénom.</small><div class="chips" style="margin-bottom:6px">${D.map(x => `<button type="button" class="chip" data-cpre="${E.esc(x.nom)}" data-cpt="${E.esc(x.tel || "")}">🤫 ${E.esc(x.nom)}</button>`).join("")}</div>` : ""; })()}<input id="cpn" placeholder="Ex. : Julie (témoin, meilleure amie…)">
        <label class="f" for="cpt">Son téléphone (facultatif)</label><input id="cpt" type="tel">
        <div class="row" style="margin-top:10px"><button class="btn pri" id="cpadd">${CP.length ? "Ajouter un autre complice" : "Confier le jeu"}</button></div>`}`;
    const click = async e => { const pr = e.target.closest("[data-cpre]"); if(pr){ document.getElementById("cpn").value = pr.dataset.cpre; document.getElementById("cpt").value = pr.dataset.cpt || ""; document.getElementById("cpadd").focus(); return true; }
      const c = e.target.closest("[data-cp]"); if(c){ navigator.clipboard.writeText(msg(c.dataset.cp)).then(() => E.toast("Message et lien copiés")); return true; }
      if(e.target.id !== "cpadd") return false; const nom = document.getElementById("cpn").value.trim(); if(nom.length < 2){ document.getElementById("cpn").focus(); return true; }
      e.target.disabled = true; try{ if(avant) await avant(); const r = await E.call({ action: "cpladd", album: E.G, pw: E.pw, jeu, nom, tel: document.getElementById("cpt").value.trim() }); if(!r.ok) throw new Error(r.error);
        (j.complices = j.complices || []).push(r.complice); E.toast("✓ Confié à " + nom + " : envoyez-lui le lien"); apres(); }
      catch(err){ E.toast("Impossible (" + err.message + ")"); e.target.disabled = false; } return true; };
    return { html, click };
  }

  /* ---------------- 12 mois confié en secret : les clients ne voient plus que leurs complices ---------------- */
  function douzeSecret(E, j, C, lock){
    const app = E.app, B = cplBox(E, j, "m12", "Jeu des 12 mois", lock, () => douzeSecret(E, j, C, lock));
    app.innerHTML = `<button class="btn sm" id="jxback">← Jeux</button><h1 style="margin-top:14px">📅 Jeu des 12 mois</h1>
      <p class="sub">🤫 Ce jeu est préparé en secret avec Alexis : les objets, les gages et les cadeaux seront une surprise. Vous découvrirez tout le jour J.</p>${choixBar(E, j, "m12", lock)}
      <div class="card"><h2>Vos complices</h2>${B.html}</div>`;
    document.getElementById("jxback").onclick = () => view(E, j); wireChoix(E, j, "m12");
    app.onclick = e => { B.click(e); };
  }

  /* ---------------- jeu des différences : les clients le confient à un ami, qui le prépare avec son propre code ---------------- */
  function secretV(E, j, C, lock, jeu){
    const SC = window.SECRETS[jeu], app = E.app, admin = j.role === "admin", B = cplBox(E, j, jeu, SC.t, lock, () => secretV(E, j, C, lock, jeu));
    const S = (j.secretJeux || {})[jeu] || {};
    app.innerHTML = `<button class="btn sm" id="jxback">← Jeux</button><h1 style="margin-top:14px">${SC.ic} ${SC.t}</h1>
      <p class="sub">${SC.desc} C'est une surprise : un ami ou une amie le prépare avec moi, en secret, et vous n'en voyez rien.</p>${choixBar(E, j, jeu, lock)}
      <div class="card"><h2>À qui le confier ?</h2>${B.html}</div>
      ${admin ? `<div class="card priv"><h2>Sa préparation</h2>${(S.manches || []).length ? S.manches.map((m, i) => `<p style="margin:8px 0"><b style="font-weight:400">${i + 1}. ${E.esc(m[SC.champs[0][0]] || "?")}</b><br><small style="color:var(--soft)">${SC.champs.slice(1).map(c => m[c[0]] ? E.esc(c[1].replace(/ \(.*\)/, "")) + " : " + E.esc(m[c[0]]) : "").filter(Boolean).join(" · ")}</small></p>`).join("") + `<small style="color:var(--soft)">Par ${E.esc(S.par || "")}, ${E.esc(String(S.maj || "").slice(0, 10))}</small>` : '<p class="sub" style="margin:0">Rien pour l\'instant.</p>'}</div>` : ""}`;
    document.getElementById("jxback").onclick = () => view(E, j); wireChoix(E, j, jeu);
    app.onclick = e => { B.click(e); };
  }

  /* ---------------- défis photo : tous proposés, sauf si le client coche seulement ceux qu'il veut ---------------- */
  function defisV(E, j, C, lock){
    const app = E.app, L = C.defis || [], J = j.jeux.defis = j.jeux.defis || { on: [] }, dis = lock ? " disabled" : "";
    J.on = J.on || []; J.off = J.off || []; if(!J.mode) J.mode = J.on.length ? "garder" : J.off.length ? "exclure" : "tous";
    const byId = Object.fromEntries(L.map(d => [d.id, d.t]));
    const sv = saver(E, j, "defis", (a, b) => [a.mode !== b.mode ? "mode : " + b.mode : "", diff(a.on, b.on, id => byId[id] || id), diff(a.off, b.off, id => "écarté " + (byId[id] || id))].filter(Boolean).join(" · "));
    const th = id => "https://lh3.googleusercontent.com/d/" + encodeURIComponent(id) + "=w300";
    const nb = d => { const N = window.DEFINB, x = N && N.de(d); return x ? `<small style="display:block;color:var(--soft)">👥 ${N.texte(d)}${x.non ? "<br>hors photobooth : " + x.non : ""}</small>` : ""; };
    const MODES = [["tous", "Tous les défis"], ["garder", "Seulement ceux que je coche"], ["exclure", "Tous, sauf ceux que j'écarte"]];
    const draw = () => { const ex = J.mode === "exclure", L2 = J.mode === "garder" ? J.on : J.off;
      app.innerHTML = `<button class="btn sm" id="jxback">← Jeux</button><h1 style="margin-top:14px">📸 Défis photo</h1>
      <p class="sub">Pendant la fête, sur le lien des invités : chacun choisit un défi, montre la photo modèle à ses complices, la reproduit et l'envoie. Tout le monde vote ♥ pour les meilleures, et on peut désigner un gagnant. <span class="saved" id="jxsv"></span></p>${choixBar(E, j, "defis", lock)}
      <div class="card"><b style="font-weight:400">Quels défis proposer ?</b><div class="chips" id="jxdm" style="margin-top:8px">${MODES.map(([k, l]) => `<label class="chip${J.mode === k ? " on" : ""}"><input type="radio" name="jxdm" value="${k}"${J.mode === k ? " checked" : ""}${dis}>${l}</label>`).join("")}</div></div>
      <div class="jx-cnt" id="jxcnt"></div>
      ${L.length ? `<div class="card"><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px">${L.map(d => { const c = L2.includes(d.id), gris = (ex && c) || (J.mode === "garder" && !c && J.on.length);
        return `<label style="cursor:pointer;display:block"><img src="${th(d.id)}" alt="" loading="lazy" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;display:block;background:var(--line);${gris ? "opacity:.35;filter:grayscale(1)" : ""}">
        <span style="display:flex;gap:6px;align-items:flex-start;margin-top:5px;font-size:13.5px;line-height:1.3">${J.mode === "tous" ? "" : `<input type="checkbox" value="${E.esc(d.id)}"${c ? " checked" : ""}${dis} style="width:18px;height:18px;min-height:0;margin:1px 0 0;flex:none;accent-color:${ex ? "var(--warn)" : "var(--acc)"}">`}${ex && c ? "<s>" + E.esc(d.t) + "</s>" : E.esc(d.t)}</span>${nb(d)}</label>`; }).join("")}</div></div>`
        : `<div class="card"><p class="sub" style="margin:0">La liste des défis arrive bientôt.</p></div>`}`;
      const n = J.mode === "garder" ? (J.on.length || L.length) : J.mode === "exclure" ? L.length - J.off.length : L.length;
      document.getElementById("jxcnt").innerHTML = `<span><b>${n}</b> défi${n > 1 ? "s" : ""} proposé${n > 1 ? "s" : ""} à vos invités${J.mode === "garder" ? (J.on.length ? " : ceux que vous avez cochés" : " (cochez ceux que vous voulez)") : J.mode === "exclure" ? (J.off.length ? ` : ${J.off.length} écarté${J.off.length > 1 ? "s" : ""}` : " (cochez ceux à écarter)") : ""}</span>`;
      wireChoix(E, j, "defis");
      document.getElementById("jxback").onclick = () => { sv.flush(); view(E, j); }; };
    app.onchange = e => { const t = e.target;
      if(t.name === "jxdm"){ J.mode = t.value; sv.later(); const y = scrollY; draw(); scrollTo(0, y); return; }
      if(t.type !== "checkbox") return; const k = J.mode === "garder" ? "on" : "off";
      J[k] = [...app.querySelectorAll(".card input[type=checkbox]:checked")].map(i => i.value); sv.later(); const y = scrollY; draw(); scrollTo(0, y); };
    draw();
  }

  /* ---------------- 🎯 Missions photo : une liste de situations à photographier pendant la fête (par table ou chacun pour soi) ----------------
     f: concerne les personnes fêtées (espacées dans l'ordre d'ouverture, pour éviter la ruée sur elles dès la première minute) */
  /* [id, texte, concerne la personne fêtée, idéale en vidéo] — chaque mission se relève en photo OU en courte vidéo */
  const MISSIONS = [
    ["m01", "La grimace collective de toute la table"], ["m02", "Trinquer avec la table voisine"], ["m03", "Trois générations sur la même photo"],
    ["m04", "Quelqu'un qui danse pieds nus"], ["m05", "Le plus beau chapeau (ou ce qui en fait office)"], ["m06", "Une photo avec le DJ", 0],
    ["m07", "Une pyramide humaine (sans se blesser !)"], ["m08", "Un fou rire en vidéo", 0, 1], ["m09", "Une chorégraphie à au moins 5", 0, 1],
    ["m10", "Un selfie avec quelqu'un que vous ne connaissiez pas avant ce soir"], ["m11", "Un bâillement pris sur le fait"], ["m12", "Toute la table qui fait semblant de dormir"],
    ["m13", "Un bisou… sur la joue d'un inconnu (consentant !)"], ["m14", "Le plus beau saut sur la piste de danse"], ["m15", "Une photo de famille façon années 80"],
    ["m16", "Un objet de la déco détourné avec humour"], ["m17", "Les chaussures de toute la table en cercle"], ["m18", "Le cœur avec les mains, à 10 personnes"],
    ["m19", "Recréer la couverture d'un album célèbre"], ["m20", "Un toast porté en levant le petit doigt"], ["m21", "La photo la plus floue (exprès)"],
    ["m22", "Un selfie avec la personne fêtée", 1], ["m23", "Faire rire la personne fêtée", 1], ["m24", "La personne fêtée portée en triomphe", 1],
    ["m25", "Un câlin de groupe autour de la personne fêtée", 1], ["m26", "Le gâteau (ou le dessert) avant qu'il disparaisse", 1], ["m27", "Recréer une photo d'enfance de la personne fêtée", 1] ];
  function missionsV(E, j, C, lock){
    const app = E.app, R = j.rep || {}, dis = lock ? " disabled" : "", admin = j.role === "admin";
    const J = j.jeux.missions = j.jeux.missions || { on: MISSIONS.filter(x => !x[2] || x[0] === "m22" || x[0] === "m23").slice(0, 12).map(x => x[0]), plus: [], mode: "tables", gain: "course", rythme: 15 };
    J.on = J.on || []; J.plus = J.plus || [];
    const perso = t => String(t).replace(/la personne fêtée/gi, (R.perso || (j.fiche || {}).prenoms || "la personne fêtée"));
    const INV = j.jeux.inv || {}, tables = (INV.tables && INV.tables.length ? INV.tables : String(R.tables_noms || "").split("\n").map(x => x.trim()).filter(Boolean)), nbT = +R.tables || 0;
    const parT = t => (INV.liste || []).filter(x => x.tb === t).length, sansT = (INV.liste || []).filter(x => !x.tb || !tables.includes(x.tb)).length;
    /* liste envoyée au lien invités : missions cochées + missions perso, les « personne fêtée » espacées (jamais deux de suite, pas en premier) */
    const liste = () => { const A = MISSIONS.filter(x => J.on.includes(x[0])).map(x => Object.assign({ id: x[0], t: perso(x[1]), f: !!x[2] }, x[3] ? { v: 1 } : {})).concat(J.plus.map((t, i) => ({ id: "p" + (i + 1), t: String(t).slice(0, 120), f: /f[eê]t[eé]/i.test(t) })));
      const N = A.filter(x => !x.f), F = A.filter(x => x.f), out = []; while(N.length || F.length){ if(N.length) out.push(N.shift()); if(N.length) out.push(N.shift()); if(F.length) out.push(F.shift()); } return out; };
    const sv = saver(E, j, "missions", (a, b) => [diff(a.on, b.on, id => (MISSIONS.find(x => x[0] === id) || [, id])[1]), JSON.stringify(a.plus) !== JSON.stringify(b.plus) ? "missions perso : " + b.plus.join(" ; ") : "",
      a.mode !== b.mode ? "équipes : " + b.mode : "", a.gain !== b.gain ? "gagner : " + b.gain : "", a.rythme !== b.rythme ? "rythme : " + b.rythme + " min" : "", a.debut !== b.debut ? (b.debut ? "lancées" : "arrêtées") : ""].filter(Boolean).join(" · "));
    const chips = (nom, L, v) => `<div class="chips" style="margin-top:8px">${L.map(([k, l]) => `<label class="chip${String(v) === String(k) ? " on" : ""}"><input type="radio" name="${nom}" value="${k}"${String(v) === String(k) ? " checked" : ""}${dis}>${l}</label>`).join("")}</div>`;
    const draw = () => { J.liste = liste();
      const lien = (j.album && j.album.k) || "", base = location.origin + "/album/envoi.html?g=" + encodeURIComponent(E.G);
      app.innerHTML = `<button class="btn sm" id="jxback">← Jeux</button><h1 style="margin-top:14px">🎯 Missions photo</h1>
      <p class="sub">Une liste de situations à prendre en photo (ou en courte vidéo) pendant la fête (« trinquer avec la table voisine », « trois générations sur la même photo »…). Vos invités les relèvent depuis leur téléphone, sur le même lien que pour envoyer leurs photos ; le classement passe sur l'écran. <span class="saved" id="jxsv"></span></p>${choixBar(E, j, "missions", lock)}
      <div class="card"><b style="font-weight:400">Qui joue contre qui ?</b>${chips("jxmm", [["tables", "🍽 Par table"], ["solo", "🙋 Chacun pour soi"]], J.mode)}
        ${J.mode === "tables" ? `<div style="margin-top:8px;padding:10px 12px;border:1px solid var(--line);border-radius:12px">${tables.length
            ? `<b style="font-weight:400">🍽 ${tables.length} table${tables.length > 1 ? "s" : ""}</b><small style="display:block;color:var(--soft);margin-top:2px">${tables.map(t => E.esc(/^\d+$/.test(t) ? "Table " + t : t) + (parT(t) ? " (" + parT(t) + " pers.)" : "")).join(" · ")}${(INV.liste || []).length ? ` · ${sansT} invité${sansT > 1 ? "s" : ""} sans table` : ""}</small>`
            : `<b style="font-weight:400">⚠️ Vos tables ne sont pas encore définies</b><small style="display:block;color:var(--soft);margin-top:2px">${nbT ? nbT + " tables prévues dans le questionnaire. " : ""}Donnez-leur un nom ou un numéro (et placez vos invités si vous le souhaitez).</small>`}
          <button class="btn sm" id="jxmtb" style="margin-top:8px">🍽 ${tables.length ? "Modifier les tables" : "Définir les tables"}</button>
          <small style="display:block;color:var(--soft);margin-top:8px">Le jour J, chaque table a son propre QR code : les convives qui le flashent jouent pour cette table, même si le plan a changé.</small></div>` : ""}
        <b style="font-weight:400;display:block;margin-top:14px">Comment gagner une mission ?</b>${chips("jxmg", [["course", "⚡ La 1re photo la valide"], ["vote", "♥ La photo la plus aimée"]], J.gain)}
        <small style="display:block;color:var(--soft);margin-top:4px">${J.gain === "course" ? "Chaque " + (J.mode === "tables" ? "table" : "joueur") + " marque 1 point par mission relevée." : "Les invités votent ♥ ; la photo la plus aimée de chaque mission rapporte le point."}</small>
        <b style="font-weight:400;display:block;margin-top:14px">À quel rythme ?</b>${chips("jxmr", [[0, "Toutes dès le début"], [10, "Une nouvelle toutes les 10 min"], [15, "Toutes les 15 min"], [20, "Toutes les 20 min"]], J.rythme)}
        <small style="display:block;color:var(--soft);margin-top:4px">Les missions qui concernent la personne fêtée sont espacées, jamais au début.</small></div>
      <div class="card"><b style="font-weight:400">Les missions</b> <small style="color:var(--soft)">(${J.liste.length} choisies)</small>
        ${MISSIONS.map(x => `<label class="jx-g"><input type="checkbox" value="${x[0]}"${J.on.includes(x[0]) ? " checked" : ""}${dis}><span class="t">${E.esc(perso(x[1]))}${x[2] ? ' <span class="jx-tag">🎂 fêtée</span>' : ""}${x[3] ? ' <span class="jx-tag">🎥 idéal en vidéo</span>' : ""}</span></label>`).join("")}
        <label class="f" for="jxmp">Vos missions à vous (une par ligne)</label><textarea id="jxmp"${dis} placeholder="Ex. : Une photo avec le chien de la mariée">${E.esc(J.plus.join("\n"))}</textarea></div>
      ${admin ? `<div class="card priv"><b style="font-weight:400">🔒 Le jour J</b>
        <div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap">${J.debut ? `<span class="jx-tag" style="color:var(--ok)">▶ lancées à ${new Date(J.debut).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span><button class="btn sm" id="jxmstop">⏹ Arrêter</button>` : '<button class="btn pri sm" id="jxmgo">▶ Lancer les missions maintenant</button>'}
        <button class="btn sm" id="jxmqr">🖨 QR codes des tables (PDF)</button><button class="btn sm" data-diapo="1">📺 Diaporama en direct</button></div>
        <small style="display:block;color:var(--soft);margin-top:6px">Le diaporama et les QR utilisent le lien invités de l'album (créé dans la vitrine).</small></div>` : ""}`;
      wireChoix(E, j, "missions");
      document.getElementById("jxback").onclick = () => { sv.flush(); view(E, j); };
      const go = document.getElementById("jxmgo"); go && (go.onclick = () => { J.debut = new Date().toISOString(); sv.later(); sv.flush(); E.toast("▶ Missions lancées"); draw(); });
      const st = document.getElementById("jxmstop"); st && (st.onclick = () => { if(!confirm("Arrêter les missions ? (les photos déjà envoyées restent)")) return; delete J.debut; sv.later(); sv.flush(); draw(); });
      const qr = document.getElementById("jxmqr"); qr && (qr.onclick = () => qrTables(E, j, tables.length ? tables : nbT ? Array.from({ length: Math.min(60, nbT) }, (_, i) => String(i + 1)) : []));
      const tb = document.getElementById("jxmtb"); tb && (tb.onclick = () => { sv.flush(); invites(Object.assign({}, E, { back: () => view(E, j, "missions") }), j, "tables"); });
      app.querySelectorAll("[data-diapo]").forEach(b => b.onclick = () => diapo(E));
    };
    app.onchange = e => { const t = e.target;
      if(t.name === "jxmm") J.mode = t.value; else if(t.name === "jxmg") J.gain = t.value; else if(t.name === "jxmr") J.rythme = +t.value;
      else if(t.type === "checkbox" && /^m\d\d$/.test(t.value)) J.on = [...app.querySelectorAll(".jx-g input:checked")].map(i => i.value);
      else if(t.id === "jxmp") J.plus = t.value.split("\n").map(x => x.trim()).filter(Boolean).slice(0, 30);
      else return; sv.later(); const y = scrollY; draw(); scrollTo(0, y); };
    draw(); sv.later();   // la liste ordonnée (envoyée au lien invités) est enregistrée dès la 1re ouverture
  }
  /* ---------------- 🎨 Portrait-robot : les invités composent le visage des personnes fêtées (coiffure, yeux, peau, vêtements…) ----------------
     j.jeux.portrait = { hotes: [{ n: prénom, ref: id de la photo modèle (choisie par Alexis parmi les photos des invités) }] } */
  /* 🖼 Photobooth (prestation cochée sur la fiche) : les fonds LumaBooth de la soirée ; Alexis les ajoute, les clients les voient */
  function photoboothV(E, j){
    const app = E.app, admin = j.role === "admin"; let T = null;
    const draw = () => { app.innerHTML = `<button class="btn sm" id="jxback">← Animations</button><h1 style="margin-top:14px">🖼 Photobooth</h1>
      <p class="sub">Les photos envoyées par vos invités (lien / QR code) sont mises dans le cadre de la soirée : elles passent sur l'écran géant, rejoignent le dossier « Photobooth » de l'album, et chaque invité peut garder la sienne.</p>
      <div class="card"><h2 style="font-size:21px">Le cadre de la soirée</h2>${T === null ? "<p>Chargement…</p>" : T.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-top:8px">${T.map(t => `<figure style="margin:0"><div style="position:relative;line-height:0"><img src="https://lh3.googleusercontent.com/d/${encodeURIComponent(t.id)}=w500" alt="" style="width:100%;border-radius:8px">${admin ? t.slots.map(z => `<span style="position:absolute;left:${z[0] * 100}%;top:${z[1] * 100}%;width:${z[2] * 100}%;height:${z[3] * 100}%;border:2px dashed #fff;outline:2px dashed #e3342f"></span>`).join("") : ""}</div>
        <figcaption style="display:flex;justify-content:space-between;align-items:center;font-size:12px;margin-top:4px"><span>${t.slots.length} photo${t.slots.length > 1 ? "s" : ""}</span>${admin ? `<button class="btn sm" data-tdel="${t.id}" style="width:auto">🗑</button>` : ""}</figcaption></figure>`).join("")}</div>` : `<p style="color:var(--soft)">${admin ? "Aucun fond pour l'instant." : "Alexis prépare le cadre de votre soirée."}</p>`}</div>
      ${admin ? `<div class="card priv"><h2 style="font-size:21px">🔒 Ajouter des fonds</h2><small style="display:block;color:var(--soft);margin-bottom:8px">Tes fonds LumaBooth (JPG/PNG) : les cases photo (aplats de couleur) sont repérées toutes seules et entourées en pointillés.</small>
        <label class="btn" style="display:inline-block;cursor:pointer">＋ Ajouter des fonds<input type="file" id="pbF" accept="image/jpeg,image/png" multiple hidden></label> <small id="pbSt"></small></div>` : ""}`;
      app.querySelector("#jxback").onclick = () => view(E, j);
      app.querySelectorAll("[data-tdel]").forEach(b => b.onclick = () => { if(!confirm("Retirer ce fond ? Les photos déjà faites restent.")) return; const id = b.dataset.tdel; T = T.filter(t => t.id !== id); draw();
        E.call({ action: "tpldel", album: E.G, pw: E.pw, id }).then(r => { if(!r.ok) throw new Error(r.error); }).catch(err => E.toast("Non retiré (" + err.message + ")")); });
      const F = app.querySelector("#pbF"); if(F) F.onchange = async () => { const L = [...F.files]; F.value = ""; const st = app.querySelector("#pbSt");
        for(const f of L){ st.textContent = "⏳ " + f.name + "…";
          try{ const u = URL.createObjectURL(f), im = new Image(); im.src = u; await im.decode(); const slots = window.TPL.zones(im);
            if(!slots.length){ alert("« " + f.name + " » : aucune case photo trouvée (il faut un aplat de couleur unie, comme les fonds LumaBooth vert / bleu / jaune)."); continue; }
            let blob = f; if(f.size > 12e6){ const c = document.createElement("canvas"), k = 2400 / Math.max(im.naturalWidth, im.naturalHeight); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); blob = await new Promise(ok => c.toBlob(ok, "image/jpeg", .92)); }
            const b = new Uint8Array(await blob.arrayBuffer()); let bin = ""; for(let i = 0; i < b.length; i += 32768) bin += String.fromCharCode.apply(null, b.subarray(i, i + 32768));
            const r = await E.call({ action: "tplput", album: E.G, pw: E.pw, nom: f.name.replace(/\.[^.]+$/, ""), mime: blob.type || "image/jpeg", w: im.naturalWidth, h: im.naturalHeight, slots, data: btoa(bin) }); URL.revokeObjectURL(u);
            if(!r.ok) throw new Error(r.error); T = r.tpl; draw(); }catch(err){ alert("« " + f.name + " » n'a pas pu être ajouté (" + (err.message || err) + ")."); } }
        const s2 = app.querySelector("#pbSt"); if(s2) s2.textContent = ""; };
    };
    draw(); E.call({ action: "tpllist", album: E.G, pw: E.pw }).then(r => { T = r.ok ? r.tpl || [] : []; j.jeux.pbtpl = T.length; draw(); }).catch(() => { T = []; draw(); });
  }
  function portraitV(E, j, C, lock){
    const app = E.app, dis = lock ? " disabled" : "", admin = j.role === "admin", f = j.fiche || {};
    const J = j.jeux.portrait = j.jeux.portrait || { hotes: String(f.prenoms || "").split(/\s*(?:,|&|\bet\b)\s*/i).map(x => x.trim()).filter(Boolean).slice(0, 6).map(n => ({ n })) };
    J.hotes = J.hotes || [];
    const sv = saver(E, j, "portrait", (a, b) => JSON.stringify(a.hotes) !== JSON.stringify(b.hotes) ? "personnes : " + b.hotes.map(x => x.n + (x.ref ? " (photo choisie)" : "")).join(", ") : "");
    let photos = null;
    const draw = () => {
      app.innerHTML = `<button class="btn sm" id="jxback">← Jeux</button><h1 style="margin-top:14px">🎨 Portrait-robot</h1>
      <p class="sub">Sur leur téléphone, vos invités composent le portrait de la ou des personnes fêtées : coiffure, couleur des cheveux et de la peau, yeux, sourcils, bouche, barbe, lunettes, vêtements… Les portraits passent sur l'écran, puis on révèle la vraie photo ! <span class="saved" id="jxsv"></span></p>${choixBar(E, j, "portrait", lock)}
      <div class="card"><b style="font-weight:400">Les personnes à dessiner</b>
        ${J.hotes.map((h, i) => `<div class="row" style="gap:8px;margin-top:8px;flex-wrap:nowrap;align-items:center">
          ${h.ref ? `<img src="https://lh3.googleusercontent.com/d/${encodeURIComponent(h.ref)}=w160" alt="" style="width:44px;height:44px;object-fit:cover;border-radius:10px;flex:none">` : '<span style="width:44px;height:44px;border-radius:10px;background:var(--line);display:inline-flex;align-items:center;justify-content:center;flex:none">🙂</span>'}
          <input data-hn="${i}" value="${E.esc(h.n)}" placeholder="Prénom" maxlength="40"${dis} style="flex:1;min-width:0">
          ${lock ? "" : `<button class="btn sm" data-hdel="${i}" title="Retirer">✕</button>`}</div>`).join("")}
        ${lock || J.hotes.length >= 6 ? "" : '<button class="btn sm" id="jxhadd" style="margin-top:10px">＋ Ajouter une personne</button>'}</div>
      ${admin ? `<div class="card priv"><b style="font-weight:400">🔒 Les photos modèles</b><small style="display:block;color:var(--soft);margin:2px 0 8px">Choisis pour chaque personne la photo à reproduire, parmi les photos envoyées par les invités : elle est montrée aux invités pendant qu'ils composent, et dévoilée à l'écran à la fin.</small>
        ${J.hotes.length ? `<div class="chips" id="jxhsel">${J.hotes.map((h, i) => `<span class="chip${i === (J._sel || 0) ? " on" : ""}" data-hs="${i}">${E.esc(h.n || "Personne " + (i + 1))}</span>`).join("")}</div>
        <div class="row" style="margin-top:10px;gap:8px;flex-wrap:wrap"><label class="btn sm" style="cursor:pointer">📤 Importer depuis mon téléphone<input type="file" accept="image/*" id="jxpimp" hidden></label><small id="jxpst" style="color:var(--soft)"></small></div>
        <div id="jxph" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:6px;margin-top:10px">${photos === null ? '<small style="color:var(--soft)">Chargement des photos…</small>' : (photos.length || J.hotes.some(h => h.ref)) ? [...new Set([...J.hotes.map(h => h.ref).filter(Boolean), ...photos])].map(p => `<img data-ref="${E.esc(p)}" src="https://lh3.googleusercontent.com/d/${encodeURIComponent(p)}=w200" alt="" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;cursor:pointer;${(J.hotes[J._sel || 0] || {}).ref === p ? "outline:3px solid var(--acc,#b08d4a)" : ""}">`).join("") : '<small style="color:var(--soft);grid-column:1/-1">Pas encore de photo envoyée par les invités : importe-la depuis ton téléphone (elle reste cachée jusqu\'à la révélation), ou choisis-en une parmi celles des invités.</small>'}</div>` : ""}</div>` : ""}`;
      wireChoix(E, j, "portrait");
      document.getElementById("jxback").onclick = () => { sv.flush(); view(E, j); };
      const ad = document.getElementById("jxhadd"); ad && (ad.onclick = () => { J.hotes.push({ n: "" }); sv.later(); draw(); });
      app.querySelectorAll("[data-hdel]").forEach(b => b.onclick = () => { J.hotes.splice(+b.dataset.hdel, 1); J._sel = 0; sv.later(); draw(); });
      app.querySelectorAll("[data-hs]").forEach(b => b.onclick = () => { J._sel = +b.dataset.hs; draw(); });
      const imp = document.getElementById("jxpimp"); imp && (imp.onchange = async () => { const fi = imp.files[0], h = J.hotes[J._sel || 0]; if(!fi || !h) return; const st = document.getElementById("jxpst"); st.textContent = "⏳ Envoi de la photo…";
        try{ const data = await new Promise((ok, ko) => { const im = new Image(), u = URL.createObjectURL(fi); im.onload = () => { const k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg", .88).split(",")[1]); }; im.onerror = ko; im.src = u; });
          const r = await E.call({ action: "portmodele", album: E.G, pw: E.pw, hote: h.n, mime: "image/jpeg", data }); if(!r.ok) throw new Error(r.error);
          h.ref = r.id; sv.later(); sv.flush(); E.toast("📸 Photo modèle importée pour " + (h.n || "cette personne")); draw(); }
        catch(err){ st.textContent = "Impossible d'envoyer la photo (" + (err.message || "format") + ")"; } });
      app.querySelectorAll("[data-ref]").forEach(im => im.onclick = () => { const h = J.hotes[J._sel || 0]; if(!h) return; h.ref = h.ref === im.dataset.ref ? "" : im.dataset.ref; if(!h.ref) delete h.ref; sv.later(); sv.flush(); E.toast(h.ref ? "📸 Photo modèle choisie pour " + (h.n || "cette personne") : "Photo retirée"); draw(); });
    };
    app.oninput = e => { const t = e.target; if(t.dataset.hn == null) return; J.hotes[+t.dataset.hn].n = t.value.trim().slice(0, 40); sv.later(); };
    draw(); sv.later();
    if(admin) (async () => { try{ const g = await E.call({ action: "guestlink", album: E.G, pw: E.pw }); if(!g.ok) throw 0;
      const l = await E.call({ action: "gstlist", album: E.G, k: g.k });
      photos = (l.res || []).filter(x => !x.v && !x.txt).map(x => x.id).slice(0, 120); }catch(e){ photos = []; } draw(); })();
  }

  /* ---------------- ✨ Révélation photos : tous les réglages (Alexis) ; les clients voient seulement le principe et l'heure ---------------- */
  const rvQuand = h => { const d = new Date(h); return isNaN(d) ? "" : d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }) + " à " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); };
  const RVD = { max: 12, debut: "", fin: 15, pellicule: false, heure: "", decl: "deux", reb: 60, msg: "Bonne année !", effet: "flou", confettis: true, delai: 5, duree: 6, auteur: true, mosaique: true, altd: 3, alta: 1, altf: 10, galerie: "5", qui: "tous" };
  /* 📦 cube photo : jeux.choix.cubes = propose (visible, sans réponse) | oui | avoir | non ; absent = pas proposé */
  /* la vignette « cube » du photobooth suit la réponse : petit fichier dans le dossier caché « _cubes » (lu par envoi.html), écrit seulement s'il change */
  async function cubeNote(E, on){ try{ const M = await import("/album/cubes-reglage.js?v=3"), r = await M.lire(E.G); if(on ? r.cube : r.c !== "1" && !r.cube) return;
      const c = document.createElement("canvas"); c.width = c.height = 32; const q = await E.call({ action: "putfiles", album: E.G, pw: E.pw, folderName: M.DOS, items: [{ name: `cube-c-${Date.now()}-${on ? 1 : 0}.jpg`, data: c.toDataURL("image/jpeg").split(",")[1] }] }); if(!q.ok) throw new Error(q.error); }catch(e){ console.warn("cube", e); } }
  /* 🎨 décors du cube, rangés dans la fiche : jeux.choix.cubes_mur (le mur) et cubes_grp (départ des montages : « mur », « nature » ou un habillage) ; copiés dans « _cubes » par les pages d'Alexis (cubes-reglage.js, copieFiche) */
  const cubCopie = (E, j) => { if(j.role !== "admin") return; import("/album/cubes-reglage.js?v=7").then(M => M.copieFiche(E.G, (j.jeux || {}).choix, b => E.call(Object.assign({ album: E.G, pw: E.pw }, b)))).catch(e => console.warn("cube", e)); };
  function murV(E, j, lock){ const box = document.getElementById("cmur"), bg = document.getElementById("cgrp"); if(!box) return; const f = j.fiche || {}, titre = GENTPL.texteDepart(j), ch = () => j.jeux.choix || {}, mur = () => ch().cubes_mur || "", menu = () => import("/album/cube-menu.js?v=7"); let H = [];
    const grp = () => ch().cubes_grp || (!mur() && H[0]) || "mur", grpTxt = () => grp() === "mur" ? mur() : grp(), met = (el, c, l) => { c.style.cssText = "width:100%;height:100%;display:block"; c.setAttribute("role", "img"); c.setAttribute("aria-label", l); if(el.isConnected) el.replaceChildren(c); };
    const puces = () => document.querySelectorAll("#cgrpc .chip").forEach(c => { const i = c.querySelector("input"), g = grp(); i.checked = i.value === (g === "mur" || g === "nature" ? g : "autre"); c.classList.toggle("on", i.checked); });
    const vue = async () => { puces(); try{ const m = await menu(); met(box, await m.vueMur(mur(), titre), "Aperçu du mur de cubes"); met(bg, await m.vueMur(grpTxt(), titre, true), "Aperçu d'un montage de groupe"); document.getElementById("cgrpb").hidden = grp() === "mur" || grp() === "nature"; }catch(e){ console.warn("mur", e); } };
    const note = async (k, v, mot) => { const nv = Object.assign({}, ch(), { [k]: v }), q = await E.call({ action: "espjeu", album: E.G, pw: E.pw, g: "choix", data: nv, resume: "cubes : " + mot, who: f.prenoms || "" }); if(!q.ok) throw new Error(q.error); j.jeux.choix = nv; E.toast("✓ Enregistré"); vue(); cubCopie(E, j); };
    const ouvre = async (b, g) => { b.disabled = true; try{ const m = await menu(); await m.choisirMur({ grp: g, txt: g ? grpTxt() : mur(), titre, H, fini: t => note(g ? "cubes_grp" : "cubes_mur", t, g ? "décor des montages" : "thème du mur") }); }catch(e){ console.warn("mur", e); E.toast("Ouverture impossible, réessayez"); } b.disabled = false; };
    (async () => { try{ H = (await (await import("/album/cubes-reglage.js?v=7")).lire(E.G)).h; H = H[0] === "nature" ? [] : H.filter(x => x !== "nature"); }catch(e){} vue(); cubCopie(E, j); })();
    const bm = document.getElementById("cmurb"), ba = document.getElementById("cgrpb"); bm.onclick = () => ouvre(bm); ba.onclick = () => ouvre(ba, true);
    document.getElementById("cgrpc").onchange = async e => { e.stopPropagation(); const v = e.target.value; if(v === "autre"){ await ouvre(ba, true); puces(); return; } try{ await note("cubes_grp", v, "décor des montages"); }catch(err){ E.toast("Non enregistré (" + err.message + ")"); puces(); } }; }
  function cubesV(E, j, C, lock){
    const app = E.app, admin = j.role === "admin", v = ((j.jeux || {}).choix || {}).cubes || "", u = "g=" + encodeURIComponent(E.G);
    app.innerHTML = `<button class="btn sm" id="jxback">← Animations</button><h1 style="margin-top:14px">📦 Cube photo</h1>
      <p class="sub">Vos invités se glissent, seuls ou à deux, dans un cube. Chaque portrait est découpé tout seul et rejoint un grand mur de cubes, en direct sur l'écran. Après la fête, le mur complet et un montage par famille peuvent rejoindre l'album.</p>
      ${admin && !v ? `<div class="card priv"><b style="font-weight:400">🔒 Pas encore proposé à tes clients</b><small style="display:block;color:var(--soft);margin:4px 0 10px">Tes clients ne voient pas cette animation tant que tu ne la proposes pas.</small><div class="row"><button class="btn pri" data-cu="propose">Proposer à mes clients</button><button class="btn" data-cu="oui">C'est prévu</button></div></div>` : choixBar(E, j, "cubes", lock)}
      ${admin && v ? `<div class="card priv"><div class="row"><button class="btn sm" data-cu="">Ne plus proposer</button></div><small style="display:block;color:var(--soft);margin-top:6px">L'animation redevient invisible pour tes clients et leur réponse est effacée.</small></div>` : ""}
      ${admin || v && v !== "non" ? `<div class="card"><h2>🎨 Le mur de cubes</h2><small style="display:block;color:var(--soft);margin:-4px 0 10px">Toutes les photos individuelles le rejoignent, dans un seul décor pour toute la soirée.</small><div id="cmur" style="aspect-ratio:5/3;border-radius:8px;overflow:hidden;background:#1b1d1d"></div><div class="row" style="margin-top:12px"><button class="btn pri" id="cmurb"${lock ? " disabled" : ""}>🎨 Choisir le décor du mur</button></div></div>
      <div class="card"><h2>🖼 Les montages des groupes</h2><small style="display:block;color:var(--soft);margin:-4px 0 10px">Au photobooth, le premier montage se fait tout seul dans ce décor. Chaque groupe peut ensuite changer le sien.</small><div class="chips" id="cgrpc">${[["mur", "Comme le mur"], ["nature", "Cube nature"], ["autre", "Un autre décor"]].map(([k, l]) => `<label class="chip"><input type="radio" name="cgrp" value="${k}"${lock ? " disabled" : ""}> ${l}</label>`).join("")}</div><div id="cgrp" style="aspect-ratio:3/2;border-radius:8px;overflow:hidden;background:#1b1d1d;margin-top:12px"></div><div class="row" style="margin-top:12px"><button class="btn" id="cgrpb" hidden${lock ? " disabled" : ""}>🎨 Modifier ce décor</button></div></div>` : ""}
      ${admin ? `<div class="card priv"><h2>🔒 À emporter</h2><ul style="margin:0;padding-left:20px;line-height:1.7"><li>Le cube</li><li>Un fond noir</li><li>Un support à hauteur de buste (tonneau, table haute)</li><li>Le photobooth, avec son éclairage</li><li>Un écran, pour le mur en direct</li></ul><small style="display:block;color:var(--soft);margin-top:8px">Le cube doit être entier dans l'image, sinon la photo n'est pas reconnue.</small></div>
      <div class="card priv"><h2>🔒 Tes outils</h2><small style="display:block;color:var(--soft);margin:-4px 0 10px">Toujours disponibles, même si l'animation n'est pas cochée.</small><div class="row"><a class="btn" target="_blank" href="/album/telecommande.html?${u}&t=${encodeURIComponent((j.fiche || {}).titre || "")}">📺 Télécommande</a><a class="btn" target="_blank" href="/album/?${u}">🖼 Galerie</a></div>
      <small style="display:block;color:var(--soft);margin-top:8px">Le mur en direct : télécommande, « Ce qui passe à l'écran », « 📦 Mur de cubes ». Le mur complet et les montages par famille : galerie, « Gérer l'album », « 📦 Cubes photos ».</small></div>` : ""}`;
    document.getElementById("jxback").onclick = () => view(E, j); wireChoix(E, j, "cubes"); if(admin && (v === "oui" || v === "non")) cubeNote(E, v === "oui"); murV(E, j);
    app.onclick = e => { const b = e.target.closest("[data-cu]"); if(!b) return; const x = b.dataset.cu, avant = j.jeux.choix || {}; if(!x && ["oui", "avoir", "non"].includes(v) && !confirm("Ne plus proposer le cube photo ? La réponse enregistrée est effacée.")) return;
      const nv = Object.assign({}, avant); if(x) nv.cubes = x; else delete nv.cubes; app.querySelectorAll("[data-cu]").forEach(z => { z.disabled = true; });
      E.call({ action: "espjeu", album: E.G, pw: E.pw, g: "choix", data: nv, resume: "cubes : " + ({ propose: "proposé aux clients", oui: "oui" }[x] || "plus proposé"), who: "Alexis" }).then(q => { if(!q.ok) throw new Error(q.error); j.jeux.choix = nv; if(x !== "oui") cubeNote(E, false); E.toast("✓ Noté"); cubesV(E, j, C, lock); })
        .catch(err => { E.toast("Non enregistré (" + err.message + ")"); app.querySelectorAll("[data-cu]").forEach(z => { z.disabled = false; }); }); };
  }
  function revelV(E, j){
    const app = E.app, admin = j.role === "admin", date = (j.fiche || {}).date || "", J = j.jeux.revel = Object.assign({}, RVD, j.jeux.revel || {});
    const minuit = () => { if(!/^\d{4}-\d\d-\d\d$/.test(date)) return ""; const x = new Date(date + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10) + "T00:00"; };
    const back = () => { document.getElementById("jxback").onclick = () => { sv && sv.flush(); view(E, j); }; }; let sv = null;
    if(!admin){ app.innerHTML = `<button class="btn sm" id="jxback">← Animations</button><h1 style="margin-top:14px">✨ Révélation photos</h1>
      <p class="sub">Pendant la fête, vos invités prennent des photos depuis leur téléphone. Elles restent floutées, puis se dévoilent toutes d'un coup sur l'écran${J.heure ? ", " + E.esc(rvQuand(J.heure)) : ""}. L'album s'ouvre ensuite.</p>
      <div class="card">Alexis s'occupe des réglages. Une envie particulière (heure, message à l'écran) ? Dites-le-lui.</div>`; back(); return; }
    const LAB = { max: "photos par invité", debut: "ouverture", fin: "fin des envois", pellicule: "pellicule", heure: "heure", decl: "déclenchement", reb: "compte à rebours", msg: "message", effet: "effet", confettis: "confettis", delai: "avant le diaporama", duree: "durée par photo", auteur: "prénom", mosaique: "mosaïque floutée", altd: "diaporama habituel (min)", alta: "écran d'attente (min)", altf: "attente seule avant l'heure (min)", galerie: "ouverture de la galerie", qui: "visible par" };
    sv = saver(E, j, "revel", (a, b) => Object.keys(LAB).filter(k => a[k] !== b[k] && !(a[k] == null && b[k] === RVD[k])).map(k => LAB[k] + " : " + b[k]).join(" · "));
    /* un choix rapide ou une valeur libre : tout est réglable */
    const nb = (k, l, L, u, aide) => { const v = J[k], libre = !L.some(x => String(x[0]) === String(v)); return `<label class="f" style="margin-top:14px">${l}</label><div class="chips">${L.map(([x, t]) => `<button type="button" class="chip${String(v) === String(x) ? " on" : ""}" data-rk="${k}" data-rv="${x}" style="font:inherit;cursor:pointer;min-height:44px">${t}</button>`).join("")}
      ${u ? `<span style="display:inline-flex;align-items:center;gap:6px"><input type="number" inputmode="numeric" min="0" data-rn="${k}" value="${libre ? E.esc(v) : ""}" placeholder="Autre" aria-label="${l} : autre valeur" style="width:84px;min-height:44px">${u}</span>` : ""}</div>${aide ? `<small style="display:block;color:var(--soft);margin-top:4px">${aide}</small>` : ""}`; };
    const on = [["true", "Oui"], ["false", "Non"]];
    /* 🕐 sous chaque date : ce qui est compris, et une alerte si ce n'est pas le jour de la fête (l'iPhone propose la date d'aujourd'hui).
       La date n'est jamais changée d'office : un essai se fait souvent un autre jour. */
    const jourFete = k => { const v = J[k], h = v.slice(11, 16); if(!v || !minuit()) return ""; const nuit = +h.slice(0, 2) < 8 && k === "heure"; return (nuit ? minuit().slice(0, 10) : date) + "T" + h; };
    const info = k => { const v = J[k], al = t => `<small style="display:block;color:var(--warn);margin-top:4px">⚠️ ${t}</small>`; if(!v) return k === "heure" && J.decl !== "bouton" ? al("Heure à régler : sans elle, la révélation ne part qu'au bouton.") : "";
      const jf = jourFete(k), loin = jf && v.slice(0, 10) !== jf.slice(0, 10);
      return `<small style="display:block;color:var(--soft);margin-top:4px">🕐 ${E.esc(rvQuand(v))}</small>` + (k === "debut" && J.heure && v >= J.heure ? al("L'ouverture est après la révélation.") : "")
        + (loin ? al(v.slice(0, 10) === date ? "C'est la nuit qui précède la fête." : "Ce n'est pas le jour de la fête (parfait pour un essai).") + `<button type="button" class="btn sm" data-rj="${k}" style="margin-top:6px;min-height:44px">📅 Mettre ${E.esc(rvQuand(jf))}</button>` : ""); };
    /* iPhone : le sélecteur envoie des « change » pendant qu'on tourne les roues ; on enregistre sans jamais redessiner la page, sinon le champ ouvert est détruit et l'heure perdue (même correction que les moments du déroulé) */
    const infos = () => app.querySelectorAll("[data-ri]").forEach(x => { x.innerHTML = info(x.dataset.ri); });
    const draw = () => { app.innerHTML = `<button class="btn sm" id="jxback">← Animations</button><h1 style="margin-top:14px">✨ Révélation photos</h1>
      <p class="sub">Les invités prennent des photos depuis leur téléphone. Elles restent floutées, puis se dévoilent d'un coup sur l'écran. <span class="saved" id="jxsv"></span></p>${choixBar(E, j, "revel", false).replace("Ce jeu vous tente ?", "Prévue pour cet événement ?").replace('id="jxchx"', 'id="jxchx" data-rvc="1"')}
      <div class="card priv"><h2 style="font-size:23px">1. Prise de photos</h2>
        ${nb("max", "Photos par invité", [[6, "6"], [12, "12"], [24, "24"], [0, "Illimité"]], "photos")}
        <label class="f" style="margin-top:14px" for="rvdeb">Ouverture des envois</label><input type="datetime-local" id="rvdeb" data-rd="debut" value="${E.esc(J.debut)}" style="width:100%;max-width:100%;min-width:0;box-sizing:border-box"><div data-ri="debut">${info("debut")}</div><small style="display:block;color:var(--soft);margin-top:4px">Vide : au début de l'événement.</small>
        ${nb("fin", "Fin des envois avant la révélation", [[0, "Pile à l'heure"], [5, "5 min"], [15, "15 min"], [30, "30 min"]], "min")}
        ${nb("pellicule", "Autoriser les photos de la pellicule", on, "", "Non : le bouton ouvre directement l'appareil photo.")}</div>
      <div class="card priv"><h2 style="font-size:23px">2. Révélation</h2>
        <label class="f" for="rvh">Date et heure</label><div class="row" style="gap:8px;flex-wrap:wrap"><input type="datetime-local" id="rvh" data-rd="heure" value="${E.esc(J.heure)}" style="flex:1;min-width:210px;max-width:100%;box-sizing:border-box">${minuit() ? '<button type="button" class="btn sm" id="rvmin">🌙 Minuit</button>' : ""}</div>
        <div data-ri="heure">${info("heure")}</div>
        ${nb("decl", "Déclenchement", [["heure", "⏰ Heure fixe"], ["bouton", "👆 Bouton"], ["deux", "Les deux"]], "")}
        ${nb("reb", "Compte à rebours", [[10, "10 s"], [30, "30 s"], [60, "1 min"], [120, "2 min"], [300, "5 min"], [600, "10 min"]], "s", J.reb > 60 ? "En transparence : les photos continuent de défiler dessous." : "Plein écran. À partir de 2 min, il passe en transparence sur le diaporama.")}
        <label class="f" style="margin-top:14px" for="rvmsg">Message</label><input id="rvmsg" data-rt="msg" maxlength="80" value="${E.esc(J.msg)}">
        <label class="f" style="margin-top:14px">🎵 Musique</label>${musRv()}
        ${nb("effet", "Effet", [["flou", "Flou vers net"], ["fondu", "Fondu"]], "")}${nb("confettis", "Confettis", on, "")}</div>
      <div class="card priv"><h2 style="font-size:23px">3. Écran géant</h2>
        ${nb("mosaique", "Mosaïque floutée en attendant", on, "", "Avec le QR code et le compteur de photos.")}
        ${nb("altd", "En attendant : diaporama habituel", [[0, "Jamais"], [2, "2 min"], [3, "3 min"], [5, "5 min"]], "min", "Il alterne avec l'écran d'attente : photobooth, défis, missions et classement restent visibles.")}
        ${J.altd ? nb("alta", "Puis écran d'attente", [[1, "1 min"], [2, "2 min"], [3, "3 min"]], "min") + nb("altf", "Écran d'attente seul avant la révélation", [[0, "Non"], [5, "5 min"], [10, "10 min"], [15, "15 min"]], "min") : ""}
        ${nb("delai", "Mur de photos avant le diaporama", [[0, "Aussitôt"], [2, "2 min"], [5, "5 min"], [10, "10 min"]], "min")}
        ${nb("duree", "Durée par photo", [[4, "4 s"], [6, "6 s"], [8, "8 s"], [12, "12 s"]], "s")}${nb("auteur", "Prénom de l'auteur", on, "")}</div>
      <div class="card priv"><h2 style="font-size:23px">4. Téléphones des invités</h2>
        ${nb("galerie", "Ouverture de la galerie", [["0", "En même temps"], ["5", "5 min après"], ["30", "30 min après"], ["lendemain", "Le lendemain 10 h"]], "min")}
        ${nb("qui", "Visible par", [["tous", "Tous les invités"], ["clients", "Clients seulement"]], "")}</div>
      <div class="card priv"><b style="font-weight:400">Pendant la soirée</b><small style="display:block;color:var(--soft);margin:4px 0 8px">Révéler, Pause, +5 min, Masquer et Re-flouter sont sur la télécommande. Tu es le seul à voir les photos avant l'heure.</small><a class="btn sm" target="_blank" href="/album/telecommande.html?g=${encodeURIComponent(E.G)}&t=${encodeURIComponent((j.fiche || {}).titre || "")}">📱 Télécommande</a></div>`;
      wireChoix(E, j, "revel"); back(); const m = document.getElementById("rvmin"); m && (m.onclick = () => maj("heure", minuit())); };
    /* 🎵 musique calée sur la révélation : un moment du déroulé (« Révélation photos », ou celui déjà programmé à la même heure, ex. « Nouvelle année ») */
    const LM = window.LIENS_MUS, PGM = window.PROGMUS, momRv = () => { const M = ((j.jeux.musique || {}).moments || []), n = LM.duJour(J.heure, date), P = M.filter(m => m.pg && m.pg.on); return P.find(m => m.lien === "revel") || (n != null && P.find(m => PGM.heure(m, j.rep || {}) === n)) || null; };
    function musRv(){ const m = momRv(); if(!m) return `<button type="button" class="btn" data-rmus="1" style="min-height:44px">＋ Choisir la musique</button><small style="display:block;color:var(--soft);margin-top:4px">L'instant du morceau que tu choisis tombe pile à la révélation.</small>`;
      const x = PGM.morceau(m), s = PGM.etat(m, PGM.heure(m, j.rep || {})); return `<div style="font-size:16px">${x ? E.esc(x.titre) + (x.artiste ? " · " + E.esc(x.artiste) : "") : "Aucun morceau"}</div><small style="display:block;color:var(${s.ok ? "--soft" : "--warn"});margin:4px 0 8px">${E.esc(s.msg)} Réglée dans le moment « ${E.esc(m.l)} ».</small><button type="button" class="btn sm" data-rmus="1" style="min-height:44px">Modifier</button>`; }
    async function ouvreMus(){ sv.flush(); let m = momRv(); if(!m){ const M = j.jeux.musique = j.jeux.musique || MUSIQUE.neuf(j); M.sans = (M.sans || []).filter(x => x !== "revel"); LM.lier(j); m = M.moments.find(x => x.lien === "revel");
        if(!m){ m = { l: "Révélation photos", t: [], lien: "revel", auto: true }; M.moments.push(m); LM.lier(j); } m.pg = Object.assign({ avec: "vdj" }, m.pg || {}, { on: true, rv: true });
        try{ const r = await E.call({ action: "espjeu", album: E.G, pw: E.pw, g: "musique", data: M, resume: "⏰ Révélation photos : musique automatique", who: "Alexis" }); if(!r.ok) throw new Error(r.error); }catch(err){ E.toast("Non enregistré (" + err.message + ")"); return; } }
      app.onclick = app.onchange = app.oninput = null; MUSIQUE.view(E, j, "deroule", m.id); }
    const maj = (k, v) => { J[k] = v; sv.later(); const y = scrollY; draw(); scrollTo(0, y); };
    app.onclick = e => { if(e.target.closest("[data-rmus]")){ ouvreMus(); return; } const q = e.target.closest("[data-rj]"); if(q){ maj(q.dataset.rj, jourFete(q.dataset.rj)); return; } const b = e.target.closest("[data-rk]"); if(!b) return; const k = b.dataset.rk, v = b.dataset.rv; maj(k, typeof RVD[k] === "boolean" ? v === "true" : typeof RVD[k] === "number" ? +v : v); };
    app.onchange = e => { const d = e.target.dataset; if(d.rn){ const n = Math.max(0, Math.floor(+e.target.value || 0)); if(e.target.value !== "") maj(d.rn, typeof RVD[d.rn] === "number" ? n : String(n)); } else if(d.rd){ J[d.rd] = e.target.value; sv.later(); infos(); } };
    app.oninput = e => { if(e.target.dataset.rt){ J.msg = e.target.value; sv.later(); } };
    draw();
  }

  /* 📺 diaporama en direct de tout ce qu'envoient les invités (photos, vidéos, défis, missions, photobooth), avec le lien invités */
  async function diapo(E){ const w = window.open("", "_blank");
    try{ const r = await E.call({ action: "guestlink", album: E.G, pw: E.pw }); if(!r.ok) throw new Error(r.error);
      w.location.href = location.origin + "/album/diaporama.html?g=" + encodeURIComponent(E.G) + "&k=" + encodeURIComponent(r.k); }catch(err){ w && w.close(); E.toast("Lien invités introuvable (" + err.message + ")"); } }
  /* 🖨 une page à imprimer : un QR par table (le lien invités + la table), prêt à poser sur les tables */
  async function qrTables(E, j, tables){   /* une carte QR par table, mise en page dans l'outil d'affiche (format 10×15 de la DNP par défaut) */
    const w = window.open("", "_blank");
    try{ const r = await E.call({ action: "guestlink", album: E.G, pw: E.pw }); if(!r.ok) throw new Error(r.error); const f = j.fiche || {};
      w.location.href = location.origin + "/album/affiche.html?g=" + encodeURIComponent(E.G) + "&k=" + encodeURIComponent(r.k) + "&t=" + encodeURIComponent(f.titre || "") + "&d=" + encodeURIComponent(f.date || "") + "&p=" + encodeURIComponent(f.prenoms || "")
        + "&tb=" + encodeURIComponent((tables.length ? tables : []).join("|")); }
    catch(err){ w && w.close(); E.toast("Lien invités introuvable (" + err.message + ") : crée-le d'abord dans la vitrine."); }
  }


  const IAU = {};   /* univers proposés par l'IA : catégorie et public (pour « À ma trame ») */
  /* ---------------- binômes ---------------- */
  /* présélection selon le nombre de joueurs : garde les groupes déjà choisis, prend d'abord ceux d'Alexis (def), puis complète en répartissant entre les catégories.
     tombe pile sur le nombre voulu (sinon 1 ou 2 personnages en réserve) ; jamais deux fois le même personnage, ni deux groupes du même univers tant qu'il reste d'autres choix.
     o : { sep, adultes, enfants, petits, garde: [ids], duos: [[persos]], eviter } → ids à ajouter */
  const plat = t => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  function presel(bin, o){
    const persos = x => x.m.map(plat), univ = x => plat(x.nom.split(/ - | et /)[0]), garde = bin.filter(x => (o.garde || []).includes(x.id)), ajout = [];
    const pris = new Set(garde.flatMap(persos).concat((o.duos || []).flat().map(plat))), univers = new Set(garde.map(univ));
    const evTxt = " " + plat(o.eviter) + " ", evMots = String(o.eviter || "").split(/[,;\n\/]|\bet\b/).map(t => plat(t).replace(/^((pas|de|d|du|des|le|la|les|l|eviter|sans|aucun|rien|sur) )+/, "")).filter(t => t.length > 2);
    const evite = x => [univ(x)].concat(persos(x)).some(t => t.length > 2 && evTxt.includes(" " + t + " ")) || evMots.some(t => (" " + plat([x.nom, x.cat].concat(x.m).join(" ")) + " ").includes(" " + t + " "));
    const remplir = (but, ok) => {
      const zone = bin.filter(ok), nb = L => L.reduce((s, x) => s + x.n, 0);
      let reste = but - nb(garde.filter(ok)) - (o.duos && ok({ pub: "Tous" }) ? o.duos.reduce((s, d) => s + d.length, 0) : 0);
      const libres = () => zone.filter(x => x.n > 1 && !garde.includes(x) && !ajout.includes(x) && !(x.pub === "Adulte" && o.petits && !o.sep) && !evite(x) && !persos(x).some(p => pris.has(p)));
      const prendre = x => { ajout.push(x); persos(x).forEach(p => pris.add(p)); univers.add(univ(x)); reste -= x.n; };
      const part = x => (nb(garde.concat(ajout).filter(y => ok(y) && y.cat === x.cat)) + x.n) / nb(zone.filter(y => y.cat === x.cat));
      while(reste > 0){
        const L = libres(); if(!L.length) break;
        let T = L.filter(x => x.n === reste || x.n <= reste - 2);
        if(!T.length){ const min = Math.min(...L.map(x => x.n)); prendre(L.find(x => x.n === min)); break; }   // plus rien ne tombe juste : le plus petit groupe, le surplus reste en réserve
        for(const f of [x => !univers.has(univ(x)), x => x.def]){ const U = T.filter(f); if(U.length) T = U; }
        prendre(T.reduce((a, x) => part(x) < part(a) - 1e-9 ? x : a));
      } };
    if(o.sep){ remplir(o.adultes, x => x.pub !== "Enfant"); remplir(o.enfants, x => x.pub === "Enfant"); } else remplir(o.adultes, () => true);
    return ajout.map(x => x.id);
  }
  function binomes(E, j, C, lock){
    const app = E.app, f = j.fiche || {}, rep = j.rep || {};
    const neuf = !j.jeux.bin, J = j.jeux.bin = j.jeux.bin || { on: [], duos: [], titre: "", eviter: "" };
    const nn = k => parseInt(String(rep[k] || "").replace(/\D/g, "")) || 0;
    /* enfants de 4 à 10 ans : à part (personnages pour enfants) ou mêlés aux adultes s'ils sont peu nombreux ; les moins de 4 ans ne jouent pas, les 11-15 ans jouent avec les adultes */
    const ci = (() => { const L = ((j.jeux || {}).inv || {}).liste || []; if(!L.some(x => x.a)) return null; const n = k => L.filter(x => x.a === k).length; return { grands: n("A") + n("T"), petits: n("E") }; })();   // la liste des invités, si les âges y sont, passe avant le questionnaire
    const petits = ci ? ci.petits : nn("enf10"), grands = ci ? ci.grands : (nn("ad_repas") || parseInt(f.invites) || 0) + nn("enf15");
    if(J.sep == null) J.sep = petits >= 8;
    const calc = () => { J.adultes = J.sep ? grands : grands + petits; J.enfants = J.sep ? petits : 0; };
    calc();
    const aAjouter = garde => presel(C.bin, { sep: J.sep, adultes: J.adultes, enfants: J.enfants, petits, garde, duos: duos(), eviter: [J.eviter, rep.bin_eviter].filter(Boolean).join("\n") });
    const byId = Object.fromEntries(C.bin.map(x => [x.id, x])), cats = [...new Set(C.bin.map(x => x.cat))];
    /* ligne d'un groupe perso : « Univers — Perso 1 / Perso 2 » (l'univers est facultatif) */
    const ligne = x => { const k = x.indexOf(" — "); return k > 0 ? { u: x.slice(0, k).trim(), m: x.slice(k + 3).split("/").map(s => s.trim()).filter(String) } : { u: "", m: x.split("/").map(s => s.trim()).filter(String) }; };
    const duos = () => (J.duos || []).map(x => ligne(x).m).filter(x => x.length > 1);
    const duosU = () => (J.duos || []).map(ligne).filter(x => x.m.length > 1);
    if(neuf) J.on = J.adultes + J.enfants ? aAjouter([]) : C.bin.filter(x => x.def).map(x => x.id);   // nombre d'invités inconnu : la présélection d'Alexis telle quelle
    const TAILLE = n => ["", "", "Duo", "Trio", "Quatuor", "Quintette", "Sextuor"][n] || n + " personnages";
    const nrm = t => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
    const sv = saver(E, j, "bin", (a, b) => [diff(a.on, b.on, id => (byId[id] || {}).nom || id), JSON.stringify(a.duos) !== JSON.stringify(b.duos) ? "duos perso : " + (b.duos || []).join(" ; ") : "",
      a.titre !== b.titre ? "titre : " + b.titre : "", a.eviter !== b.eviter ? "à éviter : " + b.eviter : "", a.preuve !== b.preuve ? "preuve : " + b.preuve : "", a.format !== b.format ? "cartes : " + (b.format === "num" ? "sur téléphone" : "papier") : ""].filter(Boolean).join(" · "));
    const dis = lock ? " disabled" : "";
    const titreDef = (f.titre || "") + (f.date ? " – " + E.fdate(f.date, { day: "2-digit", month: "2-digit", year: "numeric" }) : "");
    app.innerHTML = `<button class="btn sm" id="jxback">← Jeux</button><h1 style="margin-top:14px">🎭 Jeu des binômes</h1>
      <p class="sub">Chaque invité reçoit une étiquette avec un personnage, et doit retrouver son ou ses partenaires (Tom… et Jerry !). Cochez les groupes qui vous plaisent : il en faut autant que d'invités. <span class="saved" id="jxsv"></span></p>${choixBar(E, j, "bin", lock)}
      <div class="card"><b style="font-weight:400">Les enfants de 4 à 10 ans${petits ? ` (${petits} prévus)` : ""}</b>
        <small style="display:block;color:var(--soft);margin:2px 0 8px">À part, ils cherchent entre eux des personnages qu'ils connaissent (👶). S'ils sont peu nombreux, mieux vaut les mêler aux adultes. Les moins de 4 ans ne jouent pas ; les 11-15 ans jouent avec les adultes.</small>
        <div class="chips" id="jxsep"><label class="chip${J.sep ? "" : " on"}"><input type="radio" name="jxsep" value="0"${J.sep ? "" : " checked"}${dis}>Avec les adultes</label><label class="chip${J.sep ? " on" : ""}"><input type="radio" name="jxsep" value="1"${J.sep ? " checked" : ""}${dis}>Un jeu à part pour eux</label></div></div>
      ${(() => { const pb = ((f.prestations || []).includes("Photobooth")); if(!J.preuve) J.preuve = pb ? "photobooth" : "lien";
        return `<div class="card"><b style="font-weight:400">📸 La preuve des binômes</b><small style="display:block;color:var(--soft);margin:2px 0 8px">Quand deux partenaires se sont trouvés, comment immortaliser la rencontre ?</small>
        <div class="chips" id="jxpv">${[["lien", "📲 Photo envoyée par le lien invités"], ["photobooth", "📸 Rendez-vous au photobooth"], ["non", "Pas de preuve"]].filter(x => x[0] !== "photobooth" || pb || J.preuve === "photobooth")
          .map(([v, l]) => `<label class="chip${J.preuve === v ? " on" : ""}"><input type="radio" name="jxpv" value="${v}"${J.preuve === v ? " checked" : ""}${dis}>${l}</label>`).join("")}</div>
        <small style="display:block;color:var(--soft);margin-top:6px">${J.preuve === "lien" ? "Les binômes se prennent en photo avec leurs étiquettes (dans un cadre photobooth s'il y en a un) : elle passe sur l'écran." : J.preuve === "photobooth" ? "Le lien invités ouvre le photobooth s'il a un cadre, sinon il les invite à y filer ensemble." : "Rien n'est proposé sur le lien invités."}</small></div>`; })()}
      <div class="jx-cnt" id="jxcnt"></div>
      ${j.role === "admin" ? `<div class="card priv"><b style="font-weight:400">Les cartes</b><small style="display:block;color:var(--soft);margin:2px 0 8px">Le papier et le numérique partent des mêmes personnages.</small>
        <div class="chips" id="jxfm">${[["", "🖨️ Cartes papier"], ["num", "📱 Tout numérique"]].map(([v, l]) => `<label class="chip${(J.format || "") === v ? " on" : ""}"><input type="radio" name="jxfm" value="${v}"${(J.format || "") === v ? " checked" : ""}>${l}</label>`).join("")}</div>
        ${J.format === "num" ? `<small style="display:block;color:var(--soft);margin:8px 0">Chaque invité reçoit sa carte en plein écran dans l'onglet Binômes de la page invités. Tu ouvres la distribution, puis tu la déclares complète, depuis la télécommande. S'il reste une personne seule, tu choisis de jouer avec elle ou de la placer dans un groupe. Les personnages sont figés à l'ouverture.${(j.jeux.choix || {}).bin === "oui" ? "" : " <b>Il faut aussi que le jeu soit retenu (« Oui » en haut de cette page).</b>"}</small><a class="btn sm" target="_blank" href="/album/telecommande.html?g=${encodeURIComponent(E.G)}&t=${encodeURIComponent(f.titre || "")}#binomes">📱 Ouvrir la télécommande</a>` : ""}</div>` : J.format === "num" ? `<div class="card"><b style="font-weight:400">📱 Cartes sur téléphone</b><small style="display:block;color:var(--soft)">Le jour J, chaque invité recevra sa carte sur son téléphone, avec le lien invités. Rien à imprimer.</small></div>` : ""}
      ${J.format === "num" && j.role !== "admin" ? "" : pdfBox(E, j, "bin")}
      ${syncBox(E, j, "bin")}
      <div class="card">${lock ? "" : `<div class="row" style="justify-content:flex-end;gap:6px;margin-bottom:8px"><button class="btn sm pri" id="jxcompl" hidden></button><button class="btn sm" id="jxreset">↺ Présélection d'Alexis</button><button class="btn sm" id="jxvide">🗑 Tout vider et recommencer</button></div>`}${cats.map(c => { const L = C.bin.filter(x => x.cat === c);
        return `<details class="jx"><summary><span>${E.esc(c)}</span><small style="color:var(--soft)" data-cc="${E.esc(c)}"></small></summary>${L.map(x => `<label class="jx-g"><input type="checkbox" value="${E.esc(x.id)}"${J.on.includes(x.id) ? " checked" : ""}${dis}><span class="t">${E.esc(x.nom)} <span class="jx-tag">${x.n} pers.</span>${PUBI[x.pub] ? ` <span class="jx-tag">${PUBI[x.pub]} ${x.pub === "Enfant" ? "enfants" : "adultes"}</span>` : ""}<small>${E.esc(x.m.join(" · "))}</small></span>${j.role === "admin" && x.id ? `<button type="button" class="jx-mu priv-in" data-tredit="${E.esc(x.id)}" title="Modifier ce groupe (ta trame)" style="flex:none">✎</button>` : ""}</label>`).join("")}</details>`; }).join("")}</div>
      <div class="card"><b style="font-weight:400">Vos groupes à vous</b><small style="display:block;color:var(--soft);margin-bottom:8px">Cherchez d'abord : s'il existe, cochez-le. Sinon, « ✨ Proposer des personnages » vous propose un duo, un trio et un quatuor à ajouter d'un toucher. Ou écrivez un groupe par ligne, les noms séparés par « / ».</small>
        ${lock ? "" : `<div class="jx-add" style="gap:6px;flex-wrap:wrap"><input id="jxq" placeholder="🔎 Un film, une série, un personnage (ex. : Buffy)" autocomplete="off" style="flex:1;min-width:180px"><button class="btn sm" id="jxia">✨ Proposer des personnages</button></div><div id="jxqr" style="margin:6px 0 10px"></div>`}
        <textarea id="jxduos"${dis}>${E.esc((J.duos || []).join("\n"))}</textarea>${j.role === "admin" ? `<div id="jxtr" class="priv-in" style="margin-top:10px"></div>` : ""}
        <label class="f" for="jxtit">Texte sur les étiquettes</label><input id="jxtit" value="${E.esc(J.titre || titreDef)}"${dis}>
        <label class="f" for="jxev">Personnages ou univers à éviter</label><textarea id="jxev" style="min-height:60px"${dis}>${E.esc(J.eviter || "")}</textarea></div>
`;
    if(!J.titre) J.titre = titreDef;
    let ajoutes = null;   // groupes du dernier « Compléter », pour pouvoir l'annuler
    /* 📱 cartes numériques : quelques personnages d'avance (+ 30 %), distribués seulement s'il vient plus de monde que prévu */
    const reserve = () => { if(J.format !== "num"){ delete J.reserve; return; } J.reserve = presel(C.bin, { sep: J.sep, adultes: Math.ceil((J.adultes || 60) * 1.3), enfants: Math.ceil(J.enfants * 1.3), petits, garde: J.on, duos: duos(), eviter: [J.eviter, rep.bin_eviter].filter(Boolean).join("\n") }); };
    const count = () => { reserve(); let a = 0, e = 0; J.on.forEach(id => { const x = byId[id]; if(!x) return; x.pub === "Enfant" && J.sep ? e += x.n : a += x.n; }); duos().forEach(d => a += d.length);
      const adultes = J.adultes, enfants = J.enfants;
      const tag = (n, p) => !p ? "" : n === p ? ' <span class="jx-ok">✓ pile</span>' : n > p ? ` <span class="jx-ok">(${n - p} en réserve)</span>` : ` <span class="jx-warn">(il en manque ${p - n})</span>`;
      document.getElementById("jxcnt").innerHTML = J.sep ? `<span>🧑 Adultes et ados : <b>${a}</b> personnages / ${adultes || "?"} joueurs${tag(a, adultes)}</span><span>👶 Enfants : <b>${e}</b> / ${enfants || "?"}${tag(e, enfants)}</span>`
        : `<span>🧑 Tous les joueurs : <b>${a}</b> personnages / ${adultes || "?"} prévus${tag(a, adultes)}</span>`;
      const bc = document.getElementById("jxcompl"), manque = Math.max(0, adultes - a) + Math.max(0, enfants - e), rs = document.getElementById("jxreset");
      if(bc){ bc.hidden = !ajoutes && !manque; bc.textContent = ajoutes ? "↩ Annuler l'ajout" : "✨ Compléter jusqu'à " + (adultes + enfants) + " personnages"; }
      if(rs) rs.textContent = "↺ Présélection d'Alexis" + (adultes + enfants ? " pour " + (adultes + enfants) : "");
      cats.forEach(c => { const el = app.querySelector(`[data-cc="${CSS.escape(c)}"]`); const k = C.bin.filter(x => x.cat === c && J.on.includes(x.id)).length; el && (el.textContent = k ? k + " choisi" + (k > 1 ? "s" : "") : ""); }); };
    /* Alexis : faire entrer un groupe proposé par le client dans la trame (pour tous les prochains clients) */
    const drawTr = () => { const box = document.getElementById("jxtr"); if(!box) return; const D = duos();
      const DU = duosU(); box.innerHTML = D.length ? `<small style="display:block;color:var(--soft);margin:4px 0">Visible par toi seul : ajouter un de ces groupes à ta trame, pour le proposer aux prochains clients.</small>` + D.map((d, i) => { const u = DU[i].u, ia = IAU[u] || {}, nom = u ? u + " - " + TAILLE(d.length) : d.join(" et "), deja = C.bin.some(x => x.nom.toLowerCase() === nom.toLowerCase());
        return `<div class="row" style="padding:6px 0;border-top:1px solid var(--line);flex-wrap:wrap"><span style="flex:1;min-width:140px">${E.esc(nom)}</span>${deja ? '<small style="color:var(--ok)">✓ dans ta trame</small>' : `<select data-tc="${i}" style="width:auto;min-height:36px">${(ia.cat ? [ia.cat] : []).concat(cats, ["Personnalisé"]).filter((c, k, a) => a.indexOf(c) === k).map(c => `<option>${E.esc(c)}</option>`).join("")}</select><select data-tp="${i}" style="width:auto;min-height:36px">${["Tous", "Enfant", "Adulte"].map(p => `<option${p === ia.pub ? " selected" : ""}>${p}</option>`).join("")}</select><button class="btn sm" data-ta="${i}">＋ À ma trame</button>`}</div>`; }).join("") : ""; };
    drawTr();
    const qIn = document.getElementById("jxq"), qR = document.getElementById("jxqr");
    const chercher = () => { if(!qIn) return; const q = nrm(qIn.value); if(q.length < 2){ qR.innerHTML = ""; return; }
      const T = C.bin.filter(x => nrm([x.nom, x.cat].concat(x.m || []).join(" ")).includes(q)).slice(0, 12), P = duosU().filter(x => nrm(x.u + " " + x.m.join(" ")).includes(q));
      qR.innerHTML = (T.length ? `<small style="color:var(--soft);display:block">Déjà proposés : touchez pour cocher</small><div class="chips">${T.map(x => `<button type="button" class="chip${J.on.includes(x.id) ? " on" : ""}" data-qon="${E.esc(x.id)}">${J.on.includes(x.id) ? "✓ " : "＋ "}${E.esc(x.nom)} · ${x.n}</button>`).join("")}</div>` : "")
        + (P.length ? `<small style="color:var(--ok);display:block;margin-top:4px">✓ Déjà dans vos groupes : ${P.map(x => E.esc((x.u ? x.u + " — " : "") + x.m.join(" / "))).join(" ; ")}</small>` : "")
        + (!T.length && !P.length ? '<small style="color:var(--soft);display:block">Pas encore dans la liste : « ✨ Proposer des personnages » les trouve pour vous.</small>' : ""); };
    qIn && (qIn.oninput = chercher);
    /* 🔒 Alexis : modifier un groupe de sa trame (nom, catégorie, public, personnages) dans une fenêtre simple */
    const editTrame = id => { const x = byId[id] || C.bin.find(y => y.id === id); if(!x) return;
      const ov = document.createElement("div"); ov.className = "jx-pk"; document.body.appendChild(ov);
      ov.innerHTML = `<div class="jx-pc"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><b style="font-weight:400">✎ Groupe de ta trame</b><button class="btn sm" data-x="1">Fermer</button></div>
        <label class="f">Nom affiché</label><input id="tenom" value="${E.esc(x.nom)}" placeholder="Ex. : Buffy contre les vampires - Duo">
        <label class="f">Catégorie</label><input id="tecat" value="${E.esc(x.cat || "")}" list="tecats" placeholder="Ex. : Séries TV"><datalist id="tecats">${cats.map(c => `<option value="${E.esc(c)}">`).join("")}</datalist>
        <label class="f">Public</label><div class="chips" id="tepub">${["Tous", "Enfant", "Adulte"].map(p => `<label class="chip${(x.pub || "Tous") === p ? " on" : ""}"><input type="radio" name="tepub" value="${p}"${(x.pub || "Tous") === p ? " checked" : ""}>${p}</label>`).join("")}</div>
        <label class="f">Personnages (un par ligne)</label><textarea id="tem" style="min-height:110px">${E.esc((x.m || []).join("\n"))}</textarea>
        <div class="row" style="gap:6px;margin-top:10px"><button class="btn pri sm" id="teok">Enregistrer</button><button class="btn sm" id="teia">✨ Compléter avec l'IA</button></div><div id="teiar"></div></div>`;
      const close = () => ov.remove();
      ov.onchange = e => { if(e.target.name === "tepub") ov.querySelectorAll("#tepub .chip").forEach(c => c.classList.toggle("on", c.querySelector("input").checked)); };
      ov.onclick = async e => { if(e.target.dataset.x || e.target === ov) return close();
        const pk = e.target.closest("[data-tep]"); if(pk){ const c = JSON.parse(pk.dataset.tep); ov.querySelector("#tenom").value = c.nom; ov.querySelector("#tecat").value = c.cat; ov.querySelector("#tem").value = c.m.join("\n");
          ov.querySelectorAll('[name="tepub"]').forEach(i => { i.checked = i.value === c.pub; }); ov.onchange({ target: { name: "tepub" } }); return; }
        if(e.target.id === "teia"){ const b = e.target, q = ov.querySelector("#tenom").value.replace(/\s+-\s+(duo|trio|quatuor).*$/i, "").trim(); b.disabled = true; b.textContent = "✨ Recherche…";
          try{ const r = await E.call({ action: "binia", album: E.G, pw: E.pw, q, cats }); if(!r.ok) throw new Error(r.error); const n = (x.m || []).length;
            ov.querySelector("#teiar").innerHTML = '<small style="color:var(--soft);display:block;margin-top:8px">Touchez une proposition pour remplir la fiche :</small><div class="chips">' + (r.choix || []).flatMap(c => (c.groupes || []).map(g => ({ nom: c.univers + " - " + TAILLE(g.m.length), cat: c.cat, pub: c.pub, m: g.m })))
              .sort((a, b) => (a.m.length === n ? 0 : 1) - (b.m.length === n ? 0 : 1)).map(c => `<button type="button" class="chip" data-tep="${E.esc(JSON.stringify(c))}">${E.esc(c.nom)} : ${E.esc(c.m.join(" / "))}</button>`).join("") + "</div>";
          }catch(err){ E.toast("Proposition impossible (" + err.message + ")"); } b.disabled = false; b.textContent = "✨ Compléter avec l'IA"; return; }
        if(e.target.id === "teok"){ const nom = ov.querySelector("#tenom").value.trim(), cat = ov.querySelector("#tecat").value.trim() || "Personnalisé", pub = (ov.querySelector('[name="tepub"]:checked') || {}).value || "Tous",
            m = ov.querySelector("#tem").value.split(/\n|\s\/\s/).map(t => t.trim()).filter(String);
          if(m.length < 2) return E.toast("Au moins 2 personnages"); e.target.disabled = true;
          try{ const r = await E.call({ action: "trameedit", album: E.G, pw: E.pw, id, nom, cat, pub, membres: m }); if(!r.ok) throw new Error(r.error);
            Object.assign(x, { nom: nom || m.join(" et "), cat, pub, m: m.slice(0, 8), n: Math.min(8, m.length) }); E.toast("✓ Groupe modifié dans ta trame"); close(); const y = scrollY; binomes(E, j, C, lock); scrollTo(0, y);
          }catch(err){ E.toast("Non enregistré (" + err.message + ")"); e.target.disabled = false; } } }; };
    const clicQ = async e => {
      const te = e.target.closest("[data-tredit]"); if(te){ e.preventDefault(); editTrame(te.dataset.tredit); return; }
      const qo = e.target.closest("[data-qon]"); if(qo){ const id = qo.dataset.qon; J.on = J.on.includes(id) ? J.on.filter(x => x !== id) : J.on.concat(id); ajoutes = null;
        app.querySelectorAll(".jx-g input").forEach(i => { if(i.value === id) i.checked = J.on.includes(id); }); count(); sv.later(); chercher(); return; }
      const ad = e.target.closest("[data-qadd]"); if(ad){ const v = ad.dataset.qadd; if(!(J.duos || []).includes(v)){ J.duos = (J.duos || []).concat(v); document.getElementById("jxduos").value = J.duos.join("\n"); count(); drawTr(); sv.later(); }
        ad.disabled = true; ad.textContent = "✓ Ajouté"; return; }
      if(e.target.id === "jxia"){ const q = qIn.value.trim(); if(q.length < 2) return E.toast("Tapez d'abord un nom (ex. : Buffy)"); const b = e.target; b.disabled = true; b.textContent = "✨ Recherche…";
        try{ const r = await E.call({ action: "binia", album: E.G, pw: E.pw, q, cats }); if(!r.ok) throw new Error(r.error);
          qR.innerHTML = (r.choix || []).map(c => { IAU[c.univers] = { cat: c.cat, pub: c.pub }; return `<div style="margin-top:8px"><b style="font-weight:400">${E.esc(c.univers)}</b> <small style="color:var(--soft)">${E.esc([c.cat, c.pub].filter(Boolean).join(" · "))}</small>
            <div class="chips">${(c.groupes || []).map(g => { const v = c.univers + " — " + g.m.join(" / "); return `<button type="button" class="chip" data-qadd="${E.esc(v)}">＋ ${TAILLE(g.m.length)} : ${E.esc(g.m.join(" / "))}</button>`; }).join("")}</div></div>`; }).join("") || '<small style="color:var(--soft)">Rien trouvé : écrivez le groupe à la main ci-dessous.</small>';
        }catch(err){ E.toast("Proposition impossible (" + err.message + ")"); } b.disabled = false; b.textContent = "✨ Proposer des personnages"; } };
    app.onclick = async e => { clicQ(e); const b = e.target.closest("[data-ta]"); if(!b) return; const i = +b.dataset.ta, d = duos()[i]; b.disabled = true; b.textContent = "Ajout…";
      try{ const du = duosU()[i], r = await E.call({ action: "trameadd", album: E.G, pw: E.pw, nom: du.u ? du.u + " - " + TAILLE(d.length) : "", cat: app.querySelector(`[data-tc="${i}"]`).value, pub: app.querySelector(`[data-tp="${i}"]`).value, membres: d }); if(!r.ok) throw new Error(r.error);
        C.bin.push({ id: r.id || "", cat: "", nom: du.u ? du.u + " - " + TAILLE(d.length) : d.join(" et "), pub: "Tous", n: d.length, def: false, m: d }); E.toast(r.deja ? "Déjà dans ta trame" : "✓ Ajouté à ta trame"); drawTr(); }
      catch(err){ E.toast("Ajout impossible (" + err.message + ")"); b.disabled = false; b.textContent = "＋ À ma trame"; } };
    count();
    app.onchange = e => { const t = e.target;
      if(t.name === "jxfm"){ if(t.value) J.format = t.value; else delete J.format; reserve(); sv.later(); const y = scrollY; binomes(E, j, C, lock); scrollTo(0, y); return; }
      if(t.name === "jxpv"){ J.preuve = t.value; sv.later(); const y = scrollY; binomes(E, j, C, lock); scrollTo(0, y); return; }
      if(t.name === "jxsep"){ J.sep = t.value === "1"; calc(); app.querySelectorAll("#jxsep .chip").forEach(c => c.classList.toggle("on", c.querySelector("input").checked)); }
      else if(t.type === "checkbox"){ J.on = [...app.querySelectorAll(".jx-g input:checked")].map(i => i.value); }
      else if(t.id === "jxduos"){ J.duos = t.value.split("\n").map(s => s.trim()).filter(String); drawTr(); }
      else if(t.id === "jxtit") J.titre = t.value.trim();
      else if(t.id === "jxev") J.eviter = t.value.trim();
      else return; ajoutes = null; count(); sv.later(); };
    document.getElementById("jxduos").addEventListener("input", e => { J.duos = e.target.value.split("\n").map(s => s.trim()).filter(String); count(); });
    document.getElementById("jxback").onclick = () => { sv.flush(); view(E, j); };
    wireSync(E, j, "bin", sv); wireChoix(E, j, "bin"); wirePdf(E, j, "bin", sv, () => { const y = scrollY; binomes(E, j, C, lock); scrollTo(0, y); });
    const cp = document.getElementById("jxcompl"); cp && (cp.onclick = () => {
      if(ajoutes){ J.on = J.on.filter(id => !ajoutes.includes(id)); ajoutes = null; E.toast("Ajout annulé"); }
      else{ const L = aAjouter(J.on); if(!L.length) return E.toast("Plus assez de groupes dans la liste : ajoutez les vôtres plus bas"); J.on = J.on.concat(L); ajoutes = L; }
      app.querySelectorAll(".jx-g input").forEach(i => i.checked = J.on.includes(i.value)); count(); chercher(); sv.later();
      if(ajoutes) E.toast("✨ " + ajoutes.length + " groupe" + (ajoutes.length > 1 ? "s ajoutés" : " ajouté") + (document.querySelector("#jxcnt .jx-warn") ? " : la liste est épuisée, ajoutez les vôtres plus bas" : "")); });
    const rz = document.getElementById("jxreset"); rz && (rz.onclick = () => { if(!confirm("Repartir de la présélection d'Alexis" + (J.adultes + J.enfants ? ", calculée pour " + (J.adultes + J.enfants) + " personnes" : "") + " ? Vos groupes cochés et vos groupes à vous seront effacés.")) return;
      const ev = [J.eviter, rep.bin_eviter].filter(Boolean).join("\n");
      j.jeux.bin = { on: J.adultes + J.enfants ? presel(C.bin, { sep: J.sep, adultes: J.adultes, enfants: J.enfants, petits, eviter: ev }) : C.bin.filter(x => x.def).map(x => x.id), duos: [], titre: "", eviter: J.eviter || "", sep: J.sep, preuve: J.preuve, pdfs: J.pdfs, format: J.format, sid: J.sid, sync: J.sync }; sv.later(); binomes(E, j, C, lock); });
    const vd = document.getElementById("jxvide"); vd && (vd.onclick = () => { if(!confirm("Tout vider ? Tous les groupes cochés et vos groupes à vous seront décochés / effacés. (Le texte des étiquettes et les personnages à éviter restent.)")) return;
      j.jeux.bin = Object.assign({}, J, { on: [], duos: [] }); sv.later(); binomes(E, j, C, lock); });
  }

  let MUSB = null; const DBXL = {}, LECT = { au: new Audio(), key: "" };
  /* ⭐ préconisations d'Alexis (objet / gage → morceau), sans charger toute la discothèque chez les clients */
  let MUSP = null; const musPre = async (E, admin) => MUSP || (admin ? MUSP = (await musBase(E)).map || {} : await E.call({ action: "muspre", album: E.G, pw: E.pw }).then(r => { if(!r.ok) throw new Error(r.error); return MUSP = r.map || {}; }));
  async function musBase(E){ if(MUSB) return MUSB; const r = await E.call({ action: "musiques", album: E.G, pw: E.pw }); if(!r.ok) throw new Error(r.error);
    const B = JSON.parse(r.base); B.t.forEach((t, k) => t.k = k); B.n = {}; B.course = r.course; B.sons = r.sons || {}; B.dbx = !!r.dbx; return MUSB = B; }

  /* Propositions « Spécial » : objets et gages autour des personnes fêtées, accordés selon F / H */
  function special(gens){
    const de = n => /^[aeiouyhéèêàâîïôû]/i.test(n) ? "d'" + n : "de " + n;   // « d'Audrey », « de Thomas »
    const P = gens.filter(g => g.n), O = [], G = [];
    if(!P.length) return { O, G, cat: "" };
    const cat = "✨ Spécial " + P.map(g => g.n).join(" et ");
    P.forEach(({ n, s }) => { const e = s === "F" ? "e" : s === "H" ? "" : "(e)", il = s === "F" ? "elle" : s === "H" ? "il" : "il ou elle";
      O.push([`${n}, assis${e} sur vos genoux`, "Moyen", 1], [`Une photo ${de(n)} dans un téléphone`, "Facile"], [`Un selfie avec ${n}`, "Facile"], [`Un autographe ${de(n)} sur une serviette`, "Moyen"],
        [`Une chaussure ${de(n)}`, "Moyen"], [`Un ami d'enfance ${de(n)}`, "Difficile"], [`Une personne qui connaît ${n} depuis plus de 20 ans`, "Moyen"], [`Un objet qui appartient à ${n}`, "Moyen"]);
      if(s === "H") O.push([`La cravate, le nœud papillon ou la veste ${de(n)}`, "Moyen", 1]);
      if(s === "F") O.push([`Un bijou ${de(n)}`, "Moyen"], [`Une trace de rouge à lèvres ${de(n)} sur une joue`, "Difficile"]);
      G.push([`Faire une déclaration d'amour à ${n}, à genoux`, "Sur place"], [`Danser un slow avec ${n}`, "Sur place"], [`Chanter une chanson à ${n}`, "Sur place"], [`Imiter ${n}`, "Sur place"],
        [`Dire trois qualités ${de(n)}`, "Sur place"], [`Raconter un souvenir avec ${n}`, "Sur place"], [`Faire un compliment à ${n} devant toute la salle`, "Sur place"],
        [`Masser les épaules ${de(n)} pendant une chanson`, "Sur place"], [`Servir un verre à ${n} façon maître d'hôtel`, "Sur place"], [`Faire un bisou sur la joue ${de(n)}`, "Sur place"],
        [`Inviter ${n} à dîner dans l'année`, "Dans l'année"], [`Offrir un petit cadeau à ${n} pendant le mois de la carte`, "Dans l'année"]);
      if(s === "F") G.push([`Faire le baisemain à ${n}`, "Sur place"], [`Offrir une fleur à ${n}, un genou à terre`, "Sur place"]);
      if(s === "H") G.push([`Refaire le nœud de cravate ${de(n)}`, "Sur place"], [`Faire une révérence à ${n} comme à un roi`, "Sur place"]); });
    if(P.length > 1){ const t = P.map(g => g.n).join(" et "); O.push([`Un selfie avec ${t} ensemble`, "Moyen"]); G.push([`Mimer la rencontre ${de(t)}`, "Sur place"], [`Raconter comment on a connu ${t}`, "Sur place"]); }
    return { cat, O: O.map(([nom, dif, u]) => ({ nom, cat, dif, u: !!u, pub: "Tous", occ: "Toutes" })), G: G.map(([nom, type]) => ({ nom, cat, type, pub: "Tous", occ: "Toutes" })) };
  }
  /* personnes fêtées : d'abord celles du questionnaire (prénom + Femme/Homme), sinon les prénoms de la fiche */
  const gensDe = (f, rep) => { rep = rep || {}; const q = [1, 2, 3, 4].map(i => ({ n: String(rep["fete" + i] || "").trim(), s: rep["fete" + i + "_s"] === "Femme" ? "F" : rep["fete" + i + "_s"] === "Homme" ? "H" : "" })).filter(g => g.n && g.n !== "À définir ensemble");
    return q.length ? q : gensFiche(f); };
  const gensFiche = f => String(f.prenoms || "").split(/\s*(?:,|&|\bet\b)\s*/i).map(x => x.trim()).filter(Boolean).slice(0, 4).map(n => ({ n, s: "" }));

  /* ---------------- 12 mois ---------------- */
  function douze(E, j, C, lock){
    const app = E.app, f = j.fiche || {}, occ = occasion(f.type), admin = j.role === "admin", cpl = j.role === "complice";
    if(!admin && !cpl && (j.jeux.m12 || {}).secret) return douzeSecret(E, j, C, lock);
    const J = j.jeux.m12 = (j.jeux.m12 && j.jeux.m12.reglages) ? j.jeux.m12 : Object.assign({ reglages: { titre: f.titre || "", sous: f.date ? E.fdate(f.date, { day: "2-digit", month: "2-digit", year: "numeric" }) : "", perso: f.prenoms || "", occasion: occ, type: "Sur place", contenu: "Objet + gage", cadeau: "Cadeaux cochés", public: "Tous publics" },
      objets: C.objets.filter(x => x.def).map(x => x.nom), gages: C.gages.filter(x => x.def).map(x => x.nom), cadeaux: C.cadeaux.filter(x => x.def).map(x => x.nom), plus: { objets: [], gages: [], cadeaux: [] } }, j.jeux.m12 || {});   // { secret: true } seul : confié avant tout choix
    J.plus = J.plus || { objets: [], gages: [], cadeaux: [] }; const R = J.reglages;
    const auto = gensDe(f, j.rep);
    if(!R.gens || (!R.gensManuel && JSON.stringify(R.gens) !== JSON.stringify(auto))){ R.gens = auto; if(auto.length) R.perso = auto.map(g => g.n).join(" et "); }   // suit le questionnaire tant que personne ne les a changées ici
    const perso = t => R.gens.some(g => g.n) ? String(t).replace(/la personne fêtée/gi, R.gens.filter(g => g.n).map(g => g.n).join(" et ")) : t;   // affichage seulement : le Sheet fait la même chose avec le réglage « Personne fêtée »
    const syncPerso = () => { R.perso = R.gens.filter(g => g.n).map(g => g.n).join(" et "); };
    const dis = lock ? " disabled" : "";
    const sv = saver(E, j, "m12", (a, b) => { const ra = a.reglages || {}, rb = b.reglages || {};
      /* résumé lisible : seulement ce qui a changé, mois par mois (« Avril : objet « A » → « B » ») */
      const vx = v => v && typeof v === "object" ? (Array.isArray(v) ? v.map(x => x && x.n || x).filter(Boolean).join(", ") : JSON.stringify(v)) : String(v);
      const ca = a.cal || [], cb = b.cal || [], mois = cb.map((c, i) => { const o = ca[i] || {}, n = c || {}, L = [];
        if((o.o || "") !== (n.o || "")) L.push(o.o ? "objet « " + o.o + " » → « " + (n.o || "—") + " »" : "objet « " + n.o + " »");
        const ga = (o.g || []).join(" | "), gb = (n.g || []).join(" | "); if(ga !== gb) L.push("gages : " + ((n.g || []).filter(Boolean).join(" ou ") || "—"));
        return L.length ? MOIS[i] + " : " + L.join(", ") : ""; }).filter(Boolean);
      return [Object.keys(rb).filter(k => !["gens", "gensManuel", "perso"].includes(k) && JSON.stringify(ra[k]) !== JSON.stringify(rb[k])).map(k => k + " : " + vx(rb[k])).join(", "),
        mois.length > 4 ? mois.length + " mois modifiés (" + mois.map(x => x.split(" : ")[0]).join(", ") + ")" : mois.join(" · "),
        j.role === "couple" && Object.keys(Object.assign({}, a.mus, b.mus)).filter(k => k !== "course" && ((a.mus || {})[k] || {}).titre !== ((b.mus || {})[k] || {}).titre && (((b.mus || {})[k] || {}).cl || ((a.mus || {})[k] || {}).cl)).map(k => "musique « " + (k === "finale" ? "finale" : k.slice(2)) + " » → " + (((b.mus || {})[k] || {}).titre || "—")).join(", "),
        diff(a.cadeaux, b.cadeaux, x => x) && "cadeaux " + diff(a.cadeaux, b.cadeaux, x => x),
        ["objets", "gages", "cadeaux"].map(k => diff((a.plus || {})[k], (b.plus || {})[k], x => x) && k + " perso " + diff((a.plus || {})[k], (b.plus || {})[k], x => x)).filter(Boolean).join(" · ")].filter(Boolean).join(" · "); });
    const okOcc = x => x.occ === "Toutes" || x.occ === occ || !x.occ;
    const okPub = x => R.public === "Adultes" || x.pub !== "Adulte";
    const okType = x => R.type === "Les deux" || !x.type || x.type === R.type;
    const chips = (k, opts) => `<div class="chips" data-r="${k}">${opts.map(o => `<label class="chip${R[k] === o[0] ? " on" : ""}"><input type="radio" name="r_${k}" value="${E.esc(o[0])}"${R[k] === o[0] ? " checked" : ""}${dis}>${E.esc(o[1] || o[0])}</label>`).join("")}</div>`;
    /* calendrier : 12 mois, un objet et 1 ou 2 gages chacun ; ordre modifiable en glissant la poignée ⠿ */
    const nbG = () => R.choix === "1 seul gage" ? 1 : 2;
    if(!R.choix) R.choix = "2 gages au choix";
    if(!Array.isArray(J.cal) || J.cal.length !== 12) J.cal = Array.from({ length: 12 }, (_, i) => (J.cal || [])[i] || { o: "", g: [] });
    const syncLists = () => { J.objets = J.cal.map(c => c.o).filter(Boolean); J.gages = J.cal.flatMap(c => c.g || []).filter(Boolean); J.plus.objets = []; J.plus.gages = []; };
    const pool = () => { const SP = special(R.gens);
      return { o: SP.O.concat(C.objets.filter(x => okOcc(x) && okPub(x))), g: SP.G.filter(okType).concat(C.gages.filter(x => okOcc(x) && okPub(x) && okType(x))) }; };
    const norm = t => String(t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\b(un|une|le|la|les|des|du|de|d|l)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
    /* Objet en un seul exemplaire dans la salle (« La ceinture du marié », « Le micro du DJ ») : seul le dernier mois
       s'y prête (il ne reste que 2 joueurs, le premier qui le rapporte gagne). Repéré par la colonne « Unique » de la trame,
       sinon par l'article défini (Le / La / L'). */
    const DER = 11, uniq = nom => { const x = pool().o.find(y => y.nom === nom); return x && x.u != null ? !!x.u : /^(le|la|l['’])\s*/i.test(String(nom).trim()); };
    const getV = (i, kind, n) => kind === "o" ? J.cal[i].o : (J.cal[i].g || [])[n] || "";
    const setV = (i, kind, n, v) => { if(kind === "o") J.cal[i].o = v; else { const g = (J.cal[i].g || []).slice(); while(g.length <= n) g.push(""); g[n] = v; while(g.length && !g[g.length - 1]) g.pop(); J.cal[i].g = g; } };
    const permuter = (a, b) => { if(a.kind !== b.kind || (a.i === b.i && a.n === b.n)) return false;
      const va = getV(a.i, a.kind, a.n), vb = getV(b.i, b.kind, b.n);
      if(a.kind === "o"){ const bad = [[b.i, va], [a.i, vb]].find(([m, v]) => v && m !== DER && uniq(v)); if(bad){ E.toast("« " + perso(bad[1]) + " » n'existe qu'en un exemplaire : il reste en décembre"); return false; } }
      setV(a.i, a.kind, a.n, vb); setV(b.i, b.kind, b.n, va); syncLists(); sv.later(); const y = scrollY; draw(); scrollTo(0, y);
      E.toast(vb ? "⇄ Permutés : " + MOIS[a.i].toLowerCase() + " ↔ " + MOIS[b.i].toLowerCase() : "→ Déplacé en " + MOIS[b.i].toLowerCase()); return true; };
    const dejaOu = (nom, kind) => J.cal.findIndex(c => kind === "o" ? c.o === nom : (c.g || []).includes(nom));
    const list = (key, items, extra) => { const cats = [...new Set(items.map(x => x.cat || "Autres"))];
      return cats.map(c => `<details class="jx"><summary><span>${E.esc(c)}</span><small style="color:var(--soft)" data-lc="${key}|${E.esc(c)}"></small></summary>${items.filter(x => (x.cat || "Autres") === c).map(x => `<label class="jx-g"><input type="checkbox" data-l="${key}" value="${E.esc(x.nom)}"${J[key].includes(x.nom) ? " checked" : ""}${dis}><span class="t">${E.esc(perso(x.nom))}${extra(x)}</span></label>`).join("")}</details>`).join(""); };
    const persoList = key => `<div id="jxp_${key}">${J.plus[key].map((x, i) => `<div class="jx-perso"><span>✎ ${E.esc(x)}</span>${lock ? "" : `<button data-del="${key}|${i}" aria-label="Retirer">×</button>`}</div>`).join("")}</div>
      ${lock ? "" : `<div class="jx-add"><input id="jxa_${key}" placeholder="Ajouter le vôtre…"><button class="btn sm" data-add="${key}">Ajouter</button></div>`}`;
    J.mus = J.mus || {};
    /* ⭐ J.mus[clé] = ce qui sera joué ; choix d'un client = { …, cl: 1 }, et la préconisation d'Alexis qu'il remplace reste dans J.pre[clé] */
    J.pre = J.pre || {};
    const estCl = k => !!(J.mus[k] || {}).cl, cop = x => JSON.parse(JSON.stringify(x));
    const preco = (k, v) => { if(!v) return 0; if(!J.mus[k]){ J.mus[k] = cop(v); return 1; } if(estCl(k) && !J.pre[k]){ J.pre[k] = cop(v); return 1; } return 0; };
    const precoMap = M => { let n = 0; J.cal.forEach(c => { if(c.o) n += preco("o|" + c.o, (M.objets || {})[c.o]); (c.g || []).forEach(g => { if(g) n += preco("g|" + g, (M.gages || {})[g]); }); }); return n + preco("finale", M.finale); };
    const redess = n => { if(n){ sv.later(); const y = scrollY; draw(); scrollTo(0, y); } };
    if(admin) musBase(E).then(B => { let n = precoMap(B.map || {});
      if(!J.sonsOk && Object.keys(B.sons || {}).length){ J.sonsOk = 1; Object.keys(B.sons).forEach(k => { n += preco(k, B.sons[k]); }); }   /* 🔊 tes sons habituels, une seule fois par événement */
      if(!J.mus.course && B.course && (B.course.l || []).length){ J.mus.course = cop(B.course); n++; }   /* ta liste par défaut */ redess(n); }).catch(() => {});
    else if(j.role === "couple" && !lock) musPre(E).then(M => redess(precoMap(M))).catch(() => {});
    /* musique de course par défaut (objets sans musique propre) : J.mus.course = { mode: unique | alternance | aleatoire, l: [MUS…] } ; clés « c#0 », « c#new » */
    const mget = key => key.startsWith("c#") ? ((J.mus.course || {}).l || [])[+key.slice(2)] : J.mus[key];
    const mset = (key, v) => { if(!key.startsWith("c#")){
        if(admin){ if(!v || !v.cl) delete J.pre[key]; if(v) J.mus[key] = v; else delete J.mus[key]; return; }   /* Alexis : son choix devient la préconisation */
        if(!v){ if(J.pre[key]){ J.mus[key] = J.pre[key]; delete J.pre[key]; } else delete J.mus[key]; return; }
        if(J.mus[key] && !estCl(key)) J.pre[key] = J.mus[key]; J.mus[key] = Object.assign({}, v, { cl: 1 }); return; }
      const c = J.mus.course = J.mus.course || { mode: "alternance", l: [] }, k = key.slice(2);
      if(k === "new"){ if(v) c.l.push(v); } else if(v) c.l[+k] = v; else c.l.splice(+k, 1); };
    const reprendre = key => { if(J.pre[key]){ J.mus[key] = J.pre[key]; delete J.pre[key]; } };
    const nomMus = m => (m.titre || String(m.p || "").split("/").pop()) + (m.artiste ? " · " + m.artiste : "");
    /* qui a choisi : rappel sous le titre, dans la fenêtre du morceau */
    const auteur = key => { if(key.startsWith("c#") || !J.mus[key]) return ""; const P = J.pre[key];
      if(!estCl(key)) return admin ? "" : '<small style="display:block;color:var(--soft);margin-top:4px">⭐ Proposé par Alexis. Vous pouvez choisir un autre morceau : sa proposition reste gardée.</small>';
      return `<small style="display:block;color:var(--soft);margin-top:4px">${admin ? "👤 Choisi par les clients." : "👤 Votre choix."}${P ? (admin ? " Ta préconisation : " : " Alexis proposait : ") + E.esc(nomMus(P)) : ""}</small>${P ? `<button type="button" class="btn sm" data-prec="1" style="margin-top:8px;min-height:44px">⭐ ${admin ? "Reprendre ma préconisation" : "Reprendre la proposition d'Alexis"}</button>` : ""}`; };
    /* bouton musique : vide → 🎵 (choisir) ; rempli → ▶ titre (écoute tout de suite depuis le départ, appui long = modifier) + ✎ */
    const musBtn = key => { if(j.role !== "admin" && (j.role !== "couple" || lock)) return ""; const m = mget(key);
      if(!m) return `<button type="button" class="jx-mu" data-mu="${E.esc(key)}" title="Choisir une musique">🎵</button>`;
      const joue = LECT.key === key && !LECT.au.paused;
      return `<span style="display:flex;gap:3px;max-width:46%;flex:none"><button type="button" class="jx-mu on" data-mp="${E.esc(key)}" title="Écouter (appui long : modifier)" style="max-width:none;flex:1">${joue ? "⏸" : "▶"} ${m.cl && admin ? "👤 " : ""}${m.dz ? "🛒 " : ""}${E.esc(m.titre || m.p.split("/").pop())}${m.d ? " · " + m.d + " s" : ""}</button><button type="button" class="jx-mu" data-mu="${E.esc(key)}" title="Modifier la musique" style="flex:none">✎</button></span>`; };
    /* écoute immédiate : liens Dropbox demandés d'avance (iPhone : la lecture doit partir au toucher même) */
    const lienDe = async p => { const L = DBXL[p]; if(L && L.t > Date.now()) return L.u; const r = await E.call({ action: "dbxlink", album: E.G, pw: E.pw, p }); if(!r.ok) throw new Error(r.error); DBXL[p] = { u: r.link, t: Date.now() + 3.5 * 3600e3 }; return r.link; };
    const prechauffer = () => { const P = [...new Set(Object.keys(J.mus).filter(k => k !== "course").map(k => (J.mus[k] || {}).p).concat(((J.mus.course || {}).l || []).map(x => x.p)).filter(p => p && !(DBXL[p] && DBXL[p].t > Date.now())))];
      let i = 0, stop = false; const next = () => { if(stop || i >= P.length) return; const p = P[i++]; lienDe(p).then(next).catch(err => { if(/connect/i.test(err.message)) stop = true; else next(); }); }; next(); next(); next(); };
    const majBoutons = () => app.querySelectorAll("[data-mp]").forEach(b => { const m = mget(b.dataset.mp); if(m) b.textContent = (LECT.key === b.dataset.mp && !LECT.au.paused ? "⏸ " : "▶ ") + (m.cl && admin ? "👤 " : "") + (m.dz ? "🛒 " : "") + (m.titre || m.p.split("/").pop()) + (m.d ? " · " + m.d + " s" : ""); });
    const ecouter = async key => { const m = mget(key), au = LECT.au; if(!m) return;
      if(LECT.key === key && !au.paused){ au.pause(); return majBoutons(); }
      au.onended = au.onpause = au.onplay = majBoutons; LECT.key = key;
      if(!m.p && m.lien){ window.open(m.lien, "_blank", "noopener"); return; }   /* YouTube : ouvre la vidéo */
      if(!m.p && (m.l || []).length){ const x = m.l[Math.floor(Math.random() * m.l.length)]; E.toast("🎲 " + x.titre + (x.artiste ? " · " + x.artiste : ""));   /* liste : un morceau au hasard */
        try{ au.src = await lienDe(x.p); await au.play(); }catch(err){ E.toast("Écoute impossible (" + err.message + ")"); } return; }
      if(!m.p && m.dz){ try{ const r = await E.call({ action: "deezer", album: E.G, pw: E.pw, id: m.dz }); au.src = ((r.res || [])[0] || {}).preview; await au.play(); }catch(err){ E.toast("Écoute impossible (" + err.message + ")"); } return; }
      const L = DBXL[m.p];
      if(L && L.t > Date.now()){ au.src = L.u + "#t=" + (m.d || 0); au.onloadedmetadata = () => { if(m.d && au.currentTime < m.d - 1) au.currentTime = m.d; }; au.play().catch(() => E.toast("Touchez encore ▶")); return; }
      E.toast("Chargement…"); try{ const u = await lienDe(m.p); au.src = u + "#t=" + (m.d || 0); au.onloadedmetadata = () => { if(m.d && au.currentTime < m.d - 1) au.currentTime = m.d; }; await au.play(); }
      catch(err){ E.toast(/play|interact|allowed/i.test(err.message) ? "Prêt : touchez encore ▶" : "Écoute impossible (" + err.message + ")"); } };
    const slot = (i, kind, n) => { const c = J.cal[i], v = kind === "o" ? c.o : (c.g || [])[n];
      return `<div class="jx-sr"><button type="button" class="jx-slot${v ? " on" : ""}" data-slot="${i}|${kind}|${n || 0}"${dis}>${v ? E.esc(perso(v)) : kind === "o" ? "＋ Objet" : n ? "＋ 2e gage" : "＋ Gage"}</button>${v ? musBtn(kind + "|" + v) : ""}${kind === "o" && v && i !== DER && uniq(v) ? '<small style="display:block;color:var(--warn);margin-top:3px">⚠️ Un seul exemplaire dans la salle : à mettre en décembre</small>' : ""}</div>`; };
    const CB = cplBox(E, j, "m12", "Jeu des 12 mois", lock, () => { J.secret = true; douzeSecret(E, j, C, lock); }, () => sv.flush());
    const CPm = () => (j.complices || []).filter(x => x.jeu === "m12");
    const secretAdmin = () => J.secret || CPm().length ? `<div class="card priv"><b style="font-weight:400">🤫 ${J.secret ? "Secret : les clients ne voient pas ce jeu" : "Visible par les clients"}</b><small style="display:block;color:var(--soft);margin-top:4px">${CPm().length ? "Confié à " + E.esc(CPm().map(x => x.nom).join(", ")) + (J.par ? " · dernière retouche par " + E.esc(J.par) : "") : "Aucun complice pour l'instant."}</small>
        <div class="row" style="margin-top:8px"><button class="btn sm" id="jxsecret">${J.secret ? "👁 Rendre visible aux clients" : "🤫 Remettre en secret"}</button></div></div>` : "";
    let budF = [];   // filtre budget des cadeaux (affichage seulement ; un cadeau déjà coché reste visible)
    const courseCard = () => { const c = J.mus.course || { mode: "alternance", l: [] }, L = c.l || [];
      return `<div class="card priv"><b style="font-weight:400">🏃 Musique de course par défaut</b><small style="display:block;color:var(--soft);margin:4px 0 8px">Pour les objets sans musique 🎵 propre. Ajoute plusieurs morceaux pour varier (Benny Hill, puis un autre…).</small>
        ${L.map((m, k) => `<div class="jx-sr" style="margin-bottom:4px"><span style="align-self:center;color:var(--soft);font-size:13px;width:18px">${k + 1}.</span>${musBtn("c#" + k)}</div>`).join("")}
        <div class="row" style="margin-top:4px"><button type="button" class="btn sm" data-mu="c#new">＋ Ajouter un morceau</button>${L.length ? '<button type="button" class="btn sm" id="jxcdef">⭐ Par défaut pour tous mes clients</button>' : ""}</div>
        ${L.length > 1 ? `<div class="chips" id="jxcmode" style="margin-top:8px">${[["alternance", "En alternance (chacun son tour)"], ["aleatoire", "Au hasard"], ["unique", "Toujours le 1er"]].map(([k, l]) => `<label class="chip${(c.mode || "alternance") === k ? " on" : ""}"><input type="radio" name="jxcm" value="${k}"${(c.mode || "alternance") === k ? " checked" : ""}>${l}</label>`).join("")}</div>` : ""}</div>`; };
    /* 🔊 sons du jeu en direct (page album/jeu12.html) : un par moment, choisis comme les autres musiques */
    const SONS12 = [["intro", "Accueil et règle du jeu"], ["annonce", "Annonce du mois"], ["elimination", "« Qui est le dernier ? »"], ["gage", "Gages sans musique propre"], ["transition", "Récapitulatif entre deux mois"], ["bonne", "✅ Bonne réponse"], ["mauvaise", "❌ Mauvaise réponse"]];
    const direct = () => `<div class="card priv"><b style="font-weight:400">🎮 Jouer en direct</b><small style="display:block;color:var(--soft);margin:4px 0 8px">Écran, musiques, chrono et télécommande : tout part de ce qui est rempli ici, rien à installer. Ouvre la page une fois avec Internet : elle garde le jeu et les musiques, puis marche sans réseau.</small>
        <a class="btn pri" id="jxlive" href="/album/jeu12.html?g=${encodeURIComponent(E.G)}" style="display:flex;align-items:center;justify-content:center">▶ Ouvrir le jeu</a>
        <label class="f">Temps de course</label><div class="chips" data-r="chrono">${[["Chronomètre", "Chronomètre (sans limite)"], ["Compte à rebours"]].map(o => `<label class="chip${(R.chrono || "Chronomètre") === o[0] ? " on" : ""}"><input type="radio" name="r_chrono" value="${o[0]}"${(R.chrono || "Chronomètre") === o[0] ? " checked" : ""}>${o[1] || o[0]}</label>`).join("")}</div>
        ${R.chrono === "Compte à rebours" ? `<label class="f" for="jr_duree">Durée en secondes</label><input id="jr_duree" data-t="duree" type="number" inputmode="numeric" min="10" max="600" step="5" value="${E.esc(R.duree || "60")}" style="width:110px">` : ""}
        <label class="f">Récapitulatif des 12 mois entre deux manches</label><div class="chips" data-r="recap">${["Oui", "Non"].map(o => `<label class="chip${(R.recap || "Oui") === o ? " on" : ""}"><input type="radio" name="r_recap" value="${o}"${(R.recap || "Oui") === o ? " checked" : ""}>${o}</label>`).join("")}</div>
        <label class="f">🔊 Sons du jeu</label>${SONS12.map(([k, l]) => `<div class="jx-sr" style="margin-bottom:6px;align-items:center"><span style="flex:1;font-size:15px">${l}</span>${musBtn(k)}</div>`).join("")}
        <div class="row" style="margin-top:6px"><button type="button" class="btn sm" id="jxsons">⭐ Garder comme mes sons habituels</button><button type="button" class="btn sm" id="jxsonsr">Reprendre mes sons habituels</button></div></div>`;
    /* 🎨 apparence des cartes imprimées (mêmes choix que l'onglet Réglages de la trame) */
    const THEME_DEF = ["Anniversaire", "Mariage"].includes(occ) ? occ : "Saisons";
    const ch = (k, opts, def) => `<div class="chips" data-r="${k}">${opts.map(o => `<label class="chip${(R[k] || def) === o ? " on" : ""}"><input type="radio" name="r_${k}" value="${E.esc(o)}"${(R[k] || def) === o ? " checked" : ""}${dis}>${E.esc(o)}</label>`).join("")}</div>`;
    const apparence = () => { const th = R.theme || THEME_DEF, v = (k, d) => R[k] || d;
      return `<details class="card"${R.theme ? " open" : ""}><summary style="cursor:pointer"><b style="font-weight:400">🎨 Apparence des cartes</b> <small style="color:var(--soft)">· ${E.esc(th)}</small></summary>
        <label class="f">Couleurs</label><div class="chips" data-r="theme">${[["Saisons", "Saisons (une couleur par mois)"], ["Anniversaire", "Noir et or"], ["Disco", "Disco"], ["Mariage", "Rose poudré"], ["Noël", "Noël"], ["Personnalisé", "Mes couleurs"]].map(o => `<label class="chip${th === o[0] ? " on" : ""}"><input type="radio" name="r_theme" value="${o[0]}"${th === o[0] ? " checked" : ""}${dis}>${o[1]}</label>`).join("")}</div>
        ${th === "Personnalisé" ? `<div class="row" style="margin-top:6px"><label>Principale <input type="color" data-t="c1" value="${E.esc(v("c1", "#7B2CBF"))}"${dis}></label><label>Secondaire <input type="color" data-t="c2" value="${E.esc(v("c2", "#FFD60A"))}"${dis}></label></div>` : ""}
        <label class="f">Emojis sur les cartes</label>${ch("emojis", ["Oui", "Non"], "Oui")}
        <label class="f">Case « prénom du perdant » sur chaque mois</label>${ch("encart", ["Oui", "Non"], "Oui")}
        <label class="f">Pages en plus</label>${ch("pages", ["Règle + fiche animateur", "Aucune"], "Règle + fiche animateur")}
        <label class="f" for="jr_regle">Règle imprimée</label><textarea id="jr_regle" data-t="regle" rows="4" placeholder="13 joueurs montent sur scène. À chaque mois, l'animateur annonce un objet à rapporter. Le dernier à revenir avec l'objet est éliminé : il fait le gage et écrit son prénom sur la carte du mois. Après les 12 mois, le 13e joueur encore en jeu gagne et repart avec son cadeau."${dis}>${E.esc(R.regle || "")}</textarea>
        <small style="color:var(--soft)">Vide = la règle habituelle (affichée en gris).</small></details>`; };
    const draw = () => {
      const K = C.cadeaux.filter(x => okOcc(x) && okPub(x)), avecO = R.contenu !== "Gage seul", avecG = R.contenu !== "Objet seul";
      app.innerHTML = `${cpl ? `<p class="sub" style="margin:0 0 2px">${E.esc(f.titre || "")}${f.date ? " · " + E.esc(E.fdate(f.date)) : ""}</p>` : '<button class="btn sm" id="jxback">← Jeux</button>'}<h1 style="margin-top:14px">📅 Jeu des 12 mois</h1>
        <p class="sub">${cpl ? `Bonjour ${E.esc(j.cplNom || "")} ! Merci de préparer cette surprise${R.perso ? " pour " + E.esc(R.perso) : ""} : elles ne voient rien de cette page. ` : ""}13 joueurs montent sur scène. À chaque mois, il faut rapporter un objet : le dernier revenu fait un gage. Le dernier joueur en jeu gagne un cadeau. <span class="saved" id="jxsv"></span></p>${cpl ? "" : choixBar(E, j, "m12", lock)}
        ${admin ? secretAdmin() : ""}
        <div class="jx-cnt" id="jxcnt"></div>
        ${cpl ? "" : apparence() + pdfBox(E, j, "m12")}
        ${syncBox(E, j, "m12")}
        <div class="card"><h2>Réglages</h2>
          <label class="f" for="jr_titre">Titre sur les cartes</label><input id="jr_titre" data-t="titre" value="${E.esc(R.titre || "")}"${dis}>
          <label class="f" for="jr_sous">Sous-titre (date, lieu…)</label><input id="jr_sous" data-t="sous" value="${E.esc(R.sous || "")}"${dis}>
          <label class="f">Les personnes fêtées</label><small style="display:block;color:var(--soft);margin:-2px 0 6px">Leur prénom (et F / H) sert à vous proposer des objets et des gages rien que pour elles, dans « ✨ Spécial ».</small>
          <div id="jxgens">${R.gens.map((g, i) => `<div class="row" style="margin:0 0 6px;flex-wrap:nowrap"><input data-gn="${i}" value="${E.esc(g.n)}" placeholder="Prénom"${dis} style="flex:1"><div class="chips" style="flex:none">${["F", "H"].map(x => `<label class="chip${g.s === x ? " on" : ""}"><input type="radio" name="gs${i}" data-gs="${i}" value="${x}"${g.s === x ? " checked" : ""}${dis}>${x}</label>`).join("")}</div>${lock ? "" : `<button class="btn sm" data-gdel="${i}" aria-label="Retirer">×</button>`}</div>`).join("")}</div>
          ${lock || R.gens.length >= 4 ? "" : `<button class="btn sm" id="jxgadd">＋ Ajouter une personne</button>`}
          <label class="f">Sur les cartes</label>${chips("contenu", [["Objet + gage"], ["Objet seul"], ["Gage seul"]])}
          ${avecG ? `<label class="f">Gages par mois</label>${chips("choix", [["1 seul gage", "1 gage"], ["2 gages au choix", "2 au choix (le perdant choisit)"]])}
          <label class="f">Type de gages</label>${chips("type", [["Sur place", "Sur place (tout de suite)"], ["Dans l'année", "Dans l'année (invitation ou cadeau pendant le mois)"], ["Les deux"]])}` : ""}
          <label class="f">Public</label>${chips("public", [["Tous publics"], ["Adultes", "Gages adultes acceptés"]])}
          <label class="f">Cadeau du gagnant</label>${chips("cadeau", [["Cadeaux cochés", "Je choisis dans la liste"], ["Ligne vide à remplir", "À écrire à la main"]])}
        </div>
        <div class="card"><h2>Votre calendrier</h2><p class="sub" style="margin-bottom:8px">Pour chaque mois : ${avecO ? "l'objet à rapporter" : ""}${avecO && avecG ? " et " : ""}${avecG ? (nbG() === 2 ? "2 gages au choix" : "le gage") : ""}. Touchez une case pour choisir. Glissez ⠿ pour déplacer tout le mois ; pour échanger un seul objet ou un seul gage, gardez le doigt appuyé dessus puis glissez-le sur un autre mois. Du plus facile au plus difficile, c'est mieux !</p>
          ${lock ? "" : `<div class="row" style="margin-bottom:8px"><button class="btn sm" id="jxauto">✨ Compléter avec mes suggestions</button><button class="btn sm" id="jxreset">🗑 Tout vider et recommencer</button></div>`}
          <div id="jxcal">${J.cal.map((c, i) => `<div class="jx-mois" data-m="${i}">${lock ? "" : `<span class="jx-h" data-h="${i}" aria-label="Déplacer">⠿</span>`}<span class="jx-mn">${MOIS_E[i]} ${MOIS[i]}</span><div class="jx-sl">${avecO ? slot(i, "o") : ""}${avecG ? slot(i, "g", 0) + (nbG() === 2 ? slot(i, "g", 1) : "") : ""}</div></div>`).join("")}</div></div>
        ${j.role === "admin" ? direct() + courseCard() : ""}
        ${j.role === "admin" ? `<div class="card priv"><b style="font-weight:400">🏆 Musique de la finale (gagnant et cadeau)</b><div style="margin-top:6px">${musBtn("finale")}</div><small style="display:block;color:var(--soft);margin-top:6px">Les 🎵 de chaque objet et gage, comme celle-ci, viennent de ta base (Playlists 320 kbps d'abord) ; tes associations du programme sont reprises d'office.</small></div>` : j.role === "couple" && !lock ? `<div class="card"><b style="font-weight:400">🎵 Les musiques</b><small style="display:block;color:var(--soft);margin:4px 0 6px">Facultatif : Alexis propose déjà des morceaux, vous pouvez les changer. Touchez 🎵 ou ✎ à côté d'un objet ou d'un gage pour choisir sa musique dans la discothèque d'Alexis, l'écouter et régler le moment où elle démarre. Sinon, Alexis s'en charge.</small><b style="font-weight:400;font-size:15px">🏆 Pour le gagnant</b><div style="margin-top:6px">${musBtn("finale")}</div></div>` : ""}
        ${R.cadeau !== "Cadeaux cochés" ? "" : `<div class="card"><h2>Cadeau du gagnant</h2>${(() => { const B = ["Gratuit", "Moins de 10 €", "10-30 €", "30 € et plus"].filter(b => K.some(x => x.bud === b));
          return B.length > 1 ? `<label class="f">Budget</label><div class="chips" id="jxbud" style="margin-bottom:8px">${B.map(b => `<label class="chip${budF.includes(b) ? " on" : ""}"><input type="checkbox" name="jxbud" value="${E.esc(b)}"${budF.includes(b) ? " checked" : ""}>${E.esc(b)}</label>`).join("")}</div>` : ""; })()}${list("cadeaux", budF.length ? K.filter(x => budF.includes(x.bud) || J.cadeaux.includes(x.nom)) : K, x => x.bud ? ` <span class="jx-tag">${E.esc(x.bud)}</span>` : "")}${persoList("cadeaux")}</div>`}
        ${!admin && !cpl && !lock ? `<div class="card"><h2>🤫 Et si c'était une surprise ?</h2><p class="sub" style="margin:0 0 4px">Vous pouvez confier ce jeu à un ami ou une amie : il le prépare avec Alexis, avec son propre lien. Vous ne verrez alors plus rien de ce qui est choisi, tout sera une surprise le jour J.</p>${CB.html}</div>` : ""}
        ${cpl ? '<p class="sub" style="margin-top:18px">Tout s\'enregistre au fur et à mesure : vous pouvez revenir avec ce lien quand vous voulez. Une question ? Appelez Alexis au 06 18 85 58 92.</p>' : ""}`;
      count(); wire(); setTimeout(prechauffer, 300); };
    const count = () => { const o = J.cal.filter(c => c.o).length, g = J.cal.filter(c => (c.g || []).filter(Boolean).length >= nbG()).length;
      const t = (lab, n) => `<span>${lab} : <b>${n}</b> / 12${n >= 12 ? ' <span class="jx-ok">✓</span>' : ""}</span>`;
      document.getElementById("jxcnt").innerHTML = (R.contenu !== "Gage seul" ? t("Objets", o) : "") + (R.contenu !== "Objet seul" ? t("Mois avec gage" + (nbG() === 2 ? "s" : ""), g) : "") + (R.cadeau === "Cadeaux cochés" ? `<span>Cadeaux : <b>${J.cadeaux.length + J.plus.cadeaux.length}</b></span>` : "");
      app.querySelectorAll("[data-lc]").forEach(el => { const m = [...el.closest("details").querySelectorAll("input:checked")].length; el.textContent = m ? m + " choisi" + (m > 1 ? "s" : "") : ""; }); };
    /* choix d'un objet ou d'un gage : recherche, suggestions d'abord, et on vérifie qu'un équivalent n'existe pas avant d'en créer un */
    function picker(i, kind, n){
      const P = pool(), items = kind === "o" ? P.o : P.g, ov = document.createElement("div"); ov.className = "jx-pk"; document.body.appendChild(ov); document.body.style.overflow = "hidden";
      const close = () => { ov.remove(); document.body.style.overflow = ""; };
      let dif = "";
      const render = q => { const nq = norm(q), hits = (!nq ? items : items.filter(x => norm(perso(x.nom)).includes(nq) || nq.split(" ").filter(w => w.length > 2).every(w => norm(perso(x.nom)).includes(w)))).filter(x => !dif || x.dif === dif);
        const sug = hits.filter(x => x.def || String(x.cat).startsWith("✨")), autres = hits.filter(x => !(x.def || String(x.cat).startsWith("✨")));
        const row = x => { const d = dejaOu(x.nom, kind), u = kind === "o" && uniq(x.nom), non = u && i !== DER; return `<button class="jx-pi" data-pick="${E.esc(x.nom)}"${non ? ' data-uniq="1"' : ""}${(d >= 0 && d !== i) || non ? ' style="opacity:.55"' : ""}>${E.esc(perso(x.nom))}${x.dif ? ` <span class="jx-tag">${E.esc(x.dif)}</span>` : ""}${u ? ` <span class="jx-tag">${non ? "1 seul : décembre" : "1 seul exemplaire"}</span>` : ""}${d >= 0 ? ` <span class="jx-tag">déjà en ${MOIS[d].toLowerCase()}</span>` : ""}</button>`; };
        const exact = nq && items.some(x => norm(perso(x.nom)) === nq);
        ov.querySelector(".jx-pr").innerHTML = (sug.length ? `<p class="jx-ph">${nq ? "Déjà dans la liste" : "Mes suggestions"}</p>` + sug.map(row).join("") : "") + (autres.length ? `<p class="jx-ph">${nq ? (sug.length ? "Autres" : "Déjà dans la liste") : "Toutes les idées"}</p>` + autres.slice(0, nq ? 40 : 400).map(row).join("") : "")
          + (nq && !exact ? `<div style="padding:12px 0"><button class="btn pri" data-new="1">＋ Créer « ${E.esc(q.trim())} »</button>${hits.length ? '<small style="display:block;color:var(--soft);margin-top:6px">Vérifiez d\'abord qu\'une idée ci-dessus ne fait pas déjà l\'affaire.</small>' : ""}</div>` : "")
          + (!hits.length && !nq ? '<p class="sub">Aucune idée.</p>' : ""); };
      const cur = kind === "o" ? J.cal[i].o : (J.cal[i].g || [])[n];
      ov.innerHTML = `<div class="jx-pc"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><b style="font-weight:400">${MOIS_E[i]} ${MOIS[i]} · ${kind === "o" ? "objet à rapporter" : (n ? "2e gage" : "gage")}</b><button class="btn sm" data-x="1">Fermer</button></div>
        <input class="jx-ps" placeholder="Chercher ou écrire le vôtre…" autocomplete="off">${kind === "o" ? `<div class="chips jx-dif" style="margin-top:8px">${[["", "Toutes"], ["Facile"], ["Moyen"], ["Difficile"]].map(([k, l]) => `<label class="chip${k === "" ? " on" : ""}"><input type="radio" name="jxdif" value="${k}"${k === "" ? " checked" : ""}>${l || k}</label>`).join("")}</div>` : ""}${cur ? `<button class="btn sm" data-clear="1" style="margin-top:8px">Retirer « ${E.esc(perso(cur))} »</button>` : ""}<div class="jx-pr"></div>${cur ? `<p class="jx-ph">⇄ Permuter avec un autre mois</p>${J.cal.map((c, m) => (kind === "o" ? [0] : [0, 1].slice(0, nbG())).map(k => m === i && k === n ? "" : `<button class="jx-pi" data-swap="${m}|${k}">${MOIS_E[m]} ${MOIS[m]}${kind === "g" && nbG() > 1 ? (k ? " · 2e gage" : " · gage") : ""} : <span style="color:var(--soft)">${getV(m, kind, k) ? E.esc(perso(getV(m, kind, k))) : "vide (déplacer ici)"}</span></button>`).join("")).join("")}` : ""}</div>`;
      const inp = ov.querySelector(".jx-ps"); render(""); inp.oninput = () => render(inp.value); setTimeout(() => inp.focus(), 50);
      const dz = ov.querySelector(".jx-dif"); dz && (dz.onchange = e => { dif = e.target.value; dz.querySelectorAll(".chip").forEach(c => c.classList.toggle("on", c.querySelector("input").checked)); render(inp.value); });
      const nonUniq = v => { if(kind === "o" && i !== DER && uniq(v)){ E.toast("« " + perso(v) + " » n'existe qu'en un exemplaire : seulement en décembre, quand il ne reste que 2 joueurs"); return true; } return false; };
      const set = v => { if(kind === "o") J.cal[i].o = v; else { const g = (J.cal[i].g || []).slice(); g[n] = v; J.cal[i].g = g.map(x => x || ""); while(J.cal[i].g.length && !J.cal[i].g[J.cal[i].g.length - 1]) J.cal[i].g.pop(); }
        const M = MUSP || (admin && MUSB && MUSB.map); if(v && M && !cpl) preco(kind + "|" + v, ((kind === "o" ? M.objets : M.gages) || {})[v]);
        syncLists(); sv.later(); close(); const y = scrollY; draw(); scrollTo(0, y); };
      ov.onclick = e => { if(e.target === ov || e.target.closest("[data-x]")) return close(); if(e.target.closest("[data-clear]")) return set("");
        const sw = e.target.closest("[data-swap]"); if(sw){ const [m, k] = sw.dataset.swap.split("|").map(Number); close(); permuter({ i, kind, n }, { i: m, kind, n: k }); return; }
        const p = e.target.closest("[data-pick]"); if(p && nonUniq(p.dataset.pick)) return; if(p){ const d = dejaOu(p.dataset.pick, kind); if(d >= 0 && d !== i){ if(kind === "o") J.cal[d].o = ""; else J.cal[d].g = (J.cal[d].g || []).filter(x => x !== p.dataset.pick); } return set(p.dataset.pick); }
        if(e.target.closest("[data-new]") && !nonUniq(inp.value.trim())) set(inp.value.trim().slice(0, 200)); };
    }
    /* 🎵 choisir un morceau de la base d'Alexis + point de départ (secondes) */
    async function musPicker(key){
      const ov = document.createElement("div"); ov.className = "jx-pk"; document.body.appendChild(ov); document.body.style.overflow = "hidden";
      let close = () => { ov.remove(); document.body.style.overflow = ""; };
      const nom = key === "finale" ? "Finale" : SONS12.some(s => s[0] === key) ? SONS12.find(s => s[0] === key)[1] : key.startsWith("c#") ? "Course par défaut" : perso(key.slice(2));
      ov.innerHTML = `<div class="jx-pc"><p class="sub">Chargement de la discothèque…</p></div>`;
      let B; try{ B = await musBase(E); }catch(err){ ov.querySelector(".jx-pc").innerHTML = `<p class="sub">Base indisponible (${E.esc(err.message)}).</p><button class="btn sm" data-x="1">Fermer</button>`; ov.onclick = e => { if(e.target === ov || e.target.closest("[data-x]")) close(); }; return; }
      const cur = mget(key);
      if(!cur){ close(); return DISCO.open(E, { titre: nom, base: B, admin: j.role === "admin", liste: true, deezerNote: "à télécharger par Alexis", onPick: x => { mset(key, { p: x.p || "", dz: x.src === "deezer" ? x.id : undefined, lien: x.lien || undefined, yt: x.yt || undefined, liste: x.liste || undefined, l: x.l || undefined, titre: x.titre, artiste: x.artiste, d: 0 }); sv.later(); const y = scrollY; draw(); scrollTo(0, y); } }); }   // pas encore de musique : la discothèque plein écran directement
      ov.querySelector(".jx-pc").innerHTML = `<div class="row" style="justify-content:space-between;flex-wrap:nowrap"><b style="font-weight:400">🎵 ${E.esc(nom)}</b><button class="btn sm" data-x="1">Fermer</button></div>
        ${cur ? `<div class="card" style="margin:10px 0 0;padding:10px"><div>${E.esc(cur.titre || cur.p.split("/").pop())}${cur.artiste ? " · " + E.esc(cur.artiste) : ""}</div>${auteur(key)}
          <div class="row" style="margin-top:6px;flex-wrap:nowrap"><label style="font-size:14px;color:var(--soft)">Départ</label><input id="mud" type="number" min="0" step="0.5" value="${cur.d || 0}" style="width:90px;min-height:36px"><span style="font-size:14px;color:var(--soft)">secondes</span>${admin || key.startsWith("c#") || (estCl(key) && !J.pre[key]) ? '<button class="btn sm" data-clear="1" style="margin-left:auto">Retirer</button>' : ""}</div>
          ${B.dbx ? `<div class="row" style="margin-top:8px"><button class="btn sm" data-pc="1">▶ Écouter depuis le départ</button><button class="btn sm" id="muhere">⏱ Départ ici</button></div>` : ""}</div>` : ""}
        ${B.dbx ? `<audio id="mua" controls preload="none" style="width:100%;margin-top:8px;display:none"></audio>` : j.role !== "admin" ? "" : `<div class="card" style="margin:10px 0 0;padding:10px"><b style="font-weight:400">🎧 Écouter les morceaux</b><p class="sub" style="margin:4px 0 8px">Une seule fois : Dropbox te demande ton accord, puis tu reviens ici tout seul.</p><button class="btn sm pri" id="dbgo">Connecter Dropbox</button></div>`}
        <button class="btn pri" data-disco="1" style="margin:14px 0 6px">🎧 Choisir un autre morceau dans la discothèque</button><input class="jx-ps" hidden><div class="jx-pr" hidden></div>`;
      const inp = ov.querySelector(".jx-ps"), res = ov.querySelector(".jx-pr");
      const mm = s => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
      const render = q => { const nq = norm(q); if(nq.length < 2){ res.innerHTML = `<p class="sub" style="margin-top:10px">Tapez au moins 2 lettres : les morceaux apparaissent ici${B.dbx ? ", avec ▶ pour les écouter avant de choisir" : ""}.</p>`; return; }
        const ws = nq.split(" "), out = [];
        for(const t of B.t){ const h = B.n[t.k] || (B.n[t.k] = norm(t[2] + " " + t[3] + " " + t[1])); if(ws.every(w => h.includes(w))){ out.push(t); if(out.length >= 60) break; } }
        res.innerHTML = out.length ? out.map(t => `<div style="display:flex;gap:4px;align-items:stretch">${B.dbx ? `<button class="jx-mu" data-pv="${t.k}" title="Écouter" style="flex:none">▶</button>` : ""}<button class="jx-pi" data-trk="${t.k}" style="flex:1">${E.esc(t[2] || t[1])}${t[3] ? ` <span style="color:var(--soft)">· ${E.esc(t[3])}</span>` : ""}<small style="display:block;color:var(--soft);font-size:12px">${E.esc(B.dirs[t[0]].split("/").pop())} · ${mm(t[4])}${t[5] ? " · " + "★".repeat(Math.min(5, Math.round(t[5] / (t[5] > 5 ? 20 : 1)))) : ""}</small></button></div>`).join("") : '<p class="sub" style="margin-top:10px">Aucun morceau trouvé.</p>'; };
      inp.oninput = () => render(inp.value); render(""); setTimeout(() => inp.focus(), 50);
      const save = () => { sv.later(); const y = scrollY; draw(); scrollTo(0, y); };
      /* 🎧 écoute : lien temporaire Dropbox demandé au serveur, lu dans la page */
      const au = ov.querySelector("#mua");
      const jouer = async (p, depuis) => { if(!au) return; E.toast("Chargement du morceau…");
        try{ const r = await E.call({ action: "dbxlink", album: E.G, pw: E.pw, p }); if(!r.ok) throw new Error(r.error);
          au.style.display = "block"; au.src = r.link; au.onloadedmetadata = () => { au.currentTime = depuis || 0; au.play().catch(() => {}); }; }
        catch(err){ E.toast("Écoute impossible (" + err.message + ")"); } };
      ov.addEventListener("pagehide", () => au && au.pause());
      const ferme0 = close; close = () => { au && au.pause(); ferme0(); };
      const d = ov.querySelector("#mud"); d && (d.onchange = () => { mset(key, Object.assign({}, mget(key), { d: Math.max(0, +d.value || 0) })); save(); });
      ov.onclick = e => { if(e.target === ov || e.target.closest("[data-x]")) return close();
        if(e.target.closest("[data-disco]")){ au && au.pause(); close(); return DISCO.open(E, { titre: nom, base: B, admin: j.role === "admin", liste: true, deezerNote: "à télécharger par Alexis", onPick: x => { mset(key, { p: x.p || "", dz: x.src === "deezer" ? x.id : undefined, lien: x.lien || undefined, yt: x.yt || undefined, liste: x.liste || undefined, l: x.l || undefined, titre: x.titre, artiste: x.artiste, d: (mget(key) || {}).d || 0 }); save(); } }); }
        if(e.target.closest("[data-prec]")){ reprendre(key); close(); return save(); }
        if(e.target.closest("[data-pc]")) return jouer(mget(key).p, mget(key).d || 0);
        const pv = e.target.closest("[data-pv]"); if(pv){ const t = B.t[+pv.dataset.pv]; return jouer(B.dirs[t[0]] + "/" + t[1], 0); }
        if(e.target.id === "muhere"){ if(!au || !au.src) return E.toast("Lance d'abord l'écoute ▶"); const v = Math.round(au.currentTime * 2) / 2; mset(key, Object.assign({}, mget(key), { d: v })); const di = ov.querySelector("#mud"); di && (di.value = v); E.toast("⏱ Départ : " + v + " s"); sv.later(); return; }
        if(e.target.id === "dbgo"){ (async () => { const a = new Uint8Array(48); crypto.getRandomValues(a); const v = btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
            const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v))), ch = btoa(String.fromCharCode(...h)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
            const redir = location.origin + "/espace/dropbox.html"; localStorage.setItem("dbx_pkce", JSON.stringify({ v, back: location.href, redir, album: E.G }));
            location.href = "https://www.dropbox.com/oauth2/authorize?response_type=code&token_access_type=offline&client_id=8ke1bo9isbbmtl2&code_challenge_method=S256&code_challenge=" + ch + "&redirect_uri=" + encodeURIComponent(redir); })(); return; }
        if(e.target.closest("[data-clear]")){ mset(key, null); close(); return save(); }
        const b = e.target.closest("[data-trk]"); if(b){ const t = B.t[+b.dataset.trk]; mset(key, { p: B.dirs[t[0]] + "/" + t[1], titre: t[2] || t[1].replace(/\.[^.]+$/, ""), artiste: t[3], d: (mget(key) || {}).d || 0 }); close(); save(); } };
    }
    /* glisser-déposer d'un mois (poignée ⠿), au doigt comme à la souris */
    function dnd(){ const box = document.getElementById("jxcal"); if(!box || lock) return; let from = -1, over = -1;
      /* appui long (0,35 s) sur un objet ou un gage, puis glisser sur une autre case du même type : ils s'échangent */
      let st = null; const slotOf = el => { const [i, kind, n] = el.dataset.slot.split("|"); return { i: +i, kind, n: +n }; };
      if(!window.__jxTm){ window.__jxTm = 1; document.addEventListener("touchmove", ev => { if(window.__jxDrag) ev.preventDefault(); }, { passive: false }); }   // pas de défilement pendant qu'on glisse une case
      const fin = () => { window.__jxDrag = 0; if(!st) return; clearTimeout(st.t); box.querySelectorAll(".jx-slot.drag,.jx-slot.over").forEach(x => x.classList.remove("drag", "over")); st = null; };
      box.addEventListener("pointerdown", e => { const el = e.target.closest("[data-slot]"); if(!el || e.button > 0) return;
        st = { el, x: e.clientX, y: e.clientY, on: false, id: e.pointerId, t: setTimeout(() => { if(!st) return; st.on = true; window.__jxDrag = 1; el.classList.add("drag"); navigator.vibrate && navigator.vibrate(15); }, 350) }; });
      box.addEventListener("pointermove", e => { if(!st) return;
        if(!st.on){ if(Math.hypot(e.clientX - st.x, e.clientY - st.y) > 8) fin(); return; }
        e.preventDefault(); const t = document.elementFromPoint(e.clientX, e.clientY), o = t && t.closest("[data-slot]");
        box.querySelectorAll(".jx-slot.over").forEach(x => x.classList.remove("over"));
        if(o && o !== st.el && slotOf(o).kind === slotOf(st.el).kind) o.classList.add("over");
        if(e.clientY < 60) scrollBy(0, -12); else if(e.clientY > innerHeight - 60) scrollBy(0, 12); });
      box.addEventListener("pointerup", e => { if(!st) return; const was = st.on, a = slotOf(st.el), t = document.elementFromPoint(e.clientX, e.clientY), o = t && t.closest("[data-slot]");
        fin(); if(!was) return; e.preventDefault(); box.dataset.noclick = "1"; setTimeout(() => delete box.dataset.noclick, 400);
        if(o){ const b = slotOf(o); if(b.kind === a.kind) permuter(a, b); else E.toast(a.kind === "o" ? "Un objet s'échange avec un autre objet" : "Un gage s'échange avec un autre gage"); } });
      box.addEventListener("pointercancel", fin); box.addEventListener("contextmenu", e => { if(e.target.closest("[data-slot]")) e.preventDefault(); });
      box.onpointerdown = e => { const h = e.target.closest("[data-h]"); if(!h) return; e.preventDefault(); from = +h.dataset.h; over = from; h.setPointerCapture(e.pointerId); box.querySelector(`[data-m="${from}"]`).classList.add("drag"); };
      box.onpointermove = e => { if(from < 0) return; const el = document.elementFromPoint(e.clientX, e.clientY), m = el && el.closest("[data-m]"); box.querySelectorAll(".jx-mois").forEach(r => r.classList.remove("over")); if(m){ over = +m.dataset.m; m.classList.add("over"); }
        if(e.clientY < 60) scrollBy(0, -12); else if(e.clientY > innerHeight - 60) scrollBy(0, 12); };
      box.onpointerup = box.onpointercancel = () => { if(from < 0) return; if(over >= 0 && over !== from){ const T = J.cal.slice(), [x] = T.splice(from, 1); T.splice(over, 0, x);
          const bad = T.findIndex((c, m) => m !== DER && c.o && uniq(c.o));
          if(bad >= 0) E.toast("« " + perso(T[bad].o) + " » n'existe qu'en un exemplaire : il reste en décembre"); else { J.cal.splice(0, 12, ...T); syncLists(); sv.later(); } } from = -1; const y = scrollY; draw(); scrollTo(0, y); }; }
    function wire(){
      const bk = document.getElementById("jxback"); bk && (bk.onclick = () => { sv.flush(); LECT.au.pause(); view(E, j); });
      dnd();
      /* appui long sur ▶ : ouvre la modification de la musique */
      app.querySelectorAll("[data-mp]").forEach(b => { let t = 0; const fin = () => clearTimeout(t);
        b.addEventListener("pointerdown", () => { t = setTimeout(() => { app.dataset.lp = "1"; LECT.au.pause(); musPicker(b.dataset.mp); }, 550); });
        ["pointerup", "pointerleave", "pointercancel"].forEach(ev => b.addEventListener(ev, fin)); b.addEventListener("contextmenu", e => e.preventDefault()); b.style.webkitTouchCallout = "none"; b.style.userSelect = "none"; });
      app.onchange = e => { const t = e.target;
        if(t.name === "jxbud"){ budF = [...app.querySelectorAll('input[name="jxbud"]:checked')].map(x => x.value); redraw(); return; }
        if(t.name === "jxcm"){ J.mus.course.mode = t.value; sv.later(); const y = scrollY; draw(); scrollTo(0, y); return; }
        if(t.dataset.l){ const k = t.dataset.l; J[k] = J[k].filter(x => x !== t.value); if(t.checked) J[k].push(t.value); count(); sv.later(); return; }
        if(t.dataset.t){ R[t.dataset.t] = t.value.trim(); sv.later(); return; }
        if(t.dataset.gn != null){ R.gensManuel = true; R.gens[+t.dataset.gn].n = t.value.trim(); syncPerso(); sv.later(); redraw(); return; }
        if(t.dataset.gs != null){ R.gensManuel = true; R.gens[+t.dataset.gs].s = t.value; syncPerso(); sv.later(); redraw(); return; }
        const r = t.closest("[data-r]"); if(r){ R[r.dataset.r] = t.value; if(r.dataset.r === "choix" && t.value === "1 seul gage") J.cal.forEach(c => c.g = (c.g || []).slice(0, 1)); syncLists(); sv.later(); redraw(); } };
      app.onclick = e => { const a = e.target.closest("[data-add]"), d = e.target.closest("[data-del]"), gd = e.target.closest("[data-gdel]"), sl = e.target.closest("[data-slot]");
        const mp = e.target.closest("[data-mp]"); if(mp){ if(app.dataset.lp){ delete app.dataset.lp; return; } return ecouter(mp.dataset.mp); }
        const mu = e.target.closest("[data-mu]"); if(mu){ LECT.au.pause(); return musPicker(mu.dataset.mu); }
        if(e.target.id === "jxcdef"){ e.target.disabled = true; E.call({ action: "musdef", album: E.G, pw: E.pw, course: J.mus.course }).then(r => { if(!r.ok) throw new Error(r.error); if(MUSB) MUSB.course = JSON.parse(JSON.stringify(J.mus.course)); E.toast("⭐ Liste proposée d'office à tes prochains clients"); }).catch(err => E.toast("Non enregistré (" + err.message + ")")).finally(() => { e.target.disabled = false; }); return; }
        if(e.target.id === "jxlive"){ e.preventDefault(); LECT.au.pause(); const u = e.target.href; Promise.resolve(sv.flush()).finally(() => { location.href = u; }); return; }
        if(e.target.id === "jxsons"){ const S = {}; SONS12.map(s => s[0]).concat("finale").forEach(k => { const m = estCl(k) ? J.pre[k] : J.mus[k]; if((m || {}).p) S[k] = m; });   /* jamais le choix d'un client */ if(!Object.keys(S).length) return E.toast("Choisis d'abord tes sons"); e.target.disabled = true; E.call({ action: "sonsdef", album: E.G, pw: E.pw, sons: S }).then(r => { if(!r.ok) throw new Error(r.error); if(MUSB) MUSB.sons = S; E.toast("⭐ Gardés pour tes prochains événements"); }).catch(err => E.toast("Non enregistré (" + err.message + ")")).finally(() => { e.target.disabled = false; }); return; }
        if(e.target.id === "jxsonsr"){ musBase(E).then(B => { let n = 0; Object.keys(B.sons || {}).forEach(k => { if(!J.mus[k]){ J.mus[k] = Object.assign({}, B.sons[k]); n++; } }); if(!n) return E.toast(Object.keys(B.sons || {}).length ? "Tous les moments ont déjà un son" : "Pas encore de sons habituels"); sv.later(); const y = scrollY; draw(); scrollTo(0, y); E.toast(n + " son" + (n > 1 ? "s" : "") + " ajouté" + (n > 1 ? "s" : "")); }).catch(err => E.toast("Base indisponible (" + err.message + ")")); return; }
        if(e.target.id === "jxsecret"){ J.secret = !J.secret; sv.later(); const y = scrollY; draw(); scrollTo(0, y); return E.toast(J.secret ? "🤫 De nouveau secret" : "👁 Visible par les clients"); }
        if(e.target.closest("[data-cp],[data-cpre]") || e.target.id === "cpadd") return CB.click(e);
        if(sl && !lock){ const cb = document.getElementById("jxcal"); if(cb && cb.dataset.noclick) return; const [i, kind, n] = sl.dataset.slot.split("|"); return picker(+i, kind, +n); }
        if(e.target.id === "jxauto"){ const P = pool(), rank = x => ({ Facile: 0, Moyen: 1, Difficile: 2 })[x.dif] ?? 1;
          const libres = (L, kind) => L.filter(x => (x.def || String(x.cat).startsWith("✨")) && dejaOu(x.nom, kind) < 0);
          const O = libres(P.o, "o").sort((a, b) => rank(a) - rank(b)), G = libres(P.g, "g");
          J.cal.forEach((c, m) => { if(R.contenu !== "Gage seul" && !c.o){ const k = O.findIndex(x => m === DER || !uniq(x.nom)); if(k >= 0) c.o = O.splice(k, 1)[0].nom; } if(R.contenu !== "Objet seul"){ c.g = (c.g || []).slice(); for(let k = 0; k < nbG(); k++) if(!c.g[k] && G.length) c.g[k] = G.shift().nom; } });
          syncLists(); sv.later(); redraw(); E.toast("Cases vides complétées : modifiez ce que vous voulez"); return; }
        if(e.target.id === "jxgadd"){ R.gensManuel = true; R.gens.push({ n: "", s: "" }); redraw(); const k = app.querySelector(`[data-gn="${R.gens.length - 1}"]`); k && k.focus(); return; }
        if(gd){ R.gensManuel = true; R.gens.splice(+gd.dataset.gdel, 1); syncPerso(); sv.later(); redraw(); return; }
        if(a){ const k = a.dataset.add, inp = document.getElementById("jxa_" + k), v = inp.value.trim(); if(!v) return; J.plus[k].push(v.slice(0, 200)); inp.value = ""; redrawPerso(k); }
        if(d){ const [k, i] = d.dataset.del.split("|"); J.plus[k].splice(+i, 1); redrawPerso(k); } };
      app.querySelectorAll(".jx-add input").forEach(i => i.onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); app.querySelector(`[data-add="${i.id.slice(4)}"]`).click(); } });
      wireSync(E, j, "m12", sv); wireChoix(E, j, "m12"); wirePdf(E, j, "m12", sv, () => { const y = scrollY; draw(); scrollTo(0, y); });
      const rz = document.getElementById("jxreset"); rz && (rz.onclick = () => { if(!confirm("Tout vider et recommencer ? Les objets et gages des 12 mois seront effacés et les cadeaux remis à la présélection. Les réglages et les musiques choisies restent.")) return;
        J.cal = Array.from({ length: 12 }, () => ({ o: "", g: [] })); J.cadeaux = C.cadeaux.filter(x => x.def).map(x => x.nom); J.plus = { objets: [], gages: [], cadeaux: [] }; syncLists(); sv.later(); redraw(); }); }
    const redraw = () => { const open = [...app.querySelectorAll("details[open] [data-lc]")].map(x => x.dataset.lc), y = scrollY; draw(); scrollTo(0, y);
      open.forEach(lc => { const el = app.querySelector(`[data-lc="${CSS.escape(lc)}"]`); el && (el.closest("details").open = true); }); };
    const redrawPerso = k => { document.getElementById("jxp_" + k).innerHTML = J.plus[k].map((x, i) => `<div class="jx-perso"><span>✎ ${E.esc(x)}</span><button data-del="${k}|${i}" aria-label="Retirer">×</button></div>`).join(""); count(); sv.later(); };
    syncLists(); draw();
  }
  /* ---------------- Vos invités (facultatif) : le client ne remplit que ce qui sert à ce qu'il a choisi ---------------- */
  const AGES = [["A", "Adulte"], ["T", "11-17 ans"], ["E", "4-10 ans"], ["B", "Moins de 4 ans"]];
  const LIENS = ["Famille", "Amis", "Travail", "Voisins", "Sport / loisirs", "Enfance"];
  const USAGES = [
    ["photos", "📷 Photos de groupe", "Je prévois une photo par groupe (famille, amis, collègues…) : rien n'est oublié.", ["lien"]],
    ["enfants", "🎈 Animations enfants", "Sculpture sur ballons, jeux : je prévois assez pour chaque enfant, selon son âge.", ["age"]],
    ["binomes", "🎭 Jeu des binômes", "Le bon nombre de personnages, et des personnages pour enfants si besoin.", ["age"]],
    ["melange", "🤝 Faire se rencontrer les invités", "Je choisis des jeux qui mélangent les groupes qui ne se connaissent pas.", ["lien"]]];
  function invites(E, j, focus){   /* focus « tables » : on arrive directement sur la carte des tables (depuis les missions photo) */
    css(); const app = E.app; app.onchange = app.onclick = null; j.jeux = j.jeux || {}; const lock = j.role !== "admin" && j.verrou, dis = lock ? " disabled" : "";
    const J = j.jeux.inv = j.jeux.inv || { usages: [], liste: [] };
    const sv = saver(E, j, "inv", (a, b) => { const na = (a.liste || []).length, nb = (b.liste || []).length; return nb !== na ? `liste : ${na} → ${nb} invités` : JSON.stringify(a.tables || []) !== JSON.stringify(b.tables || []) ? "tables : " + (b.tables || []).join(", ") : JSON.stringify(a.usages) !== JSON.stringify(b.usages) ? "usages : " + (b.usages || []).join(", ") : "liste modifiée"; });
    const need = k => true;   /* groupe et âge toujours proposés (facultatifs) : plus de cases « à quoi va servir la liste » */
    let cur = { g: "", a: "A" }, act = "", cache = true;   /* 🏷 classement : groupe actif, masquer les invités déjà classés */
    const grp = x => [x.g].concat(x.gx || []).filter(Boolean);   /* x.g = groupe principal, x.gx = groupes en plus */
    /* 🍽 tables : noms des tables (J.tables) et placement facultatif des invités (x.tb). Le jour J, le QR de chaque table fait le reste. */
    let actT = "";
    J.tables = J.tables || String((j.rep || {}).tables_noms || "").split("\n").map(x => x.trim()).filter(Boolean);
    const nomT = t => /^\d+$/.test(t) ? "Table " + t : t;
    const tablesC = () => { const L = J.liste, T = J.tables, nT = t => L.filter(x => x.tb === t).length, sans = L.filter(x => !x.tb || !T.includes(x.tb)).length, nb = +(j.rep || {}).tables || 0;
      return `<div class="card" id="jitb"><b style="font-weight:400">🍽 Vos tables</b><small style="display:block;color:var(--soft);margin:2px 0 8px">Facultatif. Le jour J, chaque table a son propre QR code : les convives qui le flashent rejoignent cette table (même si le plan a changé), pour les missions photo.</small>
        <div class="chips">${T.map(t => `<button type="button" class="chip${actT === t ? " on" : ""}" data-tbs="${E.esc(t)}">${E.esc(nomT(t))}${nT(t) ? ` <small>(${nT(t)})</small>` : ""}</button>`).join("")}${lock ? "" : '<button type="button" class="chip" data-tbnew="1">＋ Table</button>'}</div>
        ${!T.length && nb > 0 && !lock ? `<button type="button" class="btn sm" data-tbn="${nb}" style="margin-top:8px">Créer mes ${nb} tables (1, 2, 3…)</button>` : ""}
        ${T.length ? `<small style="display:block;color:var(--soft);margin-top:6px">${T.length} table${T.length > 1 ? "s" : ""}${L.length ? ` · ${L.length - sans} invité${L.length - sans > 1 ? "s" : ""} placé${L.length - sans > 1 ? "s" : ""} · ${sans} sans table` : ""}</small>` : ""}
        ${actT && !lock ? `<div class="row" style="gap:6px;margin:10px 0 6px"><button type="button" class="btn sm" data-tbren="1">✎ Renommer « ${E.esc(actT)} »</button><button type="button" class="btn sm" data-tbdel="1">✕ Supprimer</button></div>
          ${L.length ? `<small style="display:block;color:var(--soft);margin-bottom:6px">Touchez les invités de la table « ${E.esc(actT)} » (les couples suivent ensemble) :</small><div class="chips">${L.map((x, i) => [x, i]).filter(([x]) => !x.tb || x.tb === actT || !T.includes(x.tb)).map(([x, i]) => `<button type="button" class="chip${x.tb === actT ? " on" : ""}" data-tbi="${i}">${E.esc(x.n)}</button>`).join("")}</div>` : ""}` : T.length && L.length && !lock ? '<small style="display:block;color:var(--soft);margin-top:6px">Touchez une table pour y placer vos invités.</small>' : ""}</div>`; };
    const classe = () => { const L = J.liste, gs = [...new Set(LIENS.slice(0, 4).concat(L.flatMap(grp)))], M = L.map((x, i) => [x, i]).filter(([x]) => !(cache && grp(x).length));
      return `<div class="card"><b style="font-weight:400">🏷 Classer par groupe</b><small style="display:block;color:var(--soft);margin:2px 0 8px">Touchez un groupe, puis les invités qui en font partie. Les couples suivent ensemble.</small>
        <div class="chips">${gs.map(g => `<button type="button" class="chip${act === g ? " on" : ""}" data-cg="${E.esc(g)}">${E.esc(g)} <small>${L.filter(x => grp(x).includes(g)).length}</small></button>`).join("")}<button type="button" class="chip" data-cgnew>＋ Autre</button></div>
        <label class="jx-g" style="margin:8px 0"><input type="checkbox" id="jicache"${cache ? " checked" : ""}><span class="t">Masquer les invités déjà classés<small>Décochez à la fin pour ajouter un 2e groupe à quelqu'un (toucher à nouveau retire le groupe)</small></span></label>
        ${act ? `<div class="chips">${M.length ? M.map(([x, i]) => { const G = grp(x), on = G.includes(act);
          return `<button type="button" class="chip${on ? " on" : ""}" data-ci="${i}">${E.esc(x.n)}${G.length ? ` <small style="opacity:.7">${E.esc(G.join(" · "))}</small>` : ""}</button>`; }).join("") : '<small style="color:var(--ok)">✓ Tout le monde est classé.</small>'}</div>
          <small style="display:block;color:var(--soft);margin-top:6px">${L.filter(x => !grp(x).length).length} invité(s) sans groupe</small>` : '<small style="color:var(--soft)">Choisissez d\'abord un groupe.</small>'}</div>`; };
    const draw = () => {
      const L = J.liste, nA = k => L.filter(x => (x.a || "A") === k).length, groupes = [...new Set(L.flatMap(grp))];
      const rep = j.rep || {}, idees = [];
      if(nA("E") >= 4 && rep.ballons !== "Oui" && rep.ballons !== "Non") idees.push(["ballons", "Oui", `🎈 ${nA("E")} enfants de 4 à 10 ans : la sculpture sur ballons les occupe pendant le repas des grands.`]);
      if(groupes.length >= 3 && !["Oui", "Non"].includes(rep.binomes)) idees.push(["binomes", "Oui", `🎭 ${groupes.length} groupes d'invités : le jeu des binômes les fait se rencontrer dès l'apéritif.`]);
      if(L.length >= 40 && !["Oui", "Non"].includes(rep.bingo)) idees.push(["bingo", "Oui", `🎶 ${L.length} invités : un Bingo Disco par table met toute la salle dans le jeu.`]);
      if(nA("T") >= 5) idees.push(["", "", `📸 ${nA("T")} ados : les défis photo sur leur téléphone leur plaisent beaucoup (déjà prévus sur le lien invités).`]);
      app.innerHTML = `<button class="btn sm" id="jxback">← Les invités</button><h1 style="margin-top:14px">👥 Vos invités</h1>
        <p class="sub">Facultatif. Votre liste m’aide à préparer les photos de groupe, les jeux et les animations enfants. Le groupe et l’âge de chacun sont facultatifs. <span class="saved" id="jxsv"></span></p>
        ${true ? `
        <div class="jx-cnt"><span><b>${L.length}</b> invité${L.length > 1 ? "s" : ""}</span>${need("age") || L.some(x => x.a && x.a !== "A") ? AGES.map(([k, l]) => `<span>${l} : <b>${nA(k)}</b></span>`).join("") : ""}${need("lien") ? `<span>${groupes.length} groupe${groupes.length > 1 ? "s" : ""}</span>` : ""}</div>
        ${idees.length ? `<div class="card" style="border-color:var(--acc)"><b style="font-weight:400">💡 Idées pour vous</b>${idees.map(([k, v, t], i) => `<div class="row" style="padding:8px 0;border-top:${i ? "1px solid var(--line)" : "0"};flex-wrap:nowrap"><span style="flex:1;font-size:14.5px">${t}</span>${k && !lock ? `<button class="btn sm" data-idee="${k}|${v}">Ça m'intéresse</button>` : ""}</div>`).join("")}</div>` : ""}
        ${lock ? "" : `<div class="card"><b style="font-weight:400">📎 Joindre votre liste</b><small style="display:block;color:var(--soft);margin:2px 0 8px">Excel, photo, PDF ou Word : je lis la liste pour vous, vous vérifiez avant de l'ajouter.</small>
          <label class="btn sm" style="cursor:pointer">📎 Choisir un fichier<input type="file" id="jifile" accept=".xlsx,.xls,.ods,.csv,.txt,.pdf,.docx,image/*" hidden></label><div id="jiprev"></div></div>`}
        ${lock ? "" : `<div class="card"><b style="font-weight:400">Ajouter des invités</b>
          ${need("lien") ? `<label class="f" for="jig">Groupe ou lien</label><input id="jig" list="jil" value="${E.esc(cur.g)}" placeholder="Ex. : Famille Martin, Amis du rugby, Collègues…"><datalist id="jil">${groupes.concat(LIENS).filter((x, i, a) => a.indexOf(x) === i).map(x => `<option value="${E.esc(x)}">`).join("")}</datalist>` : ""}
          ${need("age") ? `<label class="f">Âge</label><div class="chips" id="jia">${AGES.map(([k, l]) => `<label class="chip${cur.a === k ? " on" : ""}"><input type="radio" name="jia" value="${k}"${cur.a === k ? " checked" : ""}>${l}</label>`).join("")}</div>` : ""}
          <label class="f" for="jin">Prénoms (et noms si vous voulez)</label><textarea id="jin" style="min-height:70px" placeholder="Un invité par ligne, ou séparés par des virgules"></textarea>
          <div class="row" style="margin-top:8px"><button class="btn pri sm" id="jiadd">Ajouter</button><small style="color:var(--soft)">${need("lien") || need("age") ? "Le groupe et l'âge choisis s'appliquent à tous les noms ajoutés." : ""}</small></div></div>`}
        ${L.length && !lock ? classe() : ""}
        ${tablesC()}
        <div class="card">${L.length ? (need("lien") ? groupes.concat(L.some(x => !grp(x).length) ? [""] : []) : [null]).map(g => { const M = L.map((x, i) => [x, i]).filter(([x]) => g === null || (g === "" ? !grp(x).length : grp(x).includes(g)));
          return `${g !== null ? `<b style="font-weight:400;display:block;margin:10px 0 2px">${E.esc(g || "Sans groupe")} <small style="color:var(--soft)">(${M.length})</small></b>` : ""}${M.map(([x, i]) => `<div class="jx-perso"><span>${E.esc(x.n)}</span>${need("age") ? `<select data-ia="${i}" style="width:auto;min-height:32px;font-size:13px;padding:2px 6px"${dis}>${AGES.map(([k, l]) => `<option value="${k}"${(x.a || "A") === k ? " selected" : ""}>${l}</option>`).join("")}</select>` : ""}${lock ? "" : `<button data-idel="${i}" aria-label="Retirer">×</button>`}</div>`).join("")}`; }).join("")
          : '<p class="sub" style="margin:0">Aucun invité pour l\'instant.</p>'}</div>` : `<p class="sub">Rien n'est obligatoire : si vous ne cochez rien, le nombre d'invités du questionnaire me suffit.</p>`}`;
      document.getElementById("jxback").onclick = () => { sv.flush(); E.back(); };
      if(j.role === "admin") app.insertAdjacentHTML("beforeend", `<details class="card priv"><summary style="cursor:pointer">🔑 Clé IA (Gemini) <small id="gemst" style="color:var(--soft)"></small></summary>
        <small style="display:block;color:var(--soft);margin:6px 0">Sert à lire les photos, PDF et Word joints. Créez-la sur aistudio.google.com › Get API key, puis collez-la ici (elle reste sur le serveur).</small>
        <div class="row" style="flex-wrap:nowrap"><input id="gemk" placeholder="AIza…" autocomplete="off" style="flex:1"><button class="btn sm" id="gemok">Enregistrer</button></div></details>`);
      if(j.role === "admin") E.call({ action: "gemkey", album: E.G, pw: E.pw, get: true }).then(r => { const x = document.getElementById("gemst"); if(x && r.ok) x.textContent = r.has ? "· active ✓" : "· à ajouter"; }).catch(() => {});
      const gk = document.getElementById("gemok"); if(gk) gk.onclick = async () => { const inp = document.getElementById("gemk"), k = inp.value.trim(), st = document.getElementById("gemst"); if(!k) return E.toast("Collez d'abord la clé (AIza…)");
        gk.disabled = true; gk.textContent = "Enregistrement…";
        try{ const r = await E.call({ action: "gemkey", album: E.G, pw: E.pw, key: k }); if(!r.ok) throw new Error(r.error); inp.value = ""; st.textContent = "· active ✓"; E.toast("✓ Clé IA enregistrée"); }
        catch(err){ E.toast("Clé non enregistrée (" + err.message + ")"); st.textContent = "· " + err.message; }
        gk.disabled = false; gk.textContent = "Enregistrer"; };
      prevDraw();
    };
    /* ---------- 📎 fichier joint : Excel / CSV / texte lus ici ; photo, PDF, Word lus par l'IA (serveur) ---------- */
    let prev = null;   /* { liste, src } en attente de validation */
    const tok = app._jiTok = {};   /* les écouteurs des anciennes ouvertures se taisent */
    const AGE_COL = h => /b[ée]b[ée]|moins de 4|0.?-.?3/i.test(h) ? "B" : /ado|11|12|13|14|15|16|17/i.test(h) ? "T" : /enfant|kid|petit/i.test(h) ? "E" : "A";
    const lignes = rows => {   /* tableau → invités : en-têtes = âges, plusieurs adultes sur une ligne = couple */
      rows = rows.map(r => (r || []).map(c => String(c == null ? "" : c).trim()));
      const hi = rows.findIndex(r => r.some(c => /adulte|enfant|ado|b[ée]b[ée]|invit|nom|pr[ée]nom|famille|groupe/i.test(c)));
      const H = hi >= 0 ? rows[hi] : [], gi = H.findIndex(c => /famille|groupe|table|c[ôo]t[ée]/i.test(c)), out = [], t = Date.now().toString(36);
      rows.slice(hi + 1).forEach((r, ri) => { const ad = [];
        r.forEach((c, ci) => { if(!c || ci === gi || /^\d+([.,]\d+)?$/.test(c) || /^total/i.test(c)) return;
          const x = { n: c.slice(0, 80), a: AGE_COL(H[ci] || ""), g: gi >= 0 ? (r[gi] || "") : "" }; out.push(x); if(x.a === "A") ad.push(x); });
        if(ad.length === 2) ad.forEach(x => x.c = t + ri); });
      return out; };
    const lib = src => new Promise((ok, ko) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => ko(new Error("lecteur indisponible")); document.head.appendChild(s); });
    const b64 = buf => { let s = "", u = new Uint8Array(buf); for(let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
    const reduit = f => new Promise(ok => { const im = new Image(), u = URL.createObjectURL(f); im.onload = () => { const k = Math.min(1, 2200 / Math.max(im.width, im.height)), c = document.createElement("canvas");
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg", .85).split(",")[1]); };
      im.onerror = () => { URL.revokeObjectURL(u); ok(null); }; im.src = u; });
    const ia = body => E.call(Object.assign({ action: "invia", album: E.G, pw: E.pw }, body)).then(r => { if(!r.ok) throw new Error(r.error); return r.liste.map(x => Object.assign(x, x.c ? { c: Date.now().toString(36) + x.c } : {})); });
    const lire = async f => { const nm = f.name.toLowerCase(), buf = await f.arrayBuffer();
      if(/\.(xlsx|xls|ods)$/.test(nm)){ if(!window.XLSX) await lib("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js");
        const wb = XLSX.read(buf, { type: "array" }); return wb.SheetNames.flatMap(n => lignes(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, blankrows: false }))); }
      if(/\.(csv|txt)$/.test(nm)){ const t = new TextDecoder().decode(buf); const L = lignes(t.split(/\r?\n/).map(l => l.split(/[;\t,]/))); return L.length ? L : ia({ texte: t }); }
      if(/\.docx$/.test(nm)){ if(!window.JSZip) await lib("https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js");
        const x = await (await JSZip.loadAsync(buf)).file("word/document.xml").async("string");
        const t = x.replace(/<\/w:tc>/g, "\t").replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&apos;/g, "'").replace(/&quot;/g, '"');
        return ia({ texte: t }); }
      if(f.type === "application/pdf" || /\.pdf$/.test(nm)) return ia({ mime: "application/pdf", b64: b64(buf) });
      if(/^image\//.test(f.type)){ const r = await reduit(f); return r ? ia({ mime: "image/jpeg", b64: r }) : ia({ mime: f.type, b64: b64(buf) }); }
      throw new Error("format non pris en charge"); };
    const prevDraw = () => { const P = document.getElementById("jiprev"); if(!P) return; if(!prev){ P.innerHTML = ""; return; }
      if(prev.wait){ P.innerHTML = `<p class="sub" style="margin:10px 0 0">⏳ Lecture de « ${E.esc(prev.src)} »…</p>`; return; }
      const X = prev.liste, n = k => X.filter(x => x.a === k).length, nc = new Set(X.map(x => x.c).filter(Boolean)).size;
      P.innerHTML = `<div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--line)"><b style="font-weight:400">Trouvé dans « ${E.esc(prev.src)} » : ${X.length} invité${X.length > 1 ? "s" : ""}</b>
        <small style="display:block;color:var(--soft)">${AGES.filter(([k]) => n(k)).map(([k, l]) => l + " : " + n(k)).join(" · ")}${nc ? " · " + nc + " couple" + (nc > 1 ? "s" : "") : ""}</small>
        <div style="max-height:220px;overflow:auto;margin:8px 0;font-size:14px">${X.map(x => `<div>${E.esc(x.n)} <small style="color:var(--soft)">${(AGES.find(a => a[0] === x.a) || [, ""])[1]}${x.g ? " · " + E.esc(x.g) : ""}${x.c ? " · 💑" : ""}</small></div>`).join("")}</div>
        ${J.liste.length ? `<label class="jx-g" style="margin:0 0 8px"><input type="checkbox" id="jirep"><span class="t">Remplacer les ${J.liste.length} invités déjà saisis</span></label>` : ""}
        <div class="row"><button class="btn pri sm" id="jiok">✓ Ajouter ces ${X.length} invités</button><button class="btn sm" id="jino">Annuler</button></div></div>`; };
    app.addEventListener("change", async e => { if(app._jiTok !== tok) return; if(e.target.id !== "jifile" || !e.target.files[0]) return; const f = e.target.files[0]; e.target.value = "";
      prev = { wait: 1, src: f.name }; prevDraw();
      try{ const X = await lire(f); if(!X.length) throw new Error("aucun nom trouvé"); prev = { liste: X, src: f.name }; }
      catch(err){ prev = null; E.toast("Lecture impossible (" + err.message + "). Vous pouvez aussi coller les noms plus bas."); }
      prevDraw(); });
    app.onchange = e => { const t = e.target;
      if(t.id === "jifile") return;
      if(t.id === "jicache"){ cache = t.checked; const y = scrollY; draw(); scrollTo(0, y); return; }
      if(t.dataset.u){ J.usages = [...app.querySelectorAll("[data-u]:checked")].map(i => i.dataset.u); sv.later(); draw(); return; }
      if(t.name === "jia"){ cur.a = t.value; app.querySelectorAll("#jia .chip").forEach(c => c.classList.toggle("on", c.querySelector("input").checked)); return; }
      if(t.id === "jig"){ cur.g = t.value.trim(); return; }
      if(t.dataset.ia != null){ J.liste[+t.dataset.ia].a = t.value; sv.later(); draw(); } };
    app.addEventListener("click", e => { if(app._jiTok !== tok) return; if(e.target.closest("#jino")){ prev = null; prevDraw(); }
      if(e.target.closest("#jiok") && prev && prev.liste){ const rp = document.getElementById("jirep");
        if(rp && rp.checked) J.liste = []; prev.liste.forEach(x => J.liste.push(Object.assign({ n: x.n, g: x.g || "", a: x.a || "A" }, x.c ? { c: x.c } : {})));
        const k = prev.liste.length; prev = null; sv.later(); draw(); E.toast("✓ " + k + " invités ajoutés"); } });
    app.addEventListener("click", e => { if(app._jiTok !== tok) return; const b = e.target.closest("[data-tbs],[data-tbnew],[data-tbn],[data-tbren],[data-tbdel],[data-tbi]"); if(!b) return; const y = scrollY, d = b.dataset;
      if(d.tbs != null) actT = actT === d.tbs ? "" : d.tbs;
      else if(d.tbnew){ const t = (prompt("Nom ou numéro de la table (ex. : 3, Rose, Table des mariés…)") || "").trim().slice(0, 40); if(!t || J.tables.includes(t)) return; J.tables.push(t); actT = t; sv.later(); }
      else if(d.tbn){ J.tables = Array.from({ length: Math.min(60, +d.tbn) }, (_, i) => String(i + 1)); sv.later(); }
      else if(d.tbren){ const t = (prompt("Nouveau nom de la table", actT) || "").trim().slice(0, 40); if(!t || t === actT || J.tables.includes(t)) return; J.tables = J.tables.map(x => x === actT ? t : x); J.liste.forEach(x => { if(x.tb === actT) x.tb = t; }); actT = t; sv.later(); }
      else if(d.tbdel){ if(!confirm("Supprimer la table « " + actT + " » ? (ses invités redeviennent sans table)")) return; J.tables = J.tables.filter(x => x !== actT); J.liste.forEach(x => { if(x.tb === actT) delete x.tb; }); actT = ""; sv.later(); }
      else { const x = J.liste[+d.tbi], on = x.tb === actT; J.liste.filter(z => z === x || (x.c && z.c === x.c)).forEach(z => { if(on) delete z.tb; else z.tb = actT; }); sv.later(); }
      draw(); scrollTo(0, y); });
    app.addEventListener("click", e => { if(app._jiTok !== tok) return; const b = e.target.closest("[data-cg],[data-cgnew],[data-ci]"); if(!b) return; const y = scrollY;
      if(b.dataset.cgnew != null){ const g = (prompt("Nom du groupe (ex. : Rugby, Voisins, Collègues de Marie…)") || "").trim().slice(0, 60); if(!g) return; act = g; }
      else if(b.dataset.cg != null) act = act === b.dataset.cg ? "" : b.dataset.cg;
      else { const x = J.liste[+b.dataset.ci], on = grp(x).includes(act);
        J.liste.filter(z => z === x || (x.c && z.c === x.c)).forEach(z => { let G = grp(z); G = on ? G.filter(g => g !== act) : G.concat(act); z.g = G[0] || ""; if(G.length > 1) z.gx = G.slice(1); else delete z.gx; });
        sv.later(); }
      draw(); scrollTo(0, y); });
    app.onclick = e => { const a = e.target.closest("#jiadd"), d = e.target.closest("[data-idel]"), id = e.target.closest("[data-idee]");
      if(a){ const g = document.getElementById("jig"); if(g) cur.g = g.value.trim(); const noms = document.getElementById("jin").value.split(/[\n,;]+/).map(x => x.trim()).filter(Boolean).slice(0, 300);
        if(!noms.length) return; noms.forEach(n => J.liste.push({ n: n.slice(0, 80), g: need("lien") ? cur.g : "", a: need("age") ? cur.a : "" })); sv.later(); draw(); const k = document.getElementById("jin"); k && k.focus(); }
      if(d){ J.liste.splice(+d.dataset.idel, 1); sv.later(); draw(); }
      if(id){ const [k, v] = id.dataset.idee.split("|"); (j.rep = j.rep || {})[k] = v; id.disabled = true; id.textContent = "✓ Noté";
        E.call({ action: "esprep", album: E.G, pw: E.pw, rep: { [k]: v }, who: (j.fiche || {}).prenoms || "" }).catch(() => E.toast("Non enregistré, réessayez")); } };
    draw(); scrollTo(0, 0); if(focus === "tables"){ const el = document.getElementById("jitb"); el && setTimeout(() => el.scrollIntoView({ block: "start" }), 50); }
  }
  /* nombres utiles aux jeux, tirés de la liste quand elle donne les âges */
  const compteInv = j => { const L = ((j.jeux || {}).inv || {}).liste || []; if(!L.some(x => x.a)) return null; const n = k => L.filter(x => x.a === k).length; return { adultes: n("A") + n("T"), enfants: n("E"), petits: n("B") }; };
  return { view, invites, compteInv, css };
})();
