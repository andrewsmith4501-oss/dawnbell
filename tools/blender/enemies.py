"""Enemy models. Each enemy is an empty 'E_<variant>' with child meshes named
'E_<variant>_body', '_armL', '_armR', '_core' (optional) authored in the enemy's body space,
matching the sizes of the game's hit boxes. The game swaps them in for the voxel enemies and
keeps its own procedural animation (arms swing, bodies bob and squash)."""
import math
import bpy
from mathutils import Matrix, Vector
import kit
from kit import V, mat, loft, tube, ellipsoid, rbox, smoothstep


def group(name, parts_by_node):
    root = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(root)
    for node, objs in parts_by_node.items():
        objs = [o for o in objs if o]
        if not objs:
            continue
        ob = kit.join_objs(objs, f'{name}_{node}')
        ob.parent = root
    return root


def eye_pair(xs, y, z, r, white, pupil, glow=None):
    out = []
    for s in (-1, 1):
        if glow:
            out.append(ellipsoid('eye', (xs * s, y, z), (r, r * 0.8, r * 0.6), glow))
        else:
            out.append(ellipsoid('eyeW', (xs * s, y, z), (r, r * 1.15, r * 0.7), white))
            out.append(ellipsoid('pupil', (xs * s, y + r * 0.1, z + r * 0.45), (r * 0.55, r * 0.7, r * 0.35), pupil))
            out.append(ellipsoid('glint', (xs * s - r * 0.25, y + r * 0.45, z + r * 0.62), (r * 0.18, r * 0.18, r * 0.1), white))
    return out


# ------------------------------------------------------------------ slime
def slime(name, jelly_col, core_col):
    jelly = mat(f'{name}_jelly', jelly_col, 0.08, 0.0, alpha=0.72)
    core = mat(f'{name}_core', core_col, 0.3, emit=core_col, emit_strength=0.35)
    eyeW = mat('eye_white', '#f8f8f4', 0.2)
    pupil = mat('eye_dark', '#121826', 0.1)
    leaf = mat('leaf', '#3c9a36', 0.6)
    cheek = mat('cheek', '#ff8a96', 0.6)

    def blob(x, y, z):
        if y < 0:
            k = 1 + 0.18 * min(1, -y / 0.45)
            x *= k
            z *= k
            y = max(y, -0.4)
        return (x, y + 0.04 * math.sin(x * 9) * math.sin(z * 7), z)

    body = [ellipsoid('jelly', (0, 0.46, 0), (0.5, 0.46, 0.5), jelly, segs=32, rings=20, deform=blob)]
    body.append(ellipsoid('core', (0.02, 0.4, -0.04), (0.2, 0.18, 0.2), core, segs=16, rings=10))
    for (x, y, z, r) in ((0.22, 0.6, -0.14, 0.05), (-0.24, 0.3, -0.18, 0.04), (0.1, 0.24, 0.2, 0.03)):
        body.append(ellipsoid('bub', (x, y, z), (r, r, r), eyeW))
    body += eye_pair(0.18, 0.5, 0.41, 0.075, eyeW, pupil)
    for s in (-1, 1):
        body.append(ellipsoid('cheek', (0.32 * s, 0.38, 0.38), (0.06, 0.035, 0.02), cheek, rot=Matrix.Rotation(-0.6 * s, 3, 'Y')))
    body.append(tube('mouth', [(-0.05, 0.38, 0.47), (0, 0.36, 0.48), (0.05, 0.38, 0.47)], [0.008, 0.012, 0.008], pupil, segs=6))
    body.append(tube('stem', [(0, 0.88, 0), (0.02, 1.0, 0), (0.05, 1.06, 0)], [0.025, 0.02, 0.015], leaf, segs=6))
    for s in (-1, 1):
        body.append(ellipsoid('leaf', (0.08 * s + 0.03, 1.06, 0), (0.09, 0.018, 0.045), leaf, rot=Matrix.Rotation(0.4 * s, 3, 'Z')))
    return group(f'E_{name}', {'body': body})


