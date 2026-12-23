# Les Lames de Tymora

Site de la campagne D&D 3.5 des Lames de Tymora, au Lac de Vapeur (Royaumes Oubliés), jouée à deux tables : séances, journal d'Isidoro, documents de campagne, personnages, lieux, fiches des héros et règles. Le dépôt garde son nom d'origine (`campagne-isidoro`) pour ne pas changer l'adresse du site.

## Utilisation

Ouvrir `index.html` dans un navigateur : aucun serveur ni connexion n'est nécessaire. Les polices sont embarquées dans `assets/fonts`, la recherche (touche `/`) fonctionne hors ligne.

## Mettre le site à jour

Le contenu se modifie dans `src/contenu`, puis on régénère les pages :

```
node src/build.mjs
```

Node 18 ou plus, sans aucune dépendance.

- `src/contenu/seances/*.md` : séances (l'essentiel, puis le déroulé complet), publiées dans `seances/`
- `src/contenu/journal/*.md` : journal d'Isidoro, publié dans `journal/`
- `src/contenu/documents/*.md` : documents de campagne, publiés dans `documents/`
- `src/contenu/bibliotheque/*.md` : fiches complètes des romans des Royaumes Oubliés (`ro-042-magie-rouge.md`), publiées dans `bibliotheque/`. En-tête : `titre`, `sous-titre`, `ordre` (n° de la collection), `serie`, `tome`, `auteur`, `titre-vo`, `periode`, `regions`, `resume`, `lien-campagne` (`fort`, `moyen` ou `faible`). La page `bibliotheque.html` (onglet Romans) les liste par série (`<!-- liste:bibliotheque -->`) et met en tête celles qui touchent la campagne (`<!-- liste:bibliothequecampagne -->`).
- `src/contenu/pages/*` : pages d'accueil et de référence (chronologie, personnages, lieux, Isidoro, recoupements, règles)

Chaque fichier commence par un en-tête `---` (titre, sous-titre, ordre, résumé…). Dans le texte, trois encadrés sont disponibles, et un bloc pour replier une section :

```
::: vision
Un futur possible vu dans les vasques.
:::

::: hors-jeu
Ce que savent les joueurs, pas les personnages.
:::

::: note
Une remarque.
:::

::: repli
## Le titre reste visible
Le reste de la section est replié ; un lien vers la section ou vers un de ses passages la déplie.
:::
```

`::: repli-ouvert` fait la même chose, section dépliée au départ. Les encadrés peuvent s'imbriquer (un `::: hors-jeu` dans un `::: repli`). Dans les pages HTML (carte, chronologie, progression), on écrit directement `<details class="repli"><summary><h2 id="…">…</h2></summary><div class="repli__corps">…</div></details>`. Une section repliée qui contient des fiches, des lieux ou des fils affiche leur nombre près de son titre.

**Lisibilité.** Le site se lit surtout sur téléphone : ce qui sert à chaque séance reste ouvert, le reste (périodes anciennes, comptes passés, index, paliers lointains) se replie. Un nouveau texte long se range dans une section repliée plutôt que de rallonger la page.

### Après une séance

1. Nouvelle séance dans `src/contenu/seances/` et entrée de journal dans `src/contenu/journal/`, avec le même `ordre`. L'entrée de journal porte aussi `chapitre: N` : sur la page Journal, les entrées d'un chapitre sont repliées sous son Livre (l'entrée qui porte `livre: oui`) ; tant que le chapitre n'a pas de Livre, elles s'affichent dépliées.
2. Dans l'en-tête de la séance : `maintenant:` (le lieu) et `maintenant-date:` (la date, par exemple « après le 25 Ches 1373 CV (?) »), et dans l'essentiel un paragraphe `**Où l'on s'est arrêté** : …`. L'accueil, le pense-bête et la chronologie en tirent seuls leur « Où nous en sommes » (repères `<!-- maintenant:accueil -->`, `<!-- maintenant:pense-bete -->`, `<!-- maintenant:frise -->`) : c'est la séance la plus récente qui porte `maintenant:` qui compte.
3. Dans `pages/prochaine-seance.md` (« La suite »), refaire d'abord « L'essentiel », qui doit tenir sur un écran de téléphone : l'objectif, trois choses à préparer (`- [ ]`, elles se cochent sur le site et la coche reste dans le navigateur) et les questions au MJ les plus pressantes. Le reste est replié. Puis mettre à jour les fils : « En cours » et « Les fils ouverts », avec le statut correspondant (`statut--encours`, `statut--ouvert`). La page ne parle que de l'avenir : un fil résolu (`statut--resolu`), un plan joué ou un recoupement accompli se déplace, sans être supprimé, dans `pages/archives.md`. Les anciennes pages `fils-ouverts.html` et `futur-de-la-campagne.html` renvoient à « La suite ».
4. La chronologie, les personnages, la carte et les mots-clés se complètent comme avant.

5. Retirer ce qui est dépassé : passer à « passé » les repères concernés de `src/contenu/reperes.txt`, lancer `node src/perimes.mjs`, puis réécrire chaque passage listé ou le déplacer dans `pages/archives.md`. Relire les pages vivantes (en-tête `a-jour: N`) et y mettre le numéro de la séance : la même commande signale celles qui sont en retard.
6. Dans `personnages.md`, revoir les marques en bout de ligne : `<!-- en-ce-moment -->` cite la fiche en tête de page, `<!-- en-retrait -->` la replie en bas de sa section. Un mort passe seul en retrait, sauf `<!-- au-premier-plan -->`.

### Annoter une information qui se périmera

Un plan, un « où il en est », une date de séance ou une question au MJ ne valent qu'un temps. On l'écrit au bout de la ligne, sans que rien s'affiche sur le site :

```
- **Malakar** : faire confirmer le mot de passe. <!-- jusque: malakar -->
```

- Les repères (`malakar`, `convoi`, `qurth`…) sont déclarés dans `src/contenu/reperes.txt`, « à venir » ou « passé ». `aventure-7` n'a pas besoin de l'être : il passe dès que la séance existe.
- `node src/perimes.mjs` liste ce qui est périmé (`--tout` : toutes les annotations). `node src/build.mjs` en donne le nombre.
- Les séances, le journal et les documents racontent le passé : ils ne se périment pas et ne s'annotent pas. Les pages « La suite » et « Recoupements » ne gardent que ce qui sert encore ; le reste va dans les archives, et l'histoire dans les séances.

### Liens automatiques vers les fiches

Dans les séances et le journal, la première mention de chaque personnage et de chaque lieu devient un lien vers sa fiche. Les noms viennent de la première colonne des tableaux de `personnages.md` (le nom entier, ses parties séparées par une virgule ou « et », le nom sans titre comme « Père », et le premier mot s'il fait au moins cinq lettres) et des lieux de `carte.html` (sans l'article). Un nom porté par deux fiches n'est pas lié, pas plus que les fiches dont le nom commence par un article ; la liste `NON_LIES` de `src/build.mjs` écarte les autres (aujourd'hui « Isidoro » et « Vaux »). Chaque fiche de personnage reçoit une ancre `#p-…`. Toucher un nom lié ouvre une bulle d'aperçu (qui c'est, où il en est, ou la description du lieu) ; un second toucher, ou le lien de la bulle, ouvre la fiche. Les aperçus sont générés dans `assets/js/fiches-index.js`.

