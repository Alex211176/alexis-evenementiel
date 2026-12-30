/* 🗑 Vider la galerie d'un événement après des essais (Alexis seulement).
     VIDER.view(E, j) : montre ce qui sera supprimé, demande d'écrire VIDER, puis supprime par passages (action « galvide » du script).
   Les fichiers vont à la corbeille du Drive ; fiche, réglages, liens, QR et templates restent. */
window.VIDER = (() => {
  const nb = (n, un, des) => n ? `${n} ${n > 1 ? des : un}` : "";
  const pause = ms => new Promise(ok => setTimeout(ok, ms));
  function view(E, j){
    const ov = document.createElement("div"); ov.id = "vidOv"; ov.style.cssText = "position:fixed;inset:0;z-index:70;background:var(--bg);overflow:auto"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Vider la galerie");
    ov.innerHTML = `<div class="row" style="position:sticky;top:0;z-index:2;justify-content:space-between;flex-wrap:nowrap;padding:8px 14px;border-bottom:1px solid var(--line);background:var(--card)"><b style="font-weight:500">🗑 Vider la galerie</b><button class="btn sm" data-x="1" style="min-height:44px">Fermer</button></div>
      <div style="max-width:620px;margin:0 auto;padding:14px"><div class="card priv"><div data-c="1"></div></div></div>`;
    document.body.appendChild(ov); document.body.style.overflow = "hidden";
    const c = ov.querySelector("[data-c]"), f = j.fiche || {}; let occupe = false;
    ov.querySelector("[data-x]").onclick = () => { if(occupe) return E.toast("Suppression en cours…"); ov.remove(); document.body.style.overflow = ""; };
    const api = async b => { const r = await E.call(Object.assign({ action: "galvide", album: E.G, pw: E.pw }, b)); if(!r.ok && r.error !== "change") throw new Error(r.error === "action" ? "le script Google n'est pas encore à jour" : r.error || "réponse vide"); return r; };
    const titre = r => `<h2 style="margin:0 0 2px;overflow-wrap:anywhere">${E.esc(f.titre || r.nom || "Cet événement")}</h2><p class="sub" style="margin:0 0 12px">${f.date ? E.esc(E.fdate(f.date)) : E.esc(r.nom || "")}</p>`;
    const liste = L => `<ul style="margin:6px 0 14px;padding-left:20px;line-height:1.55">${L.filter(Boolean).map(x => `<li>${x}</li>`).join("")}</ul>`;
    const erreur = (t, fn) => { c.innerHTML = `<p style="margin:0 0 12px;color:var(--warn)">${E.esc(t)}</p><button class="btn" data-re="1">Réessayer</button>`; c.querySelector("[data-re]").onclick = fn; };

    /* 1. ce qui sera supprimé */
    async function voir(){ c.innerHTML = `<p class="sub" style="margin:0">⏳ Je compte ce que contient la galerie…</p>`;
      try{ montre(await api({ op: "" })); }catch(e){ erreur("Comptage impossible (" + e.message + "). Rien n'a été supprimé.", voir); } }
    function montre(r, avis){ const k = r.c, ki = nb;
      const F = [ki(k.photos, "photo", "photos"), ki(k.videos, "vidéo", "vidéos"), ki(k.audios, "message audio", "messages audio"), ki(k.prives, "photo privée (selfies de la recherche, révélation)", "photos privées (selfies de la recherche, révélation)"), ki(k.anciennes, "ancienne version ou photo déjà supprimée", "anciennes versions ou photos déjà supprimées"), ki(k.autres, "autre fichier (aperçu, message écrit, raccourci…)", "autres fichiers (aperçus, messages écrits, raccourcis…)")];
      const T = [ki(k.best, "photo du Best of", "photos du Best of"), ki(k.coeurs, "cœur", "cœurs"), ki(k.coms, "commentaire", "commentaires"), ki(k.chat, "message du chat", "messages du chat"), ki(k.mots, "petit mot", "petits mots"), ki(k.cartes, "carte de binôme distribuée", "cartes de binômes distribuées"), ki(k.gagnes, "lot gagné au photobooth", "lots gagnés au photobooth"), ki(k.tirages, "ligne dans « Derniers tirages »", "lignes dans « Derniers tirages »"), ki(k.file, "tirage en attente d'impression", "tirages en attente d'impression"), ki(k.panier, "photo dans le panier des clients", "photos dans le panier des clients")];
      const vide = !r.n && !F.concat(T).some(Boolean) && !k.cmd;
      const alerte = [avis, r.encours && "Cet événement est en cours en ce moment : les invités peuvent être en train d'envoyer des photos.", k.cmd && `${nb(k.cmd, "commande de tirages des clients sera effacée", "commandes de tirages des clients seront effacées")}, avec l'adresse de livraison.`].filter(Boolean);
      if(vide){ c.innerHTML = titre(r) + `<p style="margin:0">✓ La galerie est déjà vide.</p>`; return; }
      c.innerHTML = titre(r) + alerte.map(a => `<p class="vidal" style="margin:0 0 10px;padding:10px 12px;border-radius:10px;border:1px solid var(--warn);color:var(--warn)">⚠️ ${E.esc(a)}</p>`).join("") +
        `<b style="font-weight:500">Supprimé du Drive</b>${liste(F.some(Boolean) ? F : ["aucun fichier"])}
        ${T.some(Boolean) ? `<b style="font-weight:500">Remis à zéro</b>${liste(T)}` : ""}
        <b style="font-weight:500">Gardé</b><p style="margin:6px 0 14px">Fiche, réglages, codes, liens et QR, templates photobooth${r.ogm ? ", message d'accueil du livre d'or" : ""}. Les copies du photobooth sur ton Mac ne sont pas touchées.</p>
        <p style="margin:0 0 14px">Si tu veux garder des photos, sauvegarde-les avant. Les fichiers partent à la corbeille de ton Drive, que Google efface au bout de 30 jours ; le reste ne se récupère pas.</p>
        <label class="f" for="vidOk">Pour confirmer, écris VIDER</label><input id="vidOk" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" style="font-size:16px">
        <button class="btn" id="vidGo" disabled style="width:100%;min-height:48px;margin-top:12px;background:#b3261e;border-color:#b3261e;color:#fff;white-space:normal;height:auto;padding:10px 16px">Vider « ${E.esc(f.titre || r.nom || "cette galerie")} »</button>`;
      const i = c.querySelector("#vidOk"), b = c.querySelector("#vidGo"); i.oninput = () => { b.disabled = i.value.trim().toUpperCase() !== "VIDER"; };
      b.onclick = () => { if(!b.disabled) vider(r); }; }

    /* 2. par passages : le script s'arrête avant sa limite de temps, la page relance tant qu'il en reste */
    async function vider(r){ if(occupe) return; occupe = true; const total = r.n; let reste = total, rates = 0;
      c.innerHTML = titre(r) + `<p id="vidEt" style="margin:0 0 8px" aria-live="polite">Suppression en cours…</p><div class="pbar"><i id="vidB" style="width:0%"></i></div><small style="display:block;color:var(--soft);margin-top:10px">Laisse cette page ouverte.</small>`;
      const quitte = e => { e.preventDefault(); e.returnValue = ""; }; addEventListener("beforeunload", quitte);
      try{
        for(let debut = true; reste > 0 && rates < 3; ){ let x;
          try{ x = await api({ op: "go", conf: "VIDER", debut, n: total }); }catch(e){ if(++rates >= 3) throw e; await pause(1500 * rates); continue; }
          if(x.error === "change"){ occupe = false; return montre(x, rates ? "La connexion a coupé en route : voici ce qui reste." : "Le contenu a changé depuis l'affichage. Rien n'a été supprimé : vérifie le nouveau compte."); }
          debut = false; reste = x.reste; if(x.fait) rates = 0; else if(reste){ rates++; await pause(1500 * rates); }
          c.querySelector("#vidB").style.width = Math.round(100 * Math.max(0, total - reste) / Math.max(1, total)) + "%"; c.querySelector("#vidEt").textContent = reste ? `Encore ${reste} fichier${reste > 1 ? "s" : ""}…` : "Remise à zéro des compteurs…"; }
        const fin = await api({ op: "fin", conf: "VIDER", n: Math.max(0, total - reste) }); reste = fin.reste;
        c.innerHTML = titre(r) + (reste ? `<p style="margin:0 0 12px;color:var(--warn)">Il reste ${reste} fichier${reste > 1 ? "s" : ""} : Drive a refusé la suppression, ou une photo vient d'arriver.</p><button class="btn" data-re="1">Voir ce qui reste</button>`
          : `<p style="margin:0 0 12px">✓ Galerie vidée : ${nb(total, "fichier", "fichiers") || "les compteurs sont remis à zéro"}${total ? " à la corbeille de ton Drive" : ""}.</p><div class="row"><a class="btn" href="/album/?g=${encodeURIComponent(E.G)}" target="_blank" rel="noopener">Ouvrir la galerie</a><a class="btn" href="https://drive.google.com/drive/trash" target="_blank" rel="noopener">Corbeille du Drive</a></div>`);
        const b = c.querySelector("[data-re]"); if(b) b.onclick = voir;
      }catch(e){ erreur("Arrêté en route (" + e.message + "). Ce qui est déjà parti est à la corbeille ; tu peux reprendre.", voir); }
      finally{ occupe = false; removeEventListener("beforeunload", quitte); } }
    voir();
  }
  return { view };
})();
