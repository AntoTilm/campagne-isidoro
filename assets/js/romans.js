// Romans (bibliotheque.html) : retrouver un livre par un nom qu'il cite, un thème, une série ou son lien avec la campagne.
// Les livres sont dans la page ; les noms cités et leurs chapitres viennent de passages-romans.js, chargé au premier mot tapé.
(function () {
  'use strict';
  var zone = document.getElementById('romans');
  if (!zone || !window.Lames) return;
  var h = Lames.echapper, plat = Lames.aplatir, PREMIERS = 12;
  var liste = zone.querySelector('.romans__liste'), compte = zone.querySelector('.romans__compte');
  var suite = zone.querySelector('.romans__suite'), boutonSuite = suite.querySelector('button');
  var champs = {};
  zone.querySelectorAll('[data-filtre]').forEach(function (c) { champs[c.getAttribute('data-filtre')] = c; });
  var livres = Array.prototype.map.call(liste.children, function (li, rang) {
    var themes = {};
    (li.getAttribute('data-themes') || '').split(' ').forEach(function (t) { var i = t.lastIndexOf(':'); if (i > 0) themes[t.slice(0, i)] = +t.slice(i + 1); });
    return { li: li, rang: rang, n: +li.id.slice(2), lien: li.getAttribute('data-lien'), serie: li.getAttribute('data-serie'), themes: themes, texte: plat(li.textContent), cite: null };
  });
  var noms = null, fiches = null, tout = false, tour = 0;

  // Les noms de l'index où tous les mots tapés se trouvent : numéro du livre -> [[nom, chapitres], …]
  function citations(mots) {
    var par = {};
    noms.forEach(function (x) {
      if (!mots.every(function (m) { return x.plat.indexOf(' ' + m) >= 0; })) return;
      x.livres.forEach(function (l) { (par[l.n] = par[l.n] || []).push([x.nom, l.ch]); });
    });
    return par;
  }
  // Dans le texte des fiches, le premier passage qui réunit les mots : numéro du livre -> { u: adresse, t: texte }.
  // « Ni Velsharoon ni Lathandre n'y jouent de rôle » n'en est pas un : on lit la phrase entière.
  var ABSENT = /(^|[\s(])(ni|sans|aucune?|rien|pas d[eu’']|quasi nul|ne (touche|cite|parle))(?=[\s,])|n[’']appara/i;
  function absent(texte, ou) {
    var d = Math.max(texte.lastIndexOf('. ', ou), 0), f = texte.indexOf('. ', ou);
    return ABSENT.test(texte.slice(d, f < 0 ? texte.length : f));
  }
  function mentions(mots, regles) {
    var par = {};
    fiches.forEach(function (f) {
      if (par[f.n] || !mots.every(function (m) { return f.plat.indexOf(' ' + m) >= 0; })) return;
      var ici = Lames.trouver(f.texte, regles)[0];
      if (ici && !absent(f.texte, ici[0])) par[f.n] = { u: f.url, t: f.texte };
    });
    return par;
  }
  function nombreDe(ch) {   // « 2–4, 7 » : quatre chapitres
    return String(ch).split(',').reduce(function (s, x) { var b = x.trim().split(/[–-]/); return s + (b.length > 1 ? Math.max(1, b[1] - b[0] + 1) : 1); }, 0);
  }
  function montrer() {
    var q = champs.nom.value.trim(), mots = plat(q).trim().split(' ').filter(function (m) { return m.length > 1 || /\d/.test(m); });
    var theme = champs.theme.value, serie = champs.serie.value, lien = champs.lien.value;
    var regles = Lames.regles(mots.map(function (m) { return m.length > 2 ? m + '*' : m; }));
    var par = mots.length && noms ? citations(mots) : {}, dits = mots.length && fiches ? mentions(mots, regles) : {};
    var gardes = livres.filter(function (l) {
      if ((theme && !(theme in l.themes)) || (serie && l.serie !== serie) || (lien && l.lien !== lien)) return false;
      l.cite = par[l.n] || null;
      l.poids = l.cite ? l.cite.reduce(function (s, c) { return s + nombreDe(c[1]); }, 0) : 0;
      l.dit = mots.length && mots.every(function (m) { return l.texte.indexOf(' ' + m) >= 0; });
      l.mention = !l.cite && dits[l.n] || null;
      return !mots.length || l.cite || l.dit || l.mention;
    });
    gardes.sort(function (a, b) {
      if (mots.length) return (b.dit ? 1000 : 0) + b.poids - (a.dit ? 1000 : 0) - a.poids || a.rang - b.rang;
      return theme ? a.themes[theme] - b.themes[theme] : serie ? a.n - b.n : a.rang - b.rang;
    });
    var filtre = mots.length || theme || serie || lien, n = tout || (filtre && gardes.length <= 2 * PREMIERS) ? gardes.length : PREMIERS;
    livres.forEach(function (l) { l.li.hidden = true; var c = l.li.querySelector('.roman__cite'); if (c) l.li.removeChild(c); });
    gardes.forEach(function (l, i) {
      l.li.hidden = i >= n;
      liste.appendChild(l.li);
      if (i >= n || !(l.cite || l.mention)) return;
      var p = document.createElement('p'), fiche = l.li.querySelector('a').getAttribute('href'); p.className = 'roman__cite';
      if (l.cite) {
        var c = l.cite.sort(function (a, b) { return a[0].length - b[0].length; });
        p.innerHTML = c.slice(0, 4).map(function (x) { return '<b>' + h(x[0]) + '</b>' + (x[1] ? ' ch.\u00A0' + h(x[1]) : ''); }).join(' · ') + (c.length > 4 ? ' · et ' + (c.length - 4) + ' autres noms' : '') + ' <a href="' + h(fiche) + '#noms-et-chapitres">Les chapitres</a>';
      } else p.innerHTML = Lames.extrait(l.mention.t, regles, 200) + ' <a href="' + h(l.mention.u) + '">Dans la fiche</a>';
      l.li.appendChild(p);
    });
    compte.innerHTML = !gardes.length ? (mots.length && !noms ? 'Recherche dans l’index des noms…' : 'Aucun roman ne correspond.') :
      (filtre ? '<b>' + gardes.length + ' roman' + (gardes.length > 1 ? 's' : '') + '</b>' + (mots.length && par && Object.keys(par).length ? ', du plus au moins concerné' : '') : 'Les plus utiles à la campagne d’abord') + (filtre ? ' · <button type="button" data-effacer>Tout effacer</button>' : '');
    suite.hidden = n >= gardes.length;
    boutonSuite.textContent = 'Voir les ' + (gardes.length - n) + ' autres romans';
    // La page d'arrivée surligne le nom cherché.
    if (mots.length) { liste.setAttribute('data-surligner', q); liste.setAttribute('data-nom', q); } else liste.removeAttribute('data-surligner');
    var e = [['nom', q], ['theme', theme], ['serie', serie], ['lien', lien]].filter(function (x) { return x[1]; }).map(function (x) { return x[0] + '=' + encodeURIComponent(x[1]); }).join('&');
    if (e || /=/.test(location.hash)) history.replaceState(history.state, '', e ? '#' + e : location.pathname + location.search);
  }
  function filtrer() {
    var moi = ++tour;
    tout = false; montrer();
    if (champs.nom.value.trim().length < 2 || noms) return;
    Lames.passages('romans').then(function (R) {
      noms = R.noms.map(function (x) { return { nom: x[0], plat: plat(x[0]), livres: x[2].split(';').filter(Boolean).map(function (y) { var i = y.indexOf(':'); return { n: +y.slice(0, i), ch: y.slice(i + 1) }; }) }; });
      fiches = [];
      R.sections.forEach(function (x) { x.passages.forEach(function (y) { fiches.push({ n: x.page.numero, url: x.url, texte: y.texte, plat: plat(y.texte) }); }); });
      if (moi === tour) montrer();
    }, function () { if (moi === tour) compte.textContent = 'L’index des noms ne se charge qu’avec une connexion.'; });
  }

  // L'adresse garde les filtres (« #nom=Velsharoon »). « #n-64 » (ou l'ancienne « #n-64-… ») mène au livre dans la liste.
  function lireAdresse() {
    var a = location.hash.slice(1), livre = a.match(/^n-(\d+)/);
    if (livre) {
      tout = true; montrer();
      var li = document.getElementById('n-' + livre[1]);
      if (li) { li.classList.add('est-vise'); li.scrollIntoView({ block: 'center' }); }
      return;
    }
    Object.keys(champs).forEach(function (c) { champs[c].value = ''; });
    a.split('&').forEach(function (x) { var i = x.indexOf('='), c = champs[x.slice(0, i)]; if (i > 0 && c) try { c.value = decodeURIComponent(x.slice(i + 1)); } catch (e) { /* adresse mal formée */ } });
    filtrer();
  }
  var minuterie;
  champs.nom.addEventListener('input', function () { clearTimeout(minuterie); minuterie = setTimeout(filtrer, 140); });
  champs.nom.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Enter') return;
    clearTimeout(minuterie); filtrer(); champs.nom.blur();
    if (champs.nom.value.trim() && compte.getBoundingClientRect().top > innerHeight / 3) compte.scrollIntoView({ block: 'start' });   // au téléphone, les romans d'abord
  });
  ['theme', 'serie', 'lien'].forEach(function (c) { champs[c].addEventListener('change', filtrer); });
  boutonSuite.addEventListener('click', function () { tout = true; montrer(); });
  compte.addEventListener('click', function (ev) { if (ev.target.closest('[data-effacer]')) { Object.keys(champs).forEach(function (c) { champs[c].value = ''; }); filtrer(); } });
  window.addEventListener('hashchange', lireAdresse);
  zone.querySelector('.catalogue__filtres').hidden = false;
  lireAdresse();
})();
