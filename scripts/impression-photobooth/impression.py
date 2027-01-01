#!/usr/bin/env python3
"""Impression photobooth : le Mac (ou le Raspberry de la borne) fait le pont entre le web et l'imprimante branchée en USB (DNP DS620).

Toutes les 2 secondes environ, le programme demande au service « Best of » (Apps Script) les tirages à faire,
télécharge chaque photo, l'envoie à l'imprimante (commande lp de macOS, sans aucune fenêtre) et
répond « fait ». Le réglage (automatique / à la demande, nombre de tirages) se fait sur la télécommande.
Il garde aussi une copie locale de toutes les photos photobooth des albums où l'impression est active :
~/Pictures/Photobooth/<album>/

Lancement : double-clic sur « Impression photobooth.command » (ou python3 impression.py).
Options : --config (refaire le réglage), --essai photo.jpg (imprimer un fichier local pour tester),
          --bord ou --noir (avec --essai : cadre blanc ou noir ; tirage avec 5 mm de blanc autour, comme l'option de la galerie),
          --luminosite (tirages plus clairs, de 0 à 50, seulement sur le papier : petit menu, imprimante par imprimante),
          --retourner (tirages tête en bas : la photo est tournée de 180°, réglage gardé ; --retourner non pour annuler).
Python 3 seul, aucune bibliothèque à installer.
"""
import base64, getpass, json, os, re, subprocess, sys, tempfile, threading, time
from datetime import datetime, timedelta
from pathlib import Path

API = "https://script.google.com/macros/s/AKfycbx4f9TCyf_5gSg3_CD9DtFMX45YSn1AqL-1Uu4kjCdcNURv4-fl-LacbxgfHDmk6XFePQ/exec"
CONF = Path.home() / ".impression-photobooth.json"
LOCAL = Path.home() / "Pictures" / "Photobooth"
REGLAGES = Path.home() / ".impression-photobooth-dnp.json"   # luminosité et centrage de chaque imprimante (aussi réglables sur la télécommande)
JOURNAL = LOCAL / ".tirages-faits.json"   # tirages déjà imprimés : jamais deux fois, même si la réponse « fait » s'est perdue
PAUSE, SYNC = 1.5, 60
LUMIERE = 20 if sys.platform == "darwin" else 0   # tirages plus clairs que l'écran, +20 comme sur la borne ; le Raspberry a déjà son propre réglage dans CUPS


def note(msg):
    """Garde la ligne dans ~/Pictures/Photobooth/Journal/ : un fichier par soirée (de midi à midi). Un souci d'écriture ne gêne jamais un tirage."""
    try:
        d = LOCAL / "Journal"; d.mkdir(parents=True, exist_ok=True)
        with open(d / f"{datetime.now() - timedelta(hours=12):%Y-%m-%d} impression.txt", "a", encoding="utf-8") as f:
            f.write(f"{datetime.now():%Y-%m-%d %H:%M:%S} {msg}\n")
    except Exception:
        pass


def dit(msg):
    print(datetime.now().strftime("%H:%M:%S"), msg, flush=True)
    note(msg)


def appel(corps, delai=120):
    """POST JSON vers Apps Script. curl (toujours présent sur macOS) : suit la redirection de Google en GET, comme il faut."""
    r = subprocess.run(["curl", "-sS", "-L", "--connect-timeout", "8", "--max-time", str(delai), "-H", "Content-Type: text/plain",
                        "--data-binary", "@-", API], input=json.dumps(corps).encode(), capture_output=True)
    if r.returncode:
        raise RuntimeError("réseau : " + r.stderr.decode(errors="replace").strip()[:120])
    try:
        return json.loads(r.stdout)
    except ValueError:
        raise RuntimeError("réponse illisible du serveur")


def lire_json(p, defaut):
    try:
        return json.loads(Path(p).read_text())
    except Exception:
        return defaut


def ecrire_json(p, d):
    Path(p).parent.mkdir(parents=True, exist_ok=True)
    tmp = Path(str(p) + ".tmp"); tmp.write_text(json.dumps(d, ensure_ascii=False)); tmp.replace(p)


def imprimantes():
    r = subprocess.run(["lpstat", "-e"], capture_output=True, text=True)
    return [l.strip() for l in r.stdout.splitlines() if l.strip()]


def dnp_files():
    """Les files CUPS des DNP (DS620) du Mac, dans l'ordre de lpstat."""
    return [p for p in imprimantes() if re.search(r"ds.?620|dnp", p, re.I)]


def branchee(q):
    """La DNP de cette file est-elle branchée ? (numéro de série de l'URI usb:// retrouvé sur le bus USB du Mac)"""
    v = subprocess.run(["lpstat", "-v", q], capture_output=True, text=True).stdout
    m = re.search(r"serial=([^&\s]+)", v)
    if not m:
        return None   # pas de numéro de série dans l'URI : on ne sait pas
    usb = subprocess.run(["ioreg", "-p", "IOUSB", "-l"], capture_output=True, text=True).stdout
    return m.group(1) in usb


