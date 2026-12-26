// Carnet de séance : noter pendant qu'on joue, puis tout emporter d'un coup (la trame du compte rendu au MJ, et les notes
// pour mettre le site à jour). Tout reste dans ce navigateur, clé « lames-carnet » :
// { n: 7, notes: [{ s: sorte, x: texte, d: date, q: question }], brouillon, sorte, anciens: [{ n, d, notes }] }.
(function () {
  'use strict';
  var hote = document.getElementById('carnet');
  if (!hote) return;
  var h = Lames.echapper, CLE = 'lames-carnet', ANCIENS = 5;
  var SORTES = [
    ['fait', 'Fait', 'Ce qui vient de se passer'],
    ['parole', 'Parole', 'Qui, et ce qu’il a dit'],
    ['nom', 'Nom nouveau', 'Une personne, un lieu : comment ça s’écrit, qui c’est'],
    ['butin', 'Butin', 'L’objet ou l’or, et qui l’a pris'],
    ['use', 'Utilisé', 'Sort, potion, charge, points de vie'],
    ['date', 'Date', 'Le jour, la lune, le temps passé'],
    ['question', 'À demander', 'Ce qui reste flou, pour le MJ']
  ];
  var NOM = { reponse: 'Réponse' };
  SORTES.forEach(function (s) { NOM[s[0]] = s[1]; });

  // ---------------------------------------------------------------- la mémoire
  var C = null, question = '', edite = -1;
  try { C = JSON.parse(localStorage.getItem(CLE) || 'null'); } catch (e) { /* stockage indisponible : le carnet dure le temps de la visite */ }
  if (!C || !Array.isArray(C.notes)) C = { n: 0, notes: [], brouillon: '', sorte: 'fait', anciens: [] };
  if (!Array.isArray(C.anciens)) C.anciens = [];
  var prevenu = false;
  function garder() {
    try { localStorage.setItem(CLE, JSON.stringify(C)); } catch (e) {
      if (!prevenu) { prevenu = true; Lames.dire('Ce navigateur ne garde rien : copiez vos notes avant de quitter la page.', 9000); }
    }
  }

  // ---------------------------------------------------------------- les noms du registre
  var noms = [], connus = {}, ecrits = {}, propres = [];
  var HORS = /^(Intrigue|Ce jour-là|Règle|Don|Nuit|Classe)/, CHOSES = /^(Sort|Objet)/;
  function ajouterNom(nom, chose) {
    nom = nom.replace(/\s*[«(].*$/, '').replace(/^(?:L’|L'|Le |La |Les )(?=\p{Lu})/u, '').trim();
    if (nom.length < 3 || connus['=' + nom]) return;
    connus['=' + nom] = 1;
    var mots = Lames.aplatir(nom).trim().split(' ');
    noms.push({ nom: nom, mots: mots, chose: chose });
    if (!chose) mots.forEach(function (m, i) { if (m.length >= 4) { if (!connus[m]) propres.push(m); connus[m] = (nom.split(/[\s'’-]+/)[i] || nom).replace(/[^\p{L}]+$/u, ''); } });
  }
  function chargerNoms() {
    return Lames.charger('apercus.js').then(function () {
      Object.keys(window.APERCUS).forEach(function (u) {
        var a = window.APERCUS[u];
        if (HORS.test(a.c)) return;
        a.n.split(/\s+et\s+(?=\p{Lu})/u).forEach(function (n) { ajouterNom(n, CHOSES.test(a.c)); });
      });
      return Lames.passages('campagne');
    }).then(function (P) {
      (P.catalogue || []).forEach(function (o) { ajouterNom(o.nom, true); });
      // Pour la correction : un mot déjà écrit dans le registre est bon ; un nom qui s'y écrit aussi sans majuscule n'est pas un nom propre.
      var tout = P.sections.map(function (s) { return s.titre + ' ' + s.passages.map(function (p) { return p.texte; }).join(' '); }).join(' '), communs = {};
      (tout.match(/(?<![\p{L}’'-])\p{Ll}\p{L}{3,}/gu) || []).forEach(function (w) { communs[Lames.aplatir(w).trim()] = 1; });
      Lames.aplatir(tout).split(/\s+/).forEach(function (w) { ecrits[w] = 1; });
      propres = propres.filter(function (w) { return !communs[w]; });
      if (!C.n) {
        P.sections.forEach(function (s) { var m = /^seances\/aventure-(\d+)\.html/.exec(s.url); if (m) C.n = Math.max(C.n, Number(m[1])); });
        C.n++; garder(); tete();
      }
      liste();
    }).catch(function () { /* sans réseau, à la première visite : on note quand même */ });
  }
  // Écart entre deux mots (lettre ajoutée, ôtée, changée ou échangée), arrêté dès qu'il dépasse max.
  function ecart(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var p = [], q = null, i, j;
    for (j = 0; j <= b.length; j++) p.push(j);
    for (i = 1; i <= a.length; i++) {
      var l = [i], mini = i;
      for (j = 1; j <= b.length; j++) {
        l[j] = Math.min(p[j] + 1, l[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (q && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) l[j] = Math.min(l[j], q[j - 2] + 1);
        mini = Math.min(mini, l[j]);
      }
      if (mini > max) return max + 1;
      q = p; p = l;
    }
    return p[b.length];
  }
  // Comme ça se dicte : « Derlusque » et « Derlusk », « Alquatar » et « Alcatar » donnent le même son.
  function son(w) {
    return w.replace(/ph/g, 'f').replace(/qu|ck|q/g, 'k').replace(/c(?![eiyh])/g, 'k').replace(/y/g, 'i').replace(/([a-z])\1/g, '$1').replace(/(.{3})e?s?$/, '$1');
  }
  function proposer(debut) {
    var m = /([\p{L}\p{N}][\p{L}\p{N}’'-]*)$/u.exec(debut);
    if (!m || m[1].length < 3) return [];
    var t = Lames.aplatir(m[1]).trim(), choses = C.sorte === 'butin' || C.sorte === 'use', res = [];
    if (!t || t.indexOf(' ') >= 0) return [];
    noms.forEach(function (n) {
      var k = n.mots.findIndex(function (w) { return w.indexOf(t) === 0; }), flou = 0;
      if (k < 0 && t.length >= 5 && !n.chose) { k = n.mots.findIndex(function (w) { return w.length >= 5 && ecart(t, w.slice(0, t.length), 1) <= 1; }); flou = 4; }
      if (k < 0 || n.nom === m[1]) return;
      res.push({ nom: n.nom, chose: n.chose, note: flou + (k ? 1 : 0) + (n.chose === choses ? 0 : 2) + n.nom.length / 100 });
    });
    // un sort n'encombre pas la frappe d'un nom de personne, sauf si rien d'autre ne convient
    if (!choses && res.some(function (x) { return !x.chose; })) res = res.filter(function (x) { return !x.chose; });
    return res.sort(function (a, b) { return a.note - b.note; }).slice(0, 5).map(function (x) { return { nom: x.nom, ote: m[1].length }; });
  }
  // Un nom propre presque connu, « Malacar ». En tête de phrase, la majuscule ne prouve rien : on y est plus prudent.
  function correction(texte) {
    var re = /(^|[.!?:«\n]\s*)?(?<![\p{L}-])(\p{Lu}[\p{L}’'-]{4,})/gu, m;
    while ((m = re.exec(texte))) {
      var w = Lames.aplatir(m[2]).trim(), tete = m[1] != null;
      if (connus[w] || ecrits[w] || w.indexOf(' ') >= 0 || (tete && w.length < 6)) continue;
      var max = w.length > 7 && !tete ? 2 : 1, mieux = null, d = max + 1;
      propres.forEach(function (p) {
        if (p.length < 5) return;
        var e = ecart(w, p, max);
        if (e > 1 && son(w) === son(p)) e = 1;
        if (e < d) { d = e; mieux = p; }
      });
      if (mieux) return { mot: m[2], nom: connus[mieux] };
    }
    return null;
  }

  // ---------------------------------------------------------------- l'écran
  hote.innerHTML = '<div class="carnet__tete"><label>Aventure <input type="number" inputmode="numeric" min="1" max="999" data-n aria-label="Numéro de l’aventure"></label><span class="carnet__compte" data-compte></span></div>' +
    '<form class="carnet__saisie" data-saisie><p class="etiquettes" role="radiogroup" aria-label="Sorte de note">' + SORTES.map(function (s) {
      return '<button type="button" class="etiq etiq--sorte" role="radio" data-sorte="' + s[0] + '">' + s[1] + '</button>';
    }).join('') + '</p><p class="carnet__pour" data-pour hidden></p><textarea id="carnet-texte" rows="2" aria-label="Note" enterkeyhint="send" autocapitalize="sentences"></textarea>' +
    '<p class="etiquettes carnet__noms" data-noms role="group" aria-label="Noms du registre"></p><p class="carnet__actions"><button type="submit" class="ecran__bouton">Noter</button><button type="button" class="ecran__bouton ecran__bouton--discret" data-laisser hidden>Laisser cette question</button></p></form>' +
    '<ol class="carnet__liste" data-liste aria-label="Notes, la plus récente d’abord"></ol><div data-questions></div><div class="carnet__fin" data-fin></div>';
  function q(s) { return hote.querySelector(s); }
  var champ = q('textarea'), form = q('[data-saisie]');

  function tete() {
    q('[data-n]').value = C.n || '';
    q('[data-compte]').textContent = C.notes.length ? C.notes.length + (C.notes.length > 1 ? ' notes' : ' note') : '';
  }
  function sortes() {
    Array.prototype.forEach.call(hote.querySelectorAll('[data-sorte]'), function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-sorte') === C.sorte)); });
    champ.placeholder = question ? 'La réponse du MJ' : SORTES.filter(function (s) { return s[0] === C.sorte; })[0][2];
    q('[data-pour]').hidden = q('[data-laisser]').hidden = !question;
    q('[data-pour]').textContent = question;
  }
  function suggestions() {
    var l = document.activeElement === champ || champ.value ? proposer(champ.value.slice(0, champ.selectionStart)) : [];
    q('[data-noms]').innerHTML = l.map(function (x) { return '<button type="button" class="etiq" data-nom="' + h(x.nom) + '" data-ote="' + x.ote + '">' + h(x.nom) + '</button>'; }).join('');
  }
  function net(t) { return h(t).replace(/ ([?!:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0'); }   // pas de « ? » seul au bout d'une ligne
  function heure(d) { var t = new Date(d); return t.getHours() + ' h ' + ('0' + t.getMinutes()).slice(-2); }
  function jour(d) { return new Date(d).toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
  function liste() {
    var l = C.notes.map(function (n, i) { return [n, i]; }).reverse();
    q('[data-liste]').innerHTML = l.length ? l.map(function (z) {
      var n = z[0], i = z[1], c = n.vu ? null : correction(n.x);
      return '<li data-i="' + i + '"><div class="carnet__quand"><span>' + heure(n.d) + '</span><b>' + NOM[n.s] + '</b><button type="button" data-modifier>' + (edite === i ? 'Garder' : 'Modifier') + '</button><button type="button" data-retirer>Retirer</button></div>' +
        (n.q ? '<p class="carnet__pour">' + net(n.q) + '</p>' : '') + (edite === i ? '<textarea data-edition aria-label="Modifier la note">' + h(n.x) + '</textarea>' : '<p>' + net(n.x) + '</p>') +
        (c && edite !== i ? '<span class="carnet__corrige etiquettes"><button type="button" class="etiq" data-corriger="' + h(c.mot) + '" data-par="' + h(c.nom) + '">Écrire « ' + h(c.nom) + ' » ?</button><button type="button" class="etiq" data-laisse>Non</button></span>' : '') + '</li>';
    }).join('') : '<li class="carnet__vide">Rien de noté pour l’instant.</li>';
    tete(); fin();
  }
  function fin() {
    var html = '';
    if (C.notes.length) html += '<h2>Emporter</h2><p class="croiser__actions"><button type="button" class="ecran__bouton" data-mj>Copier pour le MJ</button><button type="button" class="ecran__bouton" data-claude>Copier pour Claude</button>' +
      (navigator.share ? '<button type="button" class="ecran__bouton ecran__bouton--discret" data-partager>Partager</button>' : '') + '<button type="button" class="ecran__bouton ecran__bouton--discret" data-ranger>Ranger ce carnet</button></p>';
    if (C.anciens.length) html += '<h2>Carnets rangés</h2><ul class="carnet__anciens">' + C.anciens.map(function (a, i) {
      return '<li>Aventure ' + a.n + ', ' + jour(a.d) + ' · ' + a.notes.length + (a.notes.length > 1 ? ' notes' : ' note') + ' <button type="button" class="etiq etiq--sorte" data-ancien="' + i + '">Copier</button> <button type="button" class="etiq etiq--sorte" data-rouvrir="' + i + '">Rouvrir</button></li>';
    }).join('') + '</ul>';
    q('[data-fin]').innerHTML = html;
  }

  // ---------------------------------------------------------------- noter
  function noter() {
    var x = champ.value.replace(/\s+$/, '').replace(/^\s+/, '');
    if (!x) { champ.focus(); return; }
    var n = { s: question ? 'reponse' : C.sorte, x: x, d: Date.now() };
    if (question) n.q = question;
    C.notes.push(n); C.brouillon = ''; champ.value = ''; question = ''; edite = -1;
    garder(); sortes(); suggestions(); liste(); questions();
    champ.focus();
  }
  form.addEventListener('submit', function (ev) { ev.preventDefault(); noter(); });
  // Entrée note ; Maj + Entrée passe à la ligne. Sur téléphone, le clavier est souvent « en train de composer » : c'est alors le saut de ligne qu'on arrête.
  var maj = false;
  champ.addEventListener('keydown', function (ev) { maj = ev.shiftKey; if (ev.key === 'Enter' && !maj && !ev.isComposing) { ev.preventDefault(); noter(); } });
  champ.addEventListener('beforeinput', function (ev) { if (ev.inputType === 'insertLineBreak' && !maj) { ev.preventDefault(); noter(); } });
  champ.addEventListener('input', function () { C.brouillon = champ.value; garder(); suggestions(); });
  champ.addEventListener('click', suggestions);
  q('[data-n]').addEventListener('change', function (ev) { C.n = Math.max(1, Math.round(Number(ev.target.value)) || C.n || 1); garder(); tete(); });
  form.addEventListener('pointerdown', function (ev) { if (ev.target.closest('.etiq')) ev.preventDefault(); });   // le clavier du téléphone reste ouvert

  // ---------------------------------------------------------------- les questions préparées dans « La suite »
  var preparees = [];
  function questions() {
    var faites = {}; C.notes.forEach(function (n) { if (n.q) faites[n.q] = 1; });
    var l = preparees.filter(function (x) { return !faites[x]; });
    q('[data-questions]').innerHTML = l.length ? '<details class="repli"><summary><h2>Questions préparées <span class="carnet__compte">' + l.length + '</span></h2></summary><div class="repli__corps"><ul class="carnet__questions">' + l.map(function (x) {
      return '<li>' + net(x) + ' <button type="button" class="etiq etiq--sorte" data-repondre="' + h(x) + '">Noter la réponse</button></li>';
    }).join('') + '</ul><p><a href="prochaine-seance.html#a-demander-au-mj">Les relire dans La suite</a></p></div></details>' : '';
  }
  if (window.fetch && /^http/.test(location.protocol)) fetch('prochaine-seance.html').then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) {
    var doc = new DOMParser().parseFromString(t, 'text/html'), titre = doc.getElementById('a-demander-au-mj'), e = titre;
    while (e && (e = e.nextElementSibling) && !/^(UL|OL|H2|H3)$/.test(e.tagName));
    if (!e || !/^[UO]L$/.test(e.tagName)) return;
    preparees = Array.prototype.map.call(e.children, function (li) { return li.textContent.replace(/\s*\(pourquoi\)/g, '').replace(/\s+/g, ' ').trim(); });
    questions();
  }).catch(function () { /* sans réseau, à la première visite */ });

  // ---------------------------------------------------------------- emporter
  function de(notes, s) { return notes.filter(function (n) { return s.indexOf(n.s) >= 0; }); }
  function puces(l, avec) { return l.map(function (n) { return '- ' + (avec ? NOM[n.s] + ' : ' : '') + n.x.replace(/\n+/g, '\n  '); }).join('\n'); }
  function pourMj(c) {
    var t = 'Compte rendu, aventure ' + c.n + '\nJoué le ' + jour(c.notes[0].d) + '\n', b = [
      ['Ce qui s’est passé', puces(de(c.notes, ['fait', 'parole', 'nom', 'date']))], ['Butin et dépenses', puces(de(c.notes, ['butin', 'use']), true)],
      ['Ce que tu nous as répondu', de(c.notes, ['reponse']).map(function (n) { return '- ' + n.q + '\n  → ' + n.x; }).join('\n')], ['Ce qui nous reste à te demander', puces(de(c.notes, ['question']))]];
    return t + b.filter(function (x) { return x[1]; }).map(function (x) { return '\n' + x[0] + '\n' + x[1] + '\n'; }).join('');
  }
  function pourClaude(c) {
    var tout = c.notes.map(function (n) { return n.x; }).join('\n'), vus = [], neufs = de(c.notes, ['nom']).map(function (n) { return n.x; });
    noms.forEach(function (n) { if (!n.chose && (' ' + tout.replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ').indexOf(' ' + n.nom.replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ') >= 0) vus.push(n.nom); });
    return 'Mes notes de l’aventure ' + c.n + ' des Lames de Tymora, prises à table le ' + jour(c.notes[0].d) + '. L’heure est celle de la table, pas celle du jeu.\n\n' +
      'À faire dans le dépôt campagne-isidoro, en suivant « Après une séance » du README : la séance (l’essentiel et le déroulé), le journal d’Isidoro, La suite, puis les personnages, les lieux et la chronologie. ' +
      'N’invente rien : ce que ces notes ne disent pas est à me demander avant d’écrire.\n\n' +
      c.notes.map(function (n) { return '[' + heure(n.d) + '] ' + NOM[n.s] + (n.q ? ' à « ' + n.q + ' »' : '') + ' : ' + n.x; }).join('\n') + '\n' +
      (neufs.length ? '\nNoms nouveaux, orthographe à vérifier avec moi :\n' + neufs.map(function (x) { return '- ' + x; }).join('\n') + '\n' : '') +
      (vus.length ? '\nDéjà dans le registre : ' + vus.join(', ') + '.\n' : '');
  }
  function copie(t, mot) { Lames.copier(t).then(function () { Lames.dire(mot); }, function () { Lames.dire('La copie n’a pas marché sur ce navigateur.'); }); }

  hote.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    var li = b.closest('li[data-i]'), i = li ? Number(li.getAttribute('data-i')) : -1, a;
    if (b.hasAttribute('data-sorte')) { C.sorte = b.getAttribute('data-sorte'); question = ''; garder(); sortes(); suggestions(); champ.focus(); }
    else if (b.hasAttribute('data-nom')) {
      var p = champ.selectionStart, d = champ.value.slice(0, p - Number(b.getAttribute('data-ote'))) + b.getAttribute('data-nom') + ' ';
      champ.value = d + champ.value.slice(p).replace(/^ /, ''); champ.focus(); champ.setSelectionRange(d.length, d.length);
      C.brouillon = champ.value; garder(); suggestions();
    } else if (b.hasAttribute('data-laisser')) { question = ''; sortes(); champ.focus(); }
    else if (b.hasAttribute('data-repondre')) { question = b.getAttribute('data-repondre'); sortes(); form.scrollIntoView({ block: 'center' }); champ.focus(); }
    else if (b.hasAttribute('data-modifier')) {
      if (edite === i) { a = li.querySelector('[data-edition]').value.trim(); if (a) { C.notes[i].x = a; delete C.notes[i].vu; garder(); } edite = -1; liste(); }
      else { edite = i; liste(); a = q('[data-edition]'); a.focus(); a.setSelectionRange(a.value.length, a.value.length); }
    } else if (b.hasAttribute('data-retirer')) {
      var n = C.notes.splice(i, 1)[0]; edite = -1; garder(); liste(); questions();
      Lames.dire('Note retirée. <button type="button" class="ecran__bouton ecran__bouton--discret">Annuler</button>', 7000).querySelector('button').addEventListener('click', function () { C.notes.splice(i, 0, n); garder(); liste(); questions(); Lames.dire('Note remise.'); });
    } else if (b.hasAttribute('data-corriger')) { C.notes[i].x = C.notes[i].x.split(b.getAttribute('data-corriger')).join(b.getAttribute('data-par')); garder(); liste(); }
    else if (b.hasAttribute('data-laisse')) { C.notes[i].vu = 1; garder(); liste(); }
    else if (b.hasAttribute('data-mj')) copie(pourMj(C), 'Trame copiée : à relire, puis à envoyer au MJ.');
    else if (b.hasAttribute('data-claude')) copie(pourClaude(C), 'Notes copiées : collez-les dans une conversation avec Claude.');
    else if (b.hasAttribute('data-partager')) navigator.share({ title: 'Aventure ' + C.n, text: pourMj(C) }).catch(function () { /* fermé sans partager */ });
    else if (b.hasAttribute('data-ranger')) {
      if (!b.hasAttribute('data-sur')) { b.setAttribute('data-sur', ''); b.textContent = 'Toucher encore pour ranger'; return; }
      C.anciens = [{ n: C.n, d: C.notes[0].d, notes: C.notes }].concat(C.anciens).slice(0, ANCIENS);
      C.n++; C.notes = []; edite = -1; garder(); liste(); questions(); Lames.dire('Carnet rangé.');
    } else if (b.hasAttribute('data-ancien')) copie(pourClaude(C.anciens[Number(b.getAttribute('data-ancien'))]), 'Notes copiées.');
    else if (b.hasAttribute('data-rouvrir')) {
      a = C.anciens.splice(Number(b.getAttribute('data-rouvrir')), 1)[0];
      if (C.notes.length) C.anciens = [{ n: C.n, d: C.notes[0].d, notes: C.notes }].concat(C.anciens).slice(0, ANCIENS);
      C.n = a.n; C.notes = a.notes; garder(); liste(); questions(); hote.scrollIntoView();
    }
  });

  // Le site ouvert dans deux onglets : celui qui revient à l'écran relit la mémoire, pour ne pas effacer ce qui a été noté dans l'autre.
  function relire() {
    try {
      var t = localStorage.getItem(CLE), x = t && t !== JSON.stringify(C) && JSON.parse(t);
      if (!x || !Array.isArray(x.notes)) return;
      C = x; if (!Array.isArray(C.anciens)) C.anciens = [];
      edite = -1; champ.value = C.brouillon || ''; sortes(); liste(); questions();
    } catch (e) { /* stockage indisponible */ }
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) relire(); });
  window.addEventListener('pageshow', function (ev) { if (ev.persisted) relire(); });
  window.addEventListener('storage', function (ev) { if (ev.key === CLE) relire(); });

  champ.value = C.brouillon || '';
  sortes(); liste();
  // Le registre des noms pèse lourd : il se charge une fois la page prête, ou dès qu'on touche au carnet.
  var demande = false;
  function chercherNoms() { if (!demande) { demande = true; chargerNoms(); } }
  champ.addEventListener('focus', chercherNoms);
  if (window.requestIdleCallback) requestIdleCallback(chercherNoms, { timeout: 2500 }); else setTimeout(chercherNoms, 600);
})();
