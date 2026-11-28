# Rive nord du Lac de Vapeur : cale les cartes du MJ (carte d'ensemble m1 et comtés) dans le repère du site.
# Entrée : detail/rive-nord-sources.json (points de calage, tracés et lieux relevés à la main) et, pour les couches
#          qui ne sont pas encore relevées à la main, les photos des cartes du MJ (vectorisées par couleur).
# Sortie : detail/rive-nord.json (unités de carte).
# usage : python3 src/carte/rive_nord.py [DOSSIER_DES_PHOTOS]
#
# Tracés relevés à la main : dans m1 comme dans un comté, les clés « routes », « chemins », « ruisseaux »,
# « rivieres », « frontieres », « lisieres », « bois » et « marais ». Chaque tracé est [nom, points] ou
# {"nom": …, "pts": points, "niv": n}. Un point est [x, y] en pixels de la photo, ou "@Nom" : la position d'un lieu
# (de ce comté, d'un autre comté, de m1 ou de la page carte.html). Une route qui commence ou finit sur "@Nom" passe
# exactement par le lieu, y compris dans un comté voisin : c'est ainsi qu'on raccorde les routes d'un comté à l'autre.
# Dans un comté, une couche présente dans les sources (même vide : "bois": []) remplace la couche vectorisée.
# Les autres couches viennent de la photo si elle est là ; sinon, on garde celles qui sont déjà dans rive-nord.json.
import sys, os, re, html, json, numpy as np, cv2
ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
from vecto import vectoriser, fusionner, classes_couleur
from calage import transformations

SRC = json.load(open(os.path.join(ICI, 'detail', 'rive-nord-sources.json')))
PHOTOS = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ICI, 'sources')
SORTIE = os.path.join(ICI, 'detail', 'rive-nord.json')
ANCIEN = json.load(open(SORTIE)) if os.path.exists(SORTIE) else {}
COUCHES = ('rivieres', 'ruisseaux', 'routes', 'chemins', 'frontieres', 'lisieres', 'bois', 'marais')
FERMEES = ('bois', 'marais')

REGLES = {
 # comté : options de vectorisation par couleur (couches qui ne sont pas relevées à la main)
 'clos': {}, 'bridgestone': {'minta': True}, 'arsogne': {}, 'saelmur': {'points_bruns_frontieres': True, 'pas_de_bleu_plein': True},
 'mintar': {'pas_de_bleu_plein': True},
}
TRANSFO = transformations(SRC, REGLES)

# ------------------------------------------------------------ lieux et ancres (« @Nom »)
def norm(s):
    return re.sub(r'\s+', ' ', html.unescape(s).replace('’', "'")).strip().lower()

out = {k: [] for k in COUCHES + ('lieux',)}
ANCRES = {}
for nom, typ, p in SRC['m1']['lieux']:
    q = TRANSFO['m1'](p)[0]
    out['lieux'].append({'nom': nom, 'type': typ, 'x': round(float(q[0]), 1), 'y': round(float(q[1]), 1), 'comte': ''})
for comte in REGLES:
    for nom, typ, p in SRC[comte]['lieux']:
        q = TRANSFO[comte](p)[0]
        out['lieux'].append({'nom': nom, 'type': typ, 'x': round(float(q[0]), 1), 'y': round(float(q[1]), 1), 'comte': comte})
for l in out['lieux']:
    ANCRES.setdefault(norm(l['nom']), (l['x'], l['y']))
for nom, _, q in SRC['m1']['calage']:          # Mintar, Saelmur, Ankhapur, Bridgestone, Dilsdeg…
    ANCRES.setdefault(norm(nom), tuple(q))
PAGE = os.path.join(ICI, '..', 'contenu', 'pages', 'carte.html')
if os.path.exists(PAGE):                       # les autres lieux de la page, sur la rive nord seulement (homonymes ailleurs)
    for attrs, corps in re.findall(r'<li\b([^>]*)>(.*?)</li>', open(PAGE, encoding='utf-8').read(), flags=re.S):
        a = dict(re.findall(r'(data-[\w-]+)="([^"]*)"', attrs))
        m = re.search(r'class="lieu__nom"[^>]*>(.*?)<', corps, flags=re.S)
        if m and 'data-x' in a and 740 <= float(a['data-x']) <= 1010 and 800 <= float(a['data-y']) <= 960:
            ANCRES.setdefault(norm(m.group(1)), (float(a['data-x']), float(a['data-y'])))

