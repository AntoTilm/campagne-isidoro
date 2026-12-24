// Index des règles (index-regles.html) : garder les lignes qui contiennent tous les mots tapés, en français ou en anglais,
// ou celles d'un livre ; ouvrir la bonne rubrique quand l'adresse mène à une ligne (#r-…) ; garder une ligne en signet.
(function () {
  'use strict';
  var zone = document.getElementById('regles');
  if (!zone || !window.Lames) return;
  var plat = Lames.aplatir, champs = {}, compte = zone.querySelector('.regles__compte'), repos = compte.innerHTML;
  zone.querySelectorAll('[data-filtre]').forEach(function (c) { champs[c.getAttribute('data-filtre')] = c; });
  var replis = Array.prototype.map.call(zone.querySelectorAll('details'), function (d) { return { d: d, ouvert: d.open }; });
  var titre = function (d) { return d ? d.querySelector('summary > :first-child').textContent : ''; };
  // Toutes les lignes, lues à la première recherche seulement : la page s'ouvre plus vite.
  var lignes = null;
  function lireLignes() {
    lignes = Array.prototype.map.call(zone.querySelectorAll('.regles__liste > li'), function (li) {
      var tete = li.querySelector('.regle__tete'), bloc = li.closest('.regles__bloc'), rubrique = li.closest('.regles__rubrique');
      return {
        li: li, nom: plat(tete.querySelector('b').textContent), livres: ' ' + li.getAttribute('data-l') + ' ',
        texte: plat(li.textContent + ' ' + (li.getAttribute('data-m') || '')), autour: plat(titre(rubrique) + ' ' + titre(bloc)), bloc: bloc, rubrique: rubrique
      };
    });
  }
  var comptes = Array.prototype.map.call(zone.querySelectorAll('.regles__rubrique, .regles__bloc'), function (d) { var c = d.querySelector('.repli__compte'); return { d: d, c: c, n: c.textContent }; });
  var familles = zone.querySelectorAll('.regles__famille'), filtre = false;
  var VIDES = ' de du des la le les un une et ou en au aux the of ';

  function montrer() {
    var q = champs.mots.value.trim(), livre = champs.livre.value;
    var mots = plat(q).trim().split(' ').filter(function (m) { return (m.length > 1 || /\d/.test(m)) && VIDES.indexOf(' ' + m + ' ') < 0; });
    // Un mot au pluriel trouve aussi le singulier ; un mot peut être dans le titre de la rubrique (« domaine force »).
    var formes = mots.map(function (m) { return m.length > 4 ? m.replace(/[sx]$/, '') : m; });
    if (!mots.length && !livre) { if (filtre) ranger(); adresser(''); return; }
    if (!lignes) lireLignes();
    var n = 0, nommees = 0, cle = ' ' + formes.join(' ');
    lignes.forEach(function (l) {
      l.ici = (!livre || l.livres.indexOf(' ' + livre + ' ') >= 0) && formes.every(function (m) { return l.texte.indexOf(' ' + m) >= 0 || l.autour.indexOf(' ' + m) >= 0; });
      if (l.ici) { n++; if (cle.length > 1 && l.nom.indexOf(cle) === 0) nommees++; }
    });
    var parDetail = new Map(), pousser = function (d) { if (d) parDetail.set(d, (parDetail.get(d) || 0) + 1); };
    lignes.forEach(function (l) { l.li.hidden = !l.ici; if (l.ici) { pousser(l.bloc); pousser(l.rubrique); } });
    comptes.forEach(function (x) { var k = parDetail.get(x.d) || 0; x.d.hidden = !k; x.c.textContent = k || x.n; });
    // Peu de réponses : tout s'ouvre. Beaucoup : seulement les rubriques où un nom commence par ce qu'on a tapé.
    comptes.forEach(function (x) {
      x.d.open = n <= 60 || lignes.some(function (l) { return l.ici && (l.bloc === x.d || l.rubrique === x.d) && l.nom.indexOf(cle) === 0 && mots.length; }) && nommees < 60;
    });
    familles.forEach(function (f) { f.hidden = !f.querySelector('.regles__rubrique:not([hidden])'); });
    compte.innerHTML = (n ? '<b>' + n + ' entrée' + (n > 1 ? 's' : '') + '</b>' : 'Rien dans l’index' + (mots.length > 1 ? ' avec tous ces mots' : '') + '.') + (n ? ' · ' : ' ') + '<button type="button" data-effacer>Tout effacer</button>';
    filtre = true; zone.classList.add('regles--filtrees');
    adresser([['mots', q], ['livre', livre]].filter(function (x) { return x[1]; }).map(function (x) { return x[0] + '=' + encodeURIComponent(x[1]); }).join('&'));
  }
  function ranger() {   // sans filtre, la page reprend ses rubriques repliées
    lignes.forEach(function (l) { l.li.hidden = false; });
    comptes.forEach(function (x) { x.d.hidden = false; x.c.textContent = x.n; });
    familles.forEach(function (f) { f.hidden = false; });
    replis.forEach(function (r) { r.d.open = r.ouvert; });
    compte.innerHTML = repos; filtre = false; zone.classList.remove('regles--filtrees');
  }
  function adresser(e) { if (e || /=/.test(location.hash)) history.replaceState(history.state, '', e ? '#' + e : location.pathname + location.search); }
  function effacer() { champs.mots.value = ''; champs.livre.value = ''; }

  // Une étoile au bout de chaque ligne, posée seulement quand sa rubrique s'ouvre.
  function etoiler(d) {
    if (d.open) d.querySelectorAll(':scope > .repli__corps > .regles__liste > li').forEach(function (li) {
      if (!li.querySelector('.etoile')) li.appendChild(Lames.signets.etoile({ u: Lames.signets.page + '#' + li.id, t: li.querySelector('.regle__tete b').textContent, p: Lames.signets.titrePage }));
    });
  }
  zone.addEventListener('toggle', function (ev) { etoiler(ev.target); }, true);

  // « #mots=… », « #livre=CD » : les filtres ; « #r-… » : une ligne, dans sa rubrique ouverte.
  function lireAdresse() {
    var a = location.hash.slice(1), li = /^r-/.test(a) && document.getElementById(a);
    zone.querySelectorAll('.est-vise').forEach(function (x) { x.classList.remove('est-vise'); });
    if (/=/.test(a)) {
      effacer();
      a.split('&').forEach(function (x) { var i = x.indexOf('='), c = champs[x.slice(0, i)]; if (i > 0 && c) try { c.value = decodeURIComponent(x.slice(i + 1)); } catch (e) { /* adresse mal formée */ } });
      montrer();
      return;
    }
    if (!li) return;
    if (filtre) { effacer(); ranger(); }
    for (var d = li.parentElement.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
    li.classList.add('est-vise');
    li.scrollIntoView({ block: 'center' });
  }
  var minuterie;
  champs.mots.addEventListener('input', function () { clearTimeout(minuterie); minuterie = setTimeout(montrer, 140); });
  champs.mots.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Enter') return;
    clearTimeout(minuterie); montrer(); champs.mots.blur();
    if (filtre && compte.getBoundingClientRect().top > innerHeight / 3) compte.scrollIntoView({ block: 'start' });   // au téléphone, les réponses d'abord
  });
  champs.livre.addEventListener('change', montrer);
  compte.addEventListener('click', function (ev) { if (ev.target.closest('[data-effacer]')) { effacer(); montrer(); champs.mots.focus(); } });
  window.addEventListener('hashchange', lireAdresse);
  if (champs.mots.value) montrer();   // on a tapé avant que la page soit prête
  lireAdresse();
  zone.querySelectorAll('details[open]').forEach(etoiler);   // le navigateur a pu ouvrir lui-même celle de l'adresse
})();
