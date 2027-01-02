/* 📦 Une image par cube, toute seule : chaque prise faite dans le cube est découpée, nettoyée et rangée dans le dossier « Cubes individuels » de l'album.
   Rien à toucher : tourne en arrière-plan dans les pages où Alexis est connecté (écran en direct, galerie, télécommande), une photo à la fois.
   Ce qui est fait est noté dans le dossier caché « _cubes » (cube-i-<heure>-<photo>.jpg) : jamais deux fois, et une image qu'Alexis supprime ne revient pas. */
import * as M from "./cubes-moteur.js?v=17";
import { efface } from "./cubes-equerres.js?v=6";
import { CLE, DOS, decode } from "./cubes-reglage.js?v=10";
const SEULS = "Cubes individuels", FAITS = new Set(), RATES = new Map(), dort = ms => new Promise(r => setTimeout(r, ms));
async function api(q, f){ const out = []; let pt = ""; do{ const r = await fetch("https://www.googleapis.com/drive/v3/files?" + new URLSearchParams({ q, fields: `nextPageToken,files(${f})`, pageSize: "1000", key: CLE, supportsAllDrives: "true", includeItemsFromAllDrives: "true", ...(pt ? { pageToken: pt } : {}) })); if(!r.ok) throw new Error("liste " + r.status); const j = await r.json(); out.push(...(j.files || [])); pt = j.nextPageToken; }while(pt); return out; }
const dans = id => `'${id}' in parents and trashed=false`;
async function pixels(id){ const r = await fetch(`https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w1600`); if(!r.ok) throw new Error("photo");   /* même adresse que le mur de cubes : la copie déjà gardée par l'écran sert telle quelle */ const bm = await createImageBitmap(await r.blob());
  const px = w => { const z = Math.min(1, w / Math.max(bm.width, bm.height)), c = document.createElement("canvas"); c.width = Math.round(bm.width * z); c.height = Math.round(bm.height * z); const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(bm, 0, 0, c.width, c.height); return g.getImageData(0, 0, c.width, c.height); }; px.fin = () => bm.close && bm.close(); return px; }
const heure = p => { const m = /booth-(\d{12,})\.jpe?g$/i.exec(p.name); return m ? +m[1] : Date.parse(p.createdTime || "") || 0; };
const nom = p => { const d = new Date(heure(p)), z = x => String(x).padStart(2, "0"); return `Cube ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}h${z(d.getMinutes())}m${z(d.getSeconds())} ${p.id.slice(-6)}.jpg`; };
const carre = (t, w, bord = 0) => { const a = document.createElement("canvas"), o = document.createElement("canvas"); a.width = a.height = t.width; a.getContext("2d").putImageData(t, 0, 0); o.width = o.height = w; const b = Math.round(t.width * bord); o.getContext("2d").drawImage(a, b, b, t.width - 2 * b, t.width - 2 * b, 0, 0, w, w); return o.toDataURL("image/jpeg", w > 100 ? .92 : .6).split(",")[1]; };

