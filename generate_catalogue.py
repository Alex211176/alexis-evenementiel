#!/usr/bin/env python3
"""
Génère une page catalogue statique (HTML autonome) à partir du catalogue.
Réexécutable : relancer après chaque mise à jour du catalogue pour resynchroniser.

Usage :
    python3 generate_catalogue.py [chemin_catalogue] [chemin_sortie]

Par défaut, lit les JSON dans le dossier courant et écrit catalogue.html.
Les photos sont copiées dans <sortie>/photos/ pour une page autonome.
"""
import json
import sys
import shutil
from pathlib import Path
from datetime import datetime
from html import escape


# ----- Libellés et ordre d'affichage -----
PACK_CATEGORIES = {
    "dj_prive": "DJ privé",
    "mariage": "Mariage",
    "photobooth": "Photobooth",
}
EQUIP_CATEGORIES = {
    "son": "Sonorisation",
    "regie": "Régie DJ",
    "lumiere": "Lumière",
    "effet": "Effets",
    "video": "Vidéo",
    "photo": "Photo / Booth",
    "energie": "Énergie",
}
# Prestations : on n'affiche en vitrine que ces catégories "vendables"
PRESTA_CATEGORIES_VITRINE = {
    "animation": "Animation",
    "captation": "Photo & Vidéo",
    "service": "Services",
}


def _clean(d):
    return {k: v for k, v in d.items() if not k.startswith("_")}


def load_catalogue(base: Path):
    eq = _clean(json.loads((base / "equipements.json").read_text(encoding="utf-8"))["equipements"])
    pr = _clean(json.loads((base / "prestations.json").read_text(encoding="utf-8"))["prestations"])
    pk = _clean(json.loads((base / "packs.json").read_text(encoding="utf-8"))["packs"])
    return eq, pr, pk


def euro(v):
    try:
        v = float(v)
    except (TypeError, ValueError):
        return ""
    if v == int(v):
        return f"{int(v)} €"
    return f"{v:.2f} €".replace(".", ",")


def prix_equipement(e):
    """Retourne (montant, prefixe) pour l'affichage.
    - mode forfaitaire : prix_unitaire, sans préfixe
    - mode tranches : prix du palier 1 unité, préfixe 'à partir de'
    - sinon : (None, '')
    """
    vente = e.get("vente", {}) or {}
    mode = vente.get("mode")
    if mode == "tranches":
        paliers = vente.get("paliers", []) or []
        if paliers:
            # palier le plus bas (généralement 1 unité)
            p = min(paliers, key=lambda x: x.get("qte", 1))
            montant = p.get("prix_forfait")
            if montant:
                return montant, "à partir de "
        return None, ""
    # forfaitaire
    return vente.get("prix_unitaire"), ""


def equipement_visible_catalogue(e):
    """L'équipement est-il affiché dans le catalogue public ?
    Par défaut True ; on l'exclut seulement si visible_dans.catalogue == False."""
    vd = e.get("visible_dans", {}) or {}
    return vd.get("catalogue", True)


def prestation_visible_catalogue(p):
    """La prestation est-elle affichée dans le catalogue public ?
    Par défaut True ; on l'exclut seulement si visible_dans.catalogue == False."""
    vd = p.get("visible_dans", {}) or {}
    return vd.get("catalogue", True)


def pack_visible_catalogue(p):
    """Le pack est-il affiché dans le catalogue public ?
    Par défaut True ; on l'exclut seulement si visible_dans.catalogue == False."""
    vd = p.get("visible_dans", {}) or {}
    return vd.get("catalogue", True)


def resoudre_pack_simple(pid, packs, _seen=None):
    """Résout l'héritage d'un pack pour lister son contenu (équipements + prestations)."""
    if _seen is None:
        _seen = []
    if pid in _seen or pid not in packs:
        return {"equipements": [], "prestations": []}
    p = packs[pid]
    comp = p.get("composition", {}) or {}
    eqs = list(comp.get("equipements", []))
    prs = list(comp.get("prestations", []))
    parent = p.get("extends")
    if parent:
        h = resoudre_pack_simple(parent, packs, _seen + [pid])
        eqs = h["equipements"] + eqs
        prs = h["prestations"] + prs
    return {"equipements": eqs, "prestations": prs}


# ----- Panier / demande de devis -----
# Articles portant une OPTION dans le panier (sélecteur) : id article -> clé d'option.
# Les jeux d'options (impr / conso) sont définis côté client dans CART_JS (OPTSETS).
ITEM_OPTIONS = {
    "mobile-booth": "impr",
    "kids-booth": "impr",
    "photobooth-canon-5d": "impr",
    "imprimante-dnp": "conso",
}


def _cart_button(item_type, item_id, nom, kind, prix=None, paliers=None, max_qty=1, unite="unité", opt=None):
    """Bouton « + Ajouter au devis » — les infos de tarif sont portées en data-*
    et lues côté client par le panier (aucune donnée serveur nécessaire)."""
    a = [
        f'data-id="{escape(str(item_id), quote=True)}"',
        f'data-type="{item_type}"',
        f'data-nom="{escape(nom or str(item_id), quote=True)}"',
        f'data-kind="{kind}"',
        f'data-max="{int(max_qty or 1)}"',
        f'data-unite="{escape(unite or "unité", quote=True)}"',
    ]
    if prix is not None:
        a.append(f'data-prix="{prix}"')
    if paliers:
        a.append("data-paliers='" + escape(json.dumps(paliers, ensure_ascii=False), quote=False) + "'")
    if opt:
        a.append(f'data-opt="{opt}"')
    return '<button type="button" class="add-cart" ' + " ".join(a) + '>+ Ajouter au devis</button>'


def _equip_cart_button(eid, e):
    vente = e.get("vente", {}) or {}
    mode = vente.get("mode")
    unite = vente.get("unite_label", "unité")
    maxq = e.get("quantite_possedee", 1) or 1
    nom = e.get("nom", eid)
    opt = ITEM_OPTIONS.get(eid)
    if mode == "tranches":
        return _cart_button("equip", eid, nom, "tranches", paliers=vente.get("paliers", []) or [], max_qty=maxq, unite=unite, opt=opt)
    if mode == "unitaire":
        return _cart_button("equip", eid, nom, "unitaire", prix=vente.get("prix_unitaire", 0) or 0, max_qty=maxq, unite=unite, opt=opt)
    pv = vente.get("prix_unitaire")
    if pv:
        return _cart_button("equip", eid, nom, "fixe", prix=pv, max_qty=1, unite=unite, opt=opt)
    return _cart_button("equip", eid, nom, "devis", max_qty=1, unite=unite, opt=opt)


# ----- Génération HTML -----
def render_pack_card(pid, pack, packs, equipements, prestations):
    nom = escape(pack.get("nom", pid))
    prix = euro(pack.get("prix_ttc", 0))
    desc = escape(pack.get("description", "") or "")
    duree = escape(pack.get("duree_estimee", "") or "")

    # Contenu résolu (héritage), groupé en une liste courte de noms
    compo = resoudre_pack_simple(pid, packs)
    items = []
    for l in compo["equipements"]:
        e = equipements.get(l["id"])
        if e:
            q = l.get("quantite", 1)
            items.append(f'{q}× {escape(e.get("nom", l["id"]))}')
    for l in compo["prestations"]:
        pr = prestations.get(l["id"])
        if pr:
            items.append(escape(pr.get("nom", l["id"])))
    contenu = "".join(f"<li>{it}</li>" for it in items)

    duree_html = f'<span class="card-meta">{duree}</span>' if duree else ""
    btn = _cart_button("pack", pid, pack.get("nom", pid), "fixe", prix=pack.get("prix_ttc", 0) or 0, max_qty=1)
    return f"""
        <article class="card pack-card">
            <div class="card-head">
                <h3>{nom}</h3>
                <div class="price">{prix}</div>
            </div>
            {duree_html}
            <p class="card-desc">{desc}</p>
            <details class="card-contenu">
                <summary>Voir le contenu</summary>
                <ul>{contenu}</ul>
            </details>
            {btn}
        </article>"""


def render_presta_card(pid, pr):
    nom = escape(pr.get("nom", pid))
    desc = escape(pr.get("description", "") or "")
    prix_v = pr.get("prix", 0)
    prefixe = "à partir de " if "a_partir_de" in (pr.get("tags") or []) else ""
    prix = (prefixe + euro(prix_v)) if prix_v else "Sur devis"
    if prix_v:
        btn = _cart_button("presta", pid, pr.get("nom", pid), "fixe", prix=prix_v, max_qty=1)
    else:
        btn = _cart_button("presta", pid, pr.get("nom", pid), "devis", max_qty=1)
    return f"""
        <article class="card presta-card">
            <div class="card-head">
                <h3>{nom}</h3>
                <div class="price">{prix}</div>
            </div>
            <p class="card-desc">{desc}</p>
            {btn}
        </article>"""


