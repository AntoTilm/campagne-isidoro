# Fond de la carte de Faerûn

Ces scripts dessinent le fond illustré de `carte.html` (côtes, fleuves, forêts, jungles, montagnes, désert, décor), le calque des routes et le découpent en tuiles.
Les **noms et les lieux** ne sont pas ici : ils sont dans `src/contenu/pages/carte.html` et se modifient comme le reste du contenu.

- `reference.png` : la carte de Faerûn en version française fournie par Antoine. Tout le tracé général en est tiré.
- `geo.py` : lit la référence et en tire les masques (mer, fleuves, forêts, jungles, montagnes, désert), en effaçant les dessins posés sur la mer (poissons volants, galion, ancre, serpent, légende).
- `detail/` : les régions redessinées d'après des cartes plus précises, qui remplacent la référence dans leur cadre.
  - `regions.json` : pour chaque région, sa carte de classes (0 hors zone, 1 terre, 2 eau, 3 forêt, 4 forêt du sud, 5 montagnes, 6 désert ; `montagnes: true` quand la région fournit ses propres montagnes), son cadre, le cadre du niveau de tuiles 5 (`zoom`) et la zone où les glyphes sont deux fois plus petits (`glyphes_fins`).
  - `lac-vapeur.png` et `lac-vapeur.json` : le Lac de Vapeur d'après la carte imprimée photographiée par Antoine (côtes, forêts, Route dorée, pistes, la Scelptar). La photo elle-même n'est pas dans le dépôt.
  - `rive-nord-sources.json` : les points de calage et les noms relevés sur les cartes dessinées par le MJ (la rive nord, et les comtés du Clos, de Bridgestone, d'Arsogne, de Saelmur et de Mintar). Relevés à la main (photos dans le projet Claude « DnD 3.5 ») : la carte d'ensemble m1, y compris les routes au crayon (Fort Mur–le Clos, les routes de Ghlinin) ; tout le comté de Saelmur ; les routes et les bois du comté de Mintar, repris de leur vectorisation (la photo du comté manque). Les comtés du Clos, de Bridgestone et d'Arsogne restent vectorisés.
  - `rive-nord.json` : produit par `rive_nord.py` (rivières, ruisseaux, routes, sentiers, frontières, lisières, bois et lieux, en unités de carte).
  - `haute-foret-sources.json`, `haute-foret.png`, `haute-foret.json` : la Haute-Forêt, le Nord et la lisière de l'Anauroch jusqu'à Evereska, d'après la carte régionale officielle photographiée par Antoine (points de calage, polygones des forêts, montagnes, eaux et désert relevés à la main ; rivières et routes relevées sur la photo).
  - `cormyr-sources.json`, `cormyr.png`, `cormyr.json` : le Cormyr, les Vaux, le Cormanthor et la Mer de Lune, de même.
- `region_officielle.py` : régénère la carte des classes d'une de ces régions depuis ses sources (`python3 src/carte/region_officielle.py haute-foret`), et, si on lui donne la photo (nord en haut), ses rivières et routes (`python3 src/carte/region_officielle.py cormyr PHOTO.jpg`). Les photos des cartes imprimées ne sont pas dans le dépôt.
- `vecto.py` : outils de vectorisation des cartes dessinées à la main (couleur → squelette → tracés lissés).
- `calage.py` : les transformations photo → carte (m1 calée sur la carte imprimée, chaque comté calé sur m1).
- `rive_nord.py` : cale les cartes du MJ sur la carte (`python3 src/carte/rive_nord.py DOSSIER_DES_PHOTOS`, photos `m1_rive_nord.jpg`, `c_clos.jpg`, `c_bridgestone.jpg`, `c_arsogne.jpg`, `c_saelmur.jpg`, `c_mintar.jpg`). Les tracés relevés à la main dans `rive-nord-sources.json` (clés `routes`, `chemins`, `ruisseaux`, `rivieres`, `frontieres`, `lisieres`, `bois`, `marais`, comme pour m1) remplacent la vectorisation par couleur, qui laisse des bouts de traits et des routes coupées aux limites des comtés. Un point de tracé est `[x, y]` en pixels de la photo, ou `"@Nom"` pour passer exactement par un lieu, même dans un comté voisin : c'est ainsi qu'on raccorde les routes d'un comté à l'autre. Les bouts libres rejoignent la route voisine à moins de 1,2 unité (pour un tracé de m1, seulement avec `"accroche": true` ou une distance). Une couche relevée vide (`"bois": []`) efface la couche vectorisée. Sans photo ni relevé, un comté garde les tracés déjà calés. La côte des cartes du MJ ne suit pas celle de la carte imprimée : les frontières et ruisseaux relevés s'arrêtent à la rive du site, et les routes relevées qui passeraient dans le lac sont repoussées sur la terre ferme (les fleuves étroits, eux, se franchissent). Un point de calage de comté peut viser directement un point de la carte du site (`{"carte": [x, y]}`), par exemple pour poser une frontière sur la rive.
- `grille.py` : quadrille une photo de carte du MJ en pixels, avec ce qui est déjà relevé pour le comté, pour lire les coordonnées des tracés (`python3 src/carte/grille.py PHOTO sortie.png --comte mintar --cadre 1300 900 1900 1400 --pas 50 --echelle 1.5`).
- `calage_apercu.py` : pose la photo déformée d'un comté (ou de m1) sur le fond de carte pour vérifier le calage, et avec `--traces` les tracés calés par-dessus (`python3 src/carte/calage_apercu.py saelmur PHOTO sortie.png --traces`).
- `verifie_reseau.py` : liste les lieux qu'aucune route ne dessert, les bouts morts, les passages de la Minta et les pistes de la carte imprimée qui doublent une route du MJ.
- `lieux_page.py` : reporte la position calculée des lieux des comtés dans `src/contenu/pages/carte.html` (`--ecrire`).
- `rendu.py` : produit `faerun.svg` (sans texte), dans le style parchemin.
- `traces.py` : produit `assets/carte/traces.svg`, le calque vectoriel (routes, sentiers, ruisseaux, frontières, bois) posé sur les tuiles ; chaque tracé porte la classe du niveau de zoom où il apparaît (`n3` à `n6`).
- `tuiles.py` : produit `assets/carte/tuiles/` (niveaux 1 à 3 sur toute la carte, 4 sur les régions détaillées, 5 sur les comtés ; tuiles de 512 px) et `assets/carte/faerun-apercu.webp`. Recopier ensuite le contenu de `assets/carte/tuiles/index.json` dans l'attribut `data-niveaux` de `carte.html`.

Régénérer (Python 3 avec opencv-python, numpy, scipy, scikit-image, Pillow et playwright + Chromium) :

```
python3 src/carte/rendu.py
python3 src/carte/traces.py
python3 src/carte/tuiles.py
```

Pour les seules routes et lieux de la rive nord (sans toucher aux rivières, donc sans refaire les tuiles) :

```
python3 src/carte/rive_nord.py
python3 src/carte/lieux_page.py --ecrire
python3 src/carte/traces.py
python3 src/carte/verifie_reseau.py
node src/build.mjs
```

Repère des lieux (`data-x`, `data-y`) : 1,5 unité par pixel de `reference.png`, soit un cadre de 1585 × 1194. Pour placer un lieu, repérer son point sur la référence et multiplier ses coordonnées par 1,5. Les lieux des comtés sont dans `detail/rive-nord.json` (champ `lieux`).
