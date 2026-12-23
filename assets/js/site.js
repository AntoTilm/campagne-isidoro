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
      // La campagne d'abord ; les romans de la bibliothèque dans un second groupe.
      var roman = function (r) { return /^bibliotheque/.test(r.e.u); };
      afficher(res.filter(function (r) { return !roman(r); }).slice(0, 30), res.filter(roman).slice(0, 15), mots.reduce(function (t, m) { return t.concat(alternatives(m)); }, []));
    });
  }
  function afficher(campagne, romans, mots) {
    actif = -1;
    function items(res) {
      return '<ol>' + res.map(function (r) {
        var lieu = r.e.p + (r.e.s && r.e.s !== r.e.p ? ' — ' + r.e.s : '');
        return '<li><a href="' + racine + r.e.u + '"><span class="recherche__lieu">' + echapper(lieu) + '</span><span class="recherche__extrait">' + extrait(r.e.x, mots) + '</span></a></li>';
      }).join('') + '</ol>';
    }
    if (!campagne.length && !romans.length) {
      boite.innerHTML = '<p class="recherche__vide">Rien trouvé. Essayez aussi une orthographe proche (Saelmur, Alcatar, Kismet…).</p>';
    } else {
      boite.innerHTML = (campagne.length ? (romans.length ? '<p class="recherche__groupe">La campagne</p>' : '') + items(campagne) : '') +
        (romans.length ? '<p class="recherche__groupe">Dans les romans</p>' + items(romans) : '');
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

// Lecture hors ligne : sw.js (généré par src/build.mjs) garde les pages de la campagne sur l'appareil.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register((document.body.getAttribute('data-racine') || '') + 'sw.js').catch(function () { /* le site marche sans */ });
  });
}
