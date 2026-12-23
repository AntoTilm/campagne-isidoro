// Génère le site des Lames de Tymora (registre de la campagne) à partir de src/contenu.
// Usage : node src/build.mjs   (aucune dépendance, Node 18 ou plus)
//
//   src/contenu/pages/*.html       fragments HTML (accueil, personnages, lieux…)
//   src/contenu/seances/*.md       résumés de séance        -> seances/<nom>.html
//   src/contenu/journal/*.md       journal d'Isidoro        -> journal/<nom>.html
//   src/contenu/documents/*.md     documents de campagne    -> documents/<nom>.html
//
// Chaque fichier commence par un en-tête « --- clé: valeur --- ».

import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { annotations, pagesEnRetard, sansAnnotations } from './perimes.mjs';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
// Version des feuilles de style et scripts (empreinte du contenu) : un changement s'affiche sans attendre le cache du navigateur
const versionDe = (f) => createHash('sha1').update(readFileSync(join(RACINE, f))).digest('hex').slice(0, 8);
const V_CSS = versionDe('assets/css/site.css'), V_JS = versionDe('assets/js/site.js');
const CONTENU = join(RACINE, 'src', 'contenu');

// Trois rubriques dans la barre de navigation ; chacune peut avoir des onglets.
// Le journal d'Isidoro est rangé avec les séances : chaque séance renvoie à son entrée de journal (même « ordre »).
const RUBRIQUES = {
  campagne: { lien: 'seances.html', titre: 'La campagne', onglets: [['seances.html', 'Les séances'], ['journal.html', 'Le journal'], ['prochaine-seance.html', 'La suite'], ['catalogue.html', 'Objets et sorts'], ['archives.html', 'Archives']] },
  monde: { lien: 'personnages.html', titre: 'Le monde', onglets: [['personnages.html', 'Personnages'], ['carte.html', 'Carte et lieux'], ['chronologie.html', 'Chronologie'], ['recoupements.html', 'Recoupements'], ['documents.html', 'Documents'], ['bibliotheque.html', 'Romans']] },
  heros: { lien: 'isidoro.html', titre: 'Les héros', onglets: [['isidoro.html', 'Isidoro'], ['progression.html', 'Progression'], ['regles.html', 'Règles'], ['lames-de-tymora.html', 'Les Lames de Tymora']] },
};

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

const echapper = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const sansAccents = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