### Personnages : fiches et camps

`pages/personnages.md` garde ses tableaux « Nom | Qui | Où il en est | Sources » (les liens automatiques en dépendent), mais le site affiche une fiche par ligne : le nom, la première phrase de « Qui », « Où il en est », puis le reste et les sources repliés. Un `<span class="etat etat--mort">` en tête de « Où il en est » grise la fiche et ajoute †. Les sections sont rangées par camp, et chacune est dans un `::: repli`. Sous le titre de section, une ligne seule suivie d'une ligne vide déclare le camp, qui colore le bord des fiches :

```
<!-- camp: allie -->
```

Camps possibles : `allie`, `ennemi`, `neutre`, `mixte` (pas de couleur), `histoire` (figures du passé). Un nouveau personnage s'ajoute dans la section de son camp, pas dans une section par aventure.

### Le catalogue des objets et des sorts

`pages/catalogue.html` (La campagne → Objets et sorts) affiche `src/contenu/catalogue/` : `objets.tsv`, `sorts.tsv` (niveaux 0 à 4, prix en parchemin, baguette et potion), `missions.json` (les besoins de chaque mission et leurs étiquettes) et `reperes.json` (titres des livres, noms des usages). `build.mjs` en tire `assets/js/catalogue-donnees.js` ; l'affichage et les filtres sont dans `assets/js/catalogue.js`.

