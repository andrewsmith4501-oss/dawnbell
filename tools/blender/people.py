"""A kit of body parts for the story cast (src/game/saga/people.ts). The game assembles each
person from these parts and tints every 'slot_*' material with the character's colours, so
one small file covers every look. Parts are authored in body space: feet at y=0, facing +z."""
import math
import bpy
from mathutils import Matrix
import kit
from kit import mat, loft, tube, ellipsoid, rbox, smoothstep


def slots():
    return dict(
        skin=mat('slot_skin', '#e8b48e', 0.55),
        hair=mat('slot_hair', '#6a4020', 0.55),
        beard=mat('slot_beard', '#6a4020', 0.6),
        tunic=mat('slot_tunic', '#4a6a8a', 0.86),
        legs=mat('slot_legs', '#3a3a40', 0.9),
        boots=mat('slot_boots', '#3a2a20', 0.7),
        belt=mat('slot_belt', '#4a2f1b', 0.6),
        apron=mat('slot_apron', '#efe6d6', 0.9),
        cloak=mat('slot_cloak', '#6a1f22', 0.88),
        hat=mat('slot_hat', '#5a4030', 0.85),
        hatmetal=mat('slot_hatmetal', '#9aa2ac', 0.35, 0.75),
        eyeW=mat('eye_white', '#f4f1ea', 0.25),
        iris=mat('eye_iris_brown', '#3a2818', 0.15),
        lip=mat('lip', '#b56a5c', 0.5),
        steel=mat('metal_steel', '#c8d0da', 0.28, 0.85),
        gold=mat('metal_gold', '#d8b048', 0.3, 1.0),
        silver=mat('metal_silver', '#dfe6ee', 0.2, 0.9),
        wood=mat('wood', '#6b4423', 0.75),
        pewter=mat('pewter', '#9a9fa8', 0.35, 0.6),
        book=mat('book', '#7a2a2a', 0.7),
        paper=mat('paper', '#efe6d0', 0.9),
        glow=mat('lantern_glow', '#ffe08a', 0.2, emit='#ffb640', emit_strength=3.0),
        rope=mat('rope', '#b8a27a', 0.9),
        wicker=mat('wicker', '#a07a44', 0.8),
    )


def headshape(x, y, z):
    lower = smoothstep(0.0, -0.13, y)
    x *= 1 - 0.3 * lower
    if z > 0:
        z *= 0.93 - 0.06 * lower
    return (x, y, z)


def part(name, objs):
    objs = [o for o in objs if o]
    ob = kit.join_objs(objs, f'P_{name}')
    return ob


