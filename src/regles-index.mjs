// Index des règles : dans quel livre, à quelle page, se trouve une règle, un don, un domaine, un monstre.
//
// src/contenu/regles-index.txt (son format est écrit en tête du fichier) nourrit quatre endroits :
//   index-regles.html    la liste, repliée par rubrique, que assets/js/index-regles.js filtre
//   la loupe             pour chaque nom français ou anglais (src/index-navigateur.mjs)
//   les dossiers         « Dans les livres officiels », pour les lignes qui portent une étiquette (src/dossiers.mjs)
//   les textes du site   un don ou une classe de prestige cités deviennent un lien, avec sa bulle (src/liens.mjs)

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { trouverEtiquette } from './etiquettes.mjs';
import { lienEtiquette } from './dossiers.mjs';
import { echapper, sansAccents, slug, typo } from './outils.mjs';

const FICHIER = join(dirname(fileURLToPath(import.meta.url)), 'contenu', 'regles-index.txt');
const SRD = 'https://www.d20srd.org/srd/';
export const PAGE = 'index-regles.html';
const VERSIONS = {
  '3.5': 'Version 3.5',
  '3.0-3.5': 'Parus au moment du passage à la 3.5, et déjà à ses règles',
  '3.0': 'Version 3.0 : utilisables avec quelques retouches, à confirmer avec le MJ',
};
const ABREGES = new Set(['MdJ', 'GdM', 'MM']);   // les trois livres de base gardent leur abréviation partout

