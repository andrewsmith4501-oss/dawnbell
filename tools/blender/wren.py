"""Wren, the hero: a skinned, natural-proportioned model with hood up and copper fringe.

Bones carry the same names as the game's rig groups (body, legL, shinL, ...). The game keeps
driving those groups with its procedural animation and the skeleton follows them, so every
existing move (sword swings, climbing, gliding, swimming) works unchanged.
"""
import math
from mathutils import Matrix, Vector
import kit
from kit import V, G, mat, loft, tube, ellipsoid, rbox, smoothstep

BONES = [
    ('body', None, (0, 0.9, 0)),
    ('legL', 'body', (-0.095, 0.82, 0)),
    ('shinL', 'legL', (-0.09, 0.44, 0)),
    ('legR', 'body', (0.095, 0.82, 0)),
    ('shinR', 'legR', (0.09, 0.44, 0)),
    ('armL', 'body', (-0.32, 1.36, 0)),
    ('elL', 'armL', (-0.32, 1.06, 0)),
    ('armR', 'body', (0.32, 1.36, 0)),
    ('elR', 'armR', (0.32, 1.06, 0)),
    ('head', 'body', (0, 1.64, 0)),
    ('hoodTail', 'head', (0, 1.82, -0.22)),
]


def materials():
    return dict(
        skin=mat('skin', '#e8b48e', 0.55),
        tunic=mat('cloth_tunic', '#d8c6a0', 0.85),
        tunicD=mat('cloth_tunic_dark', '#b09a72', 0.88),
        hood=mat('cloth_hood', '#41607e', 0.86),
        cloak=mat('cloth_cloak', '#36526e', 0.88),
        scarf=mat('cloth_scarf', '#c46e36', 0.8),
        pants=mat('cloth_pants', '#5c5046', 0.9),
        leather=mat('leather', '#80502b', 0.62),
        leatherD=mat('leather_dark', '#4a3020', 0.7),
        belt=mat('leather_belt', '#5e3a1c', 0.6),
        gold=mat('metal_gold', '#d0844a', 0.3, 1.0),
        hair=mat('hair', '#c45f26', 0.5),
        hairD=mat('hair_dark', '#8a3c16', 0.55),
        eyeW=mat('eye_white', '#f4f1ea', 0.25),
        iris=mat('eye_iris', '#2c5a8c', 0.15),
        pupil=mat('eye_pupil', '#0c0f16', 0.1),
        lip=mat('lip', '#b96a5c', 0.5),
        brow=mat('brow', '#7a3414', 0.7),
        steel=mat('metal_steel', '#dfe6f0', 0.16, 1.0),
        gem=mat('gem', '#46b8ff', 0.08, 0.1, emit='#2a8cff', emit_strength=1.6),
        shield=mat('shield_blue', '#2a5ba6', 0.38, 0.35),
        wood=mat('wood', '#7c4e26', 0.66),
        sail=mat('cloth_sail', '#f2e9d2', 0.85),
        string=mat('string', '#efe6d0', 0.9),
        feather=mat('feather', '#f6f0e2', 0.8),
    )


# ---------------------------------------------------------------- weighting rules
def w_leg(p):
    x, y, z = p
    leg, shin = ('legL', 'shinL') if x < 0 else ('legR', 'shinR')
    bodyw = smoothstep(0.8, 0.95, y)
    legw = 1 - bodyw
    shinf = 1 - smoothstep(0.4, 0.5, y)
    return {'body': bodyw, leg: legw * (1 - shinf), shin: legw * shinf}


def w_shin(p):
    return {'shinL' if p[0] < 0 else 'shinR': 1}


def w_arm(p):
    x, y, z = p
    arm, el = ('armL', 'elL') if x < 0 else ('armR', 'elR')
    elf = 1 - smoothstep(1.02, 1.11, y)
    bodyw = smoothstep(1.34, 1.46, y) * 0.55
    rest = 1 - bodyw
    return {'body': bodyw, arm: rest * (1 - elf), el: rest * elf}


def w_el(p):
    return {'elL' if p[0] < 0 else 'elR': 1}


def w_skirt(p):
    x, y, z = p
    if y >= 0.88:
        return {'body': 1}
    f = smoothstep(0.88, 0.6, y) * 0.5 * smoothstep(0.015, 0.11, abs(x))
    leg = 'legL' if x < 0 else 'legR'
    return {'body': 1 - f, leg: f}


