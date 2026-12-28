#!/usr/bin/env python3
"""Essai de la galerie et de l'éditeur sur ce Mac, sans toucher à l'album en ligne.

La page est servie telle quelle, mais Google Drive et le script Google sont remplacés par un
faux Drive : un dossier local de COPIES de photos. Rien n'est envoyé sur internet.

  python3 essai-editeur.py <dossier docs> <dossier de l'essai> [--port 8791] [--wifi] [--ancien]

--wifi   : ouvre aussi l'essai aux appareils du même réseau (iPhone), avec un lien secret.
--ouvrir : ouvre la page dans le navigateur.
--ancien : imite le script Google actuellement en ligne (avant la correction des photos privées).
"""
import argparse, base64, io, json, mimetypes, os, re, secrets, shutil, socket, threading, time, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlsplit

A = argparse.ArgumentParser(); A.add_argument("docs"); A.add_argument("essai"); A.add_argument("--port", type=int, default=8791)
A.add_argument("--wifi", action="store_true"); A.add_argument("--ouvrir", action="store_true"); A.add_argument("--ancien", action="store_true"); A.add_argument("--ferme", action="store_true"); A = A.parse_args()
DOCS, SRC, TRAV = os.path.realpath(A.docs), os.path.join(A.essai, "photos"), os.path.join(A.essai, "_travail")
ROOT, HIST, BEST = "ALBUM_ESSAI_01", "DOSSIER_historique", "DOSSIER_bestof"
SECRET, V, PANNE, LOG = secrets.token_urlsafe(9), threading.RLock(), {"n": 0, "type": "", "sur": "save"}, []
E = {}


def zero():
    """repart des copies d'origine ; seul le dossier _travail de l'essai est vidé"""
    global E; LOG.clear(); PANNE.update(n=0)
    shutil.rmtree(TRAV, ignore_errors=True); os.makedirs(TRAV)
    E = {"n": 0, "d": {}, "f": {}, "best": [], "j": []}
    for i, nom in enumerate(sorted(d for d in os.listdir(SRC) if os.path.isdir(os.path.join(SRC, d)))):
        k = "DOSSIER_%06d" % i; E["d"][k] = nom
        prives = os.path.join(SRC, nom, "_privees.txt"); prives = open(prives).read().split("\n") if os.path.exists(prives) else []
        for f in sorted(os.listdir(os.path.join(SRC, nom))):
            if f.startswith((".", "_")): continue
            ajoute(k, f, os.path.join(SRC, nom, f), json.dumps({"prive": True}) if f in prives else "")
    E["d"][HIST] = "_historique"; garde()


def garde():
    t = os.path.join(TRAV, "etat.tmp"); json.dump(E, open(t, "w")); os.replace(t, os.path.join(TRAV, "etat.json"))


def dims(chemin):
    try:
        from PIL import Image
        with Image.open(chemin) as m: w, h = m.size; o = m.getexif().get(274, 1)
        return {"width": w, "height": h, "rotation": {3: 2, 6: 1, 8: 3}.get(o, 0)}
    except Exception: return {"width": 6000, "height": 4000}


def ajoute(dossier, nom, chemin, desc):
    E["n"] += 1; i = "photo_essai_%06d" % E["n"]
    E["f"][i] = {"nom": nom, "d": dossier, "c": chemin, "desc": desc, "le": time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime()), "dims": dims(chemin), "v": 1}
    return i


def fiche(i):
    f = E["f"][i]; raw = f["nom"].lower().endswith((".cr3", ".cr2"))
    return {"id": i, "name": f["nom"], "mimeType": "image/x-canon-cr3" if raw else "image/jpeg", "version": str(f["v"]), "createdTime": f["le"], "description": f["desc"],
            "imageMediaMetadata": f["dims"], "hasThumbnail": True, "size": str(os.path.getsize(f["c"]))}


def js(t):
    try: return json.loads(t or "{}") or {}
    except Exception: return {}