/* o : album, pw, appel (service), pause (ms entre deux photos), attente (ms avant de commencer), relit (ms entre deux tours, 0 : un seul), libre() : faux tant qu'il vaut mieux ne rien faire */
export async function lance(o){
  const cle = "cubauto:" + o.album, minuit = () => { const d = new Date(), h = d.getHours() * 60 + d.getMinutes(), j = d.getDate() + "/" + (d.getMonth() + 1); return j === "31/12" && h >= 1415 || j === "1/1" && h < 25; }, libre = () => !document.hidden && !minuit() &&   /* réveillon : rien autour de minuit, l'écran et le service ont mieux à faire */ (!o.libre || o.libre()), envoi = async (b, a = "putfiles") => { const j = await o.appel({ action: a, album: o.album, pw: o.pw, ...b }); if(!j.ok) throw new Error(j.error || "refus"); return j; };
  let PL = null, cible = null, dossier = false;
  /* la place exacte du cube et la lumière moyenne de la soirée, lues sur quelques photos réparties */
  const prepare = async T => { PL = M.places(o.album); const n = Math.min(8, T.length), t = []; for(let i = 0; i < n; i++){ try{ const px = await pixels(T[Math.floor(i * T.length / n)].id), im = px(960), r = M.cherche(im, null, PL); px.fin(); if(r && r.sur) t.push(M.teinteCadre(M.decoupe(im, r.q, 240))); }catch(e){} await dort(o.pause / 4); } cible = t.length ? M.mediane(t) : null; };
  const une = async (p, q) => { const px = await pixels(p.id); try{ const im = px(960); let r = q ? { q } : M.cherche(im, null, PL); if(!q){ if(r && !r.sur) r = null; const y = r ? null : M.parBords(im, PL.L), b = y ? [...y.bords].sort((a, b) => a - b) : [0, 0]; r = r ? M.affine(im, PL, r) : M.bordsLibres(im, PL.L) || (b[1] >= .85 ? y : null); } if(!r) return false;   /* au moins trois bords francs, sinon ce n'est pas le cube : un selfie pris avec la vignette « cube » est laissé */
      const g = cible ? M.gains(M.teinteCadre(M.decoupe(im, r.q, 240)), cible) : undefined, t = efface(M.decoupe(px(1920), r.q, 1000, g), r.sorti ? 3 : undefined);
      if(!dossier){ const d = await envoi({ folderName: SEULS, items: [] }); await envoi({ folderId: d.folderId, ecran: false, visages: false }, "tabopt"); dossier = true; }   // retiré de l'écran en direct et de la recherche de visages avant la première image
      await envoi({ folderName: SEULS, items: [{ name: nom(p), data: carre(t, 1000, .018) }] }); await envoi({ folderName: DOS, items: [{ name: `cube-i-${Date.now()}-${p.id}.jpg`, data: carre(t, 60) }] }); return true; } finally{ px.fin(); } };
  const tour = async () => { const D = await api(dans(o.album) + " and mimeType='application/vnd.google-apps.folder'", "id,name"), id = n => (D.find(x => x.name.trim().toLowerCase() === n.toLowerCase()) || {}).id, po = id("Photobooth (originaux)"); if(!po) return; dossier = !!id(SEULS);
    const [T0, N] = await Promise.all([api(dans(po) + " and mimeType contains 'image/'", "id,name,createdTime"), id(DOS) ? api(dans(id(DOS)), "name") : []]), noms = N.map(x => x.name), R = decode(noms);
    noms.forEach(n => { const m = /^cube-i-\d+-([\w-]{10,80})\.jpg$/.exec(n); if(m) FAITS.add(m[1]); });
    const T = T0.filter(p => !R.n.has(p.id) && (/cube-booth-\d{10,}\.jpe?g$/i.test(p.name) || R.o.has(p.id) || R.q.has(p.id))).sort((a, b) => heure(a) - heure(b)), F = T.filter(p => !FAITS.has(p.id) && (RATES.get(p.id) || 0) < 3); if(!F.length) return;
    if(!PL){ while(!libre()) await dort(5000); await prepare(T); }
    for(const p of F){ while(!libre()) await dort(5000); const l = +(localStorage.getItem(cle) || 0); if(Date.now() - l < 20000 && lance.moi !== localStorage.getItem(cle + ":q")) return;   // une autre page ouverte s'en occupe déjà
      localStorage.setItem(cle, Date.now()); localStorage.setItem(cle + ":q", lance.moi); try{ if(await une(p, R.q.get(p.id))) FAITS.add(p.id); else RATES.set(p.id, 9); }catch(e){ if(/^(pw|admin)$/.test(e.message)) throw e; RATES.set(p.id, (RATES.get(p.id) || 0) + 1); console.warn("cube seul", p.name, e); } await dort(o.pause); } };
  await dort(o.attente); for(;;){ try{ if(libre()) await tour(); }catch(e){ console.warn("cubes seuls", e); if(/^(pw|admin)$/.test(e.message)) return; } if(!o.relit) return; await dort(o.relit); }
}
lance.moi = Math.random().toString(36).slice(2);
