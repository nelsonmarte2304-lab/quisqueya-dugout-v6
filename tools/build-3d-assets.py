import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix

# Limpiar escena por defecto
bpy.ops.wm.read_factory_settings(use_empty=True)

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "assets", "3d"))
os.makedirs(OUT_DIR, exist_ok=True)
OUT_GLB = os.path.join(OUT_DIR, "baseball_kit.glb")


def smooth_subdivide(obj, levels=2):
    bpy.context.view_layer.objects.active = obj
    for poly in obj.data.polygons:
        poly.use_smooth = True
    if levels > 0:
        mod = obj.modifiers.new(name="Subsurf", type="SUBSURF")
        mod.levels = levels
        mod.render_levels = levels
        bpy.ops.object.modifier_apply(modifier=mod.name)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def set_origin_offset(obj, offset_vec):
    """Mueve la malla localmente para que (0,0,0) sea el pivote deseado (en espacio Blender Z-up)."""
    for v in obj.data.vertices:
        v.co += Vector(offset_vec)
    obj.data.update()


def make_lathe_mesh(name, profile_rz, segments=20, subsurf=1):
    """profile_rz: lista de (radio, z) en espacio Blender (Z arriba)."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()

    rings = []
    for r, z in profile_rz:
        if r <= 0.0005:
            v = bm.verts.new((0.0, 0.0, z))
            rings.append([v])
        else:
            ring = []
            for s in range(segments):
                ang = (2.0 * math.pi * s) / segments
                ring.append(bm.verts.new((r * math.cos(ang), r * math.sin(ang), z)))
            rings.append(ring)

    for i in range(len(rings) - 1):
        r1 = rings[i]
        r2 = rings[i + 1]
        if len(r1) == 1 and len(r2) > 1:
            c = r1[0]
            for s in range(segments):
                bm.faces.new((c, r2[(s + 1) % segments], r2[s]))
        elif len(r1) > 1 and len(r2) == 1:
            c = r2[0]
            for s in range(segments):
                bm.faces.new((r1[s], r1[(s + 1) % segments], c))
        elif len(r1) > 1 and len(r2) > 1:
            for s in range(segments):
                ns = (s + 1) % segments
                bm.faces.new((r1[s], r1[ns], r2[ns], r2[s]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return smooth_subdivide(obj, subsurf)


def scale_non_uniform(obj, sx, sy, sz):
    for v in obj.data.vertices:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    obj.data.update()
    return obj


# 1. Torso atlético de béisbol (cintura Z=0 hasta hombros Z=0.58)
torso = make_lathe_mesh(
    "Torso",
    [
        (0.0, 0.0),
        (0.165, 0.02),
        (0.155, 0.14),
        (0.185, 0.30),
        (0.215, 0.45),
        (0.190, 0.54),
        (0.085, 0.58),
        (0.0, 0.585),
    ],
    segments=20,
    subsurf=1,
)
scale_non_uniform(torso, 1.18, 0.72, 1.0)

# 2. Pelvis / Cadera (cintura Z=0 hacia abajo hasta -0.14)
pelvis = make_lathe_mesh(
    "Pelvis",
    [
        (0.0, -0.14),
        (0.155, -0.11),
        (0.180, -0.04),
        (0.170, 0.02),
        (0.0, 0.03),
    ],
    segments=18,
    subsurf=1,
)
scale_non_uniform(pelvis, 1.14, 0.76, 1.0)

# 3. Cabeza + Cuello (base cuello Z=0 hasta coronilla Z=0.28)
head = make_lathe_mesh(
    "Head",
    [
        (0.0, 0.0),
        (0.055, 0.01),
        (0.052, 0.06),
        (0.095, 0.11),
        (0.105, 0.18),
        (0.098, 0.24),
        (0.065, 0.275),
        (0.0, 0.285),
    ],
    segments=18,
    subsurf=1,
)
scale_non_uniform(head, 0.92, 1.05, 1.0)

# 4. Gorra de Béisbol (CapCrown + CapVisor) - origen en centro cabeza (Z=0.18 abajo)
cap_crown = make_lathe_mesh(
    "CapCrown",
    [
        (0.0, 0.16),
        (0.108, 0.165),
        (0.110, 0.21),
        (0.095, 0.255),
        (0.055, 0.285),
        (0.0, 0.295),
    ],
    segments=18,
    subsurf=1,
)
scale_non_uniform(cap_crown, 0.95, 1.08, 1.0)

bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.115, 0.17))
cap_visor = bpy.context.active_object
cap_visor.name = "CapVisor"
cap_visor.scale = (0.095, 0.075, 0.010)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
smooth_subdivide(cap_visor, levels=2)

# 5. Casco de Bateo (BattingHelmet) - cubre cabeza + orejera derecha (reflejable en X)
helmet = make_lathe_mesh(
    "BattingHelmet",
    [
        (0.0, 0.155),
        (0.116, 0.16),
        (0.118, 0.215),
        (0.102, 0.265),
        (0.060, 0.295),
        (0.0, 0.305),
    ],
    segments=20,
    subsurf=1,
)
scale_non_uniform(helmet, 0.98, 1.10, 1.0)

# 6. Careta de Receptor (CatcherMask) + Pechera (ChestProtector) + Espinillera (ShinGuard)
mask = make_lathe_mesh(
    "CatcherMask",
    [
        (0.0, 0.07),
        (0.112, 0.09),
        (0.122, 0.17),
        (0.112, 0.25),
        (0.065, 0.295),
        (0.0, 0.305),
    ],
    segments=18,
    subsurf=1,
)
scale_non_uniform(mask, 0.98, 1.14, 1.0)

bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.135, 0.28))
chest = bpy.context.active_object
chest.name = "ChestProtector"
chest.scale = (0.19, 0.045, 0.24)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
smooth_subdivide(chest, levels=2)

shinguard = make_lathe_mesh(
    "ShinGuard",
    [
        (0.0, -0.39),
        (0.058, -0.37),
        (0.068, -0.18),
        (0.074, -0.02),
        (0.055, 0.03),
        (0.0, 0.04),
    ],
    segments=14,
    subsurf=1,
)
scale_non_uniform(shinguard, 0.85, 1.05, 1.0)

# 7. Extremidades (pivote en Z=0, se extienden hacia abajo -Z)
upper_arm = make_lathe_mesh(
    "UpperArm",
    [
        (0.0, -0.30),
        (0.046, -0.28),
        (0.055, -0.15),
        (0.060, -0.03),
        (0.0, 0.01),
    ],
    segments=14,
    subsurf=1,
)

forearm = make_lathe_mesh(
    "Forearm",
    [
        (0.0, -0.28),
        (0.034, -0.26),
        (0.040, -0.14),
        (0.046, -0.02),
        (0.0, 0.01),
    ],
    segments=14,
    subsurf=1,
)

thigh = make_lathe_mesh(
    "Thigh",
    [
        (0.0, -0.42),
        (0.064, -0.39),
        (0.084, -0.20),
        (0.095, -0.04),
        (0.0, 0.01),
    ],
    segments=14,
    subsurf=1,
)

shin = make_lathe_mesh(
    "Shin",
    [
        (0.0, -0.41),
        (0.044, -0.39),
        (0.058, -0.18),
        (0.062, -0.03),
        (0.0, 0.01),
    ],
    segments=14,
    subsurf=1,
)

bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.04, -0.035))
cleat = bpy.context.active_object
cleat.name = "Cleat"
cleat.scale = (0.056, 0.135, 0.042)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
smooth_subdivide(cleat, levels=2)

# 8. Guantes (FielderGlove & CatcherMitt)
bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.09, location=(0.0, 0.0, -0.04))
fglove = bpy.context.active_object
fglove.name = "FielderGlove"
fglove.scale = (0.85, 0.55, 1.15)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
smooth_subdivide(fglove, levels=1)

bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=0.13, location=(0.0, 0.0, -0.02))
cmitt = bpy.context.active_object
cmitt.name = "CatcherMitt"
cmitt.scale = (1.05, 0.48, 1.12)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
smooth_subdivide(cmitt, levels=1)

# 9. Bate de Madera (WoodBat) - perilla en Z=0, punta en Z=+0.86
bat = make_lathe_mesh(
    "WoodBat",
    [
        (0.0, 0.0),
        (0.024, 0.01),
        (0.014, 0.04),
        (0.015, 0.28),
        (0.026, 0.56),
        (0.034, 0.80),
        (0.031, 0.855),
        (0.0, 0.86),
    ],
    segments=18,
    subsurf=1,
)

# 10. Home Plate reglamentario (5 lados: frente plano 0.4318m hacia -Y en Blender = +Z o -Z en glTF)
# Nota: Blender exporta Y-forward -> Three.js -Z. Hacemos frente plano en +Y (hacia pitcher -Z) o -Y (hacia catcher).
# En nuestro mundo Three.js: pitcher está en -Z, catcher en +Z.
# Blender (x, y, z) -> Three.js glTF (x, z, -y).
# Para que en Three.js el frente plano esté en z=-0.216 (hacia pitcher) y el pico en z=+0.216 (hacia catcher):
# En Blender, +Y -> Three.js -Z, -Y -> Three.js +Z!
# Entonces frente plano en Blender Y = +0.216, y pico en Blender Y = -0.216!
plate_mesh = bpy.data.meshes.new("HomePlate")
plate_obj = bpy.data.objects.new("HomePlate", plate_mesh)
bpy.context.collection.objects.link(plate_obj)
bm = bmesh.new()
pts = [
    (-0.2159, 0.2159),
    (0.2159, 0.2159),
    (0.2159, 0.0),
    (0.0, -0.2159),
    (-0.2159, 0.0),
]
bot = [bm.verts.new((x, y, 0.0)) for x, y in pts]
top = [bm.verts.new((x, y, 0.032)) for x, y in pts]
bm.faces.new(list(reversed(bot)))
bm.faces.new(top)
for i in range(5):
    ni = (i + 1) % 5
    bm.faces.new((bot[i], bot[ni], top[ni], top[i]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(plate_mesh)
bm.free()

# 11. BaseBag (Almohadilla acolchada 0.381 x 0.381 x 0.075)
bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 0.038))
base_bag = bpy.context.active_object
base_bag.name = "BaseBag"
base_bag.scale = (0.19, 0.19, 0.038)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
smooth_subdivide(base_bag, levels=2)

# Exportar todo a GLB (Three.js Y-up automáticamente con export_yup=True)
bpy.ops.export_scene.gltf(
    filepath=OUT_GLB,
    export_format="GLB",
    export_yup=True,
    export_apply=True,
    export_normals=True,
)
print("GLB_EXPORTED_OK:", OUT_GLB)
