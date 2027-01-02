/* 📦 Mur de cubes : le moteur, sans interface (utilisé par cubes.js et par scripts/essai-cubes.js).
   Tout se calcule dans le navigateur. Un cube repéré = les 4 coins de son bord extérieur, en fractions de la photo :
   haut-gauche, haut-droit, bas-droit, bas-gauche. */
export let BORD = .105; export const bord = v => { BORD = Math.max(.105, v || 0); };   // épaisseur du cadre dans une case, en fraction de la case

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
/* éclaircir sans brûler les blancs */
const courbes = g => [0, 1, 2].map(k => Float32Array.from({ length: 256 }, (_, v) => { const x = v / 255; return 255 * (g[k] > 1 ? 1 - Math.pow(1 - x, g[k]) : x * g[k]); }));
/* src : ImageData ; q : bord extérieur du cube (fractions) ; S : côté de la case en pixels. Le bord seul suffit : c'est toujours le même objet. */
export function decoupe(src, q, S, gain){
  const { width: W, height: Ht, data: D } = src, out = new ImageData(S, S), O = out.data, H = homo(q.map(([x, y]) => [x * W, y * Ht])), g = gain || [1, 1, 1], R = .008, K = 1 - 2 * R;   // R : on rentre un peu dans le papier, jamais de liseré noir
  const lin = courbes(g);
  const L = Math.hypot((q[1][0] - q[0][0]) * W, (q[1][1] - q[0][1]) * Ht), N = Math.max(1, Math.min(4, Math.round(L / S)));   // plusieurs points par pixel quand on réduit : pas de crénelage
  for(let j = 0; j < S; j++) for(let i = 0; i < S; i++){ let r = 0, v = 0, b = 0;
    for(let n = 0; n < N; n++) for(let m = 0; m < N; m++){
      let [X, Y] = proj(H, R + K * (i + (m + .5) / N) / S, R + K * (j + (n + .5) / N) / S); X = Math.min(W - 1.001, Math.max(0, X - .5)); Y = Math.min(Ht - 1.001, Math.max(0, Y - .5));
      const x = X | 0, y = Y | 0, fx = X - x, fy = Y - y, a = (y * W + x) * 4, c = a + W * 4, p0 = (1 - fx) * (1 - fy), p1 = fx * (1 - fy), p2 = (1 - fx) * fy, p3 = fx * fy;
      r += D[a] * p0 + D[a + 4] * p1 + D[c] * p2 + D[c + 4] * p3; v += D[a + 1] * p0 + D[a + 5] * p1 + D[c + 1] * p2 + D[c + 5] * p3; b += D[a + 2] * p0 + D[a + 6] * p1 + D[c + 2] * p2 + D[c + 6] * p3; }
    const o = (j * S + i) * 4, z = N * N; O[o] = lin[0][Math.round(r / z)]; O[o + 1] = lin[1][Math.round(v / z)]; O[o + 2] = lin[2][Math.round(b / z)]; O[o + 3] = 255; }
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

export function teinter(t, g){ const o = new ImageData(new Uint8ClampedArray(t.data), t.width, t.height), D = o.data, L = courbes(g); for(let i = 0; i < D.length; i += 4) for(let k = 0; k < 3; k++) D[i + k] = L[k][D[i + k]]; return o; }

/* ---------- cube vide : le vrai cadre (médiane de toutes les photos, les mains disparaissent) et un fond noir ---------- */
/* profondeur du cadre sur chaque côté (gauche, haut, droite, bas) : jusqu'où la couleur du bord continue vers l'intérieur, loin des coins (équerres) */
export function profondeurs(t){
  const S = t.width, D = t.data, px = (u, v) => { const o = (Math.min(S - 1, v * S | 0) * S + Math.min(S - 1, u * S | 0)) * 4; return [D[o], D[o + 1], D[o + 2]]; }, med = L => [0, 1, 2].map(k => L.map(c => c[k]).sort((a, b) => a - b)[L.length >> 1]);
  return [(a, d) => [d, a], (a, d) => [a, d], (a, d) => [1 - d, a], (a, d) => [a, 1 - d]].map(f => { const ligne = d => Array.from({ length: 41 }, (_, i) => px(...f(.24 + .52 * i / 40, d))), c = casier(...med([.03, .04, .05, .06].flatMap(ligne))); let d = .06;
    const autre = z => { const a = casier(...z); return Math.hypot(a[0] - c[0], a[1] - c[1]) >= 1.7 || Math.abs(a[2] - c[2]) >= 3; }; for(; d < .24; d += .004) if(ligne(d).filter(autre).length > 20) break;
    if(d >= .24) return .14; const dedans = med(ligne(d + .02)), bois = med(ligne(.05)), clair = z => z[0] + z[1] + z[2]; if(clair(dedans) < clair(bois)) return Math.max(.12, d);   // fond sombre : jamais plus fin que le cadre en kraft, ses parois changent vite de teinte
    while(d > .06 && ligne(d).filter(autre).length > 2) d -= .004; return d; });   // mur clair derrière : on s'arrête au premier point du mur, sinon un liseré blanc reste
}
export function cubeVide(tuiles){
  const S = tuiles[0].width, out = new ImageData(S, S), O = out.data, L = tuiles.length > 25 ? tuiles.filter((_, i) => i % Math.ceil(tuiles.length / 25) === 0) : tuiles, tmp = new Array(L.length);
  for(let j = 0; j < S; j++) for(let i = 0; i < S; i++){ const o = (j * S + i) * 4, m = Math.min(i, j, S - 1 - i, S - 1 - j); if(m > S * .28) continue; for(let k = 0; k < 3; k++){ for(let z = 0; z < L.length; z++) tmp[z] = L[z].data[o + k]; tmp.sort((a, b) => a - b); O[o + k] = tmp[L.length >> 1]; } O[o + 3] = 255; }
  const P = out.bords = profondeurs(out), w = .014 * S;
  /* trop peu de photos pour effacer les bras posés en bas : la paroi du bas (elle seule, jusqu'aux angles) reprend celle du haut */
  if(L.length < 26){ const r = P[1] / P[3]; for(let j = Math.floor(S * (1 - P[3])); j < S; j++) for(let i = 0; i < S; i++){ const t = (S - 1 - j) / P[3]; if(t > i / P[0] || t > (S - 1 - i) / P[2]) continue; const a = (Math.min(S - 1, Math.round((S - 1 - j) * r)) * S + i) * 4, o = (j * S + i) * 4; for(let k = 0; k < 3; k++) O[o + k] = O[a + k]; } }
  /* l'intérieur devient noir, avec un bord à peine fondu */
  for(let j = 0; j < S; j++) for(let i = 0; i < S; i++){ const o = (j * S + i) * 4, e = Math.min(i - P[0] * S, j - P[1] * S, S - 1 - i - P[2] * S, S - 1 - j - P[3] * S), c = Math.min(1, Math.max(0, e / w + 1)); if(!c) continue; const d = Math.hypot(i / S - .5, j / S - .42), f = 10 + 14 * Math.max(0, 1 - d * 2) ** 2; for(let k = 0; k < 3; k++) O[o + k] = O[o + k] * (1 - c) + (f + (k ? 0 : 1)) * c; O[o + 3] = 255; }
  return out;
}

/* ---------- repérage : y a-t-il un cube dans la photo, et où exactement ? ----------
   1. pixels couleur kraft ; 2. recherche d'un cadre carré rempli de kraft sur ses quatre côtés, avec autre chose dedans et dehors ;
   3. chaque bord est suivi point par point puis ajusté par une droite qui ignore les mains et les bras. Renvoie null s'il n'y a pas de cube. */
function kraft(d, n, V = LUM[0]){
  const m = new Uint8Array(n), [kr, kg, kb, hm, rose] = V, mini = 50 * kr;
  for(let i = 0, o = 0; i < n; i++, o += 4){ const r = d[o] * kr, g = d[o + 1] * kg, b = d[o + 2] * kb; if(r < mini || r <= g || g <= b) continue; const c = r - b, h = 60 * (g - b) / c, s = c / r; if(h >= 13 && h <= hm && s >= .24 && s <= .85 && !(rose && h < 40 && s < rose)) m[i] = 1; }
  return m;
}
/* la dernière lecture écarte les teintes rosées et pâles : mur saumon ou beige juste à côté du cube, qui se confondait avec le bois (soirée du 31/12) */
/* 💡 la lumière change la couleur du bois : paroi très éclairée (jaune pâle), ampoules chaudes, éclairage froid ou coloré. Si le repérage habituel n'est pas sûr,
   on recommence avec la photo rééquilibrée (rouge, vert, bleu) et une teinte maximale ; il faut alors un cadre plus net. */
const LUM = [[1, 1, 1, 48], [1, 1, 1, 58], [.93, 1, 1.25, 54], [.86, 1, 1.5, 54], [1.12, 1, .87, 54], [1.25, 1, .77, 54], [1.08, .95, 1.05, 54], [.95, 1.08, .95, 54],
  [1, 1, 1, 64, .52]], SURL = 1.48;
/* cube d'une autre couleur : appris sur UNE photo où les quatre coins ont été placés à la main. On compare ce qui est dans le cadre à tout le reste de l'image :
   table teinte (r, v) × lumière, étalée pour supporter les changements d'éclairage. Rend { t : table, bord : épaisseur du cadre }. */
const NC = 40, NL = 10, casier = (r, g, b) => { const s = r + g + b + 24; return [(r + 8) / s * NC, (g + 8) / s * NC, Math.sqrt((r * .3 + g * .59 + b * .11) / 256) * NL]; };
export function apprend(src, q){
  const { width: W, height: H, data: D } = src, P = homo(q.map(([x, y]) => [x * W, y * H])), px = (u, v) => { const [x, y] = proj(P, u, v), o = (Math.min(H - 1, Math.max(0, y | 0)) * W + Math.min(W - 1, Math.max(0, x | 0))) * 4; return [D[o], D[o + 1], D[o + 2]]; };
  const cote = [(t, d) => [d, t], (t, d) => [t, d], (t, d) => [1 - d, t]], med = L => [0, 1, 2].map(k => L.map(c => c[k]).sort((a, b) => a - b)[L.length >> 1]);   // gauche, haut, droite : le bas est souvent caché par des mains
  /* épaisseur : jusqu'où, vers l'intérieur, la couleur reste celle du bord */
  const ep = cote.map(f => { const ligne = d => Array.from({ length: 41 }, (_, i) => px(...f(.15 + .7 * i / 40, d))), c = med([.015, .025, .035].flatMap(ligne)); let d = .04; for(; d < .22; d += .005){ const l = ligne(d), ok = l.filter(z => { const a = casier(...z), b = casier(...c); return Math.hypot(a[0] - b[0], a[1] - b[1]) < 2.2 && Math.abs(a[2] - b[2]) < 1.9; }).length; if(ok < 21) break; } return d; }).sort((a, b) => a - b), bord = Math.max(.04, ep[1]);
  const F = new Float32Array(NC * NC * (NL + 1)), A = F.slice(), met = (T, c) => { const [a, b, l] = casier(...c); T[(Math.min(NL, l | 0) * NC + Math.min(NC - 1, b | 0)) * NC + Math.min(NC - 1, a | 0)]++; }; let nf = 0, na = 0;
  const cadre = new Uint8Array(W * H); for(let j = 0; j < 500; j++) for(let i = 0; i < 500; i++){ const u = (i + .5) / 500, v = (j + .5) / 500, m = Math.min(u, v, 1 - u, 1 - v); if(m > bord * 1.25) continue; const [x, y] = proj(P, u, v); if(x >= 0 && y >= 0 && x < W && y < H) cadre[(y | 0) * W + (x | 0)] = 1; if(m > .008 && m < bord * .92 && (v < 1 - bord || u < bord || u > 1 - bord) && Math.max(m, Math.min(Math.max(u, 1 - u), Math.max(v, 1 - v))) < .86){ met(F, px(u, v)); nf++; } }
  for(let y = 0; y < H; y += 2) for(let x = 0; x < W; x += 2) if(!cadre[y * W + x]){ const o = (y * W + x) * 4; met(A, [D[o], D[o + 1], D[o + 2]]); na++; }
  const etale = T => { for(const [pas, n, k] of [[1, NC, 2], [NC, NC, 2], [NC * NC, NL + 1, 1]]) for(let z = 0; z < k; z++){ const C = T.slice(); for(let i = 0; i < T.length; i++){ const c = Math.floor(i / pas) % n; T[i] = .5 * C[i] + .25 * (c ? C[i - pas] : C[i]) + .25 * (c < n - 1 ? C[i + pas] : C[i]); } } }; etale(F); etale(A);
  const auto = lumieres(src);   // déjà reconnu sans réglage ? alors la recherche automatique garde la main (voir trouve)
  return { q, auto: !!auto && auto.sur && auto.q.every((z, k) => Math.hypot(z[0] - q[k][0], (z[1] - q[k][1]) * H / W) < .05), t: Uint8Array.from(F, (f, i) => f / nf > 2e-4 && f / nf > .6 * A[i] / na ? 1 : 0), bord };
}
function masque(d, n, t){ const m = new Uint8Array(n); for(let i = 0, o = 0; i < n; i++, o += 4){ const [a, b, l] = casier(d[o], d[o + 1], d[o + 2]); m[i] = t[(Math.min(NL, l | 0) * NC + Math.min(NC - 1, b | 0)) * NC + Math.min(NC - 1, a | 0)]; } return m; }
function droite(P, tol){   // P : [t, v] ; v = a t + b, la droite qui a le plus de points à moins de tol
  let b = null, bn = 0; const n = P.length; if(n < 8) return null;
  for(let i = 0; i < n; i += 1) for(let j = i + Math.ceil(n / 4); j < n; j += 2){ const a = (P[j][1] - P[i][1]) / (P[j][0] - P[i][0]); if(!isFinite(a) || Math.abs(a) > .12) continue; const c = P[i][1] - a * P[i][0]; let k = 0; for(const p of P) if(Math.abs(p[1] - a * p[0] - c) <= tol) k++; if(k > bn){ bn = k; b = [a, c]; } }
  if(!b) return null; const Q = P.filter(p => Math.abs(p[1] - b[0] * p[0] - b[1]) <= tol), k = Q.length, mt = Q.reduce((s, p) => s + p[0], 0) / k, mv = Q.reduce((s, p) => s + p[1], 0) / k; let st = 0, sv = 0; for(const p of Q){ st += (p[0] - mt) ** 2; sv += (p[0] - mt) * (p[1] - mv); }
  const a = st ? sv / st : 0; return { a, b: mv - a * mt, part: k / n };
}
/* même appareil, même cube : un bras ou un verre qui sort du cube cache un côté et la recherche complète échoue. On regarde alors si le cube est
   toujours à une place déjà vue de façon certaine (à quelques pour cent près). L : [{ q, r : largeur / hauteur }]. */
export function memePlace(src, L, brut){ if(brut) return place1(src, L, brut); return place1(src, L) || place1(src, L, false, LUM[1]); }   // seconde lecture : paroi très éclairée
function place1(src, L, brut, V){
  const { width: W, height: H, data } = src; let M = null, B = null;
  for(const { q, r } of L){ if(Math.abs(r / (W / H) - 1) > .02) continue; M = M || kraft(data, W * H, V);
    const P = homo(q.map(([x, y]) => [x * W, y * H])), pts = (f, D) => D.flatMap(d => Array.from({ length: 40 }, (_, i) => proj(P, ...f(.13 + .74 * i / 39, d)))), F = [(t, d) => [d, t], (t, d) => [t, d], (t, d) => [1 - d, t], (t, d) => [t, 1 - d]], IN = F.map(f => pts(f, [.012, .03, .05])), OUT = F.map(f => pts(f, [-.025, -.04])), DED = pts((t, d) => [t, d], [.42, .5, .58]), c = Math.hypot((q[1][0] - q[0][0]) * W, (q[1][1] - q[0][1]) * H), pas = c * .006;
    const part = (A, dx, dy) => { let n = 0; for(const [x, y] of A){ const a = x + dx | 0, b = y + dy | 0; if(a >= 0 && b >= 0 && a < W && b < H && M[b * W + a]) n++; } return n / A.length; };
    for(let j = -5; j <= 5; j++) for(let i = -5; i <= 5; i++){ const dx = i * pas, dy = j * pas, I = IN.map(A => part(A, dx, dy)), O = OUT.map(A => part(A, dx, dy)), k = I.map((v, z) => v - O[z]).sort((a, b) => b - a), n = I.reduce((a, b) => a + b) / 4 + k[1] + k[2] * .5 - (Math.abs(i) + Math.abs(j)) * .004; if(!B || n > B.n) B = { n, I, O, k, d: part(DED, dx, dy), q: q.map(([x, y]) => [x + dx / W, y + dy / H]) }; } }
  if(!B || brut) return B;
  return B.k[2] > .6 && B.k[3] > -.1 && Math.min(...B.I) > .3 && B.d < .85 ? { q: B.q, note: +B.n.toFixed(2), sur: true, place: true, k: B.k[3] } : null;
}
/* prise déclarée « cube » au photobooth, mais couleurs trompeuses (spot rouge, lumière très jaune) : l'appareil et le cube bougent peu, on cherche donc
   chaque bord extérieur tout près de sa place habituelle, au changement de couleur le plus net et le plus droit, quelle que soit la couleur. */
export function parBords(src, L, strict){
  const { width: W, height: H, data: D } = src, P = L.filter(x => Math.abs(x.r / (W / H) - 1) < .02).slice(-7); if(!P.length) return null;
  const me = a => a.sort((x, y) => x - y)[a.length >> 1], q = [0, 1, 2, 3].map(k => [me(P.map(x => x.q[k][0])) * W, me(P.map(x => x.q[k][1])) * H]), S = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), R = S * .075, e = Math.max(1.5, S * .006), N = 48, M = [q.reduce((a, z) => a + z[0], 0) / 4, q.reduce((a, z) => a + z[1], 0) / 4];
  const px = (x, y) => { x = Math.round(x); y = Math.round(y); return x < 0 || y < 0 || x >= W || y >= H ? null : (y * W + x) * 4; };
  const B = [[0, 1], [1, 2], [2, 3], [3, 0]].map(([a, b]) => { const [ax, ay] = q[a], [bx, by] = q[b], l = Math.hypot(bx - ax, by - ay); let nx = -(by - ay) / l, ny = (bx - ax) / l; if((M[0] - ax) * nx + (M[1] - ay) * ny < 0){ nx = -nx; ny = -ny; }   // n : vers l'intérieur
    const K = Math.ceil(R), G = Array.from({ length: N }, (_, i) => { const t = .17 + .66 * i / (N - 1), x = ax + (bx - ax) * t, y = ay + (by - ay) * t; return Float32Array.from({ length: 2 * K + 1 }, (_, j) => { const d = j - K; let g = 0; for(const m of [1, 2]){ const o = px(x + nx * (d - e * m), y + ny * (d - e * m)), p = px(x + nx * (d + e * m), y + ny * (d + e * m)); if(o === null || p === null) return 0; if(strict){ const li = D[p] + D[p + 1] + D[p + 2], lo = D[o] + D[o + 1] + D[o + 2]; if(li < 170 && li < lo + 30) return 0; } g += Math.hypot(D[o] - D[p], D[o + 1] - D[p + 1], D[o + 2] - D[p + 2]); } return Math.min(1, g / 120); }); });
    let m = { n: 0 }; for(let u = -K + 1; u < K; u++) for(let v = -K + 1; v < K; v++){ if(Math.abs(u - v) > S * .06) continue; let n = 0; for(let i = 0; i < N; i++){ const j = Math.round(u + (v - u) * i / (N - 1)) + K; n += Math.max(G[i][j], G[i][j - 1] * .9, G[i][j + 1] * .9); } n = n / N - Math.abs(u + v) / K * .03; if(n > m.n) m = { n, u, v }; }
    if(m.n < .4) return { n: m.n, d: null }; const k = (m.v - m.u) / .66; return { n: m.n, a: [ax, ay], b: [bx, by], nx, ny, u: m.u - k * .17, v: m.v + k * .17 }; });
  const ok = B.filter(b => b.a); if(ok.length < 3) return null;
  const D2 = B.map((b, i) => b.a ? [[b.a[0] + b.nx * b.u, b.a[1] + b.ny * b.u], [b.b[0] + b.nx * b.v, b.b[1] + b.ny * b.v]] : [q[i], q[(i + 1) % 4]]);
  const croise = ([a, b], [c, d]) => { const x = b[0] - a[0], y = b[1] - a[1], z = d[0] - c[0], w = d[1] - c[1], k = x * w - y * z, t = ((c[0] - a[0]) * w - (c[1] - a[1]) * z) / k; return [(a[0] + x * t) / W, (a[1] + y * t) / H]; };
  return { q: [croise(D2[3], D2[0]), croise(D2[0], D2[1]), croise(D2[1], D2[2]), croise(D2[2], D2[3])], note: +(ok.reduce((a, b) => a + b.n, 0) / ok.length).toFixed(2), bords: B.map(b => +b.n.toFixed(2)), sur: true };
}
/* 🧲 cube tenu par ses équerres noires, devant n'importe quel décor (cuisine, meubles en bois clair) : un carré dont les quatre coins sont des « L » noirs et dont les côtés
   sont en bois. Ne dépend pas de la place habituelle : l'appareil ou le cube peut avancer ou reculer pendant la série. Les bords sont ensuite ajustés au pixel. */