# ------------------------------------------------------------------ beetle
def beetle():
    shell = mat('beetle_shell', '#24707c', 0.22, 0.45)
    shellL = mat('beetle_shell_light', '#5cc4b8', 0.2, 0.35)
    dark = mat('beetle_dark', '#1a242c', 0.6, 0.1)
    gold = mat('metal_gold', '#e2b450', 0.28, 1.0)
    horn = mat('horn', '#efe2b8', 0.4)
    glow = mat('beetle_eye', '#ffb838', 0.2, emit='#ff8a18', emit_strength=3.0)
    b = []

    def carapace(x, y, z):
        if y < 0:
            y *= 0.45
        return (x, y + 0.05 * (1 - (x / 0.66) ** 2), z)

    b.append(ellipsoid('shell', (0, 0.58, -0.08), (0.68, 0.42, 0.82), shell, segs=36, rings=20, deform=carapace))
    for s in (-1, 1):
        b.append(ellipsoid('elytra', (0.3 * s, 0.82, -0.12), (0.3, 0.18, 0.66), shellL, segs=24, rings=14,
                           deform=lambda x, y, z: (x, max(y, -0.05), z)))
    b.append(tube('seam', [(0, 0.98, 0.5), (0, 1.01, 0.0), (0, 0.96, -0.5), (0, 0.8, -0.82)], [0.03, 0.035, 0.03, 0.02], dark, segs=8))
    for (sx, sz) in ((-0.32, 0.22), (0.32, -0.26), (0.34, 0.3), (-0.3, -0.34)):
        b.append(ellipsoid('stud', (sx, 0.95, sz), (0.06, 0.03, 0.06), gold))
    b.append(ellipsoid('thorax', (0, 0.52, 0.66), (0.44, 0.3, 0.26), dark, segs=24, rings=14))
    b.append(ellipsoid('head', (0, 0.44, 0.92), (0.32, 0.24, 0.22), dark, segs=24, rings=14))
    b += eye_pair(0.22, 0.52, 1.08, 0.065, None, None, glow)
    for s in (-1, 1):
        b.append(tube('mandible', [(0.16 * s, 0.38, 1.05), (0.26 * s, 0.4, 1.35), (0.16 * s, 0.46, 1.62), (0.04 * s, 0.5, 1.66)],
                      [0.07, 0.06, 0.04, 0.01], horn, segs=10))
        b.append(tube('antenna', [(0.12 * s, 0.6, 1.06), (0.26 * s, 0.85, 1.2), (0.36 * s, 0.95, 1.1)], [0.018, 0.014, 0.008], dark, segs=6))
        for lz in (-0.46, 0.0, 0.46):
            b.append(tube('leg', [(0.5 * s, 0.4, lz), (0.86 * s, 0.5, lz + 0.05), (1.0 * s, 0.24, lz + 0.1), (1.06 * s, 0.0, lz + 0.14)],
                          [0.07, 0.06, 0.045, 0.02], dark, segs=8))
            b.append(ellipsoid('knee', (0.86 * s, 0.5, lz + 0.05), (0.07, 0.07, 0.07), shell))
    return group('E_beetle', {'body': b})


# ------------------------------------------------------------------ crab
def crab():
    shell = mat('crab_shell', '#c4543a', 0.45, 0.05)
    shell2 = mat('crab_shell_light', '#e8875e', 0.5)
    barn = mat('barnacle', '#ddd4c2', 0.9)
    eyeD = mat('eye_dark', '#121826', 0.1)
    b = [ellipsoid('shell', (0, 0.46, 0), (0.66, 0.26, 0.5), shell, segs=32, rings=16,
                   deform=lambda x, y, z: (x, y * (0.5 if y < 0 else 1) + 0.03 * math.cos(x * 12) * (y > 0.1), z))]
    b.append(ellipsoid('rim', (0, 0.42, 0.04), (0.7, 0.1, 0.52), shell2, segs=32, rings=8))
    for (x, z, r) in ((-0.3, -0.2, 0.08), (0.35, 0.1, 0.06), (0.1, -0.3, 0.05)):
        b.append(ellipsoid('barn', (x, 0.68, z), (r, r * 0.6, r), barn))
    for s in (-1, 1):
        b.append(tube('stalk', [(0.16 * s, 0.6, 0.38), (0.18 * s, 0.84, 0.44)], [0.03, 0.025], shell2, segs=8))
        b.append(ellipsoid('eye', (0.18 * s, 0.88, 0.45), (0.05, 0.05, 0.05), eyeD))
        # claw arm + pincers
        b.append(tube('arm', [(0.5 * s, 0.42, 0.3), (0.76 * s, 0.46, 0.5), (0.84 * s, 0.48, 0.66)], [0.08, 0.07, 0.07], shell, segs=10))
        b.append(ellipsoid('claw', (0.86 * s, 0.5, 0.8), (0.16, 0.14, 0.2), shell, segs=20, rings=12))
        b.append(tube('pincer', [(0.82 * s, 0.56, 0.9), (0.84 * s, 0.6, 1.04), (0.8 * s, 0.56, 1.12)], [0.06, 0.04, 0.01], shell2, segs=8))
        b.append(tube('pincer2', [(0.88 * s, 0.44, 0.92), (0.9 * s, 0.42, 1.04), (0.86 * s, 0.44, 1.1)], [0.05, 0.035, 0.01], shell2, segs=8))
        for i in range(3):
            z = -0.3 + i * 0.24
            b.append(tube('leg', [(0.55 * s, 0.38, z), (0.9 * s, 0.46, z - 0.02), (1.08 * s, 0.0, z - 0.06)], [0.05, 0.04, 0.008], shell2, segs=8))
    return group('E_crab', {'body': b})


