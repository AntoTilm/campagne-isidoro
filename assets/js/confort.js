// Confort de lecture, sur toutes les pages : thème et taille du texte, tout déplier, partager, reprendre là où on s'était arrêté.
// Les réglages restent dans ce navigateur (« lames-confort »). Un petit script en tête de page les applique avant l'affichage
// (gabarit, dans src/build.mjs) ; le thème sombre est la feuille assets/css/sombre.css, dont on change l'attribut media.
(function () {
  'use strict';
  var CLE = 'lames-confort', TAILLES = [85, 92, 100, 110, 120, 135, 150], racine = document.documentElement;
  var MEDIA = { '': 'screen and (prefers-color-scheme: dark)', clair: 'not all', sombre: 'screen' };
  var reglages = {};
  try { reglages = JSON.parse(localStorage.getItem(CLE) || '{}') || {}; } catch (e) { /* stockage indisponible : réglages le temps de la page */ }
  function garder() { try { localStorage.setItem(CLE, JSON.stringify(reglages)); } catch (e) { /* idem */ } }
  function appliquer() {
    var sombre = document.getElementById('sombre'), y = haut();
    if (sombre) sombre.media = MEDIA[reglages.theme || ''];
    racine.style.fontSize = reglages.taille ? reglages.taille + '%' : '';
    if (y) window.scrollBy(0, y.n.getBoundingClientRect().top - y.y);   // on garde sous les yeux ce qu'on lisait
  }
  function haut() {
    var n = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 3); n = n && n.closest('main p, main li, main h2, main h3, main tr');
    return n ? { n: n, y: n.getBoundingClientRect().top } : null;
  }

  // ------------------------------------------------------------ tout déplier
  var main = document.getElementById('contenu'), ouverts = null;
  function replis() { return Array.prototype.filter.call(main.querySelectorAll('details'), function (d) { return !d.closest('.catalogue, .sommaire'); }); }
  function basculerReplis() {
    if (ouverts) { ouverts.forEach(function (d) { d.open = false; }); ouverts = null; }
    else { ouverts = replis().filter(function (d) { return !d.open; }); ouverts.forEach(function (d) { d.open = true; }); }
    document.querySelectorAll('[data-confort="deplier"]').forEach(nommer);
  }
  function nommer(b) { b.textContent = ouverts ? 'Tout replier' : 'Tout déplier'; }
  // Une page faite de sections repliées porte le bouton au-dessus de la première.
  var premiers = main.querySelectorAll('.page > details.repli, .page-dossiers-liste > details.repli');
  if (premiers.length > 3) {
    var p = document.createElement('p');
    p.className = 'tout-deplier'; p.innerHTML = '<button type="button" data-confort="deplier">Tout déplier</button>';
    premiers[0].parentNode.insertBefore(p, premiers[0]);
  }

  // ------------------------------------------------------------ le panneau
  function ouvrir() {
    var f = Lames.ouvrirFeuille('Confort de lecture', '<div class="confort">' +
      '<div class="confort__ligne"><span id="confort-theme">Apparence</span><div class="segments" role="group" aria-labelledby="confort-theme">' + [['', 'Automatique'], ['clair', 'Clair'], ['sombre', 'Sombre']].map(function (t) { return '<button type="button" data-theme="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="confort__ligne"><span id="confort-taille">Taille du texte</span><div class="segments" role="group" aria-labelledby="confort-taille"><button type="button" data-taille="-1" aria-label="A− : plus petit">A−</button><button type="button" data-taille="0" title="Taille normale"></button><button type="button" data-taille="1" aria-label="A+ : plus grand">A+</button></div></div>' +
      '<p class="confort__actions">' + (replis().length ? '<button type="button" class="ecran__bouton ecran__bouton--discret" data-confort="deplier"></button>' : '') +
      '<button type="button" class="ecran__bouton ecran__bouton--discret" data-confort="partager">Partager</button><button type="button" class="ecran__bouton ecran__bouton--discret" data-confort="imprimer">Imprimer, PDF</button></p></div>', 'feuille--confort');
    if (!f) return;
    etat(f);
    f.addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-theme')) reglages.theme = b.getAttribute('data-theme');
      else if (b.hasAttribute('data-taille')) {
        var pas = +b.getAttribute('data-taille'), i = TAILLES.indexOf(reglages.taille || 100);
        reglages.taille = pas ? TAILLES[Math.max(0, Math.min(TAILLES.length - 1, i + pas))] : 100;
        if (reglages.taille === 100) delete reglages.taille;
      } else return;
      if (!reglages.theme) delete reglages.theme;
      garder(); appliquer(); etat(f);
    });
    var premier = f.querySelector('[aria-pressed="true"]'); if (premier) premier.focus({ preventScroll: true });
  }
  function etat(f) {
    f.querySelectorAll('[data-theme]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-theme') === (reglages.theme || ''))); });
    var t = reglages.taille || 100, i = TAILLES.indexOf(t);
    f.querySelector('[data-taille="0"]').textContent = t + '\u00A0%';
    f.querySelector('[data-taille="-1"]').disabled = i === 0;
    f.querySelector('[data-taille="1"]').disabled = i === TAILLES.length - 1;
    f.querySelectorAll('[data-confort="deplier"]').forEach(nommer);
  }
  Lames.ouvrirConfort = ouvrir;
  window.addEventListener('storage', function (ev) { if (ev.key === CLE) { try { reglages = JSON.parse(ev.newValue || '{}') || {}; } catch (e) { return; } appliquer(); } });

  function partager() {
    var ici = Lames.ici(), base = new URL(Lames.racine || './', location.href).href, u = base + (ici.u === 'index.html' ? '' : ici.u);
    var titre = [ici.t, ici.p].filter(Boolean).join(' · ');
    if (navigator.share) { navigator.share({ title: titre, url: u }).catch(function () { /* partage annulé */ }); return; }
    Lames.copier(u).then(function () { Lames.dire('Lien copié : <b>' + Lames.echapper(ici.t) + '</b>'); }, function () { Lames.dire(Lames.echapper(u), 12000); });
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-confort]'); if (!b) return;
    var quoi = b.getAttribute('data-confort');
    if (quoi === 'ouvrir') ouvrir();
    else if (quoi === 'deplier') { basculerReplis(); if (b.closest('.feuille')) Lames.fermerFeuille(); }
    else if (quoi === 'partager') { Lames.fermerFeuille(); partager(); }
    else if (quoi === 'imprimer') { Lames.fermerFeuille(); setTimeout(function () { window.print(); }, 50); }
  });
})();

