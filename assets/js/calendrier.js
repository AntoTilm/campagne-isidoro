// Le calendrier de 1373, en tête de la chronologie : un mois à la fois, ce que l'on sait de chaque jour, et les jours qui
// restent avant chaque échéance. Les données viennent de src/calendrier.mjs (assets/js/jours.js) et de la frise de la page.
(function () {
  'use strict';
  var J = window.JOURS, boite = document.getElementById('calendrier');
  if (!J || !boite) return;
  var h = Lames.echapper, FETES = J.fetes;

  // ------------------------------------------------------------ les jours
  var RANGS = [];
  J.mois.forEach(function (m, i) { for (var j = 1; j <= (m[3] ? 31 : 30); j++) RANGS.push((i + 1) + '-' + j); });
  var rang = function (jour) { return RANGS.indexOf(jour); };
  function nom(jour) { var p = jour.split('-'), m = J.mois[p[0] - 1]; return p[1] === '31' ? m[3] : (p[1] === '1' ? '1er' : p[1]) + ' ' + m[0]; }
  function cle(jour) { return Lames.plier(nom(jour)).replace(/[^a-z0-9]+/g, '-'); }
  function ecart(jour) {
    var n = rang(jour) - rang(aujourdhui());
    return n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : n === -1 ? 'hier' : (n > 0 ? 'dans ' : 'il y a ') + Math.abs(n) + ' jours';
  }

  // Réglages gardés sur l'appareil : la date du jour (oubliée quand le site en change) et l'horaire du convoi
  function lu(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function garde(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* navigation privée */ } }
  function choisie() { var p = (lu('lames-aujourdhui') || '').split('|'); return p[1] === J.aujourdhui && rang(p[0]) >= 0 ? p[0] : ''; }
  function aujourdhui() { return choisie() || J.aujourdhui; }
  var retard = lu('lames-convoi') === '30' ? 30 : 0;

  // ------------------------------------------------------------ ce que l'on sait
  var frise = Array.from(document.querySelectorAll('.frise > li[data-an]')).map(function (li) {
    var p = li.querySelector('.frise__corps p');
    return { li: li, an: +li.getAttribute('data-an'), jours: (li.getAttribute('data-jours') || '').split(' ').filter(Boolean), mois: +li.getAttribute('data-mois'), environ: li.hasAttribute('data-environ'), texte: p ? p.textContent.trim() : '', date: (li.querySelector('.frise__an small') || {}).textContent || '' };
  });
  var decale = function (jour, n) { return RANGS[rang(jour) + n]; };
  function prevus() { return J.prevus.map(function (p) { return { jour: p[1] === 'convoi' && retard ? decale(p[0], retard) : p[0], trajet: p[1], nom: p[2], texte: p[3], url: p[4] }; }).filter(function (p) { return p.jour; }); }
  var deLAn = function (e) { return e.an === J.an; };
  function du(jour) {
    return {
      frise: frise.filter(function (e) { return deLAn(e) && e.jours.indexOf(jour) >= 0; }),
      prevus: prevus().filter(function (p) { return p.jour === jour; }),
      notes: J.notes.filter(function (n) { return n[0] === jour; }),
      cites: J.cites[jour] || [],
      ailleurs: frise.filter(function (e) { return !deLAn(e) && e.jours.indexOf(jour) >= 0; })
    };
  }
  // Le texte des trajets garde son Markdown : [un lien](page.html), **important**
  function enLigne(s) { return h(s).replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>'); }
  function court(s, max) { var p = (/^[\s\S]*?[.!?…](?=\s|$)/.exec(s) || [s])[0]; return p.length <= max ? p : p.slice(0, p.lastIndexOf(' ', max)) + '…'; }

  // Pleines lunes à venir : celles du livre, et celle que l'on attend en comptant depuis la dernière jouée
  function lunesAVenir(depuis) {
    var l = Object.keys(J.lunes).filter(function (j) { return rang(j) > rang(depuis); }).slice(0, 2).map(function (j) { return { jour: j, texte: 'Pleine lune du calendrier officiel, à ' + J.lunes[j] + '.' }; });
    var jouees = J.notes.filter(function (n) { return n[1] === 'lune'; }), d = jouees[jouees.length - 1];
    if (d) {
      var r = rang(d[0]);
      while (r <= rang(depuis)) r += J.cycle;
      if (RANGS[Math.round(r)]) l.push({ jour: RANGS[Math.round(r)], environ: true, texte: 'Pleine lune, si l’on compte depuis celle du ' + nom(d[0]) + ', racontée en jeu.' });
    }
    return l;
  }

  // ------------------------------------------------------------ dessin
  var mois = 5, jour = null;
  boite.insertAdjacentHTML('beforeend',
    '<div class="cal__mois" role="group" aria-label="Mois">' + J.mois.map(function (m, i) { return '<button type="button" data-mois="' + (i + 1) + '">' + h(m[0]) + '</button>'; }).join('') + '</div>' +
    '<div class="cal__corps"><div class="cal__gauche"><div class="cal__tete"><button type="button" class="cal__pas" data-pas="-1" aria-label="Mois précédent">‹</button><p class="cal__titre" aria-live="polite"></p><button type="button" class="cal__pas" data-pas="1" aria-label="Mois suivant">›</button></div>' +
    '<div class="cal__grille"></div><p class="cal__legende"><span><i class="point point--frise"></i> ce qui s’est passé</span><span><i class="point point--prevu"></i> prévu</span><span><i class="point point--cite"></i> cité ailleurs</span><span><i class="lune lune--jeu"></i> pleine lune en jeu</span><span><i class="lune"></i> selon le livre</span></p></div>' +
    '<div class="cal__jour" tabindex="-1"></div></div><div class="cal__echeances"></div>');
  var rangee = boite.querySelector('.cal__mois'), grille = boite.querySelector('.cal__grille'), panneau = boite.querySelector('.cal__jour'), suite = boite.querySelector('.cal__echeances');

  function dessinerCase(j) {
    var d = du(j), n = +j.split('-')[1], ici = j === aujourdhui(), enJeu = d.notes.some(function (x) { return x[1] === 'lune'; }), livre = J.lunes[j] !== undefined;
    var prevu = d.prevus.length || d.notes.some(function (x) { return x[1] === 'echeance'; });
    var dit = [d.frise.length ? d.frise.length + ' événement' + (d.frise.length > 1 ? 's' : '') : '', prevu ? 'prévu' : '', !d.frise.length && !prevu && d.cites.length ? 'cité' : '', enJeu || livre ? 'pleine lune' : '', ici ? 'aujourd’hui' : ''].filter(Boolean);
    var points = d.frise.slice(0, 3).map(function () { return '<i class="point point--frise"></i>'; }).join('') + (prevu ? '<i class="point point--prevu"></i>' : '') + (!d.frise.length && !prevu && d.cites.length ? '<i class="point point--cite"></i>' : '');
    return '<button type="button" class="jour' + (n === 31 ? ' jour--fete' : '') + (rang(j) > rang(aujourdhui()) ? ' jour--apres' : '') + (ici ? ' jour--ici' : '') + (dit.length ? '' : ' jour--vide') + '" data-jour="' + j + '" aria-pressed="' + (j === jour) + '" aria-label="' + h(nom(j) + (dit.length ? ' : ' + dit.join(', ') : '')) + '">' +
      '<span class="jour__n">' + (n === 31 ? h(nom(j)) : n === 1 ? '1<sup>er</sup>' : n) + '</span>' + (enJeu || livre ? '<i class="lune' + (enJeu ? ' lune--jeu' : '') + '"></i>' : '') + '<span class="jour__points">' + points + '</span></button>';
  }
  function dessiner() {
    var m = J.mois[mois - 1];
    boite.querySelector('.cal__titre').innerHTML = '<strong>' + h(m[0]) + ' ' + J.an + '</strong> <span>' + h(m[2]) + (m[1] ? ' ; ' + h(m[1]) + ' en version française' : '') + '</span>';
    grille.innerHTML = RANGS.filter(function (j) { return +j.split('-')[0] === mois; }).map(dessinerCase).join('');
    rangee.querySelectorAll('button').forEach(function (b) {
      var n = +b.getAttribute('data-mois'), ici = n === +aujourdhui().split('-')[0];
      b.setAttribute('aria-pressed', String(n === mois)); b.classList.toggle('est-ici', ici);
      if (n === mois) rangee.scrollLeft += b.getBoundingClientRect().left - rangee.getBoundingClientRect().left - (rangee.clientWidth - b.offsetWidth) / 2;
    });
    boite.querySelectorAll('.cal__pas').forEach(function (b) { b.disabled = mois + +b.getAttribute('data-pas') < 1 || mois + +b.getAttribute('data-pas') > 12; });
    if (jour) dessinerJour(); else dessinerMois();
    dessinerEcheances();
  }

  // Sans jour choisi : tout ce qu'on sait du mois, dans l'ordre
  function dessinerMois() {
    var l = [];
    frise.filter(function (e) { return deLAn(e); }).forEach(function (e) {
      if (e.mois === mois) l.push({ r: 0, date: e.date, texte: e.texte, lien: '#' + e.li.id });
      else if (e.jours.length && +e.jours[0].split('-')[0] === mois) l.push({ r: rang(e.jours[0]) + 1, jour: e.jours[0], date: e.date, texte: e.texte });
    });
    prevus().forEach(function (p) { if (+p.jour.split('-')[0] === mois) l.push({ r: rang(p.jour) + 1, jour: p.jour, date: nom(p.jour), prevu: true, texte: p.nom + '. ' + p.texte.replace(/\[([^\]]*)\]\([^)]*\)|\*\*/g, '$1') }); });
    J.notes.forEach(function (n) { if (n[1] === 'echeance' && +n[0].split('-')[0] === mois) l.push({ r: rang(n[0]) + 1, jour: n[0], date: nom(n[0]), prevu: true, texte: n[2] }); });
    l.sort(function (a, b) { return a.r - b.r; });
    var bref = function (e) { return e.texte.length > 135 ? court(e.texte, 135) : e.texte; };
    panneau.innerHTML = '<h3>' + h(J.mois[mois - 1][0]) + ', jour par jour</h3>' + (l.length ? '<ol class="cal__agenda">' + l.map(function (e) {
      var corps = '<span class="cal__date">' + h(e.date) + (e.prevu ? ' <em>prévu</em>' : '') + '</span><span>' + h(bref(e)) + '</span>';
      return '<li>' + (e.jour ? '<button type="button" data-vers="' + e.jour + '">' + corps + '</button>' : '<a href="' + e.lien + '">' + corps + '</a>') + '</li>';
    }).join('') + '</ol>' : '<p class="cal__rien">Rien de daté ce mois-ci.</p>');
  }

  function dessinerJour() {
    var d = du(jour), s = '', fete = FETES[jour];
    var dire = function (n) { return n[3] ? ' (<a href="' + h(n[3]) + '">' + h(n[2].replace(/\.$/, '')) + '</a>)' : ''; };
    var lunes = d.notes.filter(function (n) { return n[1] === 'lune'; }).map(function (n) { return '<p class="cal__lune"><i class="lune lune--jeu"></i> Pleine lune, racontée en jeu' + dire(n) + '.</p>'; }).join('') +
      (J.lunes[jour] !== undefined ? '<p class="cal__lune"><i class="lune"></i> Pleine lune à ' + J.lunes[jour] + ', selon <i>Les Royaumes Oubliés</i>, p. 228-229.</p>' : '');
    if (fete) s += '<p>' + h(fete) + ' <span class="dossier__source">Les Royaumes Oubliés, p. 77</span></p>';
    s += lunes;
    d.notes.forEach(function (n) { if (n[1] === 'echeance') s += '<div class="cal__fait cal__fait--prevu"><p>' + enLigne(n[2]) + (n[3] ? ' <a href="' + h(n[3]) + '">En savoir plus →</a>' : '') + '</p></div>'; });
    d.prevus.forEach(function (p) { s += '<div class="cal__fait cal__fait--prevu"><p class="cal__nature">Prévu' + (p.trajet === 'convoi' && retard ? ', avec un mois de retard' : '') + '</p><p><strong>' + h(p.nom) + '.</strong> ' + enLigne(p.texte) + ' <a href="' + h(p.url) + '">Sur la carte →</a></p></div>'; });
    d.frise.forEach(function (e) {
      var c = e.li.querySelector('.frise__corps').cloneNode(true);
      c.querySelectorAll('[id]').forEach(function (x) { x.removeAttribute('id'); });
      c.querySelectorAll('.etoile').forEach(function (x) { x.remove(); });
      s += '<div class="cal__fait">' + (e.jours.length > 1 || e.environ ? '<p class="cal__nature">' + h(e.date) + '</p>' : '') + c.innerHTML + '</div>';
    });
    if (d.cites.length) {
      var ligne = function (c) { return '<li><a class="extraits__titre" href="' + h(c[2]) + '">' + c[0] + '</a><span class="extraits__nature">' + (c[1] || h(c[4])) + '</span><p>' + c[3] + '</p></li>'; };
      s += '<h4>Où l’on parle de ce jour</h4><ul class="extraits">' + d.cites.slice(0, 4).map(ligne).join('') + '</ul>' +
        (d.cites.length > 4 ? '<details class="extraits__suite"><summary>Voir ' + (d.cites.length === 5 ? 'un autre passage' : 'les ' + (d.cites.length - 4) + ' autres') + '</summary><ul class="extraits">' + d.cites.slice(4).map(ligne).join('') + '</ul></details>' : '');
    }
    if (d.ailleurs.length) s += '<h4>Le même jour, d’autres années</h4><ul class="cal__ailleurs">' + d.ailleurs.map(function (e) { return '<li><a href="#' + e.li.id + '">' + e.an + '</a> ' + h(court(e.texte, 150)) + '</li>'; }).join('') + '</ul>';
    if (!s) s = '<p class="cal__rien">Rien n’est noté ce jour-là.</p>';
    var ici = jour === aujourdhui();
    panneau.innerHTML = '<p class="cal__retour"><button type="button" data-vers="">‹ Tout ' + h(J.mois[mois - 1][0]) + '</button></p>' +
      '<h3>' + h(nom(jour)) + ' ' + J.an + '</h3><p class="cal__ecart">' + (ici ? (choisie() ? 'Aujourd’hui' : 'Aujourd’hui, à peu près (?)') : ecart(jour).replace(/^./, function (c) { return c.toUpperCase(); }) +
      ' <button type="button" class="cal__regler" data-aujourdhui="' + jour + '">En faire la date d’aujourd’hui</button>') + '</p>' + s;
    panneau.querySelector('h3').appendChild(Lames.signets.etoile({ u: 'chronologie.html#jour=' + cle(jour), t: nom(jour) + ' ' + J.an, p: 'Calendrier' }));
  }

  function dessinerEcheances() {
    var t = aujourdhui(), l = prevus().map(function (p) { return { jour: p.jour, trajet: p.trajet, url: p.url, texte: '<strong>' + h(p.nom) + '.</strong> ' + enLigne(p.texte) }; })
      .concat(J.notes.filter(function (n) { return n[1] === 'echeance'; }).map(function (n) { return { jour: n[0], url: n[3], texte: enLigne(n[2]) }; }))
      .concat(lunesAVenir(t).map(function (x) { return { jour: x.jour, environ: x.environ, lune: true, texte: x.texte + ' Le mot de passe de <a href="dossiers/personnage-malakar.html">Malakar</a> change.' }; }))
      .filter(function (e) { return rang(e.jour) > rang(t); }).sort(function (a, b) { return rang(a.jour) - rang(b.jour); });
    var ligne = function (e) { return '<li><button type="button" class="cal__dans" data-vers="' + e.jour + '"><b>' + ecart(e.jour).replace('dans ', '') + '</b> ' + (e.environ ? 'vers le ' : '') + h(nom(e.jour)) + '</button><span>' + (e.lune ? '<i class="lune"></i> ' : '') + e.texte + '</span></li>'; };
    suite.innerHTML = '<h3>Ce qui approche</h3><p class="cal__compte">Compté depuis le <strong>' + h(nom(t)) + '</strong>' + (choisie() ? ', la date que vous avez choisie. <button type="button" class="cal__regler" data-aujourdhui="">Revenir à celle du site</button>' : ' (?), une vingtaine de jours après la chute de Mintar. Pour changer de date, touchez un jour, puis « En faire la date d’aujourd’hui ».') + '</p>' +
      '<div class="cal__convoi" role="group" aria-label="Horaire du convoi"><span>Le convoi</span><button type="button" data-retard="0" aria-pressed="' + !retard + '">à l’heure de Teldorn</button><button type="button" data-retard="30" aria-pressed="' + !!retard + '">un mois plus tard</button><small>Il passe à Ankhapur le 16 Ches selon Teldorn, le 16 Tarsakh selon le MJ.</small></div>' +
      '<ol class="cal__liste">' + l.slice(0, 5).map(ligne).join('') + '</ol>' + (l.length > 5 ? '<details class="extraits__suite"><summary>Voir la suite (' + (l.length - 5) + ')</summary><ol class="cal__liste">' + l.slice(5).map(ligne).join('') + '</ol></details>' : '');
  }

  // ------------------------------------------------------------ gestes
  function aller(j, defiler) {
    jour = j || null;
    if (jour) mois = +jour.split('-')[0];
    history.replaceState(history.state, '', jour ? '#jour=' + cle(jour) : location.pathname + location.search);
    dessiner();
    // Sur un téléphone, le détail est sous la grille : on le montre.
    if (defiler) { var r = panneau.getBoundingClientRect(); if (r.top > innerHeight * .75 || r.top < 0) panneau.scrollIntoView({ block: r.top < 0 ? 'start' : 'center', behavior: 'smooth' }); }
  }
  function changerMois(n) { if (n < 1 || n > 12) return; mois = n; aller(null); }
  boite.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-mois')) changerMois(+b.getAttribute('data-mois'));
    else if (b.hasAttribute('data-pas')) changerMois(mois + +b.getAttribute('data-pas'));
    else if (b.hasAttribute('data-jour')) { var j = b.getAttribute('data-jour'); aller(j === jour ? null : j, true); var c = grille.querySelector('[data-jour="' + j + '"]'); if (c) c.focus({ preventScroll: true }); }
    else if (b.hasAttribute('data-vers')) { aller(b.getAttribute('data-vers')); if (jour || panneau.contains(b)) panneau.focus({ preventScroll: true }); boite.querySelector('.cal__corps').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    else if (b.hasAttribute('data-aujourdhui')) { var v = b.getAttribute('data-aujourdhui'); garde('lames-aujourdhui', v && v !== J.aujourdhui ? v + '|' + J.aujourdhui : null); dessiner(); Lames.dire(v ? 'Aujourd’hui : ' + nom(v) + '. Les jours se comptent depuis cette date.' : 'Date du site : ' + nom(J.aujourdhui) + '.'); }
    else if (b.hasAttribute('data-retard')) { retard = +b.getAttribute('data-retard'); garde('lames-convoi', retard ? '30' : null); dessiner(); }
  });
  grille.addEventListener('keydown', function (ev) {
    var c = ev.target.closest('[data-jour]'), pas = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -10, ArrowDown: 10 }[ev.key];
    if (!c || !pas) return;
    ev.preventDefault();
    var j = RANGS[rang(c.getAttribute('data-jour')) + pas];
    if (!j) return;
    if (+j.split('-')[0] !== mois) { mois = +j.split('-')[0]; jour = null; dessiner(); }
    grille.querySelector('[data-jour="' + j + '"]').focus();
  });
  var doigt = null;
  grille.addEventListener('touchstart', function (ev) { doigt = ev.touches.length === 1 ? [ev.touches[0].clientX, ev.touches[0].clientY] : null; }, { passive: true });
  grille.addEventListener('touchend', function (ev) {
    if (!doigt) return;
    var dx = ev.changedTouches[0].clientX - doigt[0], dy = ev.changedTouches[0].clientY - doigt[1];
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) changerMois(mois + (dx < 0 ? 1 : -1));
    doigt = null;
  }, { passive: true });

  function depuisAncre() {
    var m = /^#jour=(.+)$/.exec(location.hash), j = m && RANGS.find(function (r) { return cle(r) === decodeURIComponent(m[1]); });
    if (!j) return false;
    aller(j);
    boite.scrollIntoView({ block: 'start' });
    return true;
  }
  mois = +aujourdhui().split('-')[0] || 1;
  window.addEventListener('hashchange', depuisAncre);
  if (!depuisAncre()) dessiner();
})();
