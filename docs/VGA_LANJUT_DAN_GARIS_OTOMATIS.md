# VGA metrik/sudut, bangunan bertingkat, VGA cepat, garis otomatis, convex map, dan uji ulang agen (sejak 1.29.0)

Dokumen ini menjelaskan fitur baru 1.29.0: cara pakai, cara kerja, dan cara aplikasi memeriksa hasilnya sendiri. Setiap analisis baru punya **validator terpisah** di `dev/src/validate.js`. Hasil validator masuk bab *Verifikasi ulang perhitungan* di laporan A4 (tabel perbandingan, statistik, contoh perhitungan, dan lampiran data).

| Fitur | Di mana | Validator di laporan |
|---|---|---|
| VGA metrik | panel VGA, centang **Metrik** | `Val.vgaPath` (algoritma depthmapX ditulis ulang) + `Val.vgaMetricExact` (jalur terpendek eksak) |
| VGA sudut | panel VGA, centang **Sudut** | `Val.vgaPath` |
| Bangunan bertingkat | panel VGA, **⇅ Hubungkan lantai** | `Val.vgaMeasures` dengan pasangan gabung, `Val.vgaPath` |
| VGA cepat | otomatis | uji identik bit-per-bit di `dev/test/algo.test.js` (Uji 1b/1c) dan uji browser |
| All-line map + fewest-line map | panel Axial, **✦ All-line map** | `Val.allLineCheck` |
| Convex map otomatis | J-graph, centang **Ruang konveks** | `Val.convexCheck` |
| Uji ulang agen | panel Agen, **🎲 Jalankan ulang** | pemeriksaan reprodusibilitas + reliabilitas |
| Segmen berbobot, Choice berradius, topologis/metrik | panel Segmen (sudah ada) | `Val.segTulipOfficial`, `Val.segTopoMet` (baru) |
| RA [Penn] axial | panel Axial (sudah ada) | dibandingkan dengan rumus langsung (baru) |

## 1. VGA metrik dan VGA sudut

**Untuk apa?** VGA biasa menghitung *berapa langkah pandang* dari satu sel ke sel lain. VGA metrik menghitung **berapa meter berjalan**, dan VGA sudut menghitung **berapa banyak berbelok**. Contoh: di pasar, kios dekat pintu masuk punya jarak jalan rata-rata kecil; lorong yang lurus punya belokan rata-rata kecil sehingga mudah dipahami pengunjung baru.

### Kolom hasil (nama sama dengan depthmapX)

| Kolom | Arti |
|---|---|
| `Metric Mean Shortest-Path Distance` | jarak jalan terpendek rata-rata (m) ke semua sel yang terjangkau |
| `Metric Mean Shortest-Path Angle` | jumlah belokan rata-rata di jalur terpendek (90° = 1) |
| `Metric Mean Straight-Line Distance` | jarak garis lurus rata-rata (m), tanpa memperhitungkan dinding |
| `Metric Node Count` | jumlah sel yang terjangkau dalam radius |
| `Metric Mean Penn Distance` | rata-rata "jarak memutar" = (Σ jarak jalan − Σ jarak garis lurus) ÷ jumlah sel (sejak 1.29.1) |
| `Angular Mean Depth` | belokan rata-rata ke semua sel lewat jalur dengan belokan paling sedikit |
| `Angular Total Depth` | jumlah belokan ke semua sel |
| `Angular Node Count` | jumlah sel yang terjangkau dalam radius sudut |

Bila radius tidak `n`, nama kolom diberi akhiran seperti depthmapX, misalnya `Metric Mean Shortest-Path Distance R50` (meter) atau `Angular Mean Depth R1.00` (1 = 90°).

### Cara kerja (sama dengan `VGAMetric` dan `VGAAngular` depthmapX)