def w_head(p):
    f = smoothstep(1.47, 1.57, p[1])
    return {'body': 1 - f, 'head': f}


def w_hood(p):
    x, y, z = p
    f = smoothstep(1.6, 1.5, y) * (0.75 if z < 0.02 else 0.4)
    return {'head': 1 - f, 'body': f}


def w_tail(p):
    x, y, z = p
    d = math.hypot(y - 1.8, z + 0.12)
    f = smoothstep(0.02, 0.16, d)
    return {'head': 1 - f, 'hoodTail': f}


def rigid(b):
    return lambda p: {b: 1}


def tunic_r(y):
    """Tunic half-widths (rx, rz) at height y (also used to wrap straps/belt)."""
    rings = [(1.49, 0.085, 0.075), (1.42, 0.19, 0.115), (1.34, 0.232, 0.132), (1.2, 0.205, 0.13),
             (1.04, 0.175, 0.118), (0.92, 0.186, 0.126), (0.8, 0.22, 0.148), (0.64, 0.27, 0.185)]
    for (y0, a0, b0), (y1, a1, b1) in zip(rings, rings[1:]):
        if y1 <= y <= y0:
            t = (y0 - y) / (y0 - y1)
            return a0 + (a1 - a0) * t, b0 + (b1 - b0) * t
    return rings[-1][1], rings[-1][2]


