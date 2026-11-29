"""Town pieces: shingled roofs, gables, doors, windows, chimneys and street props.

Each piece is exported as one object named H_<piece>. Its materials are named after the game's
material slots (m_roof, m_wall, m_beam, ...); the game swaps in its own tinted materials by slot
and keeps the baked ambient occlusion from the vertex colours. Roofs and gables are authored in a
unit box so the game can stretch them to any cottage size.
"""
import math
import random
import bmesh
from mathutils import Matrix, Vector
import kit
from kit import V, tube, ellipsoid, cyl


def rbox(name, center, size, material=None, bevel=0.2, rot=None, segs=1):
    return kit.rbox(name, center, size, material, bevel=bevel, rot=rot, segs=segs)

SLOTS = {
    'roof': '#b0483a', 'roofDark': '#8e3a30', 'wall': '#efe3c8', 'beam': '#684121', 'door': '#543419',
    'shutter': '#4f6b4a', 'glow': '#ffe5a4', 'iron': '#3c424e', 'gold': '#f4ca5c', 'leaf': '#4ca840',
    'flowerR': '#f06464', 'flowerY': '#ffd854', 'stone': '#8e8b82', 'barrel': '#805028', 'awning': '#d64838',
    'cloth': '#f0e6d0', 'water': '#4a8ac0', 'rope': '#c8b48a',
}


def M(slot):
    return kit.mat('m_' + slot, SLOTS[slot], 0.8)


