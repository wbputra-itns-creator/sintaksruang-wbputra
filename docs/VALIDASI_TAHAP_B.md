# Laporan Validasi Tahap B: SintaksRuang 1.16.0 vs depthmapXcli

Tanggal: 18 Desember 2026 · Versi yang diuji: **SintaksRuang 1.16.0**, lalu **1.17.0** (sesudah perbaikan urutan segmen)

## 1. Ringkasan untuk Anda

1. **VGA (Connectivity, Integration, Mean Depth, Entropy, Clustering, Control, Controllability, step depth) sama dengan depthmapX** pada denah bangunan yang tertutup rapi. Selisih kecil hanya muncul pada sedikit sel dengan garis pandang yang menyerempet sudut dinding.
2. **Isovist Area sama pada 99,5–100 % sel.** Di semua sel yang berbeda, **SintaksRuang yang benar**: hasilnya sama dengan hitungan ray casting independen, sedangkan depthmapX kurang hingga 8 %.
3. **Isovist Perimeter, Occlusivity, dan Compactness berbeda pada 0,01–2,6 % sel.** Penyebabnya adalah "duri" selebar nol pada poligon isovist (garis pandang tepat menyerempet ujung dinding). Duri ini tidak mengubah luas. Kedua program memakai aturan duri yang berbeda.
4. **Axial: semua kolom sama.** Di 1.16.0 ada satu beda kecil: garis yang tidak tersambung ke garis mana pun mendapat Choice dan Total Depth 0, sedangkan depthmapX menulis "kosong" (−1). **Di 1.17.0 sudah disamakan.**
5. **Segmen: depth, integration, NAIN, dan ukuran berbobot sama. Choice berbeda** pada Tulip 8/16 bin, topologis, dan peta besar. **Penyebabnya sudah ditemukan**, yaitu urutan penomoran segmen pada tiap garis. **Sudah diperbaiki di 1.17.0: semua kolom segmen 100 % sama** pada tiga jaringan (107, 217, dan 13.312 segmen), untuk semua jenis analisis yang diuji.
6. depthmapX **0.8.0 dan 0.10.0 memberi angka identik** untuk VGA, isovist, dan segmen. Pada axial keduanya hanya berbeda di Integration [P-value] dan RA [Penn], sesuai catatan sebelumnya. Opsi *Samakan dengan depthmapX 0.8.0* di aplikasi cocok dengan 0.8.0.

## 2. Cara pengujian

| Butir | Isi |
|---|---|
| Program pembanding | `depthmapXcli` **0.8.0** (tag `v0.8.0`, commit `1d4e867`) dan **0.10.0** (cabang utama, commit `6824882`, 22-11-2026). Keduanya dibangun dari kode sumber resmi `github.com/SpaceGroupUCL/depthmapX` (GPL-3.0) di Linux, GCC 13.3, mode Release, tanpa perubahan. |
| Aplikasi | SintaksRuang 1.16.0 di Google Chrome headless. Analisis dijalankan lewat fungsi aplikasi yang sama dengan tombol di layar (`runVGA`, `runAxial`, `runSeg`, `vgaStepDepth`). Nilai diambil dengan presisi penuh (float64). |
| Pencocokan | VGA dicocokkan per sel lewat koordinat pusat sel (x, y). Axial dan segmen dicocokkan lewat koordinat kedua ujung garis. |
| Batas "identik" | Selisih relatif ≤ 10⁻⁵ terhadap max(1, \|a\|, \|b\|); untuk isovist ≤ 10⁻⁴. depthmapX menyimpan nilai sebagai `float` (± 7 digit), jadi selisih di bawah batas ini hanya pembulatan. |
| Statistik yang dilaporkan | % baris identik, selisih relatif maksimum, persentil ke-99 selisih relatif, dan R² (koefisien determinasi) antara kedua program. |

### Data uji