Les trois premiers fichiers viennent de l'inventaire du projet Claude (`inventaire-missions/`) : corriger là-bas, puis `python3 vers-le-site.py CHEMIN_DU_DEPOT` et `node src/build.mjs`.

L'adresse garde les filtres, pour envoyer une sélection : `catalogue.html#mission=infiltration&max=500&genre=potion`. Clés : `mission`, `q` (mots), `genre` (objet, potion, parchemin, baguette, prepare), `max` (50, 300, 1000, 5000, 20000), `niveau` (1 à 4), `livre` (base, 35 ou un sigle), `usage`, `idees=1`.

### Deux tables, une campagne

Le site réunit les deux tables de la campagne des Lames de Tymora (celle de Théodoric, l'ancienne campagne, et celle d'Isidoro) sans filtre : depuis novembre 2026, tout le contenu est commun et il n'y a plus de sélecteur « Point de vue ».

- La table de Théodoric est allée plus loin dans le temps (Mintar, 15 Tarsakh 1373) : on date les informations plutôt que de les cacher (« Tient Mintar en Ches 1373. Tué le 15 Tarsakh 1373 »).
- Ce que les joueurs savent et que les personnages ignorent encore va dans un encadré `::: hors-jeu`, et la liste « savoir de joueur » de `prochaine-seance.md` sert de garde-fou à la table.
- N'ajoutez plus d'étiquettes `{@isidoro}`, `{@theodoric}`, `{@mj}` ni de `data-savoir` : le build les lit encore pour ne rien casser, mais elles n'ont plus d'effet.

### Mots-clés cachés de la recherche