def ancre(nom):
    k = norm(nom)
    if k not in ANCRES: raise SystemExit(f'ancre inconnue : @{nom}')
    return np.array(ANCRES[k], float)

# ------------------------------------------------------------ tracés relevés à la main
def densifie(P, pas=18.0):
    Q = [P[0]]
    for a, b in zip(P[:-1], P[1:]):
        n = max(1, int(np.hypot(*(b - a)) / pas))
        Q += [a + (b - a) * t for t in np.linspace(0, 1, n + 1)[1:]]
    return np.array(Q)

def trace_main(pts, f, ferme=False, fin=True):
    """Points [x, y] (photo) ou "@Nom" → polyligne en unités de carte.
    fin : les morceaux en pixels sont densifiés avant le calage (pour suivre la déformation), puis simplifiés."""
    morceaux, cur = [], []
    for p in pts:
        if isinstance(p, str):
            if cur: morceaux.append(('photo', np.array(cur, float))); cur = []
            morceaux.append(('ancre', ancre(p[1:].strip())))
        else:
            cur.append(p)
    if cur: morceaux.append(('photo', np.array(cur, float)))
    Q = []
    for typ, v in morceaux:
        if typ == 'ancre': Q.append(v[None, :])
        else: Q.append(f(densifie(v)) if (fin and len(v) > 1) else f(v))
    P = np.vstack(Q)
    if fin and len(P) > 2:   # simplification légère (unités de carte)
        P = cv2.approxPolyDP(P.astype(np.float32).reshape(-1, 1, 2), 0.06, ferme)[:, 0, :].astype(float)
    return P, isinstance(pts[0], str), isinstance(pts[-1], str)

def ajoute(couche, pts, nom='', comte='', extra=None):
    P = [[round(float(x), 2), round(float(y), 2)] for x, y in pts]
    d = {'nom': nom, 'comte': comte, 'pts': P}
    if extra: d.update(extra)
    out[couche].append(d)

def lit_traces(S, comte, f):
    """Ajoute les tracés relevés à la main d'une source ; renvoie les couches relevées."""
    faites = []
    for couche in COUCHES:
        if couche not in S: continue
        faites.append(couche)
        for t in S[couche]:
            nom, pts, extra = (t[0], t[1], {}) if isinstance(t, list) else (t.get('nom', ''), t['pts'], {k: v for k, v in t.items() if k not in ('nom', 'pts')})
            if len(pts) < 2: continue
            P, a0, a1 = trace_main(pts, f, couche in FERMEES, fin=comte != 'm1')
            extra['_main'] = True
            extra['_ancre'] = [a0, a1]
            ajoute(couche, P, nom, comte, extra)
    return faites

# --- m1 : tracés relevés à la main
lit_traces(SRC['m1'], 'm1', TRANSFO['m1'])

