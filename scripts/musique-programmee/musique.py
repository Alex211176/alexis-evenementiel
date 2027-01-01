#!/usr/bin/env python3
"""Musique programmée : le Mac lance tout seul la musique d'un moment du déroulé, calée à la fraction de seconde.

Dans l'espace, sur un moment (ex. « Nouvelle année », 00:00) : « ⏰ Lancer la musique automatiquement », puis l'instant du morceau
qui doit tomber à l'heure du moment. Ce programme relit ces réglages chaque minute, garde le morceau sur le Mac, puis à l'heure :
- avec VirtualDJ (extension Network Control) : il charge le morceau sur une platine arrêtée, le cale, le lance et baisse l'autre platine ;
- une vidéo passe en image et en son dans VirtualDJ ; le secours du Mac n'en joue que le son ;
- après le morceau (pg.ia.apres) : Bingo Disco baisse et se met en pause au départ, puis « vdj » AutoMix IA continue avec VirtualDJ, ou « integre » Bingo Disco reprend ;
- pg.ia.max4 : AutoMix IA ne propose pas de 5★ avant le départ ;
- un moment à heure fixe ne bouge jamais ; les autres se décalent avec le retard déclaré, et attendent la fin d'un morceau à heure fixe ;
- les phases de la soirée (repas, dessert, danse…) sont transmises à AutoMix IA, dans Bingo Disco, qui les suit ; ses boutons
  « AUTOMATIQUE / TU AS LA MAIN », « Annuler », ▶ et ■ sont relus ici toutes les 2 s ;
- avec « Le Mac directement », ou si VirtualDJ ne répond pas : le Mac le joue lui-même, sur sa sortie audio.
Une fois les réglages lus, plus besoin d'Internet.

Lancement : double-clic sur « Musique programmée.command ».
Options : --essai [secondes]  fait comme si l'heure du moment tombait dans N secondes (90 par défaut) : le morceau part pour de vrai ;
          --minuit 11:10      répétition : tout se passe comme le soir (régie, VirtualDJ, reprise), mais minuit tombe à cette heure-là ;
          --verifier          vérifie la liaison avec VirtualDJ sans rien charger ni lancer ;
          --config            refaire le réglage (mot de passe Alexis, port et mot de passe de VirtualDJ).
Python 3 seul, aucune bibliothèque à installer.
"""
import getpass, http.client, json, os, re, shutil, socket, sqlite3, ssl, struct, subprocess, sys, threading, time, unicodedata, urllib.error, urllib.request
from datetime import datetime, timedelta
from pathlib import Path
try:
    from zoneinfo import ZoneInfo
    PARIS = ZoneInfo("Europe/Paris")
except Exception:
    PARIS = None   # heure du Mac

API = os.environ.get("MUSIQUE_API") or "https://script.google.com/macros/s/AKfycbx4f9TCyf_5gSg3_CD9DtFMX45YSn1AqL-1Uu4kjCdcNURv4-fl-LacbxgfHDmk6XFePQ/exec"
CONF = Path.home() / ".musique-programmee.json"
CONF_IMP = Path.home() / ".impression-photobooth.json"      # même mot de passe Alexis que le programme d'impression
BASE_IA = Path.home() / "BingoDisco" / "automix_ia.db"      # réglage de VirtualDJ déjà fait pour Bingo Disco (port, mot de passe)
DOSSIER = Path.home() / "Music" / "Musique programmée"      # copies des morceaux, derniers réglages lus, journal
MEMOIRE, JOURNAL, RELAIS, PLAFOND = DOSSIER / ".reglages.json", DOSSIER / ".faits.json", DOSSIER / ".relais.json", DOSSIER / ".plafond.json"
BINGO = os.environ.get("MUSIQUE_BINGO") or "https://127.0.0.1:8080"      # Bingo Disco sur ce Mac (accès local, sans mot de passe)
CONF_BINGO = Path.home() / "BingoDisco" / "config.json"      # on n'y lit que le volume
PREPARER = 40      # secondes avant le départ : choix de la platine et chargement
ABANDON = 12       # VirtualDJ refuse encore à ce moment-là : le Mac prend le relais ; avant, on recommence
RETARD_MAX = 20    # au-delà de l'heure du moment, on ne lance plus
FONDU = 3.0        # l'autre platine baisse pendant ce temps : durée de fondu de l'Automix de VirtualDJ, relue avant chaque départ (3 s si illisible)
REGLAGES_VDJ = Path.home() / "Library/Application Support/VirtualDJ/settings.xml"
RELIRE, RELIRE_JOUR_J = 60, 12   # secondes entre deux lectures de l'espace ; plus souvent le jour de la fête
ATTENTE_MAX = 900   # un moment mobile retenu par un moment fixe plus longtemps que ça ne part plus tout seul
ENCHAINER, PAS = 40, 2.0   # AutoMix de VirtualDJ remis en route ENCHAINER s avant la fin du morceau ; surveillance toutes les PAS s
FIN_MORCEAU = 15   # arrêté plus tôt que ça avant sa fin = geste d'Alexis, on ne touche plus à rien
# moments liés au questionnaire : leur heure est celle de la question (docs/espace/liens.js, table T)
QUESTIONS = {"mairie_e": "mairie_h", "mairie_s": "mairie_h", "eglise_e": "eglise_h", "eglise_s": "eglise_h", "laique_e": "laique_h", "laique_s": "laique_h",
             "install": "install_h", "couple": "couple_h", "groupe": "groupe_h", "apero": "vh_deb", "entree": "entree_h", "table": "table_h",
             "discours": "discours_h", "gateau": "gateau_h", "bal": "bal_h", "fin": "fin"}
PHASES = {"accueil": "vh_deb", "repas": "table_h", "dessert": "gateau_h", "danse": "bal_h", "fin": "fin"}   # heure d'une phase sans heure à elle

COPIE = threading.Lock()
APRES_REPET = (150, 240)   # répétition : la révélation est remise entre ces deux instants après le faux minuit
REPET = 0.0        # répétition : l'heure où tombe le faux minuit (0 = la vraie soirée)
ECART = 0.0        # heure exacte - heure du Mac (serveur de temps)


def heure():
    return time.time() + ECART


def dit(msg):
    print(datetime.now().strftime("%H:%M:%S"), msg, flush=True)
    try:   # la ligne reste aussi dans « Musique programmée/Journal », un fichier par soirée (de midi à midi), pour relire la soirée après coup
        d = DOSSIER / "Journal"; d.mkdir(parents=True, exist_ok=True)
        with open(d / f"{datetime.now() - timedelta(hours=12):%Y-%m-%d} musique.txt", "a", encoding="utf-8") as f:
            f.write(f"{datetime.now():%Y-%m-%d %H:%M:%S} {msg}\n")
    except Exception:
        pass


def lire_json(p, defaut):
    try:
        return json.loads(Path(p).read_text())
    except Exception:
        return defaut


def relire_fondu():
    """Le fondu réglé par Alexis dans VirtualDJ (fadeLength, en secondes) sert aussi quand c'est ce programme qui baisse le son. Fichier seulement lu."""
    global FONDU
    try:
        m = re.search(r"<fadeLength[^>]*>\s*([\d.]+)\s*<", REGLAGES_VDJ.read_text(errors="replace")); FONDU = max(.5, min(10.0, float(m[1])))
    except (OSError, TypeError, ValueError):
        FONDU = 3.0


def ecrire_json(p, d, prive=False):
    p = Path(p); p.parent.mkdir(parents=True, exist_ok=True); tmp = Path(str(p) + ".tmp")
    tmp.touch(mode=0o600 if prive else 0o644); tmp.write_text(json.dumps(d, ensure_ascii=False)); tmp.replace(p)


def appel(corps, delai=60):
    r = subprocess.run(["curl", "-sS", "-L", "--connect-timeout", "8", "--max-time", str(delai), "-H", "Content-Type: text/plain",
                        "--data-binary", "@-", API], input=json.dumps(corps).encode(), capture_output=True)
    if r.returncode:
        raise RuntimeError("espace injoignable (Internet ?) : je garde les derniers réglages lus")
    try:
        d = json.loads(r.stdout)
    except ValueError:
        raise RuntimeError("réponse illisible du serveur")
    if not d.get("ok"):
        raise RuntimeError("mot de passe refusé" if d.get("error") == "pw" else str(d.get("error")))
    return d


# ---------- l'heure exacte ----------
def ecart_horloge(serveurs=("time.apple.com", "time.google.com", "pool.ntp.org")):
    """Écart entre l'heure exacte et celle du Mac (SNTP) : la mesure au trajet le plus court est la plus juste."""
    L = []
    for s in serveurs:
        for _ in range(3):
            try:
                with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as k:
                    k.settimeout(1.5); t0 = time.time(); k.sendto(b"\x23" + 47 * b"\0", (s, 123)); d = k.recv(256); t3 = time.time()
                v = struct.unpack("!12I", d[:48]); t1 = v[8] - 2208988800 + v[9] / 2**32; t2 = v[10] - 2208988800 + v[11] / 2**32
                if v[10]:
                    L.append((t3 - t0, ((t1 - t0) + (t2 - t3)) / 2))
            except Exception:
                pass
        if L:
            break
    return min(L)[1] if L else None


# ---------- lecture des réglages de l'espace ----------
def minutes(v):
    """« 21:00 », « J+1 00:00 »… → minutes depuis le début du jour J (avant 8 h sans jour = la nuit suivante), comme liens.js."""
    m = re.match(r"^(?:J([+-]\d)\s+)?(\d{1,2})[:h](\d{2})", str(v or ""))
    if not m:
        return None
    n = int(m[2]) * 60 + int(m[3])
    if m[1] is not None:
        return n + int(m[1]) * 1440
    return n + 1440 if n < 480 else n


def instant(date, n):
    """Date de la fête + minutes → heure absolue, heure de Paris."""
    d = datetime.strptime(date, "%Y-%m-%d") + timedelta(minutes=n)
    return d.replace(tzinfo=PARIS).timestamp() if PARIS else time.mktime(d.timetuple())


def suite(p, fixe=False):
    """Après le morceau : "vdj", "integre" ou "" (rien). Sans VirtualDJ au départ, AutoMix IA ne peut pas continuer avec lui : Bingo Disco reprend."""
    a = p["ia"].get("apres") if isinstance(p.get("ia"), dict) else None
    if a is None and fixe:
        a = "integre"   # à heure fixe, Bingo Disco se tait puis reprend, sauf réglage contraire
    return ("integre" if p.get("avec") == "mac" else a) if a in ("vdj", "integre") else ""


def morceaux(m):
    return [x for x in m.get("t") or [] if x.get("src") in ("alexis", "fichier") and re.search(r"\.(mp3|m4a|aac|wav|flac|ogg|mp4|mov)$", str(x.get("p") or ""), re.I)]


def morceau(m):
    return next(iter(morceaux(m)), None)


def apres_de(m):
    """Le deuxième morceau du moment : c'est lui qui s'enchaîne après le premier, à la place d'une proposition d'AutoMix IA."""
    y = (morceaux(m) + [None, None])[1]; return {"p": y["p"], "titre": nom_de(y)} if y else None


def nom_de(x):
    return " - ".join(filter(None, [(x or {}).get("artiste"), (x or {}).get("titre")]))


def est_fixe(m):
    return m["fixe"] if isinstance(m.get("fixe"), bool) else m.get("lien") in ("nouvelan", "revel")


def local(p):
    """Chemin sur ce Mac d'un titre de la discothèque de l'espace."""
    if not p:
        return ""
    D = [d / str(p).lstrip("/") for d in dropbox()]; return str(next((x for x in D if x.is_file()), D[0] if D else p))


def phases(d):
    """Les phases remplies dans la fiche, comme AutoMix IA les attend."""
    f, rep, L = d.get("fiche") or {}, d.get("rep") or {}, []
    for p in ((d.get("jeux") or {}).get("musique") or {}).get("phases") or []:
        if not isinstance(p, dict) or p.get("id") not in PHASES or p["id"] in [x["id"] for x in L]:
            continue
        n = minutes(p.get("h"))
        if n is None:
            n = minutes(rep.get(PHASES[p["id"]])); n = n - 45 if n is not None and p["id"] == "fin" else n
        a = p.get("a") if isinstance(p.get("a"), dict) else {}
        L.append({"id": p["id"], "de": instant(f["date"], n) if n is not None else None, "mode": p.get("mode") if p.get("mode") in ("mix", "liste") else "ia",
                  "styles": [str(s)[:60] for s in p.get("styles") or []][:100],
                  "titres": [{"path": local(t["p"]), "artiste": str(t.get("artiste") or "")[:300], "titre": str(t.get("titre") or "")[:300]} for t in p.get("titres") or [] if isinstance(t, dict) and t.get("p")][:300],
                  "a": {"ambiance": a.get("ambiance") or None, "max4": bool(a.get("max4")), "evt": str(a.get("evt") or "")[:60], "raz": bool(a.get("raz"))}})
    return L


def reel(d):
    """Ce qu'Alexis a déclaré dans la fiche pendant la soirée."""
    r = ((d.get("jeux") or {}).get("musique") or {}).get("reel"); r = r if isinstance(r, dict) else {}
    n = lambda v: v if isinstance(v, (int, float)) and not isinstance(v, bool) else 0
    return {"retard": max(-720, min(720, n(r.get("retard")))), "phase": r.get("phase") if r.get("phase") in PHASES else None, "le": n(r.get("le")), "maj": n(r.get("maj")),
            "main": r.get("main") is True, "annule": [str(i) for i in r.get("annule") or []][:60]}


def par_automix(m):
    """« Enchaîné par l'Automix » ou « pile à l'heure » (m.pg.mode). Sans choix : pile pour un moment à heure fixe ou un instant déjà réglé (même règle dans programmer.js)."""
    p = m.get("pg") or {}
    return p["mode"] == "auto" if p.get("mode") in ("auto", "pile") else not est_fixe(m) and p.get("r") is None


def sortie_de(p, apres, x):
    """Point de sortie (secondes du morceau) où le titre suivant s'enchaîne ; 0 = jusqu'au bout. Ignoré s'il tombe avant l'instant calé ou après la fin."""
    try:
        f = float(p.get("fin") or 0)
    except (TypeError, ValueError):
        return 0.0
    dur = float((x or {}).get("dur") or 0); return f if f > apres + 1 and (not dur or f < dur) else 0.0


def extraits(album, d):
    """Les moments sans heure fixe qui ont un morceau : lancés au doigt (▶ dans la régie), depuis leur point de départ."""
    L = []
    for m in ((d.get("jeux") or {}).get("musique") or {}).get("moments") or []:
        x = morceau(m)
        if x and not est_fixe(m):
            de, p = float(x.get("d") or 0), m.get("pg") or {}
            L.append({"cle": f"{album}|{m.get('id')}", "fete": "", "moment": m.get("l") or "", "manque": "", "T": None, "r": de, "d": de, "s": 0.0, "fin": sortie_de(p, de, x), "puis": apres_de(m), "avec": p.get("avec") or "vdj",
                      "apres": "integre", "max4": False, "p": x.get("p"), "titre": nom_de(x), "album": album, "libre": True, "fixe": False, "auto": par_automix(m)})
    return L


def programmes(album, d):
    """Les moments programmés d'un événement (réponse de espget)."""
    f, rep, L = d.get("fiche") or {}, d.get("rep") or {}, []
    if not re.match(r"^\d{4}-\d\d-\d\d$", str(f.get("date") or "")):
        return L
    for m in ((d.get("jeux") or {}).get("musique") or {}).get("moments") or []:
        p = m.get("pg") or {}
        if not p.get("on"):
            continue
        q = QUESTIONS.get(m.get("lien")); n = minutes(rep.get(q) if q else m.get("h"))
        x, fixe, auto = morceau(m), est_fixe(m), par_automix(m)
        r, dep = p.get("r"), float((x or {}).get("d") or 0)
        if auto:   # pas d'instant à caler : le morceau part de son point de départ, à l'heure du moment
            r, p = dep, dict(p, s=0, avec="vdj", ia=dict(p["ia"] if isinstance(p.get("ia"), dict) else {}, apres="integre"))
        manque = "l'heure" if n is None else "le morceau" if not x else "l'instant du morceau" if r is None or float(r) < dep else ""
        L.append({"cle": f"{album}|{m.get('id')}", "fete": f.get("titre") or "", "moment": m.get("l") or "", "manque": manque, "T": instant(f["date"], n) if n is not None else None, "fixe": fixe, "rv": bool(p.get("rv")) and m.get("lien") == "revel",
                  "dur": float((x or {}).get("dur") or 0), "r": float(r or 0), "d": dep, "s": float(p.get("s") or 0), "fin": sortie_de(p, float(r or 0), x), "puis": apres_de(m), "avec": p.get("avec") or "vdj", "apres": suite(p, fixe), "max4": bool(isinstance(p.get("ia"), dict) and p["ia"].get("max4")), "p": (x or {}).get("p"), "titre": nom_de(x), "album": album, "auto": auto})
    return L


def dropbox():
    c = []
    for i in (Path.home() / ".dropbox" / "info.json",):
        c += [v.get("path") for v in lire_json(i, {}).values() if isinstance(v, dict) and v.get("path")]
    c += [os.environ.get("MUSIQUE_DROPBOX"), "/Volumes/CORSAIR/.CloudStorage/Data/Dropbox", str(Path.home() / "Library/CloudStorage/Dropbox"), str(Path.home() / "Dropbox")]
    return [Path(x) for x in c if x and Path(x).is_dir()]


VIDEO = (".mp4", ".mov")


