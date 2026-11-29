"""Townsfolk: natural-proportioned villagers in five trades (static, the game turns them to face Wren).
Each is an empty 'N_<role>' with one joined mesh, feet at y=0, facing +z (game space)."""
import math
import bpy
from mathutils import Matrix
import kit
from kit import mat, loft, tube, ellipsoid, rbox, smoothstep

ROLES = {
    # tunic, apron, hair, skin, trousers, extra
    'herbalist': dict(tunic='#c65848', apron='#f1e8d4', hair='#b8682c', skin='#f0c4a0', legs='#7a5c46', dress=True),
    'blacksmith': dict(tunic='#5a4e46', apron='#4a3220', hair='#2d2420', skin='#cf966c', legs='#3e3a38', beard=True, broad=True),
    'merchant': dict(tunic='#9c342e', apron='#d8b66c', hair='#5a3a22', skin='#e8b892', legs='#5a4636'),
    'wizard': dict(tunic='#2658b8', apron='#e8ecf6', hair='#e6eaf2', skin='#eec4a4', legs='#1d3c7a', beard=True, robe=True),
    'prospector': dict(tunic='#7c4c28', apron='#464e5c', hair='#c46a28', skin='#d49a70', legs='#464e5c', beard=True, broad=True),
    'elder': dict(tunic='#5f7a46', apron='#e6dcc0', hair='#d8d4cc', skin='#e9bd9a', legs='#5a4a3a', beard=True, robe=True),
}


