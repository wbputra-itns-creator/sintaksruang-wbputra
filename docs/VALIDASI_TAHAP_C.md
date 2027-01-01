# Validasi Tahap C — fitur 1.29 dibandingkan dengan depthmapXcli 0.10.0

Tanggal: 31 Desember 2026 · Versi aplikasi: 1.29.1 · Pembanding: depthmapXcli 0.10.0, dibangun dari kode resmi SpaceGroupUCL tanpa mengubah algoritmanya.

## 1. Ringkasan

| Yang diuji | Denah | Elemen | Hasil |
|---|---|---|---|
| VGA visibilitas (global radius n dan 3, lokal), **VGA metrik** (radius n dan 10 m), **VGA sudut**, Point First/Second Moment | 4 | 4.778 sel, 33 kolom, 157.674 nilai | **semua identik** (selisih relatif terbesar 1,4 × 10⁻⁶) |
| **Bangunan bertingkat**: 2 pasangan sel tangga digabung (*merge points*) | 1 (bagian dari baris di atas) | 532 sel, 33 kolom | **semua identik**, termasuk radius 3 |
| **All-line map** | 8 | 1.123 garis | **semua identik** garis per garis |
| **Fewest-line map (subsets)** | 8 | 334 garis | **semua identik** |
| **Fewest-line map (minimal)** | 8 | 53 garis | **semua identik** |
| Convex map otomatis | — | — | tidak bisa dibandingkan: depthmapX tidak membuat convex map otomatis (hanya digambar tangan) |

Sebelum perbaikan, all-line map sudah identik pada 3 dari 5 denah pertama. Perbandingan ini menemukan tiga perbedaan aturan di all-line map dan satu kolom VGA metrik yang belum ada. Keempatnya sudah diperbaiki (bagian 5).

## 2. Membangun depthmapXcli

```bash
cp -r depthmapX-0.10.0 src                      # salinan kode resmi
# di src/CMakeLists.txt: beri tanda # pada add_subdirectory untuk GUI dan uji
#   (genlibTest, mgraph440Test, salaTest, cliTest, depthmapXTest, depthmapX, GuiUnitTest, moduleTest)
mkdir build && cd build
cmake -G Ninja -DCMAKE_BUILD_TYPE=Release ../src
ninja depthmapXcli                              # GCC 13.3, glibc 2.39
```

depthmapXcli hanya bisa mengekspor peta yang sedang "ditampilkan". Setelah `-xf`, yang ditampilkan adalah fewest-line (subsets). Untuk mengekspor peta **minimal**, dibuat salinan kedua dengan satu baris diubah (`patch_tampilkan_minimal.diff`). Perubahan itu hanya memilih peta yang ditampilkan bila variabel `DMX_SHOW_MINIMAL=1`; algoritmanya tidak berubah. Semua analisis lain memakai biner asli.

## 3. Denah uji

Semua denah berupa garis DXF (layer DINDING), dibuat oleh `tahap_c/skrip/makedata.py` dan `makedata2.py`.

| Denah | Isi | Dipakai untuk |
|---|---|---|
| galeri | denah galeri Tahap B (44 dinding, kolom persegi, 3 dinding lepas, vestibula) | VGA sel 1 m; all-line |
| dua lantai | dua lantai berdampingan 16 × 12 m, sekat dan pintu; tangga (1,5; 1,5)↔(21,5; 1,5) dan (14,5; 10,5)↔(34,5; 10,5) | VGA sel 0,8 m dengan gabung |
| rumah | sudut miring, sekat berpintu, dinding miring lepas, 3 kolom, void segi-16 | VGA sel 0,5 m; all-line |
| kawasan | 20 blok persegi panjang yang diputar −10° s.d. 10° dalam batas 130 × 100 m | VGA sel 2 m; all-line |
| blok | 4 blok dalam batas 60 × 60 m (sama dengan uji e2e) | all-line |
| ruang L | satu ruang berbentuk L | all-line |
| kota acak | 25 blok poligon acak 4–6 sisi dalam batas 160 × 160 m (benih acak tetap) | all-line |
| halaman | batas dengan bukaan, dua pulau miring, satu dinding lepas | all-line |
| kantor | koridor dan 10 ruang berpintu (banyak kusen) | all-line |

## 4. Cara membandingkan

