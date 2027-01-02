/* 📐 Cubes photos : ce qu'Alexis a placé à la main, partagé entre son téléphone, son Mac et l'écran de la soirée, sans changer le service.
   Chaque réglage est une petite image rangée dans le dossier caché « _cubes » de l'album ; tout est dans son nom :
     cube-m-<heure>-<photo>-<8 nombres>.jpg   m : photo modèle, ses quatre coins apprennent le cube de cette soirée (la plus récente compte)
     cube-p-<heure>-<photo>-<8 nombres>.jpg   p : photo ajoutée à la main, avec ses coins (en dix-millièmes de la largeur et de la hauteur)
     cube-o-<heure>-<photo>.jpg               o : prise du photobooth reconnue dans le cube (onglet « Cube originaux »)
     cube-n-<heure>-<photo>.jpg               n : prise faite en mode cube, mais sans le cube (selfie, groupe) : photo habituelle, hors du mur et de « Cube originaux »
     cube-c-<heure>-<1 ou 0>.jpg              c : « Cube photo » prévu ou non pour l'événement (vignette parmi les cadres du photobooth ; le plus récent compte)
     cube-a-<heure>-<appareil>-<1 ou 0>.jpg   a : vignette montrée ou non sur cet appareil d'Alexis (les 8 caractères de la liste « Mes appareils »), ou « invites » : tous les autres téléphones
     cube-h-<heure>-<partie><nombre de parties>-<texte>.jpg   h : habillage virtuel préparé par Alexis (motif, couleurs, textes ; base64) ; le plus récent est proposé d'office ; « nature » : le vrai cube
     cube-t-<heure>-…                         t : thème unique du mur de cubes, même écriture que h ; copie du choix fait dans la fiche, pour un écran sans le mot de passe d'Alexis
     cube-g-<heure>-…                         g : décor de départ des montages des groupes, copie du choix fait dans la fiche (« mur » : le même que le mur, « nature », ou un habillage)
     cube-s-<heure>-<1 ou 0>.jpg              s : les appareils d'Alexis voient les prises du cube les uns des autres pendant l'événement (éteint au départ)
     cube-f-…, cube-y-…                       f, y : fonds importés par Alexis (mes-fonds.js) */
const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), de64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)));
export const nomsH = (txt, t = Date.now(), k = "h") => { const P = b64(txt).match(/.{1,80}/g); if(P.length > 9) throw new Error("textes trop longs"); return P.map((x, i) => `cube-${k}-${t}-${i + 1}${P.length}-${x}.jpg`); };
import { noter } from "./mes-fonds.js?v=1";
/* du plus récent au plus ancien, sans double ; un habillage incomplet (envoi coupé) est ignoré */
export function habits(noms, k = "h"){ const G = new Map(), R = new RegExp(`^cube-${k}-(\\d+)-(\\d)(\\d)-([\\w-]{1,80})\\.jpg$`); noms.forEach(n => { const m = R.exec(n); if(!m) return; const g = G.get(m[1]) || { t: +m[1], n: +m[3], p: [] }; g.p[m[2] - 1] = m[4]; G.set(m[1], g); });
  const L = []; [...G.values()].sort((a, b) => b.t - a.t).forEach(g => { if(g.p.filter(Boolean).length !== g.n) return; try{ const x = de64(g.p.join("")); if(!L.includes(x)) L.push(x); }catch(e){} }); return L; }
