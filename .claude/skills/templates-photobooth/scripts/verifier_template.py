#!/usr/bin/env python3
"""Contrôle d'un template avant impression (tout ce qui se vérifie sans imprimante).

  python3 verifier_template.py --vert X_vert.png --overlay X_overlay.png --cadres X_cadres.json --format portrait --out dossier

Vérifie :
  - dimensions et dpi (300) ;
  - variante « vert » : zones repérées comme le fait le photobooth web (portage de TPL.zones
    de docs/album/template.js), comparées à la case attendue ; flag pp cohérent ;
  - variante « overlay » : case entièrement transparente (hors éléments de premier plan),
    aucun vert résiduel, aucun pixel semi-transparent hors de la case ;
  - marges : distance des textes/badge au bord du papier (mm), hauteur des textes (mm) ;
  - netteté des textes (variance du laplacien) ;
et produit deux montages avec une mire de test dans la case (vert composité et overlay).
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

MM = 300 / 25.4  # px par mm à 300 dpi


def zones_web(img):
    """Portage Python de TPL.zones (docs/album/template.js)."""
    FW, FH = img.size
    W = 360
    H = max(1, round(FH * W / FW))
    small = np.array(img.convert("RGB").resize((W, H), Image.BILINEAR)).astype(int)
    d = small.reshape(-1, 3)
    N = W * H
    dist = lambda a, b: np.abs(a - b).sum(-1)
    sombre = d.max(1) < 80
    flat = np.zeros(N, bool)
    idx = np.arange(N).reshape(H, W)[:-1, :-1].ravel()
    ok = (dist(d[idx], d[idx + 1]) < 14) & (dist(d[idx], d[idx + W]) < 14) & ~sombre[idx]
    flat[idx[ok]] = True
    vu = np.zeros(N, bool)
    out = []
    for s in np.flatnonzero(flat):
        if vu[s]:
            continue
        ref = d[s]
        pile = [s]
        vu[s] = True
        n, x0, y0, x1, y1 = 0, W, H, 0, 0
        while pile:
            i = pile.pop()
            x, y = i % W, i // W
            n += 1
            x0, y0, x1, y1 = min(x0, x), min(y0, y), max(x1, x), max(y1, y)
            for j in (i - 1, i + 1, i - W, i + W):
                if j < 0 or j >= N or vu[j] or not flat[j] or abs(j % W - x) > 1:
                    continue
                if np.abs(d[j] - ref).sum() > 36:
                    continue
                vu[j] = True
                pile.append(j)
        bw, bh = x1 - x0 + 1, y1 - y0 + 1
        if n < N * .015 or bw * bh < N * .03:
            continue
        blk = small[y0:y1 + 1, x0:x1 + 1]
        plein = ((blk.max(-1) < 80) | (np.abs(blk - ref).sum(-1) <= 36)).sum()
        if plein / (bw * bh) < .93 or n / (bw * bh) < .6:
            continue
        out.append([x0 / W, y0 / H, bw / W, bh / H, ref])
    out.sort(key=lambda a: -a[2] * a[3])
    z = []
    inter = lambda a, b: max(0, min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0])) * max(0, min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1]))
    for a in out:
        if not any(inter(a, b) > .3 * a[2] * a[3] for b in z):
            z.append(a)
    D = np.array(img.convert("RGB")).astype(int)

    def colle(x, y, ref):
        return 0 <= x < FW and 0 <= y < FH and np.abs(D[y, x] - ref).sum() < 70

    res = []
    for a in z:
        ref = a[4]
        X0, Y0 = round(a[0] * FW), round(a[1] * FH)
        X1, Y1 = round((a[0] + a[2]) * FW), round((a[1] + a[3]) * FH)
        T = [.2, .35, .5, .65, .8]
        maj = lambda pts: sum(colle(x, y, ref) for x, y in pts) >= len(pts) * .4
        while maj([(X0 - 1, round(Y0 + (Y1 - Y0) * t)) for t in T]): X0 -= 1
        while maj([(X1 + 1, round(Y0 + (Y1 - Y0) * t)) for t in T]): X1 += 1
        while maj([(round(X0 + (X1 - X0) * t), Y0 - 1) for t in T]): Y0 -= 1
        while maj([(round(X0 + (X1 - X0) * t), Y1 + 1) for t in T]): Y1 += 1
        X0 -= 2; Y0 -= 2; X1 += 3; Y1 += 3
        res.append([round(v, 4) for v in (X0 / FW, Y0 / FH, (X1 - X0) / FW, (Y1 - Y0) / FH)])
    return res


TEINTES = [(200, 160, 140), (150, 175, 210), (170, 205, 160), (215, 185, 120)]


def mire(w, h, num=1):
    """Mire de test numérotée : dégradé, grille, damier fin (netteté), cercle (déformation)."""
    y, x = np.mgrid[0:h, 0:w].astype(float)
    t = TEINTES[(num - 1) % len(TEINTES)]
    im = np.dstack([t[0] + 40 * x / w, t[1] + 30 * y / h, t[2] + 20 * (1 - x / w)]).clip(0, 255).astype("uint8")
    m = Image.fromarray(im).convert("RGBA")
    d = ImageDraw.Draw(m)
    for k in range(0, w, w // 8):
        d.line([k, 0, k, h], fill=(60, 60, 60, 255), width=2)
    for k in range(0, h, h // 8):
        d.line([0, k, w, k], fill=(60, 60, 60, 255), width=2)
    r = min(w, h) // 3
    d.ellipse([w / 2 - r, h / 2 - r, w / 2 + r, h / 2 + r], outline=(200, 30, 60, 255), width=6)
    for i in range(0, 120, 4):
        for j in range(0, 120, 4):
            if (i + j) // 4 % 2:
                d.rectangle([20 + i, 20 + j, 23 + i, 23 + j], fill=(0, 0, 0, 255))
    from PIL import ImageFont
    try:
        f = ImageFont.truetype(str(Path(__file__).resolve().parent.parent / "fonts" / "Montserrat.ttf"), h // 4)
        d.text((w / 2, h / 2), f"TEST {num}", font=f, fill=(40, 40, 40, 255), anchor="mm")
    except OSError:
        pass
    return m


def composer_vert(img, slots, pp, photos):
    """Équivalent de TPL.composer + TPL.dessus (photo en « remplir », premier plan si pp)."""
    W, H = img.size
    c = img.convert("RGBA").copy()
    for k, z in enumerate(slots):
        photo = photos[k % len(photos)]
        X, Y, L, Hh = round(z[0] * W), round(z[1] * H), round(z[2] * W), round(z[3] * H)
        s = max(L / photo.width, Hh / photo.height)
        p = photo.resize((max(L, round(photo.width * s)), max(Hh, round(photo.height * s))), Image.LANCZOS)
        p = p.crop(((p.width - L) // 2, (p.height - Hh) // 2, (p.width - L) // 2 + L, (p.height - Hh) // 2 + Hh))
        c.paste(p, (X, Y))
        if pp:
            src = np.array(img.convert("RGBA").crop((X, Y, X + L, Y + Hh))).astype(int)
            v = src[..., 1] - np.maximum(src[..., 0], src[..., 2])
            a = np.where(v >= 110, 0, np.where(v <= 50, 255, (110 - v) / 60 * 255)).astype("uint8")
            src[..., 3] = a
            c.alpha_composite(Image.fromarray(src.astype("uint8"), "RGBA"), (X, Y))
    return c


def nettete(img, box):
    g = np.array(img.convert("L").crop(box).filter(ImageFilter.FIND_EDGES)).astype(float)
    return round(float(g.var()), 1)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--vert", required=True)
    p.add_argument("--overlay", required=True)
    p.add_argument("--cadres", required=True)
    p.add_argument("--format", required=True)
    p.add_argument("--out", required=True)
    a = p.parse_args()
    info = json.loads(Path(a.cadres).read_text(encoding="utf-8"))["formats"][a.format]
    cases = [(c["x"], c["y"], c["largeur"], c["hauteur"]) for c in info.get("cases_px", [info["case_px"]])]
    atts = info.get("cases_fractions", [info["case_fractions"]])
    R = {}
    V, O = Image.open(a.vert), Image.open(a.overlay)
    W, H = V.size
    R["dimensions"] = {"vert": list(V.size), "overlay": list(O.size), "attendu": info["taille_px"],
                       "ok": list(V.size) == list(O.size) == info["taille_px"]}
    R["dpi"] = {"vert": [round(v) for v in V.info.get("dpi", (0, 0))], "overlay": [round(v) for v in O.info.get("dpi", (0, 0))]}
    R["impression_mm"] = [round(W / MM, 1), round(H / MM, 1)]

    z = zones_web(V)
    ecarts = []
    for att in atts:  # pour chaque case attendue, la zone trouvée la plus proche
        best = min(z, key=lambda q: sum(abs(q[k] - att[k]) for k in range(4))) if z else None
        ecarts.append(max(abs(best[k] - att[k]) * (W if k % 2 == 0 else H) for k in range(4)) if best else None)
    R["zones_web"] = {"trouvees": z, "attendues": atts, "ecart_max_px": [round(e, 1) if e is not None else None for e in ecarts],
                      "ok": len(z) == len(atts) and all(e is not None and e <= 6 for e in ecarts)}

    oa = np.array(O.convert("RGBA")).astype(int)
    hors = np.ones(oa.shape[:2], bool)
    transp, P_tot = [], 0
    for (x, y, w, h) in cases:
        case = oa[y:y + h, x:x + w]
        transp.append(round(float((case[..., 3] == 0).mean()), 4))
        P_tot += int((case[..., 3] > 0).sum())  # premier plan dans la case (badge)
        hors[y:y + h, x:x + w] = False
    vert_residuel = ((oa[..., 1] - np.maximum(oa[..., 0], oa[..., 2]) > 60) & (oa[..., 3] > 0)).sum()
    R["overlay"] = {"part_transparente_par_case": transp,
                    "premier_plan_dans_cases_px": P_tot,
                    "pp_declare": info["premier_plan_pp"],
                    "pixels_non_opaques_hors_cases": int((oa[..., 3][hors] < 255).sum()),
                    "pixels_verts_residuels": int(vert_residuel),
                    "ok": min(transp) > .9 and (oa[..., 3][hors] < 255).sum() == 0 and vert_residuel == 0
                          and (P_tot > 0) == info["premier_plan_pp"]}

    # marges : boîte des textes / du badge enregistrée par le générateur (zone de sécurité ≥ 3 mm)
    bb = info.get("premier_plan_px")
    if bb:
        m_ = {"haut": bb[1] / MM, "gauche": bb[0] / MM, "droite": (W - bb[2]) / MM, "bas": (H - bb[3]) / MM}
        R["textes_badge"] = {"boite_px": bb, **{f"marge_{k}_mm": round(val, 1) for k, val in m_.items()},
                             "ok_zone_securite_3mm": min(m_.values()) >= 3}
    R["cases_mm"] = [{"photo": i, "x": round(x / MM, 1), "y": round(y / MM, 1), "largeur": round(w / MM, 1),
                      "hauteur": round(h / MM, 1)} for i, (x, y, w, h) in enumerate(cases, 1)]
    R["marges_cases_mm"] = {"gauche": round(min(c[0] for c in cases) / MM, 1), "haut": round(min(c[1] for c in cases) / MM, 1),
                            "droite": round((W - max(c[0] + c[2] for c in cases)) / MM, 1),
                            "bas": round((H - max(c[1] + c[3] for c in cases)) / MM, 1)}

    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    ms = [mire(1500, 1000, k + 1) for k in range(len(cases))]  # ratio 3:2 comme un capteur d'appareil photo
    cv = composer_vert(V, z if len(z) == len(cases) else atts, info["premier_plan_pp"], ms)
    cv.convert("RGB").save(out / f"test_{a.format}_vert_composite.jpg", quality=92, dpi=(300, 300))
    co = Image.new("RGBA", O.size)
    for m, (x, y, w, h) in zip(ms, cases):
        s = max(w / m.width, h / m.height)
        mm_ = m.resize((round(m.width * s) + 1, round(m.height * s) + 1), Image.LANCZOS)
        mm_ = mm_.crop(((mm_.width - w) // 2, (mm_.height - h) // 2, (mm_.width - w) // 2 + w, (mm_.height - h) // 2 + h))
        co.paste(mm_, (x, y))
    co.alpha_composite(O.convert("RGBA"))
    co.convert("RGB").save(out / f"test_{a.format}_overlay_composite.jpg", quality=92, dpi=(300, 300))
    cva = np.array(cv.convert("RGB")).astype(int)
    vert_vis = ((cva[..., 1] > 200) & (cva[..., 0] < 80) & (cva[..., 2] < 80)).sum()
    R["composite_vert"] = {"vert_encore_visible_px": int(vert_vis), "ok": vert_vis == 0}
    if bb:
        R["nettete_textes"] = nettete(V, tuple(bb))
    print(json.dumps(R, ensure_ascii=False, indent=1, default=lambda o: o.item() if hasattr(o, "item") else str(o)))


if __name__ == "__main__":
    main()
