"""Membuat denah uji Tahap C (DXF berisi LINE) untuk depthmapXcli dan SintaksRuang.
Pemakaian: python3 makedata.py <folder_data> <galeri_dinding.dxf>
"""
import json, math, os, shutil, sys

OUT, GALERI = sys.argv[1], sys.argv[2]


from dxflib import dxf, poly, box, rect_rot

cases = {}

# V1/V2: denah galeri Tahap B
cases['galeri'] = {'segs': None, 'copy': GALERI, 'fill': [[20, 12]], 'seed': [20, 12]}

# V3: rumah dengan dinding miring, kolom, dan void segi-16
h = []
h += poly([(0, 0), (24, 0), (24, 10), (20, 16), (0, 16)])          # sudut miring kanan atas
h += [(8, 0, 8, 5.5), (8, 7.5, 8, 16)]                              # sekat dengan pintu
h += [(8, 9, 13.5, 9), (15.5, 9, 18, 9)]                            # sekat kedua dengan pintu
h += [(14, 2, 18.5, 4.5)]                                           # dinding miring bebas
for (cx, cy) in [(3, 4), (3, 12), (5, 8)]:                          # kolom 0,6 m
    h += box(cx - 0.3, cy - 0.3, cx + 0.3, cy + 0.3)
r, cx, cy = 1.5, 16, 12.5                                           # void segi-16
h += poly([(round(cx + r * math.cos(2 * math.pi * k / 16), 4), round(cy + r * math.sin(2 * math.pi * k / 16), 4)) for k in range(16)])
cases['rumah'] = {'segs': h, 'fill': [[1.6, 1.6]], 'seed': [1.6, 1.6]}

# V4: dua lantai berdampingan (sama dengan uji e2e Bangunan bertingkat)
def floor(ox):
    return [(ox, 0, ox + 16, 0), (ox + 16, 0, ox + 16, 12), (ox + 16, 12, ox, 12), (ox, 12, ox, 0),
            (ox + 6, 0, ox + 6, 7), (ox + 10, 12, ox + 10, 5), (ox + 3, 9, ox + 5, 9)]
cases['lantai'] = {'segs': floor(0) + floor(20), 'fill': [[1.5, 1.5], [21.5, 1.5]],
                   'merges': [[1.5, 1.5, 21.5, 1.5], [14.5, 10.5, 34.5, 10.5]]}

# A1: lima blok (sama dengan uji e2e All-line)
cases['blok'] = {'segs': box(0, 0, 60, 60) + box(8, 8, 24, 22) + box(32, 6, 52, 20) + box(10, 32, 26, 52) + box(36, 30, 50, 50), 'seed': [2, 2]}

# A3: kawasan sintetis 5 × 4 blok berputar di dalam batas
k = box(0, 0, 130, 100)
for i in range(5):
    for j in range(4):
        cxx, cyy = 15 + 25 * i, 14 + 24 * j
        w, hh = 14 + (i * 3 + j * 5) % 5, 12 + (i * 7 + j * 3) % 4
        ang = math.radians(((i * 13 + j * 29) % 21) - 10)
        k += rect_rot(cxx, cyy, w, hh, ang)
cases['kawasan'] = {'segs': k, 'seed': [2, 2]}

# A4: satu ruang L
cases['ruangL'] = {'segs': poly([(0, 0), (20, 0), (20, 8), (8, 8), (8, 20), (0, 20)]), 'seed': [2, 2]}

os.makedirs(OUT, exist_ok=True)
meta = {}
for name, c in cases.items():
    d = os.path.join(OUT, name)
    os.makedirs(d, exist_ok=True)
    p = os.path.join(d, 'plan.dxf')
    if c.get('copy'):
        shutil.copyfile(c['copy'], p)
    else:
        with open(p, 'w') as f:
            f.write(dxf(c['segs']))
    meta[name] = {k2: v for k2, v in c.items() if k2 not in ('segs', 'copy')}
with open(os.path.join(OUT, 'cases.json'), 'w') as f:
    json.dump(meta, f, indent=1)
print('ok', list(cases))
