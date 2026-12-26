import os
import math
import numpy as np
import trimesh

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "assets", "3d"))
os.makedirs(OUT_DIR, exist_ok=True)
OUT_GLB = os.path.join(OUT_DIR, "baseball_kit.glb")


def make_lathe_y(profile_ry, segments=28, sx=1.0, sz=1.0):
    """Genera malla de revolución alrededor del eje Y (Three.js Y-up) con perfiles suaves."""
    # Interpolar perfil con Catmull-Rom / subdivisión lineal suave para mayor resolución
    dense = []
    for i in range(len(profile_ry) - 1):
        r0, y0 = profile_ry[i]
        r1, y1 = profile_ry[i + 1]
        steps = 3
        for s in range(steps):
            t = s / steps
            dense.append((r0 + (r1 - r0) * t, y0 + (y1 - y0) * t))
    dense.append(profile_ry[-1])

    verts = []
    faces = []
    rings = []
    for r, y in dense:
        if r <= 1e-4:
            idx = len(verts)
            verts.append([0.0, y, 0.0])
            rings.append([idx])
        else:
            ring = []
            for s in range(segments):
                ang = (2.0 * math.pi * s) / segments
                ring.append(len(verts))
                verts.append([r * math.cos(ang) * sx, y, r * math.sin(ang) * sz])
            rings.append(ring)

    for i in range(len(rings) - 1):
        r1 = rings[i]
        r2 = rings[i + 1]
        if len(r1) == 1 and len(r2) > 1:
            c = r1[0]
            for s in range(segments):
                faces.append([c, r2[s], r2[(s + 1) % segments]])
        elif len(r1) > 1 and len(r2) == 1:
            c = r2[0]
            for s in range(segments):
                faces.append([r1[s], c, r1[(s + 1) % segments]])
        elif len(r1) > 1 and len(r2) > 1:
            for s in range(segments):
                ns = (s + 1) % segments
                faces.append([r1[s], r2[s], r2[ns]])
                faces.append([r1[s], r2[ns], r1[ns]])

    m = trimesh.Trimesh(vertices=np.array(verts, dtype=np.float64), faces=np.array(faces, dtype=np.int64), process=True)
    return m


def make_rounded_box(extents, center=(0.0, 0.0, 0.0), subdivisions=2):
    b = trimesh.creation.icosphere(subdivisions=subdivisions, radius=0.5)
    b.vertices *= np.array(extents, dtype=np.float64)
    b.vertices += np.array(center, dtype=np.float64)
    return b


def make_home_plate():
    # Frente plano 0.4318m en Z=-0.2159 (hacia pitcher), pico en Z=+0.2159 (hacia catcher)
    pts2d = np.array([
        [-0.2159, -0.2159],
        [ 0.2159, -0.2159],
        [ 0.2159,  0.0],
        [ 0.0,     0.2159],
        [-0.2159,  0.0],
    ], dtype=np.float64)
    verts = []
    for x, z in pts2d:
        verts.append([x, 0.0, z])
    for x, z in pts2d:
        verts.append([x, 0.032, z])
    verts.append([0.0, 0.0, 0.0])   # 10 bottom center
    verts.append([0.0, 0.032, 0.0]) # 11 top center
    faces = []
    for i in range(5):
        ni = (i + 1) % 5
        faces.append([10, ni, i])
        faces.append([11, 5 + i, 5 + ni])
        faces.append([i, ni, 5 + ni])
        faces.append([i, 5 + ni, 5 + i])
    m = trimesh.Trimesh(vertices=np.array(verts, dtype=np.float64), faces=np.array(faces, dtype=np.int64), process=True)
    return m


scene = trimesh.Scene()

# 1. Torso atlético (cintura Y=0 hasta hombros Y=0.58)
scene.add_geometry(make_lathe_y([
    (0.0, 0.0), (0.165, 0.02), (0.155, 0.14), (0.185, 0.30),
    (0.215, 0.45), (0.190, 0.54), (0.085, 0.58), (0.0, 0.585)
], sx=1.18, sz=0.72), node_name="Torso", geom_name="Torso")

# 2. Pelvis
scene.add_geometry(make_lathe_y([
    (0.0, -0.14), (0.155, -0.11), (0.180, -0.04), (0.170, 0.02), (0.0, 0.03)
], sx=1.14, sz=0.76), node_name="Pelvis", geom_name="Pelvis")

