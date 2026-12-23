// Petites fonctions communes aux programmes du site.

export const echapper = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const sansAccents = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

// Ancre d'un titre, nom de page : « Étape 6 — L'abbaye » -> « etape-6-l-abbaye » (60 caractères au plus).
export const slug = (s) => sansAccents(String(s).replace(/<[^>]+>/g, '').replace(/\*/g, '').replace(/œ/g, 'oe').replace(/Œ/g, 'Oe'))
  .toLowerCase().replace(/['’]/g, '-').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  .slice(0, 60) || 'section';

// Espaces fines insécables de la typographie française.
export const typoHtml = (html) => html.replace(/>([^<]+)</g, (m, t) => '>' + typo(t) + '<');
export const typo = (s) => s
  .replace(/([A-Za-zÀ-ÿ])'/g, '$1’')
  .replace(/(\d) - (\d)/g, '$1 – $2')
  .replace(/(\d) (\d{3})(?!\d)/g, '$1\u202F$2')
  .replace(/ ([;:!?»])/g, ' $1')
  .replace(/« /g, '« ');
