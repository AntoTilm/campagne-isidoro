// Les Lames de Tymora — ce qui sert à toutes les pages : sections repliées, recherche, bulles d'aperçu,
// surlignage à l'arrivée, signets, barre du bas, coches, lecture hors ligne. Suite dans confort.js.
// La recherche et les croisements lisent assets/js/passages.js (voir src/index-navigateur.mjs), chargé au premier usage.

// ================================================================ outils communs (aussi pour croiser.js et signets.js)
window.Lames = (function () {
  'use strict';
  var racine = document.body.getAttribute('data-racine') || '';
  var charges = {}, prets = {};

  // Un fichier de données ne se charge qu'une fois ; un échec (réseau coupé) peut être retenté.
  function charger(fichier) {
    if (!charges[fichier]) charges[fichier] = new Promise(function (ok, ko) {
      var s = document.createElement('script');
      s.src = racine + 'assets/js/' + fichier;
      s.onload = function () { ok(); };
      s.onerror = function () { delete charges[fichier]; ko(new Error(fichier)); };
      document.head.appendChild(s);
    });
    return charges[fichier];
  }
  function echapper(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function plier(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/Œ/g, 'OE').toLowerCase(); }
  // Texte réduit à ses mots, séparés et bordés d'une espace : « ␣mot » s'y cherche en début de mot.
  function aplatir(s) { return ' ' + plier(s).replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }

  // Une forme du vocabulaire (« Malakar », « phylactère* », « ~liche ») devient une suite de mots (voir src/contenu/etiquettes.txt).
  function regles(formes) {
    return formes.map(function (f) {
      return f.replace(/^~/, '').split(/[\s'’«»()-]+/).filter(Boolean).map(function (j) {
        return { mot: plier(j.replace(/\*$/, '')), debut: /\*$/.test(j), maj: /^\p{Lu}/u.test(j) };
      });
    }).filter(function (r) { return r.length && r[0].mot; });
  }
  // Où ces formes apparaissent dans un texte : [[début, fin], …]
  function trouver(texte, r) {
    var mots = [], re = /[\p{L}\p{N}]+/gu, m, res = [];
    while ((m = re.exec(texte))) mots.push({ d: m.index, f: m.index + m[0].length, mot: plier(m[0]), maj: /^\p{Lu}/u.test(m[0]) });
    for (var i = 0; i < mots.length; i++) {
      var long = 0;
      for (var n = 0; n < r.length; n++) {
        var regle = r[n], k = 0;
        for (; k < regle.length; k++) {
          var j = regle[k], w = mots[i + k];
          if (!w || (j.maj && !w.maj) || (j.debut ? w.mot.indexOf(j.mot) !== 0 : w.mot !== j.mot)) break;
          if (k && w.d - mots[i + k - 1].f > 3) break;
        }
        if (k === regle.length) long = Math.max(long, k);
      }
      if (long) { res.push([mots[i].d, mots[i + long - 1].f]); i += long - 1; }
    }
    return res;
  }
  // La phrase autour de la première mention, avec toutes les mentions surlignées (HTML)
  function extrait(texte, r, max) {
    var t = trouver(texte, r), d = 0, f = texte.length;
    max = max || 240;
    if (texte.length > max + 40) {
      var debut = t.length ? t[0][0] : 0;
      if (debut > 90) {
        var phrase = Math.max(texte.lastIndexOf('. ', debut), texte.lastIndexOf(' ; ', debut), texte.lastIndexOf(' : ', debut));
        d = debut - phrase < 110 && phrase > 0 ? phrase + 2 : texte.indexOf(' ', debut - 80) + 1;
        while (texte[d] === ' ') d++;
      }
      f = Math.min(texte.length, d + max);
      if (f < texte.length) f = Math.max(texte.lastIndexOf(' ', f), t.length ? t[0][1] : 0);
    }
    var html = d ? '…\u00A0' : '', c = d;
    t.forEach(function (m) {
      if (m[0] < c || m[1] > f) return;
      html += echapper(texte.slice(c, m[0])) + '<mark>' + echapper(texte.slice(m[0], m[1])) + '</mark>'; c = m[1];
    });
    return html + echapper(texte.slice(c, f)) + (f < texte.length ? '\u00A0…' : '');
  }

  // Les passages de la campagne (« campagne ») ou des romans (« romans »), prêts à parcourir.
  function passages(quoi) {
    var romans = quoi === 'romans';
    if (!prets[quoi]) {
      prets[quoi] = (romans ? passages('campagne') : Promise.resolve()).then(function (base) {
        return charger(romans ? 'passages-romans.js' : 'passages.js').then(function () { return preparer(romans ? window.PASSAGES_ROMANS : window.PASSAGES, base); });
      });
      prets[quoi].catch(function () { delete prets[quoi]; });
    }
    return prets[quoi];
  }
  function preparer(D, base) {
    var P = { genres: base ? base.genres : D.genres, familles: base ? base.familles : D.familles, parId: base ? base.parId : {}, synonymes: base ? base.synonymes : D.synonymes, noms: D.noms };
    if (base) P.etiquettes = D.etiquettes.map(function (id) { return base.parId[id] || { id: id, formes: [] }; });
    else P.etiquettes = D.etiquettes.map(function (e) {
      return (P.parId[e[0]] = { id: e[0], famille: e[0].split(':')[0], nom: e[1], phrase: e[2], n: e[3], fiche: e[4], dossier: e[5] ? 'dossiers/' + e[0].replace(':', '-') + '.html' : '', formes: e[6] ? e[6].split('|') : [], long: e[7] || '' });
    });
    var ids = function (l) { return l.map(function (n) { return P.etiquettes[n].id; }); };
    var pages = D.pages.map(function (p) { return { titre: p[0], genre: p[1], etiquettes: ids(p[2]), numero: p[3] }; });
    P.parUrl = {};
    P.sections = D.sections.map(function (s, i) {
      var o = { i: i, url: s[0], page: pages[s[1]], titre: s[2], propres: ids(s[3]), cles: s[4], passages: [], etiquettes: {} };
      o.page.etiquettes.concat(o.propres).forEach(function (e) { o.etiquettes[e] = 1; });
      P.parUrl[o.url] = o;
      return o;
    });
    D.passages.forEach(function (p) {
      var s = P.sections[p[0]], o = { texte: p[1], etiquettes: ids(p[2]) };
      s.passages.push(o);
      o.etiquettes.forEach(function (e) { s.etiquettes[e] = 1; });
    });
    // Qui sert qui, qui est où… (src/contenu/relations.txt) ; la suite dans relations.js
    if (D.relations) P.relations = D.relations.liens.map(function (l) {
      var s = D.relations.sortes[l[0]];
      return { sorte: { cle: s[0], ab: s[1], ba: s[2], double: !!s[3], poids: s[4] }, a: P.etiquettes[l[1]], b: P.etiquettes[l[2]], note: l[3], suppose: !!l[4], source: l[5] || '' };
    });
    if (D.catalogue) P.catalogue = D.catalogue.map(function (c) { return { id: c[0], nom: c[1], detail: c[2], etiquettes: c[3] ? ids(c[3]) : [], url: 'catalogue.html#fiche=' + encodeURIComponent(c[0]) }; });
    if (D.regles) P.regles = D.regles.map(function (x) { return { nom: x[1], vo: x[2], nature: x[3], ou: x[4], mots: x[5], etiquettes: x[6] ? ids(x[6]) : [], url: 'index-regles.html#' + x[0] }; });
    return P;
  }

  // Copier un texte ; renvoie une promesse.
  function copier(texte) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(texte);
    return new Promise(function (ok, ko) {
      var t = document.createElement('textarea'); t.value = texte; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy') ? ok() : ko(); } catch (e) { ko(e); }
      document.body.removeChild(t);
    });
  }
  // Un mot bref en bas de l'écran
  var message = null, minuterie = 0;
  function dire(html, duree) {
    if (!message) { message = document.createElement('div'); message.className = 'message'; message.setAttribute('role', 'status'); document.body.appendChild(message); }
    message.innerHTML = html; message.classList.add('est-visible');
    clearTimeout(minuterie); minuterie = setTimeout(function () { message.classList.remove('est-visible'); }, duree || 4200);
    return message;
  }
  return { racine: racine, charger: charger, echapper: echapper, plier: plier, aplatir: aplatir, regles: regles, trouver: trouver, extrait: extrait, passages: passages, copier: copier, dire: dire };
})();

