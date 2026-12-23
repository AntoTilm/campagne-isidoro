// Le calendrier de Harptos, pour l'année de la campagne : en tête de chronologie.html (assets/js/calendrier.js l'affiche).
//
//   lireDates(texte)   les dates d'un texte (« nuit du 24 au 25 Ches », « 14 de Flamerule 1366 CV »), avec leurs positions
//   creerCalendrier    ce que le site sait de chaque jour : la frise, les étapes prévues des trajets, les pages qui citent ce jour
//
// Un jour s'écrit « mois-jour » (5-16 : 16 Mirtul) ; les cinq jours de fête tombent après le trentième de leur mois (4-31 : Herbeverte).
// Rien n'est à remplir ici : voir src/contenu/calendrier.txt pour les échéances et les pleines lunes notées en jeu.

import { extrait } from './dossiers.mjs';
import { GENRES } from './etiquettes.mjs';
import { echapper, slug, typo } from './outils.mjs';

export const AN = 1373;
// Nom sur le site (VO), nom de la version française, nom usuel (Les Royaumes Oubliés, p. 77), fête qui suit le trentième jour
const MOIS = [
  ['Hammer', 'Martel', 'le Cœur d’hiver', 'Hiver fatal'], ['Alturiak', '', 'la Griffe du froid'], ['Ches', '', 'la Griffe du couchant'],
  ['Tarsakh', '', 'la Griffe des tempêtes', 'Herbeverte'], ['Mirtul', '', 'la Fonte'], ['Kythorn', '', 'le Temps des fleurs'],
  ['Flamerule', 'Flammerige', 'la Marée estivale', 'La Longue nuit'], ['Eleasias', 'Eléasis', 'le Haut-soleil'], ['Eleint', 'Eleinte', 'la Flétrissure', 'Les Grandes moissons'],
  ['Marpenoth', '', 'la Chute des feuilles'], ['Uktar', '', 'le Pourrissement', 'Fête de la lune'], ['Nightal', 'Nuiteuse', 'le Crépuscule'],
];
const FETES = {
  '1-31': 'Le milieu de l’hiver. Les nobles renouvellent ou concluent leurs alliances ; le peuple, lui, redoute les longs froids à venir.',
  '4-31': 'Le premier jour du printemps, jour de paix et de réjouissance : on distribue des fleurs, puis on les jette au sol en offrande.',
  '7-31': 'La nuit de l’été : musique, festins, amours qui se déclarent. Le mauvais temps y est un mauvais présage.',
  '9-31': 'L’arrivée de l’automne. On prend la route au lendemain, avant la boue et la neige.',
  '11-31': 'L’arrivée de l’hiver, et la fête des morts : on se souvient des ancêtres au coin du feu.',
};
const NUMERO = new Map(MOIS.flatMap(([a, b], i) => [a, b].filter(Boolean).map((n) => [slug(n), i + 1])));
NUMERO.set('eleasis', 8); NUMERO.set('elcinte', 9);

const jourDe = (m, j) => `${m}-${j}`;
const RANGS = MOIS.flatMap((x, i) => Array.from({ length: x[3] ? 31 : 30 }, (_, j) => jourDe(i + 1, j + 1)));   // les 365 jours, dans l'ordre
export const rang = (jour) => RANGS.indexOf(jour);
export const nomJour = (jour) => { const [m, j] = jour.split('-').map(Number); return j === 31 ? MOIS[m - 1][3] : `${j}${j === 1 ? 'er' : ''} ${MOIS[m - 1][0]}`; };
export const adresseJour = (jour) => `chronologie.html#jour=${slug(nomJour(jour))}`;

// ---------------------------------------------------------------- dates dans un texte

