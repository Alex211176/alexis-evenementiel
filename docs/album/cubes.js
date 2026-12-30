/* 📦 Cubes photos (Alexis seul) : retrouve dans l'album les photos prises dans le cube, les découpe et compose le mur.
   Chargé à la demande depuis « Gérer l'album » ; parle à la galerie par window.ALB. Tout se calcule sur l'appareil ; rien n'est ajouté à l'album sans le bouton. */
import * as M from "./cubes-moteur.js?v=2";
const A = window.ALB, esc = A.escD, s_ = n => n > 1 ? "s" : "", DOSSIER = "Cubes photos", APERCU = 240, MAXPX = 16e6;   // 16 millions de pixels : la limite d'une image sur iPhone
const pause = () => new Promise(r => setTimeout(r));
async function lit(id, w){   // pixels d'une photo de l'album, à la largeur demandée
  let e; for(let k = 0; k < 3; k++) try{ const r = await fetch(A.thumb(id, w)); if(!r.ok) throw new Error("photo"); const bm = await createImageBitmap(await r.blob()), z = Math.min(1, w / Math.max(bm.width, bm.height)), c = document.createElement("canvas");
    c.width = Math.round(bm.width * z); c.height = Math.round(bm.height * z); const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(bm, 0, 0, c.width, c.height); bm.close && bm.close(); return g.getImageData(0, 0, c.width, c.height); }catch(x){ e = x; await new Promise(r => setTimeout(r, 700 * (k + 1))); }
  throw e;
}
const VU = new Map();   // photo → résultat du repérage : rouvrir l'écran ne recommence pas
const vignette = t => { const c = document.createElement("canvas"); c.width = c.height = t.width; c.getContext("2d").putImageData(t, 0, 0); return c; };

