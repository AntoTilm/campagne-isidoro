// Liste les informations du site qui ne sont plus à jour.
// Usage : node src/perimes.mjs          ce qui est à retirer ou à réécrire
//         node src/perimes.mjs --tout   toutes les annotations, avec leur état
//
// Une information s'annote au bout de sa ligne : <!-- jusque: malakar -->
// Les repères sont déclarés dans src/contenu/reperes.txt (mode d'emploi en tête du fichier).

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const CONTENU = join(dirname(fileURLToPath(import.meta.url)), 'contenu');
const ANNOTATION = /[ \t]*<!--\s*jusque:\s*([^>]*?)\s*-->/g;

// Retire les annotations d'un texte : elles ne sont jamais publiées.
export const sansAnnotations = (texte) => texte.replace(ANNOTATION, '');

function lireReperes() {
  const reperes = new Map();
  readFileSync(join(CONTENU, 'reperes.txt'), 'utf8').replace(/\r/g, '').split('\n').forEach((ligne, n) => {
    if (!ligne.trim() || ligne.startsWith('#')) return;
    const [cle, etat, quoi = ''] = ligne.split('|').map((s) => s.trim());
    if (!/^(à venir|passé)$/.test(etat || '')) throw new Error(`reperes.txt, ligne ${n + 1} : l'état doit être « à venir » ou « passé ».`);
    reperes.set(cle, { passe: etat === 'passé', quoi });
  });
  return reperes;
}

export function annotations() {
  const reperes = lireReperes();
  const etat = (cle, ou) => {
    if (reperes.has(cle)) return reperes.get(cle).passe;
    if (/^aventure-\d+$/.test(cle)) return existsSync(join(CONTENU, 'seances', `${cle}.md`));
    throw new Error(`Repère inconnu « ${cle} » (${ou}) : le déclarer dans src/contenu/reperes.txt.`);
  };
  const trouvees = [];
  const fichiers = readdirSync(CONTENU, { recursive: true }).map(String).filter((f) => /\.(md|html)$/.test(f)).sort();
  for (const f of fichiers) {
    let titre = '';
    readFileSync(join(CONTENU, f), 'utf8').replace(/\r/g, '').split('\n').forEach((ligne, n) => {
      const t = ligne.match(/^#{1,4}\s+(.*)$/) || ligne.match(/<h[1-4][^>]*>(.*?)<\/h[1-4]>/);
      if (t) titre = sansAnnotations(t[1]).replace(/<[^>]+>/g, '');
      const cles = [...ligne.matchAll(ANNOTATION)].flatMap((m) => m[1].split(',').map((s) => s.trim()).filter(Boolean));
      if (!cles.length) return;
      const ou = `${relative('.', join(CONTENU, f)).replace(/\\/g, '/')}:${n + 1}`;
      const texte = sansAnnotations(ligne).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      trouvees.push({ ou, cles, passes: cles.filter((c) => etat(c, ou)), texte: texte || `(section) ${titre}` });
    });
  }
  return trouvees;
}

// Pages vivantes, et liens entre les noms (relations.txt) : « a-jour: N » y dit la dernière aventure prise en compte.
export function pagesEnRetard() {
  const derniere = Math.max(...readdirSync(join(CONTENU, 'seances')).map((f) => +(f.match(/^aventure-(\d+)\.md$/) || [])[1] || 0));
  return [...readdirSync(join(CONTENU, 'pages')).map((f) => `pages/${f}`), 'relations.txt'].map((f) => {
    const m = readFileSync(join(CONTENU, f), 'utf8').match(/^a-jour:\s*(\d+)\s*$/m);
    return m && +m[1] < derniere ? { page: f, vue: +m[1], derniere } : null;
  }).filter(Boolean);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const toutes = annotations();
  const perimees = toutes.filter((a) => a.passes.length);
  for (const a of process.argv.includes('--tout') ? toutes : perimees) {
    console.log(`${a.passes.length ? 'PÉRIMÉ ' : 'à jour '} ${a.ou}  [${(a.passes.length ? a.passes : a.cles).join(', ')}]\n         ${a.texte.slice(0, 160)}`);
  }
  const retards = pagesEnRetard();
  for (const r of retards) console.log(`À RELIRE src/contenu/${r.page} : à jour de l'aventure ${r.vue}, la dernière est la ${r.derniere}`);
  console.log(`${perimees.length} information(s) périmée(s) sur ${toutes.length} annotée(s), ${retards.length} page(s) à relire.`);
}