# ------------------------------------------------------------------ rat
def rat(name, fur_col, crown=False):
    fur = mat(f'{name}_fur', fur_col, 0.9)
    belly = mat('rat_belly', '#cbb0a6', 0.9)
    pink = mat('rat_pink', '#e3a0a6', 0.6)
    eye = mat('rat_eye', '#ff4a3a', 0.2, emit='#ff2a1a', emit_strength=2.5)
    b = [ellipsoid('torso', (0, 0.38, -0.08), (0.3, 0.27, 0.52), fur, segs=28, rings=16,
                   deform=lambda x, y, z: (x, y + 0.06 * (1 - (z / 0.52) ** 2), z))]
    b.append(ellipsoid('belly', (0, 0.25, -0.04), (0.24, 0.14, 0.42), belly, segs=20, rings=10))
    b.append(ellipsoid('head', (0, 0.46, 0.5), (0.2, 0.18, 0.22), fur, segs=24, rings=14))
    b.append(tube('snout', [(0, 0.44, 0.6), (0, 0.42, 0.76), (0, 0.4, 0.84)], [0.13, 0.07, 0.035], fur, segs=12))
    b.append(ellipsoid('nose', (0, 0.405, 0.85), (0.03, 0.025, 0.025), pink))
    for s in (-1, 1):
        b.append(ellipsoid('ear', (0.14 * s, 0.66, 0.44), (0.09, 0.1, 0.02), pink, rot=Matrix.Rotation(-0.4 * s, 3, 'Y')))
        b.append(ellipsoid('eye', (0.1 * s, 0.53, 0.66), (0.035, 0.035, 0.03), eye))
        for z in (0.32, -0.36):
            b.append(tube('leg', [(0.2 * s, 0.3, z), (0.22 * s, 0.1, z + 0.04), (0.22 * s, 0.03, z + 0.1)], [0.07, 0.05, 0.035], fur, segs=8))
        for k in range(3):
            b.append(tube('whisker', [(0.06 * s, 0.44, 0.78), (0.2 * s, 0.44 + (k - 1) * 0.03, 0.8)], [0.003, 0.002], belly, segs=4))
    b.append(tube('tail', [(0, 0.36, -0.58), (0, 0.3, -0.85), (0.08, 0.2, -1.1), (0.2, 0.12, -1.3)], [0.045, 0.035, 0.022, 0.006], pink, segs=8))
    if crown:
        gold = mat('metal_gold', '#e2b450', 0.28, 1.0)
        b.append(tube('crown', [(0, 0.64, 0.5), (0, 0.72, 0.5)], [0.13, 0.14], gold, segs=16))
        for i in range(5):
            a = i / 5 * 2 * math.pi
            b.append(tube('spike', [(math.sin(a) * 0.12, 0.72, 0.5 + math.cos(a) * 0.12), (math.sin(a) * 0.13, 0.82, 0.5 + math.cos(a) * 0.13)],
                          [0.03, 0.0], gold, segs=6))
    return group(f'E_{name}', {'body': b})