export function parEquerres(src){
  const s0 = petit(src), { width: W, height: H, data: D } = s0, table = V => { const I = new Uint32Array((W + 1) * (H + 1)); for(let y = 0; y < H; y++){ let s = 0; for(let x = 0; x < W; x++){ s += V(y * W + x); I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + s; } } return I; };
  const K1 = kraft(D, W * H), K2 = kraft(D, W * H, LUM[1]), IK = table(i => K1[i] | K2[i]), IN = table(i => { const o = i * 4, a = Math.max(D[o], D[o + 1], D[o + 2]), b = Math.min(D[o], D[o + 1], D[o + 2]); return a < 92 && a - b < 32 ? 1 : 0; });
  const part = (I, x0, y0, x1, y1) => { x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.max(x0 + 1, Math.round(x1)); y1 = Math.max(y0 + 1, Math.round(y1)); if(x0 < 0 || y0 < 0 || x1 > W || y1 > H) return 0; return (I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0]) / ((x1 - x0) * (y1 - y0)); };
  const m = Math.min(W, H), C = [];
  for(let s = m * .4; s <= m * 1.02; s += Math.max(2, s * .025)) for(let y = 0; y + s <= H; y += 2) for(let x = 0; x + s <= W; x += 2){
    const a = s * .1, e = s * .035, X = x + s, Y = y + s; let n = 0, mn = 1;
    for(const [u, v, du, dv] of [[x, y, 1, 1], [X, y, -1, 1], [X, Y, -1, -1], [x, Y, 1, -1]]){ const z = Math.min(part(IN, Math.min(u, u + du * a), Math.min(v, v + dv * e), Math.max(u, u + du * a), Math.max(v, v + dv * e)), part(IN, Math.min(u, u + du * e), Math.min(v, v + dv * a), Math.max(u, u + du * e), Math.max(v, v + dv * a))); if(z < mn) mn = z; if(mn < .5) break; n += z; } if(mn < .5) continue;
    const c = s * .2, f = s * .08, d = s * .02, L = [part(IK, x + c, y + d, X - c, y + f), part(IK, x + d, y + c, x + f, Y - c), part(IK, X - f, y + c, X - d, Y - c), part(IK, x + c, Y - f, X - c, Y - d)]; if(Math.min(L[0], L[1], L[2]) < .6 || L[3] < .25) continue;
    C.push({ n: n / 4 + (L[0] + L[1] + L[2] + L[3]) / 4, q: [[x / W, y / H], [X / W, y / H], [X / W, Y / H], [x / W, Y / H]] }); }
  C.splice(0, C.length, ...C.filter(c => c.n >= 1.43)); if(!C.length) return null; C.sort((a, b) => b.n - a.n); const r = src.width / src.height; let B = null;
  for(const c of C.filter((c, i) => i % Math.ceil(Math.min(C.length, 40) / 6) === 0).slice(0, 6)){ const y = parBords(src, [{ q: c.q, r }]); if(!y || Math.min(...y.bords) < .8) continue; const z = y.q, l = (a, b) => Math.hypot((z[a][0] - z[b][0]) * src.width, (z[a][1] - z[b][1]) * src.height), f = (l(0, 1) + l(3, 2)) / (l(0, 3) + l(1, 2)); if(f < .85 || f > 1.25) continue; const n = y.bords.reduce((a, b) => a + b, 0) + c.n; if(!B || n > B.n) B = { ...y, n, note: +c.n.toFixed(2), equerres: true }; }
  return B; }
