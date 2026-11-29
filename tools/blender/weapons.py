"""Wren's other weapons (all held like the sword: grip at the origin, pointing up +y) and the
wild ingredients you can forage. Weapons are exported inside wren.glb as W_<id>; ingredients
as F_<id>.
"""
import math
import random
import bmesh
from mathutils import Matrix
import kit
from kit import V, tube, ellipsoid, rbox, mat


def _blade(name, secs, material):
    bm = bmesh.new()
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
    ob = kit.new_obj(name, bm, material, smooth=False)
    kit.shade_auto(ob, 25)
    return ob


def iron_sword(M):
    iron = mat('w_iron', '#b8c0c8', 0.32, 1.0)
    o = [tube('grip', [(0, -0.08, 0), (0, 0.07, 0)], [0.02, 0.019], M['leatherD'], segs=8),
         ellipsoid('pommel', (0, -0.1, 0), (0.026, 0.026, 0.026), iron, segs=10, rings=6),
         rbox('guard', (0, 0.085, 0), (0.2, 0.03, 0.04), iron, bevel=0.3),
         _blade('blade', [(0.1, 0.034, 0.008), (0.6, 0.03, 0.007), (0.72, 0.016, 0.004), (0.78, 0.0, 0.0)], iron)]
    return kit.join_objs(o, 'W_iron')


def long_sword(M):
    steel = M['steel']
    o = [tube('grip', [(0, -0.16, 0), (0, 0.08, 0)], [0.021, 0.02], M['belt'], segs=8),
         ellipsoid('pommel', (0, -0.19, 0), (0.034, 0.03, 0.034), M['gold'], segs=10, rings=6),
         tube('guard', [(-0.2, 0.14, 0), (0, 0.1, 0), (0.2, 0.14, 0)], [0.014, 0.026, 0.014], steel, segs=8, flat=0.7),
         _blade('blade', [(0.1, 0.042, 0.01), (0.4, 0.04, 0.009), (1.0, 0.034, 0.008), (1.12, 0.018, 0.004), (1.2, 0.0, 0.0)], steel)]
    return kit.join_objs(o, 'W_long')


def spear(M, name, head_mat, glow=False):
    o = [tube('shaft', [(0, -0.6, 0), (0, 0.4, 0), (0, 1.25, 0)], [0.018, 0.017, 0.016], M['wood'], segs=8),
         tube('wrapA', [(0, -0.08, 0), (0, 0.12, 0)], [0.021, 0.021], M['leather'], segs=8),
         tube('collar', [(0, 1.22, 0), (0, 1.3, 0)], [0.024, 0.02], M['gold'] if glow else M['leatherD'], segs=8),
         _blade('head', [(1.28, 0.012, 0.01), (1.36, 0.05, 0.012), (1.48, 0.036, 0.009), (1.6, 0.0, 0.0)], head_mat),
         ellipsoid('butt', (0, -0.62, 0), (0.022, 0.03, 0.022), M['leatherD'], segs=8, rings=4)]
    if glow:
        for k in range(3):
            o.append(ellipsoid('ember', (0, 1.36 + k * 0.06, 0.012), (0.012, 0.018, 0.006), mat('w_ember', '#ffb040', 0.3, 0, emit='#ff6a10', emit_strength=3.0), segs=6, rings=4))
    return kit.join_objs(o, name)


def club(M, name, wood, bone=False):
    random.seed(11 if bone else 12)
    o = [tube('handle', [(0, -0.12, 0), (0, 0.2, 0)], [0.022, 0.026], M['leatherD'] if not bone else wood, segs=8)]
    head = kit.loft('head', [((0, 0.18, 0), 0.03, 0.03, 10), ((0, 0.35, 0), 0.05, 0.05, 10), ((0, 0.55, 0), 0.075, 0.075, 10),
                              ((0, 0.68, 0), 0.07, 0.07, 10), ((0, 0.74, 0), 0.03, 0.03, 10)], wood, cap_end=True)
    o.append(head)
    stud = mat('w_stud', '#6c7078', 0.35, 1.0) if not bone else mat('w_bonetip', '#e8dcc0', 0.6)
    for k in range(8 if not bone else 5):
        a = k / (8 if not bone else 5) * math.tau + random.uniform(-0.2, 0.2)
        y = 0.46 + (k % 3) * 0.08
        r = 0.065
        if bone:
            o.append(tube('spike', [(math.sin(a) * r, y, math.cos(a) * r), (math.sin(a) * (r + 0.07), y + 0.04, math.cos(a) * (r + 0.07))],
                          [0.016, 0.0], stud, segs=6))
        else:
            o.append(ellipsoid('stud', (math.sin(a) * r, y, math.cos(a) * r), (0.016, 0.016, 0.016), stud, segs=6, rings=4))
    if not bone:
        o.append(tube('band', [(0, 0.3, 0), (0, 0.33, 0)], [0.048, 0.05], stud, segs=10))
    return kit.join_objs(o, name)