# ------------------------------------------------------------------ wisp (floating mage)
def wisp():
    robe = mat('wisp_robe', '#523072', 0.8)
    robeD = mat('wisp_robe_dark', '#36204e', 0.85)
    gold = mat('metal_gold', '#e2b450', 0.28, 1.0)
    core = mat('wisp_core', '#d488ff', 0.15, emit='#a444ff', emit_strength=2.5)
    leaf = mat('wisp_hat', '#4aa848', 0.8)
    leafD = mat('wisp_hat_dark', '#2f7a34', 0.85)
    eyeG = mat('wisp_eye', '#fff070', 0.2, emit='#ffd84a', emit_strength=4.0)
    shadow = mat('void', '#0a0612', 0.9)

    def hem(a):
        return 1.0 + 0.07 * math.sin(a * 7)

    rings = [((0, 1.46, 0), 0.2, 0.2, 28), ((0, 1.38, 0), 0.3, 0.28, 28), ((0, 1.1, 0), 0.34, 0.32, 28),
             ((0, 0.8, 0), 0.4, 0.38, 28, hem), ((0, 0.55, 0), 0.46, 0.44, 28, hem)]
    r = loft('robe', rings, robe, cap_start=True)
    kit.solidify(r, 0.02)
    b = [r]
    b.append(tube('mantle', [(math.sin(a) * 0.32, 1.38, math.cos(a) * 0.3) for a in [i * 2 * math.pi / 28 for i in range(29)]],
                  [0.035] * 29, gold, segs=8, cap=False))
    b.append(tube('sash', [(math.sin(a) * 0.36, 0.98, math.cos(a) * 0.34) for a in [i * 2 * math.pi / 28 for i in range(29)]],
                  [0.03] * 29, robeD, segs=8, cap=False))
    bark = mat('wisp_bark', '#6b4a2e', 0.85)
    hood = ellipsoid('cowl', (0, 1.66, -0.03), (0.27, 0.3, 0.27), leafD, segs=28, rings=18)
    import bmesh
    from kit import G
    bm = bmesh.new()
    bm.from_mesh(hood.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if G(f.calc_center_median())[2] > 0.1 and G(f.calc_center_median())[1] < 1.8], context='FACES')
    bm.to_mesh(hood.data)
    bm.free()
    kit.solidify(hood, 0.03)
    b.append(hood)
    b.append(ellipsoid('void', (0, 1.64, -0.02), (0.22, 0.24, 0.22), shadow))
    b.append(ellipsoid('mask', (0, 1.62, 0.17), (0.15, 0.19, 0.07), bark, deform=lambda x, y, z: (x * (1 - 0.3 * max(0, -y) / 0.19), y, z)))
    for s_ in (-1, 1):
        b.append(ellipsoid('eye', (0.06 * s_, 1.66, 0.225), (0.032, 0.014, 0.012), eyeG, rot=Matrix.Rotation(0.25 * s_, 3, 'Y')))
        b.append(tube('antler', [(0.12 * s_, 1.86, -0.02), (0.22 * s_, 2.06, -0.06), (0.34 * s_, 2.16, -0.04), (0.42 * s_, 2.3, -0.08)],
                      [0.04, 0.03, 0.022, 0.006], bark, segs=8))
        b.append(tube('tine', [(0.24 * s_, 2.08, -0.06), (0.22 * s_, 2.24, -0.02)], [0.02, 0.004], bark, segs=6))
        for k in range(3):
            b.append(ellipsoid('leafy', ((0.12 + 0.08 * k) * s_, 1.9 - 0.03 * k, -0.12 + 0.05 * k), (0.08, 0.02, 0.05), leaf,
                               rot=Matrix.Rotation(0.5 * s_ + k * 0.3, 3, 'Y')))
    orb = [ellipsoid('orb', (0, 1.2, 0.36), (0.1, 0.1, 0.1), core)]
    for s in (-1, 1):
        orb.append(ellipsoid('shard', (0.62 * s, 1.32, 0), (0.06, 0.15, 0.06), core, segs=4, rings=2, rot=Matrix.Rotation(0.35 * s, 3, 'Z')))
    return group('E_wisp', {'body': b + orb})


