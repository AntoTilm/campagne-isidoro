# Contrôle du réseau de routes de la rive nord : lieux sans route, bouts morts, passages de la Minta, doublons
# entre les pistes de la carte imprimée (lac-vapeur.json) et les routes des cartes du MJ (rive-nord.json).
# usage : python3 src/carte/verifie_reseau.py [x0 y0 x1 y1]   (cadre en unités de carte ; par défaut les comtés)
import os, re, sys, json, html
import numpy as np
ICI = os.path.dirname(os.path.abspath(__file__))
X0, Y0, X1, Y1 = map(float, sys.argv[1:5]) if len(sys.argv) >= 5 else (775, 840, 940, 930)
rn = json.load(open(os.path.join(ICI, 'detail', 'rive-nord.json')))
lac = json.load(open(os.path.join(ICI, 'detail', 'lac-vapeur.json')))

def dedans(p, marge=0):
    return X0 + marge <= p[0] <= X1 - marge and Y0 + marge <= p[1] <= Y1 - marge

def dist_poly(p, P):
    P = np.asarray(P, float)
    if len(P) == 1: return float(np.hypot(*(P[0] - p)))
    A, B = P[:-1], P[1:]; AB = B - A
    t = np.clip(((p - A) * AB).sum(1) / np.maximum((AB * AB).sum(1), 1e-9), 0, 1)
    return float(np.hypot(*(A + AB * t[:, None] - p).T).min())

traits = []   # (source, couche, nom, pts)
for c in ('routes', 'chemins'):
    for t in rn.get(c, []): traits.append((t.get('comte') or 'm1', c, t.get('nom', ''), np.array(t['pts'], float)))
    for t in lac.get(c, []): traits.append(('carte imprimée', c, t.get('nom', ''), np.array(t['pts'], float)))
traits = [t for t in traits if any(dedans(p) for p in t[3])]

lieux = []
s = open(os.path.join(ICI, '..', 'contenu', 'pages', 'carte.html'), encoding='utf-8').read()
for attrs, corps in re.findall(r'<li\b([^>]*)>(.*?)</li>', s, flags=re.S):
    a = dict(re.findall(r'(data-[\w-]+)="([^"]*)"', attrs))
    m = re.search(r'class="lieu__nom"[^>]*>(.*?)<', corps, flags=re.S)
    if not m or 'data-x' not in a: continue
    p = np.array([float(a['data-x']), float(a['data-y'])])
    if dedans(p) and a.get('data-carte') in ('campagne', 'capitale', 'ville', 'bourg', 'hameau', 'fort', 'auberge', 'mine'):
        lieux.append((html.unescape(m.group(1)), a.get('data-carte'), p))

print(f'Cadre {X0:g},{Y0:g} → {X1:g},{Y1:g} : {len(lieux)} lieux, {len(traits)} routes et chemins')
print('\n1. Lieux à plus de 0,9 unité de toute route ou chemin')
isoles = []
for nom, typ, p in lieux:
    d = min((dist_poly(p, t[3]) for t in traits), default=99)
    if d > 0.9: isoles.append((d, nom, typ))
for d, nom, typ in sorted(isoles, key=lambda x: -x[0]): print(f'   {nom} ({typ}) : {d:.1f}')
print(f'   → {len(isoles)} sur {len(lieux)}')

print('\n2. Bouts morts (ni lieu, ni autre trait, ni bord du cadre à proximité)')
n = 0
for i, (src, c, nom, P) in enumerate(traits):
    for p in (P[0], P[-1]):
        if not dedans(p, 1.0): continue
        if any(np.hypot(*(q - p)) < 0.7 for _, _, q in lieux): continue
        if any(dist_poly(p, Q) < 0.5 for j, (_, _, _, Q) in enumerate(traits) if j != i): continue
        n += 1; print(f'   {src} / {c} {nom or ""} : bout en {p[0]:.1f}, {p[1]:.1f}')
print(f'   → {n}')

print('\n3. Passages de la Minta par une route ou un chemin')
minta = next((np.array(t['pts'], float) for t in rn.get('rivieres', []) if t.get('nom') == 'La Minta'), None)
def croisements(P, Q):
    out = []
    for a, b in zip(P[:-1], P[1:]):
        for c_, d_ in zip(Q[:-1], Q[1:]):
            r, s_ = b - a, d_ - c_
            den = r[0] * s_[1] - r[1] * s_[0]
            if abs(den) < 1e-12: continue
            t = ((c_ - a)[0] * s_[1] - (c_ - a)[1] * s_[0]) / den
            u = ((c_ - a)[0] * r[1] - (c_ - a)[1] * r[0]) / den
            if 0 <= t <= 1 and 0 <= u <= 1: out.append(a + r * t)
    return out
if minta is not None:
    for src, c, nom, P in traits:
        for q in croisements(P, minta):
            print(f'   {src} / {c} {nom or ""} : en {q[0]:.1f}, {q[1]:.1f}' + ('  (pont de Bridgestone)' if np.hypot(*(q - [836, 883.5])) < 1.5 else ''))

print('\n4. Pistes de la carte imprimée qui doublent une route du MJ (plus de la moitié à moins de 1,5 unité)')
mj = [t for t in traits if t[0] != 'carte imprimée']
for src, c, nom, P in traits:
    if src != 'carte imprimée': continue
    E = np.vstack([a + (b - a) * u for a, b in zip(P[:-1], P[1:]) for u in np.linspace(0, 1, 8, endpoint=False)] + [P[-1:]])
    E = np.array([e for e in E if dedans(e)])
    if not len(E): continue
    proche = np.array([min(dist_poly(e, t[3]) for t in mj) < 1.5 for e in E]) if mj else np.zeros(len(E), bool)
    if proche.mean() > 0.5: print(f'   {c} {nom or ""} de {P[0][0]:.0f},{P[0][1]:.0f} à {P[-1][0]:.0f},{P[-1][1]:.0f} : {proche.mean():.0%}')