/* cube décalé dans la photo (appareil bougé, ou un côté hors du cadre) : le cadre habituel est essayé tout autour de sa place ; dedans doit être la paroi, jamais le fond noir (strict),
   et un côté sorti de la photo est replacé d'après la forme habituelle du cube */
export function bordsLibres(src, L){
  const { width: W, height: H } = src, r = W / H, P = L.filter(x => Math.abs(x.r / r - 1) < .02), DEF = [[.1, .19], [.94, .17], [.94, .64], [.12, .645]].map(z => [z[0], .42 + (z[1] - .415) * r / .5625]);   // DEF : appareil debout devant le cube, quand on n'a encore rien vu
  const d = (a, b) => Math.hypot((a[0] - b[0]) * W, (a[1] - b[1]) * H), forme = z => (d(z[0], z[1]) + d(z[3], z[2])) / (d(z[0], z[3]) + d(z[1], z[2])), me = a => a.sort((x, y) => x - y)[a.length >> 1], N = P.slice(-7), q = P.length < 3 ? DEF : [0, 1, 2, 3].map(k => [me(N.map(x => x.q[k][0])), me(N.map(x => x.q[k][1]))]);
  const fs = P.map(x => forme(x.q)).filter(f => f > .94 && f < 1.16), F = fs.length ? me(fs) : 1.04; let B = null;
  /* paroi encore visible juste dehors, en haut ou en bas : c'est le bord du fond qui a été pris, pas celui de devant */
  const D = src.data, bande = (z, a, b, e) => { const c = [0, 1].map(k => (z[0][k] + z[1][k] + z[2][k] + z[3][k]) / 4), V = [[], [], []]; for(let i = 0; i < 24; i++){ const t = .2 + .6 * i / 23, x = z[a][0] + (z[b][0] - z[a][0]) * t, y = z[a][1] + (z[b][1] - z[a][1]) * t, X = Math.round((x + (c[0] - x) * e) * W), Y = Math.round((y + (c[1] - y) * e) * H); if(X >= 0 && Y >= 0 && X < W && Y < H) for(let k = 0; k < 3; k++) V[k].push(D[(Y * W + X) * 4 + k]); } return V[0].length > 8 ? V.map(me) : null; };
  const fond = z => { const h = bande(z, 0, 1, .07), n = z => z && z[0] + z[1] + z[2]; let k = 0; for(const [a, b] of [[0, 1], [3, 2]]){ const o = bande(z, a, b, -.07); if(h && o && n(o) > n(h) * .6 && Math.hypot(...[0, 1, 2].map(k => o[k] / n(o) - h[k] / n(h))) < .06) k++; } return k; };
  const essai = (Q, dx, dy) => { const y = parBords(src, [{ q: Q.map(z => [z[0] + dx, z[1] + dy]), r }], true); if(!y) return; const z = y.q, k = y.bords.findIndex(n => n < .6);
    if(k === 1 || k === 3){ /* côté droit ou gauche hors de la photo */ const g = k === 1, a = g ? z[0] : z[1], b = g ? z[3] : z[2], l = d(a, b) * Math.max(F, 1.04) * .97 * (g ? 1 : -1) / W, pr = (u, v) => { const t = (v[1] - u[1]) / ((v[0] - u[0]) || 1e-6); return [u[0] + l, u[1] + t * l]; }, m = pr(a, g ? z[1] : z[0]), n = pr(b, g ? z[2] : z[3]); if(g ? (m[0] < .97 && n[0] < .97) : (m[0] > .03 && n[0] > .03)) return; const c = (m[0] + n[0]) / 2, e = g ? Math.max(0, c - 1.01) : Math.min(0, c + .01); m[0] -= e; n[0] -= e;   /* jamais plus loin que la photo : au-delà, son dernier trait serait étiré */ if(g){ z[1] = m; z[2] = n; }else{ z[0] = m; z[3] = n; } y.bords[k] = .8; y.sorti = true; }
    const f = forme(z), n = y.bords.reduce((a, b) => a + b, 0) - (y.sorti ? 0 : Math.abs(f / F - 1) * 2) - (Math.abs(dx) + Math.abs(dy)) * .3 - fond(z) * .7, h = d(z[0], z[3]) / d(z[1], z[2]);
    if(Math.min(...y.bords) < .78 || q === DEF && y.bords.some((b, i) => b < (y.sorti ? (i === k ? 0 : .93) : .84)) || Math.abs(f / F - 1) > (y.sorti ? .16 : .12) || h < .75 || h > 1.33) return; if(!B || n > B.n) B = { ...y, n }; };
  const tour = Q => { for(const dx of [0, -.07, .07, .14]) for(const dy of [0, -.035, .035]) essai(Q, dx, dy); };
  tour(q); if(!B || B.n < 3.4) for(const x of P) if(Math.abs(forme(x.q) / F - 1) < .12) tour(x.q);   // appareil déplacé pendant la soirée : chaque place déjà vue sert aussi de départ
  if(!B && q !== DEF) tour(DEF);
  const e = parEquerres(src), t = y => y.bords.reduce((a, b) => a + b, 0); if(e && (!B || t(e) > t(B) - .15)) return e;   // à bords presque aussi francs, les équerres l'emportent : le bord trouvé peut être celui du fond du cube (photo p5 du 01/01/2027)
    // jamais vu, ou cube qui a avancé ou reculé : ses équerres noires le désignent, quel que soit le décor
  return B; }
