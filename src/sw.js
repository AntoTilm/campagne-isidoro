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