def son_seul(video):
    """Le lecteur de secours ne lit que du son : la bande son d'une vidéo est mise à part, d'avance."""
    if video.suffix.lower() not in VIDEO:
        return video
    DOSSIER.mkdir(parents=True, exist_ok=True); son = DOSSIER / (video.name + ".wav")
    if not son.exists() or son.stat().st_mtime < video.stat().st_mtime:
        tmp = Path(str(son) + ".tmp.wav")
        r = subprocess.run([os.environ.get("MUSIQUE_AFCONVERT") or "afconvert", "-f", "WAVE", "-d", "LEI16", str(video), str(tmp)], capture_output=True, text=True)
        if r.returncode or not tmp.exists():
            dit(f"⚠️ pas de son de secours pour cette vidéo ({(r.stderr or r.stdout).strip()[:120]})"); return video
        tmp.replace(son)
    return son


def fichiers(c, x):
    with COPIE:   # la préparation d'avance et le départ ne copient jamais en même temps
        f, copie = _fichiers(c, x); return f, son_seul(copie)


def _fichiers(c, x):
    """(fichier pour VirtualDJ, copie de secours) : l'original du dossier Dropbox du Mac s'il y est, sinon téléchargé une fois."""
    ext = Path(x["p"]).suffix.lower()
    nom = re.sub(r'[/\\:*?"<>|`\r\n]', " ", unicodedata.normalize("NFC", Path(x["p"]).stem))[:100].strip() + ext
    copie = DOSSIER / nom
    source = next((d / x["p"].lstrip("/") for d in dropbox() if (d / x["p"].lstrip("/")).is_file()), None)
    if source and ext in VIDEO and not re.search(r'["`\r\n]', str(source)):
        return source, source   # une vidéo est lue dans Dropbox, sans copie : seul son son est mis à part
    if ext in VIDEO and not source:
        raise RuntimeError("la vidéo n'est pas dans le dossier Dropbox de ce Mac (ouvre Dropbox et attends la fin de la synchronisation)")
    if source:
        if not copie.exists() or copie.stat().st_size != source.stat().st_size:
            DOSSIER.mkdir(parents=True, exist_ok=True); tmp = Path(str(copie) + ".part"); shutil.copyfile(source, tmp); tmp.replace(copie)
        return (copie if re.search(r'["`\r\n]', str(source)) else source), copie
    if not copie.exists():
        lien = appel({"action": "dbxlink", "album": x["album"], "pw": c["pw"], "p": x["p"]})["link"]
        DOSSIER.mkdir(parents=True, exist_ok=True); tmp = Path(str(copie) + ".part")
        r = subprocess.run(["curl", "-sSfL", "--connect-timeout", "8", "--max-time", "600", "-o", str(tmp), lien], capture_output=True)
        if r.returncode or not tmp.exists() or not tmp.stat().st_size:
            raise RuntimeError("téléchargement du morceau impossible")
        tmp.replace(copie)
    return copie, copie


def repeter(L):
    """Répétition : le premier moment à heure fixe (la nouvelle année d'abord), au faux minuit. Sa clé à part ne compte jamais pour le vrai départ."""
    if any(x["cle"].endswith("|repet") for x in L):
        return L
    F = sorted((x for x in L if x["fixe"] and not x["manque"]), key=lambda x: "ann" not in x["moment"].lower())
    return [dict(x, T=REPET, cle=x["cle"] + "|repet", rv=False, max4=False) for x in F[:1]]


class Reglages:
    """Relit l'espace en tâche de fond : une coupure ou une lenteur d'Internet ne retarde jamais un départ."""
    def __init__(self, c):
        self.c, self.L, self.albums, self.albums_le, self.vus, self.err, self.verrou = c, [], None, 0, "", "", threading.Lock()
        m = {} if REPET else lire_json(MEMOIRE, {}); self.L, self.S = m.get("L") or [], m.get("S") or {}

    def relire(self):
        if self.albums is None or time.time() - self.albums_le > 900:
            j = datetime.now(PARIS).date(); bons = {(j + timedelta(days=k)).isoformat() for k in (-2, -1, 0, 1)}
            self.albums = [e["id"] for e in appel({"action": "evlist", "pw": self.c["pw"]}).get("events", []) if e.get("fiche") and e.get("d") in bons]; self.albums_le = self.tout_le = time.time()
            quoi = self.albums
        else:
            quoi = self.albums if time.time() - self.tout_le > RELIRE else [a for a in self.albums if self.ce_soir(a)]
            if quoi == self.albums:
                self.tout_le = time.time()
        S = {a: s for a, s in self.S.items() if a in self.albums}
        for a in quoi:
            d = appel({"action": "espget", "album": a, "pw": self.c["pw"]}); f = d.get("fiche") or {}
            jour = instant(f["date"], 0) if re.match(r"^\d{4}-\d\d-\d\d$", str(f.get("date") or "")) else 0
            S[a] = {"jour": jour, "fete": f.get("titre") or "", "L": programmes(a, d), "actions": actions(programmes(a, d), d, a), "phases": phases(d) if jour else [], "reel": reel(d), "extraits": extraits(a, d)}
        if REPET:
            le_soir = next((a for a, s in S.items() if s["jour"] and s["jour"] < heure() < s["jour"] + 34 * 3600), None)
            for a, s in S.items():
                s["L"] = repeter(s["L"]) if a == le_soir else []; s["actions"] = []
        with self.verrou:
            self.S, self.L = S, [x for a in self.albums if a in S for x in S[a]["L"]]
        if not REPET:
            ecrire_json(MEMOIRE, {"L": self.L, "S": S})

    def ce_soir(self, a):
        """De 8 h le jour de la fête à 10 h le lendemain."""
        j = (self.S.get(a) or {}).get("jour"); return bool(j) and j + 8 * 3600 < heure() < j + 34 * 3600

    def soiree(self):
        """L'album de la fête en cours : la plus récente, et d'abord celle qui a de la musique prévue."""
        A = [a for a in self.S if self.ce_soir(a)]
        return max(A, key=lambda a: (bool(self.S[a]["phases"] or self.S[a]["L"]), self.S[a]["jour"]), default=None)

    def preparer(self):
        a = self.soiree()
        for x in list(self.L) + (self.S[a]["extraits"] if a else []):
            if not x["manque"] and (x.get("libre") or x["T"] > heure() - 6 * 3600):
                try:
                    fichiers(self.c, x)
                except Exception as e:
                    raise RuntimeError(f"{x['titre']} : {e}")

    def fil(self):
        global ECART
        tour, prets = 0, None
        while True:
            try:
                if tour % 30 == 0:
                    e = ecart_horloge()
                    if e is not None:
                        ECART = e
                self.relire()
                if tour % 5 == 0 or self.L != prets:
                    prets = self.L; self.preparer()
                if self.err:
                    dit("✓ tout est de nouveau en ordre")
                self.err = ""
            except Exception as e:
                if str(e) != self.err:
                    dit(f"⚠️ {e}")
                self.err = str(e)
            self.annonce(); tour += 1; time.sleep(RELIRE_JOUR_J if self.soiree() else RELIRE)

    def annonce(self):
        L = [x for x in self.L if x["T"] is None or x["T"] > heure() - RETARD_MAX]
        t = "\n".join(f"   • {x['fete']} · {x['moment']} : " + (f"⚠️ il manque {x['manque']}" if x["manque"] else
            f"{x['titre']}\n     vers {hms(depart(x))}, enchaîné par l'Automix à partir de {mmss(x['d'])}" if x.get("auto") else f"{x['titre']}\n     départ {hms(depart(x))}, {mmss(x['r'])} du morceau à {hms(x['T'])}, avec {'VirtualDJ' if x['avec'] == 'vdj' else 'le Mac'}" + (f"\n     l'autre platine baisse à {hms(relais(x))}, {mmss(x['s'])} du morceau" if x["avec"] == "vdj" and relais(x) > depart(x) else "")
            + ("\n     à heure fixe : le retard n'y change rien" if x.get("fixe") else "\n     se décale avec le retard déclaré") + ("\n     suit la révélation photos" if x.get("rv") else "")
            + ("\n     AutoMix IA : pas de 5★ avant le départ" if x.get("max4") else "") + {"vdj": "\n     puis AutoMix IA continue avec VirtualDJ", "integre": "\n     puis Bingo Disco reprend"}.get(x.get("apres"), "")) for x in L) or ("   la répétition est lancée, plus rien à venir" if REPET else "   aucun moment programmé pour aujourd'hui")
        if t != self.vus:
            self.vus = t; dit("Musiques programmées :\n" + t)


def depart(x):
    return x["T"] - (x["r"] - x["d"])


def relais(x):
    """Quand l'autre platine laisse la place : au départ, ou plus tard si le son du morceau commence plus tard (x["s"])."""
    return max(depart(x), x["T"] - (x["r"] - x.get("s", 0))) if x.get("s") else depart(x)


def position(x, t):
    """Endroit du morceau où il faut être à l'instant t."""
    return x["r"] - (x["T"] - t)


def hms(t):
    d = datetime.fromtimestamp(round(t, 1), PARIS); return d.strftime("%H:%M:%S") + (f",{d.microsecond // 100000}" if d.microsecond else "")


def mmss(s):
    s = round(s, 1); return f"{int(s // 60)}:{s % 60:04.1f}".replace(".", ",")


# ---------- VirtualDJ (extension Network Control) ----------
class Refus(RuntimeError):
    pass


class Passager(Refus):
    """VirtualDJ occupé par une autre demande (erreur 400) ou trop lent : la même question passe presque toujours juste après."""


class Interdit(Refus):
    """Mot de passe refusé : inutile d'insister."""


class UnSeulEnvoi(http.client.HTTPConnection):
    """En-têtes et question dans le même envoi. En deux envois, VirtualDJ répond parfois avant d'avoir reçu la question :
    erreur 400 (mesuré le 31/12 : 44 refus sur 200 en deux envois, aucun sur 400 en un seul)."""
    def _send_output(self, message_body=None, encode_chunked=False):
        self._buffer.extend((b"", b"")); m = b"\r\n".join(self._buffer); del self._buffer[:]; self.send(m + (message_body or b""))


VERROU_VDJ = threading.Lock()   # VirtualDJ refuse deux questions en même temps : ce programme n'en pose qu'une à la fois


class VDJ:
    def __init__(self, port, mdp):
        self.port, self.mdp = int(port), mdp or ""

    def _appel(self, route, script):
        n = 0
        while True:
            try:
                with VERROU_VDJ:
                    return self._demande(route, script)
            except Passager as e:
                lent = "ne répond pas" in str(e); n += 1
                # trop lent : une seule relance, jamais pour un décalage relatif (« goto +120ms » compterait double)
                if n > (1 if lent else 6) or (lent and route == "/execute" and re.search(r" goto [+-]", script)):
                    raise
                time.sleep(min(.02 * 2 ** n, .2))

    def _demande(self, route, script):
        t = {"Content-Type": "text/plain; charset=utf-8"}
        if self.mdp:
            t["Authorization"] = "Bearer " + self.mdp
        con = UnSeulEnvoi("127.0.0.1", self.port, timeout=1.5)
        try:
            con.request("POST", route, script.encode("utf-8"), t); r = con.getresponse(); txt = r.read(4000).decode("utf-8", "replace").strip()
        except ConnectionRefusedError:   # fermé : réponse immédiate, sans insister
            raise Refus(f"VirtualDJ ne répond pas sur le port {self.port}")
        except (OSError, http.client.HTTPException):
            raise Passager(f"VirtualDJ ne répond pas sur le port {self.port}")
        finally:
            con.close()
        if r.status in (401, 403):
            raise Interdit("VirtualDJ refuse le mot de passe de Network Control")
        if r.status != 200:
            raise Passager(f"VirtualDJ répond une erreur ({r.status}) à « {script} »")
        return txt

    def fais(self, s):
        return self._appel("/execute", s)

    def lis(self, s):
        return self._appel("/query", s)

    def vrai(self, s):
        v = self.lis(s).lower()
        if v in ("true", "on", "yes", "1"):
            return True
        if v in ("false", "off", "no", "0", ""):
            return False
        raise Refus(f"réponse inattendue de VirtualDJ à « {s} » : {v[:40]}")

    def nombre(self, s):
        v = self.lis(s).replace(",", ".").rstrip("%").strip()
        try:
            return float(v)
        except ValueError:
            raise Refus(f"réponse inattendue de VirtualDJ à « {s} » : {v[:40]}")

    def temps(self, k):
        """Position de la platine en secondes, et l'heure à laquelle elle a été lue."""
        a = heure(); v = self.nombre(f"deck {k} get_time elapsed") / 1000; b = heure(); return v, (a + b) / 2

    def joue(self, k):
        return self.vrai(f"deck {k} play")


def court(p):
    """Même fichier ? VirtualDJ peut noter le chemin sans le nom du disque, et les accents autrement."""
    return re.sub(r"^/Volumes/[^/]+/", "/", unicodedata.normalize("NFC", str(p))).lower()


def decks(v):
    """Platines qui existent vraiment. En 2 platines, VirtualDJ répond pour la platine ACTIVE quand on lui parle de la 3 ou de la 4 : baisser « la 3 » arrêtait le morceau lui-même."""
    try:
        n = int(v.nombre("get_decks"))
    except Refus:
        n = 2
    return tuple(range(1, max(2, min(4, n)) + 1))


class DepartVDJ:
    def __init__(self, v, x, f):
        self.v, self.x, self.f, self.k, self.synchro, self.attend = v, x, f, None, False, False

    def platine(self, force):
        joue = {k: self.v.joue(k) for k in (1, 2)}
        libres = [k for k in (1, 2) if not joue[k]]
        if libres:
            return libres[-1] if len(libres) == 2 and not self.v.vrai("deck 2 is_audible") else libres[0]
        if not force:
            return None
        return min((1, 2), key=lambda k: self.v.nombre(f"deck {k} get_time remain"))   # les deux jouent : celle qui finit le plus tôt

    def liberer(self, force):
        """AutoMix de VirtualDJ en route : arrêté avant le chargement, sinon il remplacerait ou lancerait trop tôt le morceau. Le titre en cours continue.
        Si ce titre finit avant l'heure, on laisse d'abord AutoMix enchaîner : jamais de silence."""
        v, x = self.v, self.x
        if not v.vrai("automix"):
            return True
        L = [v.nombre(f"deck {k} get_time remain") / 1000 for k in (1, 2) if v.joue(k)]
        if L and max(L) < depart(x) - heure() + 3 and not force:
            if not self.attend:
                self.attend = True; dit("le titre en cours finit avant l'heure : je laisse AutoMix enchaîner, puis je charge le morceau")
            return False
        v.fais("automix off"); x["automix"] = True; dit("AutoMix de VirtualDJ arrêté le temps du morceau, le titre en cours continue"); return True

    def pret(self):
        return self.k is not None and not self.v.joue(self.k) and court(self.v.lis(f"deck {self.k} get_filepath")) == court(self.f)

    def charger(self, force=False):
        """Charge et cale le morceau sur une platine arrêtée. False : les deux jouent encore, on réessaie."""
        if not self.liberer(force):
            return False
        k = self.platine(force)
        if k is None:
            return False
        if self.v.joue(k):
            self.v.fais(f"deck {k} pause")
        self.v.fais(f'deck {k} load "{self.f}"'); fin = time.time() + 15   # une grosse vidéo est plus longue à ouvrir
        while court(self.v.lis(f"deck {k} get_filepath")) != court(self.f):
            if time.time() > fin:
                raise Refus("VirtualDJ n'a pas chargé le morceau")
            time.sleep(.1)
        time.sleep(.3)
        if self.v.joue(k):
            self.v.fais(f"deck {k} pause")
        self.v.fais(f"deck {k} pitch 100%"); self.k = k
        self.caler(max(self.x["d"], position(self.x, heure()))); dit(f"🎧 morceau prêt sur la platine {k} de VirtualDJ, à {mmss(self.v.temps(k)[0])}")
        return True

    def caler(self, s):
        """VirtualDJ peut charger un morceau après le silence du début : on repart de zéro, puis on relit et on corrige."""
        self.v.fais(f"deck {self.k} goto_start")
        for _ in range(4):
            e = s - self.v.temps(self.k)[0]
            if abs(e) < .012:
                return
            self.v.fais(f"deck {self.k} goto {round(e * 1000):+d}ms"); time.sleep(.12)
        e = s - self.v.temps(self.k)[0]
        if abs(e) > .08:
            raise Refus(f"calage impossible (écart de {e:.2f} s)")

    def lancer(self):
        x, v, k = self.x, self.v, self.k
        for s in ("automix",):   # le mixage automatique ou la synchro du tempo décaleraient tout
            if v.vrai(s):
                v.fais(s + " off"); x["automix"] = True; dit("AutoMix de VirtualDJ arrêté le temps du morceau")
        if v.vrai("smart_play"):
            v.fais("smart_play off"); self.synchro = True
        t = depart(x)
        if x.get("libre") and heure() > t - .3:   # ▶ : le chargement a été long, on part quand même du début choisi
            t = heure() + .4; x["T"] = t + x["r"] - x["d"]
        elif heure() > t - .05:   # en retard (platine occupée, programme rouvert) : on prend le morceau en route
            t = heure() + 1.0; self.caler(position(x, t))
        v.fais(f"deck {k} level 100%"); attendre(t - .002); v.fais(f"deck {k} play"); dit(f"▶ {x['titre']} : parti sur la platine {k}")
        if not v.joue(k):
            raise Refus("la platine n'a pas démarré")

    def deja(self):
        """Programme rouvert pendant le morceau : la platine qui le joue déjà, bien calée, est gardée telle quelle."""
        for k in (1, 2):
            if self.v.joue(k) and court(self.v.lis(f"deck {k} get_filepath")) == court(self.f):
                self.k = k
                if abs(self.ecart()) < 3:
                    dit(f"le morceau joue déjà sur la platine {k}, je continue"); return True
        self.k = None; return False

    def en_jeu(self):
        return self.v.joue(self.k) and court(self.v.lis(f"deck {self.k} get_filepath")) == court(self.f)

    def recaler(self):
        e = self.ecart()
        if abs(e) > .04:
            self.v.fais(f"deck {self.k} goto {round(e * 1000):+d}ms"); time.sleep(.3); dit(f"calage corrigé de {e * 1000:+.0f} ms")

    def suivre(self):
        """Après le départ : calage relu et corrigé, puis l'autre platine baisse, tout de suite ou quand le son du morceau commence."""
        x, v, k = self.x, self.v, self.k
        v.fais("crossfader 50%")   # au milieu, les deux platines passent : jamais un départ muet
        time.sleep(.25); self.recaler()
        if self.synchro:
            v.fais("smart_play on"); self.synchro = False
        t = max(relais(x), heure()) if x.get("libre") else relais(x)
        if t > heure() + 8:
            dit(f"l'autre platine continue jusqu'à {hms(t)} ({mmss(x['s'])} du morceau)"); attendre(t - 4)
            if self.en_jeu():
                self.recaler()   # encore silencieux : une correction ne s'entend pas
        attendre(t)
        if not self.en_jeu():   # arrêté ou remplacé à la main : ne jamais couper la musique qui joue
            dit("⚠️ le morceau programmé ne joue plus : je laisse l'autre platine comme elle est"); return
        v.fais(f"deck {k} level 100%"); v.fais("crossfader 50%")
        if x.get("apres"):
            Relais(v, x, self.f, x["apres"]).demarrer()   # dans un fil à part : Bingo Disco baisse en même temps que l'autre platine
        self.baisser()
        time.sleep(.5); dit(f"✓ calé à {abs(self.ecart()) * 1000:.0f} ms près : {mmss(x['r'])} du morceau à {hms(x['T'])}")

    def baisser(self):
        """Toutes les autres platines en lecture à cet instant baissent en FONDU secondes, puis s'arrêtent."""
        v, niveaux = self.v, {}
        for n in decks(v):
            try:
                if n == self.k or not v.joue(n):
                    continue
                niveaux[n] = v.nombre(f"deck {n} level"); niveaux[n] /= 100 if niveaux[n] > 1 else 1
            except Refus:
                if n < 3:
                    niveaux[n] = 1.0
        dit("l'autre platine baisse" if niveaux else "aucune autre platine en lecture")
        for i in range(1, 16 if niveaux else 1):
            for n, y in niveaux.items():
                v.fais(f"deck {n} level {round(100 * y * (1 - i / 15))}%")
            time.sleep(FONDU / 15)
        for n, y in niveaux.items():
            v.fais(f"deck {n} pause"); v.fais(f"deck {n} level {round(100 * y)}%")

    def ecart(self):
        """Avance à donner (secondes, + = le morceau est en retard) : médiane de cinq lectures."""
        L = []
        for _ in range(5):
            s, t = self.v.temps(self.k); L.append(position(self.x, t) - s); time.sleep(.03)
        return sorted(L)[2]