1. Graf visibilitas: dua sel terhubung bila saling terlihat.
2. Dari setiap sel, aplikasi menjalankan Dijkstra. Kuncinya jarak (metrik) atau jumlah belokan (sudut).
3. **Aturan depthmapX:** sebuah sel hanya boleh "memancar" ke sel lain bila sel itu titik awal atau **sel pojok** (terhalang, atau bersebelahan dengan sel terhalang). Artinya jalur hanya boleh berbelok di dekat dinding. Ini masuk akal untuk orang berjalan, tetapi bukan jalur terpendek eksak.
4. Sudut belok dihitung dari koordinat sel bulat: `acos(u·v / (|u||v|)) ÷ (π/2)`.
5. Kunci disimpan sebagai `float32` seperti depthmapX. Bila dua entri punya kunci sama, yang diambil lebih dulu adalah piksel dengan `x·65536 + y` lebih kecil (urutan `std::set` depthmapX). Entri dengan kunci dan piksel yang sama tidak dimasukkan dua kali.

### Validasi

- **`Val.vgaPath`** menulis ulang algoritma di atas **tanpa antrean prioritas**: setiap langkah mencari entri terkecil dengan pencarian linear. Hasilnya dibandingkan per sel dengan mesin aplikasi; toleransi selisih pembulatan `float32`.
- **`Val.vgaMetricExact`** menghitung jarak jalan terpendek **eksak** (boleh berbelok di sel mana pun, presisi ganda). Ini mengukur besar pendekatan "belok hanya di dekat dinding". Pada denah uji, selisih rata-rata (MAPE) 0,022–0,04 % dan selisih terbesar 0,26–0,82 %. Perbandingan ini dilewati bila ada pasangan gabung atau lebih dari 6.000 sel (lama).
- **depthmapXcli 0.10.0 (Tahap C, 1.29.1):** semua kolom VGA metrik dan sudut identik dengan depthmapXcli pada 4 denah (4.778 sel), termasuk radius 10 m dan bangunan dua lantai dengan tangga digabung. Lihat `VALIDASI_TAHAP_C.md`.
- **Step depth metrik** juga mengikuti urutan antrean depthmapX. Akibatnya *Metric Shortest-Path Angle* bisa berbeda dari versi 1.28 di beberapa sel yang punya dua jalur sama panjang (3–62 sel pada denah galeri). Jarak dan sudutnya tetap sama.

## 2. Bangunan bertingkat: hubungkan lantai

**Untuk apa?** Satu denah hanya menggambarkan satu lantai. Untuk sekolah atau mal bertingkat, kita perlu tahu apakah ruang di lantai atas menjadi "dalam" (sulit dijangkau).

**Cara pakai (sama dengan depthmapX):**

1. Gambar semua lantai **berdampingan** dalam satu denah (misalnya lantai 2 di sebelah kanan lantai 1).
2. Isi ruang di **setiap** lantai.
3. Klik **⇅ Hubungkan lantai**, klik sel tangga atau lift di lantai 1, lalu sel tangga/lift yang sama di lantai 2. Garis ungu putus-putus menandai pasangan. Klik ujung pasangan lagi untuk menghapusnya.
4. Jalankan VGA.

**Aturan (sama dengan *merge points* depthmapX):**

- Satu sel hanya boleh punya satu pasangan.
- Dua sel yang digabung dianggap **satu tempat**: berpindah di antaranya = 0 langkah, 0 m, 0°.
- Yang berubah: ukuran global (Visual Integration, Mean Depth, Node Count, Entropy, …), VGA metrik/sudut, dan step depth.
- Yang **tidak** berubah: ukuran lokal (Clustering, Control, Controllability), isovist, dan Through Vision.
- Pada radius terbatas, depthmapX menghitung kedua sel pasangan sebagai dua sel bila keduanya berada tepat di batas radius. Aplikasi mengikuti aturan itu. **Validator menemukan bug ini** pada versi uji (153 sel berbeda pada radius 3) sebelum rilis; sekarang sudah sama.

**Validasi:** `Val.vgaMeasures` menghitung ulang ukuran global dengan port langsung `VGAVisualGlobal` depthmapX (daftar per tingkat, pasangan diproses dari belakang). Pada Tahap C, denah dua lantai dengan 2 pasangan gabung identik dengan depthmapXcli untuk 33 kolom (radius n dan 3). Pasangan gabung disimpan di file proyek (`vgaMerges`) dan dicantumkan di laporan.

## 3. VGA lebih cepat untuk peta besar