| Kode | Data | Isi | Tujuan |
|---|---|---|---|
| V1 | Denah galeri contoh (layer dinding) | 44 dinding, sel 0,5 m (3.896 sel) dan 1 m (876 sel) | Pembanding lama, ukuran lokal |
| V2 | Rumah buatan | ruang, pintu, 6 kolom 0,4 m, 2 dinding miring, void bersegi-16; sel 0,5 m (2.146) dan 1 m (500) | Kasus menyerempet dan segaris |
| V3 | Kawasan buatan 240 × 240 m | 294 bangunan persegi diputar acak (1.180 dinding); sel 2 m (12.261 sel) | Peta besar, metode isovist cepat |
| A1 | Jaringan jalan contoh | 25 garis axial, 107 segmen | Pembanding lama |
| A2 | Jaringan acak | 47 garis, 4 *unlink*, 217 segmen | Unlink dan stub 40 % |
| A3 | Jaringan acak besar | 498 garis, 13.312 segmen | Skala kota |

Parameter: VGA radius n dan 3; axial radius n,3 (A3: n,3,5) dengan Choice, ukuran lokal, dan RA/RRA; segmen Tulip 1024 metrik n,150,300, Tulip 1024 berbobot *Segment Length*, Tulip 8 langkah n,3, Tulip 16 sudut n,1,2, sudut penuh n,1,2, topologis n,300, metrik n,300, dan stub 40 %.

## 3. Hasil

Tabel lengkap per kolom: `ringkasan_per_kolom.csv` (861 baris) dan `ringkasan.md` di dalam paket uji.

### 3.1 Tabel ringkas (bisa dipakai di artikel)

| Analisis | Data | Ukuran yang 100 % identik | Ukuran yang berbeda: % identik (selisih relatif maks.) |
|---|---|---|---|
| VGA global + lokal | V1 1 m, V2 1 m | 13 dari 13 kolom VGA (termasuk Clustering, Control, Controllability) | — |
| VGA global | V1 0,5 m | 10 dari 10 | — |
| VGA global | V2 0,5 m | Connectivity, Node Count, Point 1st/2nd Moment | 6 ukuran kedalaman: 99,91 % (≤ 0,3 %). 2 sel |
| VGA global | V3 2 m | Visual Node Count; Connectivity 99,98 % (1 garis pandang) | Integration [HH] 38,5 % (maks. 8,3 %, p99 0,39 %, R² = 0,99994); Mean Depth 38,5 % (R² = 0,99991) |
| VGA radius 3 | V1 0,5 m | 10 dari 10 | — |
| Step depth visual/metrik/sudut | V1 0,5 m | Visual, Angular, Metric Length, Straight-Line | Metric Shortest-Path Angle 99,77 % (9 sel, jalur kembar) |
| Isovist Area, Max Radial | V1, V2, V3 | V2, V3: 100 %; Max Radial: 100 % di semua data | Area V1: 99,54–99,56 % (maks. 8,0 %) |
| Isovist Perimeter, Occlusivity, Compactness | V1, V2, V3 | — | 97,4–99,99 % (lihat 4.2) |
| Isovist Min Radial | V1, V2, V3 | V3: 100 % | 98,8–99,7 % (depthmapX = 0 pada sel segaris dinding) |
| Axial (bawaan vs 0.10.0; opsi 0.8.0 vs 0.8.0) | A1, A2, A3 | 30–43 kolom per data, termasuk Choice, Integration, RA/RRA, Entropy | Choice dan Total Depth pada garis tanpa sambungan: −1 vs 0 (4 dari 47, 2 dari 498 garis) |
| Segmen Tulip 1024 metrik, berbobot, sudut penuh, metrik | A1, A2 | semua kolom | — |
| Segmen Tulip 8 / 16, topologis | A1, A2 | depth, integration, node count, NAIN | Choice: 29–93 % identik (maks. 21 %) |
| Segmen Tulip 1024 / 16, topologis | A3 | depth, integration, node count | Choice: 0,8–78 % identik (maks. 45 %, R² ≥ 0,9994) |
| **Segmen, semua jenis, SESUDAH perbaikan urutan** | A1, A2, A3, stub 40 % | **semua kolom, 100 %** | — |

Catatan:
- Pada segmen, depthmapX membuang garis axial yang tidak tersambung saat membuat peta segmen (4 garis di A2, 2 di A3). Aplikasi tetap menampilkannya sebagai segmen tunggal. Segmen lain tidak terpengaruh.
- Hasil depthmapX 0.8.0 = 0.10.0 untuk semua uji VGA, isovist, dan segmen (dicek per kolom dengan batas 0).

## 4. Penyebab setiap selisih