const nu = (s) => s.replace(/\*/g, '');
const e_ = (s) => typo(echapper(s));
const milliers = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '\u202F');
// « Two-Weapon Fighting » -> « twoWeaponFighting », l'ancre des pages de d20srd.org
const ancreSrd = (vo) => sansAccents(vo).split(',')[0].replace(/[’']/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean).map((m, i) => (i ? m[0].toUpperCase() : m[0].toLowerCase()) + m.slice(1)).join('');

// ---------------------------------------------------------------- lire le fichier

let INDEX = null;
// { livres: code -> { vf, vo, version }, familles: [{ titre, rubriques }], lignes }
// rubrique : { titre, nature, phrase, id, blocs: [{ titre, phrase, id, lignes }] } ; le premier bloc n'a pas de titre
export function lireRegles() {
  if (INDEX) return INDEX;
  const livres = new Map(), familles = [], lignes = [], pris = new Set();
  const unique = (base) => { let id = base, n = 2; while (pris.has(id)) id = `${base}-${n++}`; pris.add(id); return id; };
  let rubrique = null, bloc = null, livre = '', srd = '-', enLivres = false;
  readFileSync(FICHIER, 'utf8').replace(/\r/g, '').split('\n').forEach((brut, i) => {
    const l = brut.trim(), ou = `regles-index.txt, ligne ${i + 1}`;
    let m;
    if (!l || l.startsWith('#')) return;
    if (l === '[livres]') { enLivres = true; return; }
    if ((m = l.match(/^\[\[(.+)\]\]$/))) { familles.push({ titre: m[1], rubriques: [] }); enLivres = false; return; }
    if (enLivres) {
      if (!(m = l.match(/^(\w+) = ([^|]+) \| ([^|]+) \| (\S+)$/)) || !VERSIONS[m[4]]) throw new Error(`${ou} : « ${l} » n'a pas la forme « CODE = titre | titre anglais | version ».`);
      livres.set(m[1], { code: m[1], vf: m[2].trim(), vo: m[3].trim(), version: m[4], n: 0 });
      return;
    }
    if ((m = l.match(/^\[([^\]|]+?)\s*\|\s*([^\]]+)\]\s*(.*)$/))) {
      rubrique = { titre: m[1], nature: m[2].trim(), phrase: m[3], id: unique(slug(m[1])), blocs: [bloc = { titre: '', phrase: '', id: '', lignes: [] }] };
      familles[familles.length - 1].rubriques.push(rubrique); livre = ''; srd = '-';
      return;
    }
    if ((m = l.match(/^livre:\s*(\w+)$/))) { livre = m[1]; if (!livres.has(livre)) throw new Error(`${ou} : livre inconnu « ${livre} ».`); return; }
    if ((m = l.match(/^srd:\s*(\S+)$/))) { srd = m[1]; return; }
    if ((m = l.match(/^==\s*(.+?)(?:\s+:\s+(.+))?$/))) { rubrique.blocs.push(bloc = { titre: m[1], phrase: m[2] || '', id: unique(slug(`${rubrique.nature} ${m[1]}`)), lignes: [] }); return; }

    const [nom, vo = '', ou_ = '', ...reste] = l.split('|').map((x) => x.trim());
    if (!nom || !ou_) throw new Error(`${ou} : « ${l.slice(0, 60)} » n'a pas la forme « Nom | nom anglais | pages | … ».`);
    // Pages : « MdJ 137, GdM 22-23 », ou « 22, 24 » dans le livre annoncé au-dessus. La première est la meilleure.
    const pages = [];
    for (const p of ou_.split(',').map((x) => x.trim())) {
      if (!(m = p.match(/^(?:([A-Za-z]+)\s+)?(\d+)(?:-(\d+))?$/)) || (m[3] && +m[3] <= +m[2])) throw new Error(`${ou} : page mal écrite « ${p} ».`);
      const code = m[1] || livre;
      if (!livres.has(code)) throw new Error(`${ou} : livre inconnu « ${code} ».`);
      if (!m[1] && pages.some((x) => !x.nue)) throw new Error(`${ou} : « ${p} » suit un livre nommé, il faut redire lequel.`);
      const avant = pages.find((x) => x.code === code), n = m[3] ? `${m[2]}–${m[3]}` : m[2];
      if (avant) avant.pages.push(n); else pages.push({ code, pages: [n], nue: !m[1] });
    }
    const court = `r-${slug(nu(nom))}`;
    const x = { id: unique(pris.has(court) ? `r-${slug(`${rubrique.nature} ${nu(nom)}`)}` : court), nom, vo, pages, bref: '', etiquettes: [], site: [], mots: '', srd: '', rubrique, bloc };
    let page = srd;
    for (const r of reste) {
      if (r.startsWith('@')) for (const t of r.split(',').map((y) => y.trim().replace(/^@/, ''))) { if (/\.html(#|$)/.test(t)) x.site.push(t); else x.etiquettes.push(trouverEtiquette(t, ou)); }
      else if (r.startsWith('~')) page = r.slice(1).trim();
      else if (r.startsWith('=')) x.mots = r.slice(1).trim();
      else if (r && !x.bref) x.bref = r;
      else throw new Error(`${ou} : deux résumés pour « ${nom} ».`);
    }
    if (page !== '-' && (vo || !page.includes('*'))) x.srd = SRD + page.replace('*', ancreSrd(vo));
    for (const p of pages) livres.get(p.code).n++;
    bloc.lignes.push(x); lignes.push(x);
  });
  INDEX = { livres, familles, lignes };
  return INDEX;
}

// Les lignes qui portent une étiquette : identifiant -> lignes. D'abord celle qui parle du nom lui-même, puis celles qui le
// citent dans leur titre, puis ce que les livres disent des Royaumes et des créatures, enfin les domaines, les dons, les classes.
export function reglesParEtiquette() {
  const par = new Map(), plat = (s) => ` ${sansAccents(nu(s)).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
  for (const x of lireRegles().lignes) for (const e of x.etiquettes) { if (!par.has(e.id)) par.set(e.id, { e, l: [] }); par.get(e.id).l.push(x); }
  const parle = new Set(['Faerûn', 'Royaumes', 'dieu', 'mort-vivant', 'créature', 'prêtre']);
  return new Map([...par].map(([id, { e, l }]) => {
    const noms = [e.nom, ...e.formes].map(plat);
    const rang = (x) => { const t = plat(x.nom); return noms.some((n) => t.startsWith(n)) ? 0 : noms.some((n) => t.includes(n)) ? 1 : parle.has(x.rubrique.nature) ? 2 : 3; };
    return [id, l.map((x, i) => [rang(x), i, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((t) => t[2])];
  }));
}

// ---------------------------------------------------------------- dire où c'est

export const adresseRegle = (x) => `${PAGE}#${x.id}`;
// « MdJ 137, GdM 22–23 ; Codex Divin 85 » : hors de la page, un livre se nomme toujours
export function ouLire(x, sauf = '') {
  const { livres } = lireRegles();
  return x.pages.map(({ code, pages, nue }) => `${nue && code === sauf ? 'p.' : ABREGES.has(code) ? code : livres.get(code).vf}\u00A0${pages.join(', ')}`).join(' ; ');
}
// « Codex Divin, p. 85 ; Libris Mortis, p. 30–31 », comme les autres sources du site
export const sourceRegle = (x) => x.pages.map(({ code, pages }) => `${lireRegles().livres.get(code).vf}, p.\u00A0${pages.join(', ')}`).join(' ; ');
const capitale = (s) => s.replace(/^(\*?)(\p{Ll})/u, (_, avant, c) => avant + c.toUpperCase());
export const natureDe = (x) => capitale(x.rubrique.nature);
export const brefDe = (x) => capitale(x.bref);   // en minuscule dans le fichier, où il suit le nom

// ---------------------------------------------------------------- la page

export function listeRegles({ dossiers, enLigne, nomsDePages }) {
  const { livres, familles, lignes } = lireRegles();
  const versSite = (u) => { const f = u.split('#')[0]; if (!nomsDePages.has(f)) throw new Error(`regles-index.txt : page inconnue « ${u} ».`); return `<a class="etiq" href="${u}">${e_(nomsDePages.get(f))}</a>`; };
  // Un seul livre pour toutes les pages sans nom d'un bloc : une ligne le dit une fois, au lieu de le répéter partout.
  const livreDe = (b) => { const l = new Set(b.lignes.flatMap((x) => x.pages.filter((p) => p.nue).map((p) => p.code))); return l.size === 1 && !ABREGES.has([...l][0]) ? [...l][0] : ''; };
  const ligne = (x, seul) => {
    const liens = [...x.etiquettes.map((e) => lienEtiquette(e, dossiers, '')), ...x.site.map(versSite)];
    return `<li id="${x.id}" data-l="${x.pages.map((p) => p.code).join(' ')}"${x.mots ? ` data-m="${echapper(x.mots)}"` : ''}><p class="regle__tete"><b>${enLigne(x.nom)}</b>${x.vo ? ` <i lang="en">${e_(x.vo)}</i>` : ''} <span class="regle__ou">${e_(ouLire(x, seul))}</span>${x.srd ? ` <a class="regle__srd" href="${echapper(x.srd)}" rel="external">SRD</a>` : ''}</p>` +
      (x.bref ? `<p>${enLigne(brefDe(x))}</p>` : '') + (liens.length ? `<p class="etiquettes">${liens.join('')}</p>` : '') + `</li>`;
  };
  const corps = (b, dejaDit = '') => {
    const seul = livreDe(b), dire = seul && seul !== dejaDit && !b.titre.includes(livres.get(seul).vf);
    return (dire ? `<p class="regles__livre">Pages sans nom de livre : <i>${e_(livres.get(seul).vf)}</i>.</p>` : '') + `<ul class="regles__liste">${b.lignes.map((x) => ligne(x, seul)).join('\n')}</ul>`;
  };
  const nombre = (r) => r.blocs.reduce((s, b) => s + b.lignes.length, 0);
  const rubrique = (r) => {
    const [tete, ...suite] = r.blocs, commun = tete.lignes.length ? livreDe(tete) : '';
    return `<details class="repli repli--h2 regles__rubrique"><summary><h2 id="${r.id}">${e_(r.titre)}</h2><span class="repli__compte">${nombre(r)}</span></summary><div class="repli__corps">` +
      (r.phrase ? `<p class="regles__phrase">${enLigne(r.phrase)}</p>` : '') + (tete.lignes.length ? corps(tete) : '') +
      suite.map((b, i) => `<details class="repli regles__bloc"${i === 0 && !tete.lignes.length ? ' open' : ''}><summary><h3 id="${b.id}">${e_(b.titre)}</h3><span class="repli__compte">${b.lignes.length}</span></summary><div class="repli__corps">${b.phrase ? `<p class="regles__phrase">${enLigne(b.phrase.replace(/^./, (c) => c.toUpperCase()).replace(/([^.!?])$/, '$1.'))}</p>` : ''}${corps(b, commun)}</div></details>`).join('') + `</div></details>`;
  };
  const cites = [...livres.values()].filter((l) => l.n).sort((a, b) => b.n - a.n);
  const choix = `<label class="catalogue__champ"><span>Livre</span><select data-filtre="livre"><option value="">Tous les livres</option>${cites.map((l) => `<option value="${l.code}">${e_(l.vf)} (${l.n})</option>`).join('')}</select></label>`;
  const parVersion = Object.entries(VERSIONS).map(([v, titre]) => `<h3 id="livres-${v.replace(/\./g, '-')}">${e_(titre)}</h3><ul class="regles__livres">${[...livres.values()].filter((l) => l.version === v).map((l) => `<li><b>${e_(l.vf)}</b>${l.vo !== l.vf ? ` <i lang="en">${e_(l.vo)}</i>` : ''}${ABREGES.has(l.code) ? ` <span class="regle__ou">${l.code}</span>` : ''}</li>`).join('')}</ul>`).join('');
  return `<div class="regles" id="regles">
<div class="catalogue__filtres regles__filtres" role="search" aria-label="Chercher dans l’index">
<label class="catalogue__champ"><span>Chercher, en français ou en anglais</span><input type="search" data-filtre="mots" autocomplete="off" placeholder="bousculade, turn undead, fantôme…"></label>
${choix}
</div>
<p class="regles__compte" role="status">${milliers(lignes.length)} entrées, rangées par rubrique</p>
<p class="regles__legende"><b>MdJ</b> : <i>Manuel des Joueurs</i> ; <b>GdM</b> : <i>Guide du Maître</i> ; <b>MM</b> : <i>Manuel des Monstres</i>. Le résumé aide à choisir, <a href="#les-livres">le livre</a> fait foi.</p>
${familles.map((f) => `<div class="regles__famille"><p class="regles__titre">${e_(f.titre)}</p>\n${f.rubriques.map(rubrique).join('\n')}</div>`).join('\n')}
<details class="repli repli--h2 regles__sources"><summary><h2 id="les-livres">Les livres de l’index</h2><span class="repli__compte">${cites.length}</span></summary><div class="repli__corps"><p class="regles__phrase">« SRD » ouvre le texte anglais de la règle sur <a href="https://www.d20srd.org/">d20srd.org</a> : une aide, jamais une source. Selon le <i>Manuel des Joueurs</i> et le <i>Guide du Maître</i> (p. 4), les livres de la version 3.0 restent utilisables avec la 3.5.</p>${parVersion}</div></details>
</div>`;
}
