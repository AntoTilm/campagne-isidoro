// Génère le site des Lames de Tymora (registre de la campagne) à partir de src/contenu.
// Usage : node src/build.mjs   (aucune dépendance, Node 18 ou plus)
//
//   src/contenu/pages/*.html       fragments HTML (accueil, personnages, lieux…)
//   src/contenu/seances/*.md       résumés de séance        -> seances/<nom>.html
//   src/contenu/journal/*.md       journal d'Isidoro        -> journal/<nom>.html
//   src/contenu/documents/*.md     documents de campagne    -> documents/<nom>.html
//
// Chaque fichier commence par un en-tête « --- clé: valeur --- ».

import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { annotations, pagesEnRetard, sansAnnotations } from './perimes.mjs';
import { echapper, sansAccents, slug, typo, typoHtml } from './outils.mjs';
import { VOCABULAIRE, ancrerFrise, lireNomsRomans, lirePassages, sansEtiquettes } from './etiquettes.mjs';
import { NOM_FAMILLE, adresse, lienEtiquette, lireCatalogue, listeDossiers, nomCourt, pageDossier, rassembler } from './dossiers.mjs';
import { compteur, lireRelations, voisins } from './relations.mjs';
import { listeLiens } from './page-liens.mjs';
import { creerLiens } from './liens.mjs';
import { donneesNavigateur } from './index-navigateur.mjs';
import { lireThemes, listeRomans } from './romans.mjs';
import { adresseRegle, brefDe, lireRegles, listeRegles, natureDe, ouLire, reglesParEtiquette, sourceRegle } from './regles-index.mjs';
import { adresseTrajet, etapesDe, lireTrajets, listeTrajets, passagesPar } from './trajets.mjs';
import { adresseJour, creerCalendrier, daterFrise, lireDates, nomJour, rang as rangDuJour } from './calendrier.mjs';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
// Version des feuilles de style et scripts (empreinte du contenu) : un changement s'affiche sans attendre le cache du navigateur
const versions = new Map();
function versionDe(f) {
  if (!versions.has(f)) versions.set(f, createHash('sha1').update(readFileSync(join(RACINE, f))).digest('hex').slice(0, 8));
  return versions.get(f);
}
const CONTENU = join(RACINE, 'src', 'contenu');

// Quatre rubriques dans la barre de navigation, au nom court pour tenir sur une ligne de téléphone ; chacune a ses onglets,
// que l'accueil reprend avec une phrase (troisième colonne, <!-- annuaire -->).
// Le journal d'Isidoro est rangé avec les séances : chaque séance renvoie à son entrée de journal (même « ordre »).
const RUBRIQUES = {
  campagne: { lien: 'seances.html', titre: 'La campagne', court: 'Campagne', onglets: [
    ['seances.html', 'Les séances', 'l’essentiel en deux minutes, ou le déroulé complet'],
    ['journal.html', 'Le journal', 'le récit d’Isidoro ; pour rattraper l’histoire, <a href="journal/premier-livre.html">le Premier Livre</a>'],
    ['prochaine-seance.html', 'La suite', 'la prochaine séance, le plan, les fils ouverts'],
    ['catalogue.html', 'Objets et sorts', 'quoi emporter, mission par mission'],
    ['archives.html', 'Archives', 'ce qui est joué ou résolu']] },
  monde: { lien: 'personnages.html', titre: 'Le monde', court: 'Monde', onglets: [
    ['personnages.html', 'Personnages', 'qui est qui, et où il en est'],
    ['carte.html', 'Carte et lieux', 'avec les trajets, étape par étape'],
    ['chronologie.html', 'Chronologie', 'le calendrier de 1373 et la frise des siècles'],
    ['documents.html', 'Documents', 'journaux, chroniques et plans, en entier'],
    ['bibliotheque.html', 'Romans', '117 livres, et où chercher un nom']] },
  dossiers: { lien: 'dossiers.html', titre: 'Dossiers', court: 'Dossiers', onglets: [
    ['dossiers.html', 'Tous les dossiers', 'tout ce que le site dit d’un nom, ou de plusieurs à la fois'],
    ['liens.html', 'Liens', 'qui est où, qui sert qui, qui est parent de qui'],
    ['recoupements.html', 'Recoupements', 'ce qu’on peut en déduire'],
    ['signets.html', 'Mes signets', 'les passages gardés avec ☆, et vos notes']] },
  heros: { lien: 'isidoro.html', titre: 'Les héros', court: 'Héros', onglets: [
    ['isidoro.html', 'Isidoro', 'sa fiche, sa foi, sa famille, ses rêves'],
    ['progression.html', 'Progression', 'niveau par niveau, jusqu’au Serviteur radieux'],
    ['regles.html', 'Règles', 'ce qui a été vérifié pour la campagne'],
    ['index-regles.html', 'Index des règles', 'dans quel livre, à quelle page : dons, domaines, états, monstres'],
    ['lames-de-tymora.html', 'Les Lames de Tymora', 'Théodoric, sa compagnie et l’épée Kismet']] },
};
const annuaire = () => Object.values(RUBRIQUES).map((rub) => `<section class="annuaire__groupe"><h2 id="${slug(rub.titre)}">${typo(echapper(rub.titre))}</h2><ul>${rub.onglets.map(([href, nom, phrase]) => `<li><a href="${href}">${typo(echapper(nom))}</a> <span>${typo(phrase)}</span></li>`).join('')}</ul></section>`).join('\n');

const COLLECTIONS = {
  seances: { titre: 'Séances', index: 'seances.html', rubrique: 'campagne' },
  journal: { titre: 'Journal', index: 'journal.html', rubrique: 'campagne' },
  documents: { titre: 'Documents', index: 'documents.html', rubrique: 'monde' },
  bibliotheque: { titre: 'Romans', index: 'bibliotheque.html', rubrique: 'monde' },
};

// ---------------------------------------------------------------- savoir (ancien filtre « point de vue »)
// Le sélecteur de point de vue a été retiré en novembre 2026 : tout le contenu est commun aux deux tables.
// Les étiquettes {@isidoro}, {@theodoric}, {@mj} restent lues (et ignorées à l'affichage) pour ne rien casser.

const SAVOIRS = {
  isidoro: { nom: 'Isidoro', voile: 'Cette page relève de la table d’Isidoro' },
  theodoric: { nom: 'Théodoric', voile: 'Cette page relève de la table de Théodoric : Isidoro ne la connaît pas' },
  mj: { nom: 'Monde', voile: 'Cette page croise les deux tables et les informations du MJ : ce n’est le savoir d’aucun personnage' },
};

function lireSavoir(brut, ou) {
  const jetons = String(brut || '').replace(/[{}]/g, ' ').split(/[\s,]+/).map((t) => t.replace(/^@/, '')).filter(Boolean);
  for (const j of jetons) if (!SAVOIRS[j]) throw new Error(`Étiquette de savoir inconnue « ${j} » (${ou}). Valeurs possibles : ${Object.keys(SAVOIRS).join(', ')}.`);
  return jetons.join(' ');
}
// Retire une étiquette {@…} d'un texte et la renvoie.
const ETIQUETTE = /\s*\{(@[\w-]+(?:\s+@[\w-]+)*)\}\s*/;
function extraireSavoir(texte) {
  const m = String(texte).match(ETIQUETTE);
  if (!m) return { texte, savoir: '' };
  return { texte: String(texte).replace(ETIQUETTE, ' ').trim(), savoir: lireSavoir(m[1], texte.slice(0, 50)) };
}
const attrSavoir = (s) => (s ? ` data-savoir="${s}"` : '');

// ---------------------------------------------------------------- utilitaires

function lireEnTete(brut) {
  // <!-- jusque: … --> : voir src/contenu/reperes.txt ; <!-- étiquettes: … --> : voir src/contenu/etiquettes.txt
  const source = sansEtiquettes(sansAnnotations(brut));
  const meta = {};
  let corps = source;
  if (source.startsWith('---\n')) {
    const fin = source.indexOf('\n---\n', 4);
    for (const ligne of source.slice(4, fin).split('\n')) {
      const i = ligne.indexOf(':');
      if (i > 0) meta[ligne.slice(0, i).trim()] = ligne.slice(i + 1).trim();
    }
    corps = source.slice(fin + 5);
  }
  return { meta, corps };
}

// ---------------------------------------------------------------- markdown

