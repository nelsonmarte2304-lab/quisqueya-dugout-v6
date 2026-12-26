import bpy
import bmesh
import math
import os
import shutil
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

APP_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_DIR = os.path.join(APP_DIR, "assets", "3d")
os.makedirs(OUT_DIR, exist_ok=True)
OUT_DEFAULT_GLB = os.path.join(OUT_DIR, "lidom_stadium.glb")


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


def add_uv_arc(name, mat, r_in, r_out, z_bot, z_top, ang_start, ang_end, segments=48, center=(0.0, 0.0), u_repeat=1.0, v_repeat=1.0, flip_u=False, r_in_end=None):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()
    cx, cy = center
    thickness = max(0.08, r_out - r_in)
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
        f.smooth = True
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


def add_uv_panel(name, mat, loc, width, height, rot_z=0.0, tilt_x=0.0):
    """Panel publicitario / pantalla plana con UVs exactos 0..1 mirando hacia el diamante."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()
    hw = width * 0.5
    hh = height * 0.5
    # En local: frente hacia -Y (hacia Home Plate cuando está en los jardines), X de -hw a +hw, Z de -hh a +hh
    v0 = bm.verts.new((-hw, 0.0, -hh))
    v1 = bm.verts.new((hw, 0.0, -hh))
    v2 = bm.verts.new((hw, 0.0, hh))
    v3 = bm.verts.new((-hw, 0.0, hh))
    f = bm.faces.new((v0, v1, v2, v3))
    for lp, uvc in zip(f.loops, [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]):
        lp[uv].uv = uvc
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj.location = loc
    obj.rotation_euler = (tilt_x, 0.0, rot_z)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.select_set(False)
    return obj


def add_uv_box(name, mat, loc, scale, rot=(0.0, 0.0, 0.0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    if isinstance(rot, (int, float)):
        obj.rotation_euler = (0.0, 0.0, float(rot))
    else:
        obj.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.data.materials.append(mat)
    if not obj.data.uv_layers:
        obj.data.uv_layers.new(name="UVMap")
    return obj


def add_cylinder_disc(name, mat, loc, radius, height, segments=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=segments, radius=radius, depth=height, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def add_world_uv_disc(name, mat, loc, radius, height, segments=48, uv_scale=0.04):
    """Disco cilíndrico con UVs planares a escala real para texturas PBR sin estiramiento."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()
    cx, cy, cz = loc
    hz = height * 0.5
    top_ctr = bm.verts.new((cx, cy, cz + hz))
    bot_ctr = bm.verts.new((cx, cy, cz - hz))
    top_ring, bot_ring = [], []
    for i in range(segments):
        a = 2.0 * math.pi * i / segments
        vx = cx + math.cos(a) * radius
        vy = cy + math.sin(a) * radius
        top_ring.append(bm.verts.new((vx, vy, cz + hz)))
        bot_ring.append(bm.verts.new((vx, vy, cz - hz)))
    for i in range(segments):
        ni = (i + 1) % segments
        f_top = bm.faces.new((top_ctr, top_ring[i], top_ring[ni]))
        for lp in f_top.loops:
            lp[uv].uv = (lp.vert.co.x * uv_scale, lp.vert.co.y * uv_scale)
        f_bot = bm.faces.new((bot_ctr, bot_ring[ni], bot_ring[i]))
        for lp in f_bot.loops:
            lp[uv].uv = (lp.vert.co.x * uv_scale, lp.vert.co.y * uv_scale)
        f_side = bm.faces.new((bot_ring[i], bot_ring[ni], top_ring[ni], top_ring[i]))
        for lp in f_side.loops:
            lp[uv].uv = (lp.vert.co.x * uv_scale, lp.vert.co.z * uv_scale)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return obj


def add_building_box(name, mat, loc, scale, rot=0.0, tile_w=14.0, tile_h=18.0):
    """Edificio urbano con UVs proporcionales al tamaño real en metros para ventanas nítidas."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()
    sx, sy, sz = scale
    hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
    v = [
        bm.verts.new((-hx, -hy, -hz)), bm.verts.new(( hx, -hy, -hz)),
        bm.verts.new(( hx,  hy, -hz)), bm.verts.new((-hx,  hy, -hz)),
        bm.verts.new((-hx, -hy,  hz)), bm.verts.new(( hx, -hy,  hz)),
        bm.verts.new(( hx,  hy,  hz)), bm.verts.new((-hx,  hy,  hz)),
    ]
    faces_spec = [
        ((v[0], v[1], v[5], v[4]), sx / tile_w, sz / tile_h),
        ((v[1], v[2], v[6], v[5]), sy / tile_w, sz / tile_h),
        ((v[2], v[3], v[7], v[6]), sx / tile_w, sz / tile_h),
        ((v[3], v[0], v[4], v[7]), sy / tile_w, sz / tile_h),
        ((v[4], v[5], v[6], v[7]), 0.15, 0.15),
        ((v[3], v[2], v[1], v[0]), 0.15, 0.15),
    ]
    for vs, uw, vh in faces_spec:
        f = bm.faces.new(vs)
        for lp, uvc in zip(f.loops, [(0.0, 0.0), (uw, 0.0), (uw, vh), (0.0, vh)]):
            lp[uv].uv = uvc
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj.location = loc
    obj.rotation_euler = (0.0, 0.0, float(rot))
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.select_set(False)
    return obj


def build_organic_tree_canopy(name, mat, loc, radius=2.8, height=3.6, seed=0):
    """Copa de árbol orgánica multi-lóbulo usando icosferas suavizadas."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()
    cx, cy, cz = loc
    lobes = [
        (0.0, 0.0, height * 0.16, radius * 0.72, 0.88),
        (-radius * 0.42, radius * 0.22, -height * 0.05, radius * 0.56, 0.78),
        (radius * 0.44, -radius * 0.18, -height * 0.04, radius * 0.58, 0.80),
        (0.08 * radius, -radius * 0.40, height * 0.06, radius * 0.52, 0.76),
    ]
    ang_off = (seed % 11) * 0.57
    ca, sa = math.cos(ang_off), math.sin(ang_off)
    for li, (ox, oy, oz, r_lobe, z_stretch) in enumerate(lobes):
        rx = ox * ca - oy * sa
        ry = ox * sa + oy * ca
        ret = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r_lobe)
        for v in ret["verts"]:
            n_val = math.sin(v.co.x * 1.9 + seed + li) * math.cos(v.co.y * 2.1 - li)
            disp = 1.0 + 0.14 * n_val
            v.co.x = cx + rx + v.co.x * disp
            v.co.y = cy + ry + v.co.y * disp
            v.co.z = cz + oz + v.co.z * z_stretch * disp
    for f in bm.faces:
        f.smooth = True
        for lp in f.loops:
            lp[uv].uv = (lp.vert.co.x * 0.12, lp.vert.co.y * 0.12)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return obj


def build_arched_palm_frond(name, mat, base_loc, angle_rad, length=4.2, arch_lift=0.85, arch_drop=1.55):
    """Penca de palmera arqueada en 4 tramos con sección en V suave y punta afinada."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()

    bx, by, bz = base_loc
    dx, dy = math.cos(angle_rad), math.sin(angle_rad)
    px, py = -dy, dx

    # 5 estaciones a lo largo de la penca (4 tramos): (dist_frac, z_off, half_width, v_drop)
    stations = [
        (0.00,  0.00, 0.18, 0.04),
        (0.26,  arch_lift * 0.85, 0.44, 0.12),
        (0.54,  arch_lift * 0.92 - arch_drop * 0.18, 0.48, 0.16),
        (0.80,  arch_lift * 0.35 - arch_drop * 0.65, 0.34, 0.12),
        (1.00, -arch_drop, 0.06, 0.04),
    ]
    rings = []
    for df, z_off, hw, vd in stations:
        r_dist = df * length
        cx = bx + dx * r_dist
        cy = by + dy * r_dist
        cz = bz + z_off
        v_l = bm.verts.new((cx - px * hw, cy - py * hw, cz - vd))
        v_c = bm.verts.new((cx, cy, cz))
        v_r = bm.verts.new((cx + px * hw, cy + py * hw, cz - vd))
        rings.append((v_l, v_c, v_r, df))

    for i in range(len(rings) - 1):
        l0, c0, r0, u0 = rings[i]
        l1, c1, r1, u1 = rings[i + 1]
        for vs, uvs in [
            ((l0, c0, c1, l1), [(u0, 0.0), (u0, 0.5), (u1, 0.5), (u1, 0.0)]),
            ((c0, r0, r1, c1), [(u0, 0.5), (u0, 1.0), (u1, 1.0), (u1, 0.5)]),
        ]:
            f = bm.faces.new(vs)
            f.smooth = True
            for lp, uvc in zip(f.loops, uvs):
                lp[uv].uv = uvc

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return obj


def make_tessellated_ground_mesh(name, mat, loops_2d, z_height=0.0, uv_scale=0.075):
    """
    Crea una malla plana 100% estanca (sin solapamientos ni z-fighting) a partir de
    [contorno_exterior, agujero_1, agujero_2, ...] usando tessellate_polygon de Blender.
    """
    vec_loops = [[Vector((p[0], p[1])) for p in lp] for lp in loops_2d]
    tris = tessellate_polygon(vec_loops)
    assert len(tris) > 0, f"Fallo al triangular {name}"

    flat_pts = [pt for lp in loops_2d for pt in lp]
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    bm_verts = [bm.verts.new((x, y, z_height)) for (x, y) in flat_pts]
    for i0, i1, i2 in tris:
        if i0 == i1 or i1 == i2 or i0 == i2:
            continue
        v0, v1, v2 = bm_verts[i0], bm_verts[i1], bm_verts[i2]
        try:
            f = bm.faces.new((v0, v1, v2))
        except ValueError:
            continue
        f.normal_update()
        if f.normal.z < 0:
            f.normal_flip()
        for lp in f.loops:
            co = lp.vert.co
            lp[uv_layer].uv = (co.x * uv_scale, co.y * uv_scale)

    bm.to_mesh(mesh)
    bm.free()
    return obj


def build_official_lidom_field(spec, m_grass, m_dirt, m_clay):
    """
    Construye el terreno oficial reglamentario MLB/LIDOM sin z-fighting:
    1. Arco continuo de tierra del infield de 95 pies (28.956 m) centrado en (0, 18.44),
       pasando ~11 m por detrás de 1ra y 3ra base hacia territorio foul, conectado con
       los basepaths de 6 pies, el círculo de Home de 26 pies (r = 3.962 m) y el área del backstop.
    2. Isla interior de césped (InnerInfieldGrass) con cutouts circulares cóncavos (r = 3.962 m)
       alrededor de Home, 1B, 2B y 3B, más agujero exacto de 18 pies de diámetro (r = 2.743 m)
       para el montículo de arcilla (10 pulgadas = 0.254 m de altura).
    3. Zona de seguridad (WarningTrack) ajustada al contorno real de la barda y césped exterior estanco.
    """
    s2 = math.sqrt(2.0)
    L = 19.40 * s2          # 27.4357 m (90 pies exactos)
    d = 0.9144              # 3 pies exactos hacia adentro (mitad del camino de 6 pies)
    R_cut = 3.9624          # 13 pies de radio en cutouts de bases y círculo de 26 pies en Home
    u_cut = math.sqrt(R_cut * R_cut - d * d)

    def uv_to_xy(u, v):
        return ((u - v) / s2, (u + v) / s2)

    # --- A. Contorno exacto de la Isla de Césped Interior (con cutouts redondeados en las 4 bases) ---
    inner_grass_pts = []
    arc_steps = 14

    # Esquina Home (0, 0): desde (u_cut, d) hasta (d, u_cut)? Recorremos CCW en (u, v):
    # 1) Borde Home -> 1B: v = d, u va de u_cut a L - u_cut
    # 2) Cutout cóncavo en 1B (centro (L, 0)): de (L - u_cut, d) a (L - d, u_cut)
    a0_1b = math.atan2(d, -u_cut)       # ~166°
    a1_1b = math.atan2(u_cut, -d)       # ~103°
    for i in range(arc_steps + 1):
        a = a0_1b + (a1_1b - a0_1b) * (i / arc_steps)
        inner_grass_pts.append(uv_to_xy(L + R_cut * math.cos(a), 0.0 + R_cut * math.sin(a)))

    # 3) Cutout cóncavo en 2B (centro (L, L)): de (L - d, L - u_cut) a (L - u_cut, L - d)
    a0_2b = math.atan2(-u_cut, -d)      # ~-103°
    a1_2b = math.atan2(-d, -u_cut)      # ~-166°
    for i in range(arc_steps + 1):
        a = a0_2b + (a1_2b - a0_2b) * (i / arc_steps)
        inner_grass_pts.append(uv_to_xy(L + R_cut * math.cos(a), L + R_cut * math.sin(a)))

    # 4) Cutout cóncavo en 3B (centro (0, L)): de (u_cut, L - d) a (d, L - u_cut)
    a0_3b = math.atan2(-d, u_cut)       # ~-14°
    a1_3b = math.atan2(-u_cut, d)       # ~-77°
    for i in range(arc_steps + 1):
        a = a0_3b + (a1_3b - a0_3b) * (i / arc_steps)
        inner_grass_pts.append(uv_to_xy(0.0 + R_cut * math.cos(a), L + R_cut * math.sin(a)))

    # 5) Cutout cóncavo en Home (centro (0, 0)): de (d, u_cut) a (u_cut, d)
    a0_hm = math.atan2(u_cut, d)        # ~77°
    a1_hm = math.atan2(d, u_cut)        # ~14°
    for i in range(arc_steps + 1):
        a = a0_hm + (a1_hm - a0_hm) * (i / arc_steps)
        inner_grass_pts.append(uv_to_xy(0.0 + R_cut * math.cos(a), 0.0 + R_cut * math.sin(a)))

    # --- B. Agujero exacto del Montículo de 18 pies de diámetro (r = 2.7432 m) en (0, 18.44) ---
    R_mound = 2.7432
    mound_cy = 18.44
    mound_hole_pts = [
        (math.cos(2.0 * math.pi * i / 36) * R_mound, mound_cy + math.sin(2.0 * math.pi * i / 36) * R_mound)
        for i in range(36)
    ]

    make_tessellated_ground_mesh("InnerInfieldGrass", m_grass, [inner_grass_pts, mound_hole_pts], z_height=0.004)

    # Montículo 3D elevado (18 pies de diámetro, 10 pulgadas = 0.254 m de altura oficial) encajado sin solapar
    mesh_m = bpy.data.meshes.new("PitchersMoundClay")
    obj_m = bpy.data.objects.new("PitchersMoundClay", mesh_m)
    bpy.context.collection.objects.link(obj_m)
    obj_m.data.materials.append(m_clay)
    bm_m = bmesh.new()
    uv_m = bm_m.loops.layers.uv.verify()
    m_rings_spec = [(0.001, 0.258), (0.88, 0.256), (1.45, 0.195), (2.15, 0.095), (R_mound, 0.004)]
    m_segs = 36
    m_rings = []
    for r_val, z_val in m_rings_spec:
        ring = []
        for s in range(m_segs):
            ang = 2.0 * math.pi * s / m_segs
            vx = math.cos(ang) * r_val
            vy = mound_cy + math.sin(ang) * r_val
            ring.append(bm_m.verts.new((vx, vy, z_val)))
        m_rings.append(ring)
    for ri in range(len(m_rings) - 1):
        rA, rB = m_rings[ri], m_rings[ri + 1]
        for s in range(m_segs):
            ns = (s + 1) % m_segs
            f = bm_m.faces.new((rA[s], rB[s], rB[ns], rA[ns]))
            f.smooth = True
            for lp in f.loops:
                lp[uv_m].uv = (lp.vert.co.x * 0.16, lp.vert.co.y * 0.16)
    bmesh.ops.recalc_face_normals(bm_m, faces=bm_m.faces)
    bm_m.to_mesh(mesh_m)
    bm_m.free()

    # --- C. Contorno Exterior Reglamentario del Skinned Infield (Arco de 95 pies = 28.956 m) ---
    # Lado foul del camino de bases: desplazado d_foul = 1.05 m (~3.45 pies) perpendicular hacia foul -> y = |x| - 1.485
    R_infield = 28.956
    foul_shift = 1.485
    # Intersección exacta de x^2 + (x - foul_shift - 18.44)^2 = R_infield^2
    k_val = foul_shift + mound_cy  # 19.925
    disc = k_val * k_val - 2.0 * (k_val * k_val - R_infield * R_infield)
    # 2x^2 - 2*k*x + k^2 - R^2 = 0 -> x = (k + sqrt(2*R^2 - k^2)) / 2
    x_arc_end = 0.5 * (k_val + math.sqrt(2.0 * R_infield * R_infield - k_val * k_val))
    y_arc_end = x_arc_end - foul_shift
    theta_max = math.atan2(x_arc_end, y_arc_end - mound_cy)  # ~74.1 grados: pasa 11 m detrás de 1B y 3B!

    skinned_outer = []
    # 1) Arco continuo de 95 pies desde 3B (-theta_max) hasta 1B (+theta_max)
    n_arc = 68
    for i in range(n_arc + 1):
        th = -theta_max + (2.0 * theta_max) * (i / n_arc)
        skinned_outer.append((math.sin(th) * R_infield, mound_cy + math.cos(th) * R_infield))

    # 2) Bajar paralelo a la línea de 1B (en foul) hasta el círculo de 26 pies de Home (r = 3.9624 m)
    # Intersección de y = x - foul_shift con x^2 + y^2 = R_cut^2
    x_hm_join = 0.5 * (foul_shift + math.sqrt(2.0 * R_cut * R_cut - foul_shift * foul_shift))
    y_hm_join = x_hm_join - foul_shift
    skinned_outer.append((x_hm_join, y_hm_join))

    # 3) Cerrar suavemente el círculo de Home Plate de 26 pies (r = 3.9624 m), dejando césped foul real detrás del plato
    hm_a0 = math.atan2(x_hm_join, y_hm_join)
    hm_a1 = math.atan2(-x_hm_join, y_hm_join) + 2.0 * math.pi  # sentido horario pasando por atrás (0, -R_cut)
    for i in range(1, 16):
        ha = hm_a0 + (hm_a1 - hm_a0) * (i / 16)
        skinned_outer.append((math.sin(ha) * R_cut, math.cos(ha) * R_cut))

    # 4) Subir paralelo a la línea de 3B (en foul) hasta cerrar en (-x_arc_end, y_arc_end)
    skinned_outer.append((-x_hm_join, y_hm_join))

    make_tessellated_ground_mesh("SkinnedInfieldDirt", m_dirt, [skinned_outer, inner_grass_pts], z_height=0.004)

    # Disco fino de arcilla compactada sobre la zona de bateo / plato (dentro de la tierra, sin z-fighting con césped)
    home_clay_pts = [
        (math.cos(2.0 * math.pi * i / 36) * 3.82, math.sin(2.0 * math.pi * i / 36) * 3.82)
        for i in range(36)
    ]
    make_tessellated_ground_mesh("HomePlateClayCircle", m_clay, [home_clay_pts], z_height=0.007, uv_scale=0.14)

    # --- D. Warning Track Perimetral Exacto + Césped Exterior Estanco (0 solapamientos) ---
    of_lf = spec["of_r"]
    of_cf = spec["of_r_cf"]
    of_rf = spec["of_r_rf"]

    def of_radius_at(t):
        if t <= 0.5:
            return of_lf + (of_cf - of_lf) * math.sin((t * 2.0) * math.pi * 0.5)
        return of_cf + (of_rf - of_cf) * (1.0 - math.cos(((t - 0.5) * 2.0) * math.pi * 0.5))

    # Polígono exterior del terreno (encerrado por la barda de jardines y el perímetro real de la herradura/alas)
    field_outer = []
    wt_outer = []
    wt_inner = []
    of_segs = 56
    for i in range(of_segs + 1):
        t = i / of_segs
        a = math.radians(-45.0 + 90.0 * t)
        r_wall = of_radius_at(t) + 0.15
        r_wt_in = of_radius_at(t) - 5.4
        sx, cy_d = math.sin(a), math.cos(a)
        wt_outer.append((sx * r_wall, cy_d * r_wall))
        wt_inner.append((sx * r_wt_in, cy_d * r_wt_in))
        field_outer.append((sx * r_wt_in, cy_d * r_wt_in))

    # Warning track de los jardines (franja entre wt_outer y wt_inner)
    wt_poly = wt_outer + list(reversed(wt_inner))
    make_tessellated_ground_mesh("OutfieldWarningTrack", m_dirt, [wt_poly], z_height=0.004)

    # Cerrar el contorno del césped foul detrás del plato siguiendo la herradura real (alas 1B/3B + curva backstop)
    fd_edge = spec.get("foul_dist", 72.1) + 1.2
    r_bs_g = spec.get("backstop_m", 14.6) + 0.65
    s2_g = math.sqrt(2.0)
    wing_len_g = spec.get("wing_len", 56.0)
    # Extremo 1B -> ala recta 1B -> arco backstop (135° -> 225°) -> ala recta 3B -> extremo 3B
    field_outer.append((fd_edge, fd_edge - 2.4))
    field_outer.append(((r_bs_g + wing_len_g) / s2_g, (wing_len_g - r_bs_g) / s2_g))
    for i in range(25):
        ang = math.radians(135.0 + 90.0 * (i / 24))
        field_outer.append((math.sin(ang) * r_bs_g, math.cos(ang) * r_bs_g))
    field_outer.append((-(r_bs_g + wing_len_g) / s2_g, (wing_len_g - r_bs_g) / s2_g))
    field_outer.append((-fd_edge, fd_edge - 2.4))

    make_tessellated_ground_mesh("OutfieldAndFoulGrass", m_grass, [field_outer, skinned_outer], z_height=0.004)


def build_organic_hill(name, mat, cx, cy, rx, ry, height, z_base=-0.25, rings=7, segs=24):
    """Construye una colina orgánica elíptica suavizada para que ningún hito flote en el aire."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)

    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()
    top_v = bm.verts.new((cx, cy, z_base + height))
    ring_verts = []
    for ri in range(1, rings + 1):
        t = ri / rings
        # Perfil coseno suave hasta z_base
        z_val = z_base + height * (math.cos(t * math.pi * 0.5) ** 1.35)
        ring = []
        for si in range(segs):
            ang = 2.0 * math.pi * si / segs
            vx = cx + math.cos(ang) * rx * t
            vy = cy + math.sin(ang) * ry * t
            ring.append(bm.verts.new((vx, vy, z_val)))
        ring_verts.append(ring)

    # Tapa superior (triángulos desde top_v al primer anillo)
    r0 = ring_verts[0]
    for si in range(segs):
        ns = (si + 1) % segs
        f = bm.faces.new((top_v, r0[si], r0[ns]))
        f.smooth = True
        for lp in f.loops:
            lp[uv].uv = (lp.vert.co.x * 0.02, lp.vert.co.y * 0.02)

    # Anillos intermedios
    for ri in range(len(ring_verts) - 1):
        rA, rB = ring_verts[ri], ring_verts[ri + 1]
        for si in range(segs):
            ns = (si + 1) % segs
            f = bm.faces.new((rA[si], rB[si], rB[ns], rA[ns]))
            f.smooth = True
            for lp in f.loops:
                lp[uv].uv = (lp.vert.co.x * 0.02, lp.vert.co.y * 0.02)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return obj


