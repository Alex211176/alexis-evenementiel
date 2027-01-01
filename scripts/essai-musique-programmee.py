#!/usr/bin/env python3
"""Essai de scripts/musique-programmee/musique.py avec un faux VirtualDJ et un faux espace (rien ne sort de la machine) :
python3 scripts/essai-musique-programmee.py            (toutes les parties, en même temps)
python3 scripts/essai-musique-programmee.py calage     (une seule)"""
import importlib.util, json, os, re, subprocess, sys, tempfile, threading, time
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PARTIES = ("calage", "calage2", "relais", "relais2", "secours", "secours2", "plafond", "soiree", "main", "extrait", "attente", "refus", "repet", "choix", "bascule", "auto", "dans", "sortie", "dansvdj", "dansvdj2", "dansvdj3")
if len(sys.argv) < 2:   # chaque partie a son dossier et ses faux serveurs : elles tournent ensemble
    P = [(n, subprocess.Popen([sys.executable, __file__, n], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)) for n in PARTIES]; faux = 0
    for n, p in P:
        s = p.communicate()[0]; faux += p.returncode != 0
        print(f"\n== {n}\n" + "\n".join(z for z in s.split("\n") if p.returncode or z.startswith(("✅", "❌"))))
    print("\nTout est bon." if not faux else f"\n{faux} partie(s) avec un essai raté"); sys.exit(bool(faux))
PARTIE = sys.argv[1]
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
        self.retard, self.xf, self.smart, self.auto, self.log, self.muet, self.liste, self.sourd, self.refus = retard, 0.0, True, False, [], False, 1, False, 0; self.nd, self.active, self.fondu, self.cues, self.seule = 2, 1, 1.5, {"8": ["5ms", "Alexis"]}, False

    def pos(self, d):
        return d["pos"] + (max(0, time.time() - d["t"]) * d["pitch"] if d["t"] else 0)

    def script(self, s, ex):
        if ex:
            self.log.append(s)
        for d in self.D.values():   # une platine s'arrête à la fin de son titre
            if d["t"] and self.pos(d) >= 200: d.update(pos=200.0, t=None)
        if s == "get_decks": return str(self.nd)
        m = re.match(r"deck (\d) (.*)", s)
        if m and int(m[1]) > self.nd: s = f"deck {self.active} {m[2]}"; m = re.match(r"deck (\d) (.*)", s)   # comme le vrai : la platine active répond
        if m and ex and (m[2] == "play" or m[2].startswith("load")): self.active = int(m[1])
        if not m:
            v = s.split(" ")
            if v[0] == "crossfader" and len(v) > 1: self.xf = float(v[1][:-1]) / 100
            elif v[0] == "smart_play": self.smart = v[1] == "on" if len(v) > 1 else self.smart; return "on" if self.smart else "off"
            elif v[0] == "automix_add_next": self.suivant = s.split('"')[1]; return "off" if self.sourd else "true"
            elif v[0] == "automix_skip":
                if getattr(self, "suivant", "") and not self.sourd:
                    a = next(k for k in (1, 2) if self.D[k]["t"])
                    if self.seule: self.D[a].update(f=self.suivant, pos=2.0, t=time.time(), pitch=1.0); self.suivant = ""; return "true"   # le vrai VirtualDJ d'Alexis : l'AutoMix reste sur une platine
                    self.D[3 - a].update(f=self.suivant, pos=2.0, t=time.time(), pitch=1.0); self.suivant = ""
                    self.active = 3 - a; threading.Timer(self.fondu, lambda: self.D[a].update(pos=self.pos(self.D[a]), t=None)).start()
            elif v[0] == "file_count": return str(self.liste)
            elif v[0] == "automix":
                if ex and v[1:] == ["on"] and not self.auto and not self.sourd and PARTIE.startswith("dansvdj") and getattr(self, "suivant", ""): self.auto = True; return self.script("automix_skip", True)   # rallumé : passe au titre de sa liste
                self.auto = (v[1] == "on" and not self.sourd) if len(v) > 1 else self.auto
                if ex and self.auto and getattr(self, "demarre", "") and not any(d["t"] for d in self.D.values()): self.D[1].update(f=self.demarre, pos=0.0, t=time.time(), pitch=1.0)
                return "on" if self.auto else "off"
            return "true"
        d, a = self.D[int(m[1])], m[2]
        if a == "play":
            if ex: d["t"] = time.time() + self.retard
            return "yes" if d["t"] else "no"
        if a == "pause": d["pos"], d["t"] = self.pos(d), None
        elif a.startswith("load "): d.update(f=a[6:-1], pos=1.7, t=None)
        elif a == "goto_start": d["pos"] = 0.0
        elif a.startswith("has_cue "): return "yes" if a[8:] in self.cues else "no"
        elif a.startswith("set_cue "): self.cues["1"] = [a.split(" ")[2], ""]   # le vrai range sous le premier numéro libre
        elif a.startswith("cue_pos "): return str(int(self.cues[a[8:]][0][:-2]) / 2000)
        elif a.startswith("cue_name "):
            n = a.split(" ")
            if ex: self.cues[n[1]][1] = n[2].strip('"')
            else: return self.cues.get(n[1], ["", ""])[1]
        elif a.startswith("goto "): x = int(a[5:-2]) / 1000; d["pos"] = max(0, self.pos(d) + x); d["t"] = time.time() if d["t"] else None
        elif a.startswith("pitch "): d["pitch"] = float(a[6:-1]) / 100
        elif a.startswith("level "): d["level"] = float(a[6:-1]) / 100
        elif a == "level": return str(d["level"])
        elif a == "is_audible": return "yes" if d["t"] else "no"
        elif a == "get_filepath": return d["f"]
        elif a == "get_time elapsed": return str(round(self.pos(d) * 1000))
        elif a == "get_time remain": return str(round(200000 - self.pos(d) * 1000))
        return "true"


F = Faux(); ESP = {}; UNE, N = threading.Lock(), [0, 0]


class FauxBingo:
    """Lecteur intégré + AutoMix IA : mêmes routes et mêmes messages que Bingo Disco."""
    def __init__(self, joue=True, actif=True, ia=True):
        self.joue, self.vol, self.actif, self.source, self.mode, self.ok_ia, self.log, self.sid = joue, 80, actif, "bingo", "platines", ia, [], 0; self.sans = ["no:1", "salsa"]; self.titre, self.reste = "A", 100.0; self.prog, self.recu, self.evts = {"main": False, "retard": 0, "departs": [], "lancer": None}, [], ["Danse Forte"]; self.automix, self.cours, self.apres, self.cue, self.posts, self.delai, self.liste, self.muet, self.pil, self.vsuite, self.refus = False, ["/Musique/en cours.mp3", 0.0, time.time(), 200.0], None, 0, [], .45, ["/Musique/en cours.mp3"], False, "", [], 0

    def place(self):   # relue deux fois par seconde seulement, comme le vrai
        return self.cours[1] + (int(time.time() / .5) * .5 - self.cours[2] if self.joue else 0)

    def annonce(self):
        t = self.place(); return "42" + json.dumps(["update_status", {"app_mode": "automix" if self.automix else "bingo", "is_playing": self.joue, "automix_mode": "fade_tight", "automix_duration": 1, "current_file_path": self.cours[0], "next_rel_path": (self.apres or "").rsplit("/", 1)[-1],
            "next_song": "", "time_ms": int(t * 1000), "length_ms": 200000, "remaining_time": self.cours[3] - t}])

    def enchaine(self):
        if self.muet: return
        f, cue, t = self.apres or "/Musique/autre.mp3", self.cue, time.time() + self.delai; self.apres, self.cue = None, 0; self.sorties = getattr(self, "sorties", []) + [(time.time(), self.cours[1] + time.time() - self.cours[2])]
        def fait(): self.cours = [f, cue / 1000, t, 200.0]; self.titre += "+"; self.log.append(("next",))
        threading.Timer(1, fait).start()

    def get(self, p):
        if p.startswith("/socket.io/"):
            if "sid=" in p: time.sleep(.1); return '40{"sid":"b"}\x1e2\x1e' + self.annonce()
            self.sid += 1; return '0{"sid":"a%d","upgrades":[]}' % self.sid
        if p.endswith("/programme"): return json.dumps(dict(self.prog, ok=True)) if self.prog else None
        if p.endswith("/automix/list"): return json.dumps({"ok": True, "paths": self.liste})
        if p.endswith("/evenements"): return json.dumps({"ok": True, "evenements": [{"nom": n} for n in self.evts]})
        if p == "/api/state": return json.dumps({"is_playing": self.joue, "current_song": self.titre, "remaining_time": self.cours[3] - self.place() if self.automix else self.reste})
        if p.endswith("/liste"): return json.dumps({"ok": True, "vdj_mode": "automix", "items": getattr(self, "props", [{"path": "/Musique/proposé.mp3"}]), "pilote": {"on": True, "message": self.pil}, "vdj_suite": self.vsuite})
        return json.dumps({"ok": True, "actif": self.actif, "source": self.source, "reglages": {"sans": self.sans}})

    def post(self, p, b):
        if p.startswith("/socket.io/"):
            if b.startswith("42"):
                n, d = json.loads(b[2:])
                if n == "admin_set_volume": self.vol = d["volume"]; self.log.append(("vol", d["volume"], self.joue))
                elif d == {"cmd": "next"} and self.automix: self.enchaine()
                elif n == "admin_set_next_start_cue": self.cue = d["ms"]
                elif n == "admin_seek_to": self.cours[1:3] = [d["ts"], time.time()]; self.log.append(("saut",))
                elif d == {"cmd": "next"} and getattr(self, "vide", False): pass   # lecteur vide : le vrai ne lance rien
                elif d == {"cmd": "next"}: self.joue, self.titre = True, self.titre + "+"; self.log.append(("next",))
                elif d == {"cmd": "play_pause"}: self.joue = not self.joue; self.log.append(("lecture" if self.joue else "pause",))
            return "ok"
        d = json.loads(b)
        if p.endswith("/play_next") and self.refus: self.refus -= 1; return '{"ok": false, "error": "Fondu en cours : réessaie dans quelques secondes"}'
        if p.endswith("/play_next"):
            if getattr(self, "vide", False): self.posts.append(d["path"]); self.joue = True; return '{"ok": true, "title": "T"}'
            self.posts.append(d["path"]); self.liste.append(d["path"]); threading.Timer(.8, lambda: setattr(self, "apres", d["path"])).start(); return json.dumps({"ok": True, "title": "T"})
        if p.endswith("/automix/remove"): self.liste.remove(d["path"]); return '{"ok": true}'
        if not self.ok_ia: return json.dumps({"ok": False, "error": "panne"})
        if p.endswith("/programme"):
            if not self.prog: return None
            self.recu.append(d); A = {x["cle"]: x["annule"] for x in self.prog["departs"]}; self.prog["departs"] = [dict(x, annule=A.get(x["cle"], False)) for x in d["departs"]]; return json.dumps(dict(self.prog, ok=True))
        if p.endswith("/actif"): self.actif = d["on"]
        elif p.endswith("/reglages"): self.sans = d["sans"]
        elif p.endswith("/source"): self.source = d["source"]
        elif p.endswith("/vdj/mode"): self.mode = d["mode"]
        self.log.append((p.rsplit("/", 1)[1],)); return '{"ok": true}'