function enLigne(texte) {
  const reserves = [];
  const garder = (html) => { reserves.push(html); return `\u0000${reserves.length - 1}\u0000`; };
  // Quelques balises en ligne sont autorisées telles quelles.
  let s = String(texte).replace(/<\/?(span|em|strong|abbr|kbd|br|small|sup|mark)(\s[^>]*)?>/g, (t) => garder(t));
  s = echapper(s);
  s = s.replace(/`([^`]+)`/g, (_, c) => garder(`<code>${c}</code>`));
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => garder(`<img src="${src}" alt="${alt}" loading="lazy">`));
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, href) => garder(`<a href="${href}">${typo(t)}</a>`));
  s = typo(s);
  s = s.replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => reserves[+i]);
  return s;
}

const ETIQUETTES = { vision: 'Vision', 'hors-jeu': 'Hors-jeu', note: 'Note' };
const AIDES = {
  vision: 'Un futur possible vu dans les vasques du Cœur Radieux. Rien ne garantit qu’il se réalise.',
  'hors-jeu': 'Savoir de joueur : les personnages ne le connaissent pas.',
  note: '',
};

// « ::: repli » : une section repliée par défaut. Son premier titre reste visible (et garde son ancre) ;
// un lien vers la section ou vers un de ses passages la déplie (assets/js/site.js).
function repli(interieur, ouvert = false) {
  const m = interieur.match(/^\s*(<h([1-4]) id="[^"]+">[\s\S]*?<\/h\2>)/);
  const titre = m ? m[1] : '<span class="repli__titre">Détails</span>';
  const corps = m ? interieur.slice(m[0].length) : interieur;
  return `<details class="repli${m ? ` repli--h${m[2]}` : ''}"${ouvert ? ' open' : ''}><summary>${titre}</summary><div class="repli__corps">${corps}</div></details>`;
}

// Une section repliée qui contient des fiches de personnages, des lieux ou des fils affiche leur nombre près de son titre.
function compterReplis(html) {
  const replis = [], pile = [];
  for (const m of html.matchAll(/<details\b([^>]*)>|<\/details>/g)) {
    if (m[0] !== '</details>') pile.push({ debut: m.index, repli: /class="repli\b/.test(m[1] || '') });
    else { const d = pile.pop(); if (d && d.repli) replis.push({ debut: d.debut, fin: m.index }); }
  }
  const ajouts = replis.map(({ debut, fin }) => {
    const bout = html.slice(debut, fin);
    const fiches = (bout.match(/<article class="fiche\b/g) || []).length;
    const lieux = (bout.match(/<b class="lieu__nom">/g) || []).length;
    const fils = (bout.match(/<li><span class="statut statut--(?:encours|ouvert|resolu)">/g) || []).length;
    const texte = fiches ? `${fiches} personnage${fiches > 1 ? 's' : ''}` : lieux ? `${lieux} lieu${lieux > 1 ? 'x' : ''}` : fils ? `${fils} fil${fils > 1 ? 's' : ''}` : '';
    return { pos: debut + bout.indexOf('</summary>'), texte };
  }).filter((a) => a.texte && a.pos > 0).sort((a, b) => b.pos - a.pos);
  for (const a of ajouts) html = html.slice(0, a.pos) + `<span class="repli__compte">${a.texte}</span>` + html.slice(a.pos);
  return html;
}

function markdown(source, titres, idsPris = new Set(), herite = '') {
  const lignes = source.replace(/\r/g, '').split('\n');
  const out = [];
  let i = 0;
  const estVide = (l) => !l || !l.trim();
  const unique = (base) => { let id = base, n = 2; while (idsPris.has(id)) id = `${base}-${n++}`; idsPris.add(id); return id; };

  while (i < lignes.length) {
    const l = lignes[i];
    if (estVide(l)) { i++; continue; }

    let m;
    if ((m = l.match(/^:::\s*([\w-]+)\s*(\{[^}]*\})?\s*$/))) {
      const type = m[1];
      const savoir = m[2] ? lireSavoir(m[2], l) : '';
      const bloc = [];
      i++;
      // Les encadrés peuvent s'imbriquer (un « ::: hors-jeu » dans un « ::: repli ») : on compte les ouvertures.
      let profondeur = 1;
      while (i < lignes.length) {
        if (/^:::\s*[\w-]/.test(lignes[i])) profondeur++;
        else if (/^:::\s*$/.test(lignes[i]) && --profondeur === 0) break;
        bloc.push(lignes[i++]);
      }
      i++;
      const interieur = markdown(bloc.join('\n'), titres, idsPris, savoir || herite);
      if (type === 'bloc') { out.push(`<div class="bloc-savoir"${attrSavoir(savoir)}>${interieur}</div>`); continue; }
      if (type === 'repli' || type === 'repli-ouvert') { out.push(repli(interieur, type === 'repli-ouvert')); continue; }
      const aide = AIDES[type] ? `<p class="registre__aide">${typo(AIDES[type])}</p>` : '';
      out.push(`<aside class="registre registre--${type}" role="note"${attrSavoir(savoir)}><p class="registre__etiquette">${ETIQUETTES[type] || type}</p>${aide}${interieur}</aside>`);
      continue;
    }
    if (/^<[a-zA-Z!\/]/.test(l)) {
      const bloc = [];
      while (i < lignes.length && !estVide(lignes[i])) bloc.push(lignes[i++]);
      out.push(typoHtml(bloc.join('\n')));
      continue;
    }
    if ((m = l.match(/^(#{1,4})\s+(.*)$/))) {
      const niveau = m[1].length;
      const { texte, savoir } = extraireSavoir(m[2]);
      const html = enLigne(texte);
      const id = unique(slug(texte));
      if (titres && (niveau === 2 || niveau === 3)) titres.push({ niveau, id, texte: html.replace(/<[^>]+>/g, ''), savoir: savoir || herite });
      const titre = `<h${niveau} id="${id}">${html}</h${niveau}>`;
      i++;
      if (!savoir) { out.push(titre); continue; }
      // Un titre étiqueté emporte toute sa section, jusqu'au prochain titre de même niveau ou plus haut.
      const section = [];
      let dansBloc = false;
      while (i < lignes.length) {
        const s = lignes[i];
        if (/^:::/.test(s)) dansBloc = /^:::\s*[\w-]/.test(s) ? true : false;
        const t = !dansBloc && s.match(/^(#{1,4})\s/);
        if (t && t[1].length <= niveau) break;
        section.push(s); i++;
      }
      out.push(`<section class="section-savoir"${attrSavoir(savoir)}>${titre}\n${markdown(section.join('\n'), titres, idsPris, savoir)}</section>`);
      continue;
    }
    if (/^(---|\*\*\*)\s*$/.test(l)) { out.push('<hr>'); i++; continue; }

    if (l.startsWith('|') && lignes[i + 1] && /^\|[\s:|-]+\|\s*$/.test(lignes[i + 1])) {
      const cellules = (ligne) => ligne.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const tete = cellules(l);
      i += 2;
      const rangs = [];
      while (i < lignes.length && lignes[i].startsWith('|')) {
        const { texte, savoir } = extraireSavoir(lignes[i++]);
        rangs.push({ cellules: cellules(texte), savoir });
      }
      const avecTete = tete.some((c) => c);
      out.push('<div class="tableau"><table>' + (avecTete ? '<thead><tr>' + tete.map((c) => `<th scope="col">${enLigne(c)}</th>`).join('') + '</tr></thead>' : '') +
        '<tbody>' + rangs.map((r) => `<tr${attrSavoir(r.savoir)}>` + r.cellules.map((c) => `<td>${enLigne(c)}</td>`).join('') + '</tr>').join('') +
        '</tbody></table></div>');
      continue;
    }

    const puce = /^[-*]\s+(.*)$/;
    const numero = /^(\d+)\.\s+(.*)$/;
    if (puce.test(l) || numero.test(l)) {
      const ordonnee = numero.test(l);
      const motif = ordonnee ? numero : puce;
      const items = [];
      const debut = ordonnee ? +l.match(numero)[1] : 1;
      while (i < lignes.length) {
        if (estVide(lignes[i])) {
          let j = i; while (j < lignes.length && estVide(lignes[j])) j++;
          if (j < lignes.length && motif.test(lignes[j])) { i = j; continue; }
          break;
        }
        const mm = lignes[i].match(motif);
        if (!mm) { items[items.length - 1] += ' ' + lignes[i].trim(); i++; continue; }
        items.push(ordonnee ? mm[2] : mm[1]);
        i++;
      }
      const taches = items.every((t) => /^\[[ xX]\]\s/.test(t));
      const lis = items.map((brut) => {
        const { texte: t, savoir } = extraireSavoir(brut);
        if (taches) {
          const fait = /^\[[xX]\]/.test(t);
          return `<li class="${fait ? 'fait' : 'a-faire'}"${attrSavoir(savoir)}>${enLigne(t.replace(/^\[[ xX]\]\s/, ''))}</li>`;
        }
        return `<li${attrSavoir(savoir)}>${enLigne(t)}</li>`;
      }).join('');
      if (ordonnee) out.push(`<ol${debut !== 1 ? ` start="${debut}"` : ''}>${lis}</ol>`);
      else out.push(`<ul${taches ? ' class="taches"' : ''}>${lis}</ul>`);
      continue;
    }

    if (l.startsWith('>')) {
      const bloc = [];
      while (i < lignes.length && lignes[i].startsWith('>')) bloc.push(lignes[i++].replace(/^>\s?/, ''));
      out.push(`<blockquote>${markdown(bloc.join('\n'), null, idsPris)}</blockquote>`);
      continue;
    }

    const para = [];
    while (i < lignes.length && !estVide(lignes[i]) &&
      !/^(#{1,4}\s|:::|[-*]\s|\d+\.\s|\||>|---\s*$)/.test(lignes[i])) para.push(lignes[i++].trim());
    const { texte: contenuPara, savoir: savoirPara } = extraireSavoir(para.length ? para.join(' ') : l);
    out.push(`<p${attrSavoir(savoirPara)}>${enLigne(contenuPara)}</p>`);
    if (!para.length) i++;
  }
  return out.join('\n');
}

// ---------------------------------------------------------------- gabarit

function onglets(rubrique, actif, r) {
  const rub = RUBRIQUES[rubrique];
  if (!rub || rub.onglets.length < 2) return '';
  return `<nav class="onglets" aria-label="${echapper(rub.titre)}"><ul>` + rub.onglets.map(([href, label]) =>
    `<li><a href="${r}${href}"${actif === href ? ' aria-current="page"' : ''}>${typo(echapper(label))}</a></li>`).join('') + `</ul></nav>`;
}

// Sur un téléphone, un tableau de trois colonnes ou plus ne tient pas en largeur. S'il a du texte, chaque ligne se lit comme
// une fiche, où chaque case dit sa colonne (data-t, .tableau--lignes dans site.css) ; s'il n'a que des chiffres, il se resserre.
function preparerTableaux(html) {
  return html.replace(/<div class="tableau([^"]*)">\s*<table([^>]*)>([\s\S]*?)<\/table>\s*<\/div>/g, (tout, classe, attributs, corps) => {
    const colonnes = [...(corps.match(/<thead>([\s\S]*?)<\/thead>/) || ['', ''])[1].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => texteBrut(m[1]).trim());
    if (colonnes.length < 3) return tout;
    const cases = [...corps.replace(/<thead>[\s\S]*?<\/thead>/, '').matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => texteBrut(m[1]).length);
    if (Math.max(...cases) < 26 && colonnes.length < 6) return `<div class="tableau tableau--serre${classe}"><table${attributs}>${corps}</table></div>`;
    // Une première colonne de numéros (« 1 », « 2-3 ») se lit avec la case suivante : « Étape 1 · Ankhapur ».
    const numeros = [...corps.matchAll(/<tr[^>]*>\s*<td[^>]*>([\s\S]*?)<\/td>/g)].every((m) => texteBrut(m[1]).trim().length <= 7);
    const lignes = corps.replace(/<tr([^>]*)>([\s\S]*?)<\/tr>/g, (tr, a, l) => {
      let i = 0;
      return `<tr${a}>${l.replace(/<td([^>]*)>/g, (td, b) => { const t = colonnes[i++]; return (i > 1 || numeros) && t && !/colspan/.test(b) ? `<td${b} data-t="${echapper(t)}">` : td; })}</tr>`;
    });
    return `<div class="tableau tableau--lignes${numeros ? ' tableau--numeros' : ''}${classe}"><table${attributs}>${lignes}</table></div>`;
  });
}

// Réglages de lecture (assets/js/confort.js), appliqués avant que la page ne s'affiche
const REGLAGES = `(function(d){d.classList.add('js');try{var r=JSON.parse(localStorage.getItem('lames-confort')||'{}');if(r.theme)document.getElementById('sombre').media=r.theme==='sombre'?'screen':'not all';if(r.taille)d.style.fontSize=r.taille+'%'}catch(e){}})(document.documentElement)`;

// Adresse publique du site : l'aperçu d'un lien partagé (messagerie, réseaux) et la page introuvable en ont besoin.
const SITE = 'https://antotilm.github.io/campagne-isidoro/';

function gabarit({ chemin, titre, description, corps, classe = '', rubrique = '', actif = '', scripts = [], styles = [] }) {
  const prof = chemin.split('/').length - 1;
  // GitHub Pages montre 404.html à la place de n'importe quelle adresse absente : ses liens partent de la racine du site.
  const r = chemin === '404.html' ? new URL(SITE).pathname : prof ? '../'.repeat(prof) : '';
  const accueil = chemin === 'index.html', nomPage = accueil ? 'Les Lames de Tymora' : titre;
  const nav = Object.entries(RUBRIQUES).map(([cle, rub]) =>
    `<li><a href="${r}${rub.lien}"${cle === rubrique ? ' aria-current="page"' : ''}>${typo(echapper(rub.court))}</a></li>`).join('');
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${accueil ? 'Les Lames de Tymora · campagne D&amp;D 3.5' : `${echapper(titre)} · Les Lames de Tymora`}</title>
<meta name="description" content="${echapper(description || '')}">
${chemin === '404.html' ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${SITE}${accueil ? '' : chemin}">
<meta property="og:type" content="${accueil ? 'website' : 'article'}">
<meta property="og:site_name" content="Les Lames de Tymora">
<meta property="og:locale" content="fr_FR">
<meta property="og:title" content="${echapper(nomPage)}">
<meta property="og:description" content="${echapper(description || '')}">
<meta property="og:url" content="${SITE}${accueil ? '' : chemin}">
<meta property="og:image" content="${SITE}assets/img/apercu-partage.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Les Lames de Tymora, sur un lever de soleil">
<meta name="twitter:card" content="summary_large_image">`}
${['spectral-latin-400', 'im-fell-english-latin-400', 'spectral-sc-latin-500'].map((f) => `<link rel="preload" href="${r}assets/fonts/${f}-normal.woff2" as="font" type="font/woff2" crossorigin>`).join('\n')}
${['site.css', ...styles].map((f) => `<link rel="stylesheet" href="${r}assets/css/${f}?v=${versionDe('assets/css/' + f)}">`).join('\n')}
<link rel="stylesheet" id="sombre" href="${r}assets/css/sombre.css?v=${versionDe('assets/css/sombre.css')}" media="screen and (prefers-color-scheme: dark)">
<link rel="icon" href="${r}assets/img/soleil.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${r}assets/img/icone-192.png">
<link rel="manifest" href="${r}manifest.webmanifest">
<meta name="theme-color" content="#1F1C36">
<script>${REGLAGES}</script>
</head>
<body class="${classe}" data-racine="${r}">
<a class="evitement" href="#contenu">Aller au contenu</a>
<header class="bandeau">
  <div class="bandeau__haut">
    <a class="marque" href="${r}index.html"><span class="marque__soleil" aria-hidden="true"></span>Les Lames de Tymora</a>
    <div class="bandeau__outils">
      <button type="button" class="confort__ouvrir" data-confort="ouvrir" aria-label="Confort de lecture : thème, taille du texte" title="Confort de lecture">Aa</button>
      <button type="button" class="recherche__ouvrir" aria-label="Rechercher dans le registre" aria-expanded="false" aria-controls="recherche-zone"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15.5 15.5 21 21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
      <div class="recherche" id="recherche-zone" role="search">
        <label class="sr" for="recherche">Rechercher dans le registre</label>
        <input id="recherche" type="search" placeholder="Nom, lieu, sort, règle…" autocomplete="off" aria-controls="recherche-resultats">
        <button type="button" class="recherche__fermer" aria-label="Fermer la recherche">×</button>
        <div id="recherche-resultats" class="recherche__resultats" hidden></div>
      </div>
    </div>
  </div>
  <nav class="nav" aria-label="Rubriques du registre"><ul>${nav}</ul></nav>
