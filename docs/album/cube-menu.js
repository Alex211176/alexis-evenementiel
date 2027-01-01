/* 📦 Un seul menu « Cube », pour le photobooth et la galerie : la même photo, prise dans le vrai cube ou les mains sur une planche, s'habille comme on change un fond.
     nature   le vrai cube, découpé et sans ses équerres (travail de cubes-moteur.js et cubes-equerres.js, fait par la page)
     virtuel  la personne détourée, installée dans une boîte dessinée (espace/cube.js pour le dessin, cube-virtuel.js pour la mise en place)
   Le format de l'image suit le nombre réel de photos, de 1 à 12.
   Habillages préparés par Alexis : petites images « cube-h-… » du dossier « _cubes » (voir cubes-reglage.js), le plus récent est celui proposé d'office. */
const cnv = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }), larg = x => x.naturalWidth || x.width, haut = x => x.naturalHeight || x.height;
export const MAX = 12;
/* dessin chargé seulement quand il sert ; l'ordre compte */
const script = (src, n) => window[n] ? 1 : new Promise((ok, ko) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); ko(new Error("réseau")); }; document.head.append(s); });
let ch = null; export const charge = () => ch || (ch = (async () => { await script("/album/cube-virtuel.js?v=2", "CUBEV"); await script("/espace/generer.js?v=6", "GENTPL"); await script("/espace/cube-motifs.js?v=1", "CUBEMOTIFS"); await script("/espace/cube.js?v=3", "CUBEVIRT"); CUBEVIRT.polices(); })().catch(e => { ch = null; throw e; }));
const police = async o => { const P = CUBEVIRT.POLICES[o.police]; await Promise.race([Promise.all([document.fonts.load(`${P.w} 40px '${P.f}'`, "Abc"), document.fonts.load("500 40px Montserrat", "A")]).catch(() => {}), new Promise(ok => setTimeout(ok, 2500))]); };

/* ---------- format : autant de carrés que de photos, sur un tirage 10x15 ; la place restante porte le titre ---------- */
export function format(n){ n = Math.max(1, Math.min(MAX, n)); const D = { W: 1200, H: 1800, n }, P = (x, y, bande) => ({ ...D, x, y, bande }), C = (x, y, bande) => ({ ...D, W: 1800, H: 1200, x, y, bande });
  return n === 1 ? P(1, 1, 600) : n === 2 ? C(2, 1, 300) : n === 3 ? C(3, 1, 600) : n === 4 ? P(2, 2, 600) : n < 7 ? P(2, 3, 0) : n < 10 ? P(3, 3, 600) : P(3, 4, 200); }

/* ---------- habillages ---------- */
/* L : ceux d'Alexis (réglages complets) ; puis les ambiances toutes prêtes. titre : celui de l'événement, écrit sur les parois */
export function styles(L, titre){ return [{ id: "nature", l: "Cube nature" }, ...(L || []).map((o, i) => ({ id: "a" + i, l: o.l || "Habillage " + (i + 1), o })), ...CUBEVIRT.AMBIANCES.map((a, i) => ({ id: "m" + i, l: a[0], o: CUBEVIRT.ambiance(i, titre) }))]; }
/* vignette d'un habillage : une boîte avec une silhouette */
export async function vignette(s, cote = 180){ await police(s.o); return CUBEVIRT.dessiner({ ...s.o, titre: "" }, { W: cote, H: cote, x: 1, y: 1, n: 1 }, false).c; }