BG = None


RV = {"t0": 1, "vrai": 1, "log": []}


def revel(b):
    """Révélation photos du service : heure déplacée, puis remise à zéro."""
    if b["action"] == "rvcmd":
        RV["log"].append((b["op"], b.get("heure"))); RV["t0"] = RV["vrai"] if b["op"] == "zero" else 1000 * datetime.fromisoformat(b["heure"]).replace(tzinfo=M.PARIS).timestamp()
    return {"ok": True, "rv": {"t0": RV["t0"], "n": 2}}


class H(BaseHTTPRequestHandler):
    def rendre(self, r, c=200):
        r = r.encode(); self.send_response(c); self.send_header("Content-Length", str(len(r))); self.end_headers(); self.wfile.write(r)

    def do_GET(self):
        r = BG.get(self.path) if BG else ""; self.rendre(r or "", 503 if not BG else 404 if r is None else 200)

    def do_POST(self):
        b = self.rfile.read(int(self.headers["Content-Length"])).decode(); c = 200
        if self.path.startswith(("/socket.io/", "/api/automix-ia/", "/api/biblio/", "/api/automix/")): r = BG.post(self.path, b) if BG else ""; return self.rendre(r or "", 503 if not BG else 404 if r is None else 200)
        if self.path in ("/execute", "/query"):
            seul = UNE.acquire(blocking=False)   # le vrai VirtualDJ refuse (400) une question posée pendant une autre
            N[0] += 1; time.sleep(.002)
            if F.muet: c, r = 500, ""
            elif not seul or (F.refus and N[0] % F.refus == 0): N[1] += 1; c, r = 400, ""
            elif self.headers.get("Authorization") != "Bearer secret": c, r = 401, ""
            else: r = F.script(b, self.path == "/execute")
            if seul: UNE.release()
        else:
            b = json.loads(b); r = json.dumps({"evlist": {"ok": True, "events": [{"id": "A", "fiche": True, "d": datetime.now(M.PARIS).date().isoformat()}, {"id": "B", "fiche": True, "d": "2020-01-01"}]}, "espget": dict(ESP, ok=True)}.get(b["action"]) or revel(b))
        r = r.encode(); self.send_response(c); self.send_header("Content-Length", str(len(r))); self.end_headers(); self.wfile.write(r)

    def log_message(self, *a): pass


S = ThreadingHTTPServer(("127.0.0.1", 0), H); threading.Thread(target=S.serve_forever, daemon=True).start(); P = S.server_port
M.BINGO = f"http://127.0.0.1:{P}"; M.CONF_BINGO = T / "bingo.json"; M.CONF_BINGO.write_text('{"last_volume": 80}'); M.API = f"http://127.0.0.1:{P}/api"; C = {"pw": "x", "vdj_port": P, "vdj_mdp": "secret"}; os.environ["no_proxy"] = "127.0.0.1"
OSA = T / "osa"; OSA.write_text(f'#!/bin/bash\nprintf "%s\\n" "$5" "$6" "$7" > "{T}/mac.txt"\nprintf "%s" "$9" > "{T}/carte.txt"\n[ "$9" = refus ] && echo SORTIE >&2\nsleep 1\n'); OSA.chmod(0o755); os.environ["MUSIQUE_OSASCRIPT"] = str(OSA)

AFC = T / "afc"; AFC.write_text('#!/bin/bash\ncp "$5" "$6"\n'); AFC.chmod(0o755); os.environ["MUSIQUE_AFCONVERT"] = str(AFC)
(T / "Dropbox/Musique/Vidéo.mp4").write_bytes(b"v" * 900); f_, s_ = M.fichiers(C, {"p": "/Musique/Vidéo.mp4", "album": "A"}); ok(f_.suffix == ".mp4" and s_.name == "Vidéo.mp4.wav" and s_.exists() and s_.parent == M.DOSSIER and not (M.DOSSIER / "Vidéo.mp4").exists(), "vidéo : l'originale pour VirtualDJ, sa bande son pour le secours")
try: M.fichiers(C, {"p": "/Musique/Absente.mp4", "album": "A"}); ok(False, "vidéo absente")
except RuntimeError as e: ok("Dropbox" in str(e), "vidéo absente du Mac : signalée, jamais téléchargée")
v_ = M.programmes("A", {"fiche": {"date": "2026-12-31"}, "jeux": {"musique": {"moments": [{"id": "n", "h": "J+1 00:00", "t": [{"src": "alexis", "p": "/Musique/Vidéo.mp4"}], "pg": {"on": True, "r": 301}}]}}})[0]; ok(M.hms(M.depart(v_)) == "23:54:59", "5:01 à minuit : départ à " + M.hms(M.depart(v_)))
# carte son : la salle de Bingo Disco, jamais le casque sans le dire
M.SORTIES_BINGO = T / "sorties.json"; HP, SALLE, CASQUE = ("Haut-parleurs", "hp"), ("MIXSTREAM", "salle"), ("KT USB", "casque")
def carte_(L, defaut, r):
    M.cartes = lambda: (L, defaut); M.SORTIES_BINGO.unlink(missing_ok=True)
    if r is not None: M.SORTIES_BINGO.write_text(r if isinstance(r, str) else json.dumps(r))
    return M.sortie()
r_ = {"main_name": "MIXSTREAM", "cue_name": "KT USB"}
ok(carte_([HP, SALLE, CASQUE], "casque", r_) == ("salle", "MIXSTREAM", ""), "casque par défaut sur le Mac : le morceau sort dans la salle")
ok(carte_([HP, SALLE, CASQUE, ("SC LIVE 4", "sc")], "sc", r_) == ("", "SC LIVE 4", ""), "carte réglée sur le Mac par Alexis : c'est elle, même si une autre est notée dans Bingo Disco")
u_, n_, a_ = carte_([HP, CASQUE], "casque", r_); ok(u_ == "" and n_ == "KT USB" and "pas branchée" in a_ and "casque" in a_, "salle débranchée : sortie du Mac, et c'est dit")
ok(carte_([HP], "hp", None) == ("", "Haut-parleurs", "") and carte_([HP], "hp", {"main_name": None, "cue_name": None}) == ("", "Haut-parleurs", ""), "aucun réglage : sortie du Mac, sans alerte")
ok(carte_([SALLE, CASQUE], "casque", {"cue_name": "KT USB"})[0] == "salle" and "pas choisie" in carte_([HP, SALLE, CASQUE], "casque", {"cue_name": "KT USB"})[2], "salle jamais choisie : la seule autre carte, sinon une alerte")
ok("illisible" in carte_([HP], "hp", "{cassé")[2], "réglage illisible : sortie du Mac, et c'est dit")
def panne_(): raise OSError("x")
M.cartes = panne_; ok(M.sortie()[0] == "" and "illisibles" in M.sortie()[2], "CoreAudio muet : le morceau part quand même")
dits_, dit_ = [], M.dit; M.dit = dits_.append
for uid_, mot_ in (("salle", ""), ("refus", "refuse le morceau")):
    carte_([(SALLE[0], uid_), CASQUE], "casque", r_); t_ = M.heure() + 1.3; dits_.clear()
    M.jouer_mac({"titre": "x", "T": t_, "r": 0.0, "d": 0.0}, T / "x.mp3").wait(); ok((T / "carte.txt").read_text() == uid_ and any("MIXSTREAM" in d for d in dits_) and any("refuse" in d for d in dits_) == bool(mot_), "lecture confiée à la carte de la salle" if not mot_ else "carte qui refuse : repli annoncé")
M.dit = dit_; M.cartes = lambda: ([HP], "hp"); M.SORTIES_BINGO.unlink(missing_ok=True)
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

M.PREPARER, M.vdj_ouvert = 3, lambda: False


def essai(titre, f, r=6.0, dans=9.0, d=0.0, avec="vdj", tol=.05, s=0.0):
    global F
    F = f; X = {"cle": "A|m1", "fete": "", "moment": "Nouvelle année", "manque": "", "T": M.heure() + dans, "r": r, "d": d, "s": s, "avec": avec, "p": "/Musique/L'été à minuit.mp3", "titre": "L'été à minuit", "album": "A"}
    p = M.executer(C, X); k = next((k for k in (1, 2) if "minuit" in F.D[k]["f"] and F.D[k]["t"]), None)
    if k:
        e = F.pos(F.D[k]) - M.position(X, M.heure()); ok(abs(e) < tol, f"{titre} : platine {k}, écart {e * 1000:+.0f} ms")
    return X, k, p


if PARTIE == "calage":
    X, k, _ = essai("une platine joue, départ en retard de 120 ms, tempo +3 %", Faux())
    ok(k == 2 and not F.D[1]["t"] and F.D[1]["level"] == 1 and F.xf == .5 and F.smart and F.D[2]["pitch"] == 1, "autre platine baissée puis arrêtée, réglages remis")
    ok(max(i for i, s in enumerate(F.log) if s.startswith("deck 1 level 0")) > F.log.index("deck 2 play"), "l'autre platine ne baisse qu'après le départ")
    essai("avec un point de départ à 0:20", Faux(joue=(2,)), r=26.0, d=20.0)
    essai("départ déjà passé : pris en route", Faux(joue=()), r=60.0, dans=20.0)
    f = Faux(joue=(1, 2)); essai("les deux platines jouent", f)