# --- comtés : tracés relevés à la main, sinon vectorisation des couleurs de la photo, sinon tracés déjà calés
for comte, opt in REGLES.items():
    S = SRC[comte]
    f = TRANSFO[comte]
    manuelles = lit_traces(S, comte, f)
    restantes = [c for c in COUCHES if c not in manuelles]
    chemin = os.path.join(PHOTOS, S['photo'])
    if restantes and os.path.exists(chemin):
        im = cv2.imread(chemin)
        c = classes_couleur(im)
        def separer(m, seuil):
            # composantes : longues (traits pleins) / courtes (pointillés, tirets)
            n, lbl, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8), 8)
            longue = np.zeros(n, bool); longue[1:] = np.maximum(st[1:, cv2.CC_STAT_WIDTH], st[1:, cv2.CC_STAT_HEIGHT]) >= seuil
            courte = np.zeros(n, bool); courte[1:] = ~longue[1:] & (st[1:, cv2.CC_STAT_AREA] >= 8) & (st[1:, cv2.CC_STAT_AREA] <= 900)
            return longue[lbl], courte[lbl]
        brun_l, brun_c = separer(c['brun'], 160)
        bleu_l, bleu_c = separer(c['bleu'], 170)
        noir_l, noir_c = separer(c['noir'], 99999)
        def auto(couche, P):
            if couche in restantes: ajoute(couche, f(P), '', comte)
        for P in vectoriser(brun_l, lmin=80, fermer=5): auto('routes', P)
        for P in vectoriser(brun_c, lier=46, lmin=90): auto('frontieres' if opt.get('points_bruns_frontieres') else 'chemins', P)
        for P in vectoriser(noir_c, lier=62, lmin=120): auto('frontieres', P)
        for P in vectoriser(bleu_c, lier=44, lmin=70): auto('ruisseaux', P)
        if not opt.get('pas_de_bleu_plein') and not opt.get('minta'):
            for P in vectoriser(bleu_l, lmin=120, fermer=5): auto('rivieres', P)
        for P in vectoriser(c['vert_fonce'], lmin=120, fermer=5): auto('lisieres', P)
        # bois : contours clairs fermés
        vc = cv2.morphologyEx(c['vert_clair'].astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25)))
        cs, _ = cv2.findContours(vc, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for k in cs:
            if cv2.contourArea(k) < 2500: continue
            auto('bois', cv2.approxPolyDP(k, 4, True)[:, 0, :].astype(float))
        source = 'photo'
    else:
        for couche in restantes:
            for t in ANCIEN.get(couche, []):
                if t.get('comte') == comte: out[couche].append(dict(t))
        source = 'conservé' if restantes else '-'
    print(f'{comte:12s} relevé à la main : {",".join(manuelles) or "-":40s} reste ({source}) : {",".join(restantes) if restantes else "-"}')

# ------------------------------------------------------------ doublons : un trait vectorisé qui suit un tracé de m1 est retiré
def echantillon(P, pas=0.5):
    P = np.asarray(P, float); out_ = [P[0]]
    for a, b in zip(P[:-1], P[1:]):
        n = max(1, int(np.hypot(*(b - a)) / pas)); out_ += [a + (b - a) * t for t in np.linspace(0, 1, n + 1)[1:]]
    return np.array(out_)
for couche, tol in (('routes', 2.2), ('rivieres', 2.5)):
    ref = [echantillon(f_['pts']) for f_ in out[couche] if f_['comte'] == 'm1']
    if not ref: continue
    R = np.vstack(ref)
    garde = []
    for f_ in out[couche]:
        if f_['comte'] == 'm1' or f_.get('_main'): garde.append(f_); continue
        E_ = echantillon(f_['pts'], 1.0)
        d = np.sqrt(((E_[:, None, :] - R[None, :, :]) ** 2).sum(-1)).min(1)
        if (d < tol).mean() < 0.6: garde.append(f_)
    out[couche] = garde

# ------------------------------------------------------------ lac : les frontières et ruisseaux relevés à la main s'arrêtent à la rive
# (rive de la carte du site, d'après la carte de classes du Lac de Vapeur ; la rive dessinée par le MJ n'a pas le même tracé)
REG = next(r for r in json.load(open(os.path.join(ICI, 'detail', 'regions.json')))['regions'] if r['classes'] == 'lac-vapeur.png')
CLS = cv2.imread(os.path.join(ICI, 'detail', REG['classes']), 0)
# le lac seul : l'eau, sans les fleuves étroits (ouverture morphologique d'environ 2 unités), qu'on franchit
LAC = cv2.morphologyEx((CLS == 2).astype(np.uint8), cv2.MORPH_OPEN,
                       cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * REG['px_par_unite'] + 1,) * 2))
def dans_l_eau(P):
    x0, y0 = REG['cadre'][:2]; k = REG['px_par_unite']
    i = np.clip(np.round((P[:, 0] - x0) * k).astype(int), 0, LAC.shape[1] - 1)
    j = np.clip(np.round((P[:, 1] - y0) * k).astype(int), 0, LAC.shape[0] - 1)
    return LAC[j, i] == 1