def choisir(c):
    """« auto » : n'importe laquelle des DNP, celle qui est branchée et prête (les deux DS620 marchent indifféremment)."""
    if c.get("imprimante") != "auto":
        return c["imprimante"]
    L = dnp_files()
    if not L:
        return ""
    for q in L:
        if branchee(q) and not etat_imprimante(q).startswith(("❌", "⏸")):
            return q
    for q in L:
        if branchee(q) is not False and not etat_imprimante(q).startswith(("❌", "⏸")):
            return q
    # branchée mais en pause : on la garde ; aucune branchée : rien, les tirages attendent la prochaine DNP (l'une ou l'autre)
    return next((q for q in L if branchee(q) is not False), "")


def etat_imprimante(q):
    """Une ligne lisible pour la télécommande : prête, en pause (ruban, papier…), tirages encore dans la file du Mac."""
    r = subprocess.run(["lpstat", "-p", q], capture_output=True, text=True)
    t = (r.stdout + r.stderr).strip()
    if not t or "Invalid destination" in t or "n'existe pas" in t:
        return "❌ imprimante introuvable : branchée et allumée ?"
    off = re.search(r"disabled|désactivée|en pause", t, re.I)
    raison = " ".join(l.strip() for l in t.splitlines()[1:] if l.strip())[:120]
    o = subprocess.run(["lpstat", "-o", q], capture_output=True, text=True).stdout.strip().splitlines()
    s = "⏸ imprimante en pause (ruban, papier ? relance-la dans Imprimantes)" if off else "🖨 prête"
    if raison and off:
        s += " · " + raison
    if o:
        s += f" · {len(o)} tirage{'s' if len(o) > 1 else ''} en cours sur le Mac"
    return s


def format_10x15(q):
    """Le format 10x15 (4x6) de la file : w288h432 avec Gutenprint (comme sur la borne Raspberry), sinon le nom du pilote DNP."""
    r = subprocess.run(["lpoptions", "-p", q, "-l"], capture_output=True, text=True).stdout
    for l in r.splitlines():
        if l.split("/")[0] in ("PageSize", "media"):
            vals = [v.lstrip("*") for v in l.split(":", 1)[-1].split()]
            if "w288h432" in vals:
                return "w288h432"
            for v in vals:
                if re.search(r"(?<![\d.])(4x6|6x4)(?![\d.])|w288h432", v, re.I) and not re.search(r"div|2x6", v, re.I):
                    return v
    return ""


def relancer_file(q):
    """Comme le watchdog de la borne Raspberry : après un changement de ruban / papier, la file repart seule (sans « Reprendre »)."""
    subprocess.run(["cupsenable", q], capture_output=True); subprocess.run(["cupsaccept", q], capture_output=True)


def regler(force=False):
    c = lire_json(CONF, {})
    if c.get("pw") and c.get("imprimante") and not force:
        return c
    print("\n=== Réglage de l'impression photobooth (une seule fois) ===\n")
    while True:
        pw = getpass.getpass("Ton mot de passe Alexis (celui de l'espace) : ").strip()
        try:
            r = appel({"action": "impnext", "pw": pw})
        except Exception as e:
            print("  Pas de connexion :", e); continue
        if r.get("ok"):
            break
        print("  Mot de passe refusé, recommence.")
    L = imprimantes()
    if not L:
        sys.exit("Aucune imprimante sur ce Mac. Branche la DNP DS620 en USB, installe son pilote, puis relance.")
    D = dnp_files()
    print("\nImprimantes du Mac :")
    print(f"  0. auto : n'importe quelle DNP branchée ({', '.join(D) or 'aucune DNP vue pour l’instant'})   ← proposée")
    for i, p in enumerate(L, 1):
        print(f"  {i}. {p}")
    ch = input("Numéro (Entrée = auto) : ").strip()
    imp = L[int(ch) - 1] if ch.isdigit() and 1 <= int(ch) <= len(L) else "auto"
    fmt = format_10x15(D[0] if imp == "auto" and D else imp)
    opts = (["PageSize=" + fmt] if fmt else []) + ["fit-to-page"]
    c = {"pw": pw, "imprimante": imp, "options": c.get("options", opts) if not force else opts, "retourner": c.get("retourner", False)}
    ecrire_json(CONF, c); os.chmod(CONF, 0o600)
    print(f"\nC'est réglé : {imp}. (Réglages gardés dans {CONF})\n")
    return c


def taille_jpeg(b):
    """(largeur, hauteur, composantes) lues dans l'en-tête d'un JPEG ; None si ce n'en est pas un."""
    if b[:2] != b"\xff\xd8":
        return None
    i = 2
    while i + 9 < len(b):
        if b[i] != 0xFF:
            i += 1; continue
        m = b[i + 1]
        if m == 0xFF:
            i += 1; continue
        if m == 0x01 or 0xD0 <= m <= 0xD9:
            i += 2; continue
        if 0xC0 <= m <= 0xCF and m not in (0xC4, 0xC8, 0xCC):
            return int.from_bytes(b[i + 7:i + 9], "big"), int.from_bytes(b[i + 5:i + 7], "big"), b[i + 9]
        i += 2 + int.from_bytes(b[i + 2:i + 4], "big")
    return None