def build(out_path):
    kit.reset()
    M = slots()
    P = []
    # ---- body
    legs = []
    for s in (-1, 1):
        x = 0.11 * s
        legs.append(tube('leg', [(x, 0.88, 0), (x, 0.5, 0.01), (x * 1.04, 0.2, 0)], [0.088, 0.066, 0.052], M['legs'], segs=12))
        legs.append(loft('boot', [((x * 1.04, 0.3, 0), 0.064, 0.066, 12), ((x * 1.04, 0.08, 0.01), 0.058, 0.066, 12)], M['boots'], cap_start=True, cap_end=True))
        legs.append(ellipsoid('foot', (x * 1.04, 0.05, 0.05), (0.057, 0.05, 0.11), M['boots'], deform=lambda a, b, c: (a, max(b, -0.035), c)))
    P.append(part('legs', legs))
    feet = []
    for s in (-1, 1):
        feet.append(ellipsoid('foot', (0.11 * s, 0.05, 0.06), (0.057, 0.05, 0.11), M['boots'], deform=lambda a, b, c: (a, max(b, -0.035), c)))
    P.append(part('feet', feet))

    def tunic_rings(hem):
        rings = []
        for y in (1.47, 1.42, 1.34, 1.2, 1.04, 0.92, 0.8, 0.66, 0.4, 0.06):
            if y < hem - 1e-6:
                continue
            rx = {1.47: 0.085, 1.42: 0.19, 1.34: 0.232, 1.2: 0.205, 1.04: 0.185}.get(y, 0.2 + max(0, 0.92 - y) * 0.17)
            rings.append(((0, y, 0), rx, rx * 0.62, 24))
        return rings

    t = loft('torso', tunic_rings(0.66), M['tunic'], cap_start=True)
    kit.solidify(t, 0.01)
    belt = loft('belt', [((0, 0.86, 0), 0.198, 0.125, 24), ((0, 0.78, 0), 0.205, 0.13, 24)], M['belt'])
    P.append(part('torso', [t, belt]))
    r = loft('robe', tunic_rings(0.06), M['tunic'], cap_start=True)
    kit.solidify(r, 0.01)
    belt2 = loft('belt', [((0, 0.86, 0), 0.198, 0.125, 24), ((0, 0.78, 0), 0.205, 0.13, 24)], M['belt'])
    P.append(part('robe', [r, belt2]))
    ap = loft('apron', [[(x, 1.25, 0.15) for x in [-0.15 + 0.3 * i / 6 for i in range(7)]],
                        [(x * 1.15, 0.95, 0.152) for x in [-0.15 + 0.3 * i / 6 for i in range(7)]],
                        [(x * 1.3, 0.52, 0.18) for x in [-0.15 + 0.3 * i / 6 for i in range(7)]]], M['apron'], closed=False)
    kit.solidify(ap, 0.012)
    P.append(part('apron', [ap]))
    ck = loft('cloak', [[(x, 1.42, -0.15 - 0.03 * (1 - (x / 0.24) ** 2)) for x in [-0.24 + 0.48 * i / 10 for i in range(11)]],
                        [(x * 1.2, 1.0, -0.17 - 0.05 * (1 - (x / 0.24) ** 2)) for x in [-0.24 + 0.48 * i / 10 for i in range(11)]],
                        [(x * 1.35, 0.3, -0.2 - 0.04 * math.sin(x * 22)) for x in [-0.24 + 0.48 * i / 10 for i in range(11)]]], M['cloak'], closed=False)
    kit.solidify(ck, 0.016)
    mantle = loft('mantle', [((0, 1.5, -0.01), 0.1, 0.085, 24), ((0, 1.44, -0.015), 0.22, 0.14, 24), ((0, 1.35, -0.02), 0.28, 0.17, 24)], M['cloak'])
    kit.solidify(mantle, 0.012)
    P.append(part('cloak', [ck, mantle]))
    arms = []
    for s in (-1, 1):
        x = 0.3 * s
        arms.append(tube('arm', [(x * 0.88, 1.41, 0), (x, 1.3, 0), (x * 1.02, 1.08, 0.02), (x, 0.9, 0.06)], [0.06, 0.056, 0.048, 0.042], M['tunic'], segs=12))
        arms.append(ellipsoid('hand', (x * 0.98, 0.84, 0.08), (0.036, 0.05, 0.042), M['skin']))
    P.append(part('arms', arms))
    head = [tube('neck', [(0, 1.42, 0), (0, 1.54, 0)], [0.052, 0.05], M['skin'], segs=10),
            ellipsoid('skull', (0, 1.66, 0.004), (0.112, 0.135, 0.124), M['skin'], segs=24, rings=16, deform=headshape),
            ellipsoid('nose', (0, 1.64, 0.118), (0.015, 0.026, 0.02), M['skin'])]
    for s in (-1, 1):
        head.append(ellipsoid('ear', (0.112 * s, 1.66, -0.005), (0.018, 0.035, 0.025), M['skin']))
        head.append(ellipsoid('eyeW', (0.043 * s, 1.672, 0.098), (0.022, 0.014, 0.012), M['eyeW']))
        head.append(ellipsoid('iris', (0.043 * s, 1.672, 0.107), (0.012, 0.012, 0.006), M['iris']))
        head.append(tube('brow', [(0.02 * s, 1.704, 0.112), (0.045 * s, 1.71, 0.114), (0.07 * s, 1.702, 0.1)], [0.005, 0.007, 0.004], M['hair'], segs=6))
    head.append(tube('lips', [(-0.02, 1.592, 0.108), (0, 1.589, 0.113), (0.02, 1.592, 0.108)], [0.004, 0.006, 0.004], M['lip'], segs=6))
    P.append(part('head', head))

    # ---- hair styles
    def cap():
        return ellipsoid('hair', (0, 1.705, -0.012), (0.121, 0.112, 0.13), M['hair'], segs=24, rings=14,
                         deform=lambda a, b, c: (a, b, c) if (b > -0.02 or c < 0) else (a * 0.98, b, c - 0.02))
    P.append(part('hair_short', [cap()]))
    P.append(part('hair_long', [cap(), loft('long', [[(math.sin(a) * 0.125, 1.68, math.cos(a) * 0.13 - 0.01) for a in [math.pi * (0.45 + 1.1 * i / 12) for i in range(13)]],
                                                     [(math.sin(a) * 0.14, 1.45, math.cos(a) * 0.12 - 0.04) for a in [math.pi * (0.45 + 1.1 * i / 12) for i in range(13)]]],
                                                    M['hair'], closed=False)]))
    kit.solidify(bpy.data.objects['P_hair_long'], 0.02)
    P.append(part('hair_bun', [cap(), ellipsoid('bun', (0, 1.78, -0.12), (0.07, 0.07, 0.07), M['hair'])]))
    P.append(part('hair_braid', [cap(), tube('braid', [(0, 1.66, -0.13), (0, 1.5, -0.16), (0.01, 1.3, -0.16)], [0.04, 0.035, 0.02], M['hair'], segs=8),
                                 ellipsoid('tie', (0.01, 1.32, -0.16), (0.03, 0.02, 0.03), M['belt'])]))
    bald = []
    for s in (-1, 1):
        bald.append(ellipsoid('tuft', (0.108 * s, 1.66, -0.03), (0.025, 0.05, 0.08), M['hair']))
    bald.append(ellipsoid('back', (0, 1.64, -0.11), (0.09, 0.05, 0.03), M['hair']))
    P.append(part('hair_bald', bald))
    P.append(part('beard', [ellipsoid('beard', (0, 1.56, 0.07), (0.09, 0.1, 0.06), M['beard'],
                                      deform=lambda a, b, c: (a * (1 - 0.4 * smoothstep(0, -0.1, b)), b, c)),
                            tube('moustache', [(-0.05, 1.605, 0.105), (0, 1.615, 0.118), (0.05, 1.605, 0.105)], [0.01, 0.014, 0.01], M['beard'], segs=6)]))

    # ---- hats
    P.append(part('hat_cap', [ellipsoid('cap', (0, 1.76, -0.005), (0.13, 0.08, 0.14), M['hat'], deform=lambda a, b, c: (a, max(b, -0.01), c)),
                              ellipsoid('peak', (0, 1.755, 0.12), (0.1, 0.012, 0.07), M['hat'])]))
    hood = ellipsoid('hood', (0, 1.68, -0.02), (0.155, 0.168, 0.165), M['hat'], segs=40, rings=28)
    import bmesh
    from kit import G
    bm = bmesh.new()
    bm.from_mesh(hood.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if (lambda c: (c[2] > -0.01 and (c[0] / 0.118) ** 2 + ((c[1] - 1.65) / 0.13) ** 2 < 1) or c[1] < 1.53)(G(f.calc_center_median()))], context='FACES')
    bm.to_mesh(hood.data)
    bm.free()
    kit.solidify(hood, 0.014)
    P.append(part('hat_hood', [hood]))
    P.append(part('hat_helmet', [ellipsoid('helm', (0, 1.74, 0), (0.135, 0.11, 0.145), M['hatmetal'], deform=lambda a, b, c: (a, max(b, -0.015), c)),
                                 tube('rim', [(math.sin(a) * 0.15, 1.735, math.cos(a) * 0.16) for a in [i * 2 * math.pi / 24 for i in range(25)]], [0.012] * 25, M['hatmetal'], segs=6),
                                 rbox('nasal', (0, 1.66, 0.14), (0.025, 0.12, 0.02), M['hatmetal'], bevel=0.3)]))
    P.append(part('hat_tricorn', [ellipsoid('crown', (0, 1.8, 0), (0.12, 0.07, 0.12), M['hat']),
                                  loft('brim', [[(math.sin(a) * 0.24 * (1 - 0.25 * math.cos(3 * a) ** 2), 1.78 + 0.05 * math.cos(3 * a) ** 2,
                                                  math.cos(a) * 0.23 * (1 - 0.25 * math.cos(3 * a) ** 2)) for a in [i * 2 * math.pi / 36 for i in range(36)]],
                                                [(math.sin(a) * 0.13, 1.79, math.cos(a) * 0.13) for a in [i * 2 * math.pi / 36 for i in range(36)]]], M['hat'])]))
    kit.solidify(bpy.data.objects['P_hat_tricorn'], 0.012)
    P.append(part('hat_circlet', [tube('circ', [(math.sin(a) * 0.125, 1.73 + 0.008 * math.cos(a), math.cos(a) * 0.134) for a in [i * 2 * math.pi / 28 for i in range(29)]],
                                       [0.008] * 29, M['silver'], segs=6),
                                  ellipsoid('jewel', (0, 1.74, 0.138), (0.014, 0.018, 0.008), mat('gem', '#46b8ff', 0.08, 0.1, emit='#2a8cff', emit_strength=1.6))]))
    P.append(part('hat_kerchief', [ellipsoid('kerchief', (0, 1.72, -0.015), (0.128, 0.11, 0.138), M['hat'],
                                             deform=lambda a, b, c: (a, b, c) if (b > -0.01 or c < 0) else (a, b, c - 0.03)),
                                   ellipsoid('knot', (0, 1.62, -0.13), (0.04, 0.05, 0.02), M['hat'])]))

    # ---- props (held in the right hand at about (0.3, 0.84, 0.08))
    hx, hy, hz = 0.3, 0.84, 0.1
    P.append(part('prop_sword', [tube('blade', [(hx + 0.02, hy + 0.05, hz + 0.02), (hx + 0.02, hy + 0.75, hz + 0.02)], [(0.03, 0.006), (0.0, 0.0)], M['steel'], segs=4),
                                 tube('guard', [(hx - 0.07, hy, hz + 0.02), (hx + 0.11, hy, hz + 0.02)], [0.015, 0.015], M['gold'], segs=6),
                                 tube('grip', [(hx + 0.02, hy - 0.12, hz + 0.02), (hx + 0.02, hy, hz + 0.02)], [0.018, 0.018], M['belt'], segs=6)]))
    P.append(part('prop_staff', [tube('staff', [(hx + 0.05, 0.0, hz), (hx + 0.05, 1.9, hz + 0.02)], [0.024, 0.02], M['wood'], segs=8),
                                 ellipsoid('knot', (hx + 0.05, 1.9, hz + 0.02), (0.04, 0.05, 0.04), M['wood'])]))
    P.append(part('prop_spear', [tube('shaft', [(hx + 0.05, 0.0, hz), (hx + 0.05, 2.05, hz)], [0.022, 0.02], M['wood'], segs=8),
                                 tube('head', [(hx + 0.05, 2.05, hz), (hx + 0.05, 2.28, hz)], [(0.045, 0.01), (0.0, 0.0)], M['steel'], segs=4)]))
    P.append(part('prop_hammer', [tube('handle', [(hx + 0.02, 0.56, hz), (hx + 0.02, 1.02, hz)], [0.02, 0.02], M['wood'], segs=8),
                                  rbox('head', (hx + 0.02, 1.02, hz), (0.2, 0.12, 0.12), mat('iron', '#4b5058', 0.4, 0.8), bevel=0.2)]))
    P.append(part('prop_tankard', [tube('mug', [(hx + 0.04, hy - 0.06, hz + 0.04), (hx + 0.04, hy + 0.1, hz + 0.04)], [0.06, 0.058], M['pewter'], segs=12),
                                   ellipsoid('foam', (hx + 0.04, hy + 0.1, hz + 0.04), (0.055, 0.02, 0.055), M['paper'])]))
    P.append(part('prop_book', [rbox('book', (hx, hy + 0.06, hz + 0.08), (0.18, 0.24, 0.05), M['book'], bevel=0.15),
                                rbox('pages', (hx + 0.005, hy + 0.06, hz + 0.08), (0.16, 0.22, 0.055), M['paper'], bevel=0.1)]))
    P.append(part('prop_lantern', [tube('cage', [(hx + 0.04, hy - 0.25, hz), (hx + 0.04, hy - 0.08, hz)], [0.07, 0.065], M['pewter'], segs=8),
                                   ellipsoid('flame', (hx + 0.04, hy - 0.165, hz), (0.05, 0.07, 0.05), M['glow']),
                                   tube('bail', [(hx + 0.04, hy - 0.08, hz), (hx + 0.04, hy, hz)], [0.008, 0.008], M['pewter'], segs=4)]))
    P.append(part('prop_net', [loft('net', [[(hx + 0.04 + 0.2 * math.sin(a), hy + 0.12 - 0.5 * i / 4, hz + 0.12 + 0.1 * math.cos(a)) for a in [k * 0.4 for k in range(8)]] for i in range(5)],
                                    M['rope'], closed=False)]))
    kit.solidify(bpy.data.objects['P_prop_net'], 0.01)
    P.append(part('prop_basket', [loft('basket', [((hx + 0.04, hy - 0.18, hz + 0.08), 0.13, 0.1, 14), ((hx + 0.04, hy - 0.02, hz + 0.08), 0.16, 0.12, 14)], M['wicker'], cap_start=True),
                                  tube('handle', [(hx - 0.1, hy - 0.02, hz + 0.08), (hx + 0.04, hy + 0.12, hz + 0.08), (hx + 0.18, hy - 0.02, hz + 0.08)], [0.012] * 3, M['wicker'], segs=6)]))

    for p in P:
        for o in P:
            o.hide_render = o is not p
        kit.bake_ao(p, samples=8, distance=0.12)
    for o in P:
        o.hide_render = False
    kit.export_glb(out_path, P)


BUILDS = {'people': build}
