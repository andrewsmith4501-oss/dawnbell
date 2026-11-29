"""Shared helpers for Dawnbell's Blender model scripts.

All scripts are run headless with Blender's Python module (bpy), for example:
    python tools/blender/build_all.py
Coordinates passed to these helpers are in GAME space (three.js: x right, y up, z forward)
and converted to Blender space (z up, -y forward) so the exported glTF lines up with the
game's existing rigs without any extra rotation.
"""
import math
import bmesh
import bpy
from mathutils import Vector, Matrix

OUT_DIR = None  # set by build_all


def V(x, y, z):
    """Game (three.js) coords -> Blender coords."""
    return Vector((x, -z, y))


def G(v):
    """Blender coords -> game coords tuple."""
    return (v.x, v.z, -v.y)


def reset():
    _mats.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for c in (bpy.data.meshes, bpy.data.materials, bpy.data.objects, bpy.data.armatures):
        for b in list(c):
            c.remove(b)


_mats = {}


def mat(name, color, rough=0.7, metal=0.0, emit=None, emit_strength=1.0, alpha=1.0):
    """Physically-based material; name is used by the game to add detail maps."""
    if name in _mats and _mats[name].name in bpy.data.materials:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    c = hex_rgb(color)
    bsdf.inputs['Base Color'].default_value = (*c, 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emit:
        bsdf.inputs['Emission Color'].default_value = (*hex_rgb(emit), 1)
        bsdf.inputs['Emission Strength'].default_value = emit_strength
    if alpha < 1:
        bsdf.inputs['Alpha'].default_value = alpha
        try:
            m.surface_render_method = 'BLENDED'
        except Exception:
            m.blend_method = 'BLEND'
    m.diffuse_color = (*c, alpha)
    _mats[name] = m
    return m


def hex_rgb(h):
    h = h.lstrip('#')
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((s + 0.055) / 1.055) ** 2.4 if s > 0.04045 else s / 12.92 for s in srgb)