/* ---------- une photo prête pour la boîte virtuelle ---------- */
/* q : bord du vrai cube quand il y en a un : on ne garde que lui et un peu autour (le décor et les passants sont loin) ; sans cube (planche), toute la photo */
export function cadrer(src, q){ if(!q) return src; const W = larg(src), H = haut(src), X = q.map(z => z[0] * W), Y = q.map(z => z[1] * H), c = Math.max(...X) - Math.min(...X), x0 = Math.max(0, Math.min(...X) - c * .05), x1 = Math.min(W, Math.max(...X) + c * .05), y0 = Math.max(0, Math.min(...Y) - c * .02), y1 = Math.min(H, Math.max(...Y) + c * .1), o = cnv(x1 - x0, y1 - y0); o.getContext("2d").drawImage(src, x0, y0, x1 - x0, y1 - y0, 0, 0, o.width, o.height); return o; }
const CODE = { nom: "#cv04071eceef0" };
/* p : { src, q, nat } ; nat : carré « nature » déjà découpé. Détourage gardé dans p.v ; impossible → la photo telle quelle au fond de la boîte */
export async function detoure(p, dit){ if(!p.v){ await charge(); p.v = cadrer(p.src, p.q); } return p.v._cv ? true : CUBEV.prepare(CODE, p.v, dit); }
const virtuelle = (P, o, F) => { const R = CUBEVIRT.dessiner(o, F, true), code = "#cv" + R.d.toString(16).padStart(3, "0") + Math.round(Math.min(1, o.ombre) * 15).toString(16) + (o.det === false ? 0 : 1) + o.fond.slice(1); return CUBEV.composer({ nom: code, slots: R.slots.slice(0, P.length) }, R.c, P.map(p => o.det !== false && p.v && p.v._cv ? p.v : p.nat || p.v || p.src)); };
/* une seule boîte carrée (case du mur de cubes de la galerie) ; sans photo : boîte vide */
export async function boite(p, o, cote){ await charge(); await police(o); const F = { W: cote, H: cote, x: 1, y: 1, n: 1 }; if(!p) return CUBEVIRT.dessiner(o, F, true).c; await detoure(p); return virtuelle([p], o, F); }

