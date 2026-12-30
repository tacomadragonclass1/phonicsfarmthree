#!/bin/sh
# Rebuild the new-look models, one Blender each so they run side by side.
# Usage: tools/blender/newlook/build.sh [name ...]
cd "$(dirname "$0")/../../.." || exit 1
[ $# -gt 0 ] || set -- ground grass tree bush bush_yellow rock dressing cottage block block_s block_t block_a block_p block_n block_h block_i block_o block_u block_b block_c block_e chuck \
  gorge_land gorge_rocks gorge_far gorge_water gorge_wood north_land north_rocks north_water north_wood red_gate shrub hut windmill round_tree blossom_tree bamboo light_bush light_gold \
  tea_house white_house stilt_house round_house lotus lantern_strings annette bubble gate_doors plinth pony specs champ turntable community_board \
  lake_land lake_rocks lake_water lake_stones lake_giant lake_dragon word_stone tricky_words lock_post lever \
  keeper scroll bell_house pinwheels wishing_tree koi_pond stone_turtle lake_dock mushrooms crystal_cave
printf '%s\n' "$@" | xargs -P 4 -I{} sh -c \
  'blender -b --factory-startup --python-exit-code 1 -P tools/blender/newlook/make_models.py -- {} 2>&1 | grep -E "^built|Error|error|line [0-9]" || true'