def build_bullpen_complex(
    name_prefix,
    origin_xy,
    angle_rad,
    m_clay,
    m_grass,
    m_white,
    m_dugout_trim,
    m_roof,
    m_steel,
    m_rail,
    m_net,
    m_concrete,
    has_rear_wall=True,
    has_front_fence=True,
):
    """
    Construye un bullpen al aire libre completo con:
    - Zona de césped/arcilla, 2 montículos cilíndricos, 2 gomas y 2 platos de home
    - Zona de bancas cubierta (tejadillo inclinado + banca con respaldar + caja/cooler)
    - Baranda metálica / malla visible hacia el terreno
    En local del bullpen: eje X = ancho transversal (~5.2 m), eje Y = largo de lanzamiento (~21 m).
    El lado hacia el terreno es -X o +X según orientación, pero colocando la banca en +X local (atrás)
    y la verja frontal en -X local (hacia el campo) podemos orientar angle_rad libremente.
    """
    ox, oy = origin_xy
    ca, sa = math.cos(angle_rad), math.sin(angle_rad)

    def to_world(lx, ly):
        return (ox + lx * ca - ly * sa, oy + lx * sa + ly * ca)

    # Plataforma base de grama sintética/natural + franja de arcilla para lomitas y platos
    add_uv_box(f"{name_prefix}_GrassPad", m_grass, (*to_world(0.0, 0.0), 0.022), (5.4, 21.5, 0.044), rot=angle_rad)
    add_uv_box(f"{name_prefix}_ClayStrip", m_clay, (*to_world(-0.35, 0.0), 0.032), (3.4, 19.2, 0.048), rot=angle_rad)

    # Dos montículos + dos platos de home
    for lx_off in (-1.20, 0.65):
        mx, my = to_world(lx_off, -6.2)
        add_cylinder_disc(f"{name_prefix}_Mound_{lx_off:.2f}", m_clay, (mx, my, 0.12), 1.02, 0.22, segments=18)
        add_uv_box(f"{name_prefix}_Rubber_{lx_off:.2f}", m_white, (mx, my, 0.24), (0.54, 0.14, 0.03), rot=angle_rad)
        hx, hy = to_world(lx_off, 6.2)
        add_uv_box(f"{name_prefix}_Plate_{lx_off:.2f}", m_white, (hx, hy, 0.06), (0.42, 0.42, 0.03), rot=angle_rad)

    # Zona de Bancas Cubierta (Bullpen Shelter) en el borde trasero (+X local)
    bx, by = to_world(2.15, 0.0)
    add_uv_box(f"{name_prefix}_BenchBase", m_concrete, (bx, by, 0.08), (1.35, 8.8, 0.16), rot=angle_rad)
    add_uv_box(f"{name_prefix}_BenchSeat", m_dugout_trim, (*to_world(2.05, 0.0), 0.46), (0.58, 7.6, 0.12), rot=angle_rad)
    add_uv_box(f"{name_prefix}_BenchBack", m_dugout_trim, (*to_world(2.35, 0.0), 0.78), (0.14, 7.6, 0.56), rot=angle_rad)
    add_uv_box(f"{name_prefix}_Cooler", m_dugout_trim, (*to_world(2.05, -4.2), 0.34), (0.55, 0.65, 0.48), rot=angle_rad)
    # Tejadillo inclinado con 4 postes metálicos finos
    add_uv_box(f"{name_prefix}_ShelterRoof", m_roof, (*to_world(1.95, 0.0), 2.38), (2.15, 9.2, 0.14), rot=angle_rad)
    add_uv_box(f"{name_prefix}_ShelterFascia", m_dugout_trim, (*to_world(0.92, 0.0), 2.36), (0.14, 9.24, 0.22), rot=angle_rad)
    for py_off in (-4.1, -1.35, 1.35, 4.1):
        add_uv_box(f"{name_prefix}_ShelterPost_{py_off:.1f}", m_steel, (*to_world(2.55, py_off), 1.22), (0.10, 0.10, 2.32), rot=angle_rad)
        add_uv_box(f"{name_prefix}_ShelterPostF_{py_off:.1f}", m_steel, (*to_world(1.05, py_off), 1.22), (0.08, 0.08, 2.32), rot=angle_rad)

    if has_rear_wall:
        add_uv_box(f"{name_prefix}_RearWall", m_concrete, (*to_world(2.75, 0.0), 0.85), (0.24, 21.5, 1.70), rot=angle_rad)

    if has_front_fence:
        # Baranda baja + malla protectora visible hacia el campo (-X local)
        add_uv_box(f"{name_prefix}_FrontCurb", m_concrete, (*to_world(-2.65, 0.0), 0.24), (0.18, 21.5, 0.48), rot=angle_rad)
        add_uv_box(f"{name_prefix}_FrontRail", m_rail, (*to_world(-2.65, 0.0), 1.28), (0.08, 21.5, 0.08), rot=angle_rad)
        add_uv_box(f"{name_prefix}_FrontMesh", m_net, (*to_world(-2.65, 0.0), 0.90), (0.04, 21.2, 0.82), rot=angle_rad)
        for py_off in (-10.0, -5.0, 0.0, 5.0, 10.0):
            add_uv_box(f"{name_prefix}_FrontPost_{py_off:.0f}", m_rail, (*to_world(-2.65, py_off), 0.68), (0.08, 0.08, 1.36), rot=angle_rad)