// ================================================================ passages repliés, impression, onglets, sommaire
(function () {
  'use strict';
  // Un lien vers un passage replié (déroulé d'une séance, section « repli », fiche) — sommaire, recherche,
  // autre page — ouvre d'abord tout ce qui le cache. Les lieux de la carte sont laissés à carte.js.
  function ouvrirAutour(cible) {
    var ouvert = false;
    for (var d = cible.closest('details'); d; d = d.parentElement ? d.parentElement.closest('details') : null) {
      if (!d.open) { d.open = true; ouvert = true; }
    }
    return ouvert;
  }
  Lames.ouvrirAutour = ouvrirAutour;
  function cibleDe(hash) {
    var id = '';
    try { id = decodeURIComponent((hash || '').slice(1)); } catch (e) { /* adresse mal formée */ }
    var c = id && document.getElementById(id);
    return c && !c.matches('li[data-carte]') ? c : null;
  }
  Lames.cibleDe = cibleDe;
  function ouvrirPourCible() {
    var cible = cibleDe(location.hash);
    if (cible && ouvrirAutour(cible)) cible.scrollIntoView();
  }
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a[href^="#"]');
    var cible = a && cibleDe(a.hash);
    if (cible) ouvrirAutour(cible);
  });
  window.addEventListener('hashchange', ouvrirPourCible);
  ouvrirPourCible();

  // Impression : tout ce qui est replié s'imprime déplié, puis reprend son état.
  var replisFermes = [];
  window.addEventListener('beforeprint', function () {
    replisFermes = Array.prototype.filter.call(document.querySelectorAll('details'), function (d) { return !d.open; });
    replisFermes.forEach(function (d) { d.open = true; });
  });
  window.addEventListener('afterprint', function () { replisFermes.forEach(function (d) { d.open = false; }); replisFermes = []; });

  // Sur téléphone, les onglets tiennent sur une ligne qui défile : l'onglet courant est ramené en vue.
  var ongletActif = document.querySelector('.onglets a[aria-current="page"]');
  function montrerOnglet() {
    var rangee = ongletActif.closest('ul');
    if (rangee.scrollWidth > rangee.clientWidth) rangee.scrollLeft = Math.max(0, ongletActif.offsetLeft - 24);
  }
  if (ongletActif) {
    montrerOnglet();
    // les polices embarquées changent la largeur des onglets une fois chargées
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(montrerOnglet);
  }

  var sommaire = document.querySelector('.sommaire details');
  if (sommaire && window.matchMedia('(max-width: 1099px)').matches) sommaire.removeAttribute('open');

  var liens = Array.prototype.slice.call(document.querySelectorAll('.sommaire a'));
  if (liens.length && 'IntersectionObserver' in window) {
    var parId = {};
    liens.forEach(function (a) { parId[decodeURIComponent(a.hash.slice(1))] = a; });
    var titres = document.querySelectorAll('.texte h2[id], .texte h3[id], .page--sommaire h2[id], .page--sommaire h3[id]');
    var obs = new IntersectionObserver(function () {
      var courant = null;
      for (var i = 0; i < titres.length; i++) {
        if (titres[i].offsetParent && titres[i].getBoundingClientRect().top < window.innerHeight * 0.35) courant = titres[i].id;
      }
      liens.forEach(function (a) { a.classList.remove('actif'); });
      if (!courant || !parId[courant]) return;
      var a = parId[courant], boite = a.closest('.sommaire--cote > div');
      a.classList.add('actif');
      if (boite && boite.scrollHeight > boite.clientHeight) boite.scrollTop = a.offsetTop - boite.clientHeight / 2;
    }, { rootMargin: '0px 0px -60% 0px' });
    titres.forEach(function (h) { obs.observe(h); });
  }
})();

// ================================================================ surlignage à l'arrivée
// Quand on suit un lien depuis un dossier, la recherche ou un croisement, la page d'arrivée surligne le nom cherché ;
// une petite barre passe d'une mention à l'autre. Les blocs qui le permettent portent data-surligner (formes, séparées
// par « | ») et data-nom.
(function () {
  'use strict';
  var CLE = 'lames-surligner', barre = null, marques = [], ici = 0;
  function retirer() {
    marques.forEach(function (m) { var p = m.parentNode; if (!p) return; while (m.firstChild) p.insertBefore(m.firstChild, m); p.removeChild(m); p.normalize(); });
    marques = [];
    if (barre) { barre.parentNode.removeChild(barre); barre = null; }
  }
  function aller(n, sansBouger) {
    if (!marques.length) return;
    if (marques[ici]) marques[ici].classList.remove('est-ici');
    ici = (n + marques.length) % marques.length;
    var m = marques[ici];
    m.classList.add('est-ici');
    Lames.ouvrirAutour(m);
    if (!sansBouger) m.scrollIntoView({ block: 'center' });
    barre.querySelector('.surligne__compte').textContent = (ici + 1) + ' sur ' + marques.length;
  }
  function surligner(formes, nom) {
    retirer();
    var main = document.getElementById('contenu'), r = Lames.regles(formes);
    if (!main || !r.length || document.body.classList.contains('page-carte')) return;
    var noeuds = [], w = document.createTreeWalker(main, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        return !n.nodeValue.trim() || n.parentElement.closest('script, style, button, label, svg, nav, .provenance__titre, .sans-surlignage') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      }
    });
    while (w.nextNode()) noeuds.push(w.currentNode);
    noeuds.forEach(function (n) {
      var t = Lames.trouver(n.nodeValue, r);
      for (var i = t.length - 1; i >= 0; i--) {
        var suite = n.splitText(t[i][0]); suite.splitText(t[i][1] - t[i][0]);
        var m = document.createElement('mark'); m.className = 'trouve';
        suite.parentNode.replaceChild(m, suite); m.appendChild(suite); marques.push(m);
      }
    });
    if (!marques.length) return;
    marques.sort(function (a, b) { return a.compareDocumentPosition(b) & 4 ? -1 : 1; });
    barre = document.createElement('div');
    barre.className = 'surligne'; barre.setAttribute('role', 'group'); barre.setAttribute('aria-label', 'Mentions dans la page');
    barre.innerHTML = '<b class="surligne__nom">' + Lames.echapper(nom) + '</b><span class="surligne__compte" role="status"></span>' +
      '<button type="button" aria-label="Mention précédente">‹</button><button type="button" aria-label="Mention suivante">›</button><button type="button" aria-label="Ne plus surligner">×</button>';
    document.body.appendChild(barre);
    var b = barre.querySelectorAll('button');
    b[0].addEventListener('click', function () { aller(ici - 1); });
    b[1].addEventListener('click', function () { aller(ici + 1); });
    b[2].addEventListener('click', retirer);
    // On part de la première mention après l'endroit visé par le lien.
    var cible = Lames.cibleDe(location.hash), premier = 0;
    if (cible) { premier = marques.findIndex(function (m) { return cible.compareDocumentPosition(m) & (4 | 16); }); if (premier < 0) premier = 0; }
    ici = premier;
    aller(premier, true);
    // Si elle tombe hors de l'écran, on y descend ; sinon on laisse la page sur le titre visé.
    requestAnimationFrame(function () { var y = marques[ici] ? marques[ici].getBoundingClientRect().top : 0; if (y < 0 || y > window.innerHeight * 0.75) aller(ici); });
  }
  Lames.surligner = surligner;

  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a[href]');
    var source = a && a.closest('[data-surligner]');
    if (!source || a.classList.contains('etiq') || /(^|\/)(dossiers|catalogue|signets)(\.html|\/)/.test(a.pathname)) return;
    var formes = source.getAttribute('data-surligner').split('|'), nom = source.getAttribute('data-nom') || '';
    if (a.pathname === location.pathname) { setTimeout(function () { surligner(formes, nom); }, 30); return; }
    try { sessionStorage.setItem(CLE, JSON.stringify({ u: a.pathname, f: formes, n: nom, t: Date.now() })); } catch (e) { /* stockage indisponible : pas de surlignage */ }
  }, true);
  try {
    var attente = JSON.parse(sessionStorage.getItem(CLE) || 'null');
    sessionStorage.removeItem(CLE);
    if (attente && attente.u === location.pathname && Date.now() - attente.t < 60000) surligner(attente.f, attente.n);
  } catch (e) { /* stockage indisponible */ }
})();

