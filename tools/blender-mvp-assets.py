import bpy
import bmesh
import math
import os
import shutil
from mathutils import Vector, Euler

APP_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_DIR = os.path.join(APP_DIR, "assets", "3d")
os.makedirs(OUT_DIR, exist_ok=True)

OUT_PLAYER_GLB = os.path.join(OUT_DIR, "baseball_player.glb")
OUT_STADIUM_GLB = os.path.join(OUT_DIR, "lidom_stadium.glb")


def make_mat(name, base_color, roughness=0.72, metallic=0.0, emission=None, emission_strength=1.0, alpha=1.0):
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


def add_lathe_segment(bm, uv_layer, deform_layer, rings_spec, bone_fn, mat_idx, segments=20, sx=1.0, sy=1.0, offset=(0.0, 0.0, 0.0), rot_x=0.0, rot_y=0.0):
    ox, oy, oz = offset
    rot_m = Euler((rot_x, rot_y, 0.0), "XYZ").to_matrix()
    rings = []
    n_rings = len(rings_spec)
    for ri, (r, z_local) in enumerate(rings_spec):
        v_coord = ri / max(1, n_rings - 1)
        if r <= 0.0005:
            p = rot_m @ Vector((0.0, 0.0, z_local)) + Vector((ox, oy, oz))
            v = bm.verts.new(p)
            for b_idx, w in bone_fn(p).items():
                v[deform_layer][b_idx] = w
            rings.append([(v, 0.5, v_coord)])
        else:
            ring = []
            for s in range(segments):
                ang = (2.0 * math.pi * s) / segments
                # Invertir U para que al mirar desde fuera (tanto pecho -Y como espalda +Y) el texto corra de izquierda a derecha
                u_coord = 1.0 - (s / segments)
                p = rot_m @ Vector((r * math.cos(ang) * sx, r * math.sin(ang) * sy, z_local)) + Vector((ox, oy, oz))
                v = bm.verts.new(p)
                for b_idx, w in bone_fn(p).items():
                    v[deform_layer][b_idx] = w
                ring.append((v, u_coord, v_coord))
            rings.append(ring)

    def make_face(v_uv_list):
        verts = [x[0] for x in v_uv_list]
        f = bm.faces.new(verts)
        f.material_index = mat_idx
        f.smooth = True
        for loop, (_, u, v_c) in zip(f.loops, v_uv_list):
            loop[uv_layer].uv = (u, v_c)

    for i in range(len(rings) - 1):
        r1, r2 = rings[i], rings[i + 1]
        if len(r1) == 1 and len(r2) > 1:
            c = r1[0]
            for s in range(segments):
                make_face([c, r2[(s + 1) % segments], r2[s]])
        elif len(r1) > 1 and len(r2) == 1:
            c = r2[0]
            for s in range(segments):
                make_face([r1[s], r1[(s + 1) % segments], c])
        elif len(r1) > 1 and len(r2) > 1:
            for s in range(segments):
                ns = (s + 1) % segments
                make_face([r1[s], r1[ns], r2[ns], r2[s]])


def world_bounds(obj, depsgraph):
    eval_obj = obj.evaluated_get(depsgraph)
    mesh = eval_obj.to_mesh()
    mat = eval_obj.matrix_world
    pts = [mat @ v.co for v in mesh.vertices]
    eval_obj.to_mesh_clear()
    xs = [p.x for p in pts]
    ys = [p.y for p in pts]
    zs = [p.z for p in pts]
    return {
        "min_x": min(xs), "max_x": max(xs),
        "min_y": min(ys), "max_y": max(ys),
        "min_z": min(zs), "max_z": max(zs),
        "avg_y": sum(ys) / len(ys), "avg_z": sum(zs) / len(zs),
    }