</header>
<main id="contenu">
${onglets(rubrique, actif, r)}
${preparerTableaux(corps)}
</main>
<footer class="pied">
  <p>Les Lames de Tymora, campagne D&amp;D 3.5 au Lac de Vapeur. Registre des deux tables.</p>
  <p class="pied__archive"><a class="telecharger__bouton" href="${r}registre-isidoro.zip" download>Tout télécharger (.zip)</a> <span>le site entier, avec les textes, les PDF et les images d’origine.</span></p>
</footer>
${['site.js', 'confort.js', ...scripts].map((f) => `<script src="${r}assets/js/${f}?v=${versionDe('assets/js/' + f)}"></script>`).join('\n')}
</body>
</html>
`;
}

function enteteDePage({ rubrique, rubriqueHref, titre, sousTitre, temps = '', r }) {
  const fil = rubrique ? `<p class="fil"><a href="${r}${rubriqueHref}">${rubrique}</a>${temps ? ` <span class="fil__temps">${temps}</span>` : ''}</p>` : '';
  return `<div class="entete">${fil}<h1>${typo(echapper(titre))}</h1>${sousTitre ? `<p class="entete__sous">${enLigne(sousTitre)}</p>` : ''}</div>`;
}

function sommaire(titres) {
  if (titres.length < 3) return '';
  const lis = titres.map((t) => `<li class="n${t.niveau}"${attrSavoir(t.savoir)}><a href="#${t.id}">${t.texte}</a></li>`).join('');
  return `<nav class="sommaire" aria-label="Sommaire"><details open><summary>Sommaire</summary><ol>${lis}</ol></details></nav>`;
}

// Pages longues (« sommaire: oui ») : sur ordinateur, leurs titres restent à droite pendant la lecture. Sur téléphone, la barre du bas s'en charge.
function sommaireDeCote(html) {
  const titres = [...html.matchAll(/<h([23]) id="([^"]+)"[^>]*>([\s\S]*?)<\/h\1>/g)].map((m) => ({ niveau: +m[1], id: m[2], texte: typo(echapper(texteBrut(m[3].replace(/<span class="(?:statut|surtitre)[^>]*>[\s\S]*?<\/span>/g, '')))) }));
  const gardes = titres.length > 34 ? titres.filter((t) => t.niveau === 2) : titres;
  return `<nav class="sommaire sommaire--cote" aria-label="Sommaire"><div><p>Sommaire</p><ol>${gardes.map((t) => `<li class="n${t.niveau}"><a href="#${t.id}">${t.texte}</a></li>`).join('')}</ol></div></nav>`;
}

function ficheProvenance(meta, r) {
  const champs = [['auteur', 'Auteur'], ['destinataire', 'Destinataire'], ['periode', 'Période'], ['provenance', 'Provenance'], ['regard', 'Regard']];
  const dl = champs.filter(([k]) => meta[k]).map(([k, l]) => `<dt>${l}</dt><dd>${enLigne(meta[k])}</dd>`).join('');
  let original = '';
  if (meta.pdf) original = `<dt>Original</dt><dd><a href="${r}assets/pdf/${meta.pdf}">Ouvrir le PDF</a></dd>`;
  if (meta.image) original = `<dt>Original</dt><dd><a href="${r}assets/img/${meta.image}">Voir la photo</a></dd>`;
  return `<aside class="provenance" aria-label="Fiche de provenance"><p class="provenance__titre">Fiche de provenance</p><dl>${dl}${original}</dl></aside>`;
}

// Bibliothèque des Royaumes : la fiche du livre (série, auteur, époque…) dans la colonne de côté.
function ficheLivre(meta) {
  const champs = [['serie', 'Série'], ['tome', 'Tome'], ['auteur', 'Auteur'], ['titre-vo', 'Titre original'], ['ordre', 'N° de la collection'], ['periode', 'Époque'], ['regions', 'Régions'], ['lien-campagne', 'Lien avec la campagne']];
  const dl = champs.filter(([k]) => meta[k] !== undefined && String(meta[k]).trim()).map(([k, l]) => `<dt>${l}</dt><dd>${enLigne(String(meta[k]))}</dd>`).join('');
  return `<aside class="provenance" aria-label="Fiche du livre"><p class="provenance__titre">Le livre</p><dl>${dl}</dl></aside>`;
}

// ---------------------------------------------------------------- génération

// Titre de chaque ancre du site : « page.html#ancre » -> texte du titre (pour les mots-clés cachés qui visent une section)
const ancres = new Map();
const resumes = new Map(); // page.html -> son résumé, que la recherche montre pour la page entière

function texteBrut(html) {
  return html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<(\/(p|li|h\d|td|th|div|dd|dt|figcaption|tr)|br\s*\/?)>/g, ' ').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ').trim();
}

function releverAncres(url, html) {
  ancres.set(url, '');
  for (const m of html.matchAll(/<h[1-4] id="([^"]+)">([\s\S]*?)<\/h[1-4]>/g)) ancres.set(`${url}#${m[1]}`, texteBrut(m[2]));
}

function ecrire(chemin, html) {
  const cible = join(RACINE, chemin);
  mkdirSync(dirname(cible), { recursive: true });
  writeFileSync(cible, html);
}

