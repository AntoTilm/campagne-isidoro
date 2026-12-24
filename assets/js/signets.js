// Mes signets : ce qu'on a gardé, rangé par sorte de page, avec une note, ce que les signets ont en commun, et de quoi les
// emporter (texte à coller dans une conversation, lien pour un autre appareil : signets.html#liste=…).
(function () {
  'use strict';
  var hote = document.getElementById('mes-signets');
  if (!hote) return;
  var h = Lames.echapper, S = Lames.signets, P = null, filtre = '';
  var GROUPES = [
    [/^dossiers\//, 'Dossiers'], [/^personnages\.html/, 'Personnages'], [/^carte\.html/, 'Lieux'], [/^(prochaine-seance|recoupements|archives|operation-kzelter)\.html/, 'La suite et les recoupements'],
    [/^seances\//, 'Séances'], [/^journal\//, 'Journal d’Isidoro'], [/^documents\//, 'Documents'], [/^chronologie\.html/, 'Chronologie'], [/^index-regles\.html#r-/, 'Règles, dons et monstres'], [/^bibliotheque/, 'Romans'], [/./, 'Autres pages']
  ];
  function catalogue() { try { return JSON.parse(localStorage.getItem('catalogue-signets') || '[]'); } catch (e) { return []; } }
  function racineSite() { return location.href.replace(/[^/]*$/, ''); }

  // Un signet retrouve son titre, son extrait et ses étiquettes dans les passages du site : ils restent à jour.
  function details(s) {
    var d = { u: s.u, t: s.t, p: s.p, n: s.n || '', etiquettes: [], texte: '' };
    if (!P) return d;
    if (/^dossiers\//.test(s.u)) {
      var e = P.parId[s.u.replace(/^dossiers\/([a-z]+)-(.*)\.html.*$/, '$1:$2')];
      if (e) { d.t = e.nom; d.p = P.familles[e.famille]; d.texte = e.phrase; d.etiquettes = [e.id]; }
      return d;
    }
    var x = /^index-regles\.html#r-/.test(s.u) && P.regles.filter(function (y) { return y.url === s.u; })[0];
    if (x) { d.t = x.nom; d.p = x.ou; d.texte = x.nature.replace(/^./, function (c) { return c.toUpperCase(); }) + (x.vo && x.vo !== x.nom ? ' (' + x.vo + ')' : ''); d.etiquettes = x.etiquettes; return d; }
    var o = P.parUrl[s.u];
    if (!o) return d;
    d.t = o.titre || o.page.titre; d.p = o.titre && o.titre !== o.page.titre ? o.page.titre : '';
    d.texte = o.passages.length ? o.passages[0].texte : '';
    d.etiquettes = Object.keys(o.etiquettes);
    return d;
  }
  function objetsGardes() {
    var ids = catalogue();
    return P ? P.catalogue.filter(function (c) { return ids.indexOf(c.id) >= 0; }) : [];
  }

  function rendre() {
    var l = S.lire().map(details), objets = objetsGardes(), html = '';
    if (!l.length && !catalogue().length) {
      hote.innerHTML = '<div class="signets__vide"><p>Aucun signet pour l’instant.</p><ul><li>Touchez <b>☆</b> près d’un titre, d’un personnage ou d’un dossier.</li><li>Sur téléphone, « Signet », en bas de l’écran, garde ce que vous êtes en train de lire.</li><li>Dans <a href="catalogue.html">Objets et sorts</a>, touchez « ☆ Garder » sous une entrée ; dans l’<a href="index-regles.html">index des règles</a>, l’étoile au bout de la ligne.</li></ul><p>Tout se retrouve ici, avec une note si vous voulez, et ce que vos signets ont en commun.</p></div>';
      return;
    }
    // Ce qu'ils ont en commun
    var comptes = {};
    l.forEach(function (d) { d.etiquettes.forEach(function (i) { comptes[i] = (comptes[i] || 0) + 1; }); });
    var communs = P ? Object.keys(comptes).filter(function (i) { return comptes[i] > 1 && P.parId[i].dossier; }).sort(function (a, b) { return comptes[b] - comptes[a] || P.parId[a].n - P.parId[b].n; }).slice(0, 9) : [];
    if (filtre && communs.indexOf(filtre) < 0) filtre = '';
    if (communs.length) html += '<div class="signets__communs"><p class="dossier__label">Ce qu’ils ont en commun <span>toucher pour ne voir que ceux-là</span></p><p class="etiquettes">' + communs.map(function (i) {
      var e = P.parId[i];
      return '<button type="button" class="etiq etiq--' + e.famille + '" data-filtre="' + i + '" aria-pressed="' + (filtre === i) + '">' + h(e.nom) + ' <span class="etiq__n">' + comptes[i] + '</span></button>';
    }).join('') + '</p>' + (filtre ? '<p class="signets__dossier"><a href="' + P.parId[filtre].dossier + '">Tout le dossier ' + h(P.parId[filtre].nom) + ' →</a></p>' : '') + '</div>';
    var visibles = l.filter(function (d) { return !filtre || d.etiquettes.indexOf(filtre) >= 0; });
    GROUPES.forEach(function (g, k) {
      var ici = visibles.filter(function (d) { return GROUPES.findIndex(function (x) { return x[0].test(d.u); }) === k; });
      if (!ici.length) return;
      html += '<section class="signets__groupe"><h2>' + g[1] + '</h2><ul class="extraits">' + ici.map(function (d) {
        var x = d.texte.length > 190 ? d.texte.slice(0, 180).replace(/\s\S*$/, '') + '\u00A0…' : d.texte;
        return '<li data-u="' + h(d.u) + '"><a class="extraits__titre" href="' + h(d.u) + '">' + h(d.t) + '</a>' + (d.p ? '<span class="extraits__nature">' + h(d.p) + '</span>' : '') +
          '<button type="button" class="etoile" data-retirer aria-pressed="true" aria-label="Retirer des signets : ' + h(d.t) + '">★</button>' + (x ? '<p>' + h(x) + '</p>' : '') +
          '<input class="signets__note" type="text" value="' + h(d.n) + '" placeholder="Ajouter une note" aria-label="Note sur : ' + h(d.t) + '"></li>';
      }).join('') + '</ul></section>';
    });
    if (catalogue().length && !filtre) {
      html += '<section class="signets__groupe"><h2>Objets et sorts</h2>' + (P ? '<ul class="extraits">' + objets.map(function (o) { return '<li data-objet="' + h(o.id) + '"><a class="extraits__titre" href="' + h(o.url) + '">' + h(o.nom) + '</a><span class="extraits__nature">' + h(o.detail) + '</span><button type="button" class="etoile" data-retirer aria-pressed="true" aria-label="Retirer des signets : ' + h(o.nom) + '">★</button></li>'; }).join('') + '</ul>' : '<p>Chargement…</p>') + '<p><a href="catalogue.html#signets=1">Les comparer dans le catalogue →</a></p></section>';
    }
    html += '<section class="signets__groupe signets__emporter"><h2>Emporter la liste</h2><p>Les signets restent dans ce navigateur, sur cet appareil.</p><p class="croiser__actions"><button type="button" class="ecran__bouton" data-claude>Copier pour Claude</button><button type="button" class="ecran__bouton ecran__bouton--discret" data-lien>Copier un lien pour un autre appareil</button><button type="button" class="ecran__bouton ecran__bouton--discret" data-vider>Tout retirer</button></p></section>';
    hote.innerHTML = html;
  }

  // Pour Claude : l'adresse, le fichier du dépôt où le passage se trouve, les étiquettes et la note.
  function pourClaude() {
    var l = S.lire().map(details), base = racineSite();
    var t = 'Mes signets sur le site de campagne\n\n' + l.map(function (d) {
      return '- ' + d.t + (d.p ? ' (' + d.p + ')' : '') + '\n  ' + base + d.u + (d.n ? '\n  Ma note : ' + d.n : '') + (d.texte ? '\n  Début : ' + d.texte.slice(0, 160).replace(/\s\S*$/, '') + '…' : '') +
        (d.etiquettes.length ? '\n  Étiquettes : ' + d.etiquettes.slice(0, 8).join(', ') : '');
    }).join('\n');
    var o = objetsGardes();
    if (o.length) t += '\n\nObjets et sorts gardés : ' + o.map(function (x) { return x.nom + ' (' + x.id.split('~')[1] + ', ' + x.detail + ')'; }).join(' ; ');
    return t + '\n';
  }
  function versLien() { return location.origin + location.pathname + '#liste=' + encodeURIComponent(JSON.stringify([S.lire().map(function (s) { return s.n ? [s.u, s.t, s.p, s.n] : [s.u, s.t, s.p]; }), catalogue()])); }
  // Un lien reçu d'un autre appareil : on ajoute ce qui manque, sans rien effacer.
  function recevoir() {
    var m = /[#&]liste=([^&]*)/.exec(location.hash);
    if (!m) return;
    var recu = null;
    try { recu = JSON.parse(decodeURIComponent(m[1])); } catch (e) { /* lien coupé */ }
    history.replaceState(null, '', location.pathname);
    if (!recu || !Array.isArray(recu[0])) { Lames.dire('Ce lien est incomplet : recopiez-le en entier.'); return; }
    var l = S.lire().slice(), n = 0;
    recu[0].forEach(function (x) {
      if (!Array.isArray(x) || !/^[a-z0-9][\w./-]*\.html(#[\w%-]+)?$/i.test(x[0]) || S.rang(x[0]) >= 0) return;
      l.push({ u: x[0], t: String(x[1] || x[0]), p: String(x[2] || ''), n: x[3] ? String(x[3]) : '', d: Date.now() }); n++;
    });
    var objets = catalogue(), avant = objets.length;
    (Array.isArray(recu[1]) ? recu[1] : []).forEach(function (i) { if (/^[a-z0-9-]+~[\w-]+$/i.test(i) && objets.indexOf(i) < 0) objets.push(i); });
    try { localStorage.setItem('catalogue-signets', JSON.stringify(objets)); } catch (e) { /* stockage indisponible */ }
    n += objets.length - avant;
    if (n) S.ecrire(l);
    Lames.dire(n ? n + ' signet' + (n > 1 ? 's ajoutés.' : ' ajouté.') : 'Ces signets étaient déjà là.');
  }

  function copie(texte, mot) { Lames.copier(texte).then(function () { Lames.dire(mot); }, function () { Lames.dire('La copie n’a pas marché sur ce navigateur.'); }); }
  hote.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    var li = b.closest('li');
    if (b.hasAttribute('data-filtre')) { filtre = filtre === b.getAttribute('data-filtre') ? '' : b.getAttribute('data-filtre'); rendre(); }
    else if (b.hasAttribute('data-retirer') && li.hasAttribute('data-objet')) {
      try { localStorage.setItem('catalogue-signets', JSON.stringify(catalogue().filter(function (i) { return i !== li.getAttribute('data-objet'); }))); } catch (e) { /* stockage indisponible */ }
      rendre();
    } else if (b.hasAttribute('data-retirer')) S.ecrire(S.lire().filter(function (s) { return s.u !== li.getAttribute('data-u'); }));
    else if (b.hasAttribute('data-claude')) copie(pourClaude(), 'Liste copiée : collez-la dans la conversation.');
    else if (b.hasAttribute('data-lien')) copie(versLien(), 'Lien copié : ouvrez-le sur l’autre appareil.');
    else if (b.hasAttribute('data-vider')) {
      if (!b.hasAttribute('data-sur')) { b.setAttribute('data-sur', ''); b.textContent = 'Toucher encore pour tout retirer'; return; }
      try { localStorage.removeItem('catalogue-signets'); } catch (e) { /* stockage indisponible */ }
      S.ecrire([]);
    }
  });
  hote.addEventListener('change', function (ev) {
    if (!ev.target.matches('.signets__note')) return;
    var u = ev.target.closest('li').getAttribute('data-u'), l = S.lire().map(function (s) { return s.u === u ? { u: s.u, t: s.t, p: s.p, d: s.d, n: ev.target.value.trim() } : s; });
    document.removeEventListener('lames:signets', rendre);   // la page montre déjà la note : ne pas la redessiner sous le doigt
    S.ecrire(l);
    document.addEventListener('lames:signets', rendre);
  });
  document.addEventListener('lames:signets', rendre);
  recevoir();
  rendre();
  Lames.passages('campagne').then(function (D) { P = D; rendre(); }, function () { /* sans réseau : titres gardés avec les signets */ });
  window.addEventListener('hashchange', function () { recevoir(); rendre(); });
})();
