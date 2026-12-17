#!/usr/bin/env python3
"""Génère un template d'impression photobooth (overlay PNG à trous transparents)
prêt à importer dans LumaBooth, aux couleurs d'un événement.

Sorties (dans --out) :
  <nom>_overlay.png   calque de premier plan, 300 dpi, zones photo transparentes
  <nom>_fond.png      calque d'arrière-plan opaque (si l'appli gère fond + overlay)
  <nom>_apercu.jpg    aperçu avec photos factices, pour validation client
  <nom>_cadres.json   position des cadres photo (pixels et %), à reporter dans LumaBooth
  <nom>_planche-4x6.png  (bandelettes uniquement) deux bandelettes côte à côte sur un 4x6

Exemple :
  python3 generer_template.py --format bandelette --photos 3 \
      --titre "Léa & Hugo" --sous-titre "14 juin 2027 · Albi" --style or-noir
"""
import argparse
import json
import re
import unicodedata
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

DPI = 300
ICI = Path(__file__).resolve().parent
POLICES = ICI.parent / "fonts"

# Formats d'impression usuels des imprimantes photobooth (DNP, Citizen…), à 300 dpi.
FORMATS = {
    "4x6-paysage": (1800, 1200),
    "4x6-portrait": (1200, 1800),
    "bandelette": (600, 1800),        # 2x6, imprimée en double sur un 4x6 coupé
    "carre": (1800, 1800),            # 6x6 (DNP DS620 / DS-RX1 6x6)
}

# Palettes : fond, texte principal, accent, texte secondaire, filet, fond des cadres d'aperçu
STYLES = {
    "or-noir":   dict(fond="#0a0a0c", texte="#f4efe6", accent="#c9a55c", doux="#b8b4bf", filet="#c9a55c", factice="#2a2730"),
    "creme-or":  dict(fond="#f4efe6", texte="#1a1820", accent="#8a7138", doux="#6b6672", filet="#c9a55c", factice="#d9d2c4"),
    "blanc-pur": dict(fond="#ffffff", texte="#121116", accent="#121116", doux="#6b6672", filet="#121116", factice="#dddddd"),
    "champetre": dict(fond="#eef0e6", texte="#2f3a2a", accent="#6b7d4f", doux="#6f7566", filet="#9aa77f", factice="#cfd5c0"),
    "rose-poudre": dict(fond="#f7e9e6", texte="#4a2f35", accent="#b7727e", doux="#7d6468", filet="#d4a0a8", factice="#e8cfcb"),
    "nuit-disco": dict(fond="#140b24", texte="#fdf6ff", accent="#e05fd0", doux="#b9a7d6", filet="#5fd0e0", factice="#2c1f45"),
}


def police(nom, taille, poids=None):
    f = ImageFont.truetype(str(POLICES / nom), taille)
    if poids is not None:
        try:
            f.set_variation_by_axes([poids])
        except Exception:
            pass
    return f


def hexa(c, alpha=255):
    c = c.lstrip("#")
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) + (alpha,)


def slug(txt):
    t = unicodedata.normalize("NFKD", txt).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-zA-Z0-9]+", "-", t).strip("-").lower() or "template"


