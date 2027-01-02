/* 🖼 Les fonds importés par Alexis : une image mise une fois (fiche, galerie, photobooth ou télécommande) est proposée sur tous les écrans de l'événement.
   Rangée dans le dossier caché « _cubes » de l'album, comme les autres réglages du cube (cubes-reglage.js) :
     cube-f-<heure>.jpg           f : l'image elle-même, réduite
     cube-y-<heure>-<f>.jpg       y : image retirée de la liste (le fichier reste : un décor qui s'en sert encore continue de marcher)
   Identifiant du fond : « im » puis l'heure en lettres ; il s'écrit donc dans la fiche comme un décor dessiné (« nature|imabc… »).
   Seul Alexis envoie (mot de passe de son appareil) ; l'image d'un invité reste sur son téléphone. */
const API = "https://script.google.com/macros/s/AKfycbx4f9TCyf_5gSg3_CD9DtFMX45YSn1AqL-1Uu4kjCdcNURv4-fl-LacbxgfHDmk6XFePQ/exec";
const LET = "abcdefghijklmnopqrstuvwxyz", idDe = t => { let s = ""; for(let v = +t; v > 0; v = Math.floor(v / 26)) s = LET[v % 26] + s; return "im" + s; };
/* un seul état, même si deux versions de ce fichier sont chargées */
const S = globalThis.MESFONDS = globalThis.MESFONDS || { album: "", L: [], tous: new Map(), img: new Map() }, lis = k => { try{ return localStorage.getItem(k) || ""; }catch(e){ return ""; } };
export const estMien = f => /^im[a-z]{8,10}$/.test(f || ""), peut = () => !!(S.album && lis("bo_admin")), url = (f, w) => `https://lh3.googleusercontent.com/d/${encodeURIComponent(f.file)}=w${w}`;
export const liste = () => S.L.map((f, i) => ({ id: f.id, l: S.L.length > 1 ? "Mon fond " + (S.L.length - i) : "Mon fond", c: url(f, 120) }));
/* F : fichiers de « _cubes » (id, name). Les douze plus récents sont proposés */
export function noter(album, F){ const X = new Set(F.map(f => (/^cube-y-\d+-(\d+)\.jpg$/.exec(f.name) || [])[1]).filter(Boolean)), L = F.map(f => { const m = /^cube-f-(\d{12,14})\.jpg$/.exec(f.name); return m && f.id ? { t: m[1], id: idDe(m[1]), file: f.id } : null; }).filter(Boolean).sort((a, b) => b.t - a.t);
  L.forEach(f => S.tous.set(f.id, f)); S.album = album; S.L = L.filter(f => !X.has(f.t)).slice(0, 12); }
export const relis = async album => { await (await import("./cubes-reglage.js?v=10")).lire(album); };
/* → image prête à dessiner, null si elle est introuvable ; gardée sur l'appareil pour les coupures de réseau */
export function image(id){ if(!S.img.has(id)) S.img.set(id, (async () => { if(!S.tous.has(id) && S.album) await relis(S.album).catch(() => {});
    const C = globalThis.caches ? await caches.open("mes-fonds").catch(() => null) : null, cle = "/mes-fonds/" + id; let r = C && await C.match(cle).catch(() => null);
    if(!r){ const f = S.tous.get(id); if(!f) return null; const ac = new AbortController(), h = setTimeout(() => ac.abort(), 15000); try{ r = await fetch(url(f, 1920), { signal: ac.signal }); if(!r.ok) return null; if(C) await C.put(cle, r.clone()).catch(() => {}); }finally{ clearTimeout(h); } }
    return await dessin(await r.blob()); })().catch(e => { console.warn("fond", e); return null; }).then(x => { if(!x) S.img.delete(id); return x; })); return S.img.get(id); }
async function dessin(b){ const u = URL.createObjectURL(b); try{ const i = new Image(); i.src = u; await i.decode(); return reduit(i); }finally{ URL.revokeObjectURL(u); } }
function reduit(i, max = 1920){ const w = i.naturalWidth || i.width, h = i.naturalHeight || i.height, k = Math.min(1, max / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = "high"; g.drawImage(i, 0, 0, c.width, c.height); return c; }
async function envoie(album, name, data){ const ac = new AbortController(), h = setTimeout(() => ac.abort(), 60000); try{ const j = await (await fetch(API, { method: "POST", signal: ac.signal, body: JSON.stringify({ action: "putfiles", album, pw: lis("bo_admin"), folderName: "_cubes", items: [{ name, data }] }) })).json(), f = j.ok && (j.items || [])[0]; if(!f || !f.id && !f.skipped) throw new Error(j.error || "envoi"); return f; }finally{ clearTimeout(h); } }
/* x : fichier choisi, image ou canevas → identifiant du nouveau fond */
export async function importe(x, album = S.album){ const c = x instanceof Blob ? await dessin(x) : reduit(x), t = String(Date.now()), f = await envoie(album, `cube-f-${t}.jpg`, c.toDataURL("image/jpeg", .86).split(",")[1]), n = { t, id: idDe(t), file: f.id }; S.tous.set(n.id, n); S.img.set(n.id, Promise.resolve(c)); if(S.album === album) S.L = [n, ...S.L].slice(0, 12); return n.id; }
export async function retire(id){ const f = S.tous.get(id); if(!f) return; const c = document.createElement("canvas"); c.width = c.height = 32; await envoie(S.album, `cube-y-${Date.now()}-${f.t}.jpg`, c.toDataURL("image/jpeg").split(",")[1]); S.L = S.L.filter(x => x.id !== id); }