const slug = (s) => sansAccents(String(s).replace(/<[^>]+>/g, '').replace(/\*/g, '').replace(/œ/g, 'oe').replace(/Œ/g, 'Oe'))
  .toLowerCase().replace(/['’]/g, '-').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  .slice(0, 60) || 'section';

// Espaces fines insécables de la typographie française.
const typoHtml = (html) => html.replace(/>([^<]+)</g, (m, t) => '>' + typo(t) + '<');
const typo = (s) => s
  .replace(/([A-Za-zÀ-ÿ])'/g, '$1’')
  .replace(/(\d) - (\d)/g, '$1 – $2')
  .replace(/(\d) (\d{3})(?!\d)/g, '$1\u202F$2')
  .replace(/ ([;:!?»])/g, ' $1')
  .replace(/« /g, '« ');

function lireEnTete(brut) {
  const source = sansAnnotations(brut); // <!-- jusque: … --> : voir src/contenu/reperes.txt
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
      out.push(`<aside class="registre registre--${type}"${attrSavoir(savoir)}><p class="registre__etiquette">${ETIQUETTES[type] || type}</p>${aide}${interieur}</aside>`);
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

function gabarit({ chemin, titre, description, corps, classe = '', rubrique = '', actif = '', savoirPage = '' }) {
  const prof = chemin.split('/').length - 1;
  const r = prof ? '../'.repeat(prof) : '';
  const nav = Object.entries(RUBRIQUES).map(([cle, rub]) =>
    `<li><a href="${r}${rub.lien}"${cle === rubrique ? ' aria-current="page"' : ''}>${typo(echapper(rub.titre))}</a></li>`).join('');
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${echapper(titre)} · Les Lames de Tymora</title>
<meta name="description" content="${echapper(description || '')}">
<link rel="stylesheet" href="${r}assets/css/site.css?v=${V_CSS}">
<link rel="icon" href="${r}assets/img/soleil.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${r}assets/img/icone-192.png">
<link rel="manifest" href="${r}manifest.webmanifest">
<meta name="theme-color" content="#1F1C36">
<script>document.documentElement.classList.add('js');</script>
</head>
<body class="${classe}" data-racine="${r}">
<a class="evitement" href="#contenu">Aller au contenu</a>
<header class="bandeau">
  <div class="bandeau__haut">
    <a class="marque" href="${r}index.html"><span class="marque__soleil" aria-hidden="true"></span>Les Lames de Tymora</a>
    <div class="bandeau__outils">
      <button type="button" class="recherche__ouvrir" aria-label="Rechercher dans le registre" aria-expanded="false" aria-controls="recherche-zone"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15.5 15.5 21 21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
      <div class="recherche" id="recherche-zone" role="search">
        <label class="sr" for="recherche">Rechercher dans le registre</label>
        <input id="recherche" type="search" placeholder="Rechercher un nom, un lieu…" autocomplete="off" aria-controls="recherche-resultats">
        <div id="recherche-resultats" class="recherche__resultats" hidden></div>
      </div>
    </div>
  </div>
  <nav class="nav" aria-label="Rubriques du registre"><ul>${nav}</ul></nav>
</header>
<main id="contenu">
${onglets(rubrique, actif, r)}
${corps}
</main>
<footer class="pied">
  <p>Les Lames de Tymora, campagne D&amp;D 3.5 au Lac de Vapeur. Registre tenu pour Antoine et les deux tables ; généré par <code>src/build.mjs</code>.</p>
  <p class="pied__archive"><a class="telecharger__bouton" href="${r}registre-isidoro.zip" download>Tout télécharger (.zip)</a> <span>textes des séances, journal et documents, PDF et images d'origine, et le site complet consultable hors ligne.</span></p>
</footer>
<script src="${r}assets/js/site.js?v=${V_JS}"></script>
</body>
</html>
`;
}

function enteteDePage({ rubrique, rubriqueHref, titre, sousTitre, r }) {
  const fil = rubrique ? `<p class="fil"><a href="${r}${rubriqueHref}">${rubrique}</a></p>` : '';
  return `<div class="entete">${fil}<h1>${typo(echapper(titre))}</h1>${sousTitre ? `<p class="entete__sous">${enLigne(sousTitre)}</p>` : ''}</div>`;
}

function sommaire(titres) {
  if (titres.length < 3) return '';
  const lis = titres.map((t) => `<li class="n${t.niveau}"${attrSavoir(t.savoir)}><a href="#${t.id}">${t.texte}</a></li>`).join('');
  return `<nav class="sommaire" aria-label="Sommaire"><details open><summary>Sommaire</summary><ol>${lis}</ol></details></nav>`;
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

// La recherche respecte le point de vue : chaque morceau étiqueté est indexé à part, avec son savoir.
const recherche = [];

// Sépare les éléments portant data-savoir du reste du HTML (en tenant compte de l'imbrication).
function separerSavoirs(html) {
  const morceaux = [];
  let reste = '';
  let curseur = 0;
  const ouvrante = /<([a-z][a-z0-9]*)\b[^>]*\sdata-savoir="([^"]+)"[^>]*>/gi;
  let m;
  while ((m = ouvrante.exec(html))) {
    const nom = m[1].toLowerCase();
    const debutInterieur = m.index + m[0].length;
    const balises = new RegExp(`<(/?)${nom}\\b[^>]*>`, 'gi');
    balises.lastIndex = debutInterieur;
    let profondeur = 1, b, fin = html.length, finInterieur = html.length;
    while ((b = balises.exec(html))) {
      profondeur += b[1] ? -1 : 1;
      if (profondeur === 0) { finInterieur = b.index; fin = b.index + b[0].length; break; }
    }
    // Ancre : le dernier titre rencontré avant l'élément.
    const avant = html.slice(0, m.index);
    const titres = [...avant.matchAll(/<h[23] id="([^"]+)">([\s\S]*?)<\/h[23]>/g)];
    const dernier = titres[titres.length - 1];
    reste += html.slice(curseur, m.index) + ' ';
    morceaux.push({ savoir: m[2], html: html.slice(debutInterieur, finInterieur), ancre: dernier ? { id: dernier[1], titre: dernier[2] } : null });
    curseur = fin;
    ouvrante.lastIndex = fin;
  }
  reste += html.slice(curseur);
  return { reste, morceaux };
}

function texteBrut(html) {
  return html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<(\/(p|li|h\d|td|th|div|dd|dt|figcaption|tr)|br\s*\/?)>/g, ' ').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ').trim();
}

function indexer(url, titrePage, html, savoir = '', ancre = null) {
  const { reste, morceaux } = separerSavoirs(html);
  for (const m of reste.split(/(?=<h[23] id=")/)) {
    const t = m.match(/^<h[23] id="([^"]+)">([\s\S]*?)<\/h[23]>/);
    const texte = texteBrut(m);
    if (!texte) continue;
    const id = t ? t[1] : ancre && ancre.id;
    const sous = t ? t[2] : ancre ? ancre.titre : '';
    const entree = { p: titrePage, s: sous.replace(/<[^>]+>/g, ''), u: url + (id ? '#' + id : ''), x: texte };
    if (savoir) entree.v = savoir;
    recherche.push(entree);
  }
  for (const m of morceaux) indexer(url, titrePage, m.html, m.savoir, m.ancre || ancre);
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
const points = (m) => String(m.points || '').split('|').map((p) => p.trim()).filter(Boolean);

function chargerCollection(nom) {
  const dossier = join(CONTENU, nom);
  return readdirSync(dossier).filter((f) => f.endsWith('.md')).map((f) => {
    const { meta, corps } = lireEnTete(readFileSync(join(dossier, f), 'utf8'));
    return { nom: basename(f, '.md'), meta, corps, url: `${nom}/${basename(f, '.md')}.html` };
  }).sort((a, b) => (+a.meta.ordre || 0) - (+b.meta.ordre || 0));
}

const collections = Object.fromEntries(Object.keys(COLLECTIONS).map((n) => [n, chargerCollection(n)]));

// ---------------------------------------------------------------- liens automatiques vers les fiches
// Dans les séances et le journal, la première mention de chaque personnage (tableaux de personnages.md)
// et de chaque lieu (index de carte.html) devient un lien vers sa fiche. Un nom porté par deux fiches
// (« Kaelen ») n'est pas lié ; les fiches dont le nom commence par un article (« Le traqueur ») non plus.
const idFiche = (nom) => 'p-' + slug(nom);
const texteCellule = (s) => s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, '').replace(/\*|`/g, '').trim();
const PREFIXES = /^(Père|Mère|Frère|Sœur|Sir|Dame|Lady|Capitaine|Mastro|Maître|Seigneur|Comte|Comtesse)\s+/;
const NON_LIES = new Set(['Isidoro', 'Vaux']);
function entitesFiches() {
  const cles = new Map();
  const ajouter = (cle, href) => {
    cle = typo(cle.trim());
    if (cle.length < 4 || !/^\p{Lu}/u.test(cle) || NON_LIES.has(cle)) return;
    if (!cles.has(cle)) cles.set(cle, href);
    else if (cles.get(cle) !== href) cles.set(cle, null);
  };
  for (const ligne of readFileSync(join(CONTENU, 'pages', 'personnages.md'), 'utf8').split('\n')) {
    const m = ligne.match(/^\|\s*([^|]+?)\s*\|/);
    if (!m || /^:?-+:?$/.test(m[1]) || m[1] === 'Nom') continue;
    const nom = texteCellule(m[1]);
    if (/^(Le|La|Les)\s|^L['’]|^«/.test(nom)) continue;
    const href = `personnages.html#${idFiche(nom)}`;
    for (const partie of nom.replace(/«[^»]*»/g, '').split(/,\s*|\s+et\s+|\s*\(/)) {
      const p = partie.replace(/\)\s*$/, '').trim();
      const sansTitre = p.replace(PREFIXES, '');
      ajouter(p, href);
      if (sansTitre !== p) ajouter(sansTitre, href);
      const premier = sansTitre.split(/\s+/)[0];
      if (premier !== sansTitre && premier.length >= 5) ajouter(premier, href);
    }
  }
  const carte = readFileSync(join(CONTENU, 'pages', 'carte.html'), 'utf8');
  for (const m of carte.matchAll(/<li id="(l-[\w-]+)"[^>]*>\s*<b class="lieu__nom">([^<]+)<\/b>/g)) {
    ajouter(m[2].trim().replace(/^(Le|La|Les)\s+|^L['’]/, ''), `carte.html#${m[1]}`);
  }
  return new Map([...cles].filter(([, h]) => h));
}
const CIBLES = entitesFiches();
const echapperRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MOTIF_FICHES = new RegExp('(?<![\\p{L}\\p{N}])(?:' + [...CIBLES.keys()].sort((a, b) => b.length - a.length).map(echapperRegex).join('|') + ')(?![\\p{L}\\p{N}])', 'gu');
const SAUTER = /^<(a|h[1-6]|code|pre|script|style|summary|button|abbr)\b/i;
function lierFiches(html, r) {
  if (!CIBLES.size) return html;
  const faits = new Set();
  const pile = [];
  return html.split(/(<[^>]+>)/).map((m) => {
    if (m.startsWith('<')) {
      const ferm = m.match(/^<\/([a-z0-9]+)/i);
      if (ferm) { if (pile.length && pile[pile.length - 1] === ferm[1].toLowerCase()) pile.pop(); }
      else if (SAUTER.test(m) && !m.endsWith('/>')) pile.push(m.match(/^<([a-z0-9]+)/i)[1].toLowerCase());
      return m;
    }
    if (pile.length || !m.trim()) return m;
    return m.replace(MOTIF_FICHES, (nom) => {
      const href = CIBLES.get(nom);
      if (!href || faits.has(href)) return nom;
      faits.add(href);
      return `<a class="lien-fiche" href="${r}${href}">${nom}</a>`;
    });
  }).join('');
}

// ---------------------------------------------------------------- « Où nous en sommes », tiré de la dernière séance
// La séance la plus récente qui porte « maintenant: » (lieu) et « maintenant-date: » fournit le point
// de situation de l'accueil, du pense-bête et de la chronologie, avec son paragraphe « Où l'on s'est arrêté ».
function maintenant(type, r = '') {
  const s = [...collections.seances].filter((x) => x.meta.maintenant).sort((a, b) => (+b.meta.ordre || 0) - (+a.meta.ordre || 0))[0];
  if (!s) return '';
  const m = s.meta;
  const ligne = (s.corps.match(/^\*\*Où l['’]on s['’]est arrêté\*\*\s*:\s*(.+)$/m) || [])[1] || '';
  const texte = enLigne(ligne.charAt(0).toUpperCase() + ligne.slice(1));
  const date = m['maintenant-date'] || '';
  const lieuDate = typo(echapper([m.maintenant, date].filter(Boolean).join(', ')));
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
  ${texte} <a class="maintenant__lien" href="${r}${s.url}">L’essentiel de la dernière séance →</a></p>`;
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
      contenu = lierFiches(blocEss + allers + deroule, r);
    } else {
      contenu = markdown(it.corps, titres, idsPris);
      if (nom === 'journal' || nom === 'bibliotheque') contenu = lierFiches(contenu, r);
      if (nom === 'journal') {
        const seance = partenaire('seances', it.meta.ordre);
        if (seance) tete = `<a class="retour-seance" href="../${seance.url}">← L’essentiel de la séance</a>`;
      }
    }
    const prec = items[k - 1], suiv = items[k + 1];
    const suite = `<nav class="suite" aria-label="Pages voisines">${prec ? `<a class="suite__prec" href="${prec.nom}.html"><span>Précédent</span>${echapper(prec.meta.titre)}</a>` : '<span></span>'}${suiv ? `<a class="suite__suiv" href="${suiv.nom}.html"><span>Suivant</span>${echapper(suiv.meta.titre)}</a>` : ''}</nav>`;
    const cote = (nom === 'documents' ? ficheProvenance(it.meta, r) : nom === 'bibliotheque' ? ficheLivre(it.meta) : '') + sommaire(titres);
    const lienPdf = nom !== 'documents' && it.meta.pdf ? `<p class="original"><a href="${r}assets/pdf/${it.meta.pdf}">Ouvrir le document d'origine (PDF)</a></p>` : '';
    const corps = `<article class="lecture lecture--${nom}">
${enteteDePage({ rubrique: col.titre, rubriqueHref: col.index, titre: it.meta.titre, sousTitre: it.meta['sous-titre'], r })}
${nom === 'journal' ? `<p class="telecharger">${tete}<button type="button" class="telecharger__bouton" data-imprimer>Télécharger en PDF</button></p>` : ''}
<div class="lecture__grille">
<div class="lecture__cote">${cote}</div>
<div class="texte">${lienPdf}${contenu}</div>
</div>
${suite}
</article>`;
    const savoirPage = lireSavoir(it.meta.savoir, it.url);
    ecrire(it.url, gabarit({ chemin: it.url, titre: it.meta.titre, description: it.meta.resume, corps, classe: `page-${nom}`, rubrique: col.rubrique, actif: col.index, savoirPage }));
    indexer(it.url, it.meta.titre, contenu, savoirPage);
  });
}

// Listes générées, insérées dans les fragments par <!-- liste:nom -->
function listeSeances() {
  return `<ol class="registre-liste registre-liste--seances">` + collections.seances.map((it) => {
    const m = it.meta;
    const journal = partenaire('journal', m.ordre);
    const pts = points(m);
    const liens = [`<a href="${it.url}">L’essentiel</a>`];
    if (journal) liens.push(`<a href="${journal.url}"${attrSavoir(lireSavoir(journal.meta.savoir, journal.url))}>Journal d’Isidoro</a>`);
    if (extraireEssentiel(it.corps).reste.trim()) liens.push(`<a href="${it.url}#deroule">Déroulé complet</a>`);
    const etiquette = m.campagne || '';
    return `<li${attrSavoir(lireSavoir(m.savoir, it.url))}><a href="${it.url}"><span class="registre-liste__titre">${typo(echapper(m.titre))}</span></a>` +
      (etiquette ? `<span class="registre-liste__etiquette">${echapper(etiquette)}</span>` : '') +
      (m.periode ? `<p class="registre-liste__details"><span>${enLigne(m.periode)}</span></p>` : '') +
      (pts.length ? `<ul class="registre-liste__points">${pts.map((p) => `<li>${enLigne(p)}</li>`).join('')}</ul>` : `<p class="registre-liste__resume">${enLigne(m.resume || '')}</p>`) +
      `<p class="registre-liste__liens">${liens.join('')}</p></li>`;
  }).join('') + `</ol>`;
}

// Journal : chaque chapitre de la campagne se referme sur un Livre (« livre: oui »), qui sert d'entrée au chapitre ;
// ses entrées (même « chapitre: N ») sont repliées dessous. Un chapitre sans Livre (en cours) les montre dépliées.
function elementJournal(it) {
  const m = it.meta;
  const details = [m.periode, m.auteur].filter(Boolean).map((d) => `<span>${enLigne(d)}</span>`).join('');
  const etiquette = m.campagne || m.aventure || '';
  return `<li${attrSavoir(lireSavoir(m.savoir, it.url))}><a href="${it.url}"><span class="registre-liste__titre">${typo(echapper(m.titre))}</span></a>` +
    (etiquette ? `<span class="registre-liste__etiquette">${echapper(etiquette)}</span>` : '') +
    `<p class="registre-liste__resume">${enLigne(m.resume || '')}</p>` +
    (details ? `<p class="registre-liste__details">${details}</p>` : '');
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

// Bibliothèque : une section repliée par série (dans l'ordre de la collection), et la liste des livres liés à la campagne.
function elementLivre(it) {
  const m = it.meta;
  const details = [m.periode, m.auteur].filter(Boolean).map((d) => `<span>${enLigne(String(d))}</span>`).join('');
  const lien = String(m['lien-campagne'] || '').trim().toLowerCase();
  const etiquette = `n° ${m.ordre}` + (lien === 'fort' || lien === 'moyen' ? ` · lien ${lien} avec la campagne` : '');
  return `<li><a href="${it.url}"><span class="registre-liste__titre">${typo(echapper(m.titre))}</span></a>` +
    `<span class="registre-liste__etiquette">${echapper(etiquette)}</span>` +
    `<p class="registre-liste__resume">${enLigne(m.resume || '')}</p>` +
    (details ? `<p class="registre-liste__details">${details}</p>` : '') + `</li>`;
}
function listeBibliotheque() {
  const series = new Map();
  for (const it of collections.bibliotheque) {
    const s = String(it.meta.serie || '').trim() || 'Romans isolés';
    if (!series.has(s)) series.set(s, []);
    series.get(s).push(it);
  }
  return [...series.entries()].map(([s, items]) => {
    const n = items.length;
    return `<details class="repli repli--h3"><summary><h3 id="serie-${slug(s)}">${typo(echapper(s))}</h3><span class="repli__compte">${n} livre${n > 1 ? 's' : ''}</span></summary><div class="repli__corps"><ol class="registre-liste registre-liste--livres">${items.map(elementLivre).join('')}</ol></div></details>`;
  }).join('');
}
function listeBibliothequeCampagne() {
  const lien = (it) => String(it.meta['lien-campagne'] || '').trim().toLowerCase();
  const forts = [...collections.bibliotheque.filter((it) => lien(it) === 'fort'), ...collections.bibliotheque.filter((it) => lien(it) === 'moyen')];
  return forts.length ? `<ol class="registre-liste registre-liste--livres">${forts.map(elementLivre).join('')}</ol>` : '<p>Les fiches sont en cours de rédaction.</p>';
}

function liste(nom) {
  if (nom === 'bibliotheque') return listeBibliotheque();
  if (nom === 'bibliothequecampagne') return listeBibliothequeCampagne();
  if (nom === 'seances') return listeSeances();
  if (nom === 'journal') return listeJournal();
  return `<ol class="registre-liste">` + collections[nom].map((it) => {
    const m = it.meta;
    const details = [m.periode, m.auteur].filter(Boolean).map((d) => `<span>${enLigne(d)}</span>`).join('');
    const etiquette = m.campagne || m.aventure || '';
    return `<li${attrSavoir(lireSavoir(m.savoir, it.url))}><a href="${it.url}"><span class="registre-liste__titre">${typo(echapper(m.titre))}</span></a>` +
      (etiquette ? `<span class="registre-liste__etiquette">${echapper(etiquette)}</span>` : '') +
      `<p class="registre-liste__resume">${enLigne(m.resume || '')}</p>` +
      (details ? `<p class="registre-liste__details">${details}</p>` : '') + `</li>`;
  }).join('') + `</ol>`;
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
const apercus = {}; // ancre -> aperçu affiché en bulle quand on touche un nom dans les séances et le journal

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
      if (ancre) apercus[id] = { n: texteBrut(nom), c: [CAMPS[camp], section].filter(Boolean).join(' · '), q: texteCourt(tete), e: texteCourt(etat, 200) };
      const plus = (reste ? `<p>${reste}</p>` : '') + (sources ? `<p class="fiche__sources"><span class="fiche__label">Sources</span> ${sources}</p>` : '');
      if (/en-ce-moment/.test(marque)) enCeMoment.push(`<li><a href="#${id}">${nom}</a></li>`);
      const retrait = /en-retrait/.test(marque) || (mort && !/au-premier-plan|en-ce-moment/.test(marque));
      // Le titre garde la forme <h3 id="…"> sans autre attribut : la recherche découpe la page sur ces titres.
      cartes[retrait ? 'retrait' : 'devant'].push(`<article class="fiche${mort ? ' fiche--mort' : ''}"><h3${ancre}>${nom}</h3>` +
        (tete ? `<p class="fiche__qui">${tete}</p>` : '') +
        (etat ? `<p class="fiche__etat"><span class="fiche__label">Où il en est</span> ${etat}</p>` : '') +
        (plus ? `<details class="fiche__plus"><summary>${reste ? 'Plus de détails et sources' : 'Sources'}</summary>${plus}</details>` : '') + `</article>`);
    }
    const grille = (c) => `<div class="fiches${camp ? ` fiches--${camp}` : ''}">${c.join('')}</div>`;
    return (cartes.devant.length ? grille(cartes.devant) : '') +
      (cartes.retrait.length ? `<details class="repli repli--retrait"><summary><span class="repli__titre">En retrait</span></summary><div class="repli__corps">${grille(cartes.retrait)}</div></details>` : '');
  }).replace(/<!--\s*en-ce-moment\s*-->/, () => `<nav class="en-ce-moment" aria-label="Ceux qui comptent dans la suite"><p>En ce moment</p><ul>${enCeMoment.join('')}</ul></nav>`);
}

// Lieux : la description de l'index de la carte, pour la même bulle d'aperçu.
for (const m of readFileSync(join(CONTENU, 'pages', 'carte.html'), 'utf8').matchAll(/<li id="(l-[\w-]+)"[^>]*>\s*<b class="lieu__nom">([^<]+)<\/b>[\s\S]*?<span class="lieu__desc">([\s\S]*?)<\/span>/g)) {
  apercus[m[1]] = { n: texteBrut(m[2]), c: 'Lieu', q: texteCourt(m[3], 260), e: '' };
}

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
    .replace(/(?:<p>)?<!--\s*maintenant:([\w-]+)\s*-->(?:<\/p>)?/g, (_, type) => maintenant(type));
  if (sortie === 'personnages.html') html = fichesPersonnages(html);
  html = compterReplis(html);
  const entete = meta.titre && meta.entete !== 'non'
    ? enteteDePage({ titre: meta.titre, sousTitre: meta['sous-titre'], r: '' }) : '';
  if (meta['a-jour']) html = `<p class="a-jour">À jour de l’aventure ${echapper(meta['a-jour'])}</p>` + html;
  const corpsPage = meta.cadre === 'non' ? html : `<div class="page">${entete}${html}</div>`;
  const savoirPage = lireSavoir(meta.savoir, f);
  ecrire(sortie, gabarit({ chemin: sortie, titre: meta.titre || "Accueil", description: meta.description, corps: corpsPage, classe: `page-${basename(sortie, '.html')}`, rubrique: meta.rubrique || '', actif: meta.onglet || sortie, savoirPage }));
  indexer(sortie, meta.titre || 'Accueil', html, savoirPage);
}

// ---------------------------------------------------------------- mots-clés cachés
// src/contenu/mots-cles.txt : des mots invisibles sur le site, mais trouvés par la recherche.
//   [page.html#ancre] @isidoro     -> les lignes suivantes (mots séparés par des virgules) s'attachent à cette section,
//                                     pour le savoir indiqué (sans étiquette : la partie commune de la section)
//   = mot, variante, synonyme      -> une recherche sur l'un trouve aussi les autres (orthographes, fautes de dictée, VO)

const trierSavoir = (s) => (s || '').split(' ').filter(Boolean).sort().join(' ');
const synonymes = [];
const fichierMots = join(CONTENU, 'mots-cles.txt');
if (existsSync(fichierMots)) {
  let cible = null;
  const blocs = [];
  readFileSync(fichierMots, 'utf8').replace(/\r/g, '').split('\n').forEach((ligne, n) => {
    const l = ligne.trim();
    if (!l || l.startsWith('#')) { if (!l) cible = null; return; }
    let m;
    if (l.startsWith('=')) { synonymes.push(l.slice(1).split(',').map((s) => s.trim()).filter(Boolean)); return; }
    if ((m = l.match(/^\[([^\]]+)\]\s*(.*)$/))) { cible = { u: m[1].trim(), v: trierSavoir(lireSavoir(m[2], `mots-cles.txt, ligne ${n + 1}`)), mots: [] }; blocs.push(cible); return; }
    if (!cible) throw new Error(`mots-cles.txt, ligne ${n + 1} : des mots-clés sans [page#ancre] au-dessus.`);
    cible.mots.push(...l.split(',').map((s) => s.trim()).filter(Boolean));
  });
  for (const b of blocs) {
    let memePage = recherche.filter((e) => e.u === b.u);
    if (!memePage.length) {
      const sections = recherche.filter((e) => e.u.startsWith(b.u + '#'));
      if (!sections.length) { console.warn(`mots-cles.txt : la cible « ${b.u} » n'existe pas dans le site.`); continue; }
      memePage = [{ p: sections[0].p, s: '', u: b.u }];
    }
    const visees = memePage.filter((e) => 'x' in e && trierSavoir(e.v) === b.v);
    if (visees.length) visees.forEach((e) => { e.k = ((e.k ? e.k + ', ' : '') + b.mots.join(', ')); });
    else {
      const entree = { p: memePage[0].p, s: memePage[0].s, u: b.u, x: '', k: b.mots.join(', ') };
      if (b.v) entree.v = b.v;
      recherche.push(entree);
    }
  }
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
    sorts: sorts.map((s) => [typo(s.nom), s.niveaux, s.livre, s.page, etiquettes(s), typo(s.effet), Number(s.nls), nombre(s.parchemin), nombre(s.parchemin_divin), nombre(s.baguette), nombre(s.potion), nombre(s.composante), marques(s)]),
  };
  ecrire('assets/js/catalogue-donnees.js', '// Généré par src/build.mjs\nwindow.CATALOGUE = ' + JSON.stringify(donnees) + ';\n');
  const page = join(RACINE, 'catalogue.html');
  const scripts = ['catalogue-donnees.js', 'catalogue.js'].map((f) => `<script src="assets/js/${f}?v=${versionDe('assets/js/' + f)}"></script>`).join('\n');
  ecrire('catalogue.html', readFileSync(page, 'utf8').replace('<!-- catalogue:scripts -->', scripts));
}

ecrire('assets/js/recherche-index.js', '// Généré par src/build.mjs\nwindow.RECHERCHE = ' + JSON.stringify(recherche) + ';\nwindow.SYNONYMES = ' + JSON.stringify(synonymes) + ';\n');
// Aperçus des fiches liées automatiquement (bulle au toucher d'un nom dans les séances et le journal).
{
  const lies = new Set([...CIBLES.values()].map((h) => h.split('#')[1]));
  const utiles = Object.fromEntries(Object.entries(apercus).filter(([id]) => lies.has(id)));
  ecrire('assets/js/fiches-index.js', '// Généré par src/build.mjs\nwindow.FICHES = ' + JSON.stringify(utiles) + ';\n');
}
console.log(`Site généré : ${recherche.length} sections indexées.`);
{
  const perimees = annotations().filter((a) => a.passes.length).length + pagesEnRetard().length;
  if (perimees) console.warn(`${perimees} information(s) périmée(s) à retirer ou à réécrire : node src/perimes.mjs`);
}

// ------------------------------------------------------------ lecture hors ligne
// sw.js : modèle src/sw.js + la liste des fichiers gardés d'avance sur l'appareil, avec leur empreinte
// (seuls ceux qui ont changé sont repris à la mise à jour). Les romans, les PDF, les photos et les tuiles
// de la carte sont trop lourds : ils ne sont gardés qu'une fois ouverts.
{
  const dossier = (d, motif) => readdirSync(join(RACINE, d)).filter((f) => motif.test(f)).map((f) => (d ? d + '/' : '') + f);
  const gardes = [
    ...dossier('', /\.html$/).filter((f) => !f.startsWith('bibliotheque')), 'manifest.webmanifest',
    ...['seances', 'journal', 'documents'].flatMap((d) => dossier(d, /\.html$/)),
    ...dossier('assets/css', /\.css$/), ...dossier('assets/js', /\.js$/), ...dossier('assets/fonts', /\.woff2$/),
    'assets/img/soleil.svg', 'assets/img/icone-192.png', 'assets/carte/faerun-apercu.webp', 'assets/carte/traces.svg',
  ].sort();
  const liste = Object.fromEntries(gardes.map((f) => [f, versionDe(f)]));
  ecrire('sw.js', '// Généré par src/build.mjs à partir de src/sw.js\nconst FICHIERS = ' + JSON.stringify(liste, null, 1) + ';\n' + readFileSync(join(RACINE, 'src', 'sw.js'), 'utf8'));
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
