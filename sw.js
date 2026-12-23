// Généré par src/build.mjs à partir de src/sw.js
const FICHIERS = {
 "archives.html": "d10a1ba0",
 "assets/carte/faerun-apercu.webp": "1d6c9210",
 "assets/carte/traces.svg": "baf97506",
 "assets/css/carte.css": "b15aa670",
 "assets/css/site.css": "92175559",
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
 "assets/js/catalogue-donnees.js": "a80fc34e",
 "assets/js/catalogue.js": "5b4ec4fc",
 "assets/js/fiches-index.js": "815c05b3",
 "assets/js/recherche-index.js": "823afc62",
 "assets/js/site.js": "888ebc19",
 "carte.html": "65c3caed",
 "catalogue.html": "3ac1d992",
 "chronologie.html": "6e19f1a2",
 "documents.html": "f0acdaab",
 "documents/carnet-urth.html": "2ca8f9ac",
 "documents/carnets-mirel.html": "d76e9360",
 "documents/chroniques-dreadnis-barthelemy.html": "eec33ba7",
 "documents/chroniques-teldorn-sombrespoir.html": "68b6ba99",
 "documents/codex-memnon.html": "014e42d1",
 "documents/journal-jerome-bridgestone.html": "f1fbf007",
 "documents/journal-morgus.html": "ad60da11",
 "documents/journal-vandor.html": "fb47fc61",
 "documents/kismet-lame-du-surtaut.html": "ffc357d4",
 "documents/mandat-trone-de-fer.html": "7f3f8c6c",
 "documents/notes-de-bern.html": "a43301b7",
 "documents/plan-elrayck-attaque-mintar.html": "9cf4a30b",
 "documents/testament-comte-elrayck.html": "894759ba",
 "documents/velsharoon-thay.html": "652ad0eb",
 "fils-ouverts.html": "f654ab8e",
 "futur-de-la-campagne.html": "1adf9c5a",
 "index.html": "89e7da72",
 "isidoro.html": "53cc3a18",
 "journal.html": "f7fe0cb4",
 "journal/aventure-2.html": "28c01deb",
 "journal/aventure-3.html": "5fb6211a",
 "journal/aventure-4.html": "0232f159",
 "journal/aventure-5.html": "87e8c7d0",
 "journal/aventure-6.html": "c8877bf9",
 "journal/partie-1.html": "0b29115c",
 "journal/premier-livre.html": "6ac2664a",
 "lames-de-tymora.html": "aa469358",
 "lieux.html": "062a557a",
 "manifest.webmanifest": "e8ca96e8",
 "operation-kzelter.html": "5b2d0349",
 "personnages.html": "6070e120",
 "preparer-une-mission.html": "e9ac47ac",
 "prochaine-seance.html": "f95480a6",
 "progression.html": "d04cea5b",
 "recoupements.html": "3268966c",
 "regles.html": "d50ceab2",
 "seances.html": "5b44d8be",
 "seances/aventure-1.html": "087da3b4",
 "seances/aventure-2.html": "a0c34896",
 "seances/aventure-3.html": "d83433aa",
 "seances/aventure-4.html": "ca6d152d",
 "seances/aventure-5.html": "31668336",
 "seances/aventure-6.html": "dc02e1a4",
 "seances/sacrifice-de-mintar.html": "c31e925d"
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