# ------------------------------------------------------------------ Iron Sentinel (boss)
def sentinel():
    metal = mat('sent_metal', '#7a8496', 0.42, 0.7)
    dark = mat('sent_dark', '#454c5a', 0.55, 0.6)
    light = mat('sent_light', '#b4bed0', 0.32, 0.75)
    gold = mat('metal_gold', '#e2b450', 0.28, 1.0)
    moss = mat('moss', '#4a8a3a', 0.95)
    coreM = mat('sent_core', '#ff5e3a', 0.15, emit='#ff4220', emit_strength=3.0)
    b = []
    for s in (-1, 1):
        x = 0.56 * s
        b.append(tube('thigh', [(x, 1.3, 0), (x, 0.75, 0.02)], [0.3, 0.27], dark, segs=16))
        b.append(ellipsoid('knee', (x, 0.74, 0.12), (0.34, 0.2, 0.28), metal, segs=20, rings=10))
        b.append(tube('shin', [(x, 0.7, 0.02), (x, 0.24, 0.04)], [0.27, 0.3], dark, segs=16))
        b.append(rbox('foot', (x, 0.14, 0.12), (0.72, 0.28, 0.92), dark, bevel=0.3))
        b.append(tube('anklet', [(x, 0.3, 0.04), (x, 0.36, 0.04)], [0.33, 0.33], gold, segs=16))
    b.append(rbox('pelvis', (0, 1.42, 0), (1.5, 0.36, 1.0), dark, bevel=0.3))
    b.append(loft('torso', [((0, 1.4, 0), 0.82, 0.56, 24), ((0, 1.9, 0), 0.98, 0.64, 24), ((0, 2.5, 0), 1.06, 0.68, 24),
                            ((0, 2.86, 0), 0.92, 0.6, 24), ((0, 3.0, 0), 0.7, 0.5, 24)], metal, cap_end=True))
    b.append(tube('band1', [(0, 1.38, 0), (0, 1.46, 0)], [(1.0, 0.0)], gold, segs=24) if False else
             loft('band1', [((0, 1.36, 0), 0.86, 0.6, 24), ((0, 1.46, 0), 0.88, 0.62, 24)], gold))
    b.append(loft('band2', [((0, 2.7, 0), 1.03, 0.67, 24), ((0, 2.82, 0), 0.97, 0.63, 24)], gold))
    for s in (-1, 1):
        for k in range(3):
            b.append(rbox('vent', (0.55 * s, 1.75 + k * 0.18, 0.62), (0.32, 0.06, 0.06), dark, bevel=0.4))
    b.append(tube('corering', [(0, 2.04, 0.6), (0, 2.04, 0.72)], [0.38, 0.36], dark, segs=24))
    b.append(ellipsoid('helm', (0, 3.36, 0), (0.48, 0.38, 0.44), light, segs=28, rings=16))
    b.append(ellipsoid('crest', (0, 3.72, -0.02), (0.1, 0.2, 0.46), gold, segs=16, rings=10))
    b.append(rbox('visor', (0, 3.34, 0.4), (0.64, 0.12, 0.1), coreM, bevel=0.4))
    b.append(ellipsoid('moss1', (-0.58, 3.0, -0.2), (0.34, 0.1, 0.3), moss))
    b.append(ellipsoid('moss2', (0.4, 1.5, -0.4), (0.3, 0.12, 0.22), moss))
    core = [ellipsoid('core', (0, 2.04, 0.72), (0.27, 0.27, 0.1), coreM, segs=24, rings=12)]

    def arm(s):
        x = 1.3 * s
        a = [ellipsoid('pauldron', (x, 2.78, 0), (0.42, 0.3, 0.44), light, segs=24, rings=12,
                       deform=lambda X, Y, Z: (X, max(Y, -0.12), Z))]
        a.append(tube('upper', [(x, 2.6, 0), (x, 1.75, 0)], [0.27, 0.25], metal, segs=16))
        a.append(ellipsoid('elbow', (x, 1.75, 0), (0.3, 0.26, 0.3), dark))
        a.append(rbox('fist', (x, 1.38, 0), (0.78, 0.72, 0.8), dark, bevel=0.35))
        a.append(loft('knuckle', [((x, 1.04, 0), 0.32, 0.34, 20), ((x, 1.12, 0), 0.34, 0.36, 20)], coreM))
        if s > 0:
            a.append(ellipsoid('moss3', (x + 0.1, 3.0, 0), (0.26, 0.08, 0.26), moss))
        return a

    return group('E_sentinel', {'body': b, 'core': core, 'armL': arm(-1), 'armR': arm(1)})


