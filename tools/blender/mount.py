"""The Hearthstag: Wren's rideable mount. A stocky, shaggy-maned stag with ember-tipped antlers,
ridden by the old Wardens of the realm. Original design (not a horse).

Exported parts (game coords, metres): S_body (torso, neck, head, antlers, mane, saddle),
S_legFL / S_legFR / S_legBL / S_legBR (hip pivots listed in HIPS), S_tail.
"""
import math
from mathutils import Matrix
import kit
from kit import tube, ellipsoid, mat

HIPS = {'FL': (0.2, 1.08, 0.6), 'FR': (-0.2, 1.08, 0.6), 'BL': (0.21, 1.12, -0.64), 'BR': (-0.21, 1.12, -0.64)}


def materials():
    return dict(
        coat=mat('stag_coat', '#9a5a32', 0.85),
        belly=mat('stag_belly', '#e8d2aa', 0.85),
        mane=mat('stag_mane', '#5a3420', 0.9),
        hoof=mat('stag_hoof', '#2c2420', 0.6),
        nose=mat('stag_nose', '#3a2a26', 0.4),
        eye=mat('stag_eye', '#14100c', 0.15),
        antler=mat('stag_antler', '#e6d6b4', 0.6),
        ember=mat('stag_ember', '#ffb050', 0.3, 0, emit='#ff7a20', emit_strength=2.2),
        leather=mat('stag_saddle', '#6e4024', 0.55),
        blanket=mat('stag_blanket', '#41607e', 0.85),
        copper=mat('stag_copper', '#d0844a', 0.3, 1.0),
    )


def body(M):
    o = []
    # barrel torso: deep chest, tucked belly
    o.append(ellipsoid('torso', (0, 1.22, -0.02), (0.37, 0.36, 0.92), M['coat'], segs=24, rings=16,
                       deform=lambda a, b, c: (a * (1 + 0.12 * max(0, c) / 0.92), b + (0.05 if c > 0.3 else 0) * (b > 0), c)))
    o.append(ellipsoid('belly', (0, 1.02, 0.02), (0.3, 0.2, 0.7), M['belly'], segs=18, rings=10))
    o.append(ellipsoid('chest', (0, 1.25, 0.62), (0.34, 0.4, 0.36), M['coat'], segs=18, rings=12))
    # woolly chest ruff
    for k in range(9):
        a = -0.9 + k * 0.225
        o.append(ellipsoid('ruff', (math.sin(a) * 0.22, 1.3 - abs(a) * 0.1, 0.84 + math.cos(a) * 0.04), (0.08, 0.15, 0.07),
                           M['mane'], segs=8, rings=6, rot=Matrix.Rotation(0.3, 3, 'X')))
    o.append(ellipsoid('rump', (0, 1.27, -0.66), (0.35, 0.34, 0.36), M['coat'], segs=18, rings=12))
    # neck and head
    o.append(tube('neck', [(0, 1.38, 0.68), (0, 1.72, 0.92), (0, 1.98, 1.06)], [0.25, 0.19, 0.15], M['coat'], segs=16))
    o.append(ellipsoid('skull', (0, 2.04, 1.12), (0.15, 0.16, 0.2), M['coat'], segs=16, rings=10))
    o.append(tube('muzzle', [(0, 2.0, 1.2), (0, 1.92, 1.42)], [(0.11, 0.1), (0.08, 0.075)], M['coat'], segs=14))
    o.append(ellipsoid('nose', (0, 1.93, 1.45), (0.06, 0.045, 0.03), M['nose'], segs=10, rings=6))
    o.append(ellipsoid('chin', (0, 1.88, 1.33), (0.07, 0.04, 0.08), M['belly'], segs=10, rings=6))
    for s in (-1, 1):
        o.append(ellipsoid('eye', (s * 0.12, 2.08, 1.2), (0.025, 0.03, 0.03), M['eye'], segs=10, rings=6))
        o.append(ellipsoid('ear', (s * 0.16, 2.14, 1.05), (0.1, 0.035, 0.05), M['coat'], segs=10, rings=6,
                           rot=Matrix.Rotation(s * -0.5, 3, 'Z')))
        # antlers: a sweeping main beam with three tines, ember-bright tips
        base = (s * 0.07, 2.18, 1.06)
        beam = [base, (s * 0.24, 2.32, 1.0), (s * 0.4, 2.5, 0.92), (s * 0.46, 2.68, 0.86)]
        o.append(tube('beam', beam, [0.045, 0.036, 0.028, 0.016], M['antler'], segs=8))
        o.append(ellipsoid('tip', beam[-1], (0.022, 0.03, 0.022), M['ember'], segs=8, rings=5))
        for (i, d) in ((1, (s * 0.02, 0.16, 0.12)), (2, (s * 0.08, 0.15, 0.08)), (2, (-s * 0.05, 0.17, -0.06))):
            p0 = beam[i]
            p1 = (p0[0] + d[0], p0[1] + d[1], p0[2] + d[2])
            o.append(tube('tine', [p0, p1], [0.024, 0.011], M['antler'], segs=6))
            o.append(ellipsoid('tip', p1, (0.014, 0.018, 0.014), M['ember'], segs=6, rings=4))
    # shaggy mane ridge down the neck
    for k in range(8):
        t = k / 7
        y = 2.02 - t * 0.6
        z = 1.0 - t * 0.38
        o.append(ellipsoid('mane', (0, y + 0.1, z - 0.08), (0.07, 0.14, 0.1), M['mane'], segs=8, rings=6,
                           rot=Matrix.Rotation(-0.5, 3, 'X')))
    # saddle: slate blanket with copper edge, leather seat, horn and stirrups
    blanket = ellipsoid('blanket', (0, 1.5, -0.05), (0.41, 0.1, 0.4), M['blanket'], segs=20, rings=8,
                        deform=lambda a, b, c: (a, max(b, -0.02) if abs(a) < 0.34 else b - 0.12, c))
    o.append(blanket)
    o.append(tube('edge', [(0.41 * math.sin(a), 1.5, -0.05 + 0.4 * math.cos(a)) for a in [i * math.tau / 32 for i in range(33)]],
                  [0.014] * 33, M['copper'], segs=6, cap=False))
    o.append(ellipsoid('seat', (0, 1.6, -0.08), (0.2, 0.06, 0.28), M['leather'], segs=14, rings=8))
    o.append(tube('cantle', [(-0.16, 1.62, -0.32), (0, 1.7, -0.36), (0.16, 1.62, -0.32)], [0.025, 0.035, 0.025], M['leather'], segs=8))
    o.append(tube('horn', [(0, 1.62, 0.18), (0, 1.74, 0.22)], [0.035, 0.03], M['leather'], segs=8))
    o.append(ellipsoid('knob', (0, 1.76, 0.22), (0.04, 0.025, 0.04), M['copper'], segs=8, rings=5))
    for s in (-1, 1):
        o.append(tube('strap', [(s * 0.36, 1.5, 0.0), (s * 0.4, 1.2, 0.02), (s * 0.4, 1.05, 0.02)], [0.015, 0.015, 0.015], M['leather'], segs=5))
        o.append(tube('stirrup', [(s * 0.42, 1.0 + 0.05 * math.sin(a), 0.02 + 0.05 * math.cos(a))
                                  for a in [i * math.tau / 10 for i in range(11)]], [0.01] * 11, M['copper'], segs=5, cap=False))
        # bridle
        o.append(tube('rein', [(s * 0.08, 1.95, 1.38), (s * 0.18, 1.85, 1.0), (s * 0.2, 1.72, 0.4), (s * 0.08, 1.68, 0.22)], [0.008] * 4,
                      M['leather'], segs=5))
    o.append(tube('band', [(0.1 * math.sin(a), 1.97 + 0.08 * math.cos(a), 1.33) for a in [i * math.tau / 14 for i in range(15)]],
                  [0.012] * 15, M['leather'], segs=5, cap=False))
    return kit.join_objs(o, 'S_body')


