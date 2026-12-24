// Ce que le navigateur charge pour chercher (loupe), croiser des noms (dossiers.html) et retrouver les signets :
//
//   assets/js/passages.js          la campagne, avec les objets et les sorts ; chargé au premier usage, gardé hors ligne
//   assets/js/passages-romans.js   les fiches des romans et l'index de leurs noms ; seulement si on les demande
//
// Les deux ont la même forme (les numéros renvoient au rang dans la liste d'au-dessus) :
//   etiquettes  [identifiant, nom, phrase, nombre d'endroits, fiche, 1 s'il a un dossier, formes, nom complet s'il est plus long]
//   pages       [titre, sorte de page, étiquettes de toute la page, numéro du roman]
//   sections    [adresse, page, titre, étiquettes du titre, mots-clés cachés]
//   passages    [section, texte, étiquettes]
//   relations   { sortes: [clé, ce qu'on dit de a à b, puis de b à a, 1 si elle vaut dans les deux sens, poids],
//                 liens: [sorte, a, b, précision, 1 si supposé, source] }   (la campagne seulement ; voir src/relations.mjs)
//   regles      [ancre dans index-regles.html, nom, nom anglais, nature, livres et pages, mots cachés, étiquettes]
//               (la campagne seulement ; voir src/regles-index.mjs)

import { FAMILLES, GENRES, VOCABULAIRE } from './etiquettes.mjs';
import { FAMILLES_DOSSIERS, formesLisibles, lireCatalogue, nomCourt } from './dossiers.mjs';
import { POIDS } from './relations.mjs';
import { lireRegles, ouLire } from './regles-index.mjs';
import { typo } from './outils.mjs';

const CAMPAGNE = /campagne/i;   // section d'une fiche de roman qui dit ce qu'on peut en tirer

// Sans le statut d'un fil (« en cours »), ni le nom d'une fiche ou d'un lieu, qui est déjà son titre
const textePropre = (p) => {
  const t = p.texte.replace(/^(en cours|ouvert|résolu)\s+/, '');
  const nom = (p.genre === 'fiche' || p.genre === 'carte') && [`${p.section}. `, `${p.section} : `].find((x) => t.startsWith(x));
  return nom ? t.slice(nom.length) : t;
};

function ranger(passages, numero, { etiquettes = () => true } = {}) {
  const pages = [], sections = [], textes = [], parPage = new Map(), parUrl = new Map();
  const page = (p) => {
    const cle = p.fichier;
    if (!parPage.has(cle)) { parPage.set(cle, pages.length); pages.push([typo(p.page), p.genre, [], ...(p.genre === 'roman' ? [p.ordre] : [])]); }
    return parPage.get(cle);
  };
  const section = (url, p, titre) => {
    if (!parUrl.has(url)) { parUrl.set(url, sections.length); sections.push([url, page(p), typo(titre || ''), [], '']); }
    return parUrl.get(url);
  };
  const ajouter = (liste, id) => { const n = numero(id); if (n >= 0 && !liste.includes(n)) liste.push(n); };
  for (const p of passages) {
    const s = section(p.url, p, p.section), ici = [];
    if (etiquettes(p)) for (const [id, m] of p.etiquettes) {
      if (m.page) ajouter(pages[sections[s][1]][2], id);
      else if (m.titre) ajouter(sections[s][3], id);
      else ajouter(ici, id);
    }
    textes.push([s, typo(textePropre(p)), ici]);
  }
  return { pages, sections, passages: textes, parUrl, section };
}

// Mots-clés cachés (src/contenu/mots-cles.txt) : ils s'attachent à la section qu'ils visent.
function poserMotsCles(range, motsCles, ancres, passages) {
  const parFichier = new Map(passages.map((p) => [p.url.split('#')[0], p]));
  const reste = [];
  for (const { u, mots } of motsCles) {
    const p = parFichier.get(u.split('#')[0]);
    if (!p) { reste.push(u); continue; }
    const s = range.sections[range.section(u, p, ancres.get(u) || '')];
    s[4] = [s[4], mots].filter(Boolean).join(', ');
  }
  return reste;
}

