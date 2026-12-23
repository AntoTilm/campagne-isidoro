// Trajets de la carte : src/contenu/trajets.txt (format expliqué en tête du fichier).
//
//   listeTrajets       les listes d'étapes, sous la carte ; assets/js/carte.js les lit pour tracer et faire défiler
//   passagesPar        lieu ou étiquette -> étapes, pour les dossiers et les fiches de lieu
//   adresseTrajet      carte.html#trajet=isidoro/5

const COULEURS = ['rouge', 'bleu', 'violet', 'vert'];
const morceaux = (l) => l.split('|').map((x) => x.trim());
const points = (s) => s.trim().split(/\s+/).map((p) => p.split(',').map(Number));

// lieux : ancre « l-… » -> { nom, x, y }
export function lireTrajets(texte, lieux) {
  const trajets = [];
  texte.replace(/\r/g, '').split('\n').forEach((ligne, i) => {
    const l = ligne.trim(), ou = `trajets.txt, ligne ${i + 1}`;
    if (!l || l.startsWith('#')) return;
    const t = trajets[trajets.length - 1];
    let m;
    if ((m = l.match(/^\[([\w-]+)\]\s*(.*)$/))) {
      const [nom, couleur, etiquettes = '', phrase = ''] = morceaux(m[2]);
      if (!COULEURS.includes(couleur)) throw new Error(`${ou} : couleur « ${couleur} » inconnue (${COULEURS.join(', ')}).`);
      trajets.push({ cle: m[1], nom, couleur, phrase, etiquettes: etiquettes.split(',').map((x) => x.trim()).filter(Boolean), etapes: [] });
      return;
    }
    if (!t) throw new Error(`${ou} : une étape avant le premier [trajet].`);
    if (l.startsWith('~')) { t.etapes[t.etapes.length - 1].vers = points(l.slice(1)); return; }
    const prevu = l.startsWith('>');
    const [lieu, date = '', texteEtape = '', sources = ''] = morceaux(prevu ? l.slice(1) : l);
    const e = { n: t.etapes.length + 1, prevu, date, texte: texteEtape, sources, vers: [] };
    if ((m = lieu.match(/^(.*?)\s*@\s*(?:\?|([\d.]+),([\d.]+))$/))) Object.assign(e, { nom: m[1], ancre: '', x: m[2] ? +m[2] : null, y: m[3] ? +m[3] : null });
    else {
      const f = lieux.get(`l-${lieu}`);
      if (!f) throw new Error(`${ou} : lieu « ${lieu} » absent de carte.html.`);
      Object.assign(e, { nom: f.nom, ancre: `l-${lieu}`, x: f.x, y: f.y });
    }
    t.etapes.push(e);
  });
  return trajets;
}

export const adresseTrajet = (t, n = 0) => `carte.html#trajet=${t.cle}${n ? `/${n}` : ''}`;

// Qui est passé là ? ancre du lieu -> [{ trajet, etapes }]
export function passagesPar(trajets) {
  const par = new Map();
  for (const t of trajets) for (const e of t.etapes) {
    if (!e.ancre) continue;
    if (!par.has(e.ancre)) par.set(e.ancre, []);
    const l = par.get(e.ancre), ici = l.find((x) => x.trajet === t);
    if (ici) ici.etapes.push(e); else l.push({ trajet: t, etapes: [e] });
  }
  return par;
}

// Première étape de chaque trajet que raconte une page : « seances/aventure-4.html » -> [{ trajet, etape }]
export function etapesDe(trajets, page) {
  return trajets.map((trajet) => ({ trajet, etape: trajet.etapes.find((e) => e.sources.includes(`(${page})`) || e.sources.includes(`(${page}#`)) })).filter((x) => x.etape);
}

export function listeTrajets(trajets, enLigne) {
  const un = (t) => `<details class="repli repli--h3 trajet" data-trajet="${t.cle}" data-couleur="${t.couleur}"><summary><h3 id="trajet-${t.cle}">${enLigne(t.nom)}</h3><span class="repli__compte">${t.etapes.length} étapes</span></summary><div class="repli__corps">` +
    `<p class="trajet__phrase">${enLigne(t.phrase)}</p><ol class="trajet__etapes">${t.etapes.map((e) => `<li${e.x === null ? '' : ` data-x="${e.x}" data-y="${e.y}"`}${e.ancre ? ` data-lieu="${e.ancre}"` : ''}${e.vers.length ? ` data-vers="${e.vers.map((p) => p.join(',')).join(' ')}"` : ''}${e.prevu ? ' data-prevu' : ''}>` +
      `<a class="trajet__lieu" href="#trajet=${t.cle}/${e.n}">${enLigne(e.nom)}</a>${e.ancre || e.x === null ? '' : ' <span class="lieu__approx">position supposée</span>'}${e.x === null ? ' <span class="lieu__approx">pas encore placé</span>' : ''} <span class="trajet__date">${enLigne(e.date)}</span>` +
      `<span class="trajet__texte">${enLigne(e.texte)}</span><span class="trajet__sources">${enLigne(e.sources)}</span></li>`).join('')}</ol></div></details>`;
  return `<section class="trajets" aria-labelledby="les-trajets"><h2 id="les-trajets">Les trajets</h2>` +
    `<p class="lieux-intro">Qui est passé où, étape par étape. Touchez une étape pour la voir sur la carte. Le trait suit les routes quand on les connaît ; le chemin exact, lui, n’est pas toujours dit.</p>${trajets.map(un).join('')}</section>`;
}
