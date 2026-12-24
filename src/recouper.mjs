// Recoupe tout ce que le site sait d'un nom, d'une étiquette ou d'un mot : ses liens (src/contenu/relations.txt), chaque
// passage, avec son fichier et sa ligne, puis où les livres officiels en parlent (src/contenu/regles-index.txt), les
// objets et les sorts du catalogue, et les romans.
//
//   node src/recouper.mjs malakar                     tout ce qui parle de Malakar
//   node src/recouper.mjs alcatar talos               ce qui lie les deux, directement ou par d'autres, et les passages qui en parlent
//   node src/recouper.mjs alcatar talos --section     les sections où les deux apparaissent, même dans deux passages
//   node src/recouper.mjs alcatar -isidoro            Alcatar, sans les passages où l'on parle d'Isidoro
//   node src/recouper.mjs intrigue:phylacteres        une étiquette précise (voir src/contenu/etiquettes.txt)
//   node src/recouper.mjs "pleine lune"               des mots, si aucune étiquette ne porte ce nom
//   node src/recouper.mjs mythallar --texte           force la recherche de mots
//
//   --genre seance,journal   seulement ces parties du site (suite, recoupement, fiche, carte, chronologie, seance,
//                            journal, document, heros, regle, archive, roman)
//   --romans                 ajoute les fiches des romans ; sans cette option, seuls leurs livres et chapitres sont cités
//   --avec                   ce qui revient le plus souvent à ses côtés, sans les passages
//   --tout                   passages en entier (sinon, un extrait autour du nom)
//   --liens                  adresses des pages au lieu des fichiers
//   --liste [famille]        les étiquettes d'une famille, avec leur nombre de passages
//   --sans-etiquette         les passages qui n'ont aucune étiquette, pour en poser à la main
//   --regles                 cherche seulement dans l'index des règles, en français ou en anglais : --regles turn undead
//   --catalogue              cherche seulement dans les objets et les sorts, et les donne tous :
//                            node src/recouper.mjs --catalogue ecole:illusion discretion

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FAMILLES, GENRES, VOCABULAIRE, lireNomsRomans, lirePassages, reperer } from './etiquettes.mjs';
import { chemin, lireRelations, voisins } from './relations.mjs';
import { lireRegles, ouLire } from './regles-index.mjs';
import { sansAccents, slug } from './outils.mjs';

const SITE = 'https://antotilm.github.io/campagne-isidoro/';
const args = process.argv.slice(2), options = {}, demandes = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--genre') options.genre = String(args[++i] || '').split(',');
  else if (a === '--liste') options.liste = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : '*';
  else if (a.startsWith('--')) options[a.slice(2)] = true;
  else demandes.push(a);
}
const plier = (s) => sansAccents(s).replace(/œ/g, 'oe').replace(/[’]/g, "'").toLowerCase();
const imprimer = (...l) => console.log(l.join('\n'));