/* cube fixe (atelier) : quand ses quatre bords sont francs près des places déjà vues, ils valent mieux que le repérage par la couleur, parfois trop serré (équerres alors mal placées) */
export function affine(src, pl, r){ if(pl.L.length < 3) return r; const l = bordsLibres(src, pl.L); if(l) return l; const y = parBords(src, pl.L); return y && Math.min(...y.bords) >= .85 && y.q.every((z, k) => Math.abs(z[0] - r.q[k][0]) < .08 && Math.abs(z[1] - r.q[k][1]) < .08) ? y : r; }
/* places du cube déjà vues de façon certaine pendant cet événement, gardées sur l'appareil ; n : change à chaque nouvelle place */
export function places(album){ const K = "cubq:" + album; let L = []; try{ L = JSON.parse(localStorage.getItem(K) || "[]"); if(!Array.isArray(L)) L = []; }catch(e){}
  return { L, n: 0, ajoute(q, r){ if(L.some(x => Math.abs(x.r / r - 1) < .02 && x.q.every((z, k) => Math.hypot(z[0] - q[k][0], (z[1] - q[k][1]) / r) < .012))) return; L.push({ q: q.map(z => z.map(v => +v.toFixed(5))), r }); if(L.length > 12) L.shift(); this.n++; try{ localStorage.setItem(K, JSON.stringify(L)); }catch(e){} } }; }
