// Dossiers : une page par étiquette (dossiers/<famille>-<clé>.html), avec tout ce que le site en dit, rangé par sorte de page.
//
// Un dossier ne s'écrit pas : il se remplit tout seul à chaque construction, à partir des passages repérés par
// src/etiquettes.mjs. Pour le compléter, on ajoute une forme ou une étiquette (voir src/contenu/etiquettes.txt).

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adresseTrajet } from './trajets.mjs';
import { FAMILLES, GENRES, VOCABULAIRE, lireNomsRomans, reperer } from './etiquettes.mjs';
import { poses, voisins } from './relations.mjs';
import { echapper, sansAccents, slug, typo } from './outils.mjs';

// Les familles qui ont des dossiers, dans l'ordre où le site les montre. Les autres (usage, mission, école…) vivent dans le catalogue.
export const FAMILLES_DOSSIERS = ['intrigue', 'personnage', 'lieu', 'faction', 'divinite', 'creature', 'objet', 'regle'];
export const NOM_FAMILLE = { intrigue: 'Intrigue', personnage: 'Personnage', lieu: 'Lieu', faction: 'Faction ou peuple', divinite: 'Dieu ou culte', creature: 'Créature', objet: 'Objet', regle: 'Règle', usage: 'Usage', mission: 'Mission' };
const SANS_DOSSIER = new Set(['personnage:isidoro']);          // tout le registre est déjà le sien
export const NOMS_DE_ROMAN = new Set(['personnage:fzoul-chembryl', 'personnage:khelben-baton-noir']);   // les autres personnages des romans sont des homonymes
export const adresse = (e) => `dossiers/${e.id.replace(':', '-')}.html`;

const e_ = (s) => typo(echapper(s));
const pluriel = (n, mot, mots = mot + 's') => `${n}\u00A0${n > 1 ? mots : mot}`;

// ---------------------------------------------------------------- rassembler

// id -> { e, sections (une par ancre du site, avec ses passages), pages entières, romans, avec }
export function rassembler(passages) {
  const dossiers = new Map();
  const de = (e) => { if (!dossiers.has(e.id)) dossiers.set(e.id, { e, parUrl: new Map(), pages: new Map(), romans: new Map() }); return dossiers.get(e.id); };
  for (const p of passages) {
    for (const [id, m] of p.etiquettes) {
      if (!FAMILLES_DOSSIERS.includes(m.e.famille) || SANS_DOSSIER.has(id) || m.e.ancre === p.url) continue;
      const d = de(m.e);
      if (p.genre === 'roman') {   // des romans, seul compte ce que leur fiche en tire pour la campagne
        if (!/campagne/i.test(p.section) || /^(Hors campagne|Fiche de lecture|Lien |Le lien )/.test(p.texte) || /\b(ni|sans|aucune?|pas de)\s+(\S+\s+)?$/i.test(p.texte.slice(0, m.debut))) continue;
        const l = d.romans.get(p.url); if (!l || (l.m.debut > 45 && m.debut <= 45)) d.romans.set(p.url, { p, m });
        continue;
      }
      if (m.page) { d.pages.set(p.fichier, p); continue; }
      if (!d.parUrl.has(p.url)) d.parUrl.set(p.url, { url: p.url, genre: p.genre, page: p.page, fichier: p.fichier, section: p.section, ordre: p.ordre, passages: [] });
      d.parUrl.get(p.url).passages.push({ p, m });
    }
  }
  for (const [id, d] of dossiers) {
    d.sections = [...d.parUrl.values()].filter((s) => !d.pages.has(s.fichier));
    d.nombre = d.sections.length + d.pages.size;
    const annexe = ['personnage', 'lieu'].includes(d.e.famille);   // ils ont déjà une fiche : un dossier s'il la dépasse
    if (d.nombre < (annexe ? 2 : 1)) dossiers.delete(id);
  }
  // Ce qui revient à ses côtés : même section, pondéré pour que les noms cités partout ne passent pas devant.
  // On compte comme assets/js/croiser.js (reunir), pour que le nombre annoncé soit celui qu'on trouve en touchant.
  const ensemble = new Map(), compter = (a, b) => { if (!ensemble.has(a)) ensemble.set(a, new Map()); ensemble.get(a).set(b, (ensemble.get(a).get(b) || 0) + 1); };
  const { sections, pages } = poses(passages), garder = (ids) => [...ids].filter((id) => dossiers.has(id));
  for (const { fichier, ids } of sections.values()) {
    const dePage = pages.get(fichier), tous = garder(new Set([...ids, ...dePage]));
    for (const a of tous) for (const b of tous) if (a !== b && !(dePage.has(a) && dePage.has(b))) compter(a, b);
  }
  for (const dePage of pages.values()) for (const a of garder(dePage)) for (const b of garder(dePage)) if (a !== b) compter(a, b);
  for (const [id, d] of dossiers) {
    d.avec = [...(ensemble.get(id) || [])].filter(([, k]) => k >= 2).map(([autre, k]) => ({ id: autre, n: k, score: k / Math.sqrt(d.nombre * dossiers.get(autre).nombre) }))
      .sort((a, b) => b.score - a.score || b.n - a.n);
  }
  return new Map([...dossiers].sort(([a], [b]) => a.localeCompare(b)));
}