// ================================================================ reprendre la lecture
// Dans une séance, un journal, un document ou une fiche de roman, la page retient le paragraphe où l'on s'arrête
// (« lames-lectures ») ; l'accueil propose d'y revenir, et la page aussi quand on la rouvre.
(function () {
  'use strict';
  var CLE = 'lames-lectures', S = Lames.signets, h = Lames.echapper;
  function lire() { try { return JSON.parse(localStorage.getItem(CLE) || '{}') || {}; } catch (e) { return {}; } }
  function ecrire(l) {
    var gardees = {};
    Object.keys(l).sort(function (a, b) { return l[b].d - l[a].d; }).slice(0, 12).forEach(function (u) { gardees[u] = l[u]; });
    try { localStorage.setItem(CLE, JSON.stringify(gardees)); } catch (e) { /* stockage indisponible */ }
  }

  // Accueil : les lectures en cours
  var ici = document.getElementById('reprendre');
  if (ici) {
    var montrer = function () {
      var l = lire(), u = Object.keys(l).sort(function (a, b) { return l[b].d - l[a].d; }).slice(0, 3);
      ici.hidden = !u.length;
      ici.innerHTML = u.length ? '<h2 class="reprendre__titre">Reprendre la lecture</h2><ul>' + u.map(function (x) {
        return '<li><a href="' + h(x) + '#reprendre"><b>' + h(l[x].t) + '</b><span>' + h([l[x].s, l[x].p + '\u00A0%'].filter(Boolean).join(' · ')) + '</span></a><button type="button" data-oublier="' + h(x) + '" aria-label="Retirer : ' + h(l[x].t) + '">×</button></li>';
      }).join('') + '</ul>' : '';
    };
    ici.addEventListener('click', function (ev) { var b = ev.target.closest('[data-oublier]'); if (b) { var l = lire(); delete l[b.getAttribute('data-oublier')]; ecrire(l); montrer(); } });
    window.addEventListener('pageshow', montrer);
    montrer();
  }

  var texte = document.querySelector('.lecture .texte');
  if (!texte) return;
  var blocs = texte.querySelectorAll('p, li, h2, h3, h4, tr, blockquote');
  function oublier() { var l = lire(); if (l[S.page]) { delete l[S.page]; ecrire(l); } }
  function noter() {
    var r = texte.getBoundingClientRect(), ligne = window.innerHeight * 0.3;
    if (r.height < 2 * window.innerHeight) return;
    var part = (ligne - r.top) / r.height;
    if (part < 0.04) return;
    if (r.bottom < window.innerHeight * 1.15) { oublier(); return; }   // arrivé au bout
    for (var i = 0, section = ''; i < blocs.length; i++) {
      var b = blocs[i].getBoundingClientRect();
      if (!b.height) continue;
      if (/^H[23]$/.test(blocs[i].tagName) && b.top < ligne) section = S.repere(blocs[i]).t;
      if (b.bottom > ligne) break;
    }
    if (i >= blocs.length) return;
    var l = lire();
    l[S.page] = { i: i, n: blocs.length, t: S.titrePage, s: section, p: Math.round(part * 100), d: Date.now() };
    ecrire(l);
  }
  var minuterie = 0;
  window.addEventListener('scroll', function () { clearTimeout(minuterie); minuterie = setTimeout(noter, 500); }, { passive: true });

  function reprendre(x) {
    var b = blocs[Math.min(blocs.length - 1, x.n === blocs.length ? x.i : Math.round(x.i * blocs.length / x.n))];
    Lames.ouvrirAutour(b);
    window.scrollTo(0, window.scrollY + b.getBoundingClientRect().top - window.innerHeight * 0.2);
    b.classList.add('est-repris'); setTimeout(function () { b.classList.remove('est-repris'); }, 2600);
  }
  var x = lire()[S.page];
  if (location.hash === '#reprendre') {
    history.replaceState(history.state, '', location.pathname + location.search);
    if (x) (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(function () { reprendre(x); });
  } else if (x && !location.hash) window.addEventListener('load', function () {
    setTimeout(function () {   // le navigateur a pu revenir de lui-même au bon endroit
      if (window.scrollY > 150 || document.querySelector('.surligne')) return;
      Lames.dire('Vous en étiez à ' + (x.s ? '«\u00A0' + h(x.s) + '\u00A0» (' + x.p + '\u00A0%)' : x.p + '\u00A0%') + '. <button type="button" data-reprendre>Reprendre</button>', 9000).querySelector('[data-reprendre]').addEventListener('click', function (ev) {
        ev.target.closest('.message').classList.remove('est-visible'); reprendre(x);
      });
    }, 350);
  });
})();
