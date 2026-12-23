// Catalogue des objets et des sorts (La campagne → Objets et sorts).
// Données : assets/js/catalogue-donnees.js, généré par src/build.mjs depuis src/contenu/catalogue/.
// L'adresse garde les filtres : catalogue.html#mission=infiltration&max=500&genre=potion
(function () {
  'use strict';
  var hote = document.getElementById('catalogue'), D = window.CATALOGUE;
  if (!hote || !D) return;
  var PAR_BESOIN = 8, PAR_LISTE = 40;
  var GENRES = [['', 'Tout'], ['objet', 'Objets'], ['potion', 'Potions'], ['parchemin', 'Parchemins'], ['baguette', 'Baguettes'], ['prepare', 'Sorts d’Isidoro']];
  var PRIX = [['', 'Tous les prix'], ['50', '50 po au plus'], ['300', '300 po au plus'], ['1000', '1 000 po au plus'], ['5000', '5 000 po au plus'], ['20000', '20 000 po au plus']];
  var LIVRES = [['', 'Tous les livres'], ['base', 'MdJ et GdM seulement'], ['35', 'Livres 3.5']].concat(
    Object.keys(D.livres).map(function (c) { return [c, D.livres[c][0]]; }));
  var USAGES = Object.keys(D.usages);
  var CLES = ['mission', 'q', 'genre', 'max', 'niveau', 'livre', 'usage', 'idees'];
  var etat = lire(), ouverts = {};

  function lire() {
    var e = {};
    location.hash.replace(/^#/, '').split('&').forEach(function (p) {
      var i = p.indexOf('='), k = p.slice(0, i);
      if (i > 0 && CLES.indexOf(k) >= 0) try { e[k] = decodeURIComponent(p.slice(i + 1).replace(/\+/g, ' ')); } catch (err) { /* adresse mal formée */ }
    });
    if (e.mission && !D.missions[e.mission]) delete e.mission;
    return e;
  }
  function ecrire() {
    var h = CLES.filter(function (k) { return etat[k]; }).map(function (k) { return k + '=' + encodeURIComponent(etat[k]); }).join('&');
    history.replaceState(null, '', location.pathname + location.search + (h ? '#' + h : ''));
  }
  function plat(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/[’']/g, ' ').toLowerCase(); }
  function el(tag, classe, texte) { var n = document.createElement(tag); if (classe) n.className = classe; if (texte !== undefined) n.textContent = texte; return n; }
  function po(n) { return String(n).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F') + '\u00A0po'; }

  // Chaque entrée : usages dans l'ordre, du principal au secondaire
  var TOUT = D.objets.map(function (o) {
    return { sorte: 'objet', nom: o[0], prix: o[1], texte: o[2], livre: o[3], page: o[4], usages: o[5], effet: o[6] };
  }).concat(D.sorts.map(function (s) {
    var n = /Prê (\d)/.exec(s[1]);
    return { sorte: 'sort', nom: s[0], niveaux: s[1], livre: s[2], page: s[3], usages: s[4], effet: s[5], nls: s[6], parchemin: s[7], divin: s[8], baguette: s[9], potion: s[10], comp: s[11],
      pretre: n ? +n[1] : null, niveau: Math.min.apply(null, s[1].match(/\d/g).map(Number)) };
  }));
  TOUT.forEach(function (x) {
    x.cherche = plat([x.nom, x.effet, x.niveaux || '', x.usages.map(function (u) { return D.usages[u]; }).join(' ')].join(' '));
    x.titre = plat(x.nom);
  });

  function prixDe(x) {           // prix qui compte pour le filtre et le tri
    if (x.sorte === 'objet') return x.prix;
    if (etat.genre === 'baguette') return x.baguette;
    if (etat.genre === 'potion') return x.potion === '?' ? null : x.potion;
    if (etat.genre === 'prepare') return x.comp || 0;
    return x.parchemin;
  }
  function garde(x) {
    var g = etat.genre;
    if (g === 'objet' && x.sorte !== 'objet') return false;
    if (g && g !== 'objet') {
      if (x.sorte === 'objet') { if (g === 'prepare' || !new RegExp('^' + (g === 'potion' ? '(potion|huile|elixir|philtre|serum|onguent|baume)' : g)).test(x.titre)) return false; }
      else if (g === 'potion' ? !x.potion || x.potion === '?' : g === 'baguette' ? !x.baguette : g === 'prepare' ? x.pretre === null : false) return false;
    }
    if (etat.max) { var p = prixDe(x); if (p === null || p === '' || p > +etat.max) return false; }
    if (etat.niveau && (x.sorte !== 'sort' || (g === 'prepare' && x.pretre !== null ? x.pretre : x.niveau) > +etat.niveau)) return false;
    if (etat.livre) {
      var l = D.livres[x.livre];
      if (etat.livre === 'base' ? l[1] !== 'base' : etat.livre === '35' ? l[1] === '3.0' : etat.livre !== x.livre) return false;
    }
    if (etat.idees && x.usages.indexOf('idee') < 0) return false;
    if (etat.usage) { if (x.usages.indexOf(etat.usage) < 0) return false; }
    else if (x.usages.indexOf('mal') >= 0 && !etat.q && !etat.livre) return false;   // refusé par Lathandre : seulement si on le cherche
    if (etat.q) { var mots = plat(etat.q).split(/\s+/).filter(Boolean); if (!mots.every(function (m) { return x.cherche.indexOf(m) >= 0; })) return false; }
    return true;
  }
  function tri(a, b) {
    var q = etat.q && plat(etat.q).trim();
    if (q) { var d = (b.titre.indexOf(q) >= 0) - (a.titre.indexOf(q) >= 0); if (d) return d; }
    var pa = prixDe(a), pb = prixDe(b);
    if (pa === null || pa === '') pa = Infinity;
    if (pb === null || pb === '') pb = Infinity;
    return (a.rang || 0) - (b.rang || 0) || (pa === pb ? a.nom.localeCompare(b.nom, 'fr') : pa - pb);
  }

  function carte(x) {
    var li = el('li', 'catalogue__entree'), tete = el('p', 'catalogue__tete');
    tete.appendChild(el('b', 'catalogue__nom', x.nom));
    if (x.sorte === 'objet') tete.appendChild(el('span', 'catalogue__prix', x.prix !== null ? po(x.prix) : x.texte.replace('bonus', 'propriété')));
    else tete.appendChild(el('span', 'catalogue__niveau', x.niveaux));
    li.appendChild(tete);
    // Sans effet relevé : on dit au moins à quoi l'entrée sert, d'après ses étiquettes
    var effet = x.effet || 'pour : ' + x.usages.filter(function (u) { return u !== 'idee' && u !== 'mal'; }).map(function (u) { return D.usages[u].toLowerCase(); }).join(', ') + ' (détail au livre)';
    li.appendChild(el('p', 'catalogue__effet', effet.charAt(0).toUpperCase() + effet.slice(1)));
    if (x.sorte === 'sort') {
      var f = el('ul', 'catalogue__formes');
      var forme = function (nom, val) { var n = el('li'); n.appendChild(el('span', '', nom + ' ')); n.appendChild(el('b', '', val)); f.appendChild(n); };
      if (x.divin && x.divin !== x.parchemin) { forme('Parchemin de prêtre', po(x.divin)); forme('Parchemin', po(x.parchemin)); }
      else forme('Parchemin', po(x.parchemin));
      if (x.baguette) forme('Baguette', po(x.baguette));
      if (x.potion) forme('Potion', x.potion === '?' ? 'à vérifier' : po(x.potion));
      li.appendChild(f);
      li.appendChild(el('p', 'catalogue__qui', (x.pretre !== null ? 'Isidoro : sort de prêtre, niveau ' + x.pretre + '.' : 'Pas un sort de prêtre : parchemin par Lucas, DD ' + (20 + x.nls) + ' ; baguette, DD 20.')
        + (x.comp ? ' Composante : ' + po(x.comp) + (x.nom === 'Animation des morts' ? ' par dé de vie' : '') + ' par lancement, comprise.' : '')));
    }
    var bas = el('p', 'catalogue__bas'), l = D.livres[x.livre];
    var src = el('span', 'catalogue__source', l[0] + (x.page ? ', p. ' + x.page : '')); bas.appendChild(src);
    if (l[1] !== 'base') bas.appendChild(el('span', 'catalogue__mj', l[1] === '3.0' ? 'livre 3.0, à demander au MJ' : 'à demander au MJ'));
    if (x.usages.indexOf('idee') >= 0) bas.appendChild(el('span', 'catalogue__idee', 'On y pense moins'));
    if (x.usages.indexOf('mal') >= 0) bas.appendChild(el('span', 'catalogue__mal', 'Contraire à Lathandre'));
    li.appendChild(bas);
    return li;
  }
  function liste(l, cle, pas) {
    var frag = document.createDocumentFragment(), n = ouverts[cle] || pas, ul = el('ul', 'catalogue__liste');
    l.slice(0, n).forEach(function (x) { ul.appendChild(carte(x)); });
    frag.appendChild(ul);
    if (l.length > n) {
      var b = el('button', 'ecran__bouton ecran__bouton--discret catalogue__plus', 'Voir la suite (' + (l.length - n) + ')'); b.type = 'button';
      b.addEventListener('click', function () { ouverts[cle] = n + 40; rendre(); var s = resultats.querySelector('[data-cle="' + cle + '"]'); var e = s && s.querySelectorAll('.catalogue__entree')[n]; if (e) { e.tabIndex = -1; e.focus({ preventScroll: true }); } });
      frag.appendChild(b);
    }
    return frag;
  }

  function rendre() {
    ecrire();
    puces.forEach(function (p) { p.b.setAttribute('aria-pressed', String((etat.mission || '') === p.id)); });
    genres.forEach(function (p) { p.b.setAttribute('aria-pressed', String((etat.genre || '') === p.id)); });
    resultats.textContent = '';
    var trouves = TOUT.filter(garde), total = 0;
    if (etat.mission) {
      var besoins = D.missions[etat.mission].besoins, tas = besoins.map(function () { return []; });
      trouves.forEach(function (x) {       // chaque entrée va dans le besoin où elle sert le mieux
        var m = null;
        besoins.forEach(function (b, i) { b[1].forEach(function (u) { var r = x.usages.indexOf(u); if (r >= 0 && (!m || r < m[0])) m = [r, i]; }); });
        if (m) { x.rang = m[0]; tas[m[1]].push(x); total++; }
      });
      var sommaire = el('nav', 'catalogue__sommaire'); sommaire.setAttribute('aria-label', 'Besoins'); resultats.appendChild(sommaire);
      besoins.forEach(function (b, i) {
        if (!tas[i].length) return;
        var saut = el('button', 'catalogue__saut', b[0]); saut.type = 'button';
        saut.addEventListener('click', function () { s.scrollIntoView({ block: 'start' }); s.focus({ preventScroll: true }); });
        sommaire.appendChild(saut);
        var s = el('section', 'catalogue__besoin'); s.dataset.cle = 'b' + i; s.tabIndex = -1;
        s.appendChild(el('h2', '', b[0]));
        var objets = tas[i].filter(function (x) { return x.sorte === 'objet'; }).sort(tri), sorts = tas[i].filter(function (x) { return x.sorte === 'sort'; })
          .sort(function (a, c) { return (c.pretre !== null) - (a.pretre !== null) || tri(a, c); });
        [['o', 'Objets', objets], ['s', 'Sorts, parchemins, baguettes et potions', sorts]].forEach(function (g) {
          if (!g[2].length) return;
          var d = el('div'); d.dataset.cle = 'b' + i + g[0];
          if (objets.length && sorts.length) d.appendChild(el('h3', 'catalogue__sorte', g[1]));
          d.appendChild(liste(g[2], 'b' + i + g[0], PAR_BESOIN)); s.appendChild(d);
        });
        resultats.appendChild(s);
      });
    } else {
      trouves.forEach(function (x) { x.rang = etat.usage ? x.usages.indexOf(etat.usage) : 0; });
      total = trouves.length; trouves.sort(tri);
      var s = el('div'); s.dataset.cle = 'l'; s.appendChild(liste(trouves, 'l', PAR_LISTE)); resultats.appendChild(s);
    }
    compte.textContent = total ? total + (total > 1 ? ' entrées' : ' entrée') : 'Rien ne correspond : enlevez un filtre ou essayez un autre mot.';
    effacer.hidden = !CLES.some(function (k) { return etat[k]; });
  }
  function regler(k, v) { if (v) etat[k] = v; else delete etat[k]; ouverts = {}; rendre(); }

  // Commandes
  hote.textContent = '';
  var puces = [], genres = [], id = 0;
  function rangee(titre, choix, cle, sac) {
    var r = el('div', 'catalogue__rangee'); r.setAttribute('role', 'group'); r.setAttribute('aria-label', titre);
    r.appendChild(el('span', 'catalogue__etiquette', titre));
    choix.forEach(function (c) {
      var b = el('button', 'ecran__bouton ecran__bouton--discret', c[1]); b.type = 'button';
      b.addEventListener('click', function () { regler(cle, etat[cle] === c[0] ? '' : c[0]); if (cle === 'mission' && etat.mission) barre.scrollIntoView({ block: 'start' }); });
      sac.push({ id: c[0], b: b }); r.appendChild(b);
    });
    hote.appendChild(r);
  }
  var ids = Object.keys(D.missions);
  rangee('Mission', ids.filter(function (m) { return !D.missions[m].contre; }).map(function (m) { return [m, D.missions[m].nom]; }), 'mission', puces);
  rangee('Contre', ids.filter(function (m) { return D.missions[m].contre; }).map(function (m) { return [m, D.missions[m].nom]; }), 'mission', puces);
  rangee('Sous forme de', GENRES, 'genre', genres);

  var filtres = el('div', 'catalogue__filtres'), champs = {};
  function champ(nom, n) { var l = el('label', 'catalogue__champ'); l.htmlFor = n.id = 'cat-' + (++id); l.appendChild(el('span', '', nom)); l.appendChild(n); filtres.appendChild(l); return n; }
  function choix(nom, cle, options) {
    var s = champ(nom, el('select'));
    options.forEach(function (o) { var n = el('option', '', o[1]); n.value = o[0]; s.appendChild(n); });
    s.addEventListener('change', function () { regler(cle, s.value); }); champs[cle] = s;
  }
  var q = champ('Chercher', el('input')), attente; q.type = 'search'; q.placeholder = 'silence, corde, vampire…'; champs.q = q;
  q.addEventListener('input', function () { clearTimeout(attente); attente = setTimeout(function () { regler('q', q.value.trim()); }, 180); });
  choix('Prix', 'max', PRIX);
  choix('Niveau de sort', 'niveau', [['', 'Tous'], ['1', '0 et 1'], ['2', '2 au plus'], ['3', '3 au plus'], ['4', '4 au plus']]);
  choix('Usage', 'usage', [['', 'Tous les usages']].concat(USAGES.filter(function (u) { return u !== 'idee'; }).map(function (u) { return [u, D.usages[u]]; }).sort(function (a, b) { return a[1].localeCompare(b[1], 'fr'); })));
  choix('Livre', 'livre', LIVRES);
  var li = el('label', 'catalogue__case'), idees = el('input'); idees.type = 'checkbox'; li.appendChild(idees); li.appendChild(document.createTextNode('Seulement ce à quoi on pense moins'));
  idees.addEventListener('change', function () { regler('idees', idees.checked ? '1' : ''); }); filtres.appendChild(li);
  hote.appendChild(filtres);

  var barre = el('div', 'catalogue__barre'), compte = el('p', 'catalogue__compte'), effacer = el('button', 'ecran__bouton ecran__bouton--discret', 'Tout effacer');
  compte.setAttribute('role', 'status'); effacer.type = 'button';
  effacer.addEventListener('click', function () { etat = {}; ouverts = {}; remplir(); rendre(); q.focus(); });
  barre.appendChild(compte); barre.appendChild(effacer); hote.appendChild(barre);
  var resultats = el('div', 'catalogue__resultats'); hote.appendChild(resultats);

  function remplir() { Object.keys(champs).forEach(function (k) { champs[k].value = etat[k] || ''; }); idees.checked = !!etat.idees; }
  window.addEventListener('hashchange', function () { if (/=/.test(location.hash) || !location.hash) { etat = lire(); ouverts = {}; remplir(); rendre(); } });
  remplir(); rendre();
})();
