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
- `src/contenu/pages/*` : pages d'accueil et de référence (chronologie, personnages, lieux, Isidoro, recoupements, règles)

Chaque fichier commence par un en-tête `---` (titre, sous-titre, ordre, résumé…). Dans le texte, trois encadrés sont disponibles :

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
```

### Deux tables, une campagne

Le site réunit les deux tables de la campagne des Lames de Tymora (celle de Théodoric, l'ancienne campagne, et celle d'Isidoro) sans filtre : depuis novembre 2026, tout le contenu est commun et il n'y a plus de sélecteur « Point de vue ».

- La table de Théodoric est allée plus loin dans le temps (Mintar, 15 Tarsakh 1373) : on date les informations plutôt que de les cacher (« Tient Mintar en Ches 1373. Tué le 15 Tarsakh 1373 »).
- Ce que les joueurs savent et que les personnages ignorent encore va dans un encadré `::: hors-jeu`, et la liste « savoir de joueur » de `prochaine-seance.md` sert de garde-fou à la table.
- N'ajoutez plus d'étiquettes `{@isidoro}`, `{@theodoric}`, `{@mj}` ni de `data-savoir` : le build les lit encore pour ne rien casser, mais elles n'ont plus d'effet.

### Mots-clés cachés de la recherche

`src/contenu/mots-cles.txt` ajoute des mots invisibles sur le site mais trouvés par la recherche : synonymes, termes VO, questions (« combien d'or », « level up »), fautes de dictée (« Akampour », « Timora »). Le mode d'emploi est en tête du fichier ; à compléter à chaque nouvelle séance.

### Rubriques

Trois rubriques : La campagne (`rubrique: campagne` : les séances des deux tables, le journal, la prochaine séance), Le monde (`rubrique: monde` : personnages, carte et lieux, chronologie, recoupements, documents), Les héros (`rubrique: heros` : Isidoro, sa progression, les règles, les Lames de Tymora). Si un nouveau héros remplace Isidoro, sa fiche s'ajoute aux onglets des héros. Une page choisit sa rubrique avec `rubrique:` dans son en-tête ; les onglets sont définis en haut de `src/build.mjs`. Une page qui a déménagé garde son ancienne adresse avec un en-tête `redirection: nouvelle-page.html` (voir `src/contenu/pages/lieux.html`).

### Une séance : l'essentiel, le journal, le déroulé

Une page de séance s'affiche en trois niveaux :

1. **L'essentiel**, en tête : le bloc `::: essentiel … :::` du fichier de séance (il peut contenir d'autres encadrés, par exemple `::: vision`). Une à deux pages d'écran : le trajet, ce qui s'est passé, ce que l'on sait désormais, les visions à garder en tête, où l'on s'est arrêté, le bilan.
2. **Le journal d'Isidoro** : une carte vers l'entrée de `journal/` qui porte le même `ordre`. Le journal renvoie à son tour vers la séance.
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

## Structure

- `assets/css`, `assets/js` : style et recherche ; `assets/js/recherche-index.js` est généré
- `assets/img` : cartes, plans, fiche du personnage, photos du Manuel des Joueurs
- `assets/pdf` : documents d'origine (polices allégées, texte identique)
- `assets/carte` : fond de la carte de Faerûn (aperçu, tuiles, carte de référence) ; `assets/css/carte.css` et `assets/js/carte.js`
- `assets/fonts` : IM Fell English, Spectral et Spectral SC (licence SIL OFL)
- `pages/le-persistant.html` : le guide de build « Le Persistant » d'origine, repris en entier dans la page `progression.html`

## À savoir

Le dépôt contient des photos de pages du Manuel des Joueurs et une impression du bestiaire de gemmaline.com : à garder privé si le dépôt est publié en ligne.
