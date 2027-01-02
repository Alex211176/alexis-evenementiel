/* ✨ Photobooth IA (Alexis seul) : réglages d'un événement et essai sur une photo. PBIAREG.ouvrir(E, j, fin).
   PBIAREG.carte(E, j, el) : les deux interrupteurs de l'événement, photobooth et cube (désactivés par défaut) et le bouton des réglages, dans la page Photobooth. */
window.PBIAREG = (() => {
  const VIG = window.PBIAVIG || {};
  const CLES = ["FOND", "EXPRESSIONS", "AGE", "RENDU", "CADRAGE"], RATIOS = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"], PRIX = .034;
  const euro = n => (n * PRIX).toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " $";
  async function reduit(f){ const u = URL.createObjectURL(f), im = new Image(); im.src = u; await im.decode();
    const k = Math.min(1, 1536 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas"); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); const r = c.width / c.height, v = x => { const [a, b] = x.split(":"); return a / b; };
    return { url: c.toDataURL("image/jpeg", .9), ratio: RATIOS.reduce((a, b) => Math.abs(Math.log(v(b) / r)) < Math.abs(Math.log(v(a) / r)) ? b : a) }; }

  /* deux interrupteurs séparés (demande d'Alexis, 02/01/2027) : le photobooth, une image payée par photo ; le cube, une par photo du montage. Éteints d'office tous les deux */
  function carte(E, j, el){
    const A = b => E.call(Object.assign({ album: E.G, pw: E.pw }, b)).then(r => { if(!r.ok) throw new Error(r.error); return r; }); let e = null, err = "", occ = false, impose = ""; const SW = [["iaOn", "on", "📸 IA photobooth"], ["iaCu", "cube", "📦 IA cube"]];
    el.innerHTML = `<style>.iaSw{display:flex;align-items:center;gap:14px;width:100%;min-height:56px;padding:8px 0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}.iaSw+.iaSw{border-top:1px solid var(--line)}.iaSw:disabled{cursor:default;opacity:.6}.iaSw i{flex:none;width:58px;height:34px;border-radius:99px;background:var(--line);position:relative;transition:background .2s}.iaSw i::after{content:"";position:absolute;left:4px;top:4px;width:26px;height:26px;border-radius:50%;background:#fff;transition:transform .2s}.iaSw[aria-checked=true] i{background:#2f9e5b}.iaSw[aria-checked=true] i::after{transform:translateX(24px)}.iaSw b{font-weight:500;display:block}.iaSw small{color:var(--soft);display:block}</style>
      ${SW.map(x => `<button type="button" class="iaSw" id="${x[0]}" role="switch" aria-checked="false" disabled><i aria-hidden="true"></i><span><b></b><small></small></span></button>`).join("")}<p id="iaTh" style="margin:10px 0 0"></p><p id="iaNb" style="margin:6px 0 10px;color:var(--soft);font-size:14px"></p><p id="iaEr" role="alert" style="margin:0 0 10px;color:var(--warn);font-size:14px" hidden></p><button class="btn" id="opia">Régler et essayer</button>`;
    const q = s => el.querySelector(s), draw = () => { const manque = !e ? "" : !e.cle ? "La clé IA manque (Jeux › Invités › 🔑 Clé IA)." : !e.themes ? "Coche d'abord au moins un thème dans les réglages." : !e.pb ? "Le photobooth n'est pas prévu sur cet événement." : "";
      SW.forEach(([id, k, nom]) => { const b = q("#" + id), on = !!(e && e[k]), vieux = k === "cube" && e && !("cube" in e); b.setAttribute("aria-checked", on); b.disabled = occ || !e || vieux || (!on && !!manque);
        b.querySelector("b").textContent = nom + " : " + (!e ? (err ? "état indisponible" : "chargement…") : on ? "activée" : "désactivée");
        b.querySelector("small").textContent = !e ? "" : manque || (vieux ? "Pas encore disponible." : k === "cube" ? `Une image payée par photo transformée : environ ${euro(1)} pour 1 photo, ${euro(4)} pour un montage de 4, ${euro(9)} pour 9.${on ? " Les invités choisissent les photos une par une et confirment qu'il n'y a que des adultes dessus." : ""}` : `Environ ${euro(1)} par photo.${on ? " Les invités voient « ✨ Avec l'IA » après chaque photo." : ""}`); });
      q("#iaNb").textContent = !e ? "" : (e.n >= e.max ? `Maximum atteint (${e.max} images) : les invités ne voient plus l'IA. Augmente-le dans les réglages.` : `${e.n} image${e.n > 1 ? "s" : ""} sur ${e.max}, photobooth et cube ensemble (${euro(e.max)} au plus). Règle de Google : 18 ans et plus.`);
      q("#iaTh").textContent = !e || !e.themes ? "" : e.themes === 1 ? "🔒 Thème imposé" + (impose ? " : " + impose : "") : `🎨 ${e.themes} thèmes au choix des invités`; q("#iaTh").hidden = !q("#iaTh").textContent;
      q("#iaEr").hidden = !err; q("#iaEr").textContent = err; };
    const lire = () => A({ action: "iaetat" }).then(r => { e = r; err = ""; }, x => { err = "L'état de l'IA n'a pas pu être lu (" + x.message + ")."; }).then(() => { impose = ""; draw();
      if(e && e.themes === 1) A({ action: "iaget" }).then(r => { const t = PBIA.themes(r.bib).find(x => r.conf.themes.includes(x.id)); impose = t ? t.name : ""; draw(); }, () => {}); });
    SW.forEach(([id, k, nom]) => { q("#" + id).onclick = async () => { const on = !e[k]; occ = true; err = ""; e = Object.assign({}, e, { [k]: on }); draw();
      try{ e = await A({ action: "iaon", on, ...(k === "cube" ? { cube: true } : {}) }); E.toast(nom + (e[k] ? " activée" : " désactivée")); }catch(x){ e[k] = !on; err = (on ? "Pas activée (" : "Pas désactivée (") + x.message + ")."; } occ = false; draw(); }; });
    q("#opia").onclick = () => ouvrir(E, j, lire); draw(); lire();
  }

  async function ouvrir(E, j, fin){
    const d = document.createElement("dialog"), esc = E.esc, q = s => d.querySelector(s), A = b => E.call(Object.assign({ album: E.G, pw: E.pw }, b)).then(r => { if(!r.ok) throw new Error(r.error); return r; });
    d.setAttribute("aria-labelledby", "iaT"); d.style.cssText = "border:0;padding:0;background:none;color:var(--ink);width:min(680px,calc(100vw - 16px));max-height:calc(100dvh - 16px);overflow:auto";
    d.innerHTML = `<style>.iaG{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px}.iaG label{display:block;border:2px solid var(--line);border-radius:12px;overflow:hidden;cursor:pointer;background:var(--card);position:relative}
      .iaG label.on{border-color:var(--acc)}.iaG input{position:absolute;top:8px;left:8px;width:22px;height:22px;accent-color:var(--acc)}.iaG img,.iaG i{display:block;width:100%;aspect-ratio:8/5;object-fit:cover;background:var(--line)}.iaG span{display:block;padding:7px 9px;font-size:14px}
      .iaS{border-top:1px solid var(--line);padding:6px 0 14px}.iaS.tir-f{padding-bottom:6px}#iaB>.tir-b{margin-top:10px}.iaM{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 10px}.iaM button{min-height:56px;padding:8px 10px;border:2px solid var(--line);border-radius:12px;background:var(--card);color:inherit;font:inherit;font-size:16px;line-height:1.25;cursor:pointer}.iaM [aria-checked=true]{border-color:var(--acc);font-weight:500}.iaG.imp input{border-radius:50%}
      .iaH{font-size:18px;margin:6px 0 4px}.iaP{margin:0 0 10px;font-size:14px;color:var(--soft)}.iaR{display:grid;grid-template-columns:1fr 1fr;gap:8px}.iaR figure{margin:0}.iaR img{width:100%;border-radius:10px;display:block}.iaR figcaption{font-size:13px;color:var(--soft);margin-top:4px}</style>
      <div class="card priv" style="margin:0"><h2 id="iaT" style="margin-bottom:2px">✨ Photobooth IA</h2><small style="display:block;color:var(--soft)">${esc((j.fiche || {}).titre || "")} · <span class="saved" id="iaSv" role="status"></span></small>
      <div id="iaB"><p class="iaP" style="margin-top:14px">Chargement…</p></div><button class="btn" id="iaX" style="width:100%;margin-top:18px">Fermer</button></div>`;
    document.body.appendChild(d); let tm = 0, C, B, cle, envoi = Promise.resolve();
    const part = () => { clearTimeout(tm); tm = 0; const c = JSON.parse(JSON.stringify(C)); envoi = envoi.then(() => A({ action: "iaset", conf: c })).then(() => { if(q("#iaSv")) q("#iaSv").textContent = "✓ enregistré"; }, e => { if(q("#iaSv")) q("#iaSv").textContent = ""; E.toast("Réglage non enregistré (" + e.message + ")"); }); };
    const garde = () => { q("#iaSv").textContent = "…"; clearTimeout(tm); tm = setTimeout(part, 700); };
    d.addEventListener("close", () => { if(tm) part(); d.remove(); if(fin) envoi.then(fin); }); q("#iaX").onclick = () => d.close(); d.showModal();
    try{ const r = await A({ action: "iaget" }); C = r.conf; B = r.bib; cle = r.cle; }catch(e){ if(q("#iaB")) q("#iaB").innerHTML = `<p style="color:var(--warn);margin:14px 0 0">Réglages indisponibles (${esc(e.message)}).</p>`; return; }
    if(!q("#iaB")) return;
    const S = { theme: "", picks: {}, photo: null };   // essai en cours
    /* 🔒 thème imposé (demande d'Alexis, 02/01/2027) : un seul thème coché, les invités n'ont plus à choisir. La liste d'avant est gardée sur l'appareil, pour la retrouver en revenant à « Au choix » */
    const KL = "ia_liste_" + E.G, avant = () => { try{ return JSON.parse(localStorage.getItem(KL)) || []; }catch(e){ return []; } }; let imp = C.themes.length === 1;
    /* 🗂 chaque partie est un tiroir ; fermé, il dit son état */
    const resume = b => { const n = C.themes.length, T = PBIA.themes(B), t = T.find(x => x.id === C.themes[0]); return ({ th: () => !n ? "aucun" : n === 1 ? "🔒 " + (t ? t.name : "imposé") : n + " au choix", ou: () => C.ouv.length ? C.ouv.map(k => PBIA.CLES[k]).join(", ") : "aucune", tx: () => { const k = [...b.querySelectorAll("[data-champ]")].filter(x => C.champs[x.dataset.champ]).length; return k ? k + " rempli" + (k > 1 ? "s" : "") : "exemples gardés"; }, mx: () => C.n + " sur " + C.max, es: () => "", bi: () => T.length + " thèmes" })[b.dataset.s](); };
    if(window.TIROIRS) TIROIRS.suit(q("#iaB"), { cle: "ia", bloc: ".iaS", titre: ".iaH", tout: 1, resume: b => B ? resume(b) : "" });

    const importe = async f => { try{ const o = JSON.parse(await f.text()), r = await A({ action: "iabib", prompts: o.prompts || o }); B = r.bib; page(); E.toast("✓ " + PBIA.themes(B).length + " thèmes importés"); }catch(e){ E.toast("Import impossible (" + (e instanceof SyntaxError ? "ce n'est pas un fichier de thèmes" : e.message) + ")"); } };
    const bouton = t => `<label class="btn sm" style="display:inline-block;cursor:pointer">${t}<input type="file" id="iaF" accept=".json,application/json" hidden></label>`;
    /* un champ à remplir : liste, liste avec « Autre… », ou texte */
    const champ = (c, v) => { const id = "c" + Math.random().toString(36).slice(2, 8), hors = v && c.choix.length && !c.choix.includes(v), saisie = `<input id="${id}" data-champ="${esc(c.nom)}" value="${esc(v || "")}" placeholder="${esc(c.defaut)}" maxlength="200">`;
      return `<label class="f" for="${id}">${esc(c.nom)}</label>${!c.choix.length || hors ? saisie : `<select id="${id}" data-champ="${esc(c.nom)}">${c.choix.map(x => `<option${x === (v || c.defaut) ? " selected" : ""}>${esc(x)}</option>`).join("")}${c.libre ? '<option value="+libre">✏️ Autre…</option>' : ""}</select>`}`; };

    function page(){
      const T = PBIA.themes(B).sort((a, b) => a.name.localeCompare(b.name, "fr")), O = PBIA.options(B);
      if(!T.length){ q("#iaB").innerHTML = `<h3 class="iaH">Tes thèmes</h3><p class="iaP">Aucun thème pour l'instant. Importe le fichier <b style="font-weight:500">prompts.json</b> de ta borne.</p>${bouton("＋ Importer les thèmes")}`; q("#iaF").onchange = e => e.target.files[0] && importe(e.target.files[0]); return; }
      C.themes = C.themes.filter(id => T.some(t => t.id === id));
      if(!T.some(t => t.id === S.theme)) S.theme = C.themes[0] || T[0].id;
      q("#iaB").innerHTML = `${cle ? "" : `<p class="lock" style="margin-top:14px">La clé IA n'est pas encore enregistrée (Jeux › Invités › 🔑 Clé IA) : l'essai ne marchera pas.</p>`}
        <section class="iaS" data-s="th"><h3 class="iaH" data-tir="themes">Thèmes</h3><div class="iaM" role="radiogroup" aria-label="Qui choisit le thème"><button type="button" role="radio" data-imp="0">🎨 Au choix des invités</button><button type="button" role="radio" data-imp="1">🔒 J'impose un thème</button></div><p class="iaP" id="iaN" role="status"></p>
        <div class="iaG">${T.map(t => `<label class="${C.themes.includes(t.id) ? "on" : ""}">${VIG[t.id] ? `<img src="/ia/vignettes/${VIG[t.id]}.jpg" alt="" loading="lazy">` : "<i></i>"}<input type="checkbox" data-th="${esc(t.id)}"${C.themes.includes(t.id) ? " checked" : ""}><span>${esc(t.name)}</span></label>`).join("")}</div>
        </section><section class="iaS" data-s="ou"><h3 class="iaH">Options ouvertes aux invités</h3><p class="iaP">Rien de coché : le thème décide de tout.</p>
        <div class="chips" style="display:flex;flex-wrap:wrap;gap:8px">${CLES.map(k => `<label class="chip${C.ouv.includes(k) ? " on" : ""}"${O[k] ? "" : ' style="opacity:.5"'}><input type="checkbox" data-ouv="${k}"${C.ouv.includes(k) ? " checked" : ""}${O[k] ? "" : " disabled"}>${PBIA.CLES[k]} <small>${O[k] ? O[k].length : "aucune"}</small></label>`).join("")}</div>
        </section><section class="iaS" data-s="tx" id="iaC" hidden></section>
        <section class="iaS" data-s="mx"><h3 class="iaH">Nombre maximum d'images</h3><div class="row" style="flex-wrap:nowrap;align-items:center"><input id="iaM" aria-label="Nombre maximum d'images" type="number" inputmode="numeric" min="0" max="2000" value="${C.max}" style="width:110px"><small id="iaMx" style="color:var(--soft)"></small></div>
        </section><section class="iaS" data-s="es"><h3 class="iaH">Essayer sur une photo</h3><p class="iaP">L'image s'affiche ici, elle n'est pas ajoutée à l'album. La photo est envoyée à Google pour être transformée.</p>
        <label class="f" for="iaE">Thème</label><select id="iaE">${T.map(t => `<option value="${esc(t.id)}"${t.id === S.theme ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</select>
        <div id="iaO"></div><details style="margin:12px 0"><summary style="cursor:pointer;font-size:14px;color:var(--soft)">Voir le texte envoyé à l'IA</summary><p id="iaTx" style="font-size:13px;white-space:pre-wrap;margin:8px 0 0"></p></details>
        <div class="row"><label class="btn" style="cursor:pointer">📷 Choisir une photo<input type="file" id="iaPh" accept="image/*" hidden></label><button class="btn pri" id="iaGo" disabled>✨ Transformer</button></div><p id="iaSt" role="status" class="iaP" style="margin-top:10px"></p><div id="iaRs"></div>
        </section><section class="iaS" data-s="bi"><h3 class="iaH">Mettre à jour les thèmes</h3><p class="iaP">Remplace la bibliothèque par le fichier prompts.json de la borne. L'ancienne est gardée dans ton Drive.</p>${bouton("Choisir le fichier")}</section>`;
      const nb = () => { const n = C.themes.length, t = T.find(x => x.id === C.themes[0]);
        q("#iaN").textContent = imp ? (n === 1 ? `« ${t.name} » est imposé au photobooth et au cube : les invités n'ont pas à choisir.` : "Touche le thème à imposer. Tant que rien n'est touché, rien ne change pour les invités.") : n === 1 ? "Un seul thème coché : il est imposé. Coches-en d'autres pour laisser le choix." : n ? `${n} thèmes cochés sur ${T.length} : les invités n'ont que ceux-là.` : "Coche ceux que les invités pourront choisir.";
        q(".iaG").classList.toggle("imp", imp); d.querySelectorAll("[data-imp]").forEach(b => b.setAttribute("aria-checked", (b.dataset.imp === "1") === imp));
        d.querySelectorAll("[data-th]").forEach(x => { x.type = imp ? "radio" : "checkbox"; if(imp) x.name = "iaTh"; else x.removeAttribute("name"); x.checked = C.themes.includes(x.dataset.th) && (!imp || n === 1); x.closest("label").classList.toggle("on", x.checked); }); }, cout = () => { q("#iaMx").textContent = `soit environ ${euro(C.max)} · ${C.n} déjà faite${C.n > 1 ? "s" : ""}`; };
      const texteOpts = () => { const t = T.find(x => x.id === S.theme), s = PBIA.cles(t.text);
        q("#iaO").innerHTML = CLES.filter(k => O[k]).map(k => `<label class="f" for="iaK${k}">${PBIA.CLES[k]}</label><select id="iaK${k}" data-pick="${k}"><option value="">Celui du thème</option>${O[k].map(o => `<option value="${esc(o.id)}"${S.picks[k] === o.id ? " selected" : ""}>${esc((o.emoji ? o.emoji + " " : "") + o.name)}</option>`).join("")}</select>${s[k] ? `<small style="display:block;color:var(--soft);margin-top:4px">Le thème dit : ${esc(s[k].length > 90 ? s[k].slice(0, 90) + "…" : s[k])}</small>` : ""}`).join(""); };
      const texte = () => { q("#iaTx").textContent = PBIA.composer(T.find(x => x.id === S.theme).text, PBIA.surcharges(B, S.picks, null), C.champs, false); };
      /* champs des thèmes cochés, du thème essayé et des options (ouvertes ou essayées), chacun une seule fois */
      const champs = () => { const L = []; T.filter(t => C.themes.includes(t.id) || t.id === S.theme).map(t => t.text).concat(...CLES.map(k => (O[k] || []).filter(o => C.ouv.includes(k) || S.picks[k] === o.id).map(o => PBIA.cles(o.text)[k])))
          .forEach(x => PBIA.champs(x).forEach(c => { if(!L.some(y => y.nom === c.nom)) L.push(c); }));
        q("#iaC").hidden = !L.length; q("#iaC").innerHTML = L.length ? `<h3 class="iaH">Textes à personnaliser</h3><p class="iaP">Laisse vide pour garder l'exemple.</p>${L.map(c => champ(c, C.champs[c.nom])).join("")}` : ""; };
      nb(); cout(); texteOpts(); champs(); texte();
      d.querySelectorAll("[data-imp]").forEach(b => b.onclick = () => { const v = b.dataset.imp === "1"; if(v === imp) return; imp = v;
        if(!v && C.themes.length === 1){ const l = avant().filter(id => T.some(t => t.id === id)); if(l.length > 1){ C.themes = l; champs(); garde(); } } nb(); });
      q("#iaB").onchange = async e => { const x = e.target, D = x.dataset;
        if(D.th && imp){ if(C.themes.length > 1) try{ localStorage.setItem(KL, JSON.stringify(C.themes)); }catch(err){} C.themes = [D.th]; nb(); champs(); garde(); }
        else if(D.th || D.ouv){ const L = D.th ? C.themes : C.ouv, v = D.th || D.ouv; x.checked ? L.includes(v) || L.push(v) : L.splice(L.indexOf(v), 1); x.closest("label").classList.toggle("on", x.checked); nb(); champs(); garde(); }
        else if(D.pick){ S.picks[D.pick] = x.value; champs(); texte(); }
        else if(x.id === "iaE"){ S.theme = x.value; S.picks = {}; texteOpts(); champs(); texte(); }
        else if(D.champ && x.tagName === "SELECT"){ if(x.value === "+libre"){ const i = document.createElement("input"); i.id = x.id; i.dataset.champ = D.champ; i.maxLength = 200; i.placeholder = "Écris ton choix"; x.replaceWith(i); i.focus(); return; } C.champs[D.champ] = x.value; texte(); garde(); }
        else if(x.id === "iaF" && x.files[0]) importe(x.files[0]);
        else if(x.id === "iaPh" && x.files[0]){ const f = x.files[0]; x.value = ""; try{ S.photo = await reduit(f); q("#iaRs").innerHTML = `<div class="iaR"><figure><img src="${S.photo.url}" alt="Photo choisie"><figcaption>Avant</figcaption></figure></div>`; q("#iaGo").disabled = !cle; q("#iaSt").textContent = ""; }catch(err){ q("#iaSt").textContent = "Cette photo ne s'ouvre pas ici. Essaie un JPEG."; } } };
      q("#iaB").oninput = e => { const x = e.target; if(x.id === "iaM"){ C.max = Math.max(0, Math.min(2000, Math.round(+x.value || 0))); cout(); garde(); } else if(x.dataset.champ && x.tagName === "INPUT"){ const v = x.value.trim(); if(v) C.champs[x.dataset.champ] = v; else delete C.champs[x.dataset.champ]; texte(); garde(); } };
      q("#iaGo").onclick = async () => { const go = q("#iaGo"), st = q("#iaSt"), ph = S.photo, nom = T.find(x => x.id === S.theme).name, t0 = Date.now(); go.disabled = true; if(tm) part(); await envoi;
        const iv = setInterval(() => { if(st.isConnected) st.textContent = "⏳ Transformation en cours… " + Math.round((Date.now() - t0) / 1000) + " s"; else clearInterval(iv); }, 500);
        try{ const r = await A({ action: "iaessai", theme: S.theme, picks: S.picks, champs: C.champs, data: ph.url.split(",")[1], mime: "image/jpeg", ratio: ph.ratio }); clearInterval(iv); if(!st.isConnected) return; C.n = r.n; cout();
          st.textContent = "✓ Faite en " + Math.round((Date.now() - t0) / 1000) + " s" + (r.repli ? " · l'IA avait refusé le premier texte, le texte de secours a servi" : "");
          const u = "data:" + r.mime + ";base64," + r.data; q("#iaRs").innerHTML = `<div class="iaR"><figure><img src="${ph.url}" alt="Photo d'origine"><figcaption>Avant</figcaption></figure><figure><img src="${u}" alt="Photo transformée"><figcaption>${esc(nom)}</figcaption></figure></div><a class="btn sm" style="margin-top:10px;display:inline-block" download="photobooth-ia.jpg" href="${u}">📥 Enregistrer l'image</a>`;
        }catch(e){ clearInterval(iv); if(st.isConnected) st.textContent = "Pas d'image cette fois : " + e.message; }
        go.disabled = false; };
    }
    page();
  }
  return { ouvrir, carte };
})();
