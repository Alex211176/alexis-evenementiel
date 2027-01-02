/* 🔄 Réinitialiser un événement après des essais (Alexis seulement ; ancien « Vider la galerie »). Ouvert depuis la fiche, ou depuis « Gérer l'album » (/espace/?g=…#reinitialiser).
     VIDER.view(E, j) : montre ce qui sera supprimé, demande d'écrire VIDER, puis supprime par passages (action « galvide » du script).
   Les fichiers vont à la corbeille du Drive ; fiche, réglages, liens, QR et templates restent.
   Le script vide aussi le dossier caché « _cubes », où sont des réglages (cube proposé au photobooth, décors, fonds importés) : la page les note avant, puis les remet. */
window.VIDER = (() => {
  const nb = (n, un, des) => n ? `${n} ${n > 1 ? des : un}` : "";
  const pause = ms => new Promise(ok => setTimeout(ok, ms));
  /* 📦 réglages du cube. REG : lettres des noms « cube-x-… » qui sont des réglages (cubes-reglage.js) ; les autres sont des notes sur des photos, qui partent avec elles */
  const REG = /^cube-([cahtgsfyiv])-(\d+)-?(.*)\.jpg$/, CACHE = "reinit-cube", cle = a => "/reinit-cube/" + a, b64 = b => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = () => ko(new Error("image")); r.readAsDataURL(b); });
  const mod = () => import("/album/cubes-reglage.js?v=10");
  async function cubes(a){ const M = await mod(), api = async q => { const L = []; let pt = ""; do{ const r = await fetch("https://www.googleapis.com/drive/v3/files?" + new URLSearchParams({ q: q + " and trashed=false", fields: "nextPageToken,files(id,name)", pageSize: "1000", key: M.CLE, supportsAllDrives: "true", includeItemsFromAllDrives: "true", ...(pt ? { pageToken: pt } : {}) })); if(!r.ok) throw new Error("réglages du cube illisibles"); const x = await r.json(); L.push(...(x.files || [])); pt = x.nextPageToken; }while(pt); return L; };
    const L = []; for(const d of (await api(`'${a}' in parents and mimeType='application/vnd.google-apps.folder'`)).filter(x => x.name === M.DOS)) L.push(...await api(`'${d.id}' in parents`));
    return { tous: L, cube: M.decode(L.map(f => f.name)), garde: L.filter(f => REG.test(f.name)) }; }
  /* Google peut refuser un nom encore à la corbeille : heure décalée d'une milliseconde (l'ordre reste), et un zéro devant celle d'un fond, qui lui sert d'identifiant */
  const zero = t => t[0] === "0" ? t.slice(1) : "0" + t;
  const renomme = n => { const [, k, t, x] = REG.exec(n); return k === "f" ? `cube-f-${zero(t)}.jpg` : `cube-${k}-${+t + 1}-${k === "y" ? zero(x) : x}.jpg`; };
  async function note(a, K){ if(!K.garde.length && !K.cube.cube) return;
    const c = document.createElement("canvas"); c.width = c.height = 32; const vide = c.toDataURL("image/jpeg").split(",")[1], I = [];
    for(const f of K.garde){ let data = vide; if(f.name.startsWith("cube-f-")){ const r = await fetch(`https://lh3.googleusercontent.com/d/${encodeURIComponent(f.id)}=w1920`); if(!r.ok) throw new Error("un fond importé est illisible"); data = await b64(await r.blob()); } I.push({ de: f.name, name: renomme(f.name), data }); }
    if(K.cube.cube && K.cube.c === null) I.push({ de: "", name: `cube-c-${Date.now()}-1.jpg`, data: vide });   // jamais coché : il n'était montré que grâce aux photos d'essai
    await (await caches.open(CACHE)).put(cle(a), new Response(JSON.stringify(I))); }
  /* remet ce qui manque ; rend le nombre de réglages que Google a refusés */
  async function remet(E){ const C = await caches.open(CACHE), r = await C.match(cle(E.G)); if(!r) return 0; const I = await r.json(), la = new Set((await cubes(E.G)).tous.map(f => f.name)), L = I.filter(x => !la.has(x.name) && !la.has(x.de)); let non = 0;
    while(L.length){ const lot = [L.shift()]; while(L.length && lot.length < 10 && lot[0].data.length < 5000 && L[0].data.length < 5000) lot.push(L.shift());
      let q; for(let n = 1; ; n++){ try{ q = await E.call({ action: "putfiles", album: E.G, pw: E.pw, folderName: "_cubes", items: lot.map(x => ({ name: x.name, data: x.data })) }); if(!q.ok) throw new Error(q.error || "réponse vide"); break; }catch(e){ if(n >= 3) throw e; await pause(1500 * n); } }
      non += (q.items || []).filter(x => x.skipped).length; }
    await C.delete(cle(E.G)); return non; }
  function view(E, j){
    const ov = document.createElement("div"); ov.id = "vidOv"; ov.style.cssText = "position:fixed;inset:0;z-index:70;background:var(--bg);overflow:auto"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Réinitialiser l'événement");
    ov.innerHTML = `<div class="row" style="position:sticky;top:0;z-index:2;justify-content:space-between;flex-wrap:nowrap;padding:8px 14px;border-bottom:1px solid var(--line);background:var(--card)"><b style="font-weight:500">🔄 Réinitialiser l'événement</b><button class="btn sm" data-x="1" style="min-height:44px">Fermer</button></div>
      <div style="max-width:620px;margin:0 auto;padding:14px"><div class="card priv"><div data-c="1"></div></div></div>`;
    document.body.appendChild(ov); document.body.style.overflow = "hidden";
    const c = ov.querySelector("[data-c]"), f = j.fiche || {}; let occupe = false, K = null;
    ov.querySelector("[data-x]").onclick = () => { if(occupe) return E.toast("Remise à zéro en cours…"); ov.remove(); document.body.style.overflow = ""; };
    const api = async b => { const r = await E.call(Object.assign({ action: "galvide", album: E.G, pw: E.pw }, b)); if(!r.ok && r.error !== "change") throw new Error(r.error === "action" ? "le script Google n'est pas encore à jour" : r.error || "réponse vide"); return r; };
    const titre = r => `<h2 style="margin:0 0 2px;overflow-wrap:anywhere">${E.esc(f.titre || r.nom || "Cet événement")}</h2><p class="sub" style="margin:0 0 12px">${f.date ? E.esc(E.fdate(f.date)) : E.esc(r.nom || "")}</p>`;
    const liste = L => `<ul style="margin:6px 0 14px;padding-left:20px;line-height:1.55">${L.filter(Boolean).map(x => `<li>${x}</li>`).join("")}</ul>`;
    const erreur = (t, fn) => { c.innerHTML = `<p style="margin:0 0 12px;color:var(--warn)">${E.esc(t)}</p><button class="btn" data-re="1">Réessayer</button>`; c.querySelector("[data-re]").onclick = fn; };

    /* 1. ce qui sera supprimé */
    async function voir(){ c.innerHTML = `<p class="sub" style="margin:0">⏳ Je compte ce que contient l'événement…</p>`;
      try{ await remet(E); const r = await api({ op: "" }); K = await cubes(E.G); montre(r); }catch(e){ erreur("Comptage impossible (" + e.message + "). Rien n'a été supprimé.", voir); } }
    function montre(r, avis){ const k = Object.assign({}, r.c), ki = nb, nk = K.garde.length; k.photos = Math.max(0, k.photos - K.tous.length); k.autres += K.tous.length - nk;   // le script compte les petites images de « _cubes » comme des photos
      const F = [ki(k.photos, "photo", "photos"), ki(k.videos, "vidéo", "vidéos"), ki(k.audios, "message audio", "messages audio"), ki(k.prives, "photo privée (selfies de la recherche, révélation)", "photos privées (selfies de la recherche, révélation)"), ki(k.anciennes, "ancienne version ou photo déjà supprimée", "anciennes versions ou photos déjà supprimées"), ki(k.autres, "autre fichier (aperçu, message écrit, raccourci…)", "autres fichiers (aperçus, messages écrits, raccourcis…)")];
      const T = [ki(k.best, "photo du Best of", "photos du Best of"), ki(k.coeurs, "cœur", "cœurs"), ki(k.coms, "commentaire", "commentaires"), ki(k.chat, "message du chat", "messages du chat"), ki(k.mots, "petit mot", "petits mots"), ki(k.cartes, "carte de binôme distribuée", "cartes de binômes distribuées"), ki(k.gagnes, "lot gagné au photobooth", "lots gagnés au photobooth"), ki(k.tirages, "ligne dans « Derniers tirages »", "lignes dans « Derniers tirages »"), ki(k.file, "tirage en attente d'impression", "tirages en attente d'impression"), ki(k.panier, "photo dans le panier des clients", "photos dans le panier des clients")];
      const vide = r.n <= nk && !F.concat(T).some(Boolean) && !k.cmd;
      const alerte = [avis, r.encours && "Cet événement est en cours en ce moment : les invités peuvent être en train d'envoyer des photos.", k.cmd && `${nb(k.cmd, "commande de tirages des clients sera effacée", "commandes de tirages des clients seront effacées")}, avec l'adresse de livraison.`].filter(Boolean);
      if(vide){ c.innerHTML = titre(r) + `<p style="margin:0">✓ L'événement est déjà à zéro : il ne reste ni photo ni trace d'essai.</p>`; return; }
      c.innerHTML = titre(r) + alerte.map(a => `<p class="vidal" style="margin:0 0 10px;padding:10px 12px;border-radius:10px;border:1px solid var(--warn);color:var(--warn)">⚠️ ${E.esc(a)}</p>`).join("") +
        `<b style="font-weight:500">Supprimé du Drive</b>${liste(F.some(Boolean) ? F : ["aucun fichier"])}
        ${T.some(Boolean) ? `<b style="font-weight:500">Remis à zéro</b>${liste(T)}` : ""}
        <b style="font-weight:500">Gardé</b><p style="margin:6px 0 14px">Fiche, réglages, codes, liens et QR, templates photobooth, réglages du cube${r.ogm ? ", message d'accueil du livre d'or" : ""}. Les copies du photobooth sur ton Mac ne sont pas touchées.</p>
        <p style="margin:0 0 14px">Si tu veux garder des photos, sauvegarde-les avant. Les fichiers partent à la corbeille de ton Drive, que Google efface au bout de 30 jours ; le reste ne se récupère pas.</p>
        <p style="margin:0 0 14px;padding:10px 12px;border-radius:10px;border:1px solid var(--line)">📱 Un iPad ou un iPhone peut garder une photo d'essai en attente et l'envoyer plus tard. Avant de continuer, ouvre le photobooth sur chaque appareil utilisé, avec Internet, et attends que rien ne soit « en attente ».</p>
        <label class="f" for="vidOk">Pour confirmer, écris VIDER</label><input id="vidOk" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" style="font-size:16px">
        <button class="btn" id="vidGo" disabled style="width:100%;min-height:48px;margin-top:12px;background:#b3261e;border-color:#b3261e;color:#fff;white-space:normal;height:auto;padding:10px 16px">Réinitialiser « ${E.esc(f.titre || r.nom || "cet événement")} »</button>`;
      const i = c.querySelector("#vidOk"), b = c.querySelector("#vidGo"); i.oninput = () => { b.disabled = i.value.trim().toUpperCase() !== "VIDER"; };
      b.onclick = () => { if(!b.disabled) vider(r); }; }

    /* 2. par passages : le script s'arrête avant sa limite de temps, la page relance tant qu'il en reste */
    async function vider(r){ if(occupe) return; occupe = true; const total = r.n; let reste = total, rates = 0;
      c.innerHTML = titre(r) + `<p id="vidEt" style="margin:0 0 8px" aria-live="polite">Suppression en cours…</p><div class="pbar"><i id="vidB" style="width:0%"></i></div><small style="display:block;color:var(--soft);margin-top:10px">Laisse cette page ouverte.</small>`;
      const quitte = e => { e.preventDefault(); e.returnValue = ""; }; addEventListener("beforeunload", quitte);
      try{ K = await cubes(E.G); await note(E.G, K);
        for(let debut = true; reste > 0 && rates < 3; ){ let x;
          try{ x = await api({ op: "go", conf: "VIDER", debut, n: total }); }catch(e){ if(++rates >= 3) throw e; await pause(1500 * rates); continue; }
          if(x.error === "change"){ await remet(E); x = await api({ op: "" }); K = await cubes(E.G); occupe = false; return montre(x, rates ? "La connexion a coupé en route : voici ce qui reste." : "Le contenu a changé depuis l'affichage. Rien n'a été supprimé : vérifie le nouveau compte."); }
          debut = false; reste = x.reste; if(x.fait) rates = 0; else if(reste){ rates++; await pause(1500 * rates); }
          c.querySelector("#vidB").style.width = Math.round(100 * Math.max(0, total - reste) / Math.max(1, total)) + "%"; c.querySelector("#vidEt").textContent = reste ? `Encore ${reste} fichier${reste > 1 ? "s" : ""}…` : "Remise à zéro des compteurs…"; }
        const fin = await api({ op: "fin", conf: "VIDER", n: Math.max(0, total - reste) }); reste = fin.reste; c.querySelector("#vidEt").textContent = "Réglages du cube…"; const non = await remet(E); K = await cubes(E.G); reste = Math.max(0, reste);
        c.innerHTML = titre(r) + (reste ? `<p style="margin:0 0 12px;color:var(--warn)">Il reste ${reste} fichier${reste > 1 ? "s" : ""} : Drive a refusé la suppression, ou une photo vient d'arriver.</p><button class="btn" data-re="1">Voir ce qui reste</button>`
          : `<p style="margin:0 0 12px">✓ Événement réinitialisé : ${nb(total, "fichier", "fichiers") || "les compteurs sont remis à zéro"}${total ? " à la corbeille de ton Drive" : ""}.</p>${non ? `<p style="margin:0 0 12px;color:var(--warn)">${nb(non, "réglage du cube n'a pas pu être remis", "réglages du cube n'ont pas pu être remis")} : vérifie les fonds importés dans la fiche.</p>` : ""}<p style="margin:0 0 12px">Recharge l'écran et la télécommande s'ils sont déjà ouverts.</p><div class="row"><a class="btn" href="/album/?g=${encodeURIComponent(E.G)}" target="_blank" rel="noopener">Ouvrir la galerie</a><a class="btn" href="https://drive.google.com/drive/trash" target="_blank" rel="noopener">Corbeille du Drive</a></div>`);
        const b = c.querySelector("[data-re]"); if(b) b.onclick = voir;
      }catch(e){ erreur("Arrêté en route (" + e.message + "). Ce qui est déjà parti est à la corbeille ; tu peux reprendre.", voir); }
      finally{ occupe = false; removeEventListener("beforeunload", quitte); } }
    voir();
  }
  return { view };
})();