// ================================================================ recherche
(function () {
  'use strict';
  var champ = document.getElementById('recherche'), boite = document.getElementById('recherche-resultats');
  if (!champ || !boite) return;
  var racine = Lames.racine, h = Lames.echapper, plat = Lames.aplatir;
  var annonce = document.createElement('p');
  annonce.className = 'sr'; annonce.setAttribute('role', 'status');
  boite.parentNode.appendChild(annonce);
  var VIDES = plat('a au aux avec c ce ces cette d dans de des du elle elles en est et fait il ils j je l la le les leur leurs lui m ma mes mon n ne nous on ont ou par pas pour qu que quel quelle quels quelles qui quoi s sa se ses son sont sur t un une vers y comment pourquoi quand combien');
  var PREMIERS = 12;
  var tour = 0, actif = -1, filtre = '', tous = false, avecRomans = false, courante = null;
  try { avecRomans = sessionStorage.getItem('lames-romans') === '1'; } catch (e) { /* stockage indisponible */ }

  // ------------------------------------------------------------ comprendre la demande
  // Chaque mot vient avec ses variantes : pluriel ôté, orthographes proches, fautes de dictée, anglais (src/contenu/mots-cles.txt).
  function analyser(q, P) {
    var reste = plat(q), mots = [];
    if (!P.groupes) P.groupes = P.synonymes.map(function (g) { return g.map(function (m) { return plat(m).trim(); }); });
    P.groupes.forEach(function (g) {
      g.forEach(function (m) {
        if (m.indexOf(' ') > 0 && reste.indexOf(' ' + m + ' ') >= 0) { reste = reste.replace(' ' + m + ' ', ' '); mots.push({ mot: m, variantes: g }); }
      });
    });
    var simples = reste.trim().split(' ').filter(function (m) { return m.length > 1 || /\d/.test(m); });
    var utiles = simples.filter(function (m) { return VIDES.indexOf(' ' + m + ' ') < 0; });
    (utiles.length || mots.length ? utiles : simples).forEach(function (m) { mots.push(motDe(m, P)); });
    return mots;
  }
  function motDe(m, P) {
    var v = [m.length > 4 ? m.replace(/[sx]$/, '') : m];
    P.groupes.forEach(function (g) {
      if (g.some(function (x) { return x === m || (m.length >= 4 && x.indexOf(m) === 0); })) g.forEach(function (x) { if (v.indexOf(x) < 0) v.push(x); });
    });
    return { mot: m, variantes: v };
  }
  function formesDe(mots) {   // pour surligner : « malakar* », « trone de fer »
    var f = [];
    mots.forEach(function (m) { m.variantes.forEach(function (v) { f.push(v.indexOf(' ') > 0 ? v : v + (v.length > 2 ? '*' : '')); }); });
    return f;
  }

  // ------------------------------------------------------------ noter les sections
  function aplatirSections(P) {
    if (P.aplati) return;
    P.sections.forEach(function (s) {
      s.nTitre = plat(s.titre); s.nPage = plat(s.page.titre); s.nCles = s.cles ? plat(s.cles) : '';
      s.nTextes = s.passages.map(function (p) { return plat(p.texte); });
    });
    P.aplati = true;
  }
  function noter(s, mots) {
    var note = 0, vus = 0, parPassage = s.nTextes.map(function () { return 0; });
    mots.forEach(function (m) {
      var titre = 0, page = 0, cles = 0, n = 0;
      m.variantes.forEach(function (v) {
        var w = ' ' + v, i = s.nTitre.indexOf(w);
        if (i >= 0) titre = Math.max(titre, i === 0 ? 13 : 9);
        if (s.nPage.indexOf(w) >= 0) page = 3;
        if (s.nCles.indexOf(w) >= 0) cles = 4;
        s.nTextes.forEach(function (t, k) { if (t.indexOf(w) >= 0) { parPassage[k] |= 1 << vus; n++; } });
      });
      note += titre || page || cles || n ? titre + page + cles + Math.min(5, n) : -1000;
      vus++;
    });
    var mieux = 0, best = -1;
    parPassage.forEach(function (b, k) { var c = 0; while (b) { c += b & 1; b >>= 1; } if (c > mieux) { mieux = c; best = k; } });
    if (mots.length > 1 && mieux === mots.length) note += 8;
    if ((s.page.genre === 'fiche' || s.page.genre === 'carte') && mots.some(function (m) { return m.variantes.some(function (v) { return s.nTitre.indexOf(' ' + v + ' ') === 0; }); })) note += 6;
    return { s: s, note: note, passage: best };
  }
  function classer(P, mots) {
    aplatirSections(P);
    return P.sections.map(function (s) { return noter(s, mots); }).filter(function (r) { return r.note > -1000 * mots.length; })
      .sort(function (a, b) { return b.note - a.note || a.s.i - b.s.i; });
  }

  // ------------------------------------------------------------ mot inconnu : le plus proche de ceux du site
  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return 99;
    var avant = null, ligne = [];
    for (var j = 0; j <= b.length; j++) ligne[j] = j;
    for (var i = 1; i <= a.length; i++) {
      var suite = [i], petit = i;
      for (j = 1; j <= b.length; j++) {
        suite[j] = Math.min(ligne[j] + 1, suite[j - 1] + 1, ligne[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (avant && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) suite[j] = Math.min(suite[j], avant[j - 2] + 1);
        petit = Math.min(petit, suite[j]);
      }
      if (petit > max) return 99;
      avant = ligne; ligne = suite;
    }
    return ligne[b.length];
  }
  function corriger(P, mot) {
    if (mot.length < 4 || /\d/.test(mot)) return '';
    if (!P.lexique) {
      P.lexique = {}; aplatirSections(P);
      P.sections.forEach(function (s) { (s.nTitre + s.nTextes.join('')).split(' ').forEach(function (m) { if (m.length > 3) P.lexique[m] = (P.lexique[m] || 0) + 1; }); });
      P.noms_ = {};
      P.etiquettes.forEach(function (e) { plat(e.nom + ' ' + e.formes.join(' ')).split(' ').forEach(function (m) { if (m.length > 3) P.noms_[m] = 1; }); });
      P.catalogue.concat(P.regles).forEach(function (c) { plat(c.nom + ' ' + (c.vo || '')).split(' ').forEach(function (m) { if (m.length > 3) P.lexique[m] = P.lexique[m] || 1; }); });
    }
    var max = mot.length < 6 ? 1 : mot.length < 9 ? 2 : 3, choix = '', mieux = 99;
    Object.keys(P.lexique).forEach(function (m) {
      var d = distance(mot, m, max);
      if (d > max) return;
      d += (m[0] === mot[0] ? 0 : 0.5) - (P.noms_[m] ? 0.6 : 0) - Math.min(0.3, P.lexique[m] / 200);
      if (d < mieux) { mieux = d; choix = m; }
    });
    return choix;
  }

  // ------------------------------------------------------------ dossiers, objets et sorts, index des noms des romans
  function contient(t, mots) { return mots.every(function (m) { return m.variantes.some(function (v) { return t.indexOf(' ' + v) >= 0; }); }); }
  function chercherEtiquettes(P, mots) {
    var q = ' ' + mots.map(function (m) { return m.variantes[0]; }).join(' ');
    return P.etiquettes.filter(function (e) {
      if (!e.dossier && !e.fiche) return false;
      if (!e.plat) { e.nNom = plat(e.nom); e.plat = e.nNom + plat(e.long + ' ' + e.formes.join(' ')); }
      return contient(e.plat, mots);
    }).map(function (e) { return { e: e, r: (e.nNom === q + ' ' ? 4 : e.nNom.indexOf(q) === 0 ? 3 : contient(e.nNom, mots) ? 2 : 0) + Math.min(1.5, e.n / 60) }; })
      .sort(function (a, b) { return b.r - a.r; }).map(function (x) { return x.e; });
  }
  function chercherObjets(P, mots) {
    return P.catalogue.filter(function (c) { if (!c.plat) c.plat = plat(c.nom); return contient(c.plat, mots); })
      .sort(function (a, b) { return a.plat.length - b.plat.length || a.nom.localeCompare(b.nom, 'fr'); });
  }
  // Index des règles, par nom français ou anglais : le nom exact, puis ceux qui commencent ainsi, puis les plus courts.
  // Un mot peut dire de quoi il s'agit (« domaine soleil », « don vigilance »), s'il en reste un pour le nom.
  function chercherRegles(P, mots) {
    var q = ' ' + mots.map(function (m) { return m.mot; }).join(' ') + ' ', tape = plat(champ.value);
    return P.regles.filter(function (x) {
      if (!x.plat) { x.nNom = plat(x.nom); x.nVo = plat(x.vo); x.plat = x.nNom + x.nVo + plat(x.mots); x.sorte = plat(x.nature); }
      return contient(x.plat, mots) || (mots.length > 1 && contient(x.plat + x.sorte, mots) && mots.some(function (m) { return contient(x.plat, [m]); }));
    }).map(function (x) {
      var rang = function (n, exact) { return n === q || n === tape ? exact : n.indexOf(q.slice(0, -1)) === 0 ? 2 : contient(n, mots) ? 1 : 0; };
      return { x: x, r: Math.max(rang(x.nNom, 4), rang(x.nVo, 3)) };
    }).sort(function (a, b) { return b.r - a.r || a.x.plat.length - b.x.plat.length; }).map(function (y) { y.x.exacte = y.r > 2; return y.x; });
  }

  // ------------------------------------------------------------ afficher
  function lien(s, r, regles) {
    var titre = s.titre && s.titre !== s.page.titre ? s.titre : '';
    var numero = s.page.numero ? ' <span class="recherche__detail">n°\u00A0' + s.page.numero + '</span>' : '';
    var texte = r.passage >= 0 ? s.passages[r.passage].texte : s.passages.length ? s.passages[0].texte : '';
    return '<li><a href="' + racine + h(s.url) + '"><span class="recherche__lieu">' + (titre ? '<b>' + h(titre) + '</b> <span class="recherche__detail">' + h(s.page.titre) + '</span>' : '<b>' + h(s.page.titre) + '</b>') + numero + '</span>' +
      (texte ? '<span class="recherche__extrait">' + Lames.extrait(texte, regles, 200) + '</span>' : '') + '</a></li>';
  }
  function puce(e) {
    return '<a class="etiq etiq--' + e.famille + '" href="' + racine + h(e.dossier || e.fiche) + '">' + h(e.nom) + (e.n ? ' <span class="etiq__n">' + e.n + '</span>' : '') + '</a>';
  }
  function listeObjets(l) {
    return '<ol class="recherche__objets">' + l.map(function (o) { return '<li><a href="' + racine + h(o.url) + '"><span class="recherche__lieu"><b>' + h(o.nom) + '</b> <span class="recherche__detail">' + h(o.detail) + '</span></span></a></li>'; }).join('') + '</ol>';
  }
  function listeRegles(l) {
    return '<ol class="recherche__objets">' + l.map(function (x) { return '<li><a href="' + racine + h(x.url) + '"><span class="recherche__lieu"><b>' + h(x.nom) + '</b> <span class="recherche__detail">' + (x.vo && plat(x.vo) !== plat(x.nom) ? '<i lang="en">' + h(x.vo) + '</i> · ' : '') + h(x.nature + ' · ' + x.ou) + '</span></span></a></li>'; }).join('') + '</ol>';
  }
  function rendre(P, R) {
    var c = courante, html = '', regles = Lames.regles(formesDe(c.mots));
    // Le nom exact d'un sort ou d'un objet passe devant tout le reste.
    var exacts = filtre ? [] : c.objets.filter(function (o) { return o.plat.trim() === c.mots.map(function (m) { return m.mot; }).join(' ') || o.plat === plat(champ.value); }).slice(0, 3), autres = c.objets.filter(function (o) { return exacts.indexOf(o) < 0; });
    if (c.note) html += '<p class="recherche__note">' + c.note + '</p>';
    if (exacts.length) html += '<p class="recherche__groupe">Objets et sorts</p>' + listeObjets(exacts);
    // Celui d'une règle aussi, si la campagne n'en parle guère : « bousculade », « bull rush ».
    var directes = filtre || c.sections.length > 14 || c.etiquettes.length ? [] : c.regles.filter(function (x) { return x.exacte; }).slice(0, 3), suivantes = c.regles.filter(function (x) { return directes.indexOf(x) < 0; });
    if (directes.length) html += '<p class="recherche__groupe">Index des règles</p>' + listeRegles(directes);
    if (c.etiquettes.length) html += '<p class="recherche__groupe">Dossiers</p><p class="etiquettes recherche__dossiers">' + c.etiquettes.slice(0, 8).map(puce).join('') + '</p>';
    else if (c.croisables.length > 1) html += '<p class="recherche__groupe">Dossiers</p><p class="etiquettes recherche__dossiers">' + c.croisables.map(puce).join('') + '<a class="etiq etiq--croiser" href="' + racine + 'dossiers.html#croiser=' + c.croisables.map(function (e) { return e.id; }).join(',') + '">Les croiser</a></p>';
    // Passages de la campagne, par sorte de page
    var comptes = {};
    c.sections.forEach(function (r) { comptes[r.s.page.genre] = (comptes[r.s.page.genre] || 0) + 1; });
    var genres = Object.keys(P.genres).filter(function (g) { return comptes[g]; });
    if (filtre && !comptes[filtre]) filtre = '';
    if (genres.length > 1) {
      html += '<div class="recherche__filtres" role="group" aria-label="Où chercher">' + [['', 'Tout', c.sections.length]].concat(genres.map(function (g) { return [g, P.genres[g], comptes[g]]; })).map(function (g) {
        return '<button type="button" data-genre="' + g[0] + '" aria-pressed="' + (filtre === g[0]) + '">' + h(g[1]) + ' <span class="etiq__n">' + g[2] + '</span></button>';
      }).join('') + '</div>';
    }
    var l = c.sections.filter(function (r) { return !filtre || r.s.page.genre === filtre; }), n = tous ? 80 : PREMIERS;
    if (l.length) {
      if (html && genres.length < 2) html += '<p class="recherche__groupe">Dans la campagne</p>';
      html += '<ol>' + l.slice(0, n).map(function (r) { return lien(r.s, r, regles); }).join('') + '</ol>';
      if (l.length > n) html += '<p class="recherche__suite"><button type="button" data-tous>' + (tous ? 'Précisez la recherche pour voir les ' + (l.length - n) + ' autres' : 'Voir ' + (l.length - n === 1 ? 'l’autre passage' : 'les ' + (l.length - n) + ' autres')) + '</button></p>';
    }
    if (autres.length && !filtre) {
      html += '<p class="recherche__groupe">' + (exacts.length ? 'Autres objets et sorts' : 'Objets et sorts') + '</p>' + listeObjets(autres.slice(0, 5)) +
        (c.objets.length > 5 ? '<p class="recherche__suite"><a href="' + racine + 'catalogue.html#q=' + encodeURIComponent(champ.value.trim()) + '">Les ' + c.objets.length + ' entrées du catalogue</a></p>' : '');
    }
    if (suivantes.length && !filtre) {
      html += '<p class="recherche__groupe">' + (directes.length ? 'Aussi dans l’index des règles' : 'Index des règles') + '</p>' + listeRegles(suivantes.slice(0, 5)) +
        (suivantes.length > 5 ? '<p class="recherche__suite"><a href="' + racine + 'index-regles.html#mots=' + encodeURIComponent(champ.value.trim()) + '">Tout voir dans l’index</a></p>' : '');
    }
    if (!html) html = '<p class="recherche__vide">Rien dans la campagne.</p>';
    if (!filtre) {
      html += '<p class="recherche__groupe">Dans les romans</p>';
      if (!R) html += '<p class="recherche__suite"><button type="button" data-romans>Chercher aussi dans les 117 romans</button></p>';
      else {
        var noms = R.noms.filter(function (x) { if (!x[3]) x[3] = plat(x[0]); return contient(x[3], c.mots); }).sort(function (a, b) { return a[3].length - b[3].length; }).slice(0, 3);
        var livres = {}; R.sections.forEach(function (s) { livres[s.page.numero] = livres[s.page.numero] || { t: s.page.titre, u: s.url.split('#')[0] }; });
        html += noms.length ? '<ul class="recherche__noms">' + noms.map(function (x) {
          var ou = x[2].split(';').map(function (y) { var i = y.indexOf(':'), b = livres[y.slice(0, i)]; return b ? '<a href="' + racine + h(b.u) + '">' + h(b.t) + '</a>' + (y.slice(i + 1) ? ' ch.\u00A0' + h(y.slice(i + 1)) : '') : ''; }).filter(Boolean);
          return '<li><b>' + h(x[0]) + '</b> ' + ou.slice(0, 6).join(' · ') + (ou.length > 6 ? ' · <a href="' + racine + h(x[1]) + '">et ' + (ou.length - 6) + ' autres</a>' : '') + '</li>';
        }).join('') + '</ul>' : '';
        html += c.romans.length ? '<ol>' + c.romans.slice(0, tous ? 40 : 8).map(function (r) { return lien(r.s, r, regles); }).join('') + '</ol>' : noms.length ? '' : '<p class="recherche__vide">Rien non plus dans les romans.</p>';
      }
    }
    boite.innerHTML = html;
    boite.setAttribute('data-surligner', formesDe(c.mots).join('|'));
    boite.setAttribute('data-nom', champ.value.trim());
    boite.hidden = false; actif = -1;
    var n = c.sections.length, d = c.etiquettes.length;   // pour qui écoute la page au lieu de la voir
    annonce.textContent = (n ? n + ' passage' + (n > 1 ? 's' : '') : 'Aucun passage') + ' dans la campagne' + (d ? ', ' + d + ' dossier' + (d > 1 ? 's' : '') : '') + (c.regles.length ? ', ' + c.regles.length + ' dans l’index des règles' : '') + '.';
  }

  function chercher(q) {
    var moi = ++tour;
    if (plat(q).trim().length < 2) { accueillir(); return; }
    Lames.passages('campagne').then(function (P) {
      var suite = function (R) {
        if (moi !== tour) return;
        var mots = analyser(q, P), note = '';
        if (!mots.length) { accueillir(); return; }
        var res = classer(P, mots), etiquettes = chercherEtiquettes(P, mots), objets = chercherObjets(P, mots), regles = chercherRegles(P, mots);
        var complets = function (l) { return l.filter(function (r) { return r.note > 0; }); };
        // Un mot que le site ne connaît pas : on tente le plus proche.
        if (!complets(res).length && !etiquettes.length && !objets.length && !regles.length) {
          var corriges = [];
          mots = mots.map(function (m) {
            if (res.some(function (r) { return noter(r.s, [m]).note > 0; })) return m;
            var c = corriger(P, m.mot); if (!c) return m;
            corriges.push('«\u00A0' + h(c) + '\u00A0» au lieu de «\u00A0' + h(m.mot) + '\u00A0»');
            return motDe(c, P);
          });
          if (corriges.length) { note = 'Rien d’exact. Recherche avec ' + corriges.join(', ') + '.'; res = classer(P, mots); etiquettes = chercherEtiquettes(P, mots); objets = chercherObjets(P, mots); regles = chercherRegles(P, mots); }
        }
        var bons = complets(res);
        if (!bons.length && mots.length > 1 && res.length && !etiquettes.length && !regles.length) { note = (note ? note + ' ' : '') + 'Aucun passage ne réunit tous ces mots ; voici les plus proches.'; bons = res.slice(0, PREMIERS); }
        // Plusieurs noms à la fois : le dossier de chacun, et de quoi les croiser.
        var croisables = etiquettes.length || mots.length < 2 || mots.length > 4 ? [] : mots.map(function (m) { return chercherEtiquettes(P, [m]).filter(function (e) { return e.dossier; })[0]; }).filter(function (e, i, l) { return e && l.indexOf(e) === i; });
        courante = { mots: mots, note: note, etiquettes: etiquettes, croisables: croisables, objets: objets, regles: regles, sections: bons, romans: R ? complets(classer(R, mots)) : [] };
        rendre(P, R);
        // Rien dans la campagne : les romans se cherchent d'eux-mêmes.
        if (!R && !bons.length && !etiquettes.length && !objets.length && !regles.length) ouvrirRomans();
      };
      if (avecRomans) Lames.passages('romans').then(suite, function () { suite(null); }); else suite(null);
    }, function () { if (moi === tour) { boite.innerHTML = '<p class="recherche__vide">La recherche n’a pas pu se charger : vérifiez la connexion.</p>'; boite.hidden = false; } });
  }
  function ouvrirRomans() {
    var b = boite.querySelector('[data-romans]');
    if (b) { b.textContent = 'Chargement des romans…'; b.disabled = true; }
    Lames.passages('romans').then(function () {
      avecRomans = true;
      try { sessionStorage.setItem('lames-romans', '1'); } catch (e) { /* le temps de la page */ }
      chercher(champ.value);
    }, function () { if (b) { b.textContent = 'Les romans ne sont pas disponibles hors ligne'; } });
  }

  // Champ vide : les dernières recherches et les portes d'entrée
  var RECENTES = 'lames-recherches';
  function recentes() { try { return JSON.parse(localStorage.getItem(RECENTES) || '[]'); } catch (e) { return []; } }
  function retenir(q) {
    q = q.trim(); if (q.length < 3) return;
    var l = recentes().filter(function (x) { return plat(x) !== plat(q); }); l.unshift(q);
    try { localStorage.setItem(RECENTES, JSON.stringify(l.slice(0, 8))); } catch (e) { /* stockage indisponible */ }
  }
  function accueillir() {
    tour++; courante = null; filtre = ''; tous = false;
    var l = recentes();
    boite.innerHTML = (l.length ? '<p class="recherche__groupe">Dernières recherches</p><p class="etiquettes recherche__dossiers">' + l.map(function (q) { return '<button type="button" class="etiq" data-q="' + h(q) + '">' + h(q) + '</button>'; }).join('') + '</p>' : '') +
      '<p class="recherche__groupe">Ou par ici</p><p class="etiquettes recherche__dossiers"><a class="etiq" href="' + racine + 'dossiers.html">Tous les dossiers</a><a class="etiq" href="' + racine + 'signets.html">Mes signets</a><a class="etiq" href="' + racine + 'catalogue.html">Objets et sorts</a><a class="etiq" href="' + racine + 'index-regles.html">Index des règles</a></p>';
    boite.hidden = false; actif = -1;
  }
  function fermer() { tour++; boite.hidden = true; boite.innerHTML = annonce.textContent = ''; }
  function deplacer(d) {
    var items = boite.querySelectorAll('a');
    if (!items.length) return;
    if (actif >= 0) items[actif].classList.remove('actif');
    actif = (actif + d + items.length) % items.length;
    items[actif].classList.add('actif');
    items[actif].scrollIntoView({ block: 'nearest' });
  }

  // ------------------------------------------------------------ ouvrir et fermer
  // Sur téléphone, la recherche s'ouvre en plein écran (loupe du bandeau, barre du bas). La touche retour la ferme ;
  // en revenant d'une page trouvée, on la retrouve comme on l'avait laissée.
  var bandeau = document.querySelector('.bandeau'), loupe = document.querySelector('.recherche__ouvrir');
  var petit = window.matchMedia('(max-width: 720px)');
  function estOuverte() { return bandeau.classList.contains('bandeau--recherche'); }
  function montrer(ouvrir, q) {
    if (estOuverte() === ouvrir) return;
    bandeau.classList.toggle('bandeau--recherche', ouvrir);
    document.documentElement.classList.toggle('recherche-ouverte', ouvrir);
    if (loupe) loupe.setAttribute('aria-expanded', String(ouvrir));
    if (ouvrir) { champ.value = q || ''; champ.focus(); if (q) chercher(q); else accueillir(); } else { fermer(); champ.value = ''; }
  }
  function ouvrir(q) {
    q = typeof q === 'string' ? q : '';
    if (!petit.matches) { champ.focus(); champ.scrollIntoView({ block: 'nearest' }); if (q) { champ.value = q; chercher(q); } return; }
    if (estOuverte()) return;
    history.pushState({ lames: 'recherche', q: q }, '');
    montrer(true, q);
  }
  // #chercher=malakar ouvre la recherche sur ces mots (page introuvable, raccourcis de l'application installée).
  function selonAdresse() {
    var m = /^#chercher(?:=(.*))?$/.exec(location.hash), q = '';
    if (!m) return;
    try { q = decodeURIComponent((m[1] || '').replace(/\+/g, ' ')); } catch (e) { /* adresse mal écrite */ }
    history.replaceState(null, '', location.pathname + location.search);
    ouvrir(q);
  }
  function refermer() { if (history.state && history.state.lames === 'recherche') history.back(); else montrer(false); }
  Lames.ouvrirRecherche = ouvrir;
  window.addEventListener('popstate', function () {
    var s = history.state && history.state.lames === 'recherche';
    if (s && petit.matches) montrer(true, history.state.q); else if (estOuverte()) montrer(false);
  });
  if (history.state && history.state.lames === 'recherche' && petit.matches) montrer(true, history.state.q);
  if (loupe) loupe.addEventListener('click', ouvrir);
  var croix = document.querySelector('.recherche__fermer');
  if (croix) croix.addEventListener('click', refermer);

  var minuterie;
  champ.addEventListener('focus', function () { Lames.passages('campagne').catch(function () { /* dit à la première recherche */ }); if (!champ.value.trim() && boite.hidden) accueillir(); });
  champ.addEventListener('input', function () {
    clearTimeout(minuterie);
    var q = champ.value;
    minuterie = setTimeout(function () {
      filtre = ''; tous = false; chercher(q);
      if (history.state && history.state.lames === 'recherche') history.replaceState({ lames: 'recherche', q: q }, '');
    }, 110);
  });
  champ.addEventListener('keydown', function (ev) {
    if (ev.key === 'ArrowDown') { ev.preventDefault(); deplacer(1); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); deplacer(-1); }
    else if (ev.key === 'Enter') {
      var items = boite.querySelectorAll('a');
      if (petit.matches && actif < 0) { champ.blur(); return; }   // au clavier du téléphone, « Entrée » montre les résultats
      if (items.length) { ev.preventDefault(); retenir(champ.value); items[Math.max(0, actif)].click(); }
    } else if (ev.key === 'Escape') { if (petit.matches) refermer(); else { fermer(); champ.blur(); } }
  });
  boite.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'), a = ev.target.closest('a');
    if (a && courante) retenir(champ.value);
    if (a && a.pathname === location.pathname && a.hash) { if (petit.matches) { history.replaceState(null, ''); montrer(false); } else fermer(); return; }
    if (!b) return;
    ev.stopPropagation();
    if (b.hasAttribute('data-genre')) { filtre = b.getAttribute('data-genre'); tous = false; relancer(); }
    else if (b.hasAttribute('data-tous')) { tous = true; relancer(); }
    else if (b.hasAttribute('data-romans')) ouvrirRomans();
    else if (b.hasAttribute('data-q')) { champ.value = b.getAttribute('data-q'); champ.dispatchEvent(new Event('input')); }
  });
  function relancer() {
    var haut = boite.scrollTop;
    Lames.passages('campagne').then(function (P) { (avecRomans ? Lames.passages('romans') : Promise.resolve(null)).then(function (R) { rendre(P, R); if (tous) boite.scrollTop = haut; }); });
  }
  document.addEventListener('click', function (ev) {
    if (!petit.matches && !boite.hidden && (!ev.target.closest || !ev.target.closest('.recherche, .recherche__ouvrir'))) fermer();
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName) && !document.activeElement.isContentEditable) { ev.preventDefault(); ouvrir(); }
  });
  window.addEventListener('hashchange', selonAdresse);
  selonAdresse();
})();