def coupe_bandes(q):
    """Ce que sait faire l'imprimante pour deux bandes 2x6 sur une feuille 10x15 : (options lp, page du pilote en points).
    Pilote DNP : Cutter=2Inch, page couchée un peu plus grande que le papier. Gutenprint (Raspberry) : format « -div2 ». Sinon : pas de coupe."""
    r = subprocess.run(["lpoptions", "-p", q, "-l"], capture_output=True, text=True).stdout
    vals = {l.split("/")[0]: [v.lstrip("*") for v in l.split(":", 1)[-1].split()] for l in r.splitlines()}
    page = (442.56, 297.6) if "dnp6x4" in vals.get("PageSize", []) else (288, 432)
    if "2Inch" in vals.get("Cutter", []):
        return ["Cutter=2Inch"], page
    if "w288h432-div2" in vals.get("PageSize", []):
        return ["PageSize=w288h432-div2"], page
    return [], page


BORD = 14.2   # bord blanc des tirages d'art : 5 mm, en points
# Recentrage du bord blanc au départ, par imprimante (numéro de série) : (d, h) en mm, vers la droite et vers le haut de la feuille tenue debout.
DECALAGES = {"DS6C84014150": (-0.3, 0)}   # mesuré le 29/12/2026 : 5,3 mm à gauche, 4,7 mm à droite
CLES = {}   # file CUPS → numéro de série


def cle_dnp(q):
    """Le numéro de série de l'imprimante de cette file (à défaut, le nom de la file). Sur la borne, la file CUPS a ses propres
    corrections : la même imprimante y garde un réglage à part."""
    if q not in CLES:
        v = subprocess.run(["lpstat", "-v", q], capture_output=True, text=True).stdout
        m = re.search(r"serial=([^&\s]+)", v)
        k = re.sub(r"[^\w.-]", "", m.group(1) if m else q)[:50] + ("" if sys.platform == "darwin" else "@borne")
        if not v:
            return k
        CLES[q] = k
    return CLES[q]


def borne_(v, a, b, defaut):
    try:
        v = float(v)
        return max(a, min(b, v)) if v == v else defaut
    except (TypeError, ValueError):
        return defaut


def reglage(k):
    """{lum, d, h, le} de cette imprimante. le : moment du dernier changement (0 = valeurs de départ), le plus récent gagne."""
    r = lire_json(REGLAGES, {}); r = r.get(k) if isinstance(r, dict) else None; r = r if isinstance(r, dict) else {}
    d, h = DECALAGES.get(k.split("@")[0], (0, 0)) if "@" not in k else (0, 0)
    return {"lum": int(borne_(r.get("lum"), 0, 50, LUMIERE)), "d": borne_(r.get("d"), -3, 3, d), "h": borne_(r.get("h"), -3, 3, h), "le": int(borne_(r.get("le"), 0, 9e15, 0))}


def garder_reglages(neufs):
    """Réglages venus de la télécommande : gardés sur l'ordinateur, donc valables aussi sans Internet."""
    if not isinstance(neufs, dict):
        return
    t = lire_json(REGLAGES, {}); t = t if isinstance(t, dict) else {}; change = []
    for k, v in neufs.items():
        if isinstance(v, dict) and borne_(v.get("le"), 0, 9e15, 0) > reglage(k)["le"]:
            t[k] = {x: v.get(x) for x in ("lum", "d", "h", "le")}; change += [k]
    if change:
        ecrire_json(REGLAGES, t)
        dit("🎚 réglages reçus : " + ", ".join(f"{k} luminosité +{reglage(k)['lum']}" for k in change))


