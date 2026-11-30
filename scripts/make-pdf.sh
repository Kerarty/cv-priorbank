#!/bin/bash
# Генерация public/resume.pdf из public/resume.html (headless Chromium).
# Запуск из корня репозитория: bash scripts/make-pdf.sh
set -e
cd "$(dirname "$0")/.."

EDGE="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
[ -f "$EDGE" ] || EDGE="C:/Program Files/Google/Chrome/Application/chrome.exe"
[ -f "$EDGE" ] || { echo "Не найден Chromium/Edge"; exit 1; }

OUT="$(pwd)/public/resume.pdf"
PROFILE="C:/Users/${USERNAME:-kukar}/AppData/Local/Temp/edge-pdf-$$"

"$EDGE" --headless=new --disable-gpu \
  --user-data-dir="$PROFILE" \
  --run-all-compositor-stages-before-draw --virtual-time-budget=8000 \
  --no-pdf-header-footer \
  --print-to-pdf="$OUT" \
  "file:///$(pwd -W 2>/dev/null || pwd)/public/resume.html" 2>/dev/null || true

rm -rf "$PROFILE" 2>/dev/null || true

if [ -f public/resume.pdf ]; then
  ls -la public/resume.pdf
else
  echo "PDF не создан"
  exit 1
fi