// ================================================================ signets
// Gardés dans ce navigateur (localStorage « lames-signets ») : [{ u: adresse, t: titre, p: page, d: date, n: note }].
// Les entrées du catalogue ont leur propre liste (« catalogue-signets ») ; la page « Mes signets » montre les deux.
Lames.signets = (function () {
  'use strict';
  var CLE = 'lames-signets', memoire = null;
  function lire() {
    if (!memoire) try { memoire = JSON.parse(localStorage.getItem(CLE) || '[]') || []; } catch (e) { memoire = []; }
    return memoire;
  }
  function prevenir() { document.dispatchEvent(new CustomEvent('lames:signets')); }
  function ecrire(l) {
    memoire = l;
    try { localStorage.setItem(CLE, JSON.stringify(l)); } catch (e) { /* stockage indisponible : gardés le temps de la visite */ }
    prevenir();
  }
  function rang(u) { return lire().findIndex(function (s) { return s.u === u; }); }
  function basculer(s) {
    var l = lire().slice(), i = rang(s.u);
    if (i >= 0) l.splice(i, 1); else l.unshift({ u: s.u, t: s.t, p: s.p, d: Date.now() });
    ecrire(l);
    return i < 0;
  }
  window.addEventListener('storage', function (ev) { if (ev.key === CLE) { memoire = null; prevenir(); } });
  // Revenir en arrière rend la page telle qu'on l'avait quittée : elle ignore les signets posés entre-temps.
  window.addEventListener('pageshow', function (ev) { if (ev.persisted) { memoire = null; prevenir(); } });

  // Une étoile qui pose ou retire un signet
  function etoile(s) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'etoile';
    function etat() {
      var pose = rang(s.u) >= 0;
      b.textContent = pose ? '★' : '☆'; b.setAttribute('aria-pressed', String(pose));
      b.setAttribute('aria-label', (pose ? 'Retirer des signets : ' : 'Garder en signet : ') + s.t); b.title = pose ? 'Retirer des signets' : 'Garder en signet';
    }
    b.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); annoncer(basculer(s), s); });
    document.addEventListener('lames:signets', etat);
    etat();
    return b;
  }
  function annoncer(pose, s) {
    Lames.dire(pose ? '★ Gardé : <b>' + Lames.echapper(s.t) + '</b> <a href="' + Lames.racine + 'signets.html">Mes signets</a>' : 'Retiré des signets.');
  }

  // Ce qu'un titre désigne : adresse depuis la racine du site, titre, page
  var base = new URL(Lames.racine || './', location.href).pathname;
  var page = document.body.classList.contains('page-404') ? '404.html' : location.pathname.slice(base.length) || 'index.html';
  try { page = decodeURIComponent(page); } catch (e) { /* adresse mal formée */ }
  var h1 = document.querySelector('main h1');
  function texte(n) { var c = n.cloneNode(true); c.querySelectorAll('.etoile, .statut').forEach(function (x) { x.parentNode.removeChild(x); }); return c.textContent.replace(/\s+/g, ' ').trim(); }
  var titrePage = h1 ? texte(h1) : document.title.replace(/\s·.*$/, '');
  function repere(n) {
    if (n === h1) return { u: page, t: titrePage, p: '' };
    if (n.tagName === 'LI') { var an = n.querySelector('.frise__an'), corps = n.querySelector('.frise__corps p'); return { u: page + '#' + n.id, t: (an ? an.textContent.replace(/^\s*(\d+)\s*(.*?)\s*$/, '$2 $1').trim() : '') + (corps ? ' : ' + corps.textContent.replace(/\s+/g, ' ').trim().slice(0, 70).replace(/\s\S*$/, '') + '…' : ''), p: titrePage }; }
    return { u: page + '#' + n.id, t: texte(n), p: titrePage };
  }
  return { lire: lire, ecrire: ecrire, rang: rang, basculer: basculer, etoile: etoile, annoncer: annoncer, repere: repere, page: page, titrePage: titrePage };
})();

