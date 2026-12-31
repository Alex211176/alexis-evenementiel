#!/usr/bin/env python3
"""Musique programmée : le Mac lance tout seul la musique d'un moment du déroulé, calée à la fraction de seconde.

Dans l'espace, sur un moment (ex. « Nouvelle année », 00:00) : « ⏰ Lancer la musique automatiquement », puis l'instant du morceau
qui doit tomber à l'heure du moment. Ce programme relit ces réglages chaque minute, garde le morceau sur le Mac, puis à l'heure :
- avec VirtualDJ (extension Network Control) : il charge le morceau sur une platine arrêtée, le cale, le lance et baisse l'autre platine ;
- une vidéo passe en image et en son dans VirtualDJ ; le secours du Mac n'en joue que le son ;
- après le morceau (pg.ia.apres) : Bingo Disco baisse et se met en pause au départ, puis « vdj » AutoMix IA continue avec VirtualDJ, ou « integre » Bingo Disco reprend ;
- pg.ia.max4 : AutoMix IA ne propose pas de 5★ avant le départ ;
- avec « Le Mac directement », ou si VirtualDJ ne répond pas : le Mac le joue lui-même, sur sa sortie audio.
Une fois les réglages lus, plus besoin d'Internet.

Lancement : double-clic sur « Musique programmée.command ».
Options : --essai [secondes]  fait comme si l'heure du moment tombait dans N secondes (90 par défaut) : le morceau part pour de vrai ;
          --verifier          vérifie la liaison avec VirtualDJ sans rien charger ni lancer ;
          --config            refaire le réglage (mot de passe Alexis, port et mot de passe de VirtualDJ).
Python 3 seul, aucune bibliothèque à installer.
"""
import getpass, http.client, json, os, re, shutil, socket, sqlite3, ssl, struct, subprocess, sys, threading, time, unicodedata, urllib.request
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
RETARD_MAX = 20    # au-delà de l'heure du moment, on ne lance plus
FONDU = 3.0        # l'autre platine baisse pendant ce temps
RELIRE = 60
ENCHAINER, PAS = 40, 2.0   # AutoMix de VirtualDJ remis en route ENCHAINER s avant la fin du morceau ; surveillance toutes les PAS s
FIN_MORCEAU = 15   # arrêté plus tôt que ça avant sa fin = geste d'Alexis, on ne touche plus à rien
# moments liés au questionnaire : leur heure est celle de la question (docs/espace/liens.js, table T)
QUESTIONS = {"mairie_e": "mairie_h", "mairie_s": "mairie_h", "eglise_e": "eglise_h", "eglise_s": "eglise_h", "laique_e": "laique_h", "laique_s": "laique_h",
             "install": "install_h", "couple": "couple_h", "groupe": "groupe_h", "apero": "vh_deb", "entree": "entree_h", "table": "table_h",
             "discours": "discours_h", "gateau": "gateau_h", "bal": "bal_h", "fin": "fin"}

COPIE = threading.Lock()
ECART = 0.0        # heure exacte - heure du Mac (serveur de temps)


def heure():
    return time.time() + ECART


def dit(msg):
    print(datetime.now().strftime("%H:%M:%S"), msg, flush=True)


def lire_json(p, defaut):
    try:
        return json.loads(Path(p).read_text())
    except Exception:
        return defaut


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


def suite(p):
    """Après le morceau : "vdj", "integre" ou "" (rien). Sans VirtualDJ au départ, AutoMix IA ne peut pas continuer avec lui : Bingo Disco reprend."""
    a = p["ia"].get("apres") if isinstance(p.get("ia"), dict) else ""
    return ("integre" if p.get("avec") == "mac" else a) if a in ("vdj", "integre") else ""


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
        x = next((x for x in m.get("t") or [] if x.get("src") in ("alexis", "fichier") and re.search(r"\.(mp3|m4a|aac|wav|flac|ogg|mp4|mov)$", str(x.get("p") or ""), re.I)), None)
        r, dep = p.get("r"), float((x or {}).get("d") or 0)
        manque = "l'heure" if n is None else "le morceau" if not x else "l'instant du morceau" if r is None or float(r) < dep else ""
        L.append({"cle": f"{album}|{m.get('id')}", "fete": f.get("titre") or "", "moment": m.get("l") or "", "manque": manque, "T": instant(f["date"], n) if n is not None else None,
                  "r": float(r or 0), "d": dep, "s": float(p.get("s") or 0), "avec": p.get("avec") or "vdj", "apres": suite(p), "max4": bool(isinstance(p.get("ia"), dict) and p["ia"].get("max4")), "p": (x or {}).get("p"), "titre": " - ".join(filter(None, [(x or {}).get("artiste"), (x or {}).get("titre")])), "album": album})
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


