#!/usr/bin/env python3
"""Vérifie que docs/espace/ia-moteur.js donne exactement les mêmes textes que le moteur de la borne (photoia/prompt_library.py).

  python3 comparer-moteur-ia.py <dossier qui contient photoia/> <prompts.json>

Lecture seule : rien n'est écrit dans le dossier de la borne. Affiche aussi les options, leurs champs et les restes de balises.
"""
import itertools, json, os, subprocess, sys, tempfile
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.realpath(sys.argv[1]))
from photoia import prompt_library as L

B = json.load(open(sys.argv[2], encoding="utf-8"))["prompts"]
ess = B + [{"id": "t1", "name": "essai 1", "text": "Scène [[TENUE: robe *Couleur : rouge | bleu*]] et [[REPLI: Pixar || dessin]] [[fond: plage]]"}, {"id": "t2", "name": "essai 2", "text": "Écris *Mot : a | b | +libre* ici"}, {"id": "t3", "name": "essai 3", "text": ""}]
opts = [(k, L.slot_default(p["text"], k)) for p in B for f, k in L.CATALOGUES.items() if p.get("family") == f]
sur = [{}, {"FOND": "néon *Couleur du néon : bleu* $& [[REPLI: x || y]]"}, {"AGE": "vieillis", "TENUE": " "}] + [{k: v} for k, v in opts if v]
noms = {c["label"] for p in B for c in L.parse_params(p["text"])}
val = [{}, dict({n: "zut $1" for n in noms}, Couleur="vert", Mot="libre"), {"Couleur": "bleu"}]
ref = [[[[c["label"], c["default"], c["choices"], c["free"]] for c in L.parse_params(p["text"])], L.parse_slots(p["text"]), L.has_repli(p["text"])] for p in ess]
ref += [L.compose(p["text"], s, v, f) for p, s, v, f in itertools.product(ess, sur, val, (False, True))]
JS = """
const P = require(process.argv[2]), { ess, sur, val, ref, n } = JSON.parse(require("fs").readFileSync(process.argv[3])); let i = 0, ko = 0;
const eq = (x, w) => { if(JSON.stringify(x) !== JSON.stringify(ref[i++]) && ko++ < 5) console.log("ÉCART", w, "\\n  site  ", JSON.stringify(x).slice(0, 300), "\\n  borne ", JSON.stringify(ref[i - 1]).slice(0, 300)); };
for(const p of ess) eq([P.champs(p.text).map(c => [c.nom, c.defaut, c.choix, c.libre]), P.cles(p.text), P.aRepli(p.text)], p.name);
for(const p of ess) for(const s of sur) for(const v of val) for(const f of [false, true]) eq(P.composer(p.text, s, v, f), p.name);
const B = ess.slice(0, n), O = P.options(B); console.log(i + " cas, " + ko + " écart(s) ; " + P.themes(B).length + " thèmes ; " + Object.keys(O).map(k => k + " " + O[k].length).join(", "));
B.filter(p => !P.themes([p]).length && !P.cles(p.text)[P.LISTES[p.family]]).forEach(p => console.log("OPTION SANS SA CLÉ", p.family, p.name));
B.forEach(p => { const m = P.composer(p.text, {}, {}, false).match(/.{0,30}(\\[\\[|\\]\\]|\\{\\w+\\}|\\*).{0,30}/); if(m) console.log("BALISE RESTANTE", p.name, ":", m[0]); });
B.forEach(p => P.champs(p.text).forEach(c => console.log("champ", p.name, "|", c.nom, "|", c.defaut, "|", c.choix.length + " choix", c.libre ? "libre" : "")));
process.exit(ko ? 1 : 0);
"""
with tempfile.TemporaryDirectory() as t:
    j, d = os.path.join(t, "c.js"), os.path.join(t, "d.json")
    open(j, "w", encoding="utf-8").write(JS); json.dump({"ess": ess, "sur": sur, "val": val, "ref": ref, "n": len(B)}, open(d, "w"))
    sys.exit(subprocess.run(["node", j, os.path.join(os.path.dirname(os.path.realpath(__file__)), "..", "docs", "espace", "ia-moteur.js"), d]).returncode)