# 3. Cabeza + Cuello
scene.add_geometry(make_lathe_y([
    (0.0, 0.0), (0.055, 0.01), (0.052, 0.06), (0.095, 0.11),
    (0.105, 0.18), (0.098, 0.24), (0.065, 0.275), (0.0, 0.285)
], sx=0.92, sz=1.05), node_name="Head", geom_name="Head")

# 4. Gorra
scene.add_geometry(make_lathe_y([
    (0.0, 0.16), (0.108, 0.165), (0.110, 0.21), (0.095, 0.255), (0.055, 0.285), (0.0, 0.295)
], sx=0.95, sz=1.08), node_name="CapCrown", geom_name="CapCrown")
scene.add_geometry(make_rounded_box((0.18, 0.022, 0.14), (0.0, 0.17, 0.115)), node_name="CapVisor", geom_name="CapVisor")

# 5. Casco de bateo
scene.add_geometry(make_lathe_y([
    (0.0, 0.155), (0.116, 0.16), (0.118, 0.215), (0.102, 0.265), (0.060, 0.295), (0.0, 0.305)
], sx=0.98, sz=1.10), node_name="BattingHelmet", geom_name="BattingHelmet")

# 6. Careta, pechera y espinillera de receptor
scene.add_geometry(make_lathe_y([
    (0.0, 0.07), (0.112, 0.09), (0.122, 0.17), (0.112, 0.25), (0.065, 0.295), (0.0, 0.305)
], sx=0.98, sz=1.14), node_name="CatcherMask", geom_name="CatcherMask")
scene.add_geometry(make_rounded_box((0.36, 0.44, 0.09), (0.0, 0.28, 0.135)), node_name="ChestProtector", geom_name="ChestProtector")
scene.add_geometry(make_lathe_y([
    (0.0, -0.39), (0.058, -0.37), (0.068, -0.18), (0.074, -0.02), (0.055, 0.03), (0.0, 0.04)
], sx=0.85, sz=1.05), node_name="ShinGuard", geom_name="ShinGuard")

# 7. Extremidades (pivote en Y=0 hacia abajo -Y)
scene.add_geometry(make_lathe_y([(0.0, -0.30), (0.046, -0.28), (0.055, -0.15), (0.060, -0.03), (0.0, 0.01)]), node_name="UpperArm", geom_name="UpperArm")
scene.add_geometry(make_lathe_y([(0.0, -0.28), (0.034, -0.26), (0.040, -0.14), (0.046, -0.02), (0.0, 0.01)]), node_name="Forearm", geom_name="Forearm")
scene.add_geometry(make_lathe_y([(0.0, -0.42), (0.064, -0.39), (0.084, -0.20), (0.095, -0.04), (0.0, 0.01)]), node_name="Thigh", geom_name="Thigh")
scene.add_geometry(make_lathe_y([(0.0, -0.41), (0.044, -0.39), (0.058, -0.18), (0.062, -0.03), (0.0, 0.01)]), node_name="Shin", geom_name="Shin")
scene.add_geometry(make_rounded_box((0.105, 0.08, 0.26), (0.0, -0.035, 0.04)), node_name="Cleat", geom_name="Cleat")

# 8. Guantes
scene.add_geometry(make_rounded_box((0.16, 0.19, 0.10), (0.0, -0.04, 0.0)), node_name="FielderGlove", geom_name="FielderGlove")
scene.add_geometry(make_rounded_box((0.24, 0.26, 0.12), (0.0, -0.02, 0.0)), node_name="CatcherMitt", geom_name="CatcherMitt")

# 9. Bate de madera (perilla en Y=0, punta en Y=+0.86)
scene.add_geometry(make_lathe_y([
    (0.0, 0.0), (0.024, 0.01), (0.014, 0.04), (0.015, 0.28),
    (0.026, 0.56), (0.034, 0.80), (0.031, 0.855), (0.0, 0.86)
]), node_name="WoodBat", geom_name="WoodBat")

# 10. Home Plate y BaseBag
scene.add_geometry(make_home_plate(), node_name="HomePlate", geom_name="HomePlate")
scene.add_geometry(make_rounded_box((0.38, 0.075, 0.38), (0.0, 0.038, 0.0)), node_name="BaseBag", geom_name="BaseBag")

scene.export(OUT_GLB)
print("GLB_TRIMESH_OK:", OUT_GLB, os.path.getsize(OUT_GLB))