class Enchaine:
    """Moment « enchaîné par l'Automix » : le morceau passe en tête de la liste AutoMix de VirtualDJ, qui le mélange lui-même et continue ensuite.
    AutoMix n'est jamais arrêté. Le point de départ choisi est posé à l'instant où la platine démarre, quand on l'entend à peine."""
    def __init__(self, v, x, f):
        self.v, self.x, self.f, self.stop, self.k = v, x, f, False, None

    def ensuite(self):
        return " · ensuite l'Automix continue"

    def platine(self):
        return next((k for k in (1, 2) if self.v.joue(k) and court(self.v.lis(f"deck {k} get_filepath")) == court(self.f)), None)

    def possible(self):
        """AutoMix tourne vraiment, et Bingo Disco ne joue pas par-dessus."""
        if not (self.v.vrai("automix") and any(self.v.joue(k) for k in (1, 2))):
            return False
        try:
            return not Bingo().joue()
        except Refus:
            return True

    def lancer(self):
        v, d = self.v, self.x["d"]; fin = time.time() + 20
        while v.joue(1) and v.joue(2) and time.time() < fin:
            time.sleep(.2)   # un mélange est en cours : on le laisse finir
        if v.fais(f'automix_add_next "{self.f}"').lower() not in ("true", "on", "yes", "1"):
            raise Refus("VirtualDJ n'a pas pris le morceau dans sa liste AutoMix")
        v.fais("automix_skip"); fin = time.time() + 10
        while time.time() < fin:
            self.k = self.platine()
            if self.k:
                break
            time.sleep(.04)
        else:
            raise Refus("l'Automix n'a pas lancé le morceau")
        if d > 0:
            s = v.temps(self.k)[0]
            if abs(s - d) > .3:
                v.fais(f"deck {self.k} goto {round((d - s) * 1000):+d}ms")
        dit(f"▶ {self.x['titre']} : enchaîné par l'Automix, platine {self.k}" + (f", à {mmss(d)}" if d else ""))
        cle = cle_de(self.x); EN_COURS[cle] = self; threading.Thread(target=self.fil, args=(cle,), daemon=True).start()

    def fil(self, cle):
        rates = 0
        try:
            while rates < 5:
                time.sleep(.5)
                try:
                    if self.stop:
                        self.v.fais("automix_skip"); dit("■ : l'Automix passe au titre suivant"); return
                    k = self.platine()
                    if not k:
                        return
                    if self.x.get("fin") and self.v.temps(k)[0] >= self.x["fin"] - .25:
                        self.v.fais("automix_skip"); dit(f"point de sortie {mmss(self.x['fin'])} : l'Automix passe au titre suivant"); return
                    rates = 0
                except Refus:
                    rates += 1
        finally:
            EN_COURS.pop(cle, None)


# ---------- le relais : Bingo Disco (lecteur intégré) → AutoMix IA avec VirtualDJ ----------
class Bingo:
    """Bingo Disco vu de l'extérieur : ses routes et ses messages habituels, sans le modifier ni le redémarrer."""
    def __init__(self):
        self.veille = None
        self.ouvre = urllib.request.build_opener(urllib.request.ProxyHandler({}), urllib.request.HTTPSHandler(context=ssl._create_unverified_context()))   # certificat maison, adresse locale seulement

    def _http(self, chemin, corps=None, genre="application/json"):
        q = urllib.request.Request(BINGO + chemin, data=None if corps is None else corps.encode(), headers={"Content-Type": genre})
        try:
            with self.ouvre.open(q, timeout=4) as r:
                return r.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            if e.code == 404:
                raise Refus("cette version de Bingo Disco ne connaît pas encore cette fonction")
            try:
                m = str(json.loads(e.read().decode("utf-8", "replace"))["error"])[:120]
            except Exception:
                m = f"erreur {e.code}"
            raise Refus(f"Bingo Disco refuse : {m}")
        except (OSError, http.client.HTTPException) as e:
            raise Refus(f"Bingo Disco ne répond pas ({getattr(e, 'code', '') or type(e).__name__})")

    def _json(self, chemin, d=None):
        try:
            r = json.loads(self._http(chemin, None if d is None else json.dumps(d)))
        except ValueError:
            raise Refus("réponse illisible de Bingo Disco")
        if d is not None and not r.get("ok"):
            raise Refus(f"Bingo Disco refuse : {str(r.get('error') or r.get('message') or '')[:80]}")
        return r

    def message(self, nom, d):
        """Un message Socket.IO, comme un bouton de la régie (ouverture, connexion, envoi, fermeture)."""
        u = "/socket.io/?EIO=4&transport=polling"
        try:
            sid = json.loads(self._http(u).split("\x1e")[0][1:])["sid"]
        except (ValueError, KeyError):
            raise Refus("Bingo Disco : liaison refusée")
        u += "&sid=" + sid; T = "text/plain;charset=UTF-8"
        self._http(u, "40", T)
        if not any(x.startswith("40") for x in self._http(u).split("\x1e")):
            raise Refus("Bingo Disco : liaison refusée")
        self._http(u, "42" + json.dumps([nom, d]), T)
        try:
            self._http(u, "1", T)
        except Refus:
            pass

    def joue(self):
        return bool(self._json("/api/state").get("is_playing"))

    def volume(self):
        v = lire_json(CONF_BINGO, {}).get("last_volume", 80)
        return max(5, min(100, int(v))) if isinstance(v, (int, float)) and v >= 5 else 80   # réglé à 0 : une reprise serait muette

    def regler_volume(self, v):
        self.message("admin_set_volume", {"volume": int(v)})

    def sans(self):
        try:
            return list(self._json("/api/automix-ia/reglages")["reglages"]["sans"])
        except (KeyError, TypeError):
            raise Refus("AutoMix IA : filtres illisibles")

    def cinq_etoiles(self, permis):
        """Écarte ou rend les titres notés 5★ dans AutoMix IA ; les autres filtres, relus à l'instant, ne bougent pas."""
        sans = self.sans()
        if ("no:5" in sans) == permis:
            self._json("/api/automix-ia/reglages", {"sans": [s for s in sans if s != "no:5"] if permis else sans + ["no:5"]})

    def fondu(self):
        """Durée de l'enchaînement automatique de Bingo Disco, en secondes."""
        d = lire_json(CONF_BINGO, {}).get("automix_duration", 5); return max(0, min(8, d)) if isinstance(d, (int, float)) else 5

    def taire(self):
        """Pause qui tient. Pendant un enchaînement, Bingo Disco ne met en pause que le titre sortant : l'entrant se remettrait à jouer juste après."""
        t = self._json("/api/state").get("current_song"); ok = self.bascule(False)
        if ok:
            self.veille = object(); threading.Thread(target=self._veiller, args=(t, self.veille), daemon=True).start()
        return ok

    def _veiller(self, titre, moi):
        fin = time.time() + self.fondu() + 5
        while time.time() < fin and self.veille is moi:
            time.sleep(.3)
            try:
                s = self._json("/api/state")
                if s.get("is_playing") and s.get("current_song") != titre and self.veille is moi:
                    vol = self.volume(); self.regler_volume(0); self.bascule(False); self.regler_volume(vol)
                    dit("Bingo Disco enchaînait à cet instant : remis en pause"); return
            except Refus:
                pass

    def bascule(self, voulu):
        """Pause ou lecture. Le bouton de la régie est une bascule : on ne l'actionne que si l'état n'est pas déjà le bon."""
        if voulu:
            self.veille = None   # reprise demandée : la surveillance de la pause s'arrête
        for _ in range(2):
            if self.joue() == voulu:
                return True
            self.message("admin_command", {"cmd": "play_pause"}); fin = time.time() + 2.5
            while time.time() < fin:
                time.sleep(.2)
                if self.joue() == voulu:
                    return True
        return self.joue() == voulu


EN_RELAIS = {}      # relais en cours : { clé : fil }
EN_COURS = {}       # les mêmes : { clé : Relais }


def vdj_ouvert():
    return subprocess.run(["pgrep", "-f", "VirtualDJ.app/Contents/MacOS"], capture_output=True).returncode == 0


