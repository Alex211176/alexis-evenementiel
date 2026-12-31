#!/usr/bin/env python3
"""Essai de scripts/musique-programmee/musique.py avec un faux VirtualDJ et un faux espace (rien ne sort de la machine) :
python3 scripts/essai-musique-programmee.py"""
import importlib.util, json, os, re, sys, tempfile, threading, time
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

T = Path(tempfile.mkdtemp()); os.environ["HOME"] = str(T); os.environ["MUSIQUE_DROPBOX"] = str(T / "Dropbox")
(T / "Dropbox/Musique").mkdir(parents=True); MP3 = T / "Dropbox/Musique/L'été à minuit.mp3"; MP3.write_bytes(b"x" * 5000)
s = importlib.util.spec_from_file_location("musique", Path(__file__).parent / "musique-programmee/musique.py"); M = importlib.util.module_from_spec(s); s.loader.exec_module(M)
rate = 0


def ok(c, t):
    global rate
    print(("✅ " if c else "❌ ") + t); rate += not c


class Faux:
    """Deux platines qui avancent en temps réel ; chargement après 1,7 s de silence sauté ; départ avec un retard."""
    def __init__(self, retard=.12, joue=(1,)):
        self.D = {k: {"f": "/autre.mp3" if k in joue else "", "pos": 30.0 if k in joue else 0.0, "t": time.time() if k in joue else None, "level": 1.0, "pitch": 1.03} for k in (1, 2, 3, 4)}
        self.retard, self.xf, self.smart, self.auto, self.log, self.muet = retard, 0.0, True, False, [], False

    def pos(self, d):
        return d["pos"] + (max(0, time.time() - d["t"]) * d["pitch"] if d["t"] else 0)

    def script(self, s, ex):
        if ex:
            self.log.append(s)
        m = re.match(r"deck (\d) (.*)", s)
        if not m:
            v = s.split(" ")
            if v[0] == "crossfader" and len(v) > 1: self.xf = float(v[1][:-1]) / 100
            elif v[0] == "smart_play": self.smart = v[1] == "on" if len(v) > 1 else self.smart; return "on" if self.smart else "off"
            elif v[0] == "automix": self.auto = False if len(v) > 1 else self.auto; return "on" if self.auto else "off"
            return "true"
        d, a = self.D[int(m[1])], m[2]
        if a == "play":
            if ex: d["t"] = time.time() + self.retard
            return "yes" if d["t"] else "no"
        if a == "pause": d["pos"], d["t"] = self.pos(d), None
        elif a.startswith("load "): d.update(f=a[6:-1], pos=1.7, t=None)
        elif a == "goto_start": d["pos"] = 0.0
        elif a.startswith("goto "): x = int(a[5:-2]) / 1000; d["pos"] = max(0, self.pos(d) + x); d["t"] = time.time() if d["t"] else None
        elif a.startswith("pitch "): d["pitch"] = float(a[6:-1]) / 100
        elif a.startswith("level "): d["level"] = float(a[6:-1]) / 100
        elif a == "level": return str(d["level"])
        elif a == "is_audible": return "yes" if d["t"] else "no"
        elif a == "get_filepath": return d["f"]
        elif a == "get_time elapsed": return str(round(self.pos(d) * 1000))
        elif a == "get_time remain": return str(round(200000 - self.pos(d) * 1000))
        return "true"


F = Faux(); ESP = {}


class H(BaseHTTPRequestHandler):
    def do_POST(self):
        b = self.rfile.read(int(self.headers["Content-Length"])).decode(); c = 200
        if self.path in ("/execute", "/query"):
            if F.muet: c, r = 500, ""
            elif self.headers.get("Authorization") != "Bearer secret": c, r = 401, ""
            else: r = F.script(b, self.path == "/execute")
        else:
            b = json.loads(b); r = json.dumps({"evlist": {"ok": True, "events": [{"id": "A", "fiche": True, "d": datetime.now(M.PARIS).date().isoformat()}, {"id": "B", "fiche": True, "d": "2020-01-01"}]}, "espget": dict(ESP, ok=True)}[b["action"]])
        r = r.encode(); self.send_response(c); self.send_header("Content-Length", str(len(r))); self.end_headers(); self.wfile.write(r)

    def log_message(self, *a): pass