# ------------------------------------------------------------------ Hollowguard knights
def knight(name, steel_col, plume_col, cape=False):
    steel = mat(f'{name}_steel', steel_col, 0.35, 0.85)
    dark = mat('knight_dark', '#2a2e36', 0.6, 0.5)
    moss = mat('moss', '#4a8a3a', 0.95)
    glow = mat('knight_glow', '#7af0c8', 0.2, emit='#3ad8a0', emit_strength=3.0)
    plume = mat(f'{name}_plume', plume_col, 0.85)
    leather = mat('leather', '#5e3a1c', 0.6)
    b = []
    for s in (-1, 1):
        x = 0.17 * s
        b.append(tube('leg', [(x, 0.84, 0), (x, 0.46, 0.01), (x, 0.12, 0)], [0.12, 0.1, 0.1], dark, segs=12))
        b.append(tube('greave', [(x, 0.44, 0.02), (x, 0.14, 0.02)], [0.12, 0.115], steel, segs=12))
        b.append(ellipsoid('poleyn', (x, 0.47, 0.08), (0.1, 0.08, 0.07), steel))
        b.append(ellipsoid('sabaton', (x, 0.07, 0.06), (0.11, 0.07, 0.19), steel))
        b.append(loft('tasset', [((x * 1.1, 0.92, 0), 0.16, 0.2, 16), ((x * 1.25, 0.66, 0.01), 0.17, 0.21, 16)], steel))
    b.append(loft('cuirass', [((0, 0.86, 0), 0.27, 0.19, 24), ((0, 1.02, 0), 0.29, 0.2, 24), ((0, 1.3, 0.01), 0.35, 0.23, 24, lambda a: 1 + 0.08 * max(0, math.cos(a))),
                              ((0, 1.48, 0), 0.32, 0.21, 24), ((0, 1.56, 0), 0.16, 0.14, 24)], steel, cap_end=True))
    b.append(tube('ridge', [(0, 0.9, 0.21), (0, 1.25, 0.27), (0, 1.48, 0.2)], [0.02, 0.025, 0.02], steel, segs=6))
    b.append(loft('fauld', [((0, 0.92, 0), 0.3, 0.21, 24), ((0, 0.82, 0), 0.31, 0.22, 24)], dark))
    b.append(ellipsoid('moss', (0.16, 1.32, -0.18), (0.14, 0.12, 0.08), moss))
    # great helm with a glowing visor slit
    b.append(loft('helm', [((0, 1.56, 0), 0.19, 0.2, 24), ((0, 1.72, 0), 0.21, 0.22, 24), ((0, 1.86, 0), 0.2, 0.21, 24),
                           ((0, 1.96, 0), 0.14, 0.15, 24), ((0, 1.99, 0), 0.05, 0.05, 24)], steel, cap_end=True))
    b.append(rbox('slit', (0, 1.76, 0.205), (0.3, 0.035, 0.04), glow, bevel=0.4))
    b.append(tube('helmridge', [(0, 1.62, 0.22), (0, 1.9, 0.18), (0, 1.99, 0)], [0.015, 0.02, 0.015], steel, segs=6))
    b.append(ellipsoid('plume', (0, 2.08, -0.06), (0.05, 0.16, 0.24), plume, deform=lambda x, y, z: (x, y + 0.08 * (z / 0.24) ** 2 * (z < 0), z)))
    if cape:
        c = loft('cape', [[(x, 1.5, -0.22 - 0.03 * (1 - (x / 0.3) ** 2)) for x in [-0.3 + 0.6 * i / 10 for i in range(11)]],
                          [(x * 1.2, 1.0, -0.27 - 0.05 * (1 - (x / 0.3) ** 2)) for x in [-0.3 + 0.6 * i / 10 for i in range(11)]],
                          [(x * 1.35, 0.45, -0.3 - 0.06 * math.sin(x * 20)) for x in [-0.3 + 0.6 * i / 10 for i in range(11)]]], plume, closed=False)
        kit.solidify(c, 0.02)
        b.append(c)

    def arm(s):
        x = 0.44 * s
        a = [ellipsoid('pauldron', (x, 1.42, 0), (0.17, 0.13, 0.17), steel, deform=lambda X, Y, Z: (X, max(Y, -0.05), Z))]
        a.append(tube('arm', [(x, 1.36, 0), (x, 1.12, 0.02), (x, 0.86, 0.06)], [0.09, 0.08, 0.07], dark, segs=12))
        a.append(tube('vambrace', [(x, 1.08, 0.03), (x, 0.88, 0.06)], [0.095, 0.085], steel, segs=12))
        a.append(ellipsoid('gauntlet', (x, 0.82, 0.08), (0.08, 0.08, 0.09), steel))
        if s < 0:
            # tower shield
            a.append(rbox('shield', (x - 0.1, 0.98, 0.28), (0.08, 0.9, 0.62), mat('knight_shield', '#4a5a4e', 0.5, 0.6), bevel=0.3))
            a.append(rbox('boss', (x - 0.15, 1.02, 0.28), (0.04, 0.2, 0.2), steel, bevel=0.4))
            a.append(rbox('trim', (x - 0.1, 0.98, 0.28), (0.1, 0.94, 0.06), steel, bevel=0.3))
        else:
            # spear held forward
            a.append(tube('shaft', [(x, 0.82, -0.2), (x, 0.82, 1.0)], [0.025, 0.025], leather, segs=8))
            a.append(tube('head', [(x, 0.82, 1.0), (x, 0.82, 1.22)], [(0.06, 0.012), (0.0, 0.0)], steel, segs=4))
        return a

    return group(f'E_{name}', {'body': b, 'armL': arm(-1), 'armR': arm(1)})