class Relais:
    """Bingo Disco (lecteur intégré) laisse la place au morceau, puis la suite selon le moment :
    « vdj » = AutoMix IA continue avec VirtualDJ ; « integre » = Bingo Disco reprend à la fin du morceau, à son volume d'origine.
    Chaque étape faite est notée : rouvrir le programme reprend où il en était. Règle : jamais de silence.
    Bingo Disco n'est baissé que si le morceau joue pour de vrai, et il reprend si la suite prévue ne vient pas."""
    actif = None    # clé du dernier relais lancé : un moment qui en suit un autre prend sa place

    def __init__(self, v, x, f, suite, mac=None):
        self.v, self.x, self.f, self.mac, self.b, self.cle = v, x, f, mac, Bingo(), cle_de(x)
        j = lire_json(RELAIS, {}); self.j = j if j.get("cle") == self.cle else {"cle": self.cle, "suite": suite}
        if j.get("cle") != self.cle and not j.get("fini") and j.get("bingo") == "pause" and time.time() - j.get("le", 0) < 3600:
            self.j.update(vol=j["vol"], herite=True)   # Bingo Disco est en pause à cause du moment d'avant : c'est ce relais qui le fera reprendre
        self.reste = None    # secondes de morceau restantes, à la dernière lecture
        self.stop = False    # ■ dans la régie
        self.libre = False   # le titre d'après joue : l'Automix peut repartir tout de suite
        if mac:
            self.j["pid"] = mac.pid

    def note(self, **k):
        self.j.update(k, le=time.time()); ecrire_json(RELAIS, self.j)

    def demarrer(self):
        if self.j.get("fini") or self.cle in EN_RELAIS:
            return
        self.note(); Relais.actif = self.cle; EN_COURS[self.cle] = self; EN_RELAIS[self.cle] = t = threading.Thread(target=self.fil, daemon=True); t.start()

    def ensuite(self):
        """Pour la régie : ce qui vient après le morceau, pour qu'Alexis n'ait rien à activer."""
        return " · ensuite " + ("l'Automix, éteint exprès, repart tout seul" if self.j.get("ia") or (self.x.get("automix") and self.j["suite"] == "vdj") else "Bingo Disco reprend") if self.j.get("bingo") == "pause" or self.j.get("ia") or self.x.get("automix") else ""

    def choix(self):
        """La suite suit le bouton « Bingo Disco / VirtualDJ » d'AutoMix IA, touché par Alexis : sur VirtualDJ, la musique y reste."""
        if self.j["suite"] != "integre" or self.mac or self.j.get("choix") or self.j.get("bingo"):
            return
        try:
            if self.b._json("/api/automix-ia/etat").get("source") == "virtualdj":
                self.note(suite="vdj", choix=True); dit("VirtualDJ est choisi dans AutoMix IA : la suite reste dans VirtualDJ")
        except Refus:
            pass   # Bingo Disco fermé : baisser_bingo le dira

    def fil(self):
        try:
            self.choix()
            if not self.j.get("bingo") and not self.baisser_bingo():
                self.note(fini=True); return
            self.surveiller()
        except Exception as e:
            dit(f"⚠️ relais interrompu ({e}) : prévois la suite à la main")
        finally:
            EN_RELAIS.pop(self.cle, None); EN_COURS.pop(self.cle, None)

    # --- le morceau
    def platine(self):
        """La platine qui joue notre morceau, ou None."""
        return next((k for k in (1, 2) if self.v.joue(k) and court(self.v.lis(f"deck {k} get_filepath")) == court(self.f)), None)

    def mac_joue(self):
        if self.mac:
            return self.mac.poll() is None
        r = subprocess.run(["ps", "-p", str(self.j["pid"]), "-o", "command="], capture_output=True, text=True); return "JavaScript" in r.stdout   # programme rouvert

    def confirme(self):
        """Le morceau avance vraiment, et il s'entend."""
        if self.j.get("pid"):
            return self.mac_joue()
        for _ in range(3):
            try:
                k = self.platine()
                if k is not None and self.v.vrai(f"deck {k} is_audible"):
                    a = self.v.temps(k)[0]; time.sleep(.3)
                    if self.v.temps(k)[0] > a + .1:
                        self.reste = self.v.nombre(f"deck {k} get_time remain") / 1000
                        return True
            except Refus:
                pass
            time.sleep(.3)
        return False

    # --- Bingo Disco
    def baisser_bingo(self):
        """False : on renonce, Bingo Disco garde la main."""
        try:
            joue = self.b.joue()
        except Refus as e:
            dit(f"⚠️ {e} : pas de relais, prévois la suite du morceau à la main"); return False
        if not joue:   # déjà arrêté : par nous (programme rouvert, moment précédent), ou il ne jouait pas
            self.note(bingo="pause" if "vol" in self.j else "muet")
            if "vol" in self.j:
                self.b.regler_volume(self.j["vol"])
            return True
        if not self.confirme():
            dit("⚠️ rien ne confirme que le morceau s'entend : Bingo Disco continue, je n'y touche pas"); return False
        vol = self.j.get("vol", self.b.volume()); self.note(vol=vol)   # noté avant de baisser : toujours de quoi le remettre
        try:
            for i in range(1, 7):
                self.b.regler_volume(round(vol * (1 - i / 6))); time.sleep(FONDU / 8)
            if not self.confirme():
                self.b.regler_volume(vol); dit("⚠️ le morceau s'est arrêté : Bingo Disco remonte et garde la main"); return False
            if self.b.taire():
                self.b.regler_volume(vol); dit("Bingo Disco est en pause, le morceau a la main")   # en pause : son volume est remis sans s'entendre
            else:
                dit("⚠️ Bingo Disco ne se met pas en pause : il reste muet")
        except Refus as e:
            dit(f"⚠️ {e} pendant la baisse : vérifie Bingo Disco")
        self.note(bingo="pause"); return True

    def reprise(self, pourquoi):
        """Bingo Disco reprend, à son volume d'origine."""
        dit(pourquoi)
        if self.j.get("bingo") != "pause" and not self.stop and self.j["suite"] == "vdj" and self.secours():
            return
        if self.j.get("bingo") != "pause":
            dit("la suite est à toi dans VirtualDJ" if self.j.get("choix") else "⚠️ Bingo Disco ne jouait pas avant le morceau : je ne le lance pas, choisis la suite à la main"); self.note(fini=True); return
        for i in range(8):
            try:
                vol = self.j["vol"]; self.b.regler_volume(max(5, round(vol * .3)))
                if self.b.bascule(True):
                    for k in range(4, 11):   # il remonte en 3 s : jamais une reprise brutale
                        self.b.regler_volume(round(vol * k / 10)); time.sleep(.4)
                    dit(f"✓ Bingo Disco a repris, volume {self.j['vol']}")
                    if self.j.get("ia") and not self.j.get("choix"):   # son bouton « VirtualDJ » n'est jamais changé à sa place
                        self.b._json("/api/automix-ia/source", {"source": "bingo"}); dit("AutoMix IA est revenu sur Bingo Disco")
                    break
            except Refus as e:
                if not i:
                    dit(f"❌ {e} : lance une musique à la main !")
            time.sleep(2)
        else:
            dit("❌ Bingo Disco ne repart pas : lance une musique à la main !")
        self.note(fini=True)

    def secours(self):
        """Plus rien ne joue et Alexis n'a rien arrêté : d'abord VirtualDJ, sinon Bingo Disco. Jamais de silence."""
        y, v = suite_de(self.x), self.v
        try:
            k = self.platine(); n = 3 - k if k else 1   # le morceau finit : ses dernières secondes ne comptent pas
            if any(v.joue(m) for m in (1, 2) if m != k):
                self.note(fini=True); return True
            if y:
                v.fais(f'deck {n} load "{y["f"]}"'); time.sleep(.7); v.fais("crossfader 50%"); v.fais(f"deck {n} level 100%"); v.fais(f"deck {n} play")
            else:
                fin = time.time() + 3
                while k and v.joue(k) and time.time() < fin:
                    time.sleep(.1)
                k = None
                v.fais("automix off"); time.sleep(.3); v.fais("automix on")
            fin = time.time() + 4
            while time.time() < fin:
                if any(v.joue(m) for m in (1, 2) if m != k):
                    if y:
                        suite_passee(y); v.fais("automix on")
                    dit("✓ secours : VirtualDJ repart" + (f" avec « {y['titre']} »" if y else "")); self.note(fini=True); return True
                time.sleep(.2)
        except Refus as e:
            dit(f"⚠️ {e}")
        for _ in range(4):
            try:
                if y:
                    self.b._json("/api/biblio/play_next", {"path": y["f"], "ici": True}); time.sleep(1)
                if not self.b.joue():
                    self.b.veille = None; self.b.message("admin_command", {"cmd": "next"}); fin = time.time() + 5
                    while time.time() < fin and not self.b.joue():
                        time.sleep(.3)
                if self.b.joue() or self.b.bascule(True):
                    dit("✓ secours : Bingo Disco joue la suite"); self.note(fini=True); return True
            except Refus as e:
                dit(f"⚠️ {e}")
            time.sleep(1)
        return False

    # --- AutoMix IA
    def ia(self):
        """AutoMix IA passe d'« intégré » à VirtualDJ, et remplit sa liste AutoMix. Éteint, il le reste : c'est Alexis qui l'allume."""
        if self.j.get("ia") or self.j["suite"] != "vdj":
            return
        try:
            lever(self.x["cle"], self.b); e = self.b._json("/api/automix-ia/etat")
            if self.j.get("choix") and e.get("source") != "virtualdj":   # il a rebasculé sur Bingo Disco pendant le morceau
                self.note(suite="integre", choix=False, change=True); dit("Bingo Disco est choisi dans AutoMix IA : il reprendra à la fin du morceau"); return
            if not e.get("actif"):
                raise Refus("il est éteint, allume-le pour que VirtualDJ enchaîne")
            if not self.j.get("choix"):
                self.b._json("/api/automix-ia/vdj/mode", {"mode": "automix"}); self.b._json("/api/automix-ia/source", {"source": "virtualdj"})
        except Refus as e:
            if self.j.get("err") != str(e):
                self.note(err=str(e)); dit(f"⚠️ AutoMix IA : {e}. Sinon Bingo Disco reprendra à la fin du morceau")
            return
        self.note(ia=True); dit("AutoMix IA continue avec VirtualDJ")

    def choisi_vdj(self):
        """Alexis a lui-même mis un titre en attente dans VirtualDJ depuis la régie : il passe avant celui de la fiche."""
        try:
            L = Bingo()._json("/api/automix-ia/liste").get("vdj_suite") or []
        except Refus:
            return False
        if L and L[0].get("auto") is False:
            if not self.j.get("sien"):
                self.note(sien=True); dit(f"ton choix passe ensuite : {L[0].get('nom')}")
            return True
        return False

    def poser_suite(self, reste):
        """Le titre d'après, juste derrière le morceau dans la liste AutoMix. AutoMix IA peut en glisser un autre entre-temps : revu deux fois avant la sortie."""
        y, v = suite_de(self.x), self.v
        if y and self.j.get("puis") and self.j.get("suivi") != y["f"] and reste > 6:
            self.j["puis"] = 0   # il a changé d'avis pendant le morceau
        if not y or not v.vrai("automix"):
            return
        if self.choisi_vdj():
            return
        k = self.platine(); n = 3 - k if k else None; la = bool(n) and court(v.lis(f"deck {n} get_filepath")) == court(y["f"])
        if not self.j.get("puis"):
            self.note(puis=1, suivi=y["f"])
            if not la:
                v.fais(f'automix_add_next "{y["f"]}"')
            dit(f"titre suivant dans VirtualDJ : {y['titre']}")
        elif self.j["puis"] < 2 and reste < 12:
            self.note(puis=2)
            if not la:
                v.fais(f'automix_add_next "{y["f"]}"')
        elif self.j["puis"] < 3 and reste < 6:
            self.note(puis=3)
            if n and not la and not v.joue(n):
                v.fais(f'deck {n} load "{y["f"]}"')

    def enchainer(self, reste):
        """AutoMix de VirtualDJ remis en route seulement vers la fin du morceau, et s'il a un titre à jouer : avant, rien ne peut faire sauter le morceau."""
        v = self.v
        if not (self.j.get("ia") or (self.x.get("automix") and self.j["suite"] == "vdj")) or reste > ENCHAINER or heure() < self.x["T"] + 5:
            return
        if v.vrai("automix"):
            if not self.j.get("auto"):
                self.note(auto=True)
            self.poser_suite(reste); return
        if suite_de(self.x) and v.nombre("file_count 'automix'") < 1:
            v.fais(f'automix_add_next "{suite_de(self.x)["f"]}"'); time.sleep(.3)
        if v.nombre("file_count 'automix'") < 1:
            if not self.j.get("vide"):
                self.note(vide=True); dit("⚠️ aucun titre prêt dans l'AutoMix de VirtualDJ : sans titre d'ici la fin, un secours part")
            return
        v.fais("automix on"); time.sleep(.3)
        if v.vrai("automix"):
            self.note(auto=True); dit("AutoMix de VirtualDJ en route pour la suite"); self.poser_suite(reste)
        elif not self.j.get("refus"):
            self.note(refus=True); dit("⚠️ VirtualDJ n'active pas son AutoMix : je réessaie, sinon Bingo Disco reprend à la fin du morceau")

    def lit(self, n):
        try:
            return self.v.joue(n)
        except Refus:
            if n < 3:
                raise
            return False   # platines 3 et 4 absentes

    def preparer_sortie(self, k, reste):
        """Le titre d'après est connu : il est chargé sur l'autre platine, comme le morceau lui-même. AutoMix reste arrêté jusque-là, il la remplacerait. True : c'est ce chemin qu'on suit."""
        y, v, n = suite_de(self.x), self.v, 3 - k
        if not y or self.j["suite"] != "vdj" or self.choisi_vdj():
            return False
        if reste < 14 and not v.joue(n):
            if v.vrai("automix"):
                v.fais("automix off"); time.sleep(.3)
            if court(v.lis(f"deck {n} get_filepath")) != court(y["f"]):
                v.fais(f'deck {n} load "{y["f"]}"'); time.sleep(.5)
                if self.j.get("prete") != y["f"]:
                    self.note(prete=y["f"]); dit(f"titre suivant prêt sur la platine {n} : {y['titre']}")
        return True

    def passer_a_la_suite(self, k):
        """Au point de sortie : l'autre platine part, celle du morceau baisse, puis l'Automix est remis en route sur le nouveau titre."""
        y, v, n = suite_de(self.x), self.v, 3 - k
        if not y or v.joue(n) or court(v.lis(f"deck {n} get_filepath")) != court(y["f"]):
            return False
        v.fais("crossfader 50%"); v.fais(f"deck {n} level 100%"); v.fais(f"deck {n} play"); fin = time.time() + 1
        while not v.joue(n):
            if time.time() > fin:
                return False
            time.sleep(.05)
        for i in range(1, 11):
            v.fais(f"deck {k} level {round(100 * (1 - i / 10))}%"); time.sleep(FONDU / 10)
        v.fais(f"deck {k} pause"); v.fais(f"deck {k} level 100%"); dit(f"point de sortie {mmss(self.x['fin'])} : « {y['titre']} » joue sur la platine {n}")
        suite_passee(y); self.f = Path(y["f"]); self.x = dict(self.x, titre=y["titre"], fin=0, puis=None, fixe=False); self.libre = True
        self.note(sorti=True, auto=False, vide=False); return True

    def sortir(self, k, reste):
        """Point de sortie dans VirtualDJ. True : le relais est fini."""
        if reste > .3:
            time.sleep(max(0, min(.4, reste - .2))); return False
        if self.preparer_sortie(k, reste) and self.passer_a_la_suite(k):
            return False
        if self.v.vrai("automix"):
            self.v.fais("automix_skip"); self.note(auto=True, sorti=True); dit(f"point de sortie {mmss(self.x['fin'])} : l'Automix enchaîne"); return False
        if self.j.get("bingo") == "pause":
            self.couper(f"point de sortie {mmss(self.x['fin'])}"); return True
        self.note(sorti=True); dit(f"⚠️ point de sortie {mmss(self.x['fin'])} : rien n'est prêt derrière, le morceau continue"); return False

    def couper(self, pourquoi="■ arrêté depuis la régie"):
        """■ ou point de sortie : le morceau baisse et s'arrête, puis Bingo Disco reprend."""
        if self.mac:
            self.mac.terminate()
        elif self.j.get("pid"):
            if self.mac_joue():
                subprocess.run(["kill", str(self.j["pid"])], capture_output=True)
        else:
            try:
                k = self.platine()
                if k:
                    for i in range(1, 7):
                        self.v.fais(f"deck {k} level {round(100 * (1 - i / 6))}%"); time.sleep(.2)
                    self.v.fais(f"deck {k} pause"); self.v.fais(f"deck {k} level 100%")
            except Refus as e:
                dit(f"⚠️ {e} : arrête le morceau dans VirtualDJ")
        self.reprise(pourquoi)

    def relancer(self):
        """Le morceau s'est arrêté avant sa fin. AutoMix rallumé à la main pendant qu'il jouait l'arrête : il repart, calé. Arrêté sans ça : c'est un choix, on attend 8 s qu'il reparte."""
        v, fin = self.v, time.time() + 8
        k = next((k for k in (1, 2) if court(v.lis(f"deck {k} get_filepath")) == court(self.f)), None)
        am = v.vrai("automix")
        if k and (am or heure() < self.x["T"]) and not self.j.get("relance") and not any(v.joue(n) for n in (1, 2)):
            if am and not self.j.get("dans"):
                v.fais("automix off")
            v.fais(f"deck {k} play"); self.note(relance=True); dit("le morceau s'était arrêté" + (" (AutoMix rallumé pendant qu'il jouait)" if am and not self.j.get("dans") else "") + " : je le relance. L'Automix repartira tout seul")
        elif k:
            dit("le morceau est arrêté : j'attends 8 s qu'il reparte")
        while k and time.time() < fin and not self.stop and not any(v.joue(n) for n in (1, 2) if n != k):
            if v.joue(k):
                time.sleep(.3); self.recaler(k); return True
            time.sleep(.2)
        return False

    def recaler(self, k):
        """Avant l'heure dite seulement : l'instant choisi doit tomber juste."""
        if heure() < self.x["T"] - 1 and not self.libre:
            a, t = self.v.temps(k); e = position(self.x, t) - a
            if .15 < abs(e) < 60:
                self.v.fais(f"deck {k} goto {round(e * 1000):+d}ms"); dit(f"morceau recalé de {e:+.1f} s")

    def surveiller(self):
        """Jusqu'à la fin du morceau, et au titre suivant."""
        v, reste, muet, autre = self.v, self.reste, 0, 0; fin = heure() + (reste or 0)
        D = None
        while Relais.actif == self.cle:
            t = time.time() + (min(PAS, .4) if heure() < self.x["T"] or reste is not None and reste <= ENCHAINER + 5 else PAS)
            while time.time() < t and not self.stop:
                time.sleep(.1)
            if self.stop:
                self.couper(); return
            if self.j.get("pid"):
                if not self.mac_joue():
                    self.reprise("le morceau joué par le Mac est fini"); return
                continue
            self.ia()
            try:
                D = D or decks(v); k = self.platine(); L = [n for n in D if n != k and self.lit(n)]
                if k:
                    reste, muet, autre = v.nombre(f"deck {k} get_time remain") / 1000, 0, 0; fin = heure() + reste
                    if L:
                        continue   # le mélange avec le titre suivant a commencé
                    if self.x.get("fin") and not self.j.get("sorti"):   # tout se passe comme si le morceau finissait là
                        reste = max(0, self.x["fin"] - v.temps(k)[0])
                        if not self.preparer_sortie(k, reste):
                            self.enchainer(reste)
                        if self.sortir(k, reste):
                            return
                        continue
                    self.enchainer(reste)
                    if reste < 1.5 and not self.j.get("auto"):
                        self.reprise("fin du morceau"); return
                    continue
                if L:
                    autre += 1; muet = 0
                    if autre > 1:
                        suite_passee(suite_de(self.x)); dit("✓ VirtualDJ a enchaîné, le relais est terminé" if self.j.get("auto") else "une autre platine de VirtualDJ joue : je laisse VirtualDJ continuer"); self.note(fini=True); return
                    continue
                muet += 1
                if muet < 3:
                    continue
                if self.j["suite"] == "vdj" and reste is not None and reste > FIN_MORCEAU and self.relancer():
                    muet = 0; continue
                if self.j["suite"] == "vdj" and reste is not None and reste > FIN_MORCEAU:
                    dit("le morceau a été arrêté à la main : je ne touche plus à rien"); self.note(fini=True); return
            except Refus:
                muet += 1
                if muet < 3 or (vdj_ouvert() and (heure() < fin or self.j.get("auto"))):
                    continue   # VirtualDJ est ouvert mais répond mal : sa musique joue sans doute encore, on ne lance rien par-dessus
            self.reprise("VirtualDJ ne joue plus rien"); return