def build_stepped_grandstand_section(
    name,
    m_concrete,
    m_aisle_step,
    m_rail,
    seat_mats,
    r_in,
    r_out,
    z_bot,
    z_top,
    deg_start,
    deg_end,
    num_steps=14,
    num_sections=9,
    center=(0.0, 0.0),
    aisle_frac=0.11,
    add_front_rail=True,
    add_aisle_rails=True,
):
    """
    Construye una bandeja de gradas REAL en 3D con:
    - Escalones de concreto reales (contrahuella vertical + huella horizontal)
    - Pasillos de acceso escalonados con franja amarilla de seguridad entre secciones
    - Filas de asientos individuales/bloques moldeados (asiento + respaldar curvo) con colores por sección
    - Barandas metálicas tubulares frontales y pasamanos en cada pasillo
    Todo empaquetado en una sola malla multi-material ultra eficiente sin bloques planos.
    """
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    mesh.materials.append(m_concrete)    # idx 0
    mesh.materials.append(m_aisle_step)  # idx 1
    mesh.materials.append(m_rail)        # idx 2
    seat_base_idx = 3
    for sm in seat_mats:
        mesh.materials.append(sm)

    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()
    cx, cy = center
    dr = (r_out - r_in) / num_steps
    dz = (z_top - z_bot) / num_steps
    total_deg = deg_end - deg_start
    sec_deg = total_deg / num_sections

    def add_quad(p0, p1, p2, p3, mat_i):
        v0 = bm.verts.new(p0)
        v1 = bm.verts.new(p1)
        v2 = bm.verts.new(p2)
        v3 = bm.verts.new(p3)
        f = bm.faces.new((v0, v1, v2, v3))
        f.material_index = mat_i
        for lp, uvc in zip(f.loops, [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]):
            lp[uv].uv = uvc

    def add_box_verts(c_pt, right_dir, rad_dir, half_w, depth_in, depth_out, z0, z1, mat_i):
        rx, ry = right_dir
        dx, dy = rad_dir
        x0, y0 = c_pt
        # 4 esquinas en planta (frente-izq, frente-der, atrás-der, atrás-izq)
        p_fl = (x0 - rx * half_w + dx * depth_in,  y0 - ry * half_w + dy * depth_in)
        p_fr = (x0 + rx * half_w + dx * depth_in,  y0 + ry * half_w + dy * depth_in)
        p_br = (x0 + rx * half_w + dx * depth_out, y0 + ry * half_w + dy * depth_out)
        p_bl = (x0 - rx * half_w + dx * depth_out, y0 - ry * half_w + dy * depth_out)

        b0 = bm.verts.new((*p_fl, z0))
        b1 = bm.verts.new((*p_fr, z0))
        b2 = bm.verts.new((*p_br, z0))
        b3 = bm.verts.new((*p_bl, z0))
        t0 = bm.verts.new((*p_fl, z1))
        t1 = bm.verts.new((*p_fr, z1))
        t2 = bm.verts.new((*p_br, z1))
        t3 = bm.verts.new((*p_bl, z1))
        for vs in [(b0, b1, t1, t0), (b1, b2, t2, t1), (b2, b3, t3, t2), (b3, b0, t0, t3), (t0, t1, t2, t3)]:
            f = bm.faces.new(vs)
            f.material_index = mat_i
            for lp, uvc in zip(f.loops, [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]):
                lp[uv].uv = uvc

    # 1. Escalones continuos de concreto por sección + pasillos
    sub_per_sec = 5
    for sec_i in range(num_sections):
        s_deg0 = deg_start + sec_i * sec_deg
        s_deg1 = s_deg0 + sec_deg
        aisle_deg = sec_deg * aisle_frac
        seat_deg0 = s_deg0 + aisle_deg * 0.5
        seat_deg1 = s_deg1 - aisle_deg * 0.5
        seat_mat_i = seat_base_idx + (sec_i % len(seat_mats))

        # Tramos angulares: pasillo izq, zona de butacas (sub_per_sec), pasillo der
        spans = [(s_deg0, seat_deg0, True)]
        for k in range(sub_per_sec):
            a0 = seat_deg0 + (seat_deg1 - seat_deg0) * (k / sub_per_sec)
            a1 = seat_deg0 + (seat_deg1 - seat_deg0) * ((k + 1) / sub_per_sec)
            spans.append((a0, a1, False))
        spans.append((seat_deg1, s_deg1, True))

        for a_deg0, a_deg1, is_aisle in spans:
            a0 = math.radians(a_deg0)
            a1 = math.radians(a_deg1)
            s0, c0 = math.sin(a0), math.cos(a0)
            s1, c1 = math.sin(a1), math.cos(a1)

            # Baranda frontal metálica al pie de la sección de asientos
            if add_front_rail and not is_aisle:
                rf = r_in + 0.10
                zf = z_bot
                # Pasamanos horizontal superior e intermedio
                for hz in (zf + 0.85, zf + 0.45):
                    add_quad(
                        (cx + s0 * rf, cy + c0 * rf, hz),
                        (cx + s1 * rf, cy + c1 * rf, hz),
                        (cx + s1 * rf, cy + c1 * rf, hz + 0.055),
                        (cx + s0 * rf, cy + c0 * rf, hz + 0.055),
                        2,
                    )
                # Poste vertical de baranda
                am = 0.5 * (a0 + a1)
                sm_a, cm_a = math.sin(am), math.cos(am)
                add_box_verts((cx + sm_a * rf, cy + cm_a * rf), (cm_a, -sm_a), (sm_a, cm_a), 0.035, -0.035, 0.035, zf, zf + 0.90, 2)

            for st in range(num_steps):
                r0 = r_in + st * dr
                r1 = r0 + dr
                z0 = z_bot + st * dz
                z1 = z0 + dz

                # Contrahuella vertical (riser) mirando al campo
                add_quad(
                    (cx + s0 * r0, cy + c0 * r0, z0),
                    (cx + s1 * r0, cy + c1 * r0, z0),
                    (cx + s1 * r0, cy + c1 * r0, z1),
                    (cx + s0 * r0, cy + c0 * r0, z1),
                    0,
                )
                # Huella horizontal (tread); si es pasillo lleva escalón intermedio con nariz amarilla
                tread_mat = 1 if (is_aisle and st % 2 == 0) else 0
                add_quad(
                    (cx + s0 * r0, cy + c0 * r0, z1),
                    (cx + s1 * r0, cy + c1 * r0, z1),
                    (cx + s1 * r1, cy + c1 * r1, z1),
                    (cx + s0 * r1, cy + c0 * r1, z1),
                    tread_mat,
                )

                # Butacas individuales moldeadas (asiento + respaldar) sobre cada escalón
                if not is_aisle:
                    arc_len = abs(a1 - a0) * ((r0 + r1) * 0.5)
                    n_seats = max(2, min(4, int(arc_len / 0.95)))
                    seat_half_w = min(0.24, (arc_len / n_seats) * 0.40)
                    for si in range(n_seats):
                        tu = (si + 0.5) / n_seats
                        ang_s = a0 + (a1 - a0) * tu
                        ss, cs = math.sin(ang_s), math.cos(ang_s)
                        r_mid = r0 + dr * 0.56
                        base_pt = (cx + ss * r_mid, cy + cs * r_mid)
                        t_dir = (cs, -ss)
                        n_dir = (ss, cs)
                        # Butaca moldeada (asiento + respaldar en un solo bloque ligero)
                        add_box_verts(base_pt, t_dir, n_dir, seat_half_w, -0.12, 0.20, z1 + 0.10, z1 + 0.52, seat_mat_i)

        # Pasamanos metálico inclinado en medio de cada pasillo de acceso
        if add_aisle_rails:
            a_rail = math.radians(s_deg0 + aisle_deg * 0.25)
            sr, cr = math.sin(a_rail), math.cos(a_rail)
            add_quad(
                (cx + sr * (r_in + 0.3), cy + cr * (r_in + 0.3), z_bot + 0.75),
                (cx + sr * (r_out - 0.3), cy + cr * (r_out - 0.3), z_top + 0.75),
                (cx + sr * (r_out - 0.3), cy + cr * (r_out - 0.3), z_top + 0.82),
                (cx + sr * (r_in + 0.3), cy + cr * (r_in + 0.3), z_bot + 0.82),
                2,
            )

    # Muros laterales de cierre (end-caps) en ambos extremos para que nunca queden escalones abiertos al aire
    for cap_deg, flip_cap in ((deg_start, False), (deg_end, True)):
        a_cap = math.radians(cap_deg)
        sc, cc = math.sin(a_cap), math.cos(a_cap)
        for st in range(num_steps):
            r0 = r_in + st * dr
            r1 = r0 + dr
            z1 = z_bot + (st + 1) * dz
            p0 = (cx + sc * r0, cy + cc * r0, 0.0)
            p1 = (cx + sc * r1, cy + cc * r1, 0.0)
            p2 = (cx + sc * r1, cy + cc * r1, z1)
            p3 = (cx + sc * r0, cy + cc * r0, z1)
            if flip_cap:
                add_quad(p1, p0, p3, p2, 0)
            else:
                add_quad(p0, p1, p2, p3, 0)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return obj