for couche in ('frontieres', 'ruisseaux'):
    garde = []
    for f_ in out[couche]:
        if not f_.get('_main') or f_['comte'] == 'm1': garde.append(f_); continue
        D = densifie(np.array(f_['pts'], float), 0.1)
        eau = dans_l_eau(D)
        if not eau.any(): garde.append(f_); continue
        morceaux, cur = [], []
        for p, e in zip(D, eau):
            if e:
                if len(cur) > 1: morceaux.append(np.array(cur))
                cur = []
            else: cur.append(p)
        if len(cur) > 1: morceaux.append(np.array(cur))
        for M in morceaux:
            if np.hypot(*(M[-1] - M[0])) < 0.3: continue
            M = cv2.approxPolyDP(M.astype(np.float32).reshape(-1, 1, 2), 0.05, False)[:, 0, :]
            g = dict(f_); g['pts'] = [[round(float(x), 2), round(float(y), 2)] for x, y in M]; garde.append(g)
        print(f'   rive : {f_["comte"]} {couche} {f_["nom"] or ""} coupé ({len(morceaux)} morceau(x) sur terre)')
    out[couche] = garde

# ------------------------------------------------------------ les routes relevées à la main restent sur la terre ferme : un tronçon
# qui passe dans le lac ou au ras de l'eau est repoussé vers l'intérieur (la côte du MJ ne suit pas celle de la carte imprimée).
# Les bouts de route et les abords des cités portuaires ne bougent pas.
DIST = cv2.distanceTransform(1 - LAC, cv2.DIST_L2, 5).astype(np.float32) / REG['px_par_unite']
GX = cv2.Sobel(DIST, cv2.CV_32F, 1, 0, ksize=5); GY = cv2.Sobel(DIST, cv2.CV_32F, 0, 1, ksize=5)
PORTS = [np.array(ANCRES[norm(n)]) for n in ('Mintar', 'Saelmur', 'Ankhapur') if norm(n) in ANCRES]
MARGE = 0.6
def echant(champ, p):
    x0, y0 = REG['cadre'][:2]; k = REG['px_par_unite']
    i = int(np.clip(round((p[0] - x0) * k), 0, champ.shape[1] - 1)); j = int(np.clip(round((p[1] - y0) * k), 0, champ.shape[0] - 1))
    return float(champ[j, i])
def repousse(P, bouge, marge):
    for n in range(1, len(P) - 1):
        p = P[n]
        if any(np.hypot(*(p - q)) < 1.5 for q in PORTS): continue
        for _ in range(80):
            if not dans_l_eau(p[None, :])[0] and echant(DIST, p) >= marge: break
            g = np.array([echant(GX, p), echant(GY, p)])
            if np.hypot(*g) < 1e-6: g = np.array([0.0, -1.0])     # au milieu de l'eau : vers le nord (rive nord)
            p = p + g / np.hypot(*g) * 0.1
            bouge[n] = True
        P[n] = p
def a_terre(P):
    """Un fleuve étroit (moins de 1,2 unité de large) se franchit : seuls les tronçons qui longent le lac sont repoussés."""
    P = densifie(np.array(P, float), 0.25)
    mouille = dans_l_eau(P) | np.array([echant(DIST, p) < MARGE for p in P])
    # un passage court entre deux rives (gué, pont, embouchure) n'est pas repoussé
    n0 = None
    for n in range(len(P) + 1):
        if n < len(P) and mouille[n]:
            if n0 is None: n0 = n
        elif n0 is not None:
            if (n - n0) * 0.25 < 1.2 and n0 > 0 and n < len(P): mouille[n0:n] = False
            n0 = None
    if not mouille.any(): return P, 0
    bouge = np.zeros(len(P), bool)
    Q = P.copy()
    sel = np.nonzero(mouille)[0]
    tmp = np.vstack([Q[:1], Q[sel], Q[-1:]]); bt = np.zeros(len(tmp), bool)
    repousse(tmp, bt, MARGE); Q[sel] = tmp[1:-1]; bouge[sel] = bt[1:-1]
    # lissage des tronçons déplacés (la côte de la carte est festonnée), puis nouvelle poussée : le lissage peut
    # ramener un point au bord de l'eau ; deux tours, du plus large au plus fin
    zone = np.convolve(bouge.astype(float), np.ones(15), 'same') > 0
    R = Q.copy()
    for demi, marge in ((6, MARGE * 0.75), (2, MARGE * 0.6)):
        S_ = R.copy()
        for n in range(1, len(R) - 1):
            if zone[n]:
                a, b = max(0, n - demi), min(len(R), n + demi + 1)
                S_[n] = R[a:b].mean(0)
        sel = np.nonzero(zone)[0]
        sel = sel[(sel > 0) & (sel < len(R) - 1)]
        if len(sel):
            tmp = np.vstack([S_[:1], S_[sel], S_[-1:]]); repousse(tmp, np.zeros(len(tmp), bool), marge); S_[sel] = tmp[1:-1]
        R = S_
    return cv2.approxPolyDP(R.astype(np.float32).reshape(-1, 1, 2), 0.03, False)[:, 0, :].astype(float), int(bouge.sum())