// Séances : le bloc « ::: essentiel » (tenant compte des encadrés imbriqués) est sorti du texte ;
// il s'affiche en tête, le reste devient le « Déroulé complet », replié.
function extraireEssentiel(corps) {
  const lignes = corps.replace(/\r/g, '').split('\n');
  const debut = lignes.findIndex((l) => /^:::\s*essentiel\s*$/.test(l));
  if (debut < 0) return { essentiel: '', reste: corps };
  let profondeur = 1, fin = debut + 1;
  for (; fin < lignes.length; fin++) {
    if (/^:::\s*[\w-]/.test(lignes[fin])) profondeur++;
    else if (/^:::\s*$/.test(lignes[fin]) && --profondeur === 0) break;
  }
  return { essentiel: lignes.slice(debut + 1, fin).join('\n'), reste: [...lignes.slice(0, debut), ...lignes.slice(fin + 1)].join('\n') };
}
const partenaire = (nom, ordre) => (collections[nom] || []).find((x) => x.meta.ordre !== undefined && +x.meta.ordre === +ordre);
// Temps de lecture d'un texte en Markdown, à 220 mots par minute
const duree = (corps) => `${Math.max(1, Math.round(String(corps).replace(/<!--[\s\S]*?-->|<[^>]+>|\]\([^)]*\)/g, ' ').split(/\s+/).length / 220))}\u00A0min`;
const points = (m) => String(m.points || '').split('|').map((p) => p.trim()).filter(Boolean);

function chargerCollection(nom) {
  const dossier = join(CONTENU, nom);
  return readdirSync(dossier).filter((f) => f.endsWith('.md')).map((f) => {
    const { meta, corps } = lireEnTete(readFileSync(join(dossier, f), 'utf8'));
    return { nom: basename(f, '.md'), meta, corps, url: `${nom}/${basename(f, '.md')}.html` };
  }).sort((a, b) => (+a.meta.ordre || 0) - (+b.meta.ordre || 0));
}

const collections = Object.fromEntries(Object.keys(COLLECTIONS).map((n) => [n, chargerCollection(n)]));

// Étiquettes : tous les passages du site, et le dossier de chaque étiquette (src/etiquettes.mjs, src/dossiers.mjs).
const PASSAGES = lirePassages();
const DOSSIERS = rassembler(PASSAGES);
// Liens entre les noms (src/contenu/relations.txt) ; EN_COMMUN(a, b) : combien d'endroits du site parlent des deux.
const RELATIONS = lireRelations(), EN_COMMUN = compteur(PASSAGES);

// Trajets de la carte (src/contenu/trajets.txt), et ce qu'ils disent des lieux et des séances.
const TRAJETS = lireTrajets(readFileSync(join(CONTENU, 'trajets.txt'), 'utf8'), new Map([...VOCABULAIRE.values()].filter((e) => e.famille === 'lieu' && e.x).map((e) => [`l-${e.cle}`, e])));
const voirTrajets = (liste, r) => (liste.length ? `<p class="voir-trajets"><span class="voir-trajets__label">Sur la carte</span>${liste.map(({ trajet, etape }) => `<a class="voir-trajet trajet--${trajet.couleur}" href="${r}${adresseTrajet(trajet, etape && etape.n)}">${typo(echapper(trajet.nom.split(',')[0]))}</a>`).join('')}</p>` : '');

// La séance la plus récente dit où en est l'histoire : « maintenant: » (lieu), « maintenant-date: » et « maintenant-jour: » (pour compter les jours).
const DERNIERE = [...collections.seances].filter((x) => x.meta.maintenant).sort((a, b) => (+b.meta.ordre || 0) - (+a.meta.ordre || 0))[0];
// Calendrier de l'année (src/calendrier.mjs, src/contenu/calendrier.txt) : ce que le site sait de chaque jour.
const CALENDRIER = creerCalendrier({
  texte: readFileSync(join(CONTENU, 'calendrier.txt'), 'utf8'), frise: readFileSync(join(CONTENU, 'pages', 'chronologie.html'), 'utf8'), passages: PASSAGES, trajets: TRAJETS,
  maintenant: DERNIERE ? { date: DERNIERE.meta['maintenant-date'], jour: DERNIERE.meta['maintenant-jour'] } : {},
});
ecrire('assets/js/jours.js', '// Généré par src/build.mjs\nwindow.JOURS = ' + JSON.stringify(CALENDRIER.donnees) + ';\n');

// Liens posés tout seuls (src/liens.mjs) et passages de chaque page, pour ses étiquettes.
const { lier, pourRecouper, utiles: ADRESSES_LIEES, jours: JOURS_LIES } = creerLiens({ dossiers: DOSSIERS, contenu: CONTENU, calendrier: CALENDRIER });
const parPage = new Map();
for (const p of PASSAGES) { const f = p.url.split('#')[0]; if (!parPage.has(f)) parPage.set(f, []); parPage.get(f).push(p); }
const idFiche = (nom) => 'p-' + slug(nom);
const texteCellule = (s) => s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, '').replace(/\*|`/g, '').trim();
const etiquetteFiche = new Map([...VOCABULAIRE.values()].filter((e) => e.ancre).map((e) => [e.ancre, e]));   // personnages.html#p-… -> son étiquette
// Sur la carte : qui se trouve dans ce lieu, d'après src/contenu/relations.txt
function surPlace(e) {
  const l = e ? voisins(RELATIONS, e.id).filter((v) => v.sorte.cle === 'ou' && v.sens === 'b') : [];
  if (!l.length) return '';
  const nom = ({ autre: x, note, suppose }) => { const href = DOSSIERS.has(x.id) ? adresse(x) : x.ancre, texte = typo(echapper(nomCourt(x))); return (href ? `<a href="${href}">${texte}</a>` : texte) + (suppose ? '\u00A0(?)' : '') + (note ? ` <i>${typo(echapper(note))}</i>` : ''); };
  return ` <span class="lieu__ici"><b>${l[0].titre}</b> ${l.map(nom).join(', ')}</span>`;
}
const versDossier = (e, r = '') => (e && DOSSIERS.has(e.id) ? `<a class="vers-dossier" href="${r}${adresse(e)}">Dossier <span class="etiq__n">${DOSSIERS.get(e.id).nombre}</span></a>` : '');

// ---------------------------------------------------------------- « Où nous en sommes », tiré de la dernière séance
// La séance la plus récente qui porte « maintenant: » (lieu) et « maintenant-date: » fournit le point
// de situation de l'accueil, du pense-bête et de la chronologie, avec son paragraphe « Où l'on s'est arrêté ».
function maintenant(type, r = '') {
  const s = DERNIERE;
  if (!s) return '';
  const m = s.meta;
  const ligne = (s.corps.match(/^\*\*Où l['’]on s['’]est arrêté\*\*\s*:\s*(.+)$/m) || [])[1] || '';
  const texte = enLigne(ligne.charAt(0).toUpperCase() + ligne.slice(1));
  const date = m['maintenant-date'] || '';
  const lieuDate = [typo(echapper(m.maintenant)), date && `<a href="${r}chronologie.html#calendrier">${typo(echapper(date))}</a>`].filter(Boolean).join(', ');
  const nomSeance = echapper(String(m.titre).split(' — ')[0]);
  if (type === 'frise') {
    const an = (date.match(/\b(1\d{3})\b/) || [])[1] || '';
    const petit = date.replace(/\s*\b1\d{3}\b(\s*CV)?/, '').replace(/\s+/g, ' ').trim();
    return `<li class="frise--maintenant" id="maintenant"><div class="frise__an">${an}<small>${typo(echapper(petit))}</small></div><div class="frise__corps">
    <p><strong>Nous en sommes ici.</strong> ${texte}</p>
    <p class="frise__source">Source : <a href="${r}${s.url}">${nomSeance}</a></p></div></li>`;
  }
  if (type === 'accueil') {
    return `<p class="maintenant"><span class="maintenant__date">Où nous en sommes · ${lieuDate}</span>
  ${texte}</p>`;
  }
  if (type === 'dernieres') {   // les trois dernières séances jouées, pour l'accueil
    const jouees = collections.seances.filter((x) => +x.meta.ordre > 0).slice(-3).reverse();
    return `<ul class="dernieres">${jouees.map((x) => {
      const journal = partenaire('journal', x.meta.ordre), [, jour = ''] = String(x.meta['sous-titre'] || '').match(/^Séance du (\d+(?:er)? \S+ \d{4})/) || [];
      return `<li><a href="${r}${x.url}">${typo(echapper(x.meta.titre))}</a><span>${[typo(jour), `l’essentiel en ${duree(extraireEssentiel(x.corps).essentiel)}`, journal && `<a href="${r}${journal.url}">le journal</a>`].filter(Boolean).join(' · ')}</span></li>`;
    }).join('')}</ul>`;
  }
  if (type === 'echeances') {   // les trois prochaines dates prévues : étapes à venir des trajets, calendrier.txt
    const a = CALENDRIER.donnees, suite = a.prevus.filter(([jour]) => !a.aujourdhui || rangDuJour(jour) >= rangDuJour(a.aujourdhui)).slice(0, 3);
    return suite.length ? `<ul class="echeances">${suite.map(([jour, , lieu, texte]) => `<li><a href="${r}${adresseJour(jour)}">${typo(nomJour(jour))}</a> <small class="dans" data-jour="${jour}" data-depuis="${a.aujourdhui}">${CALENDRIER.ecart(jour)}</small><span><b>${typo(echapper(lieu))}</b> : ${premierePhrase(enLigne(texte))[0].replace(/^./, (c) => c.toLowerCase())}</span></li>`).join('')}</ul>` : '';
  }
  return `<p class="maintenant"><span class="maintenant__date">${lieuDate}</span>
${texte} <a class="maintenant__lien" href="${r}${s.url}">${nomSeance} →</a></p>`;
}

for (const [nom, items] of Object.entries(collections)) {
  const col = COLLECTIONS[nom];
  items.forEach((it, k) => {
    const r = '../';
    const titres = [];
    const idsPris = new Set();
    let contenu;
    let tete = '';
    if (nom === 'seances') {
      const { essentiel, reste } = extraireEssentiel(it.corps);
      const journal = partenaire('journal', it.meta.ordre);
      const aDeroule = reste.trim().length > 0;
      const titresEss = [];
      const htmlEss = essentiel ? markdown(essentiel, titresEss, idsPris) : '';
      const titresDer = [];
      const htmlDer = aDeroule ? markdown(reste, titresDer, idsPris) : '';
      if (essentiel) titres.push({ niveau: 2, id: 'l-essentiel', texte: 'L’essentiel', savoir: '' }, ...titresEss);
      if (journal) titres.push({ niveau: 2, id: 'journal', texte: 'Journal d’Isidoro', savoir: lireSavoir(journal.meta.savoir, journal.url) });
      if (aDeroule) titres.push({ niveau: 2, id: 'deroule', texte: 'Déroulé complet', savoir: '' }, ...titresDer.map((t) => ({ ...t, niveau: 3 })));
      const blocEss = essentiel ? `<section class="essentiel"><h2 id="l-essentiel">L’essentiel</h2>${htmlEss}</section>` : '';
      const carteJournal = journal ? `<a class="aller aller--journal" id="journal"${attrSavoir(lireSavoir(journal.meta.savoir, journal.url))} href="../${journal.url}"><span class="aller__titre">Lire le journal d’Isidoro</span><span class="aller__texte">${enLigne(journal.meta.resume || journal.meta.titre)}</span></a>` : '';
      const allers = carteJournal ? `<div class="allers">${carteJournal}</div>` : '';
      const deroule = aDeroule ? `<details class="deroule" id="deroule"><summary><span class="deroule__titre">Déroulé complet</span><span class="deroule__aide">Toutes les scènes, les jets, les visions et les notes hors-jeu</span></summary><div class="deroule__corps">${htmlDer}</div></details>` : '';
      contenu = lier(blocEss + allers + deroule, { r, coupe: /^<(h2|h3|details)\b/i });
    } else {
      contenu = markdown(it.corps, titres, idsPris);
      contenu = lier(contenu, { r, coupe: nom === 'journal' ? null : /^<h2\b/i, roman: nom === 'bibliotheque' });
      if (nom === 'journal') {
        const seance = partenaire('seances', it.meta.ordre);
        if (seance) tete = `<a class="retour-seance" href="../${seance.url}">← L’essentiel de la séance</a>`;
      }
    }
    const temps = nom === 'seances' ? `L’essentiel en ${duree(extraireEssentiel(it.corps).essentiel)}` : `${duree(it.corps)} de lecture`;
    const prec = items[k - 1], suiv = items[k + 1];
    const suite = `<nav class="suite" aria-label="Pages voisines">${prec ? `<a class="suite__prec" href="${prec.nom}.html"><span>Précédent</span>${echapper(prec.meta.titre)}</a>` : '<span></span>'}${suiv ? `<a class="suite__suiv" href="${suiv.nom}.html"><span>Suivant</span>${echapper(suiv.meta.titre)}</a>` : ''}</nav>`;
    const cote = (nom === 'documents' ? ficheProvenance(it.meta, r) : nom === 'bibliotheque' ? ficheLivre(it.meta) : '') + sommaire(titres);
    const lienPdf = nom !== 'documents' && it.meta.pdf ? `<p class="original"><a href="${r}assets/pdf/${it.meta.pdf}">Ouvrir le document d'origine (PDF)</a></p>` : '';
    const corps = `<article class="lecture lecture--${nom}">
${enteteDePage({ rubrique: col.titre, rubriqueHref: col.index, titre: it.meta.titre, sousTitre: it.meta['sous-titre'], temps, r })}
${nom !== 'bibliotheque' ? voirTrajets(etapesDe(TRAJETS, it.url), r) : ''}
${nom === 'journal' ? `<p class="telecharger">${tete}<button type="button" class="telecharger__bouton" data-imprimer>Télécharger en PDF</button></p>` : ''}
<div class="lecture__grille">
<div class="lecture__cote">${cote}</div>
<div class="texte">${lienPdf}${contenu}</div>
</div>
${pourRecouper((parPage.get(it.url) || []).filter((p) => nom !== 'bibliotheque' || /campagne/i.test(p.section)), { r })}
${suite}
</article>`;
    ecrire(it.url, gabarit({ chemin: it.url, titre: it.meta.titre, description: it.meta.resume, corps, classe: `page-${nom}`, rubrique: col.rubrique, actif: col.index }));
    releverAncres(it.url, contenu);
    if (it.meta.resume) resumes.set(it.url, texteBrut(enLigne(it.meta.resume)));
  });
}

