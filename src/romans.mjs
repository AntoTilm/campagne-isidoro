// Page Romans (bibliotheque.html) : la liste des livres. assets/js/romans.js la filtre par nom cité, thème, série et lien
// avec la campagne ; sans lui, elle se lit en entier, du plus utile au moins utile.

import { echapper, slug, typo } from './outils.mjs';

const LIENS = ['fort', 'moyen', 'faible'];
const lienDe = (it) => String(it.meta['lien-campagne'] || '').trim().toLowerCase();
const serieDe = (it) => String(it.meta.serie || '').trim() || 'Romans isolés';

// src/contenu/romans-themes.txt : « Thème : 54, 62, 80 (précision) »
export function lireThemes(texte, romans) {
  const connus = new Set(romans.map((it) => +it.meta.ordre));
  return texte.replace(/\r/g, '').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => {
    const i = l.lastIndexOf(' : ');
    if (i < 0) throw new Error(`romans-themes.txt : « ${l} » n'a pas la forme « Thème : 54, 62 ».`);
    const nom = l.slice(0, i), livres = new Map();
    for (const m of l.slice(i + 3).matchAll(/(\d+)(?:\s*\(([^)]*)\))?/g)) {
      if (!connus.has(+m[1])) throw new Error(`romans-themes.txt : le roman n° ${m[1]} (« ${nom} ») n'a pas de fiche.`);
      livres.set(+m[1], m[2] || '');
    }
    return { nom, cle: slug(nom), livres };
  });
}

export function listeRomans(romans, themes, enLigne) {
  const n = (it) => +it.meta.ordre;
  const tries = [...romans].sort((a, b) => LIENS.indexOf(lienDe(a)) - LIENS.indexOf(lienDe(b)) || n(a) - n(b));
  const series = new Map();
  for (const it of [...romans].sort((a, b) => n(a) - n(b))) series.set(serieDe(it), (series.get(serieDe(it)) || 0) + 1);
  const choix = (nom, etiquette, options) => `<label class="catalogue__champ"><span>${etiquette}</span><select data-filtre="${nom}"><option value="">Tous</option>${options.map(([v, t, c]) => `<option value="${v}">${typo(echapper(t))} (${c})</option>`).join('')}</select></label>`;
  const livre = (it) => {
    const m = it.meta, miens = themes.filter((t) => t.livres.has(n(it)));
    const serie = m.serie ? [m.serie, m.tome].filter(Boolean).join(', ') : '';
    const notes = miens.map((t) => t.livres.get(n(it))).filter(Boolean);
    return `<li id="n-${n(it)}" data-lien="${lienDe(it)}" data-serie="${slug(serieDe(it))}"${miens.length ? ` data-themes="${miens.map((t) => `${t.cle}:${[...t.livres.keys()].indexOf(n(it))}`).join(' ')}"` : ''}>` +
      `<h2 class="piece__titre"><a href="${it.url}">${typo(echapper(m.titre))}</a></h2>` +
      `<p class="piece__tete">${[`n° ${n(it)}`, serie, m.auteur].filter(Boolean).map((x) => typo(echapper(String(x)))).join(' · ')}</p>` +
      `<p>${enLigne(m.resume || '')}</p>` +
      `<p class="piece__reperes">${lienDe(it) === 'faible' ? '' : `<b>Lien ${lienDe(it)} avec la campagne${notes.length ? ` : ${typo(echapper(notes.join(', ')))}` : ''}.</b> `}${m.regions ? `${enLigne(String(m.regions))}. ` : ''}${m.periode ? `Époque : ${enLigne(String(m.periode))}.` : ''}</p></li>`;
  };
  return `<div class="romans" id="romans">
<div class="catalogue__filtres romans__filtres" role="search" aria-label="Filtrer les romans" hidden>
<label class="catalogue__champ romans__nom"><span>Un personnage, un lieu, un dieu, un titre</span><input type="search" data-filtre="nom" autocomplete="off" placeholder="Lathandre, Szass Tam, Eauprofonde…"></label>
${choix('theme', 'Thème', themes.map((t) => [t.cle, t.nom, t.livres.size]))}
${choix('serie', 'Série', [...series].map(([s, c]) => [slug(s), s, c]))}
${choix('lien', 'Lien à la campagne', LIENS.map((l) => [l, l[0].toUpperCase() + l.slice(1), romans.filter((it) => lienDe(it) === l).length]))}
</div>
<p class="romans__compte" role="status"></p>
<ol class="romans__liste pieces pieces--deux">${tries.map(livre).join('\n')}</ol>
<p class="romans__suite" hidden><button type="button" class="ecran__bouton ecran__bouton--discret"></button></p>
</div>`;
}