def render_equip_card(eid, e, photos_rel="photos"):
    nom = escape(e.get("nom", eid))
    marque = escape(e.get("marque", "") or "")
    desc = escape(e.get("description_courte", "") or "")
    prix_v, prefixe = prix_equipement(e)
    # Un équipement qui porte une option (impressions, consommables…) affiche « à partir de »
    if not prefixe and eid in ITEM_OPTIONS:
        prefixe = "à partir de "
    if prix_v:
        prix = f'{escape(prefixe)}{euro(prix_v)}'
    else:
        prix = "Sur devis"
    photo = e.get("photo")
    img = ""
    if photo:
        img = f'<div class="equip-photo"><img src="{photos_rel}/{escape(photo)}" alt="{nom}" loading="lazy"></div>'
    marque_html = f'<span class="equip-marque">{marque}</span>' if marque else ""
    btn = _equip_cart_button(eid, e)
    return f"""
        <article class="card equip-card">
            {img}
            <div class="equip-body">
                {marque_html}
                <h3>{nom}</h3>
                <p class="card-desc">{desc}</p>
                <div class="price">{prix} <span class="price-unit">/ location</span></div>
                {btn}
            </div>
        </article>"""


PHOTOBOOTH_PROMO_CARD = """
        <article class="card ia-promo">
            <div class="ia-badge">Formule</div>
            <div class="card-head">
                <h3>Photobooth</h3>
                <div class="price">à partir de 150 €</div>
            </div>
            <p class="card-desc">Borne photo complète sur trépied (fond + accessoires fun). Choisissez votre volume d'impressions : de « sans impression » à « illimité ».</p>
            <button type="button" class="add-cart" data-id="photobooth-canon-5d" data-type="equip" data-nom="Photobooth" data-kind="fixe" data-max="1" data-unite="set" data-prix="150" data-opt="impr">+ Ajouter au devis</button>
        </article>"""

IA_PROMO_CARD = """
        <article class="card ia-promo">
            <div class="ia-badge">Nouveauté</div>
            <div class="card-head">
                <h3>Option Photobooth <span style="color:var(--or-clair)">IA</span></h3>
                <div class="price">100 €</div>
            </div>
            <p class="card-desc">Chaque photo transformée par IA sur le thème de votre choix (foot, disco, cartoon, mariage…), avec votre marque intégrée.</p>
            <a class="ia-cta" href="photobooth-ia.html">Découvrir l'option IA &rarr;</a>
            <button type="button" class="add-cart" data-id="option-photobooth-ia" data-type="presta" data-nom="Option Photobooth IA" data-kind="fixe" data-max="1" data-unite="unité" data-prix="100">+ Ajouter au devis</button>
        </article>"""

# Encart sous les formules Mariage : renvoie vers la page des animations.
ANIM_MARIAGE_ENCART = '<a class="anim-encart" href="animations.html"><span class="ae-badge">Nouveautés</span><span class="ae-txt"><b>Ajoutez une animation à votre mariage</b>Le Jeu des 12 mois, le Jeu des binômes, Bingo Disco… des jeux interactifs préparés à votre image.</span><span class="ae-go">Découvrir →</span></a>'

TEMPLATES_PROMO_CARD = """
        <article class="card ia-promo templates-promo">
            <a href="templates-photobooth.html">
                <div class="ia-badge">850+ designs</div>
                <div class="card-head">
                    <h3>Templates <span style="color:var(--or-clair)">photobooth</span></h3>
                </div>
                <p class="card-desc">Pour aller plus loin — parcourez notre bibliothèque de plus de 850 mises en page (mariage, anniversaire, fêtes…) pour personnaliser les impressions de vos invités.</p>
                <span class="ia-cta">Parcourir les templates →</span>
            </a>
        </article>"""

LUNETTES_PROMO_CARD = """
        <article class="card ia-promo">
            <div class="ia-badge">Sur-mesure</div>
            <div class="card-head">
                <h3>Lunettes <span style="color:var(--or-clair)">3D</span></h3>
                <div class="price">à partir de 50 €</div>
            </div>
            <p class="card-desc">Montures personnalisées imprimées en 3D à vos couleurs (prénoms, date, thème…). 3 à 5 paires suffisent : elles circulent entre les invités et personnalisent à fond vos photos. 50 € les 3 paires, puis +7 €/paire.</p>
            <a class="ia-cta" href="lunettes-3d.html">Voir les lunettes 3D &rarr;</a>
            <button type="button" class="add-cart" data-id="lunettes-3d" data-type="pack" data-nom="Lunettes personnalisées 3D (3 paires)" data-kind="fixe" data-max="1" data-unite="lot" data-prix="50" data-opt="paires">+ Ajouter au devis</button>
        </article>"""

KIDS_BOOTH_PROMO_CARD = """
        <article class="card ia-promo">
            <div class="ia-badge">Spécial enfants</div>
            <div class="card-head">
                <h3>Kids <span style="color:var(--or-clair)">Booth</span></h3>
                <div class="price">à partir de 100 €</div>
            </div>
            <p class="card-desc">Un photobooth pensé pour ravir les boutchous : hauteur adaptée, accessoires rigolos et souvenirs à emporter. Impressions en option.</p>
            <a class="ia-cta" href="kids-booth.html">Voir la galerie &rarr;</a>
            <button type="button" class="add-cart" data-id="kids-booth" data-type="pack" data-nom="Kids Booth" data-kind="fixe" data-max="1" data-unite="prestation" data-prix="100" data-opt="impr">+ Ajouter au devis</button>
        </article>"""

MOBILE_BOOTH_PROMO_CARD = """
        <article class="card ia-promo">
            <div class="ia-badge">Itinérant</div>
            <div class="card-head">
                <h3>Mobile <span style="color:var(--or-clair)">Booth</span></h3>
                <div class="price">à partir de 100 €</div>
            </div>
            <p class="card-desc">Borne photo itinérante qui vient aux invités — très appréciée pendant l'apéritif et le vin d'honneur. Choisissez votre volume d'impressions.</p>
            <button type="button" class="add-cart" data-id="mobile-booth" data-type="equip" data-nom="Mobile Booth" data-kind="fixe" data-max="1" data-unite="set" data-prix="100" data-opt="impr">+ Ajouter au devis</button>
        </article>"""

# JS de filtrage de la section Location par type (chips). Inséré comme valeur
# (via {equipements}) donc ses accolades ne gênent pas le .format() du template.
LOC_FILTER_JS = """
<script>(function(){
  var bar=document.getElementById('loc-filters'); if(!bar) return;
  var groups=document.querySelectorAll('.cat-group[data-loc-cat]');
  bar.addEventListener('click', function(e){
    var b=e.target.closest ? e.target.closest('.loc-chip') : null; if(!b) return;
    var f=b.getAttribute('data-loc-filter');
    var chips=bar.querySelectorAll('.loc-chip');
    for(var i=0;i<chips.length;i++) chips[i].classList.toggle('on', chips[i]===b);
    for(var j=0;j<groups.length;j++){ var g=groups[j]; g.style.display=(!f || g.getAttribute('data-loc-cat')===f)?'':'none'; }
  });
})();</script>
"""


# --- Galeries d'exemples (photos/vidéos) par article ---
# Bouton injecté côté client sur les cartes présentes dans docs/exemples/index.json,
# ouvre une lightbox navigable (flèches/swipe/clavier + vidéos muettes).
EXEMPLES_CSS = """
    .ex-btn { display:block; width:calc(100% - 40px); margin:0 20px 10px; background:transparent; border:1px dashed var(--line); color:var(--gris-clair); border-radius:4px; padding:9px; font:500 0.74rem/1 'Jost',sans-serif; letter-spacing:0.06em; text-transform:uppercase; cursor:pointer; transition:all .25s; }
    .ex-btn:hover { border-color:var(--or-sombre); color:var(--or-clair); }
    .ex-btn span { opacity:0.55; }
    /* Lightbox : STRICTEMENT identique aux autres galeries du site (lunettes-3d, kids-booth, IA, templates).
       Seule adaptation catalogue : z-index 400 pour passer au-dessus du panier (#cart-overlay/#cart-drawer à 300/301). */
    .lightbox { position: fixed; inset: 0; z-index: 400; background: rgba(5,5,7,0.95); display: none; align-items: center; justify-content: center; padding: 40px; backdrop-filter: blur(6px); }
    .lightbox.open { display: flex; }
    .lightbox img, .lightbox video { max-width: 92vw; max-height: 88vh; border-radius: 4px; box-shadow: 0 20px 60px rgba(0,0,0,0.6); }
    .lightbox .close { position: absolute; top: 26px; right: 34px; color: var(--creme); font-size: 2.2rem; cursor: pointer; line-height: 1; background: none; border: none; z-index: 2; }
    .lightbox .close:hover { color: var(--or-clair); }
    .lightbox .lb-cap { position: absolute; bottom: 22px; left: 0; right: 0; text-align: center; color: var(--or-clair); font-size: 0.72rem; letter-spacing: 0.14em; text-transform: uppercase; }
    .lb-nav { position: absolute; top: 50%; transform: translateY(-50%); width: 54px; height: 54px; border-radius: 50%; border: 1px solid var(--line); background: rgba(18,17,22,0.6); color: var(--creme); font-size: 2rem; line-height: 1; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: background .2s; z-index: 2; }
    .lb-nav:hover { background: rgba(40,38,48,0.9); }
    .lb-prev { left: 18px; } .lb-next { right: 18px; }
    @media (max-width: 700px) { .lb-nav { width: 42px; height: 42px; font-size: 1.6rem; background: rgba(18,17,22,0.8); } .lb-prev { left: 6px; } .lb-next { right: 6px; } }
"""