def cadres_photos(fmt, n, W, H, zone_texte):
    """Calcule les cadres photo (x, y, l, h) selon le format et le nombre de photos.
    zone_texte = hauteur réservée au titre (en bas, ou à droite en paysage 1 photo)."""
    m = round(W * 0.045) if fmt != "bandelette" else 36       # marge extérieure
    g = round(min(W, H) * 0.025)                                 # gouttière entre photos
    cadres = []
    if fmt == "bandelette":
        h_dispo = H - 2 * m - zone_texte - (n - 1) * g
        h = h_dispo // n
        w = W - 2 * m
        for i in range(n):
            cadres.append((m, m + i * (h + g), w, h))
    elif fmt == "4x6-paysage":
        h_dispo = H - 2 * m - zone_texte
        w_dispo = W - 2 * m
        if n == 1:
            cadres.append((m, m, w_dispo, h_dispo))
        elif n == 2:
            w = (w_dispo - g) // 2
            cadres += [(m, m, w, h_dispo), (m + w + g, m, w, h_dispo)]
        elif n == 3:
            # une grande à gauche, deux empilées à droite
            wg = round((w_dispo - g) * 0.62)
            wp = w_dispo - g - wg
            hp = (h_dispo - g) // 2
            cadres += [(m, m, wg, h_dispo), (m + wg + g, m, wp, hp), (m + wg + g, m + hp + g, wp, hp)]
        else:
            w = (w_dispo - g) // 2
            h = (h_dispo - g) // 2
            for r in range(2):
                for c in range(2):
                    cadres.append((m + c * (w + g), m + r * (h + g), w, h))
    else:  # 4x6-portrait, carre
        h_dispo = H - 2 * m - zone_texte
        w_dispo = W - 2 * m
        if n == 1:
            cadres.append((m, m, w_dispo, h_dispo))
        elif n == 2:
            h = (h_dispo - g) // 2
            cadres += [(m, m, w_dispo, h), (m, m + h + g, w_dispo, h)]
        elif n == 3:
            hg = round((h_dispo - g) * 0.58)
            hp = h_dispo - g - hg
            w = (w_dispo - g) // 2
            cadres += [(m, m, w_dispo, hg), (m, m + hg + g, w, hp), (m + w + g, m + hg + g, w, hp)]
        else:
            w = (w_dispo - g) // 2
            h = (h_dispo - g) // 2
            for r in range(2):
                for c in range(2):
                    cadres.append((m + c * (w + g), m + r * (h + g), w, h))
    return cadres


def ajuster(draw, texte, nom, taille_max, largeur_max, poids=None):
    t = taille_max
    while t > 12:
        f = police(nom, t, poids)
        if draw.textlength(texte, font=f) <= largeur_max:
            return f
        t -= 2
    return police(nom, t, poids)


