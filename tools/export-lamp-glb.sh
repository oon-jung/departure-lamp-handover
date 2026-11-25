#!/usr/bin/env bash
# hardware/lamp.blend -> apps/web/public/models/lamp.glb (Blender 헤드리스)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BLENDER="${BLENDER_BIN:-/Applications/Blender.app/Contents/MacOS/Blender}"
mkdir -p "$ROOT/apps/web/public/models"
OUT="$ROOT/apps/web/public/models/lamp.glb"
TMP="$(mktemp -t lamp-glb).glb"
# 파이썬 예외는 --python-exit-code로 비정상 종료시키고, 성공했을 때만 기존 glb를 바꾼다.
"$BLENDER" -b "$ROOT/hardware/lamp.blend" --python-exit-code 1 --python "$ROOT/tools/export_lamp_glb.py" -- "$TMP" | grep -E "EXPORTED|Error|Traceback" || true
if [ ! -s "$TMP" ]; then echo "export failed: no output" >&2; rm -f "$TMP"; exit 1; fi
mv "$TMP" "$OUT"
ls -la "$OUT"
