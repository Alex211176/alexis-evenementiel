/* 🗂 Tiroirs : un bloc qui a un titre se replie et se rouvre en touchant ce titre. L'état est gardé sur l'appareil, le même d'un événement à l'autre.
     TIROIRS.suit(racine, { cle, bloc, titre, resume })   pose les tiroirs maintenant, puis après chaque nouvel affichage
       cle : nom de l'écran · bloc : sélecteur des blocs · titre : sélecteur du titre, enfant direct du bloc · resume(bloc) : état court montré dans la ligne quand il est fermé (facultatif ; "" = rien ; passe dessous s'il ne tient pas à côté du titre)
       TIROIRS.etat(bloc) : état lu tout seul dans un bloc de réglages (choix allumés, interrupteurs, texte saisi)
       actif() : facultatif ; faux = aucun tiroir (ex. vue client)
   Le contenu n'est ni déplacé ni recréé, seulement caché : rien à changer dans les écrans. data-tir sur un titre : nom fixe, si son texte change. */
window.TIROIRS = window.TIROIRS || (() => {
  const K = "tiroirs", lu = () => { try{ return JSON.parse(localStorage.getItem(K)) || {}; }catch(e){ return {}; } }, garde = (k, f) => { const o = lu(); if(f) o[k] = 1; else delete o[k]; try{ localStorage.setItem(K, JSON.stringify(o)); }catch(e){} };
  const st = document.createElement("style"); st.textContent = `.tir-t{position:relative;cursor:pointer;padding-right:40px!important;min-height:44px;display:flex!important;flex-wrap:wrap;align-items:center;column-gap:.3em;-webkit-user-select:none;user-select:none;touch-action:manipulation}.tir-t::after{content:"▾";position:absolute;right:2px;top:50%;transform:translateY(-50%);width:30px;text-align:center;font:400 22px/1 system-ui,sans-serif;letter-spacing:0;opacity:.75}
    .tir-f>.tir-t{margin-bottom:0!important}.card.tir-f{padding-top:6px;padding-bottom:6px}.tir-f>.tir-t::after{content:"▸"}.tir-f>.tir-t[data-r]::before{content:attr(data-r);order:1;margin-left:auto;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:400 15px/1.35 system-ui,sans-serif;letter-spacing:0;text-transform:none;color:var(--fg,var(--ink))}.tir-f>:not(.tir-t){display:none!important}.tir-t:focus-visible{outline:2px solid currentColor;outline-offset:3px;border-radius:6px}
    .tir-b{display:block;margin:0 0 10px auto;min-height:44px;padding:0 14px;font:inherit;font-size:14px;color:inherit;background:none;border:1px solid var(--line,#8886);border-radius:99px;cursor:pointer}`; document.head.appendChild(st);
  const nom = t => t.dataset.tir || t.textContent.toLowerCase().normalize("NFD").replace(/[^a-z]+/g, " ").trim().slice(0, 40);
  const titreDe = (b, o) => [...b.children].find(x => x.matches(o.titre)), met = (k, v) => { if(k.getAttribute(v[0]) !== v[1]) k.setAttribute(v[0], v[1]); };
  const montre = (b, t, f, o) => { b.classList.toggle("tir-f", f); met(t, ["aria-expanded", String(!f)]); const r = f && o.resume ? o.resume(b) : ""; if(r) met(t, ["data-r", r]); else if(t.hasAttribute("data-r")) t.removeAttribute("data-r"); };
  function pose(racine, o){
    if(o.actif && !o.actif()) return; const F = lu(), vus = {}, L = [];
    racine.querySelectorAll(o.bloc).forEach(b => { const t = titreDe(b, o); if(!t || b.children.length < 2) return; const n = nom(t); vus[n] = (vus[n] || 0) + 1; const k = o.cle + ":" + n + (vus[n] > 1 ? vus[n] : "");
      if(t._tir !== k){ t._tir = k; t.classList.add("tir-t"); t.setAttribute("role", "button"); t.tabIndex = 0; } L.push([b, t, k]); montre(b, t, !!F[k], o); });
    /* un seul bouton pour tout fermer ou tout ouvrir, dès qu'il y a trois tiroirs */
    if(!o.tout) return; let B = racine.querySelector(".tir-b"); const V = L.filter(x => !x[0].hidden); if(V.length < 3){ B && B.remove(); return; }
    if(!B){ B = document.createElement("button"); B.type = "button"; B.className = "tir-b"; } if(V[0][0].previousElementSibling !== B) V[0][0].before(B); const ouvert = V.some(x => !F[x[2]]), txt = ouvert ? "▸ Tout fermer" : "▾ Tout ouvrir"; if(B.textContent !== txt) B.textContent = txt; B._f = () => { L.forEach(x => garde(x[2], ouvert)); pose(racine, o); }; }
  function suit(racine, o){
    const bascule = (t, e) => { e.preventDefault(); e.stopPropagation(); garde(t._tir, !t.parentNode.classList.contains("tir-f")); pose(racine, o); };
    /* un bouton, un champ ou une étoile d'urgence posés dans le titre gardent leur rôle */
    const vise = e => { const t = e.target.closest(".tir-t"), c = e.target.closest("button,a,input,select,textarea,label,.urg"); return t && racine.contains(t) && !(c && t.contains(c)) ? t : null; };
    racine.addEventListener("click", e => { const b = e.target.closest(".tir-b"); if(b && b._f){ e.stopPropagation(); return b._f(); } const t = vise(e); if(t && t._tir.startsWith(o.cle + ":")) bascule(t, e); }, true);
    racine.addEventListener("keydown", e => { if((e.key === "Enter" || e.key === " ") && e.target.classList.contains("tir-t") && e.target._tir.startsWith(o.cle + ":")) bascule(e.target, e); });
    pose(racine, o); new MutationObserver(() => pose(racine, o)).observe(racine, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] }); }
  /* état d'un bloc de réglages, lu dans ce qu'il affiche ; rien de sûr à dire = "" */
  const court = s => { s = s.replace(/\s+/g, " ").trim(); return s.length > 34 ? s.slice(0, 33).trim() + "…" : s; }, nb = (n, un, des) => n ? n + " " + (n > 1 ? des || un + "s" : un) : "";
  const etat = b => { const W = [...b.querySelectorAll("[role=switch]")], C = [...b.querySelectorAll(".chip.on")].map(x => x.textContent.trim()), T = [...b.querySelectorAll("input:not([type]),input[type=text],textarea")];
    if(W.length) return W.every(x => x.disabled) ? "" : W.filter(x => x.getAttribute("aria-checked") === "true").length + " sur " + W.length;
    if(C.length) return C.join(", ").length > 34 && C.length > 1 ? C.length + " choisis" : court(C.join(", "));
    return T.length === 1 && T[0].value.trim() ? court("« " + T[0].value.trim() + " »").replace(/…$/, "… »") : ""; };
  /* un écran qui amène à un endroit rangé dans un tiroir fermé l'ouvre d'abord */
  const ouvre = el => { for(let b = el.closest(".tir-f"); b; b = b.parentNode.closest(".tir-f")){ const t = [...b.children].find(x => x.classList.contains("tir-t")); b.classList.remove("tir-f"); if(t){ garde(t._tir, false); t.setAttribute("aria-expanded", "true"); } } };
  const va = Element.prototype.scrollIntoView; Element.prototype.scrollIntoView = function(...a){ ouvre(this); return va.apply(this, a); };
  return { suit, ouvre, etat, nb };
})();
