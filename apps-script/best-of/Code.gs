/**
 * Alexis Événementiel 81 — Best of des albums photo
 * -------------------------------------------------
 * Petit service web Google Apps Script, exécuté avec TON compte Google.
 * Il gère, pour chaque album (dossier Drive « 2026-09-12 Sophie et Lilian », etc.) :
 *   - les mots de passe (le tien, qui ouvre tous les albums, et celui des clients, un par album) ;
 *   - le dossier « Best of » créé automatiquement dans l'album, qui contient des
 *     raccourcis Drive vers les photos favorites (aucune copie, aucun espace en plus) ;
 *   - les retouches faites depuis la page de l'album (éditeur photo) : chaque version
 *     remplacée est conservée dans le dossier caché « _historique » de l'album, avec un
 *     journal (qui, quand, quoi) pour pouvoir revenir à n'importe quelle version.
 *
 * Installation : voir apps-script/best-of/LISEZMOI.md
 *
 * Réglage obligatoire (Paramètres du projet ▸ Propriétés du script) :
 *   ADMIN_PW = ton mot de passe Alexis
 * Les mots de passe des clients sont enregistrés automatiquement (clé pw_<idAlbum>)
 * quand tu les définis depuis la page de l'album.
 */

const BEST_NAME = 'Best of';
const HIST_NAME = '_historique';
const JOURNAL = 'journal.json';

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
  /* QR du t-shirt (alexisevenementiel.fr/photos) : code de l'événement en cours → album + lien invités */
  if (req.action === 'evtcode') return evtCode_(String(req.code || ''));
  /* QR du livre d'or (alexisevenementiel.fr/livre), le même pour tous les événements : l'événement dont le créneau est en cours → album + clé « livre d'or seulement » */
  if (req.action === 'evtnow') return evtNow_();
  /* 📸 lien unique du photobooth (alexisevenementiel.fr/booth/?c=…), le même pour tous les événements : clé secrète de l'iPad → événement en cours + lien invités */
  if (req.action === 'boothnow') return boothNow_(String(req.c || ''), req);
  /* 📱 déclencheur : un téléphone (alexisevenementiel.fr/tel/?c=…) prend la photo sur un photobooth d'Alexis */
  if (req.action === 'pbtel') return pbTel_(req);
  if (req.action === 'boothapp') {   // 📱 un de mes appareils photobooth (Alexis seul) : nom, test du changement de fond, oubli
    if (!req.pw || String(req.pw) !== props_().getProperty('ADMIN_PW')) { Utilities.sleep(800); return { ok: false, error: 'pw' }; }
    impAppSet_('', { id: req.id, nom: req.nom, fond: req.fond, qr: req.qr, oubli: req.oubli }); return { ok: true, apps: impApps_() }; }
  if (req.action === 'boothlink') {   // la clé du lien unique (Alexis seul) ; reset : l'ancien lien ne marche plus
    if (!req.pw || String(req.pw) !== props_().getProperty('ADMIN_PW')) { Utilities.sleep(800); return { ok: false, error: 'pw' }; }
    let c = props_().getProperty('BOOTH_C'); if (!c || req.reset) { c = Utilities.getUuid().replace(/-/g, ''); props_().setProperty('BOOTH_C', c); }
    const e = evtEnCours_(boothPret_); return { ok: true, c: c, tel: telC_(), ap: impAp_(), apps: impApps_(), titre: e ? evtTitre_(e.a) : '', prochain: e ? null : evtProchain_() }; }
  /* liens courts pour les QR codes : alexisevenementiel.fr/L/AB12CD → une page du site (QR plus petit, lisible de plus loin) */
  if (req.action === 'short') return short_(String(req.url || ''));
  /* 🔗 programme partagé (page publique, sans mot de passe) : version client, invités ou complète selon le lien */
  if (req.action === 'progget') { const v = props_().getProperty('PG_' + String(req.t || '').replace(/[^\w-]/g, '')); if (!v) return { ok: false, error: 'lien' };
    const [al, vue] = v.split('|'), d = espData_(al) || {}, p = ((d.prog || {})[vue]) || {}; return p.data ? { ok: true, vue: vue, data: p.data, le: p.le || '' } : { ok: false, error: 'lien' }; }
  if (req.action === 'unshort') { const u = props_().getProperty('L_' + String(req.id || '').toUpperCase().replace(/[^A-Z0-9]/g, '')); return u ? Object.assign({ ok: true, url: u }, evtFini_(u) ? { fini: 1 } : {}) : { ok: false, error: 'lien' }; }
  /* cœurs ♥ des visiteurs (sans mot de passe, au nom de la personne) : distincts du Best of des clients */
  if (req.action === 'likes' || req.action === 'like' || req.action === 'parties' || req.action === 'coms' || req.action === 'comget' || req.action === 'com' || req.action === 'comdel' || req.action === 'impgal' || req.action === 'impdemg' || req.action === 'chatvue' || req.action === 'gedit' || req.action === 'activite' || /^gchat(post|del|reac)$/.test(req.action)) {
    const al = String(req.album || ''); if (!/^[\w-]{10,}$/.test(al)) return { ok: false, error: 'album' };
    try { const pa = DriveApp.getFolderById(al).getParents(); if (!pa.hasNext() || pa.next().getName() !== 'Photos') return { ok: false, error: 'album' }; } catch (e) { return { ok: false, error: 'album' }; }
    if (req.action === 'likes') return Object.assign(likes_(al, String(req.name || '')), { ged: gedOn_(al) });   // + retouche ouverte aux invités ?
    if (req.action === 'gedit') return gedSave_(al, req);   // ✎ retouche d'un invité : toujours enregistrée en copie dans « Retouches des invités »
    if (req.action === 'activite') return actGet_(al, role_(al, String(req.pw || '')));   // 🕘 onglet « Activité » : tout le monde ; les invités ne voient pas les suppressions, le masquage ni les retouches des autres invités
    if (req.action === 'impgal') { const c = impConf_(al); return Object.assign({ ok: true, cadres: 2, on: impGalOuvert_(al, c), nb: c.nb, libre: c.libre, max: c.max }, impReste_(impPers_(al, req.ip))); }   // 🖨 bouton Imprimer de la galerie
    if (req.action === 'impdemg') return impDemG_(al, req);
    if (req.action === 'chatvue') return chatGet_(al, req, false);   // 💬 le chat vit dans la galerie (onglet « Chat ») : lecture…
    if (/^gchat(post|del|reac)$/.test(req.action)) { const lk = LockService.getScriptLock(); lk.waitLock(20000); try { return chatEcrit_(al, Object.assign({}, req, { action: req.action.slice(1) }), false); } finally { lk.releaseLock(); } }   // … et écriture, comme depuis la page invités
    if (req.action === 'coms') return { ok: true, counts: comCounts_(al) };
    if (req.action === 'comget') return { ok: true, list: (comData_(al).c[String(req.id || '')] || []).map((x, i) => Object.assign({ i: i }, x)) };
    if (req.action === 'com' || req.action === 'comdel') { const lk = LockService.getScriptLock(); lk.waitLock(25000); try { return req.action === 'com' ? com_(al, req) : comDel_(al, req); } finally { lk.releaseLock(); } }
    if (req.action === 'parties') return Object.assign({ ok: true, livre: livreOn_(al), fetes: ogmQui_(al), portraits: (portConf_(al) || {}).hotes || [] }, partiesHeures_(al));   // 🎉 heures des grandes parties (onglet « Vos photos » rangé par partie)
    const lk = LockService.getScriptLock(); lk.waitLock(25000); try { return like_(al, String(req.name || ''), String(req.id || ''), !!req.on, role_(al, String(req.pw || '')) === 'admin'); } finally { lk.releaseLock(); }
  }
  if ((req.action === 'urgget' || req.action === 'urgset') && !req.evt) {   // ⭐ urgences, réglage général (sans album)
    if (!req.pw || String(req.pw) !== props_().getProperty('ADMIN_PW')) { Utilities.sleep(800); return { ok: false, error: 'pw' }; }
    if (req.action === 'urgget') return { ok: true, urg: urgGlobal_() };
    const net = urgNet_(req.urg); props_().setProperty('URG', JSON.stringify(net)); return { ok: true, urg: net };
  }
  /* 🖨 programme d'impression du Mac (imprimante DNP reliée par câble) : file d'attente de tous les albums, mot de passe Alexis */
  if (req.action === 'impnext' || req.action === 'impfait' || req.action === 'impliste') {
    if (!req.pw || String(req.pw) !== props_().getProperty('ADMIN_PW')) { Utilities.sleep(800); return { ok: false, error: 'pw' }; }
    if (req.action === 'impnext') return impNext_(req);
    if (req.action === 'impliste') return impListe_(String(req.album || ''));
    const lk = LockService.getScriptLock(); lk.waitLock(20000); try { return impFait_(req); } finally { lk.releaseLock(); }
  }
  /* Espace clients : tableau de bord et création d'un événement (Alexis seulement, sans album précis) */
  if (req.action === 'evlist' || req.action === 'evav' || req.action === 'evcreate' || req.action === 'evdelete' || req.action === 'defiadd' || req.action === 'defiimport' || req.action === 'defiren') {
    if (!req.pw || String(req.pw) !== props_().getProperty('ADMIN_PW')) { Utilities.sleep(800); return { ok: false, error: 'pw' }; }
    if (req.action === 'evlist') return evList_();
    if (req.action === 'evav') return evAv_(String(req.album || ''), String(req.av || ''));
    if (req.action === 'defiimport') return defiImport_(String(req.url || ''));
    if (req.action === 'defiren') {   // renommer un modèle (le nom = le titre du défi)
      const f = DriveApp.getFileById(String(req.id || '')); if (f.getParents().next().getId() !== defiFolder_().getId()) return { ok: false, error: 'hors défis' };
      f.setName(String(req.name || '').replace(/[\/\\:*?"<>|]/g, ' ').slice(0, 120)); CacheService.getScriptCache().remove('defis1'); return { ok: true };
    }
    if (req.action === 'defiadd') {   // ajout d'un modèle de défi photo dans « _Défis photo » (Alexis)
      const bytes = Utilities.base64Decode(String(req.data || '')), mime = String(req.mime || 'image/jpeg');
      if (!bytes.length || bytes.length > 20e6 || !/^image\//.test(mime)) return { ok: false, error: 'image' };
      const name = String(req.name || 'défi.jpg').replace(/[\/\\:*?"<>|]/g, ' ').slice(0, 120), fo = defiFolder_();
      if (fo.getFilesByName(name).hasNext()) return { ok: true, skipped: true };
      const f = fo.createFile(Utilities.newBlob(bytes, mime, name)); CacheService.getScriptCache().remove('defis1'); return { ok: true, id: f.getId() };
    }
    if (req.action === 'evdelete') { const lk = LockService.getScriptLock(); lk.waitLock(25000); try { return evDelete_(String(req.album || '')); } finally { lk.releaseLock(); } }
    const lk = LockService.getScriptLock(); lk.waitLock(25000); try { return evCreate_(req.fiche || {}); } finally { lk.releaseLock(); }
  }
  const album = String(req.album || '');
  if (!/^[\w-]{10,}$/.test(album)) return { ok: false, error: 'album' };
  /* jeton d'envoi temporaire (30 min) créé par Alexis : n'autorise que l'ajout de photos (putfiles) */
  if (req.action === 'putfiles' && req.token) {
    const tk = props_().getProperty('upl_' + album);
    if (!tk || tk.split('|')[0] !== String(req.token) || Date.now() > +tk.split('|')[1]) return { ok: false, error: 'jeton' };
    const lk = LockService.getScriptLock(); lk.waitLock(20000); try { return putFiles_(album, req); } finally { lk.releaseLock(); }
  }
  if (/^rv(etat|put|sync|cle|cmd|liste|img)$/.test(req.action)) return rv_(album, req);   // ✨ révélation photos
  if (req.action === 'binget' && req.k && CacheService.getScriptCache().get('gk_' + album) === String(req.k)) return binInvite_(album, req);   // 🎭 relu souvent par tous les téléphones : clé vérifiée en mémoire
  /* « Vos photos » : envoi par les invités, sans mot de passe, avec la clé du lien invités (k) créée par Alexis */
  if (req.action === 'guestcheck' || req.action === 'guestput' || req.action === 'facefind' || req.action === 'faceerase' || req.action === 'faceadd' || req.action === 'guestvid' || req.action === 'guestaudio' || req.action === 'facefb' || req.action === 'guestdup' || req.action === 'defires' || req.action === 'misres' || req.action === 'gstlist' || req.action === 'ecrget' || req.action === 'guestmsg' || req.action === 'eclair' || req.action === 'tplget' || req.action === 'chatget' || req.action === 'chatpost' || req.action === 'chatdel' || req.action === 'chatreac' || req.action === 'binget' || req.action === 'binjoin' || req.action === 'bintrouve' || req.action === 'binscan' || req.action === 'binnom' || req.action === 'iapb' || req.action === 'pbtir') {
    const k = props_().getProperty('gst_' + album);
    /* recherche par selfie depuis la vitrine (sans clé) : permise pour tout album publié (dossier « Photos »), comme les cœurs */
    const vitrine = !req.k && /^face(find|fb|erase|add)$/.test(req.action) && (() => { try { const pa = DriveApp.getFolderById(album).getParents(); return pa.hasNext() && pa.next().getName() === 'Photos'; } catch (e) { return false; } })();
    /* clé du QR livre d'or : seulement le livre d'or (vérification, vocal, écrit, message vidéo), rien d'autre de la page invités */
    const livreSeul = !!k && !!req.k && String(req.k) === livreKey_(album, k);
    if (livreSeul && !(/^guest(check|audio|msg)$/.test(req.action) || (req.action === 'guestvid' && req.msg === true))) { Utilities.sleep(800); return { ok: false, error: 'lien' }; }
    if (!vitrine && !livreSeul && (!k || k !== String(req.k || ''))) { Utilities.sleep(800); return { ok: false, error: 'lien' }; }
    if (/^bin(get|join|trouve|scan|nom)$/.test(req.action)) { CacheService.getScriptCache().put('gk_' + album, k, 600); return binInvite_(album, req); }   // 🎭 binômes tout numérique
    if (req.action === 'defires') return defiRes_(album);
    if (req.action === 'misres') return misRes_(album);
    if (req.action === 'gstlist') return gstVue_(album, gstList_(album));
    if (req.action === 'ecrget') return { ok: true, ecr: ecrEtat_(album), nv: nvListe_(album) };
    if (req.action === 'guestmsg') return guestMsg_(album, req);
    if (req.action === 'chatget') return chatGet_(album, req, false);
    if (/^chat(post|del|reac)$/.test(req.action)) { const lk = LockService.getScriptLock(); lk.waitLock(20000); try { return chatEcrit_(album, req, false); } finally { lk.releaseLock(); } }
    if (req.action === 'eclair') { const lk = LockService.getScriptLock(); lk.waitLock(20000); try { return eclair_(album, req); } finally { lk.releaseLock(); } }
    if (req.action === 'guestcheck') { const og = ogmFile_(album); return { ok: true, fin: (evtGet_(album) || {}).to || '', faces: true, roles: rolesFiche_(album), defis: defisAlbum_(album), defisPb: pbOn_(album) ? defisAlbum_(album, true) : [], missions: misConf_(album), livre: livreOn_(album), binomes: binConf_(album), portrait: portConf_(album), tpl: pbOn_(album) ? tplListe_(album) : [], eclairs: (ecrEtat_(album).src || {}).eclair !== false, rev: rvPub_(album, req.sec), chat: (d => !d.off || d.l.length > 0)(chatData_(album)),   /* 💬 clôturé par Alexis : reste lisible s'il y a des messages */ imp: pbOn_(album) ? impPub_(album, req.ip) : null, ia: iaPub_(album), plus: pbpPub_(album), fond: pbOn_(album) && (pbpConf_(album).fond || appFond_(album, req.ip)) ? 1 : 0, accueil: og ? { id: og.getId(), name: og.getName(), who: ogmQui_(album), mime: og.getMimeType(), t: loText_(album, og.getId()), le: (() => { try { return JSON.parse(og.getDescription() || '{}').le || ''; } catch (e) { return ''; } })() } : null }; }
    if (req.action === 'tplget') { const t = tplListe_(album).find(x => x.id === String(req.id || '')); if (!t) return { ok: false, error: 'template' };
      const b = DriveApp.getFileById(t.id).getBlob(); return { ok: true, mime: b.getContentType(), data: Utilities.base64Encode(b.getBytes()) }; }
    if (req.action === 'pbtir') return pbpTirage_(album, String(req.id || ''));   // 🎁 un ticket par photo du photobooth
    if (req.action === 'iapb') return iaInvite_(album, req);   // ✨ photobooth IA : refusé tant qu'Alexis ne l'a pas activé pour cet événement
    if (req.action === 'guestaudio') return guestAudio_(album, req);
    if (req.action === 'guestdup') return { ok: true, dup: dupCheck_(album, req.h || []) };
    if (req.action === 'facefind') return faceFind_(album, req);
    if (req.action === 'guestvid') return guestVid_(album, req);
    if (req.action === 'facefb') return faceFb_(album, String(req.sid || ''), req.oui || [], req.non || [], String(req.ref || ''));
    if (req.action === 'faceadd') return faceAdd_(album, String(req.sid || ''), req.photos || []);
    if (req.action === 'faceerase') return faceErase_(album, String(req.sid || ''));
    return guestPut_(album, req);   // sans verrou global : plusieurs photos peuvent arriver en même temps
  }
  /* complices : un ami des clients prépare une animation surprise avec son propre code (les clients n'en voient rien) */
  if (req.action === 'cplget' || req.action === 'cplput' || req.action === 'cplcat') {
    const d = espData_(album), c = String(req.c || '').toUpperCase(), cp = d && (d.complices || []).find(x => x.code === c);
    if (!cp) { Utilities.sleep(800); return { ok: false, error: 'code' }; }
    if (req.action === 'cplcat') return cp.jeu === 'm12' ? jeuCat_() : { ok: false, error: 'jeu' };
    if (cp.jeu === 'm12') {   // jeu des 12 mois confié en secret : le complice prépare le calendrier, les clients n'en voient rien
      if (req.action === 'cplget') { const r = d.rep || {}, rep = {}; Object.keys(r).forEach(k => { if (/^fete\d/.test(k)) rep[k] = r[k]; });
        const f = d.fiche || {}; return { ok: true, nom: cp.nom, jeu: 'm12', fiche: { titre: f.titre || '', date: f.date || '', type: f.type || '', prenoms: f.prenoms || '' }, rep: rep, contenu: (d.jeux || {}).m12 || {} }; }
      const lk = LockService.getScriptLock(); lk.waitLock(25000);
      try { const txt = JSON.stringify(req.contenu || {}); if (txt.length > 90000) return { ok: false, error: 'trop long' };
        const dd = espData_(album); dd.jeux = dd.jeux || {}; const prev = dd.jeux.m12 || {}, nv = JSON.parse(txt);
        nv.sid = prev.sid || ''; nv.sync = prev.sync || ''; nv.secret = true; if (prev.pdfs) nv.pdfs = prev.pdfs; nv.maj = stamp_(); nv.par = cp.nom; dd.jeux.m12 = nv;
        if (req.resume) dd.hist.push({ le: stamp_(), par: cp.nom + ' (complice)', champ: 'jeu.m12', avant: '', apres: String(req.resume).slice(0, 600) });
        dd.hist = dd.hist.slice(-3000); espSave_(album, dd); return { ok: true }; } finally { lk.releaseLock(); }
    }
    if (req.action === 'cplget') { const r = d.rep || {}, noms = [1, 2, 3, 4].map(i => String(r['fete' + i] || '').trim()).filter(x => x && x !== 'À définir ensemble');
      return { ok: true, nom: cp.nom, jeu: cp.jeu, titre: (d.fiche || {}).titre || '', date: (d.fiche || {}).date || '', noms: noms.length ? noms : String((d.fiche || {}).prenoms || '').split(/\s*(?:,|&|\bet\b)\s*/i).filter(String), contenu: ((d.secretJeux || {})[cp.jeu]) || {} }; }
    const lk = LockService.getScriptLock(); lk.waitLock(25000);
    try { const txt = JSON.stringify(req.contenu || {}); if (txt.length > 60000) return { ok: false, error: 'trop long' };
      const dd = espData_(album); dd.secretJeux = dd.secretJeux || {}; dd.secretJeux[cp.jeu] = JSON.parse(txt); dd.secretJeux[cp.jeu].maj = stamp_(); dd.secretJeux[cp.jeu].par = cp.nom;
      espSave_(album, dd); return { ok: true }; } finally { lk.releaseLock(); }
  }
  const role = role_(album, String(req.pw || ''));
  if (!role) { Utilities.sleep(800); return { ok: false, error: 'pw' }; }

  // lectures seules : sans verrou, pour pouvoir en servir plusieurs en parallèle
  if (req.action === 'espget') return espGet_(album, role);
  if (req.action === 'tirget') return tirVue_(album, role, tirData_(album));   // 🛒 panier d'impression et commandes de tirages (clients connectés et Alexis)
  if (req.action === 'jeucat') return jeuCat_();
  if (req.action === 'musiques') {   // base musicale d'Alexis (export de sa bibliothèque Bingo Disco, chemins Dropbox) ; les clients ne voient que les Playlists 320 kbps
    const it = espFolder_().getFilesByName('musiques-12mois.json'); if (!it.hasNext()) return { ok: false, error: 'base absente' };
    if (role !== 'admin') {
      const B = JSON.parse(it.next().getBlob().getDataAsString()), garde = {}, dirs = [];
      B.dirs.forEach((dd, i) => { if (dd.indexOf(MUS_CLIENT) === 0 && !/\/_/.test(dd.slice(MUS_CLIENT.length))) { garde[i] = dirs.length; dirs.push(dd); } });   // sans tes dossiers de travail « _A importer »…
      const t = B.t.filter(x => garde[x[0]] != null).map(x => [garde[x[0]]].concat(x.slice(1)));
      return { ok: true, dbx: !!props_().getProperty('DBX_REFRESH'), base: JSON.stringify({ v: B.v, dirs: dirs, tags: B.tags || [], t: t, map: {} }) };
    }
    const cd = props_().getProperty('MUS_COURSE');   // musique de course par défaut d'Alexis (pour tous ses clients)
    return { ok: true, dbx: !!props_().getProperty('DBX_REFRESH'), base: it.next().getBlob().getDataAsString(), course: cd ? JSON.parse(cd) : { mode: 'alternance', l: [{ p: '/Musique/Playlists 320 kbps/Benny Hill (F5).mp3', titre: 'Benny Hill', artiste: '', d: 0 }] }, sons: JSON.parse(props_().getProperty('MUS_SONS') || '{}') };
  }
  /* 🎧 Écoute depuis Dropbox (Alexis) : il colle lui-même la clé et le secret de son appli Dropbox, puis le code d'autorisation */
  if (req.action === 'dbxsetup') {   // connexion PKCE : Dropbox renvoie le code sur /espace/dropbox.html, personne ne recopie rien
    if (role !== 'admin') return { ok: false, error: 'admin' };
    const code = String(req.code || '').trim(), ver = String(req.verifier || '').trim(), redir = String(req.redirect || '');
    if (!code || !ver) return { ok: false, error: 'code manquant' };
    const r = UrlFetchApp.fetch('https://api.dropboxapi.com/oauth2/token', { method: 'post', muteHttpExceptions: true,
      payload: { grant_type: 'authorization_code', code: code, client_id: DBX_APP, code_verifier: ver, redirect_uri: redir } });
    const j = JSON.parse(r.getContentText() || '{}');
    if (!j.refresh_token) return { ok: false, error: 'Dropbox : ' + (j.error_description || j.error || r.getResponseCode()) };
    props_().setProperty('DBX_REFRESH', j.refresh_token);
    CacheService.getScriptCache().put('dbx_at', j.access_token, 3 * 3600);
    return { ok: true };
  }
  if (req.action === 'dbxlink') {   // lien temporaire (4 h) vers le fichier, pour l'écouter dans la page
    const p = String(req.p || ''); if (!/^\//.test(p) || /(^|\/)\.\.(\/|$)/.test(p)) return { ok: false, error: 'chemin' };   /* refuse « /../ », pas « Ah... » dans un titre */
    if (role !== 'admin' && p.indexOf(MUS_CLIENT + '/') !== 0 && !(album && p.indexOf('/' + FICH_DOSSIER + '/' + evNomDossier_(album) + '/') > 0) && preChemins_().indexOf(p) < 0) return { ok: false, error: 'admin' };   // + ses préconisations + les fichiers joints de SON événement   // le client n'écoute que les Playlists 320 kbps
    const t = dbxToken_(); if (!t) return { ok: false, error: 'Dropbox non connecté' };
    const r = UrlFetchApp.fetch('https://api.dropboxapi.com/2/files/get_temporary_link', { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + t }, payload: JSON.stringify({ path: p }) });
    const j = JSON.parse(r.getContentText() || '{}');
    return j.link ? { ok: true, link: j.link } : { ok: false, error: (j.error_summary || r.getResponseCode() + '').slice(0, 120) };
  }
  /* 📅 jeu des 12 mois dans la galerie (docs/album/jeu12.html), Alexis seul */
  if (req.action === 'j12sig') return role === 'admin' ? j12Sig_(album, req) : { ok: false, error: 'admin' };
  if (req.action === 'muspre') {   // ⭐ préconisations d'Alexis (objet / gage → morceau), proposées d'office aux clients
    if (role !== 'admin' && role !== 'couple') return { ok: false, error: 'accès' };
    return { ok: true, map: preMap_() };
  }
  if (req.action === 'dbxpart') return role === 'admin' ? dbxPart_(req) : { ok: false, error: 'admin' };
  if (req.action === 'sonsdef') {   // « ⭐ Mes sons habituels » du jeu des 12 mois, proposés pour les prochains événements
    if (role !== 'admin') return { ok: false, error: 'admin' };
    const o = {}, un = m => ({ p: String(m.p).slice(0, 400), titre: String(m.titre || '').slice(0, 120), artiste: String(m.artiste || '').slice(0, 120), d: Math.max(0, +m.d || 0) });
    ['intro', 'annonce', 'elimination', 'gage', 'transition', 'finale', 'bonne', 'mauvaise'].forEach(k => { const m = (req.sons || {})[k]; if (m && m.p) o[k] = un(m); });
    const txt = JSON.stringify(o); if (txt.length > 8500) return { ok: false, error: 'trop long' };
    props_().setProperty('MUS_SONS', txt); return { ok: true, n: Object.keys(o).length };
  }
  if (req.action === 'musidees') {   // suggestions de moments (écran Musique) : la liste d'Alexis, modifiable par lui seul
    if (req.idees) {
      if (role !== 'admin') return { ok: false, error: 'admin' };
      const I = {}; ['tous', 'mariage', 'bapteme', 'anniv', 'autre'].forEach(k => { I[k] = (Array.isArray(req.idees[k]) ? req.idees[k] : []).map(x => String(x).trim().slice(0, 80)).filter(String).slice(0, 60); });
      props_().setProperty('MUS_IDEES', JSON.stringify(I)); return { ok: true, idees: I };
    }
    const v = props_().getProperty('MUS_IDEES'); return { ok: true, idees: v ? JSON.parse(v) : null };
  }
  if (req.action === 'deezer') {   // recherche Deezer (API publique) pour l'écran Musique : titres + extrait 30 s
    const u = req.id ? 'https://api.deezer.com/track/' + encodeURIComponent(String(req.id).replace(/\D/g, '')) : 'https://api.deezer.com/search?limit=25&q=' + encodeURIComponent(String(req.q || '').slice(0, 100));
    const j = JSON.parse(UrlFetchApp.fetch(u, { muteHttpExceptions: true }).getContentText() || '{}');
    const L = req.id ? (j.id ? [j] : []) : (j.data || []);
    return { ok: true, res: L.map(x => ({ id: String(x.id), titre: x.title || '', artiste: (x.artist || {}).name || '', album: (x.album || {}).title || '', dur: x.duration || 0, preview: x.preview || '', lien: x.link || '' })) };
  }
  if (req.action === 'youtube') {   // recherche YouTube (Data API v3, clé YT_KEY) pour l'écran Musique ; écoute par le lecteur YouTube intégré
    const key = props_().getProperty('YT_KEY'); if (!key) return { ok: false, error: 'clé YouTube à ajouter (réglage Alexis)' };
    const r = UrlFetchApp.fetch('https://www.googleapis.com/youtube/v3/search?' + ['part=snippet', 'type=video', 'maxResults=20', 'videoEmbeddable=true', 'regionCode=FR', 'q=' + encodeURIComponent(String(req.q || '').slice(0, 100)), 'key=' + encodeURIComponent(key)].join('&'), { muteHttpExceptions: true });
    const j = JSON.parse(r.getContentText() || '{}'); if (r.getResponseCode() !== 200) return { ok: false, error: ((j.error || {}).message || r.getResponseCode() + '').slice(0, 160) };
    const dec = t => String(t || '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    return { ok: true, res: (j.items || []).map(x => ({ id: (x.id || {}).videoId, titre: dec((x.snippet || {}).title), chaine: dec((x.snippet || {}).channelTitle), img: (((x.snippet || {}).thumbnails || {}).medium || {}).url || '' })).filter(x => x.id) };
  }
  if (req.action === 'urgget' || req.action === 'urgset') {   // ⭐ urgences : niveau 0-3 par chose à remplir ; réglage général (URG) + réglage propre à un événement (d.urg)
    if (role !== 'admin') return { ok: false, error: 'admin' };
    if (req.action === 'urgget') return { ok: true, urg: urgGlobal_(), evt: (espData_(album) || {}).urg || {} };
    const net = urgNet_(req.urg);
    const lk = LockService.getScriptLock(); lk.waitLock(25000);
    try { const d = espData_(album); if (!d) return { ok: false, error: 'événement' }; d.urg = net; espSave_(album, d); return { ok: true, urg: net }; } finally { lk.releaseLock(); }
  }
  if (req.action === 'ytkey') {   // Alexis colle sa clé YouTube Data API (jamais renvoyée au navigateur)
    if (role !== 'admin') return { ok: false, error: 'admin' };
    if (req.get) return { ok: true, has: !!props_().getProperty('YT_KEY') };
    const k = String(req.key || '').trim(); if (!/^AIza[0-9A-Za-z_\-]{30,}$/.test(k)) return { ok: false, error: 'clé invalide (elle commence par AIza)' };
    props_().setProperty('YT_KEY', k); return { ok: true, has: true };
  }
  if (req.action === 'ogminfo') {   // espace (client ou Alexis) : le message d'accueil du livre d'or déjà enregistré
    if (role !== 'admin' && role !== 'client') return { ok: false, error: 'accès' };
    const og = ogmFile_(album); return { ok: true, accueil: og ? { id: og.getId(), le: (() => { try { return JSON.parse(og.getDescription() || '{}').le || ''; } catch (e) { return ''; } })() } : null };
  }
  if (req.action === 'bdthemes') {   // playlists Bingo Disco cochées « public » dans l'application (fichier _themes_publics.json écrit par Bingo Disco dans Dropbox)
    const c = CacheService.getScriptCache(), hit = c.get('bd_themes'); if (hit) return JSON.parse(hit);
    const t = dbxToken_(); if (!t) return { ok: false, error: 'Dropbox non connecté' };
    const r = UrlFetchApp.fetch('https://content.dropboxapi.com/2/files/download', { method: 'post', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + t, 'Dropbox-API-Arg': JSON.stringify({ path: '/Programmation/Python/Bingo Musical/Bingo Musical/Musiques/_themes_publics.json' }).replace(/[\u007f-\uffff]/g, ch => '\\u' + ('000' + ch.charCodeAt(0).toString(16)).slice(-4)) } });
    if (r.getResponseCode() !== 200) return { ok: false, error: 'liste absente' };
    let d; try { d = JSON.parse(r.getContentText('UTF-8')); } catch (e) { return { ok: false, error: 'liste illisible' }; }
    const out = { ok: true, maj: d.maj || '', themes: (d.themes || []).map(x => ({ label: String(x.label || '').normalize('NFC'), emoji: x.emoji || '', desc: x.desc || '', count: x.count || 0 })).filter(x => x.label) };
    c.put('bd_themes', JSON.stringify(out), 1800); return out;
  }
  if (req.action === 'gemkey') {   // Alexis colle sa clé Gemini (IA qui lit les listes d'invités jointes : photo, PDF, Word) ; jamais renvoyée au navigateur
    if (role !== 'admin') return { ok: false, error: 'admin' };
    if (req.get) return { ok: true, has: !!props_().getProperty('GEMINI_KEY') };
    const k = String(req.key || '').replace(/[\s\u200b-\u200d\ufeff"'«»]/g, '');   // espaces, retours à la ligne, guillemets collés avec la clé
    if (!/^[0-9A-Za-z_.\-]{20,200}$/.test(k)) return { ok: false, error: 'ce n\'est pas une clé (' + k.length + ' caractères, début « ' + k.slice(0, 4) + ' »)' };
    /* on vérifie auprès de Google avant d'enregistrer */
    const t = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', { headers: { 'x-goog-api-key': k }, muteHttpExceptions: true });
    if (t.getResponseCode() !== 200) { let m = ''; try { m = JSON.parse(t.getContentText()).error.message; } catch (e) {} return { ok: false, error: 'Google refuse cette clé : ' + (m || t.getResponseCode()).toString().slice(0, 140) }; }
    props_().setProperty('GEMINI_KEY', k); return { ok: true, has: true };
  }
  if (req.action === 'binia') {   // 🎭 binômes : « Buffy » → univers, catégorie, public et duo / trio / quatuor de personnages (Gemini)
    if (role !== 'admin' && role !== 'client') return { ok: false, error: 'accès' };
    return binIA_(String(req.q || '').slice(0, 80), (Array.isArray(req.cats) ? req.cats : []).map(String).slice(0, 40));
  }
  if (req.action === 'invia') {   // 📎 liste d'invités jointe (photo, PDF, texte de Word) → Gemini → [{n, a, g, c}]
    if (role !== 'admin' && role !== 'client') return { ok: false, error: 'accès' };
    return invIA_(req);
  }
  if (req.action === 'm3u') {   // playlist M3U des moments clés dans le Dropbox d'Alexis : « Moment - Artiste - Titre »
    if (role !== 'admin') return { ok: false, error: 'admin' };
    return m3u_(album);
  }
  if (req.action === 'musdef') {   // « ⭐ Par défaut pour tous » : la liste de course proposée d'office aux prochains clients
    if (role !== 'admin') return { ok: false, error: 'admin' };
    const c = req.course || {}, l = (Array.isArray(c.l) ? c.l : []).filter(m => m && m.p).slice(0, 20).map(m => ({ p: String(m.p).slice(0, 400), titre: String(m.titre || '').slice(0, 120), artiste: String(m.artiste || '').slice(0, 120), d: Math.max(0, +m.d || 0) }));
    props_().setProperty('MUS_COURSE', JSON.stringify({ mode: ['alternance', 'aleatoire', 'unique'].indexOf(c.mode) >= 0 ? c.mode : 'alternance', l: l }));
    return { ok: true };
  }
  if (req.action === 'cpladd' || req.action === 'cpldel') {   // les clients (ou Alexis) confient une animation à un ami
    const lk = LockService.getScriptLock(); lk.waitLock(25000);
    try { const d = espData_(album) || { fiche: {}, statut: 'contact', cree: stamp_(), hist: [] }; d.complices = d.complices || [];
      if (req.action === 'cpldel') { d.complices = d.complices.filter(x => x.code !== String(req.code || '')); espSave_(album, d); return { ok: true }; }
      const nom = String(req.nom || '').trim().slice(0, 60); if (nom.length < 2) return { ok: false, error: 'prénom' };
      let code = ''; for (let i = 0; i < 6; i++) code += EVT_ABC[Math.floor(Math.random() * EVT_ABC.length)];
      const cp = { code: code, nom: nom, tel: String(req.tel || '').slice(0, 40), jeu: String(req.jeu || 'diff').replace(/\W/g, '').slice(0, 20), le: stamp_() };
      if (cp.jeu === 'm12') { d.jeux = d.jeux || {}; d.jeux.m12 = d.jeux.m12 || {}; d.jeux.m12.secret = true; }   // dès qu'il est confié, les clients ne voient plus le contenu
      d.complices.push(cp); d.hist.push({ le: stamp_(), par: role === 'admin' ? 'Alexis' : 'Client', champ: 'complice', avant: '', apres: nom + ' (' + cp.jeu + ')' });
      espSave_(album, d); return { ok: true, complice: cp }; } finally { lk.releaseLock(); }
  }
  if (req.action === 'espsecret') {   // notes secrètes d'Alexis : jamais renvoyées au client
    if (role !== 'admin') return { ok: false, error: 'admin' };
    const lk = LockService.getScriptLock(); lk.waitLock(25000);
    try { const d = espData_(album) || { fiche: {}, statut: 'contact', cree: stamp_(), hist: [] };
      d.secret = (Array.isArray(req.secret) ? req.secret : []).slice(0, 100).map(x => { const o = { t: String(x.t || '').slice(0, 1000), fait: !!x.fait, le: String(x.le || stamp_()).slice(0, 20) };
        if (/^(J[+-]\d \d\d:\d\d|\d\d:\d\d)$/.test(x.h || '')) o.h = x.h;   // heure du moment secret
        if (Array.isArray(x.mus)) o.mus = x.mus.slice(0, 5).map(m => ({ src: String(m.src || '').slice(0, 10), titre: String(m.titre || '').slice(0, 200), artiste: String(m.artiste || '').slice(0, 200), p: String(m.p || '').slice(0, 500), id: m.id || '', d: +m.d || 0 })).filter(m => m.titre);
        return o; }).filter(x => x.t);
      espSave_(album, d); return { ok: true }; } finally { lk.releaseLock(); }
  }
  if (req.action === 'trameedit') {   // Alexis modifie un groupe de la trame des binômes (nom, catégorie, public, personnages)
    if (role !== 'admin') return { ok: false, error: 'admin' };
    const lk = LockService.getScriptLock(); lk.waitLock(25000); try { return trameEdit_(String(req.id || ''), String(req.nom || ''), String(req.cat || 'Personnalisé'), String(req.pub || 'Tous'), req.membres || []); } finally { lk.releaseLock(); }
  }
  if (req.action === 'trameadd') {   // un groupe proposé par un client rejoint la trame des binômes (Alexis)
    if (role !== 'admin') return { ok: false, error: 'admin' };
    const lk = LockService.getScriptLock(); lk.waitLock(25000); try { return trameAdd_(String(req.cat || 'Personnalisé'), req.membres || [], String(req.pub || 'Tous'), String(req.nom || '')); } finally { lk.releaseLock(); }
  }
  if (req.action === 'espjeu' || req.action === 'jeusync') {
    const lk = LockService.getScriptLock(); lk.waitLock(25000);
    try { return req.action === 'espjeu' ? espJeu_(album, role, String(req.g || ''), req.data || {}, String(req.resume || ''), String(req.who || '')) : jeuSync_(album, role, String(req.g || '')); } finally { lk.releaseLock(); }
  }
  if (req.action === 'jeupdf') return jeuPdf_(album, role, String(req.g || ''), role === 'admin' ? 'Alexis' : (String(req.who || '').slice(0, 60) || 'Client'));
  if (req.action === 'espforms') return role === 'admin' ? espForms_() : { ok: false, error: 'admin' };
  if (req.action === 'esprep' || req.action === 'espouvre') {
    const lk = LockService.getScriptLock(); lk.waitLock(25000);
    try { return req.action === 'esprep' ? espRep_(album, role, req.rep || {}, String(req.who || ''), String(req.src || '')) : espOuvre_(album, role, !!req.on); } finally { lk.releaseLock(); }
  }
  if (req.action === 'espput' || req.action === 'espstatut') {
    const lk = LockService.getScriptLock(); lk.waitLock(25000);
    try { return req.action === 'espput' ? espPut_(album, role, req.champs || {}, String(req.who || '')) : espStatut_(album, role, String(req.statut || ''), String(req.note || '')); } finally { lk.releaseLock(); }
  }
  if (req.action === 'head') return head_(album, req, role);
  if (req.action === 'dupscan') return { ok: true, files: albumFiles_(album).map(f => ({ id: f.id, name: f.name, folder: f.folder, mime: f.mimeType, md5: f.md5, size: +f.size || 0,
    dur: f.videoMediaMetadata ? +f.videoMediaMetadata.durationMillis || 0 : 0, w: (f.imageMediaMetadata || f.videoMediaMetadata || {}).width || 0, h: (f.imageMediaMetadata || f.videoMediaMetadata || {}).height || 0, desc: f.description || '' })) };
  if (req.action === 'facebo') return faceBo_(album, req);   // 🙂 visages pour le Best of : Alexis et clients connectés seulement (jamais le lien invités)
  if (req.action === 'file') return file_(album, String(req.fileId || ''), role);
  if (req.action === 'raws') return raws_(album);          // négatifs fermés au public : liste, aperçus et fichiers servis aux seules personnes connectées
  if (req.action === 'histth') return role === 'admin' ? histTh_(album, req.ids || []) : { ok: false, error: 'admin' };   // vignettes des anciennes versions (_historique peut être fermé au public)
  if (req.action === 'putthumbs') return role === 'admin' ? putThumbs_(album, req.items || []) : { ok: false, error: 'admin' };   // aperçus des négatifs, plusieurs envois à la fois
  if (req.action === 'putvid') return role === 'admin' ? putVid_(album, req) : { ok: false, error: 'admin' };   // 🎬 vidéos du jeu des 12 mois envoyées par le programme du Mac
  if (req.action === 'rawth') return rawTh_(album, req.ids || []);
  if (req.action === 'part') return part_(album, req, role);
  if (req.action === 'galvide') return role === 'admin' ? galVide_(album, req) : { ok: false, error: 'admin' };   // 🗑 vider la galerie (Alexis seul), hors verrou : les envois des autres événements n'attendent pas

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    switch (req.action) {
      case 'login':
        return { ok: true, role: role, hasCouplePw: !!props_().getProperty('pw_' + album),
                 coupleEdit: props_().getProperty('edit_' + album) === '1', guestEdit: gedOn_(album), settings: settings_(), ...state_(album) };
      case 'settings':  // réglages généraux d'Alexis (valables pour tous les albums)
        if (role !== 'admin') return { ok: false, error: 'admin' };
        const cur = Object.assign(settings_(), req.settings || {});
        props_().setProperty('SETTINGS', JSON.stringify(cur).slice(0, 8000));
        return { ok: true, settings: cur };
      case 'editcfg':   // autoriser (ou non) les clients à retoucher les photos
        if (role !== 'admin') return { ok: false, error: 'admin' };
        props_().setProperty('edit_' + album, req.on ? '1' : '0');
        return { ok: true, coupleEdit: !!req.on };
      case 'oskey':     // 🔔 clé API REST OneSignal : enregistrée par Alexis depuis la galerie, jamais renvoyée ni journalisée (sans key : dit seulement si une clé existe)
        if (role !== 'admin') return { ok: false, error: 'admin' };
        if (req.key) { const k = String(req.key).trim(); if (k.length < 20 || k.length > 300 || /\s/.test(k)) return { ok: false, error: 'clé' }; props_().setProperty('ONESIGNAL_KEY', k); }
        return { ok: true, has: !!props_().getProperty('ONESIGNAL_KEY') };
      case 'geditcfg':  // autoriser (ou non) les invités à retoucher (en copie) ; ouvert par défaut
        if (role !== 'admin') return { ok: false, error: 'admin' };
        props_().setProperty('gedit_' + album, req.on ? '1' : '0');
        return { ok: true, guestEdit: !!req.on };
      case 'gkeep':     // garder la retouche d'un invité : elle remplace l'original (Alexis ou clients), l'original part dans l'historique
        return gedKeep_(album, role, req);
      case 'save':      // enregistrer une retouche (remplacement ou copie), version principale + version jumelle éventuelle
        if (role !== 'admin' && props_().getProperty('edit_' + album) !== '1') return { ok: false, error: 'retouche non autorisée' };
        return save_(album, role, req);
      case 'addbw':     // génération par lot des N&B manquantes (ou périmées) depuis la page de l'album
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return addBw_(album, req);
      case 'create':    // nouvelle photo couleur créée à partir d'un négatif
        if (role !== 'admin' && props_().getProperty('edit_' + album) !== '1') return { ok: false, error: 'retouche non autorisée' };
        return create_(album, role, req);
      case 'triget':    // tri automatique des négatifs : sélection enregistrée (_apercus/_tri.json)
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return triGet_(album);
      case 'triput':
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return triPut_(album, req.data);
      case 'mktoken':   // jeton d'envoi de photos, valable 30 minutes
        if (role !== 'admin') return { ok: false, error: 'admin' };
        { const tk = Utilities.getUuid(); props_().setProperty('upl_' + album, tk + '|' + (Date.now() + 30 * 60e3)); return { ok: true, token: tk }; }
      case 'putfiles':  // photos ajoutées depuis la page dans un sous-dossier de l'album (ex. Photobooth)
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return putFiles_(album, req);
      case 'iaget':     // ✨ photobooth IA : bibliothèque de thèmes, réglages de l'événement, essai sur une photo (Alexis seul)
      case 'iaset':
      case 'iabib':
      case 'iaessai':
      case 'iaetat':    // interrupteur de l'IA pour cet événement (fermé par défaut)
      case 'iaon':
        if (role !== 'admin') return { ok: false, error: 'admin' };
        if (req.action === 'iaset') return iaConfPut_(album, req.conf);
        if (req.action === 'iabib') return iaBibPut_(req.prompts);
        if (req.action === 'iaessai') return iaEssai_(album, req);
        if (req.action === 'iaetat') return iaEtat_(album);
        if (req.action === 'iaon') return iaActive_(album, req.on === true);
        return { ok: true, cle: !!props_().getProperty('GEMINI_KEY'), bib: iaBib_(), conf: iaConf_(album) };
      case 'tplput':  // 🖼 template photobooth (fond LumaBooth) : image + zones photo détectées sur la page
        if (role !== 'admin') return { ok: false, error: 'admin' };
        { const mime = String(req.mime || 'image/jpeg'); if (!/^image\/(jpeg|png)$/i.test(mime)) return { ok: false, error: 'type' };
          const bytes = Utilities.base64Decode(String(req.data || '')); if (!bytes.length || bytes.length > 25e6) return { ok: false, error: 'taille' };
          const slots = (req.slots || []).slice(0, 8).map(z => (z || []).slice(0, 4).map(v => Math.max(0, Math.min(1, +v || 0)))).filter(z => z.length === 4 && z[2] > .03 && z[3] > .03);
          if (!slots.length) return { ok: false, error: 'zones' };
          const f = subFolder_(album, '_apercus').createFile(Utilities.newBlob(bytes, mime, 'Template photobooth - ' + String(req.nom || 'fond').replace(/[\/\\]/g, ' ').slice(0, 60) + (mime === 'image/png' ? '.png' : '.jpg')));
          const T = tplData_(album); T.items.push(Object.assign({ id: f.getId(), nom: String(req.nom || 'Fond').slice(0, 60), w: +req.w || 0, h: +req.h || 0, slots: slots }, req.pp ? { pp: 1 } : {})); tplSave_(album, T);   // pp : ce qui n'est pas vert dans la case passe par-dessus la photo
          return { ok: true, tpl: T.items }; }
      case 'tpldel':
        if (role !== 'admin') return { ok: false, error: 'admin' };
        { const T = tplData_(album), id = String(req.id || ''); const x = T.items.find(t => t.id === id); if (!x) return { ok: false, error: 'template' };
          T.items = T.items.filter(t => t.id !== id); tplSave_(album, T); try { DriveApp.getFileById(id).setTrashed(true); } catch (e) {} return { ok: true, tpl: T.items }; }
      case 'tpllist':   // les clients voient leurs fonds (seul Alexis les ajoute / retire)
        return { ok: true, tpl: tplData_(album).items };
      case 'portmodele': // 🎨 photo modèle du portrait-robot importée par Alexis depuis son téléphone : rangée à part (_apercus), jamais dans le diaporama ni la galerie → pas de spoiler
        if (role !== 'admin') return { ok: false, error: 'admin' };
        { const mime = String(req.mime || 'image/jpeg'); if (!/^image\/(jpeg|png|heic|heif|webp)$/i.test(mime)) return { ok: false, error: 'type' };
          const bytes = Utilities.base64Decode(String(req.data || '')); if (!bytes.length || bytes.length > 30e6) return { ok: false, error: 'taille' };
          const nom = 'Modèle portrait - ' + String(req.hote || 'personne').replace(/[\/\\:*?"<>|]/g, ' ').slice(0, 40) + ' - ' + stamp_() + '.jpg';
          const f = subFolder_(album, '_apercus').createFile(Utilities.newBlob(bytes, mime, nom));
          return { ok: true, id: f.getId() }; }
      case 'chatadm':   // 💬 modération du chat depuis la télécommande : op = del / bloc / debloc / off / on / vider / post (sans op : lecture complète)
        if (role !== 'admin') return { ok: false, error: 'admin' };
        if (!req.op) return chatGet_(album, req, true);
        { const lk = LockService.getScriptLock(); lk.waitLock(20000); try { return chatEcrit_(album, req, true); } finally { lk.releaseLock(); } }
      case 'binadm':    // 🎭 binômes tout numérique : ouvrir, distribution complète, jouer ou non, rouvrir…
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return binAdm_(album, req);
      case 'ecrset':    // 📺 télécommande de l'écran : réglages, commandes, modération (valider / masquer une photo)
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return { ok: true, ecr: ecrSet_(album, req) };
      case 'tirput':    // 🛒 panier d'impression : ajouter, changer le nombre ou retirer des photos ; mot pour Alexis
      case 'tircode':   // 🎁 code promo saisi par les clients
      case 'tirenv':    // 🛒 les clients envoient leur panier à Alexis
        return tirClient_(album, role, req);
      case 'tirconf':   // 🛒 réglages, impression et suivi des commandes (Alexis)
      case 'tirfix':
      case 'tirst':
      case 'tirraz':
      case 'tirpromo':
      case 'tirprix':
      case 'tirbord':
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return tirAdmin_(album, req);
      case 'pbpget':    // 🎨 🔁 🎁 options en plus du photobooth : filtres, boucles animées, tirage au sort (Alexis ; les clients : filtres et fonds)
      case 'pbpset':
      case 'pbpremis':
        if (role !== 'admin') return req.action === 'pbpremis' ? { ok: false, error: 'admin' } : pbpClient_(album, req.action === 'pbpset' ? req.set || {} : null);
        if (req.action === 'pbpset') return pbpSet_(album, req.set || {});
        if (req.action === 'pbpremis') return pbpRemis_(album, String(req.code || ''), req.on !== false);
        return pbpEtat_(album);
      case 'impget':    // 🖨 impression : réglage, file d'attente, derniers tirages, état du Mac (télécommande)
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return impEtat_(album);
      case 'impset':
        if (role !== 'admin') return { ok: false, error: 'admin' };
        impSet_(album, req.set || {}); return impEtat_(album);
      case 'impapp':    // 📱 un de mes appareils : son nom, son quota pour cet événement (0 = illimité), ou l'oublier
        if (role !== 'admin') return { ok: false, error: 'admin' };
        impAppSet_(album, req); return impEtat_(album);
      case 'impreg':    // 🎚 réglages d'une DNP : luminosité, marges mesurées, tirage d'essai
        if (role !== 'admin') return { ok: false, error: 'admin' };
        { const r = impRegSet_(req); return r.ok ? impEtat_(album) : r; }
      case 'impadd':    // 🖨 Alexis imprime (ou réimprime) une photo de l'album depuis la télécommande
        if (role !== 'admin') return { ok: false, error: 'admin' };
        { const id = String(req.id || ''); if (!/^[\w-]{10,}$/.test(id) || !inAlbum_(id, album)) return { ok: false, error: 'photo' };
          const r = impAdd_(album, id, Math.max(1, Math.min(10, +req.n || 1)), 'Alexis'); return r.ok ? impEtat_(album) : r; }
      case 'impannule': // retire un tirage pas encore imprimé (ou toute la file de l'album : tout = true)
        if (role !== 'admin') return { ok: false, error: 'admin' };
        { const Q = impQ_(), garde = x => x.a !== album || (!req.tout && x.j !== String(req.j || '')); impQSave_(Q.filter(garde)); Q.filter(x => !garde(x)).forEach(impRend_); tirPompe_(); return impEtat_(album); }
      case 'guestlink': // lien (et QR code) à donner aux invités pour qu'ils ajoutent leurs photos ; reset = nouveau lien, l'ancien ne marche plus
        if (role !== 'admin') return { ok: false, error: 'admin' };
        { let k = props_().getProperty('gst_' + album);
          if (!k || req.reset) { k = Utilities.getUuid().replace(/-/g, '').slice(0, 12); props_().setProperty('gst_' + album, k); }
          return { ok: true, k: k }; }
      case 'faceget':   // reconnaissance des visages : photos déjà analysées
        if (role !== 'admin') return { ok: false, error: 'admin' };
        { const d = facesData_(album); return { ok: true, m: d.m, ids: Object.keys(d.f), faces: Object.values(d.f).reduce((n, x) => n + x.length, 0) }; }
      case 'faceput':   // empreintes calculées sur le Mac d'Alexis, ajoutées par lots
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return facePut_(album, req.items || {}, req.drop || [], String(req.m || ''));
      case 'facelist':  // selfies des invités et photos proposées, pour vérification par Alexis
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return faceList_(album);
      case 'selfieimg':
        if (role !== 'admin') return { ok: false, error: 'admin' };
        { const f = selfieFile_(album, String(req.sid || '')); return f ? { ok: true, data: Utilities.base64Encode(f.getBlob().getBytes()) } : { ok: false, error: 'selfie' }; }
      case 'facedel':
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return faceErase_(album, String(req.sid || ''));
      case 'evtget':    // code événement et créneau (QR du t-shirt)
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return { ok: true, evt: evtGet_(album) };
      case 'evtset':
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return evtSet_(album, req);
      case 'progpub': {   // publie (ou met à jour) la page du programme pour une version : client, invites, tout (Alexis seulement)
        const vue = String(req.vue || ''); if (['client', 'invites', 'tout'].indexOf(vue) < 0) return { ok: false, error: 'vue' };
        if (vue === 'tout' && role !== 'admin') return { ok: false, error: 'admin' };
        const txt = JSON.stringify(req.data || {}); if (txt.length > 60000) return { ok: false, error: 'trop long' };
        const lk = LockService.getScriptLock(); lk.waitLock(25000);
        try { const d = espData_(album) || { fiche: {}, statut: 'contact', cree: stamp_(), hist: [] }; d.prog = d.prog || {}; const p = d.prog[vue] || {};
          if (!p.tok) { p.tok = Utilities.getUuid().replace(/-/g, '').slice(0, 20); props_().setProperty('PG_' + p.tok, album + '|' + vue); }
          if (JSON.stringify(p.data || {}) !== txt) { p.data = JSON.parse(txt); p.le = stamp_(); d.prog[vue] = p; espSave_(album, d); }
          return { ok: true, tok: p.tok }; } finally { lk.releaseLock(); } }
      case 'musup':    // 📎 musique jointe par le client ou Alexis : envoyée en morceaux dans le Dropbox (dossier de l'événement, à côté des playlists M3U)
        return musUp_(album, req);
      case 'ogmput':   // message d'accueil du livre d'or, enregistré par Alexis ou les clients
        return ogmPut_(album, req, role);
      case 'setexp':    // date de fin d'accès à l'album (gestion manuelle des prolongations)
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return setExp_(album, String(req.date || ''));
      case 'setcover':  // photo de couverture de l'album : un raccourci « Couverture » à la racine de l'album
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return setCover_(album, String(req.fileId || ''));
      case 'rawmove':   // ranger les négatifs rejetés par le tri dans « Négatifs/Rejetés » (ou les remettre)
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return rawMove_(album, req);
      case 'rawprive':  // aperçus et négatifs supprimés : rangés dans le dossier Négatifs, pour suivre son partage
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return rawPrive_(album);
      case 'lo_put':    // livre d'or audio : transcriptions, noms, masquage (Alexis et clients)
        return loPut_(album, role, req);
      case 'defiwin':   // 🏆 gagnant(e) d'un défi photo, choisi par Alexis ou les clients
        { const id = String(req.fileId || ''); if (!/^[\w-]{10,}$/.test(id)) return { ok: false, error: 'fichier' };
          const f = inAlbum_(id, album); if (!f) return { ok: false, error: 'hors album' };
          let d = {}; try { d = JSON.parse(f.getDescription() || '{}'); } catch (e) { d = { note: f.getDescription() }; }
          if (req.win) d.win = true; else delete d.win; f.setDescription(JSON.stringify(d)); act_(album, { a: req.win ? 'win' : 'unwin', id: id, par: actQui_(role, req), r: role, x: d.defiT || '' }); CacheService.getScriptCache().remove('dr_' + album); return { ok: true, win: !!req.win }; }
      case 'defiretire': // ↩︎ photo envoyée au mauvais défi : on la garde, mais elle repasse dans « Vos photos » (Alexis seulement)
        if (role !== 'admin') return { ok: false, error: 'admin' };
        { const id = String(req.fileId || ''); if (!/^[\w-]{10,}$/.test(id)) return { ok: false, error: 'fichier' };
          const f = inAlbum_(id, album); if (!f) return { ok: false, error: 'hors album' };
          let d = {}; try { d = JSON.parse(f.getDescription() || '{}'); } catch (e) { d = { note: f.getDescription() }; }
          delete d.defi; delete d.defiT; delete d.win; f.setDescription(JSON.stringify(d));
          f.setName(f.getName().replace(/^D[ée]fi - /, ''));
          { const lk = LockService.getScriptLock(); lk.waitLock(25000); try { f.moveTo(subFolder_(album, GUEST_NAME)); } finally { lk.releaseLock(); } }
          ['dr_', 'gl_'].forEach(k => CacheService.getScriptCache().remove(k + album)); return { ok: true }; }
      case 'tabopt':    // 🗂 options d'un onglet : recherche de visages, écran en direct (Alexis)
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return tabOptSet_(album, req);
      case 'pbomove':   // 🗂 ranger les anciennes prises brutes du photobooth dans « Photobooth (originaux) » (Alexis)
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return pboMove_(album);
      case 'setprive':  // masquer au public (visible seulement d'Alexis et des clients connectés) ou rendre public
        { const id = String(req.fileId || ''); if (!/^[\w-]{10,}$/.test(id)) return { ok: false, error: 'fichier' };
          const f = inAlbum_(id, album); if (!f) return { ok: false, error: 'hors album' };
          let d = {}; try { d = JSON.parse(f.getDescription() || '{}'); } catch (e) { d = { note: f.getDescription() }; }
          if (req.prive) d.prive = true; else delete d.prive;
          f.setDescription(JSON.stringify(d)); act_(album, { a: req.prive ? 'prive' : 'public', id: id, par: actQui_(role, req), r: role }); return { ok: true, prive: !!req.prive }; }
      case 'delete':    // suppression récupérable (le fichier part dans _historique)
        return delete_(album, role, req);
      case 'file':      // secours quand Drive refuse le téléchargement direct (négatifs RAW…)
        return file_(album, String(req.fileId || ''), role);
      case 'history':
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return { ok: true, entries: journal_(album).filter(x => !req.name || x.name === req.name || x.newName === req.name) };
      case 'restore':
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return restore_(album, String(req.histId || ''), String(req.who || ''), String(req.attendu || ''));
      case 'toggle':
        { const r = toggle_(album, String(req.fileId || ''), !!req.on, !!req.bw);
          if (r.ok) act_(album, { a: req.on ? 'best' : 'unbest', id: String(req.fileId), par: actQui_(role, req), r: role }); return r; }
      case 'bestlot':   // ★ ajoute toute une liste au Best of en une demande (Alexis)
        if (role !== 'admin') return { ok: false, error: 'admin' };
        return bestLot_(album, req.ids || []);
      case 'swap':   // remplace un favori par une autre version (couleur <-> N&B)
        toggle_(album, String(req.from || ''), false, false);
        { const r = toggle_(album, String(req.to || ''), true, !!req.bw);
          if (r.ok) act_(album, { a: 'swap', id: String(req.to), par: actQui_(role, req), r: role }); return r; }
      case 'adminget':  // espace client : tous les codes et accès de l'événement, réunis sur sa page (Alexis)
        if (role !== 'admin') return { ok: false, error: 'admin' };
        { let exp = ''; try { const m = (DriveApp.getFolderById(album).getDescription() || '').match(/validit[ée]\s*:\s*(\d{4}-\d{2}-\d{2})/i); if (m) exp = m[1]; } catch (e) {}
          return { ok: true, code: props_().getProperty('pw_' + album) || '', evt: evtGet_(album), k: props_().getProperty('gst_' + album) || '',
                   edit: props_().getProperty('edit_' + album) === '1', exp: exp }; }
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

/** « Recette » de développement (réglages non destructifs) gardée dans la description du fichier, pour pouvoir la rouvrir et la modifier. */
function recipe_(desc, r) {
  if (r && typeof r === 'object') { const t = JSON.stringify(r); if (t.length < 3000) desc.recette = r; }
  return desc;
}
function settings_() {
  try { return JSON.parse(props_().getProperty('SETTINGS') || '{}') || {}; } catch (e) { return {}; }
}
const DBX_APP = '8ke1bo9isbbmtl2';   // identifiant PUBLIC de l'appli Dropbox « Alexis Evenementiel 81 Musiques » (connexion PKCE, sans secret)
const MUS_CLIENT = '/Musique/Playlists 320 kbps';   // ce que les clients peuvent choisir et écouter
function dbxToken_() {
  const c = CacheService.getScriptCache(), hit = c.get('dbx_at'); if (hit) return hit;
  const p = props_(), rt = p.getProperty('DBX_REFRESH'); if (!rt) return '';
  const r = UrlFetchApp.fetch('https://api.dropboxapi.com/oauth2/token', { method: 'post', muteHttpExceptions: true,
    payload: { grant_type: 'refresh_token', refresh_token: rt, client_id: DBX_APP } });
  const j = JSON.parse(r.getContentText() || '{}'); if (!j.access_token) return '';
  c.put('dbx_at', j.access_token, 3 * 3600); return j.access_token;
}
/* Présente le téléphone et l'ordinateur du jeu l'un à l'autre (liaison directe WebRTC) : rien n'est gardé plus de 5 minutes */
function j12Sig_(album, req) {
  const c = CacheService.getScriptCache(), id = String(req.id || ''), sdp = String(req.sdp || ''), kO = 'j12o_' + album, kR = 'j12r_' + album + '_' + id;
  const offres = () => JSON.parse(c.get(kO) || '[]').filter(x => Date.now() - x.ms < 60000);
  if (req.op === 'lire') return { ok: true, l: offres().map(x => ({ id: x.id, sdp: x.sdp })) };
  if (!/^[a-z0-9]{4,12}$/.test(id)) return { ok: false, error: 'id' };
  if (req.op === 'reponse') return { ok: true, sdp: c.get(kR) || '' };
  if (!/^v=0/.test(sdp) || sdp.length > 20000) return { ok: false, error: 'sdp' };
  if (req.op === 'offre') { c.put(kO, JSON.stringify(offres().filter(x => x.id !== id).concat({ id: id, sdp: sdp, ms: Date.now() }).slice(-4)), 120); return { ok: true }; }
  if (req.op === 'repond') { c.put(kR, sdp, 300); return { ok: true }; }
  return { ok: false, error: 'op' };
}
/* Un morceau de la Dropbox par tranches, quand le navigateur ne peut pas le lire directement */
function dbxPart_(req) {
  const p = String(req.p || ''); if (!/^\//.test(p) || /(^|\/)\.\.(\/|$)/.test(p) || !/\.(mp3|m4a|mp4|aac|wav|flac|ogg)$/i.test(p)) return { ok: false, error: 'chemin' };
  const t = dbxToken_(); if (!t) return { ok: false, error: 'Dropbox non connecté' };
  const de = Math.max(0, Math.floor(+req.de || 0)), n = Math.min(8388608, Math.max(1, Math.floor(+req.n || 4194304)));
  const arg = JSON.stringify({ path: p }).replace(/[\u007f-\uffff]/g, x => '\\u' + ('000' + x.charCodeAt(0).toString(16)).slice(-4));
  const r = UrlFetchApp.fetch('https://content.dropboxapi.com/2/files/download', { method: 'post', muteHttpExceptions: true, contentType: 'application/octet-stream',
    headers: { Authorization: 'Bearer ' + t, 'Dropbox-API-Arg': arg, Range: 'bytes=' + de + '-' + (de + n - 1) } }), k = r.getResponseCode();
  if (k !== 200 && k !== 206) return { ok: false, error: 'Dropbox ' + k };
  const b = r.getBlob().getBytes(), H = r.getHeaders(), cr = String(H['Content-Range'] || H['content-range'] || '').split('/')[1];
  if (k === 200 && de > 0) return { ok: false, error: 'tranche' };
  return { ok: true, total: +cr || de + b.length, data: Utilities.base64Encode(b) };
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
  return bestEtat_(f.getId(), bestListe_(f));
}
function bestEtat_(id, L) { return { bestId: id, favs: L.map(s => s.cible), bw: L.filter(s => s.desc === 'bw').map(s => s.cible) }; }

/** Raccourcis du Best of lus en une seule demande à Drive (un par un, chaque étoile prenait plus de 10 s) ; secours : l'ancienne lecture. */
function bestListe_(best) {
  try {
    const out = []; let pt = '';
    do {
      const r = UrlFetchApp.fetch(RV_API + '?pageSize=1000&q=' + encodeURIComponent("'" + best.getId() + "' in parents and trashed = false and mimeType = 'application/vnd.google-apps.shortcut'") +
        '&fields=' + encodeURIComponent('nextPageToken,files(id,description,shortcutDetails(targetId))') + (pt ? '&pageToken=' + encodeURIComponent(pt) : ''), { headers: rvH_(), muteHttpExceptions: true });
      if (r.getResponseCode() !== 200) throw new Error('drive ' + r.getResponseCode());
      const j = JSON.parse(r.getContentText()); pt = j.nextPageToken || '';
      (j.files || []).forEach(f => { const t = f.shortcutDetails && f.shortcutDetails.targetId; if (t) out.push({ id: f.id, cible: t, desc: f.description || '' }); });
    } while (pt);
    return out;
  } catch (e) { console.warn('best of', e); }
  const out = [], it = best.getFilesByType(MimeType.SHORTCUT);
  while (it.hasNext()) { const s = it.next(), t = s.getTargetId(); if (t) out.push({ id: s.getId(), cible: t, desc: s.getDescription() || '' }); }
  return out;
}

/** Ajoute jusqu'à 50 photos au Best of (raccourcis, aucune copie). Relecture avant chaque passage : jamais deux raccourcis vers la même photo. */
function bestLot_(album, ids) {
  ids = [...new Set((Array.isArray(ids) ? ids : []).map(String))];
  if (!ids.length || ids.length > 50 || ids.some(x => !/^[\w-]{10,}$/.test(x))) return { ok: false, error: 'liste' };
  const dossiers = { [album]: 1 }, it = DriveApp.getFolderById(album).getFolders(); while (it.hasNext()) dossiers[it.next().getId()] = 1;
  const infos = UrlFetchApp.fetchAll(ids.map(id => ({ url: RV_API + '/' + id + '?fields=' + encodeURIComponent('id,name,mimeType,trashed,parents'), headers: rvH_(), muteHttpExceptions: true })));
  const bons = [], refus = [];
  infos.forEach((r, i) => {
    const c = r.getResponseCode(); if (c !== 200) { if (c === 404) refus.push(ids[i]); return; }   // autre erreur : passagère, la page redemandera
    const f = JSON.parse(r.getContentText());
    (!f.trashed && /^image\//.test(f.mimeType || '') && (f.parents || []).some(p => dossiers[p]) ? bons : refus).push(f.id === ids[i] ? f : ids[i]);
  });
  const best = bestFolder_(album, true), bid = best.getId(); let L = bestListe_(best);
  const avant = {}; L.forEach(s => { avant[s.cible] = 1; });
  for (let k = 0; k < 3; k++) {
    const la = {}; L.forEach(s => { la[s.cible] = 1; });
    const reste = bons.filter(f => !la[f.id]); if (!reste.length) break;
    if (k) Utilities.sleep(1500 * k);
    for (let i = 0; i < reste.length; i += 10) UrlFetchApp.fetchAll(reste.slice(i, i + 10).map(f => ({ url: RV_API + '?fields=id', method: 'post', contentType: 'application/json', headers: rvH_(), muteHttpExceptions: true,
      payload: JSON.stringify({ name: f.name, mimeType: 'application/vnd.google-apps.shortcut', parents: [bid], shortcutDetails: { targetId: f.id } }) })))
      .forEach(r => { if (r.getResponseCode() >= 300) console.warn('raccourci', r.getResponseCode(), r.getContentText().slice(0, 200)); });
    L = bestListe_(best);
  }
  const mis = {}; L.forEach(s => { mis[s.cible] = 1; });
  const neufs = bons.filter(f => mis[f.id] && !avant[f.id]).map(f => f.id);
  if (neufs.length) act_(album, neufs.map(id => ({ a: 'best', id: id, par: 'Alexis', r: 'admin' })));
  return { ok: true, faits: ids.filter(id => mis[id]), refus: refus.map(x => x.id || x), ...bestEtat_(bid, L) };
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
    const existing = bestListe_(best).filter(s => s.cible === fileId).map(s => DriveApp.getFileById(s.id));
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

/* ------------------------------------------------------------------ */
/* Retouches                                                           */
/* ------------------------------------------------------------------ */

function histFolder_(album) {
  const root = DriveApp.getFolderById(album);
  const it = root.getFoldersByName(HIST_NAME);
  return it.hasNext() ? it.next() : ferme_(root.createFolder(HIST_NAME));
}

/* 🔒 « Limiter l'accès » de Drive : un dossier créé dans un album hérite sinon du partage par lien. Un refus de Drive n'empêche jamais d'enregistrer une photo. */
function ferme_(f) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = UrlFetchApp.fetch(RV_API + '/' + f.getId() + '?fields=id,inheritedPermissionsDisabled', { method: 'patch', contentType: 'application/json', headers: rvH_(), muteHttpExceptions: true,
        payload: JSON.stringify({ inheritedPermissionsDisabled: true }) });
      if (r.getResponseCode() === 200 && JSON.parse(r.getContentText()).inheritedPermissionsDisabled === true) return f;
      console.warn('_historique non fermé (' + f.getId() + ') : ' + r.getResponseCode() + ' ' + r.getContentText().slice(0, 200));
    } catch (e) { console.warn('_historique non fermé (' + f.getId() + ') : ' + e); }
    Utilities.sleep(700);
  }
  return f;
}

/* Essai à lancer depuis l'éditeur : faux album partagé par lien, hors du dossier Photos, mis à la corbeille à la fin. */
function essaiHistoriqueFerme() {
  const al = DriveApp.createFolder('_essai historique (à supprimer)');
  try {
    al.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    const temoin = al.createFile('temoin.txt', 'photo publique', 'text/plain'), id = al.getId();
    log_(id, { le: stamp_(), action: 'essai' });
    const h = histFolder_(id), v = al.createFile('version.txt', 'ancienne version', 'text/plain'); v.moveTo(h);
    const sans = f => { const r = UrlFetchApp.fetch('https://drive.google.com/uc?export=download&id=' + f.getId(), { muteHttpExceptions: true }), t = r.getContentText(); return t === f.getBlob().getDataAsString() ? 'LISIBLE' : 'refusé (' + r.getResponseCode() + ')'; };
    Utilities.sleep(3000);
    const m = JSON.parse(UrlFetchApp.fetch(RV_API + '/' + h.getId() + '?fields=inheritedPermissionsDisabled', { headers: rvH_() }).getContentText());
    console.log(JSON.stringify({ ferme: m.inheritedPermissionsDisabled, sansCompte: { photoPublique: sans(temoin), ancienneVersion: sans(v), journal: sans(h.getFilesByName(JOURNAL).next()) },
      alexis: { journal: journal_(id).length, version: v.getBlob().getDataAsString() }, dossiers: (() => { let n = 0; const i = al.getFoldersByName(HIST_NAME); while (i.hasNext()) { i.next(); n++; } return n; })() }));
  } finally { al.setTrashed(true); }
}

function journal_(album) {
  const it = histFolder_(album).getFilesByName(JOURNAL);
  if (!it.hasNext()) return [];
  try { return JSON.parse(it.next().getBlob().getDataAsString()) || []; } catch (e) { return []; }
}

function log_(album, entry) {
  const h = histFolder_(album), it = h.getFilesByName(JOURNAL);
  const list = journal_(album); list.push(entry);
  const txt = JSON.stringify(list);
  if (it.hasNext()) it.next().setContent(txt); else h.createFile(JOURNAL, txt, 'application/json');
}

function stamp_() { return Utilities.formatDate(new Date(), 'Europe/Paris', "yyyy-MM-dd HH'h'mm'm'ss"); }

/** Nom libre « base (2).jpg », « base (3).jpg »… dans le dossier. */
function copyName_(folder, name) {
  const m = name.match(/^(.*?)(\.[^.]+)?$/), base = m[1].replace(/ \(\d+\)$/, ''), ext = m[2] || '.jpg';
  for (let i = 2; i < 100; i++) { const n = base + ' (' + i + ')' + ext; if (!folder.getFilesByName(n).hasNext()) return n; }
  return base + ' (' + Date.now() + ')' + ext;
}

/** Remet les raccourcis Best of qui visaient oldId sur newId (même réglage N&B). */
function repoint_(album, oldId, newId, name) {
  const best = bestFolder_(album, false); if (!best) return;
  const it = best.getFilesByType(MimeType.SHORTCUT);
  while (it.hasNext()) {
    const s = it.next(); if (s.getTargetId() !== oldId) continue;
    if (newId) { const sc = DriveApp.createShortcut(newId); sc.moveTo(best); sc.setName(name); sc.setDescription(s.getDescription() || ''); }
    s.setTrashed(true);
  }
}

/** Crée un fichier déjà décrit : préparé dans _historique (jamais affiché), puis déplacé. Une photo privée n'est donc jamais visible, même un instant. */
function neuf_(album, folder, blob, desc) {
  const f = histFolder_(album).createFile(blob); f.setDescription(desc); f.moveTo(folder); return f;
}

/** Remplace le fichier par un nouveau contenu ; l'ancien part dans _historique. Retourne le nouveau fichier. */
function replaceFile_(album, file, blob, info) {
  const folder = file.getParents().next(), name = file.getName(), oldId = file.getId();
  const h = histFolder_(album), at = stamp_();
  /* ce qui appartient à la photo (privée, envoyée par un invité, défi…) suit la nouvelle version */
  const avant = file.getDescription() || ''; let garde = {};
  try { const d = JSON.parse(avant || '{}') || {}; ['retouche', 'par', 'role', 'le', 'ops', 'precedent', 'recette'].forEach(k => delete d[k]); garde = d; } catch (e) {}
  const nf = neuf_(album, folder, blob.setName(name), info.desc !== undefined ? info.desc : JSON.stringify(recipe_({ ...garde, retouche: true, par: info.who, role: info.role, le: at, ops: info.ops, precedent: oldId }, info.recette)));
  file.moveTo(h);
  file.setName(at + ' — ' + name);
  file.setDescription(JSON.stringify({ name: name, folder: folder.getId(), remplaceePar: nf.getId(), le: at, avant: avant }));
  repoint_(album, oldId, nf.getId(), name);
  return { nf: nf, histId: oldId, at: at };
}

function save_(album, role, req) {
  const who = String(req.who || (role === 'admin' ? 'Alexis' : 'Client')).slice(0, 60);
  const mode = req.mode === 'copy' ? 'copy' : 'replace';
  const items = [{ fileId: req.fileId, data: req.data, ops: req.ops, recette: req.recette }].concat(req.pair && req.pair.fileId ? [req.pair] : []);
  const out = [];
  items.forEach(it => {
    const id = String(it.fileId || '');
    if (!/^[\w-]{10,}$/.test(id) || !it.data) throw new Error('fichier');
    const file = inAlbum_(id, album); if (!file) throw new Error('hors album');
    const folder = file.getParents().next();
    if (folder.getName() === HIST_NAME || folder.getName() === BEST_NAME) throw new Error('dossier');
    const blob = Utilities.newBlob(Utilities.base64Decode(it.data), 'image/jpeg', file.getName());
    const ops = String(it.ops || '').slice(0, 500);
    if (mode === 'replace') {
      const r = replaceFile_(album, file, blob, { who: who, role: role, ops: ops, recette: it.recette });
      log_(album, { le: r.at, par: who, role: role, action: 'retouche', name: file.getName().replace(/^.* — /, ''), folder: folder.getName(), histId: r.histId, newId: r.nf.getId(), ops: ops });
      out.push({ from: id, id: r.nf.getId(), name: r.nf.getName() });
    } else {
      const n = copyName_(folder, file.getName());
      const at = stamp_();
      let prive = false; try { prive = !!JSON.parse(file.getDescription() || '{}').prive; } catch (e) {}
      const nf = neuf_(album, folder, blob.setName(n), JSON.stringify({ retouche: true, copieDe: id, par: who, role: role, le: at, ops: ops, ...(prive ? { prive: true } : {}) }));
      log_(album, { le: at, par: who, role: role, action: 'copie', name: file.getName(), newName: n, folder: folder.getName(), newId: nf.getId(), ops: ops });
      out.push({ from: id, id: nf.getId(), name: n });
    }
  });
  return { ok: true, mode: mode, files: out, ...state_(album) };
}

/* ---- ✎ Retouches des invités : chaque retouche est une copie, rangée dans « Retouches des invités » ---- */
const GED_NAME = 'Retouches des invités';
function gedOn_(album) { return props_().getProperty('gedit_' + album) !== '0'; }
function gedSave_(album, req) {
  if (!gedOn_(album)) return { ok: false, error: 'retouche non autorisée' };
  const who = String(req.who || '').trim().slice(0, 60); if (who.length < 2) return { ok: false, error: 'nom' };
  const id = String(req.fileId || ''); if (!/^[\w-]{10,}$/.test(id)) return { ok: false, error: 'fichier' };
  const data = String(req.data || ''); if (!data || data.length > 28e6) return { ok: false, error: 'image' };
  const file = inAlbum_(id, album); if (!file) return { ok: false, error: 'hors album' };
  const folder = file.getParents().next(), fn = folder.getName();
  if (fn === HIST_NAME || fn === BEST_NAME || /^_/.test(fn) || !/^image\/(jpeg|png|heic|heif|webp)/.test(file.getMimeType())) return { ok: false, error: 'dossier' };
  let d = {}; try { d = JSON.parse(file.getDescription() || '{}') || {}; } catch (e) {}
  if (d.prive) return { ok: false, error: 'fichier' };
  const src = fn === GED_NAME && d.copieDe ? String(d.copieDe) : id, base = fn === GED_NAME && d.nom ? String(d.nom) : file.getName();   // retouche d'une retouche : rattachée à la photo d'origine
  const bytes = Utilities.base64Decode(data); if (bytes.length < 4 || bytes[0] !== -1 || bytes[1] !== -40) return { ok: false, error: 'image' };   // JPEG seulement
  const ops = String(req.ops || '').slice(0, 500);
  const lk = LockService.getScriptLock(); lk.waitLock(25000);
  try {
    const gf = subFolder_(album, GED_NAME);
    let n = base.replace(/\.[^.]+$/, '') + ' — ' + who.replace(/[\/\\:*?"<>|]/g, ' ') + '.jpg'; if (gf.getFilesByName(n).hasNext()) n = copyName_(gf, n);
    const nf = gf.createFile(Utilities.newBlob(bytes, 'image/jpeg', n)), at = stamp_();
    nf.setDescription(JSON.stringify({ retouche: true, copieDe: src, nom: base, par: who, role: 'invite', le: at, ops: ops }));
    log_(album, { le: at, par: who + ' (invité)', role: 'invite', action: 'copie invité', name: base, newName: n, folder: GED_NAME, newId: nf.getId(), ops: ops });
    return { ok: true, files: [{ from: id, id: nf.getId(), name: n, folder: gf.getId(), folderName: GED_NAME, copieDe: src, nom: base, le: at }] };
  } finally { lk.releaseLock(); }
}
function gedKeep_(album, role, req) {
  const id = String(req.fileId || ''); if (!/^[\w-]{10,}$/.test(id)) return { ok: false, error: 'fichier' };
  const f = inAlbum_(id, album); if (!f || f.getParents().next().getName() !== GED_NAME) return { ok: false, error: 'fichier' };
  let d = {}; try { d = JSON.parse(f.getDescription() || '{}') || {}; } catch (e) {}
  /* l'original a pu être retouché depuis : on suit la chaîne « remplacée par » de l'historique */
  let oid = String(d.copieDe || ''), o = null;
  for (let i = 0; i < 30 && /^[\w-]{10,}$/.test(oid); i++) {
    let x = null; try { x = inAlbum_(oid, album); } catch (e) {} if (!x || x.isTrashed()) break;
    if (x.getParents().next().getName() !== HIST_NAME) { o = x; break; }
    let hd = {}; try { hd = JSON.parse(x.getDescription() || '{}') || {}; } catch (e) {} oid = String(hd.remplaceePar || '');
  }
  if (!o) return { ok: false, error: "photo d'origine introuvable (supprimée ?)" };
  const who = role === 'admin' ? 'Alexis' : (String(req.who || '').trim().slice(0, 60) || 'Client');
  const ops = 'retouche de ' + (d.par || 'un invité') + ' gardée' + (d.ops ? ' — ' + d.ops : '');
  const r = replaceFile_(album, o, f.getBlob(), { who: who, role: role, ops: ops });
  log_(album, { le: r.at, par: who, role: role, action: 'retouche invité gardée', name: o.getName().replace(/^.* — /, ''), folder: r.nf.getParents().next().getName(), histId: r.histId, newId: r.nf.getId(), ops: ops });
  /* la copie a servi : rangée dans l'historique (récupérable), elle quitte l'onglet */
  f.moveTo(histFolder_(album)); f.setName(r.at + ' — ' + f.getName());
  d.gardee = { par: who, le: r.at, id: r.nf.getId() }; f.setDescription(JSON.stringify(d));
  return { ok: true, id: r.nf.getId(), from: r.histId, name: r.nf.getName(), ...state_(album) };
}

/** Crée (ou remplace, avec historique) la version N&B d'une photo couleur, au même nom, dans le dossier N&B de l'album. */
function addBw_(album, req) {
  const id = String(req.fileId || '');
  if (!/^[\w-]{10,}$/.test(id) || !req.data) return { ok: false, error: 'fichier' };
  const col = inAlbum_(id, album); if (!col) return { ok: false, error: 'hors album' };
  const root = DriveApp.getFolderById(album), fs = root.getFolders(); let nb = null;
  while (fs.hasNext()) { const f = fs.next(); if (/\bn(oir)?\s*&?\s*b(lanc)?\b|\(n&b\)/i.test(f.getName())) { nb = f; break; } }
  if (!nb) nb = root.createFolder(root.getName().replace(/^\d{4}-\d{2}-\d{2}\s*/, '') + ' (N&B)');
  const name = String(req.name || col.getName());
  const blob = Utilities.newBlob(Utilities.base64Decode(req.data), 'image/jpeg', name);
  const cur = nb.getFilesByName(name);
  if (cur.hasNext()) {
    if (!req.replace) return { ok: true, skipped: true };
    const r = replaceFile_(album, cur.next(), blob, { who: 'Alexis', role: 'admin', ops: 'N&B régénérée depuis la couleur retouchée' });
    log_(album, { le: r.at, par: 'Alexis', role: 'admin', action: 'N&B régénérée', name: name, folder: nb.getName(), histId: r.histId, newId: r.nf.getId() });
    return { ok: true, id: r.nf.getId() };
  }
  const nf = nb.createFile(blob);
  nf.setDescription(JSON.stringify({ nbDe: id, le: stamp_() }));
  log_(album, { le: stamp_(), par: 'Alexis', role: 'admin', action: 'N&B créée', name: name, folder: nb.getName(), newId: nf.getId() });
  return { ok: true, id: nf.getId() };
}

function subFolder_(album, name) {
  const root = DriveApp.getFolderById(album), it = root.getFoldersByName(name);
  return it.hasNext() ? it.next() : root.createFolder(name);
}
function colourFolder_(album) {
  const root = DriveApp.getFolderById(album), fs = root.getFolders();
  while (fs.hasNext()) { const f = fs.next(); if (/couleur|colou?r/i.test(f.getName())) return f; }
  return root.createFolder(root.getName().replace(/^\d{4}-\d{2}-\d{2}\s*/, '') + ' (Couleur)');
}
function create_(album, role, req) {
  const raw = inAlbum_(String(req.fileId || ''), album); if (!raw || !req.data) return { ok: false, error: 'fichier' };
  const folder = colourFolder_(album);
  let name = String(req.name || raw.getName().replace(/\.[^.]+$/, '') + '.jpg').replace(/[\/\\]/g, '-');
  if (folder.getFilesByName(name).hasNext()) {
    if (req.skipExisting) { const ex = folder.getFilesByName(name).next(); return { ok: true, skipped: true, files: [{ from: raw.getId(), id: ex.getId(), name: name, folder: folder.getId(), folderName: folder.getName() }] }; }
    name = copyName_(folder, name);
  }
  const who = String(req.who || (role === 'admin' ? 'Alexis' : 'Client')).slice(0, 60), at = stamp_();
  const nf = folder.createFile(Utilities.newBlob(Utilities.base64Decode(req.data), 'image/jpeg', name));
  nf.setDescription(JSON.stringify(recipe_({ retouche: true, depuisNegatif: raw.getId(), par: who, role: role, le: at, ops: String(req.ops || '').slice(0, 500) }, req.recette)));
  log_(album, { le: at, par: who, role: role, action: 'création depuis le négatif', name: name, folder: folder.getName(), newId: nf.getId(), ops: String(req.ops || '').slice(0, 500) });
  return { ok: true, files: [{ from: raw.getId(), id: nf.getId(), name: name, folder: folder.getId(), folderName: folder.getName() }], ...state_(album) };
}
/* aperçus rangés dans Négatifs (fermé au public avec lui) ; création du dossier une seule fois, même si plusieurs envois arrivent ensemble */
function apercus_(album) {
  const r = rawFolder_(album); if (!r) return subFolder_(album, '_apercus');
  const a = rawSub_(album, '_apercus'); if (a) return a;
  const lk = LockService.getScriptLock(); lk.waitLock(20000); try { return rawSub_(album, '_apercus') || r.createFolder('_apercus'); } finally { lk.releaseLock(); }
}
function histTh_(album, ids) {
  const h = histFolder_(album).getId(), rh = rawSub_(album, HIST_NAME), items = [];
  ids.map(String).filter(id => /^[\w-]{10,}$/.test(id)).slice(0, 12).forEach(id => {
    try { const f = DriveApp.getFileById(id), p = f.getParents().next().getId(); if (p !== h && !(rh && rh.getId() === p)) throw new Error('hors historique');
      const b = f.getThumbnail(); if (!b) throw new Error('pas de vignette'); items.push({ id: id, mime: b.getContentType(), b64: Utilities.base64Encode(b.getBytes()) }); }
    catch (e) { items.push({ id: id, error: String(e && e.message || e).slice(0, 80) }); } });
  return { ok: true, items: items };
}
function putThumbs_(album, items) {
  const f = apercus_(album); let n = 0;
  items.slice(0, 20).forEach(it => {
    const id = String(it.rawId || ''); if (!/^[\w-]{10,}$/.test(id) || !it.data) return;
    const name = id + '.jpg', ex = f.getFilesByName(name);
    while (ex.hasNext()) ex.next().setTrashed(true);
    const nf = f.createFile(Utilities.newBlob(Utilities.base64Decode(it.data), 'image/jpeg', name));
    nf.setDescription(String(it.name || '').slice(0, 200)); n++;
  });
  return { ok: true, n: n };
}

/** Livre d'or audio : un fichier « _livredor.json » dans le dossier Audio de l'album.
    items[idFichier] = { t: transcription, who: signé par, hide: masqué, dur: durée (s), auto: transcrit automatiquement }. */
function loPut_(album, role, req) {
  const items = req.items || {}; const ids = Object.keys(items).slice(0, 80);
  if (!ids.length) return { ok: false, error: 'vide' };
  const first = inAlbum_(String(ids[0]), album); if (!first) return { ok: false, error: 'hors album' };
  const folder = first.getParents().next();
  const fs = folder.getFilesByName('_livredor.json'), f = fs.hasNext() ? fs.next() : null;
  let data = { v: 1, items: {}, log: [] };
  if (f) { try { data = JSON.parse(f.getBlob().getDataAsString() || '{}'); } catch (e) {} }
  data.items = data.items || {}; data.log = data.log || [];
  const who = String(req.who || (role === 'admin' ? 'Alexis' : 'Client')).slice(0, 60), at = stamp_();
  ids.forEach(id => {
    if (!/^[\w-]{10,}$/.test(id)) return;
    const cur = data.items[id] || {}, p = items[id] || {}, n = Object.assign({}, cur);
    ['t', 'who'].forEach(k => { if (typeof p[k] === 'string') n[k] = p[k].slice(0, 5000); });
    if (typeof p.hide === 'boolean') n.hide = p.hide;
    if (typeof p.dur === 'number') n.dur = Math.round(p.dur * 10) / 10;
    if (typeof p.auto === 'boolean') n.auto = p.auto;
    if (('t' in p && p.t !== cur.t) || ('who' in p && p.who !== cur.who)) data.log.push({ le: at, par: who, id: id, avant: { t: cur.t || '', who: cur.who || '' } });
    data.items[id] = n;
  });
  if (data.log.length > 2000) data.log = data.log.slice(-2000);
  const txt = JSON.stringify(data);
  if (f) f.setContent(txt); else folder.createFile('_livredor.json', txt, 'application/json');
  return { ok: true, items: data.items };
}

function triGet_(album) {
  const root = DriveApp.getFolderById(album), it = root.getFoldersByName('_apercus');
  if (!it.hasNext()) return { ok: true, data: null };
  const fs = it.next().getFilesByName('_tri.json');
  return { ok: true, data: fs.hasNext() ? JSON.parse(fs.next().getBlob().getDataAsString() || 'null') : null };
}
function triPut_(album, data) {
  if (!data || typeof data !== 'object') return { ok: false, error: 'données' };
  const txt = JSON.stringify(data); if (txt.length > 8e6) return { ok: false, error: 'trop gros' };
  const f = subFolder_(album, '_apercus'), fs = f.getFilesByName('_tri.json');
  if (fs.hasNext()) fs.next().setContent(txt); else f.createFile('_tri.json', txt, 'application/json');
  return { ok: true };
}

/** Photos envoyées par la page (ex. Photobooth copié d'un album Google Photos) rangées dans un sous-dossier de l'album. */
function putFiles_(album, req) {
  const name = String(req.folderName || 'Photobooth').replace(/[\/\\]/g, '-').slice(0, 60), folder = subFolder_(album, name), out = [];
  (req.items || []).slice(0, 10).forEach(it => {
    const fname = String(it.name || '').replace(/[\/\\]/g, '-').slice(0, 120); if (!fname || !it.data) return;
    if (folder.getFilesByName(fname).hasNext()) { out.push({ name: fname, skipped: true }); return; }
    const f = folder.createFile(Utilities.newBlob(Utilities.base64Decode(it.data), 'image/jpeg', fname)); out.push({ name: fname, id: f.getId() });
  });
  return { ok: true, folderId: folder.getId(), items: out };
}

/** Vidéo envoyée par un programme d'Alexis (jeu des 12 mois) dans un sous-dossier de l'album : donne une adresse d'envoi direct vers le Drive.
    Un nom déjà présent n'est pas renvoyé. */
function putVid_(album, req) {
  const mime = String(req.mime || ''), size = Math.floor(+req.size || 0), name = String(req.name || '').replace(/[\/\\]/g, '-').slice(0, 120);
  if (!/^video\//.test(mime)) return { ok: false, error: 'type' };
  if (!name || !(size > 0) || size > 4e9) return { ok: false, error: 'taille' };
  const dossier = String(req.folderName || 'Jeu des 12 mois').replace(/[\/\\]/g, '-').slice(0, 60);
  let folder; { const lk = LockService.getScriptLock(); lk.waitLock(25000); try { folder = subFolder_(album, dossier); } finally { lk.releaseLock(); } }
  if (folder.getFilesByName(name).hasNext()) return { ok: true, skipped: true, name: name };
  const r = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', {
    method: 'post', contentType: 'application/json; charset=UTF-8', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Upload-Content-Type': mime, 'X-Upload-Content-Length': String(size) },
    payload: JSON.stringify({ name: name, parents: [folder.getId()] }) });
  const h = r.getHeaders(), loc = h.Location || h.location;
  return r.getResponseCode() === 200 && loc ? { ok: true, url: loc, name: name } : { ok: false, error: 'drive ' + r.getResponseCode() };
}

/** Photo envoyée par un invité (lien « Vos photos ») : rangée dans le sous-dossier « Vos photos », créé au premier envoi.
    Une photo par appel ; le nom de l'invité préfixe le nom du fichier. */
const GUEST_NAME = 'Vos photos';
/* 📸 photos source du photobooth (prises brutes avant le montage) : onglet à part, ni à l'écran ni dans les visages par défaut */
const PBO_NAME = 'Photobooth (originaux)', PBI_NAME = 'Photobooth IA';   // prises brutes, et versions IA seules (sans cadre) : ni à l'écran ni dans les visages, sauf réglage
/* options d'un onglet, dans la description de son dossier (« visages=0 ecran=1 ») ; sans réglage : oui partout, sauf les originaux du photobooth */
function tabOpt_(name, desc) {
  const pbo = [PBO_NAME, PBI_NAME].some(x => x.toLowerCase() === String(name || '').trim().toLowerCase()), d = String(desc || '');
  const v = d.match(/visages\s*=\s*([01])/i), e = d.match(/[ée]cran\s*=\s*([01])/i);
  return { visages: v ? v[1] === '1' : !pbo, ecran: e ? e[1] === '1' : !pbo };
}
function tabOptSet_(album, req) {
  const id = String(req.folderId || ''); if (!/^[\w-]{10,}$/.test(id)) return { ok: false, error: 'onglet' };
  const f = DriveApp.getFolderById(id), ps = f.getParents(); let ok = false; while (ps.hasNext()) if (ps.next().getId() === album) ok = true;
  if (!ok) return { ok: false, error: 'hors album' };
  const o = tabOpt_(f.getName(), f.getDescription()); if (req.visages != null) o.visages = !!req.visages; if (req.ecran != null) o.ecran = !!req.ecran;
  const reste = String(f.getDescription() || '').replace(/\s*visages\s*=\s*[01]/ig, '').replace(/\s*[ée]cran\s*=\s*[01]/ig, '').trim();
  f.setDescription((reste ? reste + ' ' : '') + 'visages=' + (o.visages ? 1 : 0) + ' ecran=' + (o.ecran ? 1 : 0));
  ['gl_', 'ga_'].forEach(k => CacheService.getScriptCache().remove(k + album));
  return { ok: true, visages: o.visages, ecran: o.ecran };
}
/* albums d'avant le 20/12/2026 : les prises brutes du photobooth (« … - booth-<n>.jpg ») étaient dans « Vos photos » : on les range à part */
function pboMove_(album) {
  const fo = DriveApp.getFolderById(album).getFoldersByName(GUEST_NAME); if (!fo.hasNext()) return { ok: true, n: 0, reste: 0 };
  const it = fo.next().getFiles(), l = []; while (it.hasNext()) { const f = it.next(); if (/ - booth-\d+\.jpe?g$/i.test(f.getName())) l.push(f); }
  if (!l.length) return { ok: true, n: 0, reste: 0 };
  const dest = subFolder_(album, PBO_NAME), t0 = Date.now(); let n = 0;
  for (const f of l) { if (Date.now() - t0 > 60000) break;   // par lots : la page relance tant qu il en reste
    let d = {}; try { d = JSON.parse(f.getDescription() || '{}'); } catch (e) { d = { note: f.getDescription() }; } d.pbsrc = 1; f.setDescription(JSON.stringify(d));
    f.moveTo(dest); n++; }
  ['gl_', 'ga_'].forEach(k => CacheService.getScriptCache().remove(k + album));
  return { ok: true, n: n, reste: l.length - n };
}
/* ------------------------------------------------------------------ */
/* Doublons : empreinte MD5 que Drive calcule pour chaque fichier, et celle du fichier d'origine (md5o) quand le téléphone
   l'a converti ou recompressé avant l'envoi. Le téléphone de l'invité compare ses fichiers AVANT de les envoyer. */
const MD5_RX = /^[0-9a-f]{32}$/;
function albumFiles_(album) {
  const out = [], tok = ScriptApp.getOAuthToken();
  const list = (id, folderName) => { let pt = '';
    do { const u = 'https://www.googleapis.com/drive/v3/files?pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true&q=' + encodeURIComponent("'" + id + "' in parents and trashed = false")
        + '&fields=' + encodeURIComponent('nextPageToken,files(id,name,mimeType,md5Checksum,size,description,imageMediaMetadata(width,height),videoMediaMetadata(width,height,durationMillis))') + (pt ? '&pageToken=' + pt : '');
      const j = JSON.parse(UrlFetchApp.fetch(u, { headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true }).getContentText()); pt = j.nextPageToken || '';
      (j.files || []).forEach(f => {
        if (f.mimeType === 'application/vnd.google-apps.folder') { if (!/^_/.test(f.name) && f.name.trim().toLowerCase() !== BEST_NAME.toLowerCase()) list(f.id, f.name); return; }
        if (!/^(image|video|audio)\//.test(f.mimeType || '')) return;
        let o = ''; try { o = String((JSON.parse(f.description || '{}') || {}).md5o || ''); } catch (e) {}
        out.push(Object.assign(f, { folder: folderName, md5: f.md5Checksum || '', md5o: MD5_RX.test(o) ? o : '' }));
      });
    } while (pt); };
  list(album, '');
  return out;
}
function dupCheck_(album, hs) {
  hs = (Array.isArray(hs) ? hs : []).map(String).filter(h => MD5_RX.test(h)).slice(0, 1000); if (!hs.length) return [];
  const c = CacheService.getScriptCache(), key = 'md5_' + album; let set = c.get(key);
  if (set === null) { const s = {}; albumFiles_(album).forEach(f => { if (f.md5) s[f.md5] = 1; if (f.md5o) s[f.md5o] = 1; }); set = Object.keys(s).join(','); if (set.length < 90000) c.put(key, set, 60); }
  const have = new Set(set.split(','));
  return hs.filter(h => have.has(h));
}
function guestPut_(album, req) {
  const who = String(req.who || '').replace(/[\/\\:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (who.length < 2) return { ok: false, error: 'nom' };
  const mime = String(req.mime || 'image/jpeg');
  if (!/^image\/(jpeg|png|heic|heif|webp|gif)$/i.test(mime)) return { ok: false, error: 'type' };
  const bytes = Utilities.base64Decode(String(req.data || ''));
  if (!bytes.length || bytes.length > 30e6) return { ok: false, error: 'taille' };
  const orig = String(req.name || 'photo.jpg').replace(/[\/\\]/g, '-').slice(0, 80);
  const defi = /^[\w-]{10,}$/.test(String(req.defi || '')) ? String(req.defi) : '';
  /* 🎯 mission relevée : seulement une mission ouverte de la liste des clients ; la table (lien QR de la table) est gardée */
  const mc = req.mission ? misConf_(album) : null, mis = mc && (mc.liste || []).find(x => x.id === String(req.mission) && x.ouverte);
  if (req.mission && !mis) return { ok: false, error: 'mission fermée' };
  const pc = req.portrait != null ? portConf_(album) : null, por = pc && pc.hotes.find(h => h.n === String(req.portrait));
  if (req.portrait != null && !por) return { ok: false, error: 'portrait' };
  const binC = req.binome != null ? binConf_(album) : null, bin = binC && binC.preuve !== 'non' ? binC : null;
  if (req.binome != null && !bin) return { ok: false, error: 'binômes' };
  const binT = bin ? String(req.binome || '').replace(/\s+/g, ' ').trim().slice(0, 120) : '';
  const table = String(req.table || '').replace(/[\/\\:*?"<>|]/g, ' ').trim().slice(0, 40);
  if (req.pb && !pbOn_(album)) return { ok: false, error: 'photobooth' };   // seulement si le photobooth est prévu sur la fiche
  const pbOrig = req.pb ? String(req.orig || '').replace(/[^\w-]/g, '').slice(0, 80) || 'x' : '';   // 🖼 version « template photobooth » faite par le téléphone de l'invité
  const pbSrc = !pbOrig && (req.pbsrc === 1 || req.pbsrc === true || /^booth-\d+\.jpe?g$/i.test(orig));   // aussi les pages restées en cache (sans pbsrc) : le nom « booth-<n>.jpg » suffit   // 📸 prise brute du photobooth (avant le montage) : onglet « Photobooth (originaux) »
  if (!pbOrig && !pbSrc && !mis && !por && !bin && !defi && rvBloque_(album)) return { ok: false, error: 'revelation' };   // ✨ avant la révélation, rien n'entre dans « Vos photos »
  const pbIa = pbSrc && req.pbia === 1; if (pbIa && !pbOn_(album)) return { ok: false, error: 'photobooth' };   // ✨ version IA seule d'un montage validé : onglet « Photobooth IA »
  const c = CacheService.getScriptCache(), fo = pbOrig ? 'Photobooth' : pbIa ? PBI_NAME : pbSrc ? PBO_NAME : mis ? MIS_NAME : por ? PORT_NAME : bin ? BIN_NAME : defi ? DEFI_NAME : GUEST_NAME;
  const name = (pbOrig ? 'Photobooth - ' : mis ? 'Mission - ' : por ? 'Portrait de ' + por.n + ' par ' : bin ? 'Binôme - ' : defi ? 'Défi - ' : '') + who + ' - ' + orig;
  /* ⏱ le téléphone relance un envoi sans réponse : pendant que le premier s'enregistre encore, le second attend (« encours »), jamais de double */
  const res = 'gp_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, album + '/' + fo + '/' + name, Utilities.Charset.UTF_8));
  if (c.get(res)) return { ok: false, error: 'encours' };
  c.put(res, '1', 90); let tirage = null;
  try {
  let folder = null; { const it = DriveApp.getFolderById(album).getFoldersByName(fo); if (it.hasNext()) folder = it.next(); }   // le verrou seulement pour créer le dossier : un envoi n'attend plus les autres opérations
  if (!folder) { const lk = LockService.getScriptLock(); lk.waitLock(25000); try { folder = subFolder_(album, fo); } finally { lk.releaseLock(); } }
  { const it = folder.getFilesByName(name); if (it.hasNext()) return { ok: true, skipped: true, id: it.next().getId(), name: name }; }
  const f = folder.createFile(Utilities.newBlob(bytes, mime, name)), le = stamp_();
  /* 🖨 et 📺 d'abord : le tirage et l'écran n'attendent pas la description */
  if (pbOrig || bin) try { const ic = impConf_(album), dem = Math.floor(+req.imp || 0);   // 🖨 automatique, ou demandé par l'invité sur l'écran du résultat ; 🎭 binôme : seulement sur demande, même en automatique
    if (ic.mode !== 'off' && (dem > 0 || (pbOrig && ic.mode === 'auto'))) { c.put('impm_' + f.getId(), JSON.stringify({ nom: name, t: bytes.length }), 21600); const add = () => impAdd_(album, f.getId(), ic.libre && dem > 0 ? Math.min(dem, ic.max) : ic.nb, who, pers), pers = impPers_(album, req.ip); try { tirage = add(); } catch (e) { tirage = add(); } } } catch (e) { console.warn('impression', e); }
  if (!pbSrc) try { if (tabOpt_(fo, folder.getDescription()).ecran) nvAdd_(album, { id: f.getId(), v: 0, txt: 0, msg: '', k: pbOrig ? 'photobooth' : mis ? 'mission' : por ? 'portrait' : bin ? 'binome' : defi ? 'defi' : '', who: who,
    t: mis ? mis.t : defi ? String(req.defiT || '').slice(0, 120) : por ? 'Portrait de ' + por.n : binT, por: por ? por.n : '', defi: defi, table: table, orig: '', le: le }); } catch (e) { console.warn('écran', e); }
  f.setDescription(JSON.stringify(Object.assign({ invite: who, le: le }, pbOrig ? { pb: 1, orig: pbOrig } : {}, pbSrc ? Object.assign({ pbsrc: 1 }, req.mont ? { mont: 1 } : {}, pbIa ? { pbia: 1, iaT: String(req.iaT || '').slice(0, 80) } : {}) : {}, MD5_RX.test(String(req.md5 || '')) ? { md5o: String(req.md5) } : {}, defi ? { defi: defi, defiT: String(req.defiT || '').slice(0, 120) } : {}, mis ? { mission: mis.id, missionT: mis.t } : {}, bin ? { binome: binT || 'binôme' } : {}, por ? { portrait: por.n } : {}, table ? { table: table } : {})));
  if (defi) CacheService.getScriptCache().remove('dr_' + album);
  if (mis) CacheService.getScriptCache().remove('mr_' + album);
  CacheService.getScriptCache().remove('gl_' + album);
  return Object.assign({ ok: true, id: f.getId(), name: name }, tirage ? { tirage: { n: tirage.n || 0, rest: tirage.rest == null ? null : tirage.rest } } : {});
  } finally { c.remove(res); }
}
/* 📺 dernières photos arrivées, gardées 3 min en cache et jointes à « ecrget » (lu toutes les 3 s par l'écran) :
   la photo s'affiche sans attendre la prochaine lecture complète des dossiers (gstlist, ~10 s) */
function nvListe_(album) { try { return JSON.parse(CacheService.getScriptCache().get('nv_' + album) || '[]').filter(x => Date.now() - x.ms < 180000); } catch (e) { return []; } }
function nvAdd_(album, x) {
  if (ecrEtat_(album).partie) x.p = partieDe_(partiesHeures_(album), x.le);
  x.ms = Date.now(); CacheService.getScriptCache().put('nv_' + album, JSON.stringify([x].concat(nvListe_(album)).slice(0, 12)), 180);
}

/* ------------------------------------------------------------------ */
/* Reconnaissance des visages (« Retrouvez les photos où vous apparaissez »)
   - _apercus/_visages.json : { m: modèle, f: { idPhoto: [[x, y, l, h, empreinte base64], …] } } (jamais envoyé aux invités)
     modèles : 'fa1' = ancien face-api ; 'sf1' = YuNet + SFace (OpenCV, licences MIT / Apache 2.0), plus fiable. Empreinte : 128 nombres.
     Un selfie n'est comparé qu'à des empreintes du même modèle ; sinon le téléphone de l'invité analyse lui-même.
   - selfies : dans un dossier PRIVÉ hors de l'album (« _Selfies invités (privé) »/idAlbum), effacés après 30 jours */
const FACES = '_visages.json', SELFIE_ROOT = '_Selfies invités (privé)', SELFIE_DAYS = 30;
function faceMax_(m) { return m === 'sf1' ? 1.1 : 0.5; }   // distance max entre deux visages de la même personne, selon le modèle
function facesFile_(album) { const a = DriveApp.getFolderById(album).getFoldersByName('_apercus'); if (!a.hasNext()) return null; const it = a.next().getFilesByName(FACES); return it.hasNext() ? it.next() : null; }
function facesData_(album) { const f = facesFile_(album); try { return f ? JSON.parse(f.getBlob().getDataAsString()) : { m: 'fa1', f: {} }; } catch (e) { return { m: 'fa1', f: {} }; } }
function facePut_(album, items, drop, m) {
  let d = facesData_(album);
  if (m && d.m !== m) d = { m: m, f: {} };   // nouveau modèle : les anciennes empreintes ne sont plus comparables
  Object.keys(items).forEach(id => { if (/^[\w-]{10,}$/.test(id) && Array.isArray(items[id])) d.f[id] = items[id].slice(0, 40); });
  drop.forEach(id => delete d.f[id]);
  const txt = JSON.stringify(d); if (txt.length > 45e6) return { ok: false, error: 'trop gros' };
  const f = facesFile_(album); if (f) f.setContent(txt); else subFolder_(album, '_apercus').createFile(FACES, txt, 'application/json');
  return { ok: true, n: Object.keys(d.f).length };
}
function unpack_(b64, m) { const b = Utilities.base64Decode(b64), k = m === 'sf1' ? 330 : 500, v = new Array(128); for (let i = 0; i < 128; i++) v[i] = (b[i] << 24 >> 24) / k; return v; }
function refs_(s) { return String(s || '').split(',').filter(Boolean).slice(0, 3); }   // 1 à 3 selfies
function selfieFolder_(album) {
  const r = DriveApp.getRootFolder(), it = r.getFoldersByName(SELFIE_ROOT), root = it.hasNext() ? it.next() : r.createFolder(SELFIE_ROOT);
  const a = root.getFoldersByName(album); return a.hasNext() ? a.next() : root.createFolder(album);
}
function selfiePurge_(folder) {
  const lim = Date.now() - SELFIE_DAYS * 864e5, it = folder.getFiles();
  while (it.hasNext()) { const f = it.next(); if (f.getDateCreated().getTime() < lim) f.setTrashed(true); }
}
function selfieFile_(album, sid) {
  if (!/^[\w-]{10,}$/.test(sid)) return null;
  try { const f = DriveApp.getFileById(sid), ps = f.getParents(); while (ps.hasNext()) if (ps.next().getName() === album) return f; } catch (e) {}
  return null;
}
function faceFind_(album, req) {
  if (req.consent !== true) return { ok: false, error: 'accord' };
  const m = String(req.m || 'fa1'), d = facesData_(album), ids = d.m === m ? Object.keys(d.f) : [];   // photos pas encore analysées (ou avec un autre modèle) : le téléphone de l'invité s'en charge (liste « done » renvoyée)
  const R = refs_(req.desc).map(x => unpack_(x, m)), max = faceMax_(m), out = [];
  ids.forEach(id => { let best = 9;
    d.f[id].forEach(fc => { const v = unpack_(fc[4], m); R.forEach(r => { const s = dist_(r, v); if (s < best) best = s; }); });
    if (best < max) out.push({ id: id, d: Math.round(best * 1000) / 1000 }); });
  out.sort((a, b) => a.d - b.d);
  const who = String(req.who || 'Invité').replace(/[\/\\:*?"<>|]/g, ' ').trim().slice(0, 60) || 'Invité';
  let sid = '';
  if (req.jpg) {   // gardé 30 jours pour vérification par Alexis, avec l'accord de l'invité
    const folder = selfieFolder_(album); selfiePurge_(folder);
    const f = folder.createFile(Utilities.newBlob(Utilities.base64Decode(String(req.jpg)), 'image/jpeg', who + ' - ' + stamp_() + '.jpg'));
    sid = f.getId(); metaPut_(folder, sid, { invite: who, accord: stamp_(), efface: SELFIE_DAYS + ' jours', photos: out, m: m, d: refs_(req.desc).join(','), refs: [], negs: [], oui: [], non: [] });
  }
  return { ok: true, sid: sid, matches: out, done: ids };
}
/* résultats trouvés par le téléphone de l'invité, ajoutés au selfie pour vérification par Alexis */
/* détails d'un selfie (invité, accord, photos proposées) : fichier « <id du selfie>.json » à côté, dans le dossier privé */
function metaGet_(folder, sid) { const it = folder.getFilesByName(sid + '.json'); try { return it.hasNext() ? JSON.parse(it.next().getBlob().getDataAsString()) : {}; } catch (e) { return {}; } }
function metaPut_(folder, sid, m) { const t = JSON.stringify(m), it = folder.getFilesByName(sid + '.json'); if (it.hasNext()) it.next().setContent(t); else folder.createFile(sid + '.json', t, 'application/json'); }
function faceAdd_(album, sid, photos) {
  const f = selfieFile_(album, sid); if (!f) return { ok: false, error: 'selfie' };
  const folder = f.getParents().next(), m = metaGet_(folder, sid);
  const have = new Set((m.photos || []).map(x => x.id));
  photos.slice(0, 400).forEach(x => { if (x && /^[\w-]{10,}$/.test(String(x.id)) && !have.has(x.id)) { (m.photos = m.photos || []).push({ id: String(x.id), d: +x.d || 0, tel: 1 }); have.add(x.id); } });
  m.photos = (m.photos || []).sort((a, b) => a.d - b.d).slice(0, 2000);
  metaPut_(folder, sid, m); return { ok: true };
}
/* « C'est moi » / « Ce n'est pas moi » : le visage confirmé enrichit les références de l'invité,
   le visage rejeté devient un contre-exemple ; puis nouvelle recherche dans les photos analysées */
function dist_(a, b) { let s = 0; for (let i = 0; i < a.length; i++) { const x = a[i] - b[i]; s += x * x; } return Math.sqrt(s); }
function faceFb_(album, sid, oui, non, ref) {
  const f = selfieFile_(album, sid); if (!f) return { ok: false, error: 'selfie' };
  const folder = f.getParents().next(), m = metaGet_(folder, sid);
  if (!m.d || (m.m || 'fa1') !== 'sf1') return { ok: false, error: 'ancien' };   // selfie fait avec l'ancien modèle : à refaire
  let d = facesData_(album); if (d.m !== m.m) d = { m: m.m, f: {} };   // album pas encore réanalysé : le téléphone s'en charge
  if (ref) m.d = refs_(m.d + ',' + ref).join(',');   // selfie supplémentaire (profil, lunettes…)
  const max = faceMax_(m.m), U = x => unpack_(x, m.m);
  m.refs = m.refs || []; m.negs = m.negs || []; m.oui = m.oui || []; m.non = m.non || [];
  const refs = () => refs_(m.d).concat(m.refs).map(U);
  const nearest = id => { const R = refs(); let best = null, bd = 9; (d.f[id] || []).forEach(fc => { const v = U(fc[4]); const x = Math.min.apply(null, R.map(r => dist_(r, v))); if (x < bd) { bd = x; best = fc[4]; } }); return best; };
  oui.map(String).forEach(id => { if (m.oui.indexOf(id) < 0) { m.oui.push(id); m.non = m.non.filter(x => x !== id); const fc = nearest(id); if (fc && m.refs.length < 30) m.refs.push(fc); } });
  non.map(String).forEach(id => { if (m.non.indexOf(id) < 0) { m.non.push(id); m.oui = m.oui.filter(x => x !== id); const fc = nearest(id); if (fc && m.negs.length < 60) m.negs.push(fc); } });
  const R = refs(), N = m.negs.map(U), out = [];
  Object.keys(d.f).forEach(id => {
    if (m.non.indexOf(id) >= 0) return;
    let best = 9;
    d.f[id].forEach(fc => { const v = U(fc[4]), dp = Math.min.apply(null, R.map(r => dist_(r, v))), dn = N.length ? Math.min.apply(null, N.map(n => dist_(n, v))) : 9;
      if (dp < max && dp < dn) best = Math.min(best, dp); });
    if (best < max || m.oui.indexOf(id) >= 0) out.push({ id: id, d: Math.round(Math.min(best, 9) * 1000) / 1000 });
  });
  out.sort((a, b) => a.d - b.d);
  m.photos = out.concat((m.photos || []).filter(x => x.tel && m.non.indexOf(x.id) < 0 && !out.some(o => o.id === x.id)));
  metaPut_(folder, sid, m);
  return { ok: true, matches: m.photos, oui: m.oui, non: m.non, done: Object.keys(d.f) };
}
/* 🙂 Best of : Alexis ou les clients connectés cherchent les photos d'une ou plusieurs personnes à partir d'une photo
   choisie dans leur galerie (selfie ou autre). Rien n'est enregistré : comparaison seule avec les photos déjà analysées.
   descs : une entrée par personne (1 à 3 empreintes séparées par des virgules). */
function faceBo_(album, req) {
  const m = String(req.m || ''), d = facesData_(album), ids = d.m === m ? Object.keys(d.f) : [], max = faceMax_(m);
  const P = (Array.isArray(req.descs) ? req.descs : []).slice(0, 12).map(s => refs_(s).map(x => unpack_(x, m)));
  const F = ids.map(id => ({ id: id, v: d.f[id].map(fc => unpack_(fc[4], m)) }));
  const res = P.map(R => { const out = []; if (!R.length) return out;
    F.forEach(p => { let best = 9; p.v.forEach(v => R.forEach(r => { const s = dist_(r, v); if (s < best) best = s; })); if (best < max) out.push({ id: p.id, d: Math.round(best * 1000) / 1000 }); });
    return out.sort((a, b) => a.d - b.d); });
  return { ok: true, res: res, done: ids };
}
function faceErase_(album, sid) {
  const f = selfieFile_(album, sid); if (!f) return { ok: true, gone: true };
  const it = f.getParents().next().getFilesByName(sid + '.json'); while (it.hasNext()) it.next().setTrashed(true);
  f.setTrashed(true); return { ok: true };
}
function faceList_(album) {
  const folder = selfieFolder_(album); selfiePurge_(folder);
  const it = folder.getFiles(), out = [];
  while (it.hasNext()) { const f = it.next(); if (/\.json$/.test(f.getName())) continue; const m = metaGet_(folder, f.getId());
    out.push({ sid: f.getId(), who: m.invite || f.getName(), le: m.accord || '', photos: m.photos || [], expire: new Date(f.getDateCreated().getTime() + SELFIE_DAYS * 864e5).toISOString().slice(0, 10) }); }
  out.sort((a, b) => a.le < b.le ? 1 : -1);
  return { ok: true, selfies: out };
}

/** Vidéo d'un invité : le script ouvre une session d'envoi Drive « reprenable » dans « Vos photos » et renvoie son adresse ;
    le téléphone envoie ensuite la vidéo directement à Drive, par morceaux (pas de limite des 50 Mo d'Apps Script). */
const SITE_ORIGIN = 'https://alexisevenementiel.fr';
function guestVid_(album, req) {
  const who = String(req.who || '').replace(/[\/\\:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (who.length < 2) return { ok: false, error: 'nom' };
  const mime = String(req.mime || ''), size = Math.floor(+req.size || 0);
  if (!/^video\//.test(mime) && !/^image\/(jpeg|png|heic|heif|webp|gif)$/i.test(mime)) return { ok: false, error: 'type' };   // vidéos et photos : envoi direct à Drive
  if (!(size > 0) || size > 4e9) return { ok: false, error: 'taille' };
  const msg = req.msg === true || req.msg === 1;   // 💌 message vidéo pour les fêtés : rangé à part
  /* 🎯 mission relevée en vidéo : seulement une mission ouverte ; la table est gardée */
  const mc = req.mission ? misConf_(album) : null, mis = mc && (mc.liste || []).find(x => x.id === String(req.mission) && x.ouverte);
  if (req.mission && !mis) return { ok: false, error: 'mission fermée' };
  const table = String(req.table || '').replace(/[\/\\:*?"<>|]/g, ' ').trim().slice(0, 40);
  if (!msg && !mis && rvBloque_(album)) return { ok: false, error: 'revelation' };
  let folder; { const lk = LockService.getScriptLock(); lk.waitLock(25000); try { folder = subFolder_(album, msg ? MSG_NAME : mis ? MIS_NAME : GUEST_NAME); } finally { lk.releaseLock(); } }
  if (mis) { CacheService.getScriptCache().remove('mr_' + album); CacheService.getScriptCache().remove('gl_' + album); }
  const name = (msg ? 'Message - ' : mis ? 'Mission - ' : '') + who + ' - ' + String(req.name || 'video.mp4').replace(/[\/\\]/g, '-').slice(0, 80);
  if (folder.getFilesByName(name).hasNext()) return { ok: true, skipped: true, name: name };
  const r = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', {
    method: 'post', contentType: 'application/json; charset=UTF-8', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Upload-Content-Type': mime, 'X-Upload-Content-Length': String(size), Origin: SITE_ORIGIN },
    payload: JSON.stringify({ name: name, parents: [folder.getId()], description: JSON.stringify(Object.assign({ invite: who, le: stamp_() }, mis ? { mission: mis.id, missionT: mis.t } : {}, mis && table ? { table: table } : {}, msg ? { msg: 1, txt: String(req.txt || '').slice(0, 300), prive: req.prive === true } : {}, MD5_RX.test(String(req.md5 || '')) ? { md5o: String(req.md5) } : {})) }) });
  const loc = r.getHeaders().Location || r.getHeaders().location;
  if (r.getResponseCode() !== 200 || !loc) return { ok: false, error: 'drive ' + r.getResponseCode() };
  return { ok: true, url: loc, name: name };
}

/* ------------------------------------------------------------------ */
/* ✨ Révélation photos : les photos prises par les invités restent secrètes jusqu'à l'heure, puis se dévoilent d'un coup sur l'écran.
   - réglages : fiche de l'événement (d.jeux.revel, option d.jeux.choix.revel = oui), Alexis seul
   - originaux : dossier PRIVÉ hors de l'album (« _Révélation (privé) »/<idAlbum>) ; ils ne rejoignent « Vos photos » qu'à l'ouverture de la galerie
   - miniature floutée : quelques pixels, tirés de l'original côté serveur (Drive) et rangés dans la description du fichier (m)
   - état en direct : propriété rv_<album> = { h: heure décalée (ms), p: temps restant si pause (ms), t: heure de la révélation lancée au bouton (ms),
     v: 'diapo' ou 'attente' = écran imposé en attendant (sinon alternance), ko: photos masquées, bk: 1 = photos à ramener dans le dossier privé, m: 1 = tout est dans l'album }
   Tout se déduit de l'heure du SERVEUR ; l'écran garde une copie de l'état et continue seul si Internet coupe. */
const RV_ROOT = '_Révélation (privé)', RV_LOT = 20;
const RV_DEF = { max: 12, debut: '', fin: 15, pellicule: false, heure: '', decl: 'deux', reb: 60, msg: 'Bonne année !', effet: 'flou', confettis: true, delai: 5, duree: 6, auteur: true, mosaique: true, altd: 3, alta: 1, altf: 10, galerie: '5', qui: 'tous' };
function rvNum_(v, d, a, b) { const n = Math.floor(+v); return v === '' || v == null || !isFinite(n) ? d : Math.max(a, Math.min(b, n)); }
function rvMs_(s) { const m = String(s || '').match(/^(\d{4}-\d\d-\d\d)T(\d\d:\d\d)/); return m ? Utilities.parseDate(m[1] + ' ' + m[2], 'Europe/Paris', 'yyyy-MM-dd HH:mm').getTime() : 0; }
/* réglages de la fiche, null si l'option n'est pas cochée (gardés 5 min en mémoire : lire la fiche est lent) */
function rvConf_(album) {
  const c = CacheService.getScriptCache(), hit = c.get('rvc_' + album); if (hit) return JSON.parse(hit);
  const d = espData_(album) || {}, J = d.jeux || {}; let r = null;
  if ((J.choix || {}).revel === 'oui') { const x = Object.assign({}, RV_DEF, J.revel || {}), date = (d.fiche || {}).date || '', ev = evtGet_(album);
    r = { max: rvNum_(x.max, 12, 0, 500), debut: rvMs_(x.debut) || (ev ? Date.parse(ev.from) : 0) || rvMs_(date + 'T00:00'), fin: rvNum_(x.fin, 15, 0, 1440) * 60e3, pellicule: x.pellicule === true, heure: rvMs_(x.heure),
      decl: ['heure', 'bouton', 'deux'].indexOf(x.decl) >= 0 ? x.decl : 'deux', reb: rvNum_(x.reb, 60, 5, 600), msg: String(x.msg == null ? '' : x.msg).slice(0, 80), effet: x.effet === 'fondu' ? 'fondu' : 'flou', confettis: x.confettis !== false,
      delai: rvNum_(x.delai, 5, 0, 120) * 60e3, duree: rvNum_(x.duree, 6, 2, 60), auteur: x.auteur !== false, mosaique: x.mosaique !== false, altd: rvNum_(x.altd, 3, 0, 120) * 60e3, alta: rvNum_(x.alta, 1, 0, 120) * 60e3, altf: rvNum_(x.altf, 10, 0, 240) * 60e3,   // 🔁 alternance diaporama habituel / écran d'attente (altd = 0 : attente seule), puis attente seule avant l'heure
      galerie: x.galerie === 'lendemain' ? 'lendemain' : rvNum_(x.galerie, 5, 0, 1440) * 60e3, qui: x.qui === 'clients' ? 'clients' : 'tous', jour: rvMs_(date + 'T00:00') };
    if (r.decl === 'bouton') r.heure = 0; }
  c.put('rvc_' + album, JSON.stringify(r), 300); return r;
}
function rvEtat_(album) { const c = CacheService.getScriptCache(), hit = c.get('rv_' + album); if (hit) return JSON.parse(hit);
  let e = {}; try { e = JSON.parse(props_().getProperty('rv_' + album) || '{}'); } catch (x) {} e.ko = e.ko || []; c.put('rv_' + album, JSON.stringify(e), 600); return e; }
function rvSave_(album, e) { props_().setProperty('rv_' + album, JSON.stringify(e)); CacheService.getScriptCache().put('rv_' + album, JSON.stringify(e), 600); }
function rvN_(album) { try { return JSON.parse(props_().getProperty('rvn_' + album) || '{}'); } catch (e) { return {}; } }   // nombre de photos par téléphone
/* heure de la révélation (0 = pas fixée), fin des envois, ouverture de la galerie */
function rvPhase_(cf, e, now) {
  const t0 = e.p ? 0 : e.t || (e.x ? 0 : e.h || cf.heure || 0);   // x : re-floutée, l'heure fixe ne relance rien
  let gal = 0; if (t0) { if (cf.galerie === 'lendemain') { const j = Utilities.formatDate(new Date((cf.jour || t0) + 36 * 3600e3), 'Europe/Paris', 'yyyy-MM-dd'); gal = Math.max(t0, rvMs_(j + 'T10:00')); } else gal = t0 + cf.galerie; }
  const fait = !!t0 && now >= t0, vise = t0 || (e.p ? now + e.p : 0), fin = vise ? vise - cf.fin : 0;
  /* jamais révélée le lendemain à midi (oubli) : l'envoi normal reprend, les photos restent secrètes jusqu'au bouton d'Alexis */
  const oubli = !fait && cf.jour > 0 && now > Math.max(cf.jour + 36 * 3600e3, vise ? vise + 12 * 3600e3 : 0);
  return { t0: t0, gal: gal, fin: fin, fait: fait, ouverte: !!gal && now >= gal, bloque: !fait && !oubli, oubli: oubli };
}
function rvActif_(album) { const cf = rvConf_(album); if (!cf) return null; const e = rvEtat_(album); return { cf: cf, e: e, ph: rvPhase_(cf, e, Date.now()) }; }
/* ce que tout le monde peut savoir (aucune photo, aucun identifiant) */
function rvPub_(album, sec) {
  const a = rvActif_(album); if (!a) return null; const N = rvN_(album), u = chatU_(album, sec).slice(0, 8), cf = a.cf, tot = Object.keys(N).reduce((s, k) => s + N[k], 0);
  return { now: Date.now(), t0: a.ph.t0, pause: a.e.p || 0, debut: cf.debut, fin: a.ph.fin, finAv: cf.fin, gal: a.ph.gal, oubli: a.ph.oubli, max: cf.max, pris: u ? N[u] || 0 : 0, n: tot, pel: cf.pellicule, msg: cf.msg, reb: cf.reb, qui: cf.qui,
    effet: cf.effet, conf: cf.confettis, delai: cf.delai, duree: cf.duree, auteur: cf.auteur, mos: cf.mosaique, altd: cf.altd, alta: cf.alta, altf: cf.altf, vue: a.e.v || '', x: a.e.x ? 1 : 0 };
}
function rvFolder_(album, creer) {
  const c = CacheService.getScriptCache(), hit = c.get('rvf_' + album); if (hit) return hit;
  const r = DriveApp.getRootFolder(), it = r.getFoldersByName(RV_ROOT); let root = it.hasNext() ? it.next() : null; if (!root) { if (!creer) return ''; root = r.createFolder(RV_ROOT); }
  const a = root.getFoldersByName(album), f = a.hasNext() ? a.next() : creer ? root.createFolder(album) : null; if (!f) return '';
  c.put('rvf_' + album, f.getId(), 21600); return f.getId();
}
const RV_API = 'https://www.googleapis.com/drive/v3/files';
function rvH_() { return { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }; }
function rvDesc_(f) { try { return JSON.parse(f.description || '{}') || {}; } catch (e) { return {}; } }
function rvFiles_(folder) {
  const out = []; let pt = ''; if (!folder) return out;
  do { const r = UrlFetchApp.fetch(RV_API + '?pageSize=1000&orderBy=createdTime&q=' + encodeURIComponent("'" + folder + "' in parents and trashed = false") + '&fields=' + encodeURIComponent('nextPageToken,files(id,name,mimeType,description,createdTime,thumbnailLink)') + (pt ? '&pageToken=' + pt : ''), { headers: rvH_(), muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('drive ' + r.getResponseCode());
    const j = JSON.parse(r.getContentText()); pt = j.nextPageToken || ''; (j.files || []).forEach(f => { if (/^image\//.test(f.mimeType || '')) { f.d = rvDesc_(f); out.push(f); } }); } while (pt);
  return out;
}
function rvTaille_(link, w) { return String(link || '').replace(/=s\d+[^=]*$/, '') + '=s' + w; }
/* images réduites tirées des originaux privés (par lots, en parallèle) ; secours : l'original lui-même */
function rvImages_(files, w, secours) {
  const out = {}, av = files.filter(f => f.thumbnailLink);
  if (av.length) UrlFetchApp.fetchAll(av.map(f => ({ url: rvTaille_(f.thumbnailLink, w), headers: rvH_(), muteHttpExceptions: true }))).forEach((r, i) => { try { const t = String(r.getHeaders()['Content-Type'] || r.getHeaders()['content-type'] || ''); if (r.getResponseCode() === 200 && /^image\//.test(t)) out[av[i].id] = { t: t.split(';')[0], b: Utilities.base64Encode(r.getContent()) }; } catch (e) {} });
  if (secours) files.forEach(f => { if (!out[f.id]) try { const b = DriveApp.getFileById(f.id).getBlob(); out[f.id] = { t: b.getContentType(), b: Utilities.base64Encode(b.getBytes()) }; } catch (e) { console.warn('révélation', f.id, e); } });
  return out;
}
/* miniatures floutées manquantes : Drive met parfois quelques secondes à préparer la sienne, on complète à la lecture suivante.
   Sans « rv », la photo vient d'arriver et rvPut_ n'a pas encore écrit sa description : on la laisse, sinon le prénom et l'heure seraient écrasés (vu le 31/12/2026). */
function rvMinis_(files) {
  const L = files.filter(f => f.d.rv && !f.d.m && f.thumbnailLink).slice(0, 15); if (!L.length) return;
  const im = rvImages_(L, 24, false), faits = L.filter(f => im[f.id] && im[f.id].b.length < 6000); if (!faits.length) return;
  faits.forEach(f => { f.d.m = 'data:' + im[f.id].t + ';base64,' + im[f.id].b; });
  UrlFetchApp.fetchAll(faits.map(f => ({ url: RV_API + '/' + f.id, method: 'patch', contentType: 'application/json', headers: rvH_(), muteHttpExceptions: true, payload: JSON.stringify({ description: JSON.stringify(f.d) }) })));
}
/* photo prise par un invité avant la révélation */
function rvPut_(album, req) {
  const a = rvActif_(album); if (!a) return { ok: false, error: 'revelation' };
  const who = String(req.who || '').replace(/[\/\\:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60); if (who.length < 2) return { ok: false, error: 'nom' };
  const u = chatU_(album, req.sec).slice(0, 8); if (!u) return { ok: false, error: 'type' };
  const pid = String(req.pid || '').replace(/[^\w-]/g, '').slice(0, 40); if (pid.length < 6) return { ok: false, error: 'type' };
  const now = Date.now(), le = Math.min(now, Math.floor(+req.le) || now);   // heure de la prise de vue (à l'heure du serveur) : une photo prise à temps mais envoyée plus tard est acceptée
  if (a.cf.debut && le < a.cf.debut - 60e3) return { ok: false, error: 'ferme' };
  if (a.ph.fait || a.e.t ? le > a.ph.t0 + 60e3 : a.ph.fin && le > a.ph.fin + 60e3) return { ok: false, error: 'ferme' };   // révélée plus tôt au bouton : tout ce qui a été pris avant compte
  const bytes = Utilities.base64Decode(String(req.data || '')); if (!bytes.length || bytes.length > 30e6) return { ok: false, error: 'taille' };
  if (!((bytes[0] & 255) === 0xFF && (bytes[1] & 255) === 0xD8)) return { ok: false, error: 'type' };   // la page envoie toujours du JPEG
  const name = who + ' - rv-' + u + '-' + pid + '.jpg', ck = 'rvp_' + u + pid, c = CacheService.getScriptCache(); let folder;
  /* place réservée sous verrou : ni doublon si le téléphone renvoie la même photo, ni dépassement du nombre permis */
  const lk = LockService.getScriptLock(); lk.waitLock(25000);
  try { folder = rvFolder_(album, true); const deja = c.get(ck) || rvTrouve_(folder, name); if (deja === '…') return { ok: false, error: 'encours' }; if (deja) return { ok: true, skipped: true, pris: rvN_(album)[u] || 0 };
    const N = rvN_(album); if (a.cf.max && (N[u] || 0) >= a.cf.max) return { ok: false, error: 'quota', pris: N[u] };
    N[u] = (N[u] || 0) + 1; props_().setProperty('rvn_' + album, JSON.stringify(N)); c.put(ck, '…', 90); } finally { lk.releaseLock(); }
  try { const f = DriveApp.getFolderById(folder).createFile(Utilities.newBlob(bytes, 'image/jpeg', name)), id = f.getId();
    const m = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]{20,3000}$/.test(String(req.mini || '')) ? String(req.mini) : '';   // secours du téléphone si Drive n'a pas encore d'aperçu
    f.setDescription(JSON.stringify(Object.assign({ invite: who, le: Utilities.formatDate(new Date(le), 'Europe/Paris', "yyyy-MM-dd HH'h'mm'm'ss"), rv: 1 }, m ? { ms: m } : {})));
    c.put(ck, id, 21600); if (a.e.m) { const l3 = LockService.getScriptLock(); l3.waitLock(25000); try { const e = rvEtat_(album); delete e.m; rvSave_(album, e); } finally { l3.releaseLock(); } }   // arrivée après le rangement : à déplacer aussi
    return { ok: true, pris: rvN_(album)[u] || 0 };
  } catch (e) { c.remove(ck); const l2 = LockService.getScriptLock(); l2.waitLock(25000); try { const N = rvN_(album); if (N[u]) N[u]--; props_().setProperty('rvn_' + album, JSON.stringify(N)); } finally { l2.releaseLock(); } throw e; }
}
function rvTrouve_(folder, name) { const it = DriveApp.getFolderById(folder).getFilesByName(name); return it.hasNext() ? it.next().getId() : ''; }
/* clé de l'écran : donnée au Mac d'Alexis seulement ; elle permet de charger les originaux avant l'heure (jamais la clé des invités) */
function rvCle_(album) { let k = props_().getProperty('rve_' + album); if (!k) { k = Utilities.getUuid().replace(/-/g, ''); props_().setProperty('rve_' + album, k); } return k; }
function rvListe_(album, a, admin) {
  const ko = {}; a.e.ko.forEach(i => ko[i] = 1); const F = rvFiles_(rvFolder_(album, false)); rvMinis_(F);
  return F.filter(f => admin || !ko[f.id]).map(f => Object.assign({ id: f.id, who: f.d.invite || '', le: f.d.le || '', m: f.d.m || f.d.ms || '' }, ko[f.id] ? { ko: 1 } : {}));
}
/* galerie : à l'heure d'ouverture, les photos (sauf masquées) rejoignent « Vos photos » par lots ; après « Re-flouter », elles reviennent dans le dossier privé */
function rvSync_(album) {
  const a = rvActif_(album); if (!a) return { ok: true, reste: 0 }; const retour = !a.ph.fait && !!a.e.bk; if (!retour && !a.ph.ouverte) return { ok: true, reste: 0 };
  if (!retour && a.e.m) return { ok: true, reste: 0 };
  const lk = LockService.getScriptLock(); if (!lk.tryLock(3000)) return { ok: true, reste: 1 };
  try { const priv = rvFolder_(album, true), pub = subFolder_(album, GUEST_NAME).getId(), ko = {}; a.e.ko.forEach(i => ko[i] = 1);
    const L = rvFiles_(retour ? pub : priv).filter(f => retour ? f.d.rv : !ko[f.id]), lot = L.slice(0, RV_LOT);
    let bon = 0; if (lot.length) UrlFetchApp.fetchAll(lot.map(f => { const d = Object.assign({}, f.d); if (!retour) { delete d.m; delete d.ms; if (a.cf.qui === 'clients') { d.prive = true; d.rvp = 1; } } else if (d.rvp) { delete d.prive; delete d.rvp; }
      return { url: RV_API + '/' + f.id + '?addParents=' + (retour ? priv : pub) + '&removeParents=' + (retour ? pub : priv) + '&fields=id', method: 'patch', contentType: 'application/json', headers: rvH_(), muteHttpExceptions: true, payload: JSON.stringify({ description: JSON.stringify(d) }) }; }))
      .forEach(r => { if (r.getResponseCode() === 200) bon++; else console.warn('révélation, déplacement', r.getResponseCode(), r.getContentText().slice(0, 200)); });
    const reste = L.length - bon; ['gl_', 'ga_'].forEach(k => CacheService.getScriptCache().remove(k + album));
    if (!reste) { const e = rvEtat_(album); if (retour) delete e.bk; else e.m = 1; rvSave_(album, e); }
    return { ok: true, reste: reste }; } finally { lk.releaseLock(); }
}
/* télécommande (et touche de secours de l'écran, « now » seulement) */
function rvCmd_(album, op, req) {
  const lk = LockService.getScriptLock(); lk.waitLock(20000);
  try { const a = rvActif_(album); if (!a) return { ok: false, error: 'option' }; const e = a.e, now = Date.now(), ph = a.ph;
    if (op === 'now') { if (ph.fait) return { ok: true }; if (a.cf.decl === 'heure' && !req.force) return { ok: false, error: 'heure fixe' };
      delete e.p; delete e.x; delete e.bk; delete e.m; const t = +req.t; e.t = t && t > now - 12 * 3600e3 && t <= now ? t : now + 10e3; }   // 10 s de compte à rebours : le temps que l'écran reçoive l'ordre
    else if (op === 'pause') { if (ph.fait || !ph.t0) return { ok: false, error: 'rien à mettre en pause' }; e.p = Math.max(5e3, ph.t0 - now); delete e.t; delete e.h; }
    else if (op === 'play') { if (!e.p) return { ok: false, error: 'pas en pause' }; e.h = now + Math.max(10e3, e.p); delete e.p; delete e.x; }
    else if (op === 'plus') { if (ph.fait) return { ok: false, error: 'déjà révélées' }; if (e.p) e.p += 300e3; else if (ph.t0) { e.h = ph.t0 + 300e3; delete e.t; } else return { ok: false, error: 'pas d\'heure prévue' }; }
    else if (op === 'heure') { const t = rvMs_(req.heure); if (t <= now + 10e3) return { ok: false, error: 'heure passée' }; if (ph.fait) return { ok: false, error: 'déjà révélées' }; e.h = t; delete e.t; delete e.p; delete e.x; }
    else if (op === 'flou') { if (!ph.fait) return { ok: true }; delete e.t; delete e.h; delete e.p; delete e.m; e.x = 1; if (ph.ouverte) e.bk = 1; }
    else if (op === 'zero') {   // après un essai : tout repart de zéro ; les photos d'essai restent dans un dossier privé renommé, rien n'est effacé
      const f = rvFolder_(album, false); if (f) DriveApp.getFolderById(f).setName(album + ' (essai du ' + stamp_() + ')');
      CacheService.getScriptCache().remove('rvf_' + album); props_().deleteProperty('rvn_' + album); rvSave_(album, { ko: [] }); return { ok: true }; }
    else if (op === 'vue') { if (req.v === 'diapo' || req.v === 'attente') e.v = req.v; else delete e.v; }
    else if (op === 'ko') { const id = String(req.id || ''); if (!/^[\w-]{10,60}$/.test(id)) return { ok: false, error: 'photo' }; e.ko = e.ko.filter(x => x !== id); if (req.on) e.ko.push(id); else if (e.m) delete e.m; e.ko = e.ko.slice(-150); }
    else return { ok: false, error: 'action' };
    rvSave_(album, e); return { ok: true }; } finally { lk.releaseLock(); }
}
/* aiguillage : invités (clé du lien), écran (clé de l'écran), Alexis (mot de passe) */
function rv_(album, req) {
  const admin = !!req.pw && role_(album, String(req.pw)) === 'admin', ke = props_().getProperty('rve_' + album), ecran = !!ke && !!req.e && String(req.e) === ke, k = props_().getProperty('gst_' + album);
  if (!admin && !ecran && (!k || String(req.k || '') !== k)) { Utilities.sleep(800); return { ok: false, error: 'lien' }; }
  const c = CacheService.getScriptCache();
  if (req.action === 'rvetat') { if (ecran) c.put('rvs_' + album, JSON.stringify({ le: Date.now(), n: Math.floor(+req.n) || 0, tot: Math.floor(+req.tot) || 0 }), 21600);
    return Object.assign({ ok: true, rv: rvPub_(album, req.sec) }, ecran ? { ko: rvEtat_(album).ko } : {}); }
  if (req.action === 'rvput') return rvPut_(album, req);
  if (req.action === 'rvsync') return rvSync_(album);
  if (!admin && !ecran) { Utilities.sleep(800); return { ok: false, error: 'admin' }; }
  if (req.action === 'rvcle') return admin ? { ok: true, e: rvCle_(album) } : { ok: false, error: 'admin' };
  if (req.action === 'rvcmd') { if (!admin && req.op !== 'now') return { ok: false, error: 'admin' }; const r = rvCmd_(album, String(req.op || ''), ecran && !admin ? { t: req.t, force: true } : req); return r.ok ? { ok: true, rv: rvPub_(album, '') } : r; }
  const a = rvActif_(album); if (!a) return { ok: true, rv: null, l: [] };
  if (req.action === 'rvliste') return { ok: true, rv: rvPub_(album, ''), l: rvListe_(album, a, admin), decl: a.cf.decl, ecran: admin && c.get('rvs_' + album) ? (s => Object.assign(s, { s: Math.round((Date.now() - s.le) / 1000) }))(JSON.parse(c.get('rvs_' + album))) : null };
  if (req.action === 'rvimg') { const ids = (Array.isArray(req.ids) ? req.ids : []).map(String).filter(x => /^[\w-]{10,60}$/.test(x)).slice(0, 12), w = +req.w <= 400 ? 400 : 1920, ko = {}; a.e.ko.forEach(i => ko[i] = 1);
    const F = rvFiles_(rvFolder_(album, false)).filter(f => ids.indexOf(f.id) >= 0 && (admin || !ko[f.id])); return { ok: true, im: rvImages_(F, w, w > 400) }; }
  return { ok: false, error: 'action' };
}
function rvBloque_(album) { const a = rvActif_(album); return !!a && a.ph.bloque; }

/* ------------------------------------------------------------------ */
/* Espace client : une fiche par événement, PRIVÉE (téléphones, e-mails…), hors de l'album public :
   « _Espace clients (privé) »/<idAlbum>.json = { fiche: {…}, statut, cree, hist: [{ le, par, champ, avant, apres }] }
   Index rapide pour le tableau de bord : propriété ESPACE_IDX = { idAlbum: { t, d, type, s, n, maj } } */
const ESP_ROOT = '_Espace clients (privé)', PHOTOS_ID = '1UuibAs-ADw4K5DZAz_0LBNRDN4DUmFcz';
const ESP_STATUTS = ['contact', 'devis', 'relance', 'accepte', 'acompte', 'preparation', 'jourj', 'livre', 'perdu'];
const ESP_CHAMPS = ['type', 'date', 'titre', 'prenoms', 'tel', 'email', 'lieu', 'invites', 'prestations', 'notes', 'playlist'];
function espFolder_() { const r = DriveApp.getRootFolder(), it = r.getFoldersByName(ESP_ROOT); return it.hasNext() ? it.next() : r.createFolder(ESP_ROOT); }
function espFile_(album, create) { const fo = espFolder_(), it = fo.getFilesByName(album + '.json'); return it.hasNext() ? it.next() : (create ? fo.createFile(album + '.json', '{}', 'application/json') : null); }
function espData_(album) { const f = espFile_(album, false); try { return f ? JSON.parse(f.getBlob().getDataAsString()) : null; } catch (e) { return null; } }
function espSave_(album, d) {
  espFile_(album, true).setContent(JSON.stringify(d));
  let idx = {}; try { idx = JSON.parse(props_().getProperty('ESPACE_IDX') || '{}'); } catch (e) {}
  const f = d.fiche || {}; idx[album] = { t: f.titre || '', d: f.date || '', type: f.type || '', s: d.statut || 'contact', n: f.prenoms || '', maj: stamp_(), sx: (d.secret || []).filter(x => !x.fait).length };
  props_().setProperty('ESPACE_IDX', JSON.stringify(idx));
}
function espClean_(k, v) {
  if (k === 'prestations') return (Array.isArray(v) ? v : []).map(x => String(x).slice(0, 60)).slice(0, 30);
  if (k === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : '';
  return String(v == null ? '' : v).slice(0, k === 'notes' ? 5000 : 300);
}
/* Statut d'un événement (À venir, En cours, Terminé), distinct du suivi du devis : calculé d'après la date dans l'espace.
   Seul un choix d'Alexis est gardé ici : EV_AV = { idAlbum: 'c' (en cours) ou 't' (terminé) } ; rien = statut d'après la date */
function evAvs_() { try { return JSON.parse(props_().getProperty('EV_AV') || '{}'); } catch (e) { return {}; } }
function evAv_(album, av) {
  if (!/^[\w-]{10,}$/.test(album) || ['', 'c', 't'].indexOf(av) < 0) return { ok: false, error: 'statut' };
  const lk = LockService.getScriptLock(); lk.waitLock(20000);
  try { const m = evAvs_(); if (av) m[album] = av; else delete m[album]; props_().setProperty('EV_AV', JSON.stringify(m)); } finally { lk.releaseLock(); }
  return { ok: true, av: av };
}
function evList_() {
  const av = evAvs_();
  let idx = {}; try { idx = JSON.parse(props_().getProperty('ESPACE_IDX') || '{}'); } catch (e) {}
  const out = [], it = DriveApp.getFolderById(PHOTOS_ID).getFolders();
  while (it.hasNext()) { const f = it.next(), n = f.getName(); if (/^_/.test(n)) continue;
    const m = n.match(/^(\d{4}-\d{2}-\d{2})\s+(.+)$/), x = idx[f.getId()];
    out.push(x ? Object.assign({ id: f.getId(), fiche: true }, x) : { id: f.getId(), fiche: false, t: m ? m[2] : n, d: m ? m[1] : '', s: 'album' }); }
  out.forEach(e => { e.av = av[e.id] || ''; });
  out.sort((a, b) => String(b.d).localeCompare(String(a.d)));
  return { ok: true, events: out };
}
function evCreate_(fiche) {
  const f = {}; ESP_CHAMPS.forEach(k => { if (fiche[k] != null) f[k] = espClean_(k, fiche[k]); });
  if (!f.date || !f.titre) return { ok: false, error: 'date et titre obligatoires' };
  const nom = (f.date + ' ' + f.titre).replace(/[\/\\:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();
  const folder = DriveApp.getFolderById(PHOTOS_ID).createFolder(nom);
  try { folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}   // la vitrine se lit par lien, comme les autres albums
  const album = folder.getId(); let code = '';
  for (let i = 0; i < 6; i++) code += EVT_ABC[Math.floor(Math.random() * EVT_ABC.length)];
  props_().setProperty('pw_' + album, code);
  const d = { fiche: f, statut: 'contact', cree: stamp_(), hist: [{ le: stamp_(), par: 'Alexis', champ: 'statut', avant: '', apres: 'contact' }] };
  /* ce qui est noté au premier rendez-vous pré-remplit la page « Pour votre devis » du client : il n'a rien à ressaisir */
  const rep = {}, P = f.prestations || [], plus = "J'aimerais en savoir plus";
  if (f.invites) rep.ad_repas = f.invites; if (f.lieu) rep.salle_adr = f.lieu;
  [['Photographie', 'photos', 'Oui'], ['Photobooth', 'pb', 'Oui'], ['Captation 360°', 'opt_360', plus], ['Vidéoprojecteur et écran géant', 'opt_video', plus], ["Éclairage", 'opt_eclairage', plus], ["Éclairage d'ambiance", 'opt_eclairage', plus],
   ['Boule à facettes', 'opt_boule', plus], ["Livre d'or audio", 'opt_livre', plus], ['Sculpture sur ballons', 'ballons', 'Oui']].forEach(([lab, k, v]) => { if (P.indexOf(lab) >= 0) rep[k] = v; });
  if (rep.ballons) rep.enfants = 'Oui';
  if (Object.keys(rep).length) { d.rep = rep; Object.keys(rep).forEach(k => d.hist.push({ le: stamp_(), par: 'Alexis', champ: 'q.' + k, avant: '', apres: rep[k] })); }
  espSave_(album, d);
  return { ok: true, album: album, code: code, nom: nom };
}
/* Suppression d'un événement créé par erreur : seulement si l'album ne contient aucun fichier (photos, vidéos, audios).
   Le dossier part à la corbeille Drive (récupérable 30 jours) ; fiche, index et code sont effacés. */
function evDelete_(album) {
  if (!/^[\w-]{10,}$/.test(album)) return { ok: false, error: 'album' };
  const fo = DriveApp.getFolderById(album), par = fo.getParents();
  if (!par.hasNext() || par.next().getId() !== PHOTOS_ID) return { ok: false, error: 'pas un album' };
  const plein = f => { if (f.getFiles().hasNext()) return true; const it = f.getFolders(); while (it.hasNext()) if (plein(it.next())) return true; return false; };
  const essai = /^2099-\d\d-\d\d TEST\b/.test(fo.getName());   // espaces d'essai (date 2099, titre « TEST… ») : supprimés même avec des photos d'essai
  if (!essai && plein(fo)) return { ok: false, error: "L'album contient déjà des fichiers : suppression refusée" };
  fo.setTrashed(true);
  const j = espFile_(album, false); if (j) j.setTrashed(true);
  let idx = {}; try { idx = JSON.parse(props_().getProperty('ESPACE_IDX') || '{}'); } catch (e) {}
  delete idx[album]; props_().setProperty('ESPACE_IDX', JSON.stringify(idx));
  props_().deleteProperty('pw_' + album); evAv_(album, '');
  return { ok: true };
}
/* 🗑 Vider la galerie (Alexis seul, après des essais). Les fichiers vont à la corbeille du Drive (récupérables 30 jours, puis effacés par Google) :
   photos, vidéos, messages audio, anciennes versions (_historique), aperçus, selfies, photos de la révélation. Les traces repartent de zéro : cœurs, commentaires,
   chat, petits mots, activité, commandes, derniers tirages, binômes distribués, gagnants du tirage au sort.
   Gardés : fiche, réglages, codes, liens et QR, onglets, templates photobooth, photo modèle du portrait-robot, message d'accueil du livre d'or, codes promo.
   op « » = inventaire ; « go » = un passage de suppression (la page relance tant qu'il en reste) ; « fin » = remise à zéro des traces. */
const VID_LOT = 20, VID_GARDE = /^(_templates\.json|_ia\.json|_tirages\.json|_chat\.json|Template photobooth - .*|Modèle portrait - .*)$/;
/* lecture stricte : une erreur de Drive ou un fichier illisible arrête tout, jamais pris pour « vide » */
function vidDrive_(q) {
  const out = []; let pt = '';
  do { const r = UrlFetchApp.fetch(RV_API + '?pageSize=1000&q=' + encodeURIComponent(q + ' and trashed = false') + '&fields=' + encodeURIComponent('nextPageToken,files(id,name,mimeType)') + (pt ? '&pageToken=' + encodeURIComponent(pt) : ''), { headers: rvH_(), muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('drive ' + r.getResponseCode());
    const j = JSON.parse(r.getContentText()); pt = j.nextPageToken || ''; (j.files || []).forEach(f => out.push(f)); } while (pt);
  return out;
}
function vidJson_(fo, nom) { const it = fo ? fo.getFilesByName(nom) : null; return it && it.hasNext() ? JSON.parse(it.next().getBlob().getDataAsString() || '{}') : null; }
function vidApercus_(album) { const it = DriveApp.getFolderById(album).getFoldersByName('_apercus'); return it.hasNext() ? it.next() : null; }
/* tout ce qui part à la corbeille ; c = compte par sorte */
function vidListe_(album) {
  const garde = {}, ogm = ogmFile_(album), ap = vidApercus_(album), T = vidJson_(ap, '_templates.json'), ef = espFile_(album, false), d = ef ? JSON.parse(ef.getBlob().getDataAsString()) : {};
  ((T || {}).items || []).forEach(t => garde[t.id] = 1); (((d.jeux || {}).portrait || {}).hotes || []).forEach(h => { if (h && h.ref) garde[h.ref] = 1; }); if (ogm) garde[ogm.getId()] = 1;
  const l = [], c = { photos: 0, videos: 0, audios: 0, anciennes: 0, autres: 0 }, FO = 'application/vnd.google-apps.folder';
  const lit = (id, sorte) => vidDrive_("'" + id + "' in parents").forEach(f => {
    if (f.mimeType === FO) { lit(f.id, sorte || (id === album && f.name === '_apercus' ? 'apercus' : f.name === HIST_NAME ? 'anciennes' : f.name === BEST_NAME || f.name === '_apercus' ? 'autres' : '')); return; }
    if (garde[f.id] || (sorte === 'apercus' && VID_GARDE.test(f.name)) || (ogm && f.name === '_livredor.json') || (f.name === JOURNAL && sorte === 'anciennes' && journal_(album).every(x => x.action === 'galerie vidée'))) return;   // le journal d'une galerie déjà vidée n'est pas un contenu
    l.push(f.id); const m = f.mimeType || '';
    c[sorte === 'anciennes' ? (f.name === JOURNAL ? 'autres' : 'anciennes') : sorte ? 'autres' : /^image\//.test(m) || RAW_FILE.test(f.name) ? 'photos' : /^video\//.test(m) ? 'videos' : /^audio\//.test(m) ? 'audios' : 'autres']++; });
  lit(album, ''); return { l: l, c: c, ogm: ogm };
}
/* dossiers privés de l'album, rangés hors de lui : selfies de la recherche par visage, photos de la révélation (et ses anciens essais) */
function vidPrives_(album) {
  const out = []; [SELFIE_ROOT, RV_ROOT].forEach(n => { const r = DriveApp.getRootFolder().getFoldersByName(n); if (!r.hasNext()) return;
    vidDrive_("'" + r.next().getId() + "' in parents").forEach(f => { if (f.name === album || f.name.indexOf(album + ' (') === 0) out.push({ id: f.id, n: vidDrive_("'" + f.id + "' in parents").filter(x => /^image\//.test(x.mimeType || '')).length }); }); });
  return out;
}
function vidEtat_(album, L) {
  const ap = vidApercus_(album), c = L.c, li = vidJson_(ap, LIKES) || {}, co = vidJson_(ap, COMS) || {}, ch = vidJson_(ap, '_chat.json') || {}, ec = vidJson_(ap, '_eclairs.json') || {}, ti = vidJson_(ap, '_tirages.json') || {}, e = evtGet_(album), now = Date.now();
  c.prives = vidPrives_(album).reduce((s, x) => s + x.n, 0);
  c.coeurs = Object.keys(li.u || {}).reduce((s, k) => s + (li.u[k].ids || []).length, 0); c.coms = Object.keys(co.c || {}).reduce((s, k) => s + co.c[k].length, 0);
  c.chat = (ch.l || []).length; c.mots = (ec.l || []).length; c.cmd = (ti.cmd || []).length; c.panier = ((ti.panier || {}).l || []).length; c.best = state_(album).favs.length; c.file = impQ_().filter(x => x.a === album).length;
  c.tirages = impHist_(album).length; c.cartes = binEtat_(album).p.length; c.gagnes = pbpLis_('pbg_' + album, []).length;
  return { ok: true, nom: DriveApp.getFolderById(album).getName(), n: L.l.length, c: c, ogm: !!L.ogm, encours: !!(e && now >= Date.parse(e.from) && now <= Date.parse(e.to)) };
}
function galVide_(album, req) {
  const op = String(req.op || ''), ps = DriveApp.getFolderById(album).getParents();
  if (!ps.hasNext() || ps.next().getId() !== PHOTOS_ID) return { ok: false, error: 'pas un album' };
  if (op && req.conf !== 'VIDER') return { ok: false, error: 'confirmation' };
  const L = vidListe_(album);
  if (!op) return vidEtat_(album, L);
  if (op === 'go') {
    if (req.debut && L.l.length !== Math.floor(+req.n)) return Object.assign(vidEtat_(album, L), { ok: false, error: 'change' });   // photos arrivées depuis l'affichage : Alexis revoit le compte
    const t0 = Date.now(); let fait = 0, i = 0;
    for (; i < L.l.length && Date.now() - t0 < 40000; i += VID_LOT) UrlFetchApp.fetchAll(L.l.slice(i, i + VID_LOT).map(id => ({ url: RV_API + '/' + id + '?fields=id', method: 'patch', contentType: 'application/json', headers: rvH_(), muteHttpExceptions: true, payload: '{"trashed":true}' })))
      .forEach(r => { if (r.getResponseCode() === 200) fait++; else console.warn('vider', r.getResponseCode(), r.getContentText().slice(0, 200)); });
    return { ok: true, fait: fait, reste: L.l.length - fait };
  }
  if (op === 'fin') return vidFin_(album, L, Math.max(0, Math.floor(+req.n) || 0));
  return { ok: false, error: 'action' };
}
function vidFin_(album, L, n) {
  const lk = LockService.getScriptLock(); lk.waitLock(25000);
  try {
    const P = props_(), c = CacheService.getScriptCache(), ap = vidApercus_(album);
    vidPrives_(album).forEach(x => DriveApp.getFolderById(x.id).setTrashed(true));
    /* 🖨 et 🛒 : plus rien en attente d'impression pour cet album */
    const q = impQ_(), q2 = q.filter(x => x.a !== album); if (q2.length !== q.length) impQSave_(q2);
    if (tirFile_(album, false)) { const d = tirData_(album); d.cmd.forEach(x => { if (x.liv) P.deleteProperty(tirAdrCle_(album, x.no)); }); d.cmd = []; d.panier = { l: [], mot: '' }; d.promos.forEach(p => { delete p.act; delete p.par; }); tirSave_(album, d); try { tirPompe_(); } catch (e) { console.warn('commande', e); } }
    ['imph_', 'impl_', 'pbg_', 'rvn_'].forEach(k => P.deleteProperty(k + album));
    if (P.getProperty('rv_' + album)) rvSave_(album, { ko: [] });
    if (P.getProperty('bn_' + album)) { binSauve_(album, { v: binEtat_(album).v || 0, e: '', p: [] }); binNomme_(album); }
    /* 💬 chat vidé ; invités bloqués et chat fermé le restent */
    const fc = ap ? ap.getFilesByName('_chat.json') : null; if (fc && fc.hasNext()) { const f = fc.next(), d = JSON.parse(f.getBlob().getDataAsString() || '{}'); f.setContent(JSON.stringify(Object.assign({ v: (d.v || 0) + 1, l: [], bl: d.bl || {} }, d.off ? { off: true } : {}))); }
    /* 🎙 il ne reste que le message d'accueil : sa transcription aussi */
    if (L.ogm) { const it = L.ogm.getParents().next().getFilesByName('_livredor.json'); if (it.hasNext()) { const f = it.next(), d = JSON.parse(f.getBlob().getDataAsString() || '{}'), id = L.ogm.getId(), x = (d.items || {})[id]; d.items = {}; if (x) d.items[id] = x; d.log = []; f.setContent(JSON.stringify(d)); } }
    /* 📺 l'écran garde ses réglages ; photos et mots validés ou masqués oubliés, une fois les petits mots partis */
    if (P.getProperty('ecr_' + album)) { c.remove('ecr_' + album); const e = ecrEtat_(album); e.ok = []; e.ko = []; P.setProperty('ecr_' + album, JSON.stringify(e)); }
    ['ch_', 'cm_', 'dr_', 'ec_', 'ecr_', 'ga_', 'gl_', 'iap_', 'md5_', 'mr_', 'nv_', 'rvc_', 'rvf_', 'rvs_', 'tp_'].forEach(k => c.remove(k + album));
    log_(album, { le: stamp_(), par: 'Alexis', role: 'admin', action: 'galerie vidée', n: n });
    return { ok: true, reste: L.l.length };
  } finally { lk.releaseLock(); }
}
function urgNet_(u) { const net = {}; Object.keys(u || {}).forEach(k => { const n = parseInt(u[k], 10); if (/^[a-z0-9:_]{1,24}$/i.test(k) && n >= 0 && n <= 3) net[k] = n; }); return net; }
function urgGlobal_() { try { return JSON.parse(props_().getProperty('URG') || '{}'); } catch (e) { return {}; } }
function espGet_(album, role) {
  const d = espData_(album) || { fiche: {}, statut: '', hist: [] };
  if (role === 'admin') dossierSync_(album, d.fiche, true);
  const out = { ok: true, role: role, fiche: d.fiche || {}, statut: d.statut || '', cree: d.cree || '' };
  out.jeux = d.jeux || {};
  if (role !== 'admin' && out.jeux.m12 && out.jeux.m12.secret) out.jeux = Object.assign({}, out.jeux, { m12: { secret: true } });   // 12 mois confié à un complice : surprise
  { const cad = out.jeux.cadenas || {}, K = Object.keys(cad).filter(k => cad[k] === true);   // 🔒 animations gardées secrètes : invisibles pour les clients, même cochées
    if (role !== 'admin'){ out.jeux = Object.assign({}, out.jeux); delete out.jeux.cadenas; out.jeux.choix = Object.assign({}, out.jeux.choix || {}); K.forEach(k => { delete out.jeux[k]; delete out.jeux.choix[k]; }); out.masq = K; } }
  out.complices = (d.complices || []).map(x => ({ code: x.code, nom: x.nom, tel: x.tel, jeu: x.jeu, le: x.le, pret: x.jeu === 'm12' ? !!(((d.jeux || {}).m12 || {}).par) : !!((d.secretJeux || {})[x.jeu] || {}).maj }));   // sans le contenu : c'est une surprise
  if (role === 'admin') out.secretJeux = d.secretJeux || {};
  out.urgG = urgGlobal_(); out.urgE = d.urg || {};
  try { out.ogm = !!ogmFile_(album); } catch (e) { out.ogm = false; }   // 🎙 message d'accueil du livre d'or déjà enregistré   // ⭐ urgences (général, puis propre à cet événement)
  out.prog = {}; Object.keys(d.prog || {}).forEach(v => { if (role === 'admin' || v !== 'tout') out.prog[v] = d.prog[v].tok; });   // jetons des pages partagées (sans la version complète pour le client)
  out.rep = d.rep || {}; out.rouvert = !!d.rouvert; out.limite = espLimite_(d); out.verrou = espVerrou_(d);
  if (role === 'admin') { out.av = evAvs_()[album] || ''; out.secret = d.secret || []; out.hist = (d.hist || []).slice(-600); out.code = props_().getProperty('pw_' + album) || ''; }
  return out;
}
function espPut_(album, role, champs, who) {
  const d = espData_(album) || { fiche: {}, statut: 'contact', cree: stamp_(), hist: [] };
  const par = role === 'admin' ? 'Alexis' : (who.slice(0, 60) || 'Client'), le = stamp_();
  const permis = role === 'admin' ? ESP_CHAMPS : ['prenoms', 'tel', 'email', 'lieu', 'invites', 'notes', 'playlist'];   // le client ne change ni le type, ni la date, ni les prestations
  Object.keys(champs).forEach(k => { if (permis.indexOf(k) < 0) return;
    const v = espClean_(k, champs[k]), av = d.fiche[k];
    if (JSON.stringify(av == null ? '' : av) === JSON.stringify(v)) return;
    d.hist.push({ le: le, par: par, champ: k, avant: av == null ? '' : av, apres: v }); d.fiche[k] = v; });
  d.hist = d.hist.slice(-2000); espSave_(album, d);
  if ('titre' in champs || 'date' in champs) dossierSync_(album, d.fiche);
  return { ok: true, fiche: d.fiche };
}
/* le dossier Drive de l'album (et donc le titre de la vitrine) suit le nom et la date de la fiche : « AAAA-MM-JJ Titre » */
function dossierSync_(album, f, prudent) {
  try {
    if (!f || !f.titre || !/^\d{4}-\d{2}-\d{2}$/.test(f.date || '')) return;
    const fo = DriveApp.getFolderById(album), cur = fo.getName(), nom = (f.date + ' ' + f.titre).replace(/[\/\\:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (cur === nom) return;
    if (prudent && cur.slice(0, 10) !== f.date) return;   // à l'ouverture : seulement un dossier du même jour (titre changé)
    fo.setName(nom);
  } catch (e) {}
}
/* Questionnaire : réponses libres par clé (d.rep), modifiables en plusieurs fois, chaque changement entre dans l'historique.
   Le client peut modifier jusqu'au jour J inclus, sauf si Alexis rouvre. */
const ESP_DELAI = 0;   // modifiable jusqu'au jour J inclus (choix d'Alexis)
function espLimite_(d) { const m = String((d.fiche || {}).date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) return '';
  const t = new Date(+m[1], +m[2] - 1, +m[3] - ESP_DELAI); return Utilities.formatDate(t, 'Europe/Paris', 'yyyy-MM-dd'); }
function espVerrou_(d) { const l = espLimite_(d); return !!l && !d.rouvert && Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyy-MM-dd') > l; }
function espRepVal_(v) {
  if (Array.isArray(v)) return v.slice(0, 30).map(x => String(x).slice(0, 200));
  return String(v == null ? '' : v).slice(0, 5000);
}
function espRep_(album, role, rep, who, src) {
  const d = espData_(album) || { fiche: {}, statut: 'contact', cree: stamp_(), hist: [] };
  if (role !== 'admin' && espVerrou_(d)) return { ok: false, error: 'verrou' };
  d.rep = d.rep || {};
  const par = src && role === 'admin' ? src.slice(0, 80) : role === 'admin' ? 'Alexis' : (who.slice(0, 60) || 'Client'), le = stamp_();
  let n = 0;
  Object.keys(rep).slice(0, 200).forEach(k => { if (!/^[a-z0-9_]{1,30}$/.test(k)) return;
    const v = espRepVal_(rep[k]), av = d.rep[k];
    if (JSON.stringify(av == null ? '' : av) === JSON.stringify(v)) return;
    d.hist.push({ le: le, par: par, champ: 'q.' + k, avant: av == null ? '' : av, apres: v });
    if (v === '' || (Array.isArray(v) && !v.length)) delete d.rep[k]; else d.rep[k] = v; n++; });
  if (n && role !== 'admin' && (d.statut === 'accepte' || d.statut === 'acompte')) {   // le client remplit : l'événement passe « En préparation »
    d.hist.push({ le: le, par: par, champ: 'statut', avant: d.statut, apres: 'preparation' }); d.statut = 'preparation'; }
  if (n) { d.hist = d.hist.slice(-3000); espSave_(album, d); }
  return { ok: true, n: n, statut: d.statut };
}
function espOuvre_(album, role, on) {
  if (role !== 'admin') return { ok: false, error: 'admin' };
  const d = espData_(album) || { fiche: {}, statut: 'contact', cree: stamp_(), hist: [] };
  d.rouvert = on; d.hist.push({ le: stamp_(), par: 'Alexis', champ: 'rouvert', avant: '', apres: on ? 'questionnaire rouvert' : 'questionnaire refermé' });
  espSave_(album, d); return { ok: true, verrou: espVerrou_(d) };
}
/* ---------- Défis photo : modèles à reproduire (dossier « _Défis photo » de Photos, partagé en lecture par lien),
   l'invité en choisit un, le montre, le reproduit ; son résultat va dans « Défis photo » de l'album ; votes = cœurs ♥ de la vitrine ---------- */
const DEFI_ROOT = '_Défis photo', DEFI_NAME = 'Défis photo';
function defiFolder_() { const ph = DriveApp.getFolderById(PHOTOS_ID), it = ph.getFoldersByName(DEFI_ROOT);
  if (it.hasNext()) return it.next();
  const f = ph.createFolder(DEFI_ROOT); try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {} return f; }
/* import d'un album partagé Google Photos (lien photos.app.goo.gl) : les images sont lues sur la page publique du partage */
function defiImport_(url) {
  if (!/^https:\/\/(photos\.app\.goo\.gl|photos\.google\.com)\//.test(url)) return { ok: false, error: 'lien Google Photos attendu' };
  const html = UrlFetchApp.fetch(url, { followRedirects: true, muteHttpExceptions: true }).getContentText();
  const seen = {}, urls = []; (html.match(/https:\/\/lh3\.googleusercontent\.com\/pw\/[A-Za-z0-9_-]{40,}/g) || []).forEach(u => { if (!seen[u]) { seen[u] = 1; urls.push(u); } });
  const fo = defiFolder_(), out = [];
  urls.slice(0, 200).forEach((u, i) => { try {
    const r = UrlFetchApp.fetch(u + '=w2048-h2048', { muteHttpExceptions: true }); if (r.getResponseCode() !== 200) return;
    const b = r.getBlob(); if (!/^image\//.test(b.getContentType()) || b.getBytes().length < 5000) return;   // écarte les avatars et icônes
    const name = ('0' + (out.length + 1)).slice(-2) + ' - Défi ' + (out.length + 1) + '.jpg';
    out.push({ id: fo.createFile(b.setName(name)).getId(), name: name }); } catch (e) {} });
  CacheService.getScriptCache().remove('defis1');
  return { ok: true, n: out.length, files: out, trouves: urls.length };
}
function defisAll_() {
  const c = CacheService.getScriptCache(), hit = c.get('defis1'); if (hit) return JSON.parse(hit);
  const out = [], it = defiFolder_().getFiles();
  while (it.hasNext()) { const f = it.next(); if (!/^image\//.test(f.getMimeType()) || f.isTrashed()) continue;
    out.push({ id: f.getId(), t: f.getName().replace(/\.[^.]+$/, '').replace(/^\d+\s*[-–.]\s*/, '').trim(), o: f.getName() }); }
  out.sort((a, b) => a.o.localeCompare(b.o, 'fr', { numeric: true })); out.forEach(x => delete x.o);
  try { c.put('defis1', JSON.stringify(out), 600); } catch (e) {}
  return out;
}
function defisAlbum_(album, pb) {   // tous les défis, sauf si les clients n'en ont coché que certains ; pb : ceux du photobooth, proposés même si les clients n'en veulent pas sur la page invités
  const all = defisAll_(), d = espData_(album), D = (d && d.jeux && d.jeux.defis) || {}, on = D.on || [], off = D.off || [];
  if (!pb && d && d.jeux && d.jeux.choix && d.jeux.choix.defis === 'non') return [];   // les clients n'en veulent pas : rien sur le lien invités
  const mode = D.mode || (on.length ? 'garder' : 'tous');   // « exclure » : tous sauf ceux écartés
  if (mode === 'exclure') return all.filter(x => off.indexOf(x.id) < 0);
  return mode === 'garder' && on.length ? all.filter(x => on.indexOf(x.id) >= 0) : all;
}
/* ---------- 🎯 Missions photo : configurées par le client dans l'espace (jeux.missions), relevées sur le lien invités ---------- */
const MIS_NAME = 'Missions photo';
function misConf_(album) {
  const d = espData_(album) || {}, J = (d.jeux || {}).missions || {}, C = (d.jeux || {}).choix || {};
  if (C.missions === 'non' || !(J.liste || []).length) return null;
  const debut = J.debut ? Date.parse(J.debut) : 0, pas = Math.max(0, +J.rythme || 0) * 60000, now = Date.now();
  const inv = (d.jeux || {}).inv || {}, nbT = Math.min(60, +(d.rep || {}).tables || 0);   // tables : liste des invités, sinon ancienne question, sinon « 1, 2, 3… » (nombre de tables)
  let tables = (inv.tables && inv.tables.length ? inv.tables : String((d.rep || {}).tables_noms || '').split('\n')).map(x => String(x).trim()).filter(String).slice(0, 60);
  if (!tables.length && nbT) tables = Array.from({ length: nbT }, (_, i) => String(i + 1));
  const liste = J.liste.slice(0, 60).map((m, i) => { const ouv = debut ? debut + i * pas : 0, ouverte = !!debut && now >= ouv;
    return Object.assign({ id: String(m.id), ouverte: ouverte, ouv: ouv ? new Date(ouv).toISOString() : '' }, ouverte ? { t: String(m.t || '') } : {}, ouverte && m.v ? { v: 1 } : {}); });
  return { lance: !!debut, mode: J.mode === 'solo' || !tables.length ? 'solo' : 'tables', gain: J.gain === 'vote' ? 'vote' : 'course', tables: tables, liste: liste, maintenant: new Date(now).toISOString() };
}
function misRes_(album) {
  const c = CacheService.getScriptCache(), hit = c.get('mr_' + album); if (hit) return JSON.parse(hit);
  const conf = misConf_(album) || { liste: [], mode: 'solo', gain: 'course' }, out = [], fo = DriveApp.getFolderById(album).getFoldersByName(MIS_NAME);
  if (fo.hasNext()) { const it = fo.next().getFiles();
    while (it.hasNext()) { const f = it.next(); let x = {}; try { x = JSON.parse(f.getDescription() || '{}'); } catch (e) {}
      if (!x.mission || x.prive || f.isTrashed()) continue; out.push({ id: f.getId(), mission: x.mission, t: x.missionT || '', who: x.invite || '', table: x.table || '', le: x.le || '', v: /^video/.test(f.getMimeType()) ? 1 : 0 }); } }
  out.sort((a, b) => String(a.le).localeCompare(String(b.le)));
  let likes = {}; if (conf.gain === 'vote') { try { const ld = likesData_(album); Object.keys(ld.u).forEach(k => ld.u[k].ids.forEach(id => likes[id] = (likes[id] || 0) + 1)); } catch (e) {} }
  const qui = x => conf.mode === 'tables' ? (x.table || 'Sans table') : x.who, pts = {}, faites = {};
  const ajoute = (u, le) => { pts[u] = pts[u] || { n: u, p: 0, le: '' }; pts[u].p++; if (le > pts[u].le) pts[u].le = le; };
  if (conf.gain === 'vote') { const best = {}; out.forEach(x => { x.likes = likes[x.id] || 0; const b = best[x.mission]; if (!b || x.likes > b.likes) best[x.mission] = x; });
    Object.keys(best).forEach(m => { if (best[m].likes > 0) { best[m].win = true; ajoute(qui(best[m]), best[m].le); } }); }
  else out.forEach(x => { const k = x.mission + '|' + qui(x); if (!faites[k]) { faites[k] = 1; x.win = true; ajoute(qui(x), x.le); } });   // la 1re photo de chaque mission, pour chaque équipe
  const classement = Object.values(pts).sort((a, b) => b.p - a.p || String(a.le).localeCompare(String(b.le)));
  const r = { ok: true, res: out.reverse(), classement: classement, mode: conf.mode, gain: conf.gain };
  try { c.put('mr_' + album, JSON.stringify(r), 30); } catch (e) {}
  return r;
}
/* ---------- 📺 écran en direct piloté depuis le téléphone d'Alexis ----------
   ecr_<album> : { mod: modération (seules les photos validées passent), mode: plein|mosaique|polaroid|pellicule, theme, son, qr,
   partie: '' ou étape (cer, apero, repas, soiree…) pour ne montrer qu'une partie, cmd: { n, a, txt } dernière commande, ok: [ids validés], ko: [ids masqués] } */
const MSG_NAME = 'Messages des invités';
function ecrEtat_(album) {
  const c = CacheService.getScriptCache(), hit = c.get('ecr_' + album); if (hit) return JSON.parse(hit);
  let e = {}; try { e = JSON.parse(props_().getProperty('ecr_' + album) || '{}'); } catch (err) {}
  e = Object.assign({ mod: false, mode: 'plein', theme: 'nuit', son: false, qr: true, partie: '', cmd: { n: 0 }, ok: [], ko: [] }, e);
  try { c.put('ecr_' + album, JSON.stringify(e), 600); } catch (err) {}
  return e;
}
function ecrSet_(album, req) {
  const lk = LockService.getScriptLock(); lk.waitLock(20000);
  try {
    CacheService.getScriptCache().remove('ecr_' + album); const e = ecrEtat_(album), p = req.set || {};
    if ('mod' in p) e.mod = !!p.mod; if ('son' in p) e.son = !!p.son; if ('qr' in p) e.qr = !!p.qr;
    if (['plein', 'mosaique', 'polaroid', 'pellicule'].indexOf(p.mode) >= 0) e.mode = p.mode;
    if (['nuit', 'or', 'blanc', 'fete'].indexOf(p.theme) >= 0) e.theme = p.theme;
    if ('partie' in p) e.partie = String(p.partie || '').slice(0, 40);
    if (p.src && typeof p.src === 'object') { e.src = e.src || {}; Object.keys(p.src).slice(0, 20).forEach(k => { if (/^[a-z_]{2,20}$/.test(k)) { if (p.src[k] === false) e.src[k] = false; else delete e.src[k]; } }); }
    if (req.cmd && /^(next|prev|pause|play|cl|pod|ann|off|msg|rev)$/.test(req.cmd.a)) e.cmd = { n: (e.cmd.n || 0) + 1, a: req.cmd.a, txt: String(req.cmd.txt || '').slice(0, 200), id: String(req.cmd.id || '').slice(0, 80) };
    if (req.id && /^([\w-]{10,}|e[a-z0-9]{6,})$/.test(req.id)) { e.ok = e.ok.filter(x => x !== req.id); e.ko = e.ko.filter(x => x !== req.id); if (req.v === 'ok') e.ok.push(req.id); if (req.v === 'ko') e.ko.push(req.id); e.ok = e.ok.slice(-800); e.ko = e.ko.slice(-800); }
    props_().setProperty('ecr_' + album, JSON.stringify(e));
    try { CacheService.getScriptCache().put('ecr_' + album, JSON.stringify(e), 600); } catch (err) {}
    return e;
  } finally { lk.releaseLock(); }
}
/* liste pour l'écran : masqués retirés, en attente marqués (modération), partie de la fête de chaque envoi (d'après les heures du questionnaire) */
function gstVue_(album, r) {
  if (!r.ok) return r; const e = ecrEtat_(album), ko = {}, okk = {}; e.ko.forEach(x => ko[x] = 1); e.ok.forEach(x => okk[x] = 1);
  const P = partiesHeures_(album);
  let C = {}; try { C = comData_(album).c; } catch (err) {}
  const res = r.res.filter(x => !ko[x.id]).map(x => { const c = C[x.id], d = c && c.length ? c[c.length - 1] : null;
    return Object.assign({}, x, e.mod && !okk[x.id] ? { att: 1 } : {}, { p: partieDe_(P, x.le) }, d ? { com: { n: d.n, t: d.t, nb: c.length } } : {}); });
  let ecl = []; try { ecl = eclData_(album).l.filter(x => !ko[x.id]).map(x => Object.assign({}, x, e.mod && !okk[x.id] ? { att: 1 } : {})).reverse().slice(0, 100); } catch (err) {}
  return { ok: true, res: res, ecr: e, parties: P.liste, ecl: ecl };
}
/* heures de début des grandes parties (minutes depuis minuit du jour J ; « J+1 01:00 » ou avant 8 h = lendemain) */
function partiesHeures_(album) {
  const c = CacheService.getScriptCache(), hit = c.get('ph_' + album); if (hit) return JSON.parse(hit);
  const d = espData_(album) || {}, R = d.rep || {}, f = d.fiche || {}, mar = /mari/i.test(f.type || '');
  const mn = v => { const m = String(v || '').match(/^(?:J([+-]\d)\s+)?(\d{1,2})[:h](\d{2})/); if (!m) return null; let n = +m[2] * 60 + +m[3]; if (m[1] != null) return n + +m[1] * 1440; return n < 480 ? n + 1440 : n; };
  const premier = ks => ks.map(k => mn(R[k])).filter(x => x != null).sort((a, b) => a - b)[0];
  const L = [['cer', '⛪ Cérémonie', premier(['mairie_h', 'eglise_h', 'laique_h'])], ['apero', mar ? "🥂 Vin d'honneur" : '🥂 Apéritif', premier(['vh_deb', 'couple_h', 'groupe_h'])],
    ['repas', '🍽 Repas', premier(['entree_h', 'table_h'])], ['soiree', '💃 Soirée', premier(['bal_h'])]].filter(x => x[2] != null).sort((a, b) => a[2] - b[2]);
  const r = { date: f.date || '', liste: L.map(x => ({ k: x[0], l: x[1], m: x[2] })) };
  try { c.put('ph_' + album, JSON.stringify(r), 300); } catch (e) {}
  return r;
}
function partieDe_(P, le) {
  if (!P.date || !P.liste.length || !le) return '';
  let jour, hm; const st = String(le).match(/^(\d{4}-\d\d-\d\d) (\d\d)h(\d\d)/);   // horodatage maison (déjà à l'heure de Paris) ou date ISO
  if (st) { jour = st[1]; hm = [st[2], st[3]]; } else { const t = new Date(le); if (isNaN(t)) return ''; jour = Utilities.formatDate(t, 'Europe/Paris', 'yyyy-MM-dd'); hm = Utilities.formatDate(t, 'Europe/Paris', 'HH:mm').split(':'); }
  const j0 = new Date(P.date + 'T00:00:00');
  const dj = Math.round((new Date(jour + 'T00:00:00') - j0) / 864e5), m = dj * 1440 + +hm[0] * 60 + +hm[1];
  if (dj < 0 || dj > 1) return '';
  let k = ''; P.liste.forEach(x => { if (m >= x.m - 15) k = x.k; }); return k;   // un quart d'heure de marge avant le début
}
/* 💌 livre d'or (écrit, vocal, vidéo) sur le lien invités : seulement si l'option est prévue (prestation « Livre d'or audio » de la fiche,
   sinon réponse du questionnaire) ; album sans espace client : proposé comme avant */
/* 🎭 jeu des binômes retenu par les clients : la preuve de la rencontre (photo par le lien invités, ou rendez-vous au photobooth) */
const BIN_NAME = 'Binômes', PORT_NAME = 'Portraits-robots';
/* 🎨 portrait-robot retenu par les clients : les personnes à dessiner (et la photo modèle choisie par Alexis) */
function portConf_(album) {
  const d = espData_(album); if (!d) return null; const J = d.jeux || {};
  if ((J.choix || {}).portrait !== 'oui') return null;
  const H = ((J.portrait || {}).hotes || []).filter(h => h && h.n).slice(0, 6).map(h => Object.assign({ n: String(h.n).slice(0, 40) }, /^[\w-]{10,}$/.test(h.ref || '') ? { ref: h.ref } : {}));
  return H.length ? { hotes: H } : null;
}
function binConf_(album) {
  const d = espData_(album); if (!d) return null; const J = (d.jeux || {}), C = J.choix || {};
  if (C.bin !== 'oui') return null;
  const pb = ((d.fiche || {}).prestations || []).indexOf('Photobooth') >= 0, p = (J.bin || {}).preuve || (pb ? 'photobooth' : 'lien');
  if ((J.bin || {}).format === 'num') return { preuve: p, num: 1, sep: J.bin.sep ? 1 : 0 };   // 📱 cartes sur le téléphone
  return p === 'non' ? null : { preuve: p };
}
/* ================= 🎭 Binômes tout numérique =================
   La carte (même dessin que le papier) s'affiche sur le téléphone de l'invité ; les personnages sont distribués au fil des arrivées.
   Groupes figés à l'ouverture : _apercus/_binomes.json { t, titre, sep, g: [{ id, cat, nom, pub, m, k: 1 = enfants, r: 1 = réserve }] }.
   Joueurs : propriété bn_<album> (rapide, tout le monde rejoint en même temps) { v, t, e: 'o' ouvert | 'c' complet, n: [adultes, enfants attendus],
   p: [[u, i, g, m, k, f]] dans l'ordre d'arrivée : téléphone (haché), n° de carte sur ce téléphone, groupe, personnage, enfant, trouvé }. u = 'A' : Alexis.
   trouvé : 0 non, 1 groupe réuni, 2 et plus : numéro commun à ceux qui se sont déjà scannés dans un groupe de 3 ou plus.
   Prénoms (facultatifs, montrés à Alexis seulement) : propriété bnn_<album> { "téléphone.carte": "Léa" }. */
const BIN_MAX = 300;
/* ligne « Univers — Perso 1 / Perso 2 » (univers facultatif) */
function binDuo_(x) {
  const s = String(x), i = s.indexOf(' — '), m = (i > 0 ? s.slice(i + 3) : s).split('/').map(t => t.trim()).filter(String);
  return { nom: (i > 0 ? s.slice(0, i).trim() + ' - ' + (['', '', 'Duo', 'Trio', 'Quatuor'][m.length] || m.length + ' personnages') : m.join(' et ')), m: m.slice(0, 8) };
}
function binGroupes_(J, cat) {
  const byId = {}; cat.forEach(x => byId[x.id] = x);
  const mk = r => id => { const x = byId[id]; return x && x.m.length > 1 ? Object.assign({ id: x.id, cat: x.cat, nom: x.nom, pub: J.sep === false ? 'Tous' : x.pub, m: x.m }, J.sep && x.pub === 'Enfant' ? { k: 1 } : {}, r ? { r: 1 } : {}) : null; };
  return (J.on || []).map(mk(0)).concat((J.duos || []).map(binDuo_).filter(x => x.m.length > 1).map((x, i) => ({ id: 900 + i, cat: 'Personnalisé', nom: x.nom, pub: 'Tous', m: x.m })),
    (J.reserve || []).filter(id => (J.on || []).indexOf(id) < 0).map(mk(1))).filter(Boolean);
}
/* --- distribution (fonctions pures : S = état, G = groupes) --- */
const binDans_ = (S, g) => S.p.filter(x => x[2] === g);
const binLibres_ = (S, G, g) => { const o = binDans_(S, g).map(x => x[3]); return G[g].m.map((_, i) => i).filter(i => o.indexOf(i) < 0); };
const binHasard_ = L => L[Math.floor(Math.random() * L.length)];
const binSeuls_ = S => S.p.filter(x => binDans_(S, x[2]).length < 2);
/* Un invité arrive. On garde quelques groupes entamés d'avance (2 à 6 selon le monde attendu) : ceux qui arrivent ensemble ne tombent pas l'un sur l'autre,
   et on referme les groupes entamés à mesure qu'on approche du nombre attendu, pour laisser le moins de places vides possible. */
function binTire_(S, G, u, i, k) {
  if (S.e === 'c') return binRetard_(S, G, u, i, k);
  const P = S.p.filter(x => x[4] === k), att = +S.n[k] || 0, reste = att ? Math.max(0, att - P.length) : 99;
  let W = att >= 40 ? 6 : att >= 16 ? 4 : att ? 2 : 3; if (att) W = Math.min(W, Math.max(1, Math.ceil(reste / 2)));
  const entames = P.map(x => x[2]).filter((g, a, L) => L.indexOf(g) === a && binLibres_(S, G, g).length), places = entames.reduce((s, g) => s + binLibres_(S, G, g).length, 0);
  const recents = P.slice(W > 2 ? -2 : -1).map(x => x[2]), autres = g => !binDans_(S, g).some(x => x[0] === u), ok = entames.filter(g => autres(g) && recents.indexOf(g) < 0);
  const pose = g => { const x = [u, i, g, binHasard_(binLibres_(S, G, g)), k, 0]; S.p.push(x); return x; };
  if (places >= W && ok.length) return pose(ok[0]);
  const neufs = G.map((_, g) => g).filter(g => !!G[g].k === !!k && !binDans_(S, g).length);
  let N = neufs.filter(g => !G[g].r); if (!N.length) N = neufs;
  if (N.length) { const tient = N.filter(g => places + G[g].m.length <= reste), min = Math.min.apply(null, N.map(g => G[g].m.length));
    return pose(binHasard_(tient.length ? tient : N.filter(g => G[g].m.length === min))); }
  const reste2 = entames.filter(autres).concat(entames); if (reste2.length) return pose(reste2[0]);
  const x = [u, i, -1, 0, k, 0]; S.p.push(x); binJumeau_(S, G, x); return x;   // plus aucun personnage : un double rejoint un groupe
}
/* le joueur x rejoint un groupe déjà formé : une place libre s'il y en a, sinon il double un personnage */
function binJumeau_(S, G, x) {
  const L = []; S.p.forEach((y, r) => { if (y !== x && y[2] !== x[2] && !L.some(o => o.g === y[2])) { const D = binDans_(S, y[2]); if (D.length > 1) L.push({ g: y[2], D: D }); } });
  if (!L.length) return false;
  const note = o => (o.D.some(y => y[0] === x[0]) ? 100 : 0) + (o.D.every(y => y[4] !== x[4]) ? 50 : 0) + (o.D.some(y => y[5] === 1) ? 20 : 0) + (binLibres_(S, G, o.g).length ? 0 : 5) + o.D.length;
  const o = L.reduce((a, b) => note(b) <= note(a) ? b : a), lib = binLibres_(S, G, o.g);
  x[2] = o.g; x[3] = lib.length ? lib[0] : o.D[o.D.length - 1][3]; x[5] = 0; return true;
}
/* Distribution complète : les personnes seules sont regroupées entre elles (une seule carte change sur deux), puis complètent un groupe entamé. Rend la dernière personne seule, s'il y en a une. */
function binClore_(S, G) {
  S.e = 'c';
  const va = (x, h) => { const m = binLibres_(S, G, h[2])[0]; x[2] = h[2]; x[3] = m; x[5] = 0; };   // la place d'abord : x compterait déjà dans le groupe
  for (const [memeAge, memeTel] of [[1, 0], [0, 0]]) {
    let L = binSeuls_(S).sort((a, b) => b[4] - a[4]);   // enfants d'abord : si un enfant et un adulte se retrouvent, c'est la carte de l'enfant qui reste
    while (L.length > 1) { const h = L.shift(), i = L.findIndex(x => (memeTel || x[0] !== h[0]) && (!memeAge || x[4] === h[4])); if (i >= 0) va(L.splice(i, 1)[0], h); }
  }
  binSeuls_(S).forEach(x => { if (binDans_(S, x[2]).length > 1) return; const h = [1, 0].map(a => S.p.find(y => y[2] !== x[2] && !y[5] && y[0] !== x[0] && (!a || y[4] === x[4]) && binDans_(S, y[2]).length > 1 && binLibres_(S, G, y[2]).length)).find(Boolean); if (h) va(x, h); });
  const L = binSeuls_(S); if (L.length > 1) va(L[1], L[0]);   // il ne reste que des cartes du même téléphone
  binReunis_(S, G);
  return binSeuls_(S)[0] || null;
}
/* un retardataire, une fois la distribution complète : jamais seul */
function binRetard_(S, G, u, i, k) {
  const x = [u, i, -1, 0, k, 0], seul = binSeuls_(S).find(y => y[0] !== 'A'), A = S.p.find(y => y[0] === 'A');
  if (seul) { x[2] = seul[2]; x[3] = binLibres_(S, G, seul[2])[0]; }
  else if (A && A[5] !== 1) { x[2] = A[2]; x[3] = A[3]; S.p.splice(S.p.indexOf(A), 1); }   // Alexis lui laisse sa place
  else if (binJumeau_(S, G, x)) { S.p.push(x); return x; }
  else { x[2] = Math.max(0, G.findIndex((g, n) => !!g.k === !!k && !binDans_(S, n).length)); x[3] = 0; }
  S.p.push(x); return x;
}
/* Alexis joue avec la personne seule, ou la personne seule rejoint un autre groupe */
function binAvecAlexis_(S, G) { const x = binSeuls_(S).find(y => y[0] !== 'A'); if (!x || S.p.some(y => y[0] === 'A')) return false; S.p.push(['A', 0, x[2], binLibres_(S, G, x[2])[0], x[4], 0]); return true; }
/* un scan relie deux joueurs (et les autres cartes de leurs téléphones, qui sont au même endroit) ; le groupe est réuni quand tout le monde est relié */
function binLie_(S, G, x, y) {
  const D = binDans_(S, x[2]), M = D.filter(z => z[0] === x[0] || z[0] === y[0] || (z[5] && (z[5] === x[5] || z[5] === y[5])));
  const n = M.some(z => z[5] === 1) ? 1 : Math.max.apply(null, [1].concat(D.map(z => z[5]))) + 1;
  M.forEach(z => { z[5] = n; }); binReunis_(S, G);
}
/* tant que la distribution est ouverte, on attend aussi les personnages pas encore arrivés ; ensuite, seulement les joueurs présents */
function binReunis_(S, G) {
  const g = {}; S.p.forEach(x => { (g[x[2]] = g[x[2]] || []).push(x); });
  Object.keys(g).forEach(i => { const D = g[i]; if (D.length > 1 && D[0][5] > 1 && D.every(x => x[5] === D[0][5]) && (S.e === 'c' || !binLibres_(S, G, +i).length)) D.forEach(x => { x[5] = 1; }); });
}
/* sous la photo, sur l'écran : « Laurel et Hardy », « Les Beatles », « Luke Skywalker et Dark Vador (Star Wars) » */
function binLab_(g, la) {   // la : personnages vraiment joués, une fois la distribution complète
  const m = /^(.*) - (Duo|Trio|Quatuor|\d+ personnages)$/.exec(g.nom); if (!m) return g.nom;
  const L = la && la.length > 1 ? la : g.m, t = L.slice(0, -1).join(', ') + ' et ' + L[L.length - 1]; if (t.length > 70) return m[1];
  return g.m.some(p => p.toLowerCase().indexOf(m[1].toLowerCase()) >= 0) ? t : t + ' (' + m[1] + ')';
}
/* code de la carte (dans son QR) : il change avec le personnage */
function binCode_(album, S, x) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, ['bin', album, S.t, x[0], x[1], x[2], x[3]].join('|')).slice(0, 5).map(b => EVT_ABC[(b & 255) % EVT_ABC.length]).join(''); }
/* scan : le code lu est cherché dans les groupes de ce téléphone. ok = relié, deja = déjà relié, moi = sa propre carte, autre = pas son binôme */
function binScan_(album, S, G, u, i, code) {
  const c = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-5), L = S.p.filter(x => x[0] === u).sort((a, b) => (b[1] === i) - (a[1] === i)); if (!L.length) return { s: 'carte' };
  for (const x of L) { const y = binDans_(S, x[2]).find(z => z !== x && binCode_(album, S, z) === c); if (y) { if (x[5] && x[5] === y[5]) return { s: 'deja', i: x[1] }; binLie_(S, G, x, y); return { s: 'ok', i: x[1] }; } }
  return { s: L.some(x => binCode_(album, S, x) === c) ? 'moi' : 'autre' };
}
/* ce que montre une carte. Pendant la distribution : tous les partenaires, comme sur le papier ; ensuite, seulement ceux qui jouent vraiment. */
function binCarte_(S, G, x, album) {
  const g = G[x[2]], D = binDans_(S, x[2]).filter(y => y !== x), nb = i => D.filter(y => y[3] === i).length, tous = S.e !== 'c' || !D.length, a = [];
  g.m.forEach((p, i) => { if (i === x[3]) { if (nb(i)) a.push('ton double ' + p); } else if (tous || nb(i)) a.push(p + (nb(i) > 1 ? ' (×' + nb(i) + ')' : '')); });
  return { i: x[1], id: g.id, cat: g.cat, nom: g.nom, pub: g.pub, p: g.m[x[3]], a: a, na: tous ? a.length : D.length, f: x[5] === 1 ? 1 : 0, ok: binLibres_(S, G, x[2]).length ? 0 : 1,
    c: album ? binCode_(album, S, x) : '', lab: binLab_(g, S.e === 'c' && g.m.filter((p, n) => n === x[3] || nb(n))), mt: S.e && D.length && D.every(y => y[0] === x[0]) && (S.e === 'c' || !binLibres_(S, G, x[2]).length) ? 1 : 0,   // mt : tout le groupe est sur ce téléphone
    mq: x[5] > 1 ? g.m.filter((p, n) => n !== x[3] && !D.some(y => y[3] === n && y[5] === x[5]) && (S.e !== 'c' || nb(n))) : [] };   // mq : ceux qui restent à trouver
}
/* --- lecture / écriture --- */
function binEtat_(album) { const c = CacheService.getScriptCache(), k = 'bn_' + album; let t = c.get(k); if (!t) { t = props_().getProperty(k) || '{"v":0,"e":"","p":[]}'; c.put(k, t, 21600); } return JSON.parse(t); }
function binSauve_(album, S) { S.v = (S.v || 0) + 1; const t = JSON.stringify(S); props_().setProperty('bn_' + album, t); CacheService.getScriptCache().put('bn_' + album, t, 21600); }
function binJeu_(album, S) {   // les groupes figés à l'ouverture
  if (!S.t) return { g: [] };
  const c = CacheService.getScriptCache(), k = 'bng_' + album + S.t, hit = c.get(k); if (hit) return JSON.parse(hit);
  const it = subFolder_(album, '_apercus').getFilesByName('_binomes.json'); if (!it.hasNext()) return { g: [] };
  const t = it.next().getBlob().getDataAsString(); try { c.put(k, t, 21600); } catch (e) {} return JSON.parse(t);
}
const binTel_ = (album, sec) => chatU_(album, sec).slice(0, 8);
function binVue_(album, S, B, u) { return { ok: true, e: S.e || '', t: S.t || '', titre: B.titre || '', l: B.l || '', cartes: S.p.filter(x => x[0] === u).sort((a, b) => a[1] - b[1]).map(x => binCarte_(S, B.g, x, album)) }; }
/* prénoms : jamais renvoyés aux invités */
function binNoms_(album) { const c = CacheService.getScriptCache(), k = 'bnn_' + album; let t = c.get(k); if (!t) { t = props_().getProperty(k) || '{}'; c.put(k, t, 21600); } return JSON.parse(t); }
function binNomme_(album, u, i, nom) {
  const N = u ? binNoms_(album) : {}, k = u + '.' + i, n = String(nom || '').replace(/[<>\s]+/g, ' ').trim().slice(0, 24).trim(); if (u) { if ((N[k] || '') === n) return; if (n) N[k] = n; else delete N[k]; }
  const t = JSON.stringify(N); try { props_().setProperty('bnn_' + album, t); CacheService.getScriptCache().put('bnn_' + album, t, 21600); } catch (e) { console.warn('prénoms', e); }   // un prénom de trop ne bloque jamais le jeu
}
/* invités : binget (ma carte), binjoin (recevoir une carte), binscan (je scanne mon binôme), bintrouve (tout le groupe est sur ce téléphone), binnom (prénom) */
function binInvite_(album, req) {
  const u = binTel_(album, req.sec); if (!u) return { ok: false, error: 'appareil' };
  if (req.action === 'binget') { const S = binEtat_(album); return binVue_(album, S, S.p.some(x => x[0] === u) ? binJeu_(album, S) : { g: [] }, u); }
  const conf = binConf_(album); if (!conf || !conf.num) return { ok: false, error: 'binômes' };
  const lk = LockService.getScriptLock(); if (!lk.tryLock(15000)) return { ok: false, error: 'attente' };   // beaucoup de monde à la fois : le téléphone réessaie tout seul
  try {
    const S = binEtat_(album), B = binJeu_(album, S); if (!S.e) return { ok: false, error: 'ferme' };
    const i = Math.max(0, Math.min(5, Math.floor(+req.i || 0))), x = S.p.find(y => y[0] === u && y[1] === i);
    if (req.action === 'binjoin' && !x) { if (S.p.length >= BIN_MAX) return { ok: false, error: 'complet' }; binTire_(S, B.g, u, i, B.sep && req.enf ? 1 : 0); binSauve_(album, S); }
    if ((req.action === 'binjoin' && req.n) || (req.action === 'binnom' && x)) binNomme_(album, u, i, req.n);
    if (req.action === 'bintrouve') { if (!x || !binCarte_(S, B.g, x).mt) return { ok: false, error: 'scan' }; if (x[5] !== 1) { binDans_(S, x[2]).forEach(y => { y[5] = 1; }); binSauve_(album, S); } }
    if (req.action === 'binscan') { const r = binScan_(album, S, B.g, u, i, req.c); if (r.s === 'ok') binSauve_(album, S); return Object.assign(binVue_(album, S, B, u), { scan: r }); }
    return binVue_(album, S, B, u);
  } finally { lk.releaseLock(); }
}
/* Alexis (télécommande) : op = ouvrir / clore / alexis / sansmoi / rouvrir / retirer / trouve / scan / zero ; sans op : lecture */
function binAdm_(album, req) {
  const conf = binConf_(album), op = String(req.op || ''); if (!conf || !conf.num) return { ok: true, num: false };
  if (!op) { const S = binEtat_(album); return binAdmVue_(S, binJeu_(album, S), album); }
  const kg = op === 'ouvrir' && props_().getProperty('gst_' + album), lien = kg ? short_('https://alexisevenementiel.fr/album/envoi.html?g=' + encodeURIComponent(album) + '&k=' + encodeURIComponent(kg)).id || '' : '';   // le QR d'une carte ouvre aussi la page invités (avant le verrou : short_ prend le sien)
  const lk = LockService.getScriptLock(); lk.waitLock(20000);
  try {
    let S = binEtat_(album), B = binJeu_(album, S), sc = null; const G = B.g;
    if (op === 'ouvrir') { if (S.e) return binAdmVue_(S, B, album);
      const J = ((espData_(album) || {}).jeux || {}).bin || {}, t = Date.now().toString(36); B = { t: t, titre: String(J.titre || '').trim(), sep: !!J.sep, l: lien, g: binGroupes_(J, jeuCat_().bin || []) };
      if (!B.g.length) return { ok: false, error: 'aucun groupe choisi sur la fiche' };
      const fo = subFolder_(album, '_apercus'), it = fo.getFilesByName('_binomes.json'), txt = JSON.stringify(B); if (it.hasNext()) it.next().setContent(txt); else fo.createFile('_binomes.json', txt, 'application/json');
      S = { v: S.v || 0, t: t, e: 'o', n: [+J.adultes || 0, +J.enfants || 0], p: [] }; binNomme_(album); }
    else if (op === 'zero') { S = { v: S.v || 0, e: '', p: [] }; B = { g: [] }; binNomme_(album); }
    else if (!S.e) return { ok: false, error: 'pas encore ouvert' };
    else if (op === 'clore') binClore_(S, G);
    else if (op === 'rouvrir') S.e = 'o';
    else if (op === 'alexis') { if (S.e !== 'c' || !binAvecAlexis_(S, G)) return { ok: false, error: 'personne n\'est seul' }; }
    else if (op === 'sansmoi') { const x = binSeuls_(S).find(y => y[0] !== 'A'); if (x && !binJumeau_(S, G, x)) return { ok: false, error: 'aucun groupe à rejoindre' }; }
    else if (op === 'retirer') { S.p = S.p.filter(x => !(x[0] === String(req.u) && x[1] === +req.i)); binSeuls_(S).forEach(x => { x[5] = 0; }); }   // son partenaire redevient à trouver
    else if (op === 'scan') sc = binScan_(album, S, G, 'A', 0, req.c);
    else if (op === 'trouve') S.p.forEach(x => { if (x[2] === +req.g) x[5] = req.on ? 1 : 0; });
    else return { ok: false, error: 'action' };
    if (S.e === 'c') binReunis_(S, G);
    binSauve_(album, S); return Object.assign(binAdmVue_(S, B, album), sc ? { scan: sc } : {});
  } finally { lk.releaseLock(); }
}
function binAdmVue_(S, B, album) {
  const G = B.g, N = S.p.length ? binNoms_(album) : {}, vus = S.p.map(x => x[2]).filter((g, i, L) => L.indexOf(g) === i), copie = JSON.parse(JSON.stringify(S)); let sim = null;
  if (S.e === 'o') { const av = S.p.map(x => x[2] + '.' + x[3]), seul = binClore_(copie, G); sim = { seul: seul ? G[seul[2]].m[seul[3]] : '', ch: copie.p.filter((x, i) => av[i] !== x[2] + '.' + x[3]).length }; }
  const seul = S.e === 'c' ? binSeuls_(S)[0] : null, A = S.p.find(x => x[0] === 'A');
  return { ok: true, num: true, e: S.e || '', titre: B.titre || '', n: S.n || [0, 0], nb: S.p.length, sim: sim, seul: seul ? { p: G[seul[2]].m[seul[3]], moi: seul[0] === 'A' } : null, moi: A ? binCarte_(S, G, A, album) : null, l: B.l || '',
    groupes: vus.map(g => ({ g: g, nom: G[g].nom, k: G[g].k || 0, f: binDans_(S, g).some(x => x[5] === 1) ? 1 : 0, j: binDans_(S, g).map(x => ({ u: x[0], i: x[1], p: G[g].m[x[3]], n: N[x[0] + '.' + x[1]] || '', o: x[1] ? N[x[0] + '.0'] || '' : '', l: x[5] })), man: binLibres_(S, G, g).map(i => G[g].m[i]) })) };
}
/* 🖼 photobooth prévu sur la fiche de l'événement (sans espace client : toujours permis) */
function pbOn_(album) {   // « oui » gardé 2 min : la fiche n'est pas relue dans Drive à chaque photo
  const c = CacheService.getScriptCache(); if (c.get('pbon_' + album)) return true;
  const on = pbLu_(album); if (on) c.put('pbon_' + album, '1', 120); return on;
}
function pbLu_(album) {
  const d = espData_(album); if (!d) return true;
  const P = ((d.fiche || {}).prestations || []); if (P.length) return P.indexOf('Photobooth') >= 0;
  return (d.rep || {}).pb === 'Oui';
}
/* 📷 ce que fait Alexis d'après la fiche (« Photographie », « Captation 360° » ; « sansdj » si des prestations sont cochées sans « DJ ») : dit dans son mot d'accueil aux invités ; gardé 2 min */
function rolesFiche_(album) {
  const c = CacheService.getScriptCache(), hit = c.get('roles_' + album); if (hit) return JSON.parse(hit);
  const d = espData_(album) || {}, P = (d.fiche || {}).prestations || [], q = d.rep || {}, a = (lab, k) => P.length ? P.indexOf(lab) >= 0 : q[k] === 'Oui';
  const r = [].concat(a('Photographie', 'photos') ? 'photo' : [], a('Captation 360°', 'opt_360') ? '360' : [], P.length && P.indexOf('DJ') < 0 && P.indexOf('DJ / animation') < 0 ? 'sansdj' : []);
  c.put('roles_' + album, JSON.stringify(r), 120); return r;
}
function livreOn_(album) {
  const d = espData_(album); if (!d) return true;
  const P = ((d.fiche || {}).prestations || []);
  if (P.length) return P.indexOf("Livre d'or audio") >= 0;
  return ['Oui', "J'aimerais en savoir plus"].indexOf((d.rep || {}).opt_livre) >= 0;
}
/* 💬 chat de l'événement (page invités) : _apercus/_chat.json = { v, l:[{ id, n, u, t, le, a?, r:{ emoji:[u] } }], bl:{ u: nom }, off }
   u = empreinte du téléphone (secret local « sec » haché) : sert à supprimer ses propres messages et à bloquer un invité */
const CHAT_EMO = ['❤️', '😂', '👏', '🔥', '😮'];
function chatFile_(album) { const fo = subFolder_(album, '_apercus'), it = fo.getFilesByName('_chat.json'); return it.hasNext() ? it.next() : fo.createFile('_chat.json', '{"v":0,"l":[],"bl":{}}', 'application/json'); }
function chatData_(album) { const c = CacheService.getScriptCache(), hit = c.get('ch_' + album); if (hit) return JSON.parse(hit);
  let d = { v: 0, l: [], bl: {} }; try { const it = DriveApp.getFolderById(album).getFoldersByName('_apercus'); if (it.hasNext()) { const f = it.next().getFilesByName('_chat.json'); if (f.hasNext()) d = JSON.parse(f.next().getBlob().getDataAsString()); } } catch (e) {}
  d.bl = d.bl || {}; try { c.put('ch_' + album, JSON.stringify(d), 300); } catch (e) {} return d; }
function chatU_(album, sec) { sec = String(sec || ''); if (sec.length < 12) return '';
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, album + '|' + sec).slice(0, 6).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join(''); }
function chatGet_(album, req, admin, dd) {
  const d = dd || chatData_(album), u = chatU_(album, req.sec);
  if (!admin && +req.v === d.v && d.v) return { ok: true, same: true, v: d.v, moi: u, off: !!d.off, bloque: !!(u && d.bl[u]) };
  const qui = {}; d.l.forEach(m => { if (m.u && !qui[m.u]) qui[m.u] = m.a ? 'Alexis' : m.n; }); Object.assign(qui, d.nm || {});
  const noms = r => { const o = {}; Object.keys(r || {}).forEach(e => o[e] = r[e].map(x => qui[x] || 'Un invité')); return o; };   // 👀 qui a réagi
  const l = (admin ? d.l : d.l.filter(m => !d.bl[m.u])).slice(-200).map(m => Object.assign({ id: m.id, n: m.n, t: m.t, le: m.le, r: m.r || {}, rn: noms(m.r) }, m.a ? { a: 1 } : {}, (admin || m.u === u) ? { u: m.u } : {}));
  return Object.assign({ ok: true, v: d.v, l: l, moi: u, off: !!d.off, bloque: !!(u && d.bl[u]), emo: CHAT_EMO }, admin ? { bl: d.bl } : {});
}
function chatEcrit_(album, req, admin) {
  CacheService.getScriptCache().remove('ch_' + album);
  const f = chatFile_(album); let d; try { d = JSON.parse(f.getBlob().getDataAsString()); } catch (e) { d = { v: 0, l: [] }; } d.bl = d.bl || {}; d.l = d.l || [];
  const u = chatU_(album, req.sec), op = admin ? String(req.op || '') : req.action.slice(4), id = String(req.id || ''); let push = null;
  if (!admin && !u) return { ok: false, error: 'appareil' };
  if (!admin && d.bl[u]) return { ok: false, error: 'bloque' };
  if (!admin && d.off) return { ok: false, error: 'ferme' };   // clôturé : lecture seule (ni message, ni réaction, ni suppression)
  if (op === 'post') {
    const n = admin ? 'Alexis' : String(req.who || '').replace(/\s+/g, ' ').trim().slice(0, 40), t = String(req.txt || '').replace(/[ \t]+/g, ' ').trim().slice(0, 300);
    if (n.length < 2) return { ok: false, error: 'nom' }; if (!t) return { ok: false, error: 'message' };
    d.l.push(Object.assign({ id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), n: n, u: admin ? 'alexis' : u, t: t, le: new Date().toISOString(), r: {} }, admin ? { a: 1 } : {}));
    d.l = d.l.slice(-500); push = d.l[d.l.length - 1];
  } else if (op === 'del') {
    const i = d.l.findIndex(m => m.id === id); if (i < 0) return { ok: true };
    if (!admin && d.l[i].u !== u) return { ok: false, error: 'pas votre message' }; d.l.splice(i, 1);
  } else if (op === 'reac') {
    const m = d.l.find(x => x.id === id), e = String(req.e || ''); if (!m || CHAT_EMO.indexOf(e) < 0) return { ok: false, error: 'réaction' };
    { const w = String(req.who || '').replace(/\s+/g, ' ').trim().slice(0, 40); if (w.length >= 2 && !admin) { d.nm = d.nm || {}; d.nm[u] = w; } }
    m.r = m.r || {}; const a = m.r[e] = m.r[e] || [], j = a.indexOf(u); if (j >= 0) a.splice(j, 1); else a.push(u); if (!a.length) delete m.r[e];
  } else if (admin && op === 'bloc') { const v = String(req.u || ''); if (!v || v === 'alexis') return { ok: false, error: 'invité' }; const m = d.l.find(x => x.u === v); d.bl[v] = (m && m.n) || String(req.n || '?');
  } else if (admin && op === 'debloc') { delete d.bl[String(req.u || '')];
  } else if (admin && (op === 'off' || op === 'on')) { d.off = op === 'off';
  } else if (admin && op === 'vider') { d.l = [];   // 🧹 réinitialiser : tous les messages effacés (les invités bloqués le restent)
  } else return { ok: false, error: 'action' };
  d.v = (d.v || 0) + 1; const txt = JSON.stringify(d); f.setContent(txt); try { CacheService.getScriptCache().put('ch_' + album, txt, 300); } catch (e) {}
  if (push) chatPush_(album, push, u);
  return chatGet_(album, Object.assign({}, req, { v: -1 }), admin, d);
}
/* 🔔 notification OneSignal d'un nouveau message du chat, aux abonnés de cet album (tag chat = album) sauf l'auteur (tag cu = son empreinte).
   Propriétés du script : ONESIGNAL_APP (App ID) et ONESIGNAL_KEY (clé API REST). Sans elles : rien n'est envoyé. */
const ONESIGNAL_APP_ID = 'c27e9985-737b-4e49-a5d3-360cf52f2195';   // App ID (public) ; la clé reste en propriété ONESIGNAL_KEY
function chatPush_(album, m, u) {
  const app = props_().getProperty('ONESIGNAL_APP') || ONESIGNAL_APP_ID, key = props_().getProperty('ONESIGNAL_KEY'); if (!app || !key) return;
  try {
    let titre = ''; try { titre = DriveApp.getFolderById(album).getName().split('|')[0].trim().replace(/^\d{4}-\d{2}-\d{2}\s+/, ''); } catch (e) {}
    const filtres = [{ field: 'tag', key: 'chat', relation: '=', value: album }]; if (u) filtres.push({ field: 'tag', key: 'cu', relation: '!=', value: u });
    UrlFetchApp.fetch('https://api.onesignal.com/notifications?c=push', { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: 'Key ' + key },
      payload: JSON.stringify({ app_id: app, filters: filtres, headings: { en: '💬 ' + (titre || 'Le chat de la fête') }, contents: { en: (m.a ? 'Alexis' : m.n) + ' : ' + String(m.t).slice(0, 140) },
        url: 'https://alexisevenementiel.fr/album/?g=' + encodeURIComponent(album) + '#chat', web_push_topic: 'chat-' + album }) });
  } catch (e) { console.warn('push chat', e); }
}
/* ⚡ messages éclairs : un petit mot (80 caractères) qui défile par-dessus le diaporama ; _apercus/_eclairs.json { l: [{ id, n, t, le }] } */
function eclFile_(album, create) { const a = DriveApp.getFolderById(album).getFoldersByName('_apercus'); const fo = a.hasNext() ? a.next() : (create ? subFolder_(album, '_apercus') : null); if (!fo) return null;
  const it = fo.getFilesByName('_eclairs.json'); return it.hasNext() ? it.next() : (create ? fo.createFile('_eclairs.json', '{"l":[]}', 'application/json') : null); }
function eclData_(album) { const c = CacheService.getScriptCache(), hit = c.get('ec_' + album); if (hit) return JSON.parse(hit);
  let d = { l: [] }; try { const f = eclFile_(album, false); if (f) d = JSON.parse(f.getBlob().getDataAsString()); } catch (e) {} try { c.put('ec_' + album, JSON.stringify(d), 60); } catch (e) {} return d; }
function eclair_(album, req) {
  const n = String(req.who || '').replace(/\s+/g, ' ').trim().slice(0, 60), t = String(req.txt || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (n.length < 2) return { ok: false, error: 'nom' }; if (t.length < 2) return { ok: false, error: 'message' };
  CacheService.getScriptCache().remove('ec_' + album); const f = eclFile_(album, true), d = eclData_(album);
  d.l.push({ id: 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), n: n, t: t, le: stamp_() }); d.l = d.l.slice(-300);
  f.setContent(JSON.stringify(d)); CacheService.getScriptCache().remove('ec_' + album); CacheService.getScriptCache().remove('gl_' + album);
  return { ok: true };
}
/* 💌 message écrit pour les fêtés (le message vidéo passe par guestvid avec msg) */
function guestMsg_(album, req) {
  const who = String(req.who || '').replace(/[\/\\:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60), txt = String(req.txt || '').trim().slice(0, 1500);
  if (who.length < 2) return { ok: false, error: 'nom' }; if (txt.length < 2) return { ok: false, error: 'message' };
  if (!livreOn_(album)) return { ok: false, error: "livre d'or non prévu" };
  let fo; { const lk = LockService.getScriptLock(); lk.waitLock(25000); try { fo = subFolder_(album, MSG_NAME); } finally { lk.releaseLock(); } }
  const f = fo.createFile('Message - ' + who + ' - ' + Utilities.formatDate(new Date(), 'Europe/Paris', "HH'h'mm") + '.txt', txt, 'text/plain');
  const court = req.prive !== true && txt.length <= 80;   // ⚡ un mot court et public défile en message éclair (une seule entrée côté invités)
  f.setDescription(JSON.stringify(Object.assign({ invite: who, le: stamp_(), msg: 1, txt: txt.slice(0, 1500), prive: req.prive === true }, court ? { ecl: 1 } : {})));
  if (court) { try { const lk = LockService.getScriptLock(); lk.waitLock(20000); try { eclair_(album, { who: who, txt: txt }); } finally { lk.releaseLock(); } } catch (e) {} }
  CacheService.getScriptCache().remove('gl_' + album);
  return { ok: true };
}
/* ------------------------------------------------------------------ */
/* 🖨 Impression sur l'imprimante du Mac (DNP DS620 reliée par câble ; programme imprimante/impression.py du dépôt).
   imp_<album> : { mode: off | auto (chaque photo photobooth) | demande (bouton 🖨 de l'invité), nb: tirages si nombre fixe,
                   libre: l'invité choisit le nombre (1 à max) }
   IMPQ : file d'attente de tous les albums [{ j, a: album, id, n, who, le }] ; le Mac la lit toutes les quelques secondes,
   télécharge la photo (action file), l'imprime et répond impfait. imph_<album> : les 40 derniers tirages (pour la télécommande). */
const IMP_MAXQ = 80;
function impConf_(album) { let c = {}; try { c = JSON.parse(props_().getProperty('imp_' + album) || '{}'); } catch (e) {}
  return Object.assign({ mode: 'off', nb: 1, libre: false, max: 2, galerie: false, lim: 0, apps: {} }, c); }
function impPub_(album, ip) { const c = impConf_(album); return c.mode === 'off' ? null : Object.assign({ mode: c.mode, nb: c.nb, libre: c.libre, max: c.max }, impReste_(impPers_(album, ip))); }
/* 👤 limite de tirages par personne. Une personne = un téléphone (ip.s, numéro tiré au hasard gardé par la page, jamais son nom) :
   conf.lim = tirages par téléphone pour l'événement (0 = illimité) ; impl_<album> = { téléphone: tirages demandés }.
   📱 IMP_APP = appareils d'Alexis (« Mobilebooth », iPad des convives) { id: { n: nom, t: type, le } } : reconnus parce qu'ouverts par un de ses liens photobooth
   (ip.a = impAp_, clé tirée de celle du lien unique : elle ne sert qu'à ça). Illimités, sauf quota choisi pour l'événement (conf.apps[id]). */
const impSha_ = t => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
function impAp_() { const c = props_().getProperty('BOOTH_C'); return c ? impSha_('tirages|' + c).slice(0, 20) : ''; }
function impLis_(k) { try { return JSON.parse(props_().getProperty(k) || '{}'); } catch (e) { return {}; } }
function impPers_(album, ip) {
  const s = String((ip || {}).s || ''); if (s.length < 12 || s.length > 80) return null;   // page restée en cache : pas comptée
  const id = impSha_('imp|' + s).slice(0, 8); let a = impLis_('IMP_APP')[id];
  if (!a && ip.a && String(ip.a) === impAp_()) { const lk = LockService.getScriptLock(); lk.waitLock(20000);
    try { const A = impLis_('IMP_APP'), t = ['iPhone', 'iPad'].indexOf(ip.t) >= 0 ? ip.t : 'Appareil', base = t === 'iPhone' ? 'Mobilebooth' : t === 'iPad' ? 'iPad convives' : 'Appareil', pris = Object.keys(A).map(k => A[k].n);
      let n = base, i = 2; while (pris.indexOf(n) >= 0) n = base + ' ' + i++;
      a = A[id] = A[id] || { n: n, t: t, le: stamp_() }; const K = Object.keys(A).sort((x, y) => A[y].le < A[x].le ? -1 : 1); K.slice(20).forEach(k => { if (k !== id) delete A[k]; });
      props_().setProperty('IMP_APP', JSON.stringify(A)); } finally { lk.releaseLock(); } }
  const c = impConf_(album); return { id: id, app: a ? a.n : '', lim: a ? c.apps[id] || 0 : c.lim, n: impLis_('impl_' + album)[id] || 0 };
}
/* 🏞 changement de fond du photobooth, en test : seulement sur les appareils qu'Alexis a choisis (IMP_APP[id].f) ; l'appel inscrit aussi l'appareil, même sans impression */
function appFond_(album, ip) { try { const p = impPers_(album, ip); return !!p && !!(impLis_('IMP_APP')[p.id] || {}).f; } catch (e) { console.warn('appareil', e); return false; } }
function impApps_() { const A = impLis_('IMP_APP'); return Object.keys(A).sort((x, y) => A[x].n.localeCompare(A[y].n)).map(k => ({ id: k, nom: A[k].n, t: A[k].t, le: A[k].le, fond: !!A[k].f, sansqr: !!A[k].q })); }
function impReste_(p) { return !p ? {} : { lim: p.lim, rest: p.lim ? Math.max(0, p.lim - p.n) : null, app: p.app }; }
/* un tirage annulé ou raté est rendu à la personne */
function impRend_(x) { if (!x || !x.p) return; const lk = LockService.getScriptLock(); lk.waitLock(20000);
  try { const k = 'impl_' + x.a, d = impLis_(k); d[x.p] = Math.max(0, (d[x.p] || 0) - x.n); if (!d[x.p]) delete d[x.p]; props_().setProperty(k, JSON.stringify(d)); } catch (e) { console.warn('tirage rendu', e); } finally { lk.releaseLock(); } }
function impAppSet_(album, req) {
  const id = String(req.id || ''), lk = LockService.getScriptLock(); lk.waitLock(20000);
  try { const A = impLis_('IMP_APP'); if (!A[id]) return; const c = impConf_(album);
    if (req.nom != null) A[id].n = String(req.nom || '').replace(/\s+/g, ' ').trim().slice(0, 30) || A[id].n;
    if ('q' in req) { const q = Math.max(0, Math.min(999, Math.floor(+req.q || 0))); if (q) c.apps[id] = q; else delete c.apps[id]; props_().setProperty('imp_' + album, JSON.stringify(c)); }
    if (req.fond != null) { if (req.fond) A[id].f = 1; else delete A[id].f; }
    if (req.qr != null) { if (req.qr) delete A[id].q; else A[id].q = 1; }   // 📱 QR du déclencheur en grand, en attente (mode cube)
    if (req.oubli) delete A[id];
    props_().setProperty('IMP_APP', JSON.stringify(A)); } finally { lk.releaseLock(); }
}
function impSet_(album, p) {
  const c = impConf_(album);
  if (['off', 'auto', 'demande'].indexOf(p.mode) >= 0) c.mode = p.mode;
  if ('libre' in p) c.libre = !!p.libre;
  if ('galerie' in p) c.galerie = !!p.galerie;
  if ('lim' in p) c.lim = Math.max(0, Math.min(50, Math.floor(+p.lim || 0)));
  if (p.raz === true) props_().deleteProperty('impl_' + album);   // compteurs remis à zéro
  if ('nb' in p) c.nb = Math.max(1, Math.min(5, Math.floor(+p.nb || 1)));
  if ('max' in p) c.max = Math.max(1, Math.min(5, Math.floor(+p.max || 1)));
  props_().setProperty('imp_' + album, JSON.stringify(c));
  let A = {}; try { A = JSON.parse(props_().getProperty('IMP_ALB') || '{}'); } catch (e) {}   // albums dont le Mac range aussi les photos photobooth en local
  if (c.mode === 'off' && !c.galerie) delete A[album]; else A[album] = DriveApp.getFolderById(album).getName().slice(0, 80);
  props_().setProperty('IMP_ALB', JSON.stringify(A));
  return c;
}
function impQ_() { try { return JSON.parse(props_().getProperty('IMPQ') || '[]'); } catch (e) { return []; } }
function impQSave_(q) { props_().setProperty('IMPQ', JSON.stringify(q)); CacheService.getScriptCache().put('impn', String(q.length), 21600); }
function impHist_(album) { try { return JSON.parse(props_().getProperty('imph_' + album) || '[]'); } catch (e) { return []; } }
function impAdd_(album, id, n, who, pers, cadre) {   // cadre : 1 = blanc, 2 = noir (5 mm)
  const lk = LockService.getScriptLock(); lk.waitLock(20000);
  try { const q = impQ_(); if (q.length >= IMP_MAXQ) return { ok: false, error: 'file pleine' };
    const d = pers ? impLis_('impl_' + album) : null, lim = pers ? pers.lim : 0; let rest = lim ? Math.max(0, lim - (d[pers.id] || 0)) : null;   // recompté sous le verrou : deux envois à la fois ne dépassent pas
    n = Math.max(1, Math.min(10, n || 1)); if (rest === 0) return { ok: false, error: 'limite', n: 0, rest: 0 }; if (rest !== null) n = Math.min(n, rest);
    const x = Object.assign({ j: Utilities.getUuid().replace(/-/g, '').slice(0, 10), a: album, id: id, n: n, who: String(who || '').slice(0, 40) + (pers && pers.app ? ' · ' + pers.app : ''), le: stamp_() }, pers ? { p: pers.id } : {}, cadre ? { b: cadre } : {});
    q.push(x); impQSave_(q);
    if (pers) try { d[pers.id] = (d[pers.id] || 0) + n; props_().setProperty('impl_' + album, JSON.stringify(d)); if (rest !== null) rest -= n; } catch (e) { console.warn('compteur', e); }
    return { ok: true, j: x.j, n: n, rest: rest };
  } finally { lk.releaseLock(); }
}
/* 🖨 « Imprimer » depuis la galerie (menu de la photo) : tout le monde si Alexis l'a permis sur la télécommande, Alexis toujours.
   Une même photo n'entre qu'une fois à la fois dans la file (pas de rafale de tirages). */
/* la DNP d'Alexis n'est proposée aux invités que pendant l'événement : interrupteur « Depuis la galerie » ET créneau de l'événement
   (celui du QR du t-shirt, réglable en direct depuis la télécommande) ; sans créneau déclaré, l'interrupteur seul décide.
   En dehors, la galerie propose l'imprimante de l'appareil du visiteur. */
function impGalOuvert_(album, c) {
  if (!c.galerie) return false;
  const e = evtGet_(album); if (!e || !e.from || !e.to) return true;
  const now = Date.now(); return now >= Date.parse(e.from) && now <= Date.parse(e.to);
}
function impDemG_(album, req) {
  const c = impConf_(album), admin = req.pw && String(req.pw) === props_().getProperty('ADMIN_PW');
  if (!admin && !impGalOuvert_(album, c)) return { ok: false, error: 'impression fermée' };
  const id = String(req.id || ''); if (!/^[\w-]{10,}$/.test(id)) return { ok: false, error: 'photo' };
  const f = inAlbum_(id, album); if (!f || !/^image\/(jpeg|png|webp)$/i.test(f.getMimeType())) return { ok: false, error: 'photo' };
  if (impQ_().some(x => x.a === album && x.id === id)) return { ok: false, error: 'déjà en cours' };
  const who = String(req.name || '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Galerie';
  const n = admin ? Math.max(1, Math.min(10, Math.floor(+req.n || 1))) : c.libre ? Math.max(1, Math.min(c.max, Math.floor(+req.n || 1))) : c.nb;
  const b = admin && (+req.cadre === 1 || +req.cadre === 2) ? +req.cadre : 0;   // 🖼 cadre blanc ou noir : choix d'Alexis seulement
  const r = impAdd_(album, id, n, (admin ? 'Alexis' : who) + ' (galerie)', admin ? null : impPers_(album, req.ip), b); if (!r.ok) return r;
  let vu = null; if (b) try { vu = JSON.parse(CacheService.getScriptCache().get('imp_vu') || 'null'); } catch (e) {}
  return Object.assign({ ok: true, n: r.n, rest: r.rest }, vu && (vu.bn || 0) < b ? { maj: 1 } : {});   // maj : le programme du Mac ne connaît pas ce cadre, le tirage l'attend
}
/* le Mac : « je suis là » (état de l'imprimante) + les tirages à faire, et les albums dont il garde une copie locale */
/* 🎚 réglages de chaque DNP (numéro de série) : IMP_REG = { série: { lum 0-50, d, h (mm vers la droite / le haut de la feuille debout), le (ms), essai: { id, t, d, h, lum } } }.
   Le Mac envoie les siens, le changement le plus récent gagne des deux côtés (il peut avoir été réglé sans Internet). */
const impNum_ = (v, a, b, z) => { v = Number(v); return isFinite(v) ? Math.max(a, Math.min(b, Math.round(v * 100) / 100)) : z; };
function impReg_() { try { return JSON.parse(props_().getProperty('IMP_REG') || '{}'); } catch (e) { return {}; } }
function impRegMaj_(fn) { const lk = LockService.getScriptLock(); lk.waitLock(20000); try { const R = impReg_(), x = fn(R); props_().setProperty('IMP_REG', JSON.stringify(R)); return x; } finally { lk.releaseLock(); } }
function impRegMac_(req) {
  const D = {}, cs = CacheService.getScriptCache(); let R = impReg_();
  Object.keys(req.dnp && typeof req.dnp === 'object' ? req.dnp : {}).filter(k => /^[\w.@-]{1,60}$/.test(k)).slice(0, 6).forEach(k => { const v = req.dnp[k] || {}; D[k] = { lum: impNum_(v.lum, 0, 50, 0), d: impNum_(v.d, -3, 3, 0), h: impNum_(v.h, -3, 3, 0), le: Math.min(Date.now(), Number(v.le) || 0), br: !!v.br }; });
  if (Object.keys(D).some(k => !R[k] || D[k].le > (R[k].le || 0))) impRegMaj_(X => { Object.keys(D).forEach(k => { if (!X[k] || D[k].le > (X[k].le || 0)) X[k] = Object.assign({}, X[k], { lum: D[k].lum, d: D[k].d, h: D[k].h, le: D[k].le }); }); R = X; });
  let E = null; try { E = JSON.parse(cs.get('imp_essai') || 'null'); } catch (e) {}
  const f = req.essai; if (E && f && f.id === E.id && R[E.k]) {   // le Mac a sorti le tirage d'essai (ou dit pourquoi non)
    impRegMaj_(X => { X[E.k].essai = f.ok ? { id: E.id, t: Date.now(), d: impNum_(f.d, -3, 3, 0), h: impNum_(f.h, -3, 3, 0), lum: impNum_(f.lum, 0, 50, 0) } : { id: E.id, t: Date.now(), err: String(f.err || 'échec').slice(0, 120) }; R = X; });
    cs.remove('imp_essai'); E = null;
  }
  const reg = {}; Object.keys(D).forEach(k => { const v = R[k]; reg[k] = { lum: v.lum, d: v.d, h: v.h, le: v.le || 0 }; });
  return { br: Object.keys(D).filter(k => D[k].br), vues: Object.keys(D), rep: E && D[E.k] ? { reg: reg, essai: { id: E.id, k: E.k } } : { reg: reg } };
}
/* depuis la télécommande : lum = luminosité ; marges = { g, d, h, b } en mm, mesurées sur le dernier tirage d'essai (la correction part du réglage de CE tirage : la même mesure envoyée deux fois donne le même résultat) */
function impRegSet_(req) {
  const k = String(req.k || ''), M = req.marges;
  if (!impReg_()[k]) return { ok: false, error: 'imprimante inconnue' };
  if (req.essai) { CacheService.getScriptCache().put('imp_essai', JSON.stringify({ id: Utilities.getUuid().slice(0, 8), k: k }), 180); return { ok: true }; }
  return impRegMaj_(X => { const r = X[k], n = Object.assign({}, r);
    if (M) {
      const v = ['g', 'd', 'h', 'b'].map(x => Number(M[x])); if (!r.essai || r.essai.err) return { ok: false, error: 'fais d’abord un tirage d’essai' };
      if (!v.every(x => isFinite(x) && x >= 0 && x <= 20)) return { ok: false, error: 'mesures à vérifier' };
      const dd = (v[0] - v[1]) / 2, dh = (v[2] - v[3]) / 2; if (Math.abs(dd) > 3 || Math.abs(dh) > 3) return { ok: false, error: 'écart trop grand : mesures à vérifier' };
      n.d = impNum_(r.essai.d - dd, -3, 3, 0); n.h = impNum_(r.essai.h + dh, -3, 3, 0); n.essai = Object.assign({}, r.essai, { m: v });
    }
    if ('lum' in req) n.lum = Math.round(impNum_(req.lum, 0, 50, r.lum));
    n.le = Math.max(Date.now(), (r.le || 0) + 1); X[k] = n; return { ok: true }; });
}
function impNext_(req) {
  const c = CacheService.getScriptCache(); let G = { rep: {} }; if (req.dnp) try { G = impRegMac_(req); } catch (e) { console.warn('réglages DNP', e); }   // jamais au prix d'un tirage
  c.put('imp_vu', JSON.stringify({ le: Date.now(), etat: String(req.etat || '').slice(0, 200), imp: String(req.imprimante || '').slice(0, 80), bord: !!req.bord, bn: +req.bord || 0, br: G.br, vues: G.vues }), 21600);
  let A = {}; try { A = JSON.parse(props_().getProperty('IMP_ALB') || '{}'); } catch (e) {}
  if (c.get('impn') === '0') return Object.assign({ ok: true, q: [], albums: A }, G.rep);
  const q = impQ_().filter(x => (x.b || 0) <= (+req.bord || 0)).slice(0, 10), m = q.length ? c.getAll(q.map(x => 'impm_' + x.id)) : {};   // nom et taille du fichier : le Mac le télécharge directement, sans passer par ce service
  /* x.b = 1 bord blanc, 2 cadre noir (req.bord = le plus haut que le programme sait faire) : gardé en file tant que le programme du Mac ne sait pas le faire (il l'imprimerait sans bord) */
  return Object.assign({ ok: true, q: q.map(x => { let i = {}; try { i = JSON.parse(m['impm_' + x.id] || '{}'); } catch (e) {} return Object.assign({}, x, i); }), albums: A }, G.rep);
}
function impFait_(req) {
  const j = String(req.j || ''), q = impQ_(), x = q.find(y => y.j === j); if (!x) return { ok: true, absent: true };
  impQSave_(q.filter(y => y.j !== j)); if (!req.ok) impRend_(x);
  const h = impHist_(x.a); h.unshift({ j: x.j, id: x.id, n: x.n, who: x.who, le: x.le, fin: stamp_(), ok: !!req.ok, err: String(req.err || '').slice(0, 120) });
  props_().setProperty('imph_' + x.a, JSON.stringify(h.slice(0, 40)));
  if (x.c) { try { tirFait_(x, !!req.ok); } catch (e) { console.warn('commande', e); } }
  if (x.c || props_().getProperty('TIRQ')) { try { tirPompe_(); } catch (e) { console.warn('commande', e); } }
  return { ok: true };
}
/* ------------------------------------------------------------------ */
/* 🛒 Panier d'impression des clients (tirages 4x6). _apercus/_tirages.json :
   { conf: { on: panier ouvert aux clients },
     panier: { l: [ligne], mot }, cmd: [{ no, le, par, l: [ligne], mot, nb, st }] }
   ligne = { id, n: exemplaires, f: format, nom, d: dossier, bw: N&B demandée mais pas encore créée ; dans une commande, s: file | ok | absente | annulee, j: tirage en file }
   promos: [{ i: identifiant, c: code, n: tirages offerts, le, act: saisi par les clients le, par }] = 🎁 codes d'Alexis, propres à l'album ;
   conf.stop : pas de commande au-delà des tirages offerts ; dans une commande, of: [{ i, c, n }] = tirages offerts qu'elle utilise (rendus si elle est annulée)
   st = envoyee | impression | imprimee | remise | annulee. Un seul panier par album, commun aux téléphones des clients.
   TIRQ : albums dont une commande s'imprime. La commande entre dans la file IMPQ par petits paquets (TIR_PAQ) : une propriété du
   script est limitée à 9 Ko, et les photos d'une soirée en cours n'attendent jamais plus de quelques tirages. */
const TIR_FORMATS = ['4x6'], TIR_PAQ = 4, TIR_EX = 10, TIR_LIGNES = 400, TIR_MAX = 500;
function tirFile_(album, creer) { const it0 = DriveApp.getFolderById(album).getFoldersByName('_apercus'), fo = it0.hasNext() ? it0.next() : creer ? subFolder_(album, '_apercus') : null; if (!fo) return null;
  const it = fo.getFilesByName('_tirages.json'); return it.hasNext() ? it.next() : creer ? fo.createFile('_tirages.json', '{}', 'application/json') : null; }
/* un fichier illisible n'est jamais pris pour un fichier vide : l'erreur remonte, rien n'est écrasé */
function tirData_(album) { const f = tirFile_(album, false), d = f ? JSON.parse(f.getBlob().getDataAsString() || '{}') : {};
  return { conf: { on: !!(d.conf || {}).on, stop: !!(d.conf || {}).stop }, panier: Object.assign({ l: [], mot: '' }, d.panier || {}), cmd: d.cmd || [], promos: d.promos || [] }; }
function tirSave_(album, d) { tirFile_(album, true).setContent(JSON.stringify(d)); }
const tirNb_ = l => l.reduce((a, x) => a + x.n, 0);
/* 💶 prix du 4x6, communs à tous les albums (propriété TIR_PRIX), en centimes : pu = l'unité, pal = [[à partir de n tirages, prix de l'unité]].
   on: false = aucun prix envoyé aux clients. Le palier vaut pour tous les tirages payants ; on ne paie jamais plus que le palier suivant (19 à 0,80 € → prix de 20). Même calcul dans panier.js */
function tirPrix_() { let p = null; try { p = JSON.parse(props_().getProperty('TIR_PRIX') || 'null'); } catch (e) {} p = p || { on: false, pu: 80, pal: [[20, 60], [50, 50], [100, 40]] };
  if (!p.port) p.port = { on: false, main: true, cad: false, g: 4, emb: 40, gr: [[20, 217], [100, 384], [250, 579], [500, 799], [750, 979], [1000, 1009], [2000, 1179], [5000, 1829]] }; return p; }
/* 📮 envoi postal suivi (France métropolitaine) : g = grammes par tirage, emb = emballage, gr = [[jusqu'à x grammes, prix]] : au départ, le moins cher de la Lettre verte suivie
   et du Colissimo à domicile, tarifs La Poste 2027. main : remise en main propre possible ; cad : port offert quand un code promo sert. null = trop lourd.
   L'adresse va dans une propriété du script (tiradr_<album>_<n°>), jamais dans _tirages.json, que le dossier partagé de l'album rend lisible à tous */
const tirPoids_ = (o, n) => Math.ceil(o.g * n + o.emb);
const tirPort_ = (o, n) => { const x = o.gr.find(y => tirPoids_(o, n) <= y[0]); return x ? x[1] : null; };
const tirAdrCle_ = (album, no) => 'tiradr_' + album + '_' + no;
function tirAdr_(a) { const t = (v, n) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n), x = { nom: t((a || {}).nom, 80), rue: t((a || {}).rue, 120), plus: t((a || {}).plus, 120), cp: t((a || {}).cp, 5), ville: t((a || {}).ville, 80) };
  return x.nom && x.rue && x.ville && /^(?!9[78])\d{5}$/.test(x.cp) ? x : null; }
const tirTotal_ = (P, n) => n < 1 ? 0 : Math.min.apply(null, [[1, P.pu]].concat(P.pal).map(x => Math.max(n, x[0]) * x[1]));
/* 🎁 codes promo : tirages déjà pris sur un code (commandes annulées exclues) et ce qu'il en reste */
const tirCode_ = v => String(v || '').normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 20);
const tirPris_ = (d, p) => d.cmd.reduce((a, c) => a + (c.st === 'annulee' ? 0 : tirNb_((c.of || []).filter(o => o.i === p.i))), 0);
const tirReste_ = (d, p) => p.act ? Math.max(0, p.n - tirPris_(d, p)) : 0;
function tirVue_(album, role, d) {
  const out = { ok: true, conf: d.conf, max: TIR_MAX, panier: d.panier, cmd: d.cmd };
  out.promos = d.promos.filter(p => role === 'admin' || p.act).map(p => Object.assign({ u: tirPris_(d, p) }, p));   // un code pas encore saisi n'est jamais envoyé aux clients
  out.code = d.promos.some(p => !p.act);   // il reste un code à saisir : le champ s'affiche
  const px = tirPrix_(); if (role === 'admin' || px.on) out.prix = px;
  if (role !== 'admin') return out;
  out.cmd = d.cmd.map(c => { if (c.liv !== 'port') return c; let a = null; try { a = JSON.parse(props_().getProperty(tirAdrCle_(album, c.no)) || 'null'); } catch (e) {} return Object.assign({}, c, { adr: a }); });
  let k = props_().getProperty('TIR_NOTIF'); if (!k) { k = Utilities.getUuid().replace(/-/g, '').slice(0, 16); props_().setProperty('TIR_NOTIF', k); }
  out.notif = k; out.cle = !!props_().getProperty('ONESIGNAL_KEY');
  let vu = null; try { vu = JSON.parse(CacheService.getScriptCache().get('imp_vu') || 'null'); } catch (e) {}
  out.mac = vu ? { s: Math.round((Date.now() - vu.le) / 1000), etat: vu.etat, bord: !!vu.bord } : null;
  return out;
}
function tirClient_(album, role, req) {
  const d = tirData_(album), P = d.panier;
  if (!d.conf.on) return { ok: false, error: 'panier fermé' };
  if (req.action === 'tircode') {   // 🎁 les clients saisissent le code reçu d'Alexis
    const c = tirCode_(req.code), p = c && d.promos.find(x => x.c === c); if (!p) return { ok: false, error: 'code inconnu' };
    if (!p.act) { p.act = stamp_(); p.par = role === 'admin' ? 'Alexis' : (String(req.who || '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Clients'); tirSave_(album, d); }
    return tirVue_(album, role, d);
  }
  if ('bord' in req) { if (req.bord) P.bord = true; else delete P.bord; }
  if ('mot' in req) P.mot = String(req.mot || '').trim().slice(0, 600);
  if (req.action === 'tirput') {
    (Array.isArray(req.l) ? req.l : []).slice(0, TIR_LIGNES).forEach(x => {
      const id = String(x.id || ''), f = String(x.f || '4x6'), n = Math.max(0, Math.min(TIR_EX, Math.floor(+x.n || 0)));
      if (!/^[\w-]{10,}$/.test(id) || TIR_FORMATS.indexOf(f) < 0) return;
      const i = P.l.findIndex(y => y.id === id && y.f === f && !!y.bw === !!x.bw);
      if (!n) { if (i >= 0) P.l.splice(i, 1); return; }
      if (i >= 0) { P.l[i].n = n; return; }
      if (P.l.length >= TIR_LIGNES) return;
      const l = { id: id, n: n, f: f, nom: String(x.nom || '').slice(0, 200), d: /^[\w-]{10,}$/.test(String(x.d || '')) ? String(x.d) : '' }; if (x.bw) l.bw = true;
      P.l.push(l); });
    tirSave_(album, d); return tirVue_(album, role, d);
  }
  const nb = tirNb_(P.l);
  if (!nb) return { ok: false, error: 'panier vide' };
  if (nb > TIR_MAX) return { ok: false, error: 'trop de tirages' };
  if (nb !== Math.floor(+req.nb)) return Object.assign(tirVue_(album, role, d), { ok: false, error: 'panier changé' });   // modifié entre-temps depuis un autre téléphone : les clients revoient avant d'envoyer
  if (d.conf.stop && nb > d.promos.reduce((a, p) => a + tirReste_(d, p), 0)) return Object.assign(tirVue_(album, role, d), { ok: false, error: 'tirages offerts dépassés' });
  let aOffrir = nb; const of = []; d.promos.forEach(p => { const k = Math.min(aOffrir, tirReste_(d, p)); if (k) { of.push({ i: p.i, c: p.c, n: k }); aOffrir -= k; } });
  const px = tirPrix_(), O = px.port, poste = px.on && O.on && req.liv === 'port', adr = poste ? tirAdr_(req.adr) : null, port = !poste ? 0 : tirPort_(O, nb);
  if (px.on && O.on && !O.main && !poste) return { ok: false, error: 'envoi postal seulement' };
  if (poste && !adr) return { ok: false, error: 'adresse' };
  if (port === null) return { ok: false, error: 'trop lourd' };
  const portDu = O.cad && of.length ? 0 : port, total = px.on ? tirTotal_(px, aOffrir) + portDu : null;   // aOffrir : ce que les codes ne couvrent pas
  if (total !== null && total !== Math.floor(+req.prix)) return Object.assign(tirVue_(album, role, d), { ok: false, error: 'prix changé' });   // le client n'envoie jamais une commande à un prix qu'il n'a pas vu
  const c = { no: d.cmd.reduce((a, x) => Math.max(a, x.no), 0) + 1, le: stamp_(), par: role === 'admin' ? 'Alexis' : (String(req.who || '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Clients'), l: P.l, mot: P.mot, nb: nb, st: 'envoyee' }; if (P.bord) c.bord = true; if (of.length) c.of = of; if (total !== null) c.prix = total;
  if (poste) { c.liv = 'port'; c.port = portDu; c.g = tirPoids_(O, nb); props_().setProperty(tirAdrCle_(album, c.no), JSON.stringify(adr)); }   // l'adresse d'abord : si elle ne peut pas être gardée, la commande ne part pas
  d.cmd.push(c); d.panier = { l: [], mot: '' }; tirSave_(album, d);
  tirPush_(album, c);
  return tirVue_(album, role, d);
}
function tirAdmin_(album, req) {
  const d = tirData_(album);
  if (req.action === 'tirconf') {
    if ('on' in (req.set || {})) d.conf.on = !!req.set.on;
    if ('stop' in (req.set || {})) d.conf.stop = !!req.set.stop;
    tirSave_(album, d); return tirVue_(album, 'admin', d);
  }
  if (req.action === 'tirprix') {   // 💶 prix de tous les albums ; les commandes déjà envoyées gardent le leur
    const ct = v => Math.round(+v || 0), pu = ct(req.pu), pal = (Array.isArray(req.pal) ? req.pal : []).slice(0, 6).map(x => [Math.floor(+x[0] || 0), ct(x[1])]).sort((a, b) => a[0] - b[0]);
    if (pu < 1 || pu > 10000 || pal.some((x, i) => x[0] < 2 || x[1] < 1 || x[1] >= (i ? pal[i - 1][1] : pu) || (i && x[0] === pal[i - 1][0]))) return { ok: false, error: 'prix' };
    let port = tirPrix_().port; if (req.port) { const q = req.port, gr = (Array.isArray(q.gr) ? q.gr : []).slice(0, 12).map(x => [Math.floor(+x[0] || 0), ct(x[1])]).sort((a, b) => a[0] - b[0]);
      port = { on: !!q.on, main: !!q.main, cad: !!q.cad, g: +(+q.g || 0).toFixed(2), emb: Math.floor(+q.emb || 0), gr: gr };
      if (!(port.g > 0 && port.g < 100) || port.emb < 0 || port.emb > 5000 || !gr.length || gr.some((x, i) => x[0] < 1 || x[1] < 1 || (i && (x[0] === gr[i - 1][0] || x[1] < gr[i - 1][1])))) return { ok: false, error: 'port' }; }
    props_().setProperty('TIR_PRIX', JSON.stringify({ on: !!req.on, pu: pu, pal: pal, port: port })); return tirVue_(album, 'admin', d);
  }
  if (req.action === 'tirpromo') {   // 🎁 créer un code, changer son nombre de tirages, le supprimer
    const p = d.promos.find(x => x.i === String(req.i || ''));
    if (req.op === 'del') d.promos = d.promos.filter(x => x !== p);
    else { const n = Math.floor(+req.n || 0); if (n < 1 || n > 5000) return { ok: false, error: 'nombre de tirages' };
      if (req.i) { if (!p) return { ok: false, error: 'code supprimé' }; p.n = n; }
      else { const c = tirCode_(req.c); if (c.length < 4) return { ok: false, error: 'code trop court' }; if (d.promos.some(x => x.c === c)) return { ok: false, error: 'ce code existe déjà' };
        if (d.promos.length >= 20) return { ok: false, error: 'trop de codes' };
        d.promos.push({ i: Utilities.getUuid().replace(/-/g, '').slice(0, 8), c: c, n: n, le: stamp_() }); } }
    tirSave_(album, d); return tirVue_(album, 'admin', d);
  }
  if (req.action === 'tirraz') {   // tout remettre à vide (commandes d'essai) ; refusé si une commande ou une photo est arrivée depuis l'affichage chez Alexis
    if (d.cmd.length !== Math.floor(+req.nc) || tirNb_(d.panier.l) !== Math.floor(+req.np)) return Object.assign(tirVue_(album, 'admin', d), { ok: false, error: 'commandes changées' });
    impQSave_(impQ_().filter(x => !(x.a === album && x.c)));
    d.cmd.forEach(c => { if (c.liv) props_().deleteProperty(tirAdrCle_(album, c.no)); });
    d.cmd = []; d.panier = { l: [], mot: '' }; d.promos.forEach(p => { delete p.act; delete p.par; }); tirSave_(album, d); tirPompe_(); return tirVue_(album, 'admin', d);
  }
  const c = d.cmd.find(x => x.no === +req.no); if (!c) return { ok: false, error: 'commande' };
  if (req.action === 'tirfix') {   // la version N&B demandée vient d'être créée : elle remplace la photo couleur dans la commande
    const l = c.l.find(x => x.id === String(req.id || '') && x.bw), nid = String(req.nid || ''), f = /^[\w-]{10,}$/.test(nid) && inAlbum_(nid, album); if (!l || !f) return { ok: false, error: 'photo' };
    const ps = f.getParents(); l.id = nid; l.nom = f.getName(); l.d = ps.hasNext() ? ps.next().getId() : ''; delete l.bw; tirSave_(album, d); return tirVue_(album, 'admin', d);
  }
  if (req.action === 'tirbord') {   // bord blanc changé par Alexis, avant l'impression seulement
    if (c.st !== 'envoyee') return { ok: false, error: 'état' };
    if (req.on) c.bord = true; else delete c.bord; tirSave_(album, d); return tirVue_(album, 'admin', d);
  }
  const st = String(req.st || '');
  if (['envoyee', 'impression', 'remise', 'annulee'].indexOf(st) < 0) return { ok: false, error: 'état' };
  if (st === 'impression') {
    if (c.l.some(x => x.bw)) return { ok: false, error: 'N&B à créer' };
    if (c.st === 'impression') return tirVue_(album, 'admin', d);
    c.l.forEach(x => { if (x.s !== 'ok') { delete x.s; delete x.j; } });   // reprise : seulement ce qui n'est pas encore sorti
  } else { const J = c.l.filter(x => x.s === 'file').map(x => x.j); if (J.length) impQSave_(impQ_().filter(x => J.indexOf(x.j) < 0)); c.l.forEach(x => { if (x.s === 'file') { delete x.s; delete x.j; } }); }
  c.st = st; tirSave_(album, d); if (st === 'annulee' && c.liv) props_().deleteProperty(tirAdrCle_(album, c.no));
  if (st === 'impression') { const T = tirAlbums_(); if (T.indexOf(album) < 0) { T.push(album); props_().setProperty('TIRQ', JSON.stringify(T)); } }
  tirPompe_(); return tirVue_(album, 'admin', tirData_(album));
}
function tirAlbums_() { try { return JSON.parse(props_().getProperty('TIRQ') || '[]'); } catch (e) { return []; } }
/* la photo commandée telle qu'elle est aujourd'hui : retouchée depuis, l'ancien fichier est dans _historique et le nouveau porte le même nom dans le même dossier */
function tirPhoto_(album, l) {
  try { const f = DriveApp.getFileById(l.id), ps = f.getParents(); if (!f.isTrashed()) while (ps.hasNext()) { const p = ps.next(); if (!/^_/.test(p.getName()) && inAlbum_(l.id, album)) return l.id; } } catch (e) {}
  try { if (!l.d || !l.nom) return ''; const fo = DriveApp.getFolderById(l.d), ps = fo.getParents(); let bon = l.d === album; while (!bon && ps.hasNext()) bon = ps.next().getId() === album; if (!bon) return '';
    const it = fo.getFilesByName(l.nom); return it.hasNext() ? it.next().getId() : ''; } catch (e) { return ''; }
}
/* un tirage de commande est sorti (appelé sous verrou par impFait_) */
function tirFait_(x, ok) {
  const d = tirData_(x.a), c = d.cmd.find(y => y.no === x.c), l = c && c.l.find(y => y.j === x.j); if (!l) return;
  l.s = ok ? 'ok' : 'absente'; delete l.j; tirSave_(x.a, d);
}
/* complète la file du Mac avec les commandes en cours d'impression (toujours sous verrou) */
function tirPompe_() {
  let T = tirAlbums_(); if (!T.length) return;
  const q = impQ_(), n0 = q.length, reste = [];
  T.forEach(album => {
    let d; try { d = tirData_(album); } catch (e) { reste.push(album); return; }
    let change = false;
    d.cmd.filter(c => c.st === 'impression').forEach(c => {
      c.l.forEach(l => {
        if (l.s === 'file' && !q.some(x => x.j === l.j)) { l.s = impHist_(album).some(h => h.j === l.j && h.ok) ? 'ok' : 'annulee'; delete l.j; change = true; }   // déjà sorti, ou retiré de la file depuis la télécommande
        if (l.s || q.length >= TIR_PAQ) return;
        const id = tirPhoto_(album, l); change = true;
        if (!id) { l.s = 'absente'; return; }
        l.id = id; l.s = 'file'; l.j = Utilities.getUuid().replace(/-/g, '').slice(0, 10);
        q.push(Object.assign({ j: l.j, a: album, id: id, n: l.n, who: 'Commande ' + c.no + ' (galerie)', le: stamp_(), c: c.no }, c.bord ? { b: 1 } : {})); });
      if (c.l.every(l => l.s && l.s !== 'file')) { c.st = 'imprimee'; change = true; } });
    if (change) tirSave_(album, d);
    if (d.cmd.some(c => c.st === 'impression')) reste.push(album);
  });
  if (q.length !== n0) impQSave_(q);
  if (reste.length !== T.length) reste.length ? props_().setProperty('TIRQ', JSON.stringify(reste)) : props_().deleteProperty('TIRQ');
}
/* 🔔 nouvelle commande : notification aux appareils d'Alexis (étiquette « tir » = clé connue de lui seul) */
function tirPush_(album, c) {
  const app = props_().getProperty('ONESIGNAL_APP') || ONESIGNAL_APP_ID, key = props_().getProperty('ONESIGNAL_KEY'), k = props_().getProperty('TIR_NOTIF'); if (!app || !key || !k) return;
  try {
    let titre = ''; try { titre = DriveApp.getFolderById(album).getName().split('|')[0].trim().replace(/^\d{4}-\d{2}-\d{2}\s+/, ''); } catch (e) {}
    UrlFetchApp.fetch('https://api.onesignal.com/notifications?c=push', { method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { Authorization: 'Key ' + key },
      payload: JSON.stringify({ app_id: app, filters: [{ field: 'tag', key: 'tir', relation: '=', value: k }], headings: { en: '🛒 ' + (titre || 'Commande de tirages') }, contents: { en: c.nb + ' tirage' + (c.nb > 1 ? 's' : '') + ' à imprimer' },
        url: 'https://alexisevenementiel.fr/album/?g=' + encodeURIComponent(album) + '#tirages' }) });
  } catch (e) { console.warn('push commande', e); }
}
/* photos photobooth d'un album, pour la copie locale sur le Mac */
function impListe_(album) {
  if (!/^[\w-]{10,}$/.test(album)) return { ok: false, error: 'album' };
  const fo = DriveApp.getFolderById(album).getFoldersByName('Photobooth'), out = []; if (!fo.hasNext()) return { ok: true, files: [] };
  const it = fo.next().getFiles(); while (it.hasNext() && out.length < 2000) { const f = it.next(); if (/^image\//.test(f.getMimeType()) && !f.isTrashed()) out.push({ id: f.getId(), name: f.getName() }); }
  return { ok: true, files: out };
}
function impEtat_(album) {
  let vu = null; try { vu = JSON.parse(CacheService.getScriptCache().get('imp_vu') || 'null'); } catch (e) {}
  const c = impConf_(album), e = evtGet_(album);
  const A = impLis_('IMP_APP'), N = impLis_('impl_' + album), inv = Object.keys(N).filter(k => !A[k]);
  return { ok: true, apps: Object.keys(A).map(k => ({ id: k, nom: A[k].n, t: A[k].t, le: A[k].le, q: c.apps[k] || 0, n: N[k] || 0 })), pers: { tel: inv.length, n: inv.reduce((t, k) => t + N[k], 0), max: c.lim ? inv.filter(k => N[k] >= c.lim).length : 0 }, conf: c, evt: e ? { from: e.from, to: e.to } : null, galOuvert: impGalOuvert_(album, c), q: impQ_().filter(x => x.a === album), hist: impHist_(album), mac: vu ? { s: Math.round((Date.now() - vu.le) / 1000), etat: vu.etat, imp: vu.imp } : null,
    dnp: vu && vu.vues ? vu.vues.map(k => Object.assign({ k: k, br: (vu.br || []).indexOf(k) >= 0 }, impReg_()[k])) : null, essai: (() => { try { return JSON.parse(CacheService.getScriptCache().get('imp_essai') || 'null'); } catch (e) { return null; } })() };
}
/* 🖼 templates photobooth (fonds LumaBooth) : _apercus/_templates.json = { items:[{id, nom, w, h, slots:[[x,y,l,h] en fractions]}] } */
function tplFile_(album, creer) { const fo = subFolder_(album, '_apercus'), it = fo.getFilesByName('_templates.json'); return it.hasNext() ? it.next() : creer ? fo.createFile('_templates.json', '{"items":[]}', 'application/json') : null; }
function tplData_(album) { const f = tplFile_(album, false); try { const d = f ? JSON.parse(f.getBlob().getDataAsString()) : {}; return { items: Array.isArray(d.items) ? d.items : [] }; } catch (e) { return { items: [] }; } }
function tplSave_(album, d) { const lk = LockService.getScriptLock(); lk.waitLock(20000); try { tplFile_(album, true).setContent(JSON.stringify(d)); } finally { lk.releaseLock(); } CacheService.getScriptCache().remove('tp_' + album); }
function tplListe_(album) { const c = CacheService.getScriptCache(), h = c.get('tp_' + album); if (h) return JSON.parse(h); const l = tplData_(album).items; try { c.put('tp_' + album, JSON.stringify(l), 300); } catch (e) {} return l; }
/* 📺 diaporama en direct : tout ce qui arrive des invités (photos, vidéos, défis, missions, photobooth) */
function gstList_(album) {
  const c = CacheService.getScriptCache(), hit = c.get('gl_' + album); if (hit) return JSON.parse(hit);
  const out = [], root = DriveApp.getFolderById(album);
  [[GUEST_NAME, ''], [DEFI_NAME, 'defi'], [MIS_NAME, 'mission'], [BIN_NAME, 'binome'], [PORT_NAME, 'portrait'], ['Photobooth', 'photobooth'], [MSG_NAME, 'message']].forEach(([n, k]) => { const fo = root.getFoldersByName(n); if (!fo.hasNext()) return;
    const dos = fo.next(); if (!tabOpt_(n, dos.getDescription()).ecran) return;   // onglet retiré de l'écran (réglage « Onglets » de la galerie)
    const it = dos.getFiles(); let lus = 0;
    while (it.hasNext() && lus < 600) { const f = it.next(); lus++; const m = f.getMimeType(); if (!(/^(image|video)\//.test(m) || (k === 'message' && m === 'text/plain')) || f.isTrashed()) continue;
      let x = {}; try { x = JSON.parse(f.getDescription() || '{}'); } catch (e) {} if (x.prive || x.ecl) continue;
      out.push({ id: f.getId(), v: /^video/.test(m) ? 1 : 0, txt: m === 'text/plain' ? 1 : 0, msg: x.txt || '', k: k, who: x.invite || '', t: x.missionT || x.defiT || (x.portrait ? 'Portrait de ' + x.portrait : '') || (x.binome && x.binome !== 'binôme' ? x.binome : '') || '', por: x.portrait || '', defi: x.defi || '', table: x.table || '', orig: x.orig || '', le: x.le || f.getDateCreated().toISOString() }); } });
  albumPhotos_(album, root).forEach(x => out.push(x));   // 📷 toutes les photos de l'album (onglets d'Alexis)
  { const pbo = {}; out.forEach(x => { if (x.orig) pbo[x.orig] = 1; }); for (let i = out.length - 1; i >= 0; i--) if (pbo[out[i].id]) out.splice(i, 1); }   // l'écran montre la version template, pas l'original en double
  /* 🎙 livre d'or audio : la transcription des messages publics (dossier Audio, _livredor.json) */
  try { const fo = audioFolder_(album, false); if (fo) { const li = fo.getFilesByName('_livredor.json'); const items = li.hasNext() ? (JSON.parse(li.next().getBlob().getDataAsString()).items || {}) : {};
    const it = fo.getFiles(); let lus = 0;
    while (it.hasNext() && lus < 400) { const f = it.next(); lus++; if (!/^audio\//.test(f.getMimeType()) || f.isTrashed()) continue;
      const m = items[f.getId()] || {}; if (!m.t || m.hide) continue; let x = {}; try { x = JSON.parse(f.getDescription() || '{}'); } catch (e) {} if (x.prive) continue;
      out.push({ id: f.getId(), v: 0, txt: 1, msg: String(m.t).slice(0, 1500), k: 'audio', who: OGM_RX.test(f.getName()) ? ((m.who && !OGM_RX.test(m.who) ? m.who : '') || ogmQui_(album)) : (m.who || x.invite || ''), t: '', defi: '', table: '', le: x.le || f.getDateCreated().toISOString() }); } } } catch (e) {}
  out.sort((a, b) => String(b.le).localeCompare(String(a.le)));
  const r = { ok: true, res: out.slice(0, 400) }; try { c.put('gl_' + album, JSON.stringify(r), 20); } catch (e) {}
  return r;
}
/* 📷 écran en direct : les photos des onglets de l'album (ceux d'Alexis), catégorie « alexis » réglable sur la télécommande.
   Mêmes onglets que l'album, sauf : dossiers des invités (déjà lus), cachés « _… », Best of, Noir & blanc (double de la couleur),
   négatifs / RAW, livre d'or audio, vidéos. Gardé 2 min en cache (lecture plus longue). */
function albumPhotos_(album, root) {
  const c = CacheService.getScriptCache(), hit = c.get('ga_' + album); if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  const deja = [GUEST_NAME, DEFI_NAME, MIS_NAME, BIN_NAME, PORT_NAME, 'Photobooth', MSG_NAME, BEST_NAME, HIST_NAME, REJ_NAME];
  const out = [], prend = (f, lim) => { const it = f.getFiles(); let lus = 0;
    while (it.hasNext() && lus < lim) { const x = it.next(); lus++; if (!/^image\//.test(x.getMimeType()) || /couverture|cover/i.test(x.getName())) continue;
      let d = {}; try { d = JSON.parse(x.getDescription() || '{}'); } catch (e) {} if (d.prive || d.mont) continue;   // 🔒 photo masquée au public : jamais à l'écran ; mont : prise brute dont le montage est déjà affiché
      out.push({ id: x.getId(), v: 0, txt: 0, msg: '', k: 'alexis', who: '', t: '', por: '', defi: '', table: '', orig: '', le: x.getDateCreated().toISOString() }); } };
  try { prend(root, 200);
    const fs = root.getFolders();
    while (fs.hasNext()) { const f = fs.next(), n = f.getName().trim();
      if (n.charAt(0) === '_' || !tabOpt_(n, f.getDescription()).ecran || deja.some(d => d.toLowerCase() === n.toLowerCase()) || /^best\s*of$/i.test(n) || /\bn(oir)?\s*&?\s*b(lanc)?\b|\(n&b\)/i.test(n) || /n[ée]gatif|raw|cr[23w]?\b/i.test(n) || /^(audio|sons?|messages?|livre d.or|vid[ée]os?)\b/i.test(n)) continue;
      prend(f, 600); } } catch (e) {}
  out.sort((a, b) => String(b.le).localeCompare(String(a.le)));
  const r = out.slice(0, 300); try { c.put('ga_' + album, JSON.stringify(r), 120); } catch (e) {}
  return r;
}
function defiRes_(album) {
  const c = CacheService.getScriptCache(), hit = c.get('dr_' + album); if (hit) return JSON.parse(hit);
  const out = [], fo = DriveApp.getFolderById(album).getFoldersByName(DEFI_NAME);
  if (fo.hasNext()) { const it = fo.next().getFiles();
    while (it.hasNext()) { const f = it.next(); let d = {}; try { d = JSON.parse(f.getDescription() || '{}'); } catch (e) {}
      if (!d.defi || d.prive || f.isTrashed()) continue; out.push({ id: f.getId(), defi: d.defi, t: d.defiT || '', who: d.invite || '', win: !!d.win, le: d.le || '' }); } }
  out.sort((a, b) => String(b.le).localeCompare(String(a.le)));
  const r = { ok: true, res: out }; try { c.put('dr_' + album, JSON.stringify(r), 60); } catch (e) {}
  return r;
}

/* ---------- Jeux (binômes, 12 mois) : le client choisit dans l'espace, Alexis envoie les choix dans la copie du Sheet ---------- */
const TRAMES = { bin: '1bSMczmy79GEPpVx0aj2MHZ5c63c0Iydq7vds9ea8LMI', m12: '1XDNUq-WFIcvWWHmywRxHmFAN5zduffTOZmp-SpxWlIM' };
const DOSSIER_JEUX = '1yh-anDvw14JtlQ32AM9mqaa6QmpvHQLM';   // même dossier que les copies créées par le formulaire V2
function sheetsGet_(id, ranges) {
  const q = ranges.map(r => 'ranges=' + encodeURIComponent(r)).join('&');
  const r = UrlFetchApp.fetch('https://sheets.googleapis.com/v4/spreadsheets/' + id + '/values:batchGet?' + q, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (r.getResponseCode() === 403) throw new Error("l'API Google Sheets n'est pas encore activée dans le script");
  if (r.getResponseCode() !== 200) throw new Error('Sheets ' + r.getResponseCode() + ' ' + r.getContentText().slice(0, 200));
  return JSON.parse(r.getContentText()).valueRanges.map(v => v.values || []);
}
function sheetsPut_(id, data) {
  const r = UrlFetchApp.fetch('https://sheets.googleapis.com/v4/spreadsheets/' + id + '/values:batchUpdate', { method: 'post', contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true, payload: JSON.stringify({ valueInputOption: 'USER_ENTERED', data: data }) });
  if (r.getResponseCode() !== 200) throw new Error('Sheets ' + r.getResponseCode() + ' ' + r.getContentText().slice(0, 200));
}
function csv_(id, gid) {   // lecture d'un onglet par l'export CSV (aucune API à activer)
  const r = UrlFetchApp.fetch('https://docs.google.com/spreadsheets/d/' + id + '/export?format=csv&gid=' + gid, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('lecture ' + r.getResponseCode());
  return Utilities.parseCsv(r.getContentText('UTF-8'));
}
const yes_ = v => String(v).toUpperCase() === 'TRUE';
function jeuCat_() {
  const c = CacheService.getScriptCache(), k = 'jeucat2', hit = c.get(k); if (hit) { const o = JSON.parse(hit); o.defis = defisAll_(); return o; }
  const b = csv_(TRAMES.bin, 0).slice(1), m = [2, 3, 4].map(g => csv_(TRAMES.m12, g).slice(1));
  const out = { ok: true,
    bin: b.filter(r => r[1] && r[5]).map(r => ({ id: String(r[5]), cat: r[0], nom: r[1], pub: r[3] || 'Tous', n: +r[4] || 0, def: yes_(r[2]), m: r.slice(6, 14).filter(String) })),
    objets: m[0].filter(r => r[1]).map(r => ({ nom: String(r[1]).trim(), cat: r[2], dif: r[3], pub: r[4] || 'Tous', occ: r[5] || 'Toutes', def: yes_(r[0]), u: String(r[7] || '').trim() ? yes_(r[7]) || /^oui$/i.test(String(r[7]).trim()) : null })),   // H « Unique » (facultative) : un seul exemplaire dans la salle
    gages: m[1].filter(r => r[1]).map(r => ({ nom: String(r[1]).trim(), type: r[2], cat: r[3], pub: r[5] || 'Tous', occ: r[6] || 'Toutes', def: yes_(r[0]) })),
    cadeaux: m[2].filter(r => r[1]).map(r => ({ nom: String(r[1]).trim(), cat: r[2], bud: r[3], pub: r[4] || 'Tous', occ: r[5] || 'Toutes', def: yes_(r[0]) })) };
  try { c.put(k, JSON.stringify(out), 21600); } catch (e) {}
  out.defis = defisAll_();
  return out;
}
function trameEdit_(id, nom, cat, pub, membres) {
  const m = (Array.isArray(membres) ? membres : []).map(x => String(x).trim().slice(0, 60)).filter(String).slice(0, 8);
  if (!id || m.length < 2) return { ok: false, error: 'au moins 2 personnages' };
  const rows = sheetsGet_(TRAMES.bin, ['Binômes!A2:N400'])[0], i = rows.findIndex(r => String(r[5] || '') === id); if (i < 0) return { ok: false, error: 'groupe introuvable dans la trame' };
  const r = rows[i], pb = ['Enfant', 'Adulte', 'Tous'].indexOf(pub) >= 0 ? pub : 'Tous', mm = m.concat(new Array(8 - m.length).fill(''));
  sheetsPut_(TRAMES.bin, [{ range: 'Binômes!A' + (i + 2) + ':N' + (i + 2), values: [[cat.slice(0, 40), (nom.trim() || m.join(' et ')).slice(0, 80), r[2] || 'FALSE', pb, m.length, id].concat(mm)] }]);
  CacheService.getScriptCache().remove('jeucat2');
  return { ok: true };
}
function trameAdd_(cat, membres, pub, nomDonne) {
  const m = (Array.isArray(membres) ? membres : []).map(x => String(x).trim().slice(0, 60)).filter(String).slice(0, 8);
  if (m.length < 2) return { ok: false, error: 'au moins 2 personnages' };
  const rows = sheetsGet_(TRAMES.bin, ['Binômes!A2:N400'])[0], nom = (String(nomDonne || '').trim().slice(0, 80) || m.join(' et '));   // ex. « Buffy contre les vampires - Duo »
  if (rows.some(r => String(r[1] || '').toLowerCase() === nom.toLowerCase())) return { ok: true, deja: true };
  let last = 1, maxId = 0; rows.forEach((r, i) => { if (r.some(String)) last = i + 2; maxId = Math.max(maxId, +r[5] || 0); });
  const pb = ['Enfant', 'Adulte', 'Tous'].indexOf(pub) >= 0 ? pub : 'Tous';
  sheetsPut_(TRAMES.bin, [{ range: 'Binômes!A' + (last + 1), values: [[cat.slice(0, 40), nom, 'FALSE', pb, m.length, maxId + 1].concat(m)] }]);
  CacheService.getScriptCache().remove('jeucat2');
  return { ok: true, id: String(maxId + 1), ligne: last + 1 };
}
function espJeu_(album, role, g, data, resume, who) {
  if (!TRAMES[g] && ['defis', 'inv', 'choix', 'musique', 'missions', 'portrait', 'cadenas', 'revel'].indexOf(g) < 0) return { ok: false, error: 'jeu' };
  if ((g === 'cadenas' || g === 'revel') && role !== 'admin') return { ok: false, error: 'admin' };   // 🔒 animations gardées secrètes pour les clients : Alexis seul
  const d = espData_(album) || { fiche: {}, statut: 'contact', cree: stamp_(), hist: [] };
  if (role !== 'admin' && espVerrou_(d)) return { ok: false, error: 'verrou' };
  const txt = JSON.stringify(data); if (txt.length > 90000) return { ok: false, error: 'trop long' };
  d.jeux = d.jeux || {}; const prev = d.jeux[g] || {};
  if (g === 'm12' && prev.secret && role !== 'admin') return { ok: false, error: 'secret' };
  const nv = JSON.parse(txt);
  const cad = (d.jeux.cadenas || {}); if (g === 'choix' && role !== 'admin') Object.keys(cad).forEach(k => { if (cad[k]) { if (k in prev) nv[k] = prev[k]; else delete nv[k]; } });   // le client ne voit pas (donc n'écrase pas) les animations sous cadenas
  if (role !== 'admin' && cad[g]) return { ok: false, error: 'jeu' };
  nv.sid = prev.sid || ''; nv.sync = prev.sync || ''; nv.maj = stamp_(); if (prev.pdfs) nv.pdfs = prev.pdfs;   // versions PDF : écrites par le serveur seulement
  if (g === 'm12' && !('secret' in nv) && prev.secret) nv.secret = true;
  if (g === 'm12' && role !== 'admin') m12Pre_(prev, nv);
  if (g === 'missions' && role !== 'admin') { if (prev.debut) nv.debut = prev.debut; else delete nv.debut; }   // seul Alexis lance les missions le jour J   // seul Alexis lève le secret (secret: false)
  d.jeux[g] = nv;
  if (g === 'revel' && String(prev.heure || '') !== String(nv.heure || '')) { const e = rvEtat_(album); if (e.h || e.p || e.x) { delete e.h; delete e.p; delete e.x; rvSave_(album, e); } }   // ✨ nouvelle heure sur la fiche : elle remplace les décalages faits à la télécommande
  if (resume) d.hist.push({ le: stamp_(), par: role === 'admin' ? 'Alexis' : (who.slice(0, 60) || 'Client'), champ: 'jeu.' + g, avant: '', apres: resume.slice(0, 600) });
  d.hist = d.hist.slice(-3000); espSave_(album, d); CacheService.getScriptCache().remove('rvc_' + album);
  return { ok: true };
}
function preMap_() { const c = CacheService.getScriptCache(), v = c.get('pre_map'); if (v) return JSON.parse(v);
  const it = espFolder_().getFilesByName('musiques-12mois.json'), m = it.hasNext() ? JSON.parse(it.next().getBlob().getDataAsString()).map || {} : {};
  try { c.put('pre_map', JSON.stringify(m), 600); } catch (e) {} return m; }
function preChemins_() { const M = preMap_(), L = []; [M.objets || {}, M.gages || {}, { f: M.finale }].forEach(o => Object.keys(o).forEach(k => { const m = o[k]; if (m) { if (m.p) L.push(m.p); (m.l || []).forEach(x => L.push(x.p)); } })); return L; }
function m12Pre_(prev, nv) {   // un client change une musique : la préconisation d'Alexis reste dans pre, même si sa page est ancienne
  const P = Object.assign({}, nv.pre || {}, prev.pre || {}), a = prev.mus || {}, b = nv.mus = nv.mus || {}, eg = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  if (a.course) b.course = a.course;   // musique de course : Alexis seul
  Object.keys(a).forEach(k => { if (k === 'course' || !a[k]) return; if (!a[k].cl && !eg(a[k], b[k])) { if (b[k]) { P[k] = a[k]; b[k].cl = 1; } else b[k] = a[k]; } });
  Object.keys(P).forEach(k => { if (!b[k]) b[k] = P[k]; if (eg(P[k], b[k])) delete P[k]; });
  nv.pre = P;
}
function jeuSync_(album, role, g) {
  if (role !== 'admin') return { ok: false, error: 'admin' };
  if (!TRAMES[g]) return { ok: false, error: 'jeu' };
  const d = espData_(album), J = d && d.jeux && d.jeux[g]; if (!J) return { ok: false, error: 'Aucun choix enregistré pour ce jeu' };
  const f = d.fiche || {}, nomJeu = g === 'bin' ? 'Binômes' : '12 mois';
  let file = null;
  if (J.sid) { try { file = DriveApp.getFileById(J.sid); if (file.isTrashed()) file = null; } catch (e) { file = null; } }
  if (!file && f.date) {   // une copie déjà créée par le formulaire V2 pour cette date ?
    const it = DriveApp.searchFiles("title contains '" + f.date + "' and title contains '" + (g === 'bin' ? 'inôme' : '12 mois') + "' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false");
    const toks = String(f.prenoms || f.titre || '').toLowerCase().split(/[^a-zà-öø-ÿ]+/).filter(t => t.length >= 3 && ['mariage', 'anniversaire', 'les', 'des'].indexOf(t) < 0);
    while (it.hasNext()) { const x = it.next(), n = x.getName().toLowerCase();   // même date ET un prénom du client : jamais la copie d'un autre client du même jour
      if (x.getId() !== TRAMES[g] && toks.length && toks.some(t => n.indexOf(t) >= 0)) { file = x; break; } }
  }
  if (!file) file = DriveApp.getFileById(TRAMES[g]).makeCopy((f.date || '') + ' ' + nomJeu + ' ' + (f.titre || f.prenoms || ''), DriveApp.getFolderById(DOSSIER_JEUX));
  const id = file.getId(), data = [];
  /* lignes « Personnalisé » : réécrites à chaque envoi (on garde les autres lignes et l'ordre de la trame) */
  const perso = (rows, col0, list, mk, width, startRow, sheet) => {
    const pr = []; let last = startRow - 1;
    rows.forEach((r, i) => { if (r.some(String)) last = startRow + i; if (r[col0] === 'Personnalisé') pr.push(startRow + i); });
    list.forEach((x, i) => { const row = pr.length ? pr.shift() : ++last; data.push({ range: sheet + '!A' + row, values: [mk(x, i)] }); });
    pr.forEach(row => data.push({ range: sheet + '!A' + row, values: [new Array(width).fill('')] }));
  };
  if (g === 'bin') {
    const rows = sheetsGet_(id, ['Binômes!A2:N400'])[0], on = (J.on || []).map(String);
    rows.forEach((r, i) => { if (r[5] && r[0] !== 'Personnalisé') data.push({ range: 'Binômes!C' + (i + 2), values: [[on.indexOf(String(r[5])) >= 0 ? 'TRUE' : 'FALSE']] }); });
    perso(rows, 0, (J.duos || []).map(x => String(x).split('/').map(s => s.trim()).filter(String)).filter(x => x.length > 1),
      (m, i) => ['Personnalisé', m.join(' et '), 'TRUE', 'Tous', m.length, 900 + i].concat(m.slice(0, 8)).concat(new Array(8 - Math.min(8, m.length)).fill('')), 14, 2, 'Binômes');
    if (J.titre) data.push({ range: 'Binômes!Q8', values: [[J.titre]] });
    if (J.adultes !== undefined) data.push({ range: 'Binômes!Q4', values: [[J.adultes]] });
    if (J.enfants !== undefined) data.push({ range: 'Binômes!Q3', values: [[J.enfants]] });
  } else {
    const R = J.reglages || {};
    [['B3', 'titre'], ['B4', 'sous'], ['B5', 'perso'], ['B6', 'occasion'], ['B7', 'type'], ['B8', 'choix'], ['B14', 'contenu'], ['B16', 'cadeau'], ['B17', 'public']]
      .forEach(([c, k]) => { if (R[k] != null && R[k] !== '') data.push({ range: 'Réglages!' + c, values: [[String(R[k])]] }); });
    const [ob, ga, ca] = sheetsGet_(id, ['Objets!A2:F300', 'Gages!A2:G300', 'Cadeaux!A2:F200']);
    /* le calendrier choisi par le client va dans l'onglet Attribution (choix définitifs), mois verrouillés pour que le tirage ne les change pas */
    if (Array.isArray(J.cal) && J.cal.length === 12) J.cal.forEach((c, i) => { const g = (c.g || []).map(String), plein = !!(c.o || g[0]);
      data.push({ range: 'Attribution!C' + (i + 2) + ':G' + (i + 2), values: [[i + 1, String(c.o || ''), g[0] || '', g[1] || '', plein ? 'TRUE' : 'FALSE']] }); });
    const coche = (rows, sheet, list) => { const set = (list || []).map(s => String(s).trim());
      rows.forEach((r, i) => { if (r[1] && r[2] !== 'Personnalisé' && r[3] !== 'Personnalisé') data.push({ range: sheet + '!A' + (i + 2), values: [[set.indexOf(String(r[1]).trim()) >= 0 ? 'TRUE' : 'FALSE']] }); }); };
    coche(ob, 'Objets', J.objets); coche(ga, 'Gages', J.gages); coche(ca, 'Cadeaux', J.cadeaux);
    const P = J.plus || {}, hors = (rows, list) => { const noms = rows.map(r => String(r[1] || '').trim()); return (list || []).filter(x => noms.indexOf(String(x).trim()) < 0); };
    P.objets = (P.objets || []).concat(hors(ob, J.objets)); P.gages = (P.gages || []).concat(hors(ga, J.gages)); P.cadeaux = (P.cadeaux || []).concat(hors(ca, J.cadeaux));   // propositions « Spécial » générées dans l'espace
    perso(ob, 2, P.objets || [], x => ['TRUE', x, 'Personnalisé', 'Moyen', 'Tous', 'Toutes'], 6, 2, 'Objets');
    perso(ga, 3, P.gages || [], x => ['TRUE', x, R.type === "Dans l'année" ? "Dans l'année" : 'Sur place', 'Personnalisé', '', 'Tous', 'Toutes'], 7, 2, 'Gages');
    perso(ca, 2, P.cadeaux || [], x => ['TRUE', x, 'Personnalisé', '', 'Tous', 'Toutes'], 6, 2, 'Cadeaux');
  }
  for (let i = 0; i < data.length; i += 400) sheetsPut_(id, data.slice(i, i + 400));
  J.sid = id; J.sync = stamp_(); espSave_(album, d);
  return { ok: true, sid: id, url: 'https://docs.google.com/spreadsheets/d/' + id + '/edit', sync: J.sync };
}
/* Reprise des anciens formulaires : lecture des deux feuilles de réponses (export CSV via l'API Drive, sans nouvelle autorisation). */
const ESP_FORMS = { v2: '130yGibTYkHQcB-mV3T3LA_FToIZgW_2iRB--S0eZPz4', old: '16vA16fhY4IREx-ebbFHQOonZYeI9MAr87OGw3hY0aes' };
function espForms_() {
  const out = { ok: true }, tok = ScriptApp.getOAuthToken();
  Object.keys(ESP_FORMS).forEach(k => {
    const r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + ESP_FORMS[k] + '/export?mimeType=text/csv', { headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true });
    out[k] = r.getResponseCode() === 200 ? Utilities.parseCsv(r.getContentText('UTF-8')) : [];
  });
  return out;
}
function espStatut_(album, role, statut, note) {
  if (role !== 'admin') return { ok: false, error: 'admin' };
  if (ESP_STATUTS.indexOf(statut) < 0) return { ok: false, error: 'statut' };
  const d = espData_(album) || { fiche: {}, statut: '', cree: stamp_(), hist: [] };
  d.hist.push({ le: stamp_(), par: 'Alexis', champ: 'statut', avant: d.statut || '', apres: statut + (note ? ' — ' + note.slice(0, 200) : '') });
  d.statut = statut; espSave_(album, d);
  return { ok: true, statut: statut };
}

/* ------------------------------------------------------------------ */
/* Code événement : le QR du t-shirt mène toujours à la même page ; l'invité tape le code annoncé,
   valable seulement pendant le créneau de l'événement (evt_<album> = { code, from, to }). */
const EVT_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function evtGet_(album) { try { return JSON.parse(props_().getProperty('evt_' + album) || 'null'); } catch (e) { return null; } }
/* lien court de la page invités scanné après la fin du créneau : la page mène alors directement à la galerie */
function evtFini_(url) { const m = String(url).match(/\/album\/envoi\.html\?g=([\w-]{10,})&/); if (!m) return false; const e = evtGet_(m[1]); return !!(e && e.to) && Date.now() > Date.parse(e.to); }
function evtSet_(album, req) {
  const from = Date.parse(req.from), to = Date.parse(req.to);
  if (!(from < to)) return { ok: false, error: 'créneau' };
  let e = evtGet_(album) || {}, code = String(req.code || e.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!code || req.newCode) { code = ''; for (let i = 0; i < 4; i++) code += EVT_ABC[Math.floor(Math.random() * EVT_ABC.length)]; }
  if (code.length < 4 || code.length > 8) return { ok: false, error: 'code' };
  e = { code: code, from: new Date(from).toISOString(), to: new Date(to).toISOString() };
  props_().setProperty('evt_' + album, JSON.stringify(e));
  if (!props_().getProperty('gst_' + album)) props_().setProperty('gst_' + album, Utilities.getUuid().replace(/-/g, '').slice(0, 12));
  const list = (props_().getProperty('EVTS') || '').split(',').filter(Boolean); if (list.indexOf(album) < 0) { list.push(album); props_().setProperty('EVTS', list.join(',')); }
  return { ok: true, evt: e };
}
function evtCode_(code) {
  code = code.toUpperCase().replace(/[^A-Z0-9]/g, ''); const now = Date.now();
  const list = (props_().getProperty('EVTS') || '').split(',').filter(Boolean);
  let enCours = false;
  for (const a of list) { const e = evtGet_(a); if (!e) continue;
    const on = now >= Date.parse(e.from) && now <= Date.parse(e.to); if (on) enCours = true;
    if (on && code && e.code === code) return { ok: true, album: a, k: props_().getProperty('gst_' + a) }; }
  Utilities.sleep(900);
  return { ok: false, error: code ? 'code' : 'aucun', enCours: enCours };
}

/* QR du livre d'or : aucun code à taper, c'est l'heure qui choisit l'album (créneau en cours ; s'il y en a deux, celui qui a commencé le plus tard).
   La clé rendue n'ouvre que le livre d'or de l'album (voir livreKey_), pas l'envoi de photos ni le reste de la page invités. */
function livreKey_(album, k) {
  k = k || props_().getProperty('gst_' + album); if (!k) return '';
  return 'lv' + Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'livre|' + album + '|' + k).slice(0, 8).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}
function evtEnCours_(ok) {
  const now = Date.now(), list = (props_().getProperty('EVTS') || '').split(',').filter(Boolean);
  let best = null;
  for (const a of list) { const e = evtGet_(a); if (!e) continue; const f = Date.parse(e.from);
    if (now >= f && now <= Date.parse(e.to) && (!best || f > best.f) && (!ok || ok(a))) best = { a: a, f: f, to: e.to }; }
  return best;
}
/* prochain créneau à venir : { titre, from } ou null */
function evtProchain_() {
  const now = Date.now(); let p = null;
  (props_().getProperty('EVTS') || '').split(',').filter(Boolean).forEach(a => { const e = evtGet_(a), f = e ? Date.parse(e.from) : 0; if (f > now && (!p || f < p.f) && boothPret_(a)) p = { a: a, f: f, from: e.from }; });
  return p ? { titre: evtTitre_(p.a), from: p.from } : null;
}
/* photobooth prêt : prévu sur la fiche et au moins un cadre (un album au créneau resté ouvert, sans cadre, ne doit pas prendre la place) */
function boothPret_(a) { return pbOn_(a) && tplListe_(a).length > 0; }
function evtTitre_(a) { return String(((espData_(a) || {}).fiche || {}).titre || ''); }
/* 📸 lien unique du photobooth : seule la clé secrète rend le lien invités complet de l'événement en cours (jamais sans clé : l'adresse serait devinable) */
function boothNow_(c, req) {
  const ref = props_().getProperty('BOOTH_C');
  if (!ref || c !== ref) { Utilities.sleep(900); return { ok: false, error: 'lien' }; }
  if (req.choix) {   // hors créneau : événement choisi dans la liste (seulement un de ceux qu'elle propose)
    const a = String(req.choix), x = boothAVenir_().find(v => v.id === a); if (!x) return { ok: false, error: 'choix' };
    let g = props_().getProperty('gst_' + a); if (!g) { g = Utilities.getUuid().replace(/-/g, '').slice(0, 12); props_().setProperty('gst_' + a, g); }
    return { ok: true, album: a, k: g, titre: x.t, ap: impAp_() }; }
  const e = evtEnCours_(boothPret_), k = e && props_().getProperty('gst_' + e.a);
  return k ? { ok: true, album: e.a, k: k, to: e.to, titre: evtTitre_(e.a), ap: impAp_() } : { ok: false, error: 'aucun', prochain: evtProchain_(), liste: req.liste ? boothAVenir_().slice(0, 12).map(x => Object.assign(x, { vide: !tplListe_(x.id).length })) : null };
}
/* 📱 déclencheur : met en relation un téléphone et un photobooth ouvert. Rien n'est gardé (mémoire courte, 2 min au plus) ; ensuite les deux se parlent en direct quand le réseau le permet.
   op = booth : un appareil d'Alexis (ap) se signale, rend ses réponses (rep) et attend 20 s un message ; liste : les photobooths ouverts ; dire : un message pour l'un d'eux, avec sa réponse */
function telC_() { let t = props_().getProperty('TEL_C'); if (!t) { t = Utilities.getUuid().replace(/-/g, '').slice(0, 12); props_().setProperty('TEL_C', t); } return t; }   // clé du QR : ne change jamais, il peut être imprimé
function pbTel_(req) {
  const c = CacheService.getScriptCache(), propre = v => /^[\w-]{6,20}$/.test(String(v || '')) ? String(v) : '', b = propre(req.b);
  const ouverts = () => JSON.parse(c.get('ptl') || '[]').filter(x => Date.now() - x.le < 50000);
  if (req.op === 'booth') {
    if (!b || !req.ap || String(req.ap) !== impAp_()) { Utilities.sleep(900); return { ok: false, error: 'lien' }; }
    (req.rep || []).slice(0, 8).forEach(r => { const t = JSON.stringify(r); if (propre(r.id) && t.length < 20000) c.put('ptr_' + r.id, t, 60); });
    const a = impApps_().find(x => x.id === b), tel = a && a.sansqr ? '' : telC_(), s = Utilities.getUuid(), ks = 'pts_' + b, K = [0, 1, 2, 3, 4, 5].map(i => 'ptm_' + b + '_' + i), fin = Date.now() + 20000;
    c.put('ptl', JSON.stringify(ouverts().filter(x => x.b !== b).concat({ b: b, n: a ? a.nom : '', cub: req.cub ? 1 : 0, le: Date.now() })), 120);
    c.put(ks, s, 120);   // page rechargée : l'ancienne attente s'efface, sinon elle prendrait les messages de la nouvelle
    if (req.un) return { ok: true, m: [], tel: tel };   // premier appel : réponse immédiate, pour montrer le QR sans attendre
    do { const g = c.getAll(K.concat(ks)); if (g[ks] && g[ks] !== s) return { ok: true, m: [], tel: tel }; delete g[ks];
      const k = Object.keys(g); if (k.length) { c.removeAll(k); return { ok: true, m: k.map(x => JSON.parse(g[x])), tel: tel }; }
      Utilities.sleep(350); } while (Date.now() < fin);
    return { ok: true, m: [], tel: tel };   // tel : clé du QR à montrer en attente (vide : masqué sur cet appareil)
  }
  const ref = props_().getProperty('TEL_C'); if (!ref || String(req.c || '') !== ref) { Utilities.sleep(900); return { ok: false, error: 'lien' }; }
  if (req.op === 'liste') return { ok: true, l: ouverts().map(x => ({ b: x.b, n: x.n, cub: x.cub })) };
  const m = req.m || {}, t = JSON.stringify(m); if (req.op !== 'dire' || !b || !propre(m.id) || t.length > 20000) return { ok: false, error: 'message' };
  c.put('ptm_' + b + '_' + Math.floor(Math.random() * 6), t, 10);   // 10 s : une photo ne part jamais longtemps après le toucher
  for (const fin = Date.now() + 11000; Date.now() < fin;) { const r = c.get('ptr_' + m.id); if (r) return { ok: true, r: JSON.parse(r) }; Utilities.sleep(300); }
  return { ok: false, error: 'attente' };
}
/* événements à venir (aujourd'hui compris) où le photobooth est prévu, du plus proche au plus lointain */
function boothAVenir_() {
  let idx = {}; try { idx = JSON.parse(props_().getProperty('ESPACE_IDX') || '{}'); } catch (e) {}
  const jour = Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyy-MM-dd');
  return Object.keys(idx).filter(a => idx[a].d && idx[a].d >= jour && idx[a].s !== 'perdu' && pbOn_(a)).map(a => ({ id: a, t: idx[a].t, d: idx[a].d })).sort((x, y) => x.d.localeCompare(y.d));
}
function evtNow_() {
  const best = evtEnCours_();
  if (!best) return { ok: false, error: 'aucun' };
  const lk = livreKey_(best.a); return lk ? { ok: true, album: best.a, k: lk } : { ok: false, error: 'aucun' };
}

/* ------------------------------------------------------------------ */
/* Livre d'or audio : messages vocaux des invités et message d'accueil, dans le dossier « Audio » de l'album (créé au besoin) */
const AUDIO_RX = /^(audio|sons?|messages?|livre d.or)$/i, OGM_RX = /\bOGM\b|annonce|accueil/i;
function audioFolder_(album, create) {
  // dossier du livre d'or audio : parmi les dossiers au nom évocateur (« Audio », « Livre d'or »…), celui qui contient déjà des sons ;
  // sinon un dossier sans photos (un dossier « Livre d'or » peut contenir les photos du livre d'or papier)
  const it = DriveApp.getFolderById(album).getFolders(), cand = [];
  while (it.hasNext()) { const f = it.next(), n = f.getName(), lab = (n.match(/\(([^)]+)\)\s*$/) || [, n])[1].trim(); if (AUDIO_RX.test(lab) || AUDIO_RX.test(n.trim())) cand.push(f); }
  const has = (f, t) => f.searchFiles("mimeType contains '" + t + "/' and trashed = false").hasNext();
  const best = cand.find(f => has(f, 'audio')) || cand.find(f => !has(f, 'image'));
  if (best) return best;
  return create ? DriveApp.getFolderById(album).createFolder('Audio') : null;
}
/* transcription d'un message (fichier _livredor.json du dossier audio, rempli par la transcription automatique ou « ✎ Corriger ») */
function loText_(album, id) {
  try { const fo = audioFolder_(album, false); if (!fo) return ''; const it = fo.getFilesByName('_livredor.json'); if (!it.hasNext()) return '';
    const d = JSON.parse(it.next().getBlob().getDataAsString()); return String(((d.items || {})[id] || {}).t || ''); } catch (e) { return ''; }
}
/* 💌 le message d'accueil (OGM) est celui des personnes fêtées : signé de leurs prénoms (champ « Prénoms » de la fiche, sinon le titre) */
function ogmQui_(album) { const f = (espData_(album) || {}).fiche || {}; return String(f.prenoms || f.titre || '').replace(/\s+/g, ' ').trim().slice(0, 80); }
function ogmFile_(album) {
  const fo = audioFolder_(album, false); if (!fo) return null;
  const it = fo.getFiles(); while (it.hasNext()) { const f = it.next(); if (OGM_RX.test(f.getName())) return f; } return null;
}
function audioBlob_(req) {
  const mime = String(req.mime || '').split(';')[0];
  if (!/^audio\/(mp4|x-m4a|aac|mpeg|webm|ogg|wav|x-wav)$/i.test(mime)) return { error: 'type' };
  const bytes = Utilities.base64Decode(String(req.data || ''));
  if (!bytes.length || bytes.length > 25e6) return { error: 'taille' };
  const ext = /mp4|m4a|aac/.test(mime) ? 'm4a' : /webm/.test(mime) ? 'webm' : /ogg/.test(mime) ? 'ogg' : /wav/.test(mime) ? 'wav' : 'mp3';
  return { bytes: bytes, mime: mime, ext: ext };
}
function guestAudio_(album, req) {
  const who = String(req.who || '').replace(/[\/\\:*?"<>|()]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (who.length < 2) return { ok: false, error: 'nom' };
  const b = audioBlob_(req); if (b.error) return { ok: false, error: b.error };
  let fo; { const lk = LockService.getScriptLock(); lk.waitLock(25000); try { fo = audioFolder_(album, true); } finally { lk.releaseLock(); } }
  const h = Utilities.formatDate(new Date(), 'Europe/Paris', "HH'h'mm");
  let name = who + ' (' + h + ').' + b.ext, n = 2; while (fo.getFilesByName(name).hasNext()) name = who + ' (' + h + ' ' + (n++) + ').' + b.ext;
  const f = fo.createFile(Utilities.newBlob(b.bytes, b.mime, name));
  f.setDescription(JSON.stringify({ invite: who, le: stamp_(), duree: +req.dur || 0, prive: req.prive === true }));   // public par défaut ; privé si l'invité le choisit
  return { ok: true, id: f.getId(), name: name };
}
function ogmPut_(album, req, role) {
  const b = audioBlob_(req); if (b.error) return { ok: false, error: b.error };
  const lk = LockService.getScriptLock(); lk.waitLock(25000);
  try {
    const fo = audioFolder_(album, true), hist = histFolder_(album), it = fo.getFiles();
    while (it.hasNext()) { const f = it.next(); if (OGM_RX.test(f.getName())) f.moveTo(hist); }   // l'ancien message d'accueil reste récupérable
    // « OGM.MP3 » (MPEG-2 Layer II, 16 kHz, mono, 80 kb/s, préparé dans le navigateur) : nom et format exacts attendus par le téléphone livre d'or
    const f = fo.createFile(Utilities.newBlob(b.bytes, b.mime, req.ogm && b.ext === 'mp3' ? 'OGM.MP3' : '000 - Message d\'accueil.' + b.ext));
    f.setDescription(JSON.stringify({ par: role === 'admin' ? 'Alexis' : 'Client', le: stamp_() }));
    return { ok: true, id: f.getId(), name: f.getName() };
  } finally { lk.releaseLock(); }
}

/* ------------------------------------------------------------------ */
/* Cœurs ♥ : _apercus/_likes.json = { u: { cléNom: { n: 'Nom', ids: [...] } } } */
const LIKES = '_likes.json';
/* 🕘 fil d'activité de la galerie : _apercus/_activite.json [{ t (ms), a, id, par, r, x }] — cœurs, Best of, commentaires retirés, masquage, défis ;
   toujours appelé sous le verrou du script. À la lecture, complété par le journal des retouches (_historique) et les commentaires (qui ont leur date). */
const ACT = '_activite.json';
function actFile_(album, create) { const a = DriveApp.getFolderById(album).getFoldersByName('_apercus'); const fo = a.hasNext() ? a.next() : (create ? subFolder_(album, '_apercus') : null); if (!fo) return null; const it = fo.getFilesByName(ACT); return it.hasNext() ? it.next() : (create ? fo.createFile(ACT, '[]', 'application/json') : null); }
function actQui_(role, req) { return role === 'admin' ? 'Alexis' : (String(req.who || '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Les clients'); }
function act_(album, e) {
  try { const f = actFile_(album, true); let L = []; try { L = JSON.parse(f.getBlob().getDataAsString()) || []; } catch (x) {}
    [].concat(e).forEach(x => L.push(Object.assign({ t: Date.now() }, x))); f.setContent(JSON.stringify(L.slice(-3000))); } catch (err) { console.warn('activite', err); }
}
const ACT_PUB = { like: 1, unlike: 1, best: 1, unbest: 1, swap: 1, com: 1, win: 1, unwin: 1 }, ACT_PUBJ = { 'retouche': 1, 'retouche invité gardée': 1, 'couverture choisie': 1 };
/* [decided 28/12] ce qu'Alexis fait (mot de passe admin, ou au nom « Alexis ») n'apparaît que pour lui */
const actAlexis_ = e => e.r === 'admin' || /^alexis$/i.test(String(e.par || '').trim());
function actGet_(album, role) {
  const full = !!role;
  const out = [], pd = s => { try { return Utilities.parseDate(String(s), 'Europe/Paris', "yyyy-MM-dd HH'h'mm'm'ss").getTime(); } catch (e) { return 0; } };
  const f = actFile_(album, false); if (f) try { (JSON.parse(f.getBlob().getDataAsString()) || []).forEach(e => out.push(e)); } catch (e) {}
  journal_(album).forEach(j => { const t = pd(j.le); if (t) out.push({ t: t, a: 'j', j: j.action, id: j.newId || j.histId || '', nm: j.newName || j.name || '', par: j.par || '', r: j.role || '', x: j.ops || '', n: j.n || 0 }); });
  const c = comData_(album).c; Object.keys(c).forEach(id => (c[id] || []).forEach(m => { const t = pd(m.le); if (t) out.push(Object.assign({ t: t, a: 'com', id: id, par: m.n, x: m.t }, m.adm ? { r: 'admin' } : {})); }));
  out.sort((a, b) => b.t - a.t);
  const L = (role === 'admin' ? out : out.filter(e => !actAlexis_(e))).filter(e => full || (e.a === 'j' ? ACT_PUBJ[e.j] : ACT_PUB[e.a])).map(e => full || e.a !== 'j' ? e : Object.assign({}, e, { x: '' }));
  return { ok: true, list: L.slice(0, 1500) };
}
const likeKey_ = n => String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/* 💬 commentaires des visiteurs sur les photos (au nom de la personne, comme les cœurs) : _apercus/_commentaires.json { c: { id: [{ n, t, le }] } } */
const COMS = '_commentaires.json';
function comFile_(album, create) { const a = DriveApp.getFolderById(album).getFoldersByName('_apercus'); const fo = a.hasNext() ? a.next() : (create ? subFolder_(album, '_apercus') : null); if (!fo) return null; const it = fo.getFilesByName(COMS); return it.hasNext() ? it.next() : (create ? fo.createFile(COMS, '{"c":{}}', 'application/json') : null); }
function comData_(album) { const c = CacheService.getScriptCache(), hit = c.get('cm_' + album); if (hit) return JSON.parse(hit); const f = comFile_(album, false); let d = { c: {} }; try { if (f) d = JSON.parse(f.getBlob().getDataAsString()); } catch (e) {} try { c.put('cm_' + album, JSON.stringify(d), 120); } catch (e) {} return d; }
function comCounts_(album) { const d = comData_(album), o = {}; Object.keys(d.c).forEach(k => { if (d.c[k].length) o[k] = d.c[k].length; }); return o; }
function com_(album, req) {
  const n = String(req.name || '').replace(/\s+/g, ' ').trim().slice(0, 60), t = String(req.txt || '').trim().slice(0, 500), id = String(req.id || '');
  if (n.length < 2) return { ok: false, error: 'nom' }; if (t.length < 1) return { ok: false, error: 'message' }; if (!/^[\w-]{10,}$/.test(id)) return { ok: false, error: 'fichier' };
  CacheService.getScriptCache().remove('cm_' + album); const f = comFile_(album, true), d = comData_(album);
  (d.c[id] = d.c[id] || []).push(Object.assign({ n: n, t: t, le: stamp_() }, role_(album, String(req.pw || '')) === 'admin' ? { adm: 1 } : {})); d.c[id] = d.c[id].slice(-100);
  f.setContent(JSON.stringify(d)); CacheService.getScriptCache().remove('cm_' + album);
  return { ok: true, list: d.c[id].map((x, i) => Object.assign({ i: i }, x)), count: d.c[id].length };
}
function comDel_(album, req) {   // retirer un commentaire : Alexis (mot de passe admin) ou son auteur (même nom)
  const id = String(req.id || ''), i = +req.i, admin = String(req.pw || '') === props_().getProperty('ADMIN_PW');
  CacheService.getScriptCache().remove('cm_' + album); const f = comFile_(album, false), d = comData_(album), L = d.c[id] || [];
  if (!f || !L[i]) return { ok: false, error: 'introuvable' };
  if (!admin && likeKey_(L[i].n) !== likeKey_(String(req.name || ''))) return { ok: false, error: 'auteur' };
  act_(album, { a: 'comdel', id: id, par: admin ? 'Alexis' : L[i].n, x: L[i].n + ' : ' + String(L[i].t).slice(0, 120) });
  L.splice(i, 1); if (!L.length) delete d.c[id]; f.setContent(JSON.stringify(d)); CacheService.getScriptCache().remove('cm_' + album);
  return { ok: true, list: (d.c[id] || []).map((x, k) => Object.assign({ i: k }, x)), count: (d.c[id] || []).length };
}
function likesFile_(album, create) { const a = DriveApp.getFolderById(album).getFoldersByName('_apercus'); const fo = a.hasNext() ? a.next() : (create ? subFolder_(album, '_apercus') : null); if (!fo) return null; const it = fo.getFilesByName(LIKES); return it.hasNext() ? it.next() : (create ? fo.createFile(LIKES, '{"u":{}}', 'application/json') : null); }
function likesData_(album) { const f = likesFile_(album, false); try { return f ? JSON.parse(f.getBlob().getDataAsString()) : { u: {} }; } catch (e) { return { u: {} }; } }
function likes_(album, name) {
  const d = likesData_(album), counts = {}; Object.keys(d.u).forEach(k => d.u[k].ids.forEach(id => counts[id] = (counts[id] || 0) + 1));
  const me = d.u[likeKey_(name)]; return { ok: true, counts: counts, mine: me ? me.ids : [] };
}
function like_(album, name, id, on, adm) {
  const k = likeKey_(name); if (k.length < 2) return { ok: false, error: 'nom' };
  if (!/^[\w-]{10,}$/.test(id)) return { ok: false, error: 'fichier' };
  const f = likesFile_(album, true), d = likesData_(album);
  const u = d.u[k] = d.u[k] || { n: name.trim().slice(0, 60), ids: [] };
  u.ids = u.ids.filter(x => x !== id); if (on) u.ids.push(id);
  if (!u.ids.length) delete d.u[k];
  f.setContent(JSON.stringify(d));
  act_(album, Object.assign({ a: on ? 'like' : 'unlike', id: id, par: u.n }, adm ? { r: 'admin' } : {}));
  let n = 0; Object.keys(d.u).forEach(x => { if (d.u[x].ids.indexOf(id) >= 0) n++; });
  return { ok: true, id: id, count: n, on: on };
}

/** Validité gardée dans la description du dossier de l'album (lisible par la page sans mot de passe). */
function setExp_(album, date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: 'date' };
  const root = DriveApp.getFolderById(album), d = root.getDescription() || '', line = 'Validité : ' + date;
  root.setDescription(/validit[ée]\s*:\s*\d{4}-\d{2}-\d{2}/i.test(d) ? d.replace(/validit[ée]\s*:\s*\d{4}-\d{2}-\d{2}/i, line) : (d ? d + '\n' : '') + line);
  log_(album, { le: stamp_(), par: 'Alexis', role: 'admin', action: 'validité de l\'album', name: date });
  return { ok: true, date: date };
}
function setCover_(album, fileId) {
  const f = inAlbum_(fileId, album); if (!f) return { ok: false, error: 'hors album' };
  if (!/^image\//.test(f.getMimeType())) return { ok: false, error: 'pas une photo' };
  const root = DriveApp.getFolderById(album), it = root.getFilesByType(MimeType.SHORTCUT);
  while (it.hasNext()) { const s = it.next(); const t = s.getTargetId(); if (!t) continue;
    try { if (/^image\//.test(DriveApp.getFileById(t).getMimeType())) s.setTrashed(true); } catch (e) {} }
  const sc = root.createShortcut(fileId); sc.setName('Couverture');
  log_(album, { le: stamp_(), par: 'Alexis', role: 'admin', action: 'couverture choisie', name: f.getName() });
  return { ok: true, coverId: fileId };
}

/** Négatifs rejetés par le tri : déplacés dans le sous-dossier « Rejetés » du dossier des négatifs
    (l'album n'affiche que les fichiers posés directement dans Négatifs), ou remis à leur place (back). */
const REJ_NAME = 'Rejetés';
function rawMove_(album, req) {
  const fid = String(req.folder || '');
  if (!/^[\w-]{10,}$/.test(fid)) return { ok: false, error: 'dossier' };
  const folder = DriveApp.getFolderById(fid);
  let inA = false; const ps = folder.getParents(); while (ps.hasNext()) if (ps.next().getId() === album) inA = true;
  if (!inA || !/n[ée]gatif|raw|cr[23w]?\b/i.test(folder.getName())) return { ok: false, error: 'pas le dossier des négatifs' };
  const it = folder.getFoldersByName(REJ_NAME), rej = it.hasNext() ? it.next() : folder.createFolder(REJ_NAME);
  const t0 = Date.now(), moved = [], at = stamp_();
  if (req.back && req.ids) {   // remettre seulement certains négatifs
    for (const id of req.ids.map(String).slice(0, 80)) { if (Date.now() - t0 > 25000) break;
      try { const f = DriveApp.getFileById(id), pp = f.getParents(); let ok = false; while (pp.hasNext()) if (pp.next().getId() === rej.getId()) ok = true;
        if (ok) { f.moveTo(folder); moved.push(id); } } catch (e) {} }
    if (moved.length) log_(album, { le: at, par: 'Alexis', role: 'admin', action: 'négatifs rejetés remis', n: moved.length, folder: folder.getName() });
    return { ok: true, moved: moved, more: false };
  }
  if (req.back) {
    const fs = rej.getFiles();
    while (fs.hasNext() && Date.now() - t0 < 25000) { const f = fs.next(); f.moveTo(folder); moved.push(f.getId()); }
    const more = fs.hasNext();
    if (moved.length) log_(album, { le: at, par: 'Alexis', role: 'admin', action: 'négatifs rejetés remis', n: moved.length, folder: folder.getName() });
    return { ok: true, moved: moved, more: more };
  }
  const ids = (req.ids || []).map(String).filter(id => /^[\w-]{10,}$/.test(id)).slice(0, 80);
  for (const id of ids) {
    if (Date.now() - t0 > 25000) break;
    try {
      const f = DriveApp.getFileById(id), pp = f.getParents(); let ok = false;
      while (pp.hasNext()) if (pp.next().getId() === fid) ok = true;
      if (!ok) continue;
      f.moveTo(rej); moved.push(id);
    } catch (e) { console.warn('rawmove', id, e); }
  }
  if (moved.length) log_(album, { le: at, par: 'Alexis', role: 'admin', action: 'négatifs rejetés rangés', n: moved.length, folder: folder.getName() + '/' + REJ_NAME });
  return { ok: true, moved: moved, rejId: rej.getId() };
}

function delete_(album, role, req) {
  const ids = [String(req.fileId || '')].concat(req.twinId ? [String(req.twinId)] : []);  // photo (+ sa jumelle N&B/couleur), vidéo (+ sa version web), message audio, négatif…
  const who = String(req.who || (role === 'admin' ? 'Alexis' : 'Client')).slice(0, 60), out = [];
  for (const id of ids) {
    if (!/^[\w-]{10,}$/.test(id)) return { ok: false, error: 'fichier' };
    const f = inAlbum_(id, album); if (!f) return { ok: false, error: 'hors album' };
    const folder = f.getParents().next(), fname = folder.getName();
    if (fname === HIST_NAME || fname === BEST_NAME || fname === '_apercus') return { ok: false, error: 'dossier' };
  }
  ids.forEach(id => {
    const f = DriveApp.getFileById(id), folder = f.getParents().next(), name = f.getName(), at = stamp_(), avant = f.getDescription() || '';
    repoint_(album, id, null, name);
    f.moveTo((RAW_FILE.test(name) && rawSub_(album, HIST_NAME)) || histFolder_(album)); f.setName(at + ' — ' + name);
    f.setDescription(JSON.stringify({ name: name, folder: folder.getId(), supprimee: true, le: at, avant: avant }));
    log_(album, { le: at, par: who, role: role, action: 'suppression', name: name, folder: folder.getName(), histId: id });
    out.push(id);
  });
  return { ok: true, deleted: out, ...state_(album) };
}

/** Contenu d'un fichier de l'album en base64 (max ~40 Mo). */
/** Début d'un fichier (aperçu JPEG intégré aux RAW), quand Drive refuse le téléchargement direct. */
function head_(album, req, role) {
  const ids = (req.fileIds || [req.fileId]).map(String).slice(0, 4);
  const n = Math.min(Math.max(+req.n || 655360, 1024), 3 * 1024 * 1024), items = [];
  for (const id of ids) {
    try {
      if (!/^[\w-]{10,}$/.test(id)) throw new Error('fichier');
      const f = lisible_(id, album, role); if (!f) throw new Error('hors album');
      items.push({ id: id, b64: Utilities.base64Encode(bytes_(id, 0, Math.min(n, f.getSize()))) });
    } catch (e) { items.push({ id: id, error: String(e && e.message || e) }); }
  }
  return { ok: true, items: items };
}

function file_(album, id, role) {
  if (!/^[\w-]{10,}$/.test(id)) return { ok: false, error: 'fichier' };
  const f = lisible_(id, album, role); if (!f) return { ok: false, error: 'hors album' };
  if (f.getSize() > 40 * 1024 * 1024) return { ok: false, error: 'trop gros' };
  const b = f.getBlob();
  return { ok: true, name: f.getName(), mime: b.getContentType(), b64: Utilities.base64Encode(b.getBytes()) };
}

/* ---- 🔒 Négatifs fermés au public ----
   Le dossier « Négatifs » n'est plus partagé par le lien de l'album. Ses sous-dossiers « _apercus » (aperçus JPEG) et « _historique »
   (négatifs supprimés) suivent le même partage. L'album les affiche en passant par ces fonctions, après vérification du mot de passe. */
const RAW_FILE = /\.(cr3|cr2|crw|nef|nrw|arw|dng|raf|orf|rw2|pef|srw)$/i;
function rawFolder_(album) {
  const fs = DriveApp.getFolderById(album).getFolders();
  while (fs.hasNext()) { const f = fs.next(), n = f.getName(); if (!/^_/.test(n) && /n[ée]gatif|raw|cr[23w]?\b/i.test(n.normalize('NFC'))) return f; }
  return null;
}
/** Sous-dossier réservé du dossier Négatifs (null si l'album n'en a pas : tout reste comme avant). */
/* lecture seule : fichier de l'album, ou négatif rangé dans un sous-dossier de Négatifs */
function lisible_(id, album, role) {
  const f = inAlbum_(id, album); if (f) { if (role !== 'admin') { const ps = f.getParents(); if (ps.hasNext() && ps.next().getName() === HIST_NAME) return null; } return f; }   // anciennes versions : Alexis seul
  const g = DriveApp.getFileById(id), r = RAW_FILE.test(g.getName()) ? rawFolder_(album) : null; if (!r) return null;
  const ps = g.getParents(); while (ps.hasNext()) { const gs = ps.next().getParents(); while (gs.hasNext()) if (gs.next().getId() === r.getId()) return g; }
  return null;
}
function rawSub_(album, name) { const r = rawFolder_(album); if (!r) return null; const it = r.getFoldersByName(name); return it.hasNext() ? it.next() : null; }
function driveAll_(id, champs) {
  const out = [], tok = ScriptApp.getOAuthToken(); let pt = '';
  do { const u = 'https://www.googleapis.com/drive/v3/files?pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true&q=' + encodeURIComponent("'" + id + "' in parents and trashed = false")
      + '&fields=' + encodeURIComponent('nextPageToken,files(' + champs + ')') + (pt ? '&pageToken=' + pt : '');
    const r = UrlFetchApp.fetch(u, { headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true }), j = JSON.parse(r.getContentText()); if (j.error) throw new Error(j.error.message);
    pt = j.nextPageToken || ''; (j.files || []).forEach(f => out.push(f)); } while (pt);
  return out;
}
function raws_(album) {
  const r = rawFolder_(album); if (!r) return { ok: true, dir: null };
  const files = driveAll_(r.getId(), 'id,name,mimeType,version,createdTime,description,imageMediaMetadata(width,height,rotation,time),hasThumbnail,size').filter(f => f.mimeType !== 'application/vnd.google-apps.folder');
  const ap = rawSub_(album, '_apercus'), th = ap ? driveAll_(ap.getId(), 'id,name,imageMediaMetadata(width,height)').map(f => { const m = f.name.match(/^([\w-]{10,})\.jpg$/), i = f.imageMediaMetadata || {}; return m ? [m[1], f.id, i.width || 0, i.height || 0] : null; }).filter(Boolean) : [];
  /* négatifs mis de côté (sous-dossier « Rejetés »…) : seulement pour retrouver l'original d'une photo gardée */
  const rej = []; const it = r.getFolders(); while (it.hasNext()) { const d = it.next(); if (!/^_/.test(d.getName())) driveAll_(d.getId(), 'id,name,mimeType,size,imageMediaMetadata(width,height,rotation,time)').forEach(f => { if (RAW_FILE.test(f.name)) rej.push(f); }); }
  return { ok: true, dir: { id: r.getId(), name: r.getName(), desc: r.getDescription() || '' }, files: files, th: th, rej: rej };
}
/** Aperçus JPEG (8 à la fois), seulement ceux du dossier réservé de cet album. */
function rawTh_(album, ids) {
  const ap = rawSub_(album, '_apercus'); if (!ap) return { ok: false, error: 'dossier' };
  const cle = ap.getId(), items = [];
  ids.map(String).filter(id => /^[\w-]{10,}$/.test(id)).slice(0, 8).forEach(id => {
    try { const f = DriveApp.getFileById(id), ps = f.getParents(); if (!ps.hasNext() || ps.next().getId() !== cle) throw new Error('hors album'); items.push({ id: id, b64: Utilities.base64Encode(f.getBlob().getBytes()) }); }
    catch (e) { items.push({ id: id, error: String(e && e.message || e).slice(0, 80) }); } });
  return { ok: true, items: items };
}
/* UrlFetch refuse les négatifs (« Erreur inattendue », avec ou sans Range) : lecture par DriveApp */
function bytes_(id, off, len) { const b = DriveApp.getFileById(id).getBlob().getBytes(); return off || b.length > len ? b.slice(off, off + len) : b; }
/** Un morceau d'un fichier de l'album (8 Mo au plus) : les gros négatifs se téléchargent en plusieurs morceaux. */
function part_(album, req, role) {
  const id = String(req.fileId || ''); if (!/^[\w-]{10,}$/.test(id)) return { ok: false, error: 'fichier' };
  const f = lisible_(id, album, role); if (!f) return { ok: false, error: 'hors album' };
  const t = f.getSize(), off = Math.max(0, Math.floor(+req.off || 0)), n = Math.min(Math.max(1, Math.floor(+req.n || 0)), 8 * 1024 * 1024, t - off);
  if (n <= 0) return { ok: false, error: 'position' };
  return { ok: true, total: t, b64: Utilities.base64Encode(bytes_(id, off, n)) };
}
/** Range les aperçus de négatifs et les négatifs supprimés dans le dossier Négatifs. Rien n'est effacé ; à rappeler tant que reste > 0. */
function rawPrive_(album) {
  const r = rawFolder_(album); if (!r) return { ok: false, error: 'pas de dossier Négatifs' };
  const t0 = Date.now(), tok = ScriptApp.getOAuthToken(), sous = n => rawSub_(album, n) || r.createFolder(n), root = DriveApp.getFolderById(album); let n = 0, ko = 0, reste = 0;
  [['_apercus', x => /^[\w-]{25,}\.jpg$/.test(x)], [HIST_NAME, x => RAW_FILE.test(x)]].forEach(c => {
    const it = root.getFoldersByName(c[0]); if (!it.hasNext()) return; const src = it.next().getId(), dst = sous(c[0]).getId(), L = driveAll_(src, 'id,name').filter(f => c[1](f.name)); let i = 0;
    for (; i < L.length && Date.now() - t0 < 14000; i += 40)
      UrlFetchApp.fetchAll(L.slice(i, i + 40).map(f => ({ url: 'https://www.googleapis.com/drive/v3/files/' + f.id + '?supportsAllDrives=true&fields=id&addParents=' + dst + '&removeParents=' + src, method: 'patch', contentType: 'application/json', payload: '{}', headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true })))
        .forEach(x => { if (x.getResponseCode() === 200) n++; else ko++; });
    reste += Math.max(0, L.length - i); });
  return { ok: true, n: n, ko: ko, reste: reste + ko };
}

/** Restaure une version de l'historique (la version actuelle est elle-même sauvegardée). */
function restore_(album, histId, who, attendu) {
  if (!/^[\w-]{10,}$/.test(histId)) return { ok: false, error: 'fichier' };
  const hf = DriveApp.getFileById(histId);
  const pf = hf.getParents().next(), rh = rawSub_(album, HIST_NAME); if (pf.getName() !== HIST_NAME || (pf.getParents().next().getId() !== album && !(rh && rh.getId() === pf.getId()))) return { ok: false, error: 'hors historique' };
  let meta = {}; try { meta = JSON.parse(hf.getDescription() || '{}'); } catch (e) {}
  if (!meta.name || !meta.folder) return { ok: false, error: 'version inconnue' };
  const folder = DriveApp.getFolderById(meta.folder);
  /* annulation d'un collage : seulement si la version collée est toujours en place (sinon quelqu'un l'a retouchée depuis) */
  if (attendu) { let a = null; try { a = inAlbum_(attendu, album); } catch (e) {} if (!a || a.getParents().next().getId() !== folder.getId()) return { ok: false, error: 'modifiee' }; }
  const cur = attendu ? (f => { let n = 0; return { hasNext: () => !n, next: () => { n = 1; return f; } }; })(DriveApp.getFileById(attendu)) : folder.getFilesByName(meta.name);
  const blob = hf.getBlob();
  let res;
  if (cur.hasNext()) {
    const r = replaceFile_(album, cur.next(), blob, { who: who || 'Alexis', role: 'admin', ops: 'restauration de la version du ' + meta.le, desc: meta.avant });
    res = r.nf; log_(album, { le: r.at, par: who || 'Alexis', role: 'admin', action: 'restauration', name: meta.name, folder: folder.getName(), histId: r.histId, newId: r.nf.getId(), depuis: histId, ops: 'version du ' + meta.le });
  } else {
    res = neuf_(album, folder, blob.setName(meta.name), meta.avant !== undefined ? meta.avant : '');
    log_(album, { le: stamp_(), par: who || 'Alexis', role: 'admin', action: 'restauration', name: meta.name, folder: folder.getName(), newId: res.getId(), depuis: histId });
  }
  return { ok: true, id: res.getId(), ...state_(album) };
}

/** À lancer une fois depuis l'éditeur pour accorder les autorisations Drive. */
function autoriser() {
  DriveApp.getRootFolder();
  Logger.log('Autorisations OK. ADMIN_PW défini : ' + !!props_().getProperty('ADMIN_PW'));
}

/** À lancer une fois depuis l'éditeur (bouton Exécuter) pour autoriser l'envoi des vidéos des invités vers Drive. */
function autoriserEnvoiVideos() {
  UrlFetchApp.fetch('https://www.googleapis.com/discovery/v1/apis', { muteHttpExceptions: true });
  Logger.log('Autorisation OK');
}


/* ======================= 🖨️ PDF des étiquettes / cartes (repris du script des trames) =======================
   Même dessin que le menu « 🖨️ Générer le PDF des étiquettes » de la trame binômes : copie du modèle Slides 6x4,
   une diapositive par étiquette, export PDF. Rangé à côté du Sheet du client (ou dans « Copies des clients »),
   chaque génération est gardée (v1, v2…) et listée dans l'espace. Nécessite le service avancé « Google Slides API ». */
const BIN_MODELE = '1_n53oVXu2fvMNQvbujY9OA97gl5uYAKrjUz2Vyoz0rQ';   // « Modèle étiquettes binômes 6x4 »
const BIN_PAGE = { w: 432, h: 288 };   // 6 x 4 pouces (DNP DS620 en 4x6, tirage photo 10x15)
const BIN_COULEURS = {
  'Bande dessinée': [0.95, 0.55, 0.10], 'Cinéma': [0.80, 0.15, 0.20], 'Dessin animé': [0.15, 0.60, 0.85],
  'Histoire': [0.45, 0.35, 0.25], 'Humoristes': [0.93, 0.70, 0.05], 'Jeux vidéo': [0.45, 0.20, 0.75],
  'Littérature': [0.20, 0.50, 0.35], 'Musique': [0.90, 0.30, 0.60], 'Mythologie': [0.30, 0.30, 0.60],
  'Politique': [0.40, 0.40, 0.40], 'Série TV': [0.10, 0.45, 0.55] };

function jeuPdf_(album, role, g, par) {
  if (g === 'm12') return M12.pdf(album, role, par);
  if (g !== 'bin') return { ok: false, error: 'PDF pas encore disponible pour ce jeu' };
  if (typeof Slides === 'undefined') return { ok: false, error: 'service Google Slides à activer dans le script' };
  const d = espData_(album), J = d && d.jeux && d.jeux.bin; if (!J) return { ok: false, error: 'Aucun choix enregistré pour ce jeu' };
  const C = jeuCat_(), byId = {}; (C.bin || []).forEach(x => byId[x.id] = x);
  const sel = (J.on || []).map(id => byId[id]).filter(Boolean)
    .map(x => ({ categorie: x.cat, titre: x.nom, public: J.sep === false ? 'Tous' : x.pub, id: x.id, persos: x.m }));
  (J.duos || []).map(binDuo_).filter(x => x.m.length > 1)
    .forEach((x, i) => sel.push({ categorie: 'Personnalisé', titre: x.nom, public: 'Tous', id: 900 + i, persos: x.m }));
  if (!sel.length) return { ok: false, error: 'Aucun groupe choisi' };
  sel.sort((a, b) => (a.public === 'Enfant' ? 0 : 1) - (b.public === 'Enfant' ? 0 : 1));   // enfants d'abord, puis adultes
  const etiq = []; sel.forEach(gr => gr.persos.forEach(p => etiq.push({ g: gr, p: p })));

  const f = d.fiche || {}, titreEvt = String(J.titre || '').trim();   // vide = pas de titre imprimé (étiquettes réutilisables)
  let dossier = null;
  if (J.sid) { try { const it = DriveApp.getFileById(J.sid).getParents(); if (it.hasNext()) dossier = it.next(); } catch (e) {} }
  if (!dossier) dossier = DriveApp.getFolderById(DOSSIER_JEUX);
  const v = (J.pdfs || []).reduce((m, x) => Math.max(m, x.v || 0), 0) + 1;
  const nom = 'Étiquettes binômes - ' + [f.date, f.titre].filter(String).join(' ') + ' - v' + v + ' - ' + Utilities.formatDate(new Date(), 'Europe/Paris', "yyyy-MM-dd HH'h'mm");

  const slides = DriveApp.getFileById(BIN_MODELE).makeCopy(nom, dossier), presId = slides.getId();
  const pres = Slides.Presentations.get(presId), anciennes = (pres.slides || []).map(x => x.objectId);
  const layout = (pres.layouts || []).find(l => l.layoutProperties && l.layoutProperties.name === 'BLANK') || (pres.layouts || [])[0];
  const refLayout = layout ? { layoutId: layout.objectId } : { predefinedLayout: 'BLANK' };
  for (let i = 0; i < etiq.length; i += 12) {   // une diapositive par étiquette, par paquets de 12
    const reqs = [];
    etiq.slice(i, i + 12).forEach((e, k) => binEtiquette_(reqs, i + k, e.g, e.p, titreEvt, refLayout));
    if (i === 0) anciennes.forEach(id => reqs.push({ deleteObject: { objectId: id } }));
    Slides.Presentations.batchUpdate({ requests: reqs }, presId);
  }
  const pdf = dossier.createFile(DriveApp.getFileById(presId).getAs(MimeType.PDF)).setName(nom + '.pdf');
  try { pdf.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}   // le client et ses proches l'ouvrent depuis l'espace

  const lk = LockService.getScriptLock(); lk.waitLock(25000);
  try {
    const dd = espData_(album), JJ = dd.jeux.bin, ver = { v: v, pdf: pdf.getId(), slides: presId, nom: nom, nb: etiq.length, groupes: sel.length, le: stamp_(), par: par };
    JJ.pdfs = (JJ.pdfs || []).concat([ver]);
    dd.hist.push({ le: stamp_(), par: par, champ: 'jeu.bin.pdf', avant: '', apres: 'PDF v' + v + ' : ' + etiq.length + ' étiquettes' });
    espSave_(album, dd);
    return { ok: true, pdf: ver };
  } finally { lk.releaseLock(); }
}

/** Une étiquette (même mise en page que la trame : lisible imprimée en 4 par feuille 10x15). */
function binEtiquette_(reqs, i, g, perso, titreEvt, refLayout) {
  const page = 'page_' + i, id = suf => 'el_' + i + '_' + suf;
  const coul = BIN_COULEURS[g.categorie] || [0.35, 0.35, 0.35];
  const BLANC = [1, 1, 1], NOIR = [0.1, 0.1, 0.1], GRIS = [0.35, 0.35, 0.35], GRIS_CLAIR = [0.55, 0.55, 0.55];
  const M = 17, W = BIN_PAGE.w;   // marge de sécurité (≈ 6 mm) : l'impression sans bord rogne un peu
  reqs.push({ createSlide: { objectId: page, slideLayoutReference: refLayout } });
  binForme_(reqs, page, id('band'), 'RECTANGLE', 0, 0, W, 66);
  reqs.push({ updateShapeProperties: { objectId: id('band'), fields: 'shapeBackgroundFill.solidFill.color,outline.propertyState',
    shapeProperties: { shapeBackgroundFill: { solidFill: { color: binRgb_(coul) } }, outline: { propertyState: 'NOT_RENDERED' } } } });
  binTexte_(reqs, page, id('cat'), String(g.categorie).toUpperCase(), M - 4, 12, 290, 44, { taille: 22, gras: true, couleur: BLANC, align: 'START' });
  if (g.public === 'Enfant') {
    binForme_(reqs, page, id('badge'), 'ROUND_RECTANGLE', W - M - 104, 15, 104, 36);
    reqs.push({ updateShapeProperties: { objectId: id('badge'),
      fields: 'shapeBackgroundFill.solidFill.color,outline.propertyState,contentAlignment',
      shapeProperties: { shapeBackgroundFill: { solidFill: { color: binRgb_(BLANC) } }, contentAlignment: 'MIDDLE',
        outline: { propertyState: 'NOT_RENDERED' } } } });
    binStyle_(reqs, id('badge'), 'ENFANT', { taille: 15, gras: true, couleur: coul, align: 'CENTER' });
  }
  binTexte_(reqs, page, id('tues'), 'Tu es', M, 70, W - 2 * M, 24, { taille: 15, couleur: GRIS });
  binTexte_(reqs, page, id('nom'), perso, M - 6, 90, W - 2 * M + 12, 62, { taille: binTaille_(perso, 54, W - 2 * M - 10, 0.62), gras: true, couleur: NOIR });
  binTexte_(reqs, page, id('oeuvre'), String(g.titre), M - 6, 150, W - 2 * M + 12, 32, { taille: binTaille_(g.titre, 21, W - 2 * M - 10, 0.52), italique: true, gras: true, couleur: coul });
  const autres = g.persos.filter(x => x !== perso);
  reqs.push({ createLine: { objectId: id('trait'), lineCategory: 'STRAIGHT', elementProperties: { pageObjectId: page,
    size: { width: { magnitude: W - 2 * M - 40, unit: 'PT' }, height: { magnitude: 0, unit: 'PT' } },
    transform: { scaleX: 1, scaleY: 1, translateX: M + 20, translateY: 188, unit: 'PT' } } } });
  reqs.push({ updateLineProperties: { objectId: id('trait'), fields: 'lineFill.solidFill.color,weight',
    lineProperties: { lineFill: { solidFill: { color: binRgb_([0.75, 0.75, 0.75]) } }, weight: { magnitude: 1, unit: 'PT' } } } });
  const libelle = autres.length === 1 ? 'Retrouve ton binôme :' : 'Retrouve tes ' + autres.length + ' partenaires :';
  binTexte_(reqs, page, id('retr'), libelle, M, 191, W - 2 * M, 24, { taille: 14, couleur: GRIS });
  const liste = autres.join(' • ') || '—';
  const tl = liste.length <= 32 ? 21 : liste.length <= 48 ? 17 : liste.length <= 75 ? 14 : 12;
  binTexte_(reqs, page, id('part'), liste, M - 6, 213, W - 2 * M + 12, 50, { taille: tl, gras: true, couleur: NOIR, vAlign: 'TOP' });
  if (titreEvt) binTexte_(reqs, page, id('pied'), titreEvt, M - 8, BIN_PAGE.h - 26, 300, 20, { taille: 11, couleur: GRIS_CLAIR, align: 'START' });
  binTexte_(reqs, page, id('num'), '# ' + g.id, W - M - 132, BIN_PAGE.h - 28, 140, 24, { taille: 14, gras: true, couleur: GRIS, align: 'END' });
}
function binForme_(reqs, page, objectId, type, x, y, w, h) {
  reqs.push({ createShape: { objectId: objectId, shapeType: type, elementProperties: { pageObjectId: page,
    size: { width: { magnitude: w, unit: 'PT' }, height: { magnitude: h, unit: 'PT' } },
    transform: { scaleX: 1, scaleY: 1, translateX: x, translateY: y, unit: 'PT' } } } });
}
function binTexte_(reqs, page, objectId, txt, x, y, w, h, st) {
  binForme_(reqs, page, objectId, 'TEXT_BOX', x, y, w, h);
  reqs.push({ updateShapeProperties: { objectId: objectId, fields: 'contentAlignment', shapeProperties: { contentAlignment: st.vAlign || 'MIDDLE' } } });
  binStyle_(reqs, objectId, txt, st);
}
function binStyle_(reqs, objectId, txt, st) {
  reqs.push({ insertText: { objectId: objectId, text: String(txt) } });
  reqs.push({ updateTextStyle: { objectId: objectId, textRange: { type: 'ALL' }, fields: 'fontFamily,fontSize,bold,italic,foregroundColor',
    style: { fontFamily: 'Poppins', fontSize: { magnitude: st.taille, unit: 'PT' }, bold: !!st.gras, italic: !!st.italique,
      foregroundColor: { opaqueColor: binRgb_(st.couleur || [0, 0, 0]) } } } });
  reqs.push({ updateParagraphStyle: { objectId: objectId, textRange: { type: 'ALL' }, fields: 'alignment', style: { alignment: st.align || 'CENTER' } } });
}
/** Réduit la police pour qu'un texte tienne sur une ligne (estimation de la largeur moyenne des caractères). */
function binTaille_(txt, max, largeur, ratio) { const t = Math.floor(largeur / (String(txt).length * ratio)); return Math.max(12, Math.min(max, t)); }
function binRgb_(c) { return { rgbColor: { red: c[0], green: c[1], blue: c[2] } }; }

/* ================= 🖨️ Cartes du jeu des 12 mois depuis l'espace =================
   Repris tel quel du script de la trame (TRAME — Jeu des 12 mois, menu « Générer le PDF des cartes ») :
   mêmes cartes 6 x 4 pouces (mois, règle, gagnant, fiche animateur), mêmes thèmes. Seules les données viennent de l'espace :
   le calendrier choisi (jeux.m12.cal), les réglages (jeux.m12.reglages) et les cadeaux cochés. */
const M12 = (() => {
const PAGE = { w: 432, h: 288 };

const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

// Thème « Saisons » : une couleur par mois
const COULEURS_SAISONS = ['#3A86FF', '#E63973', '#2A9D8F', '#06A77D', '#E56BA0', '#F2A007',
  '#F77F00', '#E76F51', '#BC6C25', '#D9480F', '#8D5524', '#1D3557'];

// Autres thèmes : couleur principale (bandeau) et secondaire (filets, pied de carte)
const THEMES = {
  'Anniversaire': { c1: '#1B1B1B', c2: '#D4AF37' },
  'Disco': { c1: '#7B2CBF', c2: '#FF4FA3' },
  'Mariage': { c1: '#B76E79', c2: '#E8CFC0' },
  'Noël': { c1: '#B3001B', c2: '#1E6B3A' },
};

const GRIS = '#6B6B6B';
const NOIR = '#222222';
const BLANC = '#FFFFFF';

// ---------------------------------------------------------------- Menu
const EMOJIS = ['❄️', '💘', '🍀', '🐟', '🌸', '☀️', '🎆', '🏖️', '🍂', '🎃', '🍁', '🎄'];
const REGLE = "13 joueurs montent sur scène. À chaque mois, l'animateur annonce un objet à rapporter. Le dernier à revenir avec l'objet est éliminé : il fait le gage et écrit son prénom sur la carte du mois. Après les 12 mois, le 13e joueur encore en jeu gagne et repart avec son cadeau.";

function perso_(txt, fete) {
  if (!txt || !fete) return txt || '';
  const pluriel = /^(les|des|nos|mes)\s/i.test(fete);
  const sansArticle = fete.replace(/^les\s+/i, '');
  const voyelle = /^[aeiouyhàâéèêëîïôûAEIOUYHÉÈÊ]/.test(fete);
  let t = txt;
  if (pluriel) {
    t = t.replace(/à la personne fêtée/g, 'aux ' + sansArticle)
         .replace(/de la personne fêtée/g, 'des ' + sansArticle);
  } else {
    t = t.replace(/de la personne fêtée/g, (voyelle ? "d'" : 'de ') + fete);
  }
  return t.replace(/la personne fêtée/g, fete).replace(/La personne fêtée/g, fete.charAt(0).toUpperCase() + fete.slice(1));
}


function couleurs_(R, indexMois) {
  if (R.theme === 'Saisons') {
    const c1 = COULEURS_SAISONS[indexMois === undefined ? 11 : indexMois];
    return { c1, c2: eclaircir_(c1, 0.55) };
  }
  if (R.theme === 'Personnalisé') return { c1: hexOk_(R.c1, '#7B2CBF'), c2: hexOk_(R.c2, '#FFD60A') };
  return THEMES[R.theme] || THEMES['Disco'];
}

function hexOk_(h, def) { return /^#?[0-9a-fA-F]{6}$/.test(h) ? (h[0] === '#' ? h : '#' + h) : def; }

function rgb_(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return { red: ((n >> 16) & 255) / 255, green: ((n >> 8) & 255) / 255, blue: (n & 255) / 255 };
}

function eclaircir_(hex, t) {
  const c = rgb_(hex);
  const f = v => Math.round((v + (1 - v) * t) * 255).toString(16).padStart(2, '0');
  return '#' + f(c.red) + f(c.green) + f(c.blue);
}

/** Texte blanc ou foncé selon la clarté du fond. */
function texteSur_(hex) {
  const c = rgb_(hex);
  return (0.299 * c.red + 0.587 * c.green + 0.114 * c.blue) > 0.62 ? NOIR : BLANC;
}

// ---------------------------------------------------------------- Outils de dessin Slides

function Dessin_(reqs, pageId) {
  this.reqs = reqs;
  this.pageId = pageId;
  this.n = 0;
}

Dessin_.prototype.id_ = function () { return this.pageId + '_' + (this.n++); };

Dessin_.prototype.prop_ = function (x, y, w, h) {
  return {
    pageObjectId: this.pageId,
    size: { width: { magnitude: w, unit: 'PT' }, height: { magnitude: h, unit: 'PT' } },
    transform: { scaleX: 1, scaleY: 1, translateX: x, translateY: y, unit: 'PT' },
  };
};

/** Rectangle plein (fond) et/ou bordure (trait). o = { fond, trait, pointille, arrondi } */
Dessin_.prototype.rect = function (x, y, w, h, o) {
  const id = this.id_();
  this.reqs.push({ createShape: { objectId: id, shapeType: o.arrondi ? 'ROUND_RECTANGLE' : 'RECTANGLE', elementProperties: this.prop_(x, y, w, h) } });
  this.reqs.push({
    updateShapeProperties: {
      objectId: id,
      shapeProperties: {
        shapeBackgroundFill: o.fond ? { solidFill: { color: { rgbColor: rgb_(o.fond) } } } : { propertyState: 'NOT_RENDERED' },
        outline: o.trait
          ? { outlineFill: { solidFill: { color: { rgbColor: rgb_(o.trait) } } }, weight: { magnitude: o.epaisseur || 1, unit: 'PT' }, dashStyle: o.pointille ? 'DASH' : 'SOLID' }
          : { propertyState: 'NOT_RENDERED' },
      },
      fields: 'shapeBackgroundFill,outline',
    },
  });
};

/** Zone de texte. o = { taille, gras, italique, couleur, align ('START'|'CENTER'|'END'), vertical ('TOP'|'MIDDLE'|'BOTTOM') } */
Dessin_.prototype.texte = function (x, y, w, h, txt, o) {
  if (!txt) return;
  const id = this.id_();
  this.reqs.push({ createShape: { objectId: id, shapeType: 'TEXT_BOX', elementProperties: this.prop_(x, y, w, h) } });
  this.reqs.push({ insertText: { objectId: id, text: txt } });
  this.reqs.push({
    updateTextStyle: {
      objectId: id,
      style: {
        fontFamily: 'Arial',
        fontSize: { magnitude: o.taille || 12, unit: 'PT' },
        bold: !!o.gras,
        italic: !!o.italique,
        foregroundColor: { opaqueColor: { rgbColor: rgb_(o.couleur || NOIR) } },
      },
      textRange: { type: 'ALL' },
      fields: 'fontFamily,fontSize,bold,italic,foregroundColor',
    },
  });
  this.reqs.push({ updateParagraphStyle: { objectId: id, style: { alignment: o.align || 'START', lineSpacing: o.interligne || 100 }, textRange: { type: 'ALL' }, fields: 'alignment,lineSpacing' } });
  this.reqs.push({ updateShapeProperties: { objectId: id, shapeProperties: { contentAlignment: o.vertical || 'TOP' }, fields: 'contentAlignment' } });
};

/** Taille de police selon la longueur du texte et la place disponible. */
function tailleAuto_(txt, grande) {
  const n = (txt || '').length;
  if (grande) return n <= 30 ? 24 : n <= 50 ? 20 : n <= 75 ? 17 : 14;
  return n <= 30 ? 18 : n <= 50 ? 16 : n <= 75 ? 14 : 12;
}

// ---------------------------------------------------------------- Cartes

function piedDeCarte_(d, R, c) {
  d.rect(16, 254, PAGE.w - 32, 1.5, { fond: c.c2 });
  d.texte(10, 257, 300, 26, R.titre + (R.sousTitre ? '  ·  ' + R.sousTitre : ''), { taille: 11, gras: true, couleur: c.c1, vertical: 'MIDDLE' });
  d.texte(290, 257, 132, 26, 'Jeu des 12 mois', { taille: 9, couleur: GRIS, align: 'END', vertical: 'MIDDLE' });
}

function carteMois_(d, R, l, manche) {
  const c = couleurs_(R, l.index);
  const t1 = texteSur_(c.c1);
  const e = R.emojis;
  const avecObjet = R.contenu !== 'Gage seul';
  const avecGage = R.contenu !== 'Objet seul';

  // Bandeau du mois
  d.rect(0, 0, PAGE.w, 64, { fond: c.c1 });
  d.rect(0, 64, PAGE.w, 4, { fond: c.c2 });
  d.texte(10, 4, 290, 56, (e && l.emoji ? l.emoji + ' ' : '') + l.mois.toUpperCase(), { taille: 30, gras: true, couleur: t1, vertical: 'MIDDLE' });
  d.texte(290, 4, 132, 56, 'Manche ' + manche + ' / 12', { taille: 12, gras: true, couleur: t1, align: 'END', vertical: 'MIDDLE' });

  // Colonne de gauche : objet et gage
  const xg = 10, wg = R.encart ? 268 : PAGE.w - 20;
  const yBas = 248;
  const blocs = [];
  if (avecObjet) blocs.push({ label: (e ? '🎁 ' : '') + 'OBJET À RAPPORTER', val: l.objet, poids: 1 });
  if (avecGage) {
    const deux = !!l.gage2;
    const libelle = l.gageDansAnnee ? 'GAGE À RÉALISER EN ' + l.mois.toUpperCase() : 'GAGE DU PERDANT';
    blocs.push({
      label: (e ? '🎭 ' : '') + libelle + (deux ? ' (AU CHOIX)' : ''),
      val: deux ? '1. ' + l.gage + '\n2. ' + l.gage2 : l.gage,
      deux,
      poids: deux ? 1.6 : 1,
    });
  }
  const total = blocs.reduce((t, b) => t + b.poids, 0);
  let y = 74;
  blocs.forEach(b => {
    const hb = (yBas - 74) * b.poids / total;
    d.texte(xg, y, wg, 18, b.label, { taille: 9, gras: true, couleur: c.c1 });
    const taille = b.deux
      ? (b.val.length <= 70 ? 14 : b.val.length <= 110 ? 12 : 11)
      : tailleAuto_(b.val, blocs.length === 1);
    d.texte(xg, y + 16, wg, hb - 18, b.val, { taille, gras: true, couleur: NOIR, interligne: b.deux ? 105 : 100 });
    y += hb;
  });

  // Encart du perdant (rempli au stylo)
  if (R.encart) {
    const x = 286, y = 76, w = 136, h = 168;
    d.rect(x, y, w, h, { trait: c.c1, pointille: true, arrondi: true });
    d.texte(x + 4, y + 4, w - 8, 18, 'PERDANT', { taille: 10, gras: true, couleur: c.c1 });
    d.texte(x + 4, y + 22, w - 8, 30, 'Le dernier à rapporter l\'objet écrit son prénom :', { taille: 8, italique: true, couleur: GRIS });
    d.rect(x + 10, y + 96, w - 20, 0.8, { fond: '#9A9A9A' });
    d.rect(x + 14, y + 128, 11, 11, { trait: c.c1 });
    d.texte(x + 28, y + 122, w - 34, 22, 'Gage fait', { taille: 10, couleur: NOIR, vertical: 'MIDDLE' });
  }

  piedDeCarte_(d, R, c);
}

function carteRegle_(d, R) {
  const c = couleurs_(R);
  const t1 = texteSur_(c.c1);
  d.rect(0, 0, PAGE.w, 92, { fond: c.c1 });
  d.rect(0, 92, PAGE.w, 4, { fond: c.c2 });
  d.texte(10, 6, PAGE.w - 20, 46, (R.emojis ? '📅 ' : '') + 'JEU DES 12 MOIS', { taille: 28, gras: true, couleur: t1, align: 'CENTER', vertical: 'MIDDLE' });
  d.texte(10, 50, PAGE.w - 20, 38, R.titre + (R.sousTitre ? '  ·  ' + R.sousTitre : ''), { taille: 14, couleur: t1, align: 'CENTER', vertical: 'MIDDLE' });
  d.texte(20, 104, PAGE.w - 40, 140, R.regle, { taille: R.regle.length > 380 ? 11 : 13, couleur: NOIR, interligne: 115, vertical: 'MIDDLE' });
  piedDeCarte_(d, R, c);
}

function carteGagnant_(d, R, cadeaux) {
  const c = couleurs_(R);
  const t1 = texteSur_(c.c1);
  const e = R.emojis;

  // Bandeau plus haut, aux couleurs de la carte de règle
  d.rect(0, 0, PAGE.w, 84, { fond: c.c1 });
  d.rect(0, 84, PAGE.w, 4, { fond: c.c2 });
  d.texte(10, 4, PAGE.w - 20, 50, (e ? '🏆 ' : '') + 'LE GAGNANT', { taille: 32, gras: true, couleur: t1, align: 'CENTER', vertical: 'MIDDLE' });
  d.texte(10, 52, PAGE.w - 20, 28, 'Le 13e joueur, encore en jeu après les 12 mois', { taille: 12, couleur: t1, align: 'CENTER', vertical: 'MIDDLE' });

  // Prénom
  d.texte(24, 96, 120, 20, 'PRÉNOM', { taille: 10, gras: true, couleur: c.c1 });
  d.rect(24, 140, PAGE.w - 48, 1, { fond: '#9A9A9A' });

  // Cadeau : liste cochée, ou ligne vide
  const titre = cadeaux.length > 1 ? 'CADEAU (cocher celui remis)' : 'CADEAU';
  d.texte(24, 150, PAGE.w - 48, 20, (e ? '🎁 ' : '') + titre, { taille: 10, gras: true, couleur: c.c1 });
  if (!cadeaux.length) {
    d.rect(24, 210, PAGE.w - 48, 1, { fond: '#9A9A9A' });
  } else if (cadeaux.length === 1) {
    d.texte(24, 170, PAGE.w - 48, 76, cadeaux[0], { taille: tailleAuto_(cadeaux[0], true), gras: true, couleur: NOIR, vertical: 'MIDDLE' });
  } else {
    const liste = cadeaux.slice(0, 8);
    const deuxCol = liste.length > 4;
    const parCol = deuxCol ? Math.ceil(liste.length / 2) : liste.length;
    const lh = Math.min(20, 78 / parCol);
    const wc = deuxCol ? (PAGE.w - 48) / 2 : PAGE.w - 48;
    liste.forEach((txt, k) => {
      const col = deuxCol && k >= parCol ? 1 : 0;
      const x = 24 + col * wc, y = 172 + (k - col * parCol) * lh;
      d.rect(x, y + lh / 2 - 4.5, 9, 9, { trait: c.c1 });
      d.texte(x + 12, y, wc - 16, lh, txt, { taille: deuxCol ? 9 : 11, couleur: NOIR, vertical: 'MIDDLE' });
    });
  }

  piedDeCarte_(d, R, c);
}

function ficheAnimateur_(d, R, liste, n) {
  const c = couleurs_(R);
  const t1 = texteSur_(c.c1);
  d.rect(0, 0, PAGE.w, 34, { fond: c.c1 });
  d.texte(10, 0, PAGE.w - 20, 34, 'Fiche animateur ' + n + '/2  ·  ' + R.titre, { taille: 13, gras: true, couleur: t1, vertical: 'MIDDLE' });
  const h = 41;
  liste.forEach((l, k) => {
    const y = 38 + k * h;
    if (k % 2 === 0) d.rect(0, y, PAGE.w, h, { fond: '#F3F3F3' });
    const cm = couleurs_(R, l.index);
    d.rect(0, y, 5, h, { fond: cm.c1 });
    const tete = (R.ordre === 'Ordre d\'appel' ? l.ordre + '. ' : '') + l.mois;
    d.texte(8, y, 92, h, tete, { taille: 11, gras: true, couleur: cm.c1, vertical: 'MIDDLE' });
    const det = [];
    if (R.contenu !== 'Gage seul') det.push('Objet : ' + (l.objet || '-'));
    if (R.contenu !== 'Objet seul') det.push((l.gage2 ? 'Gages : ' + (l.gage || '-') + '  |  ' + l.gage2 : 'Gage : ' + (l.gage || '-')));
    d.texte(98, y, PAGE.w - 104, h, det.join('\n'), { taille: 8, couleur: NOIR, vertical: 'MIDDLE' });
  });
}

function pdf(album, role, par) {
  if (typeof Slides === 'undefined') return { ok: false, error: 'service Google Slides à activer dans le script' };
  const d = espData_(album), J = d && d.jeux && d.jeux.m12;
  if (!J || !Array.isArray(J.cal)) return { ok: false, error: 'Aucun calendrier enregistré pour ce jeu' };
  if (J.secret && role !== 'admin') return { ok: false, error: 'secret' };
  const f = d.fiche || {}, Rs = J.reglages || {};
  const occ = String(Rs.occasion || '');
  const R = {
    titre: String(Rs.titre || f.titre || 'Jeu des 12 mois'), sousTitre: String(Rs.sous || ''), fete: String(Rs.perso || ''),
    deuxGages: Rs.choix !== '1 seul gage', contenu: Rs.contenu || 'Objet + gage',
    theme: Rs.theme || (THEMES[occ] ? occ : 'Saisons'), c1: Rs.c1 || '#7B2CBF', c2: Rs.c2 || '#FFD60A',
    emojis: Rs.emojis !== 'Non', encart: Rs.encart !== 'Non', cadeauGagnant: Rs.cadeau || 'Cadeaux cochés',
    ordre: 'Calendrier', pagesPlus: Rs.pages || 'Règle + fiche animateur', regle: String(Rs.regle || REGLE),
  };
  const avecObjet = R.contenu !== 'Gage seul', avecGage = R.contenu !== 'Objet seul';
  const lignes = J.cal.slice(0, 12).map((c, i) => ({ index: i, mois: MOIS[i], emoji: EMOJIS[i], ordre: i + 1,
    objet: String(c.o || '').trim(), gage: String((c.g || [])[0] || '').trim(), gage2: String((c.g || [])[1] || '').trim() }));
  if (!lignes.some(l => l.objet || l.gage)) return { ok: false, error: 'Le calendrier est vide' };
  const manques = lignes.filter(l => (avecObjet && !l.objet) || (avecGage && !l.gage)).map(l => l.mois);
  const types = {}; (jeuCat_().gages || []).forEach(g => { types[g.nom] = g.type; });
  const cadeaux = R.cadeauGagnant === 'Cadeaux cochés' ? (J.cadeaux || []).map(c => perso_(String(c), R.fete)) : [];
  const cartes = lignes.map(l => Object.assign({}, l, { objet: perso_(l.objet, R.fete), gage: perso_(l.gage, R.fete),
    gage2: R.deuxGages && avecGage ? perso_(l.gage2, R.fete) : '', gageDansAnnee: types[l.gage] === "Dans l'année" }));
  R.regle = perso_(R.regle, R.fete);

  let dossier = null;
  if (J.sid) { try { const it = DriveApp.getFileById(J.sid).getParents(); if (it.hasNext()) dossier = it.next(); } catch (e) {} }
  if (!dossier) dossier = DriveApp.getFolderById(DOSSIER_JEUX);
  const v = (J.pdfs || []).reduce((m, x) => Math.max(m, x.v || 0), 0) + 1;
  const nom = 'Cartes 12 mois - ' + [f.date, f.titre].filter(String).join(' ') + ' - v' + v + ' - ' + Utilities.formatDate(new Date(), 'Europe/Paris', "yyyy-MM-dd HH'h'mm");
  const presId = DriveApp.getFileById(BIN_MODELE).makeCopy(nom, dossier).getId();   // même modèle vide 6 x 4 que les binômes
  const pres = Slides.Presentations.get(presId), anciennes = (pres.slides || []).map(s => s.objectId);
  const layout = (pres.layouts || []).find(l => l.layoutProperties && l.layoutProperties.name === 'BLANK') || (pres.layouts || [])[0];
  const refLayout = layout ? { layoutId: layout.objectId } : { predefinedLayout: 'BLANK' };

  const pages = [];
  if (R.pagesPlus === 'Règle + fiche animateur') pages.push({ type: 'regle' });
  cartes.forEach((l, k) => pages.push({ type: 'mois', l, manche: k + 1 }));
  pages.push({ type: 'gagnant' });
  if (R.pagesPlus !== 'Aucune') { pages.push({ type: 'fiche', liste: cartes.slice(0, 6), n: 1 }); pages.push({ type: 'fiche', liste: cartes.slice(6), n: 2 }); }
  for (let i = 0; i < pages.length; i += 3) {
    const reqs = [];
    pages.slice(i, i + 3).forEach((p, k) => {
      const pid = 'p' + (i + k) + '_' + Date.now().toString(36);
      reqs.push({ createSlide: { objectId: pid, insertionIndex: i + k, slideLayoutReference: refLayout } });
      const dd = new Dessin_(reqs, pid);
      if (p.type === 'regle') carteRegle_(dd, R);
      if (p.type === 'mois') carteMois_(dd, R, p.l, p.manche);
      if (p.type === 'gagnant') carteGagnant_(dd, R, cadeaux);
      if (p.type === 'fiche') ficheAnimateur_(dd, R, p.liste, p.n);
    });
    if (i === 0) anciennes.forEach(id => reqs.push({ deleteObject: { objectId: id } }));
    Slides.Presentations.batchUpdate({ requests: reqs }, presId);
  }
  const fpdf = dossier.createFile(DriveApp.getFileById(presId).getAs(MimeType.PDF)).setName(nom + '.pdf');
  try { fpdf.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}

  const lk = LockService.getScriptLock(); lk.waitLock(25000);
  try {
    const d2 = espData_(album), JJ = d2.jeux.m12, ver = { v: v, pdf: fpdf.getId(), slides: presId, nom: nom, nb: pages.length, manques: manques, le: stamp_(), par: par };
    JJ.pdfs = (JJ.pdfs || []).concat([ver]);
    d2.hist.push({ le: stamp_(), par: par, champ: 'jeu.m12.pdf', avant: '', apres: 'PDF v' + v + ' : ' + pages.length + ' cartes' + (manques.length ? ' (incomplets : ' + manques.join(', ') + ')' : '') });
    espSave_(album, d2);
    return { ok: true, pdf: ver };
  } finally { lk.releaseLock(); }
}
return { pdf };
})();

/* Liens courts : seulement vers des pages d'alexisevenementiel.fr ; le même lien donne toujours le même code. */
function short_(url) {
  if (!/^https:\/\/alexisevenementiel\.fr\/[^\s]{1,600}$/.test(url)) return { ok: false, error: 'url' };
  const p = props_(), h = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, url)).slice(0, 16), deja = p.getProperty('LU_' + h);
  if (deja && p.getProperty('L_' + deja) === url) return { ok: true, id: deja };
  const lk = LockService.getScriptLock(); lk.waitLock(20000);
  try {
    let id = '';
    do { id = ''; for (let i = 0; i < 6; i++) id += EVT_ABC[Math.floor(Math.random() * EVT_ABC.length)]; } while (p.getProperty('L_' + id));
    p.setProperty('L_' + id, url); p.setProperty('LU_' + h, id);
    return { ok: true, id: id };
  } finally { lk.releaseLock(); }
}

/* Playlist M3U de l'événement, écrite dans le dossier Dropbox des playlists (lien partagé ci-dessous, ou réglage M3U_LIEN).
   Les morceaux de la discothèque y sont avec leur chemin relatif au fichier M3U (VirtualDJ, Rekordbox… les retrouvent sur le Mac) ;
   ceux à trouver (Deezer, texte libre, liens) y sont en commentaires « À trouver ». */
const M3U_LIEN = 'https://www.dropbox.com/scl/fo/qvwq3rws0707aeuk7tgcq/AJTPyRanAyXc9AmCIH7UjW0?rlkey=zmtujtmmtdlmyjydockcycws0&dl=0';
function dbxApi_(t, ep, body) {
  const r = UrlFetchApp.fetch('https://api.dropboxapi.com/2/' + ep, { method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + t }, payload: JSON.stringify(body) });
  const txt = r.getContentText() || '{}'; let j = {}; try { j = JSON.parse(txt); } catch (e) { j = { error_summary: txt }; }
  if (r.getResponseCode() !== 200) throw new Error((j.error_summary || r.getResponseCode() + '').slice(0, 200)); return j;
}
/* 📎 fichiers de musique joints : <dossier des playlists M3U>/Fichiers joints/<date titre>/<nom> (chemin relatif simple dans le M3U) */
const FICH_DOSSIER = 'Fichiers joints';
function evNomDossier_(album) { const f = (espData_(album) || {}).fiche || {}; return ([f.date, f.titre].filter(String).join(' ') || album).replace(/[\/\\:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80); }
function m3uDir_(t) {
  let dir = props_().getProperty('M3U_DIR'); if (dir) return dir;
  const meta = dbxApi_(t, 'sharing/get_shared_link_metadata', { url: props_().getProperty('M3U_LIEN') || M3U_LIEN });
  dir = meta.path_lower ? dbxApi_(t, 'files/get_metadata', { path: meta.path_lower }).path_display : ''; if (dir) props_().setProperty('M3U_DIR', dir); return dir;
}
function dbxContent_(t, ep, arg, bytes) {
  const r = UrlFetchApp.fetch('https://content.dropboxapi.com/2/' + ep, { method: 'post', muteHttpExceptions: true, contentType: 'application/octet-stream',
    headers: { Authorization: 'Bearer ' + t, 'Dropbox-API-Arg': JSON.stringify(arg).replace(/[\u007f-\uffff]/g, c => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4)) }, payload: bytes });
  let j = {}; try { j = JSON.parse(r.getContentText() || '{}'); } catch (e) { j = {}; }
  if (r.getResponseCode() !== 200) throw new Error(/scope/.test(r.getContentText()) ? 'droits Dropbox à compléter (files.content.write)' : (j.error_summary || String(r.getResponseCode())).slice(0, 160));
  return j;
}
function musUp_(album, req) {
  const t = dbxToken_(); if (!t) return { ok: false, error: 'Dropbox non connecté' };
  const nom = String(req.nom || '').replace(/[\/\\:*?"<>|]/g, ' ').trim().slice(0, 150); if (!/\.(mp3|mp4|m4a|wav|aac|flac|ogg|mov)$/i.test(nom)) return { ok: false, error: 'format' };
  const etape = String(req.etape || ''), bytes = Utilities.base64Decode(String(req.data || '')), off = +req.off || 0;
  try {
    const commit = () => { const dir = m3uDir_(t); if (!dir) throw new Error('dossier des playlists introuvable'); return { path: dir + '/' + FICH_DOSSIER + '/' + evNomDossier_(album) + '/' + nom, mode: 'add', autorename: true, mute: true }; };
    if (etape === 'un') { const j = dbxContent_(t, 'files/upload', commit(), bytes); return { ok: true, p: j.path_display }; }
    if (etape === 'start') { const j = dbxContent_(t, 'files/upload_session/start', { close: false }, bytes); return { ok: true, sid: j.session_id }; }
    const cur = { session_id: String(req.sid || ''), offset: off };
    if (etape === 'append') { dbxContent_(t, 'files/upload_session/append_v2', { cursor: cur, close: false }, bytes); return { ok: true }; }
    if (etape === 'finish') { const j = dbxContent_(t, 'files/upload_session/finish', { cursor: cur, commit: commit() }, bytes); return { ok: true, p: j.path_display }; }
    return { ok: false, error: 'étape' };
  } catch (e) { return { ok: false, error: e.message }; }
}

function m3u_(album) {
  const t = dbxToken_(); if (!t) return { ok: false, error: 'Dropbox non connecté' };
  const d = espData_(album) || {}, f = d.fiche || {}, M = ((d.jeux || {}).musique) || {};
  let dir = props_().getProperty('M3U_DIR');
  try {
    if (!dir) { const meta = dbxApi_(t, 'sharing/get_shared_link_metadata', { url: props_().getProperty('M3U_LIEN') || M3U_LIEN });
      dir = meta.path_lower ? dbxApi_(t, 'files/get_metadata', { path: meta.path_lower }).path_display : ''; if (!dir) return { ok: false, error: 'dossier des playlists introuvable' };
      props_().setProperty('M3U_DIR', dir); }
  } catch (e) { return { ok: false, error: /scope/.test(e.message) ? 'droits Dropbox à compléter (sharing.read, files.content.write)' : e.message }; }
  const seg = x => String(x).split('/').filter(String), D = seg(dir);
  const rel = p => { const P = seg(p); let i = 0; while (i < D.length && i < P.length && D[i].toLowerCase() === P[i].toLowerCase()) i++; return new Array(D.length - i).fill('..').concat(P.slice(i)).join('/'); };
  const L = ['#EXTM3U', '#PLAYLIST:' + [f.date, f.titre].filter(String).join(' ')], net = x => String(x || '').replace(/[\r\n]+/g, ' ').trim();
  let n = 0, aTrouver = 0;
  const ajoute = (moment, x) => { const nom = [moment, x.artiste, x.titre].map(net).filter(String).join(' - ');
    if ((x.src === 'alexis' || x.src === 'fichier') && x.p) { L.push('#EXTINF:' + (Math.round(+x.dur) || -1) + ',' + nom); L.push(rel(x.p)); n++; }
    else { L.push('# À trouver : ' + nom + (x.src === 'deezer' ? ' (Deezer)' : x.lien ? ' (' + net(x.lien) + ')' : '')); aTrouver++; } };
  (M.moments || []).forEach(m => { if (m.c && (m.t || []).length) L.push('# ' + net(m.l) + ' : ' + net(m.c).slice(0, 200)); (m.t || []).forEach(x => ajoute(m.l, x)); });   // 💬 commentaire du moment
  /* 🔒 moments secrets (notes d'Alexis avec musique), dans l'ordre de leur heure */
  const hm = v => { const m = String(v || '').match(/^(?:J([+-]\d) )?(\d\d):(\d\d)/); if (!m) return 1e9; let n = +m[2] * 60 + +m[3]; if (m[1] != null) return n + (+m[1]) * 1440; if (n < 480) n += 1440; return n; };
  (d.secret || []).filter(x => (x.mus || []).length).sort((a, b) => hm(a.h) - hm(b.h)).forEach(x => x.mus.forEach(m => ajoute('Surprise' + (x.h ? ' ' + x.h.replace(/^J-1 /, 'veille ').replace(/^J\+\d /, '').replace(':', 'h') : '') + ' - ' + String(x.t).slice(0, 60), m.p ? Object.assign({ src: 'alexis' }, m) : m)));
  (M.coeur || []).forEach(x => ajoute('Coup de cœur', x));
  /* jeu des 12 mois : « 12 mois - Mois - Objet : … / Gage 1 : … / Gage 2 : … - Artiste - Titre », dans l'ordre du calendrier, puis la finale */
  const J12 = (d.jeux || {}).m12, MOIS12 = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  if (J12 && Array.isArray(J12.cal)) {
    const mus = J12.mus || {}, course = (mus.course && mus.course.l) || [], court = t => net(t).slice(0, 70);
    const morceau = x => x && (x.p ? Object.assign({ src: 'alexis' }, x) : x.dz ? Object.assign({ src: 'deezer' }, x) : x.titre ? x : null);
    J12.cal.slice(0, 12).forEach((c, i) => {
      const m = '12 mois - ' + MOIS12[i];
      if (c.o) { const x = morceau(mus['o|' + c.o]) || morceau(course.length ? course[i % course.length] : null);
        if (x) ajoute(m + ' - Objet : ' + court(c.o) + (mus['o|' + c.o] ? '' : ' (course)'), x); }
      (c.g || []).forEach((g, k) => { const x = g && morceau(mus['g|' + g]); if (x) ajoute(m + ' - Gage ' + (k + 1) + ' : ' + court(g), x); });
    });
    const fin = morceau(mus.finale); if (fin) ajoute('12 mois - Finale', fin);
  }
  if (!n && !aTrouver) return { ok: false, error: 'aucun morceau choisi' };
  const nom = ([f.date, f.titre].filter(String).join(' ') || 'Événement').replace(/[\/\\:*?"<>|]/g, ' ').trim() + '.m3u';
  const r = UrlFetchApp.fetch('https://content.dropboxapi.com/2/files/upload', { method: 'post', muteHttpExceptions: true, contentType: 'application/octet-stream',
    headers: { Authorization: 'Bearer ' + t, 'Dropbox-API-Arg': JSON.stringify({ path: dir + '/' + nom, mode: 'overwrite', mute: true }).replace(/[\u007f-￿]/g, c => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4)) },
    payload: Utilities.newBlob(L.join('\r\n') + '\r\n').getBytes() });
  let j = {}; try { j = JSON.parse(r.getContentText() || '{}'); } catch (e) { j = { error_summary: r.getContentText() }; } if (r.getResponseCode() !== 200) return { ok: false, error: /scope/.test(r.getContentText()) ? 'droits Dropbox à compléter (files.content.write)' : (j.error_summary || r.getResponseCode() + '').slice(0, 160) };
  return { ok: true, chemin: j.path_display, morceaux: n, aTrouver: aTrouver };
}


/* ---------- ✨ Photobooth IA : réglages par événement et essais (Alexis seul pour l'instant) ---------- */
/* moteur : copie exacte de docs/espace/ia-moteur.js (scripts/essai-photobooth-ia.js vérifie qu'ils sont identiques) */
/* >>> ia-moteur */
/* ✨ Photobooth IA : moteur des thèmes paramétrables, repris de la borne Raspberry (photoia/prompt_library.py).
   Règle unique : chaque clé a une valeur par défaut portée par le THÈME ; rien choisi = le thème décide, choisi = le choix REMPLACE.
     [[FOND: une plage au soleil]]                 clé (TENUE, FOND, EXPRESSIONS, AGE, CADRAGE, RENDU…)
     *Texte du ballon : Allez !*                   champ à remplir ; « a | b | +libre » = liste, avec saisie libre possible
     [[REPLI: façon Pixar || façon dessin animé]]  partie de droite rejouée si l'IA refuse la première
   Fonctions pures, sans page ni réseau : le même texte est copié dans Code.gs, qui compose la demande envoyée à l'IA
   et refuse les options non ouvertes aux invités (masquer un menu ne suffit pas). */
var PBIA = (() => {
  const PARAM = /\*\s*([^*:]+?)\s*:\s*([^*]*?)\s*\*/g, CLE = /\[\[\s*([A-Za-z_]+)\s*:\s*([^\]]*?)\s*\]\]/g;
  const REPLI = /\[\[\s*REPLI\s*:\s*([\s\S]*?)\s*\|\|\s*([\s\S]*?)\s*\]\]/gi;
  const CLES = { TENUE: "👕 Tenue", MAQUILLAGE: "💄 Maquillage", ACCESSOIRES: "🎁 Accessoires", FOND: "🖼️ Fond", EXPRESSIONS: "😀 Expressions", AGE: "🕰️ Âge", CADRAGE: "🖼 Cadrage", RENDU: "🎨 Rendu" };
  /* familles qui ne sont pas des thèmes mais des listes d'options → clé réglée */
  const LISTES = { fond: "FOND", expression: "EXPRESSIONS", age: "AGE", rendu: "RENDU", cadrage: "CADRAGE" };
  const a = (o, k) => Object.prototype.hasOwnProperty.call(o || {}, k), net = v => String(v == null ? "" : v).trim();

  function choix(brut){
    if(!brut.includes("|")) return { choix: [], libre: true, defaut: net(brut) };
    const p = brut.split("|").map(net).filter(Boolean), c = p.filter(x => x.toLowerCase() !== "+libre");
    return { choix: c, libre: c.length < p.length, defaut: c[0] || "" };
  }
  function champs(texte){   // → [{ nom, defaut, choix, libre }]
    const out = []; for(const m of net(texte).matchAll(PARAM)) if(!out.some(x => x.nom === m[1])) out.push(Object.assign({ nom: m[1] }, choix(m[2]))); return out;
  }
  const remplir = (texte, valeurs) => texte.replace(PARAM, (_, nom, brut) => {
    const c = choix(brut), v = a(valeurs, nom) ? net(valeurs[nom]) : "";
    return !v || (c.choix.length && !c.libre && !c.choix.includes(v)) ? c.defaut : v; });
  function cles(texte){   // clés du thème → leur valeur par défaut (REPLI n'en est pas une)
    const o = {}; for(const m of net(texte).matchAll(CLE)){ const k = m[1].toUpperCase(); if(k !== "REPLI" && !a(o, k)) o[k] = m[2]; } return o;
  }
  const aRepli = texte => net(texte).search(REPLI) >= 0;
  function brut(texte, remplace, repli){   // texte composé, champs encore visibles
    const r = {}; Object.keys(remplace || {}).forEach(k => { if(net(remplace[k])) r[k.trim().toUpperCase()] = net(remplace[k]); });
    const dedans = cles(texte);
    let t = net(texte).replace(CLE, (tout, k, d) => { k = k.toUpperCase(); return k === "REPLI" ? tout : a(r, k) ? r[k] : d; });
    Object.keys(r).forEach(k => { if(!a(dedans, k)){ t = t.trimEnd(); t += (!t || /[.!?]$/.test(t) ? "" : ".") + " " + r[k]; } });
    return t.replace(REPLI, (_, x, y) => (repli ? y : x).trim()).trim();
  }
  const composer = (texte, remplace, valeurs, repli) => remplir(brut(texte, remplace, repli), valeurs);

  const themes = B => B.filter(p => !a(LISTES, p.family || ""));
  function options(B){   // { FOND: [prompt…] } : seulement les options qui portent bien leur clé
    const o = {}; B.forEach(p => { const k = a(LISTES, p.family || "") ? LISTES[p.family] : ""; if(k && cles(p.text)[k]) (o[k] = o[k] || []).push(p); }); return o;
  }
  /* choix d'écran { FOND: id } → textes à injecter. ouvertes : clés permises (null = Alexis, tout passe).
     Une option inconnue ou fermée est ignorée : on retombe sur le thème, jamais sur une erreur pendant une soirée. */
  function surcharges(B, picks, ouvertes){
    const o = {}, L = options(B); Object.keys(picks || {}).forEach(k0 => { const k = k0.trim().toUpperCase();
      if(ouvertes && !ouvertes.includes(k)) return;
      const p = (L[k] || []).find(x => x.id === picks[k0]); if(p) o[k] = cles(p.text)[k]; }); return o;
  }
  return { CLES, LISTES, champs, cles, aRepli, brut, composer, themes, options, surcharges };
})();
/* <<< ia-moteur */
/* bibliothèque commune (thèmes et options, format de la borne) : Photos/_Photobooth IA/bibliotheque.json, privée ; réglages d'un événement : _apercus/_ia.json */
const IA_ROOT = '_Photobooth IA', IA_CLES = ['FOND', 'EXPRESSIONS', 'AGE', 'RENDU', 'CADRAGE'], IA_RATIOS = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9'];
function iaBibFile_(creer) { const ph = DriveApp.getFolderById(PHOTOS_ID), it = ph.getFoldersByName(IA_ROOT); if (!it.hasNext() && !creer) return null;
  const fo = it.hasNext() ? it.next() : ph.createFolder(IA_ROOT), f = fo.getFilesByName('bibliotheque.json'); return f.hasNext() ? f.next() : creer ? fo.createFile('bibliotheque.json', '{"prompts":[]}', 'application/json') : null; }
function iaBib_() { const f = iaBibFile_(false); try { return f ? JSON.parse(f.getBlob().getDataAsString()).prompts || [] : []; } catch (e) { return []; } }
function iaBibPut_(L) {
  if (!Array.isArray(L)) return { ok: false, error: 'fichier de thèmes attendu' };
  const vus = {}, B = L.slice(0, 400).map(p => ({ id: String((p || {}).id || '').slice(0, 60), name: String((p || {}).name || '').trim().slice(0, 80), text: String((p || {}).text || '').slice(0, 12000), family: String((p || {}).family || '').slice(0, 30), emoji: String((p || {}).emoji || '').slice(0, 8) }))
    .filter(p => /^[\w-]+$/.test(p.id) && p.name && p.text && !vus[p.id] && (vus[p.id] = 1));
  if (!PBIA.themes(B).length) return { ok: false, error: 'aucun thème dans ce fichier' };
  const f = iaBibFile_(true); if (iaBib_().length) f.makeCopy('bibliotheque-avant-' + Date.now() + '.json', f.getParents().next());   // l'ancienne reste récupérable
  f.setContent(JSON.stringify({ prompts: B })); return { ok: true, bib: B };
}
function iaConfFile_(album, creer) { const fo = subFolder_(album, '_apercus'), it = fo.getFilesByName('_ia.json'); return it.hasNext() ? it.next() : creer ? fo.createFile('_ia.json', '{}', 'application/json') : null; }
function iaPaires_(o, n) { const r = {}; Object.keys(o && typeof o === 'object' ? o : {}).slice(0, 40).forEach(k => { const v = String(o[k] == null ? '' : o[k]).trim().slice(0, n); if (v) r[String(k).slice(0, 80)] = v; }); return r; }
function iaConfNet_(c) { c = c || {};
  return { themes: (Array.isArray(c.themes) ? c.themes : []).map(String).filter(x => /^[\w-]{1,60}$/.test(x)).slice(0, 100), ouv: (Array.isArray(c.ouv) ? c.ouv : []).filter(k => IA_CLES.indexOf(k) >= 0),
    champs: iaPaires_(c.champs, 200), max: Math.max(0, Math.min(2000, Math.round(+c.max || 0))) }; }
function iaConf_(album) { const f = iaConfFile_(album, false); let c = {}; try { c = f ? JSON.parse(f.getBlob().getDataAsString()) : {}; } catch (e) {} return Object.assign(iaConfNet_(Object.assign({ max: 150 }, c)), { n: +c.n || 0 }); }
function iaConfPut_(album, c) { const lk = LockService.getScriptLock(); lk.waitLock(20000); try { const n = iaConf_(album).n, d = Object.assign(iaConfNet_(c), { n: n }); iaConfFile_(album, true).setContent(JSON.stringify(d)); iaOubli_(album); return { ok: true, conf: d }; } finally { lk.releaseLock(); } }
/* compteur d'images de l'événement : réservé AVANT l'appel payant (jamais dépassé, même à plusieurs), rendu si l'image n'est pas faite */
function iaCompte_(album, d) { const lk = LockService.getScriptLock(); lk.waitLock(20000); try { const c = iaConf_(album); if (d > 0 && c.n >= c.max) return false; c.n = Math.max(0, c.n + d); iaConfFile_(album, true).setContent(JSON.stringify(c)); if (c.n >= c.max || c.n - d >= c.max) iaOubli_(album); return true; } finally { lk.releaseLock(); } }
/* une photo + une consigne → une image. Rien n'est gardé chez Google pour une relecture (store:false). genre : contenu (refus), quota, cle, reseau, autre */
function iaImage_(consigne, b64, mime, ratio) {
  const key = props_().getProperty('GEMINI_KEY'); if (!key) return { ok: false, genre: 'cle', error: 'clé IA à ajouter' };
  const corps = { model: props_().getProperty('IA_IMAGE_MODEL') || 'gemini-nano-banana-2.1', store: false, input: [{ type: 'text', text: consigne }, { type: 'image', mime_type: mime, data: b64 }],
    response_format: { type: 'image', mime_type: 'image/jpeg', aspect_ratio: ratio, image_size: '1K' } };
  let r; try { r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/interactions', { method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key }, payload: JSON.stringify(corps), muteHttpExceptions: true }); }
  catch (e) { return { ok: false, genre: 'reseau', error: "l'IA n'a pas répondu à temps" }; }
  const code = r.getResponseCode(); let j = {}; try { j = JSON.parse(r.getContentText()); } catch (e) {}
  if (code !== 200) { const m = String((j.error && j.error.message) || 'erreur ' + code).slice(0, 200), sur = /safety|prohibited|blocked|policy/i.test(m);
    return { ok: false, genre: sur ? 'contenu' : code === 429 || code === 402 ? 'quota' : code === 401 || code === 403 ? 'cle' : 'autre', error: m }; }
  let im = null; (j.steps || []).forEach(s => { if (s.type !== 'user_input') (Array.isArray(s.content) ? s.content : []).forEach(c => { if (c && c.type === 'image' && c.data) im = c; }); });
  if (!im && j.output_image && j.output_image.data) im = j.output_image;
  return im ? { ok: true, data: im.data, mime: im.mime_type || 'image/jpeg' } : { ok: false, genre: 'contenu', error: "l'IA n'a pas rendu d'image" };
}
/* 📸 options du photobooth. QR personnel et AirDrop ouverts par défaut, le reste fermé (advr : AirDrop aussi sur le photobooth verrouillé) :
   pbp_<album> = { qr, airdrop, advr, filtres, fond (tous les appareils de la soirée), boucle, tirage, ch (une photo sur ch gagne), lots: [{ n: nom, q: nombre }] }
   pbg_<album> = lots gagnés [{ c: code, l: lot, id: photo, le, ok: 1 si remis }], 60 au plus (une propriété tient 9 Ko) */
const PBP_MAX = 60;
function pbpLis_(k, d) { try { return JSON.parse(props_().getProperty(k) || '') || d; } catch (e) { return d; } }
function pbpConf_(album) { return Object.assign({ qr: true, airdrop: true, advr: false, filtres: false, fond: false, boucle: false, tirage: false, ch: 10, lots: [] }, pbpLis_('pbp_' + album, {})); }
function pbpPub_(album) { const c = pbpConf_(album); return { qr: c.qr, airdrop: c.airdrop, advr: c.advr, filtres: c.filtres, boucle: c.boucle, tirage: c.tirage && c.lots.length > 0 }; }   // les lots et les chances ne partent jamais chez les invités
function pbpEtat_(album) { return { ok: true, conf: pbpConf_(album), gagnes: pbpLis_('pbg_' + album, []) }; }
/* les clients règlent les filtres et les fonds de leur photobooth, rien d'autre ; s = null : lecture seule */
function pbpClient_(album, s) {
  const d = s && espData_(album); if (d && espVerrou_(d)) return { ok: false, error: 'verrou' };
  const o = {}; if (s) ['filtres', 'fond'].forEach(k => { if (k in s) o[k] = s[k]; });
  const c = (s ? pbpSet_(album, o) : pbpEtat_(album)).conf; return { ok: true, conf: { filtres: c.filtres, fond: c.fond } };
}
function pbpSet_(album, s) {
  const c = pbpConf_(album); ['qr', 'airdrop', 'advr', 'filtres', 'fond', 'boucle', 'tirage'].forEach(k => { if (k in s) c[k] = s[k] === true; });
  if ('ch' in s) c.ch = Math.max(1, Math.min(200, Math.floor(+s.ch || 10)));
  if (Array.isArray(s.lots)) c.lots = s.lots.slice(0, 12).map(x => ({ n: String((x || {}).n || '').replace(/\s+/g, ' ').trim().slice(0, 60), q: Math.max(1, Math.min(PBP_MAX, Math.floor(+(x || {}).q || 1))) })).filter(x => x.n);
  props_().setProperty('pbp_' + album, JSON.stringify(c)); return pbpEtat_(album);
}
function pbpRemis_(album, code, on) { const G = pbpLis_('pbg_' + album, []), g = G.find(x => x.c === code); if (!g) return { ok: false, error: 'code' }; if (on) g.ok = 1; else delete g.ok; props_().setProperty('pbg_' + album, JSON.stringify(G)); return pbpEtat_(album); }
/* la photo doit être dans l'onglet Photobooth de cet album ; une même photo n'est tirée qu'une fois ; jamais plus de lots que prévu */
function pbpTirage_(album, id) {
  if (!/^[\w-]{10,}$/.test(id)) return { ok: false, error: 'photo' };
  const c = pbpConf_(album); if (!c.tirage || !c.lots.length || !pbOn_(album)) return { ok: true, gagne: false };
  const ps = DriveApp.getFileById(id).getParents(), pa = ps.hasNext() ? ps.next() : null, gp = pa && pa.getName() === 'Photobooth' ? pa.getParents() : null;
  if (!gp || !gp.hasNext() || gp.next().getId() !== album) return { ok: false, error: 'photo' };
  const lk = LockService.getScriptLock(); lk.waitLock(20000);
  try { const G = pbpLis_('pbg_' + album, []), deja = G.find(x => x.id === id); if (deja) return { ok: true, gagne: true, lot: deja.l, code: deja.c };
    const k = CacheService.getScriptCache(); if (k.get('pbt_' + id)) return { ok: true, gagne: false }; k.put('pbt_' + id, '1', 21600);
    const L = []; c.lots.forEach(x => { for (let i = G.filter(g => g.l === x.n).length; i < x.q; i++) L.push(x.n); });
    if (!L.length || G.length >= PBP_MAX || Math.random() * c.ch >= 1) return { ok: true, gagne: false };
    const A = 'ACDEFGHJKLMNPQRTUVWXY34679'; let code; do { code = ''; for (let i = 0; i < 4; i++) code += A[Math.floor(Math.random() * A.length)]; } while (G.some(x => x.c === code));
    const lot = L[Math.floor(Math.random() * L.length)]; G.push({ c: code, l: lot, id: id, le: stamp_() }); props_().setProperty('pbg_' + album, JSON.stringify(G)); return { ok: true, gagne: true, lot: lot, code: code };
  } finally { lk.releaseLock(); }
}
/* interrupteur par événement : propriété ia_on_<album>. Ce que les invités reçoivent (iaPub_) est gardé 2 min en mémoire, oublié à chaque changement */
function iaOn_(album) { return props_().getProperty('ia_on_' + album) === '1'; }
function iaOubli_(album) { CacheService.getScriptCache().remove('iap_' + album); }
function iaEtat_(album) { const c = iaConf_(album); return { ok: true, on: iaOn_(album), n: c.n, max: c.max, themes: c.themes.length, cle: !!props_().getProperty('GEMINI_KEY'), pb: pbOn_(album) }; }
function iaActive_(album, on) {
  if (on) { const e = iaEtat_(album); if (!e.cle) return { ok: false, error: 'la clé IA manque' }; if (!e.themes) return { ok: false, error: 'coche au moins un thème' }; if (!e.pb) return { ok: false, error: "le photobooth n'est pas prévu sur cet événement" };
    props_().setProperty('ia_on_' + album, '1'); }
  else props_().deleteProperty('ia_on_' + album);
  iaOubli_(album); return iaEtat_(album);
}
/* pour la page des invités : null si l'IA est désactivée, incomplète ou épuisée ; jamais les textes envoyés à l'IA */
function iaPub_(album) {
  if (!iaOn_(album)) return null;
  try { const k = CacheService.getScriptCache(), m = k.get('iap_' + album); if (m) return JSON.parse(m);
    let o = null; const c = iaConf_(album);
    if (props_().getProperty('GEMINI_KEY') && pbOn_(album) && c.n < c.max) { const B = iaBib_(), T = PBIA.themes(B).filter(t => c.themes.indexOf(t.id) >= 0), L = PBIA.options(B), opts = {};
      c.ouv.forEach(x => { if (L[x]) opts[x] = { nom: PBIA.CLES[x], l: L[x].map(p => ({ id: p.id, name: p.name, emoji: p.emoji })) }; });
      if (T.length) o = { themes: T.map(t => ({ id: t.id, name: t.name })), opts: opts }; }
    k.put('iap_' + album, JSON.stringify(o), 120); return o; } catch (e) { console.warn('ia', e); return null; }
}
/* photo d'un invité : seulement un thème coché et les options ouvertes par Alexis ; ses textes à lui, jamais ceux du téléphone */
function iaInvite_(album, req) {
  if (!iaOn_(album) || !pbOn_(album)) return { ok: false, genre: 'off', error: 'IA désactivée' };
  const c = iaConf_(album); if (c.themes.indexOf(String(req.theme || '')) < 0) return { ok: false, genre: 'off', error: 'thème' };
  const x = iaEssai_(album, Object.assign({}, req, { champs: c.champs }), c.ouv);
  if (x.ok) return { ok: true, data: x.data, mime: x.mime };
  console.warn('ia invité', x.genre, x.error); return { ok: false, genre: x.genre || 'autre', error: 'IA' };
}
function iaEssai_(album, req, ouvertes) {
  const mime = String(req.mime || ''), b64 = String(req.data || ''); if (!/^image\/(jpeg|png|webp)$/.test(mime) || !b64 || b64.length > 8e6) return { ok: false, error: 'photo' };
  const B = iaBib_(), t = PBIA.themes(B).find(p => p.id === String(req.theme || '')); if (!t) return { ok: false, error: 'thème inconnu' };
  const ratio = IA_RATIOS.indexOf(req.ratio) >= 0 ? req.ratio : '1:1', sur = PBIA.surcharges(B, iaPaires_(req.picks, 60), ouvertes || null), ch = iaPaires_(req.champs, 200);
  if (!iaCompte_(album, 1)) return { ok: false, genre: 'max', error: "nombre maximum d'images atteint" };
  let x; try { x = iaImage_(PBIA.composer(t.text, sur, ch, false), b64, mime, ratio);
    if (!x.ok && x.genre === 'contenu' && PBIA.aRepli(t.text)) x = Object.assign(iaImage_(PBIA.composer(t.text, sur, ch, true), b64, mime, ratio), { repli: true }); }
  catch (e) { x = { ok: false, error: String(e.message || e).slice(0, 200) }; }
  if (!x.ok) iaCompte_(album, -1);
  return Object.assign(x, { n: iaConf_(album).n });
}

/* ---------- 📎 lecture d'une liste d'invités par l'IA (Gemini) ---------- */
/* appel Gemini qui renvoie du JSON (modèle réglé, puis le plus récent en secours) */
function gemJSON_(consigne) {
  const key = props_().getProperty('GEMINI_KEY'); if (!key) return { ok: false, error: 'IA pas encore activée' };
  const body = { contents: [{ role: 'user', parts: [{ text: consigne }] }], generationConfig: { responseMimeType: 'application/json' } };
  const modeles = [props_().getProperty('GEMINI_MODEL') || 'gemini-3.6-flash', 'gemini-flash-latest']; let err = '';
  for (let i = 0; i < modeles.length; i++) {
    const r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + modeles[i] + ':generateContent', { method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key }, payload: JSON.stringify(body), muteHttpExceptions: true });
    const code = r.getResponseCode(); let j = null; try { j = JSON.parse(r.getContentText()); } catch (e) {}
    if (code === 404) { err = 'modèle ' + modeles[i] + ' introuvable'; continue; }
    if (code !== 200) return { ok: false, error: 'IA : ' + ((j && j.error && j.error.message) || ('erreur ' + code)).slice(0, 160) };
    const t = (((((j.candidates || [])[0] || {}).content || {}).parts || []).map(p => p.text || '').join(''));
    try { return { ok: true, o: JSON.parse(t.replace(/^```(json)?|```$/g, '').trim()) }; } catch (e) { return { ok: false, error: "réponse de l'IA illisible" }; }
  }
  return { ok: false, error: err || 'IA indisponible' };
}
function binIA_(q, cats) {
  if (q.length < 2) return { ok: false, error: 'nom trop court' };
  const g = gemJSON_("Jeu des binômes pour une fête en France : chaque invité reçoit l'étiquette d'un personnage et cherche les autres personnages de son groupe (même univers). " +
    "L'organisateur a tapé : « " + q + " ». Trouve l'œuvre (film, série, dessin animé, BD, jeu vidéo, chanteurs…) la plus probable, et au plus 2 autres si c'est ambigu. " +
    "Pour chacune : univers = titre officiel français ; cat = une de ces catégories si l'une convient : " + JSON.stringify(cats) + ", sinon une nouvelle catégorie courte ; " +
    "pub = Enfant (connu des 4-10 ans), Adulte, ou Tous ; groupes = un duo (2), un trio (3) et un quatuor (4) des personnages les plus célèbres, noms usuels en France (prénom et nom si c'est l'usage). " +
    "Réponds uniquement en JSON : {\"choix\":[{\"univers\":\"\",\"cat\":\"\",\"pub\":\"Tous\",\"groupes\":[{\"m\":[\"\",\"\"]}]}]}. N'invente pas de personnage.");
  if (!g.ok) return g;
  const C = (Array.isArray(g.o) ? g.o : g.o.choix || []).slice(0, 3).map(c => ({ univers: String(c.univers || '').trim().slice(0, 60), cat: String(c.cat || '').trim().slice(0, 40),
    pub: ['Enfant', 'Adulte', 'Tous'].indexOf(c.pub) >= 0 ? c.pub : 'Tous',
    groupes: (c.groupes || []).map(x => ({ m: (x.m || []).map(n => String(n).replace(/[\/—]/g, ' ').trim().slice(0, 60)).filter(String).slice(0, 6) })).filter(x => x.m.length > 1).slice(0, 4) })).filter(c => c.univers && c.groupes.length);
  return { ok: true, choix: C };
}
function invIA_(req) {
  const key = props_().getProperty('GEMINI_KEY'); if (!key) return { ok: false, error: 'lecture automatique pas encore activée' };
  const mime = String(req.mime || ''), b64 = String(req.b64 || ''), texte = String(req.texte || '').slice(0, 200000);
  if (!texte && !/^(image\/(jpeg|png|webp|heic|heif)|application\/pdf)$/.test(mime)) return { ok: false, error: 'format non pris en charge' };
  if (b64.length > 20 * 1024 * 1024) return { ok: false, error: 'fichier trop lourd (15 Mo max)' };
  const consigne = "Voici la liste d'invités d'une fête (tableau, photo, liste écrite à la main ou texte). Extrais chaque personne invitée. " +
    "Réponds uniquement en JSON : {\"invites\":[{\"n\":\"prénom (et nom s'il est écrit)\",\"a\":\"A|T|E|B\",\"g\":\"groupe\",\"c\":\"couple\"}]}. " +
    "a : A adulte, T 11-17 ans, E enfant 4-10 ans, B moins de 4 ans ; enfant sans âge précisé : E ; par défaut : A. " +
    "g : la famille, le groupe ou le titre de section s'il y en a un (ex. « Famille Martin », « Collègues »), sinon \"\". " +
    "c : même valeur (ex. \"1\", \"2\"…) pour deux personnes notées ensemble comme un couple (même ligne, « et », « & »), sinon \"\". " +
    "N'invente personne, garde l'orthographe, ignore les titres de colonnes et les totaux.";
  const parts = [{ text: consigne }]; if (texte) parts.push({ text: texte }); else parts.push({ inline_data: { mime_type: mime, data: b64 } });
  const body = { contents: [{ role: 'user', parts: parts }], generationConfig: { responseMimeType: 'application/json' } };
  const modeles = [props_().getProperty('GEMINI_MODEL') || 'gemini-3.6-flash', 'gemini-flash-latest'];
  let err = '';
  for (let i = 0; i < modeles.length; i++) {
    const r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + modeles[i] + ':generateContent', { method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key }, payload: JSON.stringify(body), muteHttpExceptions: true });
    const code = r.getResponseCode(); let j = null; try { j = JSON.parse(r.getContentText()); } catch (e) {}
    if (code === 404) { err = 'modèle ' + modeles[i] + ' introuvable'; continue; }
    if (code !== 200) return { ok: false, error: 'IA : ' + ((j && j.error && j.error.message) || ('erreur ' + code)).slice(0, 160) };
    const t = (((((j.candidates || [])[0] || {}).content || {}).parts || []).map(p => p.text || '').join(''));
    let o; try { o = JSON.parse(t.replace(/^```(json)?|```$/g, '').trim()); } catch (e) { return { ok: false, error: "l'IA n'a pas renvoyé une liste lisible" }; }
    const L = (Array.isArray(o) ? o : o.invites || []).map(x => ({ n: String(x.n || '').trim().slice(0, 80), a: /^[ATEB]$/.test(x.a) ? x.a : 'A', g: String(x.g || '').trim().slice(0, 60), c: String(x.c || '').trim().slice(0, 10) })).filter(x => x.n).slice(0, 600);
    return { ok: true, liste: L };
  }
  return { ok: false, error: err || 'IA indisponible' };
}
