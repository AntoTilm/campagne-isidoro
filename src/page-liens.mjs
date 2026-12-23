// La page « Les liens » (liens.html) : tous les liens de src/contenu/relations.txt, regroupés par question.
//
// Elle se remplit toute seule. Ici, seulement les questions et leur ordre ; dans une question, les noms suivent l'ordre
// de relations.txt : ce qui compte le plus dans la campagne s'y écrit en premier.

import { adresse, groupesLies, nomCourt } from './dossiers.mjs';
import { voisins } from './relations.mjs';
import { echapper, typo } from './outils.mjs';

const e_ = (s) => typo(echapper(s));

export function listeLiens(R, contexte) {
  const de = (id, garder) => voisins(R, id).filter(garder);
  const lien = (e) => { const href = contexte.dossiers.has(e.id) ? adresse(e) : e.ancre; return href ? `<a href="${contexte.r}${href}">${e_(nomCourt(e))}</a>` : e_(nomCourt(e)); };
  // Une ligne : un nom (ou deux parents), et ceux qui lui sont liés
  const rang = (noms, liens) => `<div class="liens__rang"><dt>${noms.map(lien).join(' et ')}</dt><dd>${groupesLies(noms[0], liens, contexte)}</dd></div>`;
  const table = (rangs) => (rangs.length ? `<dl class="liens liens--noms">${rangs.join('')}</dl>` : '');
  const parties = (...l) => l.filter(([, html]) => html).map(([titre, html]) => `<h3>${titre}</h3>${html}`).join('');

  // Une ligne par nom d'un côté de la liste : parCote('ou', 'b') donne les lieux, et qui s'y trouve.
  function parCote(sorte, cote) {
    const tetes = new Map(R.liens.filter((l) => l.sorte.cle === sorte).map((l) => [l[cote].id, l[cote]]));
    return table([...tetes.values()].map((e) => rang([e], de(e.id, (v) => v.sorte.cle === sorte && v.sens === cote))));
  }
  // Pour les liens qui valent dans les deux sens : d'abord les groupes (« a, b, c » sur une ligne de relations.txt), puis le nom
  // qui en a le plus, et ainsi de suite, sans jamais écrire deux fois le même lien.
  function parMoyeu(sorte) {
    const tous = R.liens.filter((l) => l.sorte.cle === sorte), rangs = [], parLigne = new Map();
    for (const l of tous) { if (!parLigne.has(l.ligne)) parLigne.set(l.ligne, []); parLigne.get(l.ligne).push(l); }
    const reste = new Set(tous);
    for (const l of parLigne.values()) {
      const noms = [...new Set(l.flatMap((x) => [x.a, x.b]))];
      if (noms.length < 3 || l.length !== noms.length * (noms.length - 1) / 2) continue;
      l.forEach((x) => reste.delete(x));
      rangs.push(`<div class="liens__rang"><dt class="liens__ensemble">${e_((l[0].note || 'ensemble').replace(/^./, (c) => c.toUpperCase()))}</dt><dd><span class="liens__groupe">${noms.map((e) => `<span class="lie etiq--${e.famille}"><a class="lie__nom" href="${contexte.r}${contexte.dossiers.has(e.id) ? adresse(e) : e.ancre}">${e_(nomCourt(e))}</a></span>`).join('')}</span><a class="liens__croiser" href="${contexte.r}dossiers.html#croiser=${noms.map((e) => e.id).join(',')}">les croiser</a></dd></div>`);
    }
    while (reste.size) {
      const compte = new Map();
      for (const l of reste) for (const e of [l.a, l.b]) compte.set(e, (compte.get(e) || 0) + 1);
      const [e] = [...compte].reduce((a, b) => (b[1] > a[1] ? b : a)), pris = [...reste].filter((l) => l.a === e || l.b === e);
      rangs.push(rang([e], de(e.id, (v) => pris.some((l) => l.ligne === v.ligne && l.sorte === v.sorte && [l.a.id, l.b.id].includes(v.autre.id)))));
      pris.forEach((l) => reste.delete(l));
    }
    return table(rangs);
  }
  // Les enfants, sous leurs parents
  function parents() {
    const couples = new Map();
    for (const e of new Set(R.liens.filter((l) => l.sorte.cle === 'parent').map((l) => l.b))) {
      const p = de(e.id, (v) => v.sorte.cle === 'parent' && v.sens === 'b').map((v) => v.autre), cle = p.map((x) => x.id).join(' ');
      if (!couples.has(cle)) couples.set(cle, { p, enfants: new Set() });
      couples.get(cle).enfants.add(e.id);
    }
    return table([...couples.values()].map(({ p, enfants }) => rang(p, de(p[0].id, (v) => v.sorte.cle === 'parent' && v.sens === 'a' && enfants.has(v.autre.id)))));
  }
  // Qui sert qui, du maître aux serviteurs de ses serviteurs. Un nom qui a deux maîtres est sous les deux ; sa suite n'est écrite qu'une fois.
  function arbre() {
    const sert = R.liens.filter((l) => l.sorte.cle === 'sert'), serviteurs = new Set(sert.map((l) => l.a)), ecrits = new Set();
    const sous = (e) => {
      if (ecrits.has(e.id)) return '';
      ecrits.add(e.id);
      const l = de(e.id, (v) => v.sorte.cle === 'sert' && v.sens === 'b');
      return l.length ? `<ul>${l.map((v) => `<li>${groupesLies(e, [v], contexte)}${sous(v.autre)}</li>`).join('')}</ul>` : '';
    };
    const suite = (e) => { const l = de(e.id, (v) => v.sorte.cle === 'sert' && v.sens === 'b'); return l.length + l.reduce((n, v) => n + suite(v.autre), 0); };
    const maitres = [...new Set(sert.map((l) => l.b))].filter((e) => !serviteurs.has(e)).sort((a, b) => suite(b) - suite(a));
    return `<ul class="hierarchie">${maitres.map((e) => `<li><p>${lien(e)}</p>${sous(e)}</li>`).join('')}</ul>`;
  }

  const groupes = [
    { id: 'qui-est-ou', titre: 'Qui est où', sortes: ['ou'], html: parCote('ou', 'b'), ouvert: true },
    { id: 'qui-sert-qui', titre: 'Qui sert qui', sortes: ['sert'], html: arbre() },
    { id: 'allies', titre: 'Alliés et compagnons', sortes: ['allie', 'compagnon'], html: parties(['Compagnons de route', parMoyeu('compagnon')], ['Alliances et pactes', parMoyeu('allie')]) },
    { id: 'ennemis', titre: 'Ennemis', sortes: ['ennemi', 'tue'], html: parties(['En conflit', parMoyeu('ennemi')], ['Qui a tué qui', parCote('tue', 'a')]) },
    { id: 'aide', titre: 'Qui a aidé qui', sortes: ['aide'], html: parCote('aide', 'a') },
    { id: 'factions', titre: 'Factions et leurs membres', sortes: ['membre'], html: parCote('membre', 'b') },
    { id: 'familles', titre: 'Familles', sortes: ['parent', 'fratrie', 'couple', 'parente'], html: parties(['Parents et enfants', parents()], ['Frères et sœurs', parMoyeu('fratrie')], ['Mariages et amours', parMoyeu('couple')], ['Cousins, oncles et nièces', parMoyeu('parente')]) + '<p><a href="personnages.html#la-famille-bridgestone">L’arbre des Bridgestone</a>, parmi les personnages.</p>' },
    { id: 'dieux', titre: 'Dieux, fidèles et temples', sortes: ['fidele', 'temple'], html: parties(['Qui prie qui', parCote('fidele', 'b')], ['Temples et sanctuaires', parCote('temple', 'b')]) },
    { id: 'objets', titre: 'Qui a quoi', sortes: ['detient'], html: parCote('detient', 'a') },
    { id: 'natures', titre: 'Vampires, liches et autres créatures', sortes: ['nature'], html: parCote('nature', 'b') },
    { id: 'origines', titre: 'D’où ils viennent', sortes: ['origine'], html: parCote('origine', 'b') },
  ];
  const oubliees = [...R.sortes.keys()].filter((k) => !groupes.some((g) => g.sortes.includes(k)));
  if (oubliees.length) throw new Error(`liens.html : la sorte [${oubliees[0]}] de relations.txt n'a pas de place (src/page-liens.mjs).`);
  return groupes.map((g) => `<details class="repli repli--h2"${g.ouvert ? ' open' : ''}><summary><h2 id="${g.id}">${g.titre}</h2><span class="repli__compte">${R.liens.filter((l) => g.sortes.includes(l.sorte.cle)).length}</span></summary><div class="repli__corps">${g.html}</div></details>`).join('\n');
}
