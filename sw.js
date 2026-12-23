// Généré par src/build.mjs à partir de src/sw.js
const FICHIERS = {
 "archives.html": "e7562e65",
 "assets/carte/faerun-apercu.webp": "1d6c9210",
 "assets/carte/traces.svg": "baf97506",
 "assets/css/carte.css": "b15aa670",
 "assets/css/site.css": "b0b71760",
 "assets/fonts/im-fell-dw-pica-latin-400-italic.woff2": "0a18be98",
 "assets/fonts/im-fell-dw-pica-latin-400-normal.woff2": "c894792a",
 "assets/fonts/im-fell-english-latin-400-italic.woff2": "a50b0f79",
 "assets/fonts/im-fell-english-latin-400-normal.woff2": "967e40d3",
 "assets/fonts/im-fell-english-sc-latin-400-normal.woff2": "24a39d95",
 "assets/fonts/spectral-latin-300-normal.woff2": "6a2d2d62",
 "assets/fonts/spectral-latin-400-italic.woff2": "58465a5d",
 "assets/fonts/spectral-latin-400-normal.woff2": "d4877aef",
 "assets/fonts/spectral-latin-600-normal.woff2": "041903c5",
 "assets/fonts/spectral-sc-latin-500-normal.woff2": "cbf89ea8",
 "assets/fonts/unifrakturmaguntia-latin-400-normal.woff2": "bee1536e",
 "assets/img/icone-192.png": "532405a9",
 "assets/img/soleil.svg": "fa598775",
 "assets/js/carte.js": "cb5d7a59",
 "assets/js/catalogue-donnees.js": "08400637",
 "assets/js/catalogue.js": "979fd2e2",
 "assets/js/fiches-index.js": "815c05b3",
 "assets/js/recherche-index.js": "db6df37f",
 "assets/js/site.js": "888ebc19",
 "carte.html": "fcdfd455",
 "catalogue.html": "e2b85655",
 "chronologie.html": "20982a9f",
 "documents.html": "5b8dfc5b",
 "documents/carnet-urth.html": "de02e8f2",
 "documents/carnets-mirel.html": "1ee7eb9f",
 "documents/chroniques-dreadnis-barthelemy.html": "834a673b",
 "documents/chroniques-teldorn-sombrespoir.html": "b9fb951c",
 "documents/codex-memnon.html": "78eea54d",
 "documents/journal-jerome-bridgestone.html": "00b6e017",
 "documents/journal-morgus.html": "5b40093a",
 "documents/journal-vandor.html": "3f4634f3",
 "documents/kismet-lame-du-surtaut.html": "c3500ccf",
 "documents/mandat-trone-de-fer.html": "5e81bf31",
 "documents/notes-de-bern.html": "a04cd4ff",
 "documents/plan-elrayck-attaque-mintar.html": "40f84eaa",
 "documents/testament-comte-elrayck.html": "f63f9e2d",
 "documents/velsharoon-thay.html": "a1e345d7",
 "fils-ouverts.html": "f654ab8e",
 "futur-de-la-campagne.html": "1adf9c5a",
 "index.html": "b0258ede",
 "isidoro.html": "b006ad34",
 "journal.html": "cb1056f4",
 "journal/aventure-2.html": "d6c9c4d0",
 "journal/aventure-3.html": "6b10a353",
 "journal/aventure-4.html": "3efe3d7b",
 "journal/aventure-5.html": "1b093627",
 "journal/aventure-6.html": "116538d9",
 "journal/partie-1.html": "02c9f67c",
 "journal/premier-livre.html": "3f3a17d5",
 "lames-de-tymora.html": "e4701fe2",
 "lieux.html": "062a557a",
 "manifest.webmanifest": "e8ca96e8",
 "operation-kzelter.html": "0fb3d7d0",
 "personnages.html": "cbd1989b",
 "preparer-une-mission.html": "e9ac47ac",
 "prochaine-seance.html": "d3c82670",
 "progression.html": "997a9ba8",
 "recoupements.html": "16cbf732",
 "regles.html": "226d265d",
 "seances.html": "0a6d7d45",
 "seances/aventure-1.html": "1a1925a1",
 "seances/aventure-2.html": "c8850f5b",
 "seances/aventure-3.html": "31f184a6",
 "seances/aventure-4.html": "f74dfa8b",
 "seances/aventure-5.html": "a6fe04f6",
 "seances/aventure-6.html": "07b2ad06",
 "seances/sacrifice-de-mintar.html": "f1afec3f"
};
// Lecture hors ligne. Modèle : build.mjs met devant la liste FICHIERS (fichier -> empreinte).
// En ligne, on demande toujours la version publiée ; sans réseau (ou s'il traîne), on sert la copie gardée.
const CACHE = 'lames-de-tymora', ETAT = 'etat-hors-ligne.json', PATIENCE = 4000;
const adresse = (f) => new URL(f, self.registration.scope).href;
// Une seule copie par fichier, sans le « ?v= » qui change à chaque version.
const cle = (url) => { const u = new URL(url); u.search = ''; u.hash = ''; if (u.pathname.endsWith('/')) u.pathname += 'index.html'; return u.href; };