for couche in ('routes', 'chemins'):
    for f_ in out[couche]:
        if not f_.get('_main'): continue
        P, n = a_terre(f_['pts'])
        if n:
            f_['pts'] = [[round(float(x), 2), round(float(y), 2)] for x, y in P]
            print(f'   terre ferme : {f_["comte"]} {f_["nom"] or couche} ({n} points repoussés hors du lac)')

# ------------------------------------------------------------ raccords : les bouts libres des routes et chemins relevés à la main
# rejoignent le bout ou le trait voisin (les bouts posés sur « @Lieu » ne bougent pas).
def plus_proche(p, P):
    A, B = P[:-1], P[1:]
    AB = B - A
    t = np.clip(((p - A) * AB).sum(1) / np.maximum((AB * AB).sum(1), 1e-9), 0, 1)
    Q = A + AB * t[:, None]
    d = np.hypot(*(Q - p).T)
    i = int(np.argmin(d))
    return d[i], Q[i]
reseau = [f_ for c in ('routes', 'chemins') for f_ in out[c]]
raccords = []
TOL_BOUT, TOL_TRAIT = 1.2, 0.8
for f_ in reseau:
    # tracés de m1 : seulement ceux qui le demandent ("accroche": true, ou une distance en unités de carte)
    if not f_.get('_main') or (f_['comte'] == 'm1' and not f_.get('accroche')): continue
    a = f_.get('accroche')
    tb, tt = (a, a) if isinstance(a, (int, float)) and not isinstance(a, bool) else (TOL_BOUT, TOL_TRAIT)
    for ib, i in ((0, 0), (1, -1)):
        if f_['_ancre'][ib]: continue
        p = np.array(f_['pts'][i], float)
        # bout à bout d'abord, puis sur un trait
        best = None
        for g in reseau:
            if g is f_ or len(g['pts']) < 2: continue
            for j in (0, -1):
                d = np.hypot(*(np.array(g['pts'][j]) - p))
                if d < min(tb, TOL_BOUT) and (best is None or d < best[0]): best = (d, np.array(g['pts'][j], float), 'bout')
        if best is None:
            for g in reseau:
                if g is f_ or len(g['pts']) < 2: continue
                d, q = plus_proche(p, np.array(g['pts'], float))
                if d < tt and (best is None or d < best[0]): best = (d, q, 'trait')
        if best:
            f_['pts'][i] = [round(float(best[1][0]), 2), round(float(best[1][1]), 2)]
            raccords.append((f_['comte'], f_['nom'] or '(sans nom)', best[2], round(best[0], 2)))
if raccords:
    print('raccords :', len(raccords))
    for r in raccords: print('   ', *r)
for c in COUCHES:
    for f_ in out[c]:
        f_.pop('_main', None); f_.pop('_ancre', None); f_.pop('accroche', None)
for f_ in out['rivieres']:
    if f_['comte'] == 'm1' and 'ep' not in f_: f_['ep'] = 1.25 if f_['nom'] else 0.9
json.dump(out, open(SORTIE, 'w'), ensure_ascii=False, separators=(',', ':'))
print('ok', {k: len(v) for k, v in out.items()})