class Reglages:
    """Relit l'espace en tâche de fond : une coupure ou une lenteur d'Internet ne retarde jamais un départ."""
    def __init__(self, c):
        self.c, self.L, self.albums, self.albums_le, self.vus, self.err, self.verrou = c, [], None, 0, "", "", threading.Lock()
        m = lire_json(MEMOIRE, {}); self.L = m.get("L") or []

    def relire(self):
        if self.albums is None or time.time() - self.albums_le > 900:
            j = datetime.now(PARIS).date(); bons = {(j + timedelta(days=k)).isoformat() for k in (-2, -1, 0, 1)}
            self.albums = [e["id"] for e in appel({"action": "evlist", "pw": self.c["pw"]}).get("events", []) if e.get("fiche") and e.get("d") in bons]; self.albums_le = time.time()
        L = []
        for a in self.albums:
            L += programmes(a, appel({"action": "espget", "album": a, "pw": self.c["pw"]}))
        with self.verrou:
            self.L = L
        ecrire_json(MEMOIRE, {"L": L})

    def preparer(self):
        for x in list(self.L):
            if not x["manque"] and x["T"] > heure() - RETARD_MAX:
                try:
                    fichiers(self.c, x)
                except Exception as e:
                    raise RuntimeError(f"{x['titre']} : {e}")

    def fil(self):
        global ECART
        tour = 0
        while True:
            try:
                if tour % 10 == 0:
                    e = ecart_horloge()
                    if e is not None:
                        ECART = e
                self.relire(); self.preparer()
                if self.err:
                    dit("✓ tout est de nouveau en ordre")
                self.err = ""
            except Exception as e:
                if str(e) != self.err:
                    dit(f"⚠️ {e}")
                self.err = str(e)
            self.annonce(); tour += 1; time.sleep(RELIRE)

    def annonce(self):
        L = [x for x in self.L if x["T"] is None or x["T"] > heure() - RETARD_MAX]
        t = "\n".join(f"   • {x['fete']} · {x['moment']} : " + (f"⚠️ il manque {x['manque']}" if x["manque"] else
            f"{x['titre']}\n     départ {hms(depart(x))}, {mmss(x['r'])} du morceau à {hms(x['T'])}, avec {'VirtualDJ' if x['avec'] == 'vdj' else 'le Mac'}" + (f"\n     l'autre platine baisse à {hms(relais(x))}, {mmss(x['s'])} du morceau" if x["avec"] == "vdj" and relais(x) > depart(x) else "")
            + ("\n     AutoMix IA : pas de 5★ avant le départ" if x.get("max4") else "") + {"vdj": "\n     puis AutoMix IA continue avec VirtualDJ", "integre": "\n     puis Bingo Disco reprend"}.get(x.get("apres"), "")) for x in L) or "   aucun moment programmé pour aujourd'hui"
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


class VDJ:
    def __init__(self, port, mdp):
        self.port, self.mdp = int(port), mdp or ""

    def _appel(self, route, script):
        t = {"Content-Type": "text/plain; charset=utf-8"}
        if self.mdp:
            t["Authorization"] = "Bearer " + self.mdp
        con = http.client.HTTPConnection("127.0.0.1", self.port, timeout=1.5)
        try:
            con.request("POST", route, script.encode("utf-8"), t); r = con.getresponse(); txt = r.read(4000).decode("utf-8", "replace").strip()
        except (OSError, http.client.HTTPException):
            raise Refus(f"VirtualDJ ne répond pas sur le port {self.port}")
        finally:
            con.close()
        if r.status in (401, 403):
            raise Refus("VirtualDJ refuse le mot de passe de Network Control")
        if r.status != 200:
            raise Refus(f"VirtualDJ répond une erreur ({r.status}) à « {script} »")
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