/* recherche complète, puis aux places connues */
export function cherche(src, mod, pl){ const r = trouve(src, mod); if(r && r.sur && r.note < 1.5){ const e = parEquerres(src); if(e){ pl.ajoute(e.q, src.width / src.height); return e; } }   /* meuble en bois clair derrière : les équerres tranchent */
  if(r && r.sur){ pl.ajoute(r.q, src.width / src.height); return r; } const e = parEquerres(src); if(e){ pl.ajoute(e.q, src.width / src.height); return e; } const p = memePlace(src, pl.L); if(p) return p;
  if(r){ const m = memePlace(src, [{ q: r.q, r: src.width / src.height }]); if(m && m.k > .6){ pl.ajoute(r.q, src.width / src.height); return { ...r, sur: true }; } } return r; }   // cadre moins net, mais ses quatre côtés sont bien là
export const SUR = 1.3;   // au-dessus : cube certain (essais du 30/12 : 1,52 au moins avec cube, 1,11 au plus sans) ; entre 1,05 et 1,3 : à confirmer
export function trouve(src, mod){   // mod : cube appris (apprend) ; sans lui, papier kraft et bois clair
  if(!mod) return lumieres(src); if(!mod.auto) return chercher(src, mod);
  const a = lumieres(src); if(a && a.sur) return a; const b = chercher(src, mod); return a || (b && { ...b, sur: false });   // cube déjà reconnu tout seul : l'appris ne fait que proposer, à confirmer
}
function lumieres(src){ const a = chercher(src); if(a && a.sur) return a; let b = null; const p = petit(src);
  for(const V of LUM.slice(1)){ const r = chercher(p, null, V); if(r && r.note >= SURL && (!b || r.note > b.note)) b = { ...r, sur: true, lum: V }; if(b && b.note >= 1.6) break; }
  if(b && p !== src){ const r = chercher(src, null, b.lum); if(r && r.note >= SURL) b = { ...r, sur: true, lum: b.lum }; } return b || a; }