def remplace(i, chemin, info):
    f = E["f"][i]; avant, d, nom = f["desc"], f["d"], f["nom"]; g = {} if A.ancien else {k: v for k, v in js(avant).items() if k not in ("retouche", "par", "role", "le", "ops", "precedent", "recette")}
    n = ajoute(d, nom, chemin, json.dumps({**g, "retouche": True, "precedent": i, **info}))
    h = {"name": nom, "folder": d, "remplaceePar": n, "le": info["le"]}
    if not A.ancien: h["avant"] = avant
    f.update(d=HIST, nom=info["le"] + " — " + nom, desc=json.dumps(h)); E["best"] = [n if b == i else b for b in E["best"]]
    return n


RAWD = re.compile(r"n[ée]gatif|raw|cr[23w]?\b", re.I)
GED = "Retouches des invités"
def api(q):
    a, le = q.get("action"), time.strftime("%Y-%m-%d %Hh%Mm%S"); F = E["f"]; i = str(q.get("fileId", "")); etat = {"favs": E["best"], "bw": [], "bestId": BEST}
    role = "couple" if str(q.get("pw", "")).lower().startswith("client") else "admin"; who = q.get("who") or "Alexis"
    if a not in ("login", "history", "setprive", "save", "restore", "delete", "toggle", "gedit", "raws", "rawth", "part", "head", "file", "histth"): return {"ok": False, "error": "absent de l'essai"}
    if a == "login": return {"ok": True, "role": role, "hasCouplePw": True, "coupleEdit": True, "guestEdit": False, "settings": {}, **etat}
    if a in ("raws", "rawth", "part") and not A.ferme: return {"ok": True, "dir": None}
    if a == "raws":
        k = next((k for k, n in E["d"].items() if RAWD.search(n)), None); L = [fiche(j) for j, f in F.items() if f["d"] == k]
        return {"ok": True, "dir": k and {"id": k, "name": E["d"][k], "desc": ""}, "files": [x for x in L if "14.28.28" not in x["name"]], "rej": [x for x in L if "14.28.28" in x["name"]], "th": []}
    if a == "rawth":   # l'essai n'a pas d'aperçus rangés : la page doit alors les extraire du négatif
        return {"ok": True, "items": [{"id": x, "error": "absent"} for x in q["ids"]]}
    if a == "file": return {"ok": True, "name": F[i]["nom"], "b64": base64.b64encode(open(F[i]["c"], "rb").read()).decode()}
    if a == "part":
        b = open(F[i]["c"], "rb").read(); o = int(q["off"]); return {"ok": True, "total": len(b), "b64": base64.b64encode(b[o:o + int(q["n"])]).decode()}
    if a == "head": return {"ok": True, "items": [{"id": x, "b64": base64.b64encode(open(F[x]["c"], "rb").read(int(q["n"]))).decode()} for x in q["fileIds"]]}
    if a == "history": return {"ok": True, "entries": [x for x in E["j"] if not q.get("name") or q["name"] in (x["name"], x.get("newName"))]}
    if a == "histth": return {"ok": True, "items": [{"id": x, "mime": "image/jpeg", "b64": base64.b64encode(open(F[x]["c"], "rb").read()).decode()} for x in q["ids"] if x in F]}
    if a == "restore":
        h = str(q.get("histId", "")); f = F.get(h); m = js(f and f["desc"])
        if role != "admin" or not f or f["d"] != HIST or not m.get("name"): return {"ok": False, "error": "hors historique"}
        cur = next((k for k, x in F.items() if x["d"] == m["folder"] and x["nom"] == m["name"]), None)
        if q.get("attendu") and not A.ancien:
            cur = q["attendu"]
            if cur not in F or F[cur]["d"] != m["folder"]: return {"ok": False, "error": "modifiee"}
        n = remplace(cur, f["c"], {"par": who, "role": role, "le": le, "ops": "restauration de la version du " + m["le"]}) if cur else ajoute(m["folder"], m["name"], f["c"], "")
        if "avant" in m: F[n]["desc"] = m["avant"]
        E["j"].insert(0, {"le": le, "par": who, "role": role, "action": "restauration", "name": m["name"], "newId": n, "depuis": h}); return {"ok": True, "id": n, **etat, "favs": E["best"]}
    if i not in F: return {"ok": False, "error": "hors album"}
    f = F[i]
    if f["d"] == HIST: return {"ok": False, "error": "dossier"}
    if a == "gedit":   # copie d'un invité, comme gedSave_ du vrai script
        d = js(f["desc"])
        if len(str(q.get("who") or "")) < 2: return {"ok": False, "error": "nom"}
        if d.get("prive"): return {"ok": False, "error": "fichier"}
        g = next((k for k, n in E["d"].items() if n == GED), None)
        if not g: g = "DOSSIER_INVITES"; E["d"][g] = GED
        src, base = (d["copieDe"], d.get("nom") or f["nom"]) if E["d"].get(f["d"]) == GED and d.get("copieDe") else (i, f["nom"])
        c = os.path.join(TRAV, "version-%06d.jpg" % (E["n"] + 1)); open(c, "wb").write(base64.b64decode(q["data"])); nom = os.path.splitext(base)[0] + " — " + who + ".jpg"
        n = ajoute(g, nom, c, json.dumps({"retouche": True, "copieDe": src, "nom": base, "par": who, "role": "invite", "le": le, "ops": str(q.get("ops", ""))[:500]}))
        return {"ok": True, "files": [{"from": i, "id": n, "name": nom, "folder": g, "folderName": GED, "copieDe": src, "nom": base, "le": le}]}
    if a == "toggle":
        E["best"] = [b for b in E["best"] if b != i] + ([i] if q.get("on") else []); return {"ok": True, **etat, "favs": E["best"]}
    if a == "setprive":
        d = js(f["desc"]); d.pop("prive", None); f["desc"] = json.dumps({**d, **({"prive": True} if q.get("prive") else {})}); return {"ok": True, "prive": bool(q.get("prive"))}
    if a == "delete":
        f.update(desc=json.dumps({"name": f["nom"], "folder": f["d"], "supprimee": True, "le": le, **({} if A.ancien else {"avant": f["desc"]})}), d=HIST)
        E["j"].insert(0, {"le": le, "par": who, "role": role, "action": "suppression", "name": f["nom"], "histId": i}); E["best"] = [b for b in E["best"] if b != i]; return {"ok": True, "deleted": [i], **etat, "favs": E["best"]}
    c = os.path.join(TRAV, "version-%06d.jpg" % (E["n"] + 1)); open(c, "wb").write(base64.b64decode(q["data"])); ops = str(q.get("ops", ""))[:500]
    if q.get("mode") == "copy":
        b, x = os.path.splitext(f["nom"]); k = 2; noms = {y["nom"] for y in F.values() if y["d"] == f["d"]}
        while "%s (%d)%s" % (b, k, x) in noms: k += 1
        nom = "%s (%d)%s" % (b, k, x); p = {"prive": True} if js(f["desc"]).get("prive") and not A.ancien else {}
        n = ajoute(f["d"], nom, c, json.dumps({"retouche": True, "copieDe": i, "par": who, "role": role, "le": le, "ops": ops, **p})); act = {"action": "copie", "newName": nom}
    else: nom = f["nom"]; n = remplace(i, c, {"par": who, "role": role, "le": le, "ops": ops}); act = {"action": "retouche", "histId": i}
    E["j"].insert(0, {"le": le, "par": who, "role": role, "name": js(f["desc"]).get("name", f["nom"]), "newId": n, "ops": ops, **act})
    return {"ok": True, "files": [{"from": i, "id": n, "name": nom}], **etat, "favs": E["best"]}


