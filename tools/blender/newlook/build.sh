#!/bin/sh
# Rebuild the new-look models, one Blender each so they run side by side.
# Usage: tools/blender/newlook/build.sh [name ...]
cd "$(dirname "$0")/../../.." || exit 1
[ $# -gt 0 ] || set -- ground grass tree bush bush_yellow rock dressing cottage block chuck
printf '%s\n' "$@" | xargs -P 4 -I{} sh -c \
  'blender -b --factory-startup --python-exit-code 1 -P tools/blender/newlook/make_models.py -- {} 2>&1 | grep -E "^built|Error|error|line [0-9]" || true'