export async function ouvrir(){
  if(A.BO.role !== "admin" || document.getElementById("cbP")) return;
  const m = document.createElement("div"); m.className = "bom"; m.id = "cbP"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", "Cubes photos");
  m.innerHTML = `<style>@font-face{font-family:"Carte titre";src:url(/album/polices/carte-titre.woff2) format("woff2");font-weight:600;font-display:swap}@font-face{font-family:"Carte texte";src:url(/album/polices/carte-texte.woff2) format("woff2");font-weight:400;font-display:swap}
    #cbP form{width:min(760px,100%)}#cbP .g{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px}#cbP .c{position:relative;border:0;padding:0;background:none;border-radius:8px;overflow:hidden;aspect-ratio:1;cursor:pointer}
    #cbP .c canvas{width:100%;height:100%;display:block}#cbP .c[aria-pressed=false] canvas{opacity:.28}#cbP .c i{position:absolute;right:5px;top:5px;width:28px;height:28px;border-radius:50%;background:#fff;color:#111;font:600 16px/28px system-ui;text-align:center;font-style:normal;box-shadow:0 1px 5px #0008}#cbP .c[aria-pressed=false] i{opacity:.75}
    #cbP input[type=text],#cbP select{width:100%;box-sizing:border-box;font:inherit;font-size:16px;min-height:44px;padding:8px 12px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:inherit}#cbP label{display:grid;gap:4px;font-size:14px}#cbP .o{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}#cbP .v canvas{width:100%;height:auto;display:block;border-radius:8px}#cbP p{margin:0;font-size:14px}#cbP .row{flex-wrap:wrap}</style>
    <form><h3>📦 Cubes photos</h3><p style="opacity:.8">🔒 Visible par toi seul.</p><p data-st role="status">Recherche des photos prises dans le cube…</p><div data-z style="display:grid;gap:14px"></div><div class="row"><button type="button" class="btn" data-x>Fermer</button></div></form>`;
  const f = m.querySelector("form"), Z = f.querySelector("[data-z]"), st = t => { f.querySelector("[data-st]").textContent = t; }; let occupe = false; f.onsubmit = e => e.preventDefault(); document.body.appendChild(m);
  const ferme = () => { if(occupe && !confirm("L'image est en cours de fabrication. Fermer quand même ?")) return; m.remove(); document.removeEventListener("keydown", touche, true); };
  const touche = e => { if(!m.isConnected) return; e.stopPropagation(); if(e.key === "Escape") ferme(); }; document.addEventListener("keydown", touche, true); m.addEventListener("click", e => { if(e.target.closest("[data-x]")) ferme(); });

  /* 1. repérage, trois photos à la fois ; l'onglet des murs déjà faits et le Best of (des copies) sont laissés de côté */
  /* photobooth : le montage avec cadre (pb, orig) est écarté, sa prise d'origine sans cadre est dans « Photobooth (originaux) » ; versions IA et noir et blanc : mêmes photos, écartées aussi */
  const desc = p => { try{ return JSON.parse(p.description || "{}") || {}; }catch(e){ return {}; } }, tous = A.styleSets().filter(x => x.name !== DOSSIER && !/^photobooth\s+ia$/i.test(x.name)), coul = tous.filter(x => !/^n(oir)?\s*(&|et)?\s*b(lanc)?\b/i.test(x.name));
  const vus = new Set(), L = (coul.length ? coul : tous).flatMap(x => x.photos).filter(p => { const d = desc(p); if(vus.has(p.id) || A.gedInfo(p).copieDe || (d.pb && d.orig) || d.pbia || /photobooth-\d{10,}\.jpe?g$/i.test(p.name)) return false; vus.add(p.id); return true; }), file = L.slice(); let n = 0, rate = 0;
  const un = async () => { while(file.length && m.isConnected){ const p = file.shift(); if(!VU.has(p.id)) try{ const im = await lit(p.id, 960), r = M.trouve(im); VU.set(p.id, r ? { p, ...r, brut: M.decoupe(im, r.q, APERCU), on: r.sur } : null); await pause(); }catch(e){ rate++; console.warn("cube", p.name, e); }
    n++; st(`Recherche des photos prises dans le cube… ${n} sur ${L.length}`); } };
  await Promise.all([un(), un(), un()]); if(!m.isConnected) return;
  const C = L.map(p => VU.get(p.id)).filter(Boolean).sort((a, b) => b.sur - a.sur || a.p.name.localeCompare(b.p.name, "fr", { numeric: true })), illis = rate ? ` ${rate} photo${s_(rate)} n'${rate > 1 ? "ont" : "a"} pas pu être lue${s_(rate)} : rouvre cet écran pour réessayer.` : "";
  if(!C.length){ st(`Aucune photo prise dans le cube n'a été trouvée parmi ${L.length} photo${s_(L.length)}.` + illis); return; }
  const doute = C.filter(c => !c.sur).length;
  st(`${C.length} photo${s_(C.length)} trouvée${s_(C.length)}.${doute ? ` ${doute} à confirmer (décochée${s_(doute)}).` : ""} Touche une photo pour l'enlever ou la remettre.` + illis);

  /* 2. réglages et aperçu */
  const T = (document.getElementById("title") || {}).textContent || "";
  Z.innerHTML = `<div class="g"></div><div class="v"></div><div class="o"><label>Titre au centre<input type="text" data-o="titre" maxlength="60" value="${esc(T)}" placeholder="Vide : pas de titre"></label><label>Sous le titre<input type="text" data-o="sous" maxlength="60" placeholder="Une date, un lieu…"></label>
    <label>Format<select data-o="format"><option value="libre">Automatique</option><option value="carre">Carré</option><option value="p32">Tirage couché (10x15)</option><option value="p23">Tirage debout (10x15)</option><option value="a4l">A4 couché</option><option value="a4p">A4 debout</option><option value="ecran">Écran 16/9</option></select></label>
    <label>Cases libres<select data-o="libres"><option value="vide">Cube vide</option><option value="mot">Cube avec un mot</option><option value="noir">Rien (fond noir)</option></select></label><label data-m hidden style="grid-column:1/-1">Mots des cases libres, séparés par des virgules<input type="text" data-o="mots" maxlength="200" placeholder="Merci, Quelle soirée"></label></div>
    <p data-i></p><div class="row"><button type="button" class="btn" data-d>⤓ Télécharger</button><button type="button" class="btn" data-a>＋ Ajouter à l'album</button></div><p data-f role="status"></p>`;
  const G = Z.querySelector(".g"), V = Z.querySelector(".v"), val = k => Z.querySelector(`[data-o=${k}]`).value.trim(), dit = t => { Z.querySelector("[data-f]").textContent = t; }, choix = () => C.filter(c => c.on);
  const opts = () => ({ titre: val("titre"), sous: val("sous"), libres: val("libres"), mots: val("mots").split(",").map(x => x.trim()).filter(Boolean) });
  const forme = n => { const a = Z.querySelector("[data-o=format]").value, P = M.plan(n, { format: a, titre: val("titre") ? "auto" : "non" }), r = M.FORMATS[a]; return { P, r }; };
  /* un format imposé (tirage, écran) : le mur est centré sur un fond noir aux bonnes proportions */
  const cadre = (c, r) => { if(!r || Math.abs(c.width / c.height - r) < .01) return c; const w = Math.max(c.width, Math.round(c.height * r)), h = Math.max(c.height, Math.round(c.width / r)), k = Math.min(1, Math.sqrt(MAXPX / (w * h))), o = document.createElement("canvas"); o.width = w * k; o.height = h * k; const g = o.getContext("2d"); g.fillStyle = "#0a0908"; g.fillRect(0, 0, o.width, o.height); g.drawImage(c, (w - c.width) / 2 * k, (h - c.height) / 2 * k, c.width * k, c.height * k); return o; };
  const teintes = S => { const t = S.map(c => c.t || (c.t = M.teinteCadre(c.brut))), cb = M.mediane(t); return t.map(x => M.gains(x, cb)); };
  try{ await Promise.all([document.fonts.load('600 40px "Carte titre"'), document.fonts.load('400 40px "Carte texte"')]); }catch(e){}
  let cl = "";
  const apercu = () => { const S = choix(); Z.querySelector("[data-m]").hidden = val("libres") !== "mot"; Z.querySelectorAll("[data-d],[data-a]").forEach(b => { b.disabled = occupe || !S.length; }); if(!S.length){ V.replaceChildren(); Z.querySelector("[data-i]").textContent = "Aucune photo choisie."; return; }
    const g = teintes(S), k = S.map(c => c.p.id).join(); if(k !== cl){ S.forEach((c, i) => { c.vue = M.teinter(c.brut, g[i]); }); cl = k; }
    const { P, r } = forme(S.length), lib = P.cells.filter(z => z.t === "vide").length; V.replaceChildren(cadre(M.mur(S.map(c => c.vue), P, opts()), r));
    Z.querySelector("[data-i]").textContent = `${S.length} photo${s_(S.length)}, ${P.c} colonnes et ${P.r} rangées, ${lib ? lib + " case" + s_(lib) + " libre" + s_(lib) : "aucune case libre"}.`; };
  C.forEach(c => { const b = document.createElement("button"), i = document.createElement("i"); b.type = "button"; b.className = "c"; const maj = () => { b.setAttribute("aria-pressed", String(c.on)); i.textContent = c.on ? "✓" : "＋"; }; b.setAttribute("aria-label", "Photo " + c.p.name); b.append(vignette(c.brut), i); maj(); b.onclick = () => { if(occupe) return; c.on = !c.on; maj(); apercu(); }; G.appendChild(b); });
  let tm; Z.querySelectorAll("[data-o]").forEach(x => x.addEventListener("input", () => { clearTimeout(tm); tm = setTimeout(apercu, x.tagName === "SELECT" ? 0 : 350); })); apercu();

  /* 3. image finale : on relit chaque photo en grand, une par une */
  const finale = async () => { const S = choix(), g = teintes(S), { P, r } = forme(S.length), o = opts(), cote = Math.min(1200, Math.floor(Math.sqrt(MAXPX / ((P.c + .1) * (P.r + .1))))), out = [];
    for(let i = 0; i < S.length; i++){ if(!m.isConnected) throw new Error("fermé"); dit(`Fabrication en haute définition… photo ${i + 1} sur ${S.length}`); out.push(M.decoupe(await lit(S[i].p.id, cote > 500 ? 2560 : 1600), S[i].q, cote, g[i])); await pause(); }
    const c = cadre(M.mur(out, P, o), r); let b; for(const q of [.92, .85, .75]){ b = await new Promise(x => c.toBlob(x, "image/jpeg", q)); if(!b) throw new Error("mémoire insuffisante sur cet appareil"); if(b.size < 9e6) break; } return b; };
  const nom = () => { const d = new Date(), z = x => String(x).padStart(2, "0"); return `Mur de cubes ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}h${z(d.getMinutes())}m${z(d.getSeconds())}.jpg`; };
  const lance = async fn => { if(occupe) return; occupe = true; f.querySelectorAll("[data-o]").forEach(x => { x.disabled = true; }); apercu(); try{ await fn(await finale()); }catch(e){ console.error(e); dit("Ça n'a pas marché (" + (e.message || e) + "). Rien n'a été ajouté : tu peux réessayer."); } occupe = false; f.querySelectorAll("[data-o]").forEach(x => { x.disabled = false; }); apercu(); };
  Z.querySelector("[data-d]").onclick = () => lance(async b => { const a = document.createElement("a"), u = URL.createObjectURL(b); a.href = u; a.download = nom(); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4); dit("✓ Image prête, dans tes téléchargements."); });
  Z.querySelector("[data-a]").onclick = () => { if(!confirm("Ajouter ce mur à l'album ? Il sera visible par les clients et les invités, dans l'onglet « " + DOSSIER + " ».")) return;
    lance(async b => { dit("Envoi dans l'album…"); const data = await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1]); r.onerror = ko; r.readAsDataURL(b); }), j = await A.boCall({ action: "putfiles", pw: A.BO.pw, folderName: DOSSIER, items: [{ name: nom(), data }] }); if(!j.ok) throw new Error(j.error || "refus"); dit(`✓ Ajouté dans l'onglet « ${DOSSIER} ». Recharge la page pour le voir.`); }); };
}