if PARTIE == "calage2":
    f = Faux(); V = []; threading.Timer(8, lambda: V.append((f.D[1]["t"] is not None, f.D[1]["level"], f.D[2]["t"] is not None))).start()
    X, k, _ = essai("son qui commence plus tard", f, r=16, dans=17, s=12.0); i = next(i for i, z in enumerate(f.log) if z.startswith("deck 1 level")); ok(V == [(True, 1.0, True)] and not f.D[1]["t"] and i > f.log.index("smart_play on"), "l'autre platine continue, puis baisse au moment voulu"); ok(abs(M.heure() - M.relais(X) - M.FONDU - .7) < .8, "baisse commencée à l'instant demandé")
    f = Faux(); threading.Timer(9, lambda: f.D[2].update(t=None)).start(); X = essai("", f, r=16, dans=17, s=12.0)[0]; ok(f.D[1]["t"] is not None and f.D[1]["level"] == 1, "vidéo arrêtée à la main : la musique qui joue n'est pas coupée")
    f = Faux(); f.D[2].update(f=str(MP3), pos=2.0, t=time.time(), pitch=1.0); essai("programme rouvert pendant le morceau : pas de second départ", f, r=20, dans=18, s=6.0); ok(not any("load" in z or z.endswith(" play") for z in f.log), "aucun rechargement")
    f = Faux(); threading.Timer(2.7, lambda: f.D[2].update(f="/changé.mp3", pos=0.0)).start(); X, k, _ = essai("platine changée à la main juste avant", f, r=4, dans=9.5); ok(f.D[2]["f"].endswith("minuit.mp3"), "morceau rechargé")
    f = Faux(); f.muet = True; X, k, p = essai("", f); a = (T / "mac.txt").read_text().split("\n"); ok(k is None and p and abs(float(a[1]) - M.position(X, float(a[2]) + M.ECART)) < .01, "VirtualDJ muet : le Mac joue, même calage")
    X, k, p = essai("", Faux(), avec="mac"); ok(k is None and not F.log, "« Le Mac directement » : VirtualDJ n'est pas touché")
    ok(MP3.exists() and (M.DOSSIER / "L'été à minuit.mp3").exists() and C["vdj_mdp"] not in (M.MEMOIRE.read_text()), "copie de secours gardée, aucun mot de passe écrit")

if PARTIE == "refus":
    f = Faux(); f.refus = 4; N[:] = [0, 0]; _, k, p = essai("une question sur quatre refusée", f); ok(k == 2 and p is None and N[1] > 5, f"VirtualDJ garde le morceau malgré {N[1]} refus")
    stop_, v = threading.Event(), M.VDJ(P, "secret"); rates = []
    def curieux():
        while not stop_.is_set():
            time.sleep(.02)   # déjà bien plus que le vrai programme ; sans pause, elles accaparent le verrou
            try: v.lis("deck 1 play")
            except M.Refus as e: rates.append(e)
    L = [threading.Thread(target=curieux, daemon=True) for _ in range(3)]; [t.start() for t in L]; N[:] = [0, 0]
    _, k, p = essai("trois autres lectures du même programme en même temps", Faux()); stop_.set(); ok(k == 2 and p is None and not rates and N[1] == 0, f"une question à la fois : aucun refus sur {N[0]}")
    M.PREPARER = 25; f = Faux(); f.muet = True; threading.Timer(5, lambda: setattr(f, "muet", False)).start(); _, k, p = essai("VirtualDJ répond mal 5 s pendant la préparation", f, dans=26.0); ok(k == 2 and p is None, "préparation recommencée, le Mac n'a pas pris la place")
    f = Faux(); f.muet = True; t0 = time.time(); _, k, p = essai("", f, dans=22.0); ok(k is None and p is not None, "VirtualDJ en panne jusqu'au bout : le Mac joue")

# ---------- relais : Bingo Disco → le morceau → la suite
M.PAS = .3
g = M.programmes("A", ev(moment(pg={"on": True, "r": 5, "ia": {"apres": "vdj", "max4": True}}), moment(), moment(pg={"on": True, "r": 5, "avec": "mac", "ia": {"apres": "vdj"}}), moment(pg={"on": True, "r": 5, "ia": True})))
ok([(x["apres"], x["max4"]) for x in g] == [("vdj", True), ("integre", False), ("integre", False), ("integre", False)], "réglages de la suite lus ; absents à heure fixe : Bingo Disco reprend")
ok([M.programmes("A", ev(moment(**k)))[0]["apres"] for k in ({"fixe": False}, {"lien": "gateau", "h": "23:00"}, {"pg": {"on": True, "r": 5, "ia": {"apres": ""}}})][0] == "", "moment mobile sans suite choisie : rien ne change")
attends = lambda f, s=12: next((True for _ in range(int(s / .05)) if f() or time.sleep(.05)), False)
fini = lambda: attends(lambda: not M.EN_RELAIS)


def scene(f, bg, dans=5.0, suite="vdj", avec="vdj", cle="A|ia"):
    global F, BG
    F, BG = f, bg
    X = {"cle": cle, "fete": "", "moment": "Nouvelle année", "manque": "", "T": M.heure() + dans, "r": 1.0, "d": 0.0, "s": 0, "apres": suite, "max4": True, "avec": avec, "p": "/Musique/L'été à minuit.mp3", "titre": "L'été à minuit", "album": "A"}
    M.executer(C, X); return X, next((k for k in (1, 2) if "minuit" in F.D[k]["f"]), None)


def va(f, k, reste):
    """Le morceau de la platine k est à `reste` secondes de sa fin (il dure 200 s)."""
    f.D[k]["pos"] = 200.0 - reste; f.D[k]["t"] = time.time()


def stop(f, k, pos=30.0): f.D[k]["pos"], f.D[k]["t"] = pos, None


pauses = lambda b: b.log.count(("pause",)) + b.log.count(("lecture",))
if PARTIE == "relais":
    f, b = Faux(joue=()), FauxBingo(); f.auto = True; X, k = scene(f, b); ok(attends(lambda: b.source == "virtualdj") and b.mode == "automix", "AutoMix IA passe à VirtualDJ")
    vols = [e[1] for e in b.log if e[0] == "vol"]; j = b.log.index(("pause",)); ok(not b.joue and vols[:6] == sorted(vols[:6], reverse=True) and b.log[j - 1][1] == 0 and b.log[j + 1] == ("vol", 80, False), "Bingo Disco : fondu, pause, puis volume remis sans s'entendre")
    attends(lambda: M.heure() > X["T"] + 7, 15); ok(not f.auto and "automix on" not in f.log and f.D[k]["t"] and not any("skip" in z for z in f.log), "7 s après l'heure : AutoMix de VirtualDJ toujours coupé, le morceau ne peut pas sauter")
    va(f, k, 39); ok(attends(lambda: f.auto) and f.D[k]["t"], "à 40 s de la fin : AutoMix de VirtualDJ en route, le morceau continue")
    f.D[3 - k].update(f="/suite.mp3", pos=0.0, t=time.time()); time.sleep(.8); stop(f, k, 199.0)
    ok(fini() and not b.joue and b.source == "virtualdj" and M.lire_json(M.RELAIS, {}).get("fini"), "titre suivant vu : terminé, Bingo Disco reste en pause")
    n = len(b.log); M.reprendre(C, [X]); M.Relais(M.VDJ(P, "secret"), X, MP3, "vdj").demarrer(); time.sleep(.5); ok(len(b.log) == n and not M.EN_RELAIS, "programme rouvert ensuite : rien n'est refait")

    f, b = Faux(joue=()), FauxBingo(); f.liste = 0; X, k = scene(f, b); attends(lambda: M.heure() > X["T"] + 5); va(f, k, 8); time.sleep(3); ok(not f.auto and not b.joue, "aucun titre prêt : AutoMix pas lancé dans le vide")
    ok(attends(lambda: b.joue) and f.pos(f.D[k]) < 200.3 and fini() and b.vol == 80 and b.source == "bingo", "aucun titre prêt : Bingo Disco reprend avant la fin, sans silence, au bon volume")

if PARTIE == "relais2":
    f, b = Faux(joue=()), FauxBingo(); X, k = scene(f, b); attends(lambda: b.source == "virtualdj"); M.Relais.actif = "x"; fini(); n = pauses(b); M.reprendre(C, [X]); time.sleep(1); ok(M.EN_RELAIS and pauses(b) == n and not b.joue, "programme rouvert après minuit : reprend le relais sans rebasculer Bingo Disco")
    attends(lambda: M.heure() > X["T"] + 5); va(f, k, 30); ok(attends(lambda: f.auto), "… et va jusqu'au bout"); f.D[3 - k].update(f="/suite.mp3", pos=0.0, t=time.time()); stop(f, k, 199.0); fini()

    f, b = Faux(joue=()), FauxBingo(); X, k = scene(f, b); attends(lambda: b.source == "virtualdj"); stop(f, k); ok(fini() and not b.joue, "morceau arrêté à la main : rien n'est relancé")
    f, b = Faux(joue=()), FauxBingo(joue=False); X, k = scene(f, b); attends(lambda: b.source == "virtualdj"); ok(pauses(b) == 0, "Bingo Disco déjà arrêté : la bascule n'est pas touchée"); stop(f, k); fini()