S = ThreadingHTTPServer(("127.0.0.1", 0), H); threading.Thread(target=S.serve_forever, daemon=True).start(); P = S.server_port
M.API = f"http://127.0.0.1:{P}/api"; C = {"pw": "x", "vdj_port": P, "vdj_mdp": "secret"}; os.environ["no_proxy"] = "127.0.0.1"
OSA = T / "osa"; OSA.write_text(f'#!/bin/bash\nprintf "%s\\n" "$5" "$6" "$7" > "{T}/mac.txt"\nsleep 1\n'); OSA.chmod(0o755); os.environ["MUSIQUE_OSASCRIPT"] = str(OSA)

AFC = T / "afc"; AFC.write_text('#!/bin/bash\ncp "$5" "$6"\n'); AFC.chmod(0o755); os.environ["MUSIQUE_AFCONVERT"] = str(AFC)
(T / "Dropbox/Musique/Vidéo.mp4").write_bytes(b"v" * 900); f_, s_ = M.fichiers(C, {"p": "/Musique/Vidéo.mp4", "album": "A"}); ok(f_.suffix == ".mp4" and s_.name == "Vidéo.mp4.wav" and s_.exists() and s_.parent == M.DOSSIER and not (M.DOSSIER / "Vidéo.mp4").exists(), "vidéo : l'originale pour VirtualDJ, sa bande son pour le secours")
try: M.fichiers(C, {"p": "/Musique/Absente.mp4", "album": "A"}); ok(False, "vidéo absente")
except RuntimeError as e: ok("Dropbox" in str(e), "vidéo absente du Mac : signalée, jamais téléchargée")
v_ = M.programmes("A", {"fiche": {"date": "2026-12-31"}, "jeux": {"musique": {"moments": [{"id": "n", "h": "J+1 00:00", "t": [{"src": "alexis", "p": "/Musique/Vidéo.mp4"}], "pg": {"on": True, "r": 301}}]}}})[0]; ok(M.hms(M.depart(v_)) == "23:54:59", "5:01 à minuit : départ à " + M.hms(M.depart(v_)))
# heures
ok(M.minutes("J+1 00:00") == 1440 and M.minutes("00:00") == 1440 and M.minutes("21:30") == 1290 and M.minutes("J+0 06:00") == 360 and M.minutes("") is None, "heures lues comme dans l'espace")
ok(datetime.fromtimestamp(M.instant("2026-12-31", 1440), M.PARIS).isoformat() == "2027-01-01T00:00:00+01:00", "31/12, J+1 00:00 = minuit pile à Paris")
moment = lambda **k: dict({"id": "m1", "l": "Nouvelle année", "lien": "nouvelan", "h": "J+1 00:00", "t": [{"src": "deezer", "titre": "non"}, {"src": "alexis", "p": "/Musique/L'été à minuit.mp3", "titre": "L'été à minuit"}], "pg": {"on": True, "r": 83.5, "avec": "vdj"}}, **k)
ev = lambda *m: {"fiche": {"date": "2026-12-31", "titre": "Réveillon"}, "rep": {"bal_h": "22:00"}, "jeux": {"musique": {"moments": list(m)}}}
x = M.programmes("A", ev(moment()))[0]; ok(M.hms(M.depart(x)) == "23:58:36,5" and not x["manque"], "départ calculé : " + M.hms(M.depart(x)))
ok(M.programmes("A", ev(moment(pg={"r": 5}))) == [], "programmation coupée : rien")
ok([M.programmes("A", ev(m))[0]["manque"] for m in (moment(t=[]), moment(h=""), moment(pg={"on": True}))] == ["le morceau", "l'heure", "l'instant du morceau"], "réglage incomplet : signalé, jamais lancé")
ok(M.minutes("22:00") == 1320 and M.programmes("A", ev(moment(lien="bal", h=None)))[0]["T"] == M.instant("2026-12-31", 1320), "moment lié au questionnaire : heure du questionnaire")
ESP.update(ev(moment())); R = M.Reglages(C); R.relire(); ok(len(R.L) == 1 and R.albums == ["A"], "réglages lus dans l'espace, seulement la fête du jour")
ok(M.Reglages(C).L == R.L, "gardés sur le Mac si Internet manque")
os.environ["HOME"] = str(T)

