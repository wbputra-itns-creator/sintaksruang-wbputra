"""Membuat dev/test/fixtures/gob_malioboro.fgb: bangunan Google Open Buildings TIRUAN untuk uji e2e (1.25.0).

Dunia tiruan sama dengan e2e_all.py (jalan & bangunan OSM di sekitar Malioboro). Untuk setiap blok:
  G1 = salinan bangunan OSM digeser 2e-5° (confidence 0,80)  → dibuang pada mode "Google hanya di tempat tanpa bangunan OSM"
  G2 = bangunan kecil baru di sebelah timur bangunan OSM (confidence 0,68) → tetap; hilang bila confidence minimal ≥ 0,70
  M  = bangunan Microsoft (bf_source = microsoft) → selalu diabaikan aplikasi
Berkas FlatGeobuf ditulis GDAL dengan indeks ruang (SPATIAL_INDEX=YES), sama seperti berkas VIDA.
Jalankan (sekali, butuh pyogrio): python dev/test/make_gob_fixture.py
"""
import os
import pyogrio
C_LAT, C_LON = -7.7926, 110.3658
def sq(x, y, dx, dy): return [[x, y], [x + dx, y], [x + dx, y + dy], [x, y + dy], [x, y]]
feats = []
for i in range(-9, 9):
    for j in range(-8, 8):
        la0 = C_LAT + 0.001 + i * 0.002 + 0.0006; lo0 = C_LON + 0.00125 + j * 0.0025 + 0.0007
        feats.append(('google', 0.80, sq(lo0 + 0.00002, la0 + 0.00002, 0.0008, 0.0007), 'G1'))
        feats.append(('google', 0.68, sq(lo0 + 0.00095, la0 + 0.0001, 0.0005, 0.0005), 'G2'))
        feats.append(('microsoft', None, sq(lo0 + 0.0001, la0 - 0.00045, 0.0003, 0.0002), 'M'))
from shapely.geometry import Polygon
import geopandas as gpd
df = gpd.GeoDataFrame({'bf_source': [f[0] for f in feats], 'confidence': [f[1] for f in feats], 'area_in_meters': [100.0] * len(feats), 'kind': [f[3] for f in feats]},
                      geometry=[Polygon(f[2]) for f in feats], crs='EPSG:4326')
out = os.path.join(os.path.dirname(__file__), 'fixtures', 'gob_malioboro.fgb')
if os.path.exists(out): os.remove(out)
pyogrio.write_dataframe(df, out, driver='FlatGeobuf', layer_options={'SPATIAL_INDEX': 'YES'})
print(out, os.path.getsize(out), 'byte,', len(feats), 'fitur')