### 4.1 Isovist Area dan Drift (aplikasi benar)
Ada 17 sel (V1 0,5 m) dan 4 sel (V1 1 m) yang luas isovist-nya berbeda. Semuanya diuji dengan **ray casting brute force independen** (200.000 sinar per titik, ditulis terpisah dari kode aplikasi):

| | Sel diuji | Aplikasi = acuan (galat < 0,02 %) | depthmapX = acuan | Galat depthmapX maks. |
|---|---|---|---|---|
| V1 0,5 m | 17 | **17** | 0 | 8,0 % |
| V1 1 m | 4 | **4** | 0 | 3,5 % |
| Sel acak yang sama (kontrol) | 90 | 90 | 90 | — |

Semua sel yang berbeda berada pada garis yang melewati dua ujung dinding atau lebih. Algoritma isovist depthmapX (pohon BSP, `salalib/isovist.cpp`) kadang kehilangan sepotong ruang terlihat pada kasus ini. Drift Magnitude dan Drift Angle ikut berbeda karena dihitung dari poligon yang sama.

### 4.2 Isovist Perimeter, Occlusivity, Compactness, Min Radial ("duri" selebar nol)
Poligon depthmapX diambil langsung dari biner 0.8.0 yang diberi baris cetak (hanya untuk diagnosis, tidak dipakai untuk angka di tabel). Pada **79 dari 80 sel** yang kelilingnya berbeda, poligon depthmapX memuat **duri selebar nol**: tepi yang keluar lalu kembali di garis yang sama. Contoh di V1, titik (24,5; 10) yang segaris dengan dinding y = 10: poligon depthmapX berjalan (0; 10) → (24,5; 10) → (6; 10), sehingga keliling dan oklusivitasnya bertambah 37 m. Luasnya tetap sama karena duri tidak punya lebar.

- Duri ini juga menyebabkan **Min Radial = 0** di depthmapX karena poligon melewati titik pandang itu sendiri.
- Aplikasi juga memakai aturan duri ke ujung dinding terdekat (dicatat di 1.10.0), tetapi tidak persis sama dengan depthmapX. Selisih keliling dx − aplikasi berkisar −12 m hingga +37 m.
- Proporsi sel terdampak: V1 1,6 % (0,5 m) dan 2,6 % (1 m), V2 0,8 % dan 1,6 %, V3 0,008 % (1 sel).

Ini soal **aturan untuk kasus batas**, bukan salah hitung. Untuk artikel, cukup dilaporkan bahwa ukuran keliling dan oklusivitas pada sel yang segaris dengan ujung dinding bergantung pada konvensi program.

### 4.3 VGA pada V2 0,5 m (2 sel) dan V3 (kawasan)
- **V2:** Connectivity 100 % sama, tetapi 2 sel punya Mean Depth berbeda ≤ 0,13 %. Kedalaman yang dihitung ulang (BFS) pada **graf ekspor depthmapX sendiri** memberi angka aplikasi, bukan angka depthmapX. Jadi selisih ini muncul di dalam penelusuran kedalaman depthmapX, bukan di graf visibilitas.
- **V3:** satu garis pandang, dari (44; 116) ke (222; 120), lewat **0,00005 mm** dari sudut sebuah bangunan. depthmapX menganggapnya terlihat, aplikasi menganggapnya tertutup (toleransi 10⁻⁷ × ukuran sel). Garis pandang ini dan perbedaan penelusuran depthmapX membuat ukuran kedalaman berbeda pada banyak sel, tetapi kecil: Integration [HH] R² = 0,99994, 99 % sel selisihnya ≤ 0,39 %.
  - Graf aplikasi diperiksa langsung: simetris, dan BFS pada graf itu mereproduksi Mean Depth aplikasi tanpa selisih.
  - Dari 896 pasangan sel yang berbeda antara graf aplikasi dan graf ekspor depthmapX, **895 sesuai uji geometri eksak versi aplikasi**. Satu sisanya adalah kasus menyerempet di atas.
  - Graf ekspor depthmapX tidak konsisten dengan kolom Connectivity-nya sendiri pada 546 sel. depthmapX menyimpan graf dalam bentuk ringkas per sektor sudut.