/* image réduite de moitié (ou plus) : les essais de lumière restent rapides sur l'iPad ; le contour trouvé est repris sur la grande */
function petit(src){ const { width: W, height: H, data: D } = src, k = Math.floor(Math.max(W, H) / 470); if(k < 2) return src; const w = W / k | 0, h = H / k | 0, o = new ImageData(w, h), O = o.data;
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ let r = 0, g = 0, b = 0; for(let j = 0; j < k; j++) for(let i = 0; i < k; i++){ const a = ((y * k + j) * W + x * k + i) * 4; r += D[a]; g += D[a + 1]; b += D[a + 2]; } const a = (y * w + x) * 4, n = k * k; O[a] = r / n; O[a + 1] = g / n; O[a + 2] = b / n; O[a + 3] = 255; } return o; }
function chercher(src, mod, V){
  const { width: W, height: H, data } = src, M = mod ? masque(data, W * H, mod.t) : kraft(data, W * H, V), bd = mod ? mod.bord : BORD, I = new Uint32Array((W + 1) * (H + 1));
  for(let y = 0; y < H; y++){ let s = 0; for(let x = 0; x < W; x++){ s += M[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + s; } }
  const part = (x0, y0, x1, y1) => { x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0)); x1 = Math.min(W, Math.round(x1)); y1 = Math.min(H, Math.round(y1)); const a = (x1 - x0) * (y1 - y0); return a > 0 ? (I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0]) / a : 0; };
  const m = Math.min(W, H), pas = Math.max(2, m / 90); let B = null;
  for(let s = m * .3; s <= m * 1.02; s += pas) for(let y = -s * .03; y + s <= H * 1.04; y += pas) for(let x = -s * .03; x + s <= W * 1.03; x += pas){
    const e = s * (mod ? bd * .8 : .09), c = s * .15, L = [part(x, y + c, x + e, y + s - c), part(x + s - e, y + c, x + s, y + s - c), part(x + c, y, x + s - c, y + e), part(x + c, y + s - e, x + s - c, y + s)], mn = Math.min(...L); if(mn < .45) continue;
    const f = s * .035, dehors = (part(x - 2 * f, y + c, x - f, y + s * .6) + part(x + s + f, y + c, x + s + 2 * f, y + s * .6) + part(x + c, y - 2 * f, x + s - c, y - f)) / 3, di = mod ? bd + .06 : .18, dedans = part(x + s * di, y + s * di, x + s * (1 - di), y + s * (1 - di));
    const n = (L[0] + L[1] + L[2] + L[3]) / 4 + mn - dehors - dedans * .7; if(!B || n > B.n) B = { n, x, y, s, mn, dehors, dedans };
  }
  if(!B || B.n < 1.05) return null;
  /* bords : transitions kraft / autre le long de lignes perpendiculaires à chaque côté */
  const { x: X, y: Y, s: S } = B, at = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 0 : M[(y | 0) * W + (x | 0)], N = 60, rmax = S * (mod ? bd + .08 : .19), ex = [], inn = [], r = Math.max(2, S * .012);
  for(const [cote, hor, base, sens] of [["g", 0, X, 1], ["h", 1, Y, 1], ["d", 0, X + S, -1], ["b", 1, Y + S, -1]]){
    const PE = [], PI = [];
    for(let k = 0; k < N; k++){ const t = (hor ? X : Y) + S * (.17 + .66 * k / (N - 1)), v = q => hor ? at(t, base + sens * q) : at(base + sens * q, t);
      let me = 0, qe = null; for(let q = -S * .06; q < S * .07; q++){ let a = 0, b = 0; for(let i = 1; i <= r * 2; i++){ a += 1 - v(q - i); b += v(q + i - 1); } if(a + b > me){ me = a + b; qe = q; } }
      let mi = 0, qi = null; for(let q = S * (mod ? Math.min(.07, bd * .6) : .07); q < rmax; q++){ let a = 0, b = 0; for(let i = 1; i <= r * 2; i++){ a += v(q - i); b += 1 - v(q + i - 1); } if(a + b > mi){ mi = a + b; qi = q; } }
      if(me > r * 3.2) PE.push([t, base + sens * qe]); if(mi > r * 3.2) PI.push([t, base + sens * qi]); }
    ex.push(droite(PE, S * .008)); inn.push(droite(PI, S * .009)); ex[ex.length - 1] && (ex[ex.length - 1].n = PE.length); inn[inn.length - 1] && (inn[inn.length - 1].n = PI.length);
  }
  const defaut = i => ({ a: 0, b: [X, Y, X + S, Y + S][i] }), sur = l => l && l.n >= N * .3 && l.part >= .35;
  /* des bras ou des mains cachent le bas et font baisser la note : quatre bords extérieurs droits et presque entiers suffisent */
  const net4 = B.n >= 1.2 && ex.every(l => l && l.n >= N * .85 && l.part >= .9), note = net4 ? Math.max(B.n, 1.5) : B.n;
  const vus = ex.filter(sur).length, vusI = inn.filter(sur).length; if(vus < 3 || vusI < 2 && !net4 && !(vusI && B.n >= SUR && ex.every(l => l && l.n >= N * .6 && l.part >= .5))) return null;   // appareil tout près : le fond du cube est trop loin des bords pour être suivi, les quatre bords extérieurs bien nets suffisent
  const E = ex.map((l, i) => sur(l) ? l : defaut(i));
  const coin = (v, h) => { const y = (h.a * v.b + h.b) / (1 - h.a * v.a); return [(v.a * y + v.b) / W, y / H]; }, quad = l => [coin(l[0], l[1]), coin(l[2], l[1]), coin(l[2], l[3]), coin(l[0], l[3])];
  /* c'est un cube : jamais plus haut que large. Le support (tonneau, table) a parfois la même couleur que le papier et tire le bas trop loin. */
  const q = quad(E), large = (q[1][0] - q[0][0] + q[2][0] - q[3][0]) / 2 * W;
  for(const [h, b] of [[0, 3], [1, 2]]){ const t = .985 * large / ((q[b][1] - q[h][1]) * H); if(t < 1) q[b] = [q[h][0] + (q[b][0] - q[h][0]) * t, q[h][1] + (q[b][1] - q[h][1]) * t]; }
  /* cube appris : l'appareil et le cube bougent peu dans la soirée, un cadre au même endroit que sur la photo modèle est plus crédible ; ailleurs, on est plus exigeant */
  const pres = mod && q.every((z, k) => Math.hypot(z[0] - mod.q[k][0], (z[1] - mod.q[k][1]) * H / W) < .06);
  return { q, note: +note.toFixed(2), sur: note >= (mod ? pres ? 1.1 : 1.45 : SUR) };
}

