# Reporte dans la page carte.html (data-x, data-y) la position des lieux des cartes du MJ calculée par rive_nord.py.
# usage : python3 src/carte/lieux_page.py           (affiche les déplacements)
#         python3 src/carte/lieux_page.py --ecrire  (modifie src/contenu/pages/carte.html)
import os, re, sys, json, html
ICI = os.path.dirname(os.path.abspath(__file__))
PAGE = os.path.join(ICI, '..', 'contenu', 'pages', 'carte.html')
ALIAS = {'camp de tyr': 'le camp militaire', 'camp des réfugiés': 'le camp des réfugiés'}  # nom sur la carte du MJ → nom de la page
norm = lambda s: re.sub(r'\s+', ' ', html.unescape(s).replace('’', "'")).strip().lower()
rn = json.load(open(os.path.join(ICI, 'detail', 'rive-nord.json')))
voulu = {}
for l in rn['lieux']:
    k = norm(l['nom']); voulu[ALIAS.get(k, k)] = (l['x'], l['y'], l['comte'] or 'm1')
s = open(PAGE, encoding='utf-8').read()
bouge = []
def remplace(m):
    attrs, corps = m.group(1), m.group(2)
    n = re.search(r'class="lieu__nom"[^>]*>(.*?)<', corps, flags=re.S)
    x = re.search(r'data-x="([^"]*)"', attrs); y = re.search(r'data-y="([^"]*)"', attrs)
    if not (n and x and y): return m.group(0)
    k = norm(n.group(1))
    ax, ay = float(x.group(1)), float(y.group(1))
    if k not in voulu or not (740 <= ax <= 1010 and 800 <= ay <= 960): return m.group(0)   # homonymes hors de la rive nord
    nx, ny, src = voulu[k]
    if abs(nx - ax) < 0.05 and abs(ny - ay) < 0.05: return m.group(0)
    bouge.append((html.unescape(n.group(1)), src, (ax, ay), (nx, ny)))
    fmt = lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')
    attrs = attrs.replace(x.group(0), f'data-x="{fmt(nx)}"').replace(y.group(0), f'data-y="{fmt(ny)}"')
    return f'<li{attrs}>{corps}</li>'
s2 = re.sub(r'<li\b([^>]*)>(.*?)</li>', remplace, s, flags=re.S)
for nom, src, a, b in bouge: print(f'{nom} ({src}) : {a[0]:g},{a[1]:g} → {b[0]:g},{b[1]:g}')
print(len(bouge), 'lieu(x) déplacé(s)')
if '--ecrire' in sys.argv and bouge:
    open(PAGE, 'w', encoding='utf-8').write(s2); print('page mise à jour')
