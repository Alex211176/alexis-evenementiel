/**
 * Alexis Événementiel 81 — Best of des albums photo
 * -------------------------------------------------
 * Petit service web Google Apps Script, exécuté avec TON compte Google.
 * Il gère, pour chaque album (dossier Drive « 2026-09-12 Sophie et Lilian », etc.) :
 *   - les mots de passe (le tien, qui ouvre tous les albums, et celui des mariés, un par album) ;
 *   - le dossier « Best of » créé automatiquement dans l'album, qui contient des
 *     raccourcis Drive vers les photos favorites (aucune copie, aucun espace en plus).
 *
 * Installation : voir apps-script/best-of/LISEZMOI.md
 *
 * Réglage obligatoire (Paramètres du projet ▸ Propriétés du script) :
 *   ADMIN_PW = ton mot de passe photographe
 * Les mots de passe des mariés sont enregistrés automatiquement (clé pw_<idAlbum>)
 * quand tu les définis depuis la page de l'album.
 */

const BEST_NAME = 'Best of';

function doPost(e) {
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    out = handle_(req);
    if (!out.ok) console.warn('refus', req.action, out.error);
  } catch (err) {
    console.error('erreur', err && err.stack || err);
    out = { ok: false, error: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, service: 'best-of' }))
    .setMimeType(ContentService.MimeType.JSON);
}

function handle_(req) {
  const album = String(req.album || '');
  if (!/^[\w-]{10,}$/.test(album)) return { ok: false, error: 'album' };
  const role = role_(album, String(req.pw || ''));
  if (!role) { Utilities.sleep(800); return { ok: false, error: 'pw' }; }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    switch (req.action) {
      case 'login':
        return { ok: true, role: role, hasCouplePw: !!props_().getProperty('pw_' + album), ...state_(album) };
      case 'toggle':
        return toggle_(album, String(req.fileId || ''), !!req.on, !!req.bw);
      case 'swap':   // remplace un favori par une autre version (couleur <-> N&B)
        toggle_(album, String(req.from || ''), false, false);
        return toggle_(album, String(req.to || ''), true, !!req.bw);
      case 'setpw':
        if (role !== 'admin') return { ok: false, error: 'admin' };
        const np = String(req.newPw || '').trim();
        if (np.length < 4) return { ok: false, error: 'court' };
        props_().setProperty('pw_' + album, np);
        return { ok: true };
      default:
        return { ok: false, error: 'action' };
    }
  } finally {
    lock.releaseLock();
  }
}

function props_() { return PropertiesService.getScriptProperties(); }

function role_(album, pw) {
  if (!pw) return null;
  const p = props_();
  if (pw === p.getProperty('ADMIN_PW')) return 'admin';
  const c = p.getProperty('pw_' + album);
  if (c && pw === c) return 'couple';
  return null;
}

/** Dossier Best of de l'album (créé s'il n'existe pas et si create = true). */
function bestFolder_(album, create) {
  const root = DriveApp.getFolderById(album);
  const it = root.getFoldersByName(BEST_NAME);
  if (it.hasNext()) return it.next();
  return create ? root.createFolder(BEST_NAME) : null;
}

function state_(album) {
  const f = bestFolder_(album, false);
  if (!f) return { bestId: '', favs: [], bw: [] };
  const favs = [], bw = [];
  const it = f.getFilesByType(MimeType.SHORTCUT);
  while (it.hasNext()) {
    const s = it.next(); const t = s.getTargetId(); if (!t) continue;
    favs.push(t); if (s.getDescription() === 'bw') bw.push(t);
  }
  return { bestId: f.getId(), favs: favs, bw: bw };
}

/** La photo doit appartenir à l'album (directement ou dans un de ses sous-dossiers). */
function inAlbum_(fileId, album) {
  const file = DriveApp.getFileById(fileId);
  const ps = file.getParents();
  while (ps.hasNext()) {
    const p = ps.next();
    if (p.getId() === album) return file;
    const gs = p.getParents();
    while (gs.hasNext()) if (gs.next().getId() === album) return file;
  }
  return null;
}

/** on = ajouter/retirer ; bw = demander une version noir & blanc générée automatiquement. */
function toggle_(album, fileId, on, bw) {
  if (!/^[\w-]{10,}$/.test(fileId)) return { ok: false, error: 'fichier' };
  const file = inAlbum_(fileId, album);
  if (!file) return { ok: false, error: 'hors album' };
  const best = bestFolder_(album, on);
  if (best) {
    const it = best.getFilesByType(MimeType.SHORTCUT);
    const existing = [];
    while (it.hasNext()) { const s = it.next(); if (s.getTargetId() === fileId) existing.push(s); }
    if (on && !existing.length) {
      const sc = DriveApp.createShortcut(fileId);
      sc.moveTo(best);
      sc.setName(file.getName());
      existing.push(sc);
    }
    if (on) existing.forEach(s => s.setDescription(bw ? 'bw' : ''));
    if (!on) existing.forEach(s => s.setTrashed(true));
  }
  return { ok: true, ...state_(album) };
}

/** À lancer une fois depuis l'éditeur pour accorder les autorisations Drive. */
function autoriser() {
  DriveApp.getRootFolder();
  Logger.log('Autorisations OK. ADMIN_PW défini : ' + !!props_().getProperty('ADMIN_PW'));
}
