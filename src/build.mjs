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

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
// Version des feuilles de style et scripts (empreinte du contenu) : un changement s'affiche sans attendre le cache du navigateur
const versionDe = (f) => createHash('sha1').update(readFileSync(join(RACINE, f))).digest('hex').slice(0, 8);
const V_CSS = versionDe('assets/css/site.css'), V_JS = versionDe('assets/js/site.js');
const CONTENU = join(RACINE, 'src', 'contenu');

// Trois rubriques dans la barre de navigation ; chacune peut avoir des onglets.
// Le journal d'Isidoro est rangé avec les séances : chaque séance renvoie à son entrée de journal (même « ordre »).
const RUBRIQUES = {
  campagne: { lien: 'seances.html', titre: 'La campagne', onglets: [['seances.html', 'Les séances'], ['journal.html', 'Le journal'], ['fils-ouverts.html', 'Les fils ouverts'], ['prochaine-seance.html', 'Prochaine séance'], ['futur-de-la-campagne.html', 'Le futur'], ['operation-kzelter.html', 'Kzelter']] },
  monde: { lien: 'personnages.html', titre: 'Le monde', onglets: [['personnages.html', 'Personnages'], ['carte.html', 'Carte et lieux'], ['chronologie.html', 'Chronologie'], ['recoupements.html', 'Recoupements'], ['documents.html', 'Documents']] },
  heros: { lien: 'isidoro.html', titre: 'Les héros', onglets: [['isidoro.html', 'Isidoro'], ['ecran-de-jeu.html', 'En jeu'], ['progression.html', 'Progression'], ['regles.html', 'Règles'], ['lames-de-tymora.html', 'Les Lames de Tymora']] },
};

const COLLECTIONS = {
  seances: { titre: 'Séances', index: 'seances.html', rubrique: 'campagne' },
  journal: { titre: 'Journal', index: 'journal.html', rubrique: 'campagne' },
  documents: { titre: 'Documents', index: 'documents.html', rubrique: 'monde' },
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

function lireEnTete(source) {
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
      while (i < lignes.length && !/^:::\s*$/.test(lignes[i])) bloc.push(lignes[i++]);
      i++;
      const interieur = markdown(bloc.join('\n'), titres, idsPris, savoir || herite);
      if (type === 'bloc') { out.push(`<div class="bloc-savoir"${attrSavoir(savoir)}>${interieur}</div>`); continue; }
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
</head>
<body class="${classe}" data-racine="${r}">
<a class="evitement" href="#contenu">Aller au contenu</a>
<header class="bandeau">
  <div class="bandeau__haut">
    <a class="marque" href="${r}index.html"><span class="marque__soleil" aria-hidden="true"></span>Les Lames de Tymora</a>
    <div class="bandeau__outils">
      <div class="recherche" role="search">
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
    return `<li class="frise--maintenant"><div class="frise__an">${an}<small>${typo(echapper(petit))}</small></div><div class="frise__corps">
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
      if (nom === 'journal') contenu = lierFiches(contenu, r);
      if (nom === 'journal') {
        const seance = partenaire('seances', it.meta.ordre);
        if (seance) tete = `<a class="retour-seance" href="../${seance.url}">← L’essentiel de la séance</a>`;
      }
    }
    const prec = items[k - 1], suiv = items[k + 1];
    const suite = `<nav class="suite" aria-label="Pages voisines">${prec ? `<a class="suite__prec" href="${prec.nom}.html"><span>Précédent</span>${echapper(prec.meta.titre)}</a>` : '<span></span>'}${suiv ? `<a class="suite__suiv" href="${suiv.nom}.html"><span>Suivant</span>${echapper(suiv.meta.titre)}</a>` : ''}</nav>`;
    const cote = (nom === 'documents' ? ficheProvenance(it.meta, r) : '') + sommaire(titres);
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

function liste(nom) {
  if (nom === 'seances') return listeSeances();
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

for (const f of readdirSync(join(CONTENU, 'pages')).filter((f) => /\.(html|md)$/.test(f))) {
  const { meta, corps } = lireEnTete(readFileSync(join(CONTENU, 'pages', f), 'utf8'));
  const sortie = meta.sortie || f.replace(/\.md$/, '.html');
  if (meta.redirection) {
    // Ancienne adresse : renvoie vers la nouvelle page, en gardant l'ancre (#…).
    const cible = echapper(meta.redirection);
    ecrire(sortie, `<!doctype html>\n<html lang="fr"><head><meta charset="utf-8"><title>${echapper(meta.titre || 'Redirection')}</title>` +
      `<meta name="robots" content="noindex"><link rel="canonical" href="${cible}"><meta http-equiv="refresh" content="0; url=${cible}">` +
      `<script>location.replace(${JSON.stringify(meta.redirection)} + location.hash);</script></head>` +
      `<body><p>Cette page a déménagé : <a href="${cible}">${echapper(meta.titre || meta.redirection)}</a>.</p></body></html>\n`);
    continue;
  }
  const source = f.endsWith('.md') ? markdown(corps, []) : typoHtml(corps);
  let html = source.replace(/<!--\s*liste:(\w+)\s*-->/g, (_, n) => liste(n))
    .replace(/(?:<p>)?<!--\s*maintenant:([\w-]+)\s*-->(?:<\/p>)?/g, (_, type) => maintenant(type));
  if (sortie === 'personnages.html') {
    // Chaque ligne de personnage reçoit une ancre, cible des liens automatiques.
    const pris = new Set();
    html = html.replace(/<tr><td>([\s\S]*?)<\/td>/g, (tout, cellule) => {
      const id = idFiche(texteCellule(cellule.replace(/&nbsp;/g, ' ')));
      if (pris.has(id)) return tout;
      pris.add(id);
      return `<tr id="${id}"><td>${cellule}</td>`;
    });
  }
  const entete = meta.titre && meta.entete !== 'non'
    ? enteteDePage({ titre: meta.titre, sousTitre: meta['sous-titre'], r: '' }) : '';
  const corpsPage = meta.cadre === 'non' ? html : `<div class="page">${entete}${html}</div>`;
  const savoirPage = lireSavoir(meta.savoir, f);
  ecrire(sortie, gabarit({ chemin: sortie, titre: meta.titre || "Accueil", description: meta.description, corps: corpsPage, classe: `page-${basename(sortie, '.html')}`, rubrique: meta.rubrique || '', actif: sortie, savoirPage }));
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

ecrire('assets/js/recherche-index.js', '// Généré par src/build.mjs\nwindow.RECHERCHE = ' + JSON.stringify(recherche) + ';\nwindow.SYNONYMES = ' + JSON.stringify(synonymes) + ';\n');
console.log(`Site généré : ${recherche.length} sections indexées.`);

// ------------------------------------------------------------ archive complète
// registre-isidoro.zip : tout le registre, rangé par sections. Archive déterministe
// (date fixe, ordre trié) pour ne pas changer à chaque build si rien n'a bougé.
{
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
    '3-Images/       Plans, cartes, fiches de personnage et pages du Manuel des Joueurs.',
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
