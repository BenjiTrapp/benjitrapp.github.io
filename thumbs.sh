#!/bin/bash

# Generates the listing thumbnails.
#
# The entries show their logo at 150-275px but reference the full original:
# 71.7 MB of images across the five listing pages, 27.8 MB on /attack alone.
# This writes a 600px-wide WebP copy of each excerpt image into images/thumbs/,
# which the listing templates use instead. Measured: 71.7 MB -> 4.4 MB.
#
# The article pages keep the originals, so nothing is lost where the big
# version is actually displayed.
#
# Naming: the original file name is kept in full and `.webp` appended
# (foo.png -> foo.png.webp), so js/image-loading.js can reconstruct the
# original path if a thumbnail is ever missing and fall back to it.
#
# Run this after adding an entry with a new image. Needs the webp tools
# (cwebp for stills, gif2webp for animated GIFs):
#   brew install webp

set -e

cd "$(dirname "$0")"

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

MAX_WIDTH=600
QUALITY=80
OUT="images/thumbs"

for tool in cwebp gif2webp; do
  if ! command -v "$tool" &> /dev/null; then
    echo -e "${RED}✗${NC} $tool not found. Install the webp tools with: brew install webp"
    exit 1
  fi
done

mkdir -p "$OUT"

# The image the listings display: the first /images/ image of each entry's
# body. That is the same one _includes/excerpt.html rewrites to the thumbnail —
# a left-floated logo or a centred banner alike. Collecting only the floated
# ones left the banners pointing at thumbnails that did not exist.
sources=$(for entry in _posts/*.md _attacks/*.md _defenses/*.md _cultures/*.md _memories/*.md; do
            awk 'n >= 2; /^---/ { n++ }' "$entry" \
              | grep -m1 -o 'src="/images/[^"]*"' || true
          done \
          | sed 's/^src="\///; s/"$//' \
          | sort -u)

total=0
written=0
skipped=0
missing=0
bytes_in=0
bytes_out=0

for src in $sources; do
  total=$((total + 1))

  if [ ! -f "$src" ]; then
    echo -e "  ${YELLOW}!${NC} $src is referenced but not in the repo"
    missing=$((missing + 1))
    continue
  fi

  # Keep the relative path used by _includes/excerpt.html, including subfolders.
  dest="$OUT/${src#images/}.webp"
  mkdir -p "$(dirname "$dest")"

  # Only redo a thumbnail when the original is newer than it.
  if [ -f "$dest" ] && [ "$dest" -nt "$src" ]; then
    skipped=$((skipped + 1))
    bytes_in=$((bytes_in + $(stat -f%z "$src")))
    bytes_out=$((bytes_out + $(stat -f%z "$dest")))
    continue
  fi

  width=$(sips -g pixelWidth "$src" 2>/dev/null | awk '/pixelWidth/{print $2}')
  resize=""
  if [ -n "$width" ] && [ "$width" -gt "$MAX_WIDTH" ]; then
    resize="-resize $MAX_WIDTH 0"
  fi

  ok=1
  case "${src##*.}" in
    gif|GIF)
      # cwebp cannot read GIF at all. gif2webp keeps the animation, and has no
      # resize option — an animated logo stays at its own size, which is fine:
      # the one in the repo is 574 KB, not megabytes.
      gif2webp -quiet -q "$QUALITY" "$src" -o "$dest" || ok=0
      ;;
    *)
      # shellcheck disable=SC2086
      cwebp -quiet -q "$QUALITY" $resize "$src" -o "$dest" || ok=0
      ;;
  esac

  if [ "$ok" = "1" ]; then
    written=$((written + 1))
    bytes_in=$((bytes_in + $(stat -f%z "$src")))
    bytes_out=$((bytes_out + $(stat -f%z "$dest")))
  else
    echo -e "  ${RED}✗${NC} could not encode $src"
    missing=$((missing + 1))
  fi
done

echo
echo -e "${GREEN}✓${NC} $total excerpt images: $written written, $skipped already current, $missing skipped"
if [ "$bytes_in" -gt 0 ]; then
  echo "  originals: $((bytes_in / 1048576)) MB"
  echo "  thumbnails: $((bytes_out / 1024)) KB"
  echo "  saving: $((100 - bytes_out * 100 / bytes_in))%"
fi