M.PREPARER = 3


def essai(titre, f, r=6.0, dans=9.0, d=0.0, avec="vdj", tol=.05, s=0.0):
    global F
    F = f; X = {"cle": "A|m1", "fete": "", "moment": "Nouvelle année", "manque": "", "T": M.heure() + dans, "r": r, "d": d, "s": s, "avec": avec, "p": "/Musique/L'été à minuit.mp3", "titre": "L'été à minuit", "album": "A"}
    p = M.executer(C, X); k = next((k for k in (1, 2) if "minuit" in F.D[k]["f"] and F.D[k]["t"]), None)
    if k:
        e = F.pos(F.D[k]) - M.position(X, M.heure()); ok(abs(e) < tol, f"{titre} : platine {k}, écart {e * 1000:+.0f} ms")
    return X, k, p


X, k, _ = essai("une platine joue, départ en retard de 120 ms, tempo +3 %", Faux())
ok(k == 2 and not F.D[1]["t"] and F.D[1]["level"] == 1 and F.xf == .5 and F.smart and F.D[2]["pitch"] == 1, "autre platine baissée puis arrêtée, réglages remis")
ok(max(i for i, s in enumerate(F.log) if s.startswith("deck 1 level 0")) > F.log.index("deck 2 play"), "l'autre platine ne baisse qu'après le départ")
essai("avec un point de départ à 0:20", Faux(joue=(2,)), r=26.0, d=20.0)
essai("départ déjà passé : pris en route", Faux(joue=()), r=60.0, dans=20.0)
f = Faux(joue=(1, 2)); essai("les deux platines jouent", f)
f = Faux(); V = []; threading.Timer(8, lambda: V.append((f.D[1]["t"] is not None, f.D[1]["level"], f.D[2]["t"] is not None))).start()
X, k, _ = essai("son qui commence plus tard", f, r=16, dans=17, s=12.0); i = next(i for i, z in enumerate(f.log) if z.startswith("deck 1 level")); ok(V == [(True, 1.0, True)] and not f.D[1]["t"] and i > f.log.index("smart_play on"), "l'autre platine continue, puis baisse au moment voulu"); ok(abs(M.heure() - M.relais(X) - M.FONDU - .7) < .8, "baisse commencée à l'instant demandé")
f = Faux(); threading.Timer(9, lambda: f.D[2].update(t=None)).start(); X = essai("", f, r=16, dans=17, s=12.0)[0]; ok(f.D[1]["t"] is not None and f.D[1]["level"] == 1, "vidéo arrêtée à la main : la musique qui joue n'est pas coupée")
f = Faux(); f.D[2].update(f=str(MP3), pos=2.0, t=time.time(), pitch=1.0); essai("programme rouvert pendant le morceau : pas de second départ", f, r=20, dans=18, s=6.0); ok(not any("load" in z or z.endswith(" play") for z in f.log), "aucun rechargement")
f = Faux(); threading.Timer(2.7, lambda: f.D[2].update(f="/changé.mp3", pos=0.0)).start(); X, k, _ = essai("platine changée à la main juste avant", f, r=4, dans=9.5); ok(f.D[2]["f"].endswith("minuit.mp3"), "morceau rechargé")
f = Faux(); f.muet = True; X, k, p = essai("", f); a = (T / "mac.txt").read_text().split("\n"); ok(k is None and p and abs(float(a[1]) - M.position(X, float(a[2]) + M.ECART)) < .01, "VirtualDJ muet : le Mac joue, même calage")
X, k, p = essai("", Faux(), avec="mac"); ok(k is None and not F.log, "« Le Mac directement » : VirtualDJ n'est pas touché")
ok(MP3.exists() and (M.DOSSIER / "L'été à minuit.mp3").exists() and C["vdj_mdp"] not in (M.MEMOIRE.read_text()), "copie de secours gardée, aucun mot de passe écrit")
print("\nTout est bon." if not rate else f"\n{rate} essai(s) raté(s)"); sys.exit(bool(rate))
