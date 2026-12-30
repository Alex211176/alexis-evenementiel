/* 📦 Mur de cubes : le moteur, sans interface (utilisé par cubes.js et par scripts/essai-cubes.js).
   Tout se calcule dans le navigateur. Une photo prise dans le cube = l'ouverture (4 coins « in ») et le bord extérieur (4 coins « ex »),
   en fractions de la photo, dans l'ordre haut-gauche, haut-droit, bas-droit, bas-gauche. */
export const BORD = .105;   // épaisseur du cadre dans une case, en fraction de la case

/* ---------- plan du mur : combien de colonnes et de rangées, où vont le titre et les cases libres ---------- */
export const FORMATS = { libre: 0, carre: 1, p32: 3 / 2, p23: 2 / 3, a4p: 1 / Math.SQRT2, a4l: Math.SQRT2, ecran: 16 / 9 };
const oppose = (p, c, r) => [c - 1 - p[0], r - 1 - p[1]];
/* titre : "non", "auto" (grand au centre si ça tombe bien, sinon une case) */
export function plan(n, { format = "libre", titre = "auto", cols = 0 } = {}){
  if(n < 1) return { c: 1, r: 1, cells: [{ t: "vide", x: 0, y: 0, k: 1 }] };
  const A = FORMATS[format] || 0, L = [];
  for(let c = cols || 1; c <= (cols || n + 4); c++) for(let r = 1; r <= n + 4; r++) for(const T of titre === "non" ? [0] : [1, 2]){
    if(T === 2 && (n < 8 || c % 2 || r % 2 || c < 4 || r < 4)) continue;
    const e = c * r - n - T * T; if(e < 0 || e > Math.max(4, c, r)) continue;
    const a = A || c / r; if(!A && !cols && (a > 1.8 || a < .55) && n > 2) continue;
    const s = Math.min(a / c, 1 / r), part = n * s * s / a;   // part de l'image occupée par des photos
    const centre = c % 2 && r % 2, sym = T === 1 ? centre && e % 2 === 0 : T === 2 ? e % 2 === 0 : e % 2 === 0 || centre || (c % 2 || r % 2);
    L.push({ c, r, T, e, note: part - (sym ? 0 : .07) - (A ? 0 : .12 * Math.abs(Math.log(a))) + (T === 2 ? .1 : 0) });
  }
  if(!L.length) return plan(n, { format, titre: "non", cols: Math.ceil(Math.sqrt(n)) });
  const m = L.reduce((a, b) => b.note > a.note + 1e-9 ? b : a), { c, r, T } = m, pris = [], cells = [], est = (x, y) => pris.some(p => p[0] === x && p[1] === y);
  if(T){ const x = Math.floor((c - T) / 2), y = Math.floor((r - T) / 2); cells.push({ t: "titre", x, y, k: T }); for(let i = 0; i < T; i++) for(let j = 0; j < T; j++) pris.push([x + i, y + j]); }
  let e = m.e; const vide = p => { pris.push(p); cells.push({ t: "vide", x: p[0], y: p[1], k: 1 }); e--; };
  /* une case libre seule va sur un axe de symétrie, les autres par paires opposées, le plus loin possible les unes des autres */
  if(e % 2){ const mx = (c - 1) / 2, my = (r - 1) / 2; if(c % 2 && r % 2 && !est(mx, my)) vide([mx, my]); else if(c % 2 && !est(mx, r - 1)) vide([mx, r - 1]); else if(r % 2 && !est(c - 1, my)) vide([c - 1, my]); }
  while(e > 0){ let b = null, bn = -1;
    for(let y = 0; y < r; y++) for(let x = 0; x < c; x++){ if(est(x, y)) continue; const o = oppose([x, y], c, r), seul = o[0] === x && o[1] === y; if(e > 1 && (seul || est(...o))) continue;
      const d = p => pris.length ? Math.min(...pris.map(q => Math.hypot(p[0] - q[0], p[1] - q[1]))) : 0, nt = Math.min(d([x, y]), e > 1 ? Math.min(d(o), Math.hypot(x - o[0], y - o[1])) : 99) + (pris.length ? 0 : Math.hypot(x - (c - 1) / 2, y - (r - 1) / 2)) + (e === 1 ? (x + y) * 1e-3 : 0);
      if(nt > bn + 1e-9){ bn = nt; b = [x, y]; } }
    if(!b){ for(let y = r - 1; y >= 0 && !b; y--) for(let x = c - 1; x >= 0 && !b; x--) if(!est(x, y)) b = [x, y]; vide(b); continue; }
    const deux = e > 1; vide(b); if(deux) vide(oppose(b, c, r)); }
  let i = 0; for(let y = 0; y < r; y++) for(let x = 0; x < c; x++) if(!est(x, y)) cells.push({ t: "photo", i: i++, x, y, k: 1 });
  return { c, r, cells };
}

