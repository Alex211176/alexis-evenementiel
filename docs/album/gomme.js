/* ⌫ Gomme : efface un passant ou un objet — Alexis Événementiel 81
   Remplissage par la matière voisine (recherche des morceaux les plus ressemblants, du plus grossier au plus fin).
   Aucun modèle à télécharger ; tout se passe sur l'appareil, dans un fil à part pour ne pas bloquer l'écran. */

/* I = couleurs (3 par point), T = 1 là où il faut remplir. Modifie I. */
const POIDS = [3, 8, 14], KBLOC = .5; 
/* Contours (revers de veste, arête de carrosserie, joints…) : ceux qui touchent le trou de part et d'autre sont reliés par une courbe,
   puis les couleurs du bord sont étalées dans le trou sans traverser ces courbes. Ce croquis guide ensuite le choix de la matière. */
function croquis(C, T, w, h){
  const n = w * h, F = new Float32Array(n * 3), loin = new Uint8Array(n).fill(99), file = new Int32Array(n); let a = 0, b = 0;
  for(let q = 0; q < n; q++) if(T[q]){ loin[q] = 0; file[b++] = q; }
  while(a < b){ const q = file[a++], x = q % w, y = (q / w) | 0, k = loin[q] + 1; if(k > 24) continue; for(let v = -1; v <= 1; v++) for(let u = -1; u <= 1; u++){ const X = x + u, Y = y + v; if(X < 0 || Y < 0 || X >= w || Y >= h) continue; const o = Y * w + X; if(loin[o] > k){ loin[o] = k; file[b++] = o; } } }
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ const q = y * w + x; let k = 0, r = 0, g = 0, c = 0; for(let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) for(let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++){ const o = v * w + u; if(T[o]) continue; k++; r += C[o*3]; g += C[o*3+1]; c += C[o*3+2]; } if(k){ F[q*3] = r / k; F[q*3+1] = g / k; F[q*3+2] = c / k; } }
  const gx = new Float32Array(n), gy = new Float32Array(n), mg = new Float32Array(n);
  for(let y = 1; y < h - 1; y++) for(let x = 1; x < w - 1; x++){ const q = y * w + x; if(loin[q] < 3) continue; let m = -1; for(let c = 0; c < 3; c++){ const f = o => F[(q + o) * 3 + c], X = (f(1-w) + 2*f(1) + f(1+w) - f(-1-w) - 2*f(-1) - f(w-1)) / 8, Y = (f(w-1) + 2*f(w) + f(w+1) - f(-w-1) - 2*f(-w) - f(1-w)) / 8, k = Math.hypot(X, Y); if(k > m){ m = k; gx[q] = X; gy[q] = Y; } } mg[q] = m; }
  const lit = (G, x, y) => { x = Math.round(x); y = Math.round(y); return x < 1 || y < 1 || x >= w - 1 || y >= h - 1 ? -1 : G[y * w + x]; };
  const coul = (x, y) => { x = Math.max(0, Math.min(w - 1, Math.round(x))); y = Math.max(0, Math.min(h - 1, Math.round(y))); const q = (y * w + x) * 3; return [F[q], F[q+1], F[q+2]]; };
  /* extrémités : points forts à quelques pixels du trou, suivis vers l'extérieur pour connaître leur direction */
  let E = [];
  for(let y = 2; y < h - 2; y++) for(let x = 2; x < w - 2; x++){ const q = y * w + x, m = mg[q]; if(loin[q] !== 5 || m < 5) continue; const nx = gx[q] / m, ny = gy[q] / m; if(lit(mg, x + nx, y + ny) > m || lit(mg, x - nx, y - ny) >= m) continue;
    let dx = -ny, dy = nx; const dl = lit(loin, x + dx * 3, y + dy * 3) - lit(loin, x - dx * 3, y - dy * 3); if(Math.abs(dl) < 2) continue; if(dl < 0){ dx = -dx; dy = -dy; }   /* vers l'extérieur */
    const P = [[x, y]]; let X = x, Y = y, ux = dx, uy = dy;
    for(let k = 0; k < 9; k++){ let best = -1, bx = 0, by = 0; for(let s = -1.5; s <= 1.5; s += .5){ const cx = X + ux * 2 - uy * s, cy = Y + uy * 2 + ux * s, v = lit(mg, cx, cy) - Math.abs(s) * .2; if(v > best){ best = v; bx = cx; by = cy; } }
      if(best < m * .35 || lit(loin, bx, by) < 4) break; const l = Math.hypot(bx - X, by - Y) || 1; ux = ux * .6 + (bx - X) / l * .4; uy = uy * .6 + (by - Y) / l * .4; const z = Math.hypot(ux, uy) || 1; ux /= z; uy /= z; X = bx; Y = by; P.push([X, Y]); }
    if(P.length < 4) continue;
    const mx = P.reduce((s, p) => s + p[0], 0) / P.length, my = P.reduce((s, p) => s + p[1], 0) / P.length; let sxx = 0, sxy = 0, syy = 0; P.forEach(([u, v]) => { sxx += (u - mx) ** 2; sxy += (u - mx) * (v - my); syy += (v - my) ** 2; });
    const t = .5 * Math.atan2(2 * sxy, sxx - syy); let tx = Math.cos(t), ty = Math.sin(t); if(tx * (x - X) + ty * (y - Y) < 0){ tx = -tx; ty = -ty; }   /* vers le trou */
    const moy = s => { const A = [0, 0, 0]; let k = 0; P.slice(0, 5).forEach(([u, v]) => [3, 4].forEach(d => { const c = coul(u - ty * d * s, v + tx * d * s); A[0] += c[0]; A[1] += c[1]; A[2] += c[2]; k++; })); return A.map(z => z / k); };
    const o = (x - mx) * tx + (y - my) * ty; E.push({ x: mx + tx * o, y: my + ty * o, tx, ty, m, g: moy(1), d: moy(-1), lg: P.length }); }
  const ec = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]);
  E.sort((p, q) => q.m * q.lg - p.m * p.lg); const K = []; E.forEach(e => { if(K.length < 90 && !K.some(k => Math.hypot(k.x - e.x, k.y - e.y) < 3.5 && (ec(k.g, e.d) + ec(k.d, e.g) > ec(k.g, e.g) + ec(k.d, e.d)))) K.push(e); }); E = K;
  const ang = (ax, ay, bx, by) => Math.acos(Math.max(-1, Math.min(1, ax * bx + ay * by))), paires = [];
  for(let i = 0; i < E.length; i++) for(let j = i + 1; j < E.length; j++){ const p = E[i], q = E[j], dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy); if(L < 8) continue;
    const ai = ang(p.tx, p.ty, dx / L, dy / L), aj = ang(q.tx, q.ty, -dx / L, -dy / L); if(ai > .9 || aj > .9) continue;
    const c = (ec(p.g, q.d) + ec(p.d, q.g)) / 2, contraste = Math.max(20, (ec(p.g, p.d) + ec(q.g, q.d)) / 2), k = (ai * ai + aj * aj) / .09 + (c / 60) + (c / contraste) * 1.2 + Math.abs(Math.log(p.m / q.m)) * .7 + L / Math.max(w, h) * .6; if(k < 4.5 && contraste > 24) paires.push([k, i, j, L]); }
  paires.sort((p, q) => p[0] - q[0]); const pris = new Set(), courbes = [];
  const croise = (A, B) => { for(let i = 1; i < A.length; i++) for(let j = 1; j < B.length; j++){ const [p, q, r, s] = [A[i-1], A[i], B[j-1], B[j]], o = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if(o(p, q, r) * o(p, q, s) < 0 && o(r, s, p) * o(r, s, q) < 0) return true; } return false; };
  for(const [k, i, j, L] of paires){ if(pris.has(i) || pris.has(j)) continue; const p = E[i], q = E[j], z = L * .95, A = []; for(let t = 0; t <= 16; t++){ const u = t / 16, u2 = u * u, u3 = u2 * u, a = 2*u3 - 3*u2 + 1, b = u3 - 2*u2 + u, c = -2*u3 + 3*u2, d = u3 - u2; A.push([a * p.x + b * z * p.tx + c * q.x - d * z * q.tx, a * p.y + b * z * p.ty + c * q.y - d * z * q.ty]); }
    if(A.filter(([x, y]) => lit(loin, x, y) <= 5 && lit(loin, x, y) >= 0).length < 13) continue;
    const X = courbes.filter(c => croise(c.A, A)); if(X.length && (k > 1.2 || X.some(c => c.k > 1.2))) continue;   /* croisement permis seulement entre lignes franches (grille, carrelage) */
    pris.add(i); pris.add(j); courbes.push({ A, k }); }
  /* étalement des couleurs, les courbes faisant barrage */
  const mur = new Uint8Array(n); courbes.forEach(({ A }) => { for(let i = 1; i < A.length; i++){ const [p, q] = [A[i-1], A[i]], N = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) * 3) + 1; for(let k = 0; k <= N; k++){ const x = Math.round(p[0] + (q[0] - p[0]) * k / N), y = Math.round(p[1] + (q[1] - p[1]) * k / N); if(x >= 0 && y >= 0 && x < w && y < h && loin[y * w + x] < 5) mur[y * w + x] = 1; } } });
  const G = Float32Array.from(F), Z = [], pas = new Uint8Array(n); for(let q = 0; q < n; q++) if(loin[q] < 3){ Z.push(q); pas[q] = 1; G[q*3] = G[q*3+1] = G[q*3+2] = -1; }
  const vois = (q, f) => { const x = q % w, y = (q / w) | 0; if(x) f(q - 1); if(x < w - 1) f(q + 1); if(y) f(q - w); if(y < h - 1) f(q + w); };
  let reste = Z.filter(q => !mur[q]); for(let t = 0; t < 999 && reste.length; t++){ const av = reste.length, ok = [], ko = []; reste.forEach(q => { let k = 0, r = 0, g = 0, c = 0; vois(q, o => { if(G[o*3] >= 0 && !mur[o]){ k++; r += G[o*3]; g += G[o*3+1]; c += G[o*3+2]; } }); if(k) ok.push([q, r / k, g / k, c / k]); else ko.push(q); }); ok.forEach(([q, r, g, c]) => { G[q*3] = r; G[q*3+1] = g; G[q*3+2] = c; }); reste = ko; if(reste.length === av) break; }
  const L = Z.filter(q => !mur[q] && G[q*3] >= 0); for(let t = 0; t < 260; t++) for(let i = 0; i < L.length; i++){ const q = L[t & 1 ? L.length - 1 - i : i]; let k = 0, r = 0, g = 0, c = 0; vois(q, o => { if(!mur[o] && G[o*3] >= 0){ k++; r += G[o*3]; g += G[o*3+1]; c += G[o*3+2]; } }); if(!k) continue; const z = 1.7 / k; G[q*3] += r * z - 1.7 * G[q*3]; G[q*3+1] += g * z - 1.7 * G[q*3+1]; G[q*3+2] += c * z - 1.7 * G[q*3+2]; }
  for(let t = 0; t < 50; t++){ const M = Z.filter(q => mur[q] && G[q*3] < 0 || G[q*3] < 0); if(!M.length) break; const P = []; M.forEach(q => { let k = 0, r = 0, g = 0, c = 0; vois(q, o => { if(G[o*3] >= 0){ k++; r += G[o*3]; g += G[o*3+1]; c += G[o*3+2]; } }); if(k) P.push([q, r / k, g / k, c / k]); }); if(!P.length) break; P.forEach(([q, r, g, c]) => { G[q*3] = r; G[q*3+1] = g; G[q*3+2] = c; }); }
  const P = new Float32Array(n).fill(.12), ry = Math.max(5, Math.round(Math.max(w, h) / 40)); courbes.forEach(({ A, k }) => { const f = Math.max(.15, 1 - k / 5); A.forEach(([x, y]) => { for(let v = -ry; v <= ry; v++) for(let u = -ry; u <= ry; u++){ const X = Math.round(x + u), Y = Math.round(y + v); if(X >= 0 && Y >= 0 && X < w && Y < h){ const z = f * Math.max(0, 1 - Math.hypot(u, v) / (ry + 1) * .7); if(z > P[Y * w + X]) P[Y * w + X] = z; } } }); });
  return { G, P, w, h, n: courbes.length, courbes, E };
}
/* Décalages d'un bloc : quel morceau voisin, de la forme du trou, se raccorde le mieux à son bord ? Garde la matière intacte (murs, motifs). */
function decale(C, T, w, h, V){
  const B = [], D = []; for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ const q = y * w + x; if(T[q]){ D.push(q); continue; } let k = 0; for(let v = Math.max(0, y - 3); v <= Math.min(h - 1, y + 3) && !k; v++) for(let u = Math.max(0, x - 3); u <= Math.min(w - 1, x + 3); u++) if(T[v * w + u]){ k = 1; break; } if(k) B.push(q); }
  const pb = Math.max(1, Math.floor(B.length / 260)), b = B.filter((_, i) => i % pb === 0), pd = Math.max(1, Math.floor(D.length / 160)), d = D.filter((_, i) => i % pd === 0); let best = null, m = Infinity;
  for(let v = -h + 1; v < h; v++) for(let u = -w + 1; u < w; u++){ if(Math.abs(u) + Math.abs(v) < 3) continue; let ko = 0; const bon = q => { const x = q % w + u, y = ((q / w) | 0) + v; return x >= 3 && y >= 3 && x < w - 3 && y < h - 3 && !T[y * w + x] && !(V && V[y * w + x]); };
    for(const q of d) if(!bon(q)){ ko = 1; break; } if(ko) continue;
    let c = b.length * 3 * .12 * (u * u + v * v) * 6000 / (h * h) / 40; for(const q of b){ if(!bon(q)){ c += 6000; } else { const o = (q + v * w + u) * 3, z = q * 3; for(let k = 0; k < 3; k++){ const e = C[z + k] - C[o + k]; c += e * e; } } if(c >= m) break; } if(c < m){ m = c; best = [u, v]; } }
  return best;
}
/* La moyenne des morceaux donne de bonnes couleurs mais efface la matière. On garde ses grandes masses, et on reprend le grain (détails fins) d'un seul endroit : le morceau retenu pour ce point. */
const NIV = .7;
function grain(C, T, M, w, h, force){
  const n = w * h, r = 2, doux = A => { let S = A; for(let t = 0; t < 2; t++) for(const [d, L] of [[1, w], [w, h]]){ const O = new Float32Array(n * 3); for(let q = 0; q < n; q++){ const p = d === 1 ? q % w : (q / w) | 0; for(let c = 0; c < 3; c++){ let s = 0, k = 0; for(let u = Math.max(-r, -p); u <= Math.min(r, L - 1 - p); u++){ s += S[(q + u * d) * 3 + c]; k++; } O[q*3+c] = s / k; } } S = O; } return S; };
  const B = doux(C), O = []; for(let q = 0; q < n; q++) if(T[q] && M[q] >= 0){ const m = M[q]; for(let c = 0; c < 3; c++) O.push(B[q*3+c] + (C[m*3+c] - B[m*3+c]) * force + (C[q*3+c] - B[q*3+c]) * (1 - force)); } else if(T[q]) O.push(C[q*3], C[q*3+1], C[q*3+2]);
  let i = 0; for(let q = 0; q < n; q++) if(T[q]){ C[q*3] = O[i++]; C[q*3+1] = O[i++]; C[q*3+2] = O[i++]; }
}
/* Greffe : un bloc voisin intact, de la forme du trou, posé tel quel ; seul l'écart de couleur sur son bord est rattrapé, en s'étalant vers l'intérieur. Pour les murs irréguliers. */
function greffe(I, T, w, h, V){
  const E = [{ I, T, V, w, h }]; while(Math.max(E[0].w, E[0].h) > 115){ const a = E[0], W = a.w >> 1, H = a.h >> 1, J = new Float32Array(W * H * 3), U = new Uint8Array(W * H), X = a.V && new Uint8Array(W * H); if(Math.min(W, H) < 24) break;
    for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){ const o = y * W + x; let n = 0; for(let k = 0; k < 4; k++){ const q = (y * 2 + (k >> 1)) * a.w + x * 2 + (k & 1); if(X && a.V[q]) X[o] = 1; if(!a.T[q]){ n++; for(let c = 0; c < 3; c++) J[o*3+c] += a.I[q*3+c]; } } if(n < 4) U[o] = 1; if(n) for(let c = 0; c < 3; c++) J[o*3+c] /= n; } E.unshift({ I: J, T: U, V: X, w: W, h: H }); }
  let d = decale(E[0].I, E[0].T, E[0].w, E[0].h, E[0].V), cout = 0; if(!d) return null;
  E.forEach((a, e) => { const { I: C, T: U, V: X, w: W, h: H } = a; if(e) d = [d[0] * 2, d[1] * 2];
    const B = []; for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){ const q = y * W + x; if(U[q]) continue; let k = 0; for(let v = Math.max(0, y - 3); v <= Math.min(H - 1, y + 3) && !k; v++) for(let u = Math.max(0, x - 3); u <= Math.min(W - 1, x + 3); u++) if(U[v*W+u]){ k = 1; break; } if(k) B.push(q); }
    const pas = Math.max(1, Math.floor(B.length / 700)); let best = null, m = Infinity;
    for(let v = -2; v <= 2; v++) for(let u = -2; u <= 2; u++){ let s = 0, n = 0; for(let i = 0; i < B.length; i += pas){ const q = B[i], x = q % W + d[0] + u, y = ((q / W) | 0) + d[1] + v, o = y * W + x; if(x < 0 || y < 0 || x >= W || y >= H || U[o] || (X && X[o])){ s += 12000; n++; continue; } for(let c = 0; c < 3; c++){ const z = C[q*3+c] - C[o*3+c]; s += z * z; } n++; } if(s / n < m){ m = s / n; best = [d[0] + u, d[1] + v]; } } d = best; cout = m; });
  /* écart au bord, étalé dans le trou (du grossier au fin par relaxation) */
  const n = w * h, Z = [], G = new Float32Array(n * 3), O = new Float32Array(n * 3), dd = d[1] * w + d[0], bon = q => { const x = q % w + d[0], y = ((q / w) | 0) + d[1]; return x >= 0 && y >= 0 && x < w && y < h && !T[y * w + x]; };
  for(let q = 0; q < n; q++) if(T[q]){ if(!bon(q)) return null; Z.push(q); }
  const bord = new Uint8Array(n); for(const q of Z){ const x = q % w; for(const o of [x ? q - 1 : q, x < w - 1 ? q + 1 : q, q - w, q + w]) if(o >= 0 && o < n && !T[o] && !bord[o]){ bord[o] = 1; if(!bon(o)) continue; const X = o % w, Y = (o / w) | 0; let k = 0; const A = [0, 0, 0]; for(let v = -4; v <= 4; v++) for(let u = -4; u <= 4; u++){ const x2 = X + u, y2 = Y + v; if(x2 < 0 || y2 < 0 || x2 >= w || y2 >= h) continue; const p = y2 * w + x2; if(T[p] || !bon(p)) continue; k++; for(let c = 0; c < 3; c++) A[c] += I[p*3+c] - I[(p+dd)*3+c]; } if(k) for(let c = 0; c < 3; c++) G[o*3+c] = Math.max(-60, Math.min(60, A[c] / k)); } }
  const ok = q => q >= 0 && q < n && (T[q] || bord[q]);
  for(let t = 0; t < 160; t++) for(let i = 0; i < Z.length; i++){ const q = Z[t & 1 ? Z.length - 1 - i : i], x = q % w; let k = 0, r = 0, g = 0, b = 0; for(const o of [x ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) if(ok(o)){ k++; r += G[o*3]; g += G[o*3+1]; b += G[o*3+2]; } if(!k) continue; const z = 1.8 / k; G[q*3] += r * z - 1.8 * G[q*3]; G[q*3+1] += g * z - 1.8 * G[q*3+1]; G[q*3+2] += b * z - 1.8 * G[q*3+2]; }
  for(const q of Z) for(let c = 0; c < 3; c++) O[q*3+c] = I[(q + dd) * 3 + c] + G[q*3+c]; for(const q of Z) for(let c = 0; c < 3; c++) I[q*3+c] = O[q*3+c];
  return { cout, d };
}
/* Matière homogène tout autour du trou (mur de pierres, gravier, feuillage) ? Grain marqué, présent partout, et couleurs d'ensemble régulières. */
function homogene(C, T, w, h){
  let x0 = w, x1 = 0, y0 = h, y1 = 0; for(let y = 0; y < h; y++) for(let x = 0; x < w; x++) if(T[y*w+x]){ if(x < x0) x0 = x; if(x > x1) x1 = x; if(y < y0) y0 = y; if(y > y1) y1 = y; } const L = Math.max(x1 - x0, y1 - y0) + 1, m = Math.round(L * .7), b = Math.max(8, Math.round(L * .3)), G = [], K = []; let loc = 0;
  for(let Y = Math.max(1, y0 - m); Y + b < Math.min(h, y1 + m); Y += b >> 1) for(let X = Math.max(1, x0 - m); X + b < Math.min(w, x1 + m); X += b >> 1){ let n = 0, g = 0; const M = [0, 0, 0]; let v = 0; for(let y = Y; y < Y + b; y++) for(let x = X; x < X + b; x++){ const q = y * w + x; if(T[q] || T[q-1] || T[q+1] || T[q-w] || (y + 1 < h && T[q+w]) || x + 1 >= w || y + 1 >= h) continue; n++; for(let c = 0; c < 3; c++){ const p = C[q*3+c]; M[c] += p; v += p * p; g += Math.abs(4 * p - C[q*3+c-3] - C[q*3+c+3] - C[(q-w)*3+c] - C[(q+w)*3+c]); } }
    if(n < b * b * .7) continue; for(let c = 0; c < 3; c++){ M[c] /= n; v -= n * M[c] * M[c]; } G.push(g / n); K.push(M); loc += Math.sqrt(Math.max(0, v / n)); }
  if(G.length < 12) return false; G.sort((a, b) => a - b); const med = G[G.length >> 1], p10 = G[(G.length * .1) | 0]; let e = 0; for(let c = 0; c < 3; c++){ const u = K.reduce((s, k) => s + k[c], 0) / K.length; e += K.reduce((s, k) => s + (k[c] - u) ** 2, 0) / K.length; }
  loc /= K.length; return med > 42 && p10 > med * .6 && Math.sqrt(e) < loc * .8;
}
function remplir(I, T, w, h, st, sorte, V, KX){   /* V = zones où ne jamais prendre de matière (visages) ; KX = croquis imposé (proposition de l'IA) */
  /* deux essais rapides en petit : sans croquis (motifs réguliers) et avec (contours) ; le plus cohérent est repris en grand */
  const sorte0 = KX ? null : sorte;   /* essai en petit : pas de finition */
  if(!sorte){ const q = Math.max(1, Math.ceil(Math.max(w, h) / 230)), W = Math.floor(w / q), H = Math.floor(h / q), J = new Float32Array(W * H * 3), U = new Uint8Array(W * H), X = V && new Uint8Array(W * H);
    for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){ const o = y * W + x; let k = 0; for(let v = 0; v < q; v++) for(let u = 0; u < q; u++){ const z = (y * q + v) * w + x * q + u; if(X && V[z]) X[o] = 1; if(T[z]){ U[o] = 1; continue; } k++; J[o*3] += I[z*3]; J[o*3+1] += I[z*3+1]; J[o*3+2] += I[z*3+2]; } if(k){ J[o*3] /= k; J[o*3+1] /= k; J[o*3+2] /= k; } }
    const a = remplir(J.slice(), U, W, H, null, "simple", X), b = remplir(J.slice(), U, W, H, null, "guide", X), J0 = J.slice(), c = remplir(J, U, W, H, null, "bloc", X);
    sorte = a && b && b.n && b.e < a.e * 1.08 ? "guide" : "simple"; const m = sorte === "guide" ? b : a; if(c && c.bloc && m && c.e < m.e * KBLOC) sorte = "bloc";
    if(sorte !== "bloc" && m && m.e > 30 && homogene(J0, U, W, H)){ const g = greffe(I, T, w, h, V); if(g){ return { e: g.cout }; } } }
  const R = 3, etages = [{ I, T, V, w, h }];
  for(;;){ const a = etages[etages.length - 1], W = a.w >> 1, H = a.h >> 1; if(Math.min(W, H) < 28) break;
    const J = new Float32Array(W * H * 3), U = new Uint8Array(W * H), X = a.V && new Uint8Array(W * H); let libres = 0;
    for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){ let n = 0, r = 0, g = 0, b = 0; for(let k = 0; k < 4; k++){ const q = (y * 2 + (k >> 1)) * a.w + x * 2 + (k & 1); if(X && a.V[q]) X[y * W + x] = 1; if(!a.T[q]){ n++; r += a.I[q*3]; g += a.I[q*3+1]; b += a.I[q*3+2]; } }
      const o = y * W + x; if(n < 4) U[o] = 1; else libres++; if(n){ J[o*3] = r / n; J[o*3+1] = g / n; J[o*3+2] = b / n; } }
    if(libres < W * H * .3) break; etages.push({ I: J, T: U, V: X, w: W, h: H }); }
  const ec = etages.find(a => Math.max(a.w, a.h) <= 330) || etages[etages.length - 1], K = KX ? KX : sorte === "guide" ? croquis(ec.I, ec.T, ec.w, ec.h) : null; let bilan = null, dec = null;
  let N = null, pw = 0, ph = 0, graine = 12345; const alea = n => { graine = (Math.imul(graine, 1103515245) + 12345) & 0x7fffffff; return Math.floor(graine / 0x80000000 * n); };
  if(sorte === "bloc"){ let e = etages.findIndex(a => Math.max(a.w, a.h) <= 115); if(e < 0) e = etages.length - 1; const a = etages[e]; dec = decale(a.I, a.T, a.w, a.h, a.V); if(!dec){ if(st) return remplir(I, T, w, h, st, "simple", V); return null; }
    while(etages.length > e + 1) etages.pop(); }
  for(let e = etages.length - 1; e >= 0; e--){
    const { I: C, T: U, V: X, w: W, h: H } = etages[e], n = W * H, dil = new Uint8Array(n), prof = new Float32Array(n);
    for(let y = 0; y < H; y++) for(let x = 0; x < W; x++) if(U[y * W + x]) for(let v = Math.max(0, y - R); v <= Math.min(H - 1, y + R); v++) for(let u = Math.max(0, x - R); u <= Math.min(W - 1, x + R); u++) dil[v * W + u] = 1;
    /* profondeur dans le trou, et remplissage de départ de l'extérieur vers l'intérieur */
    let front = []; const fait = new Uint8Array(n); for(let q = 0; q < n; q++) fait[q] = U[q] ? 0 : 1;
    for(let t = 1; t < 9999; t++){ front = []; for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){ const q = y * W + x; if(fait[q]) continue; let k = 0, r = 0, g = 0, b = 0;
        for(let v = Math.max(0, y - 1); v <= Math.min(H - 1, y + 1); v++) for(let u = Math.max(0, x - 1); u <= Math.min(W - 1, x + 1); u++){ const o = v * W + u; if(fait[o]){ k++; r += C[o*3]; g += C[o*3+1]; b += C[o*3+2]; } }
        if(k){ prof[q] = t; if(!N && !K){ C[q*3] = r / k; C[q*3+1] = g / k; C[q*3+2] = b / k; } front.push(q); } }
      if(!front.length) break; front.forEach(q => fait[q] = 1); }
    /* croquis et photo adoucie, à la taille de l'étage */
    const Gd = new Float32Array(K ? n * 3 : 0), Ad = new Float32Array(K ? n * 3 : 0), Pd = new Float32Array(K ? n : 0);
    if(K) for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){ const q = y * W + x, fx = Math.max(0, Math.min(K.w - 1.001, (x + .5) * K.w / W - .5)), fy = Math.max(0, Math.min(K.h - 1.001, (y + .5) * K.h / H - .5)), a = fx | 0, b = fy | 0, u = fx - a, v = fy - b, o = b * K.w + a;
      for(let c = 0; c < 3; c++) Gd[q*3+c] = (K.G[o*3+c] * (1 - u) + K.G[o*3+3+c] * u) * (1 - v) + (K.G[(o+K.w)*3+c] * (1 - u) + K.G[(o+K.w)*3+3+c] * u) * v;
      Pd[q] = K.P[o]; if(U[q]){ if(!N) for(let c = 0; c < 3; c++) C[q*3+c] = Gd[q*3+c]; continue; }
      let k = 0, r = 0, g = 0, c = 0; for(let v2 = Math.max(0, y - 2); v2 <= Math.min(H - 1, y + 2); v2++) for(let u2 = Math.max(0, x - 2); u2 <= Math.min(W - 1, x + 2); u2++){ const o = v2 * W + u2; if(U[o]) continue; k++; r += C[o*3]; g += C[o*3+1]; c += C[o*3+2]; } Ad[q*3] = r / k; Ad[q*3+1] = g / k; Ad[q*3+2] = c / k; }
    const kg = KX ? 14 : K ? POIDS[Math.min(2, e)] : 0, PT = [0, 3 * W, -3 * W, 3, -3];
    const cib = [], src = []; for(let y = R; y < H - R; y++) for(let x = R; x < W - R; x++) { const q = y * W + x; if(dil[q]) cib.push(q); else if(!X || !X[q]) src.push(q); }
    if(!src.length || !cib.length) continue;
    const ok = q => { const x = q % W, y = (q / W) | 0; return q >= 0 && q < n && x >= R && x < W - R && y >= R && y < H - R && !dil[q] && !(X && X[q]); };
    const M = new Int32Array(n).fill(-1), D = new Float32Array(n), conf = new Float32Array(n); for(let q = 0; q < n; q++) conf[q] = Math.pow(1.25, -prof[q]);
    /* à ressemblance égale, prendre la matière à la même hauteur (ciel avec ciel, herbe avec herbe) */
    const pen = 5200 * 147 / 10 / (H * H), dist = (a, b, max) => { const dy = ((a / W) | 0) - ((b / W) | 0), dx = (a % W - b % W) * .35; let d = pen * (dy * dy + dx * dx); if(kg) for(let i = 0; i < 5; i++){ const p = (a + PT[i]) * 3, q = (b + PT[i]) * 3; for(let c = 0; c < 3; c++){ const z = Gd[p + c] - Ad[q + c]; d += kg * Pd[a] * z * z; } } if(d >= max) return d; for(let v = -R; v <= R; v++){ let p = (a + v * W - R) * 3, q = (b + v * W - R) * 3; for(let u = 0; u < (2 * R + 1) * 3; u++){ const z = C[p + u] - C[q + u]; d += z * z; } if(d >= max) return d; } return d; };
    for(const q of cib){ let m = -1; if(N){ const x = q % W, y = (q / W) | 0, o = Math.min(ph - 1, y >> 1) * pw + Math.min(pw - 1, x >> 1); if(N[o] >= 0){ m = ((N[o] / pw) | 0) * 2 * W + (N[o] % pw) * 2 + (y & 1) * W + (x & 1); } } if(m < 0 && dec){ const x = q % W + dec[0], y = ((q / W) | 0) + dec[1]; if(x >= R && y >= R && x < W - R && y < H - R) m = y * W + x; } M[q] = m >= 0 && ok(m) ? m : src[alea(src.length)]; }
    const vote = () => { const A = new Float32Array(n * 3), P = new Float32Array(n), t = Float32Array.from(cib, q => D[q]).sort(), s2 = Math.max(60, t[(t.length * .6) | 0]) * .6;
      for(const q of cib){ const m = M[q], k = conf[q] * Math.exp(-D[q] / s2) + 1e-9; for(let v = -R; v <= R; v++) for(let u = -R; u <= R; u++){ const o = q + v * W + u; if(!U[o]) continue; const z = m + v * W + u; P[o] += k; A[o*3] += C[z*3] * k; A[o*3+1] += C[z*3+1] * k; A[o*3+2] += C[z*3+2] * k; } }
      for(let q = 0; q < n; q++) if(U[q] && P[q]){ C[q*3] = A[q*3] / P[q]; C[q*3+1] = A[q*3+1] / P[q]; C[q*3+2] = A[q*3+2] / P[q]; } };
    if(N || dec) vote();
    /* en grand, l'étage d'avant a déjà trouvé le bon endroit : moins de tours, et une recherche proche suffit (deux fois plus rapide, raccord équivalent) */
    const tours = e === 0 ? 3 : e === 1 ? 5 : e === 2 ? 14 : 24, passes = e < 2 ? 2 : 4, loin = e === 0 ? 16 : e === 1 ? 32 : 9999;
    for(let t = 0; t < tours; t++){
      for(const q of cib) D[q] = dist(q, M[q], Infinity);
      for(let p = 0; p < passes; p++){ const av = p & 1, L = cib.length, pas = av ? -1 : 1;
        for(let i = 0; i < L; i++){ const q = cib[av ? L - 1 - i : i]; let m = M[q], d = D[q]; const essai = z => { if(z === m || !ok(z)) return; const k = dist(q, z, d); if(k < d){ d = k; m = z; } };
          if(M[q - pas] >= 0) essai(M[q - pas] + pas); if(M[q - pas * W] >= 0) essai(M[q - pas * W] + pas * W);
          for(let r = Math.min(N ? loin : 9999, Math.max(W, H) >> (N ? 2 : 0)); r >= 1; r >>= 1){ const x = m % W + alea(2 * r + 1) - r, y = ((m / W) | 0) + alea(2 * r + 1) - r; if(x >= R && x < W - R && y >= R && y < H - R) essai(y * W + x); }
          M[q] = m; D[q] = d; } }
      vote();
    }
    if(e === 0 && !sorte0) grain(C, U, M, W, H, NIV);
    if(e === 0){ /* cohérence du résultat, rapportée à la richesse de la matière autour */
      let s = 0, v = 0; for(const q of cib){ let d = 0; const m = M[q]; for(let y = -R; y <= R; y++) for(let x = -R; x <= R; x++) for(let c = 0; c < 3; c++){ const p = C[(q + y * W + x) * 3 + c], z = p - C[(m + y * W + x) * 3 + c]; d += z * z; } s += Math.min(d, 60000); }
      for(let i = 0; i < src.length; i += 7){ const q = src[i]; for(let c = 0; c < 3; c++){ const z = C[q*3+c] - C[(q + 3) * 3 + c]; v += z * z; } } bilan = { e: s / cib.length / 147, v: v / (src.length / 7) / 3, n: K ? K.n : 0, bloc: !!dec }; }
    N = M; pw = W; ph = H; st && st(etages.length - e, etages.length);
  }
  return bilan;
}
/* le même fichier sert de fil de calcul */
if(typeof document === "undefined") self.onmessage = e => { const { I, T, w, h, V, K } = e.data; remplir(I, T, w, h, (a, b) => self.postMessage({ a, b }), K ? "guide" : null, V, K); self.postMessage({ I }, [I.buffer]); };
const calcul = (I, T, w, h, st, V, K) => new Promise((ok, ko) => { const f = new Worker(import.meta.url, { type: "module" });
  f.onmessage = e => { if(e.data.I){ f.terminate(); ok(e.data.I); } else st && st("Effacement… " + Math.round(e.data.a / e.data.b * 100) + " %"); }; f.onerror = e => { f.terminate(); ko(new Error(e.message || "calcul interrompu")); }; f.postMessage({ I, T, w, h, V, K }, [I.buffer, T.buffer]); });