def dessiner_texte(img, fmt, st, zone, titre, sous_titre, mention, logo):
    W, H = img.size
    d = ImageDraw.Draw(img)
    x0, y0, x1, y1 = zone
    cx = (x0 + x1) // 2
    lw = (x1 - x0) * 0.9
    zh = y1 - y0

    elements = []  # (texte, police, couleur, espace_apres)
    if titre:
        f = ajuster(d, titre, "CormorantGaramond-Italic.ttf", round(zh * 0.42), lw, 500)
        elements.append((titre, f, st["texte"], round(zh * 0.05)))
    if sous_titre:
        txt = sous_titre.upper()
        f = ajuster(d, txt, "Jost.ttf", round(zh * 0.11), lw, 400)
        elements.append((txt, f, st["accent"], round(zh * 0.05)))
    if mention:
        f = ajuster(d, mention, "Jost.ttf", round(zh * 0.075), lw, 300)
        elements.append((mention, f, st["doux"], 0))

    logo_img = None
    if logo:
        logo_img = Image.open(logo).convert("RGBA")
        lh = round(zh * 0.28)
        logo_img = logo_img.resize((max(1, round(logo_img.width * lh / logo_img.height)), lh), Image.LANCZOS)
        if logo_img.width > lw:
            r = lw / logo_img.width
            logo_img = logo_img.resize((round(lw), max(1, round(logo_img.height * r))), Image.LANCZOS)

    hauteurs = [d.textbbox((0, 0), t, font=f)[3] - d.textbbox((0, 0), t, font=f)[1] for t, f, _, _ in elements]
    total = sum(hauteurs) + sum(e[3] for e in elements)
    filet = round(zh * 0.10)
    total += filet
    if logo_img:
        total += logo_img.height + round(zh * 0.05)
    y = y0 + (zh - total) // 2

    if logo_img:
        img.alpha_composite(logo_img, (cx - logo_img.width // 2, y))
        y += logo_img.height + round(zh * 0.05)

    for (t, f, c, esp), h in zip(elements, hauteurs):
        top = d.textbbox((0, 0), t, font=f)[1]
        w = d.textlength(t, font=f)
        d.text((cx - w / 2, y - top), t, font=f, fill=hexa(c))
        y += h + esp
        if c == st["texte"] and titre and t == titre:
            # petit filet décoratif sous le titre
            fl = round(min(lw * 0.25, 220))
            yy = y + filet // 3
            d.line([(cx - fl // 2, yy), (cx - 10, yy)], fill=hexa(st["filet"]), width=2)
            d.line([(cx + 10, yy), (cx + fl // 2, yy)], fill=hexa(st["filet"]), width=2)
            d.regular_polygon((cx, yy, 5), 4, fill=hexa(st["filet"]))
            y += filet


def generer(a):
    W, H = FORMATS[a.format]
    st = dict(STYLES[a.style])
    if a.couleur_fond:
        st["fond"] = a.couleur_fond
    if a.couleur_accent:
        st["accent"] = st["filet"] = a.couleur_accent

    a_du_texte = bool(a.titre or a.sous_titre or a.mention or a.logo)
    if a.format == "bandelette":
        zone_h = round(H * 0.20) if a_du_texte else 0
    else:
        zone_h = round(H * (0.20 if H >= W else 0.22)) if a_du_texte else 0

    cadres = cadres_photos(a.format, a.photos, W, H, zone_h)
    if a.ratio:
        rl, rh = (float(v) for v in a.ratio.split(":"))
        r = rl / rh
        ajustes = []
        for (x, y, w, h) in cadres:
            if w / h > r:
                nw = round(h * r)
                ajustes.append((x + (w - nw) // 2, y, nw, h))
            else:
                nh = round(w / r)
                ajustes.append((x, y + (h - nh) // 2, w, nh))
        cadres = ajustes
    m_bas = cadres_photos(a.format, a.photos, W, H, zone_h)[0][0]
    zone = (0, H - m_bas - zone_h, W, H - m_bas)

    # Fond
    fond = Image.new("RGBA", (W, H), hexa(st["fond"]))
    if a.image_fond:
        bg = Image.open(a.image_fond).convert("RGBA")
        r = max(W / bg.width, H / bg.height)
        bg = bg.resize((round(bg.width * r), round(bg.height * r)), Image.LANCZOS)
        bg = bg.crop(((bg.width - W) // 2, (bg.height - H) // 2, (bg.width - W) // 2 + W, (bg.height - H) // 2 + H))
        fond.alpha_composite(bg)

    # Bordure fine autour de chaque cadre + texte, dessinés sur le fond
    d = ImageDraw.Draw(fond)
    b = a.bordure
    for (x, y, w, h) in cadres:
        if b:
            d.rectangle([x - b, y - b, x + w + b - 1, y + h + b - 1], outline=hexa(st["filet"]), width=b)
    if a_du_texte:
        dessiner_texte(fond, a.format, st, zone, a.titre, a.sous_titre, a.mention, a.logo)

    # Overlay : on perce les cadres photo (transparence totale)
    overlay = fond.copy()
    trou = Image.new("RGBA", (1, 1), (0, 0, 0, 0))
    for (x, y, w, h) in cadres:
        overlay.paste(trou.resize((w, h)), (x, y))

    # Aperçu : photos factices sous l'overlay
    apercu = Image.new("RGBA", (W, H), hexa(st["fond"]))
    da = ImageDraw.Draw(apercu)
    fnum = police("Jost.ttf", 48, 300)
    for i, (x, y, w, h) in enumerate(cadres, 1):
        da.rectangle([x, y, x + w - 1, y + h - 1], fill=hexa(st["factice"]))
        t = f"PHOTO {i}"
        tw = da.textlength(t, font=fnum)
        da.text((x + (w - tw) / 2, y + h / 2 - 30), t, font=fnum, fill=hexa(st["doux"]))
    apercu.alpha_composite(overlay)

    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    nom = a.nom or f"{slug(a.titre or 'template')}_{a.format}_{a.photos}p"
    overlay.save(out / f"{nom}_overlay.png", dpi=(DPI, DPI))
    fond.convert("RGB").save(out / f"{nom}_fond.png", dpi=(DPI, DPI))
    apercu.convert("RGB").save(out / f"{nom}_apercu.jpg", quality=90, dpi=(DPI, DPI))

    if a.format == "bandelette":
        # 2 bandelettes côte à côte sur un 4x6 portrait (1200x1800), coupe au centre
        planche = Image.new("RGBA", (1200, 1800), (0, 0, 0, 0))
        planche.alpha_composite(overlay, (0, 0))
        planche.alpha_composite(overlay, (600, 0))
        planche.save(out / f"{nom}_planche-4x6.png", dpi=(DPI, DPI))

    info = {
        "format": a.format,
        "taille_px": [W, H],
        "dpi": DPI,
        "taille_pouces": [round(W / DPI, 2), round(H / DPI, 2)],
        "ratio_force": a.ratio or None,
        "cadres": [
            {
                "photo": i,
                "x": x, "y": y, "largeur": w, "hauteur": h,
                "x_pct": round(100 * x / W, 2), "y_pct": round(100 * y / H, 2),
                "largeur_pct": round(100 * w / W, 2), "hauteur_pct": round(100 * h / H, 2),
                "ratio": round(w / h, 3),
            }
            for i, (x, y, w, h) in enumerate(cadres, 1)
        ],
        "style": a.style,
        "titre": a.titre, "sous_titre": a.sous_titre, "mention": a.mention,
    }
    (out / f"{nom}_cadres.json").write_text(json.dumps(info, ensure_ascii=False, indent=2), encoding="utf-8")
    return out, nom, info


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--format", choices=FORMATS, default="4x6-portrait")
    p.add_argument("--photos", type=int, choices=[1, 2, 3, 4], default=3)
    p.add_argument("--titre", default="", help="ex. « Léa & Hugo »")
    p.add_argument("--sous-titre", default="", help="ex. « 14 juin 2027 · Albi »")
    p.add_argument("--mention", default="", help="petite ligne en bas, ex. « Alexis Événementiel »")
    p.add_argument("--style", choices=STYLES, default="or-noir")
    p.add_argument("--couleur-fond", help="remplace la couleur de fond du style (#rrggbb)")
    p.add_argument("--couleur-accent", help="remplace la couleur d'accent du style (#rrggbb)")
    p.add_argument("--image-fond", help="image d'arrière-plan (recadrée pour couvrir)")
    p.add_argument("--logo", help="logo PNG (idéalement transparent) placé au-dessus du titre")
    p.add_argument("--ratio", help="force le ratio des cadres photo, ex. 3:2 (appareil photo) ou 4:3 (iPad) ; par défaut les cadres remplissent l'espace")
    p.add_argument("--bordure", type=int, default=3, help="épaisseur du filet autour des photos, 0 = aucun")
    p.add_argument("--nom", help="préfixe des fichiers générés")
    p.add_argument("--out", default="templates-photobooth")
    a = p.parse_args()
    out, nom, info = generer(a)
    print(f"Template généré dans {out}/ :")
    for f in sorted(out.glob(f"{nom}_*")):
        print("  ", f.name)
    print("Cadres photo (px) :")
    for c in info["cadres"]:
        print(f"   photo {c['photo']} : x={c['x']} y={c['y']} {c['largeur']}x{c['hauteur']} (ratio {c['ratio']})")


if __name__ == "__main__":
    main()