// Listes générées, insérées dans les fragments par <!-- liste:nom -->
const titrePiece = (it, niveau = 3) => `<h${niveau} class="piece__titre"><a href="${it.url}">${typo(echapper(it.meta.titre))}</a></h${niveau}>`;

// Séances : la dernière jouée d'abord, une liste par table (« campagne: » dans l'en-tête).
function listeSeances() {
  const une = (it) => {
    const m = it.meta, journal = partenaire('journal', m.ordre), pts = points(m), reste = extraireEssentiel(it.corps).reste.trim();
    const [, jouee = '', avec = ''] = String(m['sous-titre'] || '').match(/^Séance du (\d+(?:er)? \S+ \d{4})(?:, (.*))?$/) || [];
    const [surCarte] = etapesDe(TRAJETS, it.url);
    const liens = [`<a href="${it.url}">L’essentiel</a>`];
    if (journal) liens.push(`<a href="${journal.url}"${attrSavoir(lireSavoir(journal.meta.savoir, journal.url))}>Journal d’Isidoro</a> <small>${duree(journal.corps)}</small>`);
    if (reste) liens.push(`<a href="${it.url}#deroule">Déroulé complet</a> <small>${duree(reste)}</small>`);
    if (surCarte) liens.push(`<a href="${adresseTrajet(surCarte.trajet, surCarte.etape && surCarte.etape.n)}">Sur la carte</a>`);
    return `<li${attrSavoir(lireSavoir(m.savoir, it.url))}><p class="piece__date">${jouee ? `<b>${typo(jouee)}</b>` : ''}${m.periode ? `<span>${enLigne(m.periode)}</span>` : ''}</p><div>${titrePiece(it)}` +
      (jouee ? (avec ? `<p class="piece__reperes">${enLigne(avec[0].toUpperCase() + avec.slice(1))}</p>` : '') : m['sous-titre'] ? `<p class="piece__reperes">${enLigne(m['sous-titre'])}</p>` : '') +
      (pts.length ? `<ul class="piece__points">${pts.map((p) => `<li>${enLigne(p)}</li>`).join('')}</ul>` : `<p>${enLigne(m.resume || '')}</p>`) +
      `<p class="piece__liens">${liens.map((l) => `<span>${l}</span>`).join('')}</p></div></li>`;
  };
  const tables = new Map();
  for (const it of [...collections.seances].reverse()) { const t = it.meta.campagne || 'Séances'; if (!tables.has(t)) tables.set(t, []); tables.get(t).push(it); }
  return [...tables].map(([t, items]) => `<h2 id="${slug(t)}">${typo(echapper(t))}</h2><ol class="pieces pieces--seances" reversed>${items.map(une).join('')}</ol>`).join('\n');
}

// Journal : chaque chapitre de la campagne se referme sur un Livre (« livre: oui »), qui sert d'entrée au chapitre ;
// ses entrées (même « chapitre: N ») sont repliées dessous. Un chapitre sans Livre (en cours) les montre dépliées.
function elementJournal(it) {
  const m = it.meta, seance = partenaire('seances', m.ordre);   // une entrée porte le titre de sa séance
  const details = [seance ? '' : m.aventure, m.periode, duree(it.corps)].filter(Boolean).map((d) => `<span>${enLigne(d)}</span>`).join('');
  return `<li${attrSavoir(lireSavoir(m.savoir, it.url))}><a href="${it.url}"><span class="registre-liste__titre">${typo(echapper((seance || it).meta.titre))}</span></a>` +
    `<p class="registre-liste__details">${details}</p><p class="registre-liste__resume">${enLigne(m.resume || '')}</p>`;
}
function listeJournal() {
  const chapitres = new Map();
  for (const it of collections.journal) {
    const c = String(it.meta.chapitre || '');
    if (!chapitres.has(c)) chapitres.set(c, []);
    chapitres.get(c).push(it);
  }
  return `<ol class="registre-liste registre-liste--chapitres">` + [...chapitres.values()].map((items) => {
    const livre = items.find((it) => /^(oui|true)$/i.test(String(it.meta.livre || '')));
    const entrees = items.filter((it) => it !== livre);
    const sous = `<ol class="registre-liste registre-liste--sous">${entrees.map((it) => elementJournal(it) + '</li>').join('')}</ol>`;
    if (!livre) return `<li class="registre-chapitre"><span class="registre-liste__titre">Chapitre en cours</span>${sous}</li>`;
    const n = entrees.length;
    return elementJournal(livre).replace('<li', '<li class="registre-chapitre"') +
      `<details class="registre-chapitre__detail"><summary>Le détail, aventure par aventure (${n} journa${n > 1 ? 'ux' : 'l'})</summary>${sous}</details></li>`;
  }).join('') + `</ol>`;
}

// Documents : rangés selon qui les a écrits (« groupe: »), en signalant ceux qu'Isidoro a déjà (« en-main: oui »).
const GROUPES = ['Alcatar, son dieu et ses serviteurs', 'La Main Noire de Mintar', 'Les Bridgestone et la compagnie de Théodoric'];
function listeDocuments() {
  const groupes = new Map(GROUPES.map((g) => [g, []]));
  for (const it of collections.documents) {
    const g = it.meta.groupe || 'Autres pièces';
    if (!groupes.has(g)) groupes.set(g, []);
    groupes.get(g).push(it);
  }
  const un = (it) => {
    const m = it.meta;
    return `<li>${titrePiece(it)}<p class="piece__tete">${[m['en-main'] ? '<b>Isidoro l’a</b>' : '', enLigne(m.periode || ''), duree(it.corps)].filter(Boolean).join(' · ')}</p>` +
      `<p>${enLigne(m.resume || '')}</p><p class="piece__reperes">${enLigne(m.auteur || '')}.${m.regard ? ` <i>${enLigne(m.regard)}</i>` : ''}</p></li>`;
  };
  return [...groupes].filter(([, items]) => items.length).map(([g, items]) => `<h2 id="${slug(g)}">${typo(echapper(g))}</h2><ol class="pieces pieces--deux">${items.map(un).join('')}</ol>`).join('\n');
}

