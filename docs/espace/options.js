/* 📸 Photobooth et 🎙 Livre d'or audio : écrans de l'espace client, affichés seulement si la prestation est choisie.
   Les réponses sont celles du questionnaire (mêmes clés dans j.rep) : modifiées ici ou là-bas, c'est la même réponse.
     photobooth : pb_tpls (["slug|nom|déclinaison", …], sans déclinaison = le thème entier), pb_tpl (noms, texte du questionnaire), pb_texte, pb_impr, pb_envie
     livre d'or : opt_livre (Oui / Non / J'aimerais en savoir plus), livre_lieu, livre_consignes, livre_texte
   Le message d'accueil s'enregistre comme sur la vitrine (OGM.MP3 au format du téléphone, action ogmput). */
window.OPTIONS = (() => {
  const CDN = "https://lumasoft-op.b-cdn.net/booth_apps/assets/overlays";
  const PRIX_LIVRE = 50;
  const vignette = slug => CDN + "/" + encodeURIComponent(slug) + "/marketing-photo-layout.png?width=400&format=png";
  /* déclinaisons d'un thème (fichier photo-layout-<code>_preview.jpg) : mêmes libellés que la galerie des templates */
  const DECL = { "2x6-strip-3photo": "2×6 Bandeau · 3 photos", "2x6-strip-4photo": "2×6 Bandeau · 4 photos", "2x6-strip-2photo-square": "2×6 Bandeau · 2 photos",
    "4x6-portrait-3photo": "4×6 Portrait · 3 photos", "4x6-portrait-1photo": "4×6 Portrait · 1 photo", "4x6-portrait-1photo-bottom": "4×6 Portrait · 1 photo (bas)",
    "4x6-landscape-3photo": "4×6 Paysage · 3 photos", "4x6-landscape-1photo": "4×6 Paysage · 1 photo", "4x6-landscape-3photo-vertical": "4×6 Paysage · 3 verticales", "square-1photo": "Carré · 1 photo" };
  const apercu = t => t.f ? CDN + "/" + encodeURIComponent(t.slug) + "/photo-layout-" + t.f + "_preview.jpg?width=400&format=jpg" : vignette(t.slug);
  /* ✨ page restée ouverte, ou gardée en mémoire par le téléphone : avant de générer, on prend la version en ligne du générateur (2,5 s au plus, sinon celle déjà là) */
  async function genFrais(){ try{ const v = h => (h.match(/generer\.js\?v=(\d+)/) || [])[1], ac = new AbortController(), t = setTimeout(() => ac.abort(), 2500);
      const neuf = v(await (await fetch("/espace/index.html?f=" + Date.now(), { cache: "no-store", signal: ac.signal })).text()); clearTimeout(t);
      const ici = v([...document.scripts].map(x => x.src).filter(x => /generer\.js/.test(x)).pop() || ""); if(!neuf || neuf === ici) return;
      await new Promise(ok => { const x = document.createElement("script"); x.src = "/espace/generer.js?v=" + neuf; x.onload = x.onerror = ok; document.head.appendChild(x); setTimeout(ok, 4000); }); }catch(e){} }
  /* 🎨 nos propres thèmes de cadres, réglables : chargés seulement quand Alexis ouvre l'écran */
  let THM = null; const themes = () => THM || (THM = new Promise((ok, non) => { const x = document.createElement("script"); x.src = "/espace/themes.js?v=3"; x.onload = ok; x.onerror = () => { THM = null; x.remove(); non(new Error("pas de réseau")); }; document.head.appendChild(x); }));
  const IMPR = ["Illimitée", "Sans impression (galerie en ligne)", "À définir"];

  /* Onglets de l'espace : ceux des prestations cochées au premier contact (fiche). Fiche sans prestations (anciens
     événements) : on se fie aux réponses du questionnaire, et Musique / Animations restent affichés. */
  const normPresta = L => [...new Set((L || []).flatMap(x => x === "DJ / animation" ? ["DJ", "Animation"] : x === "Éclairage d'ambiance" ? ["Éclairage"] : [x]))];   // ancienne case commune
  const P = j => normPresta((j.fiche || {}).prestations);
  const parFiche = j => P(j).length > 0;
  const aMusique = j => !parFiche(j) || P(j).includes("DJ");
  const aAnimations = j => !parFiche(j) || P(j).includes("Animation");
  const aPhotobooth = j => parFiche(j) ? P(j).includes("Photobooth") : (j.rep || {}).pb === "Oui";
  const aLivre = j => parFiche(j) ? P(j).includes("Livre d'or audio") : ["Oui", "J'aimerais en savoir plus"].includes((j.rep || {}).opt_livre);
  /* âge(s) fêté(s) : réponse du client, sinon lu dans le nom de l'événement (« 40 ans Audrey », « 60 ans Laurine et Fred ») */
  const agesTitre = j => { const f = j.fiche || {}; return [...String((f.titre || "") + " " + (f.prenoms || "")).matchAll(/(\d{1,3})\s*ans\b/gi)].map(m => m[1]).join(" et "); };
  const ages = j => (String((j.rep || {}).ages || agesTitre(j)).match(/\d{1,3}/g) || []).map(Number).filter(a => a > 0 && a < 120);
  /* styles proposés d'office : la musique de leurs 15-25 ans, pour chaque âge fêté */
  const stylesDefaut = j => { const an = +(String((j.fiche || {}).date || "").slice(0, 4)) || new Date().getFullYear(), S = new Set();
    const dec = y => y < 1970 ? "Années 60 / Rock'n'roll" : y < 1990 ? "Années 70-80" : y < 2000 ? "Années 90" : y < 2010 ? "Années 2000" : "Hits actuels";
    ages(j).forEach(a => [15, 20, 25].forEach(k => { if(a >= k) S.add(dec(an - a + k)); else S.add("Hits actuels"); }));
    return (window.STYLES_MUS || []).filter(s => S.has(s)); };
  /* styles du client : sa réponse, sinon l'onglet Musique, sinon la proposition selon l'âge */
  const styles = j => { const r = (j.rep || {}).mstyles; if(Array.isArray(r)) return r; const m = (((j.jeux || {}).musique || {}).styles) || []; return m.length ? m : stylesDefaut(j); };
  /* questions du questionnaire reprises par un onglet : masquées là-bas (les réponses restent, l'onglet les montre) */
  const REPRISES = {
    musique: ["mstyles", "entree_mode", "entree_mus", "dessert", "bal_mus", "choree", "choree_lien", "styles_ok", "styles_ko", "playlists"],   // toute la rubrique Musique : l'onglet Musique la remplace
    animations: ["jeux", "jeux_autres", "jeux_txt", "jeux_moment", "blind", "blind_pl", "blindtest", "karaoke", "kara_titres", "kara_moment", "binomes", "bin_univers", "bin_texte", "bin_duos", "bin_eviter", "bin_moment",
      "m12", "m12_texte", "m12_gages", "m12_public", "m12_cadeau", "m12_objets", "bingo", "bingo_format", "bingo_moment", "bingo_titres", "bingo_lots"],
    photobooth: ["pb", "pb_tpl", "pb_texte", "pb_impr", "pb_envie"],
    livre: ["opt_livre"] };
  /* Animation cochée : toute la rubrique Animations du questionnaire passe dans l'onglet Animations (enfants compris), une fois le devis accepté */
  const ANI_RESTE = ["ballons", "enf_jeux", "enf_moment", "enf_anim", "pb", "pb_tpl", "pb_texte", "pb_impr", "pb_envie"];
  const masquees = j => new Set([].concat(aMusique(j) ? REPRISES.musique : [], aAnimations(j) ? REPRISES.animations.concat(["", "contact", "devis", "relance"].includes(j.statut || "") ? [] : ANI_RESTE) : [], aPhotobooth(j) ? REPRISES.photobooth : [], aLivre(j) ? REPRISES.livre : []));
  const livrePris = j => ((j.fiche || {}).prestations || []).includes("Livre d'or audio") || (j.rep || {}).opt_livre === "Oui";

  /* 📶 réseau du lieu (question « reseau ») : ce qui est prévu et a besoin d'Internet sur place ; alerte pour Alexis si le lieu n'en a pas, ou si on ne le sait pas encore */
  const reseau = j => { const R = j.rep || {}, J = j.jeux || {}, C = J.choix || {}, v = String(R.reseau || "");
    if(/^Oui/.test(v)) return null;
    const L = [aPhotobooth(j) && "photobooth", C.bin === "oui" && (J.bin || {}).format === "num" && "binômes sur téléphone", C.defis === "oui" && "défis photo", C.missions === "oui" && "missions photo",
      C.portrait === "oui" && "portrait-robot", C.revel === "oui" && "révélation photos", C.cubes === "oui" && "mur de cubes en direct", R.bingo === "Oui" && R.bingo_format === "Sur smartphone" && "Bingo Disco sur smartphone"].filter(Boolean), non = /^Non/.test(v);
    return non || L.length ? { non, prevu: L } : null; };

  function view(E, j, k){
    const app = E.app, R = j.rep = j.rep || {}, admin = j.role === "admin", lock = !admin && j.verrou, dis = lock ? " disabled" : "";
    const tm = {}, pend = {}; let vu = "";
    const envoi = cle => { clearTimeout(tm[cle]); if(!(cle in pend)) return; const v = pend[cle]; delete pend[cle];
      E.call({ action: "esprep", album: E.G, pw: E.pw, rep: { [cle]: v }, who: (j.fiche || {}).prenoms || "" })
        .then(r => { if(!r.ok) throw new Error(r.error === "verrou" ? "modifications closes" : r.error); const s = document.getElementById("opsv"); if(s){ s.textContent = "✓ enregistré"; clearTimeout(vu); vu = setTimeout(() => s.textContent = "", 2500); } })
        .catch(err => E.toast("Non enregistré (" + err.message + ")")); };
    const save = (cle, v, delai) => { R[cle] = v; pend[cle] = v; clearTimeout(tm[cle]); tm[cle] = setTimeout(() => envoi(cle), delai || 0); };
    const chips = (cle, opts) => `<div class="chips" data-ch="${cle}">${opts.map(o => `<label class="chip${R[cle] === o ? " on" : ""}"><input type="radio" name="op_${cle}" value="${E.esc(o)}"${R[cle] === o ? " checked" : ""}${dis}> ${E.esc(o)}</label>`).join("")}</div>`;
    const back = `<button class="btn sm" id="opback">← Votre espace</button>`;
    const fin = () => { document.getElementById("opback").onclick = () => { Object.keys(pend).forEach(envoi); E.back(); }; };   // les saisies en attente partent tout de suite

    if(k === "pb"){
      const tpls = () => (Array.isArray(R.pb_tpls) ? R.pb_tpls : []).map(x => { const [slug, name, f] = String(x).split("|"); return { slug, name: name || "", f: DECL[f] ? f : "" }; });
      const setTpls = (L, delai) => { save("pb_tpls", L.map(t => t.slug + "|" + t.name + (t.f ? "|" + t.f : "")), delai);
        save("pb_tpl", [...new Set(L.map(t => t.slug))].map(s => { const D = L.filter(t => t.slug === s); return D[0].name + (D[0].f ? " (" + D.map(t => DECL[t.f]).join(", ") + ")" : ""); }).join(" · "), delai); };
      /* 🖼 les fonds LumaBooth de la soirée (cases photo repérées toutes seules) : Alexis les importe ici ; les clients les voient */
      let FONDS = null;
      E.call({ action: "tpllist", album: E.G, pw: E.pw }).then(x => { FONDS = x.ok ? x.tpl || [] : []; draw(); }).catch(() => { FONDS = []; draw(); });
      const fondsHtml = () => { if(FONDS === null) return admin ? "<p class='sub'>Chargement…</p>" : ""; if(!FONDS.length) return admin ? `<p class="sub" style="margin:0 0 8px">Aucun fond importé pour l'instant.</p>` : "";
        return `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px">${FONDS.map(t => `<figure style="margin:0"><div style="position:relative;line-height:0"><img src="https://lh3.googleusercontent.com/d/${encodeURIComponent(t.id)}=w500" alt="" style="width:100%;border-radius:8px">${admin ? t.slots.map(z => `<span style="position:absolute;left:${z[0] * 100}%;top:${z[1] * 100}%;width:${z[2] * 100}%;height:${z[3] * 100}%;border:2px dashed #fff;outline:2px dashed #e3342f"></span>`).join("") : ""}</div>
          <figcaption style="display:flex;justify-content:space-between;align-items:center;font-size:12px;margin-top:4px"><span>${t.slots.length} photo${t.slots.length > 1 ? "s" : ""}</span>${admin ? `<span style="display:flex;gap:4px">${REPRISE.theme(t) ? `<button class="btn sm" data-fmod="${t.id}" style="width:auto" aria-label="Modifier ce cadre">✏️</button>` : ""}<button class="btn sm" data-fdel="${t.id}" style="width:auto" aria-label="Retirer ce cadre">🗑</button></span>` : ""}</figcaption></figure>`).join("")}</div>`; };
      const importer = async F => { const st = document.getElementById("opfst");
        for(const f of F){ if(st) st.textContent = "⏳ " + f.name + "…";
          try{ const u = URL.createObjectURL(f), im = new Image(); im.src = u; await im.decode(); const slots = window.TPL.zones(im);
            if(!slots.length){ alert("« " + f.name + " » : aucune case photo trouvée (il faut un aplat de couleur unie, comme les fonds LumaBooth vert / bleu / jaune)."); continue; }
            let blob = f; if(f.size > 12e6){ const c = document.createElement("canvas"), k = 2400 / Math.max(im.naturalWidth, im.naturalHeight); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); blob = await new Promise(ok => c.toBlob(ok, "image/jpeg", .92)); }
            const b = new Uint8Array(await blob.arrayBuffer()); let bin = ""; for(let i = 0; i < b.length; i += 32768) bin += String.fromCharCode.apply(null, b.subarray(i, i + 32768));
            const x = await E.call({ action: "tplput", album: E.G, pw: E.pw, nom: f.name.replace(/\.[^.]+$/, ""), mime: blob.type || "image/jpeg", w: im.naturalWidth, h: im.naturalHeight, slots, data: btoa(bin) }); URL.revokeObjectURL(u);
            if(!x.ok) throw new Error(x.error); FONDS = x.tpl; draw(); }catch(err){ alert("« " + f.name + " » n'a pas pu être ajouté (" + (err.message || err) + ")."); } }
        const s2 = document.getElementById("opfst"); if(s2) s2.textContent = ""; };
      const draw = () => { const L = tpls();
        app.innerHTML = `${back}<h1 style="margin-top:14px">📸 Photobooth</h1><p class="sub">Choisissez l'habillage de vos photos et ce qui y sera écrit. <span class="saved" id="opsv"></span></p>
          <div class="card"><h2>Votre modèle</h2><small style="display:block;color:var(--soft);margin:-4px 0 10px">Un ou plusieurs coups de cœur (je vous aiderai à trancher). Les couleurs et le texte s'adaptent.</small>
            ${L.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px">${L.map((t, i) => `<div style="position:relative;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--card)">
              <img src="${E.esc(apercu(t))}" alt="" loading="lazy" style="width:100%;aspect-ratio:1;object-fit:contain;background:#fff;display:block"><small style="display:block;padding:6px 8px;font-size:12px">${E.esc(t.name)}<br><span style="color:var(--soft)">${t.f ? DECL[t.f] : "Thème entier"}</span></small>
              ${admin && window.GENTPL && GENTPL.possible(t.f) ? `<div class="priv-in" style="margin:0 8px 8px"><button class="btn sm" data-gen="${i}" title="Visible par toi seul">✨ Générer</button></div>` : ""}
              ${lock ? "" : `<button class="jx-mu" data-tdel="${i}" aria-label="Retirer" style="position:absolute;top:6px;right:6px;background:var(--card)">✕</button>`}</div>`).join("")}</div>`
              : R.pb_tpl ? `<p style="margin:0 0 8px">${E.esc(R.pb_tpl)}</p>` : `<p class="sub" style="margin:0 0 8px">Pas encore choisi.</p>`}
            ${lock ? "" : `<button class="btn${L.length ? "" : " pri"}" id="opgal" style="margin-top:10px">🖼 ${L.length ? "Ajouter un autre modèle" : "Parcourir les modèles"}</button>`}</div>
          ${admin ? `<div class="card priv"><h2>🔒 Les fonds de la soirée</h2><small style="display:block;color:var(--soft);margin:-4px 0 10px">Tes fonds LumaBooth (JPG/PNG) : les cases photo (aplats de couleur) sont repérées toutes seules. Les photos des invités y sont mises en page (dossier Photobooth + écran).</small>
            ${fondsHtml()}<button class="btn pri" id="opthm" style="margin-top:10px">🎨 Créer un cadre à thème</button> <label class="btn" style="display:inline-flex;cursor:pointer;margin-top:10px">＋ Importer des fonds<input type="file" id="opfonds" accept="image/jpeg,image/png" multiple hidden></label> <button class="btn" id="opcube" style="margin-top:10px">📦 Fond en forme de cube</button> <button class="btn" id="opnuit" style="margin-top:10px">❄️ Nuit de Noël</button> <button class="btn" id="oprep" style="margin-top:10px">📑 Reprendre d'un autre événement</button> <small id="opfst"></small></div>`
            : (FONDS && FONDS.length ? `<div class="card"><h2>✓ Votre cadre est prêt</h2><small style="display:block;color:var(--soft);margin:-4px 0 10px">Préparé par Alexis : les photos de vos invités y seront mises en page.</small>${fondsHtml()}</div>` : "")}
          ${admin ? `<div class="card priv"><h2>🔒 Lien photobooth verrouillé</h2><small style="display:block;color:var(--soft);margin:-4px 0 10px">Pour l'iPad laissé aux convives : ouvre directement le photobooth, sans bouton Quitter.</small><button class="btn" id="opver">Afficher le lien et le QR code</button></div>
          <div class="card priv"><h2>✨ Photobooth IA</h2><small style="display:block;color:var(--soft);margin:-4px 0 10px">Tes invités transforment leur photo avec les thèmes que tu as choisis.</small><div id="opia0"></div></div>
          <div class="card priv"><h2>🏞 Fond imposé</h2><small style="display:block;color:var(--soft);margin:-4px 0 10px">Posé tout seul derrière les personnes, sur chaque photo du photobooth de cet événement. L'original est toujours gardé. Chaque appareil télécharge 16 Mo la première fois. Le cube a son propre décor.</small><div id="opfdi"></div></div>
          <div class="card priv"><h2>🎉 Animations du photobooth</h2><small style="display:block;color:var(--soft);margin:-4px 0 10px">À activer pour cet événement. Tes clients peuvent aussi régler les filtres et les fonds, pas le reste.</small><div id="opplus"></div></div>` : `<div class="card"><h2>Filtres et fonds</h2><small style="display:block;color:var(--soft);margin:-4px 0 10px">Ce que vos invités peuvent faire après la photo. À vous de les ouvrir ou non.</small><div id="opplus"></div></div>`}
          <div class="card"><h2>Le texte sur les photos</h2><small style="display:block;color:var(--soft);margin:-4px 0 8px">Ex. : « Les 40 ans de Julie · 19.12.2026 ». Laissez vide si vous préférez sans texte.</small>
            <input id="optx" value="${E.esc(R.pb_texte || "")}" placeholder="Vos prénoms, l'occasion, la date…" maxlength="120"${dis}></div>
          <div class="card"><h2>Impression</h2>${chips("pb_impr", IMPR)}</div>
          <div class="card"><h2>Une envie particulière ?</h2><textarea id="open" rows="3" placeholder="Accessoires, thème, fond…"${dis}>${E.esc(R.pb_envie || "")}</textarea></div>`;
        fin();
        const g = document.getElementById("opgal"); g && (g.onclick = galerie);
        const fi = document.getElementById("opfonds"); fi && (fi.onchange = () => { const F = [...fi.files]; fi.value = ""; importer(F); });
        const oi = document.getElementById("opia0"); oi && PBIAREG.carte(E, j, oi);
        const fd = document.getElementById("opfdi"); fd && import("/album/fond-impose.js?v=1").then(M => M.carte(E, fd)).catch(e => { console.warn("fond imposé", e); fd.textContent = "Réglage indisponible pour l'instant."; });
        const op = document.getElementById("opplus"); op && window.PBPLUSREG && PBPLUSREG.carte(E, j, op);
        const ve = document.getElementById("opver"); ve && (ve.onclick = () => PBVERROU.ouvrir(E, j));
        const cu = document.getElementById("opcube"); cu && (cu.onclick = () => CUBEVIRT.ouvrir(E, j, T => { FONDS = T; if(document.getElementById("opcube")) draw(); }));
        const ouvreThm = (b, t) => { if(b.disabled) return; b.disabled = true; themes().then(() => t ? THEMESPB.reglages(E, t) : null).then(R => { if(t && !R) throw new Error("ce cadre n'a pas été fait avec « Créer un cadre à thème »"); return THEMESPB.ouvrir(E, j, (T, parti) => { FONDS = T || (FONDS || []).filter(x => x.id !== parti); if(document.getElementById("opthm")) draw(); }, t ? { regl: R, remplace: t.id } : {}); }).catch(err => E.toast("Impossible de l'ouvrir : " + err.message)).finally(() => { b.disabled = false; }); };
        const th = document.getElementById("opthm"); th && (th.onclick = () => ouvreThm(th));
        const nu = document.getElementById("opnuit"); nu && (nu.onclick = () => { if(nu.disabled) return; nu.disabled = true; genFrais().then(() => { nu.disabled = false; GENTPL.ouvrir(E, j, GENTPL.NUITNOEL_TPL, T => { FONDS = T; draw(); }); }); });
        const rp = document.getElementById("oprep"); rp && (rp.onclick = () => reprendre());
        document.getElementById("optx").oninput = e => save("pb_texte", e.target.value, 700);
        document.getElementById("open").oninput = e => save("pb_envie", e.target.value, 700);
        app.onchange = e => { const c = e.target.closest("[data-ch]"); if(!c) return; save(c.dataset.ch, e.target.value); c.querySelectorAll(".chip").forEach(x => x.classList.toggle("on", x.querySelector("input").checked)); };
        app.onclick = e => { const gn = admin && e.target.closest("[data-gen]"); if(gn){ if(gn.disabled) return; gn.disabled = true; genFrais().then(() => { gn.disabled = false; GENTPL.ouvrir(E, j, tpls()[+gn.dataset.gen], T => { FONDS = T; draw(); }); }); return; }
          const fm = admin && e.target.closest("[data-fmod]"); if(fm){ const t = (FONDS || []).find(x => x.id === fm.dataset.fmod); if(t) ouvreThm(fm, t); return; }
          const fd = e.target.closest("[data-fdel]"); if(fd){ if(!confirm("Retirer ce fond ? Les photos déjà faites restent.")) return; const id = fd.dataset.fdel; FONDS = FONDS.filter(t => t.id !== id); draw();
            E.call({ action: "tpldel", album: E.G, pw: E.pw, id }).then(x => { if(!x.ok) throw new Error(x.error); }).catch(err => E.toast("Non retiré (" + err.message + ")")); return; }
          const d = e.target.closest("[data-tdel]"); if(d){ const L2 = tpls(); L2.splice(+d.dataset.tdel, 1); setTpls(L2); draw(); } }; };
      /* la galerie du site, ouverte en plein écran : chaque choix (thème entier ou déclinaisons) arrive ici et s'enregistre aussitôt ; elle reste ouverte jusqu'à « Terminé » */
      const galerie = () => { const ov = document.createElement("div"); ov.style.cssText = "position:fixed;inset:0;z-index:80;background:var(--bg);display:flex;flex-direction:column";
        ov.innerHTML = `<div class="row" style="justify-content:space-between;flex-wrap:nowrap;padding:clamp(4px,1.4vh,10px) 14px;border-bottom:1px solid var(--line);background:var(--card)"><small style="color:var(--soft)" data-n="1"></small><button class="btn sm" data-x="1"></button></div>
          <iframe src="/templates-photobooth.html?choix=1" style="flex:1;border:0;width:100%"></iframe>`;
        const fr = ov.querySelector("iframe"), bilan = () => { const n = tpls().length; ov.querySelector("[data-n]").textContent = n ? "✓ " + n + " choix. Touchez un autre modèle pour en ajouter" : "Touchez un modèle, puis choisissez une ou plusieurs déclinaisons"; ov.querySelector("[data-x]").textContent = n ? "Terminé" : "Fermer"; };
        bilan(); document.body.appendChild(ov); document.body.style.overflow = "hidden";
        const close = () => { removeEventListener("message", recu); Object.keys(pend).forEach(envoi); ov.remove(); document.body.style.overflow = ""; draw(); };
        const recu = e => { if(e.origin !== location.origin || e.source !== fr.contentWindow || !e.data) return;
          if(e.data.pbPret){ fr.contentWindow.postMessage({ pbSel: tpls().map(t => ({ slug: t.slug, f: t.f })) }, location.origin); return; }
          const t = e.data.pbTpl; if(!t) return; const slug = String(t.slug).slice(0, 120), name = String(t.name).replace(/\|/g, " ").slice(0, 80), L = tpls(), i = L.findIndex(x => x.slug === slug);
          const N = (Array.isArray(t.f) ? t.f : [""]).filter(f => !f || DECL[f]).map(f => ({ slug, name, f })), R2 = L.filter(x => x.slug !== slug);
          R2.splice(i < 0 ? R2.length : i, 0, ...N); setTpls(R2.slice(0, 30), 700); bilan(); };   // les choix de ce thème sont remplacés, à la même place dans la liste
        addEventListener("message", recu); ov.querySelector("[data-x]").onclick = close; };
      /* 📑 fonds d'un autre événement ; la page n'est redessinée que si elle est encore affichée */
      const reprendre = src => REPRISE.fonds(E, j, T => { FONDS = T; if(document.getElementById("oprep")) draw(); }, src);
      draw(); const deja = admin && window.REPRISE && REPRISE.enAttente(E.G); if(deja) reprendre(deja); return;
    }

    if(k === "livre"){
      /* message d'accueil déjà enregistré : on le montre et on le fait écouter (OGM.MP3 est du MP2, lu après conversion en WAV) */
      const ogmVoir = () => E.call({ action: "ogminfo", album: E.G, pw: E.pw }).then(r => { const b = document.getElementById("opogm"), a = r && r.ok && r.accueil; if(!b || !a) return;
        b.innerHTML = `<p style="color:var(--ok);margin:0 0 6px">✓ Votre message d'accueil est bien enregistré${a.le ? " " + E.esc(String(a.le).replace(/^(\d{4})-(\d\d)-(\d\d) (\d\d)h(\d\d).*/, "le $3/$2 à $4h$5")) : ""}. Le refaire remplace l'ancien.</p><audio controls preload="none" style="width:100%" id="opau"></audio>`;
        const au = document.getElementById("opau"), src = "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(a.id) + "?alt=media&key=AIzaSyCfldOzij8tPNv8FD7EbDUX1lJ5vUxBwpo";
        (async () => { try{ const u8 = new Uint8Array(await (await fetch(src)).arrayBuffer()); const M = await import("https://cdn.jsdelivr.net/npm/mpg123-decoder@1.0.3/+esm"), d = new M.MPEGDecoder(); await d.ready; const x = d.decode(u8); d.free();
          const ch = x.channelData[0], sr = x.sampleRate, n = ch.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
          w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
          for(let i = 0; i < n; i++){ const y = Math.max(-1, Math.min(1, ch[i])); v.setInt16(44 + i * 2, y < 0 ? y * 0x8000 : y * 0x7FFF, true); }
          au.src = URL.createObjectURL(new Blob([buf], { type: "audio/wav" })); }catch(e){ au.replaceWith(Object.assign(document.createElement("small"), { textContent: "Écoute impossible sur ce navigateur, mais le message est bien enregistré." })); } })(); }).catch(() => {});
      const draw = () => { const pris = livrePris(j);
        app.innerHTML = `${back}<h1 style="margin-top:14px">🎙 Livre d'or audio</h1><p class="sub">Un vrai téléphone : vos invités décrochent et vous laissent un message vocal. Vous les écoutez après la fête, dans votre vitrine. <span class="saved" id="opsv"></span></p>
          ${((j.fiche || {}).prestations || []).includes("Livre d'or audio") ? "" : `<div class="card"><h2>Ça vous tente ?</h2>${chips("opt_livre", ["Oui", "Non", "J'aimerais en savoir plus"])}</div>`}
          ${pris ? `<div class="card"><h2>Le message d'accueil</h2><small style="display:block;color:var(--soft);margin:-4px 0 10px">Ce que vos invités entendent en décrochant, avant de parler (30 secondes environ). Enregistrez-le vous-même, ou je le fais pour vous avec le texte ci-dessous.</small>
              <textarea id="oplt" rows="3" placeholder="Ex. : Bonjour ! Merci d'être là pour mes 40 ans. Laissez-moi un petit message après le bip !"${dis}>${E.esc(R.livre_texte || "")}</textarea>
              <div id="opogm" style="margin-top:10px"></div><div id="oprec" style="margin-top:10px"></div></div>
            <div class="card"><h2>Où l'installer ?</h2><input id="oplieu" value="${E.esc(R.livre_lieu || "")}" placeholder="Ex. : près de l'entrée, à côté du photobooth…"${dis}>
              <label class="f" for="opcons">Consignes ou décoration</label><textarea id="opcons" rows="3" placeholder="Une table, un cadre, un petit panneau…"${dis}>${E.esc(R.livre_consignes || "")}</textarea></div>` : ""}`;
        fin();
        app.onchange = e => { const c = e.target.closest("[data-ch]"); if(!c) return; save(c.dataset.ch, e.target.value); draw(); };
        app.onclick = null;
        if(!pris) return;
        ogmVoir();
        document.getElementById("oplt").oninput = e => save("livre_texte", e.target.value, 700);
        document.getElementById("oplieu").oninput = e => save("livre_lieu", e.target.value, 700);
        document.getElementById("opcons").oninput = e => save("livre_consignes", e.target.value, 700);
        if(lock) return;
        const r = document.getElementById("oprec");
        import("/album/micro.js?v=1").then(M => {
          const envoyer = async blob => { const P = await import("/album/mp2.js?v=1"), og = await P.versOGM(blob);
            const x = await E.call({ action: "ogmput", album: E.G, pw: E.pw, ogm: true, mime: "audio/mpeg", data: await M.toB64(og) }); return !!x.ok; };
          M.recorder(r, { label: "Enregistrer le message d'accueil", max: 120, send: envoyer,
            done: () => { r.innerHTML = '<p style="color:var(--ok);margin:6px 0 0">✓ Message d\'accueil enregistré : il sera sur le téléphone le jour J.</p><button class="btn sm" id="oprecag" style="margin-top:8px">🎙 Le refaire</button>'; document.getElementById("oprecag").onclick = draw; j.ogm = true; ogmVoir(); } });
        }).catch(() => { r.innerHTML = '<small style="color:var(--soft)">Enregistrement indisponible sur ce navigateur.</small>'; }); };
      draw(); return;
    }
  }
  return { view, agesTitre, ages, stylesDefaut, styles, reseau, normPresta, aMusique, aAnimations, aPhotobooth, aLivre, masquees, PRIX_LIVRE };
})();
