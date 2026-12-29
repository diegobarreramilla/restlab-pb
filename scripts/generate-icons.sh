#!/usr/bin/env bash
# Builds every application icon from the drawings in assets/brand/.
#   app-icon.svg        large sizes, with the margin macOS and Linux docks expect
#   app-icon-small.svg  16 to 48 px, without the margin so the mark stays legible
# Needs rsvg-convert (librsvg) and python3 with Pillow.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
brand="$root/assets/brand"
icons="$root/packages/routejay-electron/resources/icons"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

for size in 16 24 32 48; do
  rsvg-convert -w "$size" -h "$size" "$brand/app-icon-small.svg" -o "$work/${size}x${size}.png"
done
for size in 64 128 256 512 1024; do
  rsvg-convert -w "$size" -h "$size" "$brand/app-icon.svg" -o "$work/${size}x${size}.png"
done

cp "$work"/*.png "$icons/png/"
cp "$work/256x256.png" "$root/packages/routejay-electron/src/about/256x256.png"

python3 -I - "$work" "$icons" "$root/packages/routejay-app/public/favicon.ico" <<'EOF'
import sys
from PIL import Image

work, icons, favicon = sys.argv[1:]
png = {size: Image.open(f'{work}/{size}x{size}.png') for size in (16, 24, 32, 48, 64, 128, 256, 1024)}

ico_sizes = (16, 24, 32, 48, 64, 128, 256)
png[256].save(f'{icons}/win/icon.ico', sizes=[(s, s) for s in ico_sizes], append_images=[png[s] for s in ico_sizes[:-1]])
png[48].save(favicon, sizes=[(16, 16), (32, 32), (48, 48)], append_images=[png[16], png[32]])
png[1024].save(f'{icons}/mac/icon.icns')
EOF

echo "Icons written to $icons, the About window and the web favicon."