EXEMPLES_BLOCK = """
<div class="lightbox" id="lightbox">
  <button class="close" id="lb-close" type="button" aria-label="Fermer">&times;</button>
  <button class="lb-nav lb-prev" id="lb-prev" type="button" aria-label="Précédent">&#8249;</button>
  <button class="lb-nav lb-next" id="lb-next" type="button" aria-label="Suivant">&#8250;</button>
  <div id="lb-media"></div>
  <div class="lb-cap" id="lb-cap"></div>
</div>
<script>
(function(){
  // Galerie d'exemples par article : bouton injecté sur les cartes listées dans
  // exemples/index.json, ouvrant la lightbox STANDARD du site (identique à
  // lunettes-3d / kids-booth / IA / templates : mêmes classes, IDs, comportement).
  var INDEX={}, photos=[], lbPos=-1, BASE='';
  var lb=document.getElementById('lightbox'), lbMedia=document.getElementById('lb-media'), lbCap=document.getElementById('lb-cap');
  var lbPrev=document.getElementById('lb-prev'), lbNext=document.getElementById('lb-next');
  var _lbSwiped=false,_lx=0,_ly=0;
  function esc(s){ return (s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  fetch('exemples/index.json',{cache:'no-store'}).then(function(r){ return r.ok?r.json():{items:[]}; }).then(function(d){
    (d.items||[]).forEach(function(it){ INDEX[it.id]=it.count; });
    var btns=document.querySelectorAll('.add-cart[data-id]');
    for(var i=0;i<btns.length;i++){ var btn=btns[i], id=btn.getAttribute('data-id');
      if(!INDEX[id]) continue;
      var card=btn.closest?btn.closest('article'):null; if(!card||card.querySelector('.ex-btn')) continue;
      var b=document.createElement('button'); b.type='button'; b.className='ex-btn';
      b.innerHTML='\\ud83d\\udcf7 Voir des exemples <span>('+INDEX[id]+')</span>';
      (function(theId){ b.addEventListener('click', function(e){ e.preventDefault(); e.stopPropagation(); openId(theId); }); })(id);
      btn.parentNode.insertBefore(b, btn);
    }
  }).catch(function(){});
  function openId(id){ BASE='exemples/'+id+'/photos/';
    fetch('exemples/'+id+'/gallery.json',{cache:'no-store'}).then(function(r){ return r.json(); })
      .then(function(d){ photos=(d.photos||[]); if(photos.length) openLb(0); }).catch(function(){}); }
  function openLb(pos){ if(!photos.length) return; lbPos=(pos+photos.length)%photos.length; var p=photos[lbPos];
    if(p.type==='video'){ lbMedia.innerHTML='<video src="'+BASE+p.src+'" muted autoplay loop playsinline controls></video>'; }
    else { lbMedia.innerHTML='<img class="lb-img" src="'+BASE+p.src+'" alt="'+esc(p.cap||'')+'">'; }
    lbCap.textContent=p.cap||''; var multi=photos.length>1; lbPrev.style.display=lbNext.style.display=multi?'flex':'none'; lb.classList.add('open'); }
  function closeLb(){ lb.classList.remove('open'); lbMedia.innerHTML=''; }
  function navLb(d){ if(lbPos<0||photos.length<2) return; openLb(lbPos+d); }
  document.getElementById('lb-close').addEventListener('click', function(e){ e.stopPropagation(); closeLb(); });
  lbPrev.addEventListener('click', function(e){ e.stopPropagation(); navLb(-1); });
  lbNext.addEventListener('click', function(e){ e.stopPropagation(); navLb(1); });
  lb.addEventListener('click', function(e){ if(_lbSwiped){ _lbSwiped=false; return; } if(e.target===lb||(e.target.classList&&e.target.classList.contains('lb-img'))) closeLb(); });
  lb.addEventListener('touchstart', function(e){ _lx=e.changedTouches[0].clientX; _ly=e.changedTouches[0].clientY; }, {passive:true});
  lb.addEventListener('touchend', function(e){ var dx=e.changedTouches[0].clientX-_lx, dy=e.changedTouches[0].clientY-_ly; if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)){ _lbSwiped=true; navLb(dx<0?1:-1); } }, {passive:true});
  document.addEventListener('keydown', function(e){ if(!lb.classList.contains('open')) return; if(e.key==='Escape') closeLb(); else if(e.key==='ArrowLeft') navLb(-1); else if(e.key==='ArrowRight') navLb(1); });
})();
</script>
"""


# --- Avis clients (section vitrine, alimentée côté client par docs/avis.json) ---
# Injectés comme VALEURS dans .format() -> les accolades JS ne sont pas réinterprétées.
AVIS_CSS = """
    #avis .section-head p b { color:var(--or-clair); font-weight:500; }
    .avis-filters { display:flex; flex-wrap:wrap; justify-content:center; gap:8px; margin:0 0 26px; }
    .avis-chip { border:1px solid var(--line); background:transparent; color:var(--gris-clair); border-radius:99px; padding:7px 16px; font-family:'Jost',sans-serif; font-size:0.8rem; letter-spacing:0.03em; cursor:pointer; transition:all .25s; white-space:nowrap; }
    .avis-chip:hover { border-color:var(--or-sombre); color:var(--or-clair); }
    .avis-chip.on { background:var(--or); color:var(--noir); border-color:var(--or); }
    .avis-chip .n { opacity:0.55; font-size:0.72rem; margin-left:3px; }
    .avis-chip.on .n { opacity:0.8; }
    .avis-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(300px,1fr)); gap:18px; }
    .av-card { background:var(--noir-3); border:1px solid var(--line); border-radius:8px; padding:20px 22px; display:flex; flex-direction:column; }
    .av-top { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px; }
    .av-stars { color:var(--or); letter-spacing:2px; font-size:0.95rem; }
    .av-stars .av-off { color:var(--or-sombre); opacity:0.35; }
    .av-date { color:var(--gris); font-size:0.72rem; letter-spacing:0.04em; text-transform:uppercase; text-align:right; }
    .av-comment { color:var(--creme); font-size:0.95rem; line-height:1.6; margin:0 0 14px; white-space:pre-wrap; }
    .av-foot { margin-top:auto; }
    .av-pseudo { color:var(--or-clair); font-family:'Cormorant Garamond',serif; font-style:italic; font-size:1.15rem; }
    .av-badges { display:flex; flex-wrap:wrap; gap:6px; margin-top:12px; }
    .av-badge { font-size:0.66rem; letter-spacing:0.06em; text-transform:uppercase; color:var(--gris-clair); border:1px solid var(--line); border-radius:99px; padding:3px 10px; }
    .avis-cta { text-align:center; margin-top:34px; }
    .avis-cta a { display:inline-block; background:var(--or); color:var(--noir); text-decoration:none; padding:14px 32px; border-radius:4px; font-size:0.8rem; letter-spacing:0.14em; text-transform:uppercase; font-weight:500; transition:all .3s; }
    .avis-cta a:hover { background:var(--or-clair); transform:translateY(-2px); box-shadow:0 12px 30px rgba(201,165,92,0.22); }
    @media (max-width:700px){ .avis-grid { grid-template-columns:1fr; } }
"""

