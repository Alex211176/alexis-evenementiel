#!/usr/bin/env python3
"""Impression photobooth : le Mac (ou le Raspberry de la borne) fait le pont entre le web et l'imprimante branchée en USB (DNP DS620).

Toutes les 4 secondes, le programme demande au service « Best of » (Apps Script) les tirages à faire,
télécharge chaque photo, l'envoie à l'imprimante (commande lp de macOS, sans aucune fenêtre) et
répond « fait ». Le réglage (automatique / à la demande, nombre de tirages) se fait sur la télécommande.
Il garde aussi une copie locale de toutes les photos photobooth des albums où l'impression est active :
~/Pictures/Photobooth/<album>/

Lancement : double-clic sur « Impression photobooth.command » (ou python3 impression.py).
Options : --config (refaire le réglage), --essai photo.jpg (imprimer un fichier local pour tester),
          --retourner (tirages tête en bas : la photo est tournée de 180°, réglage gardé ; --retourner non pour annuler).
Python 3 seul, aucune bibliothèque à installer.
"""
import base64, getpass, json, os, re, subprocess, sys, time
from datetime import datetime
from pathlib import Path

API = "https://script.google.com/macros/s/AKfycbx4f9TCyf_5gSg3_CD9DtFMX45YSn1AqL-1Uu4kjCdcNURv4-fl-LacbxgfHDmk6XFePQ/exec"
CONF = Path.home() / ".impression-photobooth.json"
LOCAL = Path.home() / "Pictures" / "Photobooth"
JOURNAL = LOCAL / ".tirages-faits.json"   # tirages déjà imprimés : jamais deux fois, même si la réponse « fait » s'est perdue
PAUSE, SYNC = 4, 60


def dit(msg):
    print(datetime.now().strftime("%H:%M:%S"), msg, flush=True)


def appel(corps, delai=120):
    """POST JSON vers Apps Script. curl (toujours présent sur macOS) : suit la redirection de Google en GET, comme il faut."""
    r = subprocess.run(["curl", "-sS", "-L", "--max-time", str(delai), "-H", "Content-Type: text/plain",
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


def imprimer(c, fichier, n, q=None):
    if c.get("retourner"):   # sur la borne Raspberry, la DS620 sortait le 10x15 tête en bas : on tourne la photo de 180°
        t = Path(str(fichier) + ".180.jpg")
        import shutil
        if shutil.which("sips"):   # Mac
            subprocess.run(["sips", "-r", "180", str(fichier), "--out", str(t)], capture_output=True)
        else:                      # Raspberry (ImageMagick, déjà sur la borne)
            subprocess.run(["convert", str(fichier) + "[0]", "-auto-orient", "-rotate", "180", "-quality", "92", str(t)], capture_output=True)
        if t.exists():
            fichier = t
    q = q or choisir(c)
    if not q:
        raise RuntimeError("aucune DNP sur ce Mac")
    cmd = ["lp", "-d", q, "-n", str(max(1, int(n)))]
    for o in c.get("options", []):
        cmd += ["-o", o]
    r = subprocess.run(cmd + [str(fichier)], capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError((r.stderr or r.stdout).strip()[:120] or "lp a refusé")
    return r.stdout.strip()


def nom_dossier(albums, a):
    n = re.sub(r'[\/\\:*?"<>|]', " ", albums.get(a) or a).strip()
    return LOCAL / (n or a)


def telecharger(a, fid, dest):
    """Photo de l'album → fichier local (déjà là : rien à faire)."""
    if dest.exists() and dest.stat().st_size:
        return dest
    r = appel({"action": "file", "pw": CONFIG["pw"], "album": a, "fileId": fid}, delai=180)
    if not r.get("ok"):
        raise RuntimeError("téléchargement : " + str(r.get("error")))
    dest.parent.mkdir(parents=True, exist_ok=True)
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


def dossier_a_imprimer(c, q, etat, vus):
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
        if f.suffix.lower() in (".heic", ".heif", ".tif", ".tiff"):   # photo d'iPhone : en JPEG pour la DNP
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


def boucle(c):
    fait = lire_json(JOURNAL, {})
    derniere_synchro, derniere_relance, erreurs, vus = 0, 0, {}, {}
    dit(f"En route. Imprimante : {c['imprimante']}{' (' + ', '.join(dnp_files()) + ')' if c['imprimante'] == 'auto' else ''}. Laisse cette fenêtre ouverte (Ctrl+C pour arrêter).")
    while True:
        q = choisir(c)
        etat = (q + " : " + etat_imprimante(q)) if q else "❌ aucune DNP vue par le Mac : branchée et allumée ?"
        if "⏸" in etat and time.time() - derniere_relance > 60:
            derniere_relance = time.time(); [relancer_file(x) for x in (dnp_files() if c["imprimante"] == "auto" else [q])]
        try:
            dossier_a_imprimer(c, q, etat, vus)
        except Exception as e:
            dit(f"⚠️ dossier À imprimer : {e}")
        try:
            r = appel({"action": "impnext", "pw": c["pw"], "etat": etat, "imprimante": q or c["imprimante"]}, delai=60)
        except Exception as e:
            dit(f"⚠️ {e} (nouvel essai dans 10 s)"); time.sleep(10); continue
        if not r.get("ok"):
            dit(f"⚠️ serveur : {r.get('error')}"); time.sleep(10); continue
        albums = r.get("albums") or {}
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
                p = telecharger(j["a"], j["id"], nom_dossier(albums, j["a"]) / "Imprimées" / f"{datetime.now():%Hh%M%S} {propre(j.get('who') or 'photo')} {j['id'][:6]}.jpg")
                imprimer(c, p, j["n"], q)
                fait[j["j"]] = time.time(); ecrire_json(JOURNAL, fait)
                dit(f"🖨 {j['n']} tirage(s) · {j.get('who') or ''}")
                appel({"action": "impfait", "pw": c["pw"], "j": j["j"], "ok": True})
            except Exception as e:
                dit(f"⚠️ tirage en attente ({e}) · nouvel essai dans 30 s")
                erreurs[j["j"]] = time.time() + 30   # reste dans la file : repart tout seul quand l'imprimante revient
        if time.time() - derniere_synchro > SYNC and albums:
            derniere_synchro = time.time()
            if synchro(albums):
                derniere_synchro = 0   # il en reste : la suivante au prochain tour, après les tirages
        time.sleep(PAUSE)


if __name__ == "__main__":
    CONFIG = regler(force="--config" in sys.argv)
    if "--retourner" in sys.argv:
        i = sys.argv.index("--retourner"); CONFIG["retourner"] = not (len(sys.argv) > i + 1 and sys.argv[i + 1] == "non")
        ecrire_json(CONF, CONFIG); print("Retourner les tirages :", "oui" if CONFIG["retourner"] else "non")
    if "--essai" in sys.argv:
        f = sys.argv[sys.argv.index("--essai") + 1]
        print(imprimer(CONFIG, f, 1)); sys.exit(0)
    while True:
        try:
            boucle(CONFIG)
        except KeyboardInterrupt:
            print("\nArrêté."); break
        except Exception as e:   # une erreur imprévue n'arrête jamais la soirée
            dit(f"⚠️ erreur imprévue ({e}) : reprise dans 10 s"); time.sleep(10)
