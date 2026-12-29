/* 🎟 Carte QR des invités, la même partout (galerie, QR en grand, écran en direct, révélation, affiche) : le texte, le QR, le nom et la date de l'événement.
   Modèle validé par Alexis : carte blanche à découper (54 × 62 mm). Pour changer le texte partout : texte() ci-dessous.
   « journée » ou « soirée » selon la fiche de l'événement (deviner()).
   Balises propres à la carte (cq-…) : les styles header, footer… des pages ne la déforment pas. Tout est proportionnel à la largeur de la carte ; les polices sont hébergées ici pour que l'écran en direct les garde hors ligne. */
window.CARTEQR = (() => {
  const API = "https://script.google.com/macros/s/AKfycbx4f9TCyf_5gSg3_CD9DtFMX45YSn1AqL-1Uu4kjCdcNURv4-fl-LacbxgfHDmk6XFePQ/exec";
  const texte = mot => `Votre ${mot}\nest cachée ici\u00a0!!!`, TEXTES = ["journée", "soirée"].map(texte);
  /* journée ou soirée ? Dans l'ordre : le nom de l'événement s'il le dit, l'heure de début (questionnaire et déroulé ; avant 17 h = journée),
     le créneau du code événement s'il a été réglé (12 h → 8 h est la valeur par défaut : elle ne dit rien), le type de fête, sinon soirée. */
  const SOIR = /soir[ée]e|\bnuit\b|sylvestre|r[ée]veillon|\bbal\b|\bgala\b|d[îi]ner|\bsoir\b/i, JOUR = /journ[ée]e|d[ée]jeuner|brunch|\bmidi\b|matin|go[ûu]ter|kermesse/i,
    JOUR2 = /repas|mariage|bapt[êe]me|c[ée]r[ée]monie|communion|marathon/i, LIMITE = 17 * 60;
  const mn = v => { const m = String(v || "").match(/^(?:J([+-]\d)\s+)?(\d{1,2})[:h](\d{2})/); if(!m) return null; const n = +m[2] * 60 + +m[3]; return m[1] != null ? n + m[1] * 1440 : n < 480 ? n + 1440 : n; };   // avant 8 h sans jour = la nuit suivante (comme le déroulé)
  const debut = j => { const R = j.rep || {}, H = [R.vh_deb, R.entree_h, R.table_h, R.bal_h].concat(["mairie", "eglise", "laique"].map(k => R[k] === "Oui" ? R[k + "_h"] : ""));
    (((j.jeux || {}).musique || {}).moments || []).forEach(m => { if(!/^(install|prepa|couple|groupe)$/.test(m.lien || "") && !/install|montage|balance|pr[ée]parat/i.test(m.l || "")) H.push(m.h); });
    const N = H.map(mn).filter(n => n != null && n >= 0); return N.length ? Math.min(...N) : null; };   // sans l'installation ni les préparatifs
  const deviner = (nom, j, evt) => { const f = (j || {}).fiche || {}, t = (nom || "") + " " + (f.titre || "");
    if(SOIR.test(t)) return "soirée"; if(JOUR.test(t)) return "journée";
    const d = j ? debut(j) : null; if(d != null) return d < LIMITE ? "journée" : "soirée";
    if(evt && evt.from && evt.to){ const h = x => new Date(x).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }), a = h(evt.from), b = h(evt.to); if(a + b !== "12:0008:00") return mn("J+0 " + a) < LIMITE ? "journée" : "soirée"; }
    return JOUR2.test(t + " " + (f.type || "")) ? "journée" : "soirée"; };
  /* mot(album, nom) : tout de suite (dernière réponse gardée, sinon d'après le nom). moment(album, mot de passe, nom) : relit la fiche (Alexis connecté sur cet appareil), garde la réponse pour le hors ligne. */
  const cle = a => "carte:mot:" + a, garde = a => { try{ return localStorage.getItem(cle(a)) || ""; }catch(e){ return ""; } };
  const mot = (album, nom) => garde(album) || deviner(nom);
  const moment = async (album, pw, nom) => { if(!pw){ try{ pw = localStorage.getItem("bo_admin") || ""; }catch(e){} } if(!pw) return mot(album, nom);
    const lis = action => fetch(API, { method: "POST", body: JSON.stringify({ action, album, pw }) }).then(r => r.json());
    try{ const [j, e] = await Promise.all([lis("espget"), lis("evtget").catch(() => ({}))]); if(!j.ok) return mot(album, nom);
      const m = deviner(nom, j, e.evt); try{ localStorage.setItem(cle(album), m); }catch(err){} return m; }catch(e){ return mot(album, nom); } };
  const esc = s => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const st = document.createElement("style");
  st.textContent = `@font-face{font-family:"Carte titre";src:url(/album/polices/carte-titre.woff2) format("woff2");font-weight:600;font-display:swap}
@font-face{font-family:"Carte texte";src:url(/album/polices/carte-texte.woff2) format("woff2");font-weight:400;font-display:swap}
.cqr{display:block;box-sizing:border-box;width:100%;container-type:inline-size;background:#fff;color:#111;text-align:center}
.cqr cq-carte{display:flex;flex-direction:column;align-items:center;padding:4.5cqw 3cqw 5cqw}
.cqr cq-haut{display:block;font:600 12.4cqw/.95 "Carte titre","Cormorant Garamond",Georgia,serif;white-space:pre-line;letter-spacing:0}
.cqr cq-code{display:block;width:77.8cqw;aspect-ratio:1;margin:0;background:#fff}
.cqr cq-code svg{display:block;width:100%;height:100%}
.cqr cq-bas{display:block;font:400 4.55cqw/1.3 "Carte texte",Jost,system-ui,sans-serif;color:#8a6414;max-width:94cqw;text-wrap:balance;letter-spacing:0}`;
  document.head.appendChild(st);
  /* mode « Alphanumeric » pour les liens courts en majuscules (QR plus simple, lisible de plus loin) ; marge blanche de 3 modules comprise */
  const svg = (texte, court) => { const q = qrcode(0, "M"); q.addData(texte, court ? "Alphanumeric" : "Byte"); q.make(); return q.createSvgTag({ cellSize: 4, margin: 12, scalable: true }); };
  const pied = (titre, date) => [titre, date].filter(Boolean).join(" · ");
  const html = (qr, bas, haut) => `<section class="cqr"><cq-carte><cq-haut>${esc(haut)}</cq-haut><cq-code role="img" aria-label="QR code de la page des invités">${qr}</cq-code><cq-bas>${esc(bas)}</cq-bas></cq-carte></section>`;
  return { texte, TEXTES, deviner, mot, moment, svg, pied, html };
})();
