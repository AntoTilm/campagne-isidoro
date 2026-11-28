# Aide au relevé à la main des cartes du MJ : quadrille une photo (ou un morceau) en pixels de la photo,
# et y superpose ce qui est déjà relevé pour ce comté dans rive-nord-sources.json (lieux, calage, tracés).
# usage : python3 src/carte/grille.py PHOTO SORTIE.png [--comte mintar] [--cadre x0 y0 x1 y1] [--pas 100] [--echelle 1]
#         [--sans-traces]
import sys, os, json, argparse, re
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps

ICI = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument('photo'); ap.add_argument('sortie')
ap.add_argument('--comte'); ap.add_argument('--cadre', nargs=4, type=float)
ap.add_argument('--pas', type=float, default=100); ap.add_argument('--echelle', type=float, default=1.0)
ap.add_argument('--sans-traces', action='store_true')
a = ap.parse_args()

im = ImageOps.exif_transpose(Image.open(a.photo)).convert('RGB')
x0, y0, x1, y1 = a.cadre if a.cadre else (0, 0, im.width, im.height)
im = im.crop((int(x0), int(y0), int(x1), int(y1)))
E = a.echelle
im = im.resize((max(1, int(im.width * E)), max(1, int(im.height * E))), Image.LANCZOS)
calque = Image.new('RGBA', im.size, (0, 0, 0, 0))
d = ImageDraw.Draw(calque)
try:
    F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', max(11, int(13 * min(2, max(1, E)))))
    Fp = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', max(10, int(11 * min(2, max(1, E)))))
except OSError:
    F = Fp = ImageFont.load_default()
P = lambda x, y: ((x - x0) * E, (y - y0) * E)

# quadrillage : traits forts tous les « pas », fins à mi-pas
pas = a.pas
k0 = int(np.floor(x0 / (pas / 2)))
for k in range(k0, int(x1 / (pas / 2)) + 2):
    gx = k * pas / 2
    if not (x0 <= gx <= x1): continue
    fort = (k % 2 == 0)
    X = (gx - x0) * E
    d.line([(X, 0), (X, im.height)], fill=(255, 0, 255, 150 if fort else 70), width=1)
    if fort:
        for Y in (2, im.height - 16):
            d.rectangle([X + 1, Y, X + 1 + 9 * len(str(int(gx))), Y + 14], fill=(255, 255, 255, 200)); d.text((X + 2, Y), str(int(gx)), fill=(160, 0, 160, 255), font=Fp)
k0 = int(np.floor(y0 / (pas / 2)))
for k in range(k0, int(y1 / (pas / 2)) + 2):
    gy = k * pas / 2
    if not (y0 <= gy <= y1): continue
    fort = (k % 2 == 0)
    Y = (gy - y0) * E
    d.line([(0, Y), (im.width, Y)], fill=(255, 0, 255, 150 if fort else 70), width=1)
    if fort:
        for X in (2, im.width - 44):
            d.rectangle([X, Y + 1, X + 9 * len(str(int(gy))), Y + 15], fill=(255, 255, 255, 200)); d.text((X + 1, Y + 1), str(int(gy)), fill=(160, 0, 160, 255), font=Fp)

if a.comte:
    S = json.load(open(os.path.join(ICI, 'detail', 'rive-nord-sources.json')))[a.comte]
    lieux = {re.sub(r'\s+', ' ', n.replace('’', "'")).strip().lower(): p for n, _, p in S.get('lieux', [])}
    for n, p, _ in S.get('calage', []):
        lieux.setdefault(n.replace('’', "'").strip().lower(), p)
        X, Y = P(*p)
        d.line([(X - 9, Y), (X + 9, Y)], fill=(0, 170, 0, 255), width=3); d.line([(X, Y - 9), (X, Y + 9)], fill=(0, 170, 0, 255), width=3)
        d.text((X + 6, Y + 4), n, fill=(0, 120, 0, 255), font=Fp)
    for n, typ, p in S.get('lieux', []):
        X, Y = P(*p)
        d.ellipse([X - 6, Y - 6, X + 6, Y + 6], outline=(255, 0, 0, 255), width=3)
        d.text((X + 8, Y - 18), n, fill=(200, 0, 0, 255), font=F)
    if not a.sans_traces:
        COUL = {'routes': (255, 60, 0, 230), 'chemins': (255, 160, 0, 230), 'ruisseaux': (0, 90, 255, 230), 'rivieres': (0, 40, 200, 230),
                'frontieres': (150, 0, 200, 230), 'lisieres': (0, 140, 60, 230), 'bois': (0, 160, 60, 230), 'marais': (0, 150, 150, 230)}
        for couche, coul in COUL.items():
            for t in S.get(couche, []):
                nom, pts = (t[0], t[1]) if isinstance(t, list) else (t.get('nom', ''), t['pts'])
                Q = []
                for p in pts:
                    if isinstance(p, str):
                        q = lieux.get(re.sub(r'\s+', ' ', p[1:].replace('’', "'")).strip().lower())
                        if q is None: continue          # lieu d'un autre comté : hors de cette photo
                        p = q
                    Q.append(P(*p))
                if couche in ('bois', 'marais') and Q: Q.append(Q[0])
                if len(Q) > 1: d.line(Q, fill=coul, width=4 if couche in ('routes', 'rivieres') else 3)
                for q in Q: d.ellipse([q[0] - 3, q[1] - 3, q[0] + 3, q[1] + 3], fill=coul)
                if nom and Q: d.text((Q[len(Q) // 2][0] + 5, Q[len(Q) // 2][1] + 3), nom, fill=coul, font=Fp)

out = Image.alpha_composite(im.convert('RGBA'), calque).convert('RGB')
out.save(a.sortie)
print('ok', a.sortie, out.size, 'cadre', (x0, y0, x1, y1))
