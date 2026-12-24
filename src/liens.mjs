// Liens posés tout seuls dans les textes du site, et étiquettes en bas de page.
//
//   un personnage, un lieu              -> sa fiche (personnages.html, carte.html)
//   dieu, faction, créature, objet…     -> son dossier (dossiers/…)
//   *boule de feu*, un nom en italique  -> son entrée dans Objets et sorts
//   Métamagie divine, Disciple du Soleil -> sa ligne dans l'index des règles (dons et classes de prestige, avec leur majuscule)
//   16 Mirtul                           -> ce jour dans le calendrier (chronologie.html), si une autre page en parle
//
// Seule la première mention est liée (par page, par section ou par fiche). Les noms viennent de src/etiquettes.mjs : un mot
// trop courant (marqué « ~ » dans etiquettes.txt) compte pour les dossiers mais ne fait pas de lien.

import { FAMILLES, reperer } from './etiquettes.mjs';
import { FAMILLES_DOSSIERS, NOMS_DE_ROMAN, adresse, lienEtiquette, lireCatalogue } from './dossiers.mjs';
import { AN, adresseJour, lireDates, nomJour } from './calendrier.mjs';
import { adresseRegle, lireRegles } from './regles-index.mjs';
import { sansAccents } from './outils.mjs';

const SAUTER = /^<(a|h[1-6]|code|pre|script|style|summary|button|abbr|svg|label|title)\b|^<\w+ [^>]*class="(registre__(etiquette|aide)|fiche__label|frise__(an|source)|recoupement__source|provenance__titre|etiquettes|statut|surtitre|maintenant__date|a-jour|chapeau|lieu__(nom|vo|liens|approx))\b/i;
const JAMAIS = new Set(['personnage:isidoro']);                                    // il est partout
const PRIORITE = ['personnage', 'lieu', 'objet', 'divinite', 'faction', 'creature', 'intrigue', 'catalogue', 'regle', 'index'];
// Fiche de roman, hors de sa section « Pour la campagne » : les personnages sont des homonymes, « l'abbaye » n'est pas la nôtre.
// On n'y lie que les noms propres de lieux, de dieux et de factions des Royaumes.
const DES_TABLES = new Set(['faction:lames-de-tymora', 'faction:coalition', 'faction:bridgestone', 'faction:elfes-de-qurth']);
const dansUnRoman = (e, texte) => NOMS_DE_ROMAN.has(e.id) || (['lieu', 'divinite', 'faction'].includes(e.famille) && !DES_TABLES.has(e.id) && /^\p{Lu}/u.test(texte));

// ---------------------------------------------------------------- objets et sorts