function liste(nom) {
  if (nom === 'dossiers') return listeDossiers(DOSSIERS);
  if (nom === 'liens') return listeLiens(RELATIONS, { dossiers: DOSSIERS, commun: EN_COMMUN, r: '' });
  if (nom === 'romans') return listeRomans(collections.bibliotheque, lireThemes(readFileSync(join(CONTENU, 'romans-themes.txt'), 'utf8'), collections.bibliotheque), enLigne);
  if (nom === 'regles') return listeRegles({ dossiers: DOSSIERS, enLigne, nomsDePages: new Map(Object.values(RUBRIQUES).flatMap((r) => r.onglets.map(([u, n]) => [u, n]))) });
  if (nom === 'seances') return listeSeances();
  if (nom === 'journal') return listeJournal();
  if (nom === 'documents') return listeDocuments();
  throw new Error(`Liste inconnue : <!-- liste:${nom} -->`);
}

// ---------------------------------------------------------------- fiches des personnages
// Dans personnages.md, chaque ligne des tableaux « Nom | Qui | Où il en est | Sources » devient une fiche :
// le nom, la première phrase de « Qui », « Où il en est », puis le reste et les sources, repliés.
// Le camp d'une section se déclare sur une ligne seule sous son titre, suivie d'une ligne vide :
// Au bout d'une ligne, une marque règle la place de la fiche :
//   <!-- en-ce-moment -->    aussi citée en tête de page      <!-- en-retrait -->   repliée en bas de sa section
//   Un mort passe seul en retrait, sauf <!-- au-premier-plan -->.
//   <!-- camp: allie -->   (allie, ennemi, neutre, mixte ou histoire : la couleur du bord des fiches)
const CAMPS = { allie: 'Allié', ennemi: 'Ennemi', neutre: 'Neutre', mixte: '', histoire: 'Histoire' };
const apercus = {}; // personnages.html#p-…, carte.html#l-… -> aperçu affiché en bulle quand on touche un nom lié
const cartesFiches = new Map(); // personnages.html#p-… -> { camp, campNom, section, qui, etat }, repris en tête des dossiers

// Coupe un fragment HTML après sa première phrase (point suivi d'une majuscule), sans couper un lien ni une balise.
function premierePhrase(html) {
  let pos = 0, dansLien = 0;
  for (const m of html.split(/(<[^>]+>)/)) {
    if (m.startsWith('<')) {
      if (/^<a\b/i.test(m)) dansLien++;
      else if (/^<\/a>/i.test(m)) dansLien = Math.max(0, dansLien - 1);
    } else if (!dansLien) {
      const r = /[.!]\s+(?=[A-ZÀ-ÖØ-Þ«])/u.exec(m);
      if (r) { const coupe = pos + r.index + 1; return [html.slice(0, coupe), html.slice(coupe).trim()]; }
    }
    pos += m.length;
  }
  return [html, ''];
}
const texteCourt = (html, max = 240) => {
  const t = texteBrut(html);
  if (t.length <= max) return t;
  const coupe = t.slice(0, max);
  const fin = Math.max(coupe.lastIndexOf('. '), coupe.lastIndexOf(' ; '));
  return (fin > max / 2 ? coupe.slice(0, fin + 1) : coupe.replace(/\s+\S*$/, '')) + ' …';
};

function fichesPersonnages(html) {
  const pris = new Set();
  const enCeMoment = [];
  let section = '', camp = '';
  return html.replace(/<h2 id="[^"]+">([\s\S]*?)<\/h2>|<!--\s*camp:\s*([\w-]+)\s*-->|<div class="tableau"><table>([\s\S]*?)<\/table><\/div>/g, (tout, titre, nouveau, table) => {
    if (titre !== undefined) { section = texteBrut(titre); camp = ''; return tout; }
    if (nouveau !== undefined) {
      if (!(nouveau in CAMPS)) throw new Error(`personnages.md : camp inconnu « ${nouveau} ». Valeurs possibles : ${Object.keys(CAMPS).join(', ')}.`);
      camp = nouveau; return '';
    }
    if (!/<th[^>]*>Nom<\/th>/.test(table)) return tout;
    const rangs = [...table.matchAll(/<tr(?:\s[^>]*)?>([\s\S]*?)<\/tr>/g)]
      .map((r) => [...r[1].matchAll(/<td>([\s\S]*?)<\/td>/g)].map((c) => c[1])).filter((c) => c.length >= 2);
    const cartes = { devant: [], retrait: [] };
    for (const [nom, qui = '', etat = '', sources = '', marque = ''] of rangs) {
      const id = idFiche(texteCellule(nom.replace(/&nbsp;/g, ' ')));
      const ancre = pris.has(id) ? '' : (pris.add(id), ` id="${id}"`);
      const [tete, reste] = premierePhrase(qui);
      const mort = /^\s*<span class="etat etat--mort">/.test(etat);
      if (ancre) {
        apercus[`personnages.html#${id}`] = { n: texteBrut(nom), c: [CAMPS[camp], section].filter(Boolean).join(' · '), q: texteCourt(tete), e: texteCourt(etat, 200) };
        cartesFiches.set(`personnages.html#${id}`, { camp: camp || 'neutre', campNom: CAMPS[camp], section, qui, etat });
      }
      const plus = (reste ? `<p>${reste}</p>` : '') + (sources ? `<p class="fiche__sources"><span class="fiche__label">Sources</span> ${sources}</p>` : '');
      if (/en-ce-moment/.test(marque)) enCeMoment.push(`<li><a href="#${id}">${nom}</a></li>`);
      const retrait = /en-retrait/.test(marque) || (mort && !/au-premier-plan|en-ce-moment/.test(marque));
      // Le titre garde la forme <h3 id="…"> sans autre attribut : la recherche découpe la page sur ces titres.
      cartes[retrait ? 'retrait' : 'devant'].push(`<article class="fiche${mort ? ' fiche--mort' : ''}"><h3${ancre}>${nom}</h3>` +
        (tete ? `<p class="fiche__qui">${tete}</p>` : '') +
        (etat ? `<p class="fiche__etat"><span class="fiche__label">Où il en est</span> ${etat}</p>` : '') +
        (plus ? `<details class="fiche__plus"><summary>${reste ? 'Plus de détails et sources' : 'Sources'}</summary>${plus}</details>` : '') +
        `<p class="fiche__pied">${ancre ? versDossier(etiquetteFiche.get(`personnages.html#${id}`)) : ''}</p></article>`);
    }
    const grille = (c) => `<div class="fiches${camp ? ` fiches--${camp}` : ''}">${c.join('')}</div>`;
    return (cartes.devant.length ? grille(cartes.devant) : '') +
      (cartes.retrait.length ? `<details class="repli repli--retrait"><summary><span class="repli__titre">En retrait</span></summary><div class="repli__corps">${grille(cartes.retrait)}</div></details>` : '');
  }).replace(/<!--\s*en-ce-moment\s*-->/, () => `<nav class="en-ce-moment" aria-label="Ceux qui comptent dans la suite"><p>En ce moment</p><ul>${enCeMoment.join('')}</ul></nav>`);
}

// Lieux : la description de l'index de la carte, pour la même bulle d'aperçu et la tête de leur dossier.
const cartesLieux = new Map(); // carte.html#l-… -> { desc, zone }
{
  let zone = '';
  for (const m of readFileSync(join(CONTENU, 'pages', 'carte.html'), 'utf8').matchAll(/<h[23][^>]*>([\s\S]*?)<\/h[23]>|<li id="(l-[\w-]+)"[^>]*>\s*<b class="lieu__nom">([^<]+)<\/b>[\s\S]*?<span class="lieu__desc">([\s\S]*?)<\/span>/g)) {
    if (m[1] !== undefined) { zone = texteBrut(m[1]); continue; }
    apercus[`carte.html#${m[2]}`] = { n: texteBrut(m[3]), c: 'Lieu', q: texteCourt(m[4], 260), e: '' };
    cartesLieux.set(`carte.html#${m[2]}`, { desc: typo(m[4]), zone });
  }
}

// Pages de référence où les noms deviennent des liens, et ce qui y sépare deux « premières mentions ».
const SECTION = /^<h[23]\b/i;
const COUPES = {
  'prochaine-seance.html': SECTION, 'chez-malakar.html': SECTION, 'recoupements.html': SECTION, 'personnages.html': /^<article\b/i, 'carte.html': /^<li\b/i, 'chronologie.html': /^<li\b/i, 'isidoro.html': SECTION,
  'progression.html': SECTION, 'regles.html': SECTION, 'lames-de-tymora.html': SECTION, 'operation-kzelter.html': SECTION, 'archives.html': SECTION,
};
// Sous chaque recoupement : les intrigues, objets et règles qu'il touche (les personnes et les lieux sont liés dans son texte).
function etiqueterRecoupements(html) {
  const passages = parPage.get('recoupements.html') || [];
  return html.replace(/<section class="recoupement">([\s\S]*?)<\/section>/g, (tout, corps) => {
    const id = (corps.match(/<h3 id="([^"]+)"/) || [])[1], n = new Map();
    for (const p of passages) if (p.url.endsWith('#' + id)) for (const [e, m] of p.etiquettes) if (['intrigue', 'objet', 'regle', 'creature'].includes(m.e.famille) && DOSSIERS.has(e)) n.set(e, m.e);
    return n.size ? `<section class="recoupement">${corps}<p class="etiquettes">${[...n.values()].map((e) => lienEtiquette(e, DOSSIERS, '')).join('')}</p></section>` : tout;
  });
}
const listeDe = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);