(function () {
  'use strict';
  var S = Lames.signets, SANS = /^(index|signets|catalogue|carte|404)\.html$/;
  var h1 = document.querySelector('.entete h1');
  if (h1 && !SANS.test(S.page)) h1.appendChild(S.etoile(S.repere(h1)));
  var titres = Array.prototype.filter.call(document.querySelectorAll('main h2[id], main h3[id], .frise > li[id]'), function (n) { return !n.closest('nav, .catalogue, [hidden]'); });
  if (!SANS.test(S.page)) titres.forEach(function (n) {
    var ou = n.matches('.fiche > h3') ? n.parentNode.querySelector('.fiche__pied') || n : n.tagName === 'LI' ? n.querySelector('.frise__an') : n;
    if (ou) ou.appendChild(S.etoile(S.repere(n)));
  });

  // ------------------------------------------------------------ barre du bas, sur téléphone
  // Chercher, sommaire de la page, signet sur ce qu'on est en train de lire, retour en haut. Elle s'efface quand on descend.
  var sections = titres.filter(function (n) { return n.tagName !== 'LI'; });
  if (sections.length > 60) sections = sections.filter(function (n) { return n.tagName === 'H2'; });
  var ICONES = {
    chercher: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>', sommaire: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    signet: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"/>', haut: '<path d="M12 20V5M5.5 11.5 12 5l6.5 6.5"/>',
    confort: '<text x="12" y="18.5" text-anchor="middle" font-size="18" font-family="Georgia, serif" fill="currentColor" stroke="none">Aa</text>'
  };
  var barre = document.createElement('nav');
  barre.className = 'barre'; barre.setAttribute('aria-label', 'Outils de la page');
  barre.innerHTML = [['chercher', 'Chercher']].concat(sections.length > 2 ? [['sommaire', 'Sommaire']] : [], SANS.test(S.page) ? [['signets', 'Signets']] : [['signet', 'Signet']], [['confort', 'Lecture'], ['haut', 'Haut']]).map(function (b) {
    var icone = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONES[b[0].replace(/s$/, '')] + '</svg><span>' + b[1] + '</span>';
    return b[0] === 'signets' ? '<a href="' + Lames.racine + 'signets.html">' + icone + '</a>' : '<button type="button" data-outil="' + b[0] + '">' + icone + '</button>';
  }).join('');
  document.body.appendChild(barre);

  function courant() {   // le titre sous lequel on lit
    var limite = window.innerHeight * 0.4, ici = null;
    titres.forEach(function (n) { if (n.offsetParent && n.getBoundingClientRect().top < limite) ici = n; });
    return ici && window.scrollY > 120 ? ici : h1;
  }
  var boutonSignet = barre.querySelector('[data-outil="signet"]');
  function etatSignet() { if (boutonSignet && h1) boutonSignet.setAttribute('aria-pressed', String(S.rang(S.repere(courant()).u) >= 0)); }
  var dernier = window.scrollY, attente = false;
  window.addEventListener('scroll', function () {
    if (attente) return;
    attente = true;
    requestAnimationFrame(function () {
      attente = false;
      var y = window.scrollY, fin = y + window.innerHeight > document.documentElement.scrollHeight - 80;
      if (Math.abs(y - dernier) > 12) { barre.classList.toggle('est-cachee', y > dernier && y > 200 && !fin); dernier = y; etatSignet(); }
    });
  }, { passive: true });
  document.addEventListener('lames:signets', etatSignet);
  etatSignet();

  // Un panneau : il monte du bas de l'écran sur téléphone (sommaire de la page, confort de lecture).
  var feuille = null, avant = null;
  function fermerFeuille() {
    if (!feuille) return;
    feuille.parentNode.removeChild(feuille); feuille = null;
    if (avant && avant.focus) avant.focus({ preventScroll: true });
  }
  function ouvrirFeuille(titre, html, classe) {
    var meme = feuille && feuille.classList.contains(classe);
    fermerFeuille();
    if (meme) return null;
    avant = document.activeElement;
    feuille = document.createElement('div');
    feuille.className = 'feuille ' + classe;
    feuille.innerHTML = '<div class="feuille__fond"></div><div class="feuille__corps" role="dialog" aria-label="' + Lames.echapper(titre) + '"><p class="feuille__titre">' + Lames.echapper(titre) + ' <button type="button" aria-label="Fermer">×</button></p>' + html + '</div>';
    document.body.appendChild(feuille);
    feuille.addEventListener('click', function (ev) { if (ev.target.closest('a, .feuille__titre button, .feuille__fond')) setTimeout(fermerFeuille, 0); });
    return feuille;
  }
  Lames.ouvrirFeuille = ouvrirFeuille; Lames.fermerFeuille = fermerFeuille;
  Lames.ici = function () { return S.repere(courant() || h1 || document.body); };   // ce qu'on est en train de lire
  function ouvrirSommaire() {
    var ici = courant();
    var f = ouvrirFeuille('Dans cette page', '<ol>' + sections.map(function (n) {
      var r = S.repere(n);
      return '<li class="n' + n.tagName[1] + '"><a href="#' + Lames.echapper(n.id) + '"' + (n === ici ? ' aria-current="true"' : '') + '>' + Lames.echapper(r.t) + (S.rang(r.u) >= 0 ? ' <span class="feuille__signet">★</span>' : '') + '</a></li>';
    }).join('') + '</ol>', 'feuille--sommaire');
    var actuel = f && f.querySelector('[aria-current]'); if (actuel) actuel.scrollIntoView({ block: 'center' });
  }
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') fermerFeuille(); });
  barre.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-outil]'); if (!b) return;
    var outil = b.getAttribute('data-outil');
    if (outil === 'chercher') Lames.ouvrirRecherche();
    else if (outil === 'sommaire') ouvrirSommaire();
    else if (outil === 'confort') Lames.ouvrirConfort();
    else if (outil === 'haut') window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    else if (outil === 'signet') { var r = S.repere(courant()); S.annoncer(S.basculer(r), r); }
  });
})();

