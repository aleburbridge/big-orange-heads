"""Build the broad-panel Genie hand on the original armature."""

import bmesh
import bpy
from mathutils import Vector

# Four corners at the two bending joints and fingertip of each digit.
# Landmarks index the XR Tools mesh, with their original joint weights.
FINGERS = [
    [(157, 162, 146, 145), (159, 160, 155, 153), (360, 361, 352, 351)],
    [(174, 178, 164, 163), (176, 177, 172, 170), (372, 373, 364, 363)],
    [(192, 195, 184, 186), (193, 194, 189, 187), (384, 385, 376, 375)],
    [(208, 209, 204, 205), (215, 216, 213, 212), (396, 397, 388, 387)],
]
THUMB = [
    ((40, 266), (267, 261), 268, (269, 263)),
    (232, 229, 231, 230),
    (292, 234, 222, 291),
]


def make_mesh(name, verts, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    return mesh


def retopology(hand):
    """Replace the round XR mesh with 80 quads and two triangles."""
    original = hand.data
    verts = []
    weights = []
    faces = []

    def add(co, groups):
        verts.append(co)
        weights.append(groups)
        return len(verts) - 1

    def row(landmarks):
        result = []
        for ids in landmarks:
            if isinstance(ids, int):
                ids = (ids,)
            groups = {}
            point = Vector()
            for i in ids:
                v = original.vertices[i]
                point += v.co / len(ids)
                for g in v.groups:
                    groups[g.group] = groups.get(g.group, 0) + g.weight / len(ids)
            result.append(add(point, groups))
        return result

    def bridge(a, b, skip=None):
        for i in range(len(a)):
            if i != skip:
                faces.append((a[i - 1], a[i], b[i], b[i - 1]))

    def digit(base, sections):
        for n, landmarks in enumerate(sections):
            ring = row(landmarks)
            # Four corners cut into the original round cross section. Restore
            # thickness perpendicular to the digit, keeping the centre fixed.
            if sections is not THUMB:
                c = sum((verts[i] for i in ring), Vector()) / 4
                tangent = (c - sum((verts[i] for i in base), Vector()) / 4).normalized()
                for i in ring:
                    diff = verts[i] - c
                    verts[i] += (diff - tangent * diff.dot(tangent)) * [
                        0.11,
                        0.17,
                        0.22,
                    ][n]
            bridge(base, ring)
            base = ring
        faces.append(tuple(base))

    wrist = [
        add(Vector((x, -8, z)) * 0.001, {hand.vertex_groups["Wrist_R"].index: 1})
        for x, z in [
            (-22, 34),
            (-31, 10),
            (-28, -17),
            (-16, -37),
            (10, -37),
            (23, -17),
            (25, 10),
            (16, 32),
        ]
    ]
    # Connect the thumb across the open side panel at the wrist.
    mid = row([109, 115, 122, 114, 117, 130, 123, 99])
    bridge(wrist, mid, 0)
    digit([mid[0], wrist[0], wrist[7], mid[7]], THUMB)
    # Each web shares an edge between two knuckles.
    front = row([16, (9, 10), (11, 12), (13, 14), 17])
    back = row([34, (38, 58), (48, 37), (45, 68), 200])
    for a, b in [(mid[:4], front), (mid[4:][::-1], back)]:
        faces.extend(
            [
                (a[0], a[1], b[1], b[0]),
                (a[1], a[2], b[2], b[1]),
                (a[2], b[3], b[2]),
                (a[2], a[3], b[4], b[3]),
            ]
        )
    faces.extend(
        [(mid[7], mid[0], front[0], back[0]), (mid[3], mid[4], back[4], front[4])]
    )
    for i, sections in enumerate(FINGERS):
        digit([front[i], front[i + 1], back[i + 1], back[i]], sections)
    mesh = make_mesh("Hand panels", verts, faces)
    mesh.materials.append(original.materials[0])
    names = [g.name for g in hand.vertex_groups]
    hand.data = mesh
    for name in names:
        hand.vertex_groups.new(name=name)

    for i, groups in enumerate(weights):
        for g, w in groups.items():
            hand.vertex_groups[g].add([i], w, "REPLACE")
    return verts[:8]


def cuff_mesh(wrist, palette):
    # Match the seam vertex for vertex. A low, eight-sided flare frames the hand.
    bottom = [
        Vector((x, -49, z)) * 0.001
        for x, z in [
            (-30, 41),
            (-36, 14),
            (-36, -16),
            (-30, -36),
            (24, -36),
            (30, -16),
            (30, 14),
            (24, 40),
        ]
    ]
    verts = wrist + bottom
    faces = [(i, (i + 1) % 8, (i + 1) % 8 + 8, i + 8) for i in range(8)]
    mats = [1] * 8
    for i in range(3):
        faces.append((8 + i, 9 + i, 14 - i, 15 - i))
        mats.append(4)
    for side in [-1, 1]:
        start = len(verts)
        verts.extend(
            Vector((-3 + side * (31.5 - y * 0.085), -28 + y, z - 1)) * 0.001
            for y, z in [(14, 0), (0, side * 17), (-14, 0), (0, -side * 17)]
        )
        verts.append(Vector((-3 + side * 40, -28, -2)) * 0.001)
        for i in range(4):
            faces.append((start + i, start + (i + 1) % 4, start + 4))
        mats.extend([5, 7, 5, 6])
    mesh = make_mesh("Cuff panels", verts, faces)
    for material in palette:
        mesh.materials.append(material)
    for p, m in zip(mesh.polygons, mats):
        p.material_index = m
    return mesh


def trim(materials, mesh):
    uv = mesh.uv_layers.new(name="Trim")
    for p in mesh.polygons:
        for i in p.loop_indices:
            idx = mesh.loops[i].vertex_index
            # Edge bands on the cuff, gold bezel on the four jewel facets.
            t = idx // 8 if idx < 16 else (0.5 if idx in [20, 25] else 0)
            uv.data[i].uv = (t, 0)
    for m in materials:
        nodes = m.node_tree.nodes
        links = m.node_tree.links
        tex = nodes.new("ShaderNodeUVMap")
        tex.uv_map = uv.name
        tex.location = (-900, 100)
        u = nodes.new("ShaderNodeSeparateXYZ")
        u.location = (-680, 100)
        links.new(tex.outputs[0], u.inputs[0])
        ramp = nodes.new("ShaderNodeValToRGB")
        ramp.location = (-480, 100)
        ramp.color_ramp.interpolation = "CONSTANT"
        ramp.color_ramp.elements[0].color = (0, 0, 0, 1)
        ramp.color_ramp.elements.new(0.125).color = (1, 1, 1, 1)
        ramp.color_ramp.elements.new(0.875).color = (0, 0, 0, 1)
        ramp.color_ramp.elements[-1].color = (0, 0, 0, 1)
        links.new(u.outputs[0], ramp.inputs[0])
        gold = nodes.new("ShaderNodeBsdfPrincipled")
        gold.location = (-300, -300)
        gold.inputs["Base Color"].default_value = (1, 0.51, 0.064, 1)
        gold.inputs["Metallic"].default_value = 0.65
        gold.inputs["Roughness"].default_value = 0.28
        mix = nodes.new("ShaderNodeMixShader")
        mix.location = (210, 50)
        links.new(ramp.outputs[0], mix.inputs[0])
        links.new(gold.outputs[0], mix.inputs[1])
        links.new(nodes.get("Principled BSDF").outputs[0], mix.inputs[2])
        out = nodes.get("Material Output")
        out.location = (450, 50)
        links.new(mix.outputs[0], out.inputs[0])


def outlines(mesh, materials):
    # Store distances to the panel's four edges, in millimetres, at each corner.
    layers = [mesh.uv_layers.new(name=f"Edges {n}") for n in range(2)]
    for p in mesh.polygons:
        vs = [mesh.vertices[i].co for i in p.vertices]
        for i, v in zip(p.loop_indices, vs):
            dist = [
                1000 * (v - a).cross((b - a).normalized()).length
                for a, b in zip(vs, vs[1:] + vs[:1])
            ]
            if len(dist) == 3:
                dist.append(99)
            for j, layer in enumerate(layers):
                layer.data[i].uv = dist[2 * j : 2 * j + 2]
    for m, color in zip(materials, [(1, 0.85, 1, 1), (1, 0.58, 0.13, 1)]):
        nodes = m.node_tree.nodes
        links = m.node_tree.links
        edges = nodes.new("ShaderNodeVectorMath")
        edges.location = (-950, 50)
        edges.operation = "MINIMUM"
        for j, layer in enumerate(layers):
            tex = nodes.new("ShaderNodeUVMap")
            tex.uv_map = layer.name
            tex.location = (-1180, -180 * j)
            links.new(tex.outputs[0], edges.inputs[j])
        xy = nodes.new("ShaderNodeSeparateXYZ")
        xy.location = (-750, 50)
        links.new(edges.outputs[0], xy.inputs[0])
        dist = nodes.new("ShaderNodeMath")
        dist.location = (-550, 50)
        dist.operation = "MINIMUM"
        for j in range(2):
            links.new(xy.outputs[j], dist.inputs[j])
        edge = nodes.new("ShaderNodeMath")
        edge.location = (-350, 50)
        edge.operation = "LESS_THAN"
        edge.inputs[1].default_value = 0.26
        links.new(dist.outputs[0], edge.inputs[0])
        bs = nodes.get("Principled BSDF")
        bs.inputs["Emission Color"].default_value = color
        scale = nodes.new("ShaderNodeMath")
        scale.location = (-125, -150)
        scale.operation = "MULTIPLY"
        scale.inputs[1].default_value = 0.48
        links.new(edge.outputs[0], scale.inputs[0])
        links.new(scale.outputs[0], bs.inputs["Emission Strength"])


def build_panels(hand, palette):
    wrist = retopology(hand)
    cuff = bpy.data.objects.new("Cuff", cuff_mesh(wrist, palette))
    bpy.context.scene.collection.objects.link(cuff)
    trim(
        [
            bpy.data.materials[p + s]
            for p in ["Opal", "Amber"]
            for s in [" velvet", " glint", " stone", " depth"]
        ],
        cuff.data,
    )
    outlines(hand.data, [bpy.data.materials[p] for p in ["Opal", "Amber"]])