def build_body(M):
    parts = []  # (object, weight fn)

    def add(ob, fn):
        parts.append((ob, fn))
        return ob

    # Legs (pants), knees, boots
    for s in (-1, 1):
        # legs come straight down under the hips (feet ~17 cm apart), not splayed outwards
        x = 0.09 * s
        leg = tube('leg', [(x * 1.12, 0.9, 0), (x * 1.06, 0.74, 0.005), (x * 1.02, 0.6, 0.008), (x * 1.0, 0.5, 0.01),
                           (x * 0.99, 0.44, 0.012), (x * 0.98, 0.38, 0.008), (x * 0.97, 0.26, -0.005), (x * 0.96, 0.12, 0)],
                   [0.098, 0.094, 0.083, 0.07, 0.064, 0.06, 0.05, 0.04], M['pants'], segs=14)
        add(leg, w_leg)
        # boot shaft + folded cuff + foot + sole + toe cap
        bx = x * 0.96
        add(loft('boot', [((bx, 0.33, 0), 0.066, 0.068, 14), ((bx, 0.25, 0), 0.062, 0.064, 14),
                           ((bx, 0.14, 0.004), 0.056, 0.06, 14), ((bx, 0.06, 0.01), 0.06, 0.07, 14)],
                  M['leatherD'], cap_start=True, cap_end=True), w_shin)
        add(tube('cuff', [(bx, 0.35, 0), (bx, 0.3, 0)], [(0.074, 0.076), (0.072, 0.074)], M['leather'], segs=14), w_shin)
        add(ellipsoid('foot', (bx, 0.055, 0.05), (0.058, 0.052, 0.115), M['leatherD'],
                      deform=lambda a, b, c: (a, max(b, -0.035), c)), w_shin)
        add(ellipsoid('sole', (bx, 0.016, 0.05), (0.06, 0.018, 0.118), M['belt']), w_shin)
        add(ellipsoid('buckle', (bx + 0.0, 0.32, 0.074), (0.022, 0.016, 0.008), M['gold']), w_shin)

    # Tunic body with flared skirt
    rings = []
    for y in (1.49, 1.45, 1.42, 1.38, 1.34, 1.27, 1.2, 1.12, 1.04, 0.98, 0.92, 0.86, 0.8, 0.72, 0.64):
        rx, rz = tunic_r(y)
        # slight front-back asymmetry so the chest reads and the back is flatter
        rings.append(((0, y, -0.004), rx, rz, 28,
                      (lambda a: 1.0 + 0.04 * math.cos(a)) if y > 1.0 else (lambda a: 1.0 + 0.05 * math.cos(2 * a) * (0.92 - min(0.92, y)) / 0.28)))
    tun = loft('tunic', rings, M['tunic'])
    kit.solidify(tun, 0.012)
    add(tun, w_skirt)
    # skirt panel colour: lower part darker
    hem = tube('hem', [(math.sin(a) * 0.272, 0.645, math.cos(a) * 0.187 - 0.004) for a in [i * 2 * math.pi / 32 for i in range(33)]],
               [0.011] * 33, M['gold'], segs=6, cap=False)
    add(hem, w_skirt)
    # belt + buckle + satchel
    belt = loft('belt', [((0, 0.94, -0.004), 0.193, 0.133, 28), ((0, 0.92, -0.004), 0.196, 0.136, 28),
                         ((0, 0.88, -0.004), 0.203, 0.141, 28), ((0, 0.86, -0.004), 0.206, 0.143, 28)], M['belt'])
    kit.solidify(belt, 0.01)
    add(belt, rigid('body'))
    add(rbox('buckle', (0, 0.9, 0.147), (0.075, 0.06, 0.02), M['gold'], bevel=0.3), rigid('body'))
    add(rbox('satchel', (-0.215, 0.81, 0.07), (0.12, 0.13, 0.085), M['leather'], bevel=0.3,
             rot=Matrix.Rotation(0.5, 3, 'Y')), rigid('body'))
    add(rbox('flap', (-0.22, 0.86, 0.085), (0.125, 0.05, 0.09), M['belt'], bevel=0.3,
             rot=Matrix.Rotation(0.5, 3, 'Y')), rigid('body'))
    add(rbox('slate', (0.235, 0.81, 0.07), (0.07, 0.11, 0.035), M['leatherD'], bevel=0.3,
             rot=Matrix.Rotation(-0.55, 3, 'Y')), rigid('body'))
    add(ellipsoid('rune', (0.25, 0.815, 0.095), (0.022, 0.035, 0.01), M['gem'],
                  rot=Matrix.Rotation(-0.55, 3, 'Y')), rigid('body'))

    # Cross-chest baldric (front and back) following the tunic surface
    for zs in (1, -1):
        pts, rad = [], []
        for i in range(13):
            t = i / 12
            y = 1.38 - 0.46 * t
            rx, rz = tunic_r(y)
            xa = (-0.17 + 0.34 * t) * zs
            # point on the ellipse at this x, pushed out a bit
            xr = max(-0.98, min(0.98, xa / rx))
            zz = rz * math.sqrt(1 - xr * xr) * zs - 0.004
            pts.append((xa * 1.04, y, zz * 1.08 + 0.006 * zs))
            rad.append((0.026, 0.006))
        add(tube('strap', pts, rad, M['belt'], segs=8, up=(0, 0, 1)), rigid('body'))

    # Capelet over the shoulders + golden scarf + clasp
    cap = loft('capelet', [((0, 1.53, -0.01), 0.095, 0.088, 28), ((0, 1.49, -0.012), 0.15, 0.112, 28),
                            ((0, 1.45, -0.015), 0.215, 0.135, 28), ((0, 1.4, -0.018), 0.262, 0.15, 28),
                            ((0, 1.34, -0.02), 0.275, 0.158, 28, lambda a: 1.0 - 0.04 * max(0, math.cos(a)))], M['cloak'])
    kit.solidify(cap, 0.012)
    add(cap, rigid('body'))
    capTrim = tube('captrim', [(math.sin(a) * 0.277 * (1.0 - 0.04 * max(0, math.cos(a))), 1.34,
                                math.cos(a) * 0.16 * (1.0 - 0.04 * max(0, math.cos(a))) - 0.02)
                               for a in [i * 2 * math.pi / 36 for i in range(37)]], [0.008] * 37, M['gold'], segs=6, cap=False)
    add(capTrim, rigid('body'))
    scarf = tube('scarf', [(math.sin(a) * 0.105, 1.505 + 0.012 * math.cos(a), math.cos(a) * 0.098 - 0.008)
                           for a in [i * 2 * math.pi / 28 for i in range(29)]], [0.02] * 29, M['scarf'], segs=10, cap=False)
    add(scarf, w_head)
    add(ellipsoid('clasp', (0, 1.47, 0.135), (0.03, 0.03, 0.014), M['gold']), rigid('body'))
    add(ellipsoid('claspgem', (0, 1.47, 0.146), (0.014, 0.014, 0.008), M['gem']), rigid('body'))

    # Quiver on the back with three fletched arrows
    qa, qb = (-0.2, 0.96, -0.2), (0.0, 1.5, -0.205)
    add(tube('quiver', [qa, qb], [0.052, 0.058], M['leather'], segs=14), rigid('body'))
    for t in (0.12, 0.9):
        c = tuple(qa[i] + (qb[i] - qa[i]) * t for i in range(3))
        c2 = tuple(qa[i] + (qb[i] - qa[i]) * (t + 0.05) for i in range(3))
        add(tube('qring', [c, c2], [0.062, 0.064], M['gold'], segs=14), rigid('body'))
    d = Vector((qb[0] - qa[0], qb[1] - qa[1], qb[2] - qa[2])).normalized()
    for i, off in enumerate((-0.022, 0.0, 0.022)):
        base = Vector(qb) + Vector((off, 0, 0.008 * (i - 1)))
        tip = base + d * 0.16
        add(tube('shaft', [tuple(base), tuple(tip)], [0.006, 0.006], M['wood'], segs=6), rigid('body'))
        f0 = base + d * 0.07
        add(ellipsoid('fletch', tuple(f0 + d * 0.04), (0.004, 0.05, 0.022), M['feather'] if i != 1 else M['scarf'],
                      rot=Matrix.Rotation(-math.atan2(d.x, d.y), 3, 'Z')), rigid('body'))

    # Arms: sleeve (upper) + bare forearm, bracers, hands, pauldrons
    for s in (-1, 1):
        x = 0.32 * s
        arm = tube('arm', [(x * 0.9, 1.41, 0), (x * 0.98, 1.34, 0), (x, 1.22, 0.004), (x * 1.01, 1.12, 0.008),
                           (x * 1.015, 1.06, 0.01), (x * 1.015, 1.0, 0.012), (x * 1.015, 0.92, 0.014), (x * 1.01, 0.83, 0.016)],
                   [0.06, 0.062, 0.057, 0.051, 0.047, 0.045, 0.04, 0.034], None, segs=12)
        kit.assign_faces(arm, lambda c, n: 'tunic' if c[1] > 1.09 else 'skin', {'tunic': M['tunic'], 'skin': M['skin']})
        add(arm, w_arm)
        add(tube('sleevecuff', [(x * 1.01, 1.115, 0.008), (x * 1.012, 1.095, 0.009)], [0.058, 0.057], M['tunicD'], segs=12), w_arm)
        add(loft('bracer', [((x * 1.015, 0.99, 0.012), 0.05, 0.05, 14), ((x * 1.015, 0.92, 0.014), 0.047, 0.047, 14),
                             ((x * 1.012, 0.855, 0.016), 0.042, 0.042, 14)], M['leather']), w_el)
        add(tube('bring', [(x * 1.015, 0.975, 0.012), (x * 1.015, 0.962, 0.012)], [0.053, 0.053], M['gold'], segs=14), w_el)
        # hand: palm, fingers curled, thumb
        hx = x * 1.01
        add(ellipsoid('palm', (hx, 0.785, 0.02), (0.034, 0.048, 0.042), M['skin']), w_el)
        add(ellipsoid('fingers', (hx - 0.004 * s, 0.75, 0.04), (0.032, 0.03, 0.034), M['skin']), w_el)
        add(ellipsoid('thumb', (hx - 0.022 * s, 0.79, 0.052), (0.014, 0.03, 0.016), M['skin'],
                      rot=Matrix.Rotation(0.5 * s, 3, 'Z')), w_el)
        # leather pauldron + gold trim
        add(ellipsoid('pauldron', (x * 1.0, 1.395, -0.005), (0.088, 0.062, 0.09), M['leather'],
                      deform=lambda a, b, c: (a, max(b, -0.012), c), rot=Matrix.Rotation(-0.35 * s, 3, 'Z')),
            lambda p, s=s: {('armL' if s < 0 else 'armR'): 0.75, 'body': 0.25})
        add(tube('ptrim', [(x + 0.05 * s, 1.36, z) for z in (-0.085, -0.04, 0.0, 0.04, 0.085)], [0.009] * 5, M['gold'], segs=6),
            lambda p, s=s: {('armL' if s < 0 else 'armR'): 0.75, 'body': 0.25})

    # Neck + head
    HEAD_MARK.append(len(parts))
    add(tube('neck', [(0, 1.42, -0.008), (0, 1.5, -0.006), (0, 1.58, -0.004)], [0.052, 0.05, 0.05], M['skin'], segs=12), w_head)

    def headshape(x, y, z):
        # jaw narrows towards the chin, cheekbones, flatter face plane, rounder back of skull
        lower = smoothstep(0.0, -0.13, y)
        x *= 1 - 0.32 * lower
        if z > 0:
            z *= 0.93 - 0.06 * lower
            z += 0.012 * lower  # chin forward a touch
        else:
            z *= 1.04
        return (x, y, z)

    HC = (0, 1.675, 0.004)
    add(ellipsoid('skull', HC, (0.112, 0.135, 0.124), M['skin'], segs=28, rings=20, deform=headshape), w_head)
    add(ellipsoid('nose', (0, 1.652, 0.112), (0.013, 0.022, 0.016), M['skin'],
                  deform=lambda a, b, c: (a * (1 + 0.6 * smoothstep(0.02, -0.03, b)), b, c)), w_head)
    for s in (-1, 1):
        ex = 0.043 * s
        add(ellipsoid('eyeW', (ex, 1.684, 0.098), (0.025, 0.016, 0.014), M['eyeW']), w_head)
        add(ellipsoid('iris', (ex + 0.002 * s, 1.684, 0.108), (0.0135, 0.0145, 0.007), M['iris']), w_head)
        add(ellipsoid('pupil', (ex + 0.002 * s, 1.684, 0.1135), (0.006, 0.0068, 0.003), M['pupil']), w_head)
        add(tube('lid', [(ex - 0.026 * s, 1.692, 0.104), (ex, 1.703, 0.112), (ex + 0.024 * s, 1.696, 0.104)],
                 [0.0045, 0.0055, 0.004], M['hairD'], segs=6), w_head)
        add(tube('brow', [(ex - 0.026 * s, 1.716, 0.112), (ex, 1.726, 0.118), (ex + 0.03 * s, 1.72, 0.108)],
                 [0.0055, 0.0075, 0.004], M['brow'], segs=6, flat=0.6), w_head)
    add(tube('lips', [(-0.022, 1.603, 0.108), (0, 1.6, 0.114), (0.022, 1.603, 0.108)], [0.004, 0.0065, 0.004], M['lip'], segs=8, flat=0.7), w_head)

    # Hair: cap under the hood, copper fringe across the brow, side locks along the cheeks
    add(ellipsoid('haircap', (0, 1.705, -0.004), (0.121, 0.118, 0.13), M['hair'], segs=24, rings=14,
                  deform=lambda a, b, c: (a, b, c) if b > -0.01 or c < 0 else (a * 0.98, b, c - 0.01)), w_head)
    N = 61
    def arc(y, R, scallop=0.0, lift=0.0):
        pts = []
        for i in range(N):
            a = -1.05 + 2.1 * i / (N - 1)
            # Soft swept locks: a smooth wave, deeper on one side so it reads as a side parting
            u = (a + 1.05) / 2.1
            wave = 0.5 + 0.5 * math.cos(u * math.pi * 2 * 2.6 + 0.6)
            sc = scallop * (wave ** 1.6) * (0.75 + 0.5 * u)
            yy = y - sc + lift * (abs(a) / 1.05) ** 2
            px, pz = math.sin(a) * R, math.cos(a) * R * 0.97 + 0.004
            # Where the hood covers it, tuck the hair under the hood so it can't poke through
            if (px / 0.118) ** 2 + ((yy - 1.66) / 0.13) ** 2 > 0.85:
                q = (px / 0.141) ** 2 + ((pz + 0.02) / 0.151) ** 2
                rem = 0.9 - ((yy - 1.69) / 0.154) ** 2
                if q > rem > 0:
                    k = math.sqrt(rem / q)
                    px, pz = px * k, (pz + 0.02) * k - 0.02
            pts.append((px, yy, pz))
        return pts
    fringe = loft('fringe', [arc(1.79, 0.112), arc(1.78, 0.12), arc(1.768, 0.126), arc(1.755, 0.13, 0.015, -0.01),
                             arc(1.742, 0.132, 0.03, -0.02)], M['hair'], closed=False)
    kit.solidify(fringe, 0.01)
    add(fringe, w_head)
    for s in (-1, 1):
        for k, dz in enumerate((0.0, -0.03)):
            add(tube('lock', [(0.1 * s, 1.76, 0.06 + dz), (0.112 * s, 1.68, 0.075 + dz), (0.108 * s, 1.59, 0.07 + dz)],
                     [0.02, 0.018, 0.003], M['hair'] if k == 0 else M['hairD'], segs=8, flat=0.6), w_head)

    # Hood: a shell around the head with the face cut open, gold-trimmed rim, drooping point
    import bmesh
    hood = ellipsoid('hood', (0, 1.69, -0.02), (0.155, 0.168, 0.165), M['hood'], segs=56, rings=40,
                     deform=lambda a, b, c: (a * (1 + 0.12 * smoothstep(0.0, -0.17, b)), b, c - 0.03 * smoothstep(0.0, -0.17, b)))
    # Cut the face opening with a boolean so the edge is a clean smooth curve
    import bpy
    ring = lambda z: [(math.sin(t) * 0.118, 1.66 + math.cos(t) * 0.13, z) for t in (i / 72 * math.tau for i in range(72))]
    cutter = loft('cut', [ring(-0.01), ring(0.4)], None, cap_start=True, cap_end=True)
    floor = rbox('cutb', (0, 1.535 - 0.3, 0), (1.0, 0.6, 1.0), None, bevel=0.0)
    for c in (cutter, floor):
        md = hood.modifiers.new('cut', 'BOOLEAN')
        md.operation = 'DIFFERENCE'
        md.solver = 'EXACT'
        md.object = c
        kit.apply_mods(hood)
        bpy.data.objects.remove(c, do_unlink=True)
    kit.solidify(hood, 0.014)
    add(hood, w_hood)
    rim = []
    for i in range(21):
        a = -math.pi * 0.62 + i * (1.24 * math.pi) / 20
        x = math.sin(a) * 0.122
        y = 1.66 + math.cos(a) * 0.134
        k = 1 - (x / 0.16) ** 2 - ((y - 1.69) / 0.17) ** 2
        z = 0.165 * math.sqrt(max(0.0, k)) - 0.02
        rim.append((x, y, z + 0.004))
    tail = [(0, 1.79, -0.1), (0, 1.74, -0.2), (0, 1.64, -0.255), (0.005, 1.55, -0.26), (0.01, 1.5, -0.245)]
    HEAD_MARK.append(len(parts))
    add(tube('hoodtail', tail, [(0.125, 0.09), (0.11, 0.075), (0.08, 0.055), (0.045, 0.032), (0.0, 0.0)], M['hood'], segs=14), w_tail)
    add(ellipsoid('tassel', (0.012, 1.485, -0.24), (0.022, 0.03, 0.022), M['gold']), w_tail)
    # a touch larger head reads better at game-camera distance (still natural proportions)
    for ob, fn in parts[HEAD_MARK[0] + 1:]:
        for v in ob.data.vertices:
            x, y, z = G(v.co)
            k = 1.1 if y > 1.5 else 1.0 + 0.1 * smoothstep(1.42, 1.5, y)
            v.co = V(x * k, 1.5 + (y - 1.5) * k, z * k)
    HEAD_MARK.clear()
    return parts