// ================================================================ bulle d'aperçu
// Toucher un nom lié (personnage, lieu, dieu, sort…) dit qui ou ce que c'est, sans quitter la page. Un second toucher sur le
// même nom, ou un lien de la bulle, y mène. Les textes viennent de assets/js/apercus.js, rangés par adresse.
(function () {
  'use strict';
  if (!document.querySelector('a.lien-fiche')) return;
  var racine = Lames.racine, h = Lames.echapper, bulle = null, lienActif = null;
  function fermer() {
    if (bulle) { bulle.parentNode.removeChild(bulle); bulle = null; }
    lienActif = null;
  }
  function ouvrir(a, u, f) {
    fermer();
    bulle = document.createElement('div');
    bulle.className = 'bulle';
    bulle.setAttribute('role', 'dialog');
    bulle.setAttribute('aria-label', f.n);
    var dossier = /^dossiers\//.test(u) ? u : f.i ? 'dossiers/' + f.i.replace(':', '-') + '.html' : '';
    var liens = (dossier !== u ? '<a href="' + h(racine + u) + '">' + (/^carte/.test(u) ? 'Voir sur la carte' : /^catalogue/.test(u) ? 'Voir dans le catalogue' : /^index-regles/.test(u) ? 'Voir dans l’index des règles' : /#jour=/.test(u) ? 'Voir dans le calendrier' : 'Ouvrir la fiche') + '</a>' : '') +
      (dossier ? '<a href="' + h(racine + dossier) + '">' + 'Dossier <span class="etiq__n">' + f.d + '</span></a>' : '');
    bulle.innerHTML = (f.c ? '<p class="bulle__camp">' + h(f.c) + '</p>' : '') +
      '<p class="bulle__nom">' + h(f.n) + '</p>' +
      (f.q ? '<p class="bulle__texte">' + h(f.q) + '</p>' : '') +
      (f.e ? '<p class="bulle__texte"><span class="bulle__label">Où il en est</span> ' + h(f.e) + '</p>' : '') +
      (f.s ? '<p class="bulle__source">' + h(f.s) + '</p>' : '') +
      '<p class="bulle__lien">' + liens + '</p>' +
      '<button type="button" class="bulle__fermer" aria-label="Fermer">×</button>';
    if (!/^catalogue/.test(u)) bulle.querySelector('.bulle__lien').appendChild(Lames.signets.etoile({ u: u, t: f.n, p: f.c }));
    document.body.appendChild(bulle);
    var r = a.getClientRects()[0] || a.getBoundingClientRect(), vue = document.documentElement.clientWidth, largeur = Math.min(340, vue - 24);
    bulle.style.width = largeur + 'px';
    bulle.style.left = (window.scrollX + Math.min(Math.max(12, r.left), vue - largeur - 12)) + 'px';
    var haut = bulle.offsetHeight, dessous = r.bottom + 8 + haut <= window.innerHeight || r.top - 8 - haut < 0;
    bulle.style.top = (window.scrollY + (dessous ? r.bottom + 8 : r.top - 8 - haut)) + 'px';
    lienActif = a;
    bulle.querySelector('.bulle__fermer').addEventListener('click', function () { var l = lienActif; fermer(); if (l) l.focus(); });
  }
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a.lien-fiche');
    if (a && !(ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button)) {
      if (a === lienActif) return; // second toucher : on suit le lien
      ev.preventDefault();
      Lames.charger('apercus.js').then(function () {
        var u = a.getAttribute('href'); if (u.indexOf(racine) === 0) u = u.slice(racine.length);
        if (u.charAt(0) === '#') u = Lames.signets.page + u;
        var f = window.APERCUS[u];
        if (f) ouvrir(a, u, f); else location.href = a.href;
      }, function () { location.href = a.href; });
      return;
    }
    if (bulle && !bulle.contains(ev.target)) fermer();
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && bulle) { var l = lienActif; fermer(); if (l) l.focus(); }
  });
  // Sur téléphone, la barre d'adresse qui se replie déclenche « resize » : on ne ferme que si la largeur change.
  var largeurVue = document.documentElement.clientWidth;
  window.addEventListener('resize', function () {
    var l = document.documentElement.clientWidth;
    if (l !== largeurVue) { largeurVue = l; if (bulle) fermer(); }
  });
})();