class DepartVDJ:
    def __init__(self, v, x, f):
        self.v, self.x, self.f, self.k, self.synchro = v, x, f, None, False

    def platine(self, force):
        joue = {k: self.v.joue(k) for k in (1, 2)}
        libres = [k for k in (1, 2) if not joue[k]]
        if libres:
            return libres[-1] if len(libres) == 2 and not self.v.vrai("deck 2 is_audible") else libres[0]
        if not force:
            return None
        return min((1, 2), key=lambda k: self.v.nombre(f"deck {k} get_time remain"))   # les deux jouent : celle qui finit le plus tôt

    def pret(self):
        return self.k is not None and not self.v.joue(self.k) and court(self.v.lis(f"deck {self.k} get_filepath")) == court(self.f)

    def charger(self, force=False):
        """Charge et cale le morceau sur une platine arrêtée. False : les deux jouent encore, on réessaie."""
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
                v.fais(s + " off"); dit("mixage automatique de VirtualDJ arrêté")
        if v.vrai("smart_play"):
            v.fais("smart_play off"); self.synchro = True
        t = depart(x)
        if heure() > t - .05:   # en retard (platine occupée, programme rouvert) : on prend le morceau en route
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
        t = relais(x)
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
        for n in (1, 2, 3, 4):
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


# ---------- le relais : Bingo Disco (lecteur intégré) → AutoMix IA avec VirtualDJ ----------
class Bingo:
    """Bingo Disco vu de l'extérieur : ses routes et ses messages habituels, sans le modifier ni le redémarrer."""
    def __init__(self):
        self.ouvre = urllib.request.build_opener(urllib.request.ProxyHandler({}), urllib.request.HTTPSHandler(context=ssl._create_unverified_context()))   # certificat maison, adresse locale seulement

    def _http(self, chemin, corps=None, genre="application/json"):
        q = urllib.request.Request(BINGO + chemin, data=None if corps is None else corps.encode(), headers={"Content-Type": genre})
        try:
            with self.ouvre.open(q, timeout=4) as r:
                return r.read().decode("utf-8", "replace")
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

    def bascule(self, voulu):
        """Pause ou lecture. Le bouton de la régie est une bascule : on ne l'actionne que si l'état n'est pas déjà le bon."""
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


def vdj_ouvert():
    return subprocess.run(["pgrep", "-f", "VirtualDJ.app/Contents/MacOS"], capture_output=True).returncode == 0


