// Page introuvable : les mots de l'adresse demandée servent à chercher. « …/journal/aventure-7.html » -> « aventure 7 »
(function () {
  'use strict';
  var p = document.getElementById('chercher-l-adresse'), mots = '';
  try { mots = decodeURIComponent(location.pathname.split('/').filter(Boolean).pop() || ''); } catch (e) { return; }
  mots = mots.replace(/\.html?$/, '').replace(/[-_+.\s]+/g, ' ').trim();
  if (!p || mots.length < 3 || /^(404|campagne isidoro)$/.test(mots)) return;
  p.innerHTML = '<a class="ecran__bouton" href="#chercher=' + encodeURIComponent(mots) + '">Chercher «\u00A0' + Lames.echapper(mots) + '\u00A0»</a>';
  p.hidden = false;
})();