// ================================================================ journal en PDF, listes à cocher, lecture hors ligne
// Journal : « Télécharger en PDF » ouvre l'impression du navigateur (Enregistrer au format PDF), mise en page manuscrite
// Le nom du fichier PDF proposé vient du titre du document : on y met le titre du journal (« Journal d'Isidoro - Aventure 2 »).
document.querySelectorAll('[data-imprimer]').forEach((b) => b.addEventListener('click', () => {
  const h1 = document.querySelector('.entete h1');
  if (h1) document.title = h1.textContent.replace(/[’‘]/g, "'").replace(/\s*[—–·:]\s*/g, ' - ').replace(/[\\/?*"<>|]/g, '').replace(/\s+/g, ' ').trim();
  window.print();
}));

// Listes « à faire » : chaque ligne se coche, et la coche reste dans ce navigateur. Elle est liée au texte de la ligne :
// une tâche réécrite après une séance revient décochée.
(function () {
  'use strict';
  var lignes = document.querySelectorAll('ul.taches > li:not(.fait)');
  if (!lignes.length) return;
  var CLE = 'lames-taches:' + location.pathname.split('/').pop();
  var coches = {}, gardees = {};
  try { coches = JSON.parse(localStorage.getItem(CLE) || '{}') || {}; } catch (e) { coches = {}; }
  function sauver() { try { localStorage.setItem(CLE, JSON.stringify(gardees)); } catch (e) { /* stockage indisponible : la case marche le temps de la visite */ } }
  Array.prototype.forEach.call(lignes, function (li) {
    var texte = li.textContent.replace(/\s+/g, ' ').trim();
    var titre = li.querySelector('strong, b');
    var boite = document.createElement('label'), champ = document.createElement('input');
    boite.className = 'tache__case';
    champ.type = 'checkbox';
    champ.setAttribute('aria-label', 'Fait : ' + (titre ? titre.textContent : texte.slice(0, 60)));
    champ.checked = !!coches[texte];
    if (champ.checked) gardees[texte] = 1;
    li.classList.add('tache--active');
    li.classList.toggle('est-cochee', champ.checked);
    champ.addEventListener('change', function () {
      if (champ.checked) gardees[texte] = 1; else delete gardees[texte];
      li.classList.toggle('est-cochee', champ.checked);
      sauver();
    });
    boite.appendChild(champ);
    li.insertBefore(boite, li.firstChild);
  });
})();

// « dans 12 jours », à côté d'une date à venir : recompté si l'on a réglé la date d'aujourd'hui dans le calendrier (calendrier.js).
(function () {
  'use strict';
  var l = document.querySelectorAll('.dans[data-jour]'), choix = [];
  if (!l.length) return;
  try { choix = (localStorage.getItem('lames-aujourdhui') || '').split('|'); } catch (e) { /* stockage indisponible */ }
  if (choix[1] !== l[0].getAttribute('data-depuis')) return;
  // Rang d'un jour dans l'année : douze mois de trente jours, et une fête après le 1er, le 4e, le 7e, le 9e et le 11e mois
  var rang = function (jour) { var p = jour.split('-'), m = +p[0]; return (m - 1) * 30 + +p[1] + [1, 4, 7, 9, 11].filter(function (f) { return f < m; }).length; };
  l.forEach(function (e) {
    var n = rang(e.getAttribute('data-jour')) - rang(choix[0]);
    e.textContent = n ? (n > 0 ? 'dans ' : 'il y a ') + Math.abs(n) + ' jour' + (Math.abs(n) > 1 ? 's' : '') : 'aujourd’hui';
  });
})();

// Lecture hors ligne : sw.js (généré par src/build.mjs) garde les pages de la campagne sur l'appareil.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register(Lames.racine + 'sw.js').catch(function () { /* le site marche sans */ });
    // Les dossiers se gardent ensuite, sans gêner la lecture ; pas en mode économie de données.
    if (!(navigator.connection && navigator.connection.saveData)) navigator.serviceWorker.ready.then(function (r) { setTimeout(function () { if (r.active) r.active.postMessage('garder-la-suite'); }, 5000); });
  });
}