### 4.4 Axial: garis tanpa sambungan
depthmapX menulis −1 (artinya "tidak ada nilai") untuk Choice dan Total Depth pada garis yang tidak berpotongan dengan garis lain. Aplikasi menulis 0. Kolom lain dari garis itu sudah sama-sama kosong.

### 4.5 Segmen: urutan penomoran (penyebab utama selisih Choice)
depthmapX menyimpan setiap garis dengan **titik awal di ujung yang x-nya lebih kecil** (bila x sama, y yang lebih kecil); lihat `genlib/p2dpoly.cpp`, konstruktor `Line`. Segmen pada garis itu dinomori dari ujung tersebut. Saat menelusuri jalur, tetangga dikunjungi menurut nomor segmen. Bila ada beberapa jalur yang sama "murahnya", urutan kunjungan menentukan jalur mana yang mendapat hitungan Choice.

Aplikasi saat ini menomori segmen dari titik awal garis seperti tergambar di DXF. Akibatnya:
- ukuran kedalaman (Mean Depth, Integration, NAIN, Total Depth) tetap sama karena tidak bergantung pada jalur mana yang dipilih;
- **Choice berbeda** bila banyak jalur kembar, yaitu pada bin sedikit (8, 16), analisis topologis, dan jaringan besar.

**Uji perbaikan:** garis dibalik dulu menurut aturan depthmapX sebelum dipotong menjadi segmen (diuji tanpa mengubah file aplikasi). Hasilnya **semua kolom 100 % identik** pada A1, A2, A3 (Tulip 1024 dan 16, topologis), dan stub 40 %.

## 5. Toleransi yang disarankan untuk artikel

| Kelompok ukuran | Toleransi | Dasar |
|---|---|---|
| VGA, axial, segmen (sesudah perbaikan) | selisih relatif ≤ 10⁻⁵ | presisi `float` depthmapX |
| Isovist Area, Max Radial | ≤ 10⁻⁴ | presisi koordinat poligon |
| Isovist Perimeter, Occlusivity, Compactness, Min Radial | dilaporkan % sel identik + penjelasan duri | konvensi kasus batas berbeda |
| Data dengan garis pandang menyerempet sudut (peta kota) | R² ≥ 0,9999 dan p99 selisih ≤ 0,5 % | sensitivitas graf visibilitas terhadap 1 garis pandang |

Kalimat contoh untuk metodologi: *"Seluruh ukuran VGA, axial, dan segmen dibandingkan dengan depthmapXcli 0.8.0 dan 0.10.0 pada enam data uji. Ukuran dianggap identik bila selisih relatifnya ≤ 10⁻⁵ (≤ 10⁻⁴ untuk isovist)."*

## 6. Tindak lanjut

1. **Dilaksanakan di 1.17.0 (disetujui):** setiap garis diorientasikan seperti depthmapX sebelum dipotong menjadi segmen (`Geo.orientLinesLikeDepthmap` dipanggil `Geo.buildSegmentMap`, `dev/src/geom.js`). Hasil 1.17.0 dibandingkan ulang dengan depthmapXcli: **24 dari 24 uji axial dan segmen 100 % identik di semua kolom** (3 axial bawaan vs 0.10.0, 3 axial opsi 0.8.0 vs 0.8.0, 18 segmen). Uji otomatis baru di `dev/test/algo.test.js` mencocokkan 217 segmen dengan ekspor depthmapXcli; tanpa perbaikan hanya 94 yang cocok.
2. **Dilaksanakan di 1.17.0:** Choice dan Total Depth garis axial tanpa sambungan kini kosong, seperti depthmapX.
3. **Isovist:** perhitungan aplikasi dipertahankan. Luasnya terbukti benar secara geometri. Perbedaan keliling dan oklusivitas dijelaskan di bagian 4.2. Meniru algoritma BSP depthmapX persis adalah pekerjaan besar dan tidak membuat hasil lebih benar.
4. **VGA:** tidak diubah. Untuk peta kota, laporkan R² dan persentil ke-99 selisih.
5. Satu perbedaan tersisa yang disengaja: garis axial yang tidak tersambung tetap muncul di peta segmen aplikasi (sebagai segmen tunggal), sedangkan depthmapX membuangnya. Nilai segmen lain tidak terpengaruh.

## 7. Cara mengulang uji (untuk reviewer atau tim)

