#!/bin/sh
# Tahap C: VGA visibilitas (n, R3), metrik (n, R10), sudut dengan depthmapXcli.
# run_dmx_vga.sh <folder_kasus> <sel> "<x,y> [<x,y> ...]" ["<x1,y1,x2,y2> ..."] <keluaran.csv>
set -e
D=${DMX:-depthmapXcli}; W=$1; G=$2; FILLS=$3; MERGES=$4; OUT=$5
LOG="$W/$(basename $OUT .csv).log"
$D -m IMPORT -f "$W/plan.dxf" -o "$W/v0.graph" -if "$W/plan.dxf" > "$LOG" 2>&1
PP=""; for p in $FILLS; do PP="$PP -pp $p"; done
$D -m VISPREP -f "$W/v0.graph" -o "$W/v1.graph" -pg "$G" $PP -pm >> "$LOG" 2>&1
CUR="$W/v1.graph"
if [ -n "$MERGES" ]; then
  LK=""; for m in $MERGES; do LK="$LK -lnk $m"; done
  $D -m LINK -f "$CUR" -o "$W/v2.graph" -lmt pointmaps $LK >> "$LOG" 2>&1; CUR="$W/v2.graph"
fi
t() { T0=$(date +%s.%N); "$@" >> "$LOG" 2>&1; echo "$(date +%s.%N) - $T0" | bc; }
TV=$(t $D -m VGA -f "$CUR" -o "$W/a1.graph" -vm visibility -vg -vl -vr n)
TR=$(t $D -m VGA -f "$W/a1.graph" -o "$W/a2.graph" -vm visibility -vg -vr 3)
TM=$(t $D -m VGA -f "$W/a2.graph" -o "$W/a3.graph" -vm metric -vr n)
TM10=$(t $D -m VGA -f "$W/a3.graph" -o "$W/a4.graph" -vm metric -vr 10)
TA=$(t $D -m VGA -f "$W/a4.graph" -o "$W/a5.graph" -vm angular)
$D -m EXPORT -f "$W/a5.graph" -o "$OUT" -em pointmap-data-csv >> "$LOG" 2>&1
echo "$(basename $W) sel $G: $(($(wc -l < $OUT)-1)) sel; detik: visibilitas $TV, R3 $TR, metrik $TM, metrik R10 $TM10, sudut $TA"
