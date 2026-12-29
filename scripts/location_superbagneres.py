#!/usr/bin/env python3
"""Génère docs/location-superbagneres/index.html à partir de l'agenda Google « Superbagnères ».

L'adresse secrète iCal de l'agenda est lue dans la variable d'environnement SUPERBAGNERES_ICS
(secret GitHub). Seules les dates des séjours (événements « journée entière ») sont publiées :
aucun nom, numéro ni description ne sort de l'agenda. Un titre qui se termine par « ? » = option (réservé, en attente de confirmation).
"""
import calendar, datetime as dt, os, re, sys, urllib.request

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs') + '/'
OUT = D + 'location-superbagneres/'
MOIS = ['', 'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août',
        'Septembre', 'Octobre', 'Novembre', 'Décembre']
NB_MOIS = 12


def lire_ics(url):
    if url.startswith('file://') or os.path.exists(url):
        return open(url.replace('file://', ''), encoding='utf-8').read()
    req = urllib.request.Request(url, headers={'User-Agent': 'alexisevenementiel-dispos'})
    return urllib.request.urlopen(req, timeout=30).read().decode('utf-8')


def sejours(ics):
    """Renvoie [(début, fin_exclue, option)] des événements journée entière."""
    ics = re.sub(r'\r?\n[ \t]', '', ics)  # dépliage des lignes
    res = []
    for bloc in re.findall(r'BEGIN:VEVENT(.*?)END:VEVENT', ics, re.S):
        champs = {}
        for ligne in bloc.strip().splitlines():
            if ':' in ligne:
                k, v = ligne.split(':', 1)
                champs.setdefault(k.split(';')[0].upper(), (k, v.strip()))
        if champs.get('STATUS', ('', ''))[1].upper() == 'CANCELLED':
            continue
        ds, de = champs.get('DTSTART'), champs.get('DTEND')
        if not ds or not de or 'VALUE=DATE' not in ds[0].upper() or len(ds[1]) != 8:
            continue  # créneaux horaires (rappels, appels…) ignorés
        a = dt.datetime.strptime(ds[1], '%Y%m%d').date()
        b = dt.datetime.strptime(de[1][:8], '%Y%m%d').date()
        titre = champs.get('SUMMARY', ('', ''))[1].replace('\\', '').strip()
        res.append((a, b, titre.endswith('?')))
    return res


url = os.environ.get('SUPERBAGNERES_ICS')
if not url:
    sys.exit('SUPERBAGNERES_ICS manquant')
B, O = set(), set()
for a, b, opt in sejours(lire_ics(url)):
    d = a
    while d < b:
        (O if opt else B).add(d)
        d += dt.timedelta(1)
O -= B

aujourdhui = dt.date.today()

# Haute saison = saison de ski de Luchon-Superbagnères, de l'ouverture à la fermeture de la
# station, [première nuit, jour de fermeture). À mettre à jour chaque saison.
# 2026-2027 : fermeture annoncée le 29 mars 2027 (sous réserve d'enneigement).
# 2027-2028 : début fixé au 24/12/2027 ; fin provisoire fin mars 2028, à caler sur la fermeture annoncée.
HAUTE = [('2026-12-04', '2027-03-29'), ('2027-12-24', '2028-03-27')]
cal = ''
an, m = aujourdhui.year, aujourdhui.month
for _ in range(NB_MOIS):
    rows = ''
    for w in calendar.Calendar(0).monthdatescalendar(an, m):
        rows += '<tr>'
        for d in w:
            if d.month != m:
                rows += '<td></td>'
                continue
            cls = 'p' if d < aujourdhui else ('b' if d in B else ('o' if d in O else 'f'))
            lab = {'p': 'passé', 'b': 'réservé', 'o': 'en option', 'f': 'libre'}[cls]
            dd = '' if cls == 'p' else f' data-d="{d.isoformat()}"'
            rows += f'<td class="{cls}"{dd} title="{d.day} {MOIS[m].lower()} : {lab}">{d.day}</td>'
        rows += '</tr>'
    cal += (f'<div class="mo"><h3>{MOIS[m]} {an}</h3><table><thead><tr><th>L</th><th>M</th><th>M</th>'
            f'<th>J</th><th>V</th><th>S</th><th>D</th></tr></thead><tbody>{rows}</tbody></table></div>')
    m += 1
    if m == 13:
        an, m = an + 1, 1