/* la fiche ne dit rien : vrai cube, et jamais la pièce derrière les personnes (demandé par Alexis le 02/01/2027), sur le mur comme sur les appareils ; « nature » choisi exprès dans la fiche garde le vrai fond */
export const DEFAUT = "nature|auto";   // « auto » : noir pailleté, sauf si le fond des photos est déjà uniforme (cube-menu.js)
export const DOS = "_cubes", CLE = "AIzaSyCfldOzij8tPNv8FD7EbDUX1lJ5vUxBwpo";
/* ---------- */
export const nom = (type, id, q, t = Date.now()) => `cube-${type}-${t}-${id}-${q.flat().map(v => Math.round(v * 1e4)).join("_")}.jpg`;
export function decode(noms){ const L = noms.map(n => /^cube-([mp])-(\d+)-([\w-]{10,80})-((?:-?\d+_){7}-?\d+)\.jpg$/.exec(n)).filter(Boolean).map(m => { const v = m[4].split("_").map(x => x / 1e4); return { type: m[1], t: +m[2], id: m[3], q: [0, 2, 4, 6].map(i => [v[i], v[i + 1]]) }; }).sort((a, b) => a.t - b.t);
  const c = noms.map(n => /^cube-c-(\d+)-([01])\.jpg$/.exec(n)).filter(Boolean).sort((a, b) => a[1] - b[1]).pop(), cube = c ? c[2] === "1" : noms.some(n => /^cube-[mpo]-/.test(n));   // jamais coché : des photos du cube déjà vues suffisent
  const q = new Map(); L.forEach(x => q.set(x.id, x.q)); const h = habits(noms), mur = habits(noms, "t")[0] || "", grp = habits(noms, "g")[0] || "";
  return { h, mur, grp, dep: grp && grp !== "mur" ? grp : mur || (grp ? "" : h[0]) || DEFAUT, part: (noms.map(n => /^cube-s-(\d+)-([01])\.jpg$/.exec(n)).filter(Boolean).sort((a, b) => a[1] - b[1]).pop() || [])[2] === "1", mod: L.filter(x => x.type === "m").pop() || null, c: c ? c[2] : null, cube, a: new Map(noms.map(n => /^cube-a-(\d+)-([0-9a-f]{8}|invites)-([01])\.jpg$/.exec(n)).filter(Boolean).sort((x, y) => x[1] - y[1]).map(m => [m[2], m[3] === "1"])), q, n: new Set(noms.map(n => /^cube-n-\d+-([\w-]{10,80})\.jpg$/.exec(n)).filter(Boolean).map(m => m[1])), o: new Set(noms.map(n => /^cube-o-\d+-([\w-]{10,80})\.jpg$/.exec(n)).filter(Boolean).map(m => m[1])) }; }
const DOSS = new Map();
export async function lire(album, cle = CLE){
  const api = async (q, f) => { const out = []; let pt = ""; do{ const r = await fetch("https://www.googleapis.com/drive/v3/files?" + new URLSearchParams({ q, fields: `nextPageToken,files(${f})`, pageSize: "1000", key: cle, supportsAllDrives: "true", includeItemsFromAllDrives: "true", ...(pt ? { pageToken: pt } : {}) })); if(!r.ok) throw new Error("réglages"); const j = await r.json(); out.push(...(j.files || [])); pt = j.nextPageToken; }while(pt); return out; };
  if(!DOSS.has(album)){ const d = (await api(`'${album}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`, "id,name")).find(x => x.name === DOS); if(!d){ noter(album, []); return decode([]); } DOSS.set(album, d.id); }
  const F = await api(`'${DOSS.get(album)}' in parents and trashed=false`, "id,name"); noter(album, F); return decode(F.map(x => x.name));
}

/* la fiche (jeux.choix : cubes, cubes_mur, cubes_grp) fait foi ; sa copie ici est lue par le photobooth et l'écran, qui n'ont pas de mot de passe.
   Appelée par les pages où Alexis est connecté (espace, télécommande, écran). appel : action → réponse du service. */
let dernier = ""; export async function copieFiche(album, choix, appel){ const c = choix || {}, sig = album + JSON.stringify([c.cubes, c.cubes_mur, c.cubes_grp]); if(sig === dernier || !(c.cubes_mur || c.cubes_grp)) return; const r = await lire(album), t = Date.now(), N = [];
  if(c.cubes_mur && c.cubes_mur !== (r.mur || "")) N.push(...nomsH(c.cubes_mur, t, "t")); if(c.cubes_grp && c.cubes_grp !== r.grp) N.push(...nomsH(c.cubes_grp, t, "g")); if(c.cubes === "oui" && !r.cube) N.push(`cube-c-${t}-1.jpg`);
  if(N.length){ const k = document.createElement("canvas"); k.width = k.height = 32; const data = k.toDataURL("image/jpeg").split(",")[1], q = await appel({ action: "putfiles", folderName: DOS, items: N.map(name => ({ name, data })) }); if(!q.ok) throw new Error(q.error); } dernier = sig; }