AVIS_SECTION = """
<section id="avis">
    <div class="wrap">
        <div class="section-head">
            <div class="num">04</div>
            <h2>Ils m'ont <span class="italic">fait confiance</span></h2>
            <p>Les retours de celles et ceux qui m'ont fait confiance. <span id="avis-moy"></span></p>
        </div>
        <div id="avis-filters" class="avis-filters"></div>
        <div id="avis-grid" class="avis-grid"></div>
        <div class="avis-cta"><a href="/avis" target="_blank" rel="noopener">Laisser un avis</a></div>
    </div>
</section>
<script>
(function(){
  var host=document.getElementById('avis-grid'); if(!host) return;
  var sec=document.getElementById('avis');
  var LABELS={dj:'DJ / Animation',bingo:'Bingo Musical',booth:'Photobooth',sonlum:'Sono & Lumière',ecran:'Écran géant',loc:'Location matériel',photo:'Photo / Vidéo'};
  var MOIS=['','janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
  function esc(s){ return (s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function fdate(ts){ if(!ts) return ''; var d=new Date(ts*1000); return MOIS[d.getMonth()+1]+' '+d.getFullYear(); }
  function stars(n){ n=n||0; return '<span class="av-stars">'+Array(n+1).join('★')+'<span class="av-off">'+Array(6-n).join('★')+'</span></span>'; }
  fetch('avis.json',{cache:'no-store'}).then(function(r){ return r.ok?r.json():{avis:[]}; }).then(function(d){
    var avis=(d.avis||[]);
    if(!avis.length){ if(sec) sec.style.display='none'; return; }
    var noted=avis.filter(function(a){ return a.stars; });
    if(noted.length){ var moy=noted.reduce(function(s,a){return s+a.stars;},0)/noted.length; var m=document.getElementById('avis-moy'); if(m) m.innerHTML='<b>'+moy.toFixed(1).replace('.',',')+'/5</b> · '+avis.length+' avis'; }
    avis.forEach(function(a){
      var badges=(a.prestations||[]).map(function(k){ return '<span class="av-badge">'+esc(LABELS[k]||k)+'</span>'; }).join('');
      var el=document.createElement('div'); el.className='av-card'; el.setAttribute('data-prest',(a.prestations||[]).join(' '));
      el.innerHTML='<div class="av-top">'+stars(a.stars)+'<span class="av-date">'+fdate(a.ts)+(a.event_type?(' · '+esc(a.event_type)):'')+'</span></div>'+(a.comment?'<p class="av-comment">'+esc(a.comment)+'</p>':'')+'<div class="av-foot"><span class="av-pseudo">'+esc(a.pseudo)+'</span></div>'+(badges?'<div class="av-badges">'+badges+'</div>':'');
      host.appendChild(el);
    });
    var counts={}; avis.forEach(function(a){ (a.prestations||[]).forEach(function(k){ counts[k]=(counts[k]||0)+1; }); });
    var keys=Object.keys(LABELS).filter(function(k){ return counts[k]; });
    if(keys.length>=2){
      var bar=document.getElementById('avis-filters');
      function chip(f,label,n,on){ var b=document.createElement('button'); b.type='button'; b.className='avis-chip'+(on?' on':''); b.setAttribute('data-f',f); b.textContent=label; if(n){ var s=document.createElement('span'); s.className='n'; s.textContent=n; b.appendChild(document.createTextNode(' ')); b.appendChild(s);} return b; }
      bar.appendChild(chip('','Tous',avis.length,true));
      keys.forEach(function(k){ bar.appendChild(chip(k,LABELS[k],counts[k],false)); });
      bar.addEventListener('click',function(e){ var b=e.target.closest?e.target.closest('.avis-chip'):null; if(!b) return; var f=b.getAttribute('data-f'); var cs=bar.querySelectorAll('.avis-chip'); for(var i=0;i<cs.length;i++) cs[i].classList.toggle('on',cs[i]===b); var cards=host.querySelectorAll('.av-card'); for(var j=0;j<cards.length;j++){ cards[j].style.display=(!f||(' '+cards[j].getAttribute('data-prest')+' ').indexOf(' '+f+' ')>=0)?'':'none'; } });
    }
  }).catch(function(){ if(sec) sec.style.display='none'; });
})();
</script>
"""


def build_html(equipements, prestations, packs) -> str:
    """Assemble le HTML de la page catalogue à partir des dicts du catalogue.

    Fonction pure (aucune I/O disque) réutilisée par la CLI `generate()` ET par
    la publication vitrine côté serveur (web/vitrine_publisher.py), qui lit le
    catalogue depuis le storage (Dropbox) au lieu des fichiers locaux.
    """
    # --- Section PACKS, groupés par catégorie ---
    packs_html = ""
    for cat, label in PACK_CATEGORIES.items():
        cat_packs = [(pid, p) for pid, p in packs.items()
                     if p.get("categorie") == cat and pack_visible_catalogue(p)]
        cat_packs.sort(key=lambda x: x[1].get("prix_ttc", 0))
        cards = "".join(render_pack_card(pid, p, packs, equipements, prestations)
                        for pid, p in cat_packs)
        if cat == "photobooth":
            # La section Photobooth s'affiche même sans pack visible : elle porte
            # les cartes « produit » (Photobooth, IA, Lunettes, Kids) + Templates.
            cards += (PHOTOBOOTH_PROMO_CARD + IA_PROMO_CARD + LUNETTES_PROMO_CARD
                      + KIDS_BOOTH_PROMO_CARD + MOBILE_BOOTH_PROMO_CARD
                      + TEMPLATES_PROMO_CARD)
        if not cards:
            continue
        gid = ' id="photobooth"' if cat == "photobooth" else ''
        extra = ANIM_MARIAGE_ENCART if cat == "mariage" else ''
        packs_html += f'<div class="cat-group"{gid}><h3 class="cat-title">{escape(label)}</h3><div class="card-grid">{cards}</div>{extra}</div>'

    # --- Section PRESTATIONS (vitrine seulement), avec prix > 0 ou sur devis ---
    presta_html = ""
    for cat, label in PRESTA_CATEGORIES_VITRINE.items():
        cat_pr = [(pid, p) for pid, p in prestations.items()
                  if p.get("categorie") == cat and prestation_visible_catalogue(p)]
        if not cat_pr:
            continue
        cat_pr.sort(key=lambda x: (-(x[1].get("prix", 0) or 0), x[1].get("nom", "")))
        cards = "".join(render_presta_card(pid, p) for pid, p in cat_pr)
        gid = ' id="photo-video"' if cat == "captation" else ''
        presta_html += f'<div class="cat-group"{gid}><h3 class="cat-title">{escape(label)}</h3><div class="card-grid">{cards}</div></div>'

    # --- Section LOCATION (équipements), groupés par catégorie + filtres (chips) ---
    equip_groups = ""
    loc_cats = []
    for cat, label in EQUIP_CATEGORIES.items():
        cat_eq = [(eid, e) for eid, e in equipements.items()
                  if e.get("categorie") == cat and equipement_visible_catalogue(e)]
        if not cat_eq:
            continue
        cat_eq.sort(key=lambda x: x[1].get("nom", ""))
        cards = "".join(render_equip_card(eid, e) for eid, e in cat_eq)
        loc_cats.append((cat, label, len(cat_eq)))
        equip_groups += (f'<div class="cat-group" data-loc-cat="{cat}">'
                         f'<h3 class="cat-title">{escape(label)}</h3>'
                         f'<div class="card-grid equip-grid">{cards}</div></div>')
    if len(loc_cats) >= 2:
        chips = '<div class="loc-filters" id="loc-filters"><button type="button" class="loc-chip on" data-loc-filter="">Tout</button>'
        chips += "".join(
            f'<button type="button" class="loc-chip" data-loc-filter="{escape(c, quote=True)}">{escape(l)} <span class="loc-n">{n}</span></button>'
            for c, l, n in loc_cats)
        chips += '</div>'
        equip_html = chips + equip_groups + LOC_FILTER_JS
    else:
        equip_html = equip_groups

    # La mention « montage/installation possible en option, sur devis » est désormais
    # fondue dans le paragraphe d'intro de la section Location (plus d'encadré séparé).
    equip_html = equip_html + EXEMPLES_BLOCK

    maj = datetime.now().strftime("%d/%m/%Y")
    return HTML_TEMPLATE.format(
        packs=packs_html, prestations=presta_html, equipements=equip_html, maj=maj,
        cart_css=CART_CSS, cart_html=CART_HTML, cart_js=CART_JS,
        exemples_css=EXEMPLES_CSS,
        avis_css=AVIS_CSS, avis_section=AVIS_SECTION,
    )


def generate(base: Path, out_path: Path):
    equipements, prestations, packs = load_catalogue(base)
    html = build_html(equipements, prestations, packs)

    out_path.write_text(html, encoding="utf-8")

    # Copier les photos pour rendre la page autonome
    photos_src = base / "photos"
    if photos_src.exists():
        photos_dst = out_path.parent / "photos"
        photos_dst.mkdir(exist_ok=True)
        for img in photos_src.iterdir():
            if img.is_file():
                shutil.copy2(img, photos_dst / img.name)

    print(f"✅ Page générée : {out_path}")
    print(f"   {len(packs)} packs · {len(prestations)} prestations · {len(equipements)} équipements")