# ------------------------------------------------------------------ Bogwraith
def wraith():
    robe = mat('wraith_robe', '#3a2a5c', 0.9, alpha=0.86)
    robe2 = mat('wraith_robe_light', '#5a4a8a', 0.9, alpha=0.78)
    face = mat('wraith_face', '#d8d0ff', 0.4, emit='#8a6ad0', emit_strength=0.8)
    eye = mat('wraith_eye', '#ffffff', 0.2, emit='#c8b8ff', emit_strength=4.0)
    void = mat('void', '#0a0612', 0.9)

    def tatter(a):
        return 1.0 + 0.12 * math.sin(a * 9) + 0.06 * math.sin(a * 5 + 1)

    rings = [((0, 1.7, 0), 0.32, 0.26, 32), ((0, 1.5, 0), 0.5, 0.36, 32), ((0, 1.0, 0), 0.52, 0.4, 32),
             ((0, 0.5, 0), 0.42, 0.34, 32, tatter), ((0, 0.0, -0.06), 0.28, 0.22, 32, tatter), ((0, -0.2, -0.12), 0.1, 0.08, 32, tatter)]
    r = loft('robe', rings, robe)
    kit.solidify(r, 0.03)
    b = [r]
    hood = ellipsoid('hood', (0, 2.0, -0.05), (0.34, 0.36, 0.34), robe2, segs=28, rings=18)
    import bmesh
    from kit import G
    bm = bmesh.new()
    bm.from_mesh(hood.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if G(f.calc_center_median())[2] > 0.12 and G(f.calc_center_median())[1] < 2.2], context='FACES')
    bm.to_mesh(hood.data)
    bm.free()
    kit.solidify(hood, 0.03)
    b.append(hood)
    b.append(ellipsoid('void', (0, 1.98, 0.0), (0.28, 0.3, 0.28), void))
    b.append(ellipsoid('mask', (0, 1.96, 0.2), (0.17, 0.21, 0.08), face))
    b += eye_pair(0.07, 2.0, 0.27, 0.035, None, None, eye)

    def arm(s):
        x = 0.6 * s
        return [tube('sleeve', [(x * 0.9, 1.62, 0), (x, 1.3, 0.06), (x * 1.05, 0.9, 0.12), (x * 1.08, 0.72, 0.14)],
                     [0.12, 0.13, 0.16, 0.2], robe2, segs=12, cap=False),
                ellipsoid('hand', (x * 1.06, 0.74, 0.16), (0.07, 0.1, 0.07), face)]

    return group('E_wraith', {'body': b, 'armL': arm(-1), 'armR': arm(1)})


