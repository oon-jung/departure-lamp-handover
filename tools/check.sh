#!/usr/bin/env bash
# 전체 검증: 패키지 빌드, 린트, 테스트, 빌드, 펌웨어 네이티브 테스트. FULL=1 이면 ESP32 컴파일까지.
set -euo pipefail
cd "$(dirname "$0")/.."

PIO="$(command -v pio || echo "$HOME/Library/Python/3.9/bin/pio")"

step() { printf '\n==> %s\n' "$1"; }

step "pnpm install --frozen-lockfile"
pnpm install --frozen-lockfile
# 패키지는 dist/만 export하므로 lint/test/build 전에 먼저 빌드한다 (깨끗한 체크아웃에는 dist/가 없다).
step "pnpm --filter './packages/*' build"
pnpm --filter './packages/*' build
step "pnpm lint"
pnpm lint
step "pnpm test"
pnpm test
step "pnpm build"
pnpm build
step "pio test -e native (firmware/lamp-esp32)"
(cd firmware/lamp-esp32 && "$PIO" test -e native)
if [ "${FULL:-0}" = "1" ]; then
  step "pio run -e esp32dev (FULL=1)"
  (cd firmware/lamp-esp32 && "$PIO" run -e esp32dev)
fi
printf '\n==> check.sh OK\n'
