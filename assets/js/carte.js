// Le Registre d'Isidoro — carte interactive de Faerûn.
// Les lieux viennent de la liste de la page (li[data-carte]) : nom, coordonnées, niveau de zoom, savoir.
// Coordonnées : repère du fond de carte (data-cadre = x0 y0 largeur hauteur).
(function () {
  'use strict';
  var carte = document.getElementById('carte');
  if (!carte) return;
  var vue = carte.querySelector('.carte__vue');
  var plan = carte.querySelector('.carte__plan');
  var calque = carte.querySelector('.carte__calque');
  var fiche = carte.querySelector('.carte__fiche');
  var barre = carte.querySelector('.carte__barre');
  var ficheCorps = carte.querySelector('.carte__fiche-corps');
  var c = carte.getAttribute('data-cadre').split(' ').map(Number);
  var X0 = c[0], Y0 = c[1], CW = c[2], CH = c[3];

  var k = 1, tx = 0, ty = 0, kmin = 1, kmax = 14;

  // ------------------------------------------------------------ tuiles du fond (niveau L : 2^L pixels par unité, 512 px)
  var DOSSIER = carte.getAttribute('data-tuiles');
  var GRILLES = JSON.parse(carte.getAttribute('data-niveaux') || '{}');
  var NMAX = Math.max.apply(null, Object.keys(GRILLES).map(Number).concat([0]));
  var tuiles = carte.querySelector('.carte__tuiles');
  var couches = {}, posees = {};
  function couche(L) {
    if (!couches[L]) {
      var d = document.createElement('div');
      d.className = 'carte__couche';
      d.style.zIndex = L;
      tuiles.appendChild(d);
      couches[L] = d;
    }
    return couches[L];
  }
  // L'aperçu suffit tant qu'un point de la carte tient dans un point de l'écran. Ensuite, d'abord le niveau qu'on regarde ;
  // celui du dessous, qui sert à reculer sans flou, attend que la carte soit au repos.
  var repos = null;
  function majTuiles(dessous) {
    if (!DOSSIER) return;
    var dpr = window.devicePixelRatio || 1;
    var voulu = Math.max(0, Math.min(NMAX, Math.ceil(Math.log2(k * dpr) - 0.15)));
    clearTimeout(repos);
    if (!dessous && voulu > 1 && voulu < 4) repos = setTimeout(function () { majTuiles(true); }, 1500);
    var a = versCarte(-64, -64), b = versCarte(vue.clientWidth + 64, vue.clientHeight + 64);
    for (var L = 1; L <= NMAX; L++) {
      var gs = GRILLES[L];
      // Les deux niveaux voulus, plus le niveau 3 (toute la carte) dessous, là où un niveau fin n'existe pas.
      var montre = (L <= voulu && L >= voulu - 1) || L === Math.min(3, voulu);
      if (couches[L]) couches[L].style.display = montre ? '' : 'none';
      if (!montre || !gs || (L < voulu && voulu < 4 && !dessous)) continue;
      if (typeof gs[0] === 'number') gs = [gs];   // une ou plusieurs zones par niveau
      var u = 512 / Math.pow(2, L);
      for (var zg = 0; zg < gs.length; zg++) {
      var g = gs[zg];
      var i0 = Math.max(g[0], Math.floor((a.x - X0) / u)), i1 = Math.min(g[2] - 1, Math.floor((b.x - X0) / u));
      var j0 = Math.max(g[1], Math.floor((a.y - Y0) / u)), j1 = Math.min(g[3] - 1, Math.floor((b.y - Y0) / u));
      for (var i = i0; i <= i1; i++) for (var j = j0; j <= j1; j++) {
        var cle = L + '/' + i + '_' + j;
        if (posees[cle]) continue;
        var img = new Image();
        img.className = 'carte__tuile'; img.alt = ''; img.draggable = false; img.decoding = 'async'; img.fetchPriority = 'low';   // l'aperçu d'abord
        img.style.left = (i * u) + 'px'; img.style.top = (j * u) + 'px';
        img.style.width = img.style.height = (u + 1 / Math.pow(2, L)) + 'px';
        img.onload = function () { this.classList.add('carte__tuile--ok'); };
        img.src = DOSSIER + '/' + cle + '.webp';
        couche(L).appendChild(img);
        posees[cle] = img;
      }
      }
    }
  }
  var attenteTuiles = null;
  function planifieTuiles() {
    if (attenteTuiles) return;
    attenteTuiles = setTimeout(function () { attenteTuiles = null; majTuiles(false); }, 120);
  }
  // Seuils de zoom (relatifs à la vue d'ensemble) pour les niveaux 2 à 6 (5 et 6 : les comtés de la rive nord).
  var SEUILS = [0, 0, 1.7, 3, 5.2, 11, 19];
  var TYPES = { region: 'Région', mer: 'Mer et lac', relief: 'Relief et forêt', capitale: 'Capitale', ville: 'Cité',
    ruine: 'Ruines', campagne: 'Lieu de la campagne', repaire: 'Repaire' };
  TYPES.bourg = 'Bourg'; TYPES.hameau = 'Hameau'; TYPES.fort = 'Fort'; TYPES.auberge = 'Auberge'; TYPES.comte = 'Comté'; TYPES.eau = 'Rivière'; TYPES.route = 'Route'; TYPES.mine = 'Mine'; TYPES.lieudit = 'Lieu-dit'; TYPES.site = 'Site';
  var CALQUE_DE = { campagne: 'campagne', repaire: 'campagne', capitale: 'villes', ville: 'villes', ruine: 'villes', region: 'regions', mer: 'nature', relief: 'nature',
    bourg: 'villes', hameau: 'villes', fort: 'villes', auberge: 'villes', mine: 'villes', site: 'villes', comte: 'regions', eau: 'nature', route: 'nature', lieudit: 'nature' };

  // ------------------------------------------------------------ étiquettes
  var lieux = [];
  var sansAccents = function (s) { return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, ' '); };
  document.querySelectorAll('li[data-carte]').forEach(function (li) {
    var nom = li.querySelector('.lieu__nom').textContent;
    var type = li.getAttribute('data-carte');
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'etiquette etiquette--' + type + ' etiquette--' + (li.getAttribute('data-pos') || (type === 'region' || type === 'mer' || type === 'relief' || type === 'comte' || type === 'eau' || type === 'route' || type === 'lieudit' ? 'c' : 'd'));
    b.setAttribute('data-niv', li.getAttribute('data-niv') || '1');
    b.setAttribute('data-calque', CALQUE_DE[type] || 'villes');
    if (li.hasAttribute('data-savoir')) b.setAttribute('data-savoir', li.getAttribute('data-savoir'));
    var rot = li.getAttribute('data-rot');
    b.innerHTML = '<span class="etiquette__point" aria-hidden="true"></span><span class="etiquette__nom"' + (rot ? ' style="--rot:' + rot + 'deg"' : '') + '>' + nom + '</span>';
    b.setAttribute('aria-label', nom + ' (' + (TYPES[type] || 'lieu') + ')');
    var l = { li: li, el: b, nom: nom, cle: sansAccents(nom), x: +li.getAttribute('data-x'), y: +li.getAttribute('data-y'), niv: +li.getAttribute('data-niv') || 1, type: type };
    b.addEventListener('click', function (ev) { ev.stopPropagation(); choisir(l, true); });
    calque.appendChild(b);
    lieux.push(l);
    // Dans la liste : un lien « sur la carte »
    var aller = document.createElement('a');
    aller.href = '#' + li.id;
    aller.className = 'lieu__voir';
    aller.textContent = 'Voir sur la carte';
    aller.addEventListener('click', function (ev) { ev.preventDefault(); history.replaceState(null, '', '#' + li.id); carte.scrollIntoView({ behavior: 'smooth', block: 'start' }); choisir(l, true); });
    li.appendChild(aller);
  });
  // ------------------------------------------------------------ calque vectoriel (routes, pistes, frontières, ruisseaux, bois)
  var traces = carte.getAttribute('data-traces');
  if (traces && window.fetch) fetch(traces).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) {
    if (!t) return;
    var tmp = document.createElement('div'); tmp.innerHTML = t;
    var svgT = tmp.querySelector('svg');
    if (svgT) plan.insertBefore(svgT, tuiles.nextSibling);
  }).catch(function () {});
  var noms = carte.querySelector('#carte-noms');
  if (noms) noms.innerHTML = lieux.map(function (l) { return '<option value="' + l.nom.replace(/"/g, '&quot;') + '">'; }).join('');

  // ------------------------------------------------------------ vue
  // Quand la fiche est ouverte, la partie de la carte qu'elle couvre peut accueillir le bord de la carte.
  function marges() {
    var h = trajet ? barre.offsetHeight + 46 : 0;   // les jalons d'un trajet ne passent pas sous la barre
    if (fiche.hidden) return { h: h, d: 0, b: 0 };
    return getComputedStyle(fiche).bottom === '0px' ? { h: h, d: 0, b: fiche.offsetHeight } : { h: h, d: fiche.offsetWidth + 24, b: 0 };
  }
  function bornes() {
    var m = marges();
    var vw = vue.clientWidth, vh = vue.clientHeight;
    var lw = CW * k, lh = CH * k;
    tx = lw <= vw - m.d ? (vw - m.d - lw) / 2 : Math.min(0, Math.max(vw - m.d - lw, tx));
    ty = lh <= vh - m.b ? Math.max((vh - m.b - lh) / 2, Math.min(m.h, vh - m.b - lh)) : Math.min(m.h, Math.max(vh - m.b - lh, ty));
  }
  var repos, kTrait = 0;
  function applique(enMouvement) {
    bornes();
    plan.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + k + ')';
    var z = k / kmin, niv = 1;
    for (var n = 2; n <= 6; n++) if (z >= SEUILS[n]) niv = n;
    if (carte.getAttribute('data-niveau') !== String(niv)) carte.setAttribute('data-niveau', niv);
    if (k !== kTrait) { kTrait = k; carte.style.setProperty('--u', (1 / k).toFixed(5) + 'px'); }
    var vw = vue.clientWidth, vh = vue.clientHeight;
    for (var i = 0; i < lieux.length; i++) {
      var l = lieux[i];
      var px = tx + (l.x - X0) * k, py = ty + (l.y - Y0) * k;
      var dehors = px < -200 || py < -60 || px > vw + 200 || py > vh + 60;
      l.el.classList.toggle('etiquette--dehors', dehors);
      if (!dehors) l.el.style.transform = 'translate(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px)';
    }
    poserJalons();
    planifieTuiles();
    if (enMouvement) {
      carte.classList.add('carte--bouge');
      clearTimeout(repos);
      repos = setTimeout(function () { carte.classList.remove('carte--bouge'); }, 220);
    }
  }
  function ajuste(garderCentre) {
    var vw = vue.clientWidth, vh = vue.clientHeight;
    if (!vw || !vh) return;
    var centre = garderCentre ? versCarte(vw / 2, vh / 2) : null;
    var ancienMin = kmin;
    kmin = Math.min(vw / CW, vh / CH);
    carte.style.setProperty('--e', Math.max(.72, Math.min(1, vw / 1100)).toFixed(3));
    kmax = kmin * 36;
    if (!garderCentre) { k = kmin; tx = 0; ty = 0; }
    else { k = Math.max(kmin, Math.min(kmax, k * kmin / ancienMin)); centrer(centre.x, centre.y); }
    applique();
  }
  function versCarte(px, py) { return { x: (px - tx) / k + X0, y: (py - ty) / k + Y0 }; }
  function centrer(x, y) {
    tx = vue.clientWidth / 2 - (x - X0) * k;
    ty = vue.clientHeight / 2 - (y - Y0) * k;
  }
  function zoomeEn(px, py, f) {
    var nk = Math.max(kmin, Math.min(kmax, k * f));
    tx = px - (px - tx) * nk / k;
    ty = py - (py - ty) * nk / k;
    k = nk;
    applique(true);
  }
  var anim;
  function vole(nk, x, y, duree) {
    cancelAnimationFrame(anim);
    nk = Math.max(kmin, Math.min(kmax, nk));
    var vw = vue.clientWidth, vh = vue.clientHeight;
    var k0 = k, depart = versCarte(vw / 2, vh / 2), t0 = performance.now();
    duree = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : (duree || 600);
    (function pas(t) {
      var u = duree ? Math.min(1, (t - t0) / duree) : 1;
      var e = u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      k = k0 * Math.pow(nk / k0, e);
      centrer(depart.x + (x - depart.x) * e, depart.y + (y - depart.y) * e);
      applique(true);
      if (u < 1) anim = requestAnimationFrame(pas);
    })(t0);
  }
  // Montre un rectangle de la carte, dans la partie que la fiche et la barre laissent libre.
  function cadrer(x0, y0, x1, y1, zoomMax, duree) {
    var m = marges(), haut = m.h || barre.offsetHeight + 14, vw = vue.clientWidth - m.d, vh = vue.clientHeight - m.b;
    var nk = Math.max(kmin, Math.min(zoomMax || kmax, vw / (x1 - x0), Math.max(60, vh - haut) / (y1 - y0)));
    vole(nk, (x0 + x1) / 2 + m.d / 2 / nk, (y0 + y1) / 2 + (m.b - haut) / 2 / nk, duree);
  }

  // ------------------------------------------------------------ fiche
  var actif = null;
  function choisir(l, deplacer) {
    if (actif) actif.el.classList.remove('etiquette--actif');
    actif = l;
    fiche.classList.remove('carte__fiche--trajet');
    l.el.classList.add('etiquette--actif');
    var li = l.li;
    var vo = li.querySelector('.lieu__vo'), desc = li.querySelector('.lieu__desc'), liens = li.querySelector('.lieu__liens'), dossier = li.querySelector('.vers-dossier'), ici = li.querySelector('.lieu__ici');
    ficheCorps.innerHTML =
      '<p class="carte__fiche-type">' + (TYPES[l.type] || 'Lieu') + (li.hasAttribute('data-approx') ? ' · position supposée' : '') + (dossier ? dossier.outerHTML : '') + '</p>' +
      '<h2 class="carte__fiche-titre">' + l.nom + '</h2>' +
      (vo ? '<p class="carte__fiche-vo">VO : <span lang="en">' + vo.textContent + '</span></p>' : '') +
      (ici ? '<p class="carte__fiche-ici">' + ici.innerHTML + '</p>' : '') +
      (desc ? '<p class="carte__fiche-desc">' + desc.innerHTML + '</p>' : '') +
      (li.dataset.plan ? '<a class="carte__fiche-plan" href="' + li.dataset.plan + '" target="_blank" rel="noopener"><img src="' + li.dataset.plan + '" alt="' + (li.dataset.planTitre || 'Plan') + '" loading="lazy"><span>' + (li.dataset.planTitre || 'Plan') + ' — toucher pour agrandir</span></a>' : '') +
      passagesA(li.id) +
      (liens ? '<p class="carte__fiche-liens">Sources : ' + liens.innerHTML + '</p>' : '');
    ficheCorps.querySelector('h2').appendChild(Lames.signets.etoile({ u: 'carte.html#' + li.id, t: l.nom, p: 'Carte et lieux' }));
    fiche.hidden = false;
    if (deplacer) {
      var besoin = kmin * Math.max(SEUILS[l.niv] * 1.05, l.type === 'region' ? 1.6 : 2.2);
      var nk = Math.max(kmin, Math.min(kmax, Math.max(k, besoin)));
      // La fiche couvre une partie de la carte : le lieu se place dans la partie restée visible.
      var m = marges();
      vole(nk, l.x + m.d / 2 / nk, l.y + m.b / 2 / nk, 650);
    }
  }
  function fermer() {
    if (fiche.hidden) return;
    fiche.hidden = true;
    if (actif) actif.el.classList.remove('etiquette--actif');
    actif = null;
    applique();
  }
  carte.querySelector('.carte__fermer').addEventListener('click', fermer);

  // ------------------------------------------------------------ trajets
  // Les listes d'étapes de la page (.trajet, écrites par src/trajets.mjs) deviennent un trait, des jalons numérotés et une fiche qui avance d'étape en étape.
  var nombres = function (s) { return s ? s.split(' ').map(function (p) { return p.split(',').map(Number); }) : []; };
  var trajets = Array.from(document.querySelectorAll('[data-trajet]')).map(function (d) {
    return {
      cle: d.getAttribute('data-trajet'), couleur: d.getAttribute('data-couleur'), nom: d.querySelector('h3').textContent, phrase: d.querySelector('.trajet__phrase').innerHTML,
      etapes: Array.from(d.querySelectorAll('.trajet__etapes > li')).map(function (li, i) {
        return { n: i + 1, li: li, nom: li.querySelector('.trajet__lieu').textContent, place: li.hasAttribute('data-x'), x: +li.getAttribute('data-x'), y: +li.getAttribute('data-y'), lieu: li.getAttribute('data-lieu'), vers: nombres(li.getAttribute('data-vers')), prevu: li.hasAttribute('data-prevu') };
      })
    };
  });
  var trajet = null, etape = 0, jalons = [], trace = null;

  // Une courbe douce qui passe par tous les points (Catmull-Rom), découpée d'étape en étape.
  function tracer(t) {
    var P = [], bouts = [];
    t.etapes.forEach(function (e) {
      if (!e.place) return;
      if (bouts.length) bouts[bouts.length - 1].fin = P.length;
      bouts.push({ e: e, debut: P.length });
      P.push([e.x, e.y]); e.vers.forEach(function (p) { P.push(p); });
    });
    var svg = '';
    bouts.forEach(function (b, i) {
      if (b.fin === undefined) return;
      var d = 'M' + P[b.debut];
      for (var j = b.debut; j < b.fin; j++) {
        var p0 = P[j - 1] || P[j], p1 = P[j], p2 = P[j + 1], p3 = P[j + 2] || p2;
        d += 'C' + [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]].map(function (v) { return v.toFixed(2); }).join(' ');
      }
      var suivante = bouts[i + 1].e;
      svg += '<g data-vers="' + suivante.n + '"' + (suivante.prevu ? ' class="est-prevu"' : '') + '><path class="trajet__bord" d="' + d + '"/><path class="trajet__trait" d="' + d + '"/></g>';
    });
    return svg;
  }
  // « 8 à 10 », « 11, 17 » : des étapes au même endroit partagent un jalon, tant qu'on n'a pas zoomé.
  function ecrireNombres(l) {
    var s = [];
    l.forEach(function (n) { var d = s[s.length - 1]; if (d && d[1] === n - 1) d[1] = n; else s.push([n, n]); });
    s = s.map(function (x) { return x[0] === x[1] ? x[0] : x[0] + '–' + x[1]; });
    return s.length > 3 ? s.slice(0, 2).join(' · ') + ' …' : s.join(' · ');
  }
  function poserJalons() {
    if (!trajet) return;
    var groupes = [];
    jalons.forEach(function (j) {
      j.px = tx + (j.e.x - X0) * k; j.py = ty + (j.e.y - Y0) * k;
      var g = groupes.find(function (g) { return Math.abs(g.px - j.px) < 26 && Math.abs(g.py - j.py) < 24; });
      if (g) g.nombres.push(j.e.n); else { j.nombres = [j.e.n]; groupes.push(j); }
      j.el.hidden = !!g;
    });
    groupes.forEach(function (g) {
      var t = ecrireNombres(g.nombres);
      if (g.texte !== t) { g.texte = t; g.el.firstChild.textContent = t; g.el.setAttribute('aria-label', (g.nombres.length > 1 ? 'Étapes ' : 'Étape ') + t + ' : ' + g.e.nom); }
      g.el.classList.toggle('jalon--actif', g.nombres.indexOf(etape) >= 0);
      g.el.style.transform = 'translate(' + g.px.toFixed(1) + 'px,' + g.py.toFixed(1) + 'px)';
    });
  }
  function fermerTrajet() {
    if (!trajet) return;
    trajet = null; etape = 0;
    jalons.forEach(function (j) { calque.removeChild(j.el); }); jalons = [];
    plan.removeChild(trace); trace = null;
    carte.classList.remove('avec-trajet');
    if (fiche.classList.contains('carte__fiche--trajet')) fermer();
    marquerBoutons();
    if (/^#trajet=/.test(location.hash)) history.replaceState(history.state, '', location.pathname);
  }
  function ouvrirTrajet(t, n) {
    if (trajet !== t) {
      fermerTrajet();
      trajet = t;
      var s = document.createElement('div');
      s.innerHTML = '<svg class="carte__trajet trajet--' + t.couleur + '" viewBox="0 0 1585 1194" width="1585" height="1194" aria-hidden="true">' + tracer(t) + '</svg>';
      trace = s.firstChild; plan.appendChild(trace);
      jalons = t.etapes.filter(function (e) { return e.place; }).map(function (e) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'jalon trajet--' + t.couleur + (e.prevu ? ' jalon--prevu' : ''); b.innerHTML = '<span></span>';
        var j = { e: e, el: b };
        b.addEventListener('click', function (ev) { ev.stopPropagation(); var i = j.nombres.indexOf(etape); montrerEtape(j.nombres[i >= 0 ? (i + 1) % j.nombres.length : 0]); });
        calque.appendChild(b);
        return j;
      });
      carte.classList.add('avec-trajet');
      marquerBoutons();
    }
    montrerEtape(n);
  }
  function encadrement(l) {
    return l.reduce(function (r, p) { return [Math.min(r[0], p[0]), Math.min(r[1], p[1]), Math.max(r[2], p[0]), Math.max(r[3], p[1])]; }, [1e9, 1e9, -1e9, -1e9]);
  }
  function pousser(r, m) { return [r[0] - m, r[1] - m, r[2] + m, r[3] + m]; }
  // n = 0 : tout le trajet ; sinon l'étape n, avec le chemin qui y mène
  function montrerEtape(n) {
    var t = trajet, e = t.etapes[n - 1], total = t.etapes.length;
    if (n && !e) return;
    etape = n;
    if (actif) { actif.el.classList.remove('etiquette--actif'); actif = null; }
    trace.classList.toggle('en-route', n > 0);
    trace.querySelectorAll('g').forEach(function (g) { var v = +g.getAttribute('data-vers'); g.classList.toggle('est-ici', v === n); g.classList.toggle('est-passe', v < n); });
    var h = Lames.echapper, nom = '<p class="carte__fiche-type voyage__nom trajet--' + t.couleur + '">' + (n ? h(t.nom.split(',')[0]) : 'Trajet') + '</p>';
    fiche.classList.add('carte__fiche--trajet');
    var pied = '<div class="voyage__pied"><button type="button" data-pas="-1"' + (n ? '' : ' disabled') + ' aria-label="Étape précédente">‹</button>' +
      '<span>' + (n ? n + ' sur ' + total : total + ' étapes') + '</span><button type="button" data-pas="1"' + (n === total ? ' disabled' : '') + (n ? ' aria-label="Étape suivante">›' : '>Commencer ›') + '</button></div>';
    if (!n) ficheCorps.innerHTML = nom + '<h2 class="carte__fiche-titre">' + h(t.nom.split(',')[0]) + '</h2><p class="carte__fiche-desc">' + t.phrase + '</p>' + pied;
    else {
      var q = function (c) { var x = e.li.querySelector(c); return x ? x.innerHTML : ''; }, approx = e.li.querySelector('.lieu__approx');
      ficheCorps.innerHTML = nom + '<h2 class="carte__fiche-titre">' + h(e.nom) + '</h2>' +
        '<p class="voyage__date">' + q('.trajet__date') + (e.prevu ? ' <span class="voyage__prevu">prévu</span>' : '') + (approx ? ' <span class="lieu__approx">' + approx.innerHTML + '</span>' : '') + '</p>' +
        '<p class="carte__fiche-desc">' + q('.trajet__texte') + '</p><p class="carte__fiche-liens">' + q('.trajet__sources') + (e.lieu ? ' · <a href="#' + e.lieu + '" data-lieu="' + e.lieu + '">le lieu</a>' : '') + '</p>' + pied;
      ficheCorps.querySelector('h2').appendChild(Lames.signets.etoile({ u: 'carte.html#trajet=' + t.cle + '/' + n, t: e.nom + ' (' + t.nom + ')', p: 'Carte et lieux' }));
    }
    fiche.hidden = false;
    history.replaceState(history.state, '', '#trajet=' + t.cle + (n ? '/' + n : ''));
    applique();
    if (!n) return cadrer.apply(null, pousser(encadrement(t.etapes.filter(function (e) { return e.place; }).map(function (e) { return [e.x, e.y]; })), 14).concat([kmax, 700]));
    if (!e.place) return;
    // Le chemin parcouru depuis l'étape d'avant ; pour le départ, le début du chemin.
    var i = n - 2; while (i >= 0 && !t.etapes[i].place) i--;
    var avant = i >= 0 ? t.etapes[i] : null, vus = [[e.x, e.y]].concat(avant ? [[avant.x, avant.y]].concat(avant.vers) : e.vers.slice(0, 2));
    var r = encadrement(vus), taille = Math.max(r[2] - r[0], r[3] - r[1]);
    cadrer.apply(null, pousser(r, Math.max(4, taille * .16)).concat([kmin * 15, 700]));
  }
  function suivre(pas, garderFocus) {
    var n = etape + pas;
    if (!trajet || n < 0 || n > trajet.etapes.length) return;
    montrerEtape(n);
    if (garderFocus) { var b = ficheCorps.querySelector('[data-pas="' + pas + '"]:not(:disabled)') || ficheCorps.querySelector('[data-pas]:not(:disabled)'); if (b) b.focus({ preventScroll: true }); }
  }
  ficheCorps.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-pas]'), a = ev.target.closest('a[data-lieu]'), p = ev.target.closest('[data-passage]');
    if (b) suivre(+b.getAttribute('data-pas'), true);
    else if (a) { ev.preventDefault(); var l = lieux.find(function (l) { return l.li.id === a.getAttribute('data-lieu'); }); if (l) { history.replaceState(history.state, '', '#' + l.li.id); choisir(l, true); } }
    else if (p) { var m = p.getAttribute('data-passage').split('/'); ouvrirTrajet(trajets.find(function (t) { return t.cle === m[0]; }), +m[1]); }
  });
  // Un glissement du doigt sur la fiche passe à l'étape voisine.
  var doigt = null;
  fiche.addEventListener('touchstart', function (ev) { doigt = ev.touches.length === 1 && etape !== null && fiche.classList.contains('carte__fiche--trajet') ? [ev.touches[0].clientX, ev.touches[0].clientY] : null; }, { passive: true });
  fiche.addEventListener('touchend', function (ev) {
    if (!doigt) return;
    var dx = ev.changedTouches[0].clientX - doigt[0], dy = ev.changedTouches[0].clientY - doigt[1];
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) suivre(dx < 0 ? 1 : -1);
    doigt = null;
  }, { passive: true });
  // « Sont passés ici » : les étapes des trajets à ce lieu
  function passagesA(id) {
    var l = trajets.map(function (t) { return { t: t, n: t.etapes.filter(function (e) { return e.lieu === id; }) }; }).filter(function (x) { return x.n.length; });
    return l.length ? '<p class="carte__fiche-passages"><span>Sont passés ici</span>' + l.map(function (x) {
      return '<button type="button" class="trajet--' + x.t.couleur + '" data-passage="' + x.t.cle + '/' + x.n[0].n + '">' + Lames.echapper(x.t.nom) + ' <small>' + (x.n.every(function (e) { return e.prevu; }) ? 'prévu' : x.n[0].li.querySelector('.trajet__date').textContent) + '</small></button>';
    }).join('') + '</p>' : '';
  }
  var groupe = carte.querySelector('.carte__trajets');
  if (groupe) trajets.forEach(function (t) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'trajet--' + t.couleur; b.setAttribute('aria-pressed', 'false'); b.textContent = t.nom.split(',')[0]; t.bouton = b;
    b.addEventListener('click', function () { if (trajet === t) fermerTrajet(); else ouvrirTrajet(t, 0); });
    groupe.appendChild(b);
  });
  function marquerBoutons() {
    trajets.forEach(function (t) { if (t.bouton) t.bouton.setAttribute('aria-pressed', String(trajet === t)); });
    // Sur un téléphone, la rangée défile : le trajet choisi reste en vue.
    if (trajet && trajet.bouton) { var r = trajet.bouton.closest('.carte__vues'); r.scrollLeft += trajet.bouton.getBoundingClientRect().left - r.getBoundingClientRect().left - 40; }
  }
  document.querySelectorAll('.trajet__lieu').forEach(function (a) {
    a.addEventListener('click', function (ev) { ev.preventDefault(); history.replaceState(history.state, '', a.getAttribute('href')); depuisAncre(); });
  });

  // ------------------------------------------------------------ souris, doigts, clavier
  var pointeurs = new Map(), dernier = null, distance0 = 0, k0 = 1, glisse = false;
  vue.addEventListener('pointerdown', function (ev) {
    if (ev.target.closest('.etiquette')) return;
    vue.setPointerCapture(ev.pointerId);
    pointeurs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    cancelAnimationFrame(anim);
    glisse = false;
    if (pointeurs.size === 2) {
      var p = Array.from(pointeurs.values());
      distance0 = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); k0 = k;
    }
    dernier = { x: ev.clientX, y: ev.clientY };
  });
  vue.addEventListener('pointermove', function (ev) {
    if (!pointeurs.has(ev.pointerId)) return;
    var avant = pointeurs.get(ev.pointerId);
    pointeurs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    var r = vue.getBoundingClientRect();
    if (pointeurs.size === 2) {
      var p = Array.from(pointeurs.values());
      var d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      var mx = (p[0].x + p[1].x) / 2 - r.left, my = (p[0].y + p[1].y) / 2 - r.top;
      tx += (ev.clientX - avant.x) / 2; ty += (ev.clientY - avant.y) / 2;
      zoomeEn(mx, my, (k0 * d / distance0) / k);
      glisse = true;
    } else {
      var dx = ev.clientX - avant.x, dy = ev.clientY - avant.y;
      if (Math.abs(ev.clientX - dernier.x) + Math.abs(ev.clientY - dernier.y) > 4) glisse = true;
      tx += dx; ty += dy;
      applique(true);
    }
  });
  function lache(ev) {
    pointeurs.delete(ev.pointerId);
    if (pointeurs.size === 1) { var p = Array.from(pointeurs.values())[0]; dernier = p; }
  }
  vue.addEventListener('pointerup', lache);
  vue.addEventListener('pointercancel', lache);
  vue.addEventListener('click', function (ev) {
    if (!glisse && !ev.target.closest('.etiquette') && !fiche.contains(ev.target)) fermer();
  });
  vue.addEventListener('wheel', function (ev) {
    ev.preventDefault();
    cancelAnimationFrame(anim);
    var r = vue.getBoundingClientRect();
    var delta = ev.deltaMode === 1 ? ev.deltaY * 33 : ev.deltaY;
    zoomeEn(ev.clientX - r.left, ev.clientY - r.top, Math.exp(-delta * 0.0018));
  }, { passive: false });
  vue.addEventListener('dblclick', function (ev) {
    if (ev.target.closest('.etiquette')) return;
    var r = vue.getBoundingClientRect();
    var p = versCarte(ev.clientX - r.left, ev.clientY - r.top);
    vole(k * 2, p.x, p.y, 400);
  });
  vue.addEventListener('keydown', function (ev) {
    var pas = 80;
    if (ev.key === 'ArrowLeft') tx += pas; else if (ev.key === 'ArrowRight') tx -= pas;
    else if (ev.key === 'ArrowUp') ty += pas; else if (ev.key === 'ArrowDown') ty -= pas;
    else if (ev.key === '+' || ev.key === '=') zoomeEn(vue.clientWidth / 2, vue.clientHeight / 2, 1.5);
    else if (ev.key === '-') zoomeEn(vue.clientWidth / 2, vue.clientHeight / 2, 1 / 1.5);
    else if (ev.key === '0') ajuste(false);
    else if (ev.key === 'Escape') fermer();
    else return;
    ev.preventDefault();
    applique(true);
  });

  // ------------------------------------------------------------ outils
  carte.querySelectorAll('[data-zoom]').forEach(function (b) {
    b.addEventListener('click', function () {
      var p = versCarte(vue.clientWidth / 2, vue.clientHeight / 2);
      vole(k * (b.getAttribute('data-zoom') === '1' ? 1.8 : 1 / 1.8), p.x, p.y, 350);
    });
  });
  carte.querySelectorAll('[data-aller]').forEach(function (b) {
    b.addEventListener('click', function () {
      var cible = b.getAttribute('data-aller');
      var cadres = { vapeur: [770, 790, 1190, 1090], comtes: [815, 842, 935, 926], 'haute-foret': [430, 60, 760, 330], cormyr: [780, 260, 1130, 520] };
      if (cadres[cible]) cadrer.apply(null, cadres[cible]);
      else vole(kmin, X0 + CW / 2, Y0 + CH / 2);
    });
  });
  carte.querySelectorAll('[data-calque]').forEach(function (cb) {
    if (cb.tagName !== 'INPUT') return;
    var nom = cb.getAttribute('data-calque');
    function maj() {
      if (nom === 'livre') {
        var img = plan.querySelector('.carte__livre');
        if (cb.checked && !img) {
          img = document.createElement('img');
          img.className = 'carte__livre'; img.alt = ''; img.draggable = false;
          img.width = CW; img.height = CH;
          img.src = carte.getAttribute('data-livre');
          plan.appendChild(img);
        }
        carte.classList.toggle('avec-livre', cb.checked);
      } else carte.classList.toggle('sans-' + nom, !cb.checked);
    }
    cb.addEventListener('change', maj);
    maj();
  });
  // Plein écran : la carte seule ; le bouton Retour du téléphone en sort.
  var plein = carte.querySelector('.carte__plein');
  function mettrePlein(oui) {
    carte.classList.toggle('carte--plein', oui);
    document.documentElement.classList.toggle('sans-defilement', oui);
    plein.setAttribute('aria-pressed', String(oui));
    plein.setAttribute('aria-label', oui ? 'Quitter le plein écran' : 'Carte en plein écran');
  }
  if (plein) {
    plein.addEventListener('click', function () {
      if (carte.classList.contains('carte--plein')) { if (history.state && history.state.cartePleine) history.back(); else mettrePlein(false); }
      else { mettrePlein(true); history.pushState({ cartePleine: true }, ''); }
    });
    window.addEventListener('popstate', function () { if (carte.classList.contains('carte--plein')) mettrePlein(false); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && carte.classList.contains('carte--plein') && fiche.hidden) plein.click(); });
  }
  var champ = carte.querySelector('.carte__cherche input');
  function chercher() {
    var q = sansAccents(champ.value.trim());
    if (!q) return;
    var visible = function (l) { return l.el.offsetParent !== null || getComputedStyle(l.el).display !== 'none'; };
    var l = lieux.find(function (l) { return l.cle === q && visible(l); }) ||
      lieux.find(function (l) { return l.cle.indexOf(q) === 0 && visible(l); }) ||
      lieux.find(function (l) { return l.cle.indexOf(q) !== -1 && visible(l); });
    if (l) { choisir(l, true); champ.blur(); }
  }
  champ.addEventListener('change', chercher);
  champ.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); chercher(); } });

  // ------------------------------------------------------------ démarrage
  function depuisAncre() {
    var id = decodeURIComponent(location.hash.slice(1)), m = /^trajet=([\w-]+)(?:\/(\d+))?$/.exec(id);
    var t = m && trajets.find(function (t) { return t.cle === m[1]; });
    var l = !m && id && lieux.find(function (l) { return l.li.id === id; });
    if (t) ouvrirTrajet(t, +m[2] || 0);
    else if (l) choisir(l, true);
    else return;
    // Le navigateur déplie la liste et descend jusqu'au lieu : on la referme et on remonte à la carte, où sa fiche est ouverte.
    var montrer = function () { var d = l && l.li.closest('details'); if (d) d.open = false; carte.scrollIntoView({ block: 'start' }); };
    montrer();
    if (document.readyState !== 'complete') window.addEventListener('load', function () { setTimeout(montrer, 60); }); else setTimeout(montrer, 60);
  }
  var pret = false;
  if ('ResizeObserver' in window) new ResizeObserver(function () { if (pret) ajuste(true); }).observe(vue);
  else window.addEventListener('resize', function () { if (pret) ajuste(true); });
  ajuste(false);
  // Sur un téléphone, tout Faerûn est illisible : on ouvre sur le Lac de Vapeur.
  if (vue.clientWidth < 720) { k = Math.min(kmax, vue.clientWidth / 300); centrer(925, 930); applique(); }
  pret = true;
  carte.classList.add('carte--prete');
  window.addEventListener('hashchange', depuisAncre);
  depuisAncre();
})();