self.addEventListener('install', (ev) => ev.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  const ancien = await cache.match(adresse(ETAT)).then((r) => (r ? r.json() : {})).catch(() => ({}));
  const aPrendre = Object.keys(FICHIERS).filter((f) => ancien[f] !== FICHIERS[f]);
  const etat = { ...ancien };
  const suivant = async () => {
    for (let f; (f = aPrendre.shift());) {
      // Un fichier manqué n'empêche pas les autres : il sera repris à la prochaine version ou à sa prochaine lecture.
      try {
        const r = await fetch(adresse(f), { cache: 'no-cache' });
        if (r.ok) { await cache.put(adresse(f), r); etat[f] = FICHIERS[f]; }
      } catch (e) { /* réseau coupé */ }
    }
  };
  await Promise.all([suivant(), suivant(), suivant(), suivant()]);
  await cache.put(adresse(ETAT), new Response(JSON.stringify(etat), { headers: { 'Content-Type': 'application/json' } }));
  await self.skipWaiting();
})()));

self.addEventListener('activate', (ev) => ev.waitUntil(self.clients.claim()));

const HORS_LIGNE = '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Hors ligne</title>' +
  '<body style="font-family:Georgia,serif;max-width:32rem;margin:3rem auto;padding:0 1rem;line-height:1.6"><h1>Page non gardée</h1>' +
  '<p>Vous êtes hors ligne, et cette page n’a pas encore été ouverte sur cet appareil.</p><p><a href="ACCUEIL">Retour à l’accueil</a></p>';

self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope) || req.headers.has('range')) return;
  if (/\.(zip|pdf)$/.test(new URL(req.url).pathname) && req.mode !== 'navigate') return;
  if (/\.zip$/.test(new URL(req.url).pathname)) return;
  ev.respondWith((async () => {
    const cache = await caches.open(CACHE), k = cle(req.url);
    const gardee = await cache.match(k);
    // Polices, images et tuiles ne changent presque jamais : la copie d'abord.
    if (gardee && /\.(woff2|webp|png|jpe?g)$/.test(k)) return gardee;
    const reseau = fetch(req).then((r) => {
      if (r.ok && !r.redirected) { const copie = r.clone(); ev.waitUntil(cache.put(k, copie).catch(() => {})); }
      return r;
    });
    reseau.catch(() => {}); // si la copie a déjà été servie, un échec tardif n'a pas d'importance
    try {
      if (!gardee) return await reseau;
      return await Promise.race([reseau, new Promise((ok) => setTimeout(() => ok(gardee), PATIENCE))]);
    } catch (e) {
      if (gardee) return gardee;
      if (req.mode === 'navigate') return new Response(HORS_LIGNE.replace('ACCUEIL', self.registration.scope + 'index.html'), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      return Response.error();
    }
  })());
});