def build_watertight_baseball_player():
    bpy.ops.wm.read_factory_settings(use_empty=True)

    arm_data = bpy.data.armatures.new("PlayerArmature")
    arm_obj = bpy.data.objects.new("PlayerArmature", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    bones_def = {
        "Pelvis":      ((0.0, 0.0, 0.90),   (0.0, 0.0, 1.00),   None),
        "Spine":       ((0.0, 0.0, 1.00),   (0.0, 0.0, 1.22),   "Pelvis"),
        "Chest":       ((0.0, 0.0, 1.22),   (0.0, 0.0, 1.46),   "Spine"),
        "Neck":        ((0.0, 0.0, 1.46),   (0.0, 0.0, 1.54),   "Chest"),
        "Head":        ((0.0, 0.0, 1.54),   (0.0, 0.0, 1.76),   "Neck"),
        "UpperArm_L":  ((0.21, 0.0, 1.42),  (0.21, 0.0, 1.14),  "Chest"),
        "ForeArm_L":   ((0.21, 0.0, 1.14),  (0.21, 0.0, 0.88),  "UpperArm_L"),
        "Hand_L":      ((0.21, 0.0, 0.88),  (0.21, 0.0, 0.78),  "ForeArm_L"),
        "UpperArm_R":  ((-0.21, 0.0, 1.42), (-0.21, 0.0, 1.14), "Chest"),
        "ForeArm_R":   ((-0.21, 0.0, 1.14), (-0.21, 0.0, 0.88), "UpperArm_R"),
        "Hand_R":      ((-0.21, 0.0, 0.88), (-0.21, 0.0, 0.78), "ForeArm_R"),
        "Thigh_L":     ((0.105, 0.0, 0.90), (0.105, 0.0, 0.48), "Pelvis"),
        "Shin_L":      ((0.105, 0.0, 0.48), (0.105, 0.0, 0.09), "Thigh_L"),
        "Foot_L":      ((0.105, 0.0, 0.09), (0.105, -0.14, 0.03), "Shin_L"),
        "Thigh_R":     ((-0.105, 0.0, 0.90), (-0.105, 0.0, 0.48), "Pelvis"),
        "Shin_R":      ((-0.105, 0.0, 0.48), (-0.105, 0.0, 0.09), "Thigh_R"),
        "Foot_R":      ((-0.105, 0.0, 0.09), (-0.105, -0.14, 0.03), "Shin_R"),
    }
    eb = arm_data.edit_bones
    created_bones = {}
    for bname, (head, tail, parent) in bones_def.items():
        b = eb.new(bname)
        b.head = head
        b.tail = tail
        if parent:
            b.parent = created_bones[parent]
        created_bones[bname] = b

    bpy.ops.object.mode_set(mode="OBJECT")

    mesh = bpy.data.meshes.new("PlayerBody")
    body_obj = bpy.data.objects.new("PlayerBody", mesh)
    bpy.context.collection.objects.link(body_obj)
    body_obj.parent = arm_obj
    mod = body_obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj

    mats = {
        "Mat_Jersey":      make_mat("Mat_Jersey", (0.12, 0.30, 0.82), roughness=0.68),
        "Mat_Undersleeve": make_mat("Mat_Undersleeve", (0.07, 0.14, 0.36), roughness=0.62),
        "Mat_Belt":        make_mat("Mat_Belt", (0.07, 0.08, 0.10), roughness=0.35, metallic=0.15),
        "Mat_Pants":       make_mat("Mat_Pants", (0.93, 0.94, 0.96), roughness=0.72),
        "Mat_Socks":       make_mat("Mat_Socks", (0.09, 0.22, 0.62), roughness=0.70),
        "Mat_Cleats":      make_mat("Mat_Cleats", (0.05, 0.06, 0.08), roughness=0.38, metallic=0.1),
        "Mat_Skin":        make_mat("Mat_Skin", (0.60, 0.40, 0.27), roughness=0.58),
    }
    mat_idx = {}
    for i, (mn, m) in enumerate(mats.items()):
        mesh.materials.append(m)
        mat_idx[mn] = i

    vg_idx = {bname: body_obj.vertex_groups.new(name=bname).index for bname in bones_def.keys()}

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    deform_layer = bm.verts.layers.deform.verify()

    def w_torso(p):
        z = p.z
        if z < 1.00:
            t = max(0.0, min(1.0, (z - 0.92) / 0.08))
            return {vg_idx["Pelvis"]: 1.0 - t, vg_idx["Spine"]: t}
        if z < 1.22:
            t = max(0.0, min(1.0, (z - 1.16) / 0.06))
            return {vg_idx["Spine"]: 1.0 - t, vg_idx["Chest"]: t}
        return {vg_idx["Chest"]: 1.0}

    def w_head(p):
        if p.z < 1.54:
            t = max(0.0, min(1.0, (p.z - 1.46) / 0.08))
            return {vg_idx["Chest"]: 1.0 - t, vg_idx["Neck"]: t}
        if p.z < 1.58:
            t = max(0.0, min(1.0, (p.z - 1.54) / 0.04))
            return {vg_idx["Neck"]: 1.0 - t, vg_idx["Head"]: t}
        return {vg_idx["Head"]: 1.0}

    def w_arm(side):
        ua, fa, hd = vg_idx[f"UpperArm_{side}"], vg_idx[f"ForeArm_{side}"], vg_idx[f"Hand_{side}"]
        ch = vg_idx["Chest"]
        def fn(p):
            z = p.z
            if z > 1.37:
                t = max(0.0, min(1.0, (1.43 - z) / 0.06))
                return {ch: 1.0 - t, ua: t}
            if z > 1.17:
                return {ua: 1.0}
            if z > 1.11:
                t = (1.17 - z) / 0.06
                return {ua: 1.0 - t, fa: t}
            if z > 0.90:
                return {fa: 1.0}
            if z > 0.86:
                t = (0.90 - z) / 0.04
                return {fa: 1.0 - t, hd: t}
            return {hd: 1.0}
        return fn

    def w_leg(side):
        th, sh, ft, pv = vg_idx[f"Thigh_{side}"], vg_idx[f"Shin_{side}"], vg_idx[f"Foot_{side}"], vg_idx["Pelvis"]
        def fn(p):
            z = p.z
            if z > 0.86:
                t = max(0.0, min(1.0, (0.92 - z) / 0.06))
                return {pv: 1.0 - t, th: t}
            if z > 0.51:
                return {th: 1.0}
            if z > 0.45:
                t = (0.51 - z) / 0.06
                return {th: 1.0 - t, sh: t}
            if z > 0.12:
                return {sh: 1.0}
            if z > 0.07:
                t = (0.12 - z) / 0.05
                return {sh: 1.0 - t, ft: t}
            return {ft: 1.0}
        return fn

    add_lathe_segment(bm, uv_layer, deform_layer,
        [(0.0, 0.82), (0.16, 0.84), (0.175, 0.91), (0.0, 0.93)],
        lambda p: {vg_idx["Pelvis"]: 1.0}, mat_idx["Mat_Pants"], segments=20, sx=1.12, sy=0.76)

    add_lathe_segment(bm, uv_layer, deform_layer,
        [(0.172, 0.905), (0.176, 0.93), (0.172, 0.955)],
        w_torso, mat_idx["Mat_Belt"], segments=20, sx=1.12, sy=0.76)

    add_lathe_segment(bm, uv_layer, deform_layer,
        [(0.0, 0.94), (0.168, 0.95), (0.162, 1.08), (0.195, 1.25), (0.215, 1.39), (0.175, 1.46), (0.07, 1.48), (0.0, 1.485)],
        w_torso, mat_idx["Mat_Jersey"], segments=24, sx=1.14, sy=0.74)

    add_lathe_segment(bm, uv_layer, deform_layer,
        [(0.0, 1.46), (0.058, 1.47), (0.054, 1.54), (0.095, 1.59), (0.106, 1.66), (0.098, 1.73), (0.060, 1.77), (0.0, 1.78)],
        w_head, mat_idx["Mat_Skin"], segments=22, sx=0.92, sy=1.04)

    for side, sx_pos in [("L", 0.21), ("R", -0.21)]:
        wfn = w_arm(side)
        add_lathe_segment(bm, uv_layer, deform_layer,
            [(0.0, 1.45), (0.068, 1.42), (0.065, 1.34), (0.060, 1.26), (0.0, 1.25)],
            wfn, mat_idx["Mat_Jersey"], segments=16, offset=(sx_pos, 0.0, 0.0))
        add_lathe_segment(bm, uv_layer, deform_layer,
            [(0.0, 1.28), (0.052, 1.26), (0.048, 1.14), (0.044, 1.00), (0.036, 0.89), (0.0, 0.88)],
            wfn, mat_idx["Mat_Undersleeve"], segments=14, offset=(sx_pos, 0.0, 0.0))
        add_lathe_segment(bm, uv_layer, deform_layer,
            [(0.0, 0.89), (0.034, 0.86), (0.036, 0.81), (0.022, 0.77), (0.0, 0.76)],
            wfn, mat_idx["Mat_Skin"], segments=12, sx=0.75, sy=1.1, offset=(sx_pos, 0.0, 0.0))

    for side, sx_pos in [("L", 0.105), ("R", -0.105)]:
        wfn = w_leg(side)
        add_lathe_segment(bm, uv_layer, deform_layer,
            [(0.0, 0.92), (0.095, 0.88), (0.084, 0.68), (0.068, 0.48), (0.066, 0.32), (0.052, 0.25), (0.0, 0.24)],
            wfn, mat_idx["Mat_Pants"], segments=16, offset=(sx_pos, 0.0, 0.0))
        add_lathe_segment(bm, uv_layer, deform_layer,
            [(0.0, 0.27), (0.054, 0.25), (0.046, 0.12), (0.0, 0.09)],
            wfn, mat_idx["Mat_Socks"], segments=14, offset=(sx_pos, 0.0, 0.0))
        add_lathe_segment(bm, uv_layer, deform_layer,
            [(0.0, 0.0), (0.056, 0.02), (0.058, 0.13), (0.048, 0.24), (0.0, 0.26)],
            wfn, mat_idx["Mat_Cleats"], segments=14, sx=0.95, sy=1.1, offset=(sx_pos, 0.04, 0.045), rot_x=-math.pi * 0.5)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    def make_gear(name, bone_name, mats_dict, build_fn):
        gmesh = bpy.data.meshes.new(name)
        gobj = bpy.data.objects.new(name, gmesh)
        bpy.context.collection.objects.link(gobj)
        gobj.parent = arm_obj
        gobj.parent_type = "BONE"
        gobj.parent_bone = bone_name
        bone_len = (arm_data.bones[bone_name].tail_local - arm_data.bones[bone_name].head_local).length
        gobj.location = (0.0, -bone_len, 0.0)
        for m in mats_dict.values():
            gmesh.materials.append(m)
        gbm = bmesh.new()
        guv = gbm.loops.layers.uv.verify()
        gdef = gbm.verts.layers.deform.verify()
        build_fn(gbm, guv, gdef)
        bmesh.ops.recalc_face_normals(gbm, faces=gbm.faces)
        gbm.to_mesh(gmesh)
        gbm.free()
        return gobj

    m_cap = make_mat("Mat_Cap", (0.08, 0.20, 0.58), roughness=0.45)
    m_helmet = make_mat("Mat_Helmet", (0.10, 0.25, 0.72), roughness=0.18)
    m_cage = make_mat("Mat_MaskCage", (0.06, 0.07, 0.09), roughness=0.35, metallic=0.75)
    m_leather = make_mat("Mat_Leather", (0.55, 0.28, 0.10), roughness=0.52)
    m_mitt = make_mat("Mat_Mitt", (0.72, 0.44, 0.16), roughness=0.55)
    m_wood = make_mat("Mat_Wood", (0.78, 0.56, 0.28), roughness=0.42)

    # En Head y Chest, bone +Z apunta hacia -Y mundo (FRENTE del jugador).
    def build_cap(gbm, guv, gdef):
        add_lathe_segment(gbm, guv, gdef,
            [(0.0, 0.13), (0.106, 0.135), (0.108, 0.18), (0.090, 0.225), (0.0, 0.245)],
            lambda p: {}, 0, segments=18, sx=0.95, sy=1.06, rot_x=-math.pi * 0.5)
        add_lathe_segment(gbm, guv, gdef,
            [(0.0, 0.0), (0.088, 0.025), (0.072, 0.11), (0.0, 0.125)],
            lambda p: {}, 0, segments=14, sx=1.05, sy=0.14, offset=(0.0, 0.145, 0.075), rot_x=0.14)
    cap_obj = make_gear("Gear_Cap", "Head", {"c": m_cap}, build_cap)

    def build_helmet(gbm, guv, gdef):
        add_lathe_segment(gbm, guv, gdef,
            [(0.0, 0.12), (0.114, 0.125), (0.116, 0.185), (0.096, 0.235), (0.0, 0.255)],
            lambda p: {}, 0, segments=20, sx=0.98, sy=1.10, rot_x=-math.pi * 0.5)
        add_lathe_segment(gbm, guv, gdef,
            [(0.0, 0.0), (0.086, 0.025), (0.070, 0.105), (0.0, 0.118)],
            lambda p: {}, 0, segments=14, sx=1.05, sy=0.14, offset=(0.0, 0.142, 0.080), rot_x=0.12)
    make_gear("Gear_Helmet", "Head", {"h": m_helmet}, build_helmet)

    def build_catcher_mask(gbm, guv, gdef):
        add_lathe_segment(gbm, guv, gdef,
            [(0.0, 0.11), (0.116, 0.12), (0.118, 0.185), (0.098, 0.238), (0.0, 0.258)],
            lambda p: {}, 0, segments=18, sx=0.98, sy=1.12, rot_x=-math.pi * 0.5)
        add_lathe_segment(gbm, guv, gdef,
            [(0.0, 0.0), (0.09, 0.03), (0.095, 0.10), (0.08, 0.16), (0.0, 0.18)],
            lambda p: {}, 1, segments=12, sx=0.95, sy=0.55, offset=(0.0, 0.085, 0.108), rot_x=-math.pi * 0.5)
    make_gear("Gear_CatcherMask", "Head", {"h": m_helmet, "c": m_cage}, build_catcher_mask)

    def build_chest_prot(gbm, guv, gdef):
        add_lathe_segment(gbm, guv, gdef,
            [(0.0, -0.02), (0.16, 0.02), (0.18, 0.14), (0.17, 0.24), (0.0, 0.26)],
            lambda p: {}, 0, segments=14, sx=1.05, sy=0.34, offset=(0.0, 0.02, 0.135), rot_x=-math.pi * 0.5)
    chest_prot_obj = make_gear("Gear_ChestProtector", "Chest", {"c": m_cap}, build_chest_prot)

    def build_shin_guard(gbm, guv, gdef):
        add_lathe_segment(gbm, guv, gdef,
            [(0.0, 0.04), (0.056, 0.07), (0.068, 0.21), (0.074, 0.36), (0.054, 0.42), (0.0, 0.43)],
            lambda p: {}, 0, segments=14, sx=0.88, sy=0.55, offset=(0.0, 0.0, 0.045), rot_x=-math.pi * 0.5)
    make_gear("Gear_ShinGuard_L", "Shin_L", {"c": m_cap}, build_shin_guard)
    make_gear("Gear_ShinGuard_R", "Shin_R", {"c": m_cap}, build_shin_guard)

    def build_glove(gbm, guv, gdef):
        add_lathe_segment(gbm, guv, gdef,
            [(0.0, 0.0), (0.075, 0.03), (0.088, 0.09), (0.068, 0.15), (0.0, 0.17)],
            lambda p: {}, 0, segments=14, sx=0.95, sy=0.58, offset=(0.0, 0.05, 0.0), rot_x=-math.pi * 0.5)
    make_gear("Gear_Glove", "Hand_L", {"l": m_leather}, build_glove)

    def build_mitt(gbm, guv, gdef):
        add_lathe_segment(gbm, guv, gdef,
            [(0.0, 0.0), (0.105, 0.04), (0.125, 0.11), (0.098, 0.18), (0.0, 0.21)],
            lambda p: {}, 0, segments=16, sx=1.05, sy=0.52, offset=(0.0, 0.04, 0.0), rot_x=-math.pi * 0.5)
    make_gear("Gear_Mitt", "Hand_L", {"m": m_mitt}, build_mitt)

    # Bate alineado al eje local +Y de la mano (de perilla z_local=0 hacia barril z_local=0.86)
    def build_bat(gbm, guv, gdef):
        add_lathe_segment(gbm, guv, gdef,
            [(0.0, 0.0), (0.022, 0.01), (0.014, 0.04), (0.015, 0.28), (0.026, 0.56), (0.033, 0.80), (0.030, 0.855), (0.0, 0.86)],
            lambda p: {}, 0, segments=16, offset=(0.0, 0.04, 0.0), rot_x=-math.pi * 0.5)
    bat_r_obj = make_gear("Gear_Bat", "Hand_R", {"w": m_wood}, build_bat)
    bat_l_obj = make_gear("Gear_Bat_L", "Hand_L", {"w": m_wood}, build_bat)

    # 4. Clips de animación en Pose Mode -> NLA Tracks
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    arm_obj.animation_data_create()
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"

    def clear_pose():
        for pb in arm_obj.pose.bones:
            pb.location = (0.0, 0.0, 0.0)
            pb.rotation_euler = (0.0, 0.0, 0.0)

    def set_bone(bname, rot=(0.0, 0.0, 0.0), loc=None):
        pb = arm_obj.pose.bones[bname]
        pb.rotation_euler = rot
        if loc is not None:
            pb.location = loc

    def key_all(frame):
        for pb in arm_obj.pose.bones:
            pb.keyframe_insert(data_path="rotation_euler", frame=frame)
            pb.keyframe_insert(data_path="location", frame=frame)

    def bake_clip(name, frame_poses, end_frame):
        act = bpy.data.actions.new(name=name)
        arm_obj.animation_data.action = act
        for f, fn in frame_poses:
            clear_pose()
            fn()
            key_all(f)
        track = arm_obj.animation_data.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, 1, act)
        strip.frame_end = end_frame
        arm_obj.animation_data.action = None
        return act

    # 1. Idle
    bake_clip("Idle", [
        (1,  lambda: (set_bone("Spine", (0.04, 0, 0)), set_bone("UpperArm_L", (0.08, 0, -0.10)), set_bone("UpperArm_R", (0.08, 0, 0.10)), set_bone("ForeArm_L", (-0.22, 0, 0)), set_bone("ForeArm_R", (-0.22, 0, 0)))),
        (13, lambda: (set_bone("Spine", (0.06, 0, 0)), set_bone("UpperArm_L", (0.10, 0, -0.12)), set_bone("UpperArm_R", (0.10, 0, 0.12)), set_bone("ForeArm_L", (-0.26, 0, 0)), set_bone("ForeArm_R", (-0.26, 0, 0)))),
        (25, lambda: (set_bone("Spine", (0.04, 0, 0)), set_bone("UpperArm_L", (0.08, 0, -0.10)), set_bone("UpperArm_R", (0.08, 0, 0.10)), set_bone("ForeArm_L", (-0.22, 0, 0)), set_bone("ForeArm_R", (-0.22, 0, 0)))),
    ], 25)

    # 2. FielderReady
    def pose_fielder_ready(bob=0.0):
        set_bone("Pelvis", (0.0, 0, 0), (0, -0.12 + bob, 0))
        set_bone("Spine", (0.28, 0, 0))
        set_bone("Head", (-0.20, 0, 0))
        set_bone("Thigh_L", (-0.55, 0, 0.14)); set_bone("Shin_L", (0.85, 0, 0)); set_bone("Foot_L", (-0.30, 0, 0))
        set_bone("Thigh_R", (-0.55, 0, -0.14)); set_bone("Shin_R", (0.85, 0, 0)); set_bone("Foot_R", (-0.30, 0, 0))
        set_bone("UpperArm_L", (-0.55, 0, -0.22)); set_bone("ForeArm_L", (-0.75, 0, 0))
        set_bone("UpperArm_R", (-0.55, 0, 0.22)); set_bone("ForeArm_R", (-0.75, 0, 0))

    bake_clip("FielderReady", [(1, lambda: pose_fielder_ready(0.0)), (13, lambda: pose_fielder_ready(-0.02)), (25, lambda: pose_fielder_ready(0.0))], 25)

    # 3. Run
    def pose_run(p):
        set_bone("Pelvis", (0.0, 0, 0), (0, -0.06 + abs(p) * 0.03, 0))
        set_bone("Spine", (0.22, -0.12 * p, 0)); set_bone("Head", (-0.16, 0.10 * p, 0))
        set_bone("Thigh_L", (-0.85 * p if p > 0 else 0.55 * (-p), 0, 0)); set_bone("Shin_L", (0.35 if p > 0 else 1.25, 0, 0))
        set_bone("Thigh_R", (-0.85 * (-p) if p < 0 else 0.55 * p, 0, 0)); set_bone("Shin_R", (0.35 if p < 0 else 1.25, 0, 0))
        set_bone("UpperArm_L", (0.75 * p, 0, -0.12)); set_bone("ForeArm_L", (-1.15, 0, 0))
        set_bone("UpperArm_R", (-0.75 * p, 0, 0.12)); set_bone("ForeArm_R", (-1.15, 0, 0))

    bake_clip("Run", [(1, lambda: pose_run(1.0)), (6, lambda: pose_run(0.0)), (11, lambda: pose_run(-1.0)), (16, lambda: pose_run(0.0)), (21, lambda: pose_run(1.0))], 21)

    # 4. PitchDelivery
    bake_clip("PitchDelivery", [
        (1,  lambda: (set_bone("Spine", (0.08, 0, 0)), set_bone("UpperArm_L", (-0.75, 0.25, -0.15)), set_bone("ForeArm_L", (-1.1, 0, 0)), set_bone("UpperArm_R", (-0.75, -0.25, 0.15)), set_bone("ForeArm_R", (-1.1, 0, 0)))),
        (12, lambda: (set_bone("Pelvis", (0.0, 0.45, 0)), set_bone("Spine", (0.06, 0.45, -0.08)), set_bone("Thigh_L", (-1.45, 0, 0.1)), set_bone("Shin_L", (1.65, 0, 0)), set_bone("UpperArm_R", (0.45, 0, 0.55)), set_bone("ForeArm_R", (-1.1, 0, 0)), set_bone("UpperArm_L", (-0.75, 0, -0.2)))),
        (20, lambda: (set_bone("Pelvis", (0.0, 0.10, 0), (0, -0.18, 0)), set_bone("Spine", (0.20, -0.15, 0)), set_bone("Thigh_L", (-0.65, 0, 0)), set_bone("Shin_L", (0.75, 0, 0)), set_bone("Thigh_R", (0.55, 0, 0)), set_bone("UpperArm_R", (1.35, 0, 0.95)), set_bone("ForeArm_R", (-0.95, 0, 0)), set_bone("UpperArm_L", (-0.95, 0, -0.25)))),
        (26, lambda: (set_bone("Pelvis", (0.0, -0.25, 0), (0, -0.22, 0)), set_bone("Spine", (0.45, -0.45, 0)), set_bone("Thigh_L", (-0.75, 0, 0)), set_bone("Shin_L", (0.85, 0, 0)), set_bone("Thigh_R", (0.65, 0, 0)), set_bone("UpperArm_R", (-1.65, -0.35, 0.25)), set_bone("ForeArm_R", (-0.30, 0, 0)), set_bone("UpperArm_L", (0.25, 0, -0.35)))),
        (36, lambda: (set_bone("Pelvis", (0.0, -0.15, 0), (0, -0.10, 0)), set_bone("Spine", (0.35, -0.30, 0)), set_bone("Thigh_L", (-0.45, 0, 0.12)), set_bone("Shin_L", (0.65, 0, 0)), set_bone("Thigh_R", (-0.25, 0, -0.12)), set_bone("Shin_R", (0.55, 0, 0)), set_bone("UpperArm_R", (-0.65, 0.45, 0.2)), set_bone("ForeArm_R", (-0.75, 0, 0)))),
    ], 36)

    # 4b. PitchStretch (Set rápido con corredores en base)
    bake_clip("PitchStretch", [
        (1,  lambda: (set_bone("Pelvis", (0.0, 0.35, 0)), set_bone("Spine", (0.05, 0.30, 0)), set_bone("Head", (0.0, -0.55, 0)), set_bone("UpperArm_L", (-0.80, 0.25, -0.15)), set_bone("ForeArm_L", (-1.15, 0, 0)), set_bone("UpperArm_R", (-0.80, -0.25, 0.15)), set_bone("ForeArm_R", (-1.15, 0, 0)))),
        (9,  lambda: (set_bone("Pelvis", (0.0, 0.38, 0), (0, -0.05, 0)), set_bone("Spine", (0.06, 0.35, -0.04)), set_bone("Thigh_L", (-0.75, 0, 0.08)), set_bone("Shin_L", (0.95, 0, 0)), set_bone("UpperArm_R", (0.55, 0, 0.65)), set_bone("ForeArm_R", (-1.05, 0, 0)), set_bone("UpperArm_L", (-0.75, 0, -0.22)))),
        (17, lambda: (set_bone("Pelvis", (0.0, 0.05, 0), (0, -0.18, 0)), set_bone("Spine", (0.22, -0.18, 0)), set_bone("Thigh_L", (-0.65, 0, 0)), set_bone("Shin_L", (0.75, 0, 0)), set_bone("Thigh_R", (0.55, 0, 0)), set_bone("UpperArm_R", (1.35, 0, 0.95)), set_bone("ForeArm_R", (-0.90, 0, 0)), set_bone("UpperArm_L", (-0.95, 0, -0.25)))),
        (23, lambda: (set_bone("Pelvis", (0.0, -0.28, 0), (0, -0.22, 0)), set_bone("Spine", (0.45, -0.45, 0)), set_bone("Thigh_L", (-0.75, 0, 0)), set_bone("Shin_L", (0.85, 0, 0)), set_bone("Thigh_R", (0.65, 0, 0)), set_bone("UpperArm_R", (-1.65, -0.35, 0.25)), set_bone("ForeArm_R", (-0.30, 0, 0)), set_bone("UpperArm_L", (0.25, 0, -0.35)))),
        (32, lambda: (set_bone("Pelvis", (0.0, -0.12, 0), (0, -0.10, 0)), set_bone("Spine", (0.32, -0.25, 0)), set_bone("Thigh_L", (-0.45, 0, 0.12)), set_bone("Shin_L", (0.65, 0, 0)), set_bone("Thigh_R", (-0.25, 0, -0.12)), set_bone("Shin_R", (0.55, 0, 0)), set_bone("UpperArm_R", (-0.65, 0.45, 0.2)), set_bone("ForeArm_R", (-0.75, 0, 0)))),
    ], 32)

    # 4c. PitchSidearm (Mecánica lateral / submarino)
    bake_clip("PitchSidearm", [
        (1,  lambda: (set_bone("Spine", (0.10, 0, 0)), set_bone("UpperArm_L", (-0.75, 0.25, -0.15)), set_bone("ForeArm_L", (-1.1, 0, 0)), set_bone("UpperArm_R", (-0.75, -0.25, 0.15)), set_bone("ForeArm_R", (-1.1, 0, 0)))),
        (11, lambda: (set_bone("Pelvis", (0.0, 0.48, 0), (0, -0.08, 0)), set_bone("Spine", (0.16, 0.45, 0.18)), set_bone("Thigh_L", (-1.25, 0, 0.12)), set_bone("Shin_L", (1.45, 0, 0)), set_bone("UpperArm_R", (0.35, 0, 1.15)), set_bone("ForeArm_R", (-0.65, 0, 0)), set_bone("UpperArm_L", (-0.70, 0, -0.25)))),
        (19, lambda: (set_bone("Pelvis", (0.0, 0.08, 0), (0, -0.28, 0)), set_bone("Spine", (0.48, -0.12, 0.42)), set_bone("Thigh_L", (-0.82, 0, 0)), set_bone("Shin_L", (0.95, 0, 0)), set_bone("Thigh_R", (0.60, 0, 0)), set_bone("UpperArm_R", (0.45, 0.25, 1.48)), set_bone("ForeArm_R", (-0.35, 0, 0)), set_bone("UpperArm_L", (-0.85, 0, -0.35)))),
        (25, lambda: (set_bone("Pelvis", (0.0, -0.32, 0), (0, -0.26, 0)), set_bone("Spine", (0.55, -0.52, 0.22)), set_bone("Thigh_L", (-0.80, 0, 0)), set_bone("Shin_L", (0.90, 0, 0)), set_bone("Thigh_R", (0.65, 0, 0)), set_bone("UpperArm_R", (-1.35, -0.65, 0.95)), set_bone("ForeArm_R", (-0.25, 0, 0)), set_bone("UpperArm_L", (0.30, 0, -0.40)))),
        (34, lambda: (set_bone("Pelvis", (0.0, -0.15, 0), (0, -0.12, 0)), set_bone("Spine", (0.35, -0.30, 0)), set_bone("Thigh_L", (-0.45, 0, 0.12)), set_bone("Shin_L", (0.65, 0, 0)), set_bone("UpperArm_R", (-0.55, 0.40, 0.25)), set_bone("ForeArm_R", (-0.70, 0, 0)))),
    ], 34)

    # 5. BatStance (Derecho: barril ARRIBA sobre el hombro derecho, mirando hacia +X al pitcher)
    def pose_bat_stance(waggle=0.0):
        set_bone("Pelvis", (0.0, 0.0, 0.0), (0, -0.07, 0))
        set_bone("Spine", (0.14, -0.18, 0.0)); set_bone("Head", (0.0, 0.85, 0.0))
        set_bone("Thigh_L", (-0.22, 0, 0.18)); set_bone("Shin_L", (0.36, 0, 0))
        set_bone("Thigh_R", (-0.22, 0, -0.18)); set_bone("Shin_R", (0.36, 0, 0))
        set_bone("UpperArm_R", (-1.15 + waggle, -0.18, 0.35))
        set_bone("ForeArm_R", (-1.65, 0, 0))
        set_bone("Hand_R", (-0.25 + waggle * 0.5, 0, -0.22))
        set_bone("UpperArm_L", (-1.05 + waggle, 0.50, -0.25))
        set_bone("ForeArm_L", (-1.45, 0, 0))

    act_bat_r = bake_clip("BatStance", [(1, lambda: pose_bat_stance(0.0)), (13, lambda: pose_bat_stance(0.08)), (25, lambda: pose_bat_stance(0.0))], 25)

    # 6. BatSwing (Derecho: swing horizontal cruzando el plato frente a -Y)
    act_swing_r = bake_clip("BatSwing", [
        (1,  lambda: pose_bat_stance(0.0)),
        (6,  lambda: (set_bone("Pelvis", (0, 0.35, 0), (0, -0.10, 0)), set_bone("Spine", (0.16, 0.45, 0)), set_bone("Head", (0, 0.25, 0)), set_bone("Thigh_L", (-0.35, 0, 0.22)), set_bone("Shin_L", (0.45, 0, 0)), set_bone("UpperArm_R", (-1.45, 0.20, 0.20)), set_bone("ForeArm_R", (-0.25, 0, 0)), set_bone("Hand_R", (-0.85, 0, 0.15)), set_bone("UpperArm_L", (-1.35, -0.25, -0.35)), set_bone("ForeArm_L", (-0.45, 0, 0)))),
        (11, lambda: (set_bone("Pelvis", (0, 0.75, 0), (0, -0.10, 0)), set_bone("Spine", (0.18, 0.90, 0)), set_bone("Head", (0, 0.10, 0)), set_bone("Thigh_L", (-0.35, 0, 0.20)), set_bone("Shin_L", (0.45, 0, 0)), set_bone("UpperArm_R", (-1.45, 0.85, 0.25)), set_bone("ForeArm_R", (-0.45, 0, 0)), set_bone("Hand_R", (-0.55, 0, 0.45)), set_bone("UpperArm_L", (-1.25, -0.75, -0.55)), set_bone("ForeArm_L", (-1.05, 0, 0)))),
        (18, lambda: pose_bat_stance(0.0)),
    ], 18)

    # 7. BatStance_L & BatSwing_L (Zurdo sin scale.x = -1, mirando hacia -X al pitcher)
    def pose_bat_stance_l(waggle=0.0):
        set_bone("Pelvis", (0.0, 0.0, 0.0), (0, -0.07, 0))
        set_bone("Spine", (0.14, 0.18, 0.0)); set_bone("Head", (0.0, -0.85, 0.0))
        set_bone("Thigh_L", (-0.22, 0, 0.18)); set_bone("Shin_L", (0.36, 0, 0))
        set_bone("Thigh_R", (-0.22, 0, -0.18)); set_bone("Shin_R", (0.36, 0, 0))
        set_bone("UpperArm_L", (-1.15 + waggle, 0.18, -0.35))
        set_bone("ForeArm_L", (-1.65, 0, 0))
        set_bone("Hand_L", (-0.25 + waggle * 0.5, 0, 0.22))
        set_bone("UpperArm_R", (-1.05 + waggle, -0.50, 0.25))
        set_bone("ForeArm_R", (-1.45, 0, 0))

    act_bat_l = bake_clip("BatStance_L", [(1, lambda: pose_bat_stance_l(0.0)), (13, lambda: pose_bat_stance_l(0.08)), (25, lambda: pose_bat_stance_l(0.0))], 25)

    bake_clip("BatSwing_L", [
        (1,  lambda: pose_bat_stance_l(0.0)),
        (6,  lambda: (set_bone("Pelvis", (0, -0.35, 0), (0, -0.10, 0)), set_bone("Spine", (0.16, -0.45, 0)), set_bone("Head", (0, -0.25, 0)), set_bone("Thigh_R", (-0.35, 0, -0.22)), set_bone("Shin_R", (0.45, 0, 0)), set_bone("UpperArm_L", (-1.45, -0.20, -0.20)), set_bone("ForeArm_L", (-0.25, 0, 0)), set_bone("Hand_L", (-0.85, 0, -0.15)), set_bone("UpperArm_R", (-1.35, 0.25, 0.35)), set_bone("ForeArm_R", (-0.45, 0, 0)))),
        (11, lambda: (set_bone("Pelvis", (0, -0.75, 0), (0, -0.10, 0)), set_bone("Spine", (0.18, -0.90, 0)), set_bone("Head", (0, -0.10, 0)), set_bone("Thigh_R", (-0.35, 0, -0.20)), set_bone("Shin_R", (0.45, 0, 0)), set_bone("UpperArm_L", (-1.45, -0.85, -0.25)), set_bone("ForeArm_L", (-0.45, 0, 0)), set_bone("Hand_L", (-0.55, 0, -0.45)), set_bone("UpperArm_R", (-1.25, 0.75, 0.55)), set_bone("ForeArm_R", (-1.05, 0, 0)))),
        (18, lambda: pose_bat_stance_l(0.0)),
    ], 18)

    # 7b. Swings Variados: Swing Fallido con Desequilibrio y Swing de Bate Roto (R y L)
    bake_clip("BatSwingMiss", [
        (1,  lambda: pose_bat_stance(0.0)),
        (6,  lambda: (set_bone("Pelvis", (0.12, 0.45, 0), (0, -0.16, 0)), set_bone("Spine", (0.32, 0.55, 0.14)), set_bone("Head", (0.18, 0.15, 0)), set_bone("Thigh_L", (-0.55, 0, 0.28)), set_bone("Shin_L", (0.72, 0, 0)), set_bone("UpperArm_R", (-1.35, 0.30, 0.20)), set_bone("ForeArm_R", (-0.20, 0, 0)), set_bone("Hand_R", (-0.95, 0, 0.20)), set_bone("UpperArm_L", (-1.25, -0.30, -0.35)), set_bone("ForeArm_L", (-0.40, 0, 0)))),
        (13, lambda: (set_bone("Pelvis", (0.18, 1.05, 0), (0, -0.22, 0)), set_bone("Spine", (0.38, 1.15, 0.22)), set_bone("Head", (0.22, -0.20, 0)), set_bone("Thigh_L", (-0.65, 0, 0.25)), set_bone("Shin_L", (0.85, 0, 0)), set_bone("Thigh_R", (0.35, 0.25, -0.25)), set_bone("UpperArm_R", (-1.30, 1.05, 0.30)), set_bone("ForeArm_R", (-0.65, 0, 0)), set_bone("Hand_R", (-0.45, 0, 0.55)), set_bone("UpperArm_L", (-1.10, -0.95, -0.60)), set_bone("ForeArm_L", (-1.15, 0, 0)))),
        (22, lambda: (set_bone("Pelvis", (0.10, 0.55, 0), (0, -0.14, 0)), set_bone("Spine", (0.25, 0.55, 0.10)), set_bone("UpperArm_R", (-0.95, 0.45, 0.25)), set_bone("ForeArm_R", (-0.85, 0, 0)), set_bone("UpperArm_L", (-0.85, -0.35, -0.35)), set_bone("ForeArm_L", (-0.95, 0, 0)))),
    ], 22)

    bake_clip("BatSwingMiss_L", [
        (1,  lambda: pose_bat_stance_l(0.0)),
        (6,  lambda: (set_bone("Pelvis", (0.12, -0.45, 0), (0, -0.16, 0)), set_bone("Spine", (0.32, -0.55, -0.14)), set_bone("Head", (0.18, -0.15, 0)), set_bone("Thigh_R", (-0.55, 0, -0.28)), set_bone("Shin_R", (0.72, 0, 0)), set_bone("UpperArm_L", (-1.35, -0.30, -0.20)), set_bone("ForeArm_L", (-0.20, 0, 0)), set_bone("Hand_L", (-0.95, 0, -0.20)), set_bone("UpperArm_R", (-1.25, 0.30, 0.35)), set_bone("ForeArm_R", (-0.40, 0, 0)))),
        (13, lambda: (set_bone("Pelvis", (0.18, -1.05, 0), (0, -0.22, 0)), set_bone("Spine", (0.38, -1.15, -0.22)), set_bone("Head", (0.22, 0.20, 0)), set_bone("Thigh_R", (-0.65, 0, -0.25)), set_bone("Shin_R", (0.85, 0, 0)), set_bone("Thigh_L", (0.35, -0.25, 0.25)), set_bone("UpperArm_L", (-1.30, -1.05, -0.30)), set_bone("ForeArm_L", (-0.65, 0, 0)), set_bone("Hand_L", (-0.45, 0, -0.55)), set_bone("UpperArm_R", (-1.10, 0.95, 0.60)), set_bone("ForeArm_R", (-1.15, 0, 0)))),
        (22, lambda: (set_bone("Pelvis", (0.10, -0.55, 0), (0, -0.14, 0)), set_bone("Spine", (0.25, -0.55, -0.10)), set_bone("UpperArm_L", (-0.95, -0.45, -0.25)), set_bone("ForeArm_L", (-0.85, 0, 0)), set_bone("UpperArm_R", (-0.85, 0.35, 0.35)), set_bone("ForeArm_R", (-0.95, 0, 0)))),
    ], 22)

    bake_clip("BatSwingBroken", [
        (1,  lambda: pose_bat_stance(0.0)),
        (5,  lambda: (set_bone("Pelvis", (0, 0.28, 0), (0, -0.09, 0)), set_bone("Spine", (0.12, 0.32, -0.10)), set_bone("UpperArm_R", (-1.15, -0.10, 0.12)), set_bone("ForeArm_R", (-0.95, 0, 0)), set_bone("Hand_R", (-0.65, 0, 0.10)), set_bone("UpperArm_L", (-1.10, 0.15, -0.15)), set_bone("ForeArm_L", (-1.05, 0, 0)))),
        (9,  lambda: (set_bone("Pelvis", (-0.08, 0.42, 0), (0, -0.11, 0)), set_bone("Spine", (-0.05, 0.48, -0.15)), set_bone("UpperArm_R", (-1.05, 0.35, 0.25)), set_bone("ForeArm_R", (-1.15, 0, 0)), set_bone("UpperArm_L", (-0.95, -0.25, -0.35)), set_bone("ForeArm_L", (-1.20, 0, 0)))),
        (16, lambda: pose_bat_stance(0.0)),
    ], 16)

    bake_clip("BatSwingBroken_L", [
        (1,  lambda: pose_bat_stance_l(0.0)),
        (5,  lambda: (set_bone("Pelvis", (0, -0.28, 0), (0, -0.09, 0)), set_bone("Spine", (0.12, -0.32, 0.10)), set_bone("UpperArm_L", (-1.15, 0.10, -0.12)), set_bone("ForeArm_L", (-0.95, 0, 0)), set_bone("Hand_L", (-0.65, 0, -0.10)), set_bone("UpperArm_R", (-1.10, -0.15, 0.15)), set_bone("ForeArm_R", (-1.05, 0, 0)))),
        (9,  lambda: (set_bone("Pelvis", (-0.08, -0.42, 0), (0, -0.11, 0)), set_bone("Spine", (-0.05, -0.48, 0.15)), set_bone("UpperArm_L", (-1.05, -0.35, -0.25)), set_bone("ForeArm_L", (-1.15, 0, 0)), set_bone("UpperArm_R", (-0.95, 0.25, 0.35)), set_bone("ForeArm_R", (-1.20, 0, 0)))),
        (16, lambda: pose_bat_stance_l(0.0)),
    ], 16)

    # 8. BatterBunt & BatterBunt_L
    def pose_bunt(left=False):
        sgn = -1.0 if left else 1.0
        set_bone("Pelvis", (0, 0.45 * sgn, 0), (0, -0.14, 0))
        set_bone("Spine", (0.28, 0.30 * sgn, 0)); set_bone("Head", (-0.15, -0.35 * sgn, 0))
        set_bone("Thigh_L", (-0.45, 0, 0.18)); set_bone("Shin_L", (0.65, 0, 0))
        set_bone("Thigh_R", (-0.45, 0, -0.18)); set_bone("Shin_R", (0.65, 0, 0))
        if not left:
            set_bone("UpperArm_R", (-1.35, 0.25, 0.25)); set_bone("ForeArm_R", (-0.45, 0, 0)); set_bone("Hand_R", (0.0, 0, 1.15))
            set_bone("UpperArm_L", (-1.15, -0.25, -0.25)); set_bone("ForeArm_L", (-0.65, 0, 0))
        else:
            set_bone("UpperArm_L", (-1.35, -0.25, -0.25)); set_bone("ForeArm_L", (-0.45, 0, 0)); set_bone("Hand_L", (0.0, 0, -1.15))
            set_bone("UpperArm_R", (-1.15, 0.25, 0.25)); set_bone("ForeArm_R", (-0.65, 0, 0))

    bake_clip("BatterBunt", [(1, lambda: pose_bunt(False)), (15, lambda: pose_bunt(False))], 15)
    bake_clip("BatterBunt_L", [(1, lambda: pose_bunt(True)), (15, lambda: pose_bunt(True))], 15)

    # 9. BatterFlinch (HBP)
    bake_clip("BatterFlinch", [
        (1,  lambda: pose_bat_stance(0.0)),
        (8,  lambda: (set_bone("Pelvis", (-0.35, 0.25, 0), (0, -0.12, 0)), set_bone("Spine", (-0.45, 0.35, 0)), set_bone("UpperArm_R", (-1.1, -0.45, 0.5)), set_bone("ForeArm_R", (-1.4, 0, 0)), set_bone("UpperArm_L", (-1.1, 0.45, -0.5)), set_bone("ForeArm_L", (-1.4, 0, 0)))),
        (18, lambda: (set_bone("Pelvis", (-0.25, 0.15, 0), (0, -0.08, 0)), set_bone("Spine", (-0.25, 0.20, 0)))),
    ], 18)

    # 10. CatcherSquat
    def pose_catcher(bob=0.0):
        set_bone("Pelvis", (0.0, 0, 0), (0, -0.44 + bob, 0))
        set_bone("Spine", (0.34, 0, 0)); set_bone("Head", (-0.28, 0, 0))
        set_bone("Thigh_L", (-1.42, 0.32, 0.22)); set_bone("Shin_L", (2.02, 0, 0)); set_bone("Foot_L", (-0.60, 0, 0))
        set_bone("Thigh_R", (-1.42, -0.32, -0.22)); set_bone("Shin_R", (2.02, 0, 0)); set_bone("Foot_R", (-0.60, 0, 0))
        set_bone("UpperArm_L", (-1.15, 0.25, -0.20)); set_bone("ForeArm_L", (-0.55, 0, 0))
        set_bone("UpperArm_R", (-0.35, 0, 0.25)); set_bone("ForeArm_R", (-1.20, 0, 0))

    bake_clip("CatcherSquat", [(1, lambda: pose_catcher(0.0)), (13, lambda: pose_catcher(-0.01)), (25, lambda: pose_catcher(0.0))], 25)

    # 11. RunnerSlide
    def pose_slide():
        set_bone("Pelvis", (-1.05, 0, 0), (0, -0.68, 0))
        set_bone("Spine", (-0.15, 0, 0)); set_bone("Head", (0.45, 0, 0))
        set_bone("Thigh_L", (-0.25, 0, 0.12)); set_bone("Shin_L", (0.15, 0, 0))
        set_bone("Thigh_R", (-0.55, -0.35, -0.25)); set_bone("Shin_R", (1.35, 0, 0))
        set_bone("UpperArm_L", (0.55, 0, -0.75)); set_bone("ForeArm_L", (-0.45, 0, 0))
        set_bone("UpperArm_R", (0.55, 0, 0.75)); set_bone("ForeArm_R", (-0.45, 0, 0))

    bake_clip("RunnerSlide", [(1, lambda: pose_run(1.0)), (6, pose_slide), (18, pose_slide)], 18)

    # 11b. RunnerSlideHeadFirst (barrida agresiva de cabeza al frente)
    def pose_slide_headfirst():
        set_bone("Pelvis", (1.42, 0, 0), (0, -0.74, 0))
        set_bone("Spine", (-0.18, 0, 0)); set_bone("Head", (-0.58, 0, 0))
        set_bone("Thigh_L", (0.18, 0, 0.10)); set_bone("Shin_L", (0.25, 0, 0))
        set_bone("Thigh_R", (0.18, 0, -0.10)); set_bone("Shin_R", (0.30, 0, 0))
        set_bone("UpperArm_L", (-2.75, 0, -0.12)); set_bone("ForeArm_L", (-0.12, 0, 0))
        set_bone("UpperArm_R", (-2.75, 0, 0.12)); set_bone("ForeArm_R", (-0.12, 0, 0))

    bake_clip("RunnerSlideHeadFirst", [(1, lambda: pose_run(1.0)), (6, pose_slide_headfirst), (18, pose_slide_headfirst)], 18)

    # 12. FielderThrow
    bake_clip("FielderThrow", [
        (1,  lambda: pose_fielder_ready(0.0)),
        (7,  lambda: (set_bone("Pelvis", (0, 0.40, 0)), set_bone("Spine", (0.12, 0.45, 0)), set_bone("UpperArm_R", (0.65, 0, 0.95)), set_bone("ForeArm_R", (-1.15, 0, 0)))),
        (13, lambda: (set_bone("Pelvis", (0, -0.35, 0)), set_bone("Spine", (0.35, -0.45, 0)), set_bone("UpperArm_R", (-1.65, -0.25, 0.25)), set_bone("ForeArm_R", (-0.25, 0, 0)))),
        (20, lambda: pose_fielder_ready(0.0)),
    ], 20)

    # 12b. FielderBackhand (atrapada de revés cruzando el guante)
    bake_clip("FielderBackhand", [
        (1,  lambda: pose_fielder_ready(0.0)),
        (7,  lambda: (set_bone("Pelvis", (0.15, -0.48, 0), (0, -0.30, 0)), set_bone("Spine", (0.48, -0.42, 0.22)), set_bone("Head", (-0.30, 0.45, 0)), set_bone("Thigh_L", (-0.85, 0, 0.18)), set_bone("Shin_L", (1.05, 0, 0)), set_bone("Thigh_R", (-0.95, 0, -0.25)), set_bone("Shin_R", (1.25, 0, 0)), set_bone("UpperArm_L", (-1.15, -0.75, 0.45)), set_bone("ForeArm_L", (-0.35, 0, 0)), set_bone("UpperArm_R", (-0.35, 0, 0.45)))),
        (14, lambda: (set_bone("Pelvis", (0.10, -0.25, 0), (0, -0.22, 0)), set_bone("Spine", (0.35, -0.25, 0.12)), set_bone("UpperArm_L", (-0.95, -0.35, 0.15)), set_bone("ForeArm_L", (-0.75, 0, 0)), set_bone("UpperArm_R", (-0.85, 0.25, -0.15)), set_bone("ForeArm_R", (-0.85, 0, 0)))),
        (20, lambda: pose_fielder_ready(0.0)),
    ], 20)

    # 12c. FielderRunThrow (tiro desequilibrado en carrera a mano limpia / lateral)
    bake_clip("FielderRunThrow", [
        (1,  lambda: (set_bone("Pelvis", (0.15, 0.25, 0), (0, -0.22, 0)), set_bone("Spine", (0.45, 0.30, 0.18)), set_bone("Thigh_L", (-0.85, 0, 0)), set_bone("Shin_L", (0.45, 0, 0)), set_bone("Thigh_R", (0.45, 0, 0)), set_bone("Shin_R", (1.15, 0, 0)), set_bone("UpperArm_R", (0.45, 0.20, 1.25)), set_bone("ForeArm_R", (-0.75, 0, 0)), set_bone("UpperArm_L", (-0.85, 0, -0.35)))),
        (9,  lambda: (set_bone("Pelvis", (0.18, -0.40, 0), (0, -0.24, 0)), set_bone("Spine", (0.52, -0.48, 0.28)), set_bone("Thigh_L", (0.35, 0, 0)), set_bone("Shin_L", (1.10, 0, 0)), set_bone("Thigh_R", (-0.92, 0, -0.15)), set_bone("Shin_R", (0.55, 0, 0)), set_bone("UpperArm_R", (-1.45, -0.55, 0.85)), set_bone("ForeArm_R", (-0.20, 0, 0)), set_bone("UpperArm_L", (0.35, 0, -0.45)))),
        (18, lambda: pose_run(-0.5)),
    ], 18)

    # 13. FielderDive (atrapada de cabeza)
    def pose_dive():
        set_bone("Pelvis", (1.35, 0, 0), (0, -0.68, 0))
        set_bone("Spine", (-0.15, 0, 0)); set_bone("Head", (-0.55, 0, 0))
        set_bone("Thigh_L", (0.20, 0, 0.1)); set_bone("Thigh_R", (0.20, 0, -0.1))
        set_bone("UpperArm_L", (-2.55, 0, -0.15)); set_bone("ForeArm_L", (-0.10, 0, 0))
        set_bone("UpperArm_R", (-0.55, 0, 0.45)); set_bone("ForeArm_R", (-0.75, 0, 0))

    bake_clip("FielderDive", [(1, lambda: pose_run(1.0)), (6, pose_dive), (18, pose_dive), (24, lambda: pose_fielder_ready(0.0))], 24)

    # 14. FielderJump (brinco contra la barda)
    def pose_jump():
        set_bone("Pelvis", (0.0, 0, 0), (0, 0.52, 0))
        set_bone("Spine", (-0.12, 0, 0)); set_bone("Head", (-0.35, 0, 0))
        set_bone("Thigh_L", (-0.55, 0, 0.14)); set_bone("Shin_L", (1.15, 0, 0))
        set_bone("Thigh_R", (-0.45, 0, -0.14)); set_bone("Shin_R", (1.05, 0, 0))
        set_bone("UpperArm_L", (-2.95, 0, -0.10)); set_bone("ForeArm_L", (-0.08, 0, 0))
        set_bone("UpperArm_R", (-0.75, 0, 0.35)); set_bone("ForeArm_R", (-0.55, 0, 0))

    bake_clip("FielderJump", [(1, lambda: pose_fielder_ready(0.0)), (8, pose_jump), (16, pose_jump), (22, lambda: pose_fielder_ready(0.0))], 22)

    # 15. FirstBaseStretch (estirada en 1B)
    def pose_stretch():
        set_bone("Pelvis", (0.12, 0, 0), (0, -0.22, 0))
        set_bone("Spine", (0.28, 0, 0)); set_bone("Head", (-0.18, 0, 0))
        set_bone("Thigh_L", (-0.95, 0, 0.12)); set_bone("Shin_L", (0.95, 0, 0))
        set_bone("Thigh_R", (0.55, 0, -0.10)); set_bone("Shin_R", (0.25, 0, 0))
        set_bone("UpperArm_L", (-1.65, 0, 0.0)); set_bone("ForeArm_L", (-0.05, 0, 0))
        set_bone("UpperArm_R", (0.45, 0, 0.45)); set_bone("ForeArm_R", (-0.35, 0, 0))

    bake_clip("FirstBaseStretch", [(1, lambda: pose_fielder_ready(0.0)), (6, pose_stretch), (18, pose_stretch)], 18)

    # 16. UmpirePunchout
    bake_clip("UmpirePunchout", [
        (1,  lambda: (set_bone("Spine", (0.18, 0, 0)), set_bone("UpperArm_R", (-0.4, 0, 0.2)))),
        (8,  lambda: (set_bone("Pelvis", (0, 0.25, 0)), set_bone("Spine", (0.20, 0.35, 0)), set_bone("UpperArm_R", (-1.55, -0.4, 0.45)), set_bone("ForeArm_R", (-1.2, 0, 0)))),
        (14, lambda: (set_bone("Pelvis", (0, -0.25, 0)), set_bone("Spine", (0.25, -0.45, 0)), set_bone("UpperArm_R", (-1.55, 0.25, 0.2)), set_bone("ForeArm_R", (-0.15, 0, 0)))),
        (22, lambda: (set_bone("Spine", (0.12, 0, 0)), set_bone("UpperArm_R", (-0.2, 0, 0.15)))),
    ], 22)

    # 17. HomeRunTrot
    bake_clip("HomeRunTrot", [
        (1,  lambda: pose_bat_stance(0.0)),
        (8,  lambda: (set_bone("Spine", (-0.08, -0.35, 0)), set_bone("UpperArm_R", (-2.2, 0, 0.35)), set_bone("ForeArm_R", (-0.35, 0, 0)), set_bone("UpperArm_L", (-1.8, 0, -0.35)))),
        (24, lambda: (set_bone("Spine", (-0.04, -0.15, 0)), set_bone("UpperArm_R", (-2.0, 0, 0.30)), set_bone("UpperArm_L", (-1.6, 0, -0.30)))),
    ], 24)

    # 18. PitcherFistPump (celebración situacional de ponche grande / 3er out)
    bake_clip("PitcherFistPump", [
        (1,  lambda: (set_bone("Spine", (0.10, 0, 0)), set_bone("UpperArm_R", (-0.45, 0, 0.20)), set_bone("ForeArm_R", (-0.85, 0, 0)))),
        (7,  lambda: (set_bone("Pelvis", (0, 0.22, 0), (0, -0.10, 0)), set_bone("Spine", (-0.12, 0.25, 0)), set_bone("Head", (-0.18, 0.15, 0)), set_bone("Thigh_L", (-0.45, 0, 0.15)), set_bone("Shin_L", (0.65, 0, 0)), set_bone("UpperArm_R", (-2.15, -0.25, 0.35)), set_bone("ForeArm_R", (-1.35, 0, 0)), set_bone("UpperArm_L", (-0.85, 0.25, -0.35)), set_bone("ForeArm_L", (-1.10, 0, 0)))),
        (14, lambda: (set_bone("Pelvis", (0, -0.20, 0), (0, -0.16, 0)), set_bone("Spine", (0.28, -0.30, 0)), set_bone("Thigh_L", (-0.55, 0, 0.15)), set_bone("Shin_L", (0.75, 0, 0)), set_bone("UpperArm_R", (-0.95, 0.45, 0.20)), set_bone("ForeArm_R", (-1.45, 0, 0)), set_bone("UpperArm_L", (-0.45, 0, -0.25)), set_bone("ForeArm_L", (-0.85, 0, 0)))),
        (24, lambda: (set_bone("Spine", (0.06, 0, 0)), set_bone("UpperArm_R", (-0.25, 0, 0.15)), set_bone("ForeArm_R", (-0.45, 0, 0)))),
    ], 24)

    # 19. BatterFrustrated (reacción de frustración tras ponche)
    bake_clip("BatterFrustrated", [
        (1,  lambda: (set_bone("Spine", (0.14, 0, 0)), set_bone("Head", (0.15, 0, 0)))),
        (10, lambda: (set_bone("Pelvis", (0, 0, 0), (0, -0.06, 0)), set_bone("Spine", (0.34, 0, 0)), set_bone("Head", (0.48, 0.12, 0)), set_bone("UpperArm_R", (0.18, 0, 0.18)), set_bone("ForeArm_R", (-0.30, 0, 0)), set_bone("UpperArm_L", (0.18, 0, -0.18)), set_bone("ForeArm_L", (-0.30, 0, 0)))),
        (24, lambda: (set_bone("Pelvis", (0, -0.18, 0), (0, -0.04, 0)), set_bone("Spine", (0.28, -0.15, 0)), set_bone("Head", (0.42, -0.18, 0)), set_bone("UpperArm_R", (0.15, 0, 0.16)), set_bone("UpperArm_L", (0.15, 0, -0.16)))),
    ], 24)

    # --- 20 NUEVOS CLIPS DE GAMEPLAY ---
    def pose_idle(bob=0.0):
        set_bone("Spine", (0.04 + bob, 0, 0))
        set_bone("UpperArm_L", (0.08, 0, -0.10))
        set_bone("UpperArm_R", (0.08, 0, 0.10))
        set_bone("ForeArm_L", (-0.22, 0, 0))
        set_bone("ForeArm_R", (-0.22, 0, 0))

    # 20. FielderBobble (la bola golpea el guante, rebota y el fildeador intenta recuperarla)
    bake_clip("FielderBobble", [
        (1,  lambda: pose_fielder_ready(0.0)),
        (6,  lambda: (set_bone("Pelvis", (0.18, 0.0, 0), (0, -0.34, 0)), set_bone("Spine", (0.58, 0.0, 0)), set_bone("Head", (-0.32, 0, 0)), set_bone("Thigh_L", (-0.95, 0, 0.22)), set_bone("Shin_L", (1.20, 0, 0)), set_bone("Thigh_R", (-0.95, 0, -0.22)), set_bone("Shin_R", (1.20, 0, 0)), set_bone("UpperArm_L", (-1.15, 0.25, -0.12)), set_bone("ForeArm_L", (-0.30, 0, 0)), set_bone("UpperArm_R", (-1.05, -0.22, 0.12)), set_bone("ForeArm_R", (-0.38, 0, 0)))),
        (11, lambda: (set_bone("Pelvis", (0.08, -0.20, 0), (0, -0.18, 0)), set_bone("Spine", (0.22, -0.22, 0.14)), set_bone("Head", (-0.10, -0.25, 0)), set_bone("UpperArm_L", (-1.45, -0.35, -0.35)), set_bone("ForeArm_L", (-0.75, 0, 0)), set_bone("UpperArm_R", (-1.35, 0.35, 0.35)), set_bone("ForeArm_R", (-0.85, 0, 0)))),
        (18, lambda: (set_bone("Pelvis", (0.16, 0.12, 0), (0, -0.26, 0)), set_bone("Spine", (0.48, 0.18, -0.10)), set_bone("Head", (0.12, 0.18, 0)), set_bone("Thigh_L", (-0.75, 0, 0.18)), set_bone("Shin_L", (0.95, 0, 0)), set_bone("Thigh_R", (-0.65, 0, -0.18)), set_bone("Shin_R", (0.85, 0, 0)), set_bone("UpperArm_L", (-0.95, 0.15, -0.25)), set_bone("ForeArm_L", (-0.50, 0, 0)), set_bone("UpperArm_R", (-1.18, -0.15, 0.15)), set_bone("ForeArm_R", (-0.45, 0, 0)))),
        (24, lambda: pose_fielder_ready(0.0)),
    ], 24)

    # 21. FielderDrop (elevado que pega en el guante y se cae)
    bake_clip("FielderDrop", [
        (1,  lambda: (set_bone("Pelvis", (0, 0, 0), (0, -0.08, 0)), set_bone("Spine", (-0.14, 0, 0)), set_bone("Head", (-0.48, 0, 0)), set_bone("UpperArm_L", (-2.35, 0.25, -0.12)), set_bone("ForeArm_L", (-0.28, 0, 0)), set_bone("UpperArm_R", (-2.10, -0.25, 0.15)), set_bone("ForeArm_R", (-0.35, 0, 0)))),
        (7,  lambda: (set_bone("Pelvis", (0.06, 0, 0), (0, -0.12, 0)), set_bone("Spine", (-0.06, 0, 0)), set_bone("Head", (-0.22, 0, 0)), set_bone("UpperArm_L", (-2.05, 0.12, -0.28)), set_bone("ForeArm_L", (-0.55, 0, 0)), set_bone("UpperArm_R", (-1.85, -0.12, 0.28)), set_bone("ForeArm_R", (-0.65, 0, 0)))),
        (13, lambda: (set_bone("Pelvis", (0.14, 0.18, 0), (0, -0.24, 0)), set_bone("Spine", (0.42, 0.15, 0)), set_bone("Head", (0.32, 0.12, 0)), set_bone("Thigh_L", (-0.55, 0, 0.18)), set_bone("Shin_L", (0.75, 0, 0)), set_bone("UpperArm_L", (-1.15, 0.18, -0.22)), set_bone("ForeArm_L", (-0.45, 0, 0)), set_bone("UpperArm_R", (-0.95, -0.18, 0.25)), set_bone("ForeArm_R", (-0.55, 0, 0)))),
        (22, lambda: (set_bone("Pelvis", (0.18, 0, 0), (0, -0.32, 0)), set_bone("Spine", (0.58, 0, 0)), set_bone("Head", (0.25, 0, 0)), set_bone("Thigh_L", (-0.85, 0, 0.20)), set_bone("Shin_L", (1.10, 0, 0)), set_bone("UpperArm_L", (-1.05, 0.20, -0.12)), set_bone("UpperArm_R", (-1.05, -0.20, 0.12)))),
    ], 22)

    # 22. FielderScoop (recoger bola suelta del suelo)
    bake_clip("FielderScoop", [
        (1,  lambda: pose_fielder_ready(0.0)),
        (8,  lambda: (set_bone("Pelvis", (0.24, 0, 0), (0, -0.40, 0)), set_bone("Spine", (0.68, 0, 0)), set_bone("Head", (-0.36, 0, 0)), set_bone("Thigh_L", (-1.10, 0, 0.20)), set_bone("Shin_L", (1.35, 0, 0)), set_bone("Thigh_R", (-0.90, 0, -0.20)), set_bone("Shin_R", (1.15, 0, 0)), set_bone("UpperArm_L", (-1.20, 0.22, -0.10)), set_bone("ForeArm_L", (-0.22, 0, 0)), set_bone("UpperArm_R", (-1.15, -0.22, 0.10)), set_bone("ForeArm_R", (-0.25, 0, 0)))),
        (16, lambda: (set_bone("Pelvis", (0.05, -0.20, 0), (0, -0.14, 0)), set_bone("Spine", (0.18, -0.15, 0)), set_bone("UpperArm_L", (-0.85, 0.15, -0.20)), set_bone("ForeArm_L", (-0.90, 0, 0)), set_bone("UpperArm_R", (-0.65, -0.15, 0.35)), set_bone("ForeArm_R", (-1.05, 0, 0)))),
    ], 16)

    # 23. OutfieldCatch (atrapada normal de elevado en jardines)
    bake_clip("OutfieldCatch", [
        (1,  lambda: pose_fielder_ready(0.0)),
        (8,  lambda: (set_bone("Pelvis", (0, 0, 0), (0, -0.06, 0)), set_bone("Spine", (-0.16, 0, 0)), set_bone("Head", (-0.46, 0, 0)), set_bone("UpperArm_L", (-2.25, 0.24, -0.12)), set_bone("ForeArm_L", (-0.30, 0, 0)), set_bone("UpperArm_R", (-1.95, -0.22, 0.18)), set_bone("ForeArm_R", (-0.45, 0, 0)))),
        (14, lambda: (set_bone("Pelvis", (0, 0, 0), (0, -0.10, 0)), set_bone("Spine", (0.05, 0, 0)), set_bone("Head", (-0.18, 0, 0)), set_bone("UpperArm_L", (-1.55, 0.30, -0.18)), set_bone("ForeArm_L", (-0.85, 0, 0)), set_bone("UpperArm_R", (-1.45, -0.30, 0.18)), set_bone("ForeArm_R", (-0.95, 0, 0)))),
        (20, lambda: pose_fielder_ready(0.0)),
    ], 20)

    # 24. DoublePlayPivot (giro de doble play en segunda base)
    bake_clip("DoublePlayPivot", [
        (1,  lambda: pose_fielder_ready(0.0)),
        (6,  lambda: (set_bone("Pelvis", (0.08, -0.45, 0), (0, -0.14, 0)), set_bone("Spine", (0.16, -0.52, 0)), set_bone("UpperArm_L", (-1.20, 0.30, -0.22)), set_bone("ForeArm_L", (-0.65, 0, 0)), set_bone("UpperArm_R", (-0.80, 0.25, 0.45)), set_bone("ForeArm_R", (-1.05, 0, 0)))),
        (11, lambda: (set_bone("Pelvis", (0.0, 0.35, 0), (0, 0.18, 0)), set_bone("Spine", (0.12, 0.45, -0.12)), set_bone("Thigh_L", (-0.45, 0, 0.16)), set_bone("Shin_L", (0.85, 0, 0)), set_bone("Thigh_R", (0.28, 0, -0.16)), set_bone("UpperArm_R", (0.55, 0.15, 1.05)), set_bone("ForeArm_R", (-0.95, 0, 0)))),
        (16, lambda: (set_bone("Pelvis", (0.08, -0.30, 0), (0, -0.08, 0)), set_bone("Spine", (0.28, -0.40, 0.10)), set_bone("UpperArm_R", (-1.68, -0.30, 0.28)), set_bone("ForeArm_R", (-0.22, 0, 0)))),
        (22, lambda: pose_fielder_ready(0.0)),
    ], 22)

    # 25. FielderTag (barrida lateral aplicando tag)
    bake_clip("FielderTag", [
        (1,  lambda: pose_fielder_ready(0.0)),
        (7,  lambda: (set_bone("Pelvis", (0.18, 0.25, 0), (0, -0.28, 0)), set_bone("Spine", (0.48, 0.28, 0.12)), set_bone("Thigh_L", (-0.88, 0, 0.22)), set_bone("Shin_L", (1.10, 0, 0)), set_bone("Thigh_R", (-0.75, 0, -0.22)), set_bone("Shin_R", (0.95, 0, 0)), set_bone("UpperArm_L", (-1.45, -0.35, -0.35)), set_bone("ForeArm_L", (-0.25, 0, 0)), set_bone("UpperArm_R", (-0.55, 0, 0.45)))),
        (14, lambda: (set_bone("Pelvis", (0.12, 0.10, 0), (0, -0.20, 0)), set_bone("Spine", (0.35, 0.12, 0)), set_bone("UpperArm_L", (-1.15, 0.15, -0.22)), set_bone("ForeArm_L", (-0.65, 0, 0)))),
        (20, lambda: pose_fielder_ready(0.0)),
    ], 20)

    # 26. CatcherFrame (encuadrar pitcheo en la esquina)
    bake_clip("CatcherFrame", [
        (1,  lambda: pose_catcher(0.0)),
        (6,  lambda: (pose_catcher(0.0), set_bone("Spine", (0.30, -0.10, 0)), set_bone("UpperArm_L", (-1.32, 0.18, -0.12)), set_bone("ForeArm_L", (-0.38, 0, 0)))),
        (12, lambda: (pose_catcher(0.0), set_bone("UpperArm_L", (-1.28, 0.28, -0.16)), set_bone("ForeArm_L", (-0.48, 0, 0)))),
        (18, lambda: pose_catcher(0.0)),
    ], 18)

    # 27. CatcherBlock (bloqueo de rodillas ante wild pitch)
    def pose_catcher_block():
        set_bone("Pelvis", (0.12, 0, 0), (0, -0.58, 0))
        set_bone("Spine", (0.38, 0, 0)); set_bone("Head", (0.32, 0, 0))
        set_bone("Thigh_L", (-1.52, 0.35, 0.28)); set_bone("Shin_L", (2.35, 0, 0)); set_bone("Foot_L", (-0.45, 0, 0))
        set_bone("Thigh_R", (-1.52, -0.35, -0.28)); set_bone("Shin_R", (2.35, 0, 0)); set_bone("Foot_R", (-0.45, 0, 0))
        set_bone("UpperArm_L", (-0.95, 0.25, -0.18)); set_bone("ForeArm_L", (-0.55, 0, 0))
        set_bone("UpperArm_R", (-0.95, -0.25, 0.18)); set_bone("ForeArm_R", (-0.55, 0, 0))

    bake_clip("CatcherBlock", [(1, lambda: pose_catcher(0.0)), (5, pose_catcher_block), (16, pose_catcher_block), (22, lambda: pose_catcher(0.0))], 22)

    # 28. CatcherPopThrow (salto rápido y tiro a base en intento de robo)
    bake_clip("CatcherPopThrow", [
        (1,  lambda: pose_catcher(0.0)),
        (5,  lambda: (set_bone("Pelvis", (0.05, 0.38, 0), (0, -0.14, 0)), set_bone("Spine", (0.18, 0.42, 0)), set_bone("Thigh_L", (-0.55, 0, 0.18)), set_bone("Shin_L", (0.72, 0, 0)), set_bone("UpperArm_R", (0.75, 0, 0.95)), set_bone("ForeArm_R", (-1.10, 0, 0)), set_bone("UpperArm_L", (-1.15, 0.25, -0.25)))),
        (10, lambda: (set_bone("Pelvis", (0.05, -0.35, 0), (0, -0.12, 0)), set_bone("Spine", (0.34, -0.45, 0)), set_bone("UpperArm_R", (-1.68, -0.25, 0.22)), set_bone("ForeArm_R", (-0.18, 0, 0)))),
        (18, lambda: pose_fielder_ready(0.0)),
    ], 18)

    # 29-30. BatterCheckSwing & BatterCheckSwing_L
    bake_clip("BatterCheckSwing", [
        (1,  lambda: pose_bat_stance(0.0)),
        (6,  lambda: (set_bone("Pelvis", (0, 0.18, 0), (0, -0.09, 0)), set_bone("Spine", (0.14, 0.22, 0)), set_bone("UpperArm_R", (-1.28, 0.08, 0.22)), set_bone("ForeArm_R", (-0.75, 0, 0)), set_bone("Hand_R", (-0.45, 0, 0.05)), set_bone("UpperArm_L", (-1.18, 0.05, -0.28)), set_bone("ForeArm_L", (-0.85, 0, 0)))),
        (12, lambda: (set_bone("Pelvis", (0, 0.08, 0), (0, -0.08, 0)), set_bone("Spine", (0.14, 0.06, 0)), set_bone("UpperArm_R", (-1.20, -0.08, 0.30)), set_bone("ForeArm_R", (-1.25, 0, 0)))),
        (18, lambda: pose_bat_stance(0.0)),
    ], 18)

    bake_clip("BatterCheckSwing_L", [
        (1,  lambda: pose_bat_stance_l(0.0)),
        (6,  lambda: (set_bone("Pelvis", (0, -0.18, 0), (0, -0.09, 0)), set_bone("Spine", (0.14, -0.22, 0)), set_bone("UpperArm_L", (-1.28, -0.08, -0.22)), set_bone("ForeArm_L", (-0.75, 0, 0)), set_bone("Hand_L", (-0.45, 0, -0.05)), set_bone("UpperArm_R", (-1.18, -0.05, 0.28)), set_bone("ForeArm_R", (-0.85, 0, 0)))),
        (12, lambda: (set_bone("Pelvis", (0, -0.08, 0), (0, -0.08, 0)), set_bone("Spine", (0.14, -0.06, 0)), set_bone("UpperArm_L", (-1.20, 0.08, -0.30)), set_bone("ForeArm_L", (-1.25, 0, 0)))),
        (18, lambda: pose_bat_stance_l(0.0)),
    ], 18)

    # 31-32. BatterWalk & BatterWalk_L (soltar el bate y trotar a 1B tras boleto)
    bake_clip("BatterWalk", [
        (1,  lambda: pose_bat_stance(0.0)),
        (8,  lambda: (set_bone("Pelvis", (0, -0.18, 0), (0, -0.04, 0)), set_bone("Spine", (0.08, -0.15, 0)), set_bone("UpperArm_R", (0.25, 0, 0.35)), set_bone("ForeArm_R", (-0.25, 0, 0)), set_bone("UpperArm_L", (-0.25, 0, -0.25)), set_bone("ForeArm_L", (-0.35, 0, 0)))),
        (18, lambda: pose_run(0.35)),
    ], 18)

    bake_clip("BatterWalk_L", [
        (1,  lambda: pose_bat_stance_l(0.0)),
        (8,  lambda: (set_bone("Pelvis", (0, 0.18, 0), (0, -0.04, 0)), set_bone("Spine", (0.08, 0.15, 0)), set_bone("UpperArm_L", (0.25, 0, -0.35)), set_bone("ForeArm_L", (-0.25, 0, 0)), set_bone("UpperArm_R", (-0.25, 0, 0.25)), set_bone("ForeArm_R", (-0.35, 0, 0)))),
        (18, lambda: pose_run(-0.35)),
    ], 18)

    # 33-34. BatterBatFlip & BatterBatFlip_L (celebración de jonrón grande)
    bake_clip("BatterBatFlip", [
        (1,  lambda: (set_bone("Pelvis", (0, 0.72, 0), (0, -0.10, 0)), set_bone("Spine", (0.14, 0.85, 0)), set_bone("UpperArm_R", (-1.45, 0.82, 0.25)), set_bone("ForeArm_R", (-0.45, 0, 0)), set_bone("UpperArm_L", (-1.25, -0.72, -0.52)), set_bone("ForeArm_L", (-1.05, 0, 0)))),
        (9,  lambda: (set_bone("Pelvis", (0, 0.32, 0), (0, -0.04, 0)), set_bone("Spine", (-0.12, 0.28, 0)), set_bone("Head", (-0.22, 0.10, 0)), set_bone("UpperArm_R", (-2.35, 0.18, 0.42)), set_bone("ForeArm_R", (-0.22, 0, 0)), set_bone("UpperArm_L", (-1.65, -0.25, -0.38)), set_bone("ForeArm_L", (-0.55, 0, 0)))),
        (18, lambda: (set_bone("Pelvis", (0, -0.05, 0), (0, -0.02, 0)), set_bone("Spine", (-0.06, -0.10, 0)), set_bone("UpperArm_R", (-0.85, 0, 0.35)), set_bone("ForeArm_R", (-0.45, 0, 0)), set_bone("UpperArm_L", (-0.75, 0, -0.35)), set_bone("ForeArm_L", (-0.45, 0, 0)))),
        (24, lambda: pose_idle(0.0)),
    ], 24)

    bake_clip("BatterBatFlip_L", [
        (1,  lambda: (set_bone("Pelvis", (0, -0.72, 0), (0, -0.10, 0)), set_bone("Spine", (0.14, -0.85, 0)), set_bone("UpperArm_L", (-1.45, -0.82, -0.25)), set_bone("ForeArm_L", (-0.45, 0, 0)), set_bone("UpperArm_R", (-1.25, 0.72, 0.52)), set_bone("ForeArm_R", (-1.05, 0, 0)))),
        (9,  lambda: (set_bone("Pelvis", (0, -0.32, 0), (0, -0.04, 0)), set_bone("Spine", (-0.12, -0.28, 0)), set_bone("Head", (-0.22, -0.10, 0)), set_bone("UpperArm_L", (-2.35, -0.18, -0.42)), set_bone("ForeArm_L", (-0.22, 0, 0)), set_bone("UpperArm_R", (-1.65, 0.25, 0.38)), set_bone("ForeArm_R", (-0.55, 0, 0)))),
        (18, lambda: (set_bone("Pelvis", (0, 0.05, 0), (0, -0.02, 0)), set_bone("Spine", (-0.06, 0.10, 0)), set_bone("UpperArm_L", (-0.85, 0, -0.35)), set_bone("ForeArm_L", (-0.45, 0, 0)), set_bone("UpperArm_R", (-0.75, 0, 0.35)), set_bone("ForeArm_R", (-0.45, 0, 0)))),
        (24, lambda: pose_idle(0.0)),
    ], 24)

    # 35. RunnerLeadOff (loop de corredor tomando ventaja)
    def pose_leadoff(shift=0.0):
        set_bone("Pelvis", (0.12, 0, 0), (0, -0.24 + shift * 0.02, 0))
        set_bone("Spine", (0.34, 0, 0)); set_bone("Head", (0.0, 0.45, 0))
        set_bone("Thigh_L", (-0.62, 0, 0.26 + shift * 0.04)); set_bone("Shin_L", (0.82, 0, 0))
        set_bone("Thigh_R", (-0.62, 0, -0.26 - shift * 0.04)); set_bone("Shin_R", (0.82, 0, 0))
        set_bone("UpperArm_L", (-0.65, 0, -0.28)); set_bone("ForeArm_L", (-0.95, 0, 0))
        set_bone("UpperArm_R", (-0.65, 0, 0.28)); set_bone("ForeArm_R", (-0.95, 0, 0))

    bake_clip("RunnerLeadOff", [(1, lambda: pose_leadoff(0.0)), (13, lambda: pose_leadoff(1.0)), (25, lambda: pose_leadoff(0.0))], 25)

    # 36. PitcherPickoff (viraje rápido hacia base)
    bake_clip("PitcherPickoff", [
        (1,  lambda: (set_bone("Spine", (0.08, 0, 0)), set_bone("UpperArm_R", (-0.65, 0, 0.22)), set_bone("ForeArm_R", (-1.15, 0, 0)))),
        (6,  lambda: (set_bone("Pelvis", (0, -1.25, 0), (0, -0.10, 0)), set_bone("Spine", (0.16, -0.35, 0)), set_bone("UpperArm_R", (0.55, 0, 0.98)), set_bone("ForeArm_R", (-1.05, 0, 0)))),
        (11, lambda: (set_bone("Pelvis", (0, -1.48, 0), (0, -0.12, 0)), set_bone("Spine", (0.34, -0.42, 0)), set_bone("UpperArm_R", (-1.62, -0.25, 0.22)), set_bone("ForeArm_R", (-0.20, 0, 0)))),
        (18, lambda: pose_idle(0.0)),
    ], 18)

    # 37. PitcherFrustrated (manos en cintura / mirada al cielo tras HR)
    bake_clip("PitcherFrustrated", [
        (1,  lambda: pose_idle(0.0)),
        (10, lambda: (set_bone("Pelvis", (0, 0, 0), (0, -0.05, 0)), set_bone("Spine", (-0.12, 0, 0)), set_bone("Head", (-0.42, 0, 0)), set_bone("UpperArm_R", (-0.25, 0, 0.65)), set_bone("ForeArm_R", (-1.25, 0, 0)), set_bone("UpperArm_L", (-0.25, 0, -0.65)), set_bone("ForeArm_L", (-1.25, 0, 0)))),
        (24, lambda: (set_bone("Pelvis", (0, 0, 0), (0, -0.06, 0)), set_bone("Spine", (0.18, 0, 0)), set_bone("Head", (0.32, 0, 0)), set_bone("UpperArm_R", (-0.15, 0, 0.58)), set_bone("ForeArm_R", (-1.18, 0, 0)), set_bone("UpperArm_L", (-0.15, 0, -0.58)), set_bone("ForeArm_L", (-1.18, 0, 0)))),
    ], 24)

    # 38. UmpireSafe (brazos abiertos en safe)
    bake_clip("UmpireSafe", [
        (1,  lambda: pose_idle(0.0)),
        (6,  lambda: (set_bone("Spine", (0.20, 0, 0)), set_bone("UpperArm_L", (-1.15, 0.45, -0.22)), set_bone("ForeArm_L", (-0.55, 0, 0)), set_bone("UpperArm_R", (-1.15, -0.45, 0.22)), set_bone("ForeArm_R", (-0.55, 0, 0)))),
        (12, lambda: (set_bone("Spine", (0.22, 0, 0)), set_bone("UpperArm_L", (-0.85, 0.15, -1.42)), set_bone("ForeArm_L", (-0.15, 0, 0)), set_bone("UpperArm_R", (-0.85, -0.15, 1.42)), set_bone("ForeArm_R", (-0.15, 0, 0)))),
        (22, lambda: pose_idle(0.0)),
    ], 22)

    # 39. UmpireOut (puño arriba marcando out en base)
    bake_clip("UmpireOut", [
        (1,  lambda: pose_idle(0.0)),
        (7,  lambda: (set_bone("Pelvis", (0, 0.18, 0), (0, -0.05, 0)), set_bone("Spine", (0.14, 0.22, 0)), set_bone("UpperArm_R", (-2.25, -0.22, 0.28)), set_bone("ForeArm_R", (-1.15, 0, 0)))),
        (13, lambda: (set_bone("Pelvis", (0, -0.14, 0), (0, -0.06, 0)), set_bone("Spine", (0.18, -0.18, 0)), set_bone("UpperArm_R", (-1.85, 0.12, 0.25)), set_bone("ForeArm_R", (-0.85, 0, 0)))),
        (22, lambda: pose_idle(0.0)),
    ], 22)

    # --- VERIFICACIÓN GEOMÉTRICA AUTOMÁTICA ---
    bpy.ops.object.mode_set(mode="OBJECT")
    arm_obj.animation_data.action = None
    clear_pose()
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    cap_b = world_bounds(cap_obj, dg)
    prot_b = world_bounds(chest_prot_obj, dg)
    print(f"CHECK_FRONT_FACING: cap_min_y={cap_b['min_y']:.3f}, prot_avg_y={prot_b['avg_y']:.3f}")
    assert cap_b["min_y"] < -0.14, f"Visera de gorra NO está al frente (-Y): {cap_b}"
    assert prot_b["avg_y"] < -0.10, f"Peto de receptor NO está al frente (-Y): {prot_b}"

    # Verificar BatStance derecho e izquierdo (barril arriba)
    for cname, bobj in [(act_bat_r, bat_r_obj), (act_bat_l, bat_l_obj)]:
        arm_obj.animation_data.action = cname
        bpy.context.scene.frame_set(1)
        dg = bpy.context.evaluated_depsgraph_get()
        bb = world_bounds(bobj, dg)
        span_z = bb["max_z"] - bb["min_z"]
        print(f"CHECK_BAT_UP ({cname.name}): min_z={bb['min_z']:.3f}, max_z={bb['max_z']:.3f}, span_z={span_z:.3f}")
        assert span_z > 0.35 and bb["max_z"] > 1.55, f"Bate en {cname.name} NO apunta hacia arriba: {bb}"

    # Verificar BatSwing frame 6 (cruzando frente al plato)
    arm_obj.animation_data.action = act_swing_r
    bpy.context.scene.frame_set(6)
    dg = bpy.context.evaluated_depsgraph_get()
    sb = world_bounds(bat_r_obj, dg)
    print(f"CHECK_BAT_SWING (f6): min_y={sb['min_y']:.3f}, max_y={sb['max_y']:.3f}")
    assert sb["min_y"] < -0.45, f"Bate en BatSwing f6 NO cruza al frente: {sb}"

    arm_obj.animation_data.action = None
    bpy.context.scene.frame_set(1)

    bpy.ops.export_scene.gltf(
        filepath=OUT_PLAYER_GLB,
        export_format="GLB",
        export_yup=True,
        export_animations=True,
        export_nla_strips=True,
        export_skins=True,
        export_normals=True,
    )
    print("MVP_HD_PLAYER_GLB_OK:", OUT_PLAYER_GLB, os.path.getsize(OUT_PLAYER_GLB))