`src/contenu/mots-cles.txt` ajoute des mots invisibles sur le site mais trouvés par la recherche : synonymes, termes VO, questions (« combien d'or », « level up »), fautes de dictée (« Akampour », « Timora »). Le mode d'emploi est en tête du fichier ; à compléter à chaque nouvelle séance.

### Rubriques

Trois rubriques : La campagne (`rubrique: campagne` : les séances des deux tables, le journal, la prochaine séance et les fils), Le monde (`rubrique: monde` : personnages, carte et lieux, chronologie, recoupements, documents), Les héros (`rubrique: heros` : Isidoro, sa progression, les règles, les Lames de Tymora). Si un nouveau héros remplace Isidoro, sa fiche s'ajoute aux onglets des héros. Une page choisit sa rubrique avec `rubrique:` dans son en-tête ; les onglets sont définis en haut de `src/build.mjs`. Une page qui a déménagé garde son ancienne adresse avec un en-tête `redirection: nouvelle-page.html` (voir `src/contenu/pages/lieux.html`).

### Une séance : l'essentiel, le journal, le déroulé

Une page de séance s'affiche en trois niveaux :

1. **L'essentiel**, en tête : le bloc `::: essentiel … :::` du fichier de séance (il peut contenir d'autres encadrés, par exemple `::: vision`). Deux écrans de téléphone au plus, soit 300 à 400 mots, toujours dans cet ordre :
   - **Ce qui s'est passé** : 5 à 7 puces d'une ligne ou deux, un seul mot en gras par puce (son étiquette) ;
   - **Ce que l'on sait désormais** : 4 à 6 puces, avec les liens vers les documents ;
   - un encadré `::: vision` : les visions accomplies et toujours ouvertes, sans titre en gras (l'encadré se présente seul) ;
   - **Où l'on s'est arrêté** (repris par l'accueil, le pense-bête et la chronologie), puis **Bilan** en une phrase.

   Le trajet, les notes de correction (« Corrigé d'après le compte-rendu du MJ… »), le détail des découvertes et de l'expérience vont dans le déroulé : le trajet dans « Personnages et contexte », les corrections dans « Conventions de lecture », la liste complète des découvertes dans une section « Ce que l'on sait désormais, en détail ». Rien ne se perd : l'essentiel résume, le déroulé garde tout.
2. **Le journal d'Isidoro** : une carte vers l'entrée de `journal/` qui porte le même `ordre`. Le journal renvoie à son tour vers la séance. L'entrée de journal reste courte, 1 500 à 2 000 mots comme la partie 1, dans la voix d'Isidoro : ce qu'il vit, ressent et retient. Les petits détails (prix, trajets, jets de dés, anecdotes, contenu des documents) vont dans le déroulé de la séance, jamais dans le journal.
3. **Le déroulé complet** : tout le reste du fichier, replié. Un lien vers une de ses sections (sommaire, recherche, autre page) le déplie.

Dans l'en-tête, `points:` donne les 4 ou 5 puces de la carte de la séance sur la page Séances, séparées par `|`.

Pour ajouter une séance : créer `src/contenu/seances/aventure-3.md` (avec `ordre: 3`, `points:` et un bloc `::: essentiel`), faire de même dans `journal/`, mettre à jour « Où nous en sommes » dans `src/contenu/pages/index.html`, le pense-bête `src/contenu/pages/prochaine-seance.md` et la chronologie, puis lancer le script.

### La carte et les lieux

`carte.html` (rubrique Le monde, onglet « Carte et lieux ») réunit la carte et l'index des lieux ; l'ancienne page `lieux.html` y renvoie. C'est une carte interactive : zoom à la molette, au pincement ou aux boutons, fiche de chaque lieu au clic, calques, recherche, et la carte de référence en surimpression. Elle respecte le point de vue.

Les lieux sont la liste de `src/contenu/pages/carte.html` : chaque `<li data-carte="…">` devient un nom sur la carte et une entrée de l'index sous la carte. Pour en ajouter un, copier une ligne voisine et changer :

- `data-carte` : `campagne`, `repaire`, `capitale`, `ville`, `ruine`, `region`, `mer` ou `relief` ; pour les comtés de la rive nord, aussi `bourg`, `hameau`, `fort`, `auberge`, `mine`, `site` (lieu marqué d'une croix), `lieudit`, `comte`, `eau` (rivière) et `route` ;
- `data-x`, `data-y` : la position (le cadre fait 1585 × 1194, soit 1,5 × les pixels de `src/carte/reference.png` ; Saelmur est en 865,5, 921) ;
- `data-niv` : 1 toujours visible, 2, 3 ou 4 à mesure qu'on zoome, 5 et 6 pour les bourgs puis les hameaux des comtés ;
- au besoin `data-pos="g|d|h|b"` (côté du nom), `data-rot` (inclinaison en degrés) et `data-approx` (position supposée).

Le fond illustré (côtes, reliefs, forêts) se régénère avec les scripts de `src/carte/` (voir leur README).

### Lecture hors ligne

Le site s'installe sur l'écran d'accueil du téléphone (`manifest.webmanifest`). `src/sw.js` est le modèle de `sw.js`, que `build.mjs` complète avec la liste des fichiers gardés d'avance : toutes les pages de la campagne, la recherche, le catalogue et l'aperçu de la carte. Les romans, les PDF, les photos et les détails de la carte ne sont gardés qu'une fois ouverts. En ligne, on affiche toujours la version publiée.

### L'archive à télécharger

`registre-isidoro.zip` n'est pas dans le dépôt : GitHub la fabrique à chaque publication. Pour l'obtenir en local : `node src/build.mjs --archive`.

## Structure

- `assets/css`, `assets/js` : style et recherche ; `assets/js/recherche-index.js` est généré
- `assets/img` : cartes, plans, fiche du personnage
- `assets/pdf` : documents d'origine (polices allégées, texte identique)
- `assets/carte` : fond de la carte de Faerûn (aperçu, tuiles, carte de référence) ; `assets/css/carte.css` et `assets/js/carte.js`
- `assets/fonts` : IM Fell English, Spectral et Spectral SC (licence SIL OFL)
- `pages/le-persistant.html` : le guide de build « Le Persistant » d'origine, repris en entier dans la page `progression.html`

## À savoir

Le dépôt est public : pas de photo ni de scan de livres publiés (les pages du Manuel des Joueurs et le bestiaire de gemmaline.com ont été retirés en décembre 2026 ; ils restent dans l'historique Git). On cite le livre et la page.