if PARTIE == "secours":
    f, b = Faux(joue=()), FauxBingo(actif=False); X, k = scene(f, b); time.sleep(3); ok(not b.actif and b.source == "bingo" and not b.joue and not f.auto, "AutoMix IA éteint : il le reste, le morceau joue")
    attends(lambda: M.heure() > X["T"] + 5); va(f, k, 4); ok(attends(lambda: b.joue) and fini() and b.vol == 80, "… et Bingo Disco reprend à la fin")
    f, b = Faux(joue=()), FauxBingo(ia=False); X, k = scene(f, b); time.sleep(2); b.ok_ia = True; ok(attends(lambda: b.source == "virtualdj"), "AutoMix IA en panne puis revenu : le relais se fait"); stop(f, k); fini()
    f, b = Faux(joue=()), FauxBingo(); f.sourd = True; X, k = scene(f, b); attends(lambda: M.heure() > X["T"] + 5); va(f, k, 6); ok(attends(lambda: b.joue) and fini(), "VirtualDJ refuse son AutoMix : Bingo Disco reprend")
    f, b = Faux(joue=()), FauxBingo(); X, k = scene(f, b); attends(lambda: b.source == "virtualdj"); M.vdj_ouvert = lambda: True; f.muet = True; time.sleep(3); ok(not b.joue, "VirtualDJ ouvert mais ne répond plus : rien n'est lancé par-dessus")
    M.vdj_ouvert = lambda: False; ok(attends(lambda: b.joue) and fini(), "VirtualDJ planté pendant le morceau : Bingo Disco reprend")
    f, b = Faux(joue=()), FauxBingo(); o = f.script; f.script = lambda s, ex: "no" if "is_audible" in s else o(s, ex); scene(f, b); ok(fini() and b.joue and not b.log, "morceau parti mais inaudible : Bingo Disco ni baissé ni arrêté")
    f, b = Faux(joue=()), None; X, k = scene(f, b); ok(fini() and f.D[k]["t"], "Bingo Disco fermé : le morceau part quand même")
if PARTIE == "secours2":
    OSA.write_text(OSA.read_text().replace("sleep 1", "sleep 8"))   # le Mac joue 8 s
    f, b = Faux(joue=()), FauxBingo(); f.muet = True; scene(f, b); ok(attends(lambda: not b.joue), "VirtualDJ muet : le Mac joue, Bingo Disco baisse et se met en pause"); ok(attends(lambda: b.joue) and fini() and b.vol == 80 and b.source == "bingo", "… et reprend à la fin du morceau")
    f, b = Faux(joue=()), FauxBingo(); scene(f, b, suite="integre", avec="mac"); ok(attends(lambda: not b.joue) and not f.log, "« Le Mac » + Bingo Disco reprend : pause au départ, VirtualDJ pas touché")
    M.Relais.actif = "x"; fini(); b_ = M.lire_json(M.RELAIS, {}); ok(M.Relais(None, {"cle": "A|ia", "T": float(b_["cle"].split("|")[2])}, "", "integre").confirme() in (True, False), "relais du Mac relu après réouverture")
    f, b = Faux(joue=()), FauxBingo(); scene(f, b, suite="integre", avec="mac", cle="A|n2"); attends(lambda: not b.joue); ok(attends(lambda: b.joue) and fini() and b.vol == 80, "… puis reprise à son volume")
    f, b = Faux(joue=()), FauxBingo(); X, k = scene(f, b, suite="integre"); attends(lambda: not b.joue); time.sleep(1); stop(f, k); ok(attends(lambda: b.joue) and fini() and b.source == "bingo", "VirtualDJ + Bingo Disco reprend, morceau arrêté à la main : reprise aussi")
    f, b = Faux(joue=()), FauxBingo(); X, k = scene(f, b, suite="integre"); attends(lambda: not b.joue); time.sleep(1); X2, k2 = scene(f, b, suite="integre", cle="A|m2"); time.sleep(2); ok(not b.joue and len(M.EN_RELAIS) == 1, "un second moment pendant le premier : pas de reprise entre les deux"); va(f, next(k for k in (1, 2) if f.D[k]["t"]), 3); ok(attends(lambda: b.joue) and fini(), "… reprise à la fin du second")

if PARTIE == "plafond":
    Y = lambda dans, **k: dict({"cle": "A|p", "fete": "", "moment": "Nouvelle année", "T": M.heure() + dans, "r": 1.0, "d": 0.0, "avec": "vdj", "apres": "vdj", "max4": True}, **k); etat = lambda: M.lire_json(M.PLAFOND, {}).get("A|p")
    raz = lambda: M.PLAFOND.unlink(missing_ok=True); base = ["no:1", "salsa"]; y = Y(3600)
    BG = FauxBingo(); M.plafond([y]); ok(BG.sans == base + ["no:5"], "5★ mis de côté avant le départ, autres filtres gardés"); BG.sans.append("disco"); n = len(BG.log); M.plafond([y]); ok(len(BG.log) == n, "déjà fait : rien n'est réécrit")
    M.plafond([dict(y, T=None)]); ok("no:5" in BG.sans, "heure en attente : le plafond reste"); M.plafond([Y(-5)]); ok(BG.sans == base + ["disco"] and etat()["fini"], "passé le départ (programme rouvert compris) : 5★ rendus, filtres changés entre-temps gardés")
    n = len(BG.log); M.plafond([Y(-5)]); M.plafond([y]); ok(len(BG.log) == n, "une seule fois par moment")
    raz(); BG = FauxBingo(); M.plafond([y]); BG.sans.remove("no:5"); M.plafond([y]); M.plafond([y]); ok("no:5" not in BG.sans, "5★ remis à la main : pas remis de côté"); BG.sans.append("no:5"); M.plafond([Y(-5)]); ok("no:5" in BG.sans, "… et s'il les écarte ensuite lui-même, ils le restent")
    raz(); BG = FauxBingo(); BG.sans.append("no:5"); M.plafond([y]); M.plafond([Y(-5)]); ok("no:5" in BG.sans, "5★ déjà écartés par Alexis avant : jamais rendus par le programme")
    raz(); BG = FauxBingo(); M.plafond([y]); M.plafond([]); ok(BG.sans == base, "moment supprimé ou réglage coupé : 5★ rendus")
    raz(); BG = FauxBingo(ia=False)
    try: M.plafond([y]); ok(False, "panne")
    except M.Refus: ok(etat() is None, "Bingo Disco en panne : noté comme pas fait"); BG.ok_ia = True; M.plafond([y]); ok("no:5" in BG.sans, "… puis réessayé")
    dits = []; M.dit = dits.append; vus = set(); BG = FauxBingo(actif=False); M.controler([y], {}, vus); M.controler([y], {}, vus); ok(len(dits) == 1 and "ÉTEINT" in dits[0] and not BG.actif, "AutoMix IA éteint : dit à l'ouverture, une fois, sans l'allumer")
    y2 = dict(y, T=M.heure() + 600); M.controler([y2], {}, vus); ok("ÉTEINT" in dits[1] and len(dits) == 3 and "sortirait sur" in dits[2], "… et redit 15 min avant le départ, avec la carte son qui servirait"); BG = None; dits.clear(); M.controler([y], {}, set()); ok("Ouvre Bingo Disco" in dits[0], "Bingo Disco fermé : dit aussi")
    ok(M.controler([Y(3600, apres="")], {}, set()) is None and len(dits) == 1, "moment sans suite prévue : rien à contrôler")
    # la vraie boucle, du plafond au relais
    M.dit = print; raz(); BG = b = FauxBingo(); F = f = Faux(joue=())
    class RR: verrou = threading.Lock(); L = [dict(Y(22), p="/Musique/L'été à minuit.mp3", titre="L'été", album="A", manque="", s=0, r=1.0)]
    threading.Thread(target=M.boucle, args=(C, RR), daemon=True).start(); ok(attends(lambda: "no:5" in b.sans) and b.joue, "boucle : 5★ écartés au démarrage"); ok(attends(lambda: b.source == "virtualdj", 30) and "no:5" not in b.sans and not b.joue, "boucle : au départ, 5★ rendus et relais fait")

# ---------- la soirée : phases, retard, main, révélation, ▶ et ■
auj = datetime.now(M.PARIS).date().isoformat(); J0 = M.instant(auj, 0)
piste = [{"src": "alexis", "p": "/Musique/L'été à minuit.mp3", "titre": "L'été", "artiste": "Zoé", "d": 0}]


def lien_de(L=(), **k):
    """Une fête en cours, sans passer par l'espace : L = moments déjà lus."""
    R = M.Reglages(C); R.S = {"A": dict({"jour": M.heure() - 20 * 3600, "fete": "Réveillon", "L": list(L), "actions": [], "phases": [], "reel": M.reel({}), "extraits": []}, **k)}; R.L = list(L); R.lien = M.Lien(C, R); return R, R.lien


def mo(cle, dans, fixe=False, **k):
    return dict({"cle": "A|" + cle, "fete": "", "moment": cle, "manque": "", "T": M.heure() + dans, "r": 1.0, "d": 0.0, "s": 0.0, "dur": 200, "avec": "vdj", "apres": "integre", "max4": False, "fixe": fixe, "rv": False,
                 "p": "/Musique/L'été à minuit.mp3", "titre": "L'été", "album": "A"}, **k)


if not PARTIE.startswith("dansvdj"):
    M.DansVDJ.possible = lambda self: False   # ici : la méthode de secours, platine à platine


def tourne(R):
    threading.Thread(target=R.lien.fil, daemon=True).start(); threading.Thread(target=M.boucle, args=(C, R), daemon=True).start()


