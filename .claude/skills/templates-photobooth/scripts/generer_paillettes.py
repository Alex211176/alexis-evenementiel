#!/usr/bin/env python3
"""Style « paillettes rose gold + badge rond » pour anniversaires (portrait et paysage, 1 photo).

Fond pailleté généré (aucune image externe), cadre noir à reflet argenté, prénom en
écriture manuscrite, âge en italique, date en capitales. En portrait, un badge rond
étoilé porte le texte et mord sur le bas de la photo (passe PAR-DESSUS la photo).

Formats : portrait 1200x1800 (1 photo), paysage 1800x1200 (1 photo),
paysage-3 1800x1200 (3 photos 3:2 en grille 2x2, badge rond dans la 4e case). 300 dpi.

Sorties par format :
  <nom>_<format>_vert.png     case photo vert pur #00FF00 : convention du photobooth web
                               du projet (Gérer l'album > Templates, zones détectées seules ;
                               flag « pp » = premier plan, mis automatiquement si le badge mord)
  <nom>_<format>_overlay.png  case photo transparente (badge conservé) : app LumaBooth
  <nom>_<format>_apercu.jpg   rendu avec photo factice
  <nom>_cadres.json           cadres en px et en fractions + entrées au format _templates.json

Exemple :
  python3 generer_paillettes.py --prenom Audrey --age "40 ans" --date "19 décembre 2026" \
      --nom Audrey-40-ans --out templates-photobooth/audrey
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

DPI = 300
POLICES = Path(__file__).resolve().parent.parent / "fonts"
NOIR = (10, 8, 10)
ROSE = (214, 140, 150)
ROSE_CL = (245, 200, 205)
VERT = (0, 255, 0, 255)

# géométrie : (taille, [cases photo x,y,l,h], épaisseur du cadre)
# paysage-3 : grille 2x2, cases 3:2 (758x505), la 4e case (bas droite) porte le badge rond
GEOM = {
    "portrait": ((1200, 1800), [(120, 116, 958, 958)], 52),
    "paysage": ((1800, 1200), [(233, 95, 1330, 860)], 46),
    "paysage-3": ((1800, 1200), [(117, 70, 758, 505), (925, 70, 758, 505), (117, 625, 758, 505)], 24),
}
BADGE_P3 = (1304, 877, 232)  # centre x, y, rayon : au centre de la 4e case


def police(nom, t, poids=None):
    f = ImageFont.truetype(str(POLICES / nom), t)
    if poids:
        try:
            f.set_variation_by_axes([poids])
        except Exception:
            pass
    return f


def paillettes(W, H, rng):
    y, x = np.mgrid[0:H, 0:W].astype(float)
    base = np.zeros((H, W, 3))
    base[:] = NOIR
    for _ in range(4):  # nappes diagonales rose gold
        ang = rng.uniform(-0.9, -0.5)
        off = rng.uniform(-0.3, 1.3) * W
        d = x * np.cos(ang) + y * np.sin(ang) - off
        band = np.exp(-(d / (W * rng.uniform(.08, .16))) ** 2) * rng.uniform(.45, .8)
        base += band[..., None] * np.array([150, 62, 78])
    img = Image.fromarray(np.clip(base, 0, 255).astype("uint8")).convert("RGBA")
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    dens = np.clip(base[..., 0] / 120, 0.25, 1)
    n = int(W * H / 18)
    xs, ys = rng.integers(0, W, n), rng.integers(0, H, n)
    keep = rng.random(n) < dens[ys, xs]
    for X, Y in zip(xs[keep], ys[keep]):
        r = rng.choice([1, 1, 1, 2, 2, 3, 4], p=[.35, .2, .15, .12, .1, .05, .03])
        lum = rng.uniform(.5, 1.15)
        c = tuple(int(min(255, v * lum)) for v in (ROSE if rng.random() < .8 else ROSE_CL))
        d.ellipse([X - r, Y - r, X + r, Y + r], fill=c + (int(rng.uniform(120, 255)),))
    img.alpha_composite(lay)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    for _ in range(int(W * H / 60000)):  # étoiles scintillantes
        X, Y, s = rng.integers(0, W), rng.integers(0, H), rng.integers(10, 30)
        g.line([X - s, Y, X + s, Y], fill=(255, 235, 240, 230), width=2)
        g.line([X, Y - s, X, Y + s], fill=(255, 235, 240, 230), width=2)
        g.ellipse([X - 4, Y - 4, X + 4, Y + 4], fill=(255, 255, 255, 255))
    img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(3)))
    img.alpha_composite(glow)
    return img


def cadre(img, box, ep):
    """Cadre noir à reflet satiné argent autour de la case."""
    x, y, w, h = box
    X0, Y0 = x - ep, y - ep
    fw, fh = w + 2 * ep, h + 2 * ep
    yy, xx = np.mgrid[0:fh, 0:fw].astype(float)
    t = xx / fw * 0.8 + yy / fh * 0.6
    sheen = np.exp(-((t - 0.95) / 0.07) ** 2) * 230 + np.exp(-((t - 1.25) / 0.05) ** 2) * 160
    c = np.clip(18 + sheen, 0, 255)
    arr = np.dstack([c, c, np.clip(c * 1.02, 0, 255), np.full_like(c, 255)]).astype("uint8")
    m = Image.new("L", (fw, fh), 255)
    ImageDraw.Draw(m).rectangle([ep, ep, ep + w - 1, ep + h - 1], fill=0)
    img.paste(Image.fromarray(arr, "RGBA"), (X0, Y0), m)


def lueur(calque, pos, txt, f, col, glow=(255, 150, 170)):
    L = Image.new("RGBA", calque.size, (0, 0, 0, 0))
    ImageDraw.Draw(L).text(pos, txt, font=f, fill=glow + (255,), anchor="ms")
    calque.alpha_composite(L.filter(ImageFilter.GaussianBlur(10)))
    ImageDraw.Draw(calque).text(pos, txt, font=f, fill=col + (255,), anchor="ms")


def badge(calque, c, R, rng):
    cx, cy = c
    d = ImageDraw.Draw(calque)
    d.ellipse([cx - R - 14, cy - R - 14, cx + R + 14, cy + R + 14], fill=(255, 255, 255, 255))
    d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=(6, 6, 8, 255))
    for _ in range(900):
        a, r = rng.uniform(0, 2 * np.pi), R * np.sqrt(rng.random())
        s = rng.choice([1, 1, 1, 2])
        X, Y, v = cx + r * np.cos(a), cy + r * np.sin(a), int(rng.uniform(120, 255))
        d.ellipse([X - s, Y - s, X + s, Y + s], fill=(v, v, v, 255))


def ajuster(txt, nom, t, lmax, poids=None):
    d = ImageDraw.Draw(Image.new("L", (1, 1)))
    while t > 20 and d.textlength(txt, font=police(nom, t, poids)) > lmax:
        t -= 4
    return police(nom, t, poids)


def premier_plan(fmt, W, H, a, rng):
    """Calque des éléments posés au-dessus de tout (badge + textes)."""
    P = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    date = a.date.upper().replace(" ", "  ")
    if fmt == "portrait":
        cx, cy, R = 600, 1390, 330
        badge(P, (cx, cy), R, rng)
        fa = ajuster(a.prenom, "GreatVibes-Regular.ttf", 170, R * 1.6)
        lueur(P, (cx, 1350), a.prenom, fa, (255, 255, 255))
        fb = ajuster(a.age, "PlayfairDisplay-Italic.ttf", 76, R * 1.4, 700)
        lueur(P, (cx, 1455), a.age, fb, (246, 200, 210), (120, 40, 60))
        fc = ajuster(date, "Montserrat.ttf", 29, R * 1.5, 500)
        ImageDraw.Draw(P).text((cx, 1517), date, font=fc, fill=(245, 225, 230, 255), anchor="ms")
    elif fmt == "paysage-3":
        cx, cy, R = BADGE_P3
        badge(P, (cx, cy), R, rng)
        fa = ajuster(a.prenom, "GreatVibes-Regular.ttf", 132, R * 1.6)
        lueur(P, (cx, cy - 22), a.prenom, fa, (255, 255, 255))
        fb = ajuster(a.age, "PlayfairDisplay-Italic.ttf", 62, R * 1.3, 700)
        lueur(P, (cx, cy + 62), a.age, fb, (246, 200, 210), (120, 40, 60))
        fc = ajuster(date, "Montserrat.ttf", 30, R * 1.62, 500)
        ImageDraw.Draw(P).text((cx, cy + 122), date, font=fc, fill=(245, 225, 230, 255), anchor="ms")
    else:
        d = ImageDraw.Draw(P)
        fa = police("GreatVibes-Regular.ttf", 124)
        fb = police("PlayfairDisplay-Italic.ttf", 64, 700)
        wa, wb, gap = d.textlength(a.prenom, font=fa), d.textlength(a.age, font=fb), 28
        x0 = W / 2 - (wa + gap + wb) / 2
        lueur(P, (x0 + wa / 2, 1088), a.prenom, fa, (255, 255, 255))
        lueur(P, (x0 + wa + gap + wb / 2, 1084), a.age, fb, (246, 200, 210), (120, 40, 60))
        ImageDraw.Draw(P).text((W / 2, 1148), date, font=police("Montserrat.ttf", 28, 500),
                               fill=(245, 225, 230, 255), anchor="ms")
    return P


def photo_factice(w, h):
    y, x = np.mgrid[0:h, 0:w].astype(float)
    r = 90 + 60 * x / w
    g = 80 + 40 * y / h
    b = 110 + 50 * (1 - x / w)
    im = Image.fromarray(np.dstack([r, g, b]).astype("uint8")).convert("RGBA")
    ImageDraw.Draw(im).text((w / 2, h / 2), "PHOTO", font=police("Montserrat.ttf", 56, 300),
                            fill=(235, 230, 240, 255), anchor="mm")
    return im


def generer(a):
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    info = {"evenement": f"{a.prenom} {a.age} - {a.date}", "formats": {}, "_templates_json": []}
    for fmt in (["portrait", "paysage"] if a.format == "les-deux" else [a.format]):  # paysage-3 : à demander explicitement
        rng = np.random.default_rng(a.graine)
        (W, H), cases, ep = GEOM[fmt]
        fond = paillettes(W, H, rng)
        for c in cases:
            cadre(fond, c, ep)
        P = premier_plan(fmt, W, H, a, rng)
        PA = np.array(P)[..., 3]
        pp = any(PA[y:y + h, x:x + w].max() > 0 for (x, y, w, h) in cases)  # le badge mord-il sur une case ?

        vert = fond.copy()
        ov = fond.copy()
        ap = Image.new("RGBA", (W, H))
        for (x, y, w, h) in cases:
            vert.paste(Image.new("RGBA", (w, h), VERT), (x, y))
            ov.paste(Image.new("RGBA", (w, h), (0, 0, 0, 0)), (x, y))
            ap.paste(photo_factice(w, h), (x, y))
        vert.alpha_composite(P)
        ov.alpha_composite(P)
        ap.alpha_composite(ov)
        vert.convert("RGB").save(out / f"{a.nom}_{fmt}_vert.png", dpi=(DPI, DPI))
        ov.save(out / f"{a.nom}_{fmt}_overlay.png", dpi=(DPI, DPI))
        ap.convert("RGB").save(out / f"{a.nom}_{fmt}_apercu.jpg", quality=92, dpi=(DPI, DPI))

        fracs = [[round(x / W, 4), round(y / H, 4), round(w / W, 4), round(h / H, 4)] for (x, y, w, h) in cases]
        px = [{"photo": i, "x": x, "y": y, "largeur": w, "hauteur": h, "ratio": round(w / h, 3)}
              for i, (x, y, w, h) in enumerate(cases, 1)]
        info["formats"][fmt] = {"taille_px": [W, H], "dpi": DPI,
                                "cases_px": px, "cases_fractions": fracs,
                                "case_px": px[0], "case_fractions": fracs[0],  # compatibilité 1 photo
                                "premier_plan_pp": pp,
                                # boîte des textes/badge (hors lueur diffuse) : sert au contrôle des marges
                                "premier_plan_px": list(P.point(lambda v: 255 if v > 128 else 0).getchannel("A").getbbox() or [])}
        e = {"nom": f"{a.nom.replace('-', ' ')} - {fmt}", "w": W, "h": H, "slots": fracs}
        if pp:
            e["pp"] = 1
        info["_templates_json"].append(e)
    (out / f"{a.nom}_cadres.json").write_text(json.dumps(info, ensure_ascii=False, indent=2), encoding="utf-8")
    return out, info


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--prenom", required=True)
    p.add_argument("--age", default="", help="ex. « 40 ans »")
    p.add_argument("--date", default="", help="ex. « 19 décembre 2026 »")
    p.add_argument("--format", choices=["portrait", "paysage", "paysage-3", "les-deux"], default="les-deux")
    p.add_argument("--nom", help="préfixe des fichiers (défaut : prénom)")
    p.add_argument("--graine", type=int, default=40, help="tirage des paillettes (change le motif)")
    p.add_argument("--out", default="templates-photobooth")
    a = p.parse_args()
    a.nom = a.nom or a.prenom
    out, info = generer(a)
    print(json.dumps(info, ensure_ascii=False, indent=2))
    print("Fichiers :", *sorted(f.name for f in out.glob(f"{a.nom}_*")), sep="\n  ")


if __name__ == "__main__":
    main()