const NOMS = 'Hammer|Martel|Alturiak|Ches|Tarsakh|Mirtul|Kythorn|Flamerule|Flammerige|Eleasias|El[ée]asis|Eleinte?|Marpenoth|Uktar|Nightal|Nuiteuse';
const DATE = new RegExp(`(?<![\\d+])(?:(\\d{1,2})(?:er)?\\s*(?:–|-|au|et|à)\\s*)?(\\d{1,2})(?:er)?\\s+(?:de\\s+|d['’]\\s?)?(${NOMS})(?![\\p{L}])(?:\\s*,?\\s+(?:an\\s+)?(1\\d{3})(?!\\d)|,\\s+l['’]Année[^()]{0,60}\\((1\\d{3}) CV\\))?`, 'gu');
// -> [{ debut, fin, an (null s'il n'est pas dit), jours: ['3-24', '3-25'] }]
export function lireDates(texte) {
  const dates = [];
  for (const m of texte.matchAll(DATE)) {
    const mois = NUMERO.get(slug(m[3])), fin = +m[2], debut = m[1] ? +m[1] : fin;
    if (!fin || fin > 30 || !debut || debut > fin) continue;
    dates.push({ debut: m.index, fin: m.index + m[0].length, an: +(m[4] || m[5]) || null, jours: Array.from({ length: fin - debut + 1 }, (_, k) => jourDe(mois, debut + k)) });
  }
  return dates;
}
const anDe = (titre) => +(titre.match(/\b(1[23]\d\d)\b/) || [])[1] || null;

// ---------------------------------------------------------------- la frise

const brut = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1').trim();
// Chaque entrée de la frise dit ses jours au navigateur : data-an="1373" data-jours="3-15 3-18", ou data-mois="3" si le jour n'est pas connu.
const attributsDate = (li) => {
  const [, an = '', petit = ''] = li.match(/<div class="frise__an">([^<]*)(?:<small>([\s\S]*?)<\/small>)?/) || [];
  const annee = +(an.match(/^\s*(1\d{3})/) || [])[1];
  if (!annee) return null;
  const [d] = lireDates(brut(petit)), mois = d ? null : NUMERO.get((slug(petit).match(new RegExp(`(?:^|-)(${[...NUMERO.keys()].join('|')})(?:-|$)`)) || [])[1]);
  return d ? { an: annee, jours: d.jours, environ: /\(\?\)|vers|début/.test(petit) } : mois ? { an: annee, mois, environ: true } : null;
};
export const daterFrise = (html) => html.replace(/<li\b(?=[^>]*>\s*<div class="frise__an">)([^>]*)>([\s\S]*?)<\/li>/g, (tout, attributs, corps) => {
  const d = attributsDate(corps);
  if (d && d.an === AN && d.jours) corps = corps.replace(/<small>([\s\S]*?)<\/small>/, `<small><a href="#jour=${slug(nomJour(d.jours[0]))}">$1</a></small>`);
  return d ? `<li${attributs} data-an="${d.an}"${d.jours ? ` data-jours="${d.jours.join(' ')}"` : ` data-mois="${d.mois}"`}${d.environ ? ' data-environ' : ''}>${corps}</li>` : tout;
});

// ---------------------------------------------------------------- la lune

// Les Royaumes Oubliés, p. 228-229 : pleine à minuit le premier jour de 1372, puis tous les 30 jours et 10 h 30 ; 1372 a 366 jours.
const CYCLE = 30.4375;
function pleinesLunes() {
  const lunes = {};
  for (let t = CYCLE * 13 - 366; t < 365; t += CYCLE) {
    const h = Math.round((t % 1) * 48) / 2;
    lunes[RANGS[Math.floor(t)]] = `${Math.floor(h)} h${h % 1 ? ' 30' : ''}`;
  }
  return lunes;
}

// ---------------------------------------------------------------- tout le calendrier