Ada dua percepatan. **Keduanya tidak mengubah angka**: hasilnya identik bit per bit dengan cara lama.

### 3a. Dinding tersembunyi dilewati (graf visibilitas)

Untuk setiap sel, aplikasi membagi pandangan menjadi 2.048 sudut. Dinding yang seluruhnya berada di belakang dinding lain yang lebih dekat dilewati tanpa diuji. Dinding yang segaris dengan titik pandang, nyaris sejajar (≤ 0,57°), atau sangat dekat **tidak pernah** dilewati, dan ada batas aman numerik. Percepatan ini aktif bila ada ≥ 48 dinding.

| Peta uji (sintetis) | Dinding | Lebih cepat |
|---|---|---|
| kota 400 m, sel 2 m | — | 2,7× |
| kota 1 km, sel 4 m | 3.538 | 8,8× (229 → 26 detik, satu thread) |
| kota padat 1 km | 28.892 | 31× (2.058 → 66 detik) |
| kota padat 1,8 km | 107.904 | 85× |

**Bukti identik:** 104 denah uji yang sengaja dibuat sulit (dinding segaris, sudut lancip, celah sempit), 265.642 titik pandang, semuanya sama persis.

### 3b. Perhitungan ukuran dengan WebAssembly SIMD

BFS dan ukuran lokal dihitung oleh kernel kecil berbahasa C (`dev/wasm/vgakernel.c`) yang dikompilasi ke WebAssembly SIMD. Rumus akhirnya tetap di JavaScript, jadi angkanya sama. 16 titik awal diproses bersama.

- Pada 40.000 sel: 14 ms → 2,6 ms per sel (5,4×).
- Bila browser mendukung `SharedArrayBuffer` (header COOP/COEP aktif), semua worker berbagi satu matriks visibilitas.
- Uji browser 12.256 sel: 31,4 → 15,6 detik, 13 kolom identik.
- **Bukti identik:** 16 denah, 23.588 titik awal, hasil WASM = hasil JavaScript.

WASM tidak dipakai bila ada pasangan gabung (bangunan bertingkat). Untuk mematikan kedua percepatan (misalnya untuk membandingkan), jalankan di konsol browser `localStorage.sr_fast = 'off'`, lalu muat ulang.

## 4. Garis axial otomatis: all-line map dan fewest-line map

**Untuk apa?** Garis axial biasanya digambar tangan, sehingga dua mahasiswa bisa mendapat hasil berbeda. All-line map membuatnya otomatis dan bisa diulang.

**Cara pakai:** pastikan dinding membentuk ruang tertutup → panel Axial → **✦ All-line map** → klik satu titik di ruang terbuka (titik benih). Aplikasi membuat tiga layer:

| Layer | Isi | Peran awal |
|---|---|---|
| `ALL-LINE MAP` | semua garis | Abaikan (tersembunyi) |
| `FEWEST-LINE (SUBSETS)` | hasil pengurangan tahap 1 | Abaikan (tersembunyi) |
| `FEWEST-LINE (MINIMAL)` | hasil pengurangan tahap 2 | **Axial** |

Layer axial lain dinonaktifkan dan bisa dikembalikan dengan **↺ Peran lama**. Pilihan **Analisis peta** mengganti peta yang dianalisis.

**Cara kerja** (port dari depthmapX, Turner, Penn & Hillier 2005):

1. Dinding dipecah di setiap pertemuan; ujung yang menjorok dibuang, dan **dinding lepas yang tidak bersambung dengan dinding lain diabaikan** (aturan depthmapX).
2. Simpul benih dicari seperti depthmapX: dari piksel titik benih melingkar keluar, sampai ada sudut dinding yang terlihat. Lalu sudut-sudut lain yang terlihat diproses bertahap.
3. Dari setiap pasangan sudut yang saling terlihat, garis ditarik melalui keduanya dan diperpanjang sampai dinding. Garis kembar dibuang.
4. **Subsets:** garis yang semua hubungannya sudah dimiliki garis tetangga dibuang, kecuali garis "vital" (satu-satunya penghubung).
5. **Minimal:** garis yang paling sedikit hubungannya dan paling pendek dibuang satu per satu, selama tidak ada garis lain yang terputus.