desc="Studio 4 personnes skis aux pieds à Luchon-Superbagnères : balcon plein ouest face aux Pyrénées, matériel de ski prêté gracieusement selon disponibilité. De 30 à 60 € la nuit selon la saison, en direct avec le propriétaire."
html=f'''<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Location studio skis aux pieds à Superbagnères — 30 à 60 €/nuit</title>
<meta name="description" content="{desc}">
<meta property="og:title" content="Studio skis aux pieds à Superbagnères — 30 à 60 €/nuit">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="https://alexisevenementiel.fr/location-superbagneres/img/domaine.jpg">
<meta property="og:type" content="website">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&amp;family=Space+Grotesk:wght@500;700&amp;display=swap" rel="stylesheet">
<style>
body{{margin:0;background:#F6F7F9;font-family:Inter,system-ui,sans-serif;color:#14213D;line-height:1.55}}
a{{color:#C2410C}}a:hover{{color:#9A3412}}
h1,h2,h3{{font-family:'Space Grotesk',system-ui,sans-serif}}
img{{display:block;max-width:100%}}
.w{{max-width:1120px;margin:0 auto;padding:64px 24px 0;box-sizing:border-box}}
h2{{margin:0 0 20px;font-size:32px}}
.card{{background:#fff;border-radius:12px;padding:20px}}
.grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}}
.k{{margin:0;font-size:13px;color:#475569}}.v{{margin:2px 0 0;font-size:22px;font-weight:600}}
.btn{{display:inline-block;text-decoration:none;font-weight:600;padding:14px 22px;border-radius:10px}}
.or{{background:#C2410C;color:#fff}}.or:hover{{color:#fff;background:#9A3412}}.wh{{background:#fff;color:#14213D}}
.price{{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}}
.price .card p{{margin:0}}.big{{font-family:'Space Grotesk',sans-serif;font-size:40px;font-weight:700;line-height:1.1;margin:8px 0 4px!important}}
.cals{{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-behavior:smooth;padding-bottom:6px;scrollbar-width:thin}}
.cals .mo{{flex:0 0 calc((100% - 36px)/4);min-width:240px;box-sizing:border-box;scroll-snap-align:start}}
.calnav{{display:flex;justify-content:flex-end;gap:8px;margin:-56px 0 16px}}
.calnav button{{width:44px;height:44px;border-radius:10px;border:1px solid #CBD5E1;background:#fff;color:#14213D;font-size:24px;line-height:1;cursor:pointer}}
.calnav button:disabled{{opacity:.35;cursor:default}}
@media (max-width:700px){{.calnav{{margin:0 0 12px}}}}
.mo{{background:#fff;border-radius:12px;padding:16px}}.mo h3{{margin:0 0 8px;font-size:18px}}
.mo table{{width:100%;border-collapse:separate;border-spacing:3px;text-align:center;font-size:14px}}
.mo th{{font-size:12px;color:#475569;font-weight:500}}
.mo td{{padding:6px 0;border-radius:6px}}
td.f{{background:#E3F4EA;color:#14532D}}td.b{{background:#E5E7EB;color:#6B7280;text-decoration:line-through}}td.o{{background:#FDECC8;color:#7C4A03}}td.p{{color:#CBD5E1}}td.sel{{outline:2px solid #C2410C;outline-offset:-2px}}
#e-pick table{{width:100%;border-collapse:separate;border-spacing:3px;text-align:center;font-size:15px}}#e-pick th{{font-size:12px;color:#475569;font-weight:500}}#e-pick td button{{width:100%;padding:8px 0;border:0;border-radius:6px;font:inherit;cursor:pointer;background:#E3F4EA;color:#14532D}}#e-pick td button.op{{background:#FDECC8;color:#7C4A03}}#e-pick td button:disabled{{background:#F1F5F9;color:#CBD5E1;cursor:default;text-decoration:line-through}}#e-pick td button.on{{background:#C2410C;color:#fff}}#e-pick .hd{{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}}#e-pick .hd button{{width:40px;height:40px;border-radius:10px;border:1px solid #CBD5E1;background:#fff;font-size:20px;cursor:pointer}}
.leg{{display:flex;flex-wrap:wrap;gap:16px;margin:12px 0 0;font-size:14px}}.leg span{{display:inline-flex;align-items:center;gap:6px}}
.leg i{{width:14px;height:14px;border-radius:4px;display:inline-block}}
.gal{{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}}
.gal figure{{margin:0}}.gal img{{width:100%;height:220px;object-fit:cover;border-radius:12px}}.gal figcaption{{margin-top:6px;font-size:13px;color:#475569}}
ul.l{{margin:0;padding:0 0 0 20px;display:flex;flex-direction:column;gap:10px;font-size:16px}}
</style>
</head>
<body>
<header style="position:relative;min-height:560px;display:flex;align-items:flex-end;overflow:hidden;background:#14213D">
<img src="img/domaine.jpg" alt="Le domaine skiable de Superbagnères enneigé face à la chaîne des Pyrénées" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.85">
<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(20,33,61,0) 30%,rgba(20,33,61,.85) 100%)"></div>
<div style="position:relative;width:100%;max-width:1120px;margin:0 auto;padding:48px 24px;box-sizing:border-box;display:flex;flex-wrap:wrap;gap:24px;align-items:flex-end;justify-content:space-between">
<div style="flex:1 1 520px;color:#fff">
<p style="margin:0 0 12px;font-size:14px;font-weight:600;letter-spacing:.08em;text-transform:uppercase">Location saisonnière · Luchon-Superbagnères (31) · 1 800 m</p>
<h1 style="margin:0;font-size:clamp(36px,5vw,60px);line-height:1.05">Skis aux pieds,<br>soleil couchant sur les Pyrénées</h1>
<p style="margin:16px 0 0;font-size:18px;max-width:560px">Studio pour 4 personnes avec balcon plein ouest, casier à skis avec accès direct aux pistes et matériel de ski prêté gracieusement, selon disponibilité.</p>
</div>
<div style="flex:0 1 300px;background:#fff;border-radius:16px;padding:24px;box-sizing:border-box">
<p style="margin:0;font-size:14px;color:#475569">Selon la saison</p>
<p style="margin:4px 0 0;font-family:'Space Grotesk',sans-serif;font-size:40px;font-weight:700;line-height:1.1">30 à 60 € <span style="font-size:20px;font-weight:500">/ nuit</span></p>
<p style="margin:6px 0 0;font-size:14px;color:#14213D">30 € l&#39;été · 40 € en intersaison · 60 € en saison de ski</p>
<p style="margin:4px 0 16px;font-size:14px;color:#475569">En direct avec le propriétaire · sans frais de service</p>
<a href="#estimer" class="btn or" style="display:block;text-align:center">Estimer mon séjour</a>
</div>
</div>
</header>

<section class="w" style="padding-top:40px">
<div class="grid">
<div class="card"><p class="k">Capacité</p><p class="v">4 pers. (jusqu&#39;à 6)</p></div>
<div class="card"><p class="k">Surface</p><p class="v">21,69 m²</p></div>
<div class="card"><p class="k">Balcon</p><p class="v">3,4 m² · ouest</p></div>
<div class="card"><p class="k">Pistes</p><p class="v">Skis aux pieds</p></div>
<div class="card"><p class="k">Matériel de ski</p><p class="v">Prêté gracieusement</p></div>
<div class="card"><p class="k">Arrivée / départ</p><p class="v">12 h / 12 h</p></div>
<div class="card"><p class="k">Séjour minimum</p><p class="v">2 nuits</p></div>
</div>
</section>

<section class="w">
<h2>Tarifs</h2>
<div class="price">
<div class="card"><p class="k">Haute saison</p><p class="big">60 €<span style="font-size:18px;font-weight:500"> / nuit</span></p><p style="font-weight:600">400 € la semaine</p><p class="k" style="margin-top:6px!important">Saison de ski : de l&#39;ouverture à la fermeture de la station (fin mars)</p></div>
<div class="card"><p class="k">Intersaison</p><p class="big">40 €<span style="font-size:18px;font-weight:500"> / nuit</span></p><p style="font-weight:600">260 € la semaine</p><p class="k" style="margin-top:6px!important">Printemps, automne et début d&#39;hiver avant l&#39;ouverture des pistes</p></div>
<div class="card"><p class="k">Été</p><p class="big">30 €<span style="font-size:18px;font-weight:500"> / nuit</span></p><p style="font-weight:600">200 € la semaine</p><p class="k" style="margin-top:6px!important">Juillet et août</p></div>
</div>
<p style="margin:12px 0 0;font-size:14px;color:#475569">Minimum 2 nuits · arrivée et départ à 12 h · couettes et oreillers fournis ; draps, linge de maison et produits ménagers à apporter · ménage à faire avant le départ · non-fumeur · animaux non admis · taxe de séjour en sus.</p>
</section>

<section class="w" id="dispos">
<h2>Disponibilités</h2>
<div class="calnav"><button type="button" id="calprev" aria-label="Mois précédents">‹</button><button type="button" id="calnext" aria-label="Mois suivants">›</button></div>
<div class="cals" id="cals">{cal}</div>
<div class="leg"><span><i style="background:#E3F4EA"></i>Libre</span><span><i style="background:#FDECC8"></i>En option</span><span><i style="background:#E5E7EB"></i>Réservé</span></div>
<p style="margin:8px 0 0;font-size:14px;color:#475569">Calendrier synchronisé automatiquement avec mon agenda. Arrivée et départ à 12 h : le jour d&#39;un départ, le studio est de nouveau libre pour une arrivée. Touchez une date pour préparer votre demande ci-dessous.</p>
</section>

<section class="w" id="estimer">
<h2>Estimer mon séjour</h2>
<p style="margin:0 0 16px;font-size:16px;max-width:760px">Choisissez vos dates (ou touchez deux jours dans le calendrier ci-dessus : l&#39;arrivée puis le départ). Vous obtenez une estimation à m&#39;envoyer par SMS ou par e-mail : je vous confirme ensuite la disponibilité.</p>
<div class="card" style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-end">
<div style="display:flex;flex-direction:column;gap:6px;font-size:14px;color:#475569;flex:1 1 160px">Arrivée<button type="button" id="e-arr" data-v="" style="font:inherit;font-size:16px;padding:10px;border:1px solid #CBD5E1;border-radius:10px;color:#14213D;background:#fff;text-align:left;cursor:pointer;min-height:46px">Choisir</button></div>
<div style="display:flex;flex-direction:column;gap:6px;font-size:14px;color:#475569;flex:1 1 160px">Départ<button type="button" id="e-dep" data-v="" style="font:inherit;font-size:16px;padding:10px;border:1px solid #CBD5E1;border-radius:10px;color:#14213D;background:#fff;text-align:left;cursor:pointer;min-height:46px">Choisir</button></div>
<label style="display:flex;flex-direction:column;gap:6px;font-size:14px;color:#475569;flex:0 1 140px">Personnes<select id="e-pers" style="font:inherit;font-size:16px;padding:10px;border:1px solid #CBD5E1;border-radius:10px;color:#14213D;background:#fff"><option>1</option><option>2</option><option>3</option><option selected>4</option><option value="5">5 (dont enfants)</option><option value="6">6 (dont 2 enfants)</option></select></label>
</div>
<div id="e-pick" class="card" style="margin-top:12px;display:none;max-width:380px"></div>
<div id="e-res" class="card" style="margin-top:12px;display:none" aria-live="polite"></div>
</section>

<section class="w">
<h2>Le plus : du matériel prêté gracieusement</h2>
<p style="margin:0 0 20px;font-size:17px;max-width:760px">Selon disponibilité et contre bons soins, je prête gracieusement le matériel de la famille, du tout-petit à l&#39;adulte : pratique pour compléter votre équipement, essayer la luge avec les enfants ou partir en balade sur la neige.</p>
<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">
<div class="card"><p style="margin:0;font-weight:600;font-size:18px">Skis</p><p style="margin:4px 0 0;color:#475569">9 paires de 67 à 170 cm, des premiers pas (dès 3 ans) à l&#39;adulte</p></div>
<div class="card"><p style="margin:0;font-weight:600;font-size:18px">Chaussures de ski</p><p style="margin:4px 0 0;color:#475569">Du 24 au 44, enfants et adultes</p></div>
<div class="card"><p style="margin:0;font-weight:600;font-size:18px">Casques et bâtons</p><p style="margin:4px 0 0;color:#475569">Casques enfants et adultes, bâtons de 85 à 125 cm</p></div>
<div class="card"><p style="margin:0;font-weight:600;font-size:18px">Luges</p><p style="margin:4px 0 0;color:#475569">3 luges et une trotti-luge pour les enfants</p></div>
<div class="card"><p style="margin:0;font-weight:600;font-size:18px">Randonnée</p><p style="margin:4px 0 0;color:#475569">Bâtons de randonnée pour les balades sur la neige</p></div>
<div class="card"><p style="margin:0;font-weight:600;font-size:18px">Jeux de neige</p><p style="margin:4px 0 0;color:#475569">Pelles pour bonshommes de neige et igloos</p></div>
</div>
<p style="margin:12px 0 0;font-size:14px;color:#475569">Prêt selon disponibilité et contre bons soins : indiquez tailles et pointures en réservant, je vous confirme ce qui ira.</p>
</section>

<section class="w">
<h2>Bon à savoir</h2>
<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">
<div class="card"><p style="margin:0;font-weight:600">Arrivée en toute liberté</p><p style="margin:4px 0 0;color:#475569">Serrure électronique : votre code personnel vous est envoyé avant le séjour, pas de remise de clés.</p></div>
<div class="card"><p style="margin:0;font-weight:600">Livret d&#39;accueil complet</p><p style="margin:4px 0 0;color:#475569">Accès, stationnement, mode d&#39;emploi du studio, astuces : tout vous est envoyé à la réservation.</p></div>
<div class="card"><p style="margin:0;font-weight:600">Forfaits sans file d&#39;attente</p><p style="margin:4px 0 0;color:#475569">Cartes rechargeables en ligne sur le site de la station : vous partez directement sur les pistes.</p></div>
<div class="card"><p style="margin:0;font-weight:600">Soirées au chaud</p><p style="margin:4px 0 0;color:#475569">Service à raclette et machine à crêpes sur place ; thermes de Luchon et Balnéa pour se détendre (prenez vos maillots).</p></div>
<div class="card"><p style="margin:0;font-weight:600">Loi Montagne</p><p style="margin:4px 0 0;color:#475569">Du 1er novembre au 31 mars : pneus hiver 3PMSF, ou chaînes / chaussettes dans le coffre.</p></div>
<div class="card"><p style="margin:0;font-weight:600">Avant de venir</p><p style="margin:4px 0 0;color:#475569">Jetez un œil à l&#39;enneigement sur les <a href="https://luchon.eliberty.fr/fr/webcams" target="_blank" rel="noopener">webcams de la station</a>.</p></div>
</div>
</section>

<section class="w" style="display:flex;flex-wrap:wrap;gap:40px">
<div style="flex:999 1 520px;min-width:0">
<h2>Le studio</h2>
<p style="margin:0 0 16px;font-size:17px">Au pied des pistes de Superbagnères, le studio s&#39;ouvre sur un balcon exposé à l&#39;ouest : le soleil y reste l&#39;après-midi jusqu&#39;au coucher. L&#39;hiver, on profite des derniers rayons en rentrant du ski ; l&#39;été, des longues soirées face aux montagnes.</p>
<ul class="l">
<li><strong>Coin nuit</strong> en retrait du séjour : 2 lits superposés de 90 cm.</li>
<li><strong>Séjour</strong> avec TV, canapé convertible BZ 140 cm, 2 chauffeuses convertibles (2 enfants en plus) et table pour 6.</li>
<li><strong>Cuisine équipée</strong> : plaques, four, micro-ondes, réfrigérateur, hotte, bouilloire, cafetière, grille-pain, machine à crêpes, service à raclette.</li>
<li><strong>Salle de bains</strong> avec baignoire, lavabo, WC et sèche-serviettes.</li>
<li><strong>Entrée</strong> avec meuble à chaussures (8 grands emplacements) et placards.</li>
<li><strong>Balcon de 3,4 m²</strong> plein ouest avec table et 2 chaises.</li>
<li><strong>Casier à skis</strong> privatif au sous-sol avec accès direct sur les pistes.</li>
</ul>
</div>
<figure style="flex:1 1 240px;margin:0;background:#fff;border-radius:16px;padding:20px;box-sizing:border-box;align-self:flex-start">
<img src="img/plan.jpg" alt="Plan du studio : entrée, coin nuit, salle de bain, placard, cuisine-séjour et balcon" style="width:100%;max-width:220px;height:auto;margin:0 auto">
<figcaption style="margin-top:12px;font-size:13px;color:#475569;text-align:center">Plan du studio</figcaption>
</figure>
</section>

<section class="w">
<h2>En images</h2>
<div class="gal">
<figure style="grid-column:1/-1"><img src="img/vue-ete.jpg" alt="Vue panoramique depuis le balcon en été" style="height:320px"><figcaption>La vue depuis le balcon</figcaption></figure>
<figure><img src="img/sejour.jpg" alt="Séjour avec canapé, chauffeuses et baie vitrée"><figcaption>Séjour</figcaption></figure>
<figure><img src="img/cuisine.jpg" alt="Cuisine équipée"><figcaption>Cuisine</figcaption></figure>
<figure><img src="img/coin-nuit.jpg" alt="Coin nuit avec lits superposés"><figcaption>Coin nuit</figcaption></figure>
<figure><img src="img/sdb.jpg" alt="Salle de bains avec baignoire"><figcaption>Salle de bains</figcaption></figure>
<figure><img src="img/entree.jpg" alt="Couloir d&#39;entrée avec rangements"><figcaption>Entrée</figcaption></figure>
<figure><img src="img/pistes.jpg" alt="Piste damée face aux montagnes enneigées"><figcaption>Les pistes en hiver</figcaption></figure>
</div>
</section>

<section class="w" style="display:flex;flex-wrap:wrap;gap:32px;align-items:center">
<div style="flex:999 1 440px;min-width:0">
<h2>Que faire à Superbagnères ?</h2>
<h3 style="margin:0 0 6px;font-size:20px">L&#39;hiver</h3>
<p style="margin:0 0 16px">Ski alpin et ski de fond, raquettes, 28 pistes, piste de luge, école de ski, restaurants, snacks et location de matériel sur place. Après le ski : les thermes de Luchon et le centre Balnéa.</p>
<h3 style="margin:0 0 6px;font-size:20px">L&#39;été</h3>
<p style="margin:0 0 16px">Randonnées et VTT vers les lacs et cascades, parapente, thermes de Luchon accessibles par la télécabine.</p>
<h3 style="margin:0 0 6px;font-size:20px">Accès</h3>
<p style="margin:0">Par la télécabine depuis Bagnères-de-Luchon (8 minutes) ou par la route (environ 25 minutes ; équipements neige obligatoires l&#39;hiver). Parking réservé aux résidents à 3 minutes à pied, badge et laissez-passer fournis. L&#39;Espagne à environ 30 minutes ; Peyragudes et Loudenvielle tout proches.</p>
</div>
<img src="img/randos.jpg" alt="Mosaïque de paysages d&#39;été : lacs, cascades et estives autour de Superbagnères" style="flex:1 1 280px;width:100%;max-width:380px;height:auto;border-radius:16px">
</section>

<section class="w" id="contact" style="padding-bottom:64px">
<div style="background:#14213D;color:#fff;border-radius:20px;padding:40px 32px;display:flex;flex-wrap:wrap;gap:24px;align-items:center;justify-content:space-between">
<div style="flex:1 1 380px">
<h2 style="margin:0 0 8px">Réservez en direct</h2>
<p style="margin:0;font-size:16px;color:#CBD5E1">Alexis, propriétaire · réponse rapide · réservation confirmée à réception d&#39;un acompte</p>
</div>
<div style="display:flex;flex-wrap:wrap;gap:12px">
<a href="tel:+33618855892" class="btn or">06 18 85 58 92</a>
<a href="mailto:alexis.arokiassamy@gmail.com?subject=Location%20studio%20Superbagn%C3%A8res" class="btn wh">alexis.arokiassamy@gmail.com</a>
</div>
</div>
</section>
<script>
(function(){{var c=document.getElementById("cals"),p=document.getElementById("calprev"),n=document.getElementById("calnext");if(!c)return;
function pas(){{var m=c.querySelector(".mo");return m?m.getBoundingClientRect().width+12:300;}}
function maj(){{p.disabled=c.scrollLeft<=2;n.disabled=c.scrollLeft+c.clientWidth>=c.scrollWidth-2;}}
p.onclick=function(){{c.scrollBy({{left:-pas(),behavior:"smooth"}});}};n.onclick=function(){{c.scrollBy({{left:pas(),behavior:"smooth"}});}};
c.addEventListener("scroll",maj,{{passive:true}});window.addEventListener("resize",maj);maj();}})();
</script>
__ESTIM_JS__
</body>
</html>
'''
import json
fin_fenetre = dt.date(an, m, 1) - dt.timedelta(1)
donnees = {'b': sorted(x.isoformat() for x in B if x >= aujourdhui),
           'o': sorted(x.isoformat() for x in O if x >= aujourdhui),
           'haute': HAUTE, 'min': aujourdhui.isoformat(), 'max': fin_fenetre.isoformat()}
html = html.replace('__ESTIM_JS__', open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'location_superbagneres_estimation.js.html'), encoding='utf-8').read().replace('__DATA__', json.dumps(donnees)))
open(OUT+'index.html','w').write(html)
print('ok', len(html))