for (const f of readdirSync(join(CONTENU, 'pages')).filter((f) => /\.(html|md)$/.test(f))) {
  const { meta, corps } = lireEnTete(readFileSync(join(CONTENU, 'pages', f), 'utf8'));
  const sortie = meta.sortie || f.replace(/\.md$/, '.html');
  if (meta.redirection) {
    // Ancienne adresse : renvoie vers la nouvelle page, en gardant l'ancre (#…).
    const cible = echapper(meta.redirection);
    ecrire(sortie, `<!doctype html>\n<html lang="fr"><head><meta charset="utf-8"><title>${echapper(meta.titre || 'Redirection')}</title>` +
      `<meta name="robots" content="noindex"><link rel="canonical" href="${cible}"><meta http-equiv="refresh" content="0; url=${cible}">` +
      // L'ancre de l'ancienne adresse (#…) remplace celle de la redirection, s'il y en a une.
      `<script>location.replace(location.hash ? ${JSON.stringify(meta.redirection.split('#')[0])} + location.hash : ${JSON.stringify(meta.redirection)});</script></head>` +
      `<body><p>Cette page a déménagé : <a href="${cible}">${echapper(meta.titre || meta.redirection)}</a>.</p></body></html>\n`);
    continue;
  }
  const source = f.endsWith('.md') ? markdown(corps, []) : typoHtml(corps);
  let html = source.replace(/<!--\s*liste:(\w+)\s*-->/g, (_, n) => liste(n))
    .replace(/(?:<p>)?<!--\s*maintenant:([\w-]+)\s*-->(?:<\/p>)?/g, (_, type) => maintenant(type)).replace('<!-- annuaire -->', annuaire);
  if (sortie === 'personnages.html') html = fichesPersonnages(html);
  if (sortie === 'chronologie.html') html = daterFrise(ancrerFrise(html));
  if (sortie === 'recoupements.html') html = etiqueterRecoupements(html);
  if (sortie === 'carte.html') html = html.replace('<!-- trajets -->', () => listeTrajets(TRAJETS, enLigne));
  html = html.replace(/<!-- trajet:([\w-]+) -->/g, (_, cle) => {
    const trajet = TRAJETS.find((t) => t.cle === cle);
    if (!trajet) throw new Error(`${sortie} : trajet inconnu « ${cle} »`);
    return voirTrajets([{ trajet }], '');
  });
  if (sortie === 'carte.html') html = html.replace(/(<li id="(l-[\w-]+)"[^>]*>[\s\S]*?)<\/li>/g, (_, li, id) => { const e = etiquetteFiche.get(`carte.html#${id}`); return `${li}${surPlace(e)} ${versDossier(e)}</li>`; });
  // Un tableau de dates à venir dit combien de jours il reste (assets/js/site.js recompte si l'on a réglé la date dans le calendrier).
  if (sortie === 'prochaine-seance.html') html = html.replace(/<td>([^<]+)<\/td>/g, (tout, t) => {
    const [d] = lireDates(t), ecart = d && !d.debut && d.fin === t.length && CALENDRIER.ecart(d.jours[0]);
    return ecart ? `<td>${t} <small class="dans" data-jour="${d.jours[0]}" data-depuis="${CALENDRIER.donnees.aujourdhui}">${ecart}</small></td>` : tout;
  });
  if (COUPES[sortie]) html = lier(html, { coupe: COUPES[sortie], page: sortie });
  if (COUPES[sortie] && !['personnages.html', 'carte.html', 'chronologie.html'].includes(sortie)) html += pourRecouper(parPage.get(sortie) || [], { visibles: 14 });
  html = compterReplis(html);
  const entete = meta.titre && meta.entete !== 'non'
    ? enteteDePage({ titre: meta.titre, sousTitre: meta['sous-titre'], r: '' }) : '';
  if (meta['a-jour']) html = `<p class="a-jour">À jour de l’aventure ${echapper(meta['a-jour'])}</p>` + html;
  if (sortie === '404.html') html = html.replace(/href="(?!#|\/|https?:)/g, `href="${new URL(SITE).pathname}`);
  const cote = meta.sommaire === 'oui' ? sommaireDeCote(html) : '';
  const corpsPage = meta.cadre === 'non' ? html : `<div class="page${cote ? ' page--sommaire' : ''}">${entete}${cote}${html}</div>`;
  ecrire(sortie, gabarit({ chemin: sortie, titre: meta.titre || "Accueil", description: meta.description, corps: corpsPage, classe: `page-${basename(sortie, '.html')}`, rubrique: meta.rubrique || '', actif: meta.onglet || sortie, scripts: listeDe(meta.scripts), styles: listeDe(meta.styles) }));
  releverAncres(sortie, html);
}

// ---------------------------------------------------------------- dossiers
// Une page par étiquette, remplie d'elle-même (voir src/dossiers.mjs). Un dossier qui n'a plus de passage disparaît.
{
  const contexte = { dossiers: DOSSIERS, fiches: cartesFiches, lieux: cartesLieux, noms: lireNomsRomans(), contenu: CONTENU, trajets: TRAJETS, passages: passagesPar(TRAJETS), relations: RELATIONS, commun: EN_COMMUN,
    regles: { par: reglesParEtiquette(), adresse: adresseRegle, source: sourceRegle, nom: (x) => enLigne(x.nom), bref: (x) => enLigne(brefDe(x)) },
    romans: new Map(collections.bibliotheque.map((it) => [+it.meta.ordre, { titre: it.meta.titre, url: it.url }])) };
  const ecrits = new Set();
  for (const d of DOSSIERS.values()) {
    const p = pageDossier(d, contexte);
    ecrire(p.chemin, gabarit({ chemin: p.chemin, titre: p.titre, description: p.description, corps: p.corps, classe: 'page-dossier', rubrique: 'dossiers', actif: 'dossiers.html' }));
    ecrits.add(basename(p.chemin));
  }
  for (const f of readdirSync(join(RACINE, 'dossiers'))) if (f.endsWith('.html') && !ecrits.has(f)) unlinkSync(join(RACINE, 'dossiers', f));
}

// Un lien entre deux noms doit pouvoir se vérifier : une source qui existe, ou au moins un passage du site qui cite les deux.
for (const l of RELATIONS.liens) {
  const [page, ancre] = l.source.split('#'), ou = `relations.txt, ligne ${l.ligne} (${l.a.nom}, ${l.b.nom})`;
  if (l.source && !(existsSync(join(RACINE, page)) && (!ancre || readFileSync(join(RACINE, page), 'utf8').includes(` id="${ancre}"`)))) console.warn(`${ou} : la source « ${l.source} » n'existe pas dans le site.`);
  if (!l.source && !EN_COMMUN(l.a.id, l.b.id)) console.warn(`${ou} : aucun passage ne cite les deux, il faut une source.`);
}

// ---------------------------------------------------------------- recherche et croisements
// src/contenu/mots-cles.txt : des mots invisibles sur le site, mais trouvés par la recherche.
//   [page.html#ancre]              -> les lignes suivantes (mots séparés par des virgules) s'attachent à cette section
//   = mot, variante, synonyme      -> une recherche sur l'un trouve aussi les autres (orthographes, fautes de dictée, VO)
{
  const synonymes = [], motsCles = [];
  let cible = null;
  readFileSync(join(CONTENU, 'mots-cles.txt'), 'utf8').replace(/\r/g, '').split('\n').forEach((ligne, n) => {
    const l = ligne.trim();
    if (!l || l.startsWith('#')) { if (!l) cible = null; return; }
    let m;
    if (l.startsWith('=')) { synonymes.push(l.slice(1).split(',').map((s) => s.trim()).filter(Boolean)); return; }
    if ((m = l.match(/^\[([^\]]+)\]/))) { cible = { u: m[1].trim(), mots: '' }; motsCles.push(cible); if (!ancres.has(cible.u)) console.warn(`mots-cles.txt, ligne ${n + 1} : la cible « ${cible.u} » n'existe pas dans le site.`); return; }
    if (!cible) throw new Error(`mots-cles.txt, ligne ${n + 1} : des mots-clés sans [page#ancre] au-dessus.`);
    cible.mots = [cible.mots, l].filter(Boolean).join(', ');
  });
  const { principal, romans } = donneesNavigateur({ passages: PASSAGES, dossiers: DOSSIERS, resumes, ancres, motsCles, synonymes, noms: lireNomsRomans(), contenu: CONTENU, relations: RELATIONS });
  ecrire('assets/js/passages.js', '// Généré par src/build.mjs\nwindow.PASSAGES = ' + JSON.stringify(principal) + ';\n');
  ecrire('assets/js/passages-romans.js', '// Généré par src/build.mjs\nwindow.PASSAGES_ROMANS = ' + JSON.stringify(romans) + ';\n');
  console.log(`Site généré : ${principal.sections.length} sections, ${principal.passages.length} passages, ${DOSSIERS.size} dossiers.`);
}