const ORDRE = ['seance', 'journal', 'document', 'fiche', 'carte', 'recoupement', 'suite', 'heros', 'archive'];
export function creerCalendrier({ texte, frise, passages, trajets, maintenant }) {
  // src/contenu/calendrier.txt
  const notes = [];
  texte.replace(/\r/g, '').split('\n').forEach((ligne, i) => {
    const l = ligne.trim();
    if (!l || l.startsWith('#')) return;
    const c = l.split('|').map((x) => x.trim()), lune = c[0] === 'lune', [date, phrase = '', adresse = ''] = lune ? c.slice(1) : c;
    const jour = rang(slug(date)) >= 0 ? slug(date) : RANGS.find((r) => slug(nomJour(r)) === slug(date));
    if (!jour) throw new Error(`calendrier.txt, ligne ${i + 1} : date « ${date} » inconnue.`);
    notes.push([jour, lune ? 'lune' : 'echeance', typo(phrase), adresse]);
  });
  // Étapes à venir d'un trajet
  const prevus = trajets.flatMap((t) => t.etapes.filter((e) => e.prevu).map((e) => ({ t, e, d: lireDates(e.date)[0] })).filter((x) => x.d && (x.d.an || AN) === AN)
    .map(({ t, e, d }) => [d.jours[0], t.cle, typo(e.nom), typo(e.texte), `carte.html#trajet=${t.cle}/${e.n}`]));
  // Ce que dit la frise, pour la bulle d'une date
  const evenements = new Map();
  for (const m of frise.matchAll(/<li\b[^>]*>\s*(<div class="frise__an">[\s\S]*?)<\/li>/g)) {
    const d = attributsDate(m[1]);
    if (!d || d.an !== AN || !d.jours) continue;
    const phrase = brut((m[1].match(/<div class="frise__corps">\s*<p>([\s\S]*?)<\/p>/) || [])[1] || '');
    for (const j of d.jours) { if (!evenements.has(j)) evenements.set(j, []); evenements.get(j).push(phrase); }
  }
  // Les pages qui citent un jour : une fois par section
  const cites = new Map(), citer = (jour, p, m) => {
    if (!cites.has(jour)) cites.set(jour, new Map());
    if (!cites.get(jour).has(p.url)) cites.get(jour).set(p.url, { p, m });
  };
  for (const p of passages) {
    if (!ORDRE.includes(p.genre)) continue;
    const an = anDe(p.section);
    for (const d of p.section ? lireDates(p.section) : []) if ((d.an || an || AN) === AN) for (const j of d.jours) citer(j, p, { debut: 0, fin: 0 });
    for (const d of lireDates(p.texte)) if ((d.an || an || AN) === AN && d.jours.length <= 6) for (const j of d.jours) citer(j, p, d);
  }
  const parJour = {};
  for (const jour of RANGS) {
    if (!cites.has(jour)) continue;
    parJour[jour] = [...cites.get(jour).values()].sort((a, b) => ORDRE.indexOf(a.p.genre) - ORDRE.indexOf(b.p.genre))
      .map(({ p, m }) => [typo(echapper(p.page.replace(/\s—.*$/, ''))), typo(echapper(p.section || '')), p.url, extrait({ p, m }, 130), GENRES[p.genre]]);
  }
  const lunes = pleinesLunes(), enJeu = new Map(notes.filter((n) => n[1] === 'lune').map((n) => [n[0], n[2]]));
  const [aujourdhui] = lireDates(maintenant.jour || '');
  const donnees = {
    an: AN, mois: MOIS.map((m) => m.map((x) => x || '')), fetes: FETES, cycle: CYCLE, lunes, notes, prevus, cites: parJour,
    aujourdhui: aujourdhui ? aujourdhui.jours[0] : '', dit: typo(maintenant.date || ''),
  };
  // Une date ne se lie que si l'on apprend quelque chose de plus en la suivant.
  const pagesDe = (jour) => new Set([...(cites.has(jour) ? cites.get(jour).values() : [])].map(({ p }) => p.url.split('#')[0]));
  const aSuivre = (jour, page) => evenements.has(jour) || prevus.some((p) => p[0] === jour) || [...pagesDe(jour)].some((u) => u !== page);
  const apercu = (jour) => {
    const l = [...(evenements.get(jour) || []), ...prevus.filter((p) => p[0] === jour).map((p) => `Prévu : ${p[2]}. ${p[3].replace(/\[([^\]]*)\]\([^)]*\)|\*\*/g, '$1')}`)];
    const n = pagesDe(jour).size, court = (s, max) => (s.length <= max ? s : `${s.slice(0, s.lastIndexOf(' ', max))}…`);
    return { n: `${nomJour(jour)} ${AN}`, c: enJeu.has(jour) ? 'Nuit de pleine lune' : 'Ce jour-là', q: typo(l.map((s) => court(s, l.length > 1 ? 130 : 230)).join(' · ')), e: '', s: `${n} page${n > 1 ? 's' : ''} du site cite${n > 1 ? 'nt' : ''} ce jour` };
  };
  // « dans 12 jours », compté depuis la date de la dernière séance
  const ecart = (jour) => {
    const n = donnees.aujourdhui ? rang(jour) - rang(donnees.aujourdhui) : 0;
    return n ? `${n > 0 ? 'dans' : 'il y a'} ${Math.abs(n)} jour${Math.abs(n) > 1 ? 's' : ''}` : '';
  };
  return { donnees, aSuivre, apercu, ecart };
}
