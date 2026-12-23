// Lecture hors ligne. Modèle : build.mjs met devant les listes FICHIERS et ENSUITE (fichier -> empreinte).
// FICHIERS s'installe d'un coup ; ENSUITE (les dossiers) se télécharge doucement, quand une page le demande.
// En ligne, on demande toujours la version publiée ; sans réseau (ou s'il traîne), on sert la copie gardée.
const CACHE = 'lames-de-tymora', ETAT = 'etat-hors-ligne.json', PATIENCE = 4000;
const adresse = (f) => new URL(f, self.registration.scope).href;
// Une seule copie par fichier, sans le « ?v= » qui change à chaque version.
const cle = (url) => { const u = new URL(url); u.search = ''; u.hash = ''; if (u.pathname.endsWith('/')) u.pathname += 'index.html'; return u.href; };

// Prend les fichiers dont l'empreinte a changé depuis la dernière fois.
async function garder(liste, enParallele) {
  const cache = await caches.open(CACHE);
  const lire = () => cache.match(adresse(ETAT)).then((r) => (r ? r.json() : {})).catch(() => ({}));
  const ancien = await lire(), pris = {};
  const aPrendre = Object.keys(liste).filter((f) => ancien[f] !== liste[f]);
  if (!aPrendre.length) return;
  const noter = async () => cache.put(adresse(ETAT), new Response(JSON.stringify({ ...await lire(), ...pris }), { headers: { 'Content-Type': 'application/json' } }));
  const suivant = async () => {
    for (let f, n = 0; (f = aPrendre.shift()); n++) {
      // Un fichier manqué n'empêche pas les autres : il sera repris à la prochaine version ou à sa prochaine lecture.
      try {
        const r = await fetch(adresse(f), { cache: 'no-cache' });
        if (r.ok) { await cache.put(adresse(f), r); pris[f] = liste[f]; }
      } catch (e) { return; /* réseau coupé */ }
      if (n % 20 === 19) await noter();
    }
  };
  await Promise.all(Array.from({ length: enParallele }, suivant));
  await noter();
}

self.addEventListener('install', (ev) => ev.waitUntil(garder(FICHIERS, 4).then(() => self.skipWaiting())));
let enCours = null;
self.addEventListener('message', (ev) => {
  if (ev.data !== 'garder-la-suite') return;
  if (!enCours) enCours = garder({ ...FICHIERS, ...ENSUITE }, 2).finally(() => { enCours = null; });
  ev.waitUntil(enCours);
});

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