// ------------------------------------------------------------ catalogue des objets et des sorts
// Relevés copiés de l'inventaire (voir README) ; les colonnes deviennent des tableaux courts, lus par assets/js/catalogue.js.
{
  const lire = (f) => readFileSync(join(CONTENU, 'catalogue', f), 'utf8');
  const tableau = (f) => {
    const [tete, ...lignes] = lire(f).trimEnd().split('\n').map((l) => l.split('\t'));
    return lignes.map((l) => Object.fromEntries(tete.map((c, i) => [c, l[i] || ''])));
  };
  const { livres, usages } = JSON.parse(lire('reperes.json'));
  const etiquettes = (x) => x.usages.split(',').filter(Boolean);
  // Étiquettes au format commun du site (famille:clé) ; les familles propres au catalogue
  const marques = (x) => (x.etiquettes || '').split(',').filter(Boolean);
  const nombre = (v) => (v === '' ? null : v === '?' ? v : Number(v));
  const verifier = (x) => {
    if (!livres[x.livre]) throw new Error(`Catalogue : livre inconnu « ${x.livre} » (${x.nom}).`);
    for (const e of (x.etiquettes || '').split(',').filter(Boolean)) if (!/^(ecole|branche|registre|domaine|type|emplacement|bonus|intrigue|personnage|lieu|faction|divinite|creature|objet):[a-z0-9-]+$/.test(e)) throw new Error(`Catalogue : étiquette mal écrite « ${e} » (${x.nom}).`);
    for (const u of etiquettes(x)) if (!usages[u]) throw new Error(`Catalogue : usage inconnu « ${u} » (${x.nom}).`);
    return x;
  };
  const objets = tableau('objets.tsv').map(verifier), sorts = tableau('sorts.tsv').map(verifier);
  const missions = JSON.parse(lire('missions.json'));
  for (const m of Object.values(missions)) m.besoins = m.besoins.map(([nom, u]) => [nom, u.split(' ')]);
  const cites = new Set([...objets, ...sorts].map((x) => x.livre));
  const donnees = {
    livres: Object.fromEntries(Object.entries(livres).filter(([k]) => cites.has(k)).map(([k, [nom, regles]]) => [k, [typo(nom), regles]])),
    usages, missions,
    objets: objets.map((o) => [typo(o.nom), nombre(o.prix_po), o.prix, o.livre, o.page, etiquettes(o), typo(o.effet), marques(o)]),
    sorts: sorts.map((s) => [typo(s.nom), s.niveaux, s.livre, s.page, etiquettes(s), typo(s.effet), Number(s.nls), nombre(s.parchemin), nombre(s.parchemin_divin), nombre(s.baguette), nombre(s.potion), nombre(s.composante), marques(s), s.domaines ? s.domaines.split(', ') : [], nombre(s.cloitre || '')]),
    dossiers: [...DOSSIERS.keys()].filter((id) => /^(creature|intrigue|objet):/.test(id)),
  };
  ecrire('assets/js/catalogue-donnees.js', '// Généré par src/build.mjs\nwindow.CATALOGUE = ' + JSON.stringify(donnees) + ';\n');
  const page = join(RACINE, 'catalogue.html');
  const scripts = ['catalogue-donnees.js', 'catalogue.js'].map((f) => `<script src="assets/js/${f}?v=${versionDe('assets/js/' + f)}"></script>`).join('\n');
  ecrire('catalogue.html', readFileSync(page, 'utf8').replace('<!-- catalogue:scripts -->', scripts));
}

// Aperçus (assets/js/apercus.js) : ce que dit la bulle quand on touche un nom lié, rangé par adresse.
{
  const { fiches, livres } = lireCatalogue(CONTENU), catalogue = new Map(fiches.map((x) => [`catalogue.html#fiche=${encodeURIComponent(x.id)}`, x]));
  const regles = new Map(lireRegles().lignes.map((l) => [adresseRegle(l), l]));
  const parAdresse = new Map([...DOSSIERS.values()].map((d) => [adresse(d.e), d]));
  const textes = {};
  for (const u of [...ADRESSES_LIEES].sort()) {
    const e = etiquetteFiche.get(u), d = e ? DOSSIERS.get(e.id) : parAdresse.get(u), x = catalogue.get(u);
    if (regles.has(u)) { const l = regles.get(u); textes[u] = { n: texteCellule(typo(l.nom)), c: natureDe(l), q: texteBrut(enLigne(brefDe(l))), e: '', s: typo(ouLire(l)) }; }
    else if (x) textes[u] = { n: typo(x.nom), c: x.sorte === 'sort' ? 'Sort' : 'Objet', q: typo(x.effet ? x.effet[0].toUpperCase() + x.effet.slice(1) : ''), e: '', s: typo([x.sorte === 'sort' ? x.niveaux : /^\d+$/.test(x.prix_po) ? `${x.prix_po} po` : x.prix, `${(livres[x.livre] || [x.livre])[0]}, p. ${x.page}`].filter(Boolean).join(' · ')) };
    else if (e && apercus[u]) textes[u] = { ...apercus[u], ...(d ? { i: e.id, d: d.nombre } : {}) };
    else if (d) textes[u] = { n: typo(d.e.nom), c: NOM_FAMILLE[d.e.famille], q: typo(d.e.phrase || ''), e: '', d: d.nombre };
  }
  for (const j of JOURS_LIES) textes[adresseJour(j)] = CALENDRIER.apercu(j);
  ecrire('assets/js/apercus.js', '// Généré par src/build.mjs\nwindow.APERCUS = ' + JSON.stringify(textes) + ';\n');
}
{
  const perimees = annotations().filter((a) => a.passes.length).length + pagesEnRetard().length;
  if (perimees) console.warn(`${perimees} information(s) périmée(s) à retirer ou à réécrire : node src/perimes.mjs`);
}

// ------------------------------------------------------------ lecture hors ligne
// sw.js : modèle src/sw.js + la liste des fichiers gardés d'avance sur l'appareil, avec leur empreinte
// (seuls ceux qui ont changé sont repris à la mise à jour), puis les dossiers, plus tard et plus doucement. Les romans,
// les PDF, les photos et les tuiles de la carte sont trop lourds : ils ne sont gardés qu'une fois ouverts.
{
  const dossier = (d, motif) => readdirSync(join(RACINE, d)).filter((f) => motif.test(f)).map((f) => (d ? d + '/' : '') + f);
  const gardes = [
    ...dossier('', /\.html$/).filter((f) => !f.startsWith('bibliotheque-') && f !== '404.html'), 'manifest.webmanifest',
    ...['seances', 'journal', 'documents'].flatMap((d) => dossier(d, /\.html$/)),
    ...dossier('assets/css', /\.css$/), ...dossier('assets/js', /\.js$/).filter((f) => !/passages-romans/.test(f)), ...dossier('assets/fonts', /\.woff2$/),
    'assets/img/soleil.svg', 'assets/img/icone-192.png', 'assets/carte/faerun-apercu.webp', 'assets/carte/traces.svg',
  ].sort();
  // Une page dont seul le « ?v= » d'une feuille de style ou d'un script a changé reste la même : sw.js n'en tient pas compte.
  const empreinte = (f) => (/\.html$/.test(f) ? createHash('sha1').update(readFileSync(join(RACINE, f), 'utf8').replace(/\?v=[0-9a-f]{8}/g, '')).digest('hex').slice(0, 8) : versionDe(f));
  const liste = (l) => JSON.stringify(Object.fromEntries(l.map((f) => [f, empreinte(f)])), null, 1);
  ecrire('sw.js', '// Généré par src/build.mjs à partir de src/sw.js\nconst FICHIERS = ' + liste(gardes) + ';\nconst ENSUITE = ' + liste(dossier('dossiers', /\.html$/).sort()) + ';\n' + readFileSync(join(RACINE, 'src', 'sw.js'), 'utf8'));
}

// ------------------------------------------------------------ archive complète
// registre-isidoro.zip : tout le registre, rangé par sections. Archive déterministe
// (date fixe, ordre trié) pour ne pas changer à chaque build si rien n'a bougé.
// Elle n'est pas dans le dépôt (46 Mo) : GitHub la fabrique à chaque publication. En local : node src/build.mjs --archive
if (process.env.GITHUB_ACTIONS || process.argv.includes('--archive')) {
  const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc32 = (b) => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const entrees = [];
  const ajouter = (nom, donnees) => entrees.push({ nom, donnees: Buffer.isBuffer(donnees) ? donnees : Buffer.from(donnees) });
  const parcourir = (dossier, rel = '') => readdirSync(join(dossier, rel), { withFileTypes: true })
    .flatMap((e) => e.isDirectory() ? parcourir(dossier, join(rel, e.name)) : [join(rel, e.name).replace(/\\/g, '/')]).sort();
  const copier = (src, dest, filtre = () => true) => { if (existsSync(src)) parcourir(src).filter(filtre).forEach((f) => ajouter(`${dest}/${f}`, readFileSync(join(src, f)))); };
  const P = 'registre-isidoro';
  ajouter(`${P}/LISEZMOI.txt`, [
    "Les Lames de Tymora : archive complète de la campagne",
    `Générée le ${new Date().toISOString().slice(0, 10)}.`, '',
    '1-Textes/       Tous les textes en Markdown : séances, journal d\'Isidoro, documents de campagne, pages (personnages, lieux, fiche, règles, chronologie...).',
    '2-PDF/          Les documents de campagne d\'origine (PDF).',
    '3-Images/       Plans, cartes, fiches de personnage.',
    '4-Site/         Le site complet : ouvrir 4-Site/index.html dans un navigateur, sans connexion.', '',
  ].join('\r\n'));
  [['seances', 'Seances'], ['journal', 'Journal-d-Isidoro'], ['documents', 'Documents'], ['pages', 'Pages']]
    .forEach(([d, n]) => copier(join(CONTENU, d), `${P}/1-Textes/${n}`));
  copier(join(RACINE, 'assets/pdf'), `${P}/2-PDF`);
  copier(join(RACINE, 'assets/img'), `${P}/3-Images`);
  copier(RACINE, `${P}/4-Site`, (f) => !f.startsWith('.git') && !f.startsWith('src/') && f !== 'registre-isidoro.zip' && !/\.(bat|md)$/.test(f));
  entrees.sort((a, b) => (a.nom < b.nom ? -1 : 1));
  const locaux = [], centraux = []; let decalage = 0;
  const DATE = 0x5D21, HEURE = 0; // 1er septembre 2026, fixe
  for (const { nom, donnees } of entrees) {
    const n = Buffer.from(nom, 'utf8'), comp = deflateRawSync(donnees, { level: 9 }), c = crc32(donnees);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8);
    h.writeUInt16LE(HEURE, 10); h.writeUInt16LE(DATE, 12); h.writeUInt32LE(c, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(donnees.length, 22); h.writeUInt16LE(n.length, 26);
    const ce = Buffer.alloc(46); ce.writeUInt32LE(0x02014b50, 0); ce.writeUInt16LE(20, 4); ce.writeUInt16LE(20, 6); h.copy(ce, 8, 6, 28); ce.writeUInt32LE(decalage, 42);
    locaux.push(h, n, comp); centraux.push(ce, n); decalage += 30 + n.length + comp.length;
  }
  const central = Buffer.concat(centraux), fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(entrees.length, 8); fin.writeUInt16LE(entrees.length, 10); fin.writeUInt32LE(central.length, 12); fin.writeUInt32LE(decalage, 16);
  writeFileSync(join(RACINE, 'registre-isidoro.zip'), Buffer.concat([...locaux, central, fin]));
  console.log(`Archive : registre-isidoro.zip (${entrees.length} fichiers).`);
}