def new_obj(name, bm, material=None, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if material is not None:
        me.materials.append(material)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    return ob


def loft(name, rings, material=None, cap_start=False, cap_end=False, closed=True, smooth=True):
    """Loft through rings. Each ring: (center_game_xyz, rx, rz, segs) or with a 5th item:
    a function f(angle)->radius multiplier, or an explicit list of game-space points."""
    bm = bmesh.new()
    loops = []
    for r in rings:
        if isinstance(r, list):
            pts = [V(*p) for p in r]
        else:
            c, rx, rz, n = r[0], r[1], r[2], r[3]
            f = r[4] if len(r) > 4 else None
            pts = []
            for i in range(n):
                a = 2 * math.pi * i / n
                k = f(a) if f else 1.0
                # angle 0 = front (+z), going towards +x
                pts.append(V(c[0] + math.sin(a) * rx * k, c[1], c[2] + math.cos(a) * rz * k))
        loops.append([bm.verts.new(p) for p in pts])
    for a, b in zip(loops, loops[1:]):
        n = len(a)
        rng = range(n) if closed else range(n - 1)
        for i in rng:
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if cap_start:
        bm.faces.new(list(reversed(loops[0])))
    if cap_end:
        bm.faces.new(loops[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_obj(name, bm, material, smooth)


def tube(name, path, radii, material=None, segs=10, cap=True, flat=1.0, up=(0, 0, 1)):
    """Tube along a game-space path with per-point radius (rx,rz) or scalar."""
    bm = bmesh.new()
    pts = [V(*p) for p in path]
    loops = []
    for i, p in enumerate(pts):
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == len(pts) - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        upv = V(*up)
        if abs(t.dot(upv.normalized())) > 0.95:
            upv = V(1, 0, 0)
        side = t.cross(upv).normalized()
        upn = side.cross(t).normalized()
        r = radii[i]
        rx, ry = (r, r * flat) if not isinstance(r, tuple) else r
        loop = []
        for k in range(segs):
            a = 2 * math.pi * k / segs
            loop.append(bm.verts.new(p + side * math.cos(a) * rx + upn * math.sin(a) * ry))
        loops.append(loop)
    for a, b in zip(loops, loops[1:]):
        for k in range(segs):
            j = (k + 1) % segs
            bm.faces.new((a[k], a[j], b[j], b[k]))
    if cap:
        if radii[0] if not isinstance(radii[0], tuple) else radii[0][0]:
            bm.faces.new(list(reversed(loops[0])))
        if radii[-1] if not isinstance(radii[-1], tuple) else radii[-1][0]:
            bm.faces.new(loops[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_obj(name, bm, material)


def ellipsoid(name, center, radii, material=None, segs=16, rings=10, deform=None, rot=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    for v in bm.verts:
        g = Vector((v.co.x, v.co.z, -v.co.y))  # unit sphere in game space
        g = Vector((g.x * radii[0], g.y * radii[1], g.z * radii[2]))
        if deform:
            g = Vector(deform(g.x, g.y, g.z))
        if rot:
            g = rot @ g
        v.co = V(center[0] + g.x, center[1] + g.y, center[2] + g.z)
    return new_obj(name, bm, material)


def rbox(name, center, size, material=None, bevel=0.2, rot=None, segs=2):
    """Rounded box (game-space size), bevel as fraction of the smallest side."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        g = Vector((v.co.x * size[0], v.co.z * size[1], -v.co.y * size[2]))
        if rot:
            g = rot @ g
        v.co = V(center[0] + g.x, center[1] + g.y, center[2] + g.z)
    ob = new_obj(name, bm, material)
    if bevel > 0:
        md = ob.modifiers.new('bev', 'BEVEL')
        md.width = min(size) * bevel
        md.segments = segs
        md.limit_method = 'NONE'
        apply_mods(ob)
    shade_auto(ob)
    return ob


def cyl(name, a, b, r, material=None, segs=12, r2=None):
    return tube(name, [a, b], [r, r if r2 is None else r2], material, segs=segs)


def apply_mods(ob):
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    for md in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=md.name)


def subdivide(ob, levels=1):
    md = ob.modifiers.new('sub', 'SUBSURF')
    md.levels = levels
    md.render_levels = levels
    apply_mods(ob)


def solidify(ob, t):
    md = ob.modifiers.new('sol', 'SOLIDIFY')
    md.thickness = t
    md.offset = 0
    apply_mods(ob)


def shade_auto(ob, angle=40):
    me = ob.data
    for p in me.polygons:
        p.use_smooth = True
    # mark sharp edges by angle so glTF splits normals there
    bm = bmesh.new()
    bm.from_mesh(me)
    lim = math.radians(angle)
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > lim:
            e.smooth = False
    bm.to_mesh(me)
    bm.free()


def remesh_union(name, objs, voxel=0.012, material=None, decimate=None):
    """Union several closed meshes into one watertight organic mesh."""
    join = join_objs(objs, name)
    md = join.modifiers.new('rm', 'REMESH')
    md.mode = 'VOXEL'
    md.voxel_size = voxel
    md.use_smooth_shade = True
    apply_mods(join)
    if decimate:
        md = join.modifiers.new('dec', 'DECIMATE')
        md.ratio = decimate
        apply_mods(join)
    sm = join.modifiers.new('sm', 'CORRECTIVE_SMOOTH') if False else None
    join.data.materials.clear()
    if material:
        join.data.materials.append(material)
    for p in join.data.polygons:
        p.use_smooth = True
    return join


def join_objs(objs, name):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.data.name = name
    return ob


def assign_faces(ob, rule, materials):
    """rule(game_center, game_normal) -> material key; materials: dict key->material."""
    me = ob.data
    keys = list(materials.keys())
    me.materials.clear()
    for k in keys:
        me.materials.append(materials[k])
    for p in me.polygons:
        c = G(p.center)
        n = G(p.normal)
        p.material_index = keys.index(rule(c, n))


def vgroup_rigid(ob, bone):
    vg = ob.vertex_groups.get(bone) or ob.vertex_groups.new(name=bone)
    vg.add(list(range(len(ob.data.vertices))), 1.0, 'REPLACE')


def vgroup_fn(ob, fn):
    """fn(game_xyz) -> dict bone->weight."""
    groups = {}
    for v in ob.data.vertices:
        w = fn(G(v.co))
        tot = sum(w.values()) or 1
        for b, x in w.items():
            if x <= 1e-4:
                continue
            if b not in groups:
                groups[b] = ob.vertex_groups.get(b) or ob.vertex_groups.new(name=b)
            groups[b].add([v.index], x / tot, 'REPLACE')


def smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def make_armature(name, bones):
    """bones: list of (name, parent, head_game_xyz). Every bone points straight up so the
    rest pose has no rotation (the game drives bones from its own rig groups)."""
    arm = bpy.data.armatures.new(name)
    ob = bpy.data.objects.new(name, arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for bn, parent, head in bones:
        b = arm.edit_bones.new(bn)
        h = V(*head)
        b.head = h
        b.tail = h + Vector((0, 0, 0.08))
        b.roll = 0
        if parent:
            b.parent = eb[parent]
            b.use_connect = False
        eb[bn] = b
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


def skin_to(mesh_ob, arm_ob):
    mesh_ob.parent = arm_ob
    md = mesh_ob.modifiers.new('arm', 'ARMATURE')
    md.object = arm_ob


def bake_ao(ob, samples=24, distance=0.25):
    """Bake ambient occlusion into a colour attribute (exported as COLOR_0)."""
    scn = bpy.context.scene
    scn.render.engine = 'CYCLES'
    scn.cycles.device = 'CPU'
    scn.cycles.samples = samples
    try:
        scn.world = scn.world or bpy.data.worlds.new('w')
        scn.world.light_settings.distance = distance
    except Exception:
        pass
    me = ob.data
    attr = me.color_attributes.new('Col', 'BYTE_COLOR', 'POINT')
    me.color_attributes.active_color = attr
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    scn.render.bake.target = 'VERTEX_COLORS'
    scn.render.bake.margin = 0
    bpy.ops.object.bake(type='AO')
    # lift the darkest values so AO stays subtle under the game's own lighting
    for d in attr.data:
        c = d.color
        a = 0.35 + 0.65 * c[0]
        d.color = (a, a, a, 1.0)


def export_glb(path, objs):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
        for c in o.children_recursive:
            c.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_animations=True,
        export_skins=True,
        export_morph=False,
        export_vertex_color='ACTIVE',
        export_all_vertex_colors=False,
        export_texcoords=True,
        export_normals=True,
        export_draco_mesh_compression_enable=False,
        export_materials='EXPORT',
    )