# ------------------------------------------------------------------ Rustcloak raiders
def bandit():
    """Deserters from the King's guard who live rough in the hills: patched rust-red cloaks,
    leather jerkins, a cloth mask and lantern-amber eyes under the hood. The right hand is
    empty: the game puts whatever weapon they have picked up into it."""
    cloak = mat('rc_cloak', '#9a4428', 0.9)
    cloak2 = mat('rc_cloak_patch', '#6e3a24', 0.9)
    jerkin = mat('rc_jerkin', '#6a4a30', 0.7)
    cloth = mat('rc_cloth', '#4a4038', 0.85)
    boot = mat('rc_boot', '#2e241e', 0.6)
    skin = mat('rc_skin', '#8a6a50', 0.7)
    mask = mat('rc_mask', '#3a3430', 0.85)
    copper = mat('rc_copper', '#b8743e', 0.35, 1.0)
    eye = mat('rc_eye', '#ffd080', 0.2, emit='#ffa030', emit_strength=3.2)
    void = mat('rc_void', '#120c0a', 0.9)
    wood = mat('rc_wood', '#7a5434', 0.75)

    def rag(a):
        return 1.0 + 0.07 * math.sin(a * 11) + 0.04 * math.sin(a * 7 + 2)

    b = []
    for s in (-1, 1):
        x = 0.13 * s
        b.append(tube('leg', [(x, 0.84, 0), (x, 0.46, 0.03), (x, 0.14, 0)], [0.1, 0.085, 0.075], cloth, segs=10))
        b.append(tube('wrap', [(x, 0.4, 0.03), (x, 0.16, 0.01)], [0.085, 0.08], jerkin, segs=10))
        b.append(ellipsoid('boot', (x, 0.07, 0.05), (0.09, 0.075, 0.16), boot))
    b.append(loft('jerkin', [((0, 0.8, 0), 0.22, 0.16, 20), ((0, 1.0, 0), 0.24, 0.17, 20), ((0, 1.25, 0.01), 0.28, 0.19, 20),
                             ((0, 1.42, 0), 0.25, 0.17, 20), ((0, 1.5, 0), 0.12, 0.1, 20)], jerkin, cap_end=True))
    b.append(tube('belt', [(0.24 * math.sin(a), 0.92, 0.17 * math.cos(a)) for a in [i * math.tau / 24 for i in range(25)]],
                  [0.03] * 25, boot, segs=6, cap=False))
    b.append(rbox('buckle', (0, 0.92, 0.19), (0.08, 0.07, 0.03), copper, bevel=0.3))
    b.append(rbox('pouch', (0.17, 0.85, 0.12), (0.09, 0.1, 0.06), jerkin, bevel=0.4))
    # ragged cloak over the shoulders, falling behind
    c = loft('cloak', [((0, 1.5, -0.02), 0.27, 0.2, 28), ((0, 1.38, -0.04), 0.33, 0.24, 28),
                       ((0, 1.0, -0.08), 0.34, 0.26, 28, rag), ((0, 0.55, -0.12), 0.34, 0.26, 28, rag)], cloak, closed=True)
    import bmesh
    from kit import G
    bm = bmesh.new()
    bm.from_mesh(c.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if G(f.calc_center_median())[2] > 0.02 and G(f.calc_center_median())[1] < 1.3], context='FACES')
    bm.to_mesh(c.data)
    bm.free()
    kit.solidify(c, 0.025)
    b.append(c)
    b.append(ellipsoid('patch', (0.12, 0.9, -0.36), (0.1, 0.12, 0.03), cloak2))
    # head: hood, shadowed face, cloth mask and glowing eyes
    b.append(tube('neck', [(0, 1.48, 0), (0, 1.6, 0.01)], [0.07, 0.07], skin, segs=10))
    hood = ellipsoid('hood', (0, 1.74, -0.02), (0.2, 0.22, 0.22), cloak, segs=24, rings=14,
                     deform=lambda x, y, z: (x, y + 0.08 * max(0, -z) / 0.22 * (y > 0), z))
    bm = bmesh.new()
    bm.from_mesh(hood.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if G(f.calc_center_median())[2] > 0.08 and G(f.calc_center_median())[1] < 1.82], context='FACES')
    bm.to_mesh(hood.data)
    bm.free()
    kit.solidify(hood, 0.025)
    b.append(hood)
    b.append(ellipsoid('void', (0, 1.72, 0.0), (0.16, 0.18, 0.17), void))
    b.append(ellipsoid('brow', (0, 1.78, 0.1), (0.13, 0.06, 0.07), skin))
    b.append(ellipsoid('mask', (0, 1.66, 0.12), (0.14, 0.08, 0.08), mask))
    b += eye_pair(0.055, 1.73, 0.155, 0.022, None, None, eye)
    b.append(tube('scarf', [(0.17 * math.sin(a), 1.52, 0.13 * math.cos(a) + 0.01) for a in [i * math.tau / 20 for i in range(21)]],
                  [0.04] * 21, mask, segs=8, cap=False))

    def arm(s):
        x = 0.36 * s
        a = [ellipsoid('shoulder', (x, 1.38, 0), (0.1, 0.09, 0.1), cloak),
             tube('arm', [(x, 1.36, 0), (x * 1.04, 1.1, 0.03), (x * 1.04, 0.88, 0.07)], [0.075, 0.065, 0.06], jerkin, segs=10),
             tube('bracer', [(x * 1.04, 1.04, 0.04), (x * 1.04, 0.9, 0.07)], [0.07, 0.066], boot, segs=10),
             ellipsoid('fist', (x * 1.04, 0.84, 0.08), (0.06, 0.065, 0.065), skin)]
        if s < 0:
            # a scavenged wooden buckler with a copper boss
            a.append(tube('buckler', [(x * 1.04 - 0.08, 0.98, 0.16), (x * 1.04 - 0.11, 0.98, 0.16)], [0.2, 0.2], wood, segs=20))
            a.append(ellipsoid('boss', (x * 1.04 - 0.12, 0.98, 0.16), (0.03, 0.06, 0.06), copper))
        return a

    return group('E_bandit', {'body': b, 'armL': arm(-1), 'armR': arm(1)})


def build(out_path):
    kit.reset()
    kit._mats.clear()
    roots = [
        slime('slime', '#4cd040', '#9cff70'), slime('gloom', '#5e4a86', '#b08ae8'),
        beetle(), crab(), rat('rat', '#7d6a60'), rat('ratking', '#8a7068', crown=True), wisp(), sentinel(),
        knight('knight', '#5a606c', '#3a5a4a'), knight('captain', '#6e7380', '#c83a3a', cape=True),
        knight('royal', '#c8a83a', '#1f2a5a', cape=True), wraith(), bandit(),
    ]
    meshes = [c for r in roots for c in r.children]
    for i, m in enumerate(meshes):
        # bake AO per enemy (hide the others)
        for o in meshes:
            o.hide_render = o.parent is not m.parent
        kit.bake_ao(m, samples=10, distance=0.3)
    for o in meshes:
        o.hide_render = False
    kit.export_glb(out_path, roots)


BUILDS = {'enemies': build}
