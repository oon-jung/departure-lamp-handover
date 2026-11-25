#!/usr/bin/env bash
# hardware/lamp.blend -> apps/web/public/models/lamp.glb (Blender 헤드리스)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BLENDER="${BLENDER_BIN:-/Applications/Blender.app/Contents/MacOS/Blender}"
mkdir -p "$ROOT/apps/web/public/models"
"$BLENDER" -b "$ROOT/hardware/lamp.blend" --python "$ROOT/tools/export_lamp_glb.py" -- "$ROOT/apps/web/public/models/lamp.glb" | grep -E "EXPORTED|Error|Traceback"
ls -la "$ROOT/apps/web/public/models/lamp.glb"
