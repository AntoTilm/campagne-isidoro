// Étiquettes et passages : ce qui permet de recouper tout le site.
//
//   VOCABULAIRE     les étiquettes : src/contenu/etiquettes.txt, plus les fiches de personnages.md, les lieux de
//                   carte.html, les usages et les missions du catalogue
//   reperer(texte)  les étiquettes nommées dans un texte, avec leurs positions
//   lirePassages()  tous les passages du site (paragraphe, puce, ligne de tableau), avec leur fichier, leur ligne,
//                   leur section et leurs étiquettes
//
// Utilisé par src/build.mjs (dossiers, liens, étiquettes en bas de page) et src/recouper.mjs (recherche).

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sansAccents, slug } from './outils.mjs';

const CONTENU = join(dirname(fileURLToPath(import.meta.url)), 'contenu');
const lire = (...chemin) => readFileSync(join(CONTENU, ...chemin), 'utf8').replace(/\r/g, '');

// ---------------------------------------------------------------- étiquettes posées à la main

const POSEES = /[ \t]*<!--\s*étiquettes\s*:\s*([^>]*?)\s*-->/g;
// Retire du texte les étiquettes posées à la main : elles ne s'affichent jamais.
export const sansEtiquettes = (texte) => texte.replace(POSEES, '');
const listeEtiquettes = (s) => String(s || '').split(',').map((e) => e.trim()).filter(Boolean);

// ---------------------------------------------------------------- vocabulaire

export const FAMILLES = new Map();     // clé -> { titre, phrase }
export const VOCABULAIRE = new Map();  // famille:clé -> { id, famille, cle, nom, formes, phrase, voir, ancre, … }