def weapons(M):
    return [iron_sword(M), long_sword(M),
            spear(M, 'W_spear', mat('w_spearhead', '#c8ccd2', 0.3, 1.0)),
            spear(M, 'W_ember', mat('w_emberhead', '#3a2a2a', 0.4, 0.6), glow=True),
            club(M, 'W_club', mat('w_oak', '#8a5a30', 0.75)),
            club(M, 'W_bone', mat('w_bone', '#d8ccb0', 0.62), bone=True)]


def forage():
    """Wild ingredients, sized as you'd find them (about 15-25 cm)."""
    out = []
    # Brightcap mushrooms: a cluster of three
    cap = mat('f_cap', '#e8a040', 0.55)
    stem = mat('f_stem', '#f2ead8', 0.7)
    o = []
    for (x, z, s) in ((0, 0, 1.0), (0.07, 0.05, 0.7), (-0.06, 0.04, 0.55)):
        o.append(tube('st', [(x, 0, z), (x, 0.09 * s, z)], [0.018 * s, 0.014 * s], stem, segs=8))
        o.append(ellipsoid('cap', (x, 0.095 * s, z), (0.06 * s, 0.035 * s, 0.06 * s), cap, segs=12, rings=6,
                           deform=lambda a, b, c: (a, max(b, -0.004), c)))
        for k in range(4):
            a = k * 1.7
            o.append(ellipsoid('dot', (x + math.sin(a) * 0.03 * s, 0.12 * s, z + math.cos(a) * 0.03 * s), (0.009 * s, 0.004, 0.009 * s),
                               stem, segs=6, rings=3))
    out.append(kit.join_objs(o, 'F_brightcap'))
    # Sunleaf: golden-green leaf rosette
    leaf = mat('f_sunleaf', '#c8d040', 0.6)
    o = [tube('st', [(0, 0, 0), (0, 0.06, 0)], [0.008, 0.006], mat('f_stalk', '#6a9a30', 0.7), segs=6)]
    for k in range(6):
        a = k / 6 * math.tau
        o.append(ellipsoid('lf', (math.sin(a) * 0.06, 0.05, math.cos(a) * 0.06), (0.025, 0.006, 0.065), leaf, segs=8, rings=4,
                           rot=Matrix.Rotation(a, 3, 'Y') @ Matrix.Rotation(-0.35, 3, 'X')))
    o.append(ellipsoid('bud', (0, 0.075, 0), (0.02, 0.02, 0.02), mat('f_bud', '#ffd040', 0.4), segs=8, rings=5))
    out.append(kit.join_objs(o, 'F_sunleaf'))
    # Emberpod: a curled red pepper with a green cap
    red = mat('f_ember', '#d8402a', 0.35)
    path = [(0, 0.02, 0), (0.02, 0.07, 0.01), (0.015, 0.14, 0.02), (-0.01, 0.18, 0.015)]
    o = [tube('pod', path[::-1], [0.002, 0.022, 0.03, 0.026][::-1], red, segs=10)]
    o.append(tube('stalk', [(-0.01, 0.18, 0.015), (-0.03, 0.22, 0.01)], [0.008, 0.005], mat('f_stalk', '#6a9a30', 0.7), segs=6))
    out.append(kit.join_objs(o, 'F_emberpod'))
    # Mintleaf: cool blue-green sprig
    mint = mat('f_mint', '#58c8b0', 0.6)
    o = [tube('st', [(0, 0, 0), (0.01, 0.09, 0), (0, 0.16, 0)], [0.006, 0.005, 0.004], mat('f_stalk', '#6a9a30', 0.7), segs=6)]
    for k in range(5):
        y = 0.04 + k * 0.03
        a = k * 2.4
        o.append(ellipsoid('lf', (math.sin(a) * 0.03, y, math.cos(a) * 0.03), (0.02, 0.005, 0.035), mint, segs=8, rings=4,
                           rot=Matrix.Rotation(a, 3, 'Y') @ Matrix.Rotation(-0.5, 3, 'X')))
    out.append(kit.join_objs(o, 'F_mintleaf'))
    # Cooked dish (shown in the pot and when eating): a clay bowl of stew
    bowl = kit.loft('bowl', [((0, 0, 0), 0.05, 0.05, 14), ((0, 0.03, 0), 0.08, 0.08, 14), ((0, 0.06, 0), 0.095, 0.095, 14)],
                    mat('f_clay', '#b0603a', 0.7), cap_start=True)
    stew = tube('stew', [(0, 0.045, 0), (0, 0.05, 0)], [0.088, 0.088], mat('f_stew', '#c88a3a', 0.4), segs=14)
    out.append(kit.join_objs([bowl, stew], 'F_dish'))
    return out
