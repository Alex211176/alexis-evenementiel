/* Alexis Événementiel 81 — encodeur MPEG audio Layer II (« MP2 ») dans le navigateur, sans rien installer.
   Sert à produire le message d'accueil du téléphone livre d'or exactement au format qu'il attend :
   fichier « OGM.MP3 » = MPEG-2 Layer II, 16 000 Hz, mono, 80 kb/s (vérifié sur le fichier d'origine du téléphone).
   D'après l'encodeur MP2 de FFmpeg (F. Bellard, LGPL 2.1), réécrit en JavaScript (calcul en nombres à virgule). */
const ENW = [0, -1, -1, -1, -1, -1, -1, -2, -2, -2, -2, -3, -3, -4, -4, -5, -5, -6, -7, -7, -8, -9, -10, -11, -13, -14, -16, -17, -19, -21, -24, -26, -29, -31, -35, -38, -41, -45, -49, -53, -58, -63, -68, -73, -79, -85, -91, -97, -104, -111, -117, -125, -132, -139, -147, -154, -161, -169, -176, -183, -190, -196, -202, -208, 213, 218, 222, 225, 227, 228, 228, 227, 224, 221, 215, 208, 200, 189, 177, 163, 146, 127, 106, 83, 57, 29, -2, -36, -72, -111, -153, -197, -244, -294, -347, -401, -459, -519, -581, -645, -711, -779, -848, -919, -991, -1064, -1137, -1210, -1283, -1356, -1428, -1498, -1567, -1634, -1698, -1759, -1817, -1870, -1919, -1962, -2001, -2032, -2057, -2075, -2085, -2087, -2080, -2063, 2037, 2000, 1952, 1893, 1822, 1739, 1644, 1535, 1414, 1280, 1131, 970, 794, 605, 402, 185, -45, -288, -545, -814, -1095, -1388, -1692, -2006, -2330, -2663, -3004, -3351, -3705, -4063, -4425, -4788, -5153, -5517, -5879, -6237, -6589, -6935, -7271, -7597, -7910, -8209, -8491, -8755, -8998, -9219, -9416, -9585, -9727, -9838, -9916, -9959, -9966, -9935, -9863, -9750, -9592, -9389, -9139, -8840, -8492, -8092, -7640, -7134, 6574, 5959, 5288, 4561, 3776, 2935, 2037, 1082, 70, -998, -2122, -3300, -4533, -5818, -7154, -8540, -9975,-11455,-12980,-14548,-16155,-17799,-19478,-21189,-22929,-24694,-26482,-28289,-30112,-31947,-33791,-35640,-37489,-39336,-41176,-43006,-44821,-46617,-48390,-50137,-51853,-53534,-55178,-56778,-58333,-59838,-61289,-62684,-64019,-65290,-66494,-67629,-68692,-69679,-70590,-71420,-72169,-72835,-73415,-73908,-74313,-74630,-74856,-74992, 75038,];
/* fenêtre d'analyse 512 points (norme ISO 11172-3, table C) */
const C = new Float64Array(512);
for(let i = 0; i <= 256; i++){ const v = ENW[i] / 65536 / 32; /* table FFmpeg = fenêtre de synthèse D = 32 × C */ C[i] = v; if(i) C[512 - i] = (i & 63) ? -v : v; }
const M = []; for(let k = 0; k < 32; k++){ const r = new Float64Array(64); for(let i = 0; i < 64; i++) r[i] = Math.cos((2 * k + 1) * (i - 16) * Math.PI / 64); M.push(r); }
const STEPS = [3, 5, 7, 9, 15, 31, 63, 127, 255, 511, 1023, 2047, 4095, 8191, 16383, 32767, 65535];
const QBITS = [-5, -7, 3, -10, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
const QSNR = [70, 110, 160, 208, 253, 316, 378, 439, 499, 559, 620, 680, 740, 800, 861, 920, 980];
const SMR = [30, 17, 16, 10, 3, 12, 8, 2.5, 5, 5, 6, 6, 5, 6, 10, 6, -4, -10, -21, -30, -42, -55, -68, -75, -75, -75, -75, -75, -91, -107, -110, -108];
const NSF = [3, 2, 1, 2];
/* table d'allocation MPEG-2 « bas débit » (ISO 13818-3, table B.1) : 30 sous-bandes */
const T4 = [[4, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14], 4, [3, 0, 1, 3, 4, 5, 6, 7], 7, [2, 0, 1, 3], 19];
const ALLOC = []; for(let i = 0; i < T4.length; i += 2) for(let n = 0; n < T4[i + 1]; n++) ALLOC.push(T4[i]);
const SBLIMIT = 30;
const SF = Float64Array.from({ length: 64 }, (_, i) => Math.pow(2, (3 - i) / 3));
const TQB = QBITS.map(v => 12 * (v < 0 ? -v : v * 3));
const sdiff = d => d <= -3 ? 0 : d < 0 ? 1 : d === 0 ? 2 : d < 3 ? 3 : 4;

function Bits(n){ const b = new Uint8Array(n); let pos = 0; return { b, put(nb, v){ for(let i = nb - 1; i >= 0; i--){ if((v >>> i) & 1) b[pos >> 3] |= 0x80 >> (pos & 7); pos++; } }, get pos(){ return pos; } }; }

/* pcm : Float32Array mono à 16 000 Hz (valeurs -1…1) → Uint8Array du fichier MP2 */
export function encodeMp2(pcm, { rate = 16000, kbps = 80 } = {}){
  const LSF_RATES = { 22050: 0, 24000: 1, 16000: 2 }, BR = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
  const fi = LSF_RATES[rate], bi = BR.indexOf(kbps); if(fi === undefined || bi < 1) throw new Error("format non géré");
  const a = kbps * 1000 * 1152 / (rate * 8), frameBits = Math.floor(a) * 8, fracInc = Math.floor((a - Math.floor(a)) * 65536);
  const nFrames = Math.ceil((pcm.length + 481) / 1152), out = new Uint8Array(nFrames * (frameBits / 8 + 1));
  let op = 0, frac = 0; const X = new Float64Array(512), Y = new Float64Array(64);
  let src = 0;
  for(let f = 0; f < nFrames; f++){
    /* 1. banc de filtres : 36 blocs de 32 échantillons → 32 sous-bandes */
    const sb = []; for(let t = 0; t < 36; t++){
      X.copyWithin(32, 0, 480); for(let i = 31; i >= 0; i--){ X[i] = src < pcm.length ? pcm[src] : 0; src++; }
      for(let i = 0; i < 64; i++){ let s = 0; for(let j = 0; j < 8; j++) s += C[i + 64 * j] * X[i + 64 * j]; Y[i] = s; }
      const S = new Float64Array(32); for(let k = 0; k < SBLIMIT; k++){ const m = M[k]; let s = 0; for(let i = 0; i < 64; i++) s += m[i] * Y[i]; S[k] = s; }
      sb.push(S); }
    /* 2. facteurs d'échelle (3 par sous-bande) et leur code de transmission */
    const scf = [], scode = [];
    for(let j = 0; j < SBLIMIT; j++){ const s3 = [0, 0, 0];
      for(let p = 0; p < 3; p++){ let vmax = 0; for(let k = 0; k < 12; k++) vmax = Math.max(vmax, Math.abs(sb[p * 12 + k][j]));
        let ix = 0; while(ix < 62 && vmax <= SF[ix + 1]) ix++; s3[p] = ix; }
      const d1 = sdiff(s3[0] - s3[1]), d2 = sdiff(s3[1] - s3[2]); let code;
      switch(d1 * 5 + d2){
        case 0: case 4: case 19: case 20: case 24: code = 0; break;
        case 1: case 2: case 21: case 22: code = 3; s3[2] = s3[1]; break;
        case 3: case 23: code = 3; s3[1] = s3[2]; break;
        case 5: case 9: case 14: code = 1; s3[1] = s3[0]; break;
        case 6: case 7: case 10: case 11: case 12: code = 2; s3[1] = s3[2] = s3[0]; break;
        case 13: case 18: code = 2; s3[0] = s3[1] = s3[2]; break;
        case 15: case 16: case 17: code = 2; s3[0] = s3[2] = s3[1]; break;
        case 8: code = 2; if(s3[0] > s3[2]) s3[0] = s3[2]; s3[1] = s3[2] = s3[0]; break; }
      scf.push(s3); scode.push(code); }
    /* 3. répartition des bits (même méthode que FFmpeg) */
    let maxBits = frameBits; frac += fracInc; let pad = 0; if(frac >= 65536){ frac -= 65536; pad = 1; maxBits += 8; }
    const alloc = new Array(SBLIMIT).fill(0), st = new Array(SBLIMIT).fill(0), smr = SMR.slice(0, SBLIMIT).map(v => Math.trunc(v * 10));
    let cur = 32; for(let i = 0; i < SBLIMIT; i++) cur += ALLOC[i][0];
    for(;;){ let mx = -1e9, ms = -1; for(let i = 0; i < SBLIMIT; i++) if(st[i] !== 2 && smr[i] > mx){ mx = smr[i]; ms = i; }
      if(ms < 0) break; const A = ALLOC[ms]; let inc;
      if(st[ms] === 0) inc = 2 + NSF[scode[ms]] * 6 + TQB[A[1]]; else inc = TQB[A[alloc[ms] + 1]] - TQB[A[alloc[ms]]];
      if(cur + inc <= maxBits){ const b = ++alloc[ms]; cur += inc; smr[ms] = Math.trunc(SMR[ms] * 10) - QSNR[A[b]]; st[ms] = b === (1 << A[0]) - 1 ? 2 : 1; }
      else st[ms] = 2; }
    /* 4. écriture de la trame */
    const w = Bits(maxBits / 8);
    w.put(12, 0xfff); w.put(1, 0); w.put(2, 2); w.put(1, 1); w.put(4, bi); w.put(2, fi); w.put(1, pad); w.put(1, 0); w.put(2, 3); w.put(2, 0); w.put(1, 0); w.put(1, 1); w.put(2, 0);
    for(let i = 0; i < SBLIMIT; i++) w.put(ALLOC[i][0], alloc[i]);
    for(let i = 0; i < SBLIMIT; i++) if(alloc[i]) w.put(2, scode[i]);
    for(let i = 0; i < SBLIMIT; i++) if(alloc[i]){ const s = scf[i]; if(scode[i] === 0){ w.put(6, s[0]); w.put(6, s[1]); w.put(6, s[2]); } else if(scode[i] === 2) w.put(6, s[0]); else { w.put(6, s[0]); w.put(6, s[2]); } }
    for(let p = 0; p < 3; p++) for(let l = 0; l < 12; l += 3) for(let i = 0; i < SBLIMIT; i++){ const b = alloc[i]; if(!b) continue;
      const qi = ALLOC[i][b], steps = STEPS[qi], inv = 1 / SF[scf[i][p]], q = [0, 0, 0];
      for(let m = 0; m < 3; m++){ let v = Math.floor((sb[p * 12 + l + m][i] * inv + 1) * steps * .5); q[m] = v < 0 ? 0 : v >= steps ? steps - 1 : v; }
      const nb = QBITS[qi]; if(nb < 0) w.put(-nb, q[0] + steps * (q[1] + steps * q[2])); else { w.put(nb, q[0]); w.put(nb, q[1]); w.put(nb, q[2]); } }
    out.set(w.b, op); op += w.b.length;
  }
  return out.slice(0, op);
}

/* n'importe quel enregistrement (webm, m4a, wav…) → OGM.MP3 au format du téléphone */
export async function versOGM(blob){
  const ab = await blob.arrayBuffer(), ctx = new (window.AudioContext || window.webkitAudioContext)();
  const buf = await new Promise((ok, ko) => { const p = ctx.decodeAudioData(ab, ok, ko); if(p && p.then) p.then(ok, ko); }); ctx.close && ctx.close();
  const n = Math.ceil(buf.duration * 16000), off = new OfflineAudioContext(1, n, 16000), s = off.createBufferSource(); s.buffer = buf; s.connect(off.destination); s.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  let pk = 0; for(let i = 0; i < pcm.length; i++) pk = Math.max(pk, Math.abs(pcm[i]));
  if(pk > 0){ const g = Math.min(8, .89 / pk); for(let i = 0; i < pcm.length; i++) pcm[i] *= g; }   // niveau régulier (≈ -1 dB), sans saturer
  return new Blob([encodeMp2(pcm)], { type: "audio/mpeg" });
}