HTML_TEMPLATE = """<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Catalogue — Alexis Événementiel</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400&family=Jost:wght@300;400;500&display=swap" rel="stylesheet">
<style>
    :root {{
        --noir: #0a0a0c; --noir-2: #121116; --noir-3: #1a1820;
        --or: #c9a55c; --or-clair: #e6c986; --or-sombre: #8a7138;
        --creme: #f4efe6; --gris: #8b8794; --gris-clair: #b8b4bf;
        --line: rgba(201,165,92,0.18);
    }}
    * {{ margin: 0; padding: 0; box-sizing: border-box; }}
    html {{ scroll-behavior: smooth; }}
    body {{
        font-family: 'Jost', sans-serif; background: var(--noir); color: var(--creme);
        line-height: 1.7; font-weight: 300; -webkit-font-smoothing: antialiased;
    }}
    h1, h2, h3 {{ font-family: 'Cormorant Garamond', serif; font-weight: 500; }}
    .wrap {{ max-width: 1200px; margin: 0 auto; padding: 0 32px; }}

    nav {{
        position: fixed; top: 0; left: 0; right: 0; z-index: 100; padding: 20px 0;
        background: rgba(10,10,12,0.85); backdrop-filter: blur(16px);
        border-bottom: 1px solid var(--line);
    }}
    nav .wrap {{ display: flex; align-items: center; justify-content: space-between; }}
    .logo {{ font-family: 'Cormorant Garamond', serif; font-size: 1.5rem; font-weight: 600; color: var(--creme); text-decoration: none; }}
    .logo span {{ color: var(--or); }}
    .nav-links {{ display: flex; gap: 32px; align-items: center; }}
    .nav-links a {{ color: var(--gris-clair); text-decoration: none; font-size: 0.8rem; letter-spacing: 0.14em; text-transform: uppercase; transition: color 0.3s; }}
    .nav-links a:hover {{ color: var(--or-clair); }}

    header.hero {{
        padding: 160px 0 80px; text-align: center; position: relative; overflow: hidden;
        background:
            radial-gradient(ellipse 70% 60% at 50% 0%, rgba(201,165,92,0.14), transparent 60%),
            linear-gradient(180deg, var(--noir) 0%, var(--noir-2) 100%);
    }}
    .hero .eyebrow {{ font-size: 0.8rem; letter-spacing: 0.4em; text-transform: uppercase; color: var(--or); margin-bottom: 20px; }}
    .hero h1 {{ font-size: clamp(2.6rem, 6vw, 4.5rem); line-height: 1.02; margin-bottom: 22px; }}
    .hero h1 .italic {{ font-style: italic; color: var(--or-clair); }}
    .hero p {{ color: var(--gris-clair); max-width: 560px; margin: 0 auto; font-size: 1.08rem; }}

    nav.sticky-sub {{ position: sticky; top: 61px; z-index: 50; background: rgba(18,17,22,0.92); backdrop-filter: blur(10px); border-bottom: 1px solid var(--line); padding: 14px 0; }}
    nav.sticky-sub .wrap {{ display: flex; gap: 30px; justify-content: center; flex-wrap: wrap; }}
    nav.sticky-sub a {{ color: var(--gris-clair); text-decoration: none; font-size: 0.82rem; letter-spacing: 0.12em; text-transform: uppercase; transition: color 0.3s; }}
    nav.sticky-sub a:hover {{ color: var(--or-clair); }}

    section {{ padding: 90px 0; }}
    section:nth-of-type(even) {{ background: var(--noir-2); }}
    .section-head {{ text-align: center; margin-bottom: 56px; }}
    .section-head .num {{ font-family: 'Cormorant Garamond', serif; font-size: 0.9rem; color: var(--or); letter-spacing: 0.3em; font-style: italic; }}
    .section-head h2 {{ font-size: clamp(2rem, 4vw, 3rem); margin-top: 8px; }}
    .section-head h2 .italic {{ font-style: italic; color: var(--or-clair); }}
    .section-head p {{ color: var(--gris-clair); margin-top: 12px; max-width: 520px; margin-left: auto; margin-right: auto; }}

    .cat-group {{ margin-bottom: 50px; scroll-margin-top: 120px; }}
    .cat-title {{ font-family: 'Cormorant Garamond', serif; font-size: 1.5rem; color: var(--or-clair); margin-bottom: 22px; padding-bottom: 10px; border-bottom: 1px solid var(--line); }}

    .anim-encart {{ display: flex; align-items: center; gap: 22px; margin-top: 22px; padding: 22px 26px; border: 1px solid var(--or-sombre); border-radius: 6px; text-decoration: none; color: var(--creme); background: radial-gradient(ellipse 60% 120% at 0% 50%, rgba(201,165,92,0.12), transparent 70%), var(--noir-3); transition: border-color .3s, transform .3s; }}
    .anim-encart:hover {{ border-color: var(--or); transform: translateY(-2px); }}
    .anim-encart .ae-badge {{ flex: none; font-size: 0.66rem; letter-spacing: 0.2em; text-transform: uppercase; color: var(--noir); background: var(--or); padding: 5px 12px; border-radius: 99px; font-weight: 500; }}
    .anim-encart .ae-txt {{ flex: 1; color: var(--gris-clair); font-size: 0.94rem; }}
    .anim-encart .ae-txt b {{ display: block; font-family: 'Cormorant Garamond', serif; font-size: 1.35rem; font-weight: 500; color: var(--creme); }}
    .anim-encart .ae-go {{ flex: none; font-size: 0.76rem; letter-spacing: 0.16em; text-transform: uppercase; color: var(--or); }}
    @media (max-width: 700px) {{ .anim-encart {{ flex-direction: column; align-items: flex-start; gap: 12px; }} }}
    .card-grid {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 18px; }}
    /* Filtres par type (chips) de la section Location */
    .loc-filters {{ position: sticky; top: 110px; z-index: 40; display: flex; flex-wrap: wrap; gap: 8px; padding: 12px 0 14px; margin-bottom: 24px; background: rgba(10,10,12,0.92); backdrop-filter: blur(10px); }}
    .loc-chip {{ border: 1px solid var(--line); background: transparent; color: var(--gris-clair); border-radius: 99px; padding: 7px 16px; font-family: 'Jost', sans-serif; font-size: 0.8rem; letter-spacing: 0.03em; cursor: pointer; transition: all .25s; white-space: nowrap; }}
    .loc-chip:hover {{ border-color: var(--or-sombre); color: var(--or-clair); }}
    .loc-chip.on {{ background: var(--or); color: var(--noir); border-color: var(--or); }}
    .loc-chip .loc-n {{ opacity: 0.55; font-size: 0.72rem; margin-left: 2px; }}
    .loc-chip.on .loc-n {{ opacity: 0.8; }}
    @media (max-width: 700px) {{
        .loc-filters {{ top: 98px; gap: 6px; padding: 10px 0 12px; }}
        .loc-chip {{ padding: 6px 13px; font-size: 0.76rem; }}
    }}
    .equip-grid {{ grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); }}

    .card {{ background: var(--noir-3); border: 1px solid var(--line); border-radius: 6px; padding: 26px; transition: transform 0.3s ease, border-color 0.3s ease; }}
    .card:hover {{ transform: translateY(-4px); border-color: var(--or-sombre); }}
    .card-head {{ display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }}
    .card h3 {{ font-size: 1.35rem; }}
    .price {{ font-family: 'Cormorant Garamond', serif; font-weight: 600; color: var(--or-clair); font-size: 1.3rem; white-space: nowrap; }}
    .price-unit {{ font-size: 0.7rem; color: var(--gris); font-weight: 400; font-family: 'Jost', sans-serif; }}
    .card-meta {{ font-size: 0.82rem; color: var(--or); letter-spacing: 0.08em; }}
    .card-desc {{ color: var(--gris-clair); font-size: 0.92rem; margin-top: 10px; }}

    .card-contenu {{ margin-top: 16px; }}
    .card-contenu summary {{ cursor: pointer; font-size: 0.8rem; color: var(--or); letter-spacing: 0.08em; text-transform: uppercase; list-style: none; }}
    .card-contenu summary::-webkit-details-marker {{ display: none; }}
    .card-contenu summary::before {{ content: "＋ "; }}
    .card-contenu[open] summary::before {{ content: "− "; }}
    .card-contenu ul {{ margin-top: 12px; padding-left: 18px; }}
    .card-contenu li {{ font-size: 0.85rem; color: var(--gris-clair); margin-bottom: 5px; }}

    .equip-card {{ padding: 0; overflow: hidden; display: flex; flex-direction: column; }}
    .equip-photo {{ aspect-ratio: 4/3; background: #fff; overflow: hidden; display: flex; align-items: center; justify-content: center; }}
    .equip-photo img {{ width: 100%; height: 100%; object-fit: contain; padding: 14px; }}
    .equip-body {{ padding: 20px; flex: 1; display: flex; flex-direction: column; }}
    .equip-marque {{ font-size: 0.7rem; letter-spacing: 0.14em; text-transform: uppercase; color: var(--or); font-weight: 500; }}
    .equip-body h3 {{ font-size: 1.15rem; margin: 5px 0 0; }}
    .equip-body .price {{ margin-top: auto; padding-top: 14px; font-size: 1.15rem; }}

    .ia-promo {{ position: relative; border-color: var(--or-sombre); }}
    .ia-promo a {{ text-decoration: none; color: inherit; display: block; }}
    .ia-promo:hover {{ border-color: var(--or); box-shadow: 0 12px 30px rgba(201,165,92,0.15); }}
    .ia-badge {{ position: absolute; top: 16px; right: 16px; font-size: 0.62rem; letter-spacing: 0.16em; text-transform: uppercase; color: var(--noir); background: var(--or); padding: 3px 10px; border-radius: 99px; }}
    .ia-cta {{ display: inline-block; margin-top: 16px; color: var(--or-clair); font-size: 0.82rem; letter-spacing: 0.08em; text-transform: uppercase; transition: color .3s; }}
    .ia-promo:hover .ia-cta {{ color: var(--or); }}
    /* Carte Templates : légèrement différenciée (lien bibliothèque, pas un produit) */
    .templates-promo {{ border-style: dashed; background: rgba(255,255,255,0.015); }}
    .templates-promo .ia-badge {{ background: var(--or-sombre); color: var(--creme); }}

    footer {{ background: var(--noir); border-top: 1px solid var(--line); padding: 60px 0 36px; text-align: center; }}
    footer .brand {{ font-family: 'Cormorant Garamond', serif; font-size: 1.5rem; color: var(--creme); margin-bottom: 10px; }}
    footer .brand span {{ color: var(--or); }}
    footer p {{ color: var(--gris); font-size: 0.9rem; margin-bottom: 6px; }}
    footer a {{ color: var(--or-clair); text-decoration: none; }}
    footer .maj {{ margin-top: 18px; font-size: 0.76rem; color: var(--gris); }}

    @media (max-width: 700px) {{
        .nav-links {{ display: none; }}
        section {{ padding: 60px 0; }}
        .equip-grid {{ grid-template-columns: 1fr; }}
    }}
{cart_css}
{exemples_css}
{avis_css}

    /* Téléphone (iPhone 17) : champs à 16 px (sinon Safari zoome tout seul), textes et zones à toucher plus grands */
    @media (max-width: 700px) {{
        #cart-form input, #cart-form select, #cart-form textarea {{ font-size: 16px; }}
        .ia-badge, .anim-encart .ae-badge {{ font-size: 0.72rem; letter-spacing: 0.1em; }}
        .loc-chip {{ min-height: 40px; font-size: 0.82rem; }} .loc-chip .loc-n {{ font-size: 0.76rem; }}
        .ex-btn {{ min-height: 42px; font-size: 0.8rem !important; }} .ia-cta {{ padding: 10px 0; margin-top: 6px; }}
    }}
</style>
</head>
<body>

<nav>
    <div class="wrap">
        <a href="index.html" class="logo">Alexis <span>Événementiel</span></a>
        <div class="nav-links">
            <a href="index.html#prestations">Prestations</a>
            <a href="animations.html">Animations</a>
            <a href="catalogue.html">Catalogue</a>
            <a href="index.html#realisations">Réalisations</a>
            <a href="index.html#contact">Contact</a>
        </div>
    </div>
</nav>

<header class="hero">
    <div class="wrap">
        <div class="eyebrow">Packs · Prestations · Location</div>
        <h1>Le <span class="italic">catalogue</span></h1>
        <p>Formules clés en main, prestations à la carte et location de matériel professionnel.</p>
    </div>
</header>

<nav class="sticky-sub">
    <div class="wrap">
        <a href="#packs">Nos formules</a>
        <a href="#prestations">Prestations</a>
        <a href="#location">Location</a>
    </div>
</nav>

<section id="packs">
    <div class="wrap">
        <div class="section-head">
            <div class="num">01</div>
            <h2>Nos <span class="italic">formules</span></h2>
            <p>Des packs clés en main, du cocktail à la soirée complète.</p>
        </div>
        {packs}
    </div>
</section>

<section id="prestations">
    <div class="wrap">
        <div class="section-head">
            <div class="num">02</div>
            <h2>Prestations</h2>
            <p>À la carte, pour composer votre événement sur-mesure.</p>
        </div>
        {prestations}
    </div>
</section>

<section id="location">
    <div class="wrap">
        <div class="section-head">
            <div class="num">03</div>
            <h2>Location de <span class="italic">matériel</span></h2>
            <p>Notre parc son, lumière et vidéo, à louer pour vos propres événements. Tarif à la journée ou au week-end selon le matériel — contactez-nous. Montage / installation possible en option, sur devis, pour tout le matériel en location.</p>
        </div>
        {equipements}
    </div>
</section>

{avis_section}

<footer>
    <div class="wrap">
        <div class="brand">Alexis<span>.</span> Événementiel</div>
        <p>Albi & Tarn (81) — déplacements jusqu'à 200 km</p>
        <p><a href="tel:0618855892">06 18 85 58 92</a> · <a href="mailto:contact@alexisevenementiel.fr">contact@alexisevenementiel.fr</a></p>
        <p class="maj">Catalogue mis à jour le {maj} · TVA non applicable, art. 293 B du CGI</p>
        <p class="visit-counter" style="margin-top:10px; font-size:0.76rem; color:var(--gris); letter-spacing:0.05em;"><span id="vc-val">…</span> visites depuis juin 2026</p>
        <script>
        (function(){{
            fetch('https://abacus.jasoncameron.dev/hit/alexis-evenementiel/visites-site')
                .then(function(r){{ return r.json(); }})
                .then(function(d){{ var el = document.getElementById('vc-val'); if (el && d && typeof d.value === 'number') {{ el.textContent = d.value.toLocaleString('fr-FR'); }} }})
                .catch(function(){{ var p = document.querySelector('.visit-counter'); if (p) {{ p.style.display = 'none'; }} }});
        }})();
        </script>
    </div>
</footer>

{cart_html}
<script>
{cart_js}
</script>

</body>
</html>"""