def villager(role, c):
    M = dict(
        skin=mat(f'skin_{role}', c['skin'], 0.55),
        tunic=mat(f'cloth_{role}', c['tunic'], 0.85),
        apron=mat(f'cloth_{role}_apron', c['apron'], 0.88),
        hair=mat(f'hair_{role}', c['hair'], 0.55),
        legs=mat(f'cloth_{role}_legs', c['legs'], 0.9),
        boot=mat('leather_dark', '#3d2c20', 0.7),
        belt=mat('leather_belt', '#5a391e', 0.6),
        gold=mat('metal_gold', '#e2b450', 0.28, 1.0),
        eyeW=mat('eye_white', '#f4f1ea', 0.25),
        iris=mat('eye_iris_brown', '#4a3020', 0.15),
        lip=mat('lip', '#b96a5c', 0.5),
        wood=mat('wood', '#7a4e26', 0.66),
        steel=mat('metal_steel', '#7a8494', 0.3, 0.9),
    )
    broad = 1.12 if c.get('broad') else 1.0
    o = []
    # legs + boots
    for s in (-1, 1):
        x = 0.1 * s * broad
        o.append(tube('leg', [(x, 0.86, 0), (x, 0.5, 0.01), (x * 1.04, 0.14, 0)], [0.085 * broad, 0.065, 0.05], M['legs'], segs=12))
        o.append(loft('boot', [((x * 1.04, 0.28, 0), 0.062, 0.064, 12), ((x * 1.04, 0.08, 0.01), 0.058, 0.066, 12)], M['boot'], cap_start=True, cap_end=True))
        o.append(ellipsoid('foot', (x * 1.04, 0.05, 0.05), (0.056, 0.05, 0.11), M['boot'], deform=lambda a, b, cc: (a, max(b, -0.035), cc)))
    # torso: tunic or long robe/dress
    hem = 0.08 if (c.get('robe') or c.get('dress')) else 0.6
    rings = []
    for y in (1.47, 1.42, 1.34, 1.2, 1.04, 0.92, 0.8, hem + 0.12, hem):
        if y < hem:
            continue
        t = (1.47 - y)
        rx = {1.47: 0.085, 1.42: 0.19, 1.34: 0.23}.get(y, 0.2 if y > 1.0 else 0.21 + max(0, 0.9 - y) * 0.16)
        rz = rx * 0.62
        rings.append(((0, y, 0), rx * broad, rz * broad, 24))
    tun = loft('tunic', rings, M['tunic'], cap_start=True)
    kit.solidify(tun, 0.01)
    o.append(tun)
    # apron / tabard on the front
    ap = loft('apron', [[(x, 1.25, 0.15 * broad) for x in [-0.15 + 0.3 * i / 6 for i in range(7)]],
                        [(x * 1.15, 0.95, 0.15 * broad + 0.005) for x in [-0.15 + 0.3 * i / 6 for i in range(7)]],
                        [(x * 1.3, max(hem + 0.05, 0.55), 0.17 * broad + 0.01) for x in [-0.15 + 0.3 * i / 6 for i in range(7)]]], M['apron'], closed=False)
    kit.solidify(ap, 0.012)
    o.append(ap)
    o.append(loft('belt', [((0, 0.93, 0), 0.205 * broad, 0.13 * broad, 24), ((0, 0.86, 0), 0.21 * broad, 0.134 * broad, 24)], M['gold'] if role == 'wizard' else M['belt']))
    # arms relaxed, hands slightly forward
    for s in (-1, 1):
        x = 0.29 * s * broad
        o.append(tube('arm', [(x * 0.9, 1.4, 0), (x, 1.28, 0), (x * 1.02, 1.06, 0.02), (x * 1.0, 0.86, 0.07)],
                      [0.06 * broad, 0.056 * broad, 0.048 * broad, 0.042], M['tunic'], segs=12))
        o.append(ellipsoid('hand', (x * 0.98, 0.8, 0.09), (0.036, 0.05, 0.042), M['skin']))
    # neck + head
    o.append(tube('neck', [(0, 1.42, 0), (0, 1.54, 0)], [0.052, 0.05], M['skin'], segs=10))

    def headshape(x, y, z):
        lower = smoothstep(0.0, -0.13, y)
        x *= 1 - 0.3 * lower
        if z > 0:
            z *= 0.93 - 0.06 * lower
        return (x, y, z)

    HC = (0, 1.66, 0.004)
    o.append(ellipsoid('skull', HC, (0.112, 0.135, 0.124), M['skin'], segs=24, rings=16, deform=headshape))
    o.append(ellipsoid('nose', (0, 1.64, 0.118), (0.015, 0.026, 0.02), M['skin']))
    for s in (-1, 1):
        o.append(ellipsoid('ear', (0.112 * s, 1.66, -0.005), (0.018, 0.035, 0.025), M['skin']))
        o.append(ellipsoid('eyeW', (0.043 * s, 1.672, 0.098), (0.022, 0.014, 0.012), M['eyeW']))
        o.append(ellipsoid('iris', (0.043 * s, 1.672, 0.107), (0.012, 0.012, 0.006), M['iris']))
        o.append(tube('brow', [(0.02 * s, 1.704, 0.112), (0.045 * s, 1.71, 0.114), (0.07 * s, 1.702, 0.1)], [0.005, 0.007, 0.004], M['hair'], segs=6))
    o.append(tube('lips', [(-0.02, 1.592, 0.108), (0, 1.589, 0.113), (0.02, 1.592, 0.108)], [0.004, 0.006, 0.004], M['lip'], segs=6))
    # hair cap
    o.append(ellipsoid('hair', (0, 1.705, -0.012), (0.121, 0.112, 0.13), M['hair'], segs=24, rings=14,
                       deform=lambda a, b, cc: (a, b, cc) if (b > -0.02 or cc < 0) else (a * 0.98, b, cc - 0.02)))
    if c.get('beard'):
        o.append(ellipsoid('beard', (0, 1.57, 0.07), (0.09, 0.09 if role != 'wizard' else 0.16, 0.06), M['hair'],
                           deform=lambda a, b, cc: (a * (1 - 0.4 * smoothstep(0, -0.1, b)), b, cc)))
        o.append(tube('moustache', [(-0.05, 1.605, 0.105), (0, 1.615, 0.118), (0.05, 1.605, 0.105)], [0.01, 0.014, 0.01], M['hair'], segs=6))
    # role props
    if role == 'herbalist':
        straw = mat('straw', '#e8c874', 0.88)
        o.append(ellipsoid('brim', (0, 1.79, 0), (0.3, 0.025, 0.3), straw, segs=28, rings=6))
        o.append(ellipsoid('crown', (0, 1.83, 0), (0.13, 0.08, 0.13), straw))
        o.append(tube('ribbon', [(0, 1.8, 0), (0, 1.83, 0)], [0.135, 0.135], mat('ribbon', '#d85050', 0.7), segs=16))
        o.append(loft('basket', [((-0.32, 0.66, 0.16), 0.13, 0.1, 14), ((-0.32, 0.82, 0.16), 0.16, 0.12, 14)], mat('wicker', '#b88448', 0.8), cap_start=True))
        for (dx, col) in ((-0.05, '#e84238'), (0.05, '#5cc248')):
            o.append(ellipsoid('apple', (-0.32 + dx, 0.84, 0.16), (0.05, 0.05, 0.05), mat(f'apple{col}', col, 0.4)))
    elif role == 'blacksmith':
        o.append(tube('goggles', [(math.sin(a) * 0.126, 1.71, math.cos(a) * 0.135) for a in [i * 2 * math.pi / 20 for i in range(21)]], [0.012] * 21, M['belt'], segs=6))
        for s in (-1, 1):
            o.append(tube('lens', [(0.045 * s, 1.705, 0.128), (0.045 * s, 1.705, 0.15)], [0.032, 0.03], M['gold'], segs=12))
        o.append(tube('handle', [(0.34, 0.6, 0.12), (0.34, 1.05, 0.14)], [0.022, 0.02], M['wood'], segs=8))
        o.append(rbox('hammerhead', (0.34, 1.08, 0.14), (0.1, 0.1, 0.24), M['steel'], bevel=0.2))
    elif role == 'wizard':
        hat = mat('cloth_wizard_hat', '#2a4fa0', 0.85)
        o.append(ellipsoid('brim', (0, 1.78, 0), (0.28, 0.025, 0.28), hat, segs=28, rings=6))
        o.append(tube('cone', [(0, 1.78, 0), (0, 1.95, -0.01), (0.03, 2.1, -0.05), (0.1, 2.2, -0.1)], [0.15, 0.1, 0.05, 0.01], hat, segs=14))
        o.append(tube('staff', [(0.36, 0.05, 0.16), (0.36, 1.85, 0.18)], [0.025, 0.02], M['wood'], segs=8))
        o.append(ellipsoid('crystal', (0.36, 1.92, 0.18), (0.06, 0.1, 0.06), mat('gem', '#62e4ff', 0.08, emit='#3ac8ff', emit_strength=2.0), segs=6, rings=4))
    elif role == 'merchant':
        o.append(tube('cap', [(0, 1.76, -0.01), (0, 1.83, -0.01)], [0.14, 0.13], mat('cloth_cap', '#2a3444', 0.8), segs=18))
        o.append(ellipsoid('captop', (0, 1.84, -0.01), (0.14, 0.04, 0.14), mat('cloth_cap', '#2a3444', 0.8)))
        o.append(ellipsoid('feather', (0.13, 1.9, -0.02), (0.02, 0.11, 0.04), M['gold'], rot=Matrix.Rotation(-0.4, 3, 'Z')))
        o.append(rbox('ledger', (-0.3, 0.86, 0.14), (0.2, 0.26, 0.05), mat('ledger', '#6a2a22', 0.7), bevel=0.2))
    elif role == 'prospector':
        o.append(ellipsoid('helmet', (0, 1.75, 0), (0.15, 0.1, 0.16), M['steel'], deform=lambda a, b, cc: (a, max(b, -0.02), cc)))
        o.append(tube('helmrim', [(math.sin(a) * 0.165, 1.745, math.cos(a) * 0.175) for a in [i * 2 * math.pi / 24 for i in range(25)]], [0.012] * 25, M['steel'], segs=6))
        o.append(ellipsoid('lamp', (0, 1.78, 0.16), (0.04, 0.04, 0.03), mat('lamp', '#ffe266', 0.2, emit='#ffbe32', emit_strength=3.0)))
        o.append(tube('handle', [(0.34, 0.66, 0.16), (0.34, 1.32, 0.2)], [0.02, 0.02], M['wood'], segs=8))
        o.append(tube('pick', [(0.08, 1.24, 0.22), (0.34, 1.32, 0.21), (0.6, 1.24, 0.2)], [0.008, 0.03, 0.008], M['steel'], segs=8))
    root = bpy.data.objects.new(f'N_{role}', None)
    bpy.context.scene.collection.objects.link(root)
    ob = kit.join_objs(o, f'N_{role}_body')
    ob.parent = root
    return root


def build(out_path):
    kit.reset()
    roots = [villager(r, c) for r, c in ROLES.items()]
    meshes = [r.children[0] for r in roots]
    for m in meshes:
        for x in meshes:
            x.hide_render = x is not m
        kit.bake_ao(m, samples=10, distance=0.15)
    for m in meshes:
        m.hide_render = False
    kit.export_glb(out_path, roots)


BUILDS = {'npcs': build}
