# Bangunan Google Open Buildings (mulai 1.25.0)

Bangunan OpenStreetMap (OSM) di banyak kota Indonesia belum lengkap. Google Open Buildings memuat jejak bangunan hasil
deteksi citra satelit untuk seluruh Indonesia. SintaksRuang bisa mengambilnya langsung dari browser, lalu menaruhnya di
layer **GOOGLE_BANGUNAN** dengan peran **Dinding**, sehingga ikut dipakai VGA dan isovist.

## Cara pakai

1. **File → Sisipkan peta OSM**, pilih titik pusat dan lebar area seperti biasa.
2. Centang **Bangunan Google Open Buildings**. Muncul dua pilihan:
   - **Confidence minimal**: 0,65 (semua data), 0,70, 0,75, atau 0,80. *Confidence* adalah keyakinan model bahwa poligon
     itu benar bangunan. Makin tinggi nilainya, makin sedikit bangunan palsu, tetapi makin banyak bangunan asli yang
     terlewat. Menurut Google, ambang 0,65 / 0,70 / 0,75 kira-kira setara presisi 80% / 85% / 90%.
   - **Bila bangunan OSM juga dicentang**:
     - *Google hanya di tempat tanpa bangunan OSM* (bawaan): bangunan Google dibuang bila titik beratnya berada di dalam
       bangunan OSM, atau titik berat bangunan OSM berada di dalam bangunan Google. Bangunan OSM (hasil pemetaan manusia)
       didahulukan.
     - *Ambil semua*: semua bangunan Google masuk, sehingga bisa tumpang tindih dengan bangunan OSM.
3. Klik **Sisipkan ke denah**. Data diunduh per petak (≤ 2 km). Bila sebagian petak gagal, klik lagi: petak yang sudah
   berhasil tidak diunduh ulang (selama halaman tidak dimuat ulang).

Peringatan untuk area bangunan lebih dari 4 × 4 km tetap berlaku untuk bangunan Google: jumlahnya bisa ratusan ribu
poligon dan browser bisa lambat atau macet.

Contoh ukuran (pusat Pontianak, diuji 19 Desember 2026): area 1 × 1 km berisi ±2.200 bangunan (±1,7 MB), 2 × 2 km ±11.700
bangunan (±5 MB), dan 4 × 4 km ±49.000 bangunan (±17 MB, ±13 detik).

## Dari mana datanya

- **Data asli**: Google Open Buildings v3 (Sirko dkk., 2021), https://sites.research.google/open-buildings/, lisensi
  **CC BY 4.0**. Server Google tidak mengizinkan akses langsung dari browser (tidak ada izin CORS), dan datanya berupa
  file CSV gzip yang sangat besar per sel S2 (Pontianak 55 MB, Jakarta 1,7 GB).
- **Yang dibaca aplikasi**: salinan VIDA di Source Cooperative,
  `https://data.source.coop/vida/google-microsoft-open-buildings/flatgeobuf/by_country/country_iso=IDN/IDN.fgb`
  (format FlatGeobuf, lisensi **ODbL v1.0**). Berkas ini punya indeks ruang (R-tree), jadi browser hanya mengambil
  potongan berkas yang berisi kotak area (HTTP Range), bukan seluruh berkas 35 GB. Berkas VIDA juga memuat bangunan
  Microsoft. Aplikasi hanya memakai yang bertanda `bf_source = google`.
- Negara ditentukan dari titik pusat area (Nominatim). Bila gagal, area di dalam kotak Indonesia memakai berkas `IDN`.
- Library pembaca: flatgeobuf 4.8.0 (BSD-3-Clause), disimpan di `public/lib/` dan baru dimuat saat dibutuhkan.
- Semua pemrosesan terjadi di browser. Denah Anda tidak dikirim ke mana pun.

## Atribusi dan lisensi

Atribusi otomatis tercantum di pojok peta, ekspor PNG/SVG/CSV (baris parameter), BACA_SAYA pada ZIP gambar dasar untuk
depthmapX, dan laporan A4 (kalimat sumber data, bagian Metode, dan daftar pustaka):

> Google Open Buildings (CC BY 4.0) via VIDA/Source Cooperative (ODbL)

Untuk peta dan gambar di publikasi, cukup cantumkan atribusi ini. Bila Anda membagikan **data bangunannya sendiri**
(misalnya DXF yang berisi layer GOOGLE_BANGUNAN), data tersebut harus dibagikan dengan lisensi ODbL dan tetap mencantumkan
atribusinya.

Rujukan:

- Sirko, W., Kashubin, S., Ritter, M., Annkah, A., Bouchareb, Y. S. E., Dauphin, Y., Keysers, D., Neumann, M., Cisse, M.,
  & Quinn, J. (2021). Continental-scale building detection from high resolution satellite imagery. *arXiv*, 2107.12283.
- VIDA. (2024). *Google-Microsoft Open Buildings — combined by VIDA* (Versi 2.0) [Data set; ODbL]. Source Cooperative.
  https://source.coop/vida/google-microsoft-open-buildings

## Validasi

Tujuannya memastikan poligon yang dibaca aplikasi **sama persis** dengan data asli Google.

| Uji | Hasil |
|---|---|
| Kotak 1 × 1 km pusat Pontianak (−0,0263; 109,3425): bangunan Google di berkas VIDA vs CSV asli Google sel S2 `2e1d` | 2.182 = 2.182 bangunan; semua poligon identik titik per titik (selisih maks 1,4 × 10⁻¹⁴°), confidence dan luas sama persis |
| Bangunan Microsoft di kotak yang sama | 14, semua dibuang oleh aplikasi |
| Uji otomatis `dev/test/gob.test.js` (fixture 200 × 200 m, 123 bangunan) | 123/123 identik |
| e2e `sc_gob` (berkas FlatGeobuf tiruan, `dev/test/make_gob_fixture.py`) | jumlah yang dipertahankan / dibuang sesuai harapan untuk mode lengkapi, mode semua, dan confidence 0,70 |
| Uji langsung di Chrome (halaman *cross-origin isolated*, COEP) ke data.source.coop | 2 × 2 km: 11.750 bangunan, 4,7 detik; 4 × 4 km: 49.438 bangunan, 12,6 detik |

Toleransi: 0 (poligon harus identik). Cara mengulang: unduh CSV sel S2 dari
`https://storage.googleapis.com/open-buildings-data/v3/polygons_s2_level_6_gzip_no_header/2e1d_buildings.csv.gz`,
ambil baris yang kotak batasnya bersinggungan dengan kotak uji, lalu cocokkan titik sudutnya dengan hasil
`Geo.gobPolys` (lihat bagian 6 di `dev/test/gob.test.js`).

## Kode

| Bagian | Isi |
|---|---|
| `dev/src/geom.js` | `Geo.GOB`, `Geo.gobPolys` (saring sumber & confidence), `Geo.osmBuildingRings`, `Geo.pointInRing`, `Geo.ringCentroid`, `Geo.gobDropOverlap` (buang tumpang tindih), `Geo.gobToLayer` (ke garis meter, dipotong ke kotak) |
| `dev/src/app29_gob.js` | muat library, cari negara, unduh per petak dengan cache, langkah Google di dalam `osmInsert`, teks sumber data |
| `dev/src/app7_osm.js` | kategori `gob` tidak lewat Overpass (`osmOvpCats`), peringatan > 4 km, atribusi peta |
| `dev/src/app12_report.js`, `app19_export.js`, `app27_dxfdasar.js` | atribusi dan rujukan di laporan dan ekspor |
