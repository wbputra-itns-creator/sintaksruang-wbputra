# Presentasi 3D (sejak 1.27.0)

Menampilkan hasil analisis sebagai potongan berlapis (*exploded axonometric*). Mode ini **tidak menghitung ulang** apa pun.

## Sumber tiap lapisan

| Lapisan | Sumber | Catatan |
|---|---|---|
| Topografi / alas | Terrain Tiles (Mapzen/AWS), ubin PNG Terrarium | tinggi = R × 256 + G + B / 256 − 32768 m; kisi 65 × 65, bilinear; resolusi asal ± 30 m |
| Bangunan / dinding | layer berperan Dinding | tinggi dari OSM `height`, lalu `building:levels` × 3,5 m, lalu nilai skematis dari pengguna |
| Peta VGA | `S.vga` | satu sel = satu persegi |
| Peta axial / segmen | `S.axial` / `S.seg` | garis dipotong tepat di tepi potongan; lebar pita hanya penegas visual |
| Ruang hijau | layer `OSM_TAMAN`, pohon OSM | barisan pohon (`natural=tree_row`): perkiraan satu pohon tiap 8 m |

Warna memakai `makeColorizer()` yang sama dengan peta 2D. Pilihan *Abaikan nilai ekstrem* membatasi rentang warna pada persentil 1–99 dan ditulis di legenda serta baris parameter.

## Validasi

| Yang diuji | Cara | Toleransi | Hasil |
|---|---|---|---|
| Warna sel VGA dan segmen | piksel 3D vs warna peta 2D | 1 dari 255 per kanal | lulus |
| Jumlah bangunan dan segmen | dihitung ulang dengan cara lain dari data asal | 0 | lulus |
| Elevasi | kisi vs nilai ubin asli | 0,1 m (di luar lompatan nilai ubin tiruan) | lulus |
| Pemotongan lingkaran | 500 garis acak vs pencacahan titik | 1/900 panjang garis | lulus |

Jalankan: `node dev/test/present3d.test.js` dan `python dev/test/e2e_all.py <url> 1 "Presentasi 3D"`.

## Batasan

- *Sky view factor* tidak dihitung, karena data tinggi bangunan belum memadai.
- Elevasi bisa ikut merekam atap dan tajuk pohon. Jangan dipakai untuk desain tapak.
- Potongan dengan puluhan ribu bangunan akan berat. Ukuran yang disarankan 600–2.000 m.

## Lisensi

- three.js 0.187.0: MIT (`public/lib/LICENSE-three.txt`), boleh digabung dengan GPL-3.0.
- OpenStreetMap: ODbL. Terrain Tiles: atribusi SRTM & GMTED2010 (USGS), ETOPO1 (NOAA). Atribusi dicetak otomatis di gambar.