// ---------------------------------------------------------------- extraits

// La phrase où le nom apparaît, prolongée tant qu'elle reste courte ; coupée autour du nom si elle est trop longue.
export function fenetre(texte, debut, fin, max = 230) {
  if (texte.length <= max + 50) return [0, texte.length];
  const bornes = [0];
  for (const m of texte.matchAll(/[.!?…]["»”]?\s+(?=[\p{Lu}«“(])/gu)) bornes.push(m.index + m[0].length);
  bornes.push(texte.length);
  let i = 0;
  while (i + 2 < bornes.length && bornes[i + 1] <= debut) i++;
  let d = bornes[i], f = bornes[i + 1];
  for (let j = i + 2; j < bornes.length && bornes[j] - d <= max; j++) f = bornes[j];
  for (let j = i - 1; j >= 0 && f - bornes[j] <= max; j--) d = bornes[j];
  if (f - d > max + 50) {
    const coupe = Math.max(d, debut - 80);
    if (coupe > d) d = texte.indexOf(' ', coupe) + 1;
    if (f - d > max) { const g = texte.lastIndexOf(' ', d + max); f = g > fin ? g : Math.min(texte.length, fin); }
  }
  return [d, f];
}
const STATUTS = { 'en cours': 'encours', ouvert: 'ouvert', 'résolu': 'resolu' };
export function extrait({ p, m }, max) {
  let texte = p.texte, debut = m.debut, fin = m.fin, statut = '';
  // Une fiche, un lieu : son nom est déjà le titre de l'entrée.
  const nomSeul = (p.genre === 'fiche' || p.genre === 'carte') && [`${p.section}. `, `${p.section} : `].find((x) => texte.startsWith(x));
  if (nomSeul) { texte = texte.slice(nomSeul.length); debut -= nomSeul.length; fin -= nomSeul.length; }
  const s = texte.match(/^(en cours|ouvert|résolu)\s+/);
  if (s) { statut = `<span class="statut statut--${STATUTS[s[1]]}">${s[1]}</span> `; texte = texte.slice(s[0].length); debut -= s[0].length; fin -= s[0].length; }
  if (debut < 0) debut = fin = 0;
  const [d, f] = fenetre(texte, debut, fin, max);
  const nom = fin > debut && fin <= f;
  return statut + (d > 0 ? '…\u00A0' : '') + (nom ? `${e_(texte.slice(d, debut))}<b>${e_(texte.slice(debut, fin))}</b>${e_(texte.slice(fin, f))}` : e_(texte.slice(d, f))).trim() + (f < texte.length ? '\u00A0…' : '');
}
// Le passage qui représente le mieux une section : celui qui s'ouvre sur le nom, puis celui qui le cite, puis le premier.
function meilleur(passages) {
  const note = ({ p, m }) => (m.fin && m.debut < 6 ? 4 : m.fin ? 2 : m.main ? 1.5 : 1) + (p.texte.length > 60 ? 0.6 : 0) + (p.encadre === 'hors-jeu' ? -0.5 : 0);
  return passages.reduce((a, b) => (note(b) > note(a) ? b : a));
}

// ---------------------------------------------------------------- objets et sorts

// Les fiches du catalogue, avec la même adresse que dans assets/js/catalogue.js (#fiche=nom~LIVRE).
let CATALOGUE = null;
export function lireCatalogue(contenu) {
  if (CATALOGUE) return CATALOGUE;
  const dossier = join(contenu, 'catalogue');
  const lire = (f, sorte) => { const [tete, ...l] = readFileSync(join(dossier, f), 'utf8').trimEnd().split('\n').map((x) => x.split('\t')); return l.map((x) => ({ sorte, ...Object.fromEntries(tete.map((c, i) => [c, x[i] || ''])) })); };
  const { livres, usages } = JSON.parse(readFileSync(join(dossier, 'reperes.json'), 'utf8'));
  const cle = (s) => sansAccents(s).replace(/œ/g, 'oe').replace(/[’']/g, ' ').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const pris = new Set();
  const fiches = [...lire('objets.tsv', 'objet'), ...lire('sorts.tsv', 'sort')].map((x) => {
    const base = `${cle(x.nom)}~${x.livre}`;
    let id = base, n = 2;
    while (pris.has(id)) id = `${base}-${n++}`;
    pris.add(id);
    return { ...x, id, cle: cle(x.nom), marques: (x.etiquettes || '').split(',').filter(Boolean) };
  });
  CATALOGUE = { fiches, livres, usages };
  return CATALOGUE;
}
const adresseFiche = (x) => `catalogue.html#fiche=${encodeURIComponent(x.id)}`;

// ---------------------------------------------------------------- page d'un dossier

// « Talos, le Seigneur des Tempêtes » -> « Talos », là où la place compte
export const nomCourt = (e) => e.nom.replace(/,\s+(le|la|les|ou|roi)\s.*$|,\s+l['’].*$/, '');
export function lienEtiquette(e, dossiers, r, plus = '') {
  const nom = e_(nomCourt(e));
  if (dossiers.has(e.id)) return `<a class="etiq etiq--${e.famille}" href="${r}${adresse(e)}">${nom}${plus}</a>`;
  return e.ancre ? `<a class="etiq etiq--${e.famille}" href="${r}${e.ancre}">${nom}${plus}</a>` : `<span class="etiq etiq--${e.famille}">${nom}${plus}</span>`;
}

// ---------------------------------------------------------------- liens entre les noms (src/contenu/relations.txt)

// Un nom lié, et la preuve juste à côté : le nombre d'endroits qui parlent des deux (toucher pour les lire), ou la source écrite.
export function nomLie(de, { autre: e, suppose, source }, { dossiers, commun, r }) {
  const nom = e_(nomCourt(e)) + (suppose ? '\u00A0(?)' : ''), n = source || SANS_DOSSIER.has(de.id) || SANS_DOSSIER.has(e.id) ? 0 : commun(de.id, e.id);
  const href = dossiers.has(e.id) ? adresse(e) : e.ancre || '';
  const preuve = source ? `<a class="lie__n" href="${r}${source}" aria-label="Voir le passage sur ${echapper(nomCourt(de))} et ${echapper(nomCourt(e))}">voir</a>`
    : n ? `<a class="lie__n" href="${r}dossiers.html#croiser=${de.id},${e.id}" aria-label="${echapper(nomCourt(de))} et ${echapper(nomCourt(e))} : ${pluriel(n, 'endroit parle des deux', 'endroits parlent des deux')}">${n}</a>` : '';
  return `<span class="lie etiq--${e.famille}">${href ? `<a class="lie__nom" href="${r}${href}">${nom}</a>` : `<span class="lie__nom">${nom}</span>`}${preuve}</span>`;
}
// Les noms qui ont la même précision se suivent, et la précision ne s'écrit qu'une fois.
export function groupesLies(de, liens, contexte) {
  const parNote = new Map();
  for (const v of liens) { if (!parNote.has(v.note)) parNote.set(v.note, []); parNote.get(v.note).push(v); }
  // Un nom court et sa précision restent sur la même ligne, même au téléphone.
  const seul = (note, l) => (note && l.length === 1 && nomCourt(l[0].autre).length <= 24 ? ' liens__groupe--seul' : '');
  return [...parNote].map(([note, l]) => `<span class="liens__groupe${seul(note, l)}">${l.map((v) => nomLie(de, v, contexte)).join('')}${note ? `<span class="liens__note">${e_(note)}</span>` : ''}</span>`).join('');
}
// Tout ce qui relie un nom aux autres, une ligne par sorte de lien.
function blocLiens(e, contexte, sauf = []) {
  const rangs = new Map();
  for (const v of voisins(contexte.relations, e.id)) if (!sauf.includes(v.sorte.cle)) { if (!rangs.has(v.titre)) rangs.set(v.titre, []); rangs.get(v.titre).push(v); }
  if (!rangs.size) return '';
  return `<p class="dossier__label">Liens <span>un nombre ouvre les passages qui parlent des deux</span></p><dl class="liens">${[...rangs].map(([titre, l]) => `<div class="liens__rang"><dt>${e_(titre)}</dt><dd>${groupesLies(e, l, contexte)}</dd></div>`).join('')}</dl>`;
}

// Liens d'une page de la racine, repris dans un dossier.
const rebaser = (html, page, r) => html.replace(/\b(href|src)="([^"]*)"/g, (tout, a, u) => (/^([a-z]+:|\/|\.\.\/)/i.test(u) ? tout : `${a}="${r}${u.startsWith('#') ? page + u : u}"`));

function entrees(sections, r, { titre = (s) => s.section, max } = {}) {
  return `<ul class="extraits">${sections.map((s) => {
    const x = meilleur(s.passages), reste = s.passages.length - 1, vision = x.p.encadre ? `<span class="extraits__nature">${{ vision: 'vision', 'hors-jeu': 'hors-jeu', note: 'note' }[x.p.encadre]}</span>` : '';
    return `<li><a class="extraits__titre" href="${r}${s.url}">${e_(titre(s))}</a>${vision}<p>${extrait(x, max)}${reste ? ` <a class="extraits__plus" href="${r}${s.url}">+\u00A0${pluriel(reste, 'passage')}</a>` : ''}</p></li>`;
  }).join('')}</ul>`;
}
function plier(sections, r, visibles, options) {
  if (sections.length <= visibles + 2) return entrees(sections, r, options);
  const suite = sections.slice(visibles);
  return entrees(sections.slice(0, visibles), r, options) + `<details class="extraits__suite"><summary>Voir ${suite.length === 1 ? 'l’autre passage' : `les ${suite.length} autres`}</summary>${entrees(suite, r, options)}</details>`;
}

const RANGES = [   // les groupes d'un dossier, dans l'ordre
  { id: 'suite', titre: 'Dans la suite', genres: ['suite'] },
  { id: 'recoupements', titre: 'Recoupements', genres: ['recoupement'] },
  { id: 'chronologie', titre: 'Dans la chronologie', genres: ['chronologie'] },
  { id: 'seances', titre: 'Dans les séances', genres: ['seance'], parPage: true },
  { id: 'journal', titre: 'Dans le journal d’Isidoro', genres: ['journal'], parPage: true },
  { id: 'documents', titre: 'Dans les documents', genres: ['document'], parPage: true },
  { id: 'liens', titre: 'Personnages et lieux', genres: ['fiche', 'carte'] },
  { id: 'heros', titre: 'Fiches des héros et règles', genres: ['heros', 'regle'], parPage: true },
  { id: 'archives', titre: 'Archives', genres: ['archive'], parPage: true },
];

export function pageDossier(d, { dossiers, fiches, lieux, noms, romans, contenu, trajets, passages, relations, commun, regles }) {
  const { e } = d, r = '../', groupes = [];
  const petit = d.sections.length <= 14;
  for (const g of RANGES) {
    const s = d.sections.filter((x) => g.genres.includes(x.genre));
    const entieres = [...d.pages.values()].filter((p) => g.genres.includes(p.genre));
    if (!s.length && !entieres.length) continue;
    let html = entieres.map((p) => `<p class="dossier__entiere"><a href="${r}${p.url.split('#')[0]}">${e_(p.page)}</a> <span>toute la page</span></p>`).join('');
    if (g.parPage) {
      const pages = new Map();
      for (const x of s) { if (!pages.has(x.fichier)) pages.set(x.fichier, []); pages.get(x.fichier).push(x); }
      const liste = [...pages.values()].sort((a, b) => a[0].ordre - b[0].ordre);
      html += liste.map((l, k) => {
        const titre = (x) => x.section || (x.genre === 'seance' ? 'L’essentiel' : 'Début de la page');
        return `<details class="repli repli--page"${petit || (g.id === 'seances' && k === liste.length - 1) ? ' open' : ''}><summary><span class="repli__titre">${e_(l[0].page)}</span><span class="repli__compte">${l.length}</span></summary><div class="repli__corps">${entrees(l, r, { titre })}</div></details>`;
      }).join('');
    } else html += plier(s, r, g.id === 'chronologie' ? 8 : 6, { titre: (x) => x.section || x.page, max: g.id === 'chronologie' ? 170 : 230 });
    groupes.push({ id: g.id, titre: g.titre, n: s.length + entieres.length, html });
  }

  // Objets et sorts qui portent l'étiquette
  const { fiches: catalogue, livres, usages } = lireCatalogue(contenu);
  const utiles = catalogue.filter((x) => x.marques.includes(e.id));
  const parUsage = e.voir.filter((v) => v.startsWith('usage:') || v.startsWith('mission:')).map((v) => VOCABULAIRE.get(v));
  if (utiles.length || parUsage.length) {
    const ligne = (x) => `<li><a class="extraits__titre" href="${r}${adresseFiche(x)}">${e_(x.nom)}</a><span class="extraits__nature">${e_(x.sorte === 'sort' ? x.niveaux : /\d$/.test(x.prix) ? `${x.prix} po` : x.prix)}</span><p>${e_(x.effet)}${x.effet ? ' ' : ''}<span class="dossier__source">${e_((livres[x.livre] || [x.livre])[0])}, p.\u00A0${echapper(x.page)}</span></p></li>`;
    const liste = utiles.length ? `<ul class="extraits">${utiles.slice(0, 8).map(ligne).join('')}</ul>${utiles.length > 8 ? `<details class="extraits__suite"><summary>Voir les ${utiles.length - 8} autres</summary><ul class="extraits">${utiles.slice(8, 60).map(ligne).join('')}</ul></details>` : ''}` : '';
    const boutons = [...(utiles.length ? [`<a class="etiq etiq--usage" href="${r}catalogue.html#etiquette=${e.id}">Tout voir dans le catalogue</a>`] : []), ...parUsage.map((u) => `<a class="etiq etiq--usage" href="${r}${u.ancre}">${e_(u.nom)}</a>`)];
    groupes.push({ id: 'objets-et-sorts', titre: 'Objets et sorts', n: utiles.length, html: `${liste}<p class="etiquettes">${boutons.join('')}</p>` });
  }

  // Livres officiels : les lignes de l'index des règles qui portent l'étiquette (src/regles-index.mjs)
  const lus = regles.par.get(e.id) || [];
  if (lus.length) {
    const ligne = (x) => `<li><a class="extraits__titre" href="${r}${regles.adresse(x)}">${regles.nom(x)}</a><span class="extraits__nature">${e_(x.rubrique.nature)}</span><p>${x.bref ? `${regles.bref(x)} ` : ''}<span class="dossier__source">${e_(regles.source(x))}</span></p></li>`;
    const monde = !['regle', 'creature', 'objet'].includes(e.famille) && lus.some((x) => ['Faerûn', 'Royaumes', 'dieu'].includes(x.rubrique.nature));
    groupes.push({ id: 'livres-officiels', titre: 'Dans les livres officiels', n: lus.length, html:
      (monde ? '<p class="dossier__reserve">Ce que les livres disent des Royaumes, vers 1372. Le MJ a pu tout changer, et Isidoro ne le sait pas forcément.</p>' : '') +
      `<ul class="extraits">${lus.slice(0, 6).map(ligne).join('')}</ul>${lus.length > 6 ? `<details class="extraits__suite"><summary>Voir ${lus.length === 7 ? 'l’autre' : `les ${lus.length - 6} autres`}</summary><ul class="extraits">${lus.slice(6).map(ligne).join('')}</ul></details>` : ''}` });
  }

  // Romans : ce que leurs fiches en tirent pour la campagne, puis les livres et les chapitres où le nom revient
  const deRomans = [...d.romans.values()].sort((a, b) => (a.m.debut > 45) - (b.m.debut > 45) || a.p.ordre - b.p.ordre);
  const index = ['faction', 'divinite', 'lieu', 'objet'].includes(e.famille) || NOMS_DE_ROMAN.has(e.id) ? livresDuNom(e, noms) : new Map();
  if (deRomans.length || index.size) {
    const ligne = ({ p, m }) => `<li><a class="extraits__titre" href="${r}${p.url}">${e_(p.page)}</a><span class="extraits__nature">n°\u00A0${p.ordre}</span><p>${extrait({ p, m }, 230)}</p></li>`;
    const l1 = deRomans.slice(0, 4), l2 = deRomans.slice(4, 24);
    const chapitres = [...index].sort(([a], [b]) => a - b).map(([n, c]) => { const l = romans.get(n); return l ? `<li><a href="${r}${l.url}">${e_(l.titre)}</a> <span class="dossier__source">n°\u00A0${n}${c ? `, ch.\u00A0${echapper(c)}` : ''}</span></li>` : ''; });
    groupes.push({ id: 'romans', titre: 'Dans les romans', n: new Set([...deRomans.map((x) => x.p.ordre), ...index.keys()]).size, html:
      (l1.length ? `<ul class="extraits">${l1.map(ligne).join('')}</ul>` : '') + (l2.length ? `<details class="extraits__suite"><summary>Voir ${l2.length === 1 ? 'un autre roman' : `${l2.length} autres romans`}</summary><ul class="extraits">${l2.map(ligne).join('')}</ul></details>` : '') +
      (chapitres.length ? `<details class="extraits__suite"><summary>Où trouver ce nom, livre par livre (${chapitres.length})</summary><ul class="dossier__chapitres">${chapitres.join('')}</ul></details>` : '') });
  }

  // En tête : ce qu'on en sait déjà, et ce qui va avec
  let tete = '';
  const fiche = e.famille === 'personnage' && fiches.get(e.ancre), lieu = e.famille === 'lieu' && lieux.get(e.ancre);
  if (fiche) {
    tete = `<div class="dossier__fiche fiches--${fiche.camp}"><div class="fiche"><p class="fiche__qui">${rebaser(fiche.qui, 'personnages.html', r)}</p>${fiche.etat ? `<p class="fiche__etat"><span class="fiche__label">Où il en est</span> ${rebaser(fiche.etat, 'personnages.html', r)}</p>` : ''}<p class="dossier__vers"><a href="${r}${e.ancre}">Sa fiche, parmi les personnages →</a></p></div></div>`;
  } else if (lieu) {
    tete = `<div class="dossier__lieu">${vignette(e, r)}<div><p>${rebaser(lieu.desc, 'carte.html', r)}</p><p class="dossier__vers"><a href="${r}${e.ancre}">Voir sur la carte →</a></p></div></div>`;
  }
  // Sur la carte : le trajet qu'on lui connaît, et qui est passé par ce lieu
  const siens = trajets.filter((t) => t.etiquettes.includes(e.id)), passes = lieu ? passages.get(e.ancre.split('#')[1]) || [] : [];
  const carte = (siens.length ? `<p class="voir-trajets"><span class="voir-trajets__label">Sur la carte</span>${siens.map((t) => `<a class="voir-trajet trajet--${t.couleur}" href="${r}${adresseTrajet(t)}">${e_(t.nom.split(',')[0])} <span>${t.etapes.length} étapes</span></a>`).join('')}</p>` : '') +
    (passes.length ? `<p class="voir-trajets"><span class="voir-trajets__label">Sont passés ici</span>${passes.map(({ trajet: t, etapes }) => `<a class="voir-trajet trajet--${t.couleur}" href="${r}${adresseTrajet(t, etapes[0].n)}">${e_(t.nom.split(',')[0])} <span>${e_(etapes.every((x) => x.prevu) ? `prévu, ${etapes[0].date}` : etapes[0].date)}${etapes.length > 1 ? `, et ${etapes.length - 1} autre${etapes.length > 2 ? 's' : ''} fois` : ''}</span></a>`).join('')}</p>` : '');
  const premiere = d.sections.filter((s) => s.genre === 'seance'), dernier = premiere[premiere.length - 1];
  const debut = premiere.length ? `<p class="dossier__reperes">Première mention : <a href="${r}${premiere[0].url}">${e_(titreCourt(premiere[0].page))}</a>${dernier.fichier !== premiere[0].fichier ? ` ; dernière : <a href="${r}${dernier.url}">${e_(titreCourt(dernier.page))}</a>` : ''}.</p>` : '';
  // Les liens écrits passent d'abord ; « Voir aussi » et « Souvent avec » ne redisent pas ces noms. « Où il en est » dit déjà où il se trouve.
  const liens = blocLiens(e, { relations, dossiers, commun, r }, fiche ? ['ou'] : []), lies = new Set(voisins(relations, e.id).map((v) => v.autre.id));
  const voir = e.voir.map((v) => VOCABULAIRE.get(v)).filter((v) => !['usage', 'mission'].includes(v.famille) && !lies.has(v.id));
  const avec = d.avec.filter((a) => !e.voir.includes(a.id) && !lies.has(a.id)).slice(0, 10);
  const cote = (voir.length ? `<div class="dossier__avec"><p class="dossier__label">Voir aussi</p><p class="etiquettes">${voir.map((v) => lienEtiquette(v, dossiers, r)).join('')}</p></div>` : '') +
    (avec.length ? `<div class="dossier__avec dossier__avec--souvent"><p class="dossier__label">${liens ? 'Souvent avec, aussi' : 'Souvent avec <span>toucher pour lire les passages qui parlent des deux</span>'}</p><p class="etiquettes">${avec.map((a) => { const v = VOCABULAIRE.get(a.id); return `<a class="etiq etiq--${v.famille}" href="${r}dossiers.html#croiser=${e.id},${v.id}">${e_(nomCourt(v))} <span class="etiq__n">${a.n}</span></a>`; }).join('')}</p></div>` : '');
  const sauts = groupes.length > 2 ? `<nav class="dossier__sauts" aria-label="Dans ce dossier"><ul>${groupes.map((g) => `<li><a href="#${g.id}">${g.titre.replace(/^Dans (la |le |les )?/, (_, a = '') => '').replace(/^./, (c) => c.toUpperCase())}${g.n ? ` <span class="etiq__n">${g.n}</span>` : ''}</a></li>`).join('')}</ul></nav>` : '';
  const phrase = e.phrase || (fiche ? [fiche.campNom, fiche.section].filter(Boolean).join(' · ') : lieu ? lieu.zone : '');
  const croiser = `<p class="dossier__croiser"><a href="${r}dossiers.html#croiser=${e.id}">Croiser avec un autre nom →</a></p>`;
  const corps = `<article class="page dossier" data-etiquette="${e.id}" data-nom="${echapper(nomCourt(e))}" data-surligner="${echapper(formesLisibles(e).join('|'))}">
<div class="entete"><p class="fil"><a href="${r}dossiers.html#famille-${e.famille}">${e_(FAMILLES.get(e.famille).titre)}</a></p><h1>${e_(e.nom)}</h1>${phrase ? `<p class="entete__sous">${e_(phrase)}</p>` : ''}</div>
<div class="dossier__grille">
<div class="dossier__tete">${tete}${liens}${carte}${debut}</div>
<div class="dossier__cote">${cote}${croiser}${sauts}</div>
<div class="dossier__corps">
${groupes.map((g) => `<section class="dossier__groupe"><h2 id="${g.id}">${g.titre}</h2>${g.html}</section>`).join('\n')}
</div>
</div>
</article>`;
  return { chemin: adresse(e), titre: e.nom, description: `${e.phrase || `Tout ce que le site dit de ${e.nom}`} — ${pluriel(d.nombre, 'passage')}.`.replace(/\.\s—/, ' —'), corps };
}

const titreCourt = (t) => t.replace(/\s—.*$/, '');
// Les mots à surligner quand on arrive sur un passage depuis un dossier (assets/js/site.js)
export const formesLisibles = (e) => [...new Set([...(e.automatiques || []), ...e.formes].filter((f) => !f.startsWith('!')).map((f) => f.replace(/^[~=]/, '')))];

// Les livres dont l'index des noms cite cette étiquette : numéro -> chapitres
function livresDuNom(e, noms) {
  const livres = new Map();
  for (const [nom, { livres: l }] of noms) {
    const court = nom.replace(/\s*\(.*$/, '').replace(/^d['’]/, '');
    if (!reperer(court).some((m) => m.e.id === e.id && !m.partagee && m.debut === 0 && m.fin === court.length)) continue;
    for (const x of l) if (!livres.has(x.n) || x.chapitres.length > livres.get(x.n).length) livres.set(x.n, x.chapitres);
  }
  return livres;
}

// Un coin de carte autour du lieu : les tuiles du niveau 2 (4 pixels par unité), sur l'aperçu qui reste lisible hors ligne.
function vignette(e, r) {
  if (!e.x) return '';   // hors du cadre de la carte, comme le Halruaa
  const L = 150, H = 80, pas = 128;
  const x0 = Math.min(Math.max(0, e.x - L / 2), 1585 - L), y0 = Math.min(Math.max(0, e.y - H / 2), 1194 - H);
  const pc = (v, t) => `${+(100 * v / t).toFixed(2)}%`;
  let tuiles = '';
  for (let i = Math.floor(x0 / pas); i <= Math.floor((x0 + L) / pas); i++) for (let j = Math.floor(y0 / pas); j <= Math.floor((y0 + H) / pas); j++) {
    if (i > 12 || j > 9) continue;
    tuiles += `<img src="${r}assets/carte/tuiles/2/${i}_${j}.webp" alt="" loading="lazy" style="left:${pc(i * pas - x0, L)};top:${pc(j * pas - y0, H)};width:${pc(pas + 0.25, L)};height:${pc(pas + 0.25, H)}">`;
  }
  return `<a class="vignette" href="${r}${e.ancre}" aria-label="${echapper(e.nom)} sur la carte"><img src="${r}assets/carte/faerun-apercu.webp" alt="" loading="lazy" style="left:${pc(-x0, L)};top:${pc(-y0, H)};width:${pc(1585, L)};height:${pc(1194, H)}">${tuiles}<span class="vignette__point" style="left:${pc(e.x - x0, L)};top:${pc(e.y - y0, H)}"></span></a>`;
}

// ---------------------------------------------------------------- page « Tous les dossiers »

// Sauts vers les familles, puis une liste par famille : en cartes quand une phrase la présente, en étiquettes sinon.
export function listeDossiers(dossiers) {
  const r = '';
  const parFamille = (f) => [...dossiers.values()].filter((d) => d.e.famille === f);
  const ordre = (a, b) => b.nombre - a.nombre || a.e.nom.localeCompare(b.e.nom, 'fr');
  const alpha = (a, b) => cleTri(a.e.nom).localeCompare(cleTri(b.e.nom), 'fr');
  const cleTri = (s) => s.replace(/^(Le|La|Les|L['’])\s*/, '').replace(/^«\s*/, '');
  const sauts = `<nav class="dossier__sauts" aria-label="Familles de dossiers"><ul>${FAMILLES_DOSSIERS.map((f) => `<li><a href="#famille-${f}">${e_(FAMILLES.get(f).titre)} <span class="etiq__n">${parFamille(f).length}</span></a></li>`).join('')}</ul></nav>`;
  return sauts + FAMILLES_DOSSIERS.map((f) => {
    const l = parFamille(f), { titre, phrase } = FAMILLES.get(f), cartes = ['intrigue', 'faction', 'divinite', 'creature', 'objet', 'regle'].includes(f);
    const html = cartes
      ? `<ul class="dossiers__cartes">${l.sort(ordre).map((d) => `<li><a href="${r}${adresse(d.e)}"><span class="dossiers__nom">${e_(d.e.nom)}</span> <span class="etiq__n">${d.nombre}</span>${d.e.phrase ? `<span class="dossiers__phrase">${e_(d.e.phrase)}</span>` : ''}</a></li>`).join('')}</ul>`
      : `<ul class="dossiers__noms">${l.sort(alpha).map((d) => `<li>${lienEtiquette(d.e, dossiers, r, ` <span class="etiq__n">${d.nombre}</span>`)}</li>`).join('')}</ul>`;
    return `<details class="repli repli--h2"${f === 'intrigue' ? ' open' : ''}><summary><h2 id="famille-${f}">${e_(titre)}</h2><span class="repli__compte">${l.length}</span></summary><div class="repli__corps">${phrase ? `<p class="dossiers__famille">${e_(phrase)}</p>` : ''}${html}</div></details>`;
  }).join('\n');
}