def build_curved_palm_trunk(name, mat, base_xy, height, bend_dir=0.0, bend_amount=0.85, segs=6):
    """Tronco de palmera cónico con leve curvatura natural; retorna (top_x, top_y, top_z)."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()
    bx, by = base_xy
    cd, sd = math.cos(bend_dir), math.sin(bend_dir)
    ring_segs = 8
    rings = []
    top_pt = (bx, by, height)
    for si in range(segs + 1):
        t = si / segs
        # Curvatura progresiva natural (cuadrática suave)
        off = bend_amount * (t ** 1.65)
        cx = bx + cd * off
        cy = by + sd * off
        cz = t * height
        r = 0.34 * (1.0 - t * 0.32)
        if si == segs:
            top_pt = (cx, cy, cz)
        ring = []
        for ri in range(ring_segs):
            a = 2.0 * math.pi * ri / ring_segs
            ring.append(bm.verts.new((cx + math.cos(a) * r, cy + math.sin(a) * r, cz)))
        rings.append((ring, t))
    for si in range(segs):
        r0, v0 = rings[si]
        r1, v1 = rings[si + 1]
        for ri in range(ring_segs):
            nri = (ri + 1) % ring_segs
            f = bm.faces.new((r0[ri], r0[nri], r1[nri], r1[ri]))
            f.smooth = True
            u0 = ri / ring_segs
            u1 = (ri + 1) / ring_segs
            for lp, uvc in zip(f.loops, [(u0, v0 * 4.0), (u1, v0 * 4.0), (u1, v1 * 4.0), (u0, v1 * 4.0)]):
                lp[uv].uv = uvc
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return top_pt


def add_grandstand_vomitories(name_prefix, m_void, m_frame, m_rail, r_in, r_out, z_bot, z_top, deg_start, deg_end, num_sections, center=(0.0, 0.0), row_frac=0.45, step=2):
    """Añade bocas de túneles de acceso (vomitorios) oscuras/hundidas con marco y baranda en las gradas."""
    cx, cy = center
    r_pos = r_in + (r_out - r_in) * row_frac
    z_floor = z_bot + (z_top - z_bot) * row_frac
    sec_deg = (deg_end - deg_start) / num_sections
    for sec_i in range(1, num_sections, step):
        ang_d = deg_start + sec_i * sec_deg
        ang = math.radians(ang_d)
        sx, cy_d = math.sin(ang), math.cos(ang)
        px = cx + sx * r_pos
        py = cy + cy_d * r_pos
        rot_z = -ang
        # Hueco oscuro hundido
        add_uv_box(f"{name_prefix}_Void_{sec_i}", m_void, (px + sx * 0.35, py + cy_d * 0.35, z_floor + 1.05), (2.25, 0.90, 2.15), rot=rot_z)
        # Marco de concreto (dintel + jambas laterales)
        add_uv_box(f"{name_prefix}_Lintel_{sec_i}", m_frame, (px + sx * 0.08, py + cy_d * 0.08, z_floor + 2.28), (2.78, 1.30, 0.38), rot=rot_z)
        for sgn in (-1, 1):
            tx = cy_d * sgn * 1.24
            ty = -sx * sgn * 1.24
            add_uv_box(f"{name_prefix}_Jamb_{sec_i}_{sgn}", m_frame, (px + tx + sx * 0.08, py + ty + cy_d * 0.08, z_floor + 1.08), (0.30, 1.28, 2.22), rot=rot_z)
        # Baranda metálica sobre el dintel del túnel
        add_uv_box(f"{name_prefix}_TopRail_{sec_i}", m_rail, (px - sx * 0.42, py - cy_d * 0.42, z_floor + 2.95), (2.60, 0.09, 0.09), rot=rot_z)


def eval_horseshoe_pt(u, depth, r_front, wing_len):
    """
    Evalúa un punto (x, y) y normal exterior (nx, ny) sobre la herradura C¹-continua:
    u va de 0.0 (extremo ala 3B) hasta total_len = 2*wing_len + r_front*(pi/2) (extremo ala 1B).
    """
    s2 = math.sqrt(2.0)
    arc_len = r_front * (math.pi * 0.5)
    R = r_front + depth
    if u <= wing_len:
        s = wing_len - u  # de wing_len a 0
        return (-(R + s) / s2, (s - R) / s2, -1.0 / s2, -1.0 / s2)
    if u <= wing_len + arc_len:
        t = (u - wing_len) / arc_len
        ang = math.radians(225.0 - 90.0 * t)  # 225° (3B) -> 180° (Home) -> 135° (1B)
        sx, cx = math.sin(ang), math.cos(ang)
        return (sx * R, cx * R, sx, cx)
    s = u - (wing_len + arc_len)  # de 0 a wing_len
    return ((R + s) / s2, (s - R) / s2, 1.0 / s2, -1.0 / s2)


def build_horseshoe_grandstand(
    spec,
    m_concrete,
    m_concrete_dark,
    m_brick,
    m_aisle,
    m_rail,
    m_void,
    lower_seat_mats,
    upper_seat_mats,
    bleacher_seat_mats,
):
    """
    Construye una gradería caribeña REAL en herradura C¹-continua (curva detrás de Home + alas rectas 1B/3B):
    - Un solo tendido continuo escalonado (Palcos bajos -> pasillo horizontal separador -> Preferencias subiendo bajo el techo).
    - Butacas continuas moldeadas con espaldar inclinado (sin bloques Lego separados).
    - Vomitorios REALES recortados en las filas (omitiendo asientos en el hueco del túnel).
    - Alas laterales descubiertas paralelas a 1B y 3B hasta cerca de los postes de foul.
    """
    r_front = spec["backstop_m"] + 0.55
    wing_len = spec["wing_len"]
    roof_wing_len = spec["roof_wing_len"]
    low_rows = spec["low_rows"]
    high_rows = spec["high_rows"]
    wing_rows = spec["wing_rows"]
    has_brick = spec.get("has_brick_accent", False)
    wall_mat = m_brick if has_brick else m_concrete_dark

    arc_len = r_front * (math.pi * 0.5)
    total_len = 2.0 * wing_len + arc_len
    roof_u0 = wing_len - roof_wing_len
    roof_u1 = wing_len + arc_len + roof_wing_len

    dr = 0.85
    dz_low = 0.30
    dz_high = 0.36
    cross_w = 1.80
    z_base_low = 1.12
    z_cross = z_base_low + low_rows * dz_low
    d_cross = low_rows * dr
    d_high_start = d_cross + cross_w
    z_high_top = z_cross + 0.55 + high_rows * dz_high
    d_high_end = d_high_start + high_rows * dr

    # Malla unificada ultra-eficiente multi-material
    mesh = bpy.data.meshes.new("HorseshoeGrandstand")
    obj = bpy.data.objects.new("HorseshoeGrandstand", mesh)
    bpy.context.collection.objects.link(obj)
    # 0: concrete, 1: concrete_dark/wall, 2: aisle, 3: rail, 4: void, 5: seat_low, 6: seat_high, 7: seat_bleacher
    mesh.materials.append(m_concrete)
    mesh.materials.append(wall_mat)
    mesh.materials.append(m_aisle)
    mesh.materials.append(m_rail)
    mesh.materials.append(m_void)
    mesh.materials.append(lower_seat_mats[0])
    mesh.materials.append(upper_seat_mats[0])
    mesh.materials.append(bleacher_seat_mats[0])

    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()

    def add_quad(p0, p1, p2, p3, mat_i, u0=0.0, u1=1.0, v0=0.0, v1=1.0):
        try:
            f = bm.faces.new((bm.verts.new(p0), bm.verts.new(p1), bm.verts.new(p2), bm.verts.new(p3)))
        except ValueError:
            return
        f.material_index = mat_i
        for lp, uvc in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
            lp[uv].uv = uvc

    def p3(u, d, z):
        x, y, _, _ = eval_horseshoe_pt(u, d, r_front, wing_len)
        return (x, y, z)

    # Dividir el tramo techado en bays uniformes para pasillos y vomitorios
    bay_w = 8.4
    central_len = roof_u1 - roof_u0
    n_central = max(7, int(round(central_len / bay_w)))
    c_step = central_len / n_central
    aisle_w = 1.05
    vom_set = set(spec.get("vomitory_indices", [1, 3, 5, 7, 9]))

    def build_molded_row_strip(u0, u1, d0, d1, z_tread, mat_seat):
        """Fila continua moldeada de butacas (asiento + espaldar ligeramente inclinado, sin huecos Lego)."""
        # Asiento horizontal elevado 0.24 m sobre el escalón
        z_s0 = z_tread + 0.20
        z_s1 = z_tread + 0.28
        d_s0 = d0 + 0.14
        d_s1 = d0 + 0.50
        # Espaldar ligeramente inclinado hacia atrás
        d_b0 = d0 + 0.48
        d_b1 = d0 + 0.62
        z_bt = z_tread + 0.64
        add_quad(p3(u0, d_s0, z_s1), p3(u1, d_s0, z_s1), p3(u1, d_s1, z_s1), p3(u0, d_s1, z_s1), mat_seat)
        add_quad(p3(u0, d_s0, z_s0), p3(u1, d_s0, z_s0), p3(u1, d_s0, z_s1), p3(u0, d_s0, z_s1), mat_seat)
        add_quad(p3(u0, d_b0, z_s1), p3(u1, d_b0, z_s1), p3(u1, d_b1, z_bt), p3(u0, d_b1, z_bt), mat_seat)
        add_quad(p3(u0, d_b1, z_bt), p3(u1, d_b1, z_bt), p3(u1, d_b1 + 0.05, z_s0), p3(u0, d_b1 + 0.05, z_s0), mat_seat)

    def build_bench_strip(u0, u1, d0, z_tread, mat_seat):
        """Banca corrida continua de aluminio/concreto para bleachers y ampliaciones laterales."""
        z_b = z_tread + 0.34
        add_quad(p3(u0, d0 + 0.18, z_b), p3(u1, d0 + 0.18, z_b), p3(u1, d0 + 0.52, z_b), p3(u0, d0 + 0.52, z_b), mat_seat)
        add_quad(p3(u0, d0 + 0.18, z_b - 0.08), p3(u1, d0 + 0.18, z_b - 0.08), p3(u1, d0 + 0.18, z_b), p3(u0, d0 + 0.18, z_b), mat_seat)

    def build_rail_seg(u0, u1, d, z0, z1):
        add_quad(p3(u0, d, z1), p3(u1, d, z1), p3(u1, d, z1 + 0.06), p3(u0, d, z1 + 0.06), 3)
        add_quad(p3(u0, d, z0 + (z1 - z0) * 0.5), p3(u1, d, z0 + (z1 - z0) * 0.5), p3(u1, d, z0 + (z1 - z0) * 0.5 + 0.04), p3(u0, d, z0 + (z1 - z0) * 0.5 + 0.04), 3)

    # --- A. Parapeto delantero continuo en toda la herradura (0 .. total_len) ---
    n_par = 48
    for i in range(n_par):
        u0 = (i / n_par) * total_len
        u1 = ((i + 1) / n_par) * total_len
        add_quad(p3(u0, -0.35, 0.0), p3(u1, -0.35, 0.0), p3(u1, -0.35, z_base_low), p3(u0, -0.35, z_base_low), 1, u0 * 0.15, u1 * 0.15, 0.0, 0.4)
        add_quad(p3(u0, -0.35, z_base_low), p3(u1, -0.35, z_base_low), p3(u1, 0.05, z_base_low), p3(u0, 0.05, z_base_low), 0)
        build_rail_seg(u0, u1, -0.18, z_base_low, z_base_low + 0.72)

    # --- B. Tendido Central (Palcos bajos + pasillo separador + Preferencias altas con vomitorios recortados) ---
    for bi in range(n_central):
        bu0 = roof_u0 + bi * c_step
        bu1 = bu0 + c_step
        su0 = bu0 + aisle_w * 0.5
        su1 = bu1 - aisle_w * 0.5
        is_vom_bay = (bi in vom_set) and (bi > 0) and (bi < n_central - 1)

        # Sub-tramos: escalera izq, zona butacas, escalera der
        spans = [(bu0, su0, True), (su0, su1, False), (su1, bu1, True)]
        for a0, a1, is_aisle in spans:
            # 1) Zona Baja (Palcos)
            for st in range(low_rows):
                d0 = st * dr
                d1 = d0 + dr
                z0 = z_base_low + st * dz_low
                z1 = z0 + dz_low
                add_quad(p3(a0, d0, z0), p3(a1, d0, z0), p3(a1, d0, z1), p3(a0, d0, z1), 0)
                t_mat = 2 if (is_aisle and st % 2 == 0) else 0
                add_quad(p3(a0, d0, z1), p3(a1, d0, z1), p3(a1, d1, z1), p3(a0, d1, z1), t_mat)
                if not is_aisle:
                    build_molded_row_strip(a0 + 0.06, a1 - 0.06, d0, d1, z1, 5)

            # 2) Pasillo horizontal intermedio + muro bajo separador
            add_quad(p3(a0, d_cross, z_cross), p3(a1, d_cross, z_cross), p3(a1, d_high_start, z_cross), p3(a0, d_high_start, z_cross), 0)
            if not is_vom_bay:
                add_quad(p3(a0, d_high_start - 0.20, z_cross), p3(a1, d_high_start - 0.20, z_cross), p3(a1, d_high_start - 0.20, z_cross + 0.60), p3(a0, d_high_start - 0.20, z_cross + 0.60), 1)
                build_rail_seg(a0, a1, d_high_start - 0.14, z_cross + 0.58, z_cross + 1.12)

            # 3) Zona Alta (Preferencias), omitiendo filas bajas en bays de vomitorio para recortar el túnel real
            for st in range(high_rows):
                d0 = d_high_start + st * dr
                d1 = d0 + dr
                z0 = z_cross + 0.55 + st * dz_high
                z1 = z0 + dz_high
                if is_vom_bay and not is_aisle and st < 5:
                    # Recorte real del vomitorio (solo se construye el piso del pasillo interior en st == 0)
                    if st == 0:
                        d_back = d_high_start + 5 * dr
                        # Piso oscuro del túnel
                        add_quad(p3(a0, d0, z_cross), p3(a1, d0, z_cross), p3(a1, d_back, z_cross), p3(a0, d_back, z_cross), 4)
                        # Fondo oscuro del túnel
                        add_quad(p3(a0, d_back, z_cross), p3(a1, d_back, z_cross), p3(a1, d_back, z_cross + 2.45), p3(a0, d_back, z_cross + 2.45), 4)
                        # Paredes laterales del túnel (jambas)
                        add_quad(p3(a0, d0, z_cross), p3(a0, d_back, z_cross), p3(a0, d_back, z_cross + 2.45), p3(a0, d0, z_cross + 2.45), 1)
                        add_quad(p3(a1, d_back, z_cross), p3(a1, d0, z_cross), p3(a1, d0, z_cross + 2.45), p3(a1, d_back, z_cross + 2.45), 1)
                        # Dintel superior del túnel + baranda sobre él
                        add_quad(p3(a0, d0, z_cross + 2.38), p3(a1, d0, z_cross + 2.38), p3(a1, d_back, z_cross + 2.38), p3(a0, d_back, z_cross + 2.38), 1)
                        build_rail_seg(a0, a1, d0 + 0.08, z_cross + 2.38, z_cross + 3.05)
                    continue
                add_quad(p3(a0, d0, z0), p3(a1, d0, z0), p3(a1, d0, z1), p3(a0, d0, z1), 0)
                t_mat = 2 if (is_aisle and st % 2 == 0) else 0
                add_quad(p3(a0, d0, z1), p3(a1, d0, z1), p3(a1, d1, z1), p3(a0, d1, z1), t_mat)
                if not is_aisle:
                    build_molded_row_strip(a0 + 0.06, a1 - 0.06, d0, d1, z1, 6)

        # Pasamanos inclinado en la escalera de acceso
        um = bu0 + aisle_w * 0.25
        add_quad(p3(um, 0.2, z_base_low + 0.72), p3(um, d_cross, z_cross + 0.72), p3(um, d_cross, z_cross + 0.78), p3(um, 0.2, z_base_low + 0.78), 3)
        add_quad(p3(um, d_high_start + 0.2, z_cross + 1.25), p3(um, d_high_end, z_high_top + 0.72), p3(um, d_high_end, z_high_top + 0.78), p3(um, d_high_start + 0.2, z_cross + 1.31), 3)

    # --- C. Alas Laterales Descubiertas (Ampliaciones / Preferencias / Bleachers laterales por 3B y 1B) ---
    wing_spans = [(0.0, roof_u0, "3B"), (roof_u1, total_len, "1B")]
    d_wing_end = wing_rows * dr
    z_wing_top = z_base_low + wing_rows * 0.34
    for w_u0, w_u1, _lbl in wing_spans:
        w_len = w_u1 - w_u0
        if w_len < 2.0:
            continue
        n_wb = max(3, int(round(w_len / 7.8)))
        wb_step = w_len / n_wb
        for bi in range(n_wb):
            bu0 = w_u0 + bi * wb_step
            bu1 = bu0 + wb_step
            su0 = bu0 + aisle_w * 0.45
            su1 = bu1 - aisle_w * 0.45
            for a0, a1, is_aisle in [(bu0, su0, True), (su0, su1, False), (su1, bu1, True)]:
                for st in range(wing_rows):
                    d0 = st * dr
                    d1 = d0 + dr
                    z0 = z_base_low + st * 0.34
                    z1 = z0 + 0.34
                    add_quad(p3(a0, d0, z0), p3(a1, d0, z0), p3(a1, d0, z1), p3(a0, d0, z1), 0)
                    t_mat = 2 if (is_aisle and st % 2 == 0) else 0
                    add_quad(p3(a0, d0, z1), p3(a1, d0, z1), p3(a1, d1, z1), p3(a0, d1, z1), t_mat)
                    if not is_aisle:
                        build_bench_strip(a0 + 0.04, a1 - 0.04, d0, z1, 7)
        # Muro trasero del ala descubierta
        n_bk = 10
        for i in range(n_bk):
            u0 = w_u0 + (i / n_bk) * w_len
            u1 = w_u0 + ((i + 1) / n_bk) * w_len
            add_quad(p3(u0, d_wing_end, 0.0), p3(u1, d_wing_end, 0.0), p3(u1, d_wing_end, z_wing_top + 1.0), p3(u0, d_wing_end, z_wing_top + 1.0), 1, u0 * 0.12, u1 * 0.12, 0.0, 1.0)
            add_quad(p3(u0, d_wing_end + 0.5, z_wing_top + 1.0), p3(u1, d_wing_end + 0.5, z_wing_top + 1.0), p3(u1, d_wing_end + 0.5, 0.0), p3(u0, d_wing_end + 0.5, 0.0), 1, u0 * 0.12, u1 * 0.12, 0.0, 1.0)
            add_quad(p3(u0, d_wing_end, z_wing_top + 1.0), p3(u1, d_wing_end, z_wing_top + 1.0), p3(u1, d_wing_end + 0.5, z_wing_top + 1.0), p3(u0, d_wing_end + 0.5, z_wing_top + 1.0), 0)

    # Muros de cierre laterales (end-caps) en 0 y total_len, y en la transición techo/ala
    for u_cap, flip in [(0.0, False), (total_len, True)]:
        for st in range(wing_rows):
            d0 = st * dr
            d1 = d0 + dr
            z1 = z_base_low + (st + 1) * 0.34
            q = (p3(u_cap, d0, 0.0), p3(u_cap, d1, 0.0), p3(u_cap, d1, z1), p3(u_cap, d0, z1))
            add_quad(*(q[::-1] if flip else q), 1)
    for u_tr, flip in [(roof_u0, True), (roof_u1, False)]:
        q = (p3(u_tr, 0.0, 0.0), p3(u_tr, d_high_end + 0.6, 0.0), p3(u_tr, d_high_end + 0.6, z_high_top + 1.2), p3(u_tr, 0.0, z_high_top * 0.45))
        add_quad(*(q[::-1] if flip else q), 1)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    return {
        "r_front": r_front,
        "arc_len": arc_len,
        "total_len": total_len,
        "roof_u0": roof_u0,
        "roof_u1": roof_u1,
        "d_high_end": d_high_end,
        "z_high_top": z_high_top,
        "d_cross": d_cross,
        "z_cross": z_cross,
        "d_wing_end": d_wing_end,
    }


def build_stadium_canopy(spec, hs_info, m_roof, m_steel, m_concrete_dark, m_brick, m_glass, m_yellow, m_fascia):
    """
    Construye el techo inclinado real, la fachada trasera, las cerchas/vigas y el palco de prensa
    diferenciados por estadio (Quisqueya, Cibao, Tetelo Vargas, Francisco Micheli, Julián Javier).
    """
    r_front = hs_info["r_front"]
    wing_len = spec["wing_len"]
    u0 = hs_info["roof_u0"]
    u1 = hs_info["roof_u1"]
    d_back = hs_info["d_high_end"] + 0.6
    z_top = hs_info["z_high_top"]
    style = spec.get("roof_style", "cantilever_truss")
    has_brick = spec.get("has_brick_accent", False)
    facade_mat = m_brick if has_brick else m_concrete_dark

    # Altura y vuelo del techo por estadio
    if style == "classic_columns":
        # Tetelo Vargas: techo compacto y más bajo apoyado sobre columnas metálicas delgadas clásicas
        z_front = z_top + 2.75
        z_back = z_top + 1.55
        d_front = 1.6
    elif style == "solid_beam":
        # Francisco A. Micheli: vigas de alma llena inclinadas hacia atrás
        z_front = z_top + 3.85
        z_back = z_top + 2.15
        d_front = 0.8
    elif style == "cibao_truss":
        # Estadio Cibao: techo amplio oscuro/amarillo con cerchas y Quinto Cielo
        z_front = z_top + 4.35
        z_back = z_top + 2.65
        d_front = 0.6
    else:
        # Quisqueya (voladizo amplio + Séptimo Cielo) y Julián Javier (moderno ladrillo visto)
        z_front = z_top + 4.25
        z_back = z_top + 2.55
        d_front = 0.6

    def p3(u, d, z):
        x, y, _, _ = eval_horseshoe_pt(u, d, r_front, wing_len)
        return (x, y, z)

    # 1) Cubierta inclinada real + fascia delantera limpia + fachada trasera hasta el techo
    mesh_rf = bpy.data.meshes.new("StadiumRoofCanopy")
    obj_rf = bpy.data.objects.new("StadiumRoofCanopy", mesh_rf)
    bpy.context.collection.objects.link(obj_rf)
    mesh_rf.materials.append(m_roof)
    mesh_rf.materials.append(m_fascia)
    mesh_rf.materials.append(facade_mat)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()

    def add_q(a, b, c, d, mi, u_a=0.0, u_b=1.0, v_a=0.0, v_b=1.0):
        f = bm.faces.new((bm.verts.new(a), bm.verts.new(b), bm.verts.new(c), bm.verts.new(d)))
        f.material_index = mi
        for lp, uvc in zip(f.loops, [(u_a, v_a), (u_b, v_a), (u_b, v_b), (u_a, v_b)]):
            lp[uv].uv = uvc

    n_seg = 40
    for i in range(n_seg):
        ua = u0 + (u1 - u0) * (i / n_seg)
        ub = u0 + (u1 - u0) * ((i + 1) / n_seg)
        # Cara superior e inferior de la cubierta (espesor 0.36 m)
        add_q(p3(ua, d_front, z_front + 0.36), p3(ub, d_front, z_front + 0.36), p3(ub, d_back + 0.8, z_back + 0.36), p3(ua, d_back + 0.8, z_back + 0.36), 0, ua * 0.14, ub * 0.14, 0.0, 2.0)
        add_q(p3(ub, d_front, z_front), p3(ua, d_front, z_front), p3(ua, d_back + 0.8, z_back), p3(ub, d_back + 0.8, z_back), 0, ua * 0.14, ub * 0.14, 0.0, 2.0)
        # Fascia delantera sobria (sin franja gruesa plástica)
        add_q(p3(ua, d_front, z_front - 0.16), p3(ub, d_front, z_front - 0.16), p3(ub, d_front, z_front + 0.42), p3(ua, d_front, z_front + 0.42), 1, ua * 0.08, ub * 0.08, 0.0, 1.0)
        # Fachada trasera integrada desde el suelo hasta el techo
        add_q(p3(ub, d_back, 0.0), p3(ua, d_back, 0.0), p3(ua, d_back, z_back + 0.25), p3(ub, d_back, z_back + 0.25), 2, ua * 0.12, ub * 0.12, 0.0, 2.0)
        add_q(p3(ua, d_back - 0.4, 0.0), p3(ub, d_back - 0.4, 0.0), p3(ub, d_back - 0.4, z_back + 0.25), p3(ua, d_back - 0.4, z_back + 0.25), 2, ua * 0.12, ub * 0.12, 0.0, 2.0)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh_rf)
    bm.free()

    # 2) Vigas / cerchas estructurales bajo el techo + columnas únicamente donde existen en la realidad
    n_ribs = 12 if style in ("cantilever_truss", "cibao_truss") else 9
    for ri in range(n_ribs + 1):
        ur = u0 + (u1 - u0) * (ri / n_ribs)
        x_f, y_f, nx, ny = eval_horseshoe_pt(ur, d_front + 0.4, r_front, wing_len)
        x_b, y_b, _, _ = eval_horseshoe_pt(ur, d_back + 0.2, r_front, wing_len)
        mx, my = 0.5 * (x_f + x_b), 0.5 * (y_f + y_b)
        rib_len = math.hypot(x_b - x_f, y_b - y_f)
        rot_z = math.atan2(-nx, ny)
        tilt = math.atan2(z_front - z_back, rib_len)
        rib_h = 0.72 if style == "solid_beam" else 0.48
        add_uv_box(f"RoofRib_{ri}", m_steel, (mx, my, 0.5 * (z_front + z_back) - rib_h * 0.45), (0.34, rib_len, rib_h), rot=(tilt, 0.0, rot_z))
        # Columna trasera estructural en todos los parques
        add_uv_box(f"RoofColumnBack_{ri}", m_steel, (x_b, y_b, z_back * 0.5), (0.48, 0.48, z_back), rot=rot_z)
        # Columnas delgadas clásicas visibles ÚNICAMENTE en Estadio Tetelo Vargas
        if style == "classic_columns" and 0 < ri < n_ribs:
            xc, yc, _, _ = eval_horseshoe_pt(ur, hs_info["d_cross"] + 0.4, r_front, wing_len)
            z_col_top = z_front - (z_front - z_back) * ((hs_info["d_cross"] + 0.4 - d_front) / max(1.0, d_back - d_front))
            add_cylinder_disc(f"TeteloColumn_{ri}", m_steel, (xc, yc, z_col_top * 0.5), 0.19, z_col_top, segments=10)

    # 3) Palco de Prensa / Séptimo Cielo (Quisqueya) / Quinto Cielo (Cibao)
    pb_frac = 0.28 if spec.get("press_box_style") in ("septimo_cielo", "quinto_cielo") else 0.22
    pb_mid = 0.5 * (u0 + u1)
    pb_half = (u1 - u0) * pb_frac
    pb_u0, pb_u1 = pb_mid - pb_half, pb_mid + pb_half
    pb_d = d_back - 2.3
    pb_z0 = z_top + 0.10
    pb_z1 = z_back - 0.12 if z_back - z_top > 2.0 else z_top + 2.25
    mesh_pb = bpy.data.meshes.new("PressBoxGlass")
    obj_pb = bpy.data.objects.new("PressBoxGlass", mesh_pb)
    bpy.context.collection.objects.link(obj_pb)
    mesh_pb.materials.append(m_glass)
    bm_pb = bmesh.new()
    uv_pb = bm_pb.loops.layers.uv.verify()
    n_pb = 16
    for i in range(n_pb):
        ua = pb_u0 + (pb_u1 - pb_u0) * (i / n_pb)
        ub = pb_u0 + (pb_u1 - pb_u0) * ((i + 1) / n_pb)
        f = bm_pb.faces.new((
            bm_pb.verts.new(p3(ua, pb_d, pb_z0)),
            bm_pb.verts.new(p3(ub, pb_d, pb_z0)),
            bm_pb.verts.new(p3(ub, pb_d, pb_z1)),
            bm_pb.verts.new(p3(ua, pb_d, pb_z1)),
        ))
        for lp, uvc in zip(f.loops, [(i / n_pb, 0.0), ((i + 1) / n_pb, 0.0), ((i + 1) / n_pb, 1.0), (i / n_pb, 1.0)]):
            lp[uv_pb].uv = uvc
    bmesh.ops.recalc_face_normals(bm_pb, faces=bm_pb.faces)
    bm_pb.to_mesh(mesh_pb)
    bm_pb.free()

    # Cinta decorativa de números retirados en Quinto Cielo (Cibao) o Séptimo Cielo (Quisqueya)
    if spec.get("press_box_style") in ("septimo_cielo", "quinto_cielo"):
        for ri in range(10):
            ua = pb_u0 + (pb_u1 - pb_u0) * (ri / 10)
            ub = pb_u0 + (pb_u1 - pb_u0) * ((ri + 1) / 10)
            xm, ym, nx, ny = eval_horseshoe_pt(0.5 * (ua + ub), pb_d - 0.1, r_front, wing_len)
            rot_z = math.atan2(-nx, ny)
            add_uv_box(f"UpperCieloBadge_{ri}", m_yellow if spec["id"] == "cibao" else m_fascia, (xm, ym, pb_z0 - 0.18), (2.4, 0.16, 0.42), rot=rot_z)


STADIUM_SPECS = [
    {
        "id": "quisqueya",
        "label": "Estadio Quisqueya Juan Marichal",
        # 335 - 411 - 335 · Backstop 56 ft (17.1 m)
        "of_r": 107.6, "of_r_cf": 111.4, "of_r_rf": 107.6, "wall_h": 3.85,
        "foul_dist": 76.2,
        "backstop_m": 17.1,
        "low_rows": 8, "high_rows": 12, "roof_wing_len": 30.0, "wing_len": 62.0, "wing_rows": 13,
        "roof_style": "cantilever_truss", "press_box_style": "septimo_cielo",
        "has_brick_accent": False,
        "vomitory_indices": [1, 3, 5, 7, 9],
        "concrete_color": (0.30, 0.33, 0.38),
        "roof_color": (0.86, 0.88, 0.92), "steel_color": (0.76, 0.80, 0.86),
        "fascia_color": (0.06, 0.22, 0.56),
        "trim_color": (0.96, 0.78, 0.10),
        "dugout_color": (0.08, 0.26, 0.62),
        "wall_pad_color": (0.05, 0.25, 0.17),
        "lower_seat_colors": [(0.11, 0.28, 0.62), (0.13, 0.31, 0.66)],
        "upper_seat_colors": [(0.14, 0.36, 0.68), (0.16, 0.39, 0.72)],
        "bleacher_seat_colors": [(0.62, 0.16, 0.18)],
        "bleachers": [],
        "aux_board": (31.0, 111.5, 8.8, -16),
        "towers": [
            (-73.0, 108.5), (73.0, 108.5),
            (-78.0, 48.0), (78.0, 48.0),
            (-56.0, -34.0), (56.0, -34.0),
            (-24.0, -52.0), (24.0, -52.0),
        ],
        "bullpen_mode": "quisqueya_modern",
        "bullpen_wall_windows": [(-31.0, -19.0)],
        "landmark": "santo_domingo",
    },
    {
        "id": "cibao",
        "label": "Estadio Cibao · El Valle de la Muerte",
        # 335 - 385 - 335 · Backstop 52 ft (15.8 m)
        "of_r": 102.0, "of_r_cf": 103.2, "of_r_rf": 102.0, "wall_h": 3.70,
        "foul_dist": 72.1,
        "backstop_m": 15.8,
        "low_rows": 8, "high_rows": 12, "roof_wing_len": 32.0, "wing_len": 68.0, "wing_rows": 14,
        "roof_style": "cibao_truss", "press_box_style": "quinto_cielo",
        "has_brick_accent": False,
        "vomitory_indices": [1, 3, 5, 7, 9],
        "concrete_color": (0.21, 0.21, 0.24),
        "roof_color": (0.14, 0.15, 0.18), "steel_color": (0.95, 0.73, 0.07),
        "fascia_color": (0.88, 0.64, 0.04),
        "trim_color": (0.98, 0.76, 0.06),
        "dugout_color": (0.92, 0.68, 0.05),
        "wall_pad_color": (0.06, 0.24, 0.15),
        "lower_seat_colors": [(0.74, 0.54, 0.12), (0.68, 0.50, 0.11)],
        "upper_seat_colors": [(0.19, 0.20, 0.23), (0.22, 0.23, 0.26)],
        "bleacher_seat_colors": [(0.70, 0.52, 0.12)],
        # Bleachers icónicos reales de Santiago detrás de LF y RF (un solo tendido sólido)
        "bleachers": [
            (-43, -19, 104.0, 118.2, 3.4, 9.2, 12),
            (19, 43, 104.0, 118.2, 3.4, 9.2, 12),
        ],
        "aux_board": (29.0, 105.6, 8.6, -15),
        "towers": [
            (-76.0, 113.0), (76.0, 113.0),
            (-80.0, 48.0), (80.0, 48.0),
            (-55.0, -34.0), (55.0, -34.0),
        ],
        "bullpen_mode": "outfield_cf_flanks",
        "bullpen_wall_windows": [(-18.5, -7.2), (7.2, 18.5)],
        "landmark": "monumento_santiago",
    },
    {
        "id": "tetelo-vargas",
        "label": "Estadio Tetelo Vargas",
        # 335 - 385 - 335 · Backstop 38 ft (11.6 m)
        "of_r": 102.0, "of_r_cf": 103.0, "of_r_rf": 102.0, "wall_h": 3.55,
        "foul_dist": 72.1,
        "backstop_m": 11.6,
        "low_rows": 6, "high_rows": 9, "roof_wing_len": 22.0, "wing_len": 48.0, "wing_rows": 10,
        "roof_style": "classic_columns", "press_box_style": "standard",
        "has_brick_accent": False,
        "vomitory_indices": [1, 3, 5],
        "concrete_color": (0.28, 0.33, 0.30),
        "roof_color": (0.04, 0.46, 0.26), "steel_color": (0.88, 0.92, 0.90),
        "fascia_color": (0.03, 0.38, 0.21),
        "trim_color": (0.96, 0.82, 0.16),
        "dugout_color": (0.04, 0.44, 0.25),
        "wall_pad_color": (0.04, 0.28, 0.18),
        "lower_seat_colors": [(0.08, 0.40, 0.23), (0.09, 0.43, 0.25)],
        "upper_seat_colors": [(0.74, 0.78, 0.76), (0.70, 0.74, 0.72)],
        "bleacher_seat_colors": [(0.07, 0.34, 0.20)],
        "bleachers": [],
        "aux_board": (28.0, 105.4, 8.2, -15),
        "towers": [
            (-68.0, 101.0), (68.0, 101.0),
            (-72.0, 48.0), (72.0, 48.0),
            (-48.0, -30.0), (48.0, -30.0),
        ],
        "bullpen_mode": "outfield_corners_open",
        "bullpen_wall_windows": [(-43.0, -32.0), (32.0, 43.0)],
        "landmark": "san_pedro_palms",
    },
    {
        "id": "francisco-micheli",
        "label": "Estadio Francisco A. Micheli · El Corral",
        # 330 - 390 - 330 · Backstop 48 ft (14.6 m)
        "of_r": 103.5, "of_r_cf": 105.0, "of_r_rf": 103.5, "wall_h": 3.70,
        "foul_dist": 73.2,
        "backstop_m": 14.6,
        "low_rows": 7, "high_rows": 10, "roof_wing_len": 25.0, "wing_len": 56.0, "wing_rows": 11,
        "roof_style": "solid_beam", "press_box_style": "standard",
        "has_brick_accent": False,
        "vomitory_indices": [1, 3, 5, 7],
        "concrete_color": (0.26, 0.26, 0.29),
        "roof_color": (0.86, 0.38, 0.08), "steel_color": (0.20, 0.22, 0.27),
        "fascia_color": (0.86, 0.33, 0.04),
        "trim_color": (0.98, 0.46, 0.06),
        "dugout_color": (0.88, 0.35, 0.05),
        "wall_pad_color": (0.06, 0.23, 0.16),
        "lower_seat_colors": [(0.74, 0.33, 0.10), (0.70, 0.31, 0.09)],
        "upper_seat_colors": [(0.18, 0.21, 0.27), (0.20, 0.23, 0.29)],
        "bleacher_seat_colors": [(0.72, 0.34, 0.11)],
        "bleachers": [],
        "aux_board": (28.0, 107.6, 8.5, -14),
        "towers": [
            (-69.0, 103.0), (69.0, 103.0),
            (-74.0, 48.0), (74.0, 48.0),
            (-52.0, -32.0), (52.0, -32.0),
        ],
        "bullpen_mode": "outfield_corners_open",
        "bullpen_wall_windows": [(-43.0, -32.0), (32.0, 43.0)],
        "landmark": "la_romana_corral",
    },
    {
        "id": "julian-javier",
        "label": "Estadio Julián Javier",
        # 335 - 385 - 330 · Backstop 44 ft (13.4 m)
        "of_r": 102.5, "of_r_cf": 103.0, "of_r_rf": 98.2, "wall_h": 3.55,
        "foul_dist": 71.0,
        "backstop_m": 13.4,
        "low_rows": 7, "high_rows": 11, "roof_wing_len": 25.0, "wing_len": 56.0, "wing_rows": 11,
        "roof_style": "brick_modern", "press_box_style": "standard",
        "has_brick_accent": True,
        "vomitory_indices": [1, 3, 5, 7],
        "concrete_color": (0.28, 0.24, 0.26),
        "roof_color": (0.50, 0.09, 0.16), "steel_color": (0.85, 0.72, 0.32),
        "fascia_color": (0.46, 0.08, 0.14),
        "trim_color": (0.94, 0.74, 0.18),
        "dugout_color": (0.48, 0.09, 0.16),
        "wall_pad_color": (0.24, 0.08, 0.14),
        "lower_seat_colors": [(0.48, 0.12, 0.18), (0.44, 0.11, 0.17)],
        "upper_seat_colors": [(0.16, 0.19, 0.29), (0.18, 0.21, 0.32)],
        "bleacher_seat_colors": [(0.46, 0.13, 0.18)],
        "bleachers": [],
        "aux_board": (25.5, 102.8, 8.6, -18),
        "towers": [
            (-68.5, 102.0), (68.5, 102.0),
            (-74.0, 48.0), (74.0, 48.0),
            (-52.0, -32.0), (52.0, -32.0),
        ],
        "bullpen_mode": "foul_lines_classic",
        "bullpen_wall_windows": [],
        "landmark": "loma_quita_espuela",
    },
]


def build_lidom_stadium(spec):
    bpy.ops.wm.read_factory_settings(use_empty=True)

    # Materiales PBR realistas (CERO emisiones excesivas en jardín central para evitar cualquier destello)
    m_concrete = make_mat("Mat_Concrete", spec["concrete_color"], roughness=0.85, metallic=0.03)
    m_concrete_dark = make_mat("Mat_ConcreteDark", tuple(max(0.05, c * 0.68) for c in spec["concrete_color"]), roughness=0.88)
    m_aisle = make_mat("Mat_AisleStep", (0.78, 0.66, 0.14), roughness=0.70)
    m_rail = make_mat("Mat_SteelRail", (0.68, 0.72, 0.78), roughness=0.30, metallic=0.82)
    lower_seat_mats = [
        make_mat(f"Mat_LowerSeat_{i}", col, roughness=0.62, metallic=0.03)
        for i, col in enumerate(spec["lower_seat_colors"])
    ]
    upper_seat_mats = [
        make_mat(f"Mat_UpperSeat_{i}", col, roughness=0.62, metallic=0.03)
        for i, col in enumerate(spec["upper_seat_colors"])
    ]
    bleacher_seat_mats = [
        make_mat(f"Mat_BleacherSeat_{i}", col, roughness=0.64, metallic=0.02)
        for i, col in enumerate(spec["bleacher_seat_colors"])
    ]

    m_backstop = make_mat("Mat_BackstopWall", (0.08, 0.18, 0.36), roughness=0.58, metallic=0.04)
    m_fascia = make_mat("Mat_FasciaRibbon", spec["fascia_color"], roughness=0.38)
    m_wall_pad = make_mat("Mat_WallPad", spec["wall_pad_color"], roughness=0.66, metallic=0.02)
    m_yellow = make_mat("Mat_YellowPad", spec["trim_color"], roughness=0.36, metallic=0.10)
    m_roof = make_mat("Mat_Roof", spec["roof_color"], roughness=0.44, metallic=0.28)
    m_steel = make_mat("Mat_Steel", spec["steel_color"], roughness=0.30, metallic=0.76)
    m_glass = make_mat("Mat_Glass", (0.14, 0.32, 0.52), roughness=0.10, metallic=0.42)
    m_net = make_mat("Mat_Net", (0.05, 0.07, 0.09), roughness=0.92, alpha=0.07)
    m_dugout_trim = make_mat("Mat_DugoutBench", spec["dugout_color"], roughness=0.44, metallic=0.12)
    m_clay = make_mat("Mat_BullpenClay", (0.62, 0.35, 0.19), roughness=0.88)
    m_field_grass = make_mat("Mat_FieldGrass", (0.11, 0.48, 0.22), roughness=0.82)
    m_infield_dirt = make_mat("Mat_InfieldDirt", (0.60, 0.36, 0.20), roughness=0.88)
    m_mound_clay = make_mat("Mat_MoundClay", (0.54, 0.28, 0.14), roughness=0.76)
    m_white = make_mat("Mat_WhiteRubber", (0.95, 0.96, 0.98), roughness=0.40)

    # 0. Terreno Reglamentario MLB/LIDOM Estanco (Arco de 95 pies detrás de 1B/3B + Isla de Césped con Cutouts)
    build_official_lidom_field(spec, m_field_grass, m_infield_dirt, m_mound_clay)

    # Materiales dedicados para pantallas dinámicas y vallas de patrocinadores reales LIDOM
    m_dugout_ad_1b = make_mat("Mat_DugoutAd_1B", (0.04, 0.20, 0.45), roughness=0.42)
    m_dugout_ad_3b = make_mat("Mat_DugoutAd_3B", (0.04, 0.38, 0.20), roughness=0.42)
    m_crown_ad = make_mat("Mat_ScoreboardCrownAd", (0.04, 0.22, 0.48), roughness=0.38)
    m_tower_ad_l = make_mat("Mat_ScoreboardTowerAdL", (0.76, 0.10, 0.12), roughness=0.40)
    m_tower_ad_r = make_mat("Mat_ScoreboardTowerAdR", (0.04, 0.40, 0.22), roughness=0.40)
    m_aux_screen = make_mat("Mat_AuxScoreboardScreen", (0.04, 0.10, 0.20), roughness=0.30)

    # SOLO los focos altos de las torres llevan emisión moderada para un brillo puntual limpio
    m_light = make_mat("Mat_LightEmissive", (1.0, 0.97, 0.88), roughness=0.20, emission=(1.0, 0.96, 0.86), emission_strength=2.2)
    m_eye = make_mat("Mat_BattersEye", (0.04, 0.11, 0.07), roughness=0.92)
    m_palm_trunk = make_mat("Mat_PalmTrunk", (0.34, 0.23, 0.14), roughness=0.88)
    m_palm_leaf = make_mat("Mat_PalmLeaf", (0.11, 0.42, 0.16), roughness=0.68)
    m_skyline = make_mat("Mat_Skyline", (0.10, 0.14, 0.22), roughness=0.66)
    # Monumento y cerros SIN emisión propia para jamás producir resplandor blanco en CF
    m_monument = make_mat("Mat_MonumentWhite", (0.86, 0.85, 0.82), roughness=0.58)
    m_hill = make_mat("Mat_HillGreen", (0.08, 0.22, 0.12), roughness=0.92)
    m_flag = make_mat("Mat_FlagRD", (0.05, 0.20, 0.65), roughness=0.62)
    m_ext_ground = make_mat("Mat_ExteriorGround", (0.09, 0.17, 0.10), roughness=0.95)
    m_asphalt = make_mat("Mat_Asphalt", (0.14, 0.15, 0.17), roughness=0.92)
    m_vomitory = make_mat("Mat_VomitoryDark", (0.03, 0.04, 0.06), roughness=0.95)
    m_wood_rack = make_mat("Mat_WoodRack", (0.52, 0.34, 0.16), roughness=0.58)
    m_cooler_orange = make_mat("Mat_CoolerOrange", (0.88, 0.34, 0.04), roughness=0.38)
    m_aviation_red = make_mat("Mat_AviationRed", (0.86, 0.10, 0.10), roughness=0.25)
    m_forest_deep = make_mat("Mat_ForestDeep", (0.05, 0.17, 0.08), roughness=0.92)
    m_brick = make_mat("Mat_BrickWall", (0.52, 0.20, 0.14), roughness=0.86, metallic=0.02)

    # 0b. Suelo Exterior 360° + Explanada de Estacionamiento (eliminan el vacío espacial)
    add_world_uv_disc("ExteriorGroundPlane", m_ext_ground, (0.0, 40.0, -0.35), 420.0, 0.20, segments=48, uv_scale=0.025)
    add_world_uv_disc("ExteriorAsphaltPlaza", m_asphalt, (0.0, 38.0, -0.22), 152.0, 0.16, segments=48, uv_scale=0.05)

    # 1. Backstop acolchado a profundidad REAL por estadio + Malla fina sin postes en el centro
    r_bs = spec["backstop_m"]
    add_uv_arc("BackstopWall", m_backstop, r_bs, r_bs + 0.50, 0.0, 1.18, math.radians(135.0), math.radians(225.0), segments=32, center=(0.0, 0.0), u_repeat=1.0, v_repeat=1.0)
    add_uv_arc("BackstopPadTop", m_yellow, r_bs - 0.04, r_bs + 0.54, 1.18, 1.28, math.radians(135.0), math.radians(225.0), segments=32, center=(0.0, 0.0))
    add_uv_arc("BackstopNet", m_net, r_bs + 0.18, r_bs + 0.22, 1.28, 7.6, math.radians(135.0), math.radians(225.0), segments=28, center=(0.0, 0.0))
    for sgn in (-1, 1):
        na = math.radians(180.0 + sgn * 45.0)
        add_uv_box(f"NetCablePole_{sgn}", m_steel, (math.sin(na) * (r_bs + 0.24), math.cos(na) * (r_bs + 0.24), 3.9), (0.12, 0.12, 7.8))

    # 2. GRADAS REALES EN HERRADURA C¹-CONTINUA (Curva detrás de Home + Alas rectas paralelas a 1B y 3B)
    hs_info = build_horseshoe_grandstand(
        spec,
        m_concrete,
        m_concrete_dark,
        m_brick,
        m_aisle,
        m_rail,
        m_vomitory,
        lower_seat_mats,
        upper_seat_mats,
        bleacher_seat_mats,
    )
    build_stadium_canopy(spec, hs_info, m_roof, m_steel, m_concrete_dark, m_brick, m_glass, m_yellow, m_fascia)

    # Cierre perimetral continuo entre el extremo de cada ala recta (wing_len) y los postes de foul
    fd = spec["foul_dist"]
    s2_w = math.sqrt(2.0)
    r_front_w = hs_info["r_front"]
    wl = spec["wing_len"]
    side_wall_mat = m_brick if spec.get("has_brick_accent") else m_concrete_dark
    for sign, lbl in [(-1, "3B"), (1, "1B")]:
        sx = sign * (r_front_w + wl) / s2_w
        sy = (wl - r_front_w) / s2_w
        ex = sign * (fd + 1.4)
        ey = fd - 1.4
        dx_w = ex - sx
        dy_w = ey - sy
        w_len = math.hypot(dx_w, dy_w)
        if w_len > 0.5:
            w_ang = math.atan2(dy_w, dx_w)
            mx_w = (sx + ex) * 0.5
            my_w = (sy + ey) * 0.5
            add_uv_box(f"SideFoulWall_{lbl}", side_wall_mat, (mx_w, my_w, 1.25), (w_len + 0.8, 0.65, 2.50), rot=w_ang)
            add_uv_box(f"SideFoulCap_{lbl}", m_yellow, (mx_w, my_w, 2.58), (w_len + 0.8, 0.72, 0.18), rot=w_ang)

    # 3. Dugouts con Escalones, Barandas y Vallas Publicitarias Superiores integrados al pie de las alas 1B y 3B
    for sign, label in [(-1, "3B"), (1, "1B")]:
        ang = -sign * math.radians(45)
        s_dug = min(wl - 14.0, 18.0)
        r_d = r_front_w - 1.75
        cx = sign * (r_d + s_dug) / s2_w
        cy = (s_dug - r_d) / s2_w
        add_uv_box(f"DugoutBack_{label}", m_concrete, (cx + sign * 1.45, cy - 1.45, 0.78), (1.1, 13.6, 1.56), rot=ang)
        add_uv_box(f"DugoutSideA_{label}", m_concrete, (cx - sign * 3.55, cy - 6.25, 0.78), (2.45, 0.55, 1.56), rot=ang)
        add_uv_box(f"DugoutSideB_{label}", m_concrete, (cx + sign * 5.85, cy + 3.25, 0.78), (2.45, 0.55, 1.56), rot=ang)
        add_uv_box(f"DugoutRoof_{label}", m_roof, (cx + sign * 0.65, cy - 0.65, 1.58), (2.90, 14.0, 0.20), rot=ang)
        add_uv_box(f"DugoutFascia_{label}", m_dugout_trim, (cx - sign * 0.55, cy + 0.55, 1.60), (0.22, 14.05, 0.26), rot=ang)
        add_uv_box(f"DugoutBench_{label}", m_dugout_trim, (cx + sign * 0.85, cy - 0.85, 0.42), (0.65, 11.4, 0.48), rot=ang)
        add_uv_box(f"DugoutRail_{label}", m_yellow, (cx - sign * 0.42, cy + 0.42, 0.88), (0.14, 12.8, 0.14), rot=ang)
        for p_i in (-4.8, -1.6, 1.6, 4.8):
            px = cx - sign * 0.42 - math.sin(ang) * p_i
            py = cy + 0.42 + math.cos(ang) * p_i
            add_uv_box(f"DugoutPost_{label}_{p_i}", m_steel, (px, py, 0.44), (0.10, 0.10, 0.88), rot=ang)
        # Valla publicitaria oficial sobre el techo del dugout mirando al diamante
        ad_mat = m_dugout_ad_1b if label == "1B" else m_dugout_ad_3b
        face_rot = ang + (math.pi * 0.5 if label == "1B" else -math.pi * 0.5)
        add_uv_box(f"DugoutTopSignBack_{label}", m_concrete_dark, (cx + sign * 0.55, cy - 0.55, 1.98), (0.24, 10.6, 0.62), rot=ang)
        add_uv_panel(
            f"DugoutTopSign_{label}",
            ad_mat,
            (cx + sign * 0.38, cy - 0.38, 1.98),
            width=10.4,
            height=0.58,
            rot_z=face_rot,
        )
        # Detalles interiores del dugout: escalones, rack de bates y cooler de hidratación
        for st_i in range(3):
            sx_st = cx - sign * (0.22 - st_i * 0.24)
            sy_st = cy + (0.22 - st_i * 0.24)
            add_uv_box(f"DugoutStep_{label}_{st_i}", m_concrete_dark, (sx_st, sy_st, 0.14 * (2 - st_i) + 0.06), (0.26, 11.8, 0.14), rot=ang)
        # Rack de bates vertical en el fondo interior
        rx_rk = cx + sign * 0.72 + math.sin(ang) * 2.2
        ry_rk = cy - 0.72 - math.cos(ang) * 2.2
        add_uv_box(f"DugoutBatRack_{label}", m_steel, (rx_rk, ry_rk, 0.58), (0.34, 1.95, 0.92), rot=ang)
        for bk in range(6):
            off_b = -0.75 + bk * 0.30
            bx_r = rx_rk - math.sin(ang) * off_b
            by_r = ry_rk + math.cos(ang) * off_b
            add_cylinder_disc(f"DugoutBat_{label}_{bk}", m_wood_rack, (bx_r, by_r, 0.62), 0.032, 0.86, segments=6)
        # Cooler de hidratación naranja con tapa blanca sobre base metálica
        cl_off = -3.8
        cl_x = cx + sign * 0.66 - math.sin(ang) * cl_off
        cl_y = cy - 0.66 + math.cos(ang) * cl_off
        add_uv_box(f"DugoutCoolerStand_{label}", m_steel, (cl_x, cl_y, 0.26), (0.64, 0.64, 0.52), rot=ang)
        add_cylinder_disc(f"DugoutCoolerBody_{label}", m_cooler_orange, (cl_x, cl_y, 0.78), 0.27, 0.54, segments=14)
        add_cylinder_disc(f"DugoutCoolerLid_{label}", m_white, (cl_x, cl_y, 1.07), 0.285, 0.06, segments=14)

    # 4. Bullpens Auténticos Diferenciados por Estadio (todos al aire libre con zona de bancas cubierta)
    of_r_lf = spec["of_r"]
    of_r_cf = spec["of_r_cf"]
    of_r_rf = spec["of_r_rf"]
    wh = spec["wall_h"]
    bp_mode = spec["bullpen_mode"]

    if bp_mode == "outfield_cf_flanks":
        # Estadio Cibao: ambos bullpens detrás de la barda flanqueando el Batter's Eye de CF + jaula de bateo 2do nivel
        for sgn, lbl in [(-1, "LF"), (1, "RF")]:
            ang_c = math.radians(sgn * 13.0)
            r_bp = of_r_cf + 4.8
            bx, by = math.sin(ang_c) * r_bp, math.cos(ang_c) * r_bp
            # Orientado paralelo a la barda: +X local hacia atrás (+r_bp), -X local hacia el campo
            rot_bp = -ang_c - math.pi * 0.5
            build_bullpen_complex(
                f"Bullpen_{lbl}", (bx, by), rot_bp,
                m_clay, m_field_grass, m_white, m_dugout_trim, m_roof, m_steel, m_rail, m_net, m_concrete_dark,
                has_rear_wall=True, has_front_fence=False,
            )
        # Jaula de bateo en 2do nivel detrás del Batter's Eye con estructura metálica reforzada
        add_uv_box("CibaoBattingCageDeck", m_concrete_dark, (0.0, of_r_cf + 7.2, 4.2), (18.4, 4.8, 0.44), rot=0.0)
        add_uv_box("CibaoBattingCageNet", m_net, (0.0, of_r_cf + 7.2, 6.2), (17.2, 4.0, 3.6), rot=0.0)
        for cx_c in (-8.8, -4.4, 0.0, 4.4, 8.8):
            for cy_off in (-2.1, 2.1):
                add_uv_box(f"CibaoCageCol_{cx_c:.1f}_{cy_off:.1f}", m_steel, (cx_c, of_r_cf + 7.2 + cy_off, 6.25), (0.18, 0.18, 4.0), rot=0.0)
        add_uv_box("CibaoCageBeamF", m_yellow, (0.0, of_r_cf + 5.1, 8.15), (18.0, 0.22, 0.24), rot=0.0)
        add_uv_box("CibaoCageBeamB", m_yellow, (0.0, of_r_cf + 9.3, 8.15), (18.0, 0.22, 0.24), rot=0.0)
        # Acentos arquitectónicos amarillo/negro en fachada exterior del Estadio Cibao
        r_f_c = hs_info["r_front"]
        d_f_c = hs_info["d_high_end"] + 0.8
        for acc_i in range(7):
            ua = hs_info["roof_u0"] + (hs_info["roof_u1"] - hs_info["roof_u0"]) * ((acc_i + 0.5) / 7.0)
            ax_c, ay_c, nx_c, ny_c = eval_horseshoe_pt(ua, d_f_c, r_f_c, spec["wing_len"])
            add_uv_box(f"CibaoFacadeAccent_{acc_i}", m_yellow, (ax_c, ay_c, hs_info["z_high_top"] * 0.55), (0.55, 0.30, hs_info["z_high_top"] * 0.95), rot=math.atan2(-nx_c, ny_c))

    elif bp_mode == "quisqueya_modern":
        # Estadio Quisqueya: Bullpen Licey detrás del jardín izquierdo-central + VIP Bar Lounge en foul LF + Bullpen Escogido en esquina RF
        ang_l = math.radians(-25.0)
        r_bp_l = (of_r_lf + of_r_cf) * 0.5 + 4.5
        build_bullpen_complex(
            "Bullpen_LF", (math.sin(ang_l) * r_bp_l, math.cos(ang_l) * r_bp_l), -ang_l - math.pi * 0.5,
            m_clay, m_field_grass, m_white, m_dugout_trim, m_roof, m_steel, m_rail, m_net, m_concrete_dark,
            has_rear_wall=True, has_front_fence=False,
        )
        # Licey VIP Bar Lounge en la franja lateral izquierda de foul (con barandas, mesas altas y taburetes)
        vip_rot = math.radians(45)
        vc, vs = math.cos(vip_rot), math.sin(vip_rot)
        add_uv_box("QuisqueyaVipDeck", m_concrete, (-47.0, 48.0, 0.45), (5.2, 16.0, 0.90), rot=vip_rot)
        add_uv_box("QuisqueyaVipBar", m_dugout_trim, (-48.5, 46.5, 1.35), (1.4, 10.0, 1.10), rot=vip_rot)
        add_uv_box("QuisqueyaVipBarTop", m_white, (-48.5, 46.5, 1.94), (1.62, 10.2, 0.08), rot=vip_rot)
        add_uv_box("QuisqueyaVipCanopy", m_roof, (-47.5, 47.5, 3.20), (4.6, 14.0, 0.16), rot=vip_rot)
        add_uv_box("QuisqueyaVipRailFront", m_rail, (-45.1, 49.9, 1.48), (0.08, 15.8, 0.08), rot=vip_rot)
        for p_off in (-6.2, -2.0, 2.0, 6.2):
            px_p = -47.5 - vs * p_off
            py_p = 47.5 + vc * p_off
            add_uv_box(f"QuisqueyaVipPost_{p_off:.1f}", m_steel, (px_p + vc * 1.8, py_p + vs * 1.8, 2.05), (0.14, 0.14, 2.35), rot=vip_rot)
            add_cylinder_disc(f"QuisqueyaVipTable_{p_off:.1f}", m_white, (px_p + vc * 0.9, py_p + vs * 0.9, 1.48), 0.42, 0.06, segments=12)
            add_cylinder_disc(f"QuisqueyaVipTableLeg_{p_off:.1f}", m_steel, (px_p + vc * 0.9, py_p + vs * 0.9, 1.18), 0.06, 0.56, segments=8)
            add_cylinder_disc(f"QuisqueyaVipStool_{p_off:.1f}", m_dugout_trim, (px_p + vc * 0.2, py_p + vs * 0.2, 1.18), 0.18, 0.50, segments=10)
        # Bullpen Escogido/visitante en el costado/esquina de RF
        build_bullpen_complex(
            "Bullpen_RF", (54.5, 43.0), math.radians(-45) + math.pi,
            m_clay, m_field_grass, m_white, m_dugout_trim, m_roof, m_steel, m_rail, m_net, m_concrete_dark,
            has_rear_wall=False, has_front_fence=True,
        )

    elif bp_mode == "outfield_corners_open":
        # Tetelo Vargas y Francisco A. Micheli: bullpens abiertos/visibles detrás de las esquinas de LF y RF
        for sgn, lbl in [(-1, "LF"), (1, "RF")]:
            ang_c = math.radians(sgn * 37.5)
            r_bp = (of_r_lf if sgn < 0 else of_r_rf) + 4.8
            bx, by = math.sin(ang_c) * r_bp, math.cos(ang_c) * r_bp
            rot_bp = -ang_c - math.pi * 0.5
            build_bullpen_complex(
                f"Bullpen_{lbl}", (bx, by), rot_bp,
                m_clay, m_field_grass, m_white, m_dugout_trim, m_roof, m_steel, m_rail, m_net, m_concrete_dark,
                has_rear_wall=False, has_front_fence=False,
            )
        if spec["id"] == "francisco-micheli":
            add_uv_box("MicheliBattingCage", m_net, (0.0, of_r_cf + 7.4, 2.2), (16.0, 4.2, 3.8), rot=0.0)
            add_uv_box("MicheliServiceShed", m_concrete_dark, (52.0, 88.0, 1.5), (5.5, 4.0, 3.0), rot=math.radians(-37))

    else:
        # Estadio Julián Javier: bullpens clásicos en zona de foul pegados al muro lateral de LF y RF
        for sgn, lbl in [(-1, "LF"), (1, "RF")]:
            ang_bp = -sgn * math.radians(45) if sgn > 0 else math.radians(45) + math.pi
            bx, by = sgn * 50.5, 43.5
            build_bullpen_complex(
                f"Bullpen_{lbl}", (bx, by), ang_bp,
                m_clay, m_field_grass, m_white, m_dugout_trim, m_roof, m_steel, m_rail, m_net, m_concrete_dark,
                has_rear_wall=False, has_front_fence=True,
            )

    # 5. Barda de Outfield (con ventanas de malla donde hay bullpens detrás) + Bleachers Escalonados
    bp_windows = spec.get("bullpen_wall_windows", [])

    def is_bp_window(deg_val):
        return any(w0 <= deg_val <= w1 for (w0, w1) in bp_windows)

    mesh_w = bpy.data.meshes.new("OutfieldWall")
    obj_w = bpy.data.objects.new("OutfieldWall", mesh_w)
    bpy.context.collection.objects.link(obj_w)
    obj_w.data.materials.append(m_wall_pad)
    bm_w = bmesh.new()
    uv_w = bm_w.loops.layers.uv.verify()

    mesh_r = bpy.data.meshes.new("OutfieldTopRail")
    obj_r = bpy.data.objects.new("OutfieldTopRail", mesh_r)
    bpy.context.collection.objects.link(obj_r)
    obj_r.data.materials.append(m_yellow)
    bm_r = bmesh.new()
    uv_r = bm_r.loops.layers.uv.verify()

    segs = 72
    w_ib, w_ob, w_it, w_ot = [], [], [], []
    r_ib, r_ob, r_it, r_ot = [], [], [], []
    seg_degs = []
    for i in range(segs + 1):
        t = i / segs
        deg_cur = -45.0 + 90.0 * t
        seg_degs.append(deg_cur)
        a = math.radians(deg_cur)
        if t <= 0.5:
            u_local = t * 2.0
            rad = of_r_lf + (of_r_cf - of_r_lf) * math.sin(u_local * math.pi * 0.5)
        else:
            u_local = (t - 0.5) * 2.0
            rad = of_r_cf + (of_r_rf - of_r_cf) * (1.0 - math.cos(u_local * math.pi * 0.5))
        sx, cy_d = math.sin(a), math.cos(a)
        cur_wh = 1.18 if is_bp_window(deg_cur) else wh
        w_ib.append(bm_w.verts.new((sx * rad, cy_d * rad, 0.0)))
        w_ob.append(bm_w.verts.new((sx * (rad + 1.0), cy_d * (rad + 1.0), 0.0)))
        w_it.append(bm_w.verts.new((sx * rad, cy_d * rad, cur_wh)))
        w_ot.append(bm_w.verts.new((sx * (rad + 1.0), cy_d * (rad + 1.0), cur_wh)))

        rail_z = 2.65 if is_bp_window(deg_cur) else wh
        r_ib.append(bm_r.verts.new((sx * (rad - 0.16), cy_d * (rad - 0.16), rail_z)))
        r_ob.append(bm_r.verts.new((sx * (rad + 1.16), cy_d * (rad + 1.16), rail_z)))
        r_it.append(bm_r.verts.new((sx * (rad - 0.16), cy_d * (rad - 0.16), rail_z + 0.34)))
        r_ot.append(bm_r.verts.new((sx * (rad + 1.16), cy_d * (rad + 1.16), rail_z + 0.34)))

    for i in range(segs):
        u0, u1 = i / segs, (i + 1) / segs
        for bm_cur, uv_cur, ib, ob, it, ot in [(bm_w, uv_w, w_ib, w_ob, w_it, w_ot), (bm_r, uv_r, r_ib, r_ob, r_it, r_ot)]:
            for vs, uvs in [
                ((ib[i], ib[i + 1], it[i + 1], it[i]), [(u0, 0.0), (u1, 0.0), (u1, 1.0), (u0, 1.0)]),
                ((ob[i + 1], ob[i], ot[i], ot[i + 1]), [(u1, 0.0), (u0, 0.0), (u0, 1.0), (u1, 1.0)]),
                ((it[i], it[i + 1], ot[i + 1], ot[i]), [(u0, 0.0), (u1, 0.0), (u1, 1.0), (u0, 1.0)]),
            ]:
                f = bm_cur.faces.new(vs)
                f.smooth = True
                for lp, uvc in zip(f.loops, uvs):
                    lp[uv_cur].uv = uvc

    bmesh.ops.recalc_face_normals(bm_w, faces=bm_w.faces)
    bm_w.to_mesh(mesh_w)
    bm_w.free()
    bmesh.ops.recalc_face_normals(bm_r, faces=bm_r.faces)
    bm_r.to_mesh(mesh_r)
    bm_r.free()

    # Reja translúcida sobre las ventanas de bullpen en la barda
    for wi, (w0, w1) in enumerate(bp_windows):
        r_mid = (of_r_lf + of_r_cf) * 0.5 if w1 < 0 else (of_r_cf + of_r_rf) * 0.5
        if abs(w0) < 20 and abs(w1) < 20:
            r_mid = of_r_cf
        add_uv_arc(f"BullpenWallFence_{wi}", m_net, r_mid + 0.15, r_mid + 0.25, 1.18, 2.65, math.radians(w0), math.radians(w1), segments=14, center=(0.0, 0.0))

    # Gradas escalonadas reales también en los Bleachers de los Jardines
    for bi, (b_deg0, b_deg1, r_in, r_out, z0, z1, b_steps) in enumerate(spec["bleachers"]):
        n_b_sec = max(3, int(abs(b_deg1 - b_deg0) / 8))
        build_stepped_grandstand_section(
            f"OutfieldBleacherBowl_{bi}",
            m_concrete, m_aisle, m_rail, bleacher_seat_mats,
            r_in=r_in, r_out=r_out, z_bot=z0, z_top=z1,
            deg_start=b_deg0, deg_end=b_deg1,
            num_steps=b_steps, num_sections=n_b_sec, center=(0.0, 0.0),
            aisle_frac=0.09, add_front_rail=True, add_aisle_rails=True,
        )
        add_uv_arc(f"BleacherBackWall_{bi}", m_concrete_dark, r_out, r_out + 0.9, 0.0, z1 + 0.9, math.radians(b_deg0), math.radians(b_deg1), segments=24, center=(0.0, 0.0), u_repeat=8.0, v_repeat=2.0)

    # 6. Batter's Eye (verde mate oscuro SIN emisiones) + Pizarra Gigante con Torres Publicitarias + Pizarra Auxiliar
    eye_y = of_r_cf + 2.5
    add_uv_box("BattersEye", m_eye, (0.0, eye_y, 5.0), (24.0, 2.2, 10.0))
    add_uv_box("BattersEyeCoping", m_concrete_dark, (0.0, eye_y - 1.15, 10.1), (24.4, 0.4, 0.35))
    add_uv_box("FlagPole_RD", m_steel, (0.0, eye_y + 1.6, 12.5), (0.26, 0.26, 25.0))
    add_uv_box("Flag_RD", m_flag, (2.25, eye_y + 1.6, 22.8), (4.4, 0.08, 2.7))

    jb_y = of_r_lf + 5.2
    jr = math.radians(15)
    cos_j, sin_j = math.cos(jr), math.sin(jr)
    add_uv_box("JumbotronFrame", m_concrete_dark, (-28.0, jb_y, 15.0), (33.5, 1.8, 12.4), rot=jr)
    # Valla superior Copa Banreservas sobre la pantalla gigante
    add_uv_box("JumbotronCrownBox", m_dugout_trim, (-28.0, jb_y, 22.3), (26.0, 1.8, 2.2), rot=jr)
    add_uv_panel("JumbotronCrownAd", m_crown_ad, (-28.0 + sin_j * 0.96, jb_y - cos_j * 0.96, 22.3), width=25.4, height=1.95, rot_z=jr)
    # Paneles publicitarios laterales en las torres de la pantalla gigante (Claro / Presidente)
    for side_s, ad_m, nm in [(-14.4, m_tower_ad_l, "ScoreboardTowerAd_L"), (14.4, m_tower_ad_r, "ScoreboardTowerAd_R")]:
        px = -28.0 + cos_j * side_s + sin_j * 0.96
        py = jb_y + sin_j * side_s - cos_j * 0.96
        add_uv_panel(nm, ad_m, (px, py, 15.0), width=3.9, height=11.4, rot_z=jr)

    add_uv_box("JumbotronLegL", m_steel, (-39.0, jb_y + 2.9, 5.4), (1.3, 1.3, 10.8))
    add_uv_box("JumbotronLegR", m_steel, (-17.0, jb_y - 3.0, 5.4), (1.3, 1.3, 10.8))

    if spec["aux_board"]:
        ax, ay, az, arot = spec["aux_board"]
        ar = math.radians(arot)
        add_uv_box("AuxScoreboardFrame", m_concrete_dark, (ax, ay, az), (17.2, 1.3, 5.6), rot=ar)
        add_uv_panel(
            "AuxScoreboardScreen",
            m_aux_screen,
            (ax + math.sin(ar) * 0.72, ay - math.cos(ar) * 0.72, az),
            width=16.2,
            height=4.8,
            rot_z=ar,
        )
        add_uv_box("AuxScoreboardLegL", m_steel, (ax - 5.5, ay + 1.2, az * 0.5), (0.85, 0.85, az))
        add_uv_box("AuxScoreboardLegR", m_steel, (ax + 5.5, ay - 1.2, az * 0.5), (0.85, 0.85, az))

    # 7. Postes de Foul
    fd = spec["foul_dist"]
    for sign, lbl in [(-1, "LF"), (1, "RF")]:
        fx, fy = sign * fd, fd
        add_uv_box(f"FoulPole_{lbl}", m_yellow, (fx, fy, 8.5), (0.32, 0.32, 17.0))
        add_uv_box(f"FoulWing_{lbl}", m_yellow, (fx - sign * 0.48, fy - 0.48, 11.5), (0.07, 1.15, 10.0), rot=sign * math.radians(45))

    # 8. Torres de Iluminación Profesionales 100% Exteriores (fuera del campo y de las gradas)
    for idx, (tx, ty) in enumerate(spec["towers"]):
        dx_f = 0.0 - tx
        dy_f = 35.0 - ty
        rot = math.atan2(dx_f, -dy_f)
        fx_dir = math.sin(rot)
        fy_dir = -math.cos(rot)
        rx_dir = math.cos(rot)
        ry_dir = math.sin(rot)
        add_uv_box(f"LightMastBase_{idx}", m_concrete_dark, (tx, ty, 2.0), (2.4, 2.4, 4.0), rot=rot)
        add_uv_box(f"LightMast_{idx}", m_steel, (tx, ty, 19.5), (0.95, 0.95, 35.0), rot=rot)
        add_uv_box(f"LightCatwalk_{idx}", m_steel, (tx + fx_dir * 0.6, ty + fy_dir * 0.6, 35.6), (8.6, 1.8, 0.34), rot=rot)
        for bsgn, blbl in [(-1, "L"), (1, "R")]:
            bx_br = tx + fx_dir * 0.4 + rx_dir * (bsgn * 1.95)
            by_br = ty + fy_dir * 0.4 + ry_dir * (bsgn * 1.95)
            add_uv_box(f"LightBrace{blbl}_{idx}", m_steel, (bx_br, by_br, 33.4), (0.20, 0.20, 4.8), rot=(0.0, bsgn * 0.56, rot))
        add_uv_box(f"LightHead_{idx}", m_steel, (tx + fx_dir * 0.6, ty + fy_dir * 0.6, 37.8), (8.2, 1.2, 3.8), rot=rot)
        for row_i, rz in enumerate((36.6, 37.8, 39.0)):
            add_uv_box(f"LightEmissive_{idx}_{row_i}", m_light, (tx + fx_dir * 1.26, ty + fy_dir * 1.26, rz), (7.2, 0.28, 0.62), rot=rot)

    # 9. Arboleda Perimetral y Palmeras Reales Dominicanas (con troncos suavemente curvados)
    palms = [(-74, 134, 13.5), (-52, 142, 15.5), (-18, 144, 14.5), (20, 142, 15.0), (54, 138, 13.8), (76, 130, 14.2)]
    if spec["landmark"] == "san_pedro_palms":
        palms += [
            (-88, 120, 16.8), (-62, 128, 18.4), (-34, 135, 12.6), (-6, 138, 17.5),
            (12, 136, 11.8), (38, 133, 18.8), (64, 127, 13.2), (86, 118, 16.2),
        ]
    for idx, (px, py, h) in enumerate(palms):
        bend_dir = (idx * 1.37) % (math.pi * 2.0)
        bend_amt = 1.05 + (idx % 4) * 0.28 if spec["landmark"] == "san_pedro_palms" else 0.35 + (idx % 3) * 0.20
        top_x, top_y, top_z = build_curved_palm_trunk(f"PalmTrunk_{idx}", m_palm_trunk, (px, py), h, bend_dir=bend_dir, bend_amount=bend_amt, segs=6)
        add_cylinder_disc(f"PalmCrown_{idx}", m_palm_trunk, (top_x, top_y, top_z - 0.10), 0.44, 0.55, segments=10)
        for k in range(10):
            ang = k * (2 * math.pi / 10) + (idx % 3) * 0.18
            upper_tier = (k % 2 == 0)
            build_arched_palm_frond(
                f"PalmLeaf_{idx}_{k}",
                m_palm_leaf,
                (top_x, top_y, top_z - (0.05 if upper_tier else 0.28)),
                ang,
                length=4.0 if upper_tier else 4.4,
                arch_lift=0.95 if upper_tier else 0.55,
                arch_drop=1.35 if upper_tier else 1.75,
            )

    # Anillo urbano 360° + arboleda exterior para eliminar el corte al vacío en cualquier cámara
    lm = spec["landmark"]
    for bi in range(36):
        ang_d = bi * 10.0
        # Dejar libre el eje del Monumento en Santiago (10°..32°)
        if lm == "monumento_santiago" and 10.0 <= ang_d <= 32.0:
            continue
        ang_r = math.radians(ang_d)
        r_city = 178.0 + ((bi * 37) % 58)
        cx_b = math.sin(ang_r) * r_city
        cy_b = 35.0 + math.cos(ang_r) * r_city
        bw = 14.0 + ((bi * 13) % 14)
        bd = 12.0 + ((bi * 17) % 10)
        if lm == "santo_domingo":
            bh = 18.0 + ((bi * 29) % 34)
        else:
            bh = 9.0 + ((bi * 19) % 15)
        add_building_box(f"UrbanRingBldg_{bi}", m_skyline, (cx_b, cy_b, bh * 0.5 - 0.2), (bw, bd, bh), rot=-ang_r)
        if bi % 2 == 0:
            r_tr = 156.0 + ((bi * 11) % 14)
            tx_tr = math.sin(ang_r + 0.05) * r_tr
            ty_tr = 35.0 + math.cos(ang_r + 0.05) * r_tr
            add_cylinder_disc(f"OuterTreeTrunk_{bi}", m_palm_trunk, (tx_tr, ty_tr, 2.2), 0.35, 4.8, segments=8)
            build_organic_tree_canopy(f"OuterTreeCanopy_{bi}", m_hill, (tx_tr, ty_tr, 5.6), radius=2.9, height=3.8, seed=bi)

    # 10. Hitos Urbanos y Geográficos Reales de cada Ciudad LIDOM
    if lm == "santo_domingo":
        towers_sd = [(-98, 174, 18, 36), (-64, 184, 22, 48), (-26, 192, 24, 40), (16, 188, 20, 54), (48, 180, 22, 44), (84, 172, 24, 38)]
        for idx, (bx, by, bw, bh) in enumerate(towers_sd):
            add_building_box(f"CitySkyline_{idx}", m_skyline, (bx, by, bh * 0.5), (bw, 16.0, bh))
            # Remates de azotea / cuartos de máquinas
            add_uv_box(f"CitySkylinePenthouse_{idx}", m_concrete_dark, (bx, by, bh + 1.4), (bw * 0.52, 8.2, 2.8))
            if bh >= 42:
                add_cylinder_disc(f"CitySkylineAntenna_{idx}", m_steel, (bx + bw * 0.16, by, bh + 6.4), 0.16, 7.6, segments=6)
                add_cylinder_disc(f"CitySkylineBeacon_{idx}", m_aviation_red, (bx + bw * 0.16, by, bh + 10.3), 0.34, 0.34, segments=8)
                add_cylinder_disc(f"CitySkylineBeaconCorner_{idx}", m_aviation_red, (bx - bw * 0.32, by - 4.0, bh + 3.0), 0.24, 0.24, segments=8)
    elif lm == "monumento_santiago":
        # Colina orgánica suavizada + cordillera al fondo + Monumento asentado en la cima
        build_organic_hill("CibaoHill_Main", m_hill, 26.0, 178.0, 74.0, 38.0, 18.5, z_base=-0.25)
        build_organic_hill("CibaoHill_West", m_hill, -48.0, 202.0, 72.0, 36.0, 22.0, z_base=-0.25)
        build_organic_hill("CibaoHill_East", m_hill, 96.0, 196.0, 68.0, 34.0, 20.0, z_base=-0.25)
        build_organic_hill("CibaoCordillera", m_hill, 0.0, 248.0, 180.0, 54.0, 30.0, z_base=-0.25)
        for ti, (tx_s, ty_s) in enumerate([(-8, 164), (56, 166), (10, 156), (42, 156), (26, 152)]):
            add_cylinder_disc(f"HillTreeT_{tx_s}", m_palm_trunk, (tx_s, ty_s, 7.5), 0.32, 5.0, segments=8)
            build_organic_tree_canopy(f"HillTreeC_{tx_s}", m_palm_leaf, (tx_s, ty_s, 10.8), radius=3.0, height=4.0, seed=ti + 30)
        add_uv_box("MonumentoStep1", m_monument, (26.0, 176.0, 17.6), (20.0, 20.0, 2.4))
        add_uv_box("MonumentoPlinth", m_monument, (26.0, 176.0, 20.6), (15.5, 15.5, 4.4))
        for ul_i, (ux, uy) in enumerate([(17.0, 167.0), (35.0, 167.0), (17.0, 185.0), (35.0, 185.0)]):
            add_uv_box(f"MonumentoUplight_{ul_i}", m_concrete_dark, (ux, uy, 19.0), (0.8, 0.8, 0.6))
        add_cylinder_disc("MonumentoColBase", m_monument, (26.0, 176.0, 23.6), 5.2, 1.8, segments=24)
        add_cylinder_disc("MonumentoCol", m_monument, (26.0, 176.0, 34.5), 4.0, 24.5, segments=24)
        add_cylinder_disc("MonumentoMidRing", m_monument, (26.0, 176.0, 35.2), 4.5, 1.0, segments=24)
        add_cylinder_disc("MonumentoGallery", m_monument, (26.0, 176.0, 46.8), 5.0, 1.4, segments=24)
        add_cylinder_disc("MonumentoCap", m_monument, (26.0, 176.0, 49.6), 3.0, 4.4, segments=20)
        add_uv_box("MonumentoStatue", m_monument, (26.0, 176.0, 53.6), (1.6, 1.6, 4.6))
    elif lm == "loma_quita_espuela":
        qe_hills = [
            ("QuitaEspuela_W", -80.0, 186.0, 68.0, 36.0, 28.0),
            ("QuitaEspuela_Main", -12.0, 202.0, 86.0, 42.0, 42.0),
            ("QuitaEspuela_E", 66.0, 190.0, 72.0, 36.0, 32.0),
        ]
        for h_name, cx_h, cy_h, rx_h, ry_h, ht_h in qe_hills:
            build_organic_hill(h_name, m_hill, cx_h, cy_h, rx_h, ry_h, ht_h, z_base=-0.25)

        def hill_z(x, y):
            best = -0.25
            for _, cx_h, cy_h, rx_h, ry_h, ht_h in qe_hills:
                t = math.hypot((x - cx_h) / rx_h, (y - cy_h) / ry_h)
                if t < 1.0:
                    z_h = -0.25 + ht_h * (math.cos(t * math.pi * 0.5) ** 1.35)
                    if z_h > best:
                        best = z_h
            return best

        # Arboleda escalonada firmemente asentada en Loma Quita Espuela
        tree_mats = [m_hill, m_palm_leaf, m_forest_deep]
        for ti in range(30):
            ang_t = math.radians(-52 + (ti % 10) * 11.5)
            row_t = ti // 10
            tx_q = -10.0 + math.sin(ang_t) * (76.0 + row_t * 14.0) + ((ti * 17) % 11 - 5) * 1.4
            ty_q = 158.0 + row_t * 18.0 + ((ti * 13) % 7) * 1.5
            tz_q = max(1.0, hill_z(tx_q, ty_q))
            r_c = 3.2 + (ti % 4) * 0.85
            build_organic_tree_canopy(
                f"QuitaEspuelaTree_{ti}",
                tree_mats[ti % 3],
                (tx_q, ty_q, tz_q + r_c * 0.48),
                radius=r_c,
                height=r_c * 1.25,
                seed=ti + 60,
            )
    elif lm == "la_romana_corral":
        # Silueta industrial refinada del ingenio azucarero de La Romana + silos + cinta transportadora
        add_uv_box("RomanaIngenioHall", m_concrete_dark, (74.0, 176.0, 6.2), (28.0, 16.0, 12.4))
        add_uv_box("RomanaIngenioRoof", m_roof, (74.0, 176.0, 13.0), (29.2, 17.0, 1.3))
        add_uv_box("RomanaIngenioSawtooth", m_concrete, (68.0, 176.0, 15.0), (14.0, 12.0, 2.8))
        add_uv_box("RomanaConveyor", m_steel, (56.0, 171.0, 8.8), (15.0, 1.8, 1.6), rot=(0.0, -0.32, 0.0))
        add_cylinder_disc("RomanaSilo_1", m_concrete, (88.0, 169.0, 9.5), 4.2, 19.0, segments=16)
        add_cylinder_disc("RomanaSilo_2", m_concrete, (96.0, 173.0, 8.0), 3.6, 16.0, segments=16)
        add_cylinder_disc("RomanaChimney_1", m_steel, (70.0, 170.0, 17.5), 1.45, 35.0, segments=16)
        add_cylinder_disc("RomanaChimneyBand_1", m_cooler_orange, (70.0, 170.0, 31.0), 1.52, 2.4, segments=16)
        add_cylinder_disc("RomanaChimney_2", m_steel, (79.0, 172.0, 15.5), 1.25, 31.0, segments=16)
        add_cylinder_disc("RomanaChimneyBand_2", m_cooler_orange, (79.0, 172.0, 27.5), 1.32, 2.2, segments=16)
        # Pórticos distintivos de El Corral alineados exactamente con sus dos columnas fuera de las líneas de foul
        for sgn, lbl in [(-1, "3B"), (1, "1B")]:
            px_c = sgn * 64.0
            py_c = 48.0
            rot_c = -sgn * math.radians(45)
            vy_x = -math.sin(rot_c)
            vy_y = math.cos(rot_c)
            add_uv_box(f"CorralPorticoBeam_{lbl}", m_dugout_trim, (px_c, py_c, 6.2), (2.2, 11.4, 0.75), rot=rot_c)
            add_uv_box(f"CorralPorticoColA_{lbl}", m_steel, (px_c - vy_x * 4.8, py_c - vy_y * 4.8, 3.1), (0.65, 0.65, 6.2), rot=rot_c)
            add_uv_box(f"CorralPorticoColB_{lbl}", m_steel, (px_c + vy_x * 4.8, py_c + vy_y * 4.8, 3.1), (0.65, 0.65, 6.2), rot=rot_c)

    out_path = os.path.join(OUT_DIR, f"stadium_{spec['id']}.glb")
    bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", export_yup=True, export_normals=True)
    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"LIDOM_STEPPED_STADIUM_OK: {spec['id']} -> {out_path} ({size_kb:.1f} KB)")
    if spec["id"] == "quisqueya":
        shutil.copyfile(out_path, OUT_DEFAULT_GLB)
        print(f"COPIED_DEFAULT_STADIUM_OK: {OUT_DEFAULT_GLB}")


if __name__ == "__main__":
    for s in STADIUM_SPECS:
        build_lidom_stadium(s)