export function donneesNavigateur({ passages, dossiers, resumes, ancres, motsCles, synonymes, noms, contenu, relations }) {
  const campagne = passages.filter((p) => p.genre !== 'roman'), romans = passages.filter((p) => p.genre === 'roman');

  // Étiquettes citées au moins une fois, ou liées à une autre, dans l'ordre des familles
  const citees = new Set(passages.flatMap((p) => (p.genre === 'roman' && !CAMPAGNE.test(p.section) ? [] : [...p.etiquettes.keys()])));
  const etiquettes = FAMILLES_DOSSIERS.flatMap((f) => [...VOCABULAIRE.values()].filter((e) => e.famille === f && (citees.has(e.id) || relations.parNom.has(e.id))));
  const rang = new Map(etiquettes.map((e, i) => [e.id, i])), numero = (id) => (rang.has(id) ? rang.get(id) : -1);

  // Le résumé d'une séance, d'une entrée de journal ou d'un document répond pour la page entière.
  const premiers = new Map();
  for (const p of campagne) { const f = p.url.split('#')[0]; if (!premiers.has(f) && resumes.has(f)) premiers.set(f, { ...p, url: f, section: '', texte: resumes.get(f), etiquettes: new Map() }); }
  const tous = [...premiers.values(), ...campagne];
  const c = ranger(tous, numero);
  const absents = poserMotsCles(c, motsCles, ancres, tous);

  const { fiches } = lireCatalogue(contenu);
  const catalogue = fiches.map((x) => {
    const e = x.marques.map(numero).filter((n) => n >= 0);
    return [x.id, typo(x.nom), x.sorte === 'sort' ? x.niveaux : /^\d+$/.test(x.prix_po) ? `${typo(String(x.prix_po).replace(/\B(?=(\d{3})+$)/g, ' '))} po` : typo(x.prix), ...(e.length ? [e] : [])];
  });

  const regles = lireRegles().lignes.map((x) => {
    const e = x.etiquettes.map((y) => numero(y.id)).filter((n) => n >= 0);
    return [x.id, typo(x.nom.replace(/\*/g, '')), typo(x.vo), typo(x.rubrique.nature), typo(ouLire(x)), x.mots, ...(e.length ? [e] : [])];
  });

  const principal = {
    familles: Object.fromEntries(FAMILLES_DOSSIERS.map((f) => [f, FAMILLES.get(f).titre])), genres: GENRES,
    etiquettes: etiquettes.map((e) => [e.id, typo(nomCourt(e)), typo(e.phrase || ''), dossiers.has(e.id) ? dossiers.get(e.id).nombre : 0, e.ancre || '', dossiers.has(e.id) ? 1 : 0, formesLisibles(e).join('|'), ...(nomCourt(e) !== e.nom ? [typo(e.nom)] : [])]),
    pages: c.pages, sections: c.sections, passages: c.passages, catalogue, regles, synonymes,
    relations: {
      sortes: [...relations.sortes.values()].map((s) => [s.cle, typo(s.ab), typo(s.ba), s.double ? 1 : 0, POIDS[s.cle] || 1]),
      liens: relations.liens.map((l) => [[...relations.sortes.keys()].indexOf(l.sorte.cle), numero(l.a.id), numero(l.b.id), typo(l.note), l.suppose ? 1 : 0, ...(l.source ? [l.source] : [])]),
    },
  };

  const r = ranger(romans, numero, { etiquettes: (p) => CAMPAGNE.test(p.section) });
  const deRomans = {
    etiquettes: etiquettes.map((e) => e.id), pages: r.pages, sections: r.sections, passages: r.passages,
    // [nom, page de l'index, « livre:chapitres;livre:chapitres »]
    noms: [...noms].map(([nom, { livres, page }]) => [typo(nom), page, livres.map((l) => `${l.n}:${l.chapitres}`).join(';')]),
  };
  return { principal, romans: deRomans, absents };
}
