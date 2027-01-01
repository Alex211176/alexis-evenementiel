/* Révélation : une photo qui vient d'arriver (description pas encore écrite) ne doit pas perdre son prénom.
   Usage : node scripts/essai-revelation-description.js */
const src = require("fs").readFileSync(__dirname + "/../apps-script/best-of/Code.gs", "utf8");
const m = src.match(/function rvMinis_\(files\) \{[\s\S]*?\n\}/)[0];
const ecrits = [];
const rvImages_ = L => Object.fromEntries(L.map(f => [f.id, { t: "image/jpeg", b: "AAAA" }]));
const UrlFetchApp = { fetchAll: L => { ecrits.push(...L); return []; } }, RV_API = "api", rvH_ = () => ({});
eval(m + "\nrvMinis_([{ id: 'neuve', d: {}, thumbnailLink: 'x' }, { id: 'complete', d: { invite: 'Anna', le: '20h40', rv: 1 }, thumbnailLink: 'x' }, { id: 'faite', d: { invite: 'Aude', rv: 1, m: 'x' }, thumbnailLink: 'x' }]);");
const ids = ecrits.map(r => r.url), d = JSON.parse(JSON.parse(ecrits.find(r => r.url === "api/complete").payload).description);
const ok = ids.length === 1 && d.invite === "Anna" && d.rv === 1 && /^data:image/.test(d.m);
console.log(ok ? "OK : photo neuve laissée, miniature ajoutée sans perdre le prénom" : "ÉCHEC " + JSON.stringify(ids)); process.exit(ok ? 0 : 1);