def leg(M, name, hip, front):
    x, y, z = hip
    back = -1 if front else 1
    path = [(x, y, z), (x, 0.62, z + 0.04 * back), (x, 0.42, z - 0.06 * back), (x, 0.14, z + 0.01), (x, 0.06, z + 0.02)]
    o = [tube('leg', path, [0.13, 0.085, 0.06, 0.05, 0.055], M['coat'], segs=12)]
    o.append(ellipsoid('thigh', (x, y - 0.12, z), (0.15, 0.24, 0.18), M['coat'], segs=12, rings=8))
    o.append(ellipsoid('fetlock', (x, 0.15, z + 0.01), (0.065, 0.06, 0.065), M['mane'], segs=10, rings=6))
    o.append(ellipsoid('hoof', (x, 0.05, z + 0.03), (0.06, 0.05, 0.075), M['hoof'], segs=10, rings=6,
                       deform=lambda a, b, c: (a, max(b, -0.045), c)))
    return kit.join_objs(o, name)


def tail(M):
    o = [ellipsoid('tail', (0, 1.36, -0.98), (0.09, 0.14, 0.1), M['belly'], segs=10, rings=8, rot=Matrix.Rotation(0.6, 3, 'X')),
         ellipsoid('tailtop', (0, 1.42, -0.96), (0.08, 0.1, 0.08), M['coat'], segs=10, rings=6)]
    return kit.join_objs(o, 'S_tail')


def build(out_path):
    kit.reset()
    M = materials()
    parts = [body(M), tail(M)]
    for k, hip in HIPS.items():
        parts.append(leg(M, 'S_leg' + k, hip, k[0] == 'F'))
    for p in parts:
        for o in parts:
            o.hide_render = o is not p
        kit.bake_ao(p, samples=14, distance=0.25)
    for o in parts:
        o.hide_render = False
    kit.export_glb(out_path, parts)
    print('stag tris', sum(len(f.vertices) - 2 for p in parts for f in p.data.polygons))


BUILDS = {'stag': build}