def planche(fichier, page=(288, 432), bord=False, decal=(0, 0), reperes=""):
    """Bande 2x6 : feuille 10x15 avec deux bandes identiques côte à côte. Carré : entier au milieu de la feuille
    (le pilote DNP remplit le 10x15 et couperait les bords). Renvoie (PDF, bande ?), ou None pour un 10x15 ordinaire.
    page : taille de la page du pilote en points (couchée ou debout) ; ce qui dépasse 4x6 pouces tombe hors du papier.
    bord : 1 = photo ordinaire ou carrée avec 5 mm de blanc autour, 2 = pareil en noir (la feuille entière est noire sous la photo) (bouts à peine coupés en 3:2, photo entière pour les autres formats).
    decal : recentrage du bord blanc en mm (voir DECALAGES). reperes : tirage d'essai, HAUT / GAUCHE / DROITE / BAS écrits sur la photo, et cette ligne.
    Le JPEG est posé tel quel dans un PDF, sans perte et sans bibliothèque."""
    b = Path(fichier).read_bytes(); t = taille_jpeg(b)
    if not t or not t[1] or t[2] not in (1, 3):
        return None
    l, h, k = t; r = l / h; couchee = page[0] > page[1]
    P, G = sorted(page)   # petit et grand côté de la page
    bande = 1 / r > 2.5 or r > 2.5
    if bande:
        if r > 1:
            return None   # bande couchée : le photobooth n'en fait pas
        large = 144 if P <= 288 else 150   # pilote DNP : un peu plus large que 2 pouces, pour ne pas laisser de liseré blanc
        haut = large / r; dessin = ""
        for i in (0, 1):   # une bande par moitié de feuille, centrée sur sa moitié visible, sans déborder sur l'autre
            c = P / 2 + (i * 2 - 1) * 72; x, y = c - large / 2, (G - haut) / 2; m = i * P / 2
            zone = f"0 {m:.3f} {G:.3f} {P / 2:.3f}" if couchee else f"{m:.3f} 0 {P / 2:.3f} {G:.3f}"
            pose = f"0 {large:.3f} {-haut:.3f} 0 {y + haut:.3f} {x:.3f}" if couchee else f"{large:.3f} 0 0 {haut:.3f} {x:.3f} {y:.3f}"
            dessin += f"q {zone} re W n {pose} cm /P Do Q\n"
    elif bord:
        tourne = (l > h) != couchee and l != h   # photo debout sur page couchée (ou l'inverse) : tournée d'un quart de tour
        W, H = (h, l) if tourne else (l, h)
        bw, bh = (432 - 2 * BORD, 288 - 2 * BORD) if couchee else (288 - 2 * BORD, 432 - 2 * BORD)
        petit, grand = sorted((bw / W, bh / H)); z = grand if reperes or grand / petit < 1.06 else petit   # tirage d'essai : cadre toujours rempli, pour mesurer les quatre bords
        d, m = (v * 72 / 25.4 for v in decal); dx, dy = (-m, d) if couchee else (d, m)   # page couchée : le haut de la feuille debout est à gauche
        w, g = W * z, H * z; vw, vh = min(w, bw), min(g, bh); x, y = (page[0] - w) / 2 + dx, (page[1] - g) / 2 + dy
        pose = f"0 {g:.3f} {-w:.3f} 0 {x + w:.3f} {y:.3f}" if tourne else f"{w:.3f} 0 0 {g:.3f} {x:.3f} {y:.3f}"
        fond = f"q 0 g 0 0 {page[0]:.3f} {page[1]:.3f} re f Q\n" if bord == 2 else ""
        dessin = fond + f"q {(page[0] - vw) / 2 + dx:.3f} {(page[1] - vh) / 2 + dy:.3f} {vw:.3f} {vh:.3f} re W n {pose} cm /P Do Q\n"
    elif .95 < r < 1.05:   # carré : 4 pouces de côté, centré
        z = 288 / max(l, h); w, g = l * z, h * z
        dessin = f"q {w:.3f} 0 0 {g:.3f} {(page[0] - w) / 2:.3f} {(page[1] - g) / 2:.3f} cm /P Do Q\n"
    else:
        return None
    if reperes:   # écrits dans le sens de la feuille tenue debout, même si la photo est couchée
        dessin += f"q 0 1 -1 0 {page[0]:.3f} 0 cm\n" if couchee else "q\n"
        for mot, x, y, c in (("HAUT", P / 2, G - 50, 14), ("BAS", P / 2, 40, 14), ("GAUCHE", 65, G / 2, 14), ("DROITE", P - 65, G / 2, 14), (reperes, P / 2, 70, 8)):
            lg = len(mot) * c * .62 + 8
            dessin += f"0 g {x - lg / 2:.2f} {y - 5:.2f} {lg:.2f} {c + 8} re f 1 g BT /F {c} Tf {x - lg / 2 + 4:.2f} {y:.2f} Td ({re.sub(r'[()]', '', mot)}) Tj ET\n"
        dessin += "Q\n"
    dessin = dessin.encode("cp1252", "replace")
    objs = [b"<</Type/Catalog/Pages 2 0 R>>", b"<</Type/Pages/Kids[3 0 R]/Count 1>>",
            b"<</Type/Page/Parent 2 0 R/MediaBox[0 0 %.2f %.2f]/Resources<</XObject<</P 5 0 R>>/Font<</F<</Type/Font/Subtype/Type1/BaseFont/Courier-Bold/Encoding/WinAnsiEncoding>>>>>>/Contents 4 0 R>>" % page,
            b"<</Length %d>>stream\n" % len(dessin) + dessin + b"endstream",
            b"<</Type/XObject/Subtype/Image/Width %d/Height %d/BitsPerComponent 8/ColorSpace/%s/Filter/DCTDecode/Length %d>>stream\n"
            % (l, h, b"DeviceGray" if k == 1 else b"DeviceRGB", len(b)) + b + b"\nendstream"]
    out, pos = b"%PDF-1.4\n", []
    for i, o in enumerate(objs, 1):
        pos.append(len(out)); out += b"%d 0 obj\n" % i + o + b"\nendobj\n"
    x = len(out)
    out += b"xref\n0 6\n0000000000 65535 f \n" + b"".join(b"%010d 00000 n \n" % p for p in pos) + b"trailer<</Size 6/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF\n" % x
    d = Path(tempfile.gettempdir()) / ("planche-" + Path(fichier).stem[:80] + ".pdf"); d.write_bytes(out)
    return d, bande