Paket uji lengkap (DXF, skrip, dan semua CSV hasil) disimpan terpisah dari repo sebagai `paket_validasi_tahap_b.zip` (lihat `README_PAKET.md` di dalamnya). Ringkasnya:
1. Bangun `depthmapXcli` dari kode resmi, atau pakai biner rilis.
2. `scripts/gen_plans.py` membuat semua DXF uji (sudah disertakan).
3. `scripts/dx_vga.sh` dan `scripts/dx_line.sh` menjalankan depthmapXcli. `scripts/app_run.py` menjalankan SintaksRuang (butuh Python Playwright dan Chrome).
4. `scripts/compare.py APP.csv DX.csv vga|line` membandingkan, dan `scripts/summary.py` membuat tabel ringkas.

**Lisensi:** tidak ada kode depthmapX yang disalin ke aplikasi. Perbaikan urutan segmen hanya mengikuti aturan orientasi garis yang sama (perilaku, bukan kode). SintaksRuang sudah GPL-3.0, jadi kewajiban lisensi tetap terpenuhi bila nanti ada kode yang diadaptasi.

## 8. Dilihat dan diuji ulang di dalam aplikasi (1.19.0)

Mulai 1.19.0 hasil validasi ini juga tampil di aplikasi: **Bantuan → Validasi dengan depthmapX** (atau tab *Validasi depthmapX* di jendela Panduan). Isinya:

- **Ringkasan** per kelompok ukuran (axial, segmen, VGA, isovist), dihitung langsung dari tabel per kolom.
- **Uji ulang sekarang di browser ini.** Empat uji dari Tahap B dijalankan ulang dengan versi yang sedang dibuka, lalu dibandingkan per elemen dengan file ekspor **asli** depthmapXcli (tidak diubah) di `public/validasi/`:

| Uji | Denah (`public/validasi/`) | Pengaturan | Pembanding | Hasil yang diharapkan |
|---|---|---|---|---|
| A1 axial | `jaringan-jalan-axial.dxf` | radius n,3; Choice; lokal; RA/RRA | `dmx010_jaringan_axial_n3.csv` (0.10.0) | 34/34 kolom identik |
| A1 segmen Tulip 1024 | idem | metrik n,150,300; Choice | `dmx080_jaringan_segmen_tulip1024_n150_300.csv` (0.8.0) | 16/16 |
| A1 segmen Tulip 8 | idem | langkah n,3; Choice | `dmx080_jaringan_segmen_tulip8_langkah_n3.csv` (0.8.0) | 12/12 (menguji perbaikan urutan 1.17.0) |
| V1 VGA sel 1 m | `galeri_dinding.dxf` | global + lokal + isovist, radius n, titik isi (20; 12) | `dmx080_galeri_vga_sel1m.csv` (0.8.0) | 14/21; 7 kolom isovist berbeda persis seperti bagian 4.1–4.2 |

  Aturan pencocokan dan batas "identik" sama persis dengan `compare.py`. Halaman menandai ✔ (semua identik), ≈ (selisih sama dengan Tahap B dan sudah dijelaskan), atau ✘ (berbeda dari Tahap B: perlu diperiksa). Hasil bisa diunduh sebagai CSV beserta versi, build, waktu, dan browser.
- **Bandingkan dengan CSV depthmapX Anda**: ekspor tabel atribut depthmapX (CSV atau teks bertab) dari denah sendiri, lalu aplikasi membandingkannya per elemen dengan hasil VGA, axial, atau segmen yang sedang terbuka.
- **Tabel lengkap per kolom** (1.095 baris) yang bisa disaring dan diunduh. Sumbernya `docs/validasi/hasil_per_kolom_tahap_b.csv`: kolom `status` = `sekarang` (VGA/isovist diuji pada 1.16.0, kodenya tidak berubah; axial/segmen diuji ulang pada 1.17.0 dari file `R17_*` di paket uji) atau `sebelum_perbaikan` (1.16.0). Bila CSV ini berubah, jalankan `node dev/gen_validasi.js` lalu `node dev/build.js`.
- Penyebab setiap selisih, toleransi untuk publikasi, dan contoh kalimat metodologi (bisa disalin).

Catatan angka: pada kawasan V3, R² terendah adalah Visual Entropy (0,9988); Integration [HH] R² = 0,99994. Kartu ringkasan menampilkan keduanya.