const cle = (s) => sansAccents(s).replace(/œ/g, 'oe').replace(/&nbsp;|[\u00A0\u202F]/g, ' ').replace(/[’'-]/g, ' ').toLowerCase().replace(/\s+/g, ' ').trim();
// Des noms du catalogue qui, écrits en clair dans une phrase, veulent le plus souvent dire autre chose
const COURANTS = new Set(['puits d ombre', 'absorption d energie', 'energie negative', 'flux d energie negative', 'fleches enflammees', 'liberte de mouvement', 'aura de lumiere', 'feu noir', 'vision dans le noir', 'arme magique',
  'resistance a la magie', 'explosion de force', 'tremblement de terre', 'raz de maree', 'volte face', 'petite harpe', 'mur de pierre', 'zone de silence']);
let noms = null;
const parDebut = new Map(), donsParDebut = new Map();   // premier mot -> noms de plusieurs mots, du plus long au plus court
function lireNoms(contenu) {
  noms = new Map();
  const rang = (x) => ({ MdJ: 0, GdM: 1 }[x.livre] ?? 2) + (x.sorte === 'sort' ? 0 : 0.5);
  for (const x of lireCatalogue(contenu).fiches) { const k = cle(x.nom); if (k.length > 3 && (!noms.has(k) || rang(x) < rang(noms.get(k)))) noms.set(k, x); }
  for (const [k, x] of noms) {
    const mots = k.split(' ');
    if (mots.length < 2 || k.length < 9 || COURANTS.has(k) || !/^[a-z ]+$/.test(k)) continue;
    if (!parDebut.has(mots[0])) parDebut.set(mots[0], []);
    parDebut.get(mots[0]).push({ mots, x });
  }
  // Dons et classes de prestige : les noms de plusieurs mots seulement (« Assassin », « Magie » veulent dire autre chose).
  for (const x of lireRegles().lignes) {
    if (!['don', 'classe de prestige'].includes(x.rubrique.nature)) continue;
    for (const nom of x.nom.replace(/\*|\s*\([^)]*\)/g, '').split(', ')) {
      const k = cle(nom), mots = k.split(' ');
      if (mots.length < 2 || noms.has(k) || !/^[a-z ]+$/.test(k)) continue;
      if (!donsParDebut.has(mots[0])) donsParDebut.set(mots[0], []);
      if (!donsParDebut.get(mots[0]).some((d) => d.x.nom === x.nom)) donsParDebut.get(mots[0]).push({ mots, x });
    }
  }
  for (const l of [...parDebut.values(), ...donsParDebut.values()]) l.sort((a, b) => b.mots.length - a.mots.length);
}
const objetNomme = (texte) => noms.get(cle(texte)) || noms.get(cle(texte).replace(/s\b/g, '')) || null;
// Les noms de plusieurs mots (« boule de feu ») se reconnaissent aussi dans une phrase.
function nomsDans(texte, table, majuscule = false) {
  const mots = [...texte.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({ d: m.index, f: m.index + m[0].length, mot: cle(m[0]) })), trouves = [];
  for (let i = 0; i < mots.length; i++) {
    if (majuscule && !/\p{Lu}/u.test(texte[mots[i].d])) continue;
    const n = (table.get(mots[i].mot) || table.get(mots[i].mot.replace(/s$/, '')) || []).find(({ mots: l }) => l.every((w, k) => mots[i + k] && (mots[i + k].mot === w || (k === 0 && mots[i].mot === w + 's')) && (!k || mots[i + k].d - mots[i + k - 1].f <= 3)));
    if (n) { trouves.push({ x: n.x, debut: mots[i].d, fin: mots[i + n.mots.length - 1].f }); i += n.mots.length - 1; }
  }
  return trouves;
}

// ---------------------------------------------------------------- liens dans un texte

export function creerLiens({ dossiers, contenu, calendrier }) {
  lireNoms(contenu);
  const utiles = new Set(), jours = new Set();   // adresses et jours liés : ils ont besoin d'un aperçu
  const cible = (e) => (['personnage', 'lieu'].includes(e.famille) && e.ancre ? e.ancre : dossiers.has(e.id) ? adresse(e) : e.ancre && e.famille === 'regle' ? e.ancre : '');

  // coupe : balises où l'on recommence à lier (une section, une fiche) ; sauf : identifiants à ne pas lier ;
  // page : adresse de la page, pour ne pas la lier à elle-même ; roman : fiche d'un roman.
  function lier(html, { r = '', coupe = null, sauf = new Set(), page = '', roman = false } = {}) {
    let faits = new Set(), pile = [], campagne = !roman, ici = '', an = AN, dates = [];   // an, dates : ce que dit le dernier titre
    const jourUtile = (d) => (d.an || an) === AN && calendrier.aSuivre(d.jours[0], page);
    const morceaux = html.split(/(<[^>]+>)/);
    return morceaux.map((m, i) => {
      if (m.startsWith('<')) {
        if (coupe && coupe.test(m)) faits = new Set();
        const id = m.match(/\sid="([^"]+)"/); if (id) ici = `${page}#${id[1]}`;
        if (roman && /^<h2\b/i.test(m)) campagne = /campagne/i.test(morceaux[i + 1] || '');
        const ferm = m.match(/^<\/([a-z0-9]+)/i);
        if (/^<h[1-6]\b/i.test(m)) { an = AN; dates = []; }
        // Une page de journal datée (« 20 de Ches 1373 CV ») renvoie à ce que les autres disent de ce jour.
        if (ferm && /^h[1-6]$/i.test(ferm[1]) && dates.length && !roman && jourUtile(dates[0])) {
          const jour = dates[0].jours[0];
          jours.add(jour); m = `<a class="ce-jour" href="${r}${adresseJour(jour)}" aria-label="${nomJour(jour)} ${AN} : ce que l’on sait de ce jour"></a>${m}`;
          dates = [];
        }
        if (ferm) { if (pile.length && pile[pile.length - 1] === ferm[1].toLowerCase()) pile.pop(); }
        else if (SAUTER.test(m) && !m.endsWith('/>')) pile.push(m.match(/^<([a-z0-9]+)/i)[1].toLowerCase());
        return m;
      }
      if (/^h[1-6]$/.test(pile[pile.length - 1] || '')) { an = +(m.match(/\b(1[23]\d\d)\b/) || [])[1] || an; if (page !== 'chronologie.html') dates.push(...lireDates(m)); }
      if (pile.length || !m.trim()) return m;
      // Un nom d'objet ou de sort, seul en italique ou en gras
      const avant = (morceaux[i - 1] || '').match(/^<(em|strong|b|i)>$/i);
      if (avant && new RegExp(`^</${avant[1]}>$`, 'i').test(morceaux[i + 1] || '')) {
        const x = objetNomme(m);
        if (x && (avant[1].toLowerCase() === 'em' || x.sorte === 'objet' || cle(m).length > 9)) {
          const href = `catalogue.html#fiche=${encodeURIComponent(x.id)}`;
          if (faits.has(href)) return m;
          faits.add(href); utiles.add(href);
          return `<a class="lien-fiche lien-objet" href="${r}${href}">${m}</a>`;
        }
      }
      const mentions = [...reperer(m).filter((t) => t.fin > t.debut).map((t) => ({ ...t, fin: t.debut + m.slice(t.debut, t.fin).replace(/\s*\($/, '').length })), ...(roman ? [] : nomsDans(m, parDebut).map((o) => ({ ...o, e: { id: o.x.id, famille: 'catalogue' }, href: `catalogue.html#fiche=${encodeURIComponent(o.x.id)}` }))),
        ...(roman ? [] : nomsDans(m, donsParDebut, true).map((o) => ({ ...o, e: { id: o.x.id, famille: 'index' }, href: adresseRegle(o.x) }))),
        ...(roman || page === 'chronologie.html' ? [] : lireDates(m).filter(jourUtile).map((d) => ({ ...d, jour: d.jours[0], e: { id: '', famille: 'jour' } })))]
        .sort((a, b) => a.debut - b.debut || (b.fin - b.debut) - (a.fin - a.debut) || PRIORITE.indexOf(a.e.famille) - PRIORITE.indexOf(b.e.famille));
      let c = 0, fin = 0, sortie = '';
      for (const t of mentions) {
        if (t.debut < fin) continue;
        fin = t.fin;
        const { e } = t;
        if (t.partagee || JAMAIS.has(e.id) || sauf.has(e.id) || (!campagne && !dansUnRoman(e, m.slice(t.debut, t.fin)))) continue;
        const href = t.href || (t.jour ? adresseJour(t.jour) : cible(e));
        if (!href || faits.has(href) || href === ici || href === page) continue;
        faits.add(href); if (t.jour) jours.add(t.jour); else utiles.add(href);
        sortie += m.slice(c, t.debut) + `<a class="lien-fiche${t.x ? ' lien-objet' : ''}" href="${r}${href}">${m.slice(t.debut, t.fin)}</a>`;
        c = t.fin;
      }
      return sortie + m.slice(c);
    }).join('');
  }

  // ---------------------------------------------------------------- « Pour recouper », en bas de page
  // Les dossiers de tout ce dont la page parle, du plus présent au moins présent.
  function pourRecouper(passages, { r = '', visibles = 12 } = {}) {
    const n = new Map(), noms = new Map();
    for (const p of passages) for (const [id, m] of p.etiquettes) {
      if (JAMAIS.has(id) || !dossiers.has(id)) continue;
      n.set(id, (n.get(id) || 0) + (m.page ? 0.01 : m.titre ? 0.5 : 1)); noms.set(id, m.e);
    }
    const tri = [...n].sort((a, b) => b[1] - a[1] || PRIORITE.indexOf(noms.get(a[0]).famille) - PRIORITE.indexOf(noms.get(b[0]).famille) || a[0].localeCompare(b[0])).map(([id]) => noms.get(id));
    if (!tri.length) return '';
    const puces = (l) => l.map((e) => lienEtiquette(e, dossiers, r)).join('');
    // Les plus présents d'abord, mais toujours les intrigues : c'est par elles qu'on recoupe le mieux.
    const devant = new Set([...tri.filter((e) => e.famille === 'intrigue').slice(0, 5), ...tri.filter((e) => e.famille !== 'intrigue')].slice(0, visibles));
    const tete = tri.filter((e) => devant.has(e)), suite = tri.filter((e) => !devant.has(e));
    const parFamille = FAMILLES_DOSSIERS.map((f) => [f, suite.filter((e) => e.famille === f).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))]).filter(([, l]) => l.length);
    return `<aside class="recouper sans-surlignage" aria-label="Pour recouper"><p class="recouper__titre">Pour recouper <span>les dossiers de ce dont parle cette page</span></p><p class="etiquettes">${puces(tete)}</p>` +
      (suite.length > 3 ? `<details class="extraits__suite"><summary>Voir les ${suite.length} autres</summary>${parFamille.map(([f, l]) => `<p class="recouper__famille">${FAMILLES.get(f).titre}</p><p class="etiquettes">${puces(l)}</p>`).join('')}</details>` : suite.length ? `<p class="etiquettes">${puces(suite)}</p>` : '') + `</aside>`;
  }
  return { lier, pourRecouper, utiles, jours };
}