/* ---------- découpe : chaque photo redressée pour que tous les cubes aient exactement la même forme ---------- */
/* homographie du carré unité vers 4 points */
function homo(p){
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p, dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3, D = dx1 * dy2 - dx2 * dy1 || 1e-9;
  const g = (dx3 * dy2 - dx2 * dy3) / D, h = (dx1 * dy3 - dx3 * dy1) / D;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h];
}
const proj = (H, u, v) => { const w = H[6] * u + H[7] * v + 1; return [(H[0] * u + H[1] * v + H[2]) / w, (H[3] * u + H[4] * v + H[5]) / w]; };
/* src : ImageData ; q : { in, ex } en fractions ; S : côté de la case en pixels. L'intérieur suit l'ouverture, le cadre est étiré entre l'ouverture et son bord. */
export function decoupe(src, q, S, gain){
  const { width: W, height: Ht, data: D } = src, out = new ImageData(S, S), O = out.data, B = BORD, K = 1 - 2 * B, px = p => p.map(([x, y]) => [x * W, y * Ht]), HI = homo(px(q.in)), HE = homo(px(q.ex)), g = gain || [1, 1, 1];
  const lin = [0, 1, 2].map(k => Float32Array.from({ length: 256 }, (_, v) => { const x = v / 255, y = x * g[k]; return 255 * (g[k] > 1 ? 1 - Math.pow(1 - x, g[k]) + (y - (1 - Math.pow(1 - x, g[k]))) * (1 - x) : y); }));   // éclaircir sans brûler les blancs
  for(let j = 0; j < S; j++) for(let i = 0; i < S; i++){
    const u = ((i + .5) / S - B) / K, v = ((j + .5) / S - B) / K; let X, Y;
    if(u >= 0 && u <= 1 && v >= 0 && v <= 1) [X, Y] = proj(HI, u, v);
    else { const du = Math.abs(u - .5), dv = Math.abs(v - .5), m = Math.max(du, dv), a = .5 / m, ui = .5 + (u - .5) * a, vi = .5 + (v - .5) * a, t = Math.min(1, (m - .5) / (B / K)), P = proj(HI, ui, vi), Q = proj(HE, ui, vi); X = P[0] + (Q[0] - P[0]) * t; Y = P[1] + (Q[1] - P[1]) * t; }
    X = Math.min(W - 1.001, Math.max(0, X - .5)); Y = Math.min(Ht - 1.001, Math.max(0, Y - .5));
    const x = X | 0, y = Y | 0, fx = X - x, fy = Y - y, a = (y * W + x) * 4, b = a + W * 4, o = (j * S + i) * 4;
    for(let k = 0; k < 3; k++) O[o + k] = lin[k][Math.round((D[a + k] * (1 - fx) + D[a + 4 + k] * fx) * (1 - fy) + (D[b + k] * (1 - fx) + D[b + 4 + k] * fx) * fy)];
    O[o + 3] = 255;
  }
  return out;
}

/* ---------- teinte : le cadre est le même objet sur toutes les photos, il sert de repère de couleur ---------- */
export function teinteCadre(t){   // médiane du cadre d'une case découpée
  const S = t.width, D = t.data, L = [[], [], []], B = BORD * S;
  for(let j = 0; j < S; j += 3) for(let i = 0; i < S; i += 3){ const m = Math.min(i, j, S - 1 - i, S - 1 - j); if(m < B * .2 || m > B * .85) continue; const o = (j * S + i) * 4; for(let k = 0; k < 3; k++) L[k].push(D[o + k]); }
  return L.map(l => l.sort((a, b) => a - b)[l.length >> 1]);
}
export const mediane = T => [0, 1, 2].map(k => T.map(t => t[k]).sort((a, b) => a - b)[T.length >> 1]);
export const gains = (t, cible, force = .85) => t.map((v, k) => Math.min(1.5, Math.max(.65, Math.pow(cible[k] / Math.max(8, v), force))));

/* ---------- cube vide : le vrai cadre (médiane de toutes les photos, les mains disparaissent) et un fond noir ---------- */
export function cubeVide(tuiles){
  const S = tuiles[0].width, out = new ImageData(S, S), O = out.data, L = tuiles.length > 25 ? tuiles.filter((_, i) => i % Math.ceil(tuiles.length / 25) === 0) : tuiles, B = BORD * S, tmp = new Array(L.length);
  for(let j = 0; j < S; j++) for(let i = 0; i < S; i++){ const o = (j * S + i) * 4, m = Math.min(i, j, S - 1 - i, S - 1 - j);
    if(m > B * 1.45){ const d = Math.hypot(i / S - .5, j / S - .42), f = 26 - 22 * Math.min(1, d * 1.5); O[o] = f + 2; O[o + 1] = f; O[o + 2] = f + 1; }
    else { const c = Math.min(1, Math.max(0, (m - B) / (B * .45))); for(let k = 0; k < 3; k++){ for(let z = 0; z < L.length; z++) tmp[z] = L[z].data[o + k]; tmp.sort((a, b) => a - b); O[o + k] = tmp[L.length >> 1] * (1 - c) + 10 * c; } }
    O[o + 3] = 255; }
  return out;
}