def add_uv_arc(name, mat, r_in, r_out, z_bot, z_top, ang_start, ang_end, segments=48, center=(0.0, 0.0), u_repeat=1.0, v_repeat=1.0, flip_u=False, r_in_end=None):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()
    cx, cy = center
    thickness = max(0.2, r_out - r_in)
    ring_ib, ring_ob, ring_it, ring_ot, us = [], [], [], [], []
    for i in range(segments + 1):
        t = i / segments
        u_val = (1.0 - t) * u_repeat if flip_u else t * u_repeat
        us.append(u_val)
        a = ang_start + (ang_end - ang_start) * t
        ri = r_in + ((r_in_end - r_in) * t if r_in_end is not None else 0.0)
        ro = ri + thickness
        sx, cy_dir = math.sin(a), math.cos(a)
        ring_ib.append(bm.verts.new((cx + sx * ri, cy + cy_dir * ri, z_bot)))
        ring_ob.append(bm.verts.new((cx + sx * ro, cy + cy_dir * ro, z_bot)))
        ring_it.append(bm.verts.new((cx + sx * ri, cy + cy_dir * ri, z_top)))
        ring_ot.append(bm.verts.new((cx + sx * ro, cy + cy_dir * ro, z_top)))

    def uv_face(vs, uvs):
        f = bm.faces.new(vs)
        for lp, uvc in zip(f.loops, uvs):
            lp[uv].uv = uvc

    for i in range(segments):
        u0, u1 = us[i], us[i + 1]
        uv_face((ring_ib[i], ring_ib[i + 1], ring_it[i + 1], ring_it[i]), [(u0, 0.0), (u1, 0.0), (u1, v_repeat), (u0, v_repeat)])
        uv_face((ring_ob[i + 1], ring_ob[i], ring_ot[i], ring_ot[i + 1]), [(u1, 0.0), (u0, 0.0), (u0, v_repeat), (u1, v_repeat)])
        uv_face((ring_it[i], ring_it[i + 1], ring_ot[i + 1], ring_ot[i]), [(u0, 0.0), (u1, 0.0), (u1, v_repeat), (u0, v_repeat)])
        uv_face((ring_ob[i], ring_ob[i + 1], ring_ib[i + 1], ring_ib[i]), [(u0, 0.0), (u1, 0.0), (u1, 1.0), (u0, 1.0)])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return obj


