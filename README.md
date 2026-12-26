# Les Lames de Tymora

Site de la campagne D&D 3.5 des Lames de Tymora, au Lac de Vapeur (Royaumes Oubliés), jouée à deux tables : séances, journal d'Isidoro, documents, personnages, carte, chronologie, romans, objets et sorts, fiches des héros et règles. Le dépôt garde son nom d'origine (`campagne-isidoro`) pour ne pas changer l'adresse : https://antotilm.github.io/campagne-isidoro/

Sommaire : [régénérer](#régénérer) · [après une séance](#après-une-séance) · [écrire une page](#écrire-une-page) · [une séance](#une-séance--lessentiel-le-journal-le-déroulé) · [étiquettes et dossiers](#étiquettes-dossiers-et-croisements) · [liens entre les noms](#les-liens-entre-les-noms) · [personnages](#personnages--fiches-et-camps) · [carte et trajets](#la-carte-les-lieux-et-les-trajets) · [chronologie et calendrier](#la-chronologie-et-le-calendrier) · [romans](#les-romans) · [objets et sorts](#objets-et-sorts) · [index des règles](#lindex-des-règles) · [recherche](#la-recherche) · [lecture](#lecture--signets-confort-hors-ligne) · [structure](#structure) · [à savoir](#à-savoir)

## Régénérer

Le contenu se modifie dans `src/contenu`, jamais dans les pages HTML à la racine. Ensuite (Node 18 ou plus, sans dépendance) :

| Commande | Ce qu'elle fait |
|---|---|
| `node src/build.mjs` | régénère tout le site en quelques secondes, et signale ce qui cloche (étiquette inconnue, lien sans preuve, information périmée) |
| `node src/perimes.mjs` | liste ce qui est dépassé et les pages en retard d'une séance |
| `node src/recouper.mjs malakar` | tout ce que le site dit d'un nom, avec le fichier et la ligne : ses liens, les passages, les règles, les objets et les sorts, les romans ; `alcatar talos` : ce qui les lie. Sans rien derrière, la commande donne son mode d'emploi |

Les pages générées se commitent aussi. Chaque `push` sur `main` publie le site. Sans rien installer, `index.html` s'ouvre aussi directement dans un navigateur.

## Après une séance

Les notes prises à table viennent du [carnet de séance](https://antotilm.github.io/campagne-isidoro/carnet.html) (`pages/carnet.md`, `assets/js/carnet.js`) : « Copier pour Claude » les donne dans l'ordre, avec les noms nouveaux et ceux que le registre connaît déjà. Elles restent dans le navigateur de l'appareil ; rien n'est écrit dans le dépôt. Ce qu'elles ne disent pas se demande, il ne s'invente pas.

1. **La séance** : `src/contenu/seances/aventure-N.md`, avec `ordre: N`, `points:` (4 ou 5 puces séparées par `|`) et un bloc `::: essentiel` ([sa forme](#une-séance--lessentiel-le-journal-le-déroulé)). Dans l'en-tête, `maintenant:` (le lieu), `maintenant-date:` (« Mirtul 1373 CV (?) ») et `maintenant-jour:` (`4 Mirtul`, pour compter les jours) ; dans l'essentiel, un paragraphe `**Où l'on s'est arrêté** : …`. L'accueil, « La suite », la chronologie et le calendrier en tirent seuls « Où nous en sommes ».
2. **Le journal** : `src/contenu/journal/aventure-N.md`, même `ordre`, et `chapitre:`. Les entrées d'un chapitre se replient sous son Livre (l'entrée qui porte `livre: oui`) ; tant qu'il n'en a pas, elles restent dépliées.
3. **La suite** (`pages/prochaine-seance.md`) : refaire d'abord « L'essentiel », qui tient sur un écran de téléphone (l'objectif, trois choses à préparer en `- [ ]`, les questions au MJ), puis les fils (`statut--encours`, `statut--ouvert`). La page ne parle que de l'avenir : ce qui est joué ou résolu se déplace, sans rien supprimer, dans `pages/archives.md`. Reprendre aussi la phrase de « La suite » dans `pages/index.html`.
4. **Qui, où, quand** : `personnages.md` (« Où il en est », et les marques de fin de ligne, [plus bas](#personnages--fiches-et-camps)), `carte.html` (nouveaux lieux), `trajets.txt` (les étapes du voyage), `relations.txt` (surtout `[ou]`, puis ce qui a changé), `chronologie.html`.
5. **Les noms nouveaux** : `etiquettes.txt` pour une intrigue, une faction, une créature ou un objet, `mots-cles.txt` pour les fautes de dictée et les autres façons de demander.
6. **Ce qui est dépassé** : passer à « passé » les repères concernés de `reperes.txt`, lancer `node src/perimes.mjs`, réécrire ou archiver ce qu'il liste, puis mettre `a-jour: N` en tête des pages relues.

## Écrire une page

Chaque fichier commence par un en-tête `---`, puis du Markdown (ou du HTML pour l'accueil, la carte, la chronologie et la progression).

| Clé d'en-tête | Usage |
|---|---|
| `titre`, `sous-titre`, `description` ou `resume` | titre, chapeau, aperçu des liens partagés |
| `rubrique`, `onglet` | `campagne`, `monde`, `dossiers` ou `heros`, et l'onglet à souligner. Les onglets et leur phrase d'accueil se règlent en haut de `src/build.mjs` (`RUBRIQUES`) |
| `scripts`, `styles` | fichiers de `assets/js` et `assets/css` propres à la page |
| `sommaire: oui` | sur ordinateur, les titres restent à droite pendant la lecture |
| `cadre: non` | la page fournit son propre titre |
| `a-jour: N` | dernière séance prise en compte (`perimes.mjs` prévient) |
| `redirection: page.html` | l'ancienne adresse d'une page qui a déménagé |
| `étiquettes:` | étiquettes de toute la page |

Les blocs :

```
::: vision            un futur possible vu dans les vasques
::: hors-jeu          ce que savent les joueurs, pas les personnages
::: note              une remarque
::: essentiel         le résumé en tête d'une séance
::: repli             une section repliée : son titre (##) reste visible
::: repli-ouvert      la même, dépliée au départ
```

Chacun se ferme par `:::` seul sur sa ligne ; ils s'imbriquent. En HTML : `<details class="repli"><summary><h2 id="…">…</h2></summary><div class="repli__corps">…</div></details>`. Un lien vers une section repliée, ou vers un passage qu'elle contient, la déplie.

Ce que le site écrit lui-même, à l'endroit d'un commentaire : `<!-- liste:seances -->` (aussi `journal`, `documents`, `romans`, `dossiers`, `liens`, `regles`), `<!-- maintenant:accueil -->` (aussi `pense-bete`, `frise`, `dernieres`, `echeances`), `<!-- annuaire -->` (les onglets, sur l'accueil), `<!-- trajets -->` et `<!-- trajet:convoi -->`.

**Lisibilité.** Le site se lit surtout sur téléphone : ce qui sert à chaque séance reste ouvert, le reste se replie. Un texte long se range dans une section repliée plutôt que de rallonger la page. Un tableau de trois colonnes ou plus devient une fiche par ligne sur téléphone : ses titres de colonnes doivent se comprendre seuls.

### Annoter ce qui se périmera

Un plan, un « où il en est », une question au MJ ne valent qu'un temps. On l'écrit au bout de la ligne, sans que rien s'affiche :

```
- **Malakar** : faire confirmer le mot de passe. <!-- jusque: malakar -->
```

Les repères sont déclarés dans `reperes.txt`, « à venir » ou « passé » ; `aventure-7` n'a pas besoin de l'être. Les séances, le journal et les documents racontent le passé : ils ne s'annotent pas.

### Deux tables, une campagne

Tout est commun aux deux tables, sans filtre. La table de Théodoric est allée plus loin dans le temps : on date les informations plutôt que de les cacher (« Tué le 15 Tarsakh 1373 »). Ce que les personnages ignorent encore va dans un `::: hors-jeu`. Les anciennes marques `{@isidoro}`, `{@theodoric}`, `{@mj}` et `data-savoir` n'ont plus d'effet.

### Une séance : l'essentiel, le journal, le déroulé

1. **L'essentiel** : 300 à 400 mots, deux écrans de téléphone au plus, toujours dans cet ordre.
   - **Ce qui s'est passé** : 5 à 7 puces d'une ligne ou deux, un seul mot en gras par puce (son étiquette) ;
   - **Ce que l'on sait désormais** : 4 à 6 puces, avec les liens vers les documents ;
   - un encadré `::: vision` : les visions accomplies et toujours ouvertes ;
   - **Où l'on s'est arrêté**, puis **Bilan** en une phrase.
2. **Le journal d'Isidoro** : 1 500 à 2 000 mots, dans sa voix : ce qu'il vit, ressent et retient. Les prix, les trajets, les jets de dés et le contenu des documents vont dans le déroulé.
3. **Le déroulé complet** : tout le reste, replié. Le trajet va dans « Personnages et contexte », les corrections dans « Conventions de lecture », le détail des découvertes dans « Ce que l'on sait désormais, en détail ». Rien ne se perd : l'essentiel résume, le déroulé garde tout.

Un document (`src/contenu/documents/`) porte en plus `auteur`, `provenance`, `regard`, `pdf`, `groupe` (sous quel titre il se range sur la page Documents) et `en-main: oui` quand Isidoro le possède.

## Étiquettes, dossiers et croisements

Une étiquette s'écrit `famille:clé` (`personnage:malakar`, `intrigue:phylacteres`, `regle:renvoi`). Chacune a son dossier (`dossiers/…`), qui rassemble tout ce que le site en dit, des séances aux romans, avec un lien vers chaque passage. **Tout se remplit seul** : les noms sont reconnus dans les textes.

- Le vocabulaire est dans `src/contenu/etiquettes.txt` (mode d'emploi en tête) : nom, formes reconnues, une phrase, « voir aussi ». Les personnages et les lieux viennent de leurs pages, les usages du catalogue ; on ne les recopie pas, une ligne peut seulement les compléter.
- Quand un passage parle d'une chose sans la nommer : `<!-- étiquettes: intrigue:convoi -->` au bout de la ligne ; `-lieu:memnon` retire une étiquette posée à tort.
- La première mention d'un nom devient un lien, avec une bulle : personnages et lieux vers leur fiche, le reste vers son dossier, les sorts et objets vers le catalogue, les dons et classes de prestige vers l'index des règles, les dates vers le calendrier (`src/liens.mjs`). Un nom trop courant se marque `~` : il compte sans faire de lien.
- `dossiers.html#croiser=lieu:mintar,divinite:baine` montre les passages qui parlent de plusieurs noms à la fois, et par qui ils sont liés.

### Les liens entre les noms

`src/contenu/relations.txt` dit qui sert qui, qui est parent de qui, qui est où. Une ligne le dit une fois ; le site s'en sert en tête des dossiers, dans le croisement, sur la carte et sur la page `liens.html`. Un lien sans passage qui cite les deux noms demande une source ; `?` au début : supposé, ou affirmé sans preuve.

## Personnages : fiches et camps

`pages/personnages.md` garde ses tableaux « Nom | Qui | Où il en est | Sources » (les étiquettes en dépendent) ; le site affiche une fiche par ligne. Sous le titre d'une section, `<!-- camp: allie -->` (`ennemi`, `neutre`, `mixte`, `histoire`) colore le bord des fiches. Un nouveau personnage va dans la section de son camp, pas dans une section par aventure.

Au bout d'une ligne : `<!-- en-ce-moment -->` cite la fiche en tête de page, `<!-- en-retrait -->` la replie en bas de sa section. Un mort (`<span class="etat etat--mort">`) passe seul en retrait, sauf `<!-- au-premier-plan -->`.

## La carte, les lieux et les trajets

Les lieux sont la liste de `src/contenu/pages/carte.html` : chaque `<li data-carte="…">` devient un nom sur la carte et une entrée de l'index. Pour en ajouter un, copier une ligne voisine et changer :

- `data-carte` : `campagne`, `repaire`, `capitale`, `ville`, `ruine`, `region`, `mer` ou `relief` ; pour les comtés de la rive nord, aussi `bourg`, `hameau`, `fort`, `auberge`, `mine`, `site`, `lieudit`, `comte`, `eau` et `route` ;
- `data-x`, `data-y` : la position (le cadre fait 1585 × 1194, soit 1,5 × les pixels de `src/carte/reference.png` ; Saelmur est en 865,5, 921) ;
- `data-niv` : 1 toujours visible, 2, 3 ou 4 à mesure qu'on zoome, 5 et 6 pour les bourgs puis les hameaux ;
- au besoin `data-pos="g|d|h|b"` (côté du nom), `data-rot` (inclinaison) et `data-approx` (position supposée).

`src/contenu/trajets.txt` trace qui est passé où, étape par étape (`carte.html#trajet=isidoro`) ; `>` devant un lieu : étape prévue. Le fond illustré se régénère avec les scripts de `src/carte/` (voir leur README).

## La chronologie et le calendrier

La frise est dans `pages/chronologie.html`. Au-dessus, le calendrier de 1373 se remplit seul avec la frise, les étapes à venir des trajets et toutes les pages qui citent un jour ; `src/contenu/calendrier.txt` n'ajoute que le reste (échéances, pleines lunes jouées). Une date écrite « 16 Mirtul » devient un lien vers son jour.

## Les romans

`src/contenu/bibliotheque/ro-042-magie-rouge.md` : une fiche par roman, jamais le texte. En-tête : `titre`, `sous-titre`, `ordre` (n° de la collection), `serie`, `tome`, `auteur`, `titre-vo`, `periode`, `regions`, `resume`, `lien-campagne` (`fort`, `moyen` ou `faible`). La page Romans les filtre par série, par intérêt pour la campagne et par thème (`src/contenu/romans-themes.txt`). L'index des noms, livre et chapitres, est dans `pages/bibliotheque-noms-*.md` ; chaque fiche en tire « Noms et chapitres », chaque dossier « Dans les romans ».

## Objets et sorts

`catalogue.html` affiche `src/contenu/catalogue/` : `objets.tsv`, `sorts.tsv` (niveaux 0 à 9, prix en parchemin, baguette et potion, domaines, niveau du prêtre cloîtré quand il diffère), `missions.json` (les besoins de chaque mission) et `reperes.json` (titres des livres, noms des usages). L'affichage et les filtres sont dans `assets/js/catalogue.js`.

Les trois premiers fichiers viennent de l'inventaire du projet Claude (`inventaire-missions/`) : corriger là-bas, puis `python3 vers-le-site.py CHEMIN_DU_DEPOT` et `node src/build.mjs`.

L'adresse garde les filtres, pour envoyer une sélection : `catalogue.html#mission=infiltration&max=500&genre=potion`. Clés : `mission`, `q` (mots), `genre` (objet, potion, parchemin, baguette, prepare), `max`, `classe` (pretre, mage, druide, barde, paladin, rodeur, assassin), `niveau`, `livre` (base, 35 ou un sigle), `usage`, `etiquette` (`ecole:illusion`), `idees=1`, `signets=1`, `fiche` (une entrée).

## L'index des règles

`src/contenu/regles-index.txt` (format en tête du fichier) dit dans quel livre et à quelle page se trouve une règle, un don, un domaine, une classe de prestige, un monstre, et ce que les livres disent des lieux et des dieux de la campagne. Il nourrit `index-regles.html` (`#mots=bousculade`, `#livre=CD`), la loupe, « Dans les livres officiels » dans les dossiers et les bulles des noms de dons. On n'y cite qu'une page qu'on a lue, avec nos mots. `pages/regles.md` garde ce qui a été vérifié en détail pour la campagne.

## La recherche

La loupe (touche `/`) cherche d'abord dans la campagne, puis dans les dossiers, les objets et les sorts, l'index des règles et, à la demande, les romans. Elle accepte les fautes. `src/contenu/mots-cles.txt` ajoute des mots invisibles : synonymes, termes VO, questions (« combien d'or »), fautes de dictée (« Akampour »). `#chercher=mintar convoi`, au bout de n'importe quelle adresse du site, ouvre la recherche.

## Lecture : signets, confort, hors ligne

- **Signets** : l'étoile ☆ garde un titre, une fiche, un dossier, un objet, une ligne de l'index ; `signets.html` les range, montre ce qu'ils ont en commun et en fait une liste à coller dans une conversation. Ils restent dans le navigateur.
- **Confort** (« Aa ») : thème clair ou sombre, taille du texte (`assets/js/confort.js`). Les couleurs sont des variables CSS en tête de `site.css`, que `sombre.css` redéfinit : pas de couleur écrite en dur dans une page.
- **Hors ligne** : le site s'installe sur l'écran d'accueil. `src/sw.js` est le modèle de `sw.js`, que `build.mjs` complète avec les fichiers gardés d'avance : toutes les pages de la campagne, puis les dossiers. Les romans, les PDF, les photos et les détails de la carte ne sont gardés qu'une fois ouverts. En ligne, on affiche toujours la version publiée.

## Structure

- `src/contenu` : tout le contenu ; `src/*.mjs` : la fabrication, chaque fichier dit en tête ce qu'il fait
- `assets/css` : `site.css` (commun), `sombre.css`, et une feuille par page qui en a besoin
- `assets/js` : `site.js` (navigation, bulles, recherche, signets), `confort.js`, un script par page. Générés : `passages.js`, `passages-romans.js`, `apercus.js`, `jours.js`, `catalogue-donnees.js`
- `assets/img`, `assets/pdf`, `assets/carte`, `assets/fonts` : images, documents d'origine, fond de carte, polices (licence SIL OFL)
- `pages/le-persistant.html` : le guide « Le Persistant » d'origine, repris en entier dans `progression.html`
- `registre-isidoro.zip` n'est pas dans le dépôt : GitHub le fabrique à chaque publication (en local : `node src/build.mjs --archive`)

## À savoir

Le dépôt est public : pas de photo ni de scan de livres publiés (les pages du *Manuel des Joueurs* et le bestiaire de gemmaline.com ont été retirés en décembre 2026 ; ils restent dans l'historique Git). On cite le livre et la page.
