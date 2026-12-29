/* 💌 Courrier aux clients (Alexis seul) : rédige le message qui présente la galerie, d'après ce que ces clients y voient vraiment.
   Chargé à la demande depuis « Gérer l'album » ; parle à la galerie par window.ALB et au panier par window.TIR. Rien n'est envoyé tout seul. */
const A = window.ALB, esc = A.escD, s_ = n => n > 1 ? "s" : "", TROU = "[code à compléter]";
const cite = l => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " et " + l[l.length - 1];
const frDate = d => d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/* « Mariage Céline et Virgile », « 40 ans d'Audrey » → les prénoms ; vide si ce n'en est pas (soirée, société…) : on dira « Bonjour » */
export function prenoms(t){
  const n = String(t || "").replace(/\s+/g, " ").trim().replace(/^(?:les\s+|le\s+|la\s+)?(?:(?:mariage|anniversaire|bapt[êe]me|\d+\s*ans|no?ces d[e']\s*\S+|f[êe]te|photos)\s*(?:de la |de l['’]|des |de |du |d['’])?)+/i, "").trim();
  return n.length < 50 && /^\p{Lu}[\p{L}'’.-]*(?:(?:\s*(?:,|&|\+)\s*|\s+et\s+|\s+)\p{Lu}[\p{L}'’.-]*)*$/u.test(n) && !/^(soir[ée]e|gala|festival|soci[ée]t[ée]|mairie|association|comit[ée]|bal|repas|f[êe]te|ev[ée]nement)\b/i.test(n) ? n : "";
}

/* une ligne par onglet non vide, dans l'ordre de la galerie ; un onglet au nom inconnu est cité tel quel */
function lignes(S){
  const L = [], nom = x => `« ${x.name} »`, plein = S.filter(x => !x.mine && !x.moi && (x.chat || x.act || (x.photos && x.photos.length) || (x.best && x.audioFavs && x.audioFavs.length)));
  const pris = new Set(), prend = f => { const l = plein.filter(x => !pris.has(x) && f(x)); l.forEach(x => pris.add(x)); return l; };
  const best = prend(x => x.best), raw = prend(x => x.raw), chat = prend(x => x.chat), act = prend(x => x.act), pbo = prend(x => x.pbo), ged = prend(x => x.gedit), inv = prend(x => x.guest), audio = prend(x => x.audio), vid = prend(x => x.video), defis = prend(x => x.defis), port = prend(x => x.portraits);
  const booth = prend(x => /^photobooth/i.test(x.name)), nb = prend(x => /^n(oir)?\s*(&|et)?\s*b(lanc)?$/i.test(x.name)), coul = prend(x => /^(couleurs?|photos?|photos (en )?couleurs?)$/i.test(x.name)), autres = prend(() => true);
  const nPh = l => l.reduce((a, x) => a + x.photos.length, 0);
  if(best.length) L.push("★ le Best of, ma sélection de vos plus beaux moments");
  if(coul.length && nb.length) L.push(`📷 toutes les photos en couleur, ${nPh(nb) < nPh(coul) * .9 ? "et une sélection en noir et blanc" : "et leur version en noir et blanc"}`);
  else if(coul.length) L.push("📷 toutes les photos"); else if(nb.length) L.push("📷 les photos en noir et blanc");
  autres.forEach(x => L.push(`📁 l'onglet ${nom(x)}`));
  if(booth.length) L.push("📸 les photos du photobooth" + (pbo.length ? ", et les originaux sans le cadre" : "")); else if(pbo.length) L.push("📸 les photos originales du photobooth, sans cadre");
  if(defis.length) L.push("🎯 les défis photo relevés par vos invités");
  if(port.length) L.push("🎨 les portraits-robots dessinés par vos invités");
  if(inv.length) L.push(`📲 ${inv.some(x => x.video) ? inv.some(x => !x.video) ? "les photos et les vidéos" : "les vidéos" : "les photos"} de vos invités, dans ${cite(inv.map(nom))}`);
  if(ged.length) L.push("✎ les retouches faites par vos invités, toujours en copie");
  if(vid.length) L.push("🎬 " + (vid.length > 1 ? "les vidéos : " + cite(vid.map(nom)) : /^vid[ée]os?$/i.test(vid[0].name) ? "les vidéos" : `les vidéos, dans l'onglet ${nom(vid[0])}`));
  if(audio.length) L.push("🎙 le livre d'or audio, avec les messages vocaux de vos invités");
  if(chat.length) L.push(A.chatOff() ? "💬 le chat de l'événement, à relire" : "💬 le chat de l'événement, pour échanger avec vos invités");
  const photos = plein.some(x => !x.raw && !x.audio && !x.video && x.photos && x.photos.length);
  if(photos){ L.push("🙂 « Où j'apparais » : un selfie, et la galerie retrouve les photos où l'on vous voit"); L.push("♥ des cœurs et des commentaires à laisser sur vos photos préférées" + (act.length ? ", et l'onglet « Activité » pour suivre ceux de vos proches" : "")); }
  return { L, best: !!best.length, raw: raw[0], photos: !!photos, vide: plein.every(x => x.chat || x.act) };
}

/* t = panier.js (TIR.courrier) : ouvert, codes à saisir, tirages offerts restants, tarif et envoi postal tels que les clients les verront */
function tirages(t){
  if(!t || !t.on) return "";
  const c = t.codes, P = [];
  if(c.length) P.push(`🎁 Je vous offre ${c.length > 1 ? "des tirages" : `${c[0].n} tirage${s_(c[0].n)}`} photo 4x6 (10x15 cm) ! Connectez-vous avec votre code d'accès, touchez « Mes tirages », puis saisissez ${c.length > 1 ? "ces codes promo" : "ce code promo"} :\n${c.map(p => `👉 ${p.c}${c.length > 1 ? ` (${p.n} tirage${s_(p.n)} offert${s_(p.n)})` : ""}`).join("\n")}\nIl ne vous reste qu'à choisir vos photos avec le chariot 🛒, et je les imprime pour vous.`);
  if(t.reste) P.push(`🎁 Il vous reste ${t.reste} tirage${s_(t.reste)} photo 4x6 (10x15 cm) offert${s_(t.reste)} : connectez-vous, choisissez vos photos avec le chariot 🛒, puis envoyez-moi votre commande depuis « Mes tirages ».`);
  if(!P.length){ if(t.stop) return ""; P.push("🛒 Envie de vraies photos à encadrer ou à offrir ? Connectez-vous avec votre code, choisissez-les avec le chariot, puis envoyez-moi votre commande depuis « Mes tirages » : je les imprime en 4x6 (10x15 cm)."); }
  if(t.tarif && !t.stop) P.push((c.length || t.reste ? "Vous en voulez davantage ? " : "") + t.tarif);
  if(t.poste) P.push(t.main ? "Je vous les remets en main propre, ou je vous les envoie par la poste." : "Je vous les envoie par la poste.");
  return P.join("\n");
}

export function rediger({ onglets, noms, code, retouche, fin, tir, lien }){
  const o = lignes(onglets), n = prenoms(noms), T = [], C = [];
  T.push(n ? `Coucou ${n} !` : "Bonjour !");
  T.push("Ça y est, votre galerie est prête 🎉 J'ai pris beaucoup de plaisir à revivre ces beaux moments en images.");
  T.push(`👉 Votre galerie : ${lien}\n🔑 Votre code : ${code || TROU}`);
  if(o.L.length) T.push("Vous y trouverez :\n" + o.L.join("\n"));
  if(o.photos){
    C.push(o.best ? "★ ajouter des photos au Best of, ou en retirer" : "★ créer votre Best of en touchant l'étoile de vos photos préférées");
    C.push("🔎 retrouver les photos oubliées d'une personne, à partir d'une seule photo d'elle");
    if(retouche) C.push("🪄 retoucher vos photos directement dans la galerie");
    C.push("🔒 masquer une photo aux visiteurs");
    T.push("En vous connectant avec votre code (« 🔑 Espace organisateurs »), vous pouvez aussi :\n" + C.join("\n"));
  }
  if(o.raw) T.push(`🎞 Et un cadeau auquel je tiens : vos négatifs numériques. Ce sont les fichiers d'origine, tels que sortis de mon appareil. C'est rare de les recevoir, et c'est précieux : vous pourrez faire retravailler vos photos en pleine qualité, même dans des années. Connectez-vous avec votre code pour voir l'onglet « ${o.raw.name} », qui vous est réservé, et téléchargez ceux que vous voulez garder.`);
  const t = tirages(tir); if(t) T.push(t);
  T.push("Vous pouvez partager le lien avec vos proches, mais gardez le code pour vous." + (fin && fin >= new Date() ? ` La galerie reste en ligne jusqu'au ${frDate(fin)} : pensez à tout sauvegarder avant cette date.` : ""));
  T.push("J'espère de tout cœur que vous apprécierez. Dites-moi vite ce que vous en pensez !");
  T.push("À très bientôt,\nAlexis");
  return { texte: T.join("\n\n"), vide: o.vide };
}

/* ce qu'Alexis doit savoir avant l'envoi (jamais dans le courrier) */
function alertes({ code, lu, fin, tir, vide }){
  const l = [];
  if(vide) l.push("La galerie n'a pas encore de photos.");
  if(!code) l.push(lu ? "Aucun mot de passe client n'est défini : enregistre-le dans « Réglages de l'album », ou complète le courrier." : "Le code des clients n'a pas pu être lu : complète-le dans le courrier.");
  if(!tir) l.push("Le panier de tirages n'a pas pu être lu : le courrier n'en parle pas.");
  else if(!tir.on) l.push(tir.codes.length ? `Le panier de tirages est fermé : le code promo ${cite(tir.codes.map(p => p.c))} n'est pas cité.` : "Le panier de tirages est fermé : le courrier n'en parle pas.");
  if(fin && fin < new Date()) l.push(`La période d'accès s'est terminée le ${frDate(fin)}.`);
  return l;
}

export async function ouvrir(){
  document.getElementById("coum")?.remove();
  const m = document.createElement("div"); m.className = "bom"; m.id = "coum"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", "Courrier aux clients");
  m.style.zIndex = 100001;
  m.innerHTML = `<form style="width:min(620px,100%)"><h3>Courrier aux clients</h3><p style="margin:0" data-i>Lecture de la galerie…</p><div class="row"><button type="button" class="btn" data-x>Fermer</button></div></form>`;
  const f = m.firstChild; f.onsubmit = e => e.preventDefault(); document.body.appendChild(m);
  let base = ""; const modifie = () => { const t = f.querySelector("textarea"); return t && t.value !== base; };
  const ferme = () => { if(modifie() && !confirm("Fermer sans garder tes modifications ?")) return; m.remove(); document.removeEventListener("keydown", touche, true); };
  const touche = e => { if(!m.isConnected) return; e.stopPropagation(); if(e.key === "Escape") ferme(); };
  document.addEventListener("keydown", touche, true); m.addEventListener("click", e => { if(e.target === m || e.target.closest("[data-x]")) ferme(); });

  const nul = () => null, [adm, qui, tir] = await Promise.all([A.boCall({ action: "adminget", pw: A.BO.pw }).then(j => j.ok ? j : null).catch(nul), A.boCall({ action: "parties" }).catch(nul),
    window.TIR && TIR.courrier ? TIR.courrier().catch(nul) : null, Promise.resolve(A.BO.rawsP).catch(nul)]);
  if(!m.isConnected) return;
  const d = { onglets: A.onglets(), noms: (qui && qui.fetes) || document.getElementById("title").textContent, code: adm ? adm.code : "", lu: !!adm, retouche: adm ? adm.edit : A.BO.coupleEdit, fin: A.valid(), tir,
    lien: "https://alexisevenementiel.fr/album/?g=" + encodeURIComponent(A.album) };
  const r = rediger(d), al = alertes({ ...d, vide: r.vide }); base = r.texte;
  f.innerHTML = `<h3>Courrier aux clients</h3><p style="margin:0;font-size:14px;opacity:.8">🔒 Visible par toi seul. Écrit d'après ce que ces clients voient dans leur galerie. Relis, modifie, puis envoie-le toi-même.</p>
    ${al.map(t => `<p style="margin:0;font-size:14px;border:1px solid #d9b45a;background:rgba(242,193,78,.14);border-radius:10px;padding:8px 12px">⚠️ ${esc(t)}</p>`).join("")}
    <textarea aria-label="Texte du courrier" style="font:inherit;font-size:16px;line-height:1.45;width:100%;height:52vh;box-sizing:border-box;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:none;color:inherit;resize:vertical"></textarea>
    <div class="row" style="flex-wrap:wrap"><button type="button" class="btn" data-r>↺ Texte d'origine</button>${navigator.share ? '<button type="button" class="btn" data-p>📤 Partager</button>' : ""}<button type="button" class="btn" data-c>Copier</button><button type="button" class="btn" data-x>Fermer</button></div>`;
  const ta = f.querySelector("textarea"), pret = () => !ta.value.includes(TROU) || confirm("Le code des clients n'est pas rempli. Continuer quand même ?"); ta.value = base;
  f.querySelector("[data-r]").onclick = () => { if(!modifie() || confirm("Effacer tes modifications ?")) ta.value = base; };
  const p = f.querySelector("[data-p]"); if(p) p.onclick = () => { if(pret()) navigator.share({ text: ta.value }).catch(() => {}); };
  const c = f.querySelector("[data-c]"); c.onclick = async () => { if(!pret()) return;
    try{ await navigator.clipboard.writeText(ta.value); }catch(e){ ta.focus(); ta.select(); if(!document.execCommand("copy")) return; }
    c.textContent = "✓ Copié"; setTimeout(() => { c.textContent = "Copier"; }, 2500); };
}