if (!demandes.length && !options.liste && !options['sans-etiquette']) {
  imprimer(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n\n')[0].replace(/^\/\/ ?/gm, ''));
  process.exit(0);
}

// ---------------------------------------------------------------- objets et sorts
// Chaque demande est une étiquette du catalogue (ecole:illusion, discretion) ou un mot du nom ou de l'effet. Ceux dont
// le nom est ce qu'on cherche viennent d'abord.
function chercherCatalogue(demandes) {
  const dossier = join(dirname(fileURLToPath(import.meta.url)), 'contenu', 'catalogue');
  const lire = (f) => { const [tete, ...l] = readFileSync(join(dossier, f), 'utf8').trimEnd().split('\n').map((x) => x.split('\t')); return l.map((x) => Object.fromEntries(tete.map((c, i) => [c, x[i] || '']))); };
  const { usages } = JSON.parse(readFileSync(join(dossier, 'reperes.json'), 'utf8'));
  const tout = [...lire('sorts.tsv'), ...lire('objets.tsv')];
  for (const x of tout) x.cles = new Set([...x.usages.split(',').map((u) => `usage:${u}`), ...(x.etiquettes || '').split(',')]);
  const cles = new Set(tout.flatMap((x) => [...x.cles]));
  const teste = demandes.map((d) => {
    const mot = plier(d), voulues = [...cles].filter((c) => c === mot || c.split(':')[1] === mot || (c.startsWith('usage:') && slug(usages[c.slice(6)] || '') === slug(d)));
    return { mot, nom: voulues.length ? voulues.join(' ou ') : `« ${d} »`, garde: (x) => voulues.some((v) => x.cles.has(v)) || plier(voulues.length ? x.nom : `${x.nom} ${x.effet}`).includes(mot) };
  });
  const rang = (x) => { const n = plier(x.nom); return teste.some((t) => n === t.mot) ? 0 : teste.some((t) => n.includes(t.mot)) ? 1 : 2; };
  return { nom: teste.map((t) => t.nom).join(' + '), trouves: tout.filter((x) => teste.every((t) => t.garde(x))).map((x) => [rang(x), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x) };
}
const ligneCatalogue = (x) => `  ${x.nom} (${x.niveaux || x.prix + (/\d$/.test(x.prix) ? ' po' : '')} ; ${x.livre} p. ${x.page}) : ${x.effet || '—'}  [${[...x.usages.split(','), ...(x.etiquettes || '').split(',')].filter(Boolean).join(', ')}]`;
if (options.catalogue) {
  const { nom, trouves } = chercherCatalogue(demandes);
  imprimer(`${nom} : ${trouves.length} objet(s) et sort(s)`, '', ...trouves.map(ligneCatalogue));
  process.exit(0);
}

// ---------------------------------------------------------------- index des règles
const ligneRegle = (x) => `  ${x.nom.replace(/\*/g, '')}${x.vo ? ` (${x.vo})` : ''} — ${x.rubrique.nature}, ${ouLire(x)}${x.bref ? ` : ${x.bref}` : ''}`;
if (options.regles) {
  const mots = demandes.flatMap((d) => plier(d).split(/[^a-z0-9]+/)).filter(Boolean);
  const l = lireRegles().lignes.filter((x) => { const t = ` ${plier([x.nom, x.vo, x.bref, x.mots, x.rubrique.titre, x.bloc.titre].join(' ')).replace(/[^a-z0-9]+/g, ' ')}`; return mots.every((m) => t.includes(` ${m}`)); });
  imprimer(`« ${demandes.join(' ')} » : ${l.length} ligne(s) de l'index des règles`, '', ...l.map(ligneRegle));
  process.exit(0);
}

const passages = lirePassages({ romans: !!options.romans }).filter((p) => !options.genre || options.genre.includes(p.genre));

// ---------------------------------------------------------------- listes
if (options.liste) {
  const compte = new Map();
  for (const p of passages) for (const id of p.etiquettes.keys()) compte.set(id, (compte.get(id) || 0) + 1);
  for (const [f, { titre }] of FAMILLES) {
    if (options.liste !== '*' && options.liste !== f) continue;
    imprimer(`\n${titre} (${f}:)`);
    for (const e of [...VOCABULAIRE.values()].filter((e) => e.famille === f).sort((a, b) => (compte.get(b.id) || 0) - (compte.get(a.id) || 0))) imprimer(`  ${String(compte.get(e.id) || 0).padStart(4)}  ${e.id.padEnd(42)} ${e.nom}`);
  }
  process.exit(0);
}
if (options['sans-etiquette']) {
  for (const p of passages) if (!p.etiquettes.size && p.texte.length > 40) imprimer(`${p.fichier}:${p.ligne}  [${p.section}]  ${p.texte}`);
  process.exit(0);
}

// ---------------------------------------------------------------- ce qu'on demande
// Un mot désigne une étiquette par sa clé (malakar), son nom (« Le convoi du phylactère ») ou une de ses formes
// (« père d'Isidoro ») ; sinon, on cherche le mot lui-même.
function comprendre(d) {
  const exclu = d.startsWith('-'), mot = exclu ? d.slice(1) : d, cle = slug(mot);
  let ids = [];
  if (!options.texte) {
    if (VOCABULAIRE.has(mot)) ids = [mot];
    else if (/^[a-z]+:/.test(mot)) ids = [...VOCABULAIRE.keys()].filter((k) => k.startsWith(mot));
    else {
      ids = [...VOCABULAIRE.values()].filter((e) => e.cle === cle || slug(e.nom) === cle).map((e) => e.id);
      if (!ids.length) ids = [...new Set(reperer(mot).filter((m) => m.fin - m.debut >= mot.trim().length - 3).map((m) => m.e.id))];
      if (!ids.length) ids = [...new Set(reperer(mot.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase())).filter((m) => m.fin - m.debut >= mot.trim().length - 3).map((m) => m.e.id))];
      if (!ids.length) ids = [...VOCABULAIRE.values()].filter((e) => e.cle.startsWith(cle + '-')).map((e) => e.id);
    }
  }
  // Une étiquette qui ne sert qu'au catalogue (usage:silence) ne marque aucun passage : là, c'est le mot qu'on cherche.
  const marque = ids.length && passages.some((p) => ids.some((id) => p.etiquettes.has(id)));
  if (marque) return { exclu, mot, ids, nom: ids.join(' ou '), garde: (p) => ids.some((id) => p.etiquettes.has(id)), ou: (p) => { const m = ids.map((id) => p.etiquettes.get(id)).find((x) => x && x.fin); return m ? [m.debut, m.fin] : null; } };
  const cherche = plier(mot.replace(/^[a-z]+:/, ''));
  return { exclu, mot, ids, nom: `${ids.length ? `${ids.join(' ou ')}, ou le mot ` : ''}« ${mot.replace(/^[a-z]+:/, '')} »`, garde: (p) => plier(p.texte).includes(cherche) || plier(p.section).includes(cherche), ou: (p) => { const i = plier(p.texte).indexOf(cherche); return i < 0 ? null : [i, i + cherche.length]; } };
}
const criteres = demandes.map(comprendre), voulus = criteres.filter((c) => !c.exclu), exclus = criteres.filter((c) => c.exclu);
let trouves;
if (options.section) {
  const sections = new Map();
  for (const p of passages) { if (!sections.has(p.url)) sections.set(p.url, []); sections.get(p.url).push(p); }
  trouves = [...sections.values()].filter((s) => voulus.every((c) => s.some(c.garde)) && !exclus.some((c) => s.some(c.garde))).flatMap((s) => s.filter((p) => voulus.some((c) => c.garde(p))));
} else trouves = passages.filter((p) => voulus.every((c) => c.garde(p)) && !exclus.some((c) => c.garde(p)));

const nombre = trouves.length, sections = new Set(trouves.map((p) => p.url)).size;
imprimer(`${criteres.map((c) => (c.exclu ? 'sans ' : '') + c.nom).join(' + ')} : ${nombre} passage(s) dans ${sections} section(s)`);
for (const id of [...new Set(voulus.flatMap((c) => c.ids))].slice(0, 4)) {
  const e = VOCABULAIRE.get(id);
  imprimer(`  ${e.id} — ${e.nom}${e.phrase ? ` : ${e.phrase}` : ''}${e.voir.length ? `  (voir aussi ${e.voir.join(', ')})` : ''}`);
}

// ---------------------------------------------------------------- les liens
{
  const R = lireRelations(), noms = voulus.filter((c) => c.ids.length).map((c) => c.ids), doute = (l) => (l.suppose ? ' (?)' : '');
  const precision = (l) => [l.note, l.source && (options.liens ? SITE : '') + l.source].filter(Boolean).join(' ; ');
  const entreParentheses = (t) => (t ? ` (${t})` : '');
  if (noms.length === 1) for (const id of noms[0].slice(0, 4)) {
    const rangs = new Map();
    for (const v of voisins(R, id)) { if (!rangs.has(v.titre)) rangs.set(v.titre, []); rangs.get(v.titre).push(`${v.autre.nom}${doute(v)}${entreParentheses(precision(v))}`); }
    if (rangs.size) imprimer('', `== Liens de ${VOCABULAIRE.get(id).nom}`, ...[...rangs].map(([titre, l]) => `  ${titre} : ${l.join(', ')}`));
  }
  if (noms.length > 1) {
    const paires = noms.flatMap((a, i) => noms.slice(i + 1).flatMap((b) => a.slice(0, 3).flatMap((x) => b.slice(0, 3).map((y) => [x, y])))).filter(([x, y]) => x !== y);
    const directs = paires.flatMap(([x, y]) => voisins(R, x).filter((v) => v.autre.id === y).map((v) => `  ${VOCABULAIRE.get(x).nom} — ${v.dit}${doute(v)} — ${v.autre.nom}${entreParentheses(precision(v))}`));
    const detour = directs.length || paires.length !== 1 ? [] : chemin(R, ...paires[0]).map((v) => `  ${v.de.nom} — ${v.dit}${doute(v)} — ${v.autre.nom}${entreParentheses(precision(v))}`);
    if (directs.length) imprimer('', '== Ce qui les lie', ...directs);
    else if (detour.length) imprimer('', '== De l’un à l’autre (aucun lien direct)', ...detour);
  }
}

// ---------------------------------------------------------------- à ses côtés
const cotes = new Map();
for (const p of trouves) for (const [id] of p.etiquettes) if (!voulus.some((c) => c.ids.includes(id))) cotes.set(id, (cotes.get(id) || 0) + 1);
const premiers = [...cotes].sort((a, b) => b[1] - a[1]).slice(0, options.avec ? 60 : 12);
if (premiers.length) imprimer('', `== Le plus souvent avec : ${premiers.map(([id, n]) => `${id} (${n})`).join(', ')}`);
if (options.avec) process.exit(0);

// ---------------------------------------------------------------- les passages
const largeur = 320;
function extrait(p) {
  if (options.tout || p.texte.length <= largeur) return p.texte;
  const ou = voulus.map((c) => c.ou(p)).filter(Boolean).sort((a, b) => a[0] - b[0])[0] || [0, 0];
  let d = Math.max(0, ou[0] - 110), f = Math.min(p.texte.length, d + largeur);
  if (d) d = p.texte.indexOf(' ', d) + 1;
  if (f < p.texte.length) f = p.texte.lastIndexOf(' ', f);
  return (d ? '… ' : '') + p.texte.slice(d, f) + (f < p.texte.length ? ' …' : '');
}
for (const [genre, titre] of Object.entries(GENRES)) {
  const l = trouves.filter((p) => p.genre === genre);
  if (!l.length) continue;
  imprimer('', `== ${titre} (${l.length})`);
  let avant = '';
  for (const p of l) {
    const ou = options.liens ? SITE + p.url : `${p.fichier}:${p.ligne}`, tete = `${p.page}${p.section && p.section !== p.page ? ` › ${p.section}` : ''}`;
    if (tete !== avant) imprimer(`${tete}`);
    avant = tete;
    imprimer(`  ${ou}${p.encadre ? `  (${p.encadre})` : ''}  ${extrait(p)}`);
  }
}

// ---------------------------------------------------------------- dans les livres officiels
if (!options.genre) {
  const l = lireRegles().lignes.filter((x) => voulus.every((c) => (c.ids.length && x.etiquettes.some((e) => c.ids.includes(e.id))) || (!c.ids.length && plier(`${x.nom} ${x.vo} ${x.bref}`).includes(plier(c.mot)))));
  if (l.length) imprimer('', `== Dans les livres officiels (${l.length})`, ...l.slice(0, 25).map(ligneRegle), ...(l.length > 25 ? [`  … et ${l.length - 25} autres`] : []));
}

// ---------------------------------------------------------------- dans les objets et les sorts
if (!options.genre && voulus.length) {
  const { trouves: l } = chercherCatalogue(voulus.map((c) => c.mot));
  if (l.length) imprimer('', `== Dans les objets et les sorts (${l.length}${l.length > 12 ? ' ; ajouter --catalogue pour les avoir tous' : ''})`, ...l.slice(0, 12).map(ligneCatalogue));
}

// ---------------------------------------------------------------- dans les romans : livres et chapitres, d'après l'index des noms
if (!options.romans && (!options.genre || options.genre.includes('roman'))) {
  const lignes = [];
  for (const [nom, { livres }] of lireNomsRomans()) {
    const court = nom.replace(/\s*\(.*$/, '');
    if (!voulus.some((c) => (c.ids.length ? reperer(court).some((m) => c.ids.includes(m.e.id) && !m.partagee && m.fin - m.debut >= court.length - 4) : plier(court).includes(plier(c.mot))))) continue;
    lignes.push(`  ${nom} : ${livres.map((l) => `n° ${l.n}${l.chapitres ? ` ch. ${l.chapitres}` : ''}`).join(' ; ')}`);
  }
  if (lignes.length) imprimer('', `== Dans les romans (${lignes.length} noms ; ajouter --romans pour lire les fiches)`, ...lignes.slice(0, 25), ...(lignes.length > 25 ? [`  … et ${lignes.length - 25} autres`] : []));
}