class DansVDJ(Relais):
    """Moment à heure fixe DANS l'AutoMix de VirtualDJ, qui n'est jamais éteint : le morceau passe en tête de sa liste, le programme déclenche l'enchaînement à l'heure,
    pose la bonne position juste après le fondu, et déclenche l'enchaînement suivant au point de sortie. Un titre envoyé par Alexis entre-temps devient le suivant : il ne coupe rien."""
    FICHIER = DOSSIER / ".depart-vdj.json"   # retard mesuré la dernière fois : le recalage devient imperceptible
    POSER = 6     # secondes avant : assez pour que VirtualDJ ouvre le titre, trop court pour qu'AutoMix IA en glisse un autre devant

    laisse = False   # Alexis passe à Bingo Disco : la bascule prend la suite
    sien = ""     # titre choisi par Alexis pour la suite

    def possible(self):
        """Un titre joue dans VirtualDJ et Bingo Disco se tait. AutoMix oublié : il est mis en route."""
        v = self.v
        if not any(v.joue(k) for k in (1, 2)):
            return False
        try:
            if self.b.joue():
                return False
        except Refus:
            pass
        if not v.vrai("automix"):
            v.fais("automix on"); time.sleep(.5)
            if not v.vrai("automix"):
                return False
            dit("AutoMix de VirtualDJ était éteint : je l'ai mis en route")
        return True

    def ajouter(self, f):
        if self.v.fais(f'automix_add_next "{f}"').lower() not in ("true", "on", "yes", "1"):
            raise Refus("VirtualDJ n'a pas pris le titre dans sa liste AutoMix")

    def fichier_en_jeu(self):
        return next((court(self.v.lis(f"deck {k} get_filepath")) for k in (1, 2) if self.v.joue(k)), "")

    def lancer(self, encore=None):
        """Du choix du titre au départ. Refus : l'ancienne méthode (platine libre) prend la suite, il reste le temps de rattraper."""
        v, x = self.v, self.x; t = depart(x); dit(f"⏳ {x['moment']} : départ à {hms(t)}, dans l'AutoMix de VirtualDJ, qui reste allumé")
        L = [v.nombre(f"deck {k} get_time remain") / 1000 for k in (1, 2) if v.joue(k)]; reste = max(L) if L else 0; d = t - heure()
        if d > 20 and d - 15 < reste < d + 10 and v.nombre("file_count 'automix'") > 1:   # le titre en cours compte pour un
            v.fais("automix_skip"); dit("le titre en cours finirait juste avant le morceau : je passe au suivant dès maintenant")
        patienter(t - self.POSER, encore); fin = time.time() + 3
        while time.time() < fin and v.joue(1) and v.joue(2):
            time.sleep(.2)
        if not v.vrai("automix"):
            v.fais("automix on"); time.sleep(.2)
        self.ajouter(self.f)
        try:
            delai = lire_json(self.FICHIER, {}).get("delai", .3); patienter(t - max(-1, min(5, delai)), encore)
        except Change:
            dit("⚠️ annulé, mais le morceau est déjà en tête de la liste AutoMix : retire-le dans VirtualDJ"); raise
        parti = None
        for essai in range(3):
            if not self.platine():
                v.fais("automix_skip"); parti = heure()
            fin = time.time() + 8
            while time.time() < fin and not self.platine():
                time.sleep(.05)
            if self.platine():
                break
        else:
            raise Refus("l'AutoMix n'a pas lancé le morceau")
        self.k = self.platine(); dit(f"▶ {x['titre']} : enchaîné par l'AutoMix, platine {self.k}"); self.note(dans=True, delai=delai if parti and not essai else None); self.demarrer()

    def caler(self, n=2, seuil=.04):
        """L'instant choisi doit tomber pile : position relue et corrigée, seulement avant l'heure."""
        d = DepartVDJ(self.v, self.x, self.f); e = 0
        for _ in range(n):
            d.k = self.platine()
            if not d.k or heure() > self.x["T"] - 1:
                return e
            e = d.ecart()
            if abs(e) <= seuil or position(self.x, heure()) < 0:
                return e
            self.v.fais(f"deck {d.k} goto {round(e * 1000):+d}ms"); time.sleep(.3)
        return d.ecart()

    def fil(self):
        try:
            self.choix(); self.j["bingo"] = self.j.get("bingo") or "muet"; self.suivre()
        except Exception as e:
            dit(f"⚠️ suivi interrompu ({e}) : l'AutoMix de VirtualDJ continue seul")
        finally:
            EN_RELAIS.pop(self.cle, None); EN_COURS.pop(self.cle, None)

    def ensuite(self):
        """Dans la régie : l'heure exacte de la sortie, et ce qui vient."""
        x, y = self.x, suite_de(self.x)
        if self.libre or not x.get("fin") or self.j.get("sorti"):
            return " · ensuite l'Automix continue"
        n = self.sien or (y["titre"] if y else "le titre choisi par l'IA"); return f" · SORTIE à {mmss(x['fin']).split(',')[0]} ({hms(x['T'] + x['fin'] - x['r']).split(',')[0]}) → {n}"

    def repere(self, k):
        """Point de sortie visible sur la forme d'onde de VirtualDJ : un repère « SORTIE » sur un numéro libre. Ceux d'Alexis ne bougent jamais."""
        v, fin = self.v, self.x.get("fin")
        if not fin:
            return
        try:
            dur = v.temps(k)[0] + v.nombre(f"deck {k} get_time remain") / 1000; ici = lambda: next((n for n in range(1, 9) if self._repere(k, n, dur, fin)), 0)
            if ici():
                return   # déjà là
            libre = next((n for n in range(8, 0, -1) if not v.vrai(f"deck {k} has_cue {n}")), 0)
            if libre:
                v.fais(f"deck {k} set_cue {libre} {round(fin * 1000)}ms"); time.sleep(.2); n = ici()   # VirtualDJ peut le ranger sous un autre numéro : retrouvé par sa position
                if n:
                    v.fais(f'deck {k} cue_name {n} "SORTIE"'); dit(f"repère « SORTIE » posé à {mmss(fin)} dans VirtualDJ")
        except Refus:
            pass   # un confort : jamais une raison de gêner le morceau

    def _repere(self, k, n, dur, fin):
        try:
            return self.v.vrai(f"deck {k} has_cue {n}") and abs(self.v.nombre(f"deck {k} cue_pos {n}") * dur / 100 - fin) < 1
        except Refus:
            return False

    def lire_choix(self):
        try:
            L = self.b._json("/api/automix-ia/liste").get("vdj_suite") or []; self.sien = L[0].get("nom") or "" if L and L[0].get("auto") is False else ""
        except (Refus, AttributeError):
            pass

    def sortie(self, k):
        """Le point de sortie approche : le titre d'après est posé, sauf si Alexis en a choisi un."""
        v, y = self.v, suite_de(self.x); reste = self.x["fin"] - v.temps(k)[0]
        if reste > self.POSER:
            return
        if not self.j.get("pose"):
            self.note(pose=True)
            if y and not self.choisi_vdj():
                self.ajouter(y["f"]); dit(f"titre suivant dans l'AutoMix : {y['titre']}")
            return
        if reste > .3:
            time.sleep(max(0, min(.4, reste - .2))); return
        for _ in range(2):
            v.fais("automix_skip" if v.vrai("automix") else "automix on"); fin = time.time() + 6   # éteint à la main : le rallumer fait passer au titre suivant
            while time.time() < fin:
                f = next((court(v.lis(f"deck {n} get_filepath")) for n in (1, 2) if v.joue(n) and court(v.lis(f"deck {n} get_filepath")) != court(self.f)), "")
                if f:
                    dit(f"point de sortie {mmss(self.x['fin'])} : l'AutoMix enchaîne" + (f" sur « {y['titre']} »" if y and f == court(y["f"]) else ""))
                    if y and f == court(y["f"]):
                        suite_passee(y)
                    self.note(sorti=True); return
                time.sleep(.2)
        if self.passer_a_la_suite(k):   # l'AutoMix ne répond pas : platine à platine
            return
        self.note(sorti=True); dit("⚠️ l'AutoMix n'enchaîne pas : le morceau continue")

    def suivre(self):
        v, x, T, muet, reste, fait = self.v, self.x, self.x["T"], 0, 999, set(); lu = 0
        while Relais.actif == self.cle:
            time.sleep(.3)
            try:
                if self.laisse:
                    self.note(fini=True); return
                if self.stop:
                    v.fais("automix_skip"); dit("■ : l'AutoMix passe au titre suivant"); self.note(fini=True); return
                k = self.platine()
                if k:
                    muet = 0; reste = v.nombre(f"deck {k} get_time remain") / 1000
                    for n in (46, 25, 8):   # après le fondu, puis deux relectures : une vitesse changée par l'AutoMix décalerait minuit
                        if n not in fait and T - heure() < n:
                            if not fait and self.j.get("delai") is not None and T - heure() > 1:   # première lecture, avant toute correction : la prochaine fois partira juste
                                d = DepartVDJ(v, x, self.f); d.k = k; e = d.ecart()
                                if abs(e) < 6:
                                    ecrire_json(self.FICHIER, {"delai": round(self.j["delai"] + e, 3)}); dit(f"retard mesuré au départ : {e:+.2f} s, retenu pour la prochaine fois")
                            fait |= {m for m in (46, 25, 8) if m >= n}; v.fais(f"deck {k} pitch 100%"); e = self.caler(2)
                            dit(f"✓ calé à {abs(e) * 1000:.0f} ms près")
                            if "cue" not in fait:
                                fait.add("cue"); self.repere(k)
                    if time.time() > lu:
                        lu = time.time() + 3; self.lire_choix()
                    if self.libre and reste < 20 and not v.vrai("automix"):
                        v.fais("automix on"); dit("AutoMix de VirtualDJ remis en route pour la suite")
                    if heure() < T:
                        continue
                    self.ia()
                    if x.get("fin") and not self.j.get("sorti"):
                        self.sortie(k)
                    continue
                if self.fichier_en_jeu():
                    if not self.apres_moi():
                        return
                    muet = 0; continue
                muet += 1
                if muet < 2:
                    continue
                if reste > FIN_MORCEAU:
                    if self.relancer():
                        muet = 0; continue
                    dit("la musique a été arrêtée à la main : je ne touche plus à rien"); self.note(fini=True); return
                if muet > 6:
                    self.reprise("VirtualDJ ne joue plus rien"); return
            except Refus:
                muet += 1; time.sleep(1)
                if muet > 8 and not vdj_ouvert():
                    self.reprise("VirtualDJ est fermé"); return

    def apres_moi(self):
        """Un autre titre joue. Le deuxième morceau du moment est suivi jusqu'au bout, pour qu'il y ait toujours une suite ; sinon c'est fini."""
        y = suite_de(self.x)
        self.ia()
        if self.libre or not y or self.fichier_en_jeu() != court(y["f"]):
            dit("✓ l'AutoMix de VirtualDJ continue, tout est terminé"); self.note(fini=True); return False
        self.f = Path(y["f"]); self.x = dict(self.x, titre=y["titre"], fin=0, puis=None, fixe=False); self.libre = True; self.note(sorti=True); return True


# ---------- la bascule de l'Automix, depuis la régie ----------
class Bascule:
    """Alexis touche « VirtualDJ » ou « Bingo Disco » dans AutoMix IA : à la fin du titre en cours, ou dès ⏭, l'un baisse et l'autre démarre.
    Jamais sans son clic. Affichée dans la régie comme un morceau en cours (■ = annuler). Celui qui joue ne baisse que si l'autre joue pour de vrai."""
    CLE, AVANT = "bascule", 6.0     # secondes avant la fin du titre en cours (et avant l'enchaînement de Bingo Disco)

    def __init__(self, c, R):
        self.R, self.b, self.v = R, Bingo(), VDJ(c.get("vdj_port") or 80, c.get("vdj_mdp")); self.source, self.vers, self.stop, self.x = None, "", False, {}

    def ensuite(self):
        return ""

    def vdj_joue(self):
        return [k for k in (1, 2) if self.v.joue(k)]

    def etat(self, t):
        self.x = {"cle": self.CLE, "moment": "Passage à " + ("VirtualDJ" if self.vers == "virtualdj" else "Bingo Disco"), "titre": t}; EN_COURS[self.CLE] = self

    def finir(self, msg):
        EN_COURS.pop(self.CLE, None); self.vers, self.stop = "", False; dit(msg)

    def dire(self, t):
        if self.x.get("titre") != t:
            self.etat(t); dit(f"{self.x['moment']} : {t}")

    def abandon(self, msg):
        if self.auto:
            self.auto = False
            try:
                self.v.fais("automix on")
            except Refus:
                msg += ". Remets AutoMix en route dans VirtualDJ"
        self.finir(msg)

    def clic(self, vers):
        """Le bouton vient de changer."""
        self.vers, self.stop, self.auto, self.x, self.essais = vers, False, False, {}, 0; relire_fondu()
        s = self.b._json("/api/state"); self.titre = s.get("current_song")
        if vers == "virtualdj":
            if not s.get("is_playing"):
                self.vers = ""; return   # rien ne joue dans Bingo Disco : rien à passer
        elif not self.vdj_joue():
            self.vers = ""; return
        elif self.v.vrai("automix"):
            self.v.fais("automix off"); self.auto = True   # le titre en cours va jusqu'à sa fin, sans enchaîner un autre
        self.dire("à la fin du titre en cours, ou tout de suite avec ⏭")

    def vers_vdj(self):
        s = self.b._json("/api/state"); J = self.vdj_joue(); reste = float(s.get("remaining_time") or 0)
        if not J:
            if not s.get("is_playing") or not (s.get("current_song") != self.titre or 0 < reste <= self.AVANT + self.b.fondu() or self.essais):
                return   # en pause (discours…) ou pas encore la fin
            j = self.b._json("/api/automix-ia/liste"); L = [i["path"] for i in j.get("items") or [] if i.get("path")]
            if j.get("vdj_mode") != "automix":
                self.dire("mode Platines : lance le titre dans VirtualDJ, Bingo Disco baissera"); return
            if self.v.nombre("file_count 'automix'") < 1 and not L:
                self.titre = s.get("current_song"); self.dire("VirtualDJ n'a encore aucun titre prêt, Bingo Disco continue"); return
            self.essais += 1; self.v.fais("crossfader 50%")
            if L and not j.get("vdj_suite"):   # la liste de VirtualDJ garde les titres déjà joués : sans titre derrière, il ne démarrerait pas
                self.v.fais(f'automix_add_next "{L[0]}"')
            if self.v.vrai("automix"):
                self.v.fais("automix off"); time.sleep(.3)   # tout est arrêté : seul un nouveau départ lance le titre suivant
            self.v.fais("automix on")
            fin = time.time() + 5
            while time.time() < fin and not self.vdj_joue():
                time.sleep(.1)
            J = self.vdj_joue(); fixes = {court(x["p"]) for x in list(self.R.L) if x.get("p")}
            if J and any(court(self.v.lis(f"deck {J[0]} get_filepath")).endswith(f) for f in fixes):
                self.v.fais("automix_skip"); time.sleep(.5); J = self.vdj_joue()   # le morceau de minuit resté sur une platine ne part jamais ici
            if not J:
                self.titre = s.get("current_song")
                if self.essais >= 3:
                    self.finir("⚠️ VirtualDJ ne démarre pas : Bingo Disco continue. Lance AutoMix dans VirtualDJ")
                else:
                    self.dire("VirtualDJ n'a pas démarré, je réessaie")
                return
        a = self.v.temps(J[0])[0]; time.sleep(.2)
        if self.v.temps(J[0])[0] <= a:
            return
        vol = self.b.volume()
        for i in range(1, 7):
            self.b.regler_volume(round(vol * (1 - i / 6))); time.sleep(FONDU / 12)
        ok = self.b.taire(); self.b.regler_volume(vol)
        self.finir("✓ VirtualDJ a pris la suite, Bingo Disco est en pause" if ok else "⚠️ Bingo Disco ne se met pas en pause : arrête-le dans la régie")

    def vers_bingo(self):
        J = self.vdj_joue(); joue = self.b.joue()
        if not joue:
            if J and max(self.v.nombre(f"deck {k} get_time remain") / 1000 for k in J) > self.AVANT + 2:
                return
            self.essais += 1; self.b.veille = None; self.b.message("admin_command", {"cmd": "next"}); fin = time.time() + 6
            while time.time() < fin and not joue:
                time.sleep(.3); joue = self.b.joue()
            if not joue:
                if self.essais < 2:
                    return
                L = self.b._json("/api/automix-ia/liste").get("items") or []   # lecteur vide : « suivant » n'y lance rien, un titre proposé par l'IA si
                if L and L[0].get("path"):
                    self.b._json("/api/biblio/play_next", {"path": L[0]["path"], "ici": True}); time.sleep(1)
                    if not self.b.joue():   # un titre chargé, en pause : le nouveau attend derrière
                        self.b.message("admin_command", {"cmd": "next"})
                    fin = time.time() + 5
                    while time.time() < fin and not self.b.joue():
                        time.sleep(.3)
                if not self.b.bascule(True):
                    self.abandon("⚠️ Bingo Disco ne démarre pas : VirtualDJ continue"); return
        J = self.vdj_joue(); N = {k: self.v.nombre(f"deck {k} level") for k in J}; N = {k: n / 100 if n > 1 else n for k, n in N.items()}
        for i in range(1, 21):   # sortie progressive, en 4 s
            for k, n in N.items():
                self.v.fais(f"deck {k} level {round(100 * n * (1 - i / 20))}%")
            time.sleep(.2)
        for k, n in N.items():
            self.v.fais(f"deck {k} pause"); self.v.fais(f"deck {k} level {round(100 * n)}%")
        self.auto = False; self.finir("✓ Bingo Disco a pris la suite, VirtualDJ est arrêté")

    def pas(self):
        src = self.b._json("/api/automix-ia/etat").get("source")
        r = next((r for r in list(EN_COURS.values()) if isinstance(r, DansVDJ)), None)
        if r and self.source == "virtualdj" and src == "bingo" and heure() > r.x["T"] + 2:   # après l'heure dite, son clic compte : dès le titre d'après, ou tout de suite s'il a lancé Bingo Disco
            r.laisse = r.laisse or r.libre or self.b.joue()
            return   # le suivi du moment se retire, puis la bascule se fait au passage suivant
        if EN_RELAIS or any(x.get("fixe") and x["T"] is not None and -10 < depart(x) - heure() < PREPARER + 5 for x in list(self.R.L)):
            if self.vers:
                self.finir("le moment à heure fixe passe devant la bascule")   # il suit lui-même le bouton
            self.source = src; return
        if self.source is None:
            self.source = src
            if src == "virtualdj" and not self.vdj_joue():   # déjà choisi avant l'ouverture, mais c'est Bingo Disco qui joue : le bouton fait foi
                self.clic(src)
            elif src == "bingo" and self.vdj_joue() and self.b.joue():   # les deux jouent : son dernier choix, Bingo Disco, fait foi
                self.clic(src)
        if src != self.source:
            if self.vers:
                self.abandon("bascule annulée")
            else:
                self.clic(src)
            self.source = src
        if self.stop:
            self.abandon("bascule annulée depuis la régie")
        if self.vers:
            (self.vers_vdj if self.vers == "virtualdj" else self.vers_bingo)()

    def fil(self):
        err = ""
        while True:
            try:
                self.pas(); err = ""
            except Exception as e:
                if self.vers and str(e) != err:
                    err = str(e); dit(f"⚠️ bascule : {e}, je réessaie")
            time.sleep(.3 if self.vers else 1)


class Garde:
    """VirtualDJ choisi dans AutoMix IA mais muet (« Network Control » s'éteint à chaque fermeture de VirtualDJ) : dit tout de suite, dans la fenêtre et dans la régie."""
    CLE = "garde"

    def __init__(self, c, R):
        self.c, self.R, self.stop, self.n = c, R, False, 0
        self.x = {"cle": self.CLE, "moment": "🔴 VirtualDJ ne répond pas", "titre": "rallume « Network Control » dans les effets du MASTER de VirtualDJ"}

    def ensuite(self):
        return ""

    def pas(self):
        bientot = any(x.get("fixe") and x.get("avec") == "vdj" and x["T"] is not None and 0 < depart(x) - heure() < 1800 for x in list(self.R.L))
        try:
            voulu = Bingo()._json("/api/automix-ia/etat").get("source") == "virtualdj"
        except Refus:
            voulu = False
        ok = True
        if voulu or bientot:
            try:
                VDJ(self.c.get("vdj_port") or 80, self.c.get("vdj_mdp")).lis("deck 1 play")
            except Refus:
                ok = False
        self.n = 0 if ok else self.n + 1
        if self.n == 2:
            EN_COURS[self.CLE] = self; dit(f"{self.x['moment']} : {self.x['titre']}")
        elif ok and EN_COURS.pop(self.CLE, None):
            dit("✓ VirtualDJ répond de nouveau")

    def fil(self):
        while True:
            if not any(0 < depart(x) - heure() < PREPARER + 5 for x in list(self.R.L) if x["T"] is not None):   # jamais pendant une préparation
                try:
                    self.pas()
                except Exception:
                    pass
            time.sleep(8)


