import bpy
import bmesh
import math
import os
from mathutils import Vector

APP_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_DIR = os.path.join(APP_DIR, "assets", "3d")
os.makedirs(OUT_DIR, exist_ok=True)

SCRATCH_XBOT = r"C:\Users\nelsi\.gemini\antigravity\brain\d17c58a8-a985-4ee7-9fe0-a41bd8932fec\scratch\tools_3d\Xbot.glb"
OUT_PLAYER_GLB = os.path.join(OUT_DIR, "baseball_player.glb")
OUT_STADIUM_GLB = os.path.join(OUT_DIR, "lidom_stadium.glb")


def make_mat(name, base_color, roughness=0.7, metallic=0.0, emission=None, emission_strength=1.0, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
        if alpha < 1.0:
            bsdf.inputs["Alpha"].default_value = alpha
            mat.blend_method = "BLEND"
    return mat


def build_baseball_player():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SCRATCH_XBOT)

    # Eliminar Beta_Joints (esferas robóticas) y conservar Beta_Surface (malla humana skinned)
    to_delete = [obj for obj in bpy.data.objects if obj.type == "MESH" and "Joints" in obj.name]
    for obj in to_delete:
        bpy.data.objects.remove(obj, do_unlink=True)

    surface = next((obj for obj in bpy.data.objects if obj.type == "MESH"), None)
    if surface is None:
        raise RuntimeError("No se encontró Beta_Surface en Xbot.glb")

    surface.name = "PlayerBody"

    # Crear materiales de uniforme de béisbol
    mats = {
        "Mat_Jersey": make_mat("Mat_Jersey", (0.11, 0.30, 0.85), roughness=0.68),
        "Mat_Undersleeve": make_mat("Mat_Undersleeve", (0.07, 0.14, 0.36), roughness=0.62),
        "Mat_Belt": make_mat("Mat_Belt", (0.08, 0.09, 0.12), roughness=0.38, metallic=0.15),
        "Mat_Pants": make_mat("Mat_Pants", (0.93, 0.94, 0.96), roughness=0.74),
        "Mat_Socks": make_mat("Mat_Socks", (0.08, 0.18, 0.45), roughness=0.72),
        "Mat_Cleats": make_mat("Mat_Cleats", (0.06, 0.07, 0.09), roughness=0.40, metallic=0.10),
        "Mat_Skin": make_mat("Mat_Skin", (0.61, 0.41, 0.28), roughness=0.58),
    }
    surface.data.materials.clear()
    mat_index = {}
    for idx, (mname, mobj) in enumerate(mats.items()):
        surface.data.materials.append(mobj)
        mat_index[mname] = idx

    # Mapear vertex groups por índice
    vg_names = {vg.index: vg.name for vg in surface.vertex_groups}

    def dominant_bone(v):
        best_name = ""
        best_w = -1.0
        for g in v.groups:
            if g.weight > best_w:
                best_w = g.weight
                best_name = vg_names.get(g.group, "")
        return best_name

    # Asignar cada polígono según hueso dominante y altura Z (Blender Z-up)
    verts = surface.data.vertices
    mw = surface.matrix_world
    for poly in surface.data.polygons:
        poly.use_smooth = True
        center = Vector((0.0, 0.0, 0.0))
        bone_votes = {}
        for vi in poly.vertices:
            v = verts[vi]
            center += (mw @ v.co)
            b = dominant_bone(v)
            bone_votes[b] = bone_votes.get(b, 0) + 1
        center /= len(poly.vertices)
        b = max(bone_votes.items(), key=lambda kv: kv[1])[0]
        z = center.z

        if any(k in b for k in ("Head", "Neck", "Hand", "Thumb", "Index", "Middle", "Ring", "Pinky")):
            target = "Mat_Skin"
        elif "ForeArm" in b:
            target = "Mat_Undersleeve"
        elif any(k in b for k in ("Foot", "ToeBase")):
            target = "Mat_Cleats"
        elif "Leg" in b and "UpLeg" not in b:
            target = "Mat_Socks" if z < 0.28 else "Mat_Pants"
        elif "UpLeg" in b or "Hips" in b:
            if 0.89 <= z <= 0.96:
                target = "Mat_Belt"
            elif z > 0.96:
                target = "Mat_Jersey"
            else:
                target = "Mat_Pants"
        elif any(k in b for k in ("Spine", "Shoulder", "Arm")):
            target = "Mat_Belt" if z < 0.95 else "Mat_Jersey"
        else:
            target = "Mat_Jersey"

        poly.material_index = mat_index[target]

    bpy.ops.export_scene.gltf(
        filepath=OUT_PLAYER_GLB,
        export_format="GLB",
        export_yup=True,
        export_animations=True,
        export_skins=True,
        export_normals=True,
    )
    print("PLAYER_GLB_OK:", OUT_PLAYER_GLB, os.path.getsize(OUT_PLAYER_GLB))