parti = lambda f: next((k for k in (1, 2) if "minuit" in f.D[k]["f"] and f.D[k]["t"]), None)
if PARTIE == "soiree":
    d = {"fiche": {"date": auj, "titre": "R"}, "rep": {"table_h": "20:00", "bal_h": "23:00", "fin": "04:00"}, "jeux": {"musique": {"moments": [
        {"id": "n", "l": "Minuit", "lien": "nouvelan", "h": "J+1 00:00", "t": piste, "pg": {"on": True, "r": 5}}, {"id": "g", "l": "Gâteau", "lien": "gateau", "t": piste},
        {"id": "b", "l": "Bal", "lien": "bal", "t": piste, "pg": {"on": True, "r": 5}}, {"id": "z", "l": "Ambiance", "h": "22:00", "ia": {"on": True, "evt": "danse  forte", "raz": True}}, {"id": "k", "l": "Fixe", "h": "22:10", "fixe": True, "t": piste, "pg": {"on": True, "r": 5}}],
        "phases": [{"id": "danse", "mode": "mix", "styles": ["disco"], "titres": [{"src": "alexis", "p": "/Musique/L'été à minuit.mp3", "titre": "L'été"}, {"titre": "à trouver"}], "a": {"max4": True}}, {"id": "repas"}, {"id": "dessert", "mode": "liste"}, {"id": "fin", "mode": "?"}, {"id": "x"}],
        "reel": {"retard": 15, "main": False, "annule": ["b"], "maj": 5}}}}
    P_ = {p["id"]: p for p in M.phases(d)}; ok([P_[i]["de"] and round((P_[i]["de"] - J0) / 60) for i in ("repas", "dessert", "danse", "fin")] == [1200, None, 1380, 1635] and len(P_) == 4, "heures des phases : questionnaire, dessert à déclarer, fin 45 min avant")
    ok(P_["danse"]["titres"] == [{"path": str(MP3), "artiste": "", "titre": "L'été"}] and P_["fin"]["mode"] == "ia" and P_["danse"]["a"]["max4"], "titres retrouvés dans le Dropbox du Mac, « à trouver » ignorés")
    L = M.programmes("A", d); ok([(x["cle"], x["fixe"]) for x in L] == [("A|n", True), ("A|b", False), ("A|k", True)], "heure fixe : nouvelle année ou case cochée")
    ok([x["cle"] for x in M.extraits("A", d)] == ["A|g", "A|b"], "extraits ▶ : moments sans heure fixe qui ont un morceau")
    A = M.actions(L, d, "A"); ok([(a["cle"], a["evt"], a["raz"], a["musique"]) for a in A] == [("A|z", "danse  forte", True, False)], "moment sans musique qui règle AutoMix IA")
    BG = b = FauxBingo(); R, S_ = lien_de(L, reel=M.reel(d), extraits=M.extraits("A", d), phases=M.phases(d)); E = {x["cle"]: S_.effectif(x) for x in L}
    ok([round(E[c]["T"] - E[c]["T0"]) for c in ("A|n", "A|b", "A|k")] == [0, 900, 0], "retard de 15 min : seul le moment mobile se décale"); ok(S_.annule("A|b") and not S_.annule("A|n") and not S_.main(), "sans Bingo Disco, la fiche fait foi")
    ok(M.cle_de(E["A|b"]) == M.cle_de(L[1]), "un retard ne fait pas partir deux fois"); b.prog["retard"] = 15; S_.passer(); p = b.recu[0]; ok(p["reel"]["annule"] == ["A|b"] and len(p["phases"]) == 4 and len(p["extraits"]) == 2 and "x" not in json.dumps(p["reel"]["main"]), "phases, départs et extraits déposés dans Bingo Disco")
    n = len(b.recu); S_.passer(); ok(len(b.recu) == n, "rien de neuf : simple lecture"); b.prog.update(retard=30, main=True); S_.passer(); ok(S_.retard("A") == 1800 and S_.main() and S_.raison(S_.effectif(dict(L[1], cle="A|b2"))) == "tu as la main" and S_.raison(E["A|n"]) == "", "« TU AS LA MAIN » : le mobile ne part pas, l'heure fixe part")
    b.prog = None
    try: S_.passer(); ok(False, "ancienne version")
    except M.Refus as e: ok("ne connaît pas encore" in str(e), "ancienne version de Bingo Disco : dit clairement, la fiche fait foi")
    # révélation
    x = mo("rev", 500, True, rv=True); R, S_ = lien_de([x]); T = lambda: S_.effectif(x)["T"]; ok(T() == x["T"], "révélation jamais lue : heure du moment")
    S_.V.etats["A"] = {"t0": 1000 * (x["T"] + 300), "pause": 0}; ok(abs(T() - x["T"] - 300) < .01, "révélation décalée : la musique suit"); S_.V.etats["A"] = {"t0": 1e12, "pause": 5000}; ok(T() is None and S_.paquet()["departs"] == [], "révélation en pause : la musique attend")
    ok(M.deja_parti(S_.effectif(dict(x, T=None)), {}) is False and M.deja_parti(x, {M.cle_de(x): time.time() - 60}) and not M.deja_parti(x, {M.cle_de(x): time.time() - 7200}), "répétition l'après-midi : le vrai départ a quand même lieu")
    # réglages d'AutoMix IA
    BG = b = FauxBingo(); M.regler_ia(A[0]); ok([z[0] for z in b.log] == ["evenements", "reoffrir"], "réglages rappelés, puis titres reproposés")
    try: M.regler_ia(dict(A[0], evt="Rien")); ok(False, "inconnu")
    except M.Refus as e: ok("Danse Forte" in str(e), "réglages introuvables : les noms enregistrés sont donnés")
if PARTIE == "main":
    F = f = Faux(joue=()); BG = b = FauxBingo(); b.source = "virtualdj"; R, S_ = lien_de([mo("Mobile", 8)]); tourne(R); attends(lambda: b.prog["departs"]); b.prog["departs"][0]["annule"] = True; time.sleep(9); ok(not parti(f) and b.joue, "annulé dans la régie : rien ne part")
    b.prog["departs"] = []; R.L = R.S["A"]["L"] = [mo("Deux", 8)]; time.sleep(4.5); b.prog["main"] = True; time.sleep(4); ok(not parti(f) and b.joue, "« TU AS LA MAIN » pendant la préparation : le mobile ne part pas")
    R.L = R.S["A"]["L"] = [mo("Fixe", 7, True)]; ok(attends(lambda: parti(f)) and attends(lambda: not b.joue), "… mais l'heure fixe part quand même")
if PARTIE == "extrait":
    F = f = Faux(joue=()); BG = b = FauxBingo(); m_ = mo("gateau", 3600); R, S_ = lien_de([m_], extraits=[dict(mo("gateau", 0), T=None, libre=True, d=20.0, r=20.0)]); tourne(R); attends(lambda: b.recu); t = time.time()
    b.prog["lancer"] = {"cle": "A|gateau", "le": time.time(), "stop": False}; ok(attends(lambda: parti(f)) and time.time() - t < 6, f"▶ : l'extrait part en {time.time() - t:.0f} s"); k = parti(f); ok(abs(f.pos(f.D[k]) - 20) < 1.5, f"… depuis son point de départ ({f.pos(f.D[k]):.1f} s)")
    ok(attends(lambda: not b.joue) and attends(lambda: b.recu[-1]["en_jeu"]), "Bingo Disco se tait, ■ s'affiche"); time.sleep(1.5); b.prog["lancer"] = {"cle": "A|gateau", "le": time.time(), "stop": True}
    ok(attends(lambda: b.joue, 6) and not f.D[k]["t"] and fini() and b.vol == 80, "■ : le morceau baisse, Bingo Disco reprend"); ok(M.cle_de(S_.effectif(m_)) in M.lire_json(M.JOURNAL, {}), "lancé au doigt : il ne repartira pas tout seul à son heure")
if PARTIE == "attente":
    F = f = Faux(joue=()); BG = b = FauxBingo(); b.source = "virtualdj"; R, S_ = lien_de([mo("Minuit", 7, True), mo("Mobile", 10)]); D_ = []; dit_ = M.dit; M.dit = lambda z: (D_.append(z), dit_(z)); tourne(R)
    ok(attends(lambda: parti(f)) and attends(lambda: any("attend la fin" in z for z in D_), 15), "l'heure fixe est prioritaire, le mobile attend"); k = parti(f); n = sum("load" in z for z in f.log); time.sleep(4); ok(sum("load" in z for z in f.log) == n, "… il ne coupe pas le morceau")
    va(f, k, 1); ok(attends(lambda: sum("load" in z for z in f.log) > n, 12) and attends(lambda: parti(f)), "… puis il part, depuis son début")

if PARTIE == "bascule":
    b = FauxBingo(); f = Faux(joue=()); f.demarre = "/suivant.mp3"; BG, F = b, f; R, S_ = lien_de(); B = M.Bascule(C, R); threading.Thread(target=B.fil, daemon=True).start(); time.sleep(1.5); joue = lambda: [k for k in (1, 2) if f.D[k]["t"]]
    b.source = "virtualdj"; time.sleep(2.5); ok(b.joue and not joue() and S_.paquet()["en_jeu"]["nom"] == "Passage à VirtualDJ", "clic sur VirtualDJ : visible dans la régie, le titre en cours continue"); b.reste = 5
    ok(attends(lambda: joue() and not b.joue and b.vol == 80), "fin du titre : VirtualDJ démarre, Bingo Disco baisse et se met en pause"); time.sleep(1.5); ok(not M.EN_COURS, "bascule finie")
    b.reste = 100; b.source = "bingo"; time.sleep(2); ok(joue() and not b.joue and not f.auto, "retour : le titre de VirtualDJ va jusqu'à sa fin"); va(f, joue()[0], 4); ok(attends(lambda: b.joue and not joue() and not M.EN_COURS, 14) and f.D[1]["level"] == f.D[2]["level"] == 1, "Bingo Disco passe au titre suivant, VirtualDJ s'arrête, niveaux remis")
    time.sleep(1.5); b.source = "virtualdj"; time.sleep(2); b.titre = "B"; ok(attends(lambda: joue() and not b.joue, 6), "⏭ : bascule tout de suite")
    time.sleep(1.5); b.source = "bingo"; attends(lambda: M.EN_COURS); time.sleep(.5); M.EN_COURS["bascule"].stop = True; ok(attends(lambda: not M.EN_COURS) and f.auto and joue() and not b.joue, "■ : annulée, l'AutoMix de VirtualDJ remis"); time.sleep(1)
    b.source = "virtualdj"; time.sleep(2); ok(joue() and not b.joue, "déjà dans VirtualDJ : rien ne bouge")
    for k in (1, 2): stop(f, k)
    b.props = []; f.auto = False; b.source = "bingo"; time.sleep(1.5); b.joue = True; b.reste = 100; f.liste = 0; b.source = "virtualdj"; time.sleep(2); b.reste = 5; time.sleep(3); ok(b.joue and not joue(), "aucun titre prêt dans VirtualDJ : Bingo Disco continue")
    b = FauxBingo(); BG = b; B2 = M.Bingo(); B2.regler_volume(64); B2.taire(); time.sleep(1); b.joue, b.titre = True, "B"; ok(attends(lambda: not b.joue, 4), "pause tombée pendant un enchaînement de Bingo Disco : le titre entrant est aussi mis en pause")
    b.titre = "C"; B2.taire(); B2.bascule(True); b.titre = "D"; time.sleep(2); ok(b.joue, "reprise demandée juste après : elle n'est jamais annulée")
    b = FauxBingo(); b.source = "virtualdj"; f = Faux(joue=()); f.demarre = "/suivant.mp3"; BG, F = b, f; B2 = M.Bascule(C, R); B.pas = lambda: None; M.EN_COURS.clear(); B2.pas(); ok("bascule" in M.EN_COURS and b.joue, "VirtualDJ déjà choisi à l'ouverture, Bingo Disco joue : passage prévu à la fin du titre")
    M.EN_COURS.clear(); b = FauxBingo(); b.source = "virtualdj"; f = Faux(); vrai_ = f.script; BG, F = b, f; G = M.Garde(dict(C, vdj_port=1), R); G.pas(); un = not M.EN_COURS; G.pas(); G.pas(); ok(un and "Network Control" in S_.paquet()["en_jeu"]["titre"], "VirtualDJ choisi mais muet : alerte rouge dans la régie"); G.c = C; G.pas(); ok(not M.EN_COURS, "il répond : l'alerte s'efface")
    b.source = "bingo"; G.c = dict(C, vdj_port=1); G.pas(); G.pas(); ok(not M.EN_COURS, "Bingo Disco choisi : pas d'alerte")
