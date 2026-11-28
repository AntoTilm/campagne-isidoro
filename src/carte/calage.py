# Calage des cartes du MJ : transformations pixels de la photo → unités de carte du site.
# La carte d'ensemble (m1) est calée sur la carte imprimée du Lac de Vapeur ; chaque comté est calé sur m1.
import numpy as np
from scipy.interpolate import RBFInterpolator

def tps(calage, lissage=0.0):
    a = np.array([c[1] for c in calage], float); b = np.array([c[2] for c in calage], float)
    return RBFInterpolator(a, b, kernel='thin_plate_spline', smoothing=lissage)

def lisse(calage, degre=2, lissage=30.0):
    """Transformation douce : polynôme ajusté aux moindres carrés, puis petite correction en plaque mince."""
    a = np.array([c[1] for c in calage], float); b = np.array([c[2] for c in calage], float)
    def base(P):
        x, y = P[:, 0] / 1000, P[:, 1] / 1000
        cols = [np.ones_like(x), x, y] + ([x * x, x * y, y * y] if degre >= 2 else [])
        return np.stack(cols, 1)
    M, *_ = np.linalg.lstsq(base(a), b, rcond=None)
    r = RBFInterpolator(a, b - base(a) @ M, kernel='thin_plate_spline', smoothing=lissage)
    return lambda P: base(np.atleast_2d(P)) @ M + r(np.atleast_2d(P))

def inverse(f, q, depart):
    """Point p tel que f(p) = q (f lisse, résolu par moindres carrés à partir de « depart »)."""
    from scipy.optimize import least_squares
    r = least_squares(lambda p: f(p[None, :])[0] - np.asarray(q, float), np.asarray(depart, float), x_scale=100.0)
    return r.x

def transformations(SRC, comtes):
    """{'m1': f, comté: f, …} ; f prend un ou plusieurs points (pixels de la photo) et rend des unités de carte.
    Un point de calage de comté vise un point de m1 ([x, y]) ou, s'il faut le poser sur la carte du site
    (sur la rive du lac, par exemple), un point de carte : {"carte": [x, y]}."""
    m1 = lisse([c for c in SRC['m1']['calage'] if not c[0].startswith(('haut du', 'Bain Épineux (amont', 'nord-ouest'))], 2, 0.5)
    T = {'m1': lambda P: m1(np.atleast_2d(np.asarray(P, float)))}
    centre = np.mean([c[1] for c in SRC['m1']['calage']], 0)
    for comte in comtes:
        cal = [[n, p, list(inverse(m1, q['carte'], centre)) if isinstance(q, dict) else q] for n, p, q in SRC[comte]['calage']]
        g = tps(cal, 2.0)
        T[comte] = (lambda g: lambda P: m1(g(np.atleast_2d(np.asarray(P, float)))))(g)
    return T
