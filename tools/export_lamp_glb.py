"""Blender 안에서 실행: hardware/lamp.blend -> lamp.glb (tools/export-lamp-glb.sh가 호출)."""
import sys

import bpy

out = sys.argv[sys.argv.index("--") + 1]
# 숨긴 글자 객체·카메라·조명은 빼고, 애니메이션은 내보내지 않는다.
for o in list(bpy.data.objects):
    if o.type in {"CAMERA", "LIGHT"} or o.name.startswith("OLED_") or o.name.startswith("Label_"):
        bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.export_scene.gltf(
    filepath=out,
    export_format="GLB",
    export_yup=True,
    export_apply=True,
    export_animations=False,
    export_skins=True,
    export_lights=False,
    export_cameras=False,
)
print("EXPORTED", out)