def add_arc_extrusion(name, mat, r_in, r_out, z_bot, z_top, ang_start, ang_end, segments=48, center=(0.0, 0.0)):
    """Crea un arco 3D cerrado en Blender (Z-up, +Y = Center Field)."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    bm = bmesh.new()

    cx, cy = center
    ring_in_bot, ring_out_bot, ring_in_top, ring_out_top = [], [], [], []
    for i in range(segments + 1):
        a = ang_start + (ang_end - ang_start) * (i / segments)
        sx = math.sin(a)
        cy_dir = math.cos(a)
        ring_in_bot.append(bm.verts.new((cx + sx * r_in, cy + cy_dir * r_in, z_bot)))
        ring_out_bot.append(bm.verts.new((cx + sx * r_out, cy + cy_dir * r_out, z_bot)))
        ring_in_top.append(bm.verts.new((cx + sx * r_in, cy + cy_dir * r_in, z_top)))
        ring_out_top.append(bm.verts.new((cx + sx * r_out, cy + cy_dir * r_out, z_top)))

    for i in range(segments):
        # Cara interior, exterior, superior, inferior
        bm.faces.new((ring_in_bot[i], ring_in_bot[i + 1], ring_in_top[i + 1], ring_in_top[i]))
        bm.faces.new((ring_out_bot[i + 1], ring_out_bot[i], ring_out_top[i], ring_out_top[i + 1]))
        bm.faces.new((ring_in_top[i], ring_in_top[i + 1], ring_out_top[i + 1], ring_out_top[i]))
        bm.faces.new((ring_out_bot[i], ring_out_bot[i + 1], ring_in_bot[i + 1], ring_in_bot[i]))

    # Tapas laterales
    bm.faces.new((ring_in_bot[0], ring_in_top[0], ring_out_top[0], ring_out_bot[0]))
    bm.faces.new((ring_out_bot[-1], ring_out_top[-1], ring_in_top[-1], ring_in_bot[-1]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return obj


def add_box(name, mat, loc, scale, rot_z=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.rotation_euler = (0.0, 0.0, rot_z)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.data.materials.append(mat)
    return obj


def build_lidom_stadium():
    bpy.ops.wm.read_factory_settings(use_empty=True)

    m_concrete = make_mat("Mat_Concrete", (0.24, 0.27, 0.32), roughness=0.86)
    m_wall_pad = make_mat("Mat_WallPad", (0.05, 0.22, 0.16), roughness=0.72)
    m_yellow = make_mat("Mat_YellowPad", (0.95, 0.78, 0.10), roughness=0.38)
    m_seat = make_mat("Mat_SeatTier", (0.12, 0.18, 0.29), roughness=0.78)
    m_roof = make_mat("Mat_Roof", (0.18, 0.21, 0.27), roughness=0.55, metallic=0.25)
    m_steel = make_mat("Mat_Steel", (0.35, 0.39, 0.45), roughness=0.35, metallic=0.75)
    m_glass = make_mat("Mat_Glass", (0.15, 0.32, 0.48), roughness=0.12, metallic=0.4)
    m_net = make_mat("Mat_Net", (0.08, 0.10, 0.12), roughness=0.9, alpha=0.22)
    m_bench = make_mat("Mat_DugoutBench", (0.10, 0.24, 0.48), roughness=0.55)
    m_light = make_mat("Mat_LightEmissive", (1.0, 0.98, 0.88), roughness=0.2, emission=(1.0, 0.97, 0.85), emission_strength=4.5)
    m_eye = make_mat("Mat_BattersEye", (0.05, 0.10, 0.08), roughness=0.92)

    # 1. Muro acolchado de Backstop detrás de Home (y = -4.6m.. -18m)
    # Nota: en Blender ang=0 apunta +Y (CF), ang=PI apunta -Y (Home Backstop)
    add_arc_extrusion("BackstopWall", m_wall_pad, 4.4, 4.9, 0.0, 1.15, math.pi * 0.58, math.pi * 1.42, segments=28, center=(0.0, 0.0))
    add_arc_extrusion("BackstopNet", m_net, 4.55, 4.60, 1.15, 8.8, math.pi * 0.62, math.pi * 1.38, segments=24, center=(0.0, 0.0))

    # 2. Gradas escalonadas de 3 niveles (Bowl detrás de Home y líneas de foul)
    # Desde ángulo 68° (zona foul 1B) pasando por 180° (Home) hasta 292° (zona foul 3B)
    a_start = math.radians(66)
    a_end = math.radians(294)
    # Nivel 1: 7 escalones de asientos (Field Box)
    for t in range(7):
        r1 = 19.5 + t * 2.1
        r2 = r1 + 2.15
        z1 = 1.15 + t * 0.85
        z2 = z1 + 0.95
        add_arc_extrusion(f"LowerTier_{t}", m_seat if t % 2 == 0 else m_concrete, r1, r2, 0.0 if t == 0 else z1 - 0.8, z2, a_start, a_end, segments=48, center=(0.0, 10.0))

    # Concourse + Nivel 2 (Upper Deck)
    add_arc_extrusion("ConcourseWall", m_concrete, 34.2, 36.2, 6.2, 9.6, a_start, a_end, segments=48, center=(0.0, 10.0))
    for t in range(5):
        r1 = 35.8 + t * 2.2
        r2 = r1 + 2.25
        z1 = 9.6 + t * 1.05
        z2 = z1 + 1.15
        add_arc_extrusion(f"UpperTier_{t}", m_seat if t % 2 == 0 else m_concrete, r1, r2, z1 - 0.9, z2, a_start, a_end, segments=48, center=(0.0, 10.0))

    # Palco de Prensa acristalado detrás de Home + Techo voladizo del estadio
    add_arc_extrusion("PressBoxGlass", m_glass, 44.5, 47.0, 14.8, 18.2, math.radians(145), math.radians(215), segments=20, center=(0.0, 10.0))
    add_arc_extrusion("StadiumRoofCanopy", m_roof, 29.0, 48.5, 18.5, 19.4, math.radians(82), math.radians(278), segments=44, center=(0.0, 10.0))

    # 3. Dugouts empotrados en zona foul de 1B (+X) y 3B (-X), lejos de las bases
    for sign, label in [(-1, "3B"), (1, "1B")]:
        ang = -sign * math.radians(45)
        cx, cy = sign * 18.5, 10.5
        add_box(f"DugoutBack_{label}", m_concrete, (cx + sign * 1.4, cy - 1.4, 1.3), (1.2, 13.5, 2.6), rot_z=ang)
        add_box(f"DugoutRoof_{label}", m_roof, (cx + sign * 0.6, cy - 0.6, 2.65), (3.0, 13.8, 0.25), rot_z=ang)
        add_box(f"DugoutBench_{label}", m_bench, (cx + sign * 0.9, cy - 0.9, 0.48), (0.65, 11.5, 0.55), rot_z=ang)
        add_box(f"DugoutRail_{label}", m_yellow, (cx - sign * 0.5, cy + 0.5, 0.95), (0.18, 13.2, 0.16), rot_z=ang)

    # 4. Barda acolchada de Outfield + Riel Amarillo + Gradas de Bleachers en los jardines
    of_start = math.radians(-45)
    of_end = math.radians(45)
    add_arc_extrusion("OutfieldWall", m_wall_pad, 107.6, 108.6, 0.0, 3.85, of_start, of_end, segments=52, center=(0.0, 0.0))
    add_arc_extrusion("OutfieldTopRail", m_yellow, 107.45, 108.75, 3.85, 4.18, of_start, of_end, segments=52, center=(0.0, 0.0))

    # Gradas en los jardines (LF y RF, dejando libre el Batter's Eye central)
    for b_start, b_end, lbl in [(math.radians(-44), math.radians(-10), "LF"), (math.radians(10), math.radians(44), "RF")]:
        for t in range(5):
            r1 = 110.5 + t * 2.3
            r2 = r1 + 2.35
            z1 = 3.2 + t * 0.95
            z2 = z1 + 1.05
            add_arc_extrusion(f"Bleacher_{lbl}_{t}", m_seat if t % 2 == 0 else m_concrete, r1, r2, z1 - 0.9, z2, b_start, b_end, segments=20, center=(0.0, 0.0))

    # 5. Batter's Eye en el jardín central + Estructura de Pizarra LED (Jumbotron)
    add_box("BattersEye", m_eye, (0.0, 110.2, 5.2), (24.0, 1.8, 10.4))
    add_box("JumbotronFrame", m_steel, (-28.0, 113.0, 14.5), (26.0, 1.6, 11.2), rot_z=math.radians(15))
    add_box("JumbotronLegL", m_steel, (-37.0, 115.2, 5.0), (1.1, 1.1, 10.0))
    add_box("JumbotronLegR", m_steel, (-19.0, 110.5, 5.0), (1.1, 1.1, 10.0))

    # 6. Postes de Foul amarillos de 16m
    for sign, lbl in [(-1, "LF"), (1, "RF")]:
        fx, fy = sign * 76.2, 76.2
        add_box(f"FoulPole_{lbl}", m_yellow, (fx, fy, 8.0), (0.30, 0.30, 16.0))
        add_box(f"FoulWing_{lbl}", m_yellow, (fx - sign * 0.45, fy - 0.45, 11.0), (0.06, 1.0, 9.0), rot_z=sign * math.radians(45))

    # 7. 6 Torres de Iluminación con bancos LED emisivos
    towers = [
        (-48.0, 82.0, 0.45),
        (48.0, 82.0, -0.45),
        (-36.0, 22.0, 1.15),
        (36.0, 22.0, -1.15),
        (-28.0, -24.0, 2.2),
        (28.0, -24.0, -2.2),
    ]
    for idx, (tx, ty, rot) in enumerate(towers):
        add_box(f"LightMast_{idx}", m_steel, (tx, ty, 17.0), (1.0, 1.0, 34.0))
        add_box(f"LightHead_{idx}", m_steel, (tx, ty, 34.0), (7.5, 1.4, 3.2), rot_z=rot)
        add_box(f"LightEmissive_{idx}", m_light, (tx * 0.985, ty * 0.985, 33.8), (6.8, 0.4, 2.5), rot_z=rot)

    bpy.ops.export_scene.gltf(
        filepath=OUT_STADIUM_GLB,
        export_format="GLB",
        export_yup=True,
        export_normals=True,
    )
    print("STADIUM_GLB_OK:", OUT_STADIUM_GLB, os.path.getsize(OUT_STADIUM_GLB))


if __name__ == "__main__":
    build_baseball_player()
    build_lidom_stadium()