/* ---------- le montage ---------- */
/* P : photos { src, q, nat, v } ; s : habillage ; t : { titre, sous } ; M : cubes-moteur.js (nature seulement) */
export async function montage(P, s, t, M, dit){
  const F = format(P.length);
  if(s.o){ await charge(); await police(s.o); for(const p of P) await Promise.race([detoure(p, dit), new Promise(ok => setTimeout(ok, 30000))]); return virtuelle(P, s.o, F); }
  if(P.length === 1 && P[0].nat) return P[0].nat;   // une seule photo : le carré seul, comme avant
  const c = cnv(F.W, F.H), g = c.getContext("2d"), S = F.W / F.x, im = P.map(p => { const k = cnv(S, S), x = k.getContext("2d", { willReadFrequently: true }), a = p.nat || p.src, z = Math.min(larg(a), haut(a)); x.imageSmoothingQuality = "high"; x.drawImage(a, (larg(a) - z) / 2, (haut(a) - z) / 2, z, z, 0, 0, S, S); return x.getImageData(0, 0, S, S); });
  /* même lumière d'une photo à l'autre, même prises à des heures différentes */
  const vrais = P.map((p, i) => i).filter(i => P[i].nat), T = vrais.map(i => M.teinteCadre(im[i])), cible = T.length ? M.mediane(T) : null; vrais.forEach((i, k) => { im[i] = M.teinter(im[i], M.gains(T[k], cible)); });
  g.fillStyle = "#0a0908"; g.fillRect(0, 0, F.W, F.H); im.forEach((x, i) => g.putImageData(x, (i % F.x) * S, Math.floor(i / F.x) * S));
  const libres = F.x * F.y - P.length; if(libres && vrais.length){ const v = M.cubeVide(vrais.map(i => im[i])), b = cnv(S, S); b.getContext("2d").putImageData(v, 0, 0); for(let i = P.length; i < F.x * F.y; i++) g.drawImage(b, (i % F.x) * S, Math.floor(i / F.x) * S); }
  await Promise.all([document.fonts.load('italic 500 40px Cormorant', "A"), document.fonts.load("300 40px Jost", "A")]).catch(() => {});
  const ecrit = (x, y, w, h) => { let px = h * (t.sous ? .36 : .44); const f = p => `italic 500 ${p}px Cormorant, Georgia, serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#f2dfc0"; const mots = String(t.titre || "").split(/\s+/).filter(Boolean); if(!mots.length) return;
    let L = [mots.join(" ")]; const mes = () => { g.font = f(100); return Math.max(...L.map(l => g.measureText(l).width)); }; if(w / h < 1.6 && mots.length > 1){ const m = L[0].length / 2; let a = ""; L = ["", ""]; mots.forEach(k => { if(!L[1] && (a + k).length <= m + 2) L[0] = a = (a + " " + k).trim(); else L[1] = (L[1] + " " + k).trim(); }); L = L.filter(Boolean); }
    px = Math.min(px, w / mes() * 100, h * (t.sous ? .7 : .9) / L.length / 1.1); g.font = f(px); const hT = L.length * px * 1.05, hS = t.sous ? px * .5 : 0; let yy = y + h / 2 - (hT + hS) / 2; L.forEach(l => { g.fillText(l, x + w / 2, yy + px * .55); yy += px * 1.05; }); if(t.sous){ let q = Math.max(px * .32, F.W * .02); g.font = `300 ${q}px Jost, system-ui, sans-serif`; const l = g.measureText(t.sous).width; if(l > w){ q *= w / l; g.font = `300 ${q}px Jost, system-ui, sans-serif`; } g.fillText(t.sous, x + w / 2, yy + hS * .6); } };
  if(F.bande) ecrit(F.W * .08, F.H - F.bande + F.bande * .1, F.W * .84, F.bande * .8); else if(libres){ const i = P.length; ecrit((i % F.x) * S + S * .2, Math.floor(i / F.x) * S + S * .2, S * .6, S * .6); }
  return c; }

/* ---------- le montage se souvient de ses photos, pour le rouvrir plus tard depuis n'importe quel appareil ----------
   « cm-<heure>-<écart>-… » en base 36 : heures des prises (leurs noms de fichier). Écrit avec le montage dans sa description (80 caractères au plus). */
export const noter = L => { L = [...new Set(L)].sort((a, b) => a - b); let p = 0; return "cm-" + L.map(v => { const x = (v - p).toString(36); p = v; return x; }).join("-"); };
export const relire = s => { const m = /^cm-([0-9a-z]+(?:-[0-9a-z]+)*)$/.exec(s || ""); let p = 0; return m ? m[1].split("-").map(x => p += parseInt(x, 36)) : null; };

/* ---------- les photos déjà prises pendant l'événement ---------- */
/* « a- » : prise sur un appareil d'Alexis ; celles des téléphones des invités ne sont pas partagées */
const PRISE = /(?:^|[\s-])a-(?:cube|planche)-booth-(\d{12,})\.jpe?g$/i;
/* lecture du dossier public de l'album : prises faites en mode cube, et montages qui savent de quelles photos ils sont faits. Les plus récents d'abord. */
export async function dejaPrises(album, cle){
  const api = async (q, f) => { const r = await fetch("https://www.googleapis.com/drive/v3/files?" + new URLSearchParams({ q, fields: `files(${f})`, pageSize: "1000", orderBy: "createdTime desc", key: cle, supportsAllDrives: "true", includeItemsFromAllDrives: "true" })); if(!r.ok) throw new Error("réseau"); return (await r.json()).files || []; };
  const D = await api(`'${album}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`, "id,name"), d = n => D.find(x => x.name.trim().toLowerCase() === n), po = d("photobooth (originaux)"), pb = d("photobooth");
  const [A, B] = await Promise.all([po ? api(`'${po.id}' in parents and trashed=false`, "id,name") : [], pb ? api(`'${pb.id}' in parents and trashed=false`, "id,name,description") : []]);
  const photos = new Map(); A.forEach(f => { const m = PRISE.exec(f.name); if(m) photos.set(+m[1], f.id); });
  const montages = B.map(f => { let x = {}; try{ x = JSON.parse(f.description || "{}") || {}; }catch(e){} return { id: f.id, L: relire(x.orig), le: +(/(\d{12,})\.jpe?g$/i.exec(f.name) || [])[1] || 0 }; }).filter(x => x.L && x.L.length > 1).sort((a, b) => b.le - a.le);
  return { photos, montages }; }
export const mini = (id, w = 320) => `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${w}`;
export async function enGrand(id){ const r = await fetch(mini(id, 1920)); if(!r.ok) throw new Error("photo"); const b = await createImageBitmap(await r.blob()), c = cnv(b.width, b.height); c.getContext("2d").drawImage(b, 0, 0); return c; }

/* ---------- les deux panneaux du photobooth ---------- */
const css = () => { if(document.getElementById("cmcss")) return; document.head.insertAdjacentHTML("beforeend", `<style id="cmcss">
  .cmp{position:absolute;left:0;right:0;bottom:0;z-index:5;background:#1b1d1d;border-radius:20px 20px 0 0;box-shadow:0 -8px 30px #000a;padding:12px 0 max(12px,env(safe-area-inset-bottom));color:#f1efea}
  .cmp h3,.cmg h3{margin:0;font:500 19px/1.25 Jost,system-ui,sans-serif}.cmp .t,.cmg .t{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 14px}
  .cmp button,.cmg button{font:400 16px/1.2 Jost,system-ui,sans-serif;color:inherit;cursor:pointer;touch-action:manipulation}.cmp .k,.cmg .k{min-height:46px;padding:8px 18px;border-radius:99px;border:1px solid #ffffff40;background:#ffffff1a}.cmp .k.o,.cmg .k.o{background:#e8c56b;border-color:#e8c56b;color:#1b1d1c;font-weight:500}
  .cmp .l{display:flex;gap:10px;overflow-x:auto;padding:12px 14px 2px;scrollbar-width:none}.cmp .l button{flex:0 0 104px;padding:0;border:0;background:none;font-size:15px}.cmp .l i{display:block;width:104px;height:104px;border-radius:12px;overflow:hidden;background:#333;margin-bottom:6px;outline:3px solid transparent;outline-offset:-3px;position:relative}.cmp .l i>*{width:100%;height:100%;object-fit:cover;display:block}.cmp .l [aria-pressed=true] i::after{content:"";position:absolute;inset:0;border:4px solid #e8c56b;border-radius:12px}
  .cmp .g{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:12px 14px 2px}.cmp .g button{min-height:84px;border-radius:16px;border:1px solid #ffffff40;background:#ffffff1a;font-size:18px;padding:8px}
  .cmg{position:absolute;inset:0;z-index:6;background:#0d0e0e;color:#f1efea;display:flex;flex-direction:column;padding:max(10px,env(safe-area-inset-top)) 0 0}.cmg .d{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;padding:10px 14px 14px}.cmg .d p{margin:14px 0 8px;font-size:16px;color:#cfcbc2}.cmg .d p:first-child{margin-top:0}
  .cmg .q{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px}.cmg .q button{position:relative;padding:0;border:0;border-radius:12px;overflow:hidden;aspect-ratio:1;background:#2b2d2d}.cmg .q img{width:100%;height:100%;object-fit:cover;display:block}.cmg .q u{position:absolute;left:5px;bottom:5px;padding:2px 7px;border-radius:9px;background:#000b;font:400 14px/1.3 Jost,system-ui;text-decoration:none}.cmg .q b{position:absolute;right:5px;top:5px;min-width:30px;height:30px;border-radius:99px;background:#0009;border:2px solid #fff;box-sizing:border-box;font:500 16px/26px Jost,system-ui}.cmg .q [aria-pressed=true] b{background:#e8c56b;border-color:#e8c56b;color:#111}.cmg .q [aria-pressed=true]::after{content:"";position:absolute;inset:0;border:4px solid #e8c56b;border-radius:12px;pointer-events:none}
  .cmg .m{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none}.cmg .m button{flex:none;position:relative;height:120px;padding:0;border:0;border-radius:10px;overflow:hidden;background:#2b2d2d}.cmg .m img{height:100%;width:auto;min-width:80px;display:block}.cmg .m u{position:absolute;left:5px;bottom:5px;padding:2px 7px;border-radius:9px;background:#000b;font:400 14px/1.3 Jost,system-ui;text-decoration:none}
  .cmg .z{flex:none;display:flex;gap:10px;padding:10px 14px max(12px,env(safe-area-inset-bottom));border-top:1px solid #ffffff22}.cmg .z .k{flex:1;min-height:56px;font-size:18px}.cmg .z .k:disabled{opacity:.45}
  #pbm:has(>.cmp) .bar,#pbm:has(>.cmp) .msg{visibility:hidden} @media (orientation:portrait){#pbm:has(>.cmp) .bar{min-height:226px;align-content:start}}   /* l'image reste entière au-dessus du panneau */
  @media (orientation:landscape) and (max-height:480px){#pbm:has(>.cmp) .bar{width:280px!important;flex:none}.cmp{left:auto;right:0;top:0;width:292px;border-radius:20px 0 0 20px;overflow:auto}.cmp .l{flex-wrap:wrap;overflow:visible}.cmp .l button{flex-basis:80px}.cmp .l i{width:80px;height:80px}.cmp .g{grid-template-columns:1fr}.cmp .t{flex-wrap:wrap}.cmg .z{padding-top:6px;padding-bottom:max(6px,env(safe-area-inset-bottom))}.cmg .z .k{min-height:46px}.cmg .m button{height:88px}}
  </style>`); };
const panneau = (boite, cls, lib, html) => { css(); const a = boite.querySelector("." + cls); if(a) a.remove(); const d = document.createElement("div"); d.className = cls; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", lib); d.innerHTML = html; boite.appendChild(d); return d; };
/* « 📦 Cube » : nature ou virtuel, l'image change à chaque toucher. o : { boite, L (styles), id, nature (image), choisi(style), fini() } */
export function menu(o){
  const d = panneau(o.boite, "cmp", "Cube", `<div class="t"><h3>📦 Votre cube</h3><button type="button" class="k o" data-f>✓ Terminé</button></div><div class="l"></div>`), l = d.querySelector(".l"); d.querySelector("[data-f]").onclick = () => { d.remove(); o.fini(); };
  const B = o.L.map(s => { const b = document.createElement("button"), i = document.createElement("i"); b.type = "button"; b.dataset.s = s.id; b.setAttribute("aria-pressed", s.id === o.id); b.append(i, s.l); b.onclick = () => { B.forEach(x => x.setAttribute("aria-pressed", x === b)); o.choisi(s); }; l.append(b); return b; });
  (async () => { for(const [k, s] of o.L.entries()){ if(!d.isConnected) return; let v; if(s.o) try{ v = await vignette(s); }catch(e){ continue; } else { v = new Image(); v.src = o.nature; v.alt = ""; } B[k].firstChild.replaceChildren(v); await new Promise(ok => setTimeout(ok)); } })();
  const on = B.find(b => b.getAttribute("aria-pressed") === "true"); if(on && on !== B[0]) on.scrollIntoView({ inline: "center", block: "nearest" }); return d; }
/* « ➕ Ajouter » : une nouvelle photo, ou des photos déjà prises. o : { boite, prendre(), choisir(), ferme() } */
export function ajout(o){ const d = panneau(o.boite, "cmp", "Ajouter au montage", `<div class="t"><h3>➕ Ajouter au montage</h3><button type="button" class="k" data-f>Fermer</button></div><div class="g"><button type="button" data-p>📸<br>Prendre une autre photo</button><button type="button" data-c>🖼<br>Choisir des photos déjà prises</button></div>`);
  const q = (s, f) => { d.querySelector(s).onclick = () => { d.remove(); f(); }; }; q("[data-f]", o.ferme); q("[data-p]", o.prendre); q("[data-c]", o.choisir); return d; }
/* choix des photos du montage. o : { boite, album, cle, ici: Map heure → adresse (prises de cet appareil), pris: [heures déjà dans le montage], fixes: nombre de photos pas encore envoyées, caches: pas de lecture en ligne (révélation), fini(heures, { heure → numéro }), ferme() } */
export async function choisir(o){
  const d = panneau(o.boite, "cmg", "Choisir les photos", `<div class="t"><h3>🖼 Les photos du montage</h3><button type="button" class="k" data-f>Annuler</button></div><div class="d"><p role="status">Recherche des photos…</p></div><div class="z"><button type="button" class="k o" data-ok disabled></button></div>`), z = d.querySelector(".d"), ok = d.querySelector("[data-ok]");
  const S = o.pris.slice(), place = MAX - (o.fixes || 0), hm = t => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }).replace(":", "h"), B = new Map(); d.querySelector("[data-f]").onclick = () => { d.remove(); o.ferme(); };
  let R = { photos: new Map(), montages: [] }, panne = false; if(!o.caches) try{ R = await dejaPrises(o.album, o.cle); }catch(e){ panne = true; } if(!d.isConnected) return;
  const T = [...new Set([...o.ici.keys(), ...R.photos.keys(), ...S])].sort((a, b) => b - a), M = R.montages.filter(m => m.L.every(h => R.photos.has(h) || o.ici.has(h)) && m.L.length <= place); let nb = 48;
  const maj = () => { const n = S.length + (o.fixes || 0); B.forEach((b, h) => { const i = S.indexOf(h); b.setAttribute("aria-pressed", i >= 0); b.lastChild.textContent = i >= 0 ? "✓" : ""; }); ok.disabled = !n; ok.textContent = n ? `✓ Faire le montage (${n} photo${n > 1 ? "s" : ""})` : "Touchez les photos à réunir"; };
  const dessine = () => { B.clear(); z.innerHTML = (panne ? `<p>📶 Pas de réseau : seules les photos de cet appareil sont là.</p>` : "") + (M.length ? `<p>Reprendre un montage, pour y ajouter quelqu'un</p><div class="m"></div>` : "") + (T.length ? `<p>${o.fixes ? "Votre photo y est déjà. " : ""}Touchez les photos à réunir, ${MAX} au plus</p><div class="q"></div>` : `<p>Aucune photo prise dans le cube pour l'instant.</p>`);
    M.slice(0, 20).forEach(m => { const b = document.createElement("button"); b.type = "button"; b.dataset.m = m.id; b.setAttribute("aria-label", `Montage de ${hm(m.le)}, ${m.L.length} photos`); b.innerHTML = `<img alt="" loading="lazy" src="${mini(m.id)}"><u>${hm(m.le)}</u>`; b.onclick = () => { S.splice(0, S.length, ...m.L); maj(); const p = B.get(m.L[m.L.length - 1]); if(p) p.scrollIntoView({ block: "center", behavior: "smooth" }); }; z.querySelector(".m").append(b); });
    T.slice(0, nb).concat(T.slice(nb).filter(h => S.includes(h))).forEach(h => { const b = document.createElement("button"); b.type = "button"; b.dataset.h = h; b.setAttribute("aria-label", "Photo de " + hm(h)); b.innerHTML = `<img alt="" loading="lazy" src="${o.ici.get(h) || mini(R.photos.get(h) || "")}"><u>${hm(h)}</u><b></b>`; b.onclick = () => { const i = S.indexOf(h); if(i >= 0) S.splice(i, 1); else if(S.length < place) S.push(h); else return; maj(); }; B.set(h, b); z.querySelector(".q").append(b); });
    if(T.length > nb){ const p = document.createElement("button"); p.type = "button"; p.className = "k"; p.style.marginTop = "12px"; p.textContent = "Voir les photos plus anciennes"; p.onclick = () => { nb += 96; const y = z.scrollTop; dessine(); z.scrollTop = y; }; z.append(p); } maj(); };
  dessine(); ok.onclick = () => { d.remove(); o.fini(S.slice().sort((a, b) => a - b), R.photos); }; }
