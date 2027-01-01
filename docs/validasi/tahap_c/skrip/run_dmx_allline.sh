#!/bin/sh
# Tahap C: all-line + fewest-line map dengan depthmapXcli. run_dmx_allline.sh <folder_kasus> <seed x,y>
set -e
D=${DMX:-depthmapXcli}; DM=${DMX_MIN:-depthmapXcli_minimal}; W=$1; S=$2
$D -m IMPORT -f "$W/plan.dxf" -o "$W/g.graph" -if "$W/plan.dxf" > "$W/dmx_allline.log" 2>&1
T0=$(date +%s.%N); $D -m AXIAL -f "$W/g.graph" -o "$W/all.graph" -xl "$S" >> "$W/dmx_allline.log" 2>&1; echo "$(date +%s.%N) - $T0" | bc > "$W/t_all.txt"
$D -m EXPORT -f "$W/all.graph" -o "$W/all.csv" -em shapegraph-map-csv >> "$W/dmx_allline.log" 2>&1
T0=$(date +%s.%N); $D -m AXIAL -f "$W/all.graph" -o "$W/fs.graph" -xf >> "$W/dmx_allline.log" 2>&1; echo "$(date +%s.%N) - $T0" | bc > "$W/t_few.txt"
$D -m EXPORT -f "$W/fs.graph" -o "$W/few_subsets.csv" -em shapegraph-map-csv >> "$W/dmx_allline.log" 2>&1
DMX_SHOW_MINIMAL=1 $DM -m AXIAL -f "$W/all.graph" -o "$W/fm.graph" -xf >> "$W/dmx_allline.log" 2>&1
$D -m EXPORT -f "$W/fm.graph" -o "$W/few_minimal.csv" -em shapegraph-map-csv >> "$W/dmx_allline.log" 2>&1
echo "$(basename $W): all $(($(wc -l < $W/all.csv)-1)) subsets $(($(wc -l < $W/few_subsets.csv)-1)) minimal $(($(wc -l < $W/few_minimal.csv)-1)) ($(cat $W/t_all.txt)s + $(cat $W/t_few.txt)s)"
