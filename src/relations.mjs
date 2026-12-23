// Relations : les liens entre les noms, écrits dans src/contenu/relations.txt (qui sert qui, qui est parent de qui, qui est où…).
//
//   lireRelations()      les sortes de liens et les liens
//   voisins(R, id)       ce qui relie un nom aux autres, vu de son côté
//   chemin(R, a, b)      par qui deux noms sont liés
//   compteur(passages)   combien d'endroits du site citent deux noms : la preuve d'un lien, quand il n'a pas de source à lui
//
// Utilisé par src/dossiers.mjs (« Liens », page « Les liens »), src/index-navigateur.mjs (croisement) et src/recouper.mjs.

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VOCABULAIRE, trouverEtiquette } from './etiquettes.mjs';

const FICHIER = join(dirname(fileURLToPath(import.meta.url)), 'contenu', 'relations.txt');

// -> { vue, sortes: Map(clé -> { cle, a, b, ab, ba, double }), liens: [{ sorte, a, b, note, source, suppose, ligne }] }
//    a et b : les titres de la liste, chez l'un et chez l'autre ; ab et ba : ce qu'on dit de l'un à l'autre.
export function lireRelations() {
  const sortes = new Map(), liens = [], vus = new Set();
  let sorte = null, vue = 0;
  readFileSync(FICHIER, 'utf8').replace(/\r/g, '').split('\n').forEach((brute, n) => {
    const l = brute.trim(), ou = `relations.txt, ligne ${n + 1}`;
    if (!l || l.startsWith('#')) return;
    let m;
    if ((m = l.match(/^a-jour:\s*(\d+)$/))) { vue = +m[1]; return; }
    if ((m = l.match(/^\[([\w-]+)\]\s*(.*)$/))) {
      const [a, b = '=', ab = a.toLowerCase(), ba = '='] = m[2].split('|').map((s) => s.trim());
      sorte = { cle: m[1], a, b: b === '=' ? a : b, ab, ba: ba === '=' ? ab : ba, double: b === '=' };
      if (sortes.has(sorte.cle)) throw new Error(`${ou} : la sorte [${sorte.cle}] est déjà déclarée.`);
      sortes.set(sorte.cle, sorte);
      return;
    }
    if (!sorte) throw new Error(`${ou} : un lien avant toute [sorte].`);
    const suppose = l.startsWith('?'), [qui, note = '', source = ''] = l.replace(/^\?\s*/, '').split('|').map((s) => s.trim());
    const noms = (s) => s.split(',').map((x) => x.trim()).filter(Boolean).map((x) => trouverEtiquette(x.includes(':') ? x : `personnage:${x}`, ou));
    const [gauche, droite] = qui.split('>').map(noms);
    if (!droite && !sorte.double) throw new Error(`${ou} : il faut « > » entre les deux côtés.`);
    const paires = droite ? gauche.flatMap((a) => droite.map((b) => [a, b])) : gauche.flatMap((a, i) => gauche.slice(i + 1).map((b) => [a, b]));
    if (!paires.length) throw new Error(`${ou} : il faut deux noms.`);
    for (const [a, b] of paires) {
      const cle = `${sorte.cle} ${sorte.double ? [a.id, b.id].sort().join(' ') : `${a.id} ${b.id}`}`;
      if (a === b || vus.has(cle)) throw new Error(`${ou} : ${a === b ? `${a.id} est lié à lui-même` : `le lien entre ${a.id} et ${b.id} est écrit deux fois`}.`);
      vus.add(cle);
      liens.push({ sorte, a, b, note, source, suppose, ligne: n + 1 });
    }
  });
  const parNom = new Map();
  for (const l of liens) for (const e of [l.a, l.b]) { if (!parNom.has(e.id)) parNom.set(e.id, []); parNom.get(e.id).push(l); }
  return { vue, sortes, liens, parNom };
}

// Vu du côté d'un nom, dans l'ordre des sortes : [{ sorte, sens (a, b), titre, dit, autre, note, source, suppose }]
export function voisins({ sortes, parNom }, id) {
  const rang = [...sortes.keys()];
  return (parNom.get(id) || []).map((l) => {
    const sens = l.a.id === id ? 'a' : 'b';
    return { ...l, sens, titre: l.sorte[sens], dit: sens === 'a' ? l.sorte.ab : l.sorte.ba, autre: sens === 'a' ? l.b : l.a };
  }).sort((x, y) => rang.indexOf(x.sorte.cle) - rang.indexOf(y.sorte.cle) || (x.sorte.double ? 0 : x.sens.localeCompare(y.sens)));
}

// Le chemin le plus parlant entre deux noms : d'abord par les personnes, sinon par ce qu'elles ont en commun.
// Le même calcul existe dans assets/js/croiser.js.
export const POIDS = { membre: 2.2, nature: 6, origine: 3.2, ou: 3.4, fidele: 3.6, temple: 3.6 };   // les autres sortes : 1
export function chemin(R, depart, arrivee, max = 6) {
  const cout = new Map([[depart, 0]]), par = new Map(), attente = new Set([depart]);
  while (attente.size) {
    let id = null;
    for (const x of attente) if (id === null || cout.get(x) < cout.get(id)) id = x;
    attente.delete(id);
    if (id === arrivee) break;
    for (const v of voisins(R, id)) {
      const c = cout.get(id) + (POIDS[v.sorte.cle] || 1) + (v.suppose ? 0.5 : 0);
      if (c > max || (cout.has(v.autre.id) && cout.get(v.autre.id) <= c)) continue;
      cout.set(v.autre.id, c); par.set(v.autre.id, { de: id, v }); attente.add(v.autre.id);
    }
  }
  if (!par.has(arrivee)) return [];
  const pas = [];
  for (let id = arrivee; id !== depart; id = par.get(id).de) pas.unshift({ ...par.get(id).v, de: VOCABULAIRE.get(par.get(id).de) });
  return pas;
}

// Où chaque étiquette est posée : par section, et par page quand elle vaut pour la page entière. Sans les romans.
export function poses(passages) {
  const sections = new Map(), pages = new Map();
  for (const p of passages) {
    if (p.genre === 'roman') continue;
    if (!sections.has(p.url)) sections.set(p.url, { fichier: p.fichier, ids: new Set() });
    if (!pages.has(p.fichier)) pages.set(p.fichier, new Set());
    for (const [id, m] of p.etiquettes) (m.page ? pages.get(p.fichier) : sections.get(p.url).ids).add(id);
  }
  return { sections, pages };
}
// Combien d'endroits citent deux noms : on compte comme assets/js/croiser.js (reunir).
export function compteur(passages) {
  const { sections, pages } = poses(passages);
  return (a, b) => {
    let n = 0;
    for (const { fichier, ids } of sections.values()) {
      const dePage = pages.get(fichier), pa = dePage.has(a), pb = dePage.has(b);
      if (!(pa && pb) && (pa || ids.has(a)) && (pb || ids.has(b))) n++;
    }
    for (const dePage of pages.values()) if (dePage.has(a) && dePage.has(b)) n++;
    return n;
  };
}