def page():
    s = open(os.path.join(DOCS, "album", "index.html"), encoding="utf-8").read()
    def rp(a, b):
        nonlocal s; assert a in s, "page inattendue : " + a; s = s.replace(a, b)
    rp('const API = "https://www.googleapis.com/drive/v3/files";', 'const API = location.origin + "/faux/drive";')
    rp("https://lh3.googleusercontent.com/d/", "/faux/img/"); rp("https://drive.google.com/thumbnail?id=", "/faux/img?id="); rp("https://drive.google.com/uc?export=download&id=", "/faux/img?id=")
    s, n = re.subn(r'bestApi: "https://script\.google\.com[^"]*"', 'bestApi: "/faux/api"', s); assert n == 1, "adresse du script Google introuvable : arrêt par prudence"
    s = re.sub(r'(apiKey|onesignal): "[^"]*"', r'\1: ""', s); s = s.replace('apiKey: ""', 'apiKey: "essai"'); assert "script.google.com/macros" not in s, "la page vise encore le vrai script : arrêt"
    return s.replace("<body", '<style>body::after{content:"ESSAI · copies, rien n’est en ligne";position:fixed;right:0;top:50%;transform:translateY(-50%);writing-mode:vertical-rl;z-index:999999;background:#b3261e;color:#fff;font:600 11px system-ui;padding:10px 2px;border-radius:8px 0 0 8px;pointer-events:none;white-space:nowrap}</style><body', 1)


