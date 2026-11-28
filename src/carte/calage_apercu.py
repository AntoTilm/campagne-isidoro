# Contrôle du calage : déforme la photo d'une carte du MJ dans le repère du site et la pose, en transparence,
# sur le fond de carte, avec les lieux de la page et le calque des routes. Sert à vérifier et corriger les points
# de calage (côte, rivières, villes) avant de relever les tracés.
# usage : python3 src/carte/calage_apercu.py COMTE PHOTO SORTIE.png [--cadre x0 y0 x1 y1] [--echelle 24] [--opacite .55]
import os, re, sys, json, html, argparse
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageOps
from scipy.interpolate import RBFInterpolator
ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
from calage import transformations
REPO = os.path.join(ICI, '..', '..')

ap = argparse.ArgumentParser()
ap.add_argument('comte'); ap.add_argument('photo'); ap.add_argument('sortie')
ap.add_argument('--cadre', nargs=4, type=float); ap.add_argument('--echelle', type=float, default=24)
ap.add_argument('--opacite', type=float, default=.55)
ap.add_argument('--traces', action='store_true', help='dessine aussi les tracés calés de rive-nord.json')
a = ap.parse_args()
SRC = json.load(open(os.path.join(ICI, 'detail', 'rive-nord-sources.json')))
f = transformations(SRC, [c for c in SRC if c not in ('_', 'm1')])[a.comte]

photo = np.array(ImageOps.exif_transpose(Image.open(a.photo)).convert('RGB'))
h, w = photo.shape[:2]
# échantillons photo → carte, puis interpolation inverse carte → photo
gx, gy = np.meshgrid(np.linspace(0, w - 1, 45), np.linspace(0, h - 1, 45))
Pp = np.c_[gx.ravel(), gy.ravel()]
Pc = f(Pp)
if a.cadre: x0, y0, x1, y1 = a.cadre
else:
    x0, y0 = Pc.min(0) - 2; x1, y1 = Pc.max(0) + 2
inv = RBFInterpolator(Pc, Pp, kernel='thin_plate_spline', neighbors=80, smoothing=0.0)
E = a.echelle
W, H = int((x1 - x0) * E), int((y1 - y0) * E)
ox, oy = np.meshgrid(np.arange(W) / E + x0, np.arange(H) / E + y0)
src = inv(np.c_[ox.ravel(), oy.ravel()]).astype(np.float32)
mx, my = src[:, 0].reshape(H, W), src[:, 1].reshape(H, W)
dans = (mx >= 0) & (mx < w) & (my >= 0) & (my < h)
deforme = cv2.remap(photo, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(255, 255, 255))

# fond : tuiles du site (niveau 5 si elles existent, sinon 4)
def fond():
    T = 512
    for L in (5, 4, 3):
        s = 2 ** L
        im = Image.new('RGB', (int((x1 - x0) * s), int((y1 - y0) * s)), (235, 225, 200))
        n = 0
        for i in range(int(x0 * s // T), int(x1 * s // T) + 1):
            for j in range(int(y0 * s // T), int(y1 * s // T) + 1):
                p = os.path.join(REPO, f'assets/carte/tuiles/{L}/{i}_{j}.webp')
                if os.path.exists(p): im.paste(Image.open(p).convert('RGB'), (int(i * T - x0 * s), int(j * T - y0 * s))); n += 1
        if n: return im.resize((W, H), Image.LANCZOS)
    return Image.new('RGB', (W, H), (235, 225, 200))
base = np.array(fond()).astype(float)
al = np.where(dans[..., None], a.opacite, 0.0)
im = Image.fromarray((base * (1 - al) + deforme.astype(float) * al).astype(np.uint8))
d = ImageDraw.Draw(im)
try:
    F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 12)
except OSError:
    F = ImageFont.load_default()
P = lambda x, y: ((x - x0) * E, (y - y0) * E)
# côte et rivières du site : contour de l'eau des tuiles, déjà visible ; lieux de la page
s = open(os.path.join(ICI, '..', 'contenu', 'pages', 'carte.html'), encoding='utf-8').read()
for attrs, corps in re.findall(r'<li\b([^>]*)>(.*?)</li>', s, flags=re.S):
    at = dict(re.findall(r'(data-[\w-]+)="([^"]*)"', attrs))
    m = re.search(r'class="lieu__nom"[^>]*>(.*?)<', corps, flags=re.S)
    if not m or 'data-x' not in at: continue
    x, y = float(at['data-x']), float(at['data-y'])
    if not (x0 <= x <= x1 and y0 <= y <= y1) or at.get('data-carte') in ('comte', 'eau', 'region', 'relief', 'mer', 'route', 'lieudit'): continue
    X, Y = P(x, y)
    d.ellipse([X - 4, Y - 4, X + 4, Y + 4], fill=(0, 0, 0)); d.text((X + 6, Y - 7), html.unescape(m.group(1)), fill=(0, 0, 0), font=F)
# tracés calés du comté (rive-nord.json), pour vérifier qu'ils recouvrent bien ceux de la photo
if a.traces:
    rn = json.load(open(os.path.join(ICI, 'detail', 'rive-nord.json')))
    COUL = {'routes': (200, 0, 0), 'chemins': (230, 120, 0), 'ruisseaux': (0, 60, 230), 'frontieres': (140, 0, 170), 'bois': (0, 130, 0), 'marais': (0, 140, 140)}
    for couche, coul in COUL.items():
        for t in rn.get(couche, []):
            if t.get('comte') not in (a.comte, 'm1'): continue
            Q = [P(x, y) for x, y in t['pts']] + ([P(*t['pts'][0])] if couche in ('bois', 'marais') else [])
            if len(Q) > 1: d.line(Q, fill=coul, width=2)
# points de calage du comté : où ils tombent (rouge) et où ils devraient tomber dans m1 (vert)
for nom, p, q in SRC[a.comte]['calage']:
    X, Y = P(*f(p)[0])
    d.line([(X - 7, Y - 7), (X + 7, Y + 7)], fill=(220, 0, 0), width=3); d.line([(X - 7, Y + 7), (X + 7, Y - 7)], fill=(220, 0, 0), width=3)
    d.text((X + 8, Y + 2), nom, fill=(220, 0, 0), font=F)
im.save(a.sortie)
print('ok', a.sortie, im.size, 'cadre', [round(v, 1) for v in (x0, y0, x1, y1)])
