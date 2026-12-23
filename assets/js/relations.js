// Les liens entre les noms (src/contenu/relations.txt) : ce qui lie deux noms, directement ou par d'autres.
// Utilisé par croiser.js. P vient de Lames.passages('campagne') ; un lien : { sorte, a, b, note, suppose, source }.
Lames.relations = (function () {
  'use strict';
  var h = Lames.echapper;

  function parNom(P) {
    if (!P.liensDe) {
      P.liensDe = {};
      (P.relations || []).forEach(function (l) { [l.a, l.b].forEach(function (e) { (P.liensDe[e.id] = P.liensDe[e.id] || []).push(l); }); });
    }
    return P.liensDe;
  }
  function entre(P, a, b) { return (parNom(P)[a] || []).filter(function (l) { return l.a.id === b || l.b.id === b; }); }

  // Le chemin le plus parlant entre deux noms, [{ lien, de }] : d'abord par les personnes, sinon par ce qu'elles ont en commun.
  // Même calcul que chemin() dans src/relations.mjs.
  function chemin(P, depart, arrivee) {
    var de = parNom(P), cout = {}, par = {}, attente = [depart], vus = {};
    cout[depart] = 0;
    while (attente.length) {
      attente.sort(function (x, y) { return cout[x] - cout[y]; });
      var id = attente.shift();
      if (id === arrivee) break;
      if (vus[id]) continue;
      vus[id] = true;
      (de[id] || []).forEach(function (l) {
        var autre = l.a.id === id ? l.b.id : l.a.id, c = cout[id] + l.sorte.poids + (l.suppose ? 0.5 : 0);
        if (c > 6 || (autre in cout && cout[autre] <= c)) return;
        cout[autre] = c; par[autre] = { de: id, lien: l };
        if (attente.indexOf(autre) < 0) attente.push(autre);
      });
    }
    var pas = [];
    for (var x = arrivee; par[x]; x = par[x].de) pas.unshift({ lien: par[x].lien, de: par[x].de });
    return pas;
  }

  // Un lien sur une ligne : le premier nom, ce qu'on en dit, le second, la précision, et la preuve (la source, ou les passages communs).
  // « de » : le nom par lequel commencer, pour que les lignes d'un chemin s'enchaînent.
  function sens(l, de) { return de && l.b.id === de ? { a: l.b, dit: l.sorte.ba, b: l.a } : { a: l.a, dit: l.sorte.ab, b: l.b }; }
  function nom(e) {
    var href = e.dossier || e.fiche, html = h(e.nom);
    return '<span class="lie etiq--' + e.famille + '">' + (href ? '<a class="lie__nom" href="' + h(href) + '">' + html + '</a>' : '<span class="lie__nom">' + html + '</span>') + '</span>';
  }
  function ligne(l, de) {
    var s = sens(l, de), lien = l.source ? '<a href="' + h(l.source) + '">voir</a>' : de ? '<a href="dossiers.html#croiser=' + s.a.id + ',' + s.b.id + '">les passages</a>' : '';
    return '<li>' + nom(s.a) + '<span class="liens__dit">' + h(s.dit) + (l.suppose ? '\u00A0(?)' : '') + '</span>' + nom(s.b) +
      (l.note || lien ? '<span class="liens__note">' + h(l.note) + (lien ? (l.note ? ' · ' : '') + lien : '') + '</span>' : '') + '</li>';
  }
  function texte(l, de) { var s = sens(l, de); return s.a.nom + ' — ' + s.dit + (l.suppose ? ' (?)' : '') + ' — ' + s.b.nom + (l.note ? ' (' + l.note + ')' : ''); }

  return { entre: entre, chemin: chemin, ligne: ligne, texte: texte };
})();
