// Les Lames de Tymora — recherche hors ligne et petits conforts de lecture.
(function () {
  'use strict';
  var racine = document.body.getAttribute('data-racine') || '';

  // ------------------------------------------------------------ passages repliés
  // Un lien vers un passage replié (déroulé d'une séance, section « repli », fiche) — sommaire, recherche,
  // autre page — ouvre d'abord tout ce qui le cache. Les lieux de la carte sont laissés à carte.js.
  function ouvrirAutour(cible) {
    var ouvert = false;
    for (var d = cible.closest('details'); d; d = d.parentElement ? d.parentElement.closest('details') : null) {
      if (!d.open) { d.open = true; ouvert = true; }
    }
    return ouvert;
  }
  function cibleDe(hash) {
    var c = hash && hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
    return c && !c.matches('li[data-carte]') ? c : null;
  }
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

  // ------------------------------------------------------------ onglets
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

  // ------------------------------------------------------------ sommaire
  var sommaire = document.querySelector('.sommaire details');
  if (sommaire && window.matchMedia('(max-width: 1099px)').matches) sommaire.removeAttribute('open');

  var liens = Array.prototype.slice.call(document.querySelectorAll('.sommaire a'));
  if (liens.length && 'IntersectionObserver' in window) {
    var parId = {};
    liens.forEach(function (a) { parId[decodeURIComponent(a.hash.slice(1))] = a; });
    var visibles = new Set();
    var obs = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (e) { if (e.isIntersecting) visibles.add(e.target.id); else visibles.delete(e.target.id); });
      var titres = document.querySelectorAll('.texte h2[id], .texte h3[id]');
      var courant = null;
      for (var i = 0; i < titres.length; i++) {
        if (titres[i].getBoundingClientRect().top < window.innerHeight * 0.35) courant = titres[i].id;
      }
      liens.forEach(function (a) { a.classList.remove('actif'); });
      if (courant && parId[courant]) parId[courant].classList.add('actif');
    }, { rootMargin: '0px 0px -60% 0px' });
    document.querySelectorAll('.texte h2[id], .texte h3[id]').forEach(function (h) { obs.observe(h); });
  }

  // ------------------------------------------------------------ recherche
  var champ = document.getElementById('recherche');
  var boite = document.getElementById('recherche-resultats');
  if (!champ || !boite) return;

  var index = null, chargement = null, actif = -1, synonymes = {};

  function normaliser(s) {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, "'");
  }
  function charger() {
    if (index) return Promise.resolve(index);
    if (chargement) return chargement;
    chargement = new Promise(function (ok, ko) {
      var s = document.createElement('script');
      s.src = racine + 'assets/js/recherche-index.js';
      s.onload = function () {
        index = (window.RECHERCHE || []).map(function (e) {
          return { p: e.p, s: e.s, u: e.u, x: e.x, v: e.v || '', n: normaliser(e.p + ' ' + e.s + ' ' + e.x + ' ' + (e.k || '')), t: normaliser(e.p + ' ' + e.s), k: normaliser(e.k || '') };
        });
        // Synonymes : groupes de mots équivalents (orthographes, fautes de dictée, termes VO).
        (window.SYNONYMES || []).forEach(function (groupe) {
          var g = groupe.map(normaliser);
          g.forEach(function (m) { synonymes[m] = (synonymes[m] || []).concat(g); });
        });
        ok(index);
      };
      s.onerror = ko;
      document.head.appendChild(s);
    });
    return chargement;
  }
  function echapper(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function extrait(texte, mots) {
    var n = normaliser(texte);
    var pos = -1;
    for (var i = 0; i < mots.length && pos < 0; i++) pos = n.indexOf(mots[i]);
    var debut = Math.max(0, pos - 70);
    var morceau = texte.slice(debut, debut + 220);
    var nm = normaliser(morceau);
    var marques = [];
    mots.forEach(function (m) {
      var j = 0;
      while ((j = nm.indexOf(m, j)) !== -1) { marques.push([j, j + m.length]); j += m.length; }
    });
    marques.sort(function (a, b) { return a[0] - b[0]; });
    var html = '', curseur = 0;
    marques.forEach(function (m) {
      if (m[0] < curseur) return;
      html += echapper(morceau.slice(curseur, m[0])) + '<mark>' + echapper(morceau.slice(m[0], m[1])) + '</mark>';
      curseur = m[1];
    });
    html += echapper(morceau.slice(curseur));
    return (debut > 0 ? '… ' : '') + html + (debut + 220 < texte.length ? ' …' : '');
  }
  function alternatives(mot) {
    var res = [mot];
    Object.keys(synonymes).forEach(function (cle) {
      if (cle === mot || (mot.length >= 4 && cle.indexOf(mot) === 0)) res = res.concat(synonymes[cle]);
    });
    return res.filter(function (m, i) { return res.indexOf(m) === i; });
  }
  function chercher(q) {
    var mots = normaliser(q).split(/\s+/).filter(function (m) { return m.length > 1; });
    if (!mots.length) { fermer(); return; }
    charger().then(function (idx) {
      var res = [];
      idx.forEach(function (e) {
        var score = 0;
        for (var i = 0; i < mots.length; i++) {
          var variantes = alternatives(mots[i]), trouve = false;
          for (var j = 0; j < variantes.length; j++) {
            var w = variantes[j];
            if (e.n.indexOf(w) === -1) continue;
            trouve = true;
            if (e.t.indexOf(w) !== -1) score += 5;
            if (e.k.indexOf(w) !== -1) score += 3;
            score += Math.min(5, e.n.split(w).length - 1);
            break;
          }
          if (!trouve) return;
        }
        res.push({ e: e, score: score });
      });
      res.sort(function (a, b) { return b.score - a.score; });
      afficher(res.slice(0, 30), mots.reduce(function (t, m) { return t.concat(alternatives(m)); }, []));
    });
  }
  function afficher(res, mots) {
    actif = -1;
    if (!res.length) {
      boite.innerHTML = '<p class="recherche__vide">Rien trouvé. Essayez aussi une orthographe proche (Saelmur, Alcatar, Kismet…).</p>';
    } else {
      boite.innerHTML = '<ol>' + res.map(function (r) {
        var lieu = r.e.p + (r.e.s && r.e.s !== r.e.p ? ' — ' + r.e.s : '');
        return '<li><a href="' + racine + r.e.u + '"><span class="recherche__lieu">' + echapper(lieu) + '</span><span class="recherche__extrait">' + extrait(r.e.x, mots) + '</span></a></li>';
      }).join('') + '</ol>';
    }
    boite.hidden = false;
    champ.setAttribute('aria-expanded', 'true');
  }
  function fermer() { boite.hidden = true; boite.innerHTML = ''; champ.setAttribute('aria-expanded', 'false'); }
  function deplacer(d) {
    var items = boite.querySelectorAll('a');
    if (!items.length) return;
    if (actif >= 0) items[actif].classList.remove('actif');
    actif = (actif + d + items.length) % items.length;
    items[actif].classList.add('actif');
    items[actif].scrollIntoView({ block: 'nearest' });
  }

  // Sur téléphone, la recherche se cache derrière la loupe du bandeau.
  var bandeau = document.querySelector('.bandeau');
  var loupe = document.querySelector('.recherche__ouvrir');
  function montrerRecherche(ouvrir) {
    if (!bandeau || !loupe) return;
    bandeau.classList.toggle('bandeau--recherche', ouvrir);
    loupe.setAttribute('aria-expanded', String(ouvrir));
  }
  if (loupe) loupe.addEventListener('click', function () {
    var ouvrir = !bandeau.classList.contains('bandeau--recherche');
    montrerRecherche(ouvrir);
    if (ouvrir) champ.focus(); else { fermer(); champ.value = ''; }
  });

  var minuterie;
  champ.addEventListener('focus', function () { charger(); });
  champ.addEventListener('input', function () {
    clearTimeout(minuterie);
    var q = champ.value;
    minuterie = setTimeout(function () { chercher(q); }, 120);
  });
  champ.addEventListener('keydown', function (ev) {
    if (ev.key === 'ArrowDown') { ev.preventDefault(); deplacer(1); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); deplacer(-1); }
    else if (ev.key === 'Enter') {
      var items = boite.querySelectorAll('a');
      if (items.length) { ev.preventDefault(); window.location.href = items[Math.max(0, actif)].href; }
    } else if (ev.key === 'Escape') { fermer(); champ.blur(); }
  });
  document.addEventListener('click', function (ev) {
    if (!ev.target.closest || !ev.target.closest('.recherche, .recherche__ouvrir')) fermer();
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === '/' && document.activeElement !== champ && !/input|textarea/i.test(document.activeElement.tagName)) {
      ev.preventDefault(); montrerRecherche(true); champ.focus();
    }
  });
})();