if PARTIE == "auto":
    M.relire_fondu(); a = M.FONDU; M.REGLAGES_VDJ = T / "settings.xml"; M.REGLAGES_VDJ.write_text("<settings>\n <fadeLength>2.0</fadeLength>\n</settings>"); M.relire_fondu(); ok((a, M.FONDU) == (3.0, 2.0), "fondu relu dans VirtualDJ, 3 s s'il est illisible")
    m_ = lambda **k: M.programmes("A", ev(moment(**dict({"lien": "gateau", "h": "23:00", "pg": {"on": True}}, **k))))
    d = ev(moment(lien="", h="23:00", pg={"on": True})); d["jeux"]["musique"]["moments"][0]["t"][1]["d"] = 54; g = M.programmes("A", d)[0]; ok(g["auto"] and not g["manque"] and M.hms(M.depart(g)) == "23:00:00" and g["d"] == 54 and g["apres"] == "integre", "moment mobile : enchaîné par l'Automix, à l'heure, depuis 0:54, aucun instant demandé")
    ok([M.programmes("A", ev(moment(**k)))[0]["auto"] for k in ({}, {"pg": {"on": True, "r": 5, "mode": "auto"}}, {"lien": "", "h": "22:00", "pg": {"on": True, "r": 5}}, {"lien": "", "h": "22:00", "pg": {"on": True, "r": 5, "mode": "pile"}})] == [False, True, False, False], "nouvelle année et instants déjà réglés : pile à l'heure")
    b = FauxBingo(joue=False); b.source = "virtualdj"; f = Faux(joue=(1,)); f.auto = True; BG, F = b, f; X = mo("g", 5, d=54.0, r=54.0, auto=True); t = X["T"]; M.executer(C, X); k = parti(f)
    ok(k == 2 and abs(f.pos(f.D[2]) - 54 - (M.heure() - t)) < 1 and f.auto and not any("automix off" in z or "load" in z for z in f.log), "l'Automix le mélange lui-même, à 0:54, sans être arrêté"); time.sleep(2.5); R, S_ = lien_de(); ok(not f.D[1]["t"] and "l'Automix continue" in S_.paquet()["en_jeu"]["titre"], "affiché dans la régie")
    f.suivant = "/apres.mp3"; next(iter(M.EN_COURS.values())).stop = True; ok(attends(lambda: f.D[1]["f"] == "/apres.mp3" and f.D[1]["t"]) and attends(lambda: not M.EN_COURS), "■ : l'Automix passe au suivant")
    f = Faux(joue=(1,)); f.auto = False; BG, F = b, f; X = mo("h", 4, d=20.0, r=20.0, auto=True); M.executer(C, X); k = parti(f); ok(k == 2 and f.pos(f.D[2]) > 20 and not f.D[1]["t"], "Automix éteint : platine libre, au point de départ"); [setattr(r, "stop", True) for r in M.EN_COURS.values()]; fini()
    f = Faux(joue=(1,)); f.auto = f.sourd = True; BG, F = b, f; X = mo("i", 4, auto=True); M.executer(C, X); ok(parti(f) == 2, "liste AutoMix refusée : platine libre"); [setattr(r, "stop", True) for r in M.EN_COURS.values()]; fini()
    b = FauxBingo(); f = Faux(joue=()); BG, F = b, f; OSA.write_text(OSA.read_text().replace("sleep 1", "sleep 9")); p = M.executer(C, mo("j", 4, auto=True)); ok(p and not f.log and attends(lambda: not b.joue) and fini() and b.joue, "« Bingo Disco » choisi : il se tait, puis reprend")
if PARTIE == "choix":
    b = FauxBingo(joue=False); b.source = "virtualdj"; f = Faux(joue=(1,)); f.auto = True; va(f, 1, 100); BG, F = b, f; X = mo("a", 7, True); M.executer(C, X); ok(f.log.index("automix off") < next(i for i, z in enumerate(f.log) if "load" in z) and parti(f) == 2, "AutoMix en route : arrêté avant le chargement, morceau parti sur la platine libre"); [setattr(r, "stop", True) for r in M.EN_COURS.values()]; fini()
    f = Faux(joue=(1,)); f.auto = True; va(f, 1, 4); f.D[2]["f"] = "/suivant.mp3"; BG, F = b, f
    threading.Timer(2, lambda: (va(f, 2, 150), stop(f, 1))).start(); X = mo("b2", 12, True); M.PREPARER = 11; M.executer(C, X); ok(parti(f) == 1 and f.D[2]["t"] is None, "titre en cours trop court : AutoMix enchaîne d'abord, puis le morceau prend la platine libérée"); [setattr(r, "stop", True) for r in M.EN_COURS.values()]; fini(); M.PREPARER = 3
    f = Faux(joue=(1,)); f.auto = True; va(f, 1, 100); BG, F = b, f; n = [0]
    def non(): n[0] += 1; return "annulé" if n[0] > 3 else ""
    try: M.executer(C, mo("c", 8, True), non); ok(False, "annulé")
    except M.Change: ok(f.auto and f.D[1]["t"] and not parti(f), "annulé pendant la préparation : AutoMix remis, rien n'est parti")
    b = FauxBingo(); f = Faux(joue=()); BG, F = b, f; OSA.write_text(OSA.read_text().replace('"$7" >', '"$7" "$8" >').replace("sleep 1", "sleep 9")); p = M.executer(C, mo("d", 6, True)); ok((T / "mac.txt").read_text().split("\n")[3] == "0.512", "joué au niveau de Bingo Disco"); ok(p and not f.log and attends(lambda: not b.joue), "« Bingo Disco » choisi : VirtualDJ n'est pas touché, Bingo Disco se tait"); ok(fini() and b.joue, "… puis Bingo Disco reprend")
    b = FauxBingo(joue=False); b.source = "virtualdj"; f = Faux(joue=(1,)); f.auto = True; X, k = scene(f, b, suite="integre", cle="A|c1"); ok(k == 2 and attends(lambda: M.lire_json(M.RELAIS, {}).get("ia")), "« VirtualDJ » choisi : AutoMix IA garde la suite"); time.sleep(6); va(f, 2, 20)
    ok(attends(lambda: f.auto), "AutoMix de VirtualDJ remis en route avant la fin"); f.D[1].update(f="/suivant.mp3", pos=0.0, t=time.time()); time.sleep(1.5); stop(f, 2); ok(fini() and not b.joue and b.source == "virtualdj" and not any(z[0] in ("mode", "source") for z in b.log), "Bingo Disco ne repart pas, le bouton n'a pas bougé")
    b = FauxBingo(joue=False); b.source, b.actif = "virtualdj", False; f = Faux(joue=(1,)); f.auto = True; X, k = scene(f, b, suite="integre", cle="A|c2"); time.sleep(6); va(f, 2, 20); ok(attends(lambda: f.auto), "AutoMix IA éteint : l'AutoMix de VirtualDJ, qui tournait, est quand même remis"); f.D[1].update(f="/suivant.mp3", pos=0.0, t=time.time()); time.sleep(1.5); stop(f, 2); fini()
    b = FauxBingo(); b.source = "virtualdj"; f = Faux(joue=()); X, k = scene(f, b, suite="integre", cle="A|c3"); ok(attends(lambda: not b.joue), "Bingo Disco jouait encore : il se tait"); b.source = "bingo"; ok(attends(lambda: M.lire_json(M.RELAIS, {}).get("suite") == "integre") or M.lire_json(M.RELAIS, {}).get("ia"), "rebasculé pendant le morceau"); f.liste = 0; va(f, k, 2); ok(fini() and b.joue, "aucun titre prêt dans VirtualDJ : Bingo Disco reprend, jamais de silence")