Aturan kecil depthmapX ikut ditiru, termasuk satu kebiasaan yang tampak seperti bug (indeks sudut acuan), agar hasilnya sama.

**Sifat yang perlu diketahui:** pada satu ruang tanpa "pulau" (misalnya ruang L atau U saja), algoritma depthmapX bisa menyisakan sangat sedikit garis (L → 2, plus → 1, U → 1). Ini sifat algoritmanya, bukan kesalahan. Peta kota dengan blok bangunan sebagai pulau memberi hasil terbaik.

**Validasi (`Val.allLineCheck`):** setiap garis melalui ≥ 2 sudut dinding, tidak menembus dinding, tidak ada garis kembar, hubungan antargaris dihitung ulang dengan uji perpotongan sederhana, dan peta subsets/minimal tetap terhubung. Laporan juga menyebut dinding lepas yang diabaikan.

**Dibandingkan dengan depthmapXcli 0.10.0 (Tahap C, 1.29.1):** all-line map, fewest-line (subsets), dan fewest-line (minimal) identik garis per garis pada 8 denah (1.123, 334, dan 53 garis). Pengujian ini menemukan tiga aturan depthmapX yang belum ditiru (dinding lepas, cara memilih simpul benih, toleransi hubungan antargaris); ketiganya sudah diperbaiki. Bila depthmapX menyisakan 0 garis di peta minimal (mis. denah ruang-ruang berpintu tanpa pulau), aplikasi memberi hasil yang sama, memberi tahu Anda, lalu memakai peta subsets.

## 5. Convex map otomatis

**Untuk apa?** Convex map (Hillier & Hanson 1984) membagi denah menjadi ruang **cembung**: dari titik mana pun di dalam ruang, semua titik lain di ruang itu terlihat. Sebelumnya ruang L tetap satu ruang sampai dipisah tangan.

**Cara pakai:** J-graph → centang **◇ Ruang konveks**. Garis potong tampil biru putus-putus. Hasilnya dipakai J-graph, lembar perbandingan, dan laporan.

**Cara kerja ("paling sedikit dan paling gemuk"):**

1. Ruang dikenali dari pintu seperti biasa (`J_GRAPH.md` bagian 3).
2. Kecembungan = luas ruang ÷ luas selubung cembungnya. Ruang dengan kecembungan ≥ 0,93 dianggap sudah cembung (lekukan kecil di pintu dibiarkan).
3. Calon garis potong = perpanjangan garis grid dari setiap **sudut cekung**.
4. Dipilih potongan yang menghasilkan ruang cembung **terbesar**, lalu kecembungan terkecil yang paling tinggi, lalu jumlah ruang paling sedikit. Ruang yang terlalu kecil (lebih kecil dari persegi bersisi setengah lebar pintu, minimal 4 sel) tidak dibuat.
5. Kedua sisi garis potong tetap berhubungan, karena di sana tidak ada dinding.

Mencari convex map yang benar-benar minimal adalah masalah NP-hard, jadi ini **heuristik**. Bila tidak sesuai gambar tangan Anda, koreksi dengan **Pisahkan ruang** atau **Gabungkan dua ruang**. Keputusan akhir ada pada Anda.

**Validasi (`Val.convexCheck`):** selubung cembung setiap ruang dihitung ulang (Jarvis), lalu diperiksa: semua sel terbagi tepat satu kali, setiap ruang terhubung, kecembungan ≥ batas, dan hubungan antarruang dibandingkan dengan uji garis pandang langsung.

## 6. Uji ulang simulasi agen

**Untuk apa?** Agen bergerak dengan bilangan acak, jadi *Gate Counts* dari satu kali jalan bisa kebetulan.

**Cara pakai:** jalankan simulasi agen sekali, isi jumlah **Uji ulang** (bawaan 10), lalu klik **🎲 Jalankan ulang**. Simulasi diulang tanpa animasi dengan benih 20240607 + k.

