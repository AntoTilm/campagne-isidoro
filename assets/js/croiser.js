// Tous les dossiers : trouver un nom, ou en croiser plusieurs pour lire les endroits du site qui parlent de tous à la fois.
// L'adresse garde le croisement : dossiers.html#croiser=personnage:alcatar,divinite:talos
(function () {
  'use strict';
  var hote = document.getElementById('croiser');
  if (!hote) return;
  var h = Lames.echapper, plat = Lames.aplatir, choisis = [], P = null, R = null, filtre = '', PREMIERS = 12;
  hote.innerHTML = '<label class="croiser__label" for="croiser-champ">Trouver un nom, ou en croiser plusieurs</label>' +
    '<div class="croiser__ligne"><input id="croiser-champ" type="search" placeholder="Malakar, Talos, Ankhapur…" autocomplete="off"></div>' +
    '<p class="etiquettes croiser__propositions" aria-live="polite"></p><div class="croiser__resultats"></div>';
  var champ = hote.querySelector('input'), ligne = hote.querySelector('.croiser__ligne'), propositions = hote.querySelector('.croiser__propositions'), resultats = hote.querySelector('.croiser__resultats');

  function lire() {
    var m = /[#&]croiser=([^&]*)/.exec(location.hash);
    return m ? decodeURIComponent(m[1]).split(',').filter(Boolean) : [];
  }
  function ecrire() { history.replaceState(null, '', location.pathname + (choisis.length ? '#croiser=' + choisis.join(',') : '')); }

  // Les endroits qui portent toutes les étiquettes : une section, ou la page entière quand c'est elle qui les porte.
  function reunir(D, ids) {
    var res = [], pages = [];
    D.sections.forEach(function (s) {
      if (!ids.every(function (i) { return s.etiquettes[i]; })) return;
      if (ids.every(function (i) { return s.page.etiquettes.indexOf(i) >= 0; })) {
        if (pages.indexOf(s.page) < 0) { pages.push(s.page); res.push({ s: s, entiere: true, n: 1 }); }
        return;
      }
      var mieux = -1, choix = null, n = 0;
      s.passages.forEach(function (p) {
        var c = ids.filter(function (i) { return p.etiquettes.indexOf(i) >= 0; }).length;
        if (c) n++;
        if (c > mieux) { mieux = c; choix = p; }
      });
      res.push({ s: s, p: choix, n: n });
    });
    return res;
  }

  function regles(ids) { return ids.reduce(function (l, i) { return l.concat(P.parId[i].formes); }, []); }
  // Autour de chaque nom ; les morceaux qui se touchent n'en font qu'un.
  function extrait(texte, ids) {
    var toutes = Lames.regles(regles(ids));
    if (texte.length <= 330) return Lames.extrait(texte, toutes, 330);
    var bouts = ids.map(function (i) { return Lames.trouver(texte, Lames.regles(P.parId[i].formes))[0]; }).filter(Boolean).map(function (m) {
      var d = m[0] < 90 ? 0 : texte.indexOf(' ', m[0] - 80) + 1, f = m[1] + 110 >= texte.length ? texte.length : texte.lastIndexOf(' ', m[1] + 110);
      return [d, Math.max(f, m[1])];
    }).sort(function (a, b) { return a[0] - b[0]; }).reduce(function (l, b) {
      var a = l[l.length - 1];
      if (a && b[0] <= a[1] + 20) a[1] = Math.max(a[1], b[1]); else l.push(b);
      return l;
    }, []);
    if (!bouts.length) return Lames.extrait(texte, toutes, 260);
    return (bouts[0][0] ? '…\u00A0' : '') + bouts.map(function (b) { return Lames.extrait(texte.slice(b[0], b[1]), toutes, 9999); }).join(' […] ') + (bouts[bouts.length - 1][1] < texte.length ? '\u00A0…' : '');
  }
  function entree(r) {
    var s = r.s, titre = s.titre && s.titre !== s.page.titre ? s.titre : '';
    if (r.entiere) return '<li><a class="extraits__titre" href="' + h(s.url.split('#')[0]) + '">' + h(s.page.titre) + '</a><span class="extraits__nature">toute la page</span></li>';
    return '<li><a class="extraits__titre" href="' + h(s.url) + '">' + h(titre || s.page.titre) + '</a>' + (titre ? '<span class="extraits__nature">' + h(s.page.titre) + (s.page.numero ? ', n°\u00A0' + s.page.numero : '') + '</span>' : '') +
      '<p>' + (r.p ? extrait(r.p.texte, choisis) : '') + (r.n > 1 ? ' <a class="extraits__plus" href="' + h(s.url) + '">+\u00A0' + (r.n - 1) + ' passage' + (r.n > 2 ? 's' : '') + '</a>' : '') + '</p></li>';
  }

  // Ce qui lie les noms choisis : leurs liens directs ; à défaut, pour deux noms, de l'un à l'autre en passant par d'autres. [{ lien, de }]
  function liens() {
    var l = [];
    choisis.forEach(function (a, i) { choisis.slice(i + 1).forEach(function (b) { Lames.relations.entre(P, a, b).forEach(function (x) { l.push({ lien: x }); }); }); });
    return l.length || choisis.length !== 2 ? l : Lames.relations.chemin(P, choisis[0], choisis[1]);
  }
  function blocLiens() {
    var l = liens(), directs = !l.length || !l[0].de, liste = directs ? 'ul' : 'ol';
    if (!l.length) return '';
    return '<div class="croiser__liens"><p class="dossier__label">' + (directs ? 'Ce qui les lie' : 'De l’un à l’autre <span>aucun lien direct n’est connu</span>') + '</p>' +
      '<' + liste + ' class="liens-lignes">' + l.map(function (x) { return Lames.relations.ligne(x.lien, x.de); }).join('') + '</' + liste + '></div>';
  }

  function puceAjout(e, n) {
    return '<button type="button" class="etiq etiq--' + e.famille + '" data-ajouter="' + e.id + '"' + (n === 0 ? ' disabled' : '') + '>' + h(e.nom) + ' <span class="etiq__n">' + (n === undefined ? e.n : n) + '</span></button>';
  }
  function proposer() {
    var q = plat(champ.value).trim(), l = [];
    if (q) {
      l = P.etiquettes.filter(function (e) {
        if (choisis.indexOf(e.id) >= 0 || (!e.dossier && !choisis.length)) return false;
        if (!e.plat) { e.nNom = plat(e.nom); e.plat = e.nNom + plat(e.long + ' ' + e.formes.join(' ')); }
        return q.split(' ').every(function (m) { return e.plat.indexOf(' ' + m) >= 0; });
      }).map(function (e) { return { e: e, n: choisis.length ? reunir(P, choisis.concat(e.id)).length : e.n, r: (e.nNom.indexOf(' ' + q + ' ') === 0 ? 2 : e.nNom.indexOf(' ' + q) >= 0 ? 1 : 0) }; })
        .sort(function (a, b) { return (b.n > 0) - (a.n > 0) || b.r - a.r || b.n - a.n; }).slice(0, 14);
      propositions.innerHTML = l.length ? l.map(function (x) { return puceAjout(x.e, x.n); }).join('') : '<span class="croiser__rien">Aucun dossier à ce nom. La loupe, en haut, cherche dans tout le texte.</span>';
      return;
    }
    if (!choisis.length) { propositions.innerHTML = ''; return; }
    // Ce qui revient le plus aux mêmes endroits, sans laisser passer devant les noms cités partout.
    var comptes = {};
    reunir(P, choisis).forEach(function (r) { if (!r.entiere) Object.keys(r.s.etiquettes).forEach(function (i) { comptes[i] = (comptes[i] || 0) + 1; }); });
    l = Object.keys(comptes).filter(function (i) { return choisis.indexOf(i) < 0 && P.parId[i].dossier && comptes[i] > (choisis.length > 1 ? 0 : 1); })
      .sort(function (a, b) { return comptes[b] / Math.sqrt(P.parId[b].n) - comptes[a] / Math.sqrt(P.parId[a].n); }).slice(0, choisis.length > 1 && window.innerWidth < 600 ? 5 : 12);
    propositions.innerHTML = l.length ? '<span class="croiser__aide">' + (choisis.length > 1 ? 'Resserrer avec' : 'Croiser avec') + '</span>' + l.map(function (i) { return puceAjout(P.parId[i], reunir(P, choisis.concat(i)).length); }).join('') : '';
  }

  function rendre() {
    ligne.querySelectorAll('.croiser__nom').forEach(function (n) { ligne.removeChild(n); });
    choisis.forEach(function (i) {
      var e = P.parId[i], b = document.createElement('button');
      b.type = 'button'; b.className = 'croiser__nom etiq--' + e.famille; b.setAttribute('aria-label', 'Retirer ' + e.nom); b.innerHTML = h(e.nom) + ' <span aria-hidden="true">×</span>';
      b.addEventListener('click', function () { choisis = choisis.filter(function (x) { return x !== i; }); changer(); });
      ligne.insertBefore(b, champ);
    });
    champ.placeholder = choisis.length ? 'Ajouter un nom…' : 'Malakar, Talos, Ankhapur…';
    hote.classList.toggle('est-actif', choisis.length > 0);
    document.body.classList.toggle('croisement', choisis.length > 0);
    proposer();
    if (!choisis.length) { resultats.innerHTML = ''; return; }
    if (choisis.length === 1) {
      var seul = P.parId[choisis[0]];
      resultats.innerHTML = '<p class="croiser__un"><a href="' + h(seul.dossier || seul.fiche) + '">Ouvrir le dossier ' + h(seul.nom) + '</a>' + (seul.phrase ? ' <span>' + h(seul.phrase) + '</span>' : '') + '</p>';
      return;
    }
    var l = reunir(P, choisis), noms = choisis.map(function (i) { return P.parId[i].nom; }), html = filtre ? '' : blocLiens();
    var titre = (l.length ? l.length + ' endroit' + (l.length > 1 ? 's parlent' : ' parle') : 'Aucun endroit ne parle') + ' à la fois de ' + noms.slice(0, -1).join(', ') + ' et de ' + noms[noms.length - 1];
    html += '<h2 class="croiser__titre">' + h(titre.replace(/ de (?=[AEIOUYÀÂÉÈÊÎÔ])/g, ' d’').replace(/ de Les? /g, function (x) { return / Les /.test(x) ? ' des ' : ' du '; })) + '</h2>';
    var genres = Object.keys(P.genres).filter(function (g) { return l.some(function (r) { return r.s.page.genre === g; }); });
    if (filtre && genres.indexOf(filtre) < 0) filtre = '';
    if (genres.length > 1) html += '<div class="recherche__filtres" role="group" aria-label="Où chercher">' + [['', 'Tout', l.length]].concat(genres.map(function (g) { return [g, P.genres[g], l.filter(function (r) { return r.s.page.genre === g; }).length]; })).map(function (g) {
      return '<button type="button" data-genre="' + g[0] + '" aria-pressed="' + (filtre === g[0]) + '">' + h(g[1]) + ' <span class="etiq__n">' + g[2] + '</span></button>';
    }).join('') + '</div>';
    genres.filter(function (g) { return !filtre || g === filtre; }).forEach(function (g) {
      var ici = l.filter(function (r) { return r.s.page.genre === g; }), n = filtre ? 200 : PREMIERS;
      html += '<h3 class="croiser__genre">' + h(P.genres[g]) + '</h3><ul class="extraits">' + ici.slice(0, n).map(entree).join('') + '</ul>' +
        (ici.length > n ? '<p class="recherche__suite"><button type="button" data-genre="' + g + '">Voir les ' + (ici.length - n) + ' autres</button></p>' : '');
    });
    var objets = P.catalogue.filter(function (c) { return choisis.every(function (i) { return c.etiquettes.indexOf(i) >= 0; }); });
    if (objets.length && !filtre) html += '<h3 class="croiser__genre">Objets et sorts</h3><ul class="extraits">' + objets.slice(0, 20).map(function (o) { return '<li><a class="extraits__titre" href="' + h(o.url) + '">' + h(o.nom) + '</a><span class="extraits__nature">' + h(o.detail) + '</span></li>'; }).join('') + '</ul>';
    var lus = P.regles.filter(function (x) { return choisis.every(function (i) { return x.etiquettes.indexOf(i) >= 0; }); });
    if (lus.length && !filtre) html += '<h3 class="croiser__genre">Dans les livres officiels</h3><ul class="extraits">' + lus.slice(0, 20).map(function (x) { return '<li><a class="extraits__titre" href="' + h(x.url) + '">' + h(x.nom) + '</a><span class="extraits__nature">' + h(x.ou) + '</span></li>'; }).join('') + '</ul>';
    if (R && !filtre) {
      var romans = reunir(R, choisis);
      html += '<h3 class="croiser__genre">Romans</h3>' + (romans.length ? '<ul class="extraits">' + romans.slice(0, 30).map(entree).join('') + '</ul>' : '<p class="croiser__rien">Aucun roman ne les réunit, d’après ce que leurs fiches en tirent pour la campagne.</p>');
    }
    html += '<p class="croiser__actions">' + (l.length ? '<button type="button" class="ecran__bouton ecran__bouton--discret" data-copier>Copier ces passages</button>' : '') + (R ? '' : '<button type="button" class="ecran__bouton ecran__bouton--discret" data-romans>Chercher aussi dans les romans</button>') + '</p>';
    resultats.innerHTML = html;
    resultats.setAttribute('data-surligner', regles(choisis).join('|'));
    resultats.setAttribute('data-nom', noms.join(' et '));
  }
  // Le croisement en texte, pour le coller dans une conversation ou dans ses notes
  function enTexte() {
    var racine = location.href.replace(/[^/]*$/, ''), l = liens();
    return choisis.map(function (i) { return P.parId[i].nom; }).join(' × ') + '\n' + location.href + '\n\n' + (l.length ? l.map(function (x) { return Lames.relations.texte(x.lien, x.de); }).join('\n') + '\n\n' : '') + reunir(P, choisis).map(function (r) {
      return '- ' + r.s.page.titre + (r.s.titre && r.s.titre !== r.s.page.titre ? ' > ' + r.s.titre : '') + ' (' + racine + r.s.url + ')' + (r.p ? '\n  ' + r.p.texte : '');
    }).join('\n');
  }

  function changer() { filtre = ''; champ.value = ''; ecrire(); rendre(); }
  function demarrer() {
    return Lames.passages('campagne').then(function (D) { P = D; }, function () { propositions.innerHTML = '<span class="croiser__rien">Les passages n’ont pas pu se charger : vérifiez la connexion.</span>'; throw new Error('passages'); });
  }
  var minuterie;
  champ.addEventListener('focus', function () { demarrer().catch(function () { /* déjà dit */ }); });
  champ.addEventListener('input', function () { clearTimeout(minuterie); minuterie = setTimeout(function () { demarrer().then(proposer, function () { /* déjà dit */ }); }, 90); });
  champ.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter') { var b = propositions.querySelector('[data-ajouter]:not(:disabled)'); if (b && champ.value.trim()) b.click(); }
    else if (ev.key === 'Backspace' && !champ.value && choisis.length) { choisis.pop(); changer(); }
  });
  hote.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-ajouter')) { choisis.push(b.getAttribute('data-ajouter')); changer(); if (window.matchMedia('(hover: hover)').matches) champ.focus(); }
    else if (b.hasAttribute('data-genre')) { filtre = b.getAttribute('data-genre'); rendre(); if (b.closest('.recherche__suite')) resultats.scrollIntoView(); }
    else if (b.hasAttribute('data-copier')) Lames.copier(enTexte()).then(function () { Lames.dire('Passages copiés : il n’y a plus qu’à les coller.'); }, function () { Lames.dire('La copie n’a pas marché sur ce navigateur.'); });
    else if (b.hasAttribute('data-romans')) { b.disabled = true; b.textContent = 'Chargement des romans…'; Lames.passages('romans').then(function (D) { R = D; rendre(); }, function () { b.textContent = 'Les romans ne sont pas disponibles hors ligne'; }); }
  });
  function ouvrir() {
    var ids = lire();
    if (!ids.length) { if (choisis.length) { choisis = []; rendre(); } return; }
    demarrer().then(function () {
      choisis = ids.filter(function (i) { return P.parId[i]; });
      rendre();
      hote.scrollIntoView({ block: 'start' });
    }, function () { /* déjà dit */ });
  }
  window.addEventListener('hashchange', ouvrir);
  ouvrir();
})();