# --- les 5★ gardés pour après le départ
VERROU5 = threading.RLock()


def lever(cle, b=None):
    """Les 5★ redeviennent disponibles, seulement si c'est ce programme qui les avait écartés."""
    with VERROU5:
        j = lire_json(PLAFOND, {}); e = j.get(cle)
        if not e or e.get("fini"):
            return
        if e["nous"]:
            (b or Bingo()).cinq_etoiles(True); dit("AutoMix IA : les titres 5★ sont de nouveau proposés")
        e["fini"] = True; ecrire_json(PLAFOND, j)


def plafond(L):
    """Avant le départ, AutoMix IA garde les 5★ pour après. Remis à la main par Alexis, ils le restent. Passé le départ, ou moment supprimé : plafond levé."""
    with VERROU5:
        j, b = lire_json(PLAFOND, {}), Bingo(); M4 = {x["cle"]: x for x in L if x.get("max4")}
        for cle, x in M4.items():
            e = j.get(cle)
            if x["T"] is None or (e and e.get("fini")):
                continue
            if heure() >= depart(x):
                lever(cle, b)
            elif depart(x) - heure() < 16 * 3600:
                la = "no:5" in b.sans()
                if not e:
                    j[cle] = {"nous": not la}; ecrire_json(PLAFOND, j)   # noté avant : un arrêt brutal n'oublie jamais de lever le plafond
                    if not la:
                        try:
                            b.cinq_etoiles(False)
                        except Refus:
                            j.pop(cle); ecrire_json(PLAFOND, j); raise
                    dit(f"AutoMix IA : pas de 5★ avant {hms(depart(x))}" + (" (déjà écartés par toi, je ne les remettrai pas)" if la else ""))
                elif e["nous"] and not la:
                    e["nous"] = False; ecrire_json(PLAFOND, j); dit("AutoMix IA : tu as remis les 5★ à la main, je n'y touche plus")
        for cle in [c for c, e in j.items() if c not in M4 and not e.get("fini")]:
            lever(cle, b)


def controler(L, faits, vus):
    """Bingo Disco et AutoMix IA prêts ? Dit à l'ouverture, puis 15 min avant le départ : assez tôt pour corriger."""
    for x in L:
        if not x.get("apres") or x["T"] is None or cle_de(x) in faits or heure() > depart(x):
            continue
        phase = (x["cle"], heure() > depart(x) - 900)
        if phase in vus:
            continue
        try:
            joue = Bingo().joue(); actif = x["apres"] != "vdj" or Bingo()._json("/api/automix-ia/etat").get("actif")
            if not actif:
                dit(f"🔴 {x['moment']} : AutoMix IA est ÉTEINT. Allume-le dans la régie de Bingo Disco avant {hms(depart(x))}, sinon VirtualDJ n'aura pas de suite et Bingo Disco reprendra")
            else:
                dit(f"✓ {x['moment']} : Bingo Disco répond" + (", AutoMix IA est allumé" if x["apres"] == "vdj" else ""))
            if phase[1]:
                dire_sortie()
            if phase[1] and not joue:
                dit("ℹ️ Bingo Disco ne joue rien en ce moment : il ne pourra pas reprendre après le morceau")
        except Refus as e:
            dit(f"🔴 {x['moment']} : {e}. Ouvre Bingo Disco avant {hms(depart(x))}")
        vus.add(phase)


def reprendre(c, L):
    """Programme rouvert après le départ : un relais commencé et pas fini continue."""
    j = lire_json(RELAIS, {})
    if not j.get("cle") or j.get("fini"):
        return
    for x in L:
        if x["T"] is not None and cle_de(x) == j["cle"] and depart(x) < heure() < x["T"] + 900:
            dit("je reprends le relais commencé"); (DansVDJ if j.get("dans") else Relais)(VDJ(c.get("vdj_port") or 80, c.get("vdj_mdp")), x, fichiers(c, x)[0], j["suite"]).demarrer()


# ---------- sur quelle carte son le Mac joue ----------
SORTIES_BINGO = Path.home() / "BingoDisco" / "audio_routing.json"   # carte de la salle et carte du casque, par leur nom ; seulement lu


def cartes():
    """([(nom, identifiant)] des sorties audio branchées, identifiant de la sortie par défaut du Mac), lus dans CoreAudio."""
    import ctypes as C
    ca = C.CDLL("/System/Library/Frameworks/CoreAudio.framework/CoreAudio"); cf = C.CDLL("/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation")
    class Adresse(C.Structure):
        _fields_ = [("quoi", C.c_uint32), ("ou", C.c_uint32), ("n", C.c_uint32)]
    code = lambda t: int.from_bytes(t.encode(), "big"); ca.AudioObjectGetPropertyDataSize.argtypes = [C.c_uint32, C.c_void_p, C.c_uint32, C.c_void_p, C.c_void_p]
    ca.AudioObjectGetPropertyData.argtypes = [C.c_uint32, C.c_void_p, C.c_uint32, C.c_void_p, C.c_void_p, C.c_void_p]
    cf.CFStringGetCString.argtypes = [C.c_void_p, C.c_char_p, C.c_long, C.c_uint32]; cf.CFRelease.argtypes = [C.c_void_p]
    def lis(objet, quoi, ou="glob"):
        a, n = Adresse(code(quoi), code(ou), 0), C.c_uint32()
        if ca.AudioObjectGetPropertyDataSize(objet, C.byref(a), 0, None, C.byref(n)):
            raise OSError(quoi)
        t = C.create_string_buffer(max(n.value, 1))
        if ca.AudioObjectGetPropertyData(objet, C.byref(a), 0, None, C.byref(n), t):
            raise OSError(quoi)
        return t.raw[:n.value]
    def texte(objet, quoi):
        ref, t = C.c_void_p(int.from_bytes(lis(objet, quoi), sys.byteorder)), C.create_string_buffer(1024)
        try:
            return t.value.decode() if ref and cf.CFStringGetCString(ref, t, 1024, 0x08000100) else ""
        finally:
            if ref:
                cf.CFRelease(ref)
    nums = lis(1, "dev#"); L, defaut = [], int.from_bytes(lis(1, "dOut"), sys.byteorder); uid = ""
    for i in range(0, len(nums), 4):
        d = int.from_bytes(nums[i:i + 4], sys.byteorder)
        try:
            if not lis(d, "stm#", "outp"):   # un micro n'est pas une sortie
                continue
            L.append((texte(d, "lnam"), texte(d, "uid ")))
            if d == defaut:
                uid = L[-1][1]
        except OSError:
            continue                          # débranchée pendant la lecture
    return L, uid


def sortie():
    """(identifiant de la carte de la salle, son nom, alerte). Identifiant vide : la sortie par défaut du Mac.
    La sortie réglée sur le Mac l'emporte toujours, sauf si c'est le casque : Bingo Disco l'y met lui-même à son démarrage, et le morceau n'irait pas en salle. Relu à chaque départ, les cartes vont et viennent."""
    try:
        L, defaut = cartes()
    except Exception as e:
        return "", "la sortie par défaut du Mac", f"cartes son illisibles ({type(e).__name__})"
    nom = next((n for n, u in L if u == defaut), "") or "la sortie par défaut du Mac"
    try:
        r = json.loads(SORTIES_BINGO.read_text("utf-8")); salle, casque = r.get("main_name"), r.get("cue_name")
    except FileNotFoundError:
        salle = casque = None
    except (OSError, ValueError, AttributeError):
        return "", nom, "réglage des sorties de Bingo Disco illisible"
    if not casque or nom != casque:              # la carte choisie par Alexis
        return "", nom, ""
    if not salle:                                # salle jamais choisie : la seule autre carte, sinon on ne devine pas
        autres = [n for n, _ in L if n != casque]; salle = autres[0] if len(autres) == 1 else None
        if not salle:
            return "", nom, "sortie de la salle pas choisie dans Bingo Disco, et la sortie du Mac est le casque"
    u = next((u for n, u in L if n == salle and u), "")
    return (u, salle, "") if u else ("", nom, f"la sortie de la salle « {salle} » n'est pas branchée, et la sortie du Mac est le casque")


def dire_sortie():
    _, nom, alerte = sortie()
    dit(f"⚠️ {alerte} : un morceau joué par le Mac sortirait sur « {nom} »" if alerte else f"✓ un morceau joué par le Mac sortirait sur « {nom} »")


# ---------- le Mac joue lui-même (AVAudioPlayer : départ programmé par la carte son) ----------
JXA = """ObjC.import('AVFoundation'); ObjC.import('Foundation');
function run(a){ const f = a[0], pos = +a[1], quand = +a[2], T = () => $.NSDate.date.timeIntervalSince1970;
  const p = $.AVAudioPlayer.alloc.initWithContentsOfURLError($.NSURL.fileURLWithPath(f), null);
  if(!p || p.isNil() || !(p.duration > 0)) throw new Error('morceau illisible');
  p.volume = a[3] ? +a[3] : 1; const defaut = () => { console.log('SORTIE'); p.currentDevice = $(); };
  if(a[4]) try{ p.currentDevice = $(a[4]); if(ObjC.unwrap(p.currentDevice) !== a[4]) defaut(); }catch(e){ defaut(); }
  if(!p.prepareToPlay && a[4]){ defaut(); p.prepareToPlay; } let att = quand - T(), de = pos; if(att < .3){ de += .3 - att; att = .3; }
  p.currentTime = de; p.prepareToPlay; const h = quand + (de - pos), part = () => p.playAtTime(p.deviceCurrentTime + (h - T()));
  if(!part()){ if(a[4]){ defaut(); p.currentTime = de; p.prepareToPlay; } if(!a[4] || !part()) throw new Error('lecture refusée'); }
  const fin = +(a[5] || 0); let baisse = 0;
  while(T() < h + .5 || p.playing){ if(fin && !baisse && p.currentTime >= fin){ baisse = T(); p.setVolumeFadeDuration(0, 2.5); } if(baisse && T() > baisse + 2.6) break; delay(.1); } }"""