def en_jpeg(fichier):
    """PNG → JPEG : la mise en planche ne sait poser que du JPEG."""
    import shutil
    if Path(fichier).read_bytes()[:2] == b"\xff\xd8":
        return fichier
    t = Path(str(fichier) + ".conv.jpg")
    cmd = ["sips", "-s", "format", "jpeg", str(fichier), "--out", str(t)] if shutil.which("sips") else ["convert", str(fichier) + "[0]", "-quality", "95", str(t)]
    subprocess.run(cmd, capture_output=True)
    return t if t.exists() else fichier


# CoreImage, fourni avec macOS : éclaircit les tons moyens sans toucher au noir ni au blanc
ECLAIRCIR = """ObjC.import('CoreImage'); ObjC.import('AppKit');
function run(a) {
  const im = $.CIImage.imageWithContentsOfURLOptions($.NSURL.fileURLWithPath(a[0]), $({ CIImageApplyOrientationProperty: true, kCIImageApplyOrientationProperty: true }));
  const f = $.CIFilter.filterWithName('CIGammaAdjust'); f.setDefaults;
  f.setValueForKey(im, 'inputImage'); f.setValueForKey($(1 / parseFloat(a[2])), 'inputPower');
  const cs = $.NSColorSpace.sRGBColorSpace.CGColorSpace;
  const d = $.CIContext.context.JPEGRepresentationOfImageColorSpaceOptions(f.valueForKey('outputImage'), cs, $({ kCGImageDestinationLossyCompressionQuality: 0.95 }));
  if (!d.writeToFileAtomically(a[1], true)) throw new Error('écriture');
}"""


def a_redresser(fichier):
    """JPEG dont le sens n'est écrit que dans l'EXIF (photo d'iPhone) : la mise en planche ne le lit pas, il faut tourner les pixels."""
    with open(fichier, "rb") as f:
        b = f.read(200000)
    i = b.find(b"Exif\0\0")
    if b[:2] != b"\xff\xd8" or i < 0:
        return False
    t = b[i + 6:]; e = "little" if t[:2] == b"II" else "big"; d = int.from_bytes(t[4:8], e)
    for k in range(d + 2, d + 2 + 12 * int.from_bytes(t[d:d + 2], e), 12):
        if int.from_bytes(t[k:k + 2], e) == 0x112:
            return 2 <= int.from_bytes(t[k + 8:k + 10], e) <= 8
    return False


def eclaircir(fichier, n):
    """Copie plus claire et remise dans le bon sens, pour le papier seulement (l'original n'est jamais modifié). En cas de souci, la photo part telle quelle."""
    import shutil
    if not n and not a_redresser(fichier):
        return fichier
    t, g = Path(tempfile.gettempdir()) / f"clair-{n}-{Path(fichier).stem[:80]}.jpg", f"{1 + n / 100:.2f}"
    t.unlink(missing_ok=True)
    cmd = ["osascript", "-l", "JavaScript", "-e", ECLAIRCIR, str(Path(fichier).resolve()), str(t), g] if shutil.which("osascript") \
        else ["convert", str(fichier) + "[0]", "-auto-orient", "-gamma", g, "-quality", "95", str(t)]
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=20)
        if t.exists() and taille_jpeg(t.read_bytes()):
            return t
        dit(f"⚠️ luminosité non appliquée ({r.stderr.strip()[:120]})")
    except Exception as e:
        dit(f"⚠️ luminosité non appliquée ({e})")
    return fichier


def menu_luminosite():
    c = lire_json(CONF, {})
    if not c.get("pw"):
        sys.exit("Lance d'abord « Impression photobooth.command » une fois.")
    L = dnp_files()
    if not L:
        sys.exit("Aucune DNP installée sur cet ordinateur.")
    print("\nSeul le papier change : la galerie et l'écran gardent les photos telles quelles. (Aussi sur la télécommande, carte 🖨.)\n")
    for i, q in enumerate(L, 1):
        print(f"  {i}. {cle_dnp(q)} : luminosité +{reglage(cle_dnp(q))['lum']}{'   ← branchée' if branchee(q) else ''}")
    ch = input("\nQuelle imprimante ? (Entrée = " + ("la seule" if len(L) == 1 else "celle qui est branchée") + ") : ").strip()
    q = L[int(ch) - 1] if ch.isdigit() and 1 <= int(ch) <= len(L) else L[0] if len(L) == 1 else choisir({"imprimante": "auto"})
    if not q:
        sys.exit("Aucune DNP branchée : relance et donne son numéro.")
    k = cle_dnp(q); r = reglage(k)
    ch = input(f"Luminosité de {k}, de 0 (comme l'écran) à 50, maintenant +{r['lum']} (Entrée = ne rien changer) : ").strip().lstrip("+")
    if ch.isdigit():
        r.update(lum=min(50, int(ch)), le=int(time.time() * 1000)); t = lire_json(REGLAGES, {}); t[k] = r; ecrire_json(REGLAGES, t)
    print(f"\nC'est réglé : +{reglage(k)['lum']}, dès le prochain tirage.")
    f = input("\nPour un essai papier, glisse une photo ici puis Entrée (Entrée seule = terminer) : ").strip()
    if f:
        import shlex
        print(imprimer(c, shlex.split(f)[0], 1, q))