class Relais:
    """Bingo Disco (lecteur intégré) laisse la place au morceau, puis la suite selon le moment :
    « vdj » = AutoMix IA continue avec VirtualDJ ; « integre » = Bingo Disco reprend à la fin du morceau, à son volume d'origine.
    Chaque étape faite est notée : rouvrir le programme reprend où il en était. Règle : jamais de silence.
    Bingo Disco n'est baissé que si le morceau joue pour de vrai, et il reprend si la suite prévue ne vient pas."""
    actif = None    # clé du dernier relais lancé : un moment qui en suit un autre prend sa place

    def __init__(self, v, x, f, suite, mac=None):
        self.v, self.x, self.f, self.mac, self.b, self.cle = v, x, f, mac, Bingo(), f"{x['cle']}|{x['T']:.0f}"
        j = lire_json(RELAIS, {}); self.j = j if j.get("cle") == self.cle else {"cle": self.cle, "suite": suite}
        if j.get("cle") != self.cle and not j.get("fini") and j.get("bingo") == "pause" and time.time() - j.get("le", 0) < 3600:
            self.j.update(vol=j["vol"], herite=True)   # Bingo Disco est en pause à cause du moment d'avant : c'est ce relais qui le fera reprendre
        self.reste = None    # secondes de morceau restantes, à la dernière lecture
        if mac:
            self.j["pid"] = mac.pid

    def note(self, **k):
        self.j.update(k, le=time.time()); ecrire_json(RELAIS, self.j)

    def demarrer(self):
        if self.j.get("fini") or self.cle in EN_RELAIS:
            return
        self.note(); Relais.actif = self.cle; EN_RELAIS[self.cle] = t = threading.Thread(target=self.fil, daemon=True); t.start()

    def fil(self):
        try:
            if not self.j.get("bingo") and not self.baisser_bingo():
                self.note(fini=True); return
            self.surveiller()
        except Exception as e:
            dit(f"⚠️ relais interrompu ({e}) : prévois la suite à la main")
        finally:
            EN_RELAIS.pop(self.cle, None)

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
            if self.b.bascule(False):
                self.b.regler_volume(vol); dit("Bingo Disco est en pause, le morceau a la main")   # en pause : son volume est remis sans s'entendre
            else:
                dit("⚠️ Bingo Disco ne se met pas en pause : il reste muet")
        except Refus as e:
            dit(f"⚠️ {e} pendant la baisse : vérifie Bingo Disco")
        self.note(bingo="pause"); return True

    def reprise(self, pourquoi):
        """Bingo Disco reprend, à son volume d'origine."""
        dit(pourquoi)
        if self.j.get("bingo") != "pause":
            dit("⚠️ Bingo Disco ne jouait pas avant le morceau : je ne le lance pas, choisis la suite à la main"); self.note(fini=True); return
        for i in range(8):
            try:
                self.b.regler_volume(self.j["vol"])
                if self.b.bascule(True):
                    dit(f"✓ Bingo Disco a repris, volume {self.j['vol']}")
                    if self.j.get("ia"):
                        self.b._json("/api/automix-ia/source", {"source": "bingo"}); dit("AutoMix IA est revenu sur Bingo Disco")
                    break
            except Refus as e:
                if not i:
                    dit(f"❌ {e} : lance une musique à la main !")
            time.sleep(2)
        else:
            dit("❌ Bingo Disco ne repart pas : lance une musique à la main !")
        self.note(fini=True)

    # --- AutoMix IA
    def ia(self):
        """AutoMix IA passe d'« intégré » à VirtualDJ, et remplit sa liste AutoMix. Éteint, il le reste : c'est Alexis qui l'allume."""
        if self.j.get("ia") or self.j["suite"] != "vdj":
            return
        try:
            lever(self.x["cle"], self.b)
            if not self.b._json("/api/automix-ia/etat").get("actif"):
                raise Refus("il est éteint, allume-le pour que VirtualDJ enchaîne")
            self.b._json("/api/automix-ia/vdj/mode", {"mode": "automix"}); self.b._json("/api/automix-ia/source", {"source": "virtualdj"})
        except Refus as e:
            if self.j.get("err") != str(e):
                self.note(err=str(e)); dit(f"⚠️ AutoMix IA : {e}. Sinon Bingo Disco reprendra à la fin du morceau")
            return
        self.note(ia=True); dit("AutoMix IA continue avec VirtualDJ")

    def enchainer(self, reste):
        """AutoMix de VirtualDJ remis en route seulement vers la fin du morceau, et s'il a un titre à jouer : avant, rien ne peut faire sauter le morceau."""
        v = self.v
        if not self.j.get("ia") or reste > ENCHAINER or heure() < self.x["T"] + 5:
            return
        if v.vrai("automix"):
            if not self.j.get("auto"):
                self.note(auto=True)
            return
        if v.nombre("file_count 'automix'") < 1:
            if not self.j.get("vide"):
                self.note(vide=True); dit("⚠️ aucun titre prêt dans l'AutoMix de VirtualDJ : sans titre d'ici la fin, Bingo Disco reprend")
            return
        v.fais("automix on"); time.sleep(.3)
        if v.vrai("automix"):
            self.note(auto=True); dit("AutoMix de VirtualDJ en route pour la suite")
        elif not self.j.get("refus"):
            self.note(refus=True); dit("⚠️ VirtualDJ n'active pas son AutoMix : je réessaie, sinon Bingo Disco reprend à la fin du morceau")

    def lit(self, n):
        try:
            return self.v.joue(n)
        except Refus:
            if n < 3:
                raise
            return False   # platines 3 et 4 absentes

    def surveiller(self):
        """Jusqu'à la fin du morceau, et au titre suivant."""
        v, reste, muet, autre = self.v, self.reste, 0, 0; fin = heure() + (reste or 0)
        while Relais.actif == self.cle:
            time.sleep(PAS if reste is None or reste > ENCHAINER + 5 else min(PAS, .4))
            if self.j.get("pid"):
                if not self.mac_joue():
                    self.reprise("le morceau joué par le Mac est fini"); return
                continue
            self.ia()
            try:
                k = self.platine(); L = [n for n in (1, 2, 3, 4) if n != k and self.lit(n)]
                if k:
                    reste, muet, autre = v.nombre(f"deck {k} get_time remain") / 1000, 0, 0; fin = heure() + reste
                    if L:
                        continue   # le mélange avec le titre suivant a commencé
                    self.enchainer(reste)
                    if reste < 1.5 and not self.j.get("auto"):
                        self.reprise("fin du morceau"); return
                    continue
                if L:
                    autre += 1; muet = 0
                    if autre > 1:
                        dit("✓ VirtualDJ a enchaîné, le relais est terminé" if self.j.get("auto") else "une autre platine de VirtualDJ joue : je laisse VirtualDJ continuer"); self.note(fini=True); return
                    continue
                muet += 1
                if muet < 3:
                    continue
                if self.j["suite"] == "vdj" and reste is not None and reste > FIN_MORCEAU:
                    dit("le morceau a été arrêté à la main : je ne touche plus à rien"); self.note(fini=True); return
            except Refus:
                muet += 1
                if muet < 3 or (vdj_ouvert() and (heure() < fin or self.j.get("auto"))):
                    continue   # VirtualDJ est ouvert mais répond mal : sa musique joue sans doute encore, on ne lance rien par-dessus
            self.reprise("VirtualDJ ne joue plus rien"); return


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
        if not x.get("apres") or x["T"] is None or f"{x['cle']}|{x['T']:.0f}" in faits or heure() > depart(x):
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
        if x["T"] is not None and f"{x['cle']}|{x['T']:.0f}" == j["cle"] and depart(x) < heure() < x["T"] + 900:
            dit("je reprends le relais commencé"); Relais(VDJ(c.get("vdj_port") or 80, c.get("vdj_mdp")), x, fichiers(c, x)[0], j["suite"]).demarrer()