HEAD_MARK = []

# ---------------------------------------------------------------- props (not skinned)
def build_sword(M):
    import bmesh
    objs = []
    objs.append(tube('grip', [(0, -0.09, 0), (0, 0.08, 0)], [0.021, 0.019], M['leather'], segs=10))
    for y in (-0.06, -0.02, 0.02, 0.06):
        objs.append(tube('wrap', [(0, y - 0.006, 0), (0, y + 0.006, 0)], [0.023, 0.023], M['belt'], segs=10))
    objs.append(ellipsoid('pommel', (0, -0.115, 0), (0.032, 0.036, 0.032), M['gold']))
    objs.append(tube('guard', [(-0.15, 0.125, 0.0), (-0.08, 0.1, 0), (0, 0.095, 0), (0.08, 0.1, 0), (0.15, 0.125, 0)],
                     [0.012, 0.022, 0.03, 0.022, 0.012], M['gold'], segs=10, flat=0.7))
    objs.append(ellipsoid('guardgem', (0, 0.1, 0.024), (0.022, 0.022, 0.01), M['gem']))
    objs.append(ellipsoid('guardgem2', (0, 0.1, -0.024), (0.022, 0.022, 0.01), M['gem']))
    # blade: diamond cross-section with a fuller, tapering to a point
    bm = bmesh.new()
    secs = [(0.11, 0.04, 0.009), (0.2, 0.038, 0.009), (0.5, 0.036, 0.008), (0.78, 0.032, 0.007), (0.88, 0.022, 0.005), (0.95, 0.0, 0.0)]
    loops = []
    for y, w, t in secs:
        ring = [(w, 0), (w * 0.35, t), (0, t * 0.8), (-w * 0.35, t), (-w, 0), (-w * 0.35, -t), (0, -t * 0.8), (w * 0.35, -t)]
        loops.append([bm.verts.new(V(px, y, pz)) for px, pz in ring])
    for a, b in zip(loops, loops[1:]):
        for i in range(8):
            j = (i + 1) % 8
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(list(reversed(loops[0])))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    blade = kit.new_obj('blade', bm, M['steel'], smooth=False)
    kit.shade_auto(blade, 25)
    objs.append(blade)
    return kit.join_objs(objs, 'Sword')