# ── Panier / demande de devis (blocs injectés tels quels via .format) ─────────
CART_CSS = """
    .add-cart{ margin-top:16px; width:100%; background:transparent; color:var(--or-clair);
        border:1px solid var(--or-sombre); border-radius:4px; padding:10px 14px; font-family:'Jost',sans-serif;
        font-size:0.78rem; letter-spacing:0.1em; text-transform:uppercase; cursor:pointer; transition:all .25s; }
    .add-cart:hover{ background:var(--or); color:var(--noir); border-color:var(--or); }
    .add-cart.added{ background:var(--or-sombre); color:var(--creme); border-color:var(--or-sombre); }
    .equip-card .add-cart{ margin:auto 20px 20px; width:calc(100% - 40px); }
    #cart-fab{ position:fixed; bottom:24px; right:24px; z-index:200; background:var(--or); color:var(--noir);
        border:none; border-radius:50px; padding:14px 22px; font-family:'Jost',sans-serif; font-size:0.85rem;
        font-weight:500; letter-spacing:0.06em; cursor:pointer; box-shadow:0 8px 30px rgba(0,0,0,.45);
        display:flex; align-items:center; gap:8px; }
    #cart-fab .count{ background:var(--noir); color:var(--or-clair); border-radius:50px; min-width:22px; height:22px;
        display:inline-flex; align-items:center; justify-content:center; font-size:0.78rem; padding:0 6px; }
    #cart-fab .count.hide{ display:none; }
    #cart-overlay{ position:fixed; inset:0; background:rgba(0,0,0,.6); z-index:300; opacity:0; pointer-events:none; transition:opacity .3s; }
    #cart-overlay.open{ opacity:1; pointer-events:auto; }
    #cart-panel{ position:fixed; top:0; right:0; bottom:0; width:min(440px,100%); background:var(--noir-2);
        border-left:1px solid var(--line); z-index:301; transform:translateX(100%); transition:transform .3s ease;
        display:flex; flex-direction:column; }
    #cart-panel.open{ transform:translateX(0); }
    #cart-panel .ch{ padding:20px 24px; border-bottom:1px solid var(--line); display:flex; justify-content:space-between; align-items:center; }
    #cart-panel .ch h3{ font-size:1.45rem; color:var(--creme); }
    #cart-panel .ch button{ background:none; border:none; color:var(--gris-clair); font-size:1.7rem; cursor:pointer; line-height:1; }
    #cart-form{ display:flex; flex-direction:column; flex:1; min-height:0; }
    #cart-scroll{ flex:1; overflow-y:auto; padding:6px 24px 12px; }
    .brief-grp{ margin-bottom:4px; }
    .brief-lbl{ font-size:0.72rem; letter-spacing:0.14em; text-transform:uppercase; color:var(--or);
        margin:16px 0 11px; padding-top:13px; border-top:1px solid var(--line); }
    .brief-grp:first-child .brief-lbl{ border-top:none; padding-top:2px; margin-top:2px; }
    .brief-lbl span{ color:var(--gris); text-transform:none; letter-spacing:0.01em; font-size:0.82em; font-style:italic; }
    .cart-empty{ color:var(--gris); text-align:center; padding:26px 10px; font-size:0.88rem; line-height:1.6; }
    .ci{ padding:12px 0; border-bottom:1px solid var(--line); }
    .ci-nom{ font-size:0.95rem; color:var(--creme); }
    .ci-line{ font-size:0.8rem; color:var(--or-clair); margin-top:2px; }
    .ci-ctrl{ display:flex; align-items:center; gap:8px; margin-top:8px; }
    .ci-ctrl button{ width:26px; height:26px; border:1px solid var(--line); background:transparent; color:var(--creme); border-radius:4px; cursor:pointer; font-size:1rem; }
    .ci-qty{ min-width:22px; text-align:center; font-size:0.85rem; }
    .ci-del{ background:none; border:none; color:var(--gris); cursor:pointer; font-size:0.76rem; text-decoration:underline; margin-top:8px; display:inline-block; }
    .ci-opt{ display:flex; align-items:center; gap:8px; margin-top:8px; }
    .ci-opt > span{ font-size:0.64rem; color:var(--gris); letter-spacing:0.06em; text-transform:uppercase; white-space:nowrap; }
    .ci-opt select{ margin:0 !important; flex:1; padding:7px 10px; font-size:0.8rem; }
    .ci.ci-auto{ opacity:0.92; }
    .ci-note{ font-size:0.72rem; color:var(--gris); font-style:italic; margin-top:2px; }
    .ci-note b{ color:var(--or-clair); font-style:normal; }
    .cart-total{ display:flex; justify-content:space-between; font-size:1.02rem; color:var(--creme); margin:14px 0 4px; }
    .cart-total b{ font-family:'Cormorant Garamond',serif; color:var(--or-clair); font-size:1.3rem; }
    .cart-note{ font-size:0.72rem; color:var(--gris); }
    #cart-scroll input, #cart-scroll select, #cart-scroll textarea{ width:100%; background:var(--noir-3);
        border:1px solid var(--line); border-radius:4px; padding:10px 12px; color:var(--creme);
        font-family:'Jost',sans-serif; font-size:0.85rem; margin-bottom:8px; }
    #cart-scroll input[type=checkbox], #cart-scroll input[type=radio]{ width:auto; margin:0; }
    .row2{ display:grid; grid-template-columns:1fr 1fr; gap:10px; }
    .fld{ display:flex; flex-direction:column; gap:3px; }
    .fld > span{ font-size:0.66rem; color:var(--gris); letter-spacing:0.05em; text-transform:uppercase; }
    .sub-q{ font-size:0.83rem; color:var(--gris-clair); margin:6px 0 8px; }
    .opt-row{ display:flex; flex-wrap:wrap; gap:8px 16px; margin-bottom:6px; }
    .chk{ display:inline-flex; align-items:center; gap:6px; font-size:0.83rem; color:var(--gris-clair); cursor:pointer; }
    #cart-foot{ border-top:1px solid var(--line); padding:14px 24px 20px; }
    #cart-foot button[type=submit]{ background:var(--or); color:var(--noir); border:none; border-radius:4px; width:100%; padding:14px;
        font-family:'Jost',sans-serif; font-size:0.82rem; letter-spacing:0.1em; text-transform:uppercase; cursor:pointer; font-weight:500; }
    #cart-msg{ font-size:0.85rem; text-align:center; padding:8px 0 0; }
"""