- **VGA**: depthmapXcli menjalankan `IMPORT` → `VISPREP -pg <sel> -pp <titik isi> -pm` → (`LINK -lmt pointmaps -lnk x1,y1,x2,y2`) → `VGA -vm visibility -vg -vl -vr n` → `-vr 3` → `-vm metric -vr n` → `-vr 10` → `-vm angular` → `EXPORT pointmap-data-csv` (`run_dmx_vga.sh`). SintaksRuang menjalankan denah, ukuran sel, titik isi, pasangan gabung, dan radius yang sama di Chrome (`cmp_vga.py`). Sel dicocokkan lewat koordinat pusat (1/1000 m), dan **identik** = selisih relatif ≤ 10⁻⁵ terhadap max(1, |a|, |b|). Aturan ini sama dengan Tahap B (`VB.compare` di aplikasi).
- **All-line**: depthmapXcli `AXIAL -xl <benih>` lalu `-xf`, diekspor dengan `shapegraph-map-csv` (`run_dmx_allline.sh`). SintaksRuang menjalankan `Geo.allLineMap` dan `Geo.fewestLineMaps` di Node (`cmp_allline.js`). Garis dicocokkan satu-satu lewat kedua ujungnya, tanpa melihat arah, dengan toleransi 10⁻⁶ × ukuran denah. Selisih ujung terbesar yang ditemukan adalah 5 × 10⁻¹⁰ m.
- Radius VGA sudut tidak bisa diatur di depthmapXcli, jadi hanya radius n yang diuji.

## 5. Perbedaan yang ditemukan dan diperbaiki

| # | Temuan | Penyebab | Perbaikan (1.29.1) |
|---|---|---|---|
| 1 | Denah rumah dan galeri: 4–8 garis all-line berbeda | depthmapX membuat "peta segmen" dari dinding dulu (`makeSegmentMap`), dan dinding yang tidak bersambung dengan dinding lain **tidak menghasilkan segmen**, jadi diabaikan. Aplikasi masih memakai dinding lepas itu. | `Geo.buildSegmentMap(..., {dropIsolated: true})` dipakai untuk all-line map. Laporan menyebut jumlah dinding lepas yang diabaikan dan garis yang melintasinya. |
| 2 | Urutan garis all-line berbeda pada 3 denah (himpunan garisnya sama), sehingga fewest-line bisa memilih garis lain bila ada seri | Simpul benih dipilih dengan cara depthmapX `seedVertex`: simpul dicatat per piksel kisi (jumlah baris dari rasio lebar/tinggi, kolom dari tinggi/lebar), dicari melingkar dari piksel titik benih, dan di piksel pertama yang punya simpul terlihat dipakai simpul terlihat **terakhir**. Aplikasi memakai simpul terdekat. | Pencarian simpul benih ditulis ulang persis seperti depthmapX. |
| 3 | Galeri: fewest-line berbeda (aplikasi 11 dan 8 garis, depthmapX 7 dan 7); *Connectivity* 10 garis all-line kurang 1–2 | depthmapX menganggap dua garis bersambung bila uji perpotongan lolos dengan toleransi panjang(garis yang diuji) × 10⁻¹² × sisi terpanjang wilayah. Garis yang bertemu tepat di sudut dinding kadang hanya lolos dengan toleransi itu. Toleransi aplikasi jauh lebih kecil. | `Geo.allLineConnections` memakai toleransi depthmapX. Daftar hubungan dihitung per garis, karena toleransinya bergantung pada panjang garis yang diuji. |
| 4 | Kolom **Metric Mean Penn Distance** ada di depthmapX tetapi tidak ada di aplikasi | — | Ditambahkan: max(0, Σ jarak jalan − Σ jarak garis lurus) ÷ jumlah sel, dengan pembulatan `float` seperti depthmapX. Ikut divalidasi `Val.vgaPath`. |

Selain itu, pada denah kantor depthmapX menyisakan **0 garis** di fewest-line (minimal). Aplikasi memberi hasil yang sama. Kini aplikasi memberi tahu pengguna dan memakai peta subsets untuk analisis axial.

## 6. Hasil VGA

