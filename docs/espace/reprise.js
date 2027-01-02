/* 📑 Réutiliser ce qui a été préparé pour un autre événement (Alexis seulement).
     REPRISE.fonds(E, j, fini, source) : page Photobooth, reprendre des fonds d'un autre événement, tels quels ou régénérés avec un nouveau texte
     REPRISE.dupliquer(E, j)           : nouvel événement avec les réglages et les fonds de celui-ci
   Chaque fond repris est une copie : en retirer un ici ne touche pas à l'événement d'origine (tpldel met le fichier à la corbeille). */
window.REPRISE = (() => {
  const img = id => "https://lh3.googleusercontent.com/d/" + encodeURIComponent(id) + "=w500";
  const ok = r => { if(!r || !r.ok) throw new Error((r && r.error) || "réponse vide"); return r; };
  const sansAccent = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const s = n => n > 1 ? "s" : "";

  /* écran plein, même présentation que « ✨ Générer » */
  function ecran(E, titre){
    const ov = document.createElement("div"); ov.style.cssText = "position:fixed;inset:0;z-index:70;background:var(--bg);overflow:auto"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", titre);
    ov.innerHTML = `<div class="row" style="position:sticky;top:0;z-index:2;justify-content:space-between;flex-wrap:nowrap;padding:8px 14px;border-bottom:1px solid var(--line);background:var(--card)"><small>${E.esc(titre)}</small><button class="btn sm" data-x="1">Fermer</button></div>
      <div style="max-width:620px;margin:0 auto;padding:14px"><div class="card priv"><div data-c="1"></div></div></div>`;
    document.body.appendChild(ov); document.body.style.overflow = "hidden";
    const fermer = () => { ov.remove(); document.body.style.overflow = ""; }; ov.querySelector("[data-x]").onclick = fermer;
    return { ov, c: ov.querySelector("[data-c]"), fermer }; }

  /* ---- modèle d'un fond : noté avec lui (gen) ; pour les plus anciens, retrouvé d'après son nom (« modèle - format »), dans les choix du client puis dans le catalogue ---- */
  let CATA = null;
  const catalogue = () => CATA || (CATA = fetch("/templates-photobooth.html").then(r => r.text()).then(h => [...h.matchAll(/\{"name": ("(?:[^"\\]|\\.)*"), "slug": "([^"]+)"/g)].map(m => ({ name: JSON.parse(m[1]), slug: m[2] }))).catch(() => { CATA = null; return []; }));
  function chercher(nom, L){ for(const t of L) for(const [f, F] of Object.entries(GENTPL.FORMATS)) if((t.name + " - " + F.l).slice(0, 60) === nom) return { slug: t.slug, name: t.name, f }; return null; }
  /* cadre fait avec « 🎨 Créer un cadre à thème » (themes.js) ? Sans gen (script Google qui ne le garde pas), reconnu à son nom et à pp ; ses réglages sont dans le fichier, themes.js vérifie */
  const theme = t => { if(t.gen) return t.gen.slug === "ae-theme" ? { slug: "ae-theme", name: t.gen.name, f: t.gen.f } : null; const f = t.pp && Object.keys(GENTPL.FORMATS).find(k => String(t.nom || "").endsWith(" - " + GENTPL.FORMATS[k].l)); return f ? { slug: "ae-theme", name: t.nom.split(" - ")[0], f } : null; };
  async function modeles(T, rep){
    const choix = (Array.isArray(rep.pb_tpls) ? rep.pb_tpls : []).map(x => { const [slug, name] = String(x).split("|"); return { slug, name: name || "" }; });
    for(const t of T){ const g = t.gen; t.mod = g && g.slug && GENTPL.FORMATS[g.f] ? { slug: g.slug, name: g.name || t.nom.split(" - ")[0], f: g.f } : chercher(t.nom, choix) || chercher(t.nom, await catalogue()) || theme(t); }
    return T; }

  /* copie d'un fond à l'identique (mêmes octets, mêmes cases photo) */
  async function copier(E, src, k, t, vers){
    const i = ok(await E.call({ action: "tplget", album: src, k, id: t.id }));
    return ok(await E.call(Object.assign({ action: "tplput", album: vers, pw: E.pw, nom: t.nom, mime: i.mime, w: t.w, h: t.h, slots: t.slots, data: i.data }, t.pp ? { pp: 1 } : {}, t.gen ? { gen: t.gen } : {}))).tpl || []; }
  const cle = async (E, src) => ok(await E.call({ action: "guestlink", album: src, pw: E.pw })).k;

  /* ================= Reprendre des fonds ================= */
  function fonds(E, j, fini, source){
    const { ov, c, fermer } = ecran(E, "📑 Reprendre d'un autre événement");
    const jour = d => d ? E.fdate(d, { day: "numeric", month: "long", year: "numeric" }) : "sans date";
    /* 1. l'événement : les dates les plus proches d'aujourd'hui en premier */
    const choisir = async () => { c.innerHTML = "<p class='sub'>⏳ Chargement de tes événements…</p>";
      try{ const auj = Date.now(), ec = e => e.d ? Math.abs(new Date(e.d + "T12:00") - auj) : 9e15, L = ok(await E.call({ action: "evlist", pw: E.pw })).events.filter(e => e.id !== E.G).sort((a, b) => ec(a) - ec(b));
        c.innerHTML = `<label class="f" for="rpq" style="margin-top:0">De quel événement ?</label><input id="rpq" type="search" placeholder="Nom ou date" autocomplete="off"><div class="list" data-l="1" style="margin-top:10px"></div>`;
        const dess = () => { const q = sansAccent(c.querySelector("#rpq").value.trim()), V = L.filter(e => !q || sansAccent(e.t + " " + jour(e.d) + " " + e.d).includes(q));
          c.querySelector("[data-l]").innerHTML = V.slice(0, 30).map(e => `<button type="button" class="ev" data-ev="${E.esc(e.id)}" style="width:100%;background:none;border:0;border-bottom:1px solid var(--line);font:inherit;color:inherit;text-align:left;cursor:pointer"><div class="t"><b>${E.esc(e.t)}</b><small>${E.esc(jour(e.d))}</small></div><span style="color:var(--soft);font-size:20px">›</span></button>`).join("") || "<p class='sub' style='padding:12px;margin:0'>Aucun événement trouvé.</p>"; };
        dess(); c.querySelector("#rpq").oninput = dess;
        c.onclick = e => { const b = e.target.closest("[data-ev]"); if(b) prendre(L.find(x => x.id === b.dataset.ev)); };
      }catch(err){ c.innerHTML = `<p class="sub">Liste indisponible (${E.esc(err.message)}).</p>`; } };

    /* 2. ses fonds : cochés d'office, tels quels ou avec un nouveau texte */
    const prendre = async ev => { c.onclick = null; c.innerHTML = "<p class='sub'>⏳ Chargement des templates…</p>"; let T, k;
      try{ const [l, d, g] = await Promise.all([E.call({ action: "tpllist", album: ev.id, pw: E.pw }), E.call({ action: "espget", album: ev.id, pw: E.pw }), cle(E, ev.id)]); ok(l); k = g; if(d.ok && d.fiche && d.fiche.titre) ev.t = d.fiche.titre; T = await modeles(l.tpl || [], (d && d.rep) || {}); }
      catch(err){ c.innerHTML = `<p class="sub">Templates indisponibles (${E.esc(err.message)}).</p><button class="btn sm" data-ret="1">← Autre événement</button>`; c.onclick = e => { if(e.target.closest("[data-ret]")) choisir(); }; return; }
      if(!T.length){ c.innerHTML = `<p class="sub">« ${E.esc(ev.t)} » n'a aucun template enregistré.</p><button class="btn sm" data-ret="1">← Autre événement</button>`; c.onclick = e => { if(e.target.closest("[data-ret]")) choisir(); }; return; }
      const pris = new Set(T.map(t => t.id)); let mode = "tel", occupe = false;
      const actifs = () => T.filter(t => pris.has(t.id) && (mode === "tel" || t.mod));
      const dess = () => { const n = actifs().length;
        c.innerHTML = `<button class="btn sm" data-ret="1">← Autre événement</button><h2 style="margin-top:12px">${E.esc(ev.t)}</h2>
          <div class="chips"><label class="chip${mode === "tel" ? " on" : ""}"><input type="radio" name="rpm" value="tel"${mode === "tel" ? " checked" : ""}> Tels quels</label><label class="chip${mode === "neuf" ? " on" : ""}"><input type="radio" name="rpm" value="neuf"${mode === "neuf" ? " checked" : ""}> Avec un nouveau texte</label></div>
          <small style="display:block;color:var(--soft);margin:6px 0 12px">${mode === "tel" ? "Copiés à l'identique, avec le texte déjà écrit dessus." : "Chaque template s'ouvre avec le texte de cet événement : tu vérifies l'aperçu, puis tu enregistres."}</small>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px">${T.map(t => { const non = mode === "neuf" && !t.mod; return `<label style="display:block;cursor:${non ? "default" : "pointer"};opacity:${non ? .45 : 1}"><span style="display:block;background:var(--bg);border-radius:8px;height:150px"><img src="${img(t.id)}" alt="" style="width:100%;height:100%;object-fit:contain"></span>
            <span style="display:flex;gap:8px;align-items:center;min-height:44px;font-size:13px"><input type="checkbox" value="${E.esc(t.id)}"${pris.has(t.id) && !non ? " checked" : ""}${non ? " disabled" : ""} style="width:22px;height:22px;min-height:0;flex:none"><span>${E.esc(t.mod ? GENTPL.FORMATS[t.mod.f].l : t.nom)}${non ? "<br>Importé à la main : à reprendre tel quel" : ""}</span></span></label>`; }).join("")}</div>
          <button class="btn pri" data-go="1" style="width:100%;margin-top:14px"${n ? "" : " disabled"}>${mode === "tel" ? "Reprendre" : "Écrire le texte sur"} ${n} template${s(n)}</button><small data-st="1" style="display:block;margin-top:8px;color:var(--soft)" aria-live="polite"></small>`; };
      dess();
      c.onchange = e => { const x = e.target; if(occupe) return; if(x.name === "rpm") mode = x.value; else if(x.type === "checkbox"){ x.checked ? pris.add(x.value) : pris.delete(x.value); } dess(); };
      c.onclick = async e => { if(occupe) return; if(e.target.closest("[data-ret]")){ c.onchange = null; return choisir(); } if(!e.target.closest("[data-go]")) return;
        const L = actifs(); if(!L.length) return;
        if(mode === "neuf"){ fermer(); L.forEach(t => { t.src = ev.id; }); return ecrire(L); }
        occupe = true; c.querySelectorAll("button, input").forEach(b => b.disabled = true); const st = c.querySelector("[data-st]"); let fait = 0;
        try{ for(const t of L){ st.textContent = `⏳ Copie ${fait + 1} sur ${L.length}…`; const F = await copier(E, ev.id, k, t, E.G); fait++; pris.delete(t.id); fini(F); }
          E.toast(`✓ ${fait} template${s(fait)} repris`); fermer(); }
        catch(err){ occupe = false; dess(); c.querySelector("[data-st]").textContent = `${fait ? fait + " repris. " : ""}La suite n'a pas pu être copiée (${err.message}). Tu peux réessayer : seuls les restants sont cochés.`; } }; };

    /* un par un dans « ✨ Générer » ; le texte et les réglages du premier servent aux suivants */
    const ecrire = (L, regl) => { let i = 0, n = 0; const suite = r => { if(r){ n++; regl = r; } if(!r || i >= L.length){ if(n) E.toast(`✓ ${n} template${s(n)} ajouté${s(n)}`); return; } ouvre(); };
      const ouvre = () => { const t = L[i++], th = t.mod.slug === "ae-theme"; if(th){ const o = R => ({ regl: { ...R, texte: regl ? regl.texte : "", ...(regl && regl.promo ? { promo: regl.promo } : {}) }, rang: L.length > 1 ? `${i} sur ${L.length}` : "", suite }); (window.THEMESPB ? Promise.resolve() : new Promise((ok, non) => { const x = document.createElement("script"); x.src = "/espace/themes.js?v=3"; x.onload = ok; x.onerror = non; document.head.appendChild(x); })).then(() => THEMESPB.reglages(E, t, t.src)).then(R => { if(!R) throw 0; return THEMESPB.ouvrir(E, j, fini, o(R)); }).catch(() => { E.toast("Écran des thèmes non chargé"); suite(null); }); return; }
        GENTPL.ouvrir(E, j, t.mod, fini, { regl: regl || (t.gen ? Object.assign({}, t.gen, { texte: "" }) : null), rang: L.length > 1 ? `${i} sur ${L.length}` : "", suite }); }; ouvre(); };

    source ? prendre({ id: source, t: "" }) : choisir(); }

  /* ================= Dupliquer un événement ================= */
  const decale = (iso, n) => { const x = new Date(iso + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const ecartJ = (a, b) => Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 864e5);
  /* une date-heure réglée pour la nuit de la fête suit la nouvelle date ; réglée un autre jour (essai), elle est vidée */
  const suitDate = (v, avant, apres) => { const m = String(v || "").match(/^(\d{4}-\d\d-\d\d)(T\d\d:\d\d.*)$/); if(!m || !avant || !apres) return ""; const n = ecartJ(avant, m[1]); return n === 0 || n === 1 ? decale(apres, n) + m[2] : ""; };

  /* réglages des animations à reprendre : jamais les noms, listes, duos ou missions écrits pour le client d'origine */
  function jeuxCopies(j, date){
    const J = j.jeux || {}, f = j.fiche || {}, out = {}, garde = (o, L) => { const r = {}; L.forEach(k => { if(o[k] !== undefined) r[k] = o[k]; }); return r; };
    const sansServeur = o => { const r = Object.assign({}, o); ["sid", "sync", "maj", "pdfs"].forEach(k => delete r[k]); return r; };
    if(J.choix){ out.choix = sansServeur(J.choix); delete out.choix.cubes_mur; delete out.choix.cubes_grp; }   // thème du mur de cubes : il porte les prénoms
    if(J.cadenas) out.cadenas = sansServeur(J.cadenas);
    if(J.defis) out.defis = garde(J.defis, ["on", "off", "mode"]);
    if(J.bin) out.bin = Object.assign(garde(J.bin, ["on", "sep", "preuve", "format"]), { duos: [], titre: "", eviter: "" });
    if(J.missions){ const nom = String((j.rep || {}).perso || f.prenoms || "").trim(), M = out.missions = Object.assign(garde(J.missions, ["on", "mode", "gain", "rythme"]), { plus: [] });
      M.liste = (J.missions.liste || []).filter(m => !/^p\d/.test(m.id)).map(m => Object.assign({}, m, { t: nom ? String(m.t).split(nom).join("la personne fêtée") : m.t })); }
    if(J.revel) out.revel = Object.assign(sansServeur(J.revel), { debut: suitDate(J.revel.debut, f.date, date), heure: suitDate(J.revel.heure, f.date, date) });
    return out; }

  function dupliquer(E, j){
    const f = j.fiche || {}, { ov, c } = ecran(E, "📑 Dupliquer l'événement"), $ = q => c.querySelector(q); let T = null;
    const case_ = (id, l, d) => `<label style="display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--line);cursor:pointer"><input type="checkbox" id="${id}" checked style="width:22px;height:22px;min-height:0;margin:1px 0 0;flex:none"><span>${l}<small style="display:block;color:var(--soft)">${d}</small></span></label>`;
    c.innerHTML = `<form id="dpf"><p class="sub" style="margin:0 0 4px">Copie de « ${E.esc(f.titre || "")} ».</p>
      <label class="f" for="dpt">Nom du nouvel événement</label><input id="dpt" value="${E.esc(f.titre || "")}" maxlength="120" required>
      <div class="grid2"><div><label class="f" for="dpd">Nouvelle date</label><input id="dpd" type="date" required></div><div><label class="f" for="dpp">Prénoms</label><input id="dpp" autocomplete="off"></div></div>
      <label class="f" for="dpl">Lieu</label><input id="dpl" value="${E.esc(f.lieu || "")}">
      <label class="f">À reprendre</label>
      ${case_("dpT", "Les templates photobooth", "<span data-nt='1'>Chargement…</span>")}
      <div class="chips" data-tx="1" style="margin:0 0 10px 32px"><label class="chip on"><input type="radio" name="dpx" value="tel" checked> Tels quels</label><label class="chip"><input type="radio" name="dpx" value="neuf"> Avec un nouveau texte</label></div>
      ${case_("dpJ", "Les animations choisies et leurs réglages", "Sans les noms, duos, missions écrites, musiques et liste d'invités")}
      ${case_("dpE", "Les réglages de l'écran et de l'impression", "Affichage, thème, modération, impression automatique ou à la demande")}
      <small style="display:block;color:var(--soft);border-top:1px solid var(--line);padding-top:10px">Les prestations sont toujours reprises. Photos, vidéos, messages, coordonnées, notes et codes ne le sont pas : le nouvel événement a son propre code et son propre lien invités.</small>
      <p data-er="1" style="color:var(--warn);font-size:14px;margin:8px 0 0" aria-live="polite"></p>
      <button class="btn pri" type="submit" style="width:100%;margin-top:10px">Créer la copie</button></form>`;
    E.call({ action: "tpllist", album: E.G, pw: E.pw }).then(r => { T = ok(r).tpl || []; const e = $("[data-nt]"); if(!e) return; e.textContent = T.length ? T.length + " template" + s(T.length) + " enregistré" + s(T.length) : "Aucun template enregistré"; if(!T.length){ $("#dpT").checked = false; $("#dpT").disabled = true; $("[data-tx]").hidden = true; $("[data-tx]").style.display = "none"; } }).catch(() => { const e = $("[data-nt]"); if(e) e.textContent = "Ceux de cet événement"; });
    c.onchange = e => { if(e.target.name === "dpx") c.querySelectorAll('[name="dpx"]').forEach(r => r.closest(".chip").classList.toggle("on", r.checked)); if(e.target.id === "dpT") $("[data-tx]").style.display = e.target.checked ? "" : "none"; };
    c.onsubmit = async e => { e.preventDefault(); const v = q => $(q).value.trim(), date = v("#dpd"), titre = v("#dpt"), er = $("[data-er]");
      if(!date || !titre){ er.textContent = "Le nom et la date sont nécessaires."; return; }
      if(date === f.date && titre === (f.titre || "")){ er.textContent = "Change au moins le nom ou la date."; return; }
      const avecT = $("#dpT").checked, neuf = avecT && c.querySelector('[name="dpx"]:checked').value === "neuf", avecJ = $("#dpJ").checked, avecE = $("#dpE").checked;
      const fiche = { type: f.type || "", date, titre, prenoms: v("#dpp"), lieu: v("#dpl"), prestations: OPTIONS.normPresta(f.prestations) }, src = "Copie de « " + (f.titre || "") + " »"; let neufId = "", k = "";
      const btn = c.querySelector('[type="submit"]'); btn.disabled = true; btn.textContent = "⏳ Création…"; er.textContent = "";
      try{ neufId = ok(await E.call({ action: "evcreate", pw: E.pw, fiche })).album; }catch(err){ er.textContent = "Création impossible (" + err.message + ")."; btn.disabled = false; btn.textContent = "Créer la copie"; return; }
      /* l'événement existe : la suite se fait étape par étape, et une étape manquée peut être relancée sans recréer l'événement */
      const E2 = b => E.call(Object.assign({ album: neufId, pw: E.pw }, b)).then(ok), R = j.rep || {}, rep = {}, P = [];
      ["pb", "pb_impr"].concat(avecT ? ["pb_tpls", "pb_tpl"] : []).forEach(x => { if(R[x] != null && String(R[x]) !== "") rep[x] = R[x]; });
      if(Object.keys(rep).length) P.push(["Photobooth", () => E2({ action: "esprep", rep, src })]);
      if(avecJ) Object.entries(jeuxCopies(j, date)).forEach(([g, data]) => P.push(["Animations", () => E2({ action: "espjeu", g, data, resume: src, who: "Alexis" })]));
      const laCle = async () => k || (k = await cle(E, E.G));
      if(avecE){ P.push(["Écran", async () => { const x = ok(await E.call({ action: "ecrget", album: E.G, k: await laCle() })).ecr || {}; await E2({ action: "ecrset", set: { mod: x.mod, mode: x.mode, theme: x.theme, son: x.son, qr: x.qr, src: x.src || {} } }); }]);
        P.push(["Impression", async () => { const x = ok(await E.call({ action: "impget", album: E.G, pw: E.pw })).conf; await E2({ action: "impset", set: { mode: x.mode, nb: x.nb, libre: x.libre, max: x.max, galerie: x.galerie, lim: x.lim || 0, bord: x.bord || 0, bords: x.bords || null } }); }]); }
      if(avecT && !neuf){ if(!T) P.push(["Templates", async () => { T = ok(await E.call({ action: "tpllist", album: E.G, pw: E.pw })).tpl || []; for(const t of T) if(!t.fait){ await copier(E, E.G, await laCle(), t, neufId); t.fait = 1; } }]);
        else T.forEach((t, i) => P.push([`Template ${i + 1} sur ${T.length}`, async () => copier(E, E.G, await laCle(), t, neufId)])); }
      const ouvrir = () => { try{ localStorage.setItem("esp_new_" + neufId, "1"); if(neuf) localStorage.setItem("esp_repr_" + neufId, E.G); }catch(x){} location.href = "?g=" + encodeURIComponent(neufId); };
      const lancer = async L => { const rate = []; let n = 0, err = "";
        for(const p of L){ c.innerHTML = `<p style="margin:0">✓ « ${E.esc(titre)} » est créé.</p><p class="sub" style="margin:8px 0" aria-live="polite">⏳ ${E.esc(p[0])}…</p><div class="pbar"><i style="width:${Math.round(100 * n++ / L.length)}%"></i></div>`;
          try{ await p[1](); }catch(x){ rate.push(p); err = x.message; } }
        if(!rate.length) return ouvrir();
        c.innerHTML = `<p style="margin:0">✓ « ${E.esc(titre)} » est créé.</p><p style="color:var(--warn);margin:8px 0">Non copié : ${E.esc([...new Set(rate.map(p => p[0]))].join(", "))} (${E.esc(err)}).</p><div class="row"><button class="btn pri" data-re="1">Réessayer</button><button class="btn" data-ou="1">Ouvrir quand même</button></div>`;
        c.onclick = x => { if(x.target.closest("[data-re]")){ c.onclick = null; lancer(rate); } else if(x.target.closest("[data-ou]")) ouvrir(); }; };
      c.onchange = null; ov.querySelector("[data-x]").hidden = true; ov.querySelector("[data-x]").style.display = "none"; lancer(P); }; }

  /* arrivée sur une copie faite « avec un nouveau texte » : l'événement d'origine, une seule fois */
  const enAttente = G => { try{ const v = localStorage.getItem("esp_repr_" + G) || ""; if(v) localStorage.removeItem("esp_repr_" + G); return v; }catch(e){ return ""; } };
  return { theme, fonds, dupliquer, enAttente, jeuxCopies, suitDate, chercher };
})();
