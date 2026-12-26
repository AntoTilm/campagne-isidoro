// Catalogue des objets et des sorts (La campagne → Objets et sorts).
// Données : assets/js/catalogue-donnees.js, généré par src/build.mjs depuis src/contenu/catalogue/.
// L'adresse garde les filtres : catalogue.html#mission=infiltration&max=500&genre=potion
// Chaque entrée a son adresse (catalogue.html#fiche=invisibilite~MdJ) ; les signets sont gardés dans le navigateur.
(function () {
  'use strict';
  var hote = document.getElementById('catalogue'), D = window.CATALOGUE;
  if (!hote || !D) return;
  var PAR_BESOIN = 8, PAR_LISTE = 40;
  var GENRES = [['', 'Tout'], ['objet', 'Objets'], ['potion', 'Potions'], ['parchemin', 'Parchemins'], ['baguette', 'Baguettes'], ['prepare', 'Sorts d’Isidoro']];
  var CLASSES = [['', 'Toutes'], ['pretre', 'Prêtre'], ['mage', 'Ensorceleur ou magicien'], ['druide', 'Druide'], ['barde', 'Barde'], ['paladin', 'Paladin'], ['rodeur', 'Rôdeur'], ['assassin', 'Assassin']];
  var SIGLES = { pretre: 'Prê', mage: 'Ens/Mag', druide: 'Dru', barde: 'Bard', paladin: 'Pal', rodeur: 'Rôd', assassin: 'Asn' };
  var DOMAINES_ISIDORO = ['Soleil', 'Force', 'Connaissance'];
  var PRIX = [['', 'Tous les prix'], ['50', '50 po au plus'], ['300', '300 po au plus'], ['1000', '1 000 po au plus'], ['5000', '5 000 po au plus'], ['20000', '20 000 po au plus']];
  var LIVRES = [['', 'Tous les livres'], ['base', 'MdJ et GdM seulement'], ['35', 'Livres 3.5']].concat(
    Object.keys(D.livres).map(function (c) { return [c, D.livres[c][0]]; }));
  var USAGES = Object.keys(D.usages);
  // Étiquettes « famille:clé », les mêmes que dans le reste du site
  var FAMILLES = { ecole: 'École', branche: 'Branche', registre: 'Registre', domaine: 'Domaine', type: 'Type d’objet', emplacement: 'Emplacement', bonus: 'Bonus', creature: 'Contre ou avec', intrigue: 'Intrigue', objet: 'Déjà dans l’histoire' };
  var ACCENTS = { necromancie: 'Nécromancie', evocation: 'Évocation', creation: 'Création', guerison: 'Guérison', teleportation: 'Téléportation', chimere: 'Chimère', electricite: 'Électricité', lumiere: 'Lumière', obscurite: 'Obscurité',
    vegetaux: 'Végétaux', propriete: 'Propriété d’arme ou d’armure', baton: 'Bâton', fleche: 'Flèche', tete: 'Tête', epaules: 'Épaules', saintete: 'Sainteté', resistance: 'Résistance', alteration: 'Altération', inne: 'Inné',
    'armure-naturelle': 'Armure naturelle', 'mort-vivant': 'Morts-vivants', demon: 'Démons et diables', golem: 'Golems et créatures artificielles', tyrannoeil: 'Tyrannœil', phylacteres: 'Phylactères', 'eau-benite': 'Eau bénite', 'baguette-de-silence': 'Baguette de silence', 'baguette-de-soins': 'Baguette de soins',  merveilleux: 'Objet merveilleux' };
  D.sorts.forEach(function (s) { s[13].forEach(function (d) { var n = d.replace(/ \d$/, ''); ACCENTS[clef(n)] = ACCENTS[clef(n)] || n; }); });
  function intitule(e) { var v = e.split(':')[1]; return ACCENTS[v] || (v.charAt(0).toUpperCase() + v.slice(1)).replace(/-/g, ' '); }
  var CLES = ['fiche', 'mission', 'q', 'genre', 'max', 'classe', 'niveau', 'livre', 'usage', 'etiquette', 'idees', 'signets'];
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
    return { sorte: 'objet', nom: o[0], prix: o[1], texte: o[2], livre: o[3], page: o[4], usages: o[5], effet: o[6], marques: o[7] };
  }).concat(D.sorts.map(function (s) {
    var par = {}, moi = [];                     // niveau de chaque classe, puis les façons dont Isidoro prépare ce sort
    s[1].split(', ').forEach(function (c) { var m = /^(.+) (\d)$/.exec(c); par[m[1]] = +m[2]; });
    if (par['Prê'] !== undefined) moi.push([par['Prê'], 'sort de prêtre, niveau ' + par['Prê']]);
    if (s[14] !== null) moi.push([s[14], (moi.length ? 'niveau ' + s[14] + ' pour un prêtre cloîtré' : 'sort de prêtre cloîtré, niveau ' + s[14]) + ' (Arcanes Exhumés p.\u00A057)']);
    s[13].forEach(function (d) { var m = /^(.+) (\d)$/.exec(d); if (DOMAINES_ISIDORO.indexOf(m[1]) >= 0) moi.push([+m[2], 'sort de domaine (' + d + ')']); });
    return { sorte: 'sort', nom: s[0], niveaux: s[1], livre: s[2], page: s[3], usages: s[4], effet: s[5], nls: s[6], parchemin: s[7], divin: s[8], baguette: s[9], potion: s[10], comp: s[11], marques: s[12], domaines: s[13], par: par,
      moi: moi.map(function (m) { return m[1]; }).join(' ; '), isidoro: moi.length ? Math.min.apply(null, moi.map(function (m) { return m[0]; })) : null, niveau: Math.min.apply(null, s[1].match(/\d/g).map(Number)) };
  }));
  var PAR_ID = {};
  function clef(s) { return plat(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  TOUT.forEach(function (x) {
    var base = clef(x.nom) + '~' + x.livre, id = base, i = 2;
    while (PAR_ID[id]) id = base + '-' + i++;
    PAR_ID[x.id = id] = x;
    x.cherche = plat([x.nom, x.effet, x.niveaux || '', x.usages.map(function (u) { return D.usages[u]; }).join(' '), x.marques.map(intitule).join(' ')].join(' '));
    x.titre = plat(x.nom);
  });

  function prixDe(x) {           // prix qui compte pour le filtre et le tri
    if (x.sorte === 'objet') return x.prix;
    if (etat.genre === 'baguette') return x.baguette;
    if (etat.genre === 'potion') return x.potion === '?' ? null : x.potion;
    if (etat.genre === 'prepare') return x.comp || 0;
    return x.parchemin;
  }
  // Signets : la liste des entrées gardées, propre à ce navigateur
  var SIGNETS = {};
  try { JSON.parse(localStorage.getItem('catalogue-signets') || '[]').forEach(function (i) { SIGNETS[i] = 1; }); } catch (err) { /* stockage indisponible */ }
  function marquer(x) {
    if (SIGNETS[x.id]) delete SIGNETS[x.id]; else SIGNETS[x.id] = 1;
    try { localStorage.setItem('catalogue-signets', JSON.stringify(Object.keys(SIGNETS))); } catch (err) { /* stockage indisponible */ }
  }

  // Liens entre entrées : versions voisines d'un même nom, et sorts cités par un objet ou un autre sort
  function racine(x) { return x.titre.replace(/ (i{1,3}|iv|v|vi{1,3}|ix)$/, '').replace(/ (de groupe|supreme|superieure?|mineure?|majeure?|partielle|renforcee)\b/g, '').trim(); }
  var liens = null;
  function relier() {
    if (liens) return;
    liens = { familles: {}, cite: {}, citePar: {} };
    var sorts = {}, motifs = [];
    TOUT.forEach(function (x) {
      (liens.familles[racine(x)] = liens.familles[racine(x)] || []).push(x);
      if (x.sorte === 'sort' && x.titre.length > 6 && !sorts[x.titre]) { sorts[x.titre] = x; motifs.push(x.titre); }
    });
    motifs.sort(function (a, b) { return b.length - a.length; });
    var re = new RegExp('(^|[^a-z0-9])(' + motifs.map(function (m) { return m.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&'); }).join('|') + ')(?=$|[^a-z0-9])', 'g');
    TOUT.forEach(function (x) {
      var texte = plat((x.sorte === 'objet' ? x.nom + ' ; ' : '') + x.effet), m, vus = {};
      re.lastIndex = 0;
      while ((m = re.exec(texte))) {
        var cible = sorts[m[2]];
        if (cible === x || vus[cible.id]) continue;
        vus[cible.id] = 1;
        (liens.cite[x.id] = liens.cite[x.id] || []).push(cible);
        (liens.citePar[cible.id] = liens.citePar[cible.id] || []).push(x);
      }
    });
  }

  function garde(x) {
    var g = etat.genre;
    if (etat.signets && !SIGNETS[x.id]) return false;
    if (g === 'objet' && x.sorte !== 'objet') return false;
    if (g && g !== 'objet') {
      if (x.sorte === 'objet') { if (g === 'prepare' || !new RegExp('^' + (g === 'potion' ? '(potion|huile|elixir|philtre|serum|onguent|baume)' : g)).test(x.titre)) return false; }
      else if (g === 'potion' ? !x.potion || x.potion === '?' : g === 'baguette' ? !x.baguette : g === 'prepare' ? x.isidoro === null : false) return false;
    }
    if (etat.classe && (x.sorte !== 'sort' || x.par[SIGLES[etat.classe]] === undefined)) return false;
    if (etat.max) { var p = prixDe(x); if (p === null || p === '' || p > +etat.max) return false; }
    if (etat.niveau && (x.sorte !== 'sort' || (etat.classe ? x.par[SIGLES[etat.classe]] : g === 'prepare' ? x.isidoro : x.niveau) > +etat.niveau)) return false;
    if (etat.livre) {
      var l = D.livres[x.livre];
      if (etat.livre === 'base' ? l[1] !== 'base' : etat.livre === '35' ? l[1] === '3.0' : etat.livre !== x.livre) return false;
    }
    if (etat.etiquette && !etat.etiquette.split(',').every(function (e) { return x.marques.indexOf(e) >= 0; })) return false;
    if (etat.idees && x.usages.indexOf('idee') < 0) return false;
    if (etat.usage) { if (x.usages.indexOf(etat.usage) < 0) return false; }
    else if (x.usages.indexOf('mal') >= 0 && !etat.q && !etat.livre && !etat.signets && !etat.etiquette) return false;   // refusé par Lathandre : seulement si on le cherche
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
    var nom = el('a', 'catalogue__nom', x.nom); nom.href = '#fiche=' + encodeURIComponent(x.id); tete.appendChild(nom);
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
      li.appendChild(el('p', 'catalogue__qui', (x.isidoro !== null ? 'Isidoro : ' + x.moi + '.' : 'Pas un sort de prêtre : parchemin par Lucas, DD ' + (20 + x.nls) + ' ; baguette, DD 20.')
        + (x.comp ? ' Composante : ' + po(x.comp) + (x.nom === 'Animation des morts' ? ' par dé de vie' : '') + ' par lancement, comprise.' : '')));
    }
    var bas = el('p', 'catalogue__bas'), l = D.livres[x.livre];
    var src = el('span', 'catalogue__source', l[0] + (x.page ? ', p. ' + x.page : '')); bas.appendChild(src);
    if (l[1] !== 'base') bas.appendChild(el('span', 'catalogue__mj', l[1] === '3.0' ? 'livre 3.0, à demander au MJ' : 'à demander au MJ'));
    if (x.usages.indexOf('idee') >= 0) bas.appendChild(el('span', 'catalogue__idee', 'On y pense moins'));
    if (x.usages.indexOf('mal') >= 0) bas.appendChild(el('span', 'catalogue__mal', 'Contraire à Lathandre'));
    li.appendChild(bas);
    var pied = el('p', 'catalogue__etiquettes');
    x.usages.forEach(function (u) { if (u === 'idee' || u === 'mal') return; var a = el('a', '', D.usages[u]); a.href = '#usage=' + u; pied.appendChild(a); });
    x.marques.forEach(function (e) {
      var f = e.split(':')[0], a = el('a', 'catalogue__marque', f === 'domaine' ? 'Domaine : ' + ((x.domaines || []).filter(function (d) { return 'domaine:' + clef(d.replace(/ \d$/, '')) === e; })[0] || intitule(e)) : (f === 'bonus' ? 'Bonus : ' : '') + intitule(e));
      a.href = FAMILLES[f] ? '#etiquette=' + e : 'dossiers/' + e.replace(':', '-') + '.html'; pied.appendChild(a);
      if (D.dossiers && D.dossiers.indexOf(e) >= 0) {
        var d = el('a', 'catalogue__marque', 'Dossier →'); d.href = 'dossiers/' + e.replace(':', '-') + '.html'; d.setAttribute('aria-label', 'Dossier : ' + intitule(e)); pied.appendChild(d);
      }
    });
    var sg = el('button', 'catalogue__signet'); sg.type = 'button';
    var dire = function () { sg.textContent = SIGNETS[x.id] ? '★ Gardé' : '☆ Garder'; sg.setAttribute('aria-pressed', String(!!SIGNETS[x.id])); };
    sg.addEventListener('click', function () { marquer(x); dire(); }); dire(); pied.appendChild(sg);
    li.appendChild(pied);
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

  function voisins(titre, l, cle) {
    if (!l || !l.length) return;
    var s = el('section', 'catalogue__besoin'); s.dataset.cle = cle; s.appendChild(el('h2', '', titre));
    s.appendChild(liste(l, cle, PAR_BESOIN)); resultats.appendChild(s);
  }
  function fiche(x) {
    relier();
    var retour = el('p'), a = el('a', '', '← Tout le catalogue'); a.href = '#'; retour.appendChild(a); resultats.appendChild(retour);
    var ul = el('ul', 'catalogue__liste catalogue__liste--fiche'); ul.appendChild(carte(x)); resultats.appendChild(ul);
    var utiles = Object.keys(D.missions).filter(function (m) { return D.missions[m].besoins.some(function (b) { return b[1].some(function (u) { return x.usages.indexOf(u) >= 0; }); }); });
    if (utiles.length) {
      var p = el('p', 'catalogue__etiquettes'); p.appendChild(el('span', '', 'Sert pour : '));
      utiles.forEach(function (m) { var l = el('a', '', D.missions[m].nom); l.href = '#mission=' + m; p.appendChild(l); });
      resultats.appendChild(p);
    }
    var vus = {}; vus[x.id] = 1;
    var neufs = function (l) { return (l || []).filter(function (y) { if (vus[y.id]) return false; vus[y.id] = 1; return true; }); };
    voisins('Autres versions', neufs(liens.familles[racine(x)]), 'v');
    voisins(x.sorte === 'sort' ? 'Sorts liés' : 'Sorts qu’il reproduit ou cite', neufs(liens.cite[x.id]), 'c');
    voisins(x.sorte === 'sort' ? 'Objets et sorts qui le citent' : 'Cité par', neufs(liens.citePar[x.id]), 'p');
    // Même usage principal, les plus proches par le nombre d'usages partagés puis par le prix
    var u = x.usages.filter(function (k) { return k !== 'idee' && k !== 'mal'; })[0], prix = function (y) { var v = y.sorte === 'objet' ? y.prix : y.parchemin; return v || 0; };
    var score = function (y) { return y.usages.filter(function (k) { return x.usages.indexOf(k) >= 0; }).length; };
    if (u) voisins('Dans le même genre', neufs(TOUT.filter(function (y) { return y.sorte === x.sorte && y.usages[0] === u && y.usages.indexOf('mal') < 0; })
      .sort(function (b, c) { return score(c) - score(b) || Math.abs(prix(b) - prix(x)) - Math.abs(prix(c) - prix(x)) || b.nom.localeCompare(c.nom, 'fr'); }).slice(0, 24)), 'g');
  }

  // Ce qui est filtré, en mots : on arrive souvent ici par un lien, sans avoir vu les réglages.
  function filtre() {
    var nom = function (l, v) { return v && l.filter(function (c) { return c[0] === v; }).map(function (c) { return c[1]; })[0]; };
    return [etat.mission && D.missions[etat.mission].nom, nom(GENRES, etat.genre), etat.q && '« ' + etat.q + ' »', D.usages[etat.usage], etat.etiquette && intitule(etat.etiquette), nom(PRIX, etat.max),
      etat.classe && 'sorts ' + (/^[EA]/.test(nom(CLASSES, etat.classe)) ? 'd’' : 'de ') + nom(CLASSES, etat.classe).toLowerCase(), etat.niveau && (etat.niveau === '1' ? 'niveaux 0 et 1' : 'niveau ' + etat.niveau + ' au plus'), nom(LIVRES, etat.livre), etat.idees && 'ce à quoi on pense moins', etat.signets && 'mes signets'].filter(Boolean).join(', ');
  }
  function rendre() {
    ecrire();
    puces.forEach(function (p) { p.b.setAttribute('aria-pressed', String((etat.mission || '') === p.id)); });
    genres.forEach(function (p) { p.b.setAttribute('aria-pressed', String((etat.genre || '') === p.id)); });
    signets.setAttribute('aria-pressed', String(!!etat.signets));
    resultats.textContent = '';
    var seule = etat.fiche && PAR_ID[etat.fiche];
    [].forEach.call(hote.children, function (n) { if (n !== resultats) n.hidden = !!seule; });
    if (seule) { fiche(seule); return; }
    delete etat.fiche;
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
          .sort(function (a, c) { return (c.isidoro !== null) - (a.isidoro !== null) || tri(a, c); });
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
    compte.textContent = !total && etat.signets ? 'Aucun signet ici : touchez « ☆ Garder » sous une entrée.' : total ? total + (total > 1 ? ' entrées' : ' entrée') + (filtre() ? '\u00A0· ' + filtre() : '') : 'Rien ne correspond : enlevez un filtre ou essayez un autre mot.';
    effacer.hidden = !filtree();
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
  choix('Classe', 'classe', CLASSES);
  choix('Niveau de sort', 'niveau', [['', 'Tous'], ['1', '0 et 1'], ['2', '2 au plus'], ['3', '3 au plus'], ['4', '4 au plus'], ['5', '5 au plus'], ['6', '6 au plus'], ['7', '7 au plus'], ['8', '8 au plus'], ['9', '9 au plus']]);
  choix('Usage', 'usage', [['', 'Tous les usages']].concat(USAGES.filter(function (u) { return u !== 'idee'; }).map(function (u) { return [u, D.usages[u]]; }).sort(function (a, b) { return a[1].localeCompare(b[1], 'fr'); })));
  choix('Livre', 'livre', LIVRES);
  var toutes = {}; TOUT.forEach(function (x) { x.marques.forEach(function (e) { toutes[e] = 1; }); });
  choix('Classement', 'etiquette', [['', 'Tous']].concat(Object.keys(FAMILLES).reduce(function (l, f) {
    return l.concat(Object.keys(toutes).filter(function (e) { return e.indexOf(f + ':') === 0; }).sort(function (a, b) { return intitule(a).localeCompare(intitule(b), 'fr'); })
      .map(function (e) { return [e, FAMILLES[f] + ' : ' + intitule(e)]; }));
  }, [])));
  var li = el('label', 'catalogue__case'), idees = el('input'); idees.type = 'checkbox'; li.appendChild(idees); li.appendChild(document.createTextNode('Seulement ce à quoi on pense moins'));
  idees.addEventListener('change', function () { regler('idees', idees.checked ? '1' : ''); }); filtres.appendChild(li);
  hote.appendChild(filtres);

  var signets = el('button', 'ecran__bouton ecran__bouton--discret catalogue__mes-signets', '★ Mes signets'); signets.type = 'button';
  signets.addEventListener('click', function () { regler('signets', etat.signets ? '' : '1'); }); hote.appendChild(signets);

  var barre = el('div', 'catalogue__barre'), compte = el('p', 'catalogue__compte'), effacer = el('button', 'ecran__bouton ecran__bouton--discret', 'Tout effacer');
  compte.setAttribute('role', 'status'); effacer.type = 'button';
  effacer.addEventListener('click', function () { etat = {}; ouverts = {}; remplir(); rendre(); q.focus(); });
  barre.appendChild(compte); barre.appendChild(effacer); hote.appendChild(barre);
  var resultats = el('div', 'catalogue__resultats'); hote.appendChild(resultats);

  function remplir() { Object.keys(champs).forEach(function (k) { champs[k].value = etat[k] || ''; }); idees.checked = !!etat.idees; }
  // Un lien qui filtre (« #usage=silence ») ou qui ouvre une fiche mène aux réponses ; les réglages restent au-dessus.
  function filtree() { return CLES.some(function (k) { return etat[k]; }); }
  function viser() { (etat.fiche || !filtree() ? hote : barre).scrollIntoView({ block: 'start' }); }
  window.addEventListener('hashchange', function () {
    if (/=/.test(location.hash) || !location.hash || location.hash === '#') { etat = lire(); ouverts = {}; remplir(); rendre(); viser(); }
  });
  remplir(); rendre();
  var entree = window.performance && performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  if (filtree() && (!entree || entree.type === 'navigate')) viser();   // en revenant sur la page, on la retrouve où on l'avait laissée
})();