def prism(name, corners, material):
    """Solid from 8 game-space corners: bottom 4 then top 4, same winding."""
    bm = bmesh.new()
    vs = [bm.verts.new(V(*c)) for c in corners]
    for f in ((0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
        bm.faces.new([vs[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = kit.new_obj(name, bm, material, smooth=False)
    return ob


def bevel(ob, w, segs=1):
    md = ob.modifiers.new('bev', 'BEVEL')
    md.width = w
    md.segments = segs
    md.limit_method = 'ANGLE'
    kit.apply_mods(ob)
    kit.shade_auto(ob, 35)
    return ob


def roof():
    """Gable roof in the unit box: ridge along x at y=1, eaves at z=+-0.5, y=0."""
    random.seed(4)
    objs = []
    rows, tiles = 8, 7
    th = 0.05
    for side in (-1, 1):
        for r in range(rows):
            t0 = r / rows
            t1 = min(1.0, (r + 1.35) / rows)
            for k in range(tiles):
                x0 = -0.52 + k * 1.04 / tiles + 0.004
                x1 = -0.52 + (k + 1) * 1.04 / tiles - 0.004
                lift = random.uniform(-0.006, 0.01)
                drop = random.uniform(0.0, 0.03)
                # points on the slope (z from eave to ridge), shingles butt out a little at the bottom
                def P(t, up, dz=0.0):
                    z = side * (0.5 - 0.5 * t) + side * dz
                    y = t * 1.0 + up
                    return (z, y)
                za, ya = P(t0 - drop * 0.3, th * 1.6 + lift)
                zb, yb = P(t1, th * 0.6)
                za2, ya2 = P(t0 - drop * 0.3, lift)
                zb2, yb2 = P(t1, 0.0)
                c = [(x0, ya2, za2), (x1, ya2, za2), (x1, yb2, zb2), (x0, yb2, zb2),
                     (x0, ya, za), (x1, ya, za), (x1, yb, zb), (x0, yb, zb)]
                objs.append(prism('sh', c, M('roof') if (r + k) % 5 else M('roofDark')))
    ob = kit.join_objs(objs, 'H_roof')
    # underside boards so the eaves aren't hollow from below
    under = prism('under', [(-0.52, -0.02, -0.52), (0.52, -0.02, -0.52), (0.52, 0.96, 0.0), (-0.52, 0.96, 0.0),
                            (-0.52, 0.0, -0.5), (0.52, 0.0, -0.5), (0.52, 0.98, 0.0), (-0.52, 0.98, 0.0)], M('beam'))
    under2 = prism('under2', [(-0.52, -0.02, 0.52), (-0.52, 0.96, 0.0), (0.52, 0.96, 0.0), (0.52, -0.02, 0.52),
                              (-0.52, 0.0, 0.5), (-0.52, 0.98, 0.0), (0.52, 0.98, 0.0), (0.52, 0.0, 0.5)], M('beam'))
    # verge boards along the gable edges
    verges = []
    for sx in (-1, 1):
        for side in (-1, 1):
            verges.append(prism('verge', [(sx * 0.53, -0.04, side * 0.53), (sx * 0.5, -0.04, side * 0.53), (sx * 0.5, 1.0, 0.0), (sx * 0.53, 1.0, 0.0),
                                          (sx * 0.53, 0.06, side * 0.55), (sx * 0.5, 0.06, side * 0.55), (sx * 0.5, 1.1, 0.0), (sx * 0.53, 1.1, 0.0)], M('beam')))
    return kit.join_objs([ob, under, under2] + verges, 'H_roof')


def gable():
    """Triangular wall filling under the roof: base z=+-0.5 at y=0, apex at y=1."""
    bm = bmesh.new()
    pts = [(-0.5, 0, -0.5), (-0.5, 0, 0.5), (-0.5, 1, 0)]
    a = [bm.verts.new(V(*p)) for p in pts]
    b = [bm.verts.new(V(0.5, p[1], p[2])) for p in pts]
    bm.faces.new(a)
    bm.faces.new(list(reversed(b)))
    for i in range(3):
        j = (i + 1) % 3
        bm.faces.new((a[i], b[i], b[j], a[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    wall = kit.new_obj('gwall', bm, M('wall'), smooth=False)
    parts = [wall]
    # timber king post and collar on each gable face
    for sx in (-1, 1):
        x = sx * 0.505
        parts.append(rbox('post', (x, 0.42, 0), (0.02, 0.84, 0.05), M('beam'), bevel=0.2))
        parts.append(rbox('collar', (x, 0.42, 0), (0.02, 0.04, 0.6), M('beam'), bevel=0.2))
        for s in (-1, 1):
            parts.append(rbox('brace', (x, 0.2, s * 0.17), (0.02, 0.04, 0.36), M('beam'), bevel=0.2,
                              rot=Matrix.Rotation(s * 0.9, 3, 'X')))
    return kit.join_objs(parts, 'H_gable')


def window():
    """0.84 m window facing +z with shutters and a flower box."""
    random.seed(7)
    p = []
    # frame
    for (x, y, w, h) in ((0, 0.4, 0.86, 0.09), (0, -0.4, 0.9, 0.1), (-0.39, 0, 0.09, 0.84), (0.39, 0, 0.09, 0.84)):
        p.append(rbox('fr', (x, y, 0.0), (w, h, 0.14), M('beam'), bevel=0.25))
    p.append(rbox('glass', (0, 0, -0.02), (0.7, 0.72, 0.06), M('glow'), bevel=0.05))
    p.append(rbox('mv', (0, 0, 0.03), (0.05, 0.72, 0.06), M('beam'), bevel=0.3))
    p.append(rbox('mh', (0, 0.02, 0.03), (0.7, 0.05, 0.06), M('beam'), bevel=0.3))
    # plank shutters, slightly open
    for s in (-1, 1):
        planks = []
        for k in range(3):
            planks.append(rbox('pl', (s * (0.47 + k * 0.085), 0, 0.05 + k * 0.02 * s * s), (0.08, 0.78, 0.035), M('shutter'), bevel=0.25))
        p.append(kit.join_objs(planks, 'sh'))
        p.append(rbox('band', (s * 0.555, 0.22, 0.09), (0.26, 0.04, 0.02), M('iron'), bevel=0.2))
        p.append(rbox('band', (s * 0.555, -0.22, 0.09), (0.26, 0.04, 0.02), M('iron'), bevel=0.2))
    # flower box with leafy mound and blooms
    p.append(rbox('box', (0, -0.52, 0.13), (0.94, 0.2, 0.26), M('door'), bevel=0.15))
    leaves = []
    for k in range(7):
        x = -0.38 + k * 0.127
        leaves.append(ellipsoid('lf', (x, -0.38, 0.14 + random.uniform(-0.03, 0.03)), (0.09, 0.07, 0.09), M('leaf'), segs=6, rings=4))
    p.append(kit.join_objs(leaves, 'leaves'))
    for k in range(6):
        x = -0.34 + k * 0.136 + random.uniform(-0.02, 0.02)
        p.append(ellipsoid('fl', (x, -0.3 + random.uniform(0, 0.04), 0.2 + random.uniform(-0.04, 0.04)), (0.045, 0.035, 0.045),
                           M('flowerR' if k % 2 else 'flowerY'), segs=6, rings=4))
    return kit.join_objs(p, 'H_window')


def door():
    """Arched plank door, 1.15 x 1.85, bottom at y=0, facing +z."""
    p = []
    planks = []
    for k in range(5):
        x = -0.46 + k * 0.23
        top = 1.62 + 0.23 * math.cos((x / 0.58) * math.pi / 2)
        planks.append(rbox('pl', (x, top / 2, 0.0), (0.22, top, 0.08), M('door'), bevel=0.15))
    p.append(kit.join_objs(planks, 'planks'))
    for y in (0.35, 1.3):
        p.append(rbox('strap', (0, y, 0.05), (1.1, 0.07, 0.025), M('iron'), bevel=0.2))
        for x in (-0.4, -0.1, 0.2, 0.45):
            p.append(ellipsoid('nail', (x, y, 0.066), (0.015, 0.015, 0.01), M('iron'), segs=6, rings=3))
    p.append(tube('ring', [(0.33 + 0.05 * math.cos(a), 0.95 + 0.05 * math.sin(a), 0.07) for a in [i * math.tau / 12 for i in range(13)]],
                  [0.008] * 13, M('gold'), segs=6, cap=False))
    # stone arch surround
    arch = []
    n = 9
    for i in range(n):
        a = math.pi * i / (n - 1)
        x, y = math.cos(a) * 0.68, 1.62 + math.sin(a) * 0.36
        arch.append(rbox('vous', (x, y, 0.02), (0.2, 0.17, 0.16), M('stone'), bevel=0.25,
                         rot=Matrix.Rotation(a - math.pi / 2, 3, 'Z')))
    for s in (-1, 1):
        for k in range(4):
            arch.append(rbox('jamb', (s * 0.68, 0.2 + k * 0.4, 0.02), (0.2 + 0.04 * (k % 2), 0.36, 0.16), M('stone'), bevel=0.2))
    p.append(kit.join_objs(arch, 'arch'))
    p.append(rbox('step', (0, -0.06, 0.32), (1.55, 0.18, 0.62), M('stone'), bevel=0.2))
    return kit.join_objs(p, 'H_door')


def barrel():
    prof = [(0, 0.0), (0.27, 0.0), (0.31, 0.2), (0.33, 0.42), (0.31, 0.64), (0.27, 0.84), (0, 0.84)]
    rings = [((0, y, 0), r, r, 16) for (r, y) in prof[1:-1]]
    body = kit.loft('staves', rings, M('barrel'), cap_start=True, cap_end=True)
    p = [body]
    for y in (0.12, 0.72):
        r = 0.3 if y < 0.4 else 0.295
        p.append(tube('hoop', [(r * math.sin(a), y, r * math.cos(a)) for a in [i * math.tau / 20 for i in range(21)]],
                      [0.018] * 21, M('iron'), segs=5, cap=False))
    ob = kit.join_objs(p, 'H_barrel')
    return ob


def logs():
    random.seed(3)
    p = []
    for l in range(3):
        for k in range(4 - l):
            x = (k - (3 - l) / 2) * 0.2
            p.append(cyl('log', (x, 0.1 + l * 0.18, -0.48 + random.uniform(-0.04, 0.04)), (x, 0.1 + l * 0.18, 0.48 + random.uniform(-0.04, 0.04)),
                         0.095, M('beam'), segs=8))
    return kit.join_objs(p, 'H_logs')


def chimney():
    """Stone chimney 1.0 x 5.1 centred at origin, with a clay pot."""
    random.seed(5)
    p = []
    y = -2.55
    row = 0
    while y < 2.45:
        h = random.uniform(0.28, 0.36)
        off = 0.12 if row % 2 else 0.0
        for side in range(4):
            rot = Matrix.Rotation(side * math.pi / 2, 3, 'Y')
            x = -0.5 + off
            while x < 0.5:
                w = random.uniform(0.3, 0.42)
                x1 = min(0.5, x + w)
                if 0.5 - x1 < 0.12:
                    x1 = 0.5
                c = Vector(((x + x1) / 2, y + h / 2, 0.47))
                c = rot @ c
                s = (x1 - x - 0.02, h - 0.02, 0.1)
                p.append(rbox('st', tuple(c), s, M('stone'), bevel=0.0, rot=rot))
                x = x1
        y += h
        row += 1
    p.append(rbox('core', (0, 0, 0), (0.9, 5.1, 0.9), M('stone'), bevel=0.0))
    p.append(rbox('cap', (0, 2.55, 0), (1.22, 0.24, 1.22), M('stone'), bevel=0.2))
    pot = kit.loft('pot', [((0, 2.6, 0), 0.24, 0.24, 14), ((0, 2.85, 0), 0.2, 0.2, 14), ((0, 3.0, 0), 0.25, 0.25, 14), ((0, 3.04, 0), 0.22, 0.22, 14)],
                   M('roof'), cap_start=True)
    p.append(pot)
    return kit.join_objs(p, 'H_chimney')


def well():
    """Round stone well with a little roof and bucket winch (fits the old 2.6 m footprint)."""
    random.seed(9)
    p = []
    for row in range(4):
        n = 12
        for k in range(n):
            a = (k + 0.5 * (row % 2)) / n * math.tau
            r = 0.95
            p.append(rbox('st', (math.sin(a) * r, 0.14 + row * 0.25, math.cos(a) * r), (0.46, 0.23, 0.26), M('stone'), bevel=0.25, segs=1,
                          rot=Matrix.Rotation(a, 3, 'Y')))
    p.append(cyl('water', (0, 0.6, 0), (0, 0.62, 0), 0.85, M('water'), segs=20))
    for s in (-1, 1):
        p.append(rbox('post', (s * 0.95, 1.4, 0), (0.16, 1.9, 0.16), M('beam'), bevel=0.2))
    p.append(cyl('axle', (-1.0, 1.9, 0), (1.0, 1.9, 0), 0.07, M('beam'), segs=8))
    p.append(cyl('rope', (0.1, 1.85, 0), (0.1, 1.25, 0), 0.02, M('rope'), segs=5))
    p.append(kit.loft('bucket', [((0.1, 1.0, 0), 0.13, 0.13, 10), ((0.1, 1.24, 0), 0.16, 0.16, 10)], M('barrel'), cap_start=True))
    for side in (-1, 1):
        p.append(rbox('rf', (0, 2.55, side * 0.42), (2.3, 0.08, 1.05), M('roof'), bevel=0.2, rot=Matrix.Rotation(-side * 0.6, 3, 'X')))
    p.append(rbox('ridge', (0, 2.86, 0), (2.4, 0.1, 0.12), M('beam'), bevel=0.2))
    return kit.join_objs(p, 'H_well')


def stall():
    """Market stall: counter, posts and a scalloped striped awning (awning tinted by the game)."""
    p = []
    p.append(rbox('counter', (0, 0.5, 0.4), (2.4, 1.0, 0.8), M('beam'), bevel=0.06))
    p.append(rbox('top', (0, 1.03, 0.45), (2.55, 0.08, 0.95), M('door'), bevel=0.3))
    for sx in (-1, 1):
        for z in (-0.4, 0.85):
            p.append(rbox('post', (sx * 1.15, 1.35, z), (0.12, 2.7, 0.12), M('beam'), bevel=0.2))
    # awning sloping toward the front with a scalloped edge
    strips = 8
    for k in range(strips):
        x0 = -1.35 + k * 2.7 / strips
        x1 = x0 + 2.7 / strips
        bm = bmesh.new()
        q = [V(x0, 2.75, -0.6), V(x1, 2.75, -0.6), V(x1, 2.35, 1.2), V(x0, 2.35, 1.2)]
        vs = [bm.verts.new(c) for c in q]
        bm.faces.new(vs)
        ob = kit.new_obj('aw', bm, M('awning') if k % 2 == 0 else M('cloth'), smooth=False)
        kit.solidify(ob, 0.04)
        p.append(ob)
        p.append(ellipsoid('sc', ((x0 + x1) / 2, 2.3, 1.2), (2.7 / strips / 2, 0.14, 0.02), M('awning') if k % 2 == 0 else M('cloth'),
                           segs=10, rings=6, deform=lambda a, b, c: (a, min(b, 0.0), c)))
    # goods: crates and produce
    for x in (-0.7, 0.0, 0.7):
        p.append(rbox('crate', (x, 1.2, 0.4), (0.5, 0.28, 0.42), M('barrel'), bevel=0.1))
        for k in range(5):
            p.append(ellipsoid('fruit', (x - 0.15 + (k % 3) * 0.15, 1.38, 0.3 + (k // 3) * 0.18), (0.07, 0.07, 0.07),
                               M('flowerR' if x < 0 else 'flowerY' if x == 0 else 'leaf'), segs=7, rings=5))
    return kit.join_objs(p, 'H_stall')


def signpost():
    p = [cyl('post', (0, 0, 0), (0, 2.1, 0), 0.08, M('beam'), segs=8)]
    for (y, rot, w) in ((1.75, 0.15, 1.1), (1.38, -0.25, 0.95)):
        board = rbox('board', (0.35, y, 0), (w, 0.26, 0.06), M('door'), bevel=0.2)
        board.rotation_euler = (0, 0, 0)
        p.append(board)
        # pointed tip
        p.append(rbox('tip', (0.35 + w / 2, y, 0), (0.18, 0.18, 0.055), M('door'), bevel=0.2, rot=Matrix.Rotation(math.pi / 4, 3, 'Z')))
    p.append(ellipsoid('cap', (0, 2.12, 0), (0.1, 0.06, 0.1), M('beam'), segs=8, rings=4))
    return kit.join_objs(p, 'H_sign')


def crate():
    p = [rbox('box', (0, 0.3, 0), (0.6, 0.6, 0.6), M('barrel'), bevel=0.05)]
    for s in (-1, 1):
        p.append(rbox('slat', (0, 0.3, s * 0.305), (0.62, 0.1, 0.03), M('beam'), bevel=0.2))
        p.append(rbox('slat', (s * 0.305, 0.3, 0), (0.03, 0.1, 0.62), M('beam'), bevel=0.2))
    return kit.join_objs(p, 'H_crate')


def build(out_path):
    kit.reset()
    parts = [roof(), gable(), window(), door(), barrel(), logs(), chimney(), well(), stall(), signpost(), crate()]
    for p in parts:
        for o in parts:
            o.hide_render = o is not p
        kit.bake_ao(p, samples=12, distance=0.5)
    for o in parts:
        o.hide_render = False
    kit.export_glb(out_path, parts)
    print('town tris', {p.name: sum(len(f.vertices) - 2 for f in p.data.polygons) for p in parts})


BUILDS = {'town': build}