const cnv = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
/* pose les morceaux réparés sur une photo (quelle que soit sa taille) */
export function pose(g, W, H, morceaux){ g.imageSmoothingQuality = "high"; morceaux.forEach(m => g.drawImage(m.c, m.x * W, m.y * H, m.w * W, m.h * H)); }
export function applique(src, morceaux, max){
  const q = max ? Math.min(1, Math.sqrt(max / (src.width * src.height))) : 1, c = cnv(Math.round(src.width * q), Math.round(src.height * q)), g = c.getContext("2d"); g.imageSmoothingQuality = "high";
  g.drawImage(src, 0, 0, c.width, c.height); pose(g, c.width, c.height, morceaux); return c;
}
/* contour de la zone à effacer, en traits (positions 0-1, r en part de la largeur) ou en masque détecté */
const enPlace = (g, w, h, cw, ch, cx, cy) => { g.scale(w / cw, h / ch); g.translate(-cx, -cy); };
export function boucle(trait, W, H){   /* objet entouré d'un trait fermé : l'intérieur compte aussi */
  let l = 0; for(let i = 1; i < trait.length; i++) l += Math.hypot((trait[i].x - trait[i-1].x) * W, (trait[i].y - trait[i-1].y) * H);
  const a = trait[0], b = trait[trait.length - 1], R = a.r * W; return trait.length > 7 && l > 9 * R && Math.hypot((a.x - b.x) * W, (a.y - b.y) * H) < Math.max(2.4 * R, l * .14);
}
export function peins(z, trait, W, H, k){   /* z est déjà mis à l'échelle de la photo */
  const P = trait.map(p => [p.x * W, p.y * H]), R = trait[0].r * W; z.lineWidth = 2 * R * k; z.lineCap = z.lineJoin = "round";
  z.beginPath(); P.forEach((p, i) => i ? z.lineTo(p[0], p[1]) : z.moveTo(p[0], p[1])); if(boucle(trait, W, H)){ z.closePath(); z.fill(); } z.stroke(); z.beginPath(); z.arc(P[0][0], P[0][1], R * k, 0, 7); z.fill();
}
const bornes = z => [z.x, z.y, z.x + z.w, z.y + z.h];
/* Prépare la réparation. trait = [{ x, y, r }], zone = { c, x, y, w, h } (masque détecté, prioritaire). Renvoie { matiere, ia, mixte } : trois façons de remplir, chacune donnant un morceau { c, x, y, w, h }. */
export function prepare(src, trait, morceaux, visages, zone){
  const W = src.width, H = src.height, R = trait && trait.length ? trait[0].r * W : 0; let x0, x1, y0, y1;
  if(zone){ [x0, y0, x1, y1] = bornes(zone); x0 *= W; x1 *= W; y0 *= H; y1 *= H; }
  else { const xs = trait.map(p => p.x * W), ys = trait.map(p => p.y * H); x0 = Math.max(0, Math.min(...xs) - R); x1 = Math.min(W, Math.max(...xs) + R); y0 = Math.max(0, Math.min(...ys) - R); y1 = Math.min(H, Math.max(...ys) + R); }
  /* zone à la forme de l'objet, avec assez de décor autour pour trouver de quoi remplir */
  const bw = x1 - x0, bh = y1 - y0, mg = Math.max(1.8 * Math.min(bw, bh), .4 * Math.max(bw, bh), .06 * Math.max(W, H)), cw = Math.min(W, Math.round(bw + 2 * mg)), ch = Math.min(H, Math.round(bh + 2 * mg));
  const cx = Math.max(0, Math.min(W - cw, (x0 + x1 - cw) / 2)), cy = Math.max(0, Math.min(H - ch, (y0 + y1 - ch) / 2)), q = Math.min(1, 1200 / Math.max(cw, ch)), w = Math.round(cw * q), h = Math.round(ch * q);
  const dessine = (g, w, h, cw, ch, cx, cy) => { g.imageSmoothingQuality = "high"; g.save(); enPlace(g, w, h, cw, ch, cx, cy); g.drawImage(src, 0, 0); pose(g, W, H, morceaux); g.restore(); };
  const c = cnv(w, h), g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(src, cx, cy, cw, ch, 0, 0, w, h);
  g.save(); enPlace(g, w, h, cw, ch, cx, cy); pose(g, W, H, morceaux); g.restore();
  /* épaisseur de sécurité autour d'un objet détecté : ses bords ont déteint sur le décor */
  const ep = zone ? Math.max(4 / q, .004 * Math.max(W, H), Math.min(.09 * Math.min(bw, bh), .016 * Math.max(W, H))) : 0;
  const masque = (w, h, cw, ch, cx, cy, k, flou) => { const m = cnv(w, h), z = m.getContext("2d", { willReadFrequently: true }); z.strokeStyle = z.fillStyle = "#fff"; z.save(); enPlace(z, w, h, cw, ch, cx, cy);
    if(zone){ const d = ep * (k > 1.1 ? 1 : .55); for(const e of [1, .66, .33]) for(let a = 0; a < 16; a++) z.drawImage(zone.c, zone.x * W + d * e * Math.cos(a * Math.PI / 8), zone.y * H + d * e * Math.sin(a * Math.PI / 8), zone.w * W, zone.h * H); z.drawImage(zone.c, zone.x * W, zone.y * H, zone.w * W, zone.h * H); }
    else peins(z, trait, W, H, k); z.restore();
    /* bord adouci sans « filter » (absent sur iPhone) : réduction puis agrandissement */
    if(flou){ const s = cnv(Math.max(1, Math.round(w / flou)), Math.max(1, Math.round(h / flou))), y = s.getContext("2d"); y.imageSmoothingQuality = "high"; y.drawImage(m, 0, 0, s.width, s.height); z.clearRect(0, 0, w, h); z.imageSmoothingQuality = "high"; z.drawImage(s, 0, 0, w, h); }
    return z.getImageData(0, 0, w, h).data; };
  const d = g.getImageData(0, 0, w, h), M = masque(w, h, cw, ch, cx, cy, 1.12, 0), n = w * h, I = new Float32Array(3 * n), T = new Uint8Array(n);
  for(let i = 0; i < n; i++){ I[i*3] = d.data[i*4]; I[i*3+1] = d.data[i*4+1]; I[i*3+2] = d.data[i*4+2]; T[i] = M[i*4+3] > 40 ? 1 : 0; }
  /* ne pas recopier un œil ou une bouche dans le décor ; si la retouche est sur le visage lui-même, il reste une source */
  let V = null; (visages || []).forEach(f => { const a = Math.max(0, Math.floor((f.x * W - cx) * q)), b = Math.min(w, Math.ceil(((f.x + f.w) * W - cx) * q)), e = Math.max(0, Math.floor((f.y * H - cy) * q)), z = Math.min(h, Math.ceil(((f.y + f.h) * H - cy) * q)); if(a >= b || e >= z) return;
    let k = 0, t = 0; for(let i = 0; i < n; i++) if(T[i]){ t++; const X = i % w, Y = (i / w) | 0; if(X >= a && X < b && Y >= e && Y < z) k++; } if(k > t * .5) return;
    V = V || new Uint8Array(n); for(let Y = e; Y < z; Y++) for(let X = a; X < b; X++) V[Y * w + X] = 1; });
  if(V){ let k = 0; for(let i = 0; i < n; i++) if(!T[i] && !V[i]) k++; if(k < n * .2) V = null; }
  const A = masque(w, h, cw, ch, cx, cy, 1.06, 5), base = d.data;
  const morceau = v => { const o = cnv(w, h), z = o.getContext("2d"), D = z.createImageData(w, h); for(let i = 0; i < n; i++){ D.data[i*4] = v[i*3]; D.data[i*4+1] = v[i*3+1]; D.data[i*4+2] = v[i*3+2]; D.data[i*4+3] = A[i*4+3]; } z.putImageData(D, 0, 0); return { c: o, x: cx / W, y: cy / H, w: cw / W, h: ch / H }; };
  /* proposition de l'IA : fenêtre carrée de 512 points autour de l'objet, jamais agrandie au-delà du nécessaire */
  const propositions = {};
  async function proposition(nom, devine){
    if(propositions[nom]) return propositions[nom]; const N = 512, L = Math.max(N, 2.3 * Math.max(bw, bh)), lw = Math.min(W, L), lh = Math.min(H, L), lx = Math.max(0, Math.min(W - lw, (x0 + x1 - lw) / 2)), ly = Math.max(0, Math.min(H - lh, (y0 + y1 - lh) / 2));
    const a = cnv(N, N), z = a.getContext("2d", { willReadFrequently: true }); dessine(z, N, N, lw, lh, lx, ly); const D = z.getImageData(0, 0, N, N), m = masque(N, N, lw, lh, lx, ly, 1.12, 0), U = new Uint8Array(N * N); for(let i = 0; i < N * N; i++) U[i] = m[i*4+3] > 40 ? 1 : 0;
    const r = await devine(D.data, U); for(let i = 0; i < N * N; i++) if(U[i]) for(let c = 0; c < 3; c++) D.data[i*4+c] = r[i*3+c]; z.putImageData(D, 0, 0);
    /* remise à la taille du morceau */
    const o = cnv(w, h), y = o.getContext("2d", { willReadFrequently: true }); y.imageSmoothingQuality = "high"; y.save(); enPlace(y, w, h, cw, ch, cx, cy); y.drawImage(a, lx, ly, lw, lh); y.restore(); const E = y.getImageData(0, 0, w, h).data, v = I.slice();
    for(let i = 0; i < n; i++) if(T[i]) for(let c = 0; c < 3; c++) v[i*3+c] = E[i*4+c]; return propositions[nom] = { v, agr: lw / N * q };   /* agr : agrandissement subi */
  }
  return {
    matiere: async st => morceau(await calcul(I.slice(), T.slice(), w, h, st, V)),
    ia: async (nom, devine) => { const p = await proposition(nom, devine); return { ...morceau(p.v), agr: p.agr }; },
    mixte: async (nom, devine, st) => { const p = await proposition(nom, devine), G = p.v, P = new Float32Array(n).fill(1); return morceau(await calcul(I.slice(), T.slice(), w, h, st, V, { G, P, w, h, n: 1 })); }
  };
}
export const efface = (src, trait, morceaux, st, visages) => { st && st("Effacement…"); return prepare(src, trait, morceaux, visages).matiere(st); };
