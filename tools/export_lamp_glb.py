"""Blender 안에서 실행: hardware/lamp.blend -> lamp.glb (tools/export-lamp-glb.sh가 호출)."""
import json
import sys

import bpy

out = sys.argv[sys.argv.index("--") + 1]
# glTF transform clips do not carry Blender shader inputs or text visibility.
scene = bpy.context.scene
rig = scene.objects["LampRig"]
screens = [obj for obj in scene.objects if obj.name.startswith("OLED_")]
pads = [scene.objects[f"PadLed{i}"].active_material.node_tree.nodes["Principled BSDF"]
        for i in range(3)]
glow = [scene.objects[name].active_material.node_tree.nodes["Principled BSDF"]
        for name in ("Bulb", "LedRing", "ShadeInner", "LightBeam")]
frames = []
for frame in range(scene.frame_start, scene.frame_end + 1):
    scene.frame_set(frame)
    values = [rig["led"], *rig["led_color"],
              *(pad.inputs["Emission Strength"].default_value for pad in pads),
              *(material.inputs["Emission Strength"].default_value for material in glow)]
    frames.append([*(round(value, 4) for value in values),
                   " ".join(obj.data.body for obj in screens if not obj.hide_render)])
scene.frame_set(scene.frame_start)
scene["lampTimeline"] = json.dumps({
    "startFrame": scene.frame_start,
    "fps": scene.render.fps / scene.render.fps_base,
    "frames": frames,
    "markers": [[m.frame - scene.frame_start, m.name] for m in scene.timeline_markers],
}, ensure_ascii=False, separators=(",", ":"))

for screen in screens:
    screen["lampOledText"] = screen.data.body
    screen.animation_data_clear()
    screen.hide_render = False
    screen.hide_viewport = False
    screen.hide_set(False)

for o in list(bpy.data.objects):
    if o.type in {"CAMERA", "LIGHT"} or o.name.startswith("Label_"):
        bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.export_scene.gltf(
    filepath=out,
    export_format="GLB",
    export_yup=True,
    export_apply=True,
    export_animations=True,
    export_animation_mode="SCENE",
    export_anim_scene_split_object=False,
    export_frame_range=True,
    export_extras=True,
    export_skins=True,
    export_lights=False,
    export_cameras=False,
)
print("EXPORTED", out)