CART_HTML = """
<button id="cart-fab" onclick="AECart.open()" aria-label="Demander un devis">
  &#128722; Demander un devis <span class="count hide" id="cart-count">0</span>
</button>
<div id="cart-overlay" onclick="AECart.close()"></div>
<aside id="cart-panel" aria-label="Demande de devis">
  <div class="ch"><h3>Ma demande de devis</h3><button type="button" onclick="AECart.close()" aria-label="Fermer">&times;</button></div>
  <form id="cart-form" onsubmit="return AECart.submit(event)">
    <div id="cart-scroll">

      <div class="brief-grp">
        <div class="brief-lbl">Ma sélection</div>
        <div id="cart-items"></div>
        <div class="cart-total"><span>Estimation à la carte</span><b id="cart-subtotal">0 &euro;</b></div>
        <div class="cart-note">Montant indicatif — vous recevrez un <strong>prix pack personnalisé</strong> adapté à votre événement.</div>
      </div>

      <div class="brief-grp">
        <div class="brief-lbl">Votre événement <span>— quelques infos, on affine ensemble</span></div>
        <select name="occasion">
          <option value="">Type d'occasion (facultatif)…</option>
          <option>Mariage</option><option>Anniversaire</option><option>Soirée d'entreprise</option>
          <option>Association / comité des fêtes</option><option>Bar / restaurant</option><option>Autre</option>
        </select>
        <div class="row2">
          <label class="fld"><span>Date (si connue)</span><input name="date" type="date"></label>
          <label class="fld"><span>Nombre de personnes</span>
            <select name="pers"><option value="">—</option><option>Moins de 50</option><option>50 à 100</option><option>100 à 200</option><option>200 à 300</option><option>Plus de 300</option></select>
          </label>
        </div>
        <div class="row2">
          <label class="fld"><span>Début (approx.)</span><input name="debut" type="time"></label>
          <label class="fld"><span>Fin (approx.)</span><input name="fin" type="time"></label>
        </div>
        <input name="lieu" placeholder="Lieu / ville de l'événement">
      </div>

      <div class="brief-grp">
        <div class="brief-lbl">Vos besoins</div>
        <div class="sub-q">Quelles prestations vous intéressent ?</div>
        <div class="opt-row">
          <label class="chk"><input type="checkbox" name="presta" value="DJ / Animateur"> DJ / Animateur</label>
          <label class="chk"><input type="checkbox" name="presta" value="Photographe"> Photographe</label>
          <label class="chk"><input type="checkbox" name="presta" value="Photobooth"> Photobooth</label>
          <label class="chk"><input type="checkbox" name="presta" value="Sonorisation"> Sonorisation</label>
          <label class="chk"><input type="checkbox" name="presta" value="Éclairage"> Éclairage</label>
          <label class="chk"><input type="checkbox" name="presta" value="Autre"> Autre</label>
        </div>
        <div class="sub-q">Sonorisation déjà sur place&nbsp;?</div>
        <div class="opt-row">
          <label class="chk"><input type="radio" name="son" value="Oui, déjà fournie"> Oui, déjà là</label>
          <label class="chk"><input type="radio" name="son" value="Non, à prévoir"> Non, à prévoir</label>
        </div>
        <div class="sub-q">Éclairage déjà sur place&nbsp;?</div>
        <div class="opt-row">
          <label class="chk"><input type="radio" name="eclairage" value="Oui, déjà fourni"> Oui, déjà là</label>
          <label class="chk"><input type="radio" name="eclairage" value="Non, à prévoir"> Non, à prévoir</label>
        </div>
      </div>

      <div class="brief-grp">
        <div class="brief-lbl">Vos coordonnées</div>
        <div class="row2"><input name="prenom" placeholder="Prénom *" required><input name="nom" placeholder="Nom"></div>
        <div class="row2"><input name="email" type="email" placeholder="Email *" required><input name="tel" placeholder="Téléphone"></div>
        <textarea name="message" rows="2" placeholder="Un mot sur votre projet (optionnel)"></textarea>
        <input name="site_web" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0">
      </div>

    </div>
    <div id="cart-foot">
      <button type="submit">Envoyer ma demande de devis</button>
      <div id="cart-msg"></div>
    </div>
  </form>
</aside>
"""

