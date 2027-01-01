"""Denah all-line tambahan (acak tapi tetap/berbenih) untuk Tahap C. python3 makedata2.py <folder_data>"""
import json, math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dxflib import dxf, poly, box, rect_rot

OUT = sys.argv[1]
rnd = random.Random(20261231)
cases = {}
# kantor: koridor + ruang-ruang dengan pintu (banyak kusen)
o = box(0, 0, 48, 24)
o += [(0, 10, 20, 10), (22, 10, 48, 10), (0, 14, 30, 14), (32, 14, 48, 14)]
for x in (8, 16, 24, 32, 40):
    o += [(x, 0, x, 8.5), (x, 15.5, x, 24)]
cases['kantor'] = {'segs': o, 'seed': [3, 12]}
# kota acak: 25 blok poligon acak (4–6 sisi) di dalam batas
k = box(0, 0, 160, 160)
for i in range(5):
    for j in range(5):
        cx, cy = 18 + 31 * i + rnd.uniform(-3, 3), 18 + 31 * j + rnd.uniform(-3, 3)
        m = rnd.choice([4, 5, 6]); r0 = rnd.uniform(8, 11); a0 = rnd.uniform(0, 2 * math.pi)
        pts = [(round(cx + r0 * rnd.uniform(0.75, 1.0) * math.cos(a0 + 2 * math.pi * t / m), 3), round(cy + r0 * rnd.uniform(0.75, 1.0) * math.sin(a0 + 2 * math.pi * t / m), 3)) for t in range(m)]
        k += poly(pts)
cases['kotaacak'] = {'segs': k, 'seed': [2, 2]}
# halaman dengan dinding miring terbuka ke luar (bukaan di batas)
h = poly([(0, 0), (30, 0), (30, 20), (0, 20)])
h = [s for s in h if s != (30, 0, 30, 20)] + [(30, 0, 30, 8), (30, 12, 30, 20)]
h += poly([(8, 5), (14, 4), (15, 9), (9, 10)]) + poly([(18, 12), (24, 11), (23, 16)]) + [(4, 14, 10, 18)]
cases['halaman'] = {'segs': h, 'seed': [2, 2]}
for name, c in cases.items():
    d = os.path.join(OUT, name); os.makedirs(d, exist_ok=True)
    open(os.path.join(d, 'plan.dxf'), 'w').write(dxf(c['segs']))
meta = json.load(open(os.path.join(OUT, 'cases.json')))
meta.update({n: {'seed': c['seed']} for n, c in cases.items()})
json.dump(meta, open(os.path.join(OUT, 'cases.json'), 'w'), indent=1)
print('ok', list(cases))