if PARTIE == "dans":
    def dans_(b, X, encore=None):
        global BG, F
        F, BG = Faux(joue=()), b; b.automix = True; M.DansBingo.AVANT, M.DansBingo.POSER = 11, 9; return M.executer(C, X, encore)
    vrai_ = lambda b: b.cours[1] + time.time() - b.cours[2]; ecart_ = lambda b, X: vrai_(b) - M.position(X, M.heure())
    b = FauxBingo(); X = mo("a", 40, True, r=30.0, d=2.0, fin=45.0, puis={"p": "/Musique/Vidéo.mp4", "titre": "Suite"}); p = dans_(b, X); ok(p is None and "minuit" in b.cours[0] and not F.log and b.joue, "« Bingo Disco » choisi : le morceau passe dans son Automix, ni Mac ni VirtualDJ")
    ok(abs(ecart_(b, X)) < .35, f"départ à l'heure, à 0:02 (écart {ecart_(b, X) * 1000:+.0f} ms avant apprentissage)"); R, S_ = lien_de(); ok("sortie à 0:45" in S_.paquet()["en_jeu"]["titre"], "affiché dans la régie, avec sa sortie")
    ok(attends(lambda: M.DansBingo.MEMO.exists(), 9), "délai mesuré"); v = json.loads(M.DansBingo.MEMO.read_text())["delai"]; ok(abs(v - .45) < .07, f"délai appris : {v} s pour 0,45 s vrai")
    (T / "Dropbox/Musique/Choisi.mp3").write_bytes(b"c"); M.CHOIX["apres"] = {"path": str(T / "Dropbox/Musique/Choisi.mp3"), "titre": "Choisi"}; time.sleep(1.5); ok(b.posts[-1].endswith("Choisi.mp3"), "« Après » touché pendant le morceau : son choix remplace la fiche"); M.CHOIX.clear(); time.sleep(1.5); ok(b.posts[-1].endswith("Vidéo.mp4"), "choix effacé : retour au deuxième morceau de la fiche")
    while vrai_(b) < 41: time.sleep(.1)
    ok("minuit" in b.cours[0], "avant la sortie, le morceau joue toujours"); ok(attends(lambda: "Vidéo" in b.cours[0], 8) and abs(b.sorties[-1][1] + .45 - 45) < .15, f"point de sortie : suivant enchaîné à {b.sorties[-1][1] + .45:.2f} s"); ok(fini() and [x.rsplit("/", 1)[-1] for x in b.liste] == ["en cours.mp3", "Vidéo.mp4", "Choisi.mp3", "Vidéo.mp4"], "suivi terminé, liste Automix rendue comme avant")
    b = FauxBingo(); b.refus = 3; X = mo("b", 20, True, r=8.0); dans_(b, X); time.sleep(1); ok(abs(ecart_(b, X)) < .08, f"essai suivant, délai connu : {ecart_(b, X) * 1000:+.0f} ms"); next(iter(M.EN_COURS.values())).stop = True; ok(attends(lambda: "autre" in b.cours[0], 12) and fini(), "■ : titre suivant")
    b = FauxBingo(); b.cours[3] = 200.0; b.pil = "Tu as choisi la suite : je ne touche à rien."; b.apres = str(T / "Dropbox/Musique/Choisi.mp3"); b.liste.append(b.apres); X = mo("e", 15, True, r=1.0, puis={"p": "/Musique/Vidéo.mp4", "titre": "Suite"}); dans_(b, X); time.sleep(2); ok("minuit" in b.cours[0] and b.posts[-1].endswith("Choisi.mp3"), "« Ensuite » touché avant minuit : le choix passe juste après le morceau"); [setattr(r, "stop", True) for r in M.EN_COURS.values()]; fini()
    b = FauxBingo(); b.cours[3] = 12.0; X = mo("c", 15, True, r=1.0); dans_(b, X); ok(len(b.sorties) == 2 and "minuit" in b.cours[0], "titre en cours trop court : le suivant passe avant, le morceau part à l'heure"); [setattr(r, "stop", True) for r in M.EN_COURS.values()]; fini()
    b = FauxBingo(); b.automix = True; X = mo("d", 5, auto=True, d=20.0, r=20.0); dans_(b, X); ok(vrai_(b) > 20 and "minuit" in b.cours[0], "« enchaîné par l'Automix » : au point de départ"); [setattr(r, "stop", True) for r in M.EN_COURS.values()]; fini()
if PARTIE == "dansvdj3":
    # minuit dans l'AutoMix de VirtualDJ, qui reste allumé
    P2 = {"p": "/Musique/Vidéo.mp4", "titre": "Suite"}
    def neuf(**k):
        global BG, F
        b = FauxBingo(joue=False); b.source = "virtualdj"; f = Faux(joue=(1,)); f.auto = True; f.__dict__.update(k); BG, F = b, f; return b, f
    joue_ = lambda f, n: next((k for k in (1, 2) if n in f.D[k]["f"] and f.D[k]["t"]), None)
    bon = lambda f, X, k: abs(f.pos(f.D[k]) - M.position(X, M.heure()))
    # Alexis passe à Bingo Disco pendant le titre qui suit minuit
    R, S_ = lien_de(); b, f = neuf(); B = M.Bascule(C, R); X = mo("w1", 9, True, r=3.0, fin=9.0, puis=P2); threading.Thread(target=lambda: [time.sleep(.3) or B.pas() for _ in range(400)], daemon=True).start(); time.sleep(1); M.executer(C, X); k = parti(f)
    b.source = "bingo"; time.sleep(1); b.source = "virtualdj"; ok(attends(lambda: M.heure() > X["T"] + 3, 9) and f.D[k]["t"] and f.auto, "clic avant l'heure : minuit n'est pas touché")
    ok(attends(lambda: joue_(f, "Vidéo"), 15), "sortie faite"); time.sleep(3); n = 3 - k; b.source = "bingo"; time.sleep(3); ok(f.D[n]["t"] and not b.joue and not f.auto, "clic sur Bingo Disco : le titre continue, sans enchaîner"); b.joue = True; f.log.clear()
    ok(attends(lambda: not f.D[1]["t"] and not f.D[2]["t"], 10) and b.joue and not f.auto and f.D[n]["level"] == 1 and sum("level" in z for z in f.log) > 15, "titre lancé dans Bingo Disco : VirtualDJ baisse progressivement, puis s'arrête"); ok(attends(lambda: not M.EN_COURS, 5), "bascule finie")
    b, f = neuf(); b.source, b.joue = "bingo", True; B2 = M.Bascule(C, R); B.pas = lambda: None; M.EN_COURS.clear(); B2.pas(); B2.pas(); ok(b.joue and not f.D[1]["t"] and not f.auto, "ouvert alors que les deux jouent, Bingo Disco choisi : VirtualDJ baisse et s'arrête")
    b, f = neuf(); b.vide = True; B2 = M.Bascule(C, R); B2.pas(); b.source = "bingo"; B2.pas(); f.D[1].update(pos=194.0, t=time.time()); B2.pas(); ok(attends(lambda: B2.pas() or b.joue, 16) and b.posts == ["/Musique/proposé.mp3"], "lecteur de Bingo Disco vide : un titre de l'IA y est lancé")

if PARTIE == "dansvdj":
    # minuit dans l'AutoMix de VirtualDJ, qui reste allumé
    P2 = {"p": "/Musique/Vidéo.mp4", "titre": "Suite"}
    def neuf(**k):
        global BG, F
        b = FauxBingo(joue=False); b.source = "virtualdj"; f = Faux(joue=(1,)); f.auto = True; f.__dict__.update(k); BG, F = b, f; return b, f
    joue_ = lambda f, n: next((k for k in (1, 2) if n in f.D[k]["f"] and f.D[k]["t"]), None)
    bon = lambda f, X, k: abs(f.pos(f.D[k]) - M.position(X, M.heure()))
    b, f = neuf(); X = mo("v1", 9, True, r=3.0, fin=16.0, puis=P2); M.executer(C, X); k = parti(f); ok(k == 2 and "automix off" not in f.log and f.auto, "enchaîné par l'AutoMix, jamais éteint")
    ok(attends(lambda: M.heure() > X["T"], 9) and bon(f, X, k) < .06, f"à l'heure dite, l'instant choisi tombe juste ({bon(f, X, k) * 1000:.0f} ms)")
    ok(attends(lambda: joue_(f, "Vidéo"), 25) and abs(f.pos(f.D[k]) - 16) < 1.2 and "automix off" not in f.log, f"point de sortie : l'AutoMix enchaîne sur le titre prévu ({f.pos(f.D[k]):.1f} s)")
    ok(f.cues == {"8": ["5ms", "Alexis"], "1": ["16000ms", "SORTIE"]}, "repère SORTIE posé, celui d'Alexis intact"); time.sleep(2); f.D[3 - k]["pos"], f.D[3 - k]["t"] = 197.0, time.time(); time.sleep(1); f.D[k].update(f="/ia.mp3", pos=0.0, t=time.time()); ok(fini(), "puis il continue avec les titres de l'IA")
    b, f = neuf(); X = mo("v2", 9, True, r=3.0, fin=16.0, puis=P2); M.executer(C, X); k = parti(f); time.sleep(5); b.vsuite = [{"nom": "Sien", "auto": False}]; f.script('automix_add_next "/sien.mp3"', True); time.sleep(1.5); ok(f.D[k]["t"] and "minuit" in f.D[k]["f"], "un titre envoyé par Alexis pendant le morceau ne le coupe pas")
    ok(attends(lambda: joue_(f, "sien"), 20) and abs(f.pos(f.D[k]) - 16) < 1.2, "il passe à la sortie, à la place du titre prévu"); ok(fini(), "relais fini")
    b, f = neuf(auto=False); X = mo("v3", 9, True, r=3.0); X["T"] += 3; X["r"] += 3; M.executer(C, X); k = parti(f); ok(k and f.auto, "AutoMix oublié : mis en route"); time.sleep(1); f.D[k]["pos"], f.D[k]["t"] = f.pos(f.D[k]), None; ok(attends(lambda: f.D[k]["t"] and bon(f, X, k) < .06, 6), "arrêté par mégarde avant l'heure : relancé, recalé"); [setattr(r, "stop", True) for r in M.EN_COURS.values()]; f.suivant = "/ia.mp3"; ok(fini(), "■ : titre suivant")
