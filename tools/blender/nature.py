"""Organic shapes for the streamed flora (trees, bushes, rocks, flowers, grass).

Each mesh replaces one of the instanced box parts in src/game/floraStream.ts, so it is
authored centred on the origin and sized to the same box it replaces (the game still places,
scales, rotates and colours each instance). Materials are plain white so instance colours
tint them; baked ambient occlusion rides along as vertex colours.
"""
import math
import random
import bmesh
import bpy
from mathutils import Vector, noise, Matrix
import kit
from kit import V, G, tube

WHITE = None


def white():
    return kit.mat('flora', '#ffffff', 0.85)


def lumpy(name, size, seed, subdiv=3, amp=0.22, freq=2.2, flat_bottom=0.0, sharp=False):
    """Noisy blob filling a (w, h, d) box."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    off = Vector((seed * 3.1, seed * 1.7, seed * 2.3))
    for v in bm.verts:
        d = v.co.normalized()
        n = noise.noise(d * freq + off) * 0.65 + noise.noise(d * freq * 2.3 + off) * 0.35
        r = 1 + amp * n
        g = Vector((d.x, d.z, -d.y)) * r  # game space
        if flat_bottom and g.y < -flat_bottom:
            g.y = -flat_bottom + (g.y + flat_bottom) * 0.25
        v.co = V(g.x * size[0] / 2, g.y * size[1] / 2, g.z * size[2] / 2)
    ob = kit.new_obj(name, bm, white(), smooth=not sharp)
    if sharp:
        kit.shade_auto(ob, 30)
    return ob


def trunk(name, w, h, flare=True, bend=0.12):
    r0, r1 = w * 0.44, w * 0.24
    path, rad = [], []
    for i in range(7):
        t = i / 6
        y = -h / 2 + t * h
        x = math.sin(t * 2.2) * bend * w
        path.append((x, y, math.cos(t * 1.7) * bend * w * 0.6))
        r = r0 + (r1 - r0) * t
        if flare and t < 0.2:
            r *= 1 + 0.5 * (0.2 - t) / 0.2
        rad.append(r)
    ob = tube(name, path[::2] + ([path[-1]] if len(path) % 2 == 0 else []), rad[::2] + ([rad[-1]] if len(rad) % 2 == 0 else []), white(), segs=7)
    return ob


def roots(name, w, h):
    objs = []
    for k in range(3):
        a = k / 3 * 2 * math.pi + 0.3
        d = (math.sin(a), math.cos(a))
        objs.append(tube('root', [(d[0] * 0.12 * w, h * 0.45, d[1] * 0.12 * w), (d[0] * 0.3 * w, 0.0, d[1] * 0.3 * w),
                                  (d[0] * 0.5 * w, -h * 0.45, d[1] * 0.5 * w)], [0.2 * w, 0.13 * w, 0.03 * w], white(), segs=4))
    return kit.join_objs(objs, name)


def branch(name, w, h):
    return tube(name, [(0, -h / 2, 0), (0.05 * w, 0, 0.02), (0, h / 2, 0)], [w * 0.42, w * 0.3, w * 0.14], white(), segs=6)


def berries(name, s):
    objs = []
    for (x, y, z) in ((0, 0, 0), (0.6, -0.3, 0.2), (-0.4, -0.35, 0.45)):
        objs.append(kit.ellipsoid('b', (x * s * 0.5, y * s * 0.5, z * s * 0.5), (s * 0.42, s * 0.42, s * 0.42), white(), segs=6, rings=4))
    return kit.join_objs(objs, name)


def grass(name, w, h, d, seed):
    random.seed(seed)
    objs = []
    for k in range(5):
        a = random.random() * math.tau
        bx, bz = math.cos(a) * w * 0.35, math.sin(a) * d * 0.35
        lean = random.uniform(0.25, 0.6)
        ha = h * random.uniform(0.75, 1.15)
        la = random.random() * math.tau
        pts = []
        for i in range(3):
            t = i / 2
            pts.append((bx + math.cos(la) * lean * ha * t * t * 0.5, -h / 2 + ha * t, bz + math.sin(la) * lean * ha * t * t * 0.5))
        objs.append(tube('blade', pts, [(0.032, 0.004), (0.022, 0.004), (0.0, 0.0)], white(), segs=3, cap=False,
                         up=(math.sin(la), 0, -math.cos(la))))
    return kit.join_objs(objs, name)


def flower_stem(name, h):
    objs = [tube('stem', [(0, -h / 2, 0), (0.01, 0, 0), (0, h / 2, 0)], [0.012, 0.011, 0.01], white(), segs=3, cap=False)]
    for s in (-1, 1):
        objs.append(kit.ellipsoid('lf', (0.04 * s, -h * 0.1, 0), (0.045, 0.012, 0.018), white(), segs=4, rings=3,
                                  rot=Matrix.Rotation(0.5 * s, 3, 'Z')))
    return kit.join_objs(objs, name)


def flower_head(name, w, h):
    objs = [kit.ellipsoid('c', (0, h * 0.15, 0), (w * 0.16, h * 0.3, w * 0.16), white(), segs=5, rings=3)]
    for k in range(5):
        a = k / 5 * math.tau
        objs.append(kit.ellipsoid('p', (math.sin(a) * w * 0.28, 0, math.cos(a) * w * 0.28), (w * 0.17, h * 0.12, w * 0.1), white(),
                                  segs=4, rings=2, rot=Matrix.Rotation(a, 3, 'Y')))
    return kit.join_objs(objs, name)


def build(out_path):
    kit.reset()
    parts = [
        trunk('trunk', 0.76, 3.35),
        roots('roots', 1.42, 0.65),
        branch('branchL', 0.38, 1.55),
        branch('branchR', 0.38, 1.55),
        lumpy('lowC', (2.9, 1.7, 2.9), 1, subdiv=2, amp=0.26),
        lumpy('sideCA', (2.35, 1.6, 2.35), 2, subdiv=2, amp=0.26),
        lumpy('sideCB', (2.15, 1.5, 2.15), 3, subdiv=2, amp=0.26),
        lumpy('topC', (1.85, 1.3, 1.85), 4, subdiv=2, amp=0.24),
        lumpy('lowC_hi', (2.9, 1.7, 2.9), 1, amp=0.26),
        lumpy('sideCA_hi', (2.35, 1.6, 2.35), 2, amp=0.26),
        lumpy('sideCB_hi', (2.15, 1.5, 2.15), 3, amp=0.26),
        lumpy('topC_hi', (1.85, 1.3, 1.85), 4, amp=0.24),
        tube('liteTrunk', [(0, -1.8, 0), (0, 1.8, 0)], [0.36, 0.2], white(), segs=5),
        lumpy('liteCrown', (3.5, 2.6, 3.5), 5, subdiv=1, amp=0.15),
        lumpy('liteTop', (2.2, 1.6, 2.2), 6, subdiv=1, amp=0.15),
        lumpy('bushBase', (1.25, 0.86, 1.25), 7, subdiv=2, amp=0.24, flat_bottom=0.6),
        lumpy('bushTop', (0.86, 0.58, 0.86), 8, subdiv=2, amp=0.22),
        lumpy('bushBase_hi', (1.25, 0.86, 1.25), 7, amp=0.24, flat_bottom=0.6),
        berries('berry', 0.18),
        lumpy('rockMain', (1.4, 0.95, 1.2), 9, subdiv=2, amp=0.28, freq=1.6, flat_bottom=0.55, sharp=True),
        lumpy('rockSub', (0.9, 0.66, 0.9), 10, subdiv=2, amp=0.3, freq=1.8, flat_bottom=0.5, sharp=True),
        lumpy('rockMain_hi', (1.4, 0.95, 1.2), 9, amp=0.28, freq=1.6, flat_bottom=0.55, sharp=True),
        lumpy('rockMoss', (0.96, 0.2, 0.82), 11, subdiv=2, amp=0.2, flat_bottom=0.3),
        flower_stem('flowerStem', 0.28),
        flower_head('flowerHead', 0.26, 0.14),
        grass('grassA', 0.2, 0.46, 0.24, 12),
        grass('grassB', 0.24, 0.38, 0.2, 13),
    ]
    for p in parts:
        for o in parts:
            o.hide_render = o is not p
        kit.bake_ao(p, samples=10, distance=0.6)
        # keep bushes/crowns brighter on top (sky light) — cheap fake light transport
        if p.name.split('_')[0] in ('lowC', 'sideCA', 'sideCB', 'topC', 'liteCrown', 'liteTop', 'bushBase', 'bushTop'):
            me = p.data
            attr = me.color_attributes.active_color
            ys = [G(v.co)[1] for v in me.vertices]
            lo, hi = min(ys), max(ys)
            for vi in range(len(me.vertices)):
                y = (ys[vi] - lo) / max(1e-6, hi - lo)
                c = attr.data[vi].color
                k = c[0] * (0.72 + 0.28 * y)
                attr.data[vi].color = (k, k, k, 1)
    for o in parts:
        o.hide_render = False
    kit.export_glb(out_path, parts)
    print('flora tris', {p.name: sum(len(f.vertices) - 2 for f in p.data.polygons) for p in parts})


BUILDS = {'flora': build}