CART_JS = """
(function(){
  var KEY='ae_cart_v1';
  var DEVIS_ENDPOINT='https://script.google.com/macros/s/AKfycbzC2G6LHNy4zeqM7w4W_4212TwFeh3qh0yNW50UFIBcAlqycD-LlPQjBCnKGXWyHGd8/exec';   // application Web Google Apps Script (google-apps-script/demandes-devis) ; vide = repli mailto
  var reqId='', openedAt=0;
  var CONTACT='contact@alexisevenementiel.fr';
  // Jeux d'options du panier (sélecteur par article). Impressions : imprimante + consommables INCLUS dans ces tarifs.
  var OPTSETS={
    impr:{titre:'Impressions', items:[{v:'',lbl:'Sans impression',prix:0},{v:'100',lbl:'100 impressions',prix:50},{v:'200',lbl:'200 impressions',prix:100},{v:'400',lbl:'Illimité (400 photos 15x10)',prix:150}]},
    conso:{titre:'Consommables', items:[{v:'',lbl:'Sans consommable',prix:0},{v:'800',lbl:'Carton 800 photos (15x10)',prix:150},{v:'1600',lbl:'2 cartons (1600 photos)',prix:300},{v:'2400',lbl:'3 cartons (2400 photos)',prix:450}]},
    paires:{titre:'Paires en plus (+7 \\u20ac/paire)', items:[{v:'',lbl:'Aucune (3 paires incluses)',prix:0},{v:'1',lbl:'+1 paire',prix:7},{v:'2',lbl:'+2 paires',prix:14},{v:'3',lbl:'+3 paires',prix:21},{v:'5',lbl:'+5 paires',prix:35},{v:'10',lbl:'+10 paires',prix:70}]}
  };
  function optItems(k){ return (OPTSETS[k]||{}).items||[]; }
  function optTitre(k){ return (OPTSETS[k]||{}).titre||'Option'; }
  function optPrix(k,v){ var it=optItems(k); for(var i=0;i<it.length;i++){ if(it[i].v===v) return it[i].prix; } return 0; }
  function optLbl(k,v){ var it=optItems(k); for(var i=0;i<it.length;i++){ if(it[i].v===v) return it[i].lbl; } return ''; }
  var cart=[]; try{ cart=JSON.parse(localStorage.getItem(KEY))||[]; }catch(e){ cart=[]; }
  function save(){ try{ localStorage.setItem(KEY, JSON.stringify(cart)); }catch(e){} }
  function fmt(n){ n=Math.round(n*100)/100; return (n%1===0? n.toFixed(0): n.toFixed(2).replace('.',',')) + ' \\u20ac'; }
  function esc(s){ return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
  function palierPrice(p, q){ if(!p||!p.length) return 0; var b=null;
    for(var i=0;i<p.length;i++){ if(p[i].qte<=q && (b===null||p[i].qte>b.qte)) b=p[i]; }
    if(!b){ b=p[0]; for(var j=0;j<p.length;j++){ if(p[j].qte<b.qte) b=p[j]; } }
    return b.prix_forfait||0; }
  function lineTotal(it){ if(it.kind==='devis') return null;
    var base = (it.kind==='tranches') ? palierPrice(it.paliers, it.qty)
             : (it.kind==='unitaire') ? (it.prix||0)*it.qty
             : (it.prix||0);
    if(it.opt && it.optv) base += optPrix(it.opt, it.optv);
    return base; }
  function count(){ var c=0; cart.forEach(function(it){ c+=it.qty; }); return c; }
  function find(k){ for(var i=0;i<cart.length;i++){ if(cart[i].key===k) return cart[i]; } return null; }
  function add(btn){ var d=btn.dataset, key=d.type+':'+d.id, it=find(key), max=parseInt(d.max)||1;
    if(it){ if(it.qty<max) it.qty++; }
    else{ var pal=null; if(d.paliers){ try{ pal=JSON.parse(d.paliers); }catch(e){} }
      cart.push({key:key,type:d.type,id:d.id,nom:d.nom,kind:d.kind,prix:parseFloat(d.prix)||0,paliers:pal,max:max,unite:d.unite||'unité',qty:1,opt:(d.opt||''),optv:''}); }
    save(); render(); pulse(btn); }
  function pulse(btn){ btn.classList.add('added'); var t=btn.textContent; btn.textContent='\\u2713 Ajouté';
    setTimeout(function(){ btn.classList.remove('added'); btn.textContent='+ Ajouter au devis'; }, 1100); }
  function q(k,d){ var it=find(k); if(!it) return; it.qty+=d; if(it.qty<1) it.qty=1; if(it.qty>it.max) it.qty=it.max; save(); render(); }
  function del(k){ cart=cart.filter(function(it){ return it.key!==k; }); save(); render(); }
  function setOpt(k,v){ var it=find(k); if(it){ it.optv=v; save(); render(); } }
  function render(){ var w=document.getElementById('cart-items'); if(!w) return;
    var badge=document.getElementById('cart-count'); if(badge){ badge.textContent=count(); badge.classList.toggle('hide', count()===0); }
    if(cart.length===0){ w.innerHTML='<div class=\"cart-empty\">Aucun matériel ajouté pour l\\'instant.<br>Ajoutez des packs, prestations ou du matériel — ou décrivez simplement votre besoin ci-dessous.</div>';
      var st=document.getElementById('cart-subtotal'); if(st) st.textContent='0 \\u20ac'; return; }
    var html='', sub=0;
    cart.forEach(function(it){ var lt=lineTotal(it), ctrl='', opt='';
      if(it.kind==='tranches'||it.kind==='unitaire'){ ctrl='<div class=\"ci-ctrl\"><button onclick=\"AECart.q(\\''+it.key+'\\',-1)\">\\u2212</button><span class=\"ci-qty\">'+it.qty+'</span><button onclick=\"AECart.q(\\''+it.key+'\\',1)\">+</button></div>'; }
      if(it.opt){ var _its=optItems(it.opt); opt='<div class=\"ci-opt\"><span>'+esc(optTitre(it.opt))+'</span><select onchange=\"AECart.setOpt(\\''+it.key+'\\',this.value)\">';
        for(var k=0;k<_its.length;k++){ var o=_its[k]; opt+='<option value=\"'+o.v+'\"'+(o.v===it.optv?' selected':'')+'>'+esc(o.lbl)+(o.prix?(' (+'+o.prix+' \\u20ac)'):'')+'</option>'; }
        opt+='</select></div>'; }
      var txt=(lt===null)?'Sur devis':fmt(lt)+((it.qty>1&&it.kind==='unitaire')?' ('+it.qty+'\\u00d7)':''); if(lt!==null) sub+=lt;
      html+='<div class=\"ci\"><div class=\"ci-nom\">'+esc(it.nom)+'</div><div class=\"ci-line\">'+txt+'</div>'+opt+ctrl+'<button class=\"ci-del\" onclick=\"AECart.del(\\''+it.key+'\\')\">Retirer</button></div>'; });
    w.innerHTML=html; document.getElementById('cart-subtotal').textContent=fmt(sub); }
  function open(){ document.getElementById('cart-overlay').classList.add('open'); document.getElementById('cart-panel').classList.add('open'); openedAt=openedAt||Date.now(); render(); }
  function close(){ document.getElementById('cart-overlay').classList.remove('open'); document.getElementById('cart-panel').classList.remove('open'); }
  function cartLines(){ if(cart.length===0) return '(aucun matériel sélectionné — à définir ensemble)';
    var l=[], sub=0; cart.forEach(function(it){ var lt=lineTotal(it), p=(lt===null)?'sur devis':fmt(lt); if(lt!==null) sub+=lt;
      var nom=it.nom; if(it.opt&&it.optv){ var ol=optLbl(it.opt,it.optv); nom+=(ol.charAt(0)==='+'?' ':' + ')+ol; } l.push('- '+nom+' x'+it.qty+' : '+p); });
    l.push('Estimation à la carte : '+fmt(sub)+' (prix pack à définir)'); return l.join('\\n'); }
  function cartSub(){ var s=0; cart.forEach(function(it){ var lt=lineTotal(it); if(lt!==null) s+=lt; }); return Math.round(s*100)/100; }
  function briefText(d){ var L=[];
    L.push('=== ÉVÉNEMENT ===');
    if(d.occasion) L.push('Occasion : '+d.occasion);
    if(d.date) L.push('Date : '+d.date);
    if(d.debut||d.fin) L.push('Horaires : '+(d.debut||'?')+' \\u2192 '+(d.fin||'?'));
    if(d.lieu) L.push('Lieu : '+d.lieu);
    if(d.pers) L.push('Nombre de personnes : '+d.pers);
    L.push(''); L.push('=== BESOINS ===');
    L.push('Prestations souhaitées : '+(d.prestations.length?d.prestations.join(', '):'à définir'));
    if(d.son) L.push('Sonorisation sur place : '+d.son);
    if(d.eclairage) L.push('Éclairage sur place : '+d.eclairage);
    L.push(''); L.push('=== SÉLECTION ==='); L.push(cartLines());
    return L.join('\\n'); }
  function msg(t,err){ var m=document.getElementById('cart-msg'); if(m){ m.textContent=t; m.style.color=err?'#e88':'var(--or-clair)'; } }
  function submit(ev){ ev.preventDefault();
    var f=ev.target;
    var g=function(n){ var el=f.querySelector('[name=\"'+n+'\"]'); return el?(''+el.value).trim():''; };
    var checks=function(n){ var out=[], els=f.querySelectorAll('[name=\"'+n+'\"]:checked'); for(var i=0;i<els.length;i++) out.push(els[i].value); return out; };
    var rad=function(n){ var el=f.querySelector('[name=\"'+n+'\"]:checked'); return el?el.value:''; };
    var d={ occasion:g('occasion'), date:g('date'), debut:g('debut'), fin:g('fin'), lieu:g('lieu'), pers:g('pers'),
      prestations:checks('presta'), son:rad('son'), eclairage:rad('eclairage'),
      prenom:g('prenom'), nom:g('nom'), email:g('email'), tel:g('tel'), message:g('message') };
    var brief=briefText(d);
    var b=f.querySelector('button[type=submit]'); b.disabled=true; b.textContent='Envoi…';
    var done=function(ok, err){ b.disabled=false; b.textContent='Envoyer ma demande de devis';
      if(ok){ cart=[]; save(); render(); f.reset(); reqId=''; msg('Demande envoyée. Nous revenons vers vous avec une proposition de prix pack.', false); }
      else{ msg(err||('Échec de l\\'envoi. Réessayez ou écrivez à '+CONTACT), true); } };
    var viaMail=function(){
      var body='Bonjour,\\n\\nVoici ma demande de devis :\\n\\n'+brief+'\\n\\n=== CONTACT ===\\n'+d.prenom+' '+d.nom+'\\nEmail : '+d.email+'\\nTéléphone : '+d.tel+(d.message?('\\nMessage : '+d.message):'')+'\\n';
      window.location.href='mailto:'+CONTACT+'?subject='+encodeURIComponent('Demande de devis — '+d.prenom+' '+d.nom)+'&body='+encodeURIComponent(body);
      setTimeout(function(){ done(true); }, 500); };
    if(DEVIS_ENDPOINT){
      if(!reqId) reqId=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
      var payload=Object.assign({}, d, {id:reqId, prestations:d.prestations.join(', '), selection:cartLines(), estimation:cartSub(), site_web:g('site_web'), delai:openedAt?(Date.now()-openedAt):0});
      // text/plain : requête « simple » sans pré-vérification CORS, ce qu'exige Google Apps Script
      fetch(DEVIS_ENDPOINT,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'}, body:JSON.stringify(payload)})
        .then(function(r){ return r.json(); })
        .then(function(j){ if(j&&j.ok) done(true); else done(false, j&&j.error?j.error:''); })
        .catch(function(){ viaMail(); });   // service injoignable : repli sur l'e-mail
    } else { viaMail(); }
    return false; }
  document.addEventListener('click', function(e){ var b=e.target.closest?e.target.closest('.add-cart'):null; if(b) add(b); });
  window.AECart={ open:open, close:close, q:q, del:del, submit:submit, setOpt:setOpt };
  function maybeAutoOpen(){ var h=(location.hash||'').toLowerCase(); if(h.indexOf('devis')>=0||h.indexOf('demande')>=0) open(); }
  window.addEventListener('hashchange', maybeAutoOpen);
  // Rattrapage : un article ajouté au panier AVANT l'ajout d'une option ne porte
  // pas encore d'option — on la récupère depuis le bouton correspondant du catalogue.
  function migrateOpts(){ var changed=false;
    cart.forEach(function(it){ if(it.opt===undefined || it.opt===null){
      var b=document.querySelector('.add-cart[data-id=\"'+it.id+'\"]');
      it.opt=(b && b.getAttribute('data-opt'))||''; if(it.optv===undefined) it.optv='';
      delete it.hasImpr; delete it.impr; changed=true; } });
    if(changed) save(); }
  function init(){ migrateOpts(); render(); maybeAutoOpen(); }
  if(document.readyState!=='loading') init(); else document.addEventListener('DOMContentLoaded', init);
})();
"""


if __name__ == "__main__":
    base = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(".")
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("catalogue.html")
    generate(base, out)