if PARTIE == "dansvdj2":
    # minuit dans l'AutoMix de VirtualDJ, qui reste allumé
    P2 = {"p": "/Musique/Vidéo.mp4", "titre": "Suite"}
    def neuf(**k):
        global BG, F
        b = FauxBingo(joue=False); b.source = "virtualdj"; f = Faux(joue=(1,)); f.auto = True; f.__dict__.update(k); BG, F = b, f; return b, f
    joue_ = lambda f, n: next((k for k in (1, 2) if n in f.D[k]["f"] and f.D[k]["t"]), None)
    bon = lambda f, X, k: abs(f.pos(f.D[k]) - M.position(X, M.heure()))
    b, f = neuf(sourd=True); X = mo("v4", 9, True, r=3.0); M.executer(C, X); k = parti(f); ok(k and bon(f, X, k) < .3 and attends(lambda: not f.D[3 - k]["t"], 6) and f.D[k]["t"], "liste refusée : platine libre, le morceau n'est pas arrêté par la « platine 3 »"); [setattr(r, "stop", True) for r in M.EN_COURS.values()]; fini()
    b, f = neuf(); X = mo("v5", 9, True, r=3.0, puis=P2); M.executer(C, X); k = parti(f); time.sleep(5); f.D[k].update(pos=195.0, t=time.time()); ok(attends(lambda: joue_(f, "Vidéo"), 20), "rien derrière à la fin : secours"); fini()
    b, f = neuf(seule=True); X = mo("v6", 9, True, r=5.0, fin=14.0, puis=P2); M.executer(C, X); time.sleep(1); k = parti(f); z = next(iter(M.EN_COURS.values())); ok(k == 1 and "SORTIE à 0:14" in z.ensuite() and "Suite" in z.ensuite(), "une seule platine : " + z.ensuite()); attends(lambda: M.heure() > X["T"], 9)
    ok(bon(f, X, 1) < .06 and attends(lambda: "Vidéo" in f.D[1]["f"], 14), "minuit juste, puis sortie sur la même platine"); f.auto = False; f.D[1].update(pos=185.0, t=time.time()); f.suivant = "/ia.mp3"; ok(attends(lambda: f.D[1]["f"] == "/ia.mp3" and f.auto, 8) and fini(), "AutoMix éteint à la main : remis avant la fin du deuxième titre")

if PARTIE == "sortie":
    M.DansBingo.AVANT, M.DansBingo.POSER = 11, 9
    b = FauxBingo(); b.automix = b.muet = True; F, BG = Faux(joue=()), b; OSA.write_text(OSA.read_text().replace("sleep 1", "sleep 9")); p = M.executer(C, mo("a", 16, True, r=1.0)); ok(p and attends(lambda: not b.joue), "Bingo Disco n'enchaîne pas : le Mac joue le morceau"); b.muet = False; ok(b.posts[-1] == "/Musique/proposé.mp3", "le morceau ne reste pas en titre suivant"); ok(fini() and b.joue, "… puis Bingo Disco reprend")
    n = [0]
    def non(): n[0] += 1; return "annulé" if n[0] > 40 else ""
    b = FauxBingo(); b.automix = True; BG = b
    try: M.executer(C, mo("b", 16, True), non); ok(False, "annulé")
    except M.Change: ok(b.posts[-1] == "/Musique/proposé.mp3" and "minuit" not in b.cours[0], "annulé : rien n'est parti, titre suivant rendu")
    b = FauxBingo(joue=False); b.source = "virtualdj"; f = Faux(joue=(1,)); f.auto = True; f.suivant = "/apres.mp3"; BG, F = b, f; X = mo("c", 7, True, fin=20.0, puis={"p": "/Musique/Vidéo.mp4", "titre": "Suite"}); M.executer(C, X); k = parti(f); ok(k and attends(lambda: f.D[3 - k]["f"].endswith("Vidéo.mp4"), 20) and f.D[k]["t"] and not f.D[3 - k]["t"], "VirtualDJ : le titre choisi est prêt sur l'autre platine"); ok(attends(lambda: f.D[3 - k]["t"], 25) and abs(f.pos(f.D[k]) - 20) < 1, f"à la sortie, il part ({f.pos(f.D[k]):.1f} s)"); attends(lambda: not f.D[k]["t"], 8); time.sleep(1); f.D[3 - k].update(pos=170.0, t=time.time()); ok(attends(lambda: f.auto, 12) and f.D[3 - k]["t"], "le morceau baisse, l'Automix repart vers la fin du nouveau titre"); f.D[k].update(f="/apres.mp3", pos=0.0, t=time.time()); time.sleep(1.5); stop(f, 3 - k); ok(fini(), "puis l'Automix continue")
    f = Faux(joue=(1,)); f.auto = True; BG, F = b, f; X = mo("g", 7, True, r=12.0, fin=60.0, puis={"p": "/Musique/Vidéo.mp4", "titre": "Suite"}); X["T"] += 11; M.executer(C, X); k = parti(f); time.sleep(2); f.auto = True; f.D[k]["pos"], f.D[k]["t"] = f.pos(f.D[k]), None; ok(attends(lambda: f.D[k]["t"], 14) and not f.auto and attends(lambda: abs(f.pos(f.D[k]) - M.position(X, M.heure())) < .2, 3), "AutoMix rallumé à la main, morceau arrêté : relancé et recalé avant minuit"); [setattr(r, "stop", True) for r in M.EN_COURS.values()]; fini()
    P2 = {"p": "/Musique/Vidéo.mp4", "titre": "Suite"}; b = FauxBingo(joue=False); b.source = "virtualdj"; f = Faux(joue=(1,)); BG, F = b, f; X = mo("h", 7, True, puis=P2); M.executer(C, X); k = parti(f); time.sleep(4); f.sourd = True; f.liste = 0; f.D[k].update(pos=192.0, t=time.time()); ok(attends(lambda: any(f.D[n]["t"] and f.D[n]["f"].endswith("Vidéo.mp4") for n in (1, 2)), 15) and not b.joue, "plus rien ne joue : secours, VirtualDJ repart sur le titre prévu"); fini(); time.sleep(2)
    f = Faux(joue=()); f.retard = 99; BG, F = b, f; r = M.Relais(M.VDJ(8090, ""), mo("i", -60, True, puis={"f": P2["p"], "titre": "Suite"}), M.Path("/Musique/x.mp3"), "vdj"); r.note(bingo="muet"); f.script = lambda s, ex: "no"; r.reprise("essai"); ok(b.joue and b.posts and b.posts[-1].endswith("Vidéo.mp4"), "VirtualDJ ne repart pas : Bingo Disco joue la suite")
    b = FauxBingo(joue=False); b.source = "virtualdj"; b.vsuite = [{"nom": "Sien", "auto": False}]; f = Faux(joue=(1,)); f.auto = True; f.suivant = "/apres.mp3"; BG, F = b, f; M.executer(C, mo("f", 7, True, fin=12.0, puis={"p": "/Musique/Vidéo.mp4", "titre": "Suite"})); ok(attends(lambda: "automix_skip" in f.log, 25) and not any("Vidéo" in z for z in f.log), "VirtualDJ : le titre choisi par Alexis passe avant celui de la fiche"); fini()
    b = FauxBingo(); f = Faux(joue=()); BG, F = b, f; b.source = "bingo"; X = mo("d", 5, False, fin=9.0); M.executer(C, X); k = parti(f); ok(k and attends(lambda: b.joue and not f.D[k]["t"], 25), "VirtualDJ sans Automix : à la sortie, Bingo Disco reprend"); fini()
    g = lambda **pg: M.programmes("A", ev(moment(pg=dict({"on": True, "r": 83.5}, **pg))))[0]["fin"]; ok([M.programmes("A", ev(moment(t=[{"src": "alexis", "p": "/a.mp3"}, {"src": "deezer", "titre": "x"}, {"src": "alexis", "p": "/b.mp3", "titre": "B"}])))[0]["puis"], x["puis"]] == [{"p": "/b.mp3", "titre": "B"}, None], "deuxième morceau du moment : la suite"); ok([g(), g(fin=180), g(fin=60), g(fin="x")] == [0, 180, 0, 0], "sortie lue dans la fiche ; avant minuit, ignorée")
if PARTIE == "repet":
    M.appel_ = M.appel; ESP.clear(); ESP.update({"fiche": {"date": datetime.now(M.PARIS).date().isoformat(), "titre": "R"}, "rep": {}, "jeux": {"musique": {"moments": [moment()]}}}); ESP["jeux"]["musique"]["moments"][0]["pg"]["r"] = 1.0
    RV["vrai"] = RV["t0"] = 1000 * int(M.heure() + 40000); BG = b = FauxBingo(); b.source = "virtualdj"; F = f = Faux(joue=()); vrai = lambda: [x["T"] for x in M.programmes("A", ESP)]; T_ = vrai()
    if M.MEMOIRE.exists(): M.MEMOIRE.unlink()
    M.REPET = float((int(M.heure()) // 60 + 1) * 60 + (60 if M.heure() % 60 > 45 else 0)); M.APRES_REPET = (4, 12); R = M.Reglages(C); R.relire()
    ok([(x["cle"], x["T"]) for x in R.L] == [("A|m1|repet", M.REPET)] and not M.MEMOIRE.exists(), "un seul départ, au faux minuit ; les réglages gardés du soir ne sont pas touchés")
    R.lien = M.Lien(C, R); threading.Thread(target=R.lien.fil, daemon=True).start(); V = []
    def voir():
        while M.heure() < M.REPET + 1: time.sleep(.05)
        k = parti(f); V.append((k and abs(f.pos(f.D[k]) - M.position(R.L[0], M.heure())) < .06, b.joue, RV["t0"] == 1000 * M.REPET)); time.sleep(4); va(f, k, 3); time.sleep(3); stop(f, k, 200.0)
    threading.Thread(target=voir, daemon=True).start(); M.repetition(C, R)
    ok(V and V[0][0] and V[0][2], "à l'heure dite : morceau calé dans VirtualDJ et révélation au même instant"); ok(RV["t0"] == RV["vrai"] and [z[0] for z in RV["log"]] == ["heure", "zero"] and not M.REPETITION.exists(), "révélation remise à son heure")
    ok(attends(lambda: b.joue), "Bingo Disco a repris"); ok(vrai() == T_ and not any(M.cle_de(x) in M.lire_json(M.JOURNAL, {}) for x in M.programmes("A", ESP)), "le vrai minuit n'est pas compté comme déjà lancé")
    M.ecrire_json(M.REPETITION, {"album": "A", "avant": RV["vrai"], "le": time.time()}); RV["t0"] = 5; h = datetime.now(M.PARIS).hour; ok(M.remettre(C) == (h < 18) and (RV["t0"] == RV["vrai"]) == (h < 18), "répétition fermée trop tôt : remise au lancement suivant, jamais le soir")

print("\nTout est bon." if not rate else f"\n{rate} essai(s) raté(s)"); sys.exit(bool(rate))