/* ---------- dessin du mur ---------- */
const toile = im => { const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; c.getContext("2d").putImageData(im, 0, 0); return c; };
function lignes(g, texte, larg, haut, police, maxi){   // le plus grand corps qui tient, sur une à quatre lignes, sans couper un mot
  const mots = String(texte).trim().replace(/(^|\s)(de|du|des|la|le|les|et|à|au|&)\s+/gi, "$1$2\u00a0").split(/[ \t\n]+/).filter(Boolean); let b = { t: 0, l: [] }; if(!mots.length) return b;
  for(let n = 1; n <= Math.min(4, mots.length); n++){ const cible = mots.join(" ").length / n, l = [[]]; mots.forEach(m => { const c = l[l.length - 1]; if(c.length && l.length < n && c.join(" ").length + m.length / 2 > cible) l.push([m]); else c.push(m); });
    const L = l.map(x => x.join(" ")); g.font = police(100); const w = Math.max(...L.map(x => g.measureText(x).width)), t = Math.min(maxi, larg / w * 100, haut / (L.length * 1.12)); if(t > b.t * 1.05) b = { t, l: L }; }
  return b;
}
/* tuiles : ImageData carrées de même côté S ; o : { titre, sous, libres: "vide" | "noir" | "mot", mots: [], fond : cube vide déjà calculé (sur plus de photos que ce mur) } */
export function mur(tuiles, P, o = {}){
  const S = tuiles[0].width, M = Math.round(S * .05), c = document.createElement("canvas"); c.width = P.c * S + 2 * M; c.height = P.r * S + 2 * M; const g = c.getContext("2d");
  g.fillStyle = o.bord || "#0a0908"; g.fillRect(0, 0, c.width, c.height); const fond = o.fond || cubeVide(tuiles), vide = toile(fond), pr = fond.bords; let nm = 0;
  const ecrit = (x, y, k, t, s) => { const L = k * S * (1 - Math.max(pr[0] + pr[2], pr[1] + pr[3]) - (k > 1 ? .03 : .05)), cx = x + k * S * (.5 + (pr[0] - pr[2]) / 2), cy = y + k * S * (.5 + (pr[1] - pr[3]) / 2), f = q => `600 ${q}px "Carte titre", Georgia, serif`, f2 = q => `400 ${q}px "Carte texte", system-ui, sans-serif`;
    g.fillStyle = o.encre || "#f2dfc0"; g.textAlign = "center"; g.textBaseline = "middle"; const a = lignes(g, t, L * .92, L * (s ? .6 : .78), f, k * S * .3), b = s ? lignes(g, s, L * .86, L * .2, f2, a.t * .42) : { t: 0, l: [] }, hA = a.l.length * a.t * 1.08, hB = b.l.length * b.t * 1.2, e = s ? L * .05 : 0; let yy = cy - (hA + e + hB) / 2;
    /* sur un fond imagé (neige, guirlandes), chaque ligne garde son contraste : ombre douce, et un voile derrière elle seulement là où le fond a presque la couleur du texte */
    const lum = (r, v, b) => .3 * r + .59 * v + .11 * b, hx = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(g.fillStyle), Te = hx ? lum(...hx.slice(1).map(v => parseInt(v, 16))) : 220, clair = Te > 128, ligne = (l, ly, q, alpha) => { const lw = Math.max(1, g.measureText(l).width), X = Math.max(0, Math.round(cx - lw / 2)), Y = Math.max(0, Math.round(ly - q * .45)), D = g.getImageData(X, Y, Math.round(lw), Math.max(1, Math.round(q * .9))).data; let n = 0, pres = 0; for(let i = 0; i < D.length; i += 28){ n++; if(Math.abs(lum(D[i], D[i + 1], D[i + 2]) - Te) < 105) pres++; }
      if(pres > n * .15){ g.save(); g.shadowColor = clair ? "rgba(6,14,38,.9)" : "rgba(255,255,255,.9)"; g.shadowBlur = q * .55; g.fillStyle = clair ? "rgba(6,14,38,.5)" : "rgba(255,255,255,.55)"; g.beginPath(); g.roundRect(cx - lw / 2 - q * .35, ly - q * .52, lw + q * .7, q * 1.08, q * .54); g.fill(); g.restore(); }
      g.save(); if(pres){ g.shadowColor = clair ? "rgba(0,0,0,.75)" : "rgba(255,255,255,.75)"; g.shadowBlur = q * .22; } else g.globalAlpha = alpha; g.fillText(l, cx, ly); g.restore(); };
    g.font = f(a.t); a.l.forEach((l, i) => ligne(l, yy + a.t * 1.08 * (i + .5), a.t, 1)); yy += hA + e; g.font = f2(b.t); b.l.forEach((l, i) => ligne(l, yy + b.t * 1.2 * (i + .5), b.t, .85)); };
  for(const z of P.cells){ const x = M + z.x * S, y = M + z.y * S;
    if(z.t === "photo") g.putImageData(tuiles[z.i], x, y);
    else if(z.t === "titre"){ g.drawImage(vide, x, y, z.k * S, z.k * S); ecrit(x, y, z.k, o.titre, o.sous); }
    else if(o.libres !== "noir"){ g.drawImage(vide, x, y, S, S); if(o.libres === "mot" && o.mots && o.mots.length) ecrit(x, y, 1, o.mots[nm++ % o.mots.length]); } }
  return c;
}
