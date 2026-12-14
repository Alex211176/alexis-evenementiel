/* Liens courts pour les QR codes : https://alexisevenementiel.fr/L/AB12CD
   En MAJUSCULES, le QR code passe en mode « alphanumérique » : bien plus petit, il se lit de loin (écran géant, table, t-shirt).
   COURT(url) → { qr, texte, url } ; en cas de souci, le lien long est gardé (le QR marche toujours). */
window.COURT = (() => {
  const API = "https://script.google.com/macros/s/AKfycbx4f9TCyf_5gSg3_CD9DtFMX45YSn1AqL-1Uu4kjCdcNURv4-fl-LacbxgfHDmk6XFePQ/exec";
  const memo = {};
  return async url => { url = String(url).replace(/^https?:\/\/(www\.)?alexisevenementiel\.fr/i, "https://alexisevenementiel.fr");
    if(memo[url]) return memo[url];
    try{ const r = await (await fetch(API, { method: "POST", body: JSON.stringify({ action: "short", url }) })).json(); if(!r.ok) throw new Error(r.error);
      return memo[url] = { qr: "HTTPS://ALEXISEVENEMENTIEL.FR/L/" + r.id, texte: "alexisevenementiel.fr/l/" + r.id.toLowerCase(), url: "https://alexisevenementiel.fr/l/" + r.id.toLowerCase() }; }
    catch(e){ return { qr: url, texte: url.replace(/^https:\/\//, ""), url }; } };
})();