def etat_dnp():
    """Toutes les DNP installées, leur réglage, et si elles sont branchées (pour la télécommande)."""
    return {cle_dnp(q): {**reglage(cle_dnp(q)), "br": branchee(q) is not False} for q in dnp_files()}


def tirage_essai(c, k):
    """Demandé sur la télécommande : la dernière photo imprimée ressort avec bord blanc et repères, sur cette imprimante. Renvoie le réglage utilisé."""
    q = next((x for x in dnp_files() if cle_dnp(x) == k), "")
    if not q or branchee(q) is False:
        raise RuntimeError("cette DNP n'est pas branchée")
    e = etat_imprimante(q)
    if e.startswith(("❌", "⏸")):
        raise RuntimeError(e)
    for f in sorted(LOCAL.glob("*/Imprimées/*.jpg"), key=lambda f: f.stat().st_mtime, reverse=True)[:60]:
        t = taille_jpeg(f.read_bytes())
        if t and t[1] and .5 < t[0] / t[1] < 2:   # pas une bande
            r = reglage(k); imprimer(c, f, 1, q, True, f"{k} luminosité +{r['lum']}")
            return r
    raise RuntimeError("aucune photo déjà imprimée sur cet ordinateur")


def imprimer(c, fichier, n, q=None, bord=False, reperes=""):
    q = q or choisir(c)
    if not q:
        raise RuntimeError("aucune DNP sur ce Mac")
    reg = reglage(cle_dnp(q))
    fichier = eclaircir(fichier, reg["lum"])
    if c.get("retourner"):   # sur la borne Raspberry, la DS620 sortait le 10x15 tête en bas : on tourne la photo de 180°
        t = Path(str(fichier) + ".180.jpg")
        import shutil
        if shutil.which("sips"):   # Mac
            subprocess.run(["sips", "-r", "180", str(fichier), "--out", str(t)], capture_output=True)
        else:                      # Raspberry (ImageMagick, déjà sur la borne)
            subprocess.run(["convert", str(fichier) + "[0]", "-auto-orient", "-rotate", "180", "-quality", "92", str(t)], capture_output=True)
        if t.exists():
            fichier = t
    n, opts, coupe = max(1, int(n)), list(c.get("options", [])), []
    try:
        if bord:
            fichier = en_jpeg(fichier)
        coupe, page = coupe_bandes(q); pl = planche(fichier, page, bord, (reg["d"], reg["h"]), reperes)
    except Exception as e:   # au pire, la photo part telle quelle
        dit(f"⚠️ mise en planche impossible ({e})"); pl = None
    if pl:
        fichier, bande = pl
        if bande:   # une feuille = deux bandes ; la coupe ne vaut que pour ce tirage
            n = (n + 1) // 2
            if any(o.startswith("PageSize=") for o in coupe):
                opts = [o for o in opts if not o.startswith("PageSize=")]
            opts += coupe
    cmd = ["lp", "-d", q, "-n", str(n)]
    for o in opts:
        cmd += ["-o", o]
    r = subprocess.run(cmd + [str(fichier)], capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError((r.stderr or r.stdout).strip()[:120] or "lp a refusé")
    note(f"   file macOS : {r.stdout.strip()} · {n} feuille(s) · {q} · {Path(str(fichier)).name}")   # pour compter les feuilles demandées après la soirée
    return r.stdout.strip()


def nom_dossier(albums, a):
    n = re.sub(r'[\/\\:*?"<>|]', " ", albums.get(a) or a).strip()
    return LOCAL / (n or a)


def cle_photo(nom):
    """« photobooth-1766912345678.jpg » → « p1766912345678 » : la même photo, reçue par AirDrop ou par Internet."""
    m = re.search(r"photobooth-(\d{13})", nom or "")
    return "p" + m.group(1) if m else ""


def depuis(nom):
    """« · 14 s après la photo » : le délai réel, lisible dans la fenêtre (l'heure de la photo est dans le nom du fichier)."""
    k = cle_photo(nom); s = time.time() - int(k[1:]) / 1000 if k else -1
    return f" · {s:.0f} s après la photo" if 0 <= s < 3600 else ""


NOMS = {}   # id de la photo → son nom dans l'album (donné par le téléchargement)


def direct(fid, taille):
    """La photo prise directement chez Google (album public par son lien), sans passer par Apps Script : 1 s au lieu de 4.
    Gardée seulement si c'est exactement le fichier envoyé (même taille) ; sinon None, et on passe par le service."""
    try:
        r = subprocess.run(["curl", "-sS", "-L", "--connect-timeout", "3", "--max-time", "8",
                            f"https://drive.usercontent.google.com/download?id={fid}&export=download"], capture_output=True)
        return r.stdout if not r.returncode and taille and len(r.stdout) == taille else None
    except Exception:
        return None


def telecharger(a, fid, dest, nom="", taille=0):
    """Photo de l'album → fichier local (déjà là : rien à faire). nom, taille : donnés avec le tirage, ils permettent la prise directe."""
    if dest.exists() and dest.stat().st_size:
        return dest
    b = direct(fid, taille) if nom and taille else None
    if b:
        dest.parent.mkdir(parents=True, exist_ok=True); NOMS[fid] = nom
        tmp = dest.with_suffix(".part"); tmp.write_bytes(b); tmp.replace(dest)
        return dest
    r = appel({"action": "file", "pw": CONFIG["pw"], "album": a, "fileId": fid}, delai=60)
    if not r.get("ok"):
        raise RuntimeError("téléchargement : " + str(r.get("error")))
    dest.parent.mkdir(parents=True, exist_ok=True)
    NOMS[fid] = str(r.get("name") or "")
    tmp = dest.with_suffix(".part"); tmp.write_bytes(base64.b64decode(r["b64"])); tmp.replace(dest)
    return dest


def propre(nom):
    return re.sub(r'[\/\\:*?"<>|]', " ", nom).strip()[:150] or "photo.jpg"


def synchro(albums):
    """Copie locale des photos photobooth des albums où l'impression est active : une photo par passage, pour ne jamais
    retarder les tirages quand le débit est faible. Renvoie True s'il en reste à copier."""
    for a in albums:
        try:
            r = appel({"action": "impliste", "pw": CONFIG["pw"], "album": a})
            if not r.get("ok"):
                continue
            d = nom_dossier(albums, a); vus = lire_json(d / ".ids.json", {})
            neufs = [f for f in r["files"] if f["id"] not in vus]
            for f in neufs[:1]:
                p = d / propre(f["name"])
                telecharger(a, f["id"], p); vus[f["id"]] = p.name
                ecrire_json(d / ".ids.json", vus)
            if neufs:
                dit(f"💾 photo copiée dans {d}" + (f" (encore {len(neufs) - 1})" if len(neufs) > 1 else ""))
            if len(neufs) > 1:
                return True
        except Exception as e:
            dit(f"⚠️ copie locale : {e}")
    return False


A_IMPRIMER = Path.home() / "Desktop" / "À imprimer"   # sans réseau : AirDrop → glisser ici → sort sur la DNP branchée
IMAGES = {".jpg", ".jpeg", ".png", ".heic", ".heif", ".tif", ".tiff"}


def dossier_a_imprimer(c, q, etat, vus, fait):
    """Chaque photo déposée dans « À imprimer » (Bureau) sort en 1 tirage puis part dans « À imprimer/Imprimées ».
    Marche sans Internet. Une photo encore en cours de copie (taille qui bouge) attend le tour suivant."""
    A_IMPRIMER.mkdir(exist_ok=True); fini = A_IMPRIMER / "Imprimées"; fini.mkdir(exist_ok=True)
    for f in sorted(A_IMPRIMER.iterdir()):
        if not f.is_file() or f.suffix.lower() not in IMAGES or f.name.startswith("."):
            continue
        t = (f.stat().st_size, f.stat().st_mtime)
        if vus.get(f.name) != t:
            vus[f.name] = t; continue          # nouvelle ou encore en copie : on la reprend au tour suivant
        if not q or "❌" in etat or "⏸" in etat:
            return                             # pas d'imprimante prête : les photos attendent dans le dossier
        src = f
        if f.suffix.lower() in (".heic", ".heif", ".tif", ".tiff", ".png"):   # photo d'iPhone, capture : en JPEG pour la DNP
            src = fini / (f.stem + ".jpg")
            subprocess.run(["sips", "-s", "format", "jpeg", str(f), "--out", str(src)], capture_output=True)
            if not src.exists():
                dit(f"⚠️ {f.name} : conversion impossible, laissée dans le dossier"); vus[f.name] = None; continue
        try:
            imprimer(c, src, 1, q)
        except Exception as e:
            dit(f"⚠️ {f.name} : {e}"); continue
        f.rename(fini / f"{datetime.now():%Hh%M%S} {f.name}"); vus.pop(f.name, None)
        dit(f"🖨 1 tirage · {f.name} (dossier À imprimer)")
        k = cle_photo(f.name)
        if k and k not in fait:   # quand Internet revient, le tirage automatique de cette photo ne ressort pas une 2e fois
            fait[k] = time.time(); ecrire_json(JOURNAL, fait)


ALBUMS = {}   # albums où l'impression est active, tenus à jour par la boucle des tirages


def copies_locales():
    """Copie locale dans un fil à part : elle ne retarde plus jamais un tirage."""
    while True:
        reste = False
        try:
            reste = bool(ALBUMS) and synchro(dict(ALBUMS))
        except Exception as e:
            dit(f"⚠️ copie locale : {e}")
        time.sleep(5 if reste else SYNC)


def boucle(c):
    fait = lire_json(JOURNAL, {})
    derniere_relance, erreurs, vus, dnp, dnp_le, essai = 0, {}, {}, {}, 0, {}
    dit(f"En route. Imprimante : {c['imprimante']}{' (' + ', '.join(dnp_files()) + ')' if c['imprimante'] == 'auto' else ''}. Laisse cette fenêtre ouverte (Ctrl+C pour arrêter).")
    while True:
        q = choisir(c)
        etat = (q + " : " + etat_imprimante(q)) if q else "❌ aucune DNP vue par le Mac : branchée et allumée ?"
        if "⏸" in etat and time.time() - derniere_relance > 60:
            derniere_relance = time.time(); [relancer_file(x) for x in (dnp_files() if c["imprimante"] == "auto" else [q])]
        try:
            dossier_a_imprimer(c, q, etat, vus, fait)
        except Exception as e:
            dit(f"⚠️ dossier À imprimer : {e}")
        if time.time() - dnp_le > 5:
            try:
                dnp, dnp_le = etat_dnp(), time.time()
            except Exception as e:
                dit(f"⚠️ état des DNP : {e}")
        try:
            r = appel({"action": "impnext", "pw": c["pw"], "etat": etat, "imprimante": q or c["imprimante"], "bord": 2, "dnp": dnp, **({"essai": essai} if essai else {})}, delai=20)
        except Exception as e:
            dit(f"⚠️ {e} (nouvel essai dans 3 s ; le dossier « À imprimer » marche sans Internet)"); time.sleep(3); continue
        if not r.get("ok"):
            dit(f"⚠️ serveur : {r.get('error')}"); time.sleep(10); continue
        try:   # réglages et tirage d'essai de la télécommande : un souci ici ne bloque jamais les tirages
            garder_reglages(r.get("reg"))
            x = r.get("essai") or {}
            if x.get("id") and x["id"] != essai.get("id"):
                essai = {"id": x["id"], "k": x["k"]}
                try:
                    u = tirage_essai(c, x["k"]); essai.update(ok=True, lum=u["lum"], d=u["d"], h=u["h"]); dit(f"🎚 tirage d'essai · {x['k']}")
                except Exception as e:
                    essai.update(ok=False, err=str(e)[:120]); dit(f"⚠️ tirage d'essai : {e}")
                dnp_le = 0
        except Exception as e:
            dit(f"⚠️ réglages : {e}")
        albums = r.get("albums") or {}
        ALBUMS.clear(); ALBUMS.update(albums)
        for j in r.get("q", []):
            if j["j"] in fait:   # déjà imprimé : la réponse s'était perdue
                try:
                    appel({"action": "impfait", "pw": c["pw"], "j": j["j"], "ok": True})
                except Exception as e:
                    dit(f"⚠️ {e} (tirage déjà sorti, réponse renvoyée plus tard)")
                continue
            if time.time() < erreurs.get(j["j"], 0):
                continue
            try:
                if "❌" in etat or "⏸" in etat:
                    raise RuntimeError(etat)
                p = telecharger(j["a"], j["id"], nom_dossier(albums, j["a"]) / "Imprimées" / f"{datetime.now():%Hh%M%S} {propre(j.get('who') or 'photo')} {j['id'][:6]}.jpg", str(j.get("nom") or ""), int(j.get("t") or 0))
                k = cle_photo(NOMS.get(j["id"])); deja = fait.get(k) if k else None
                if deja and deja != "file" and not str(j.get("who") or "").endswith("(galerie)"):
                    dit(f"✓ {j.get('who') or ''} : déjà sortie par le dossier À imprimer, pas de 2e tirage")
                else:
                    imprimer(c, p, j["n"], q, int(j.get("b") or 0))
                    dit(f"🖨 {j['n']} tirage(s) · {j.get('who') or ''}{depuis(NOMS.get(j['id']))}")
                if k:
                    fait[k] = "file"   # une nouvelle demande pour la même photo sortira normalement
                fait[j["j"]] = time.time(); ecrire_json(JOURNAL, fait)
                appel({"action": "impfait", "pw": c["pw"], "j": j["j"], "ok": True})
            except Exception as e:
                dit(f"⚠️ tirage en attente ({e}) · nouvel essai dans 30 s")
                erreurs[j["j"]] = time.time() + 30   # reste dans la file : repart tout seul quand l'imprimante revient
        time.sleep(PAUSE)


if __name__ == "__main__":
    if "--luminosite" in sys.argv:
        menu_luminosite()
        sys.exit(0)
    CONFIG = regler(force="--config" in sys.argv)
    if "--retourner" in sys.argv:
        i = sys.argv.index("--retourner"); CONFIG["retourner"] = not (len(sys.argv) > i + 1 and sys.argv[i + 1] == "non")
        ecrire_json(CONF, CONFIG); print("Retourner les tirages :", "oui" if CONFIG["retourner"] else "non")
    if "--essai" in sys.argv:
        f = sys.argv[sys.argv.index("--essai") + 1]
        print(imprimer(CONFIG, f, 1, bord=2 if "--noir" in sys.argv else int("--bord" in sys.argv))); sys.exit(0)
    threading.Thread(target=copies_locales, daemon=True).start()
    while True:
        try:
            boucle(CONFIG)
        except KeyboardInterrupt:
            print("\nArrêté."); break
        except Exception as e:   # une erreur imprévue n'arrête jamais la soirée
            dit(f"⚠️ erreur imprévue ({e}) : reprise dans 10 s"); time.sleep(10)
