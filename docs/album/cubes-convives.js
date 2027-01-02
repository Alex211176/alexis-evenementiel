/* 📦 « Montages des convives » : option par événement, réglée dans la fiche (Cube photo, Alexis seul), éteinte au départ.
   Allumée : sur le lien invité, chaque convive voit toutes les photos du cube de l'événement, celles des téléphones des autres comprises, et en fait ses montages (PBCM.vues, envoi.html). Seulement les photos du cube, jamais les autres ; celles masquées au public n'y sont pas.
   Rangé comme les autres réglages du cube, dans le dossier caché « _cubes » de l'album ; tout est dans le nom, le plus récent compte : cube-v-<heure>-<1 ou 0>.jpg */
const CLE = "AIzaSyCfldOzij8tPNv8FD7EbDUX1lJ5vUxBwpo", R = /^cube-v-(\d+)-([01])\.jpg$/, PRISE = /(?:^|[\s-])(?:a-)?(?:cube|planche)-booth-(\d{12,})\.jpe?g$/i;
/* → true, false, ou null : jamais réglé */
export const decode = noms => { const m = noms.map(n => R.exec(n)).filter(Boolean).sort((a, b) => a[1] - b[1]).pop(); return m ? m[2] === "1" : null; };
/* Repas de Noël du 02/01/2027 : allumé à la demande d'Alexis (empreinte de l'album) ; un choix fait dans la fiche passe devant */
const AVANT = ["7920d45548ac3454"];
const defaut = async album => { try{ return AVANT.includes([...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(album)))].map(x => x.toString(16).padStart(2, "0")).join("").slice(0, 16)); }catch(e){ return false; } };
const api = async (q, f = "id,name", suite = false) => { const L = []; let pt = ""; do{ const r = await fetch("https://www.googleapis.com/drive/v3/files?" + new URLSearchParams({ q: q + " and trashed=false", fields: `nextPageToken,files(${f})`, pageSize: "1000", orderBy: "createdTime desc", key: CLE, supportsAllDrives: "true", includeItemsFromAllDrives: "true", ...(pt ? { pageToken: pt } : {}) })); if(!r.ok) throw new Error("réseau"); const x = await r.json(); L.push(...(x.files || [])); pt = suite && x.nextPageToken; }while(pt); return L; };
const dossiers = album => api(`'${album}' in parents and mimeType='application/vnd.google-apps.folder'`);
export async function lire(album, D){ const d = (D || await dossiers(album)).find(f => f.name === "_cubes"), v = d ? decode((await api(`'${d.id}' in parents`)).map(f => f.name)) : null; return v === null ? defaut(album) : v; }
/* heures de toutes les photos du cube de l'événement ; null : option éteinte. Le réglage est relu toutes les 2 minutes. */
let le = 0, D = [], on = false;
export async function heures(album){ if(Date.now() - le > 120000){ const d = await dossiers(album); on = await lire(album, d); D = d; le = Date.now(); } if(!on) return null;
  const o = D.find(x => x.name.trim().toLowerCase() === "photobooth (originaux)"); if(!o){ le = 0; return []; }
  return (await api(`'${o.id}' in parents`, "name,description", true)).filter(f => { try{ return !JSON.parse(f.description || "{}").prive; }catch(e){ return true; } }).map(f => +(PRISE.exec(f.name) || [])[1]).filter(Boolean); }
/* ---------- le réglage, dans la fiche ---------- */
export async function carte(E, el){ let v, occ = false; el.innerHTML = `<p class="sub">Chargement…</p>`;
  try{ v = await lire(E.G); }catch(e){ if(el.isConnected) el.textContent = "Réglage illisible pour l'instant : vérifie le réseau et rouvre la page."; return; } if(!el.isConnected) return;
  el.innerHTML = `<style>#cvsw{display:flex;align-items:center;gap:14px;width:100%;min-height:56px;padding:8px 0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}#cvsw i{flex:none;width:58px;height:34px;border-radius:99px;background:var(--line);position:relative;transition:background .15s}#cvsw i:after{content:"";position:absolute;left:4px;top:4px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:0 1px 3px #0005;transition:left .15s}#cvsw[aria-checked=true] i{background:#2f9e5b}#cvsw[aria-checked=true] i:after{left:28px}#cvsw b{display:block;font-weight:500}#cvsw small{display:block;color:var(--soft);margin-top:2px}</style>
    <button type="button" role="switch" id="cvsw"><i aria-hidden="true"></i><span><b>Toutes les photos du cube pour tous</b><small>Onglet « 📦 Mes cubes » du lien invité : chacun choisit parmi toutes les photos du cube, y compris celles prises avec les téléphones des autres. Éteint : chacun ne voit que les siennes.</small></span></button>
    <p role="status" data-s style="font-size:14px;color:var(--soft);min-height:1.3em;margin:8px 0 0"></p>`;
  const b = el.querySelector("#cvsw"), dit = t => { el.querySelector("[data-s]").textContent = t; }, draw = () => { b.setAttribute("aria-checked", v); el.dataset.r = v ? "ouverts à tous" : "éteint"; }; draw();
  b.onclick = async () => { if(occ) return; occ = true; v = !v; draw(); dit("…");
    try{ const c = document.createElement("canvas"); c.width = c.height = 32; const r = await E.call({ action: "putfiles", album: E.G, pw: E.pw, folderName: "_cubes", items: [{ name: `cube-v-${Date.now()}-${v ? 1 : 0}.jpg`, data: c.toDataURL("image/jpeg").split(",")[1] }] }); if(!r.ok) throw new Error(r.error || "envoi"); dit("✓ Enregistré. Les téléphones déjà ouverts suivent en 3 minutes environ."); }
    catch(e){ v = !v; draw(); dit(""); E.toast("Non enregistré (" + e.message + ")"); } occ = false; }; }