// Bulle d'aperçu : dans les séances et le journal, toucher un nom lié (personnage, lieu) dit qui ou ce que c'est,
// sans quitter la page. Un second toucher sur le même nom, ou le lien de la bulle, ouvre la fiche.
(function () {
  'use strict';
  if (!document.querySelector('a.lien-fiche')) return;
  var racine = document.body.getAttribute('data-racine') || '';
  var bulle = null, lienActif = null, chargement = null;
  function charger() {
    if (window.FICHES) return Promise.resolve(window.FICHES);
    if (!chargement) chargement = new Promise(function (ok, ko) {
      var s = document.createElement('script');
      s.src = racine + 'assets/js/fiches-index.js';
      s.onload = function () { ok(window.FICHES || {}); };
      s.onerror = ko;
      document.head.appendChild(s);
    });
    return chargement;
  }
  function echapper(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function fermer() {
    if (bulle) { bulle.parentNode.removeChild(bulle); bulle = null; }
    lienActif = null;
  }
  function ouvrir(a, f) {
    fermer();
    bulle = document.createElement('div');
    bulle.className = 'bulle';
    bulle.setAttribute('role', 'dialog');
    bulle.setAttribute('aria-label', f.n);
    bulle.innerHTML = (f.c ? '<p class="bulle__camp">' + echapper(f.c) + '</p>' : '') +
      '<p class="bulle__nom">' + echapper(f.n) + '</p>' +
      (f.q ? '<p class="bulle__texte">' + echapper(f.q) + '</p>' : '') +
      (f.e ? '<p class="bulle__texte"><span class="bulle__label">Où il en est</span> ' + echapper(f.e) + '</p>' : '') +
      '<p class="bulle__lien"><a href="' + echapper(a.getAttribute('href')) + '">' + (f.c === 'Lieu' ? 'Voir sur la carte' : 'Ouvrir la fiche') + ' →</a></p>' +
      '<button type="button" class="bulle__fermer" aria-label="Fermer">×</button>';
    document.body.appendChild(bulle);
    var r = a.getBoundingClientRect();
    var vue = document.documentElement.clientWidth;
    var largeur = Math.min(340, vue - 24);
    bulle.style.width = largeur + 'px';
    bulle.style.left = (window.scrollX + Math.min(Math.max(12, r.left), vue - largeur - 12)) + 'px';
    var h = bulle.offsetHeight;
    var dessous = r.bottom + 8 + h <= window.innerHeight || r.top - 8 - h < 0;
    bulle.style.top = (window.scrollY + (dessous ? r.bottom + 8 : r.top - 8 - h)) + 'px';
    lienActif = a;
    bulle.querySelector('.bulle__fermer').addEventListener('click', function () { var l = lienActif; fermer(); if (l) l.focus(); });
  }
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a.lien-fiche');
    if (a && !(ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button)) {
      if (a === lienActif) return; // second toucher : on suit le lien
      ev.preventDefault();
      charger().then(function (F) {
        var f = F[decodeURIComponent((a.hash || '').slice(1))];
        if (f) ouvrir(a, f); else location.href = a.href;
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

// Journal : « Télécharger en PDF » ouvre l'impression du navigateur (Enregistrer au format PDF), mise en page manuscrite
// Le nom du fichier PDF proposé vient du titre du document : on y met le titre du journal (« Journal d'Isidoro - Aventure 2 »).
document.querySelectorAll('[data-imprimer]').forEach((b) => b.addEventListener('click', () => {
  const h1 = document.querySelector('.entete h1');
  if (h1) document.title = h1.textContent.replace(/[’‘]/g, "'").replace(/\s*[—–·:]\s*/g, ' - ').replace(/[\\/?*"<>|]/g, '').replace(/\s+/g, ' ').trim();
  window.print();
}));

// Écran de jeu (Les héros → En jeu) : construit à partir du bloc #ecran-donnees ; l'état de la partie
// (points de vie, cases cochées, sorts préparés, effets) est gardé dans le navigateur.
(function () {
  'use strict';
  var hote = document.getElementById('ecran-jeu');
  var source = document.getElementById('ecran-donnees');
  if (!hote || !source) return;
  var D;
  try { D = JSON.parse(source.textContent); } catch (e) { hote.innerHTML = '<p>Données de l’écran illisibles.</p>'; return; }
  var CLE = 'lames-ecran-' + D.cle;
  var etat = {};
  try { etat = JSON.parse(localStorage.getItem(CLE) || '{}') || {}; } catch (e) { etat = {}; }
  function sauver() { try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch (e) { /* stockage indisponible : l'écran marche quand même */ } }
  function defaut(cle, val) { if (etat[cle] === undefined) etat[cle] = val; return etat[cle]; }
  defaut('pvMax', D.pvMax);
  defaut('pv', D.pvMax);
  defaut('pvTemp', 0);
  defaut('renvois', 0);
  defaut('supreme', 0);
  defaut('unParJour', {});
  defaut('coches', {});
  defaut('prepares', {});
  defaut('effets', []);
  defaut('conso', {});
  D.sorts.forEach(function (n) { if (!etat.prepares[n.niveau]) etat.prepares[n.niveau] = n.prepares.slice(); });
  D.consommables.forEach(function (c) { if (etat.conso[c[0]] === undefined) etat.conso[c[0]] = c[1]; });

  function el(tag, attrs, enfants) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'texte') n.textContent = attrs[k];
      else if (k.indexOf('on') === 0) n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (enfants || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function bouton(texte, action, classe) { return el('button', { type: 'button', 'class': 'ecran__bouton' + (classe ? ' ' + classe : ''), texte: texte, onclick: function () { action(); sauver(); dessiner(); } }); }
  function carte(titre, enfants, classe) { return el('section', { 'class': 'ecran__carte' + (classe ? ' ' + classe : '') }, [el('h2', { 'class': 'ecran__titre', texte: titre })].concat(enfants)); }
  function grille(paires) { return el('dl', { 'class': 'ecran__grille' }, [].concat.apply([], paires.map(function (p) { return [el('dt', { texte: p[0] }), el('dd', { texte: p[1] })]; }))); }
  function cases(total, coches, basculer, libelle) {
    var ligne = el('div', { 'class': 'ecran__cases', role: 'group', 'aria-label': libelle });
    for (var i = 0; i < total; i++) {
      (function (i) {
        ligne.appendChild(el('button', { type: 'button', 'class': 'ecran__case' + (i < coches ? ' est-cochee' : ''), 'aria-pressed': String(i < coches), 'aria-label': libelle + ' ' + (i + 1), onclick: function () { basculer(i); sauver(); dessiner(); } }));
      })(i);
    }
    return ligne;
  }
  function nombre(valeur, min) { var v = parseInt(valeur, 10); return isNaN(v) ? null : Math.max(min === undefined ? -999 : min, v); }

  // Renvoi des morts-vivants (Manuel des Joueurs) : le test donne le DV maximum affecté, relatif au niveau.
  function dvMax(test) {
    var paliers = [[0, -4], [3, -3], [6, -2], [9, -1], [12, 0], [15, 1], [18, 2], [21, 3]];
    for (var i = 0; i < paliers.length; i++) if (test <= paliers[i][0]) return D.niveau + paliers[i][1];
    return D.niveau + 4;
  }
  var calc = { d20: '', d6: '', resistance: '' };

  function dessiner() {
    var focus = document.activeElement && document.activeElement.id;
    hote.innerHTML = '';
    // --- points de vie
    var pvMax = etat.pvMax;
    var champMax = el('input', { type: 'number', inputmode: 'numeric', id: 'ecran-pvmax', 'class': 'ecran__champ ecran__champ--court', value: pvMax === null ? '' : pvMax, placeholder: 'à saisir', 'aria-label': 'Points de vie maximum',
      onchange: function (e) { etat.pvMax = nombre(e.target.value, 1); if (etat.pv === null) etat.pv = etat.pvMax; sauver(); dessiner(); } });
    var pv = etat.pv === null ? '—' : etat.pv;
    var etatPv = etat.pv !== null && pvMax ? (etat.pv <= 0 ? ' est-a-terre' : etat.pv <= pvMax / 2 ? ' est-blesse' : '') : '';
    function changerPv(d) { return function () { if (etat.pv === null) etat.pv = etat.pvMax || 0; if (d < 0 && etat.pvTemp > 0) { var absorbe = Math.min(etat.pvTemp, -d); etat.pvTemp -= absorbe; d += absorbe; } etat.pv = Math.min(etat.pvMax || 9999, etat.pv + d); }; }
    hote.appendChild(carte('Points de vie', [
      el('p', { 'class': 'ecran__pv' + etatPv }, [el('b', { texte: String(pv) }), el('span', { texte: ' / ' }), champMax]),
      el('div', { 'class': 'ecran__actions' }, [bouton('−5', changerPv(-5)), bouton('−1', changerPv(-1)), bouton('+1', changerPv(1)), bouton('+5', changerPv(5)), bouton('Max', function () { etat.pv = etat.pvMax; }, 'ecran__bouton--discret')]),
      el('p', { 'class': 'ecran__ligne' }, [el('label', { 'for': 'ecran-pvtemp', texte: 'Points de vie temporaires ' }),
        el('input', { type: 'number', inputmode: 'numeric', id: 'ecran-pvtemp', 'class': 'ecran__champ ecran__champ--court', value: etat.pvTemp || '', placeholder: '0', onchange: function (e) { etat.pvTemp = nombre(e.target.value, 0) || 0; sauver(); dessiner(); } })])
    ], 'ecran__carte--pv'));
    // --- défense et attaque
    hote.appendChild(carte('Défense et attaque', [grille(D.defense), grille(D.sauvegardes), grille(D.attaques)]));
    // --- renvoi
    var R = D.renvoi;
    var t = nombre(calc.d20), d = nombre(calc.d6), res = nombre(calc.resistance) || 0;
    var sortie = [];
    if (t !== null) {
      var total = t + R.bonusTest;
      sortie.push('Test ' + total + ' : morts-vivants de ' + (dvMax(total) - res) + ' DV au plus' + (res ? ' (résistance ' + res + ' comprise)' : '') + '.');
    }
    if (d !== null) sortie.push('Dégâts de renvoi ' + (d + R.bonusDegats) + ' : total de DV renvoyés, les plus proches d’abord.');
    sortie.push('Détruits s’ils ont ' + Math.floor(D.niveau / 2) + ' DV ou moins ; le renvoi suprême détruit tous ceux qui sont renvoyés.');
    function champCalc(cle, libelle, aide) {
      return el('label', { 'class': 'ecran__calc' }, [el('span', { texte: libelle }), el('input', { type: 'number', inputmode: 'numeric', id: 'ecran-calc-' + cle, 'class': 'ecran__champ ecran__champ--court', value: calc[cle], placeholder: aide,
        oninput: function (e) { calc[cle] = e.target.value; dessiner(); } })]);
    }
    hote.appendChild(carte('Renvoi des morts-vivants', [
      el('p', { 'class': 'ecran__aide', texte: R.tentatives + ' tentatives par jour : ' + R.detail + '. Touchez une case pour la marquer.' }),
      cases(R.tentatives, etat.renvois, function (i) { etat.renvois = i < etat.renvois ? i : i + 1; }, 'Tentative'),
      el('p', { 'class': 'ecran__ligne' }, [el('span', { texte: 'Renvoi suprême (domaine du Soleil) ' }), cases(R.supreme, etat.supreme, function (i) { etat.supreme = i < etat.supreme ? i : i + 1; }, 'Renvoi suprême')]),
      el('div', { 'class': 'ecran__calcs' }, [champCalc('d20', 'd20', 'jet'), champCalc('d6', '2d6', 'jet'), champCalc('resistance', 'Résistance', '0')]),
      el('p', { 'class': 'ecran__aide', texte: 'Test : d20 +' + R.bonusTest + ' (' + R.detailTest + ') ; dégâts : 2d6 +' + R.bonusDegats + ' (' + R.detailDegats + ').' }),
      el('div', { 'class': 'ecran__resultat', 'aria-live': 'polite' }, sortie.map(function (s) { return el('p', { texte: s }); }))
    ]));
    // --- sorts du jour
    var blocs = D.sorts.map(function (n) {
      var noms = etat.prepares[n.niveau];
      var lignes = [];
      for (var i = 0; i < n.emplacements + n.domaine; i++) {
        (function (i) {
          var cle = n.niveau + ':' + i;
          var domaine = i >= n.emplacements;
          lignes.push(el('li', { 'class': 'ecran__sort' + (etat.coches[cle] ? ' est-lance' : '') }, [
            el('button', { type: 'button', 'class': 'ecran__case' + (etat.coches[cle] ? ' est-cochee' : ''), 'aria-pressed': String(!!etat.coches[cle]), 'aria-label': 'Lancé', onclick: function () { etat.coches[cle] = !etat.coches[cle]; sauver(); dessiner(); } }),
            el('input', { type: 'text', id: 'ecran-sort-' + n.niveau + '-' + i, 'class': 'ecran__champ', value: noms[i] || '', placeholder: domaine ? 'sort de domaine' : 'sort préparé', 'aria-label': 'Sort de niveau ' + n.niveau,
              onchange: function (e) { etat.prepares[n.niveau][i] = e.target.value; sauver(); } }),
            domaine ? el('span', { 'class': 'ecran__marque', texte: 'D', title: 'Emplacement de domaine' }) : null
          ]));
        })(i);
      }
      return el('div', { 'class': 'ecran__niveau' }, [el('h3', { texte: (n.niveau === 0 ? 'Oraisons' : 'Niveau ' + n.niveau) + ' · DD ' + n.dd }), el('ul', { 'class': 'ecran__sorts' }, lignes)]);
    });
    hote.appendChild(carte('Sorts du jour', blocs));
    // --- une fois par jour
    hote.appendChild(carte('Une fois par jour', D.unParJour.map(function (p) {
      var fait = !!etat.unParJour[p[0]];
      return el('p', { 'class': 'ecran__ligne' + (fait ? ' est-lance' : '') }, [el('button', { type: 'button', 'class': 'ecran__case' + (fait ? ' est-cochee' : ''), 'aria-pressed': String(fait), 'aria-label': p[0], onclick: function () { etat.unParJour[p[0]] = !fait; sauver(); dessiner(); } }), el('b', { texte: ' ' + p[0] + ' : ' }), p[1]]);
    })));
    // --- effets en cours
    var nomEffet = el('input', { type: 'text', id: 'ecran-effet-nom', 'class': 'ecran__champ', placeholder: 'effet' , 'aria-label': 'Nom de l’effet' });
    var duree = el('input', { type: 'number', inputmode: 'numeric', id: 'ecran-effet-duree', 'class': 'ecran__champ ecran__champ--court', placeholder: 'rounds', 'aria-label': 'Durée en rounds' });
    var etendu = !!etat.extension;
    hote.appendChild(carte('Effets en cours', [
      etat.effets.length ? el('ul', { 'class': 'ecran__effets' }, etat.effets.map(function (f, i) {
        return el('li', { 'class': f.rounds <= 2 ? 'est-proche' : '' }, [el('b', { texte: f.nom }), el('span', { texte: ' ' + f.rounds + ' round' + (f.rounds > 1 ? 's' : '') }), bouton('Fin', function () { etat.effets.splice(i, 1); }, 'ecran__bouton--discret')]);
      })) : el('p', { 'class': 'ecran__aide', texte: 'Aucun effet en cours.' }),
      el('div', { 'class': 'ecran__actions' }, [bouton('Round suivant', function () { etat.effets.forEach(function (f) { f.rounds -= 1; }); etat.effets = etat.effets.filter(function (f) { return f.rounds > 0; }); }, 'ecran__bouton--fort')]),
      el('div', { 'class': 'ecran__actions' }, D.effetsRapides.map(function (p) { return bouton(p[0], function () { etat.effets.push({ nom: p[0], rounds: p[1] * (etendu ? 2 : 1) }); }, 'ecran__bouton--discret'); })),
      el('p', { 'class': 'ecran__ligne' }, [el('button', { type: 'button', 'class': 'ecran__case' + (etendu ? ' est-cochee' : ''), 'aria-pressed': String(etendu), 'aria-label': 'Extension de durée', onclick: function () { etat.extension = !etendu; sauver(); dessiner(); } }), ' Extension de durée (durée doublée)']),
      el('div', { 'class': 'ecran__actions' }, [nomEffet, duree, bouton('Ajouter', function () { var r = nombre(duree.value, 1); if (nomEffet.value.trim() && r) etat.effets.push({ nom: nomEffet.value.trim(), rounds: r }); })])
    ]));
    // --- consommables
    hote.appendChild(carte('Consommables', [el('ul', { 'class': 'ecran__conso' }, D.consommables.map(function (c) {
      return el('li', {}, [el('span', { texte: c[0] }), bouton('−', function () { etat.conso[c[0]] = Math.max(0, etat.conso[c[0]] - 1); }, 'ecran__bouton--discret'), el('b', { texte: String(etat.conso[c[0]]) }), bouton('+', function () { etat.conso[c[0]] += 1; }, 'ecran__bouton--discret')]);
    }))]));
    // --- journée
    hote.appendChild(el('div', { 'class': 'ecran__actions ecran__actions--fin' }, [
      bouton('Nouvelle journée', function () { etat.renvois = 0; etat.supreme = 0; etat.unParJour = {}; etat.coches = {}; etat.effets = []; }, 'ecran__bouton--fort'),
      bouton('Tout remettre à zéro', function () { if (window.confirm('Effacer l’état de l’écran (PV, cases, sorts préparés) sur ce téléphone ?')) { etat = {}; try { localStorage.removeItem(CLE); } catch (e) {} location.reload(); } }, 'ecran__bouton--discret')
    ]));
    if (focus) { var f = document.getElementById(focus); if (f) { f.focus(); if (f.setSelectionRange && f.type === 'text') { var l = f.value.length; f.setSelectionRange(l, l); } } }
  }
  dessiner();
})();

// Liste d'achats (La campagne → Achats et sorts) : quantités, total et liste conseillée par mission.
// Les objets sont les <li data-prix data-conseil="mission:quantité …"> de #achats ; data-magie = concerné par la remise de l'enclave.
(function () {
  'use strict';
  var hote = document.getElementById('achats');
  if (!hote) return;
  var CLE = 'lames-achats';
  var MISSIONS = [['malakar', 'Malakar'], ['convoi', 'Le convoi'], ['nether', 'Monts Néther'], ['qurth', 'Qurth'], ['infiltration', 'Infiltration']];
  var etat = {};
  try { etat = JSON.parse(localStorage.getItem(CLE) || '{}') || {}; } catch (e) { etat = {}; }
  etat.q = etat.q || {};
  function sauver() { try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch (e) { /* stockage indisponible : la liste marche quand même */ } }
  function el(tag, classe, texte) { var n = document.createElement(tag); if (classe) n.className = classe; if (texte) n.textContent = texte; return n; }
  function po(n) { return String(Math.round(n * 100) / 100).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F') + ' po'; }
  function bouton(texte, action, classe) { var b = el('button', 'ecran__bouton ' + (classe || 'ecran__bouton--discret'), texte); b.type = 'button'; b.addEventListener('click', function () { action(); sauver(); maj(); }); return b; }

  var objets = [].map.call(hote.querySelectorAll('li[data-prix]'), function (li) {
    var nom = li.querySelector('.achats__nom').textContent;
    var conseil = {};
    (li.dataset.conseil || '').split(' ').filter(Boolean).forEach(function (c) { var p = c.split(':'); conseil[p[0]] = +p[1]; });
    var o = { li: li, nom: nom, prix: +li.dataset.prix, magie: 'magie' in li.dataset, conseil: conseil };
    var ligne = el('div', 'achats__quantite');
    var moins = bouton('−', function () { regler(o, (etat.q[nom] || 0) - 1); });
    var plus = bouton('+', function () { regler(o, (etat.q[nom] || 0) + 1); });
    moins.setAttribute('aria-label', 'Retirer : ' + nom);
    plus.setAttribute('aria-label', 'Ajouter : ' + nom);
    o.compte = el('b', '', '0');
    ligne.append(moins, o.compte, plus);
    li.appendChild(ligne);
    return o;
  });
  function regler(o, n) { if (n > 0) etat.q[o.nom] = n; else delete etat.q[o.nom]; }

  var choix = el('div', 'ecran__actions achats__missions');
  choix.setAttribute('role', 'group');
  choix.setAttribute('aria-label', 'Mission');
  var puces = MISSIONS.map(function (m) {
    var b = bouton(m[1], function () {
      etat.mission = m[0];
      etat.q = {};
      objets.forEach(function (o) { regler(o, o.conseil[m[0]] || 0); });
    });
    b.dataset.mission = m[0];
    choix.appendChild(b);
    return b;
  });
  choix.appendChild(bouton('Vider', function () { etat.mission = ''; etat.q = {}; etat.seuls = false; }));

  var options = el('div', 'achats__options');
  var bourse = el('input', 'ecran__champ ecran__champ--court');
  bourse.type = 'number'; bourse.min = '0'; bourse.inputMode = 'numeric'; bourse.placeholder = 'po';
  bourse.value = etat.bourse || '';
  bourse.addEventListener('input', function () { etat.bourse = Math.max(0, +bourse.value || 0); sauver(); maj(); });
  var lb = el('label', '', 'Notre bourse '); lb.appendChild(bourse);
  function case_(cle, texte) {
    var l = el('label'), c = el('input'); c.type = 'checkbox';
    c.addEventListener('change', function () { etat[cle] = c.checked; sauver(); maj(); });
    l.append(c, ' ' + texte); l.maj = function () { c.checked = !!etat[cle]; };
    return l;
  }
  var remise = case_('enclave', 'À l’enclave (−10 % sur la magie)'), seuls = case_('seuls', 'Seulement ma liste');
  options.append(lb, remise, seuls);
  var total = el('p', 'achats__total');
  total.setAttribute('aria-live', 'polite');
  hote.prepend(choix, options);
  hote.append(total);

  function maj() {
    var somme = 0, nombre = 0;
    objets.forEach(function (o) {
      var n = etat.q[o.nom] || 0;
      somme += n * o.prix * (etat.enclave && o.magie ? 0.9 : 1);
      nombre += n;
      o.compte.textContent = n;
      o.li.classList.toggle('est-choisi', n > 0);
      o.li.hidden = !!etat.seuls && !n;
    });
    hote.querySelectorAll('.achats__liste').forEach(function (ul) {
      var vide = !ul.querySelector('li:not([hidden])');
      ul.hidden = vide; ul.previousElementSibling.hidden = vide;
    });
    puces.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.mission === etat.mission)); });
    remise.maj(); seuls.maj();
    var reste = etat.bourse ? etat.bourse - somme : null;
    total.textContent = nombre ? 'Total : ' + po(somme) + (reste === null ? '' : reste >= 0 ? ' · il reste ' + po(reste) : ' · il manque ' + po(-reste)) : 'Rien dans la liste : choisissez une mission.';
    total.classList.toggle('est-trop', reste !== null && reste < 0);
  }
  maj();
})();