| Denah | Sel | Kolom | Nilai dibandingkan | Identik | Selisih rel. maks. |
|---|---|---|---|---|---|
| galeri 1 m | 876 | 33 | 28.908 | 28.908 | 1,1 × 10⁻⁶ |
| dua lantai 0,8 m, 2 pasangan gabung | 532 | 33 | 17.556 | 17.556 | 2,9 × 10⁻⁷ |
| rumah 0,5 m | 1.338 | 33 | 44.154 | 44.154 | 1,4 × 10⁻⁶ |
| kawasan 20 blok 2 m | 2.032 | 33 | 67.056 | 67.056 | 7,9 × 10⁻⁷ |

Ke-33 kolom: Connectivity, Point First/Second Moment, 7 ukuran visual global radius n dan 7 radius 3, Clustering, Control, Controllability, 5 kolom metrik radius n dan 5 radius 10 m (termasuk Penn Distance), serta 3 kolom sudut. Rincian per kolom: `validasi/tahap_c/hasil_tahap_c.csv`.

## 7. Hasil all-line dan fewest-line

| Denah | Dinding | Simpul | All-line | Subsets | Minimal |
|---|---|---|---|---|---|
| blok | 20 | 20 | 36 = 36 | 6 = 6 | 6 = 6 |
| galeri | 44 | 54 | 116 = 116 | 7 = 7 | 7 = 7 |
| rumah | 38 | 38 | 56 = 56 | 7 = 7 | 6 = 6 |
| kawasan | 84 | 84 | 300 = 300 | 24 = 24 | 11 = 11 |
| ruang L | 6 | 6 | 4 = 4 | 2 = 2 | 2 = 2 |
| kota acak | 134 | 134 | 592 = 592 | 283 = 283 | 17 = 17 |
| halaman | 13 | 13 | 18 = 18 | 4 = 4 | 4 = 4 |
| kantor, benih (45; 12) | 18 | 32 | 1 = 1 | 1 = 1 | 0 = 0 |

Pada denah kantor, depthmapX menolak titik benih (3; 12), (25,3; 11,7), dan (12,2; 11,1) dengan pesan *Failed to initialise axial vertices*. Aplikasi menolak ketiganya juga, dengan pesan "klik titik benih lain".

## 8. Catatan dan batas

- **Convex map otomatis** tidak punya padanan di depthmapX, jadi tidak ada angka yang bisa dibandingkan. Validasinya tetap lewat `Val.convexCheck` (`VGA_LANJUT_DAN_GARIS_OTOMATIS.md` bagian 5).
- Urutan garis juga sama dengan depthmapX pada 7 dari 8 denah, untuk ketiga peta. Pada all-line map denah rumah, dua garis bertukar tempat; himpunan garisnya dan kedua fewest-line map tetap identik. Penyebabnya kemungkinan pembulatan koordinat titik potong yang berbeda di bit terakhir.
- depthmapX mengurutkan garis fewest-line dengan `qsort`. Di glibc 2.39, `qsort` bersifat stabil (mergesort), jadi seri dipecah menurut nomor garis, sama dengan aplikasi. Biner depthmapX yang dibangun dengan pustaka C lain bisa memecah seri secara berbeda.
- Radius VGA sudut ≠ n tidak bisa diuji lewat depthmapXcli.
- **Waktu hitung** tidak dibandingkan di sini: depthmapXcli berjalan satu thread, sedangkan aplikasi memakai beberapa worker dan WASM.

## 9. Mengulang

Tiga uji (C1 VGA metrik/sudut, C2 dua lantai dengan gabung, C3 all-line → fewest-line minimal) ada di aplikasi: **Bantuan → Validasi dengan depthmapX → Jalankan semua uji**. Seluruh pengujian di dokumen ini bisa diulang dengan skrip di `docs/validasi/tahap_c/skrip/`:

```bash
python3 makedata.py data galeri_dinding.dxf && python3 makedata2.py data
DMX=./depthmapXcli DMX_MIN=./depthmapXcli_minimal sh run_dmx_allline.sh data/kawasan 2,2
node cmp_allline.js <repo> data/kawasan 2 2
DMX=./depthmapXcli sh run_dmx_vga.sh data/lantai 0.8 "1.5,1.5 21.5,1.5" "1.5,1.5,21.5,1.5 14.5,10.5,34.5,10.5" data/lantai/dmx_vga_g08.csv
python3 cmp_vga.py http://127.0.0.1:8770/index.html data hasil.json lantai
```

Delapan denah all-line beserta CSV depthmapXcli-nya juga disimpan sebagai uji otomatis (`dev/test/fixtures/tahap_c/`, dijalankan `npm test`).