def add_uv_slope_tier(name, mat, r_in, r_out, z_in, z_out, ang_start, ang_end, segments=48, center=(0.0, 0.0), u_repeat=10.0, v_repeat=3.0):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()
    cx, cy = center
    in_v, out_v, us = [], [], []
    for i in range(segments + 1):
        t = i / segments
        us.append(t * u_repeat)
        a = ang_start + (ang_end - ang_start) * t
        sx, cy_dir = math.sin(a), math.cos(a)
        in_v.append(bm.verts.new((cx + sx * r_in, cy + cy_dir * r_in, z_in)))
        out_v.append(bm.verts.new((cx + sx * r_out, cy + cy_dir * r_out, z_out)))
    for i in range(segments):
        u0, u1 = us[i], us[i + 1]
        f = bm.faces.new((in_v[i], in_v[i + 1], out_v[i + 1], out_v[i]))
        for lp, uvc in zip(f.loops, [(u0, 0.0), (u1, 0.0), (u1, v_repeat), (u0, v_repeat)]):
            lp[uv].uv = uvc
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return obj


def add_uv_box(name, mat, loc, scale, rot_z=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.rotation_euler = (0.0, 0.0, rot_z)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.data.materials.append(mat)
    if not obj.data.uv_layers:
        obj.data.uv_layers.new(name="UVMap")
    return obj


STADIUM_SPECS = [
    {
        "id": "quisqueya",
        "of_r": 107.6, "of_r_rf": 107.6, "wall_h": 3.85,
        "foul_dist": 76.2,
        "roof_color": (0.84, 0.86, 0.90), "steel_color": (0.76, 0.80, 0.86),
        "roof_start": 80, "roof_end": 280, "upper_deck": True,
        "fascia_color": (0.08, 0.25, 0.58), "fascia_em": (0.15, 0.45, 0.92),
        "trim_color": (0.95, 0.78, 0.10),
        "bleachers": [(-44, -12, 110.2, 122.0), (12, 44, 110.2, 122.0)],
        "towers": [(-48, 82, 0.45), (48, 82, -0.45), (-38, 22, 1.15), (38, 22, -1.15), (-32, -26, 2.2), (32, -26, -2.2), (-22, -40, 2.65), (22, -40, -2.65)],
        "landmark": "santo_domingo",
    },
    {
        "id": "cibao",
        "of_r": 102.0, "of_r_rf": 102.0, "wall_h": 3.65,
        "foul_dist": 72.1,
        "roof_color": (0.14, 0.15, 0.17), "steel_color": (0.94, 0.72, 0.08),
        "roof_start": 84, "roof_end": 276, "upper_deck": True,
        "fascia_color": (0.85, 0.62, 0.05), "fascia_em": (0.95, 0.70, 0.08),
        "trim_color": (0.96, 0.76, 0.08),
        # Estadio Cibao: enormes gradas continuas en LF y RF
        "bleachers": [(-44, -7, 104.2, 122.5), (7, 44, 104.2, 122.5)],
        "towers": [(-46, 78, 0.45), (46, 78, -0.45), (-38, 22, 1.15), (38, 22, -1.15), (-32, -26, 2.2), (32, -26, -2.2)],
        "landmark": "monumento_santiago",
    },
    {
        "id": "tetelo-vargas",
        "of_r": 102.0, "of_r_rf": 102.0, "wall_h": 3.55,
        "foul_dist": 72.1,
        "roof_color": (0.06, 0.44, 0.26), "steel_color": (0.86, 0.90, 0.88),
        "roof_start": 116, "roof_end": 244, "upper_deck": False,
        "fascia_color": (0.04, 0.36, 0.20), "fascia_em": (0.08, 0.58, 0.30),
        "trim_color": (0.95, 0.82, 0.16),
        "bleachers": [(-42, -22, 104.2, 113.0)],
        "towers": [(-44, 76, 0.45), (44, 76, -0.45), (-36, 20, 1.15), (36, 20, -1.15), (-30, -24, 2.2), (30, -24, -2.2)],
        "landmark": "san_pedro_palms",
    },
    {
        "id": "julian-javier",
        "of_r": 102.5, "of_r_rf": 98.5, "wall_h": 3.50,
        "foul_dist": 71.0,
        "roof_color": (0.48, 0.10, 0.16), "steel_color": (0.82, 0.72, 0.35),
        "roof_start": 112, "roof_end": 248, "upper_deck": False,
        "fascia_color": (0.45, 0.08, 0.14), "fascia_em": (0.72, 0.15, 0.22),
        "trim_color": (0.92, 0.72, 0.18),
        # Jardín derecho corto con terraza/bleacher
        "bleachers": [(14, 44, 101.2, 114.5)],
        "towers": [(-45, 76, 0.45), (45, 76, -0.45), (-36, 20, 1.15), (36, 20, -1.15), (-30, -24, 2.2), (30, -24, -2.2)],
        "landmark": "loma_quita_espuela",
    },
    {
        "id": "francisco-micheli",
        "of_r": 103.5, "of_r_rf": 103.5, "wall_h": 3.70,
        "foul_dist": 73.2,
        "roof_color": (0.88, 0.36, 0.06), "steel_color": (0.22, 0.25, 0.30),
        "roof_start": 114, "roof_end": 246, "upper_deck": False,
        "fascia_color": (0.82, 0.32, 0.04), "fascia_em": (0.95, 0.42, 0.08),
        "trim_color": (0.96, 0.48, 0.08),
        "bleachers": [(-40, -18, 105.5, 115.0), (18, 40, 105.5, 115.0)],
        "towers": [(-46, 78, 0.45), (46, 78, -0.45), (-36, 20, 1.15), (36, 20, -1.15), (-30, -24, 2.2), (30, -24, -2.2)],
        "landmark": "la_romana_corral",
    },
]


def build_lidom_stadium(spec):
    bpy.ops.wm.read_factory_settings(use_empty=True)

    m_concrete = make_mat("Mat_Concrete", (0.24, 0.26, 0.30), roughness=0.86)
    m_backstop = make_mat("Mat_BackstopWall", (0.10, 0.20, 0.38), roughness=0.68)
    m_crowd = make_mat("Mat_Crowd", (0.20, 0.25, 0.35), roughness=0.82)
    m_fascia = make_mat("Mat_FasciaRibbon", spec["fascia_color"], roughness=0.40, emission=spec["fascia_em"], emission_strength=0.65)
    m_wall_pad = make_mat("Mat_WallPad", (0.05, 0.24, 0.16), roughness=0.70)
    m_yellow = make_mat("Mat_YellowPad", spec["trim_color"], roughness=0.38)
    m_roof = make_mat("Mat_Roof", spec["roof_color"], roughness=0.52, metallic=0.20)
    m_steel = make_mat("Mat_Steel", spec["steel_color"], roughness=0.35, metallic=0.68)
    m_glass = make_mat("Mat_Glass", (0.14, 0.30, 0.48), roughness=0.14, metallic=0.35)
    m_net = make_mat("Mat_Net", (0.06, 0.08, 0.10), roughness=0.9, alpha=0.12)
    m_bench = make_mat("Mat_DugoutBench", (0.10, 0.24, 0.48), roughness=0.55)
    m_light = make_mat("Mat_LightEmissive", (1.0, 0.97, 0.86), roughness=0.2, emission=(1.0, 0.96, 0.84), emission_strength=3.5)
    m_eye = make_mat("Mat_BattersEye", (0.05, 0.10, 0.07), roughness=0.92)
    m_palm_trunk = make_mat("Mat_PalmTrunk", (0.32, 0.22, 0.14), roughness=0.9)
    m_palm_leaf = make_mat("Mat_PalmLeaf", (0.10, 0.38, 0.15), roughness=0.75)
    m_skyline = make_mat("Mat_Skyline", (0.12, 0.15, 0.22), roughness=0.70)
    m_monument = make_mat("Mat_MonumentWhite", (0.90, 0.90, 0.88), roughness=0.45, emission=(0.95, 0.90, 0.72), emission_strength=0.28)
    m_hill = make_mat("Mat_HillGreen", (0.06, 0.16, 0.09), roughness=0.90)
    m_flag = make_mat("Mat_FlagRD", (0.05, 0.20, 0.65), roughness=0.65)

    # 1. Backstop amplio (7.4m detrás de Home) para CERO obstrucción
    add_uv_arc("BackstopWall", m_backstop, 7.4, 7.9, 0.0, 1.15, math.pi * 0.60, math.pi * 1.40, segments=32, center=(0.0, 0.0), u_repeat=1.0, v_repeat=1.0, flip_u=False)
    add_uv_arc("BackstopNet", m_net, 7.55, 7.60, 1.15, 9.2, math.pi * 0.62, math.pi * 1.38, segments=24, center=(0.0, 0.0))

    # 2. Gradas alejadas del cuadro + Fascia LED + Techo según diseño del estadio
    a_start = math.radians(66)
    a_end = math.radians(294)
    add_uv_slope_tier("LowerDeckCrowd", m_crowd, 26.5, 41.5, 1.2, 8.2, a_start, a_end, segments=52, center=(0.0, 10.0), u_repeat=15.0, v_repeat=3.0)
    add_uv_arc("FasciaRibbon", m_fascia, 41.2, 41.8, 8.8, 10.6, a_start, a_end, segments=48, center=(0.0, 10.0), u_repeat=4.0, v_repeat=1.0, flip_u=False)
    if spec["upper_deck"]:
        add_uv_slope_tier("UpperDeckCrowd", m_crowd, 42.2, 54.0, 11.2, 17.8, a_start, a_end, segments=52, center=(0.0, 10.0), u_repeat=15.0, v_repeat=2.5)
    else:
        add_uv_slope_tier("UpperDeckCrowd", m_crowd, 42.2, 51.0, 11.2, 15.6, math.radians(108), math.radians(252), segments=32, center=(0.0, 10.0), u_repeat=9.0, v_repeat=2.0)

    add_uv_arc("PressBoxGlass", m_glass, 51.5, 54.0, 16.2, 19.6, math.radians(144), math.radians(216), segments=20, center=(0.0, 10.0))
    add_uv_arc("StadiumRoofCanopy", m_roof, 38.0, 56.5, 21.0, 21.8, math.radians(spec["roof_start"]), math.radians(spec["roof_end"]), segments=48, center=(0.0, 10.0))
    rib_step = 12 if spec["id"] == "quisqueya" else 16
    for deg in range(spec["roof_start"] + 4, spec["roof_end"] - 2, rib_step):
        ang = math.radians(deg)
        rx = math.sin(ang) * 47.0
        ry = 10.0 + math.cos(ang) * 47.0
        add_uv_box(f"RoofRib_{deg}", m_steel, (rx, ry, 20.7), (0.6, 18.5, 0.9), rot_z=-ang)

    # 3. Dugouts bajos (±21.8m)
    for sign, label in [(-1, "3B"), (1, "1B")]:
        ang = -sign * math.radians(45)
        cx, cy = sign * 21.8, 8.8
        add_uv_box(f"DugoutBack_{label}", m_concrete, (cx + sign * 1.4, cy - 1.4, 0.72), (1.0, 12.5, 1.45), rot_z=ang)
        add_uv_box(f"DugoutRoof_{label}", m_roof, (cx + sign * 0.6, cy - 0.6, 1.50), (2.6, 12.8, 0.18), rot_z=ang)
        add_uv_box(f"DugoutBench_{label}", m_bench, (cx + sign * 0.8, cy - 0.8, 0.42), (0.6, 10.8, 0.48), rot_z=ang)
        add_uv_box(f"DugoutRail_{label}", m_yellow, (cx - sign * 0.4, cy + 0.4, 0.85), (0.14, 12.2, 0.12), rot_z=ang)

    # 4. Barda de Outfield + Bleachers propios de cada estadio
    of_start = math.radians(-45)
    of_end = math.radians(45)
    of_r = spec["of_r"]
    of_r_rf = spec["of_r_rf"]
    wh = spec["wall_h"]
    add_uv_arc("OutfieldWall", m_wall_pad, of_r, of_r + 1.0, 0.0, wh, of_start, of_end, segments=52, center=(0.0, 0.0), u_repeat=1.0, v_repeat=1.0, r_in_end=of_r_rf)
    add_uv_arc("OutfieldTopRail", m_yellow, of_r - 0.15, of_r + 1.15, wh, wh + 0.35, of_start, of_end, segments=52, center=(0.0, 0.0), r_in_end=of_r_rf - 0.15)

    for bi, (b_deg0, b_deg1, r_in, r_out) in enumerate(spec["bleachers"]):
        add_uv_slope_tier(f"BleacherCrowd_{bi}", m_crowd, r_in, r_out, 3.4, 9.8, math.radians(b_deg0), math.radians(b_deg1), segments=24, center=(0.0, 0.0), u_repeat=7.0, v_repeat=2.2)

    # 5. Batter's Eye + Jumbotron + Bandera Dominicana
    eye_y = (of_r + of_r_rf) * 0.5 + 2.4
    add_uv_box("BattersEye", m_eye, (0.0, eye_y, 5.2), (24.0, 1.8, 10.4))
    add_uv_box("FlagPole_RD", m_steel, (0.0, eye_y + 1.4, 12.0), (0.24, 0.24, 24.0))
    add_uv_box("Flag_RD", m_flag, (2.2, eye_y + 1.4, 22.0), (4.2, 0.08, 2.6))

    jb_y = of_r + 5.2
    add_uv_box("JumbotronFrame", m_steel, (-28.0, jb_y, 14.5), (26.0, 1.6, 11.2), rot_z=math.radians(15))
    add_uv_box("JumbotronLegL", m_steel, (-37.0, jb_y + 2.2, 5.0), (1.1, 1.1, 10.0))
    add_uv_box("JumbotronLegR", m_steel, (-19.0, jb_y - 2.4, 5.0), (1.1, 1.1, 10.0))

    # 6. Postes de Foul
    fd = spec["foul_dist"]
    for sign, lbl in [(-1, "LF"), (1, "RF")]:
        fx, fy = sign * fd, fd
        add_uv_box(f"FoulPole_{lbl}", m_yellow, (fx, fy, 8.0), (0.30, 0.30, 16.0))
        add_uv_box(f"FoulWing_{lbl}", m_yellow, (fx - sign * 0.45, fy - 0.45, 11.0), (0.06, 1.0, 9.0), rot_z=sign * math.radians(45))

    # 7. Torres de Iluminación
    for idx, (tx, ty, rot) in enumerate(spec["towers"]):
        add_uv_box(f"LightMast_{idx}", m_steel, (tx, ty, 17.0), (1.0, 1.0, 34.0))
        add_uv_box(f"LightHead_{idx}", m_steel, (tx, ty, 34.0), (7.5, 1.4, 3.2), rot_z=rot)
        add_uv_box(f"LightEmissive_{idx}", m_light, (tx * 0.985, ty * 0.985, 33.8), (6.8, 0.4, 2.5), rot_z=rot)

    # 8. Palmeras y Entorno Dominicano Único por Estadio
    palms = [(-65, 126, 13), (-45, 132, 15), (25, 130, 14), (48, 128, 13), (68, 120, 14)]
    if spec["landmark"] == "san_pedro_palms":
        palms += [(-78, 115, 14), (-22, 128, 15), (14, 128, 14), (78, 114, 13)]
    for idx, (px, py, h) in enumerate(palms):
        add_uv_box(f"PalmTrunk_{idx}", m_palm_trunk, (px, py, h * 0.5), (0.50, 0.50, h))
        for k in range(8):
            ang = k * (2 * math.pi / 8)
            add_uv_box(f"PalmLeaf_{idx}_{k}", m_palm_leaf, (px + math.cos(ang) * 2.0, py + math.sin(ang) * 2.0, h - 0.2), (3.6, 0.75, 0.18), rot_z=ang)

    lm = spec["landmark"]
    if lm == "santo_domingo":
        for idx, (bx, by, bw, bh) in enumerate([(-92, 168, 18, 30), (-58, 178, 22, 40), (-14, 184, 26, 32), (34, 174, 20, 44), (78, 166, 24, 34)]):
            add_uv_box(f"CitySkyline_{idx}", m_skyline, (bx, by, bh * 0.5), (bw, 16.0, bh))
    elif lm == "monumento_santiago":
        # Colina + Monumento a los Héroes de la Restauración
        add_uv_box("CibaoHill_Main", m_hill, (22.0, 176.0, 9.0), (140.0, 42.0, 18.0))
        add_uv_box("MonumentoBase", m_monument, (22.0, 170.0, 20.0), (16.0, 16.0, 5.0))
        add_uv_box("MonumentoBody", m_monument, (22.0, 170.0, 35.0), (9.5, 9.5, 26.0))
        add_uv_box("MonumentoCrown", m_monument, (22.0, 170.0, 50.5), (6.0, 6.0, 6.0))
        add_uv_box("MonumentoSpire", m_monument, (22.0, 170.0, 56.0), (2.2, 2.2, 5.5))
        for idx, (bx, by, bw, bh) in enumerate([(-76, 172, 20, 24), (-42, 176, 18, 22), (76, 170, 22, 26)]):
            add_uv_box(f"CitySkyline_{idx}", m_skyline, (bx, by, bh * 0.5), (bw, 14.0, bh))
    elif lm == "loma_quita_espuela":
        for idx, (hx, hy, hw, hh) in enumerate([(-88, 172, 72, 26), (-20, 182, 86, 38), (54, 176, 78, 30)]):
            add_uv_box(f"HillRidge_{idx}", m_hill, (hx, hy, hh * 0.5), (hw, 34.0, hh), rot_z=0.12 * (idx - 1))
    elif lm == "la_romana_corral":
        for idx, (bx, by, bw, bh) in enumerate([(-74, 168, 24, 16), (-28, 175, 18, 22), (42, 172, 22, 18)]):
            add_uv_box(f"CitySkyline_{idx}", m_skyline, (bx, by, bh * 0.5), (bw, 14.0, bh))
        add_uv_box("RomanaChimney_1", m_steel, (70.0, 170.0, 16.0), (2.6, 2.6, 32.0))
        add_uv_box("RomanaChimney_2", m_steel, (78.0, 172.0, 14.0), (2.4, 2.4, 28.0))
    else:
        for idx, (bx, by, bw, bh) in enumerate([(-68, 170, 22, 14), (-18, 176, 24, 16), (52, 172, 20, 14)]):
            add_uv_box(f"CitySkyline_{idx}", m_skyline, (bx, by, bh * 0.5), (bw, 14.0, bh))

    out_path = os.path.join(OUT_DIR, f"stadium_{spec['id']}.glb")
    bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", export_yup=True, export_normals=True)
    print("MVP_HD_STADIUM_GLB_OK:", out_path, os.path.getsize(out_path))
    if spec["id"] == "quisqueya":
        shutil.copyfile(out_path, OUT_STADIUM_GLB)
        print("COPIED_DEFAULT_STADIUM_GLB_OK:", OUT_STADIUM_GLB, os.path.getsize(OUT_STADIUM_GLB))


if __name__ == "__main__":
    build_watertight_baseball_player()