| Hasil | Arti |
|---|---|
| `Gate Counts Mean` | rata-rata semua ulangan; pakai kolom ini untuk dibandingkan dengan data pengamatan |
| `Gate Counts SD`, `Gate Counts CV` | seberapa berubah-ubah hasil di setiap sel (CV = SD ÷ rata-rata) |
| reliabilitas belah-dua r, Spearman–Brown | rata-rata ulangan ganjil dibandingkan dengan ulangan genap; ≥ 0,9 = pola stabil |

**Validasi:** benih standar dijalankan ulang dan harus memberi *Gate Counts* yang **sama persis** dengan jalan biasa (pengaturan dan titik lepas yang sama). Pada uji browser (galeri, 6 ulangan, 600 langkah), Spearman–Brown 0,977 dan 0 sel berbeda.

## 7. Validator baru untuk analisis yang sudah ada

| Analisis | Sebelumnya | Sekarang |
|---|---|---|
| Segmen tulip: ukuran berbobot (`… Wgt`), Choice berradius | belum divalidasi | `Val.segTulipOfficial`: pohon tulip ditulis ulang (pencarian bin linear, Choice dari ukuran sub-pohon), untuk **semua** segmen bila ≤ 2.000 segmen |
| Segmen topologis/metrik: Choice, [SLW], semua radius | belum divalidasi | `Val.segTopoMet`, untuk semua segmen bila ≤ 2.000 segmen |
| Axial RA [Penn] | belum dibandingkan | rumus langsung RA [Penn] = (d_max − TD) ÷ (d_max − d_min) dari kedalaman BFS |

Pada uji otomatis, validator segmen sama dengan mesin aplikasi untuk 2.240 nilai tulip (selisih relatif terbesar 1,2 × 10⁻¹⁵) dan 840 nilai topologis/metrik.

## 8. Batas versi ini

- All-line/fewest-line map, VGA metrik/sudut, dan bangunan bertingkat sudah dibandingkan dengan `depthmapXcli` 0.10.0 dan identik (`VALIDASI_TAHAP_C.md`). Convex map otomatis tidak punya padanan di depthmapX, jadi tidak bisa dibandingkan.
- Radius VGA sudut selain n tidak bisa diuji lewat depthmapXcli.
- Convex map otomatis adalah heuristik.
- VGA metrik/sudut jauh lebih lama daripada VGA biasa; perkiraan waktu ditampilkan sebelum mulai.
- Perbandingan dengan jalur terpendek eksak dilewati untuk lebih dari 6.000 sel atau bila ada pasangan gabung.

## 9. Mengulang pengujian

```bash
npm test                                             # termasuk Uji 1b/1c (VGA cepat) dan validator baru
python3 dev/test/serve.py 8770 1 public &            # server dengan COOP/COEP
python3 dev/test/e2e_all.py http://127.0.0.1:8770/index.html 1 "VGA cepat"
python3 dev/test/e2e_all.py http://127.0.0.1:8770/index.html 1 "Bangunan bertingkat"
python3 dev/test/e2e_all.py http://127.0.0.1:8770/index.html 1 "Convex map"
python3 dev/test/e2e_all.py http://127.0.0.1:8770/index.html 1 "All-line"
python3 dev/test/e2e_all.py http://127.0.0.1:8770/index.html 1 "Validator baru"
sh dev/wasm/build.sh                                 # membangun ulang kernel WASM (perlu clang + wasm-ld)
```

## Rujukan

- Hillier, B. & Hanson, J. (1984). *The Social Logic of Space*. Cambridge University Press.
- Turner, A., Doxa, M., O'Sullivan, D. & Penn, A. (2001). From isovists to visibility graphs: a methodology for the analysis of architectural space. *Environment and Planning B*, 28(1), 103–121.
- Turner, A., Penn, A. & Hillier, B. (2005). An algorithmic definition of the axial map. *Environment and Planning B*, 32(3), 425–444.
- Turner, A. (2007). From axial to road-centre lines: a new representation for space syntax and a new model of route choice for transport network analysis. *Environment and Planning B*, 34(3), 539–555.
- depthmapX (UCL Space Syntax), kode sumber `salalib/vgamodules/` (`vgametric.cpp`, `vgaangular.cpp`, `vgavisualglobal.cpp`), `salalib/axialpolygons.cpp` (all-line map), `salalib/axialminimiser.cpp` (fewest-line map).