def build_shield(M):
    import bmesh
    # kite outline (x, y), curved so it wraps a little around the arm
    outline = []
    for i in range(40):
        t = i / 40 * 2 * math.pi
        x = math.sin(t) * 0.2
        y = math.cos(t) * 0.24
        if y < 0:
            x *= 1 - 0.75 * (-y / 0.24) ** 1.4
            y *= 1.6
        outline.append((x, y + 0.04))
    bm = bmesh.new()
    front = [bm.verts.new(V(x, y, 0.03 - 2.2 * x * x)) for x, y in outline]
    back = [bm.verts.new(V(x, y, -0.02 - 2.2 * x * x)) for x, y in outline]
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    n = len(outline)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[j], front[i], back[i], back[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    body = kit.new_obj('shieldbody', bm, M['shield'], smooth=False)
    bmesh.ops.triangulate
    md = body.modifiers.new('bev', 'BEVEL')
    md.width = 0.01
    md.segments = 2
    kit.apply_mods(body)
    kit.shade_auto(body, 35)
    objs = [body]
    rim = [(x * 1.0, y, 0.035 - 2.2 * x * x) for x, y in outline] + [(outline[0][0], outline[0][1], 0.035 - 2.2 * outline[0][0] ** 2)]
    objs.append(tube('rim', rim, [0.016] * len(rim), M['gold'], segs=8, cap=False))
    # Dawnbell emblem: a bell with a sunrise arc
    objs.append(ellipsoid('bell', (0, 0.07, 0.04), (0.06, 0.07, 0.016), M['gold'],
                          deform=lambda a, b, c: (a * (1.25 if b < 0 else 0.85), b, c)))
    objs.append(tube('bellrim', [(-0.08, 0.005, 0.04), (0, -0.005, 0.045), (0.08, 0.005, 0.04)], [0.012, 0.014, 0.012], M['gold'], segs=8))
    objs.append(ellipsoid('clapper', (0, -0.025, 0.05), (0.018, 0.018, 0.012), M['gem']))
    sun = [(math.cos(a) * 0.15, 0.06 + math.sin(a) * 0.15, 0.036 - 2.2 * (math.cos(a) * 0.15) ** 2) for a in [math.pi * (0.12 + 0.76 * i / 16) for i in range(17)]]
    objs.append(tube('sunarc', sun, [0.008] * 17, M['gold'], segs=6))
    objs.append(rbox('strap', (0, 0.02, -0.04), (0.06, 0.24, 0.02), M['leather'], bevel=0.3))
    return kit.join_objs(objs, 'Shield')


def build_bow(M):
    objs = []
    limb = []
    for i in range(15):
        t = -1 + 2 * i / 14
        y = t * 0.46
        z = -0.12 * t * t + 0.03 * (abs(t) ** 4)  # recurve at the tips
        limb.append((0, y, z))
    rads = [0.012 + 0.014 * (1 - abs(-1 + 2 * i / 14)) for i in range(15)]
    objs.append(tube('limb', limb, rads, M['wood'], segs=8, flat=0.75))
    objs.append(tube('grip', [(0, -0.07, 0), (0, 0.07, 0)], [0.028, 0.028], M['leather'], segs=10))
    for y in (-0.08, 0.08):
        objs.append(tube('bring', [(0, y - 0.008, 0), (0, y + 0.008, 0)], [0.03, 0.03], M['gold'], segs=10))
    objs.append(tube('string', [limb[0], (0, 0, -0.09), limb[-1]], [0.003] * 3, M['string'], segs=4))
    return kit.join_objs(objs, 'Bow')


def build_arrow(M):
    objs = [tube('ashaft', [(0, 0, -0.33), (0, 0, 0.42)], [0.008, 0.008], M['wood'], segs=6)]
    objs.append(tube('ahead', [(0, 0, 0.41), (0, 0, 0.5)], [0.02, 0.0], M['gem'], segs=6))
    for k in range(3):
        a = k * 2 * math.pi / 3
        objs.append(ellipsoid('afl', (math.sin(a) * 0.014, math.cos(a) * 0.014, -0.27), (0.004, 0.018, 0.055), M['feather'],
                              rot=Matrix.Rotation(-a, 3, 'Z')))
    return kit.join_objs(objs, 'Arrow')


def build_glider(M):
    import bmesh
    bm = bmesh.new()
    NX, NZ = 28, 8
    grid = []
    for i in range(NX + 1):
        u = -1 + 2 * i / NX
        row = []
        for k in range(NZ + 1):
            v = k / NZ
            span = 1.42
            chord = 0.82 * (1 - 0.38 * u * u)
            x = u * span
            z = 0.26 - v * chord - 0.12 * u * u
            y = 0.14 + 0.09 * math.sin(v * math.pi) - 0.16 * u * u
            row.append(bm.verts.new(V(x, y, z)))
        grid.append(row)
    faces = []
    for i in range(NX):
        for k in range(NZ):
            f = bm.faces.new((grid[i][k], grid[i + 1][k], grid[i + 1][k + 1], grid[i][k + 1]))
            faces.append((f, k))
    me_mats = {'sail': M['sail'], 'trim': M['tunic']}
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    sail = kit.new_obj('sail', bm, None)
    kit.assign_faces(sail, lambda c, n: 'trim' if c[2] < 0.26 - 0.82 * (1 - 0.38 * (c[0] / 1.42) ** 2) * 0.78 - 0.12 * (c[0] / 1.42) ** 2 else 'sail', me_mats)
    kit.solidify(sail, 0.012)
    objs = [sail]
    lead = [(u * 1.42, 0.14 - 0.16 * u * u + 0.01, 0.26 - 0.12 * u * u + 0.01) for u in [-1 + 2 * i / 20 for i in range(21)]]
    objs.append(tube('spar', lead, [0.018] * 21, M['wood'], segs=8))
    for u in (-0.66, 0.0, 0.66):
        rib = [(u * 1.42, 0.14 + 0.09 * math.sin(v * math.pi) - 0.16 * u * u + 0.012, 0.26 - v * 0.82 * (1 - 0.38 * u * u) - 0.12 * u * u)
               for v in [k / 8 for k in range(9)]]
        objs.append(tube('rib', rib, [0.014] * 9, M['wood'], segs=6))
    objs.append(tube('strut', [(0, 0.14, 0.0), (0, -0.28, 0.02)], [0.02, 0.018], M['wood'], segs=8))
    objs.append(tube('bar', [(-0.42, -0.28, 0.02), (0.42, -0.28, 0.02)], [0.02, 0.02], M['wood'], segs=8))
    for x in (-0.42, 0.42):
        objs.append(tube('grip', [(x * 0.9, -0.28, 0.02), (x * 0.7, -0.28, 0.02)], [0.026, 0.026], M['leather'], segs=8))
    objs.append(ellipsoid('crest', (0, 0.25, -0.1), (0.09, 0.03, 0.09), M['gold']))
    return kit.join_objs(objs, 'Glider')


def build(out_path):
    kit.reset()
    M = materials()
    parts = build_body(M)
    for ob, fn in parts:
        kit.vgroup_fn(ob, fn)
    body = kit.join_objs([p[0] for p in parts], 'WrenBody')
    kit.bake_ao(body, samples=16, distance=0.18)
    arm = kit.make_armature('WrenRig', BONES)
    kit.skin_to(body, arm)
    import weapons
    props = [build_sword(M), build_shield(M), build_bow(M), build_arrow(M), build_glider(M)] + weapons.weapons(M) + weapons.forage()
    for p in props:
        others = [o for o in props if o is not p] + [body]
        for o in others:
            o.hide_render = True
        kit.bake_ao(p, samples=12, distance=0.08)
        for o in others:
            o.hide_render = False
    kit.export_glb(out_path, [arm, body] + props)
    tris = sum(len(p.vertices) - 2 for o in [body] + props for p in o.data.polygons)
    print('wren tris', tris)