class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *a): pass
    def rep(self, b, t="application/json", code=200, h={}):
        b = b if isinstance(b, bytes) else (b if isinstance(b, str) else json.dumps(b)).encode()
        self.send_response(code); self.send_header("Content-Type", t); self.send_header("Content-Length", str(len(b))); self.send_header("Cache-Control", "no-store")
        for k, v in h.items(): self.send_header(k, v)
        self.end_headers(); self.wfile.write(b)
    def permis(self):   # depuis un autre appareil : lien secret obligatoire
        return self.client_address[0] == "127.0.0.1" or "essai=" + SECRET in (self.headers.get("Cookie") or "")
    def do_GET(self):
        try: self.get()
        except (BrokenPipeError, ConnectionResetError): pass
    def get(self):
        u = urlsplit(self.path); q = {k: v[0] for k, v in parse_qs(u.query).items()}; p = unquote(u.path)
        if p == "/essai/" + SECRET: return self.rep("", code=302, h={"Location": "/", "Set-Cookie": "essai=" + SECRET + "; Path=/; HttpOnly; SameSite=Strict"})
        if not self.permis(): return self.rep("Lien secret nécessaire", "text/plain; charset=utf-8", 403)
        if p == "/": return self.rep("", code=302, h={"Location": "/album/?g=" + ROOT})
        if p in ("/album/", "/album/index.html"): return self.rep(page(), "text/html; charset=utf-8")
        if p.startswith("/faux/"): return self.faux(p, q)
        if p.endswith(".html") or not p.startswith("/album/"): return self.rep("Cette page n'est pas dans l'essai.", "text/plain; charset=utf-8", 404)   # les autres pages parlent aux vrais services
        c = os.path.realpath(os.path.join(DOCS, p.lstrip("/")))
        if not c.startswith(DOCS + os.sep) or not os.path.isfile(c): return self.rep("absent", "text/plain", 404)
        self.rep(open(c, "rb").read(), "text/javascript" if c.endswith((".js", ".mjs")) else mimetypes.guess_type(c)[0] or "application/octet-stream")
    def faux(self, p, q):
        with V:
            if p == "/faux/zero": zero(); return self.rep({"ok": True})
            if p == "/faux/panne": PANNE.update(n=int(q["n"]), type=q.get("type", ""), sur=q.get("sur", "save")); return self.rep(PANNE)
            if p == "/faux/etat": return self.rep({"log": LOG, "f": {i: {k: f[k] for k in ("nom", "d", "desc")} for i, f in E["f"].items()}, "d": E["d"]})
            if p == "/faux/drive":
                m = re.match(r"'([\w-]+)' in parents", q.get("q", "")); k = m and m[1]
                if A.ferme and k in E["d"] and RAWD.search(E["d"][k]): return self.rep({"files": []})
                if k == ROOT: L = [{"id": i, "name": n, "mimeType": "application/vnd.google-apps.folder"} for i, n in E["d"].items()] + [{"id": BEST, "name": "Best of", "mimeType": "application/vnd.google-apps.folder"}]
                elif k == BEST: L = [{"id": "rac_" + b, "name": "x", "mimeType": "application/vnd.google-apps.shortcut", "shortcutDetails": {"targetId": b, "targetMimeType": "image/jpeg"}} for b in E["best"]]
                else: L = [fiche(i) for i, f in E["f"].items() if f["d"] == k]
                return self.rep({"files": L})
            i = q.get("id") or p.split("/")[-1].split("=")[0]
            if i == ROOT: return self.rep({"id": ROOT, "name": "Essai de l'éditeur | 26 septembre 2026", "mimeType": "application/vnd.google-apps.folder"})
            f = E["f"].get(i); c = f and f["c"]
            if f and A.ferme and (f["d"] == HIST or RAWD.search(E["d"].get(f["d"], ""))): LOG.append(["direct refusé", "", i, ""]); f = None   # dossier fermé au public
        if not f: return self.rep({"error": {"message": "absent"}}, code=404)
        if p.startswith("/faux/drive/") and q.get("alt") != "media": return self.rep(fiche(i))
        m = re.search(r"=[ws](\d+)", p) or re.match(r"w(\d+)", q.get("sz", "")); b = None
        if m and c.lower().endswith((".jpg", ".jpeg")):
            try:
                from PIL import Image, ImageOps
                n = int(m[1]); im = Image.open(c); im.draft("RGB", (n, n)); im = ImageOps.exif_transpose(im).convert("RGB"); im.thumbnail((n, n * 2) if "=w" in p else (n, n)); o = io.BytesIO(); im.save(o, "JPEG", quality=85); b = o.getvalue()
            except ImportError: pass
        b = b or open(c, "rb").read(); t = "image/jpeg" if c.lower().endswith((".jpg", ".jpeg")) else "image/x-canon-cr3"; r = re.match(r"bytes=(\d+)-(\d*)", self.headers.get("Range") or "")
        if r: a, z = int(r[1]), min(int(r[2] or len(b)), len(b) - 1); return self.rep(b[a:z + 1], t, 206, {"Content-Range": "bytes %d-%d/%d" % (a, z, len(b))})
        self.rep(b, t)
    def do_POST(self):
        try:
            b = self.rfile.read(int(self.headers.get("Content-Length", 0)))
            if not self.permis() or self.path != "/faux/api": return self.rep({"ok": False, "error": "refus"}, code=403)
            q = json.loads(b)
            with V:
                panne = PANNE["n"] > 0 and q.get("action") == PANNE["sur"]
                if panne: PANNE["n"] -= 1
                if q.get("action") in ("save", "restore", "delete", "setprive", "gedit"): LOG.append([q["action"], q.get("mode", ""), q.get("fileId") or q.get("histId"), PANNE["type"] if panne else ""])
                if panne and PANNE["type"] == "refus": return self.rep({"ok": False, "error": "panne simulée"})
                if panne and PANNE["type"] == "coupe": self.close_connection = True; self.connection.close(); return   # rien n'est arrivé
                r = api(q); garde()
                if panne: self.close_connection = True; self.connection.close(); return   # enregistré, mais la réponse se perd
            self.rep(r)
        except (BrokenPipeError, ConnectionResetError, OSError): pass
        except Exception as e: self.rep({"ok": False, "error": str(e)})


page()
if os.path.exists(os.path.join(TRAV, "etat.json")): E = json.load(open(os.path.join(TRAV, "etat.json")))
else: zero()
for essai in range(30):   # port déjà pris par un autre programme : on prend le suivant
    with socket.socket() as t: libre = t.connect_ex(("127.0.0.1", A.port)) != 0
    if libre:
        try: S = ThreadingHTTPServer(("0.0.0.0" if A.wifi else "127.0.0.1", A.port), H); break
        except OSError: pass
    A.port += 1
else: raise SystemExit("Aucun port libre : redémarrez le Mac, puis réessayez.")
print("Essai prêt : http://localhost:%d/" % A.port, flush=True)
if A.wifi:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try: s.connect(("192.0.2.1", 9)); ip = s.getsockname()[0]
    except OSError: ip = "adresse-du-mac"
    print("Sur l'iPhone, même Wi-Fi : http://%s:%d/essai/%s" % (ip, A.port, SECRET), flush=True)
print("Pour arrêter : fermer cette fenêtre. Mot de passe de l'essai : n'importe quel mot.", flush=True)
if A.ouvrir: webbrowser.open("http://localhost:%d/" % A.port)
S.serve_forever()