const PREFIXES = /^(Père|Mère|Frère|Sœur|Sir|Dame|Lady|Capitaine|Mastro|Maître|Seigneur|Comte|Comtesse)\s+/;
const texteCellule = (s) => s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, '').replace(/\*|`/g, '').replace(/&nbsp;/g, ' ').trim();
const cellules = (ligne) => ligne.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

function declarer(e) {
  e.id = `${e.famille}:${e.cle}`;
  VOCABULAIRE.set(e.id, { formes: [], phrase: '', voir: [], ...e });
  return VOCABULAIRE.get(e.id);
}

// Clé courte d'un personnage : « Mirel, le magicien du n°6 » -> mirel ; « Kaelen (de Vandor) » -> kaelen-de-vandor
function clePersonnage(nom) {
  const paren = (nom.match(/\((?!\?)([^)]*)\)/) || [])[1];
  const tete = nom.replace(/«[^»]*»/g, (m) => (/^«/.test(nom) ? m : '')).replace(/\([^)]*\)/g, '').split(',')[0]
    .replace(/^\s*(Le|La|Les)\s+|^\s*L['’]/, '').trim().replace(PREFIXES, '').replace(/\s+et\s+(ses|sa|son)\s.*$/, '');
  return slug(tete + (paren ? ' ' + paren : ''));
}

function lirePersonnages() {
  let section = '', camp = '';
  for (const ligne of lire('pages', 'personnages.md').split('\n')) {
    let m;
    if ((m = ligne.match(/^##\s+(.*)$/))) { section = m[1].trim(); camp = ''; continue; }
    if ((m = ligne.match(/<!--\s*camp:\s*([\w-]+)\s*-->/))) { camp = m[1]; continue; }
    if (!/^\|/.test(ligne)) continue;
    const [brut] = cellules(ligne), nom = texteCellule(brut);
    if (!nom || nom === 'Nom' || /^:?-+:?$/.test(nom)) continue;
    // Deux fiches qui donneraient la même clé : on l'écrit au bout de la ligne, <!-- clé: aurelia-bridgestone -->.
    let cle = (ligne.match(/<!--\s*clé:\s*([a-z0-9-]+)\s*-->/) || [])[1] || clePersonnage(nom);
    if (VOCABULAIRE.has(`personnage:${cle}`)) cle = slug(nom);
    if (VOCABULAIRE.has(`personnage:${cle}`)) continue;
    declarer({ famille: 'personnage', cle, nom: nom.replace(/\s*\(\?\)/, ''), section, camp, ancre: `personnages.html#p-${slug(nom)}`, automatiques: formesPersonnage(nom) });
  }
}
// Les noms sous lesquels une fiche se reconnaît : « Père Théodoro » -> Père Théodoro, Théodoro.
// Un prénom seul suffit (Vandor), sauf s'il est porté par plusieurs fiches (Kaelen).
function formesPersonnage(nom) {
  if (/^(Le|La|Les)\s|^L['’]|^«/.test(nom)) return [];
  const formes = new Set();
  const ajouter = (f) => { f = f.trim(); if (f.length >= 4 && /^\p{Lu}/u.test(f)) formes.add(f); };
  for (const partie of nom.replace(/«[^»]*»/g, '').split(/,\s*|\s+et\s+|\s*\(/)) {
    const p = partie.replace(/\)\s*$/, '').trim(), sansTitre = p.replace(PREFIXES, '');
    ajouter(p); ajouter(sansTitre);
    const premier = sansTitre.split(/\s+/)[0];
    if (premier.length >= 5) ajouter(premier);
  }
  return [...formes];
}

function lireLieux() {
  for (const m of lire('pages', 'carte.html').matchAll(/<li id="l-([\w-]+)"([^>]*)>\s*<b class="lieu__nom">([^<]+)<\/b>/g)) {
    const attr = (n) => (m[2].match(new RegExp(`${n}="([^"]*)"`)) || [])[1];
    const nom = m[3].trim(), forme = nom.replace(/^(Le|La|Les|le|la|les)\s+|^[Ll]['’]/, '');
    declarer({ famille: 'lieu', cle: m[1], nom, ancre: `carte.html#l-${m[1]}`, genre: attr('data-carte'), x: +attr('data-x'), y: +attr('data-y'),
      automatiques: /^\p{Lu}/u.test(forme) && forme.length >= 4 ? [forme] : [] });
  }
}

function lireCatalogue() {
  if (!existsSync(join(CONTENU, 'catalogue', 'reperes.json'))) return;
  const { usages } = JSON.parse(lire('catalogue', 'reperes.json')), missions = JSON.parse(lire('catalogue', 'missions.json'));
  for (const [cle, nom] of Object.entries(usages)) if (!['idee', 'conso'].includes(cle)) declarer({ famille: 'usage', cle, nom, ancre: `catalogue.html#usage=${cle}` });
  for (const [cle, m] of Object.entries(missions)) declarer({ famille: 'mission', cle, nom: m.nom, ancre: `catalogue.html#mission=${cle}`, besoins: m.besoins });
}

function lireVocabulaire() {
  lirePersonnages(); lireLieux(); lireCatalogue();
  let famille = '';
  lire('etiquettes.txt').split('\n').forEach((ligne, n) => {
    const l = ligne.trim();
    if (!l || l.startsWith('#')) return;
    const f = l.match(/^\[([\w-]+)\]\s*([^|]*)(?:\|\s*(.*))?$/);
    if (f) { famille = f[1]; FAMILLES.set(famille, { titre: f[2].trim(), phrase: (f[3] || '').trim() }); return; }
    if (!famille) throw new Error(`etiquettes.txt, ligne ${n + 1} : une étiquette avant toute [famille].`);
    const [cle, nom = '', formes = '', phrase = '', voir = ''] = l.split('|').map((s) => s.trim());
    if (slug(cle) !== cle) throw new Error(`etiquettes.txt, ligne ${n + 1} : clé « ${cle} » (minuscules, sans accent, tirets).`);
    let e = VOCABULAIRE.get(`${famille}:${cle}`);
    if (!e) {
      if (['personnage', 'lieu', 'usage', 'mission'].includes(famille)) throw new Error(`etiquettes.txt, ligne ${n + 1} : ${famille}:${cle} n'a pas de fiche.`);
      if (!nom) throw new Error(`etiquettes.txt, ligne ${n + 1} : ${famille}:${cle} n'a pas de nom.`);
      e = declarer({ famille, cle, nom });
    }
    if (nom) e.nom = nom;
    if (phrase) e.phrase = phrase;
    e.formes = formes.split(',').map((s) => s.trim()).filter(Boolean);
    e.voir = listeEtiquettes(voir);
  });
  for (const e of VOCABULAIRE.values()) e.voir = e.voir.map((v) => trouverEtiquette(v, `etiquettes.txt, « voir aussi » de ${e.id}`).id);
}

// Accepte la forme exacte (personnage:vandor-d-hauterive) ou un début qui ne laisse pas de doute (personnage:vandor).
export function trouverEtiquette(id, ou = '') {
  const exact = VOCABULAIRE.get(id);
  if (exact) return exact;
  const debuts = [...VOCABULAIRE.values()].filter((e) => e.id.startsWith(id + '-'));
  if (debuts.length === 1) return debuts[0];
  throw new Error(`Étiquette inconnue « ${id} »${ou ? ` (${ou})` : ''}${debuts.length ? ` : ${debuts.map((e) => e.id).join(', ')} ?` : ' : la déclarer dans src/contenu/etiquettes.txt.'}`);
}

// ---------------------------------------------------------------- repérage des noms dans un texte

const plier = (s) => sansAccents(s).replace(/œ/g, 'oe').replace(/Œ/g, 'OE').toLowerCase();
const MOT = /[\p{L}\p{N}]+/gu;
const majuscule = (s) => /^\p{Lu}/u.test(s);
const PROPRES = new Set(['personnage', 'lieu']);   // un nom complet (« Charles Bridgestone ») absorbe les noms qu'il contient

const parMot = new Map(), parDebut = new Map(), brutes = [];
function enregistrer(e, brut, { auto = false } = {}) {
  let forme = brut, exclue = false, partagee = false, exacte = false;
  if (forme.startsWith('!')) { exclue = true; forme = forme.slice(1); }
  if (forme.startsWith('~')) { partagee = true; forme = forme.slice(1); }
  if (forme.startsWith('=')) { exacte = true; forme = forme.slice(1); }
  const regle = { e, exclue, partagee, auto, forme };
  if (/[«»(]|\*[^\s,]+\*/.test(forme)) { regle.texte = plier(forme).replace(/[’]/g, "'"); brutes.push(regle); return; }
  regle.jetons = forme.split(/[\s'’-]+/).filter(Boolean).map((j) => ({ mot: plier(j.replace(/\*$/, '')), debut: j.endsWith('*'), maj: majuscule(j), exact: exacte ? j : '' }));
  const [t] = regle.jetons, table = t.debut ? parDebut : parMot, cle = t.debut ? t.mot.slice(0, 4) : t.mot;
  if (t.debut && t.mot.length < 4) throw new Error(`etiquettes.txt : « ${brut} » (${e.id}) : il faut au moins quatre lettres avant « * ».`);
  if (!table.has(cle)) table.set(cle, []);
  table.get(cle).push(regle);
}

function preparer() {
  // Une forme automatique portée par deux fiches (« Kaelen ») ne désigne personne : il faut l'écrire dans etiquettes.txt, avec « ~ ».
  const porteurs = new Map();
  for (const e of VOCABULAIRE.values()) for (const f of e.automatiques || []) porteurs.set(plier(f), (porteurs.get(plier(f)) || new Set()).add(e.famille + (e.famille === 'personnage' ? e.cle : '')));
  for (const e of VOCABULAIRE.values()) {
    for (const f of e.automatiques || []) if (porteurs.get(plier(f)).size === 1 && !e.formes.includes('!' + f)) enregistrer(e, f, { auto: true });
    for (const f of e.formes) enregistrer(e, f);
  }
}

// Renvoie les mentions : [{ e, debut, fin, partagee }], dans l'ordre du texte.
export function reperer(texte) {
  const mots = [...texte.matchAll(MOT)].map((m) => ({ d: m.index, f: m.index + m[0].length, brut: m[0], mot: plier(m[0]), maj: majuscule(m[0]) }));
  const trouvees = [], exclues = [];
  const essayer = (r, i) => {
    for (let k = 0; k < r.jetons.length; k++) {
      const j = r.jetons[k], m = mots[i + k];
      if (!m || (j.maj && !m.maj) || (j.exact && m.brut !== j.exact) || (j.debut ? !m.mot.startsWith(j.mot) : m.mot !== j.mot)) return 0;
      if (k && !/^[\s'’\u2011-]{1,3}$/.test(texte.slice(mots[i + k - 1].f, m.d))) return 0;
    }
    return r.jetons.length;
  };
  let absorbe = 0;
  for (let i = 0; i < mots.length; i++) {
    const candidats = [...(parMot.get(mots[i].mot) || []), ...(parDebut.get(mots[i].mot.slice(0, 4)) || [])];
    let long = 0;
    const ici = [];
    for (const r of candidats) {
      const l = essayer(r, i);
      if (!l) continue;
      if (r.exclue) { exclues.push({ id: r.e.id, debut: mots[i].d, fin: mots[i + l - 1].f }); continue; }
      if (PROPRES.has(r.e.famille)) { if (i < absorbe) continue; long = Math.max(long, l); }
      ici.push({ r, l });
    }
    for (const { r, l } of ici) {
      if (PROPRES.has(r.e.famille) && l < long) continue;
      trouvees.push({ e: r.e, debut: mots[i].d, fin: mots[i + l - 1].f, partagee: r.partagee });
    }
    if (long > 1) absorbe = Math.max(absorbe, i + long);
  }
  if (brutes.length) {
    // Lettre à lettre, pour que les positions restent celles du texte.
    const t = [...texte].map((c) => { const p = plier(c); return p.length === c.length ? p : c; }).join('').replace(/’/g, "'").replace(/[\u00A0\u202F]/g, ' ');
    for (const r of brutes) {
      for (let p = t.indexOf(r.texte); p >= 0; p = t.indexOf(r.texte, p + r.texte.length)) {
        if (r.exclue) exclues.push({ id: r.e.id, debut: p, fin: p + r.texte.length });
        else trouvees.push({ e: r.e, debut: p, fin: p + r.texte.length, partagee: r.partagee });
      }
    }
  }
  return trouvees.filter((t) => !exclues.some((x) => x.id === t.e.id && x.debut <= t.debut && x.fin >= t.fin)).sort((a, b) => a.debut - b.debut);
}

lireVocabulaire();
preparer();

// ---------------------------------------------------------------- passages

const texteMarkdown = (s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1')
  .replace(/<[^>]+>/g, '').replace(/\*\*([^*]+?)\*\*/g, '$1').replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1$2').replace(/`/g, '')
  .replace(/\{@[^}]*\}/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const texteHtml = (s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1').trim();
const posees = (s) => [...s.matchAll(POSEES)].flatMap((m) => listeEtiquettes(m[1]));

// Chronologie : l'ancre d'une entrée vient de sa date, « 1373 », « 20 Ches » -> d-1373-20-ches
const dateFrise = (li) => { const [, an = '', petit = ''] = li.match(/<div class="frise__an">([^<]*)(?:<small>([\s\S]*?)<\/small>)?/) || []; return [texteHtml(an), texteHtml(petit)]; };
function ancreFrise([an, petit], pris) {
  const base = `d-${slug(`${an} ${petit}`)}`;
  let id = base, n = 2;
  while (pris.has(id)) id = `${base}-${n++}`;
  pris.add(id);
  return id;
}
// Pose ces mêmes ancres sur la page générée.
export function ancrerFrise(html) {
  const pris = new Set();
  return html.replace(/<ol class="frise"[\s\S]*?<\/ol>/g, (ol) => ol.replace(/<li\b([^>]*)>([\s\S]*?)<\/li>/g, (tout, attributs, corps) =>
    (/\sid="/.test(attributs) ? tout : `<li id="${ancreFrise(dateFrise(corps), pris)}"${attributs}>${corps}</li>`)));
}

// Découpe un fichier de contenu en passages.
export function decouper(chemin, { genre, page, url }) {
  const brut = lire(chemin);
  const meta = {};
  let debut = 0;
  const lignes = brut.split('\n');
  if (lignes[0] === '---') {
    const fin = lignes.indexOf('---', 1);
    for (const l of lignes.slice(1, fin)) { const i = l.indexOf(':'); if (i > 0) meta[l.slice(0, i).trim()] = l.slice(i + 1).trim(); }
    debut = fin + 1;
  }
  page = page || meta.titre || basename(chemin);
  const toute = listeEtiquettes(meta['étiquettes']);
  const passages = [];
  const etat = { titres: [], ancre: '', section: '', pris: new Set(), encadres: [] };
  const ajouter = (ligne, texte, plus = {}) => {
    if (!texte) return;
    passages.push({ genre, page, url: url + (plus.ancre || etat.ancre ? '#' + (plus.ancre || etat.ancre) : ''), fichier: `src/contenu/${chemin.replace(/\\/g, '/')}`, ligne: ligne + 1,
      section: plus.section || etat.section, titre: plus.section ? '' : etat.section, encadre: etat.encadres.filter((e) => /vision|hors-jeu|note/.test(e)).pop() || '', texte,
      manuel: [...etat.titres.flatMap((t) => t.manuel), ...(plus.manuel || [])], pageEntiere: toute });
  };
  // Une ligne qui n'a qu'une étiquette vaut pour toute la section où elle se trouve.
  const poserSection = (ids) => { const t = etat.titres[etat.titres.length - 1]; if (t) t.manuel.push(...ids); else toute.push(...ids); };
  const titre = (niveau, id, texte) => {
    while (etat.titres.length && etat.titres[etat.titres.length - 1].niveau >= niveau) etat.titres.pop();
    etat.titres.push({ niveau, id, texte, manuel: [] });
    etat.section = texte; etat.ancre = id;
  };

  if (chemin.endsWith('.html')) decouperHtml(lignes.slice(debut).join('\n'), debut, { ajouter, titre, poserSection, etat });
  else decouperMarkdown(lignes, debut, { ajouter, titre, poserSection, etat, personnages: /personnages\.md$/.test(chemin) });
  return { meta, passages };
}

function decouperMarkdown(lignes, i, { ajouter, titre, poserSection, etat, personnages }) {
  const vide = (l) => !l || !l.trim();
  const unique = (base) => { let id = base, n = 2; while (etat.pris.has(id)) id = `${base}-${n++}`; etat.pris.add(id); return id; };
  // Une séance : « ::: essentiel », puis le reste, que la page range sous « Déroulé complet »
  const partie = (texte, id) => { etat.titres = []; etat.section = texte; etat.ancre = id; };
  while (i < lignes.length) {
    const l = lignes[i];
    if (vide(l)) { i++; continue; }
    let m;
    if (/^\s*<!--/.test(l) && !texteMarkdown(l)) { const p = posees(l); if (p.length) poserSection(p); i++; continue; }
    if ((m = l.match(/^:::\s*([\w-]+)/))) { etat.encadres.push(m[1]); if (m[1] === 'essentiel') partie('L’essentiel', 'l-essentiel'); i++; continue; }
    if (/^:::\s*$/.test(l)) { if (etat.encadres.pop() === 'essentiel') partie('Déroulé complet', 'deroule'); i++; continue; }
    if (/^<[a-zA-Z!\/]/.test(l)) {
      const debut = i, bloc = [];
      while (i < lignes.length && !vide(lignes[i])) bloc.push(lignes[i++]);
      decouperHtml(bloc.join('\n'), debut, { ajouter, titre, poserSection, etat });
      continue;
    }
    if ((m = l.match(/^(#{1,4})\s+(.*)$/))) {
      const t = m[2].replace(/\s*\{@[^}]*\}\s*/g, ' ').replace(/[ \t]*<!--[\s\S]*?-->/g, '').trim();
      titre(m[1].length, unique(slug(t)), texteMarkdown(t));
      const p = posees(l); if (p.length) poserSection(p);
      i++; continue;
    }
    if (/^(---|\*\*\*)\s*$/.test(l)) { i++; continue; }
    if (l.startsWith('|') && lignes[i + 1] && /^\|[\s:|-]+\|\s*$/.test(lignes[i + 1])) {
      const fiches = personnages && cellules(l)[0] === 'Nom';
      i += 2;
      while (i < lignes.length && lignes[i].startsWith('|')) {
        const c = cellules(lignes[i]).map(texteMarkdown), manuel = posees(lignes[i]);
        if (fiches) ajouter(i, [c[0], c[1], c[2] && `Où il en est : ${c[2]}`].filter(Boolean).join('. ').replace(/\.\./g, '.'), { ancre: `p-${slug(c[0])}`, section: c[0], manuel });
        else ajouter(i, c.filter(Boolean).join(' · '), { manuel });
        i++;
      }
      continue;
    }
    const puce = /^(?:[-*]|\d+\.)\s+(.*)$/;
    if (puce.test(l)) {
      while (i < lignes.length) {
        if (vide(lignes[i])) { let j = i; while (j < lignes.length && vide(lignes[j])) j++; if (j < lignes.length && puce.test(lignes[j])) { i = j; continue; } break; }
        const mm = lignes[i].match(puce);
        if (!mm) { if (/^(#{1,4}\s|:::|\||>|<)/.test(lignes[i])) break; i++; continue; }
        const debut = i, morceaux = [mm[1]];
        i++;
        while (i < lignes.length && !vide(lignes[i]) && !puce.test(lignes[i]) && !/^(#{1,4}\s|:::|\||>|<)/.test(lignes[i])) morceaux.push(lignes[i++].trim());
        const t = morceaux.join(' ');
        ajouter(debut, texteMarkdown(t.replace(/^\[[ xX]\]\s/, '')), { manuel: posees(t) });
      }
      continue;
    }
    const debut = i, para = [];
    if (l.startsWith('>')) { while (i < lignes.length && lignes[i].startsWith('>')) para.push(lignes[i++].replace(/^>\s?/, '')); }
    else while (i < lignes.length && !vide(lignes[i]) && !/^(#{1,4}\s|:::|[-*]\s|\d+\.\s|\||>|---\s*$)/.test(lignes[i])) para.push(lignes[i++].trim());
    if (!para.length) { i++; continue; }
    ajouter(debut, texteMarkdown(para.join(' ')), { manuel: posees(para.join(' ')) });
  }
}

const COUPE = /^<\/?(p|li|tr|h[1-6]|dt|dd|div|section|aside|figure|figcaption|summary|details|blockquote|table|thead|tbody|ol|ul|dl|nav|br|hr)\b/i;
function decouperHtml(html, premiere, { ajouter, titre, poserSection, etat }) {
  let tampon = '', depuis = 0, fin = 0, liId = '', liTitre = '', source = '', dansTitre = null, saut = null;
  const ligneDe = (pos) => premiere + (html.slice(0, pos).match(/\n/g) || []).length;
  const vider = (pos) => {
    const t = texteHtml(tampon), manuel = posees(tampon);
    const seule = manuel.length && !t;
    if (seule) poserSection(manuel);
    else if (t) ajouter(ligneDe(depuis), (source ? `${source} : ` : '') + t, { manuel, ...(liId ? { ancre: liId, section: liTitre || etat.section } : {}) });
    tampon = ''; depuis = pos;
  };
  // Chronologie : chaque <li> de la frise est un passage, avec sa date pour titre.
  const entreesFrise = (de, a) => {
    for (const m of html.slice(de, a).matchAll(/<li\b([^>]*)>([\s\S]*?)<\/li>/g)) {
      const corps = texteHtml(m[2].replace(/<div class="frise__an">[\s\S]*?<\/div>/, '').replace(/<p class="frise__source">[\s\S]*?<\/p>/g, ''));
      const date = dateFrise(m[2]), propre = (m[1].match(/\sid="([^"]+)"/) || [])[1];
      ajouter(ligneDe(de + m.index), corps, { ancre: propre || ancreFrise(date, etat.pris), section: date.reverse().filter(Boolean).join(' '), manuel: posees(m[2]) });
    }
  };
  for (const m of html.matchAll(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g)) {
    const t = m[0];
    if (m.index < fin) continue;
    if (t.startsWith('<!--')) { tampon += t; continue; }
    if (!t.startsWith('<')) { if (dansTitre) dansTitre.texte += t; else if (!saut) { if (!texteHtml(tampon)) depuis = m.index + (t.length - t.trimStart().length); tampon += t; } continue; }
    if (saut) { if (new RegExp(`^</${saut}`, 'i').test(t)) saut = null; continue; }
    if (/^<(script|style|svg|button|label)\b/i.test(t) && !t.endsWith('/>')) { saut = t.match(/^<([a-z]+)/i)[1]; continue; }
    if (/^<span class="(lieu__liens|lieu__approx|lieu__vo)"/.test(t)) { saut = 'span'; continue; }
    let h;
    if ((h = t.match(/^<h([1-6])\b[^>]*?(?:\sid="([^"]+)")?[^>]*>/i))) { vider(m.index); dansTitre = { niveau: +h[1], id: h[2] || '', texte: '' }; continue; }
    if (/^<\/h[1-6]/i.test(t)) { if (dansTitre) { titre(dansTitre.niveau, dansTitre.id || etat.ancre, texteHtml(dansTitre.texte)); dansTitre = null; source = ''; liId = ''; liTitre = ''; } depuis = m.index + t.length; continue; }
    if (dansTitre) continue;
    if (/^<ol class="frise"/i.test(t)) { vider(m.index); fin = html.indexOf('</ol>', m.index); entreesFrise(m.index, fin); continue; }
    if (/^<span class="recoupement__source"/.test(t)) { tampon = ''; source = '…'; continue; }
    if (source === '…' && /^<\/span/.test(t)) { source = texteHtml(tampon); tampon = ''; continue; }
    if (/^<\/div/i.test(t) || /^<p class="recoupement__lecture"/.test(t)) { if (source !== '…') { vider(m.index); source = ''; } continue; }
    const li = t.match(/^<li\b[^>]*\sid="([^"]+)"/i);
    if (li) { vider(m.index); liId = li[1]; liTitre = texteHtml((html.slice(m.index).match(/<b class="lieu__nom">([\s\S]*?)<\/b>/) || [, ''])[1]); continue; }
    if (/^<\/li/i.test(t)) { vider(m.index); liId = ''; liTitre = ''; continue; }
    if (/^<\/b/i.test(t) && liId) { tampon += ' : '; continue; }
    if (/^<\/(td|th)/i.test(t)) { tampon += ' · '; continue; }
    if (COUPE.test(t)) { vider(m.index); continue; }
    tampon += t;
  }
  vider(html.length);
}

// ---------------------------------------------------------------- tout le site

const PAGES = {   // pages de référence, dans l'ordre où un dossier les montre
  'prochaine-seance.md': 'suite', 'chez-malakar.md': 'suite', 'recoupements.html': 'recoupement', 'personnages.md': 'fiche', 'carte.html': 'carte', 'chronologie.html': 'chronologie',
  'isidoro.md': 'heros', 'progression.html': 'heros', 'regles.md': 'regle', 'lames-de-tymora.md': 'heros', 'operation-kzelter.md': 'archive', 'archives.md': 'archive',
};
export const GENRES = {
  suite: 'La suite', recoupement: 'Recoupements', seance: 'Séances', journal: 'Journal d’Isidoro', document: 'Documents', fiche: 'Personnages', carte: 'Carte et lieux',
  chronologie: 'Chronologie', heros: 'Les héros', regle: 'Règles', archive: 'Archives', roman: 'Romans', objet: 'Objets', sort: 'Sorts',
};

export function lirePassages({ romans = true } = {}) {
  const tous = [];
  const prendre = (chemin, options) => {
    const { meta, passages: lus } = decouper(chemin, options);
    // Au bas d'une fiche de roman, « Noms et chapitres » est une liste : la page Romans et l'index des noms s'en chargent.
    const passages = options.genre === 'roman' ? lus.filter((p) => !p.url.endsWith('#noms-et-chapitres')) : lus;
    for (const p of passages) { p.ordre = +meta.ordre || 0; etiqueter(p); }
    tous.push(...passages);
  };
  const dossier = (d, genre) => readdirSync(join(CONTENU, d)).filter((f) => f.endsWith('.md')).sort().forEach((f) => prendre(`${d}/${f}`, { genre, url: `${d}/${basename(f, '.md')}.html` }));
  for (const [f, genre] of Object.entries(PAGES)) if (existsSync(join(CONTENU, 'pages', f))) prendre(`pages/${f}`, { genre, url: f.replace(/\.(md|html)$/, '.html') });
  dossier('seances', 'seance'); dossier('journal', 'journal'); dossier('documents', 'document');
  if (romans) dossier('bibliotheque', 'roman');
  return tous;
}

// Pose sur un passage ses étiquettes : id -> { e, debut, fin } si le nom est dans le texte ; { e, titre } s'il n'est que dans
// le titre de sa section ; { e, main } si elle est posée à la main ; { e, page } si elle vaut pour toute la page.
export function etiqueter(p) {
  const ids = new Map();
  for (const m of reperer(p.texte)) if (!ids.has(m.e.id)) ids.set(m.e.id, m);
  for (const m of p.titre ? reperer(p.titre) : []) if (!ids.has(m.e.id)) ids.set(m.e.id, { e: m.e, debut: 0, fin: 0, titre: true, partagee: m.partagee });
  // Une fiche, un lieu : le passage parle d'abord de son titre.
  const propre = p.genre === 'fiche' || p.genre === 'carte' ? [...VOCABULAIRE.values()].find((e) => e.ancre === p.url) : null;
  if (propre) ids.set(propre.id, { e: propre, debut: 0, fin: 0, titre: true });
  const poser = (liste, sorte) => {
    for (const id of liste) {
      const retire = id.startsWith('-'), e = trouverEtiquette(retire ? id.slice(1) : id, `${p.fichier}:${p.ligne}`);
      if (retire) ids.delete(e.id); else if (!ids.has(e.id)) ids.set(e.id, { e, debut: 0, fin: 0, [sorte]: true });
    }
  };
  poser(p.manuel, 'main'); poser(p.pageEntiere, 'page');
  p.etiquettes = ids;
  return p;
}

// Index des noms des romans (pages/bibliotheque-noms-*.md) : nom -> [{ livre, chapitres }]
export function lireNomsRomans() {
  const noms = new Map();
  for (const f of readdirSync(join(CONTENU, 'pages')).filter((f) => /^bibliotheque-noms-.*\.md$/.test(f)).sort()) {
    lire('pages', f).split('\n').forEach((l) => {
      const m = l.match(/^- \*\*([^*]+)\*\*\s*:\s*(.*)$/);
      if (!m) return;
      const livres = [...m[2].matchAll(/\[n°\s*(\d+)\]\(([^)]+)\)\s*(?:ch\.\s*([^;]+))?/g)].map((x) => ({ n: +x[1], lien: x[2], chapitres: (x[3] || '').trim().replace(/[;,]\s*$/, '') }));
      noms.set(m[1].trim(), { livres, page: f.replace(/\.md$/, '.html') });
    });
  }
  return noms;
}
