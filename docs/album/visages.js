/* Alexis Événementiel 81 — reconnaissance des visages (« Retrouvez les photos où vous apparaissez »)
   - Photographe (Mac) : analyse à l'avance les photos de l'album → empreintes de visages enregistrées
     dans _apercus/_visages.json, jamais envoyées aux invités.
   - Invité (téléphone, après accord explicite) : l'empreinte de son selfie est calculée dans son navigateur,
     le script compare côté serveur et ne renvoie que les photos où il apparaît.
   Bibliothèque : @vladmandic/face-api (descripteur 128 dimensions). */
const FA = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15";
let faceapi = null, loaded = {};
export const SEUIL = 0.5;   // distance euclidienne max entre deux visages de la même personne

export async function charger(ssd, st){
  if(!faceapi){ st && st("Chargement de la reconnaissance des visages…"); faceapi = await import(FA + "/dist/face-api.esm.js");
    try{ await faceapi.tf.setBackend("webgl"); await faceapi.tf.ready(); }catch(e){ await faceapi.tf.setBackend("cpu"); await faceapi.tf.ready(); } }   // certains iPhone refusent WebGL : calcul plus lent mais fiable
  const N = faceapi.nets, M = FA + "/model/";
  const need = [ssd ? "ssdMobilenetv1" : "tinyFaceDetector", "faceLandmark68Net", "faceRecognitionNet"].filter(n => !loaded[n]);
  for(const n of need){ await N[n].loadFromUri(M); loaded[n] = 1; }
  return faceapi;
}
const opts = ssd => ssd ? new faceapi.SsdMobilenetv1Options({ minConfidence: .45 }) : new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: .4 });

/* empreinte 128 nombres ↔ texte compact (octets signés, base64) */
export function pack(d){ const q = new Int8Array(128); for(let i = 0; i < 128; i++) q[i] = Math.max(-127, Math.min(127, Math.round(d[i] * 500))); let s = ""; new Uint8Array(q.buffer).forEach(b => s += String.fromCharCode(b)); return btoa(s); }

async function image(src){
  const b = src instanceof Blob ? src : await (await fetch(src)).blob();
  const bmp = await createImageBitmap(b, { imageOrientation: "from-image" });
  const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height; c.getContext("2d").drawImage(bmp, 0, 0); return c;
}
/* tous les visages d'une image : [[x, y, l, h (0–1), empreinte]] */
export async function visages(src, ssd){
  const c = await image(src);
  const r = await faceapi.detectAllFaces(c, opts(ssd)).withFaceLandmarks().withFaceDescriptors();
  return r.filter(x => x.detection.box.width >= 40).map(x => { const b = x.detection.box;
    return [+(b.x / c.width).toFixed(3), +(b.y / c.height).toFixed(3), +(b.width / c.width).toFixed(3), +(b.height / c.height).toFixed(3), pack(x.descriptor)]; });
}
/* selfie : le plus grand visage, plus une petite version JPEG (600 px) pour que le photographe puisse vérifier */
export async function selfie(file){
  const c = await image(file);
  const r = await faceapi.detectAllFaces(c, opts(false)).withFaceLandmarks().withFaceDescriptors();
  if(!r.length) return null;
  const best = r.sort((a, b) => b.detection.box.area - a.detection.box.area)[0];
  const k = Math.min(1, 600 / Math.max(c.width, c.height)), s = document.createElement("canvas"); s.width = Math.round(c.width * k); s.height = Math.round(c.height * k); s.getContext("2d").drawImage(c, 0, 0, s.width, s.height);
  const jpg = s.toDataURL("image/jpeg", .8).split(",")[1];
  return { d: pack(best.descriptor), v: Array.from(best.descriptor), jpg, n: r.length };
}

/* téléphone de l'invité : cherche son visage dans une photo ; renvoie la plus petite distance (9 = aucun visage) */
export function unpack(b64){ const t = atob(b64), v = new Array(128); for(let i = 0; i < 128; i++) v[i] = ((t.charCodeAt(i) << 24) >> 24) / 500; return v; }
export async function distance(src, me){
  const c = await image(src);
  const r = await faceapi.detectAllFaces(c, opts(false)).withFaceLandmarks().withFaceDescriptors();
  let best = 9; r.forEach(x => { let s = 0; for(let i = 0; i < 128; i++){ const d = x.descriptor[i] - me[i]; s += d * d; } best = Math.min(best, Math.sqrt(s)); });
  return best;
}