def jouer_mac(x, f, encore=None):
    """Lance la lecture dans un programme à part : le départ exact est confié à la carte son du Mac."""
    t = max(depart(x), heure() + 1.2)
    if x.get("libre"):
        x["T"] = t + x["r"] - x["d"]
    uid, carte, alerte = sortie(); ecrits = []
    if alerte:
        dit(f"⚠️ {alerte} : le morceau sort sur « {carte} »")
    p = subprocess.Popen([os.environ.get("MUSIQUE_OSASCRIPT") or "osascript", "-l", "JavaScript", "-e", JXA, str(f), f"{position(x, t):.3f}", f"{t - ECART:.3f}", f"{x.get('gain', 1):.3f}", uid, f"{x.get('fin') or 0:.3f}"], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    def suivre():
        for l in p.stderr:
            l = l.decode(errors="replace").strip(); ecrits.append(l)
            if l == "SORTIE":
                dit(f"⚠️ la carte « {carte} » refuse le morceau : il sort sur la sortie par défaut du Mac")
    lu = threading.Thread(target=suivre, daemon=True); lu.start()
    dit(f"🔊 {x['titre']} : joué par le Mac, départ {hms(t)}, sur « {carte} »")
    try:
        patienter(t - .3, encore)
    except Change:
        p.terminate(); raise
    attendre(t + .6)
    if p.poll() not in (None, 0):
        lu.join(1); raise RuntimeError("le Mac n'a pas pu jouer le morceau : " + " ".join(e for e in ecrits if e != "SORTIE")[:160])
    return p


class Ecoute:
    """Ce que Bingo Disco annonce en direct à la régie (titre, position, suivant), par la même liaison que ses boutons."""
    def __init__(self, b):
        self.b, self.s, self.stop = b, {}, False; u = "/socket.io/?EIO=4&transport=polling"
        try:
            self.u = u + "&sid=" + json.loads(b._http(u).split("\x1e")[0][1:])["sid"]
        except (ValueError, KeyError):
            raise Refus("Bingo Disco : liaison refusée")
        self.envoi("40"); threading.Thread(target=self.fil, daemon=True).start(); fin = time.time() + 5
        while not self.s and time.time() < fin:
            time.sleep(.05)
        if not self.s:
            self.stop = True; raise Refus("Bingo Disco n'annonce pas ce qu'il joue")

    def envoi(self, t):
        self.b._http(self.u, t, "text/plain;charset=UTF-8")

    def dire(self, nom, d):
        self.envoi("42" + json.dumps([nom, d]))

    def fil(self):
        rates = 0
        while not self.stop and rates < 5:
            try:
                for m in self.b._http(self.u).split("\x1e"):
                    if m == "2":
                        self.envoi("3")
                    elif m.startswith('42["update_status"'):
                        self.s = dict(json.loads(m[2:])[1], vu=time.time())
                rates = 0
            except (Refus, ValueError, IndexError):
                rates += 1; time.sleep(.3)

    def frais(self):
        if time.time() - self.s.get("vu", 0) > 4:
            raise Refus("Bingo Disco n'annonce plus ce qu'il joue")
        return self.s

    def fermer(self):
        self.stop = True
        try:
            self.envoi("1")
        except Refus:
            pass


class DansBingo:
    """Moment joué par Bingo Disco lui-même, dans son Automix : posé en titre suivant (« Ensuite » de la régie), avec son point de départ,
    puis enchaîné à l'heure dite par sa propre transition. Au point de sortie, son Automix passe au titre suivant."""
    AVANT, POSER = 33, 17      # secondes avant le départ : le titre en cours tiendra-t-il ? puis le morceau est posé en suivant
    MEMO = DOSSIER / ".depart-bingo.json"   # délai mesuré entre l'ordre et le son, appris à chaque départ

    def __init__(self, x, f):
        self.x, self.f, self.b, self.stop, self.e, self.cle, self.K, self.titre = x, str(f), Bingo(), False, None, cle_de(x), 0, ""; self.avant, self.apres = [], None
        v = lire_json(self.MEMO, {}).get("delai"); self.delai = v if isinstance(v, (int, float)) and 0 <= v <= 1.5 else .25

    def ensuite(self):
        return " · dans l'Automix de Bingo Disco" + (f", puis {suite_de(self.x)['titre']}" if suite_de(self.x) else "") + (f", sortie à {mmss(self.x['fin'])}" if self.x.get("fin") else "")

    def meme(self, chemin):
        return bool(chemin) and court(Path(chemin).name) == court(Path(self.f).name)   # Bingo Disco annonce le suivant sans son dossier complet

    def possible(self):
        self.e = Ecoute(self.b); s = self.e.s
        if s.get("app_mode") != "automix":
            raise Refus("Bingo Disco n'est pas en mode Automix")
        if not s.get("is_playing"):
            raise Refus("Bingo Disco ne joue rien")
        if s.get("automix_mode") == "gap":
            raise Refus("la transition de Bingo Disco est réglée sur « silence »")

    def fondu(self):
        s = self.e.s; d = s.get("automix_duration"); return (d if isinstance(d, (int, float)) else 5) * (2 if s.get("automix_mode") == "echo_tail" else 1)

    def suivant(self):
        self.e.dire("admin_command", {"cmd": "next"})

    def pret(self):
        s = self.e.frais(); r = s.get("next_rel_path"); return self.meme(r) if r else bool(self.titre) and s.get("next_song") == self.titre

    def lancer(self, encore=None):
        x, e, vite, self.titre = self.x, self.e, bool(self.x.get("libre") or self.x.get("auto")), ""
        if not vite:
            patienter(depart(x) - self.AVANT, encore); s = e.frais()
            if s["remaining_time"] < depart(x) - heure() + self.fondu() + 3 and not self.meme(s.get("current_file_path")):
                dit("le titre en cours finirait trop tôt : Bingo Disco passe au suivant maintenant"); self.suivant()
            patienter(depart(x) - self.POSER, encore); self.garder_choix()
        fin = heure() + 12 if vite else depart(x) - 5; vu = 0
        while not self.pret():
            if heure() > fin:
                raise Refus("Bingo Disco n'a pas préparé le morceau")
            if heure() > vu + 5:   # demandé pendant un autre chargement, il l'oublierait sans le dire
                if not vu:
                    self.avant = self.liste()
                try:
                    self.titre = self.b._json("/api/biblio/play_next", {"path": self.f, "ici": True}).get("title") or ""; vu = heure()
                except Refus as r:
                    if "ondu en cours" not in str(r):
                        raise
            patienter(heure() + .3, encore)
        dit(f"« {x['titre']} » est le titre suivant dans Bingo Disco")
        patienter(heure() + 3.8, encore)   # Bingo Disco garde son chargement ouvert 3 s : avant, il couperait au lieu d'enchaîner
        if not vite:
            patienter(depart(x) - 1.5, encore)
        if not self.pret() or not e.frais().get("is_playing"):
            raise Refus("le titre suivant a changé ou Bingo Disco est en pause")
        e.dire("admin_set_next_start_cue", {"ms": max(1, round(x["d"] * 1000))})
        if vite:
            x["T"] = heure() + self.delai + x["r"] - x["d"]
        else:
            patienter(depart(x) - self.delai, encore)
        self.suivant(); dit(f"▶ {x['titre']} : enchaîné par Bingo Disco à {hms(depart(x))}" + (f", à {mmss(x['d'])}" if x["d"] else "")); fin = time.time() + self.fondu() + 6
        while not self.meme(e.frais().get("current_file_path")):
            if time.time() > fin:
                raise Refus("Bingo Disco n'a pas enchaîné le morceau")
            time.sleep(.1)
        Relais.actif = self.cle; EN_COURS[self.cle] = self; EN_RELAIS[self.cle] = t = threading.Thread(target=self.fil, args=(vite,), daemon=True); t.start()

    def place(self):
        """Position lue à l'instant (jamais trop haute : Bingo Disco ne la relit que deux fois par seconde)."""
        return self.K - self.b._json("/api/state")["remaining_time"]

    def avance(self, duree):
        """Position du morceau moins heure : la plus grande valeur lue est la plus fraîche, donc la bonne. Relue plus souvent que l'annonce, qui sert de contrôle."""
        s = self.e.frais(); self.K = s["remaining_time"] + s["time_ms"] / 1000; fin, L, A = time.time() + duree, [], []
        while time.time() < fin and not self.stop:
            L.append(self.place() - heure()); s = self.e.frais(); A.append(s["time_ms"] / 1000 - s["vu"] - (heure() - time.time())); time.sleep(.04)
        if not L:
            return None
        return max(L) if -.2 < max(L) - max(A) < 1 else max(A)

    def mesurer(self, duree=6):
        """Retard du morceau (s)."""
        t = heure(); v = self.avance(duree); return 0.0 if v is None else position(self.x, t) - t - v

    def liste(self):
        """Le morceau dans la liste Automix d'Alexis."""
        return [p for p in self.b._json("/api/automix/list").get("paths") or [] if self.meme(p)]

    def ranger(self):
        """« Ensuite » ajoute le titre à la liste Automix : il en est retiré après, sauf s'il y était déjà."""
        try:
            for p in self.liste() if self.titre and not self.avant else []:
                self.b._json("/api/automix/remove", {"path": p})
        except Refus:
            dit("ℹ️ le morceau est resté dans la liste Automix de Bingo Disco")

    def garder_choix(self):
        """« Ensuite » touché par Alexis pendant le titre d'avant : le morceau prend cette place, son choix passe juste après."""
        try:
            r = self.e.frais().get("next_rel_path") or ""; m = (self.b._json("/api/automix-ia/liste").get("pilote") or {}).get("message") or ""
            if not r or self.meme(r) or not m.startswith("Tu as choisi la suite"):
                return
            p = next((p for p in self.b._json("/api/automix/list").get("paths") or [] if court(p).endswith("/" + court(r)) or court(Path(p).name) == court(Path(r).name)), None)
            if p and Path(p).is_file():
                self.x = dict(self.x, puis={"titre": self.e.s.get("next_song") or Path(p).stem, "f": p}); dit(f"tu avais choisi « {self.x['puis']['titre']} » : il passera juste après")
        except (Refus, AttributeError):
            pass

    def poser_suite(self):
        y = suite_de(self.x); self.apres = y
        if y:
            try:
                for i in range(8):
                    try:
                        self.b._json("/api/biblio/play_next", {"path": y["f"], "ici": True}); dit(f"titre suivant : {y['titre']}"); break
                    except Refus as e:   # refusé pendant un fondu : on attend sa fin
                        if i == 7 or "ondu en cours" not in str(e):
                            raise
                        time.sleep(1)
            except Refus as e:
                dit(f"⚠️ {e} : choisis la suite avec « Ensuite »")

    def attendre_suite(self):
        fin = time.time() + self.fondu() + 8
        while self.meme(self.e.frais().get("current_file_path")) and time.time() < fin:
            time.sleep(.2)

    def defaire(self):
        """On renonce : le morceau ne doit pas rester en titre suivant, il passerait une deuxième fois."""
        if self.e:
            try:
                if self.titre and self.pret():
                    L = self.b._json("/api/automix-ia/liste").get("items") or []; n = next((i["path"] for i in L if i.get("path") and not self.meme(i["path"])), None)
                    if n:
                        self.b._json("/api/biblio/play_next", {"path": n, "ici": True})
                    else:
                        dit("⚠️ choisis un autre titre suivant dans Bingo Disco : le morceau y est encore")
            except (Refus, KeyError, TypeError):
                dit("⚠️ vérifie le titre suivant dans Bingo Disco")
            self.ranger(); self.e.fermer()

    def fil(self, vite):
        x, rates = self.x, 0
        try:
            time.sleep(1.2)
            self.poser_suite()   # tout de suite : si Alexis touche « Ensuite » plus tard, c'est son choix qui compte
            if not vite:
                r = self.mesurer(); self.delai = round(max(0, min(1.5, self.delai + r)), 3); ecrire_json(self.MEMO, {"delai": self.delai, "le": time.time()})
                if abs(r) > .3 and abs(r) < 20 and x["T"] - heure() > 8 and self.meme(self.e.frais().get("current_file_path")):
                    self.e.dire("admin_seek_to", {"ts": round(position(x, heure()) + .05, 3)}); time.sleep(1.5); r = self.mesurer()
                    dit("position corrigée dans Bingo Disco")
                dit(f"✓ calé à {abs(r) * 1000:.0f} ms près : {mmss(x['r'])} du morceau à {hms(x['T'])}")
            while rates < 20:
                try:
                    s = self.e.frais(); rates = 0
                    if not self.meme(s.get("current_file_path")):
                        dit("✓ Bingo Disco a enchaîné, son Automix continue"); return
                    if suite_de(x) != self.apres:
                        self.poser_suite()
                    if self.stop:
                        self.suivant(); dit("■ : Bingo Disco passe au titre suivant"); self.attendre_suite(); return
                    if x.get("fin") and s.get("is_playing"):
                        reste = x["fin"] - s["time_ms"] / 1000 - (time.time() - s["vu"])
                        if reste < 3:
                            v = self.avance(1); attendre(min(x["fin"] - v - self.delai, heure() + 5)); self.suivant(); dit(f"point de sortie {mmss(x['fin'])} : Bingo Disco enchaîne"); self.attendre_suite(); return
                except Refus:
                    rates += 1
                time.sleep(.1)
            dit("⚠️ Bingo Disco ne répond plus : surveille la suite du morceau")
        except Exception as e:
            dit(f"⚠️ suivi du morceau interrompu ({e}) : Bingo Disco continue, le point de sortie est à faire avec ⏭")
        finally:
            suite_passee(self.apres); self.ranger(); EN_RELAIS.pop(self.cle, None); EN_COURS.pop(self.cle, None); self.e.fermer()


class Change(RuntimeError):
    """Annulé ou décalé pendant la préparation : ce départ n'a plus lieu."""


def patienter(t, encore=None):
    """Attend l'instant t. encore() rend la raison de ne plus partir, ou "" ; relu cinq fois par seconde."""
    while encore and heure() < t:
        r = encore()
        if r:
            raise Change(r)
        time.sleep(max(0, min(.2, t - heure())))
    attendre(t)


def attendre(t):
    while True:
        r = t - heure()
        if r <= 0:
            return
        time.sleep(r - .02 if r > .03 else .001)


# ---------- le déroulement ----------
def executer(c, x, encore=None):
    """De la préparation (PREPARER s avant) au départ. Tout échec de VirtualDJ passe la main au Mac, en gardant le calage."""
    f, copie = fichiers(c, x); relire_fondu()
    if x.get("puis"):
        try:
            x = dict(x, puis=dict(x["puis"], f=str(fichiers(c, dict(x, **x["puis"]))[0]))); dit(f"ensuite : {x['puis']['titre']}")
        except Exception as e:
            dit(f"⚠️ titre d'après : {e}. AutoMix IA choisira la suite"); x = dict(x, puis=None)
    if x["avec"] == "vdj" and ((x.get("fixe") and x.get("apres")) or x.get("auto")) and depart(x) > heure() - 2:   # un moment à heure fixe joue là où Alexis a cliqué dans AutoMix IA
        try:   # gain : la courbe de volume de VLC est cubique, le morceau s'entend donc au niveau de Bingo Disco
            if Bingo()._json("/api/automix-ia/etat").get("source") == "bingo":
                dit(f"⏳ {x['moment']} : départ à {hms(depart(x))}, dans l'Automix de Bingo Disco"); db = DansBingo(x, f if f.suffix.lower() not in VIDEO else copie)
                try:
                    db.possible(); db.lancer(encore); return None
                except Change:
                    db.defaire(); raise
                except Refus as e:
                    dit(f"⚠️ {e} : je passe par le Mac"); db.defaire()
                x = dict(x, avec="mac", apres="integre", gain=max(.15, (Bingo().volume() / 100) ** 3)); dit(f"⏳ {x['moment']} : le Mac joue le morceau à la place de Bingo Disco, puis il reprend")
        except Refus as e:
            dit(f"ℹ️ {e} : je prends VirtualDJ")
    if x["avec"] == "vdj" and x.get("auto"):
        v = VDJ(c.get("vdj_port") or 80, c.get("vdj_mdp")); patienter(depart(x) - .3, encore); e = Enchaine(v, x, f)
        try:
            if e.possible():
                e.lancer(); return None
            dit(f"{x['moment']} : l'Automix de VirtualDJ ne tourne pas, je lance le morceau sur une platine libre")
        except Refus as err:
            dit(f"⚠️ {err} : je le lance sur une platine libre")
        x = dict(x, libre=True, T=heure() + 3 + x["r"] - x["d"])
    if x["avec"] == "vdj" and x.get("fixe") and x.get("apres") and depart(x) > heure() + 3 and relais(x) == depart(x):
        try:
            e = DansVDJ(VDJ(c.get("vdj_port") or 80, c.get("vdj_mdp")), x, f, x["apres"])
            if e.possible():
                e.lancer(encore); return None
        except Refus as err:
            dit(f"⚠️ {err} : je le lance sur une platine libre")
    if x["avec"] == "vdj":
        dv, dernier = None, ""
    while x["avec"] == "vdj":
        try:
            v = VDJ(c.get("vdj_port") or 80, c.get("vdj_mdp")); dv = DepartVDJ(v, x, f)
            if not dernier:
                dit(f"⏳ {x['moment']} : départ à {hms(depart(x))}, je prépare VirtualDJ")
            if dv.deja():
                dv.suivre(); return None
            while not dv.charger(force=heure() > depart(x) - 8):
                patienter(heure() + 1, encore)
            autre = 3 - dv.k
            if relais(x) > depart(x) and v.joue(autre):
                reste = v.nombre(f"deck {autre} get_time remain") / 1000 - (relais(x) - heure())
                if reste < 0:
                    dit(f"⚠️ le morceau de la platine {autre} finira {-reste:.0f} s avant le relais : prévois la suite sur cette platine")
            for avant in (4, 1.8):   # touché à la main entre-temps ? on recharge
                patienter(depart(x) - avant, encore)
                if not dv.pret():
                    dit("la platine a changé entre-temps, je recharge"); dv.charger(force=True)
            patienter(depart(x) - 1, encore); dv.lancer()
            try:
                dv.suivre()
            except Refus as e:
                dit(f"⚠️ {e} (le morceau joue)")
                if x.get("apres"):
                    Relais(v, x, f, x["apres"]).demarrer()
            return None
        except Change:
            if x.get("automix"):   # annulé pendant la préparation : AutoMix retrouve son état
                try:
                    v.fais("automix on"); dit("AutoMix de VirtualDJ remis en route")
                except Refus as e:
                    dit(f"⚠️ {e} : remets AutoMix en route dans VirtualDJ")
            raise
        except Refus as e:
            if depart(x) - heure() > ABANDON and not isinstance(e, Interdit):   # il reste du temps : on recommence la préparation
                if str(e) != dernier:
                    dernier = str(e); dit(f"⚠️ {e} : je réessaie jusqu'à {hms(depart(x) - ABANDON)}")
                patienter(heure() + 1, encore); continue
            dit(f"⚠️ {e} : le Mac joue le morceau lui-même")
            if dv and dv.k:
                try:
                    v.fais(f"deck {dv.k} pause")   # jamais deux fois le même morceau
                except Refus:
                    pass
            break
    patienter(depart(x) - 5, encore); p = jouer_mac(x, copie, encore)
    if x.get("apres"):
        if x["apres"] == "vdj":
            dit("VirtualDJ n'a pas pris le morceau : Bingo Disco reprendra à la fin")
        Relais(None, x, copie, "integre", p).demarrer()
    return p


class Revelation:
    """Les moments « suivre la révélation » : l'heure vient de la télécommande (décalée, en pause ou lancée au bouton)."""
    def __init__(self, c, R):
        self.c, self.R, self.etats, self.err = c, R, {}, ""

    def heure_de(self, x):
        """Instant de la révélation ; None : en pause ou sans heure. Jamais lue, ou option inactive : l'heure du moment."""
        rv = self.etats.get(x["album"])
        if not rv:
            return x["T"]
        return rv["t0"] / 1000 if rv.get("t0") and not rv.get("pause") else None

    def lire(self):
        for a in {x["album"] for x in list(self.R.L) if x.get("rv") and self.R.ce_soir(x["album"])}:
            self.etats[a] = appel({"action": "rvliste", "album": a, "pw": self.c["pw"]}, 15).get("rv")

    def fil(self):
        while True:
            try:
                self.lire()
                if self.err:
                    dit("✓ révélation photos de nouveau suivie")
                self.err = ""
            except Exception as e:
                if not self.err:
                    dit(f"⚠️ révélation photos illisible ({e}) : je garde la dernière heure connue")
                self.err = str(e)
            T = [self.heure_de(x) for x in list(self.R.L) if x.get("rv")]
            time.sleep(3 if any(t and abs(t - heure()) < 600 for t in T) else 10)


def actions(L, d, album):
    """Moments qui changent les réglages d'AutoMix IA (m.ia) : réglages enregistrés à rappeler, titres à reproposer."""
    f, rep, M = d.get("fiche") or {}, d.get("rep") or {}, {x["cle"]: x for x in L}; A = []
    for m in ((d.get("jeux") or {}).get("musique") or {}).get("moments") or []:
        i = m.get("ia") if isinstance(m.get("ia"), dict) else {}
        if not i.get("on") or not (i.get("evt") or i.get("raz")):
            continue
        cle = f"{album}|{m.get('id')}"; q = QUESTIONS.get(m.get("lien")); n = minutes(rep.get(q) if q else m.get("h")); x = M.get(cle)
        A.append({"cle": cle, "album": album, "moment": m.get("l") or "", "T": x["T"] if x else instant(f["date"], n) if n is not None else None, "rv": bool(x and x.get("rv")), "fixe": est_fixe(m),
                  "musique": bool(x and not x["manque"]), "evt": str(i.get("evt") or "")[:60], "raz": bool(i.get("raz"))})
    return A


def regler_ia(a, b=None):
    """À l'heure d'un moment : réglages enregistrés, puis 5★ rendus, puis titres déjà joués reproposés."""
    b = b or Bingo()
    if a["evt"]:
        plat = lambda n: " ".join(unicodedata.normalize("NFKD", n).encode("ascii", "ignore").decode().lower().split())
        noms = [e["nom"] for e in b._json("/api/automix-ia/evenements").get("evenements") or []]; nom = next((n for n in noms if plat(n) == plat(a["evt"])), None)
        if not nom:
            raise Refus(f"réglages « {a['evt']} » introuvables (enregistrés : {', '.join(noms) or 'aucun'})")
        with VERROU5:
            b._json("/api/automix-ia/evenements", {"action": "rappeler", "nom": nom}); dit(f"AutoMix IA : réglages « {nom} » rappelés")
            if any(e["nous"] and not e.get("fini") for c, e in lire_json(PLAFOND, {}).items() if c != a["cle"]):
                b.cinq_etoiles(False)   # un autre moment garde encore les 5★ pour plus tard
    lever(a["cle"], b)
    if a["raz"]:
        b._json("/api/automix-ia/reoffrir", {}); dit("AutoMix IA : les titres déjà joués sont reproposés")


CHOIX = {}   # « 🎆 Après » touché dans la régie : {"apres": {"path", "titre"}}


def suite_de(x):
    """Le titre qui passe après le morceau : celui choisi par Alexis dans la régie, sinon le deuxième morceau du moment, sinon None (AutoMix IA choisit)."""
    a = CHOIX.get("apres") if x.get("fixe") else None
    if isinstance(a, dict) and a.get("path") and Path(a["path"]).is_file():
        return {"titre": str(a.get("titre") or Path(a["path"]).stem)[:200], "f": a["path"], "choisi": True}
    y = x.get("puis"); return y if y and y.get("f") else None


def suite_passee(y):
    """Choix de la régie joué : effacé, sauf en répétition (il doit servir à minuit)."""
    if y and y.get("choisi") and not REPET:
        try:
            Bingo()._json("/api/automix-ia/apres", {"path": None}); CHOIX.pop("apres", None)
        except Refus:
            pass


class Lien:
    """Liaison avec la régie de Bingo Disco : on y dépose les phases et les départs prévus, on y lit la main, le retard, les annulations, ▶ et ■.
    Bingo Disco fermé : la fiche seule fait foi, et les départs ont lieu quand même."""
    def __init__(self, c, R, V=None):
        self.c, self.R, self.V, self.b = c, R, V or Revelation(c, R), Bingo()
        self.etat, self.album, self.sig, self.depose, self.err, self.vu, self.lances, self.demande = None, None, None, 0, "", 0, {}, None

    def _reel(self):
        a = self.R.soiree(); return a, (self.R.S[a]["reel"] if a else {})

    def main(self):
        return bool(self.etat["main"] if self.etat else self._reel()[1].get("main"))

    def retard(self, album):
        a, r = self._reel(); return 0 if album != a else 60 * (self.etat["retard"] if self.etat else r.get("retard", 0))

    def annule(self, cle):
        if self.etat and any(x["cle"] == cle for x in self.etat["departs"]):
            return next(x["annule"] for x in self.etat["departs"] if x["cle"] == cle)
        a, r = self._reel(); return cle in [f"{a}|{i}" for i in r.get("annule", [])]

    def effectif(self, x):
        """Le moment à son heure réelle : révélation suivie, ou retard déclaré ; à heure fixe, rien ne bouge."""
        T0 = x["T"]; T = self.V.heure_de(x) if x.get("rv") else T0 if x.get("fixe") or T0 is None else T0 + self.retard(x["album"])
        return dict(x, T=T, T0=T0)

    def raison(self, x):
        """Pourquoi ce départ ne doit plus avoir lieu ("" = il a lieu)."""
        if x.get("libre"):
            return ""
        if self.annule(x["cle"]):
            return "annulé"
        if self.main() and not x.get("fixe"):
            return "tu as la main"
        y = next((self.effectif(z) for z in list(self.R.L) if z["cle"] == x["cle"]), None)
        if y is None or y["manque"] or y["T"] is None:
            return "le moment a changé"
        return "l'heure a changé" if abs(y["T"] - x["T"]) > .2 else ""

    def paquet(self):
        a = self.R.soiree()
        if not a:
            return None
        s = self.R.S[a]; L = [self.effectif(x) for x in s["L"] if not x["manque"]]
        D = [{"cle": x["cle"], "nom": x["moment"][:200] or "Moment", "titre": x["titre"][:300], "a": round(depart(x), 1), "fixe": bool(x["fixe"])} for x in L if x["T"] is not None and depart(x) > heure() - 5]
        j = next((dict(r.x, titre=r.x["titre"] + r.ensuite()) for r in sorted(list(EN_COURS.values()), key=lambda r: isinstance(r, Bascule))), None); r = s["reel"]
        return {"soiree": a, "jour": s["jour"], "fete": s["fete"][:200], "phases": s["phases"], "departs": D,
                "extraits": [{"cle": x["cle"], "nom": x["moment"][:200] or "Extrait", "titre": x["titre"][:300]} for x in s["extraits"]],
                "en_jeu": j and {"cle": j["cle"], "nom": (j["moment"] or "Morceau")[:200], "titre": j["titre"][:300]}, "reel": {**r, "annule": [f"{a}|{i}" for i in r["annule"]]}}

    def passer(self):
        p = self.paquet()
        if p is None:
            self.etat = self.sig = None; return
        sig = json.dumps(p, sort_keys=True)
        if sig != self.sig or time.time() - self.depose > 30:
            e = self.b._json("/api/automix-ia/programme", p); self.sig, self.depose = sig, time.time()
        else:
            e = self.b._json("/api/automix-ia/programme")
        self.etat = e; CHOIX["apres"] = e.get("apres"); d = e.get("lancer")
        if d and d["le"] > self.vu:
            self.vu = d["le"]
            if d.get("stop"):
                for r in list(EN_COURS.values()):
                    r.stop = True
            else:
                self.demande = d["cle"]

    def fil(self):
        while True:
            try:
                self.passer()
                if self.err:
                    dit("✓ régie de Bingo Disco reliée")
                self.err = ""; time.sleep(1)
            except Exception as e:
                if str(e) != self.err:
                    dit(f"ℹ️ {e} : je suis la fiche seule en attendant")
                self.err, self.sig = str(e), None; time.sleep(5)

    def extrait(self):
        """L'extrait demandé par ▶, à lancer tout de suite."""
        cle, self.demande = self.demande, None; a = self.R.soiree()
        x = next((x for x in (self.R.S[a]["extraits"] if a else []) if x["cle"] == cle), None)
        return x and dict(x, T=heure() + 3)


def cle_de(x):
    """Un départ par soirée : l'heure prévue à l'origine, pour qu'un retard ne le fasse pas partir deux fois."""
    T = x.get("T0") or x["T"]; return f"{x['cle']}|{T:.0f}" if T is not None else x["cle"]


def deja_parti(x, faits):
    t = faits.get(cle_de(x)); return t is not None and (not x.get("rv") or time.time() - t < 1800)   # une répétition l'après-midi n'empêche pas le vrai départ


def retenu(x, L, faits):
    """Un moment mobile attend qu'un moment à heure fixe soit passé."""
    if x.get("fixe"):
        return False
    return any(r.x.get("fixe") and r.x["cle"] != x["cle"] for r in list(EN_COURS.values())) or any(
        y.get("fixe") and y["T"] is not None and not deja_parti(y, faits) and depart(y) - PREPARER - 15 < max(heure(), depart(x)) < depart(y) + 10 for y in L)


def boucle(c, R):
    faits, lecteurs, repris, tour, vus, err = lire_json(JOURNAL, {}), [], False, 0, set(), ""; S, attente, dits = getattr(R, "lien", None), {}, set()
    while True:
        with R.verrou:
            L = [x for x in R.L if not x["manque"]]
        if S:
            L = [S.effectif(x) for x in L]
        L = [x for x in L if x["T"] is not None]
        if not repris:
            repris = True
            try:
                j = str(lire_json(RELAIS, {}).get("cle") or ""); libres = [dict(x, T=float(j.rsplit("|", 1)[1])) for s in getattr(R, "S", {}).values() for x in s["extraits"] if j.startswith(x["cle"] + "|")]
                reprendre(c, [x for x in L if cle_de(x) in faits or heure() > max(x["T"], relais(x)) + RETARD_MAX] + libres)
            except Exception as e:
                dit(f"⚠️ relais non repris ({e})")
        if time.time() > tour and not any(0 < depart(x) - heure() < PREPARER + 15 for x in L):   # jamais juste avant un départ
            tour = time.time() + 30
            try:
                controler(L, faits, vus); plafond(L); err = ""
            except Refus as e:   # Bingo Disco pas encore ouvert : nouvel essai dans 30 s
                if err != str(e) and lire_json(PLAFOND, {}):
                    dit(f"⚠️ {e} : je réessaie pour les 5★")
                err = str(e)
        if S and S.demande:
            x = S.extrait()
            if x and any(y.get("fixe") and not deja_parti(y, faits) and -10 < depart(y) - heure() < 45 for y in L):
                dit(f"⚠️ {x['moment']} : un moment à heure fixe part dans moins d'une minute, je ne lance pas l'extrait")
            elif x:
                try:
                    lecteurs.append(executer(c, x))
                    for y in L:
                        if y["cle"] == x["cle"]:
                            faits[cle_de(y)] = time.time(); ecrire_json(JOURNAL, faits)   # lancé au doigt : il ne partira pas une 2e fois tout seul
                except Exception as e:
                    dit(f"❌ {x['moment']} : {e}. Lance le morceau à la main !")
            continue
        for x in sorted(L, key=depart):
            cle = cle_de(x)
            if deja_parti(x, faits) or heure() < depart(x) - PREPARER:
                continue
            if heure() > max(x["T"], relais(x)) + RETARD_MAX and cle not in attente:
                continue
            r = S.raison(x) if S else ""
            if r:
                if (cle, r) not in dits:
                    dits.add((cle, r)); dit(f"✋ {x['moment']} ne part pas : {r}")
                attente.pop(cle, None); continue
            if retenu(x, L, faits):
                if cle not in attente:
                    attente[cle] = heure(); dit(f"{x['moment']} attend la fin du moment à heure fixe")
                if heure() - attente[cle] > ATTENTE_MAX:
                    attente.pop(cle); faits[cle] = time.time(); dit(f"⚠️ {x['moment']} a trop attendu : lance-le avec ▶ si tu le veux encore")
                continue
            try:
                if cle in attente:   # il part maintenant, depuis son début
                    x = dict(x, libre=True, T=heure() + 4 + x["r"] - x["d"])
                lecteurs.append(executer(c, x, (lambda x=x: S.raison(x)) if S else None))
                faits[cle] = time.time(); ecrire_json(JOURNAL, faits); attente.pop(cle, None); tour = 0
            except Change as e:
                dit(f"✋ {x['moment']} ne part pas : {e}"); dits.add((cle, str(e)))
            except Exception as e:
                dit(f"❌ {x['moment']} : {e}. Lance le morceau à la main !"); time.sleep(2)
            break
        else:
            if S:
                for a in [S.effectif(z) for s in list(R.S.values()) for z in s.get("actions", [])]:
                    cle = "ia|" + cle_de(a)
                    if a["T"] is None or cle in faits or not 0 <= heure() - a["T"] < 300 or (a["musique"] and cle_de(a) not in faits):
                        continue
                    r = "tu as la main" if S.main() else S.annule(a["cle"]) and "annulé"
                    try:
                        if r:
                            dit(f"✋ {a['moment']} : réglages d'AutoMix IA laissés comme ils sont ({r})")
                        else:
                            regler_ia(a)
                    except Refus as e:
                        if cle not in dits:
                            dits.add(cle); dit(f"⚠️ {a['moment']} : {e}")
                        if "ne répond pas" in str(e):
                            continue   # nouvel essai tant que le moment a moins de 5 min
                    faits[cle] = time.time(); ecrire_json(JOURNAL, faits)
        time.sleep(.5)


def verifier(c):
    v = VDJ(c.get("vdj_port") or 80, c.get("vdj_mdp"))
    try:
        for s in ("deck 1 play", "deck 2 play", "deck 1 is_audible", "deck 1 loaded", "deck 1 get_filepath", "deck 1 get_time elapsed", "deck 1 get_time remain", "deck 1 get_pitch_value", "deck 1 level", "crossfader", "automix", "smart_play"):
            print(f"  {s:28} {v.lis(s)[:80]}")
        print("✓ VirtualDJ répond."); return True
    except Refus as e:
        print("❌", e); return False


def regler(force=False):
    c = lire_json(CONF, {})
    if not force:
        c.setdefault("pw", lire_json(CONF_IMP, {}).get("pw") or "")
        if not c.get("vdj_port") and BASE_IA.exists():
            try:
                b = sqlite3.connect(BASE_IA.as_uri() + "?mode=ro", uri=True); d = dict(b.execute("select nom, valeur from reglages where nom in ('vdj_port', 'vdj_secret')")); b.close()
                c["vdj_port"], c["vdj_mdp"] = int(d.get("vdj_port") or 0), str(d.get("vdj_secret") or "")
            except Exception:
                pass
        if c["pw"] and c.get("vdj_port"):
            return c   # rien à recopier : les deux réglages existent déjà sur ce Mac
    print("\n=== Réglage de la musique programmée (une seule fois) ===\n")
    while force or not c.get("pw"):
        c["pw"] = getpass.getpass("Ton mot de passe Alexis (celui de l'espace) : ").strip()
        try:
            appel({"action": "evlist", "pw": c["pw"]}); break
        except Exception as e:
            print("  ", e); force = True
    p = input("Port de Network Control dans VirtualDJ [8090] : ").strip(); c["vdj_port"] = int(p) if p.isdigit() else 8090
    c["vdj_mdp"] = getpass.getpass("Mot de passe de Network Control (vide si aucun) : ").strip()
    ecrire_json(CONF, c, prive=True); return c


def faux_minuit(t):
    """« 11:10 » ou « 11h10 » : cet instant aujourd'hui, à Paris."""
    m = re.match(r"^(\d{1,2})[:hH](\d\d)$", t.strip())
    if not m or int(m[1]) > 23 or int(m[2]) > 59:
        raise SystemExit("Écris l'heure comme ceci : 11:10")
    return datetime.now(PARIS).replace(hour=int(m[1]), minute=int(m[2]), second=0, microsecond=0).timestamp()


REPETITION = DOSSIER / ".repetition.json"   # la révélation photos est réglée sur le faux minuit : à remettre


def revelation(c, album, op, **k):
    return appel(dict({"action": "rvcmd", "album": album, "pw": c["pw"], "op": op}, **k), 30).get("rv")


def remettre(c):
    """Révélation photos remise à l'heure de la fiche, photos et compteurs d'essai retirés. Jamais pendant la vraie soirée : les photos des invités seraient écartées."""
    j = lire_json(REPETITION, {})
    if not j:
        return True
    if time.time() - j["le"] > 3 * 3600 or datetime.now(PARIS).hour >= 18:
        dit("🔴 La révélation photos est peut-être restée sur l'heure de la répétition : vérifie son heure dans la télécommande."); return False
    for i in range(5):
        try:
            revelation(c, j["album"], "zero"); rv = appel({"action": "rvliste", "album": j["album"], "pw": c["pw"]}, 30).get("rv") or {}
            if rv.get("t0") != j["avant"]:
                raise RuntimeError("l'heure relue n'est pas la bonne")
            REPETITION.unlink(); dit(f"✓ révélation photos remise à {hms(j['avant'] / 1000) if j['avant'] else 'son réglage'}, photos d'essai retirées"); return True
        except Exception as e:
            err = e; time.sleep(3)
    dit(f"🔴 Révélation photos PAS remise ({err}). Télécommande › « 🧹 Remettre à zéro après un essai »."); return False


def repetition(c, R):
    """Même déroulement que le soir, révélation photos comprise, puis tout est remis et la fenêtre s'arrête : elle ne peut pas rester à la place de la vraie."""
    a = R.L[0]["album"]; avant = appel({"action": "rvliste", "album": a, "pw": c["pw"]}, 30).get("rv")
    if avant and avant.get("n"):
        dit(f"ℹ️ {avant['n']} photo(s) déjà envoyée(s) : elles seront retirées avec les photos d'essai")
    try:
        if avant:
            ecrire_json(REPETITION, {"album": a, "avant": avant.get("t0") or 0, "le": time.time()})
            revelation(c, a, "heure", heure=datetime.fromtimestamp(REPET, PARIS).strftime("%Y-%m-%dT%H:%M")); dit(f"✓ révélation photos réglée sur {hms(REPET)} pour la répétition")
        threading.Thread(target=boucle, args=(c, R), daemon=True).start()
        while heure() < REPET + APRES_REPET[0] or (EN_RELAIS and heure() < REPET + APRES_REPET[1]):
            time.sleep(.5)
        remettre(c)   # avant les 5 min où la galerie s'ouvrirait aux invités
        if EN_RELAIS:
            print("Le morceau continue jusqu'à sa fin, puis la musique reprend toute seule.")
        while EN_RELAIS:
            time.sleep(.5)
    finally:
        if REPETITION.exists():
            remettre(c)
    print("\n✓ Répétition terminée, le vrai minuit n'a pas bougé. Le programme continue pour la soirée : rien à fermer ni à rouvrir.\n")


def principal():
    global ECART, REPET
    c = regler("--config" in sys.argv)
    if "--verifier" in sys.argv:
        sys.exit(0 if verifier(c) else 1)
    remettre(c)   # répétition fermée trop tôt : la révélation retrouve son heure
    if "--minuit" in sys.argv:
        i = sys.argv.index("--minuit"); t = sys.argv[i + 1] if len(sys.argv) > i + 1 else ""
        if not t:
            d = datetime.fromtimestamp(time.time() + 7.5 * 60, PARIS).strftime("%H:%M"); t = input(f"À quelle heure fait-on tomber minuit ? [{d}] : ").strip() or d
        REPET = faux_minuit(t)
        if REPET - time.time() < 150:
            raise SystemExit("Choisis une heure au moins 3 minutes plus tard (6 pour voir tout le décompte).")
        print(f"🎬 RÉPÉTITION : minuit tombe à {hms(REPET)}.")
    R = Reglages(c)
    if REPET:
        ECART = ecart_horloge() or 0.0; R.relire()
        if not R.L:
            sys.exit("Aucun moment à heure fixe prêt pour ce soir : rien à répéter.")
    if "--essai" in sys.argv:
        i = sys.argv.index("--essai"); n = float(sys.argv[i + 1]) if len(sys.argv) > i + 1 and sys.argv[i + 1].replace(".", "").isdigit() else 90
        ECART = ecart_horloge() or 0.0; R.relire(); L = [x for x in R.L if not x["manque"]]
        if not L:
            R.annonce(); print("Rien à essayer : complète d'abord le moment dans l'espace."); sys.exit(1)
        x = dict(L[0], T=heure() + n, cle=L[0]["cle"] + "|essai", rv=False); print(f"ESSAI : « {x['moment']} » comme si l'heure tombait à {hms(x['T'])}.")
        attendre(depart(x) - PREPARER); p = executer(c, x); attendre(x["T"]); print("🎆 C'EST L'HEURE ! (l'instant choisi doit s'entendre maintenant)")
        if p:
            time.sleep(8); p.terminate(); print("Essai : le morceau joué par le Mac est coupé ici (le vrai soir, il va jusqu'au bout).")
        for t in list(EN_RELAIS.values()):
            print("Le relais continue jusqu'à la fin du morceau (Ctrl+C pour arrêter l'essai)."); t.join()
        sys.exit(0)
    dit("Musique programmée : laisse cette fenêtre ouverte."); R.lien = Lien(c, R)
    for f in (R.fil, R.lien.V.fil, R.lien.fil, Bascule(c, R).fil, Garde(c, R).fil):
        threading.Thread(target=f, daemon=True).start()
    if verifier_court(c):
        dit("✓ VirtualDJ répond")
    dire_sortie()
    if REPET:
        try:
            repetition(c, R)
        except KeyboardInterrupt:
            print("\nArrêté."); sys.exit(0)
        sys.stdout.flush(); os.execv(sys.executable, [sys.executable, str(Path(__file__).resolve())])   # même fenêtre, programme de la soirée
    while True:
        try:
            boucle(c, R)
        except KeyboardInterrupt:
            print("\nArrêté."); break
        except Exception as e:
            dit(f"⚠️ erreur imprévue ({e}) : je continue"); time.sleep(2)


def verifier_court(c):
    try:
        VDJ(c.get("vdj_port") or 80, c.get("vdj_mdp")).lis("deck 1 play"); return True
    except Refus as e:
        dit(f"ℹ️ {e}. Ouvre-le avant l'heure ; sinon le Mac jouera le morceau lui-même."); return False


if __name__ == "__main__":
    principal()