# ---------- le Mac joue lui-même (AVAudioPlayer : départ programmé par la carte son) ----------
JXA = """ObjC.import('AVFoundation'); ObjC.import('Foundation');
function run(a){ const f = a[0], pos = +a[1], quand = +a[2], T = () => $.NSDate.date.timeIntervalSince1970;
  const p = $.AVAudioPlayer.alloc.initWithContentsOfURLError($.NSURL.fileURLWithPath(f), null);
  if(!p || p.isNil() || !(p.duration > 0)) throw new Error('morceau illisible');
  p.prepareToPlay; let att = quand - T(), de = pos; if(att < .3){ de += .3 - att; att = .3; }
  p.currentTime = de; p.prepareToPlay; const h = quand + (de - pos); if(!p.playAtTime(p.deviceCurrentTime + (h - T()))) throw new Error('lecture refusée');
  while(T() < h + .5 || p.playing) delay(.25); }"""


def jouer_mac(x, f):
    """Lance la lecture dans un programme à part : le départ exact est confié à la carte son du Mac."""
    t = max(depart(x), heure() + 1.2)
    p = subprocess.Popen([os.environ.get("MUSIQUE_OSASCRIPT") or "osascript", "-l", "JavaScript", "-e", JXA, str(f), f"{position(x, t):.3f}", f"{t - ECART:.3f}"], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    dit(f"🔊 {x['titre']} : joué par le Mac, départ {hms(t)}")
    attendre(t + .6)
    if p.poll() not in (None, 0):
        raise RuntimeError("le Mac n'a pas pu jouer le morceau : " + p.stderr.read().decode(errors="replace")[:160])
    return p


def attendre(t):
    while True:
        r = t - heure()
        if r <= 0:
            return
        time.sleep(r - .02 if r > .03 else .001)


# ---------- le déroulement ----------
def executer(c, x):
    """De la préparation (PREPARER s avant) au départ. Tout échec de VirtualDJ passe la main au Mac, en gardant le calage."""
    f, copie = fichiers(c, x)
    if x["avec"] == "vdj":
        dv = None
        try:
            v = VDJ(c.get("vdj_port") or 80, c.get("vdj_mdp")); dv = DepartVDJ(v, x, f); dit(f"⏳ {x['moment']} : départ à {hms(depart(x))}, je prépare VirtualDJ")
            if dv.deja():
                dv.suivre(); return None
            while not dv.charger(force=heure() > depart(x) - 8):
                time.sleep(1)
            autre = 3 - dv.k
            if relais(x) > depart(x) and v.joue(autre):
                reste = v.nombre(f"deck {autre} get_time remain") / 1000 - (relais(x) - heure())
                if reste < 0:
                    dit(f"⚠️ le morceau de la platine {autre} finira {-reste:.0f} s avant le relais : prévois la suite sur cette platine")
            for avant in (4, 1.8):   # touché à la main entre-temps ? on recharge
                attendre(depart(x) - avant)
                if not dv.pret():
                    dit("la platine a changé entre-temps, je recharge"); dv.charger(force=True)
            attendre(depart(x) - 1); dv.lancer()
            try:
                dv.suivre()
            except Refus as e:
                dit(f"⚠️ {e} (le morceau joue)")
                if x.get("apres"):
                    Relais(v, x, f, x["apres"]).demarrer()
            return None
        except Refus as e:
            dit(f"⚠️ {e} : le Mac joue le morceau lui-même")
            if dv and dv.k:
                try:
                    v.fais(f"deck {dv.k} pause")   # jamais deux fois le même morceau
                except Refus:
                    pass
    attendre(depart(x) - 5); p = jouer_mac(x, copie)
    if x.get("apres"):
        if x["apres"] == "vdj":
            dit("VirtualDJ n'a pas pris le morceau : Bingo Disco reprendra à la fin")
        Relais(None, x, copie, "integre", p).demarrer()
    return p


def boucle(c, R):
    faits, lecteurs, repris, tour, vus, err = lire_json(JOURNAL, {}), [], False, 0, set(), ""
    while True:
        with R.verrou:
            L = [x for x in R.L if not x["manque"]]
        if not repris:
            repris = True
            try:
                reprendre(c, [x for x in L if f"{x['cle']}|{x['T']:.0f}" in faits or heure() > max(x["T"], relais(x)) + RETARD_MAX])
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
        for x in sorted(L, key=depart):
            cle = f"{x['cle']}|{x['T']:.0f}"
            if cle in faits or heure() < depart(x) - PREPARER or heure() > max(x["T"], relais(x)) + RETARD_MAX:
                continue
            try:
                lecteurs.append(executer(c, x))
                faits[cle] = time.time(); ecrire_json(JOURNAL, faits); tour = 0
            except Exception as e:
                dit(f"❌ {x['moment']} : {e}. Lance le morceau à la main !"); time.sleep(2)
            break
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


def principal():
    global ECART
    c = regler("--config" in sys.argv)
    if "--verifier" in sys.argv:
        sys.exit(0 if verifier(c) else 1)
    R = Reglages(c)
    if "--essai" in sys.argv:
        i = sys.argv.index("--essai"); n = float(sys.argv[i + 1]) if len(sys.argv) > i + 1 and sys.argv[i + 1].replace(".", "").isdigit() else 90
        ECART = ecart_horloge() or 0.0; R.relire(); L = [x for x in R.L if not x["manque"]]
        if not L:
            R.annonce(); print("Rien à essayer : complète d'abord le moment dans l'espace."); sys.exit(1)
        x = dict(L[0], T=heure() + n); print(f"ESSAI : « {x['moment']} » comme si l'heure tombait à {hms(x['T'])}.")
        attendre(depart(x) - PREPARER); p = executer(c, x); attendre(x["T"]); print("🎆 C'EST L'HEURE ! (l'instant choisi doit s'entendre maintenant)")
        if p:
            time.sleep(8); p.terminate()
        for t in list(EN_RELAIS.values()):
            print("Le relais continue jusqu'à la fin du morceau (Ctrl+C pour arrêter l'essai)."); t.join()
        sys.exit(0)
    dit("Musique programmée : laisse cette fenêtre ouverte."); threading.Thread(target=R.fil, daemon=True).start()
    if verifier_court(c):
        dit("✓ VirtualDJ répond")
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
