# Kesesuaian SintaksRuang dengan depthmapX

Dokumen ini mencatat sejauh mana SintaksRuang (versi 1.3) sama dengan depthmapX resmi. Ada dua sisi yang dicatat:

1. **Angka hasil analisis**: dicocokkan langsung dengan program resmi.
2. **Kelengkapan fitur**: dibandingkan dengan menu depthmapX, tutorial UCL Space Syntax, dan *Depthmap 4 — A Researcher's Handbook* (Turner, 2004).

> **Pembaruan 1.17.0 (Desember 2026): validasi ulang Tahap B.** Semua analisis dibandingkan lagi dengan `depthmapXcli` 0.8.0 dan 0.10.0 pada 6 data uji. Hasil terbaru, termasuk isovist dengan aturan oklusivitas 1.9–1.10 dan perbaikan urutan segmen, ada di [`VALIDASI_TAHAP_B.md`](VALIDASI_TAHAP_B.md). Bila angka di dokumen ini berbeda, yang berlaku adalah VALIDASI_TAHAP_B.

## 1. Cara pengujian

- **Program pembanding:** `depthmapXcli` 0.8.0 (Linux, rilis resmi). Kode sumber pembanding adalah `depthmapX-master` (cabang terbaru).
- **Data uji:**
  - denah galeri contoh (`public/contoh/denah-galeri.dxf`);
  - jaringan jalan contoh, 25 garis axial (`public/contoh/jaringan-jalan-axial.dxf`);
  - jaringan acak 46 garis axial dengan 3 *unlink*, menghasilkan 834 segmen;
  - grid uji kecil untuk Choice.
- **Prosedur:** denah yang sama dianalisis di depthmapXcli dan di SintaksRuang, lalu diekspor ke CSV. Nilainya dibandingkan per sel (VGA, dicocokkan lewat koordinat x,y) atau per garis/segmen (dicocokkan lewat koordinat ujung).
- **Batas "sama":** selisih relatif < 10⁻⁵ (isovist < 10⁻⁴). depthmapX menyimpan atribut sebagai `float` (7 digit), jadi selisih di bawah batas ini hanyalah pembulatan.

## 2. Hasil perbandingan angka

### 2.1 VGA (Visibility Graph Analysis)

| Ukuran | Data uji | Sama |
|---|---|---|
| Sel terisi (*fill*) | galeri, grid 0,5 m | 3.832 dari 3.832 sel, posisi identik |
| Connectivity, Point First Moment, Point Second Moment | 3.832 sel | 100% |
| Visual Integration [HH], [P-value], [Tekl] | 3.832 sel | 100% |
| Visual Mean Depth, Visual Node Count | 3.832 sel | 100% |
| Visual Entropy, Visual Relativised Entropy | 3.832 sel | 100% |
| Visual Clustering Coefficient, Visual Control, Visual Controllability | galeri, grid 1 m, 852 sel | 100% |
| Visual Step Depth | 3.832 sel | 100% |
| Metric Step Shortest-Path Length, Metric Straight-Line Distance | 3.832 sel | 100% |
| Metric Step Shortest-Path Angle | 3.832 sel | 3.821 sel (99,7%) — 11 sel berbeda karena ada dua jalur sama panjang dan urutan pengambilan antrean berbeda |
| Angular Step Depth | 3.832 sel | 100% |

### 2.2 Properti isovist

| Ukuran | Sama persis | Keterangan |
|---|---|---|
| Isovist Area | 3.821 (99,7%) | |
| Isovist Max Radial | 3.831 (99,97%) | |
| Isovist Min Radial | 3.824 (99,8%) | |
| Isovist Drift Magnitude | 3.820 (99,7%) | |
| Isovist Drift Angle | 3.807 (99,3%) | |
| Isovist Perimeter, Compactness | 3.735 (97,5%) | |
| Isovist Occlusivity | 3.729 (97,3%) dengan selisih < 0,1 m | |

Selisih hanya muncul pada sel yang tepat segaris dengan ujung dinding (sinar pandang menyerempet sudut). Pada kasus itu kedua program mengambil keputusan berbeda tentang apakah sinar lolos.

**Alat isovist titik dan animasi isovist (sejak 1.5.0)** memakai fungsi yang sama persis dengan properti isovist per sel di atas (sejak 1.9.0 `isoPrep` + `isoAutoMeasures` di `worker.js`, dipanggil lewat `Geo.isovist`). Uji `dev/test/algo.test.js` memastikan kedelapan ukuran (luas, keliling, kekompakan, radial maks, radial min, oklusivitas, besar dan arah drift) identik dengan selisih < 10⁻¹², dan radial min sama dengan jarak terdekat ke tepi poligon yang dihitung *brute force*. Sebelum 1.5.0, radial min pada alat isovist titik diukur ke simpul poligon (bukan ke tepi), sehingga bisa sedikit lebih besar daripada nilai depthmapX; ini sudah diperbaiki.

### 2.2a Metode isovist cepat (1.9.0) dan validasinya

**Masalah.** Metode lengkap (`isoRefMeasures` = `isoPoly` + `isoMeasures`) mengikuti depthmapX. Untuk setiap titik, 3 sinar ditembakkan ke **setiap** ujung dinding di seluruh peta (sudut a − ε, a, a + ε; ε = 10⁻⁶ rad). Untuk denah bangunan biayanya kecil. Untuk kawasan kota dari OSM dengan puluhan ribu dinding, satu sel butuh ±90 md, sehingga VGA 11.855 sel memakan ±27 menit.

**Metode cepat** (`isoFast` di `worker.js`) menghasilkan poligon yang sama, tetapi melewati ujung dinding yang **pasti** tidak terlihat:

1. **Persiapan sekali per peta** (`isoPrep`):
   - dinding dipecah di setiap titik silang (`isoSplitWalls`), lalu ditambah 4 sisi kotak batas;
   - setiap ujung dinding dicatat di sel grid tempatnya berada.
2. **Penelusuran sel grid** dari sel titik pandang ke luar (*breadth-first*). Sebuah sel dilewati (tidak dibuka) bila ia **pasti tertutup**. Syaratnya:
   - seluruh rentang sudutnya (dari dua sudut pembatas persegi, `isoRectSpan`, diperlebar 3ε) terbagi atas baji-baji;
   - setiap baji dibatasi dua sinar yang sudah ditembakkan dan mengenai **dinding yang sama**;
   - semua titik kena itu lebih dekat daripada titik terdekat sel.

   Dinding lurus di antara dua titik kena menghalangi semua yang lebih jauh dari keduanya, jadi isi sel itu tak terlihat. Hanya sel yang terbuka yang meneruskan penelusuran ke tetangganya.
3. **Di sel yang terbuka**, ujung dinding diuji satu per satu (`hidden`). Ujung dilewati bila ketiga sinarnya (a ± ε) jatuh di dalam baji yang ditutup satu dinding yang sama, dan ujung itu berada di balik dinding tersebut. Ujung lain ditembak seperti metode lengkap.
4. Ukuran (luas, keliling, oklusivitas, radial, drift) dihitung dari poligon dengan fungsi yang sama (`isoPolyMeasures`).

**Mengapa lengkap (tidak ada ujung terlihat yang terlewat).** Daerah terlihat berbentuk bintang: ruas dari titik pandang ke titik terlihat mana pun hanya melewati sel yang memuat titik terlihat. Sel seperti itu tidak pernah memenuhi syarat "pasti tertutup", jadi setiap sel terlihat pasti tercapai oleh penelusuran.

**Validasi.**

| Uji | Hasil |
|---|---|
| Metode cepat vs lengkap, 3 jenis denah acak (bangunan tidak bertumpuk, bangunan bertumpuk ala OSM, aula 200 m berkolom kecil), 120 titik masing-masing, 8 ukuran | selisih relatif maks. ≤ 10⁻¹² |
| Oklusivitas vs panjang tepi tersembunyi sejati (*brute force*: tepi poligon yang tidak terletak pada dinding mana pun) | selisih ≤ 2·10⁻¹² m |
| Analitik: ruang 10 × 10 m dengan kolom 2 × 2 m, titik (2, 5) | luas 70 m², oklusivitas 2·√45 m (selisih ≤ 10⁻⁵, sifat ε) |
| Analitik: dinding bersilang X, titik (5, 1) | luas 30,333 m²; titik silang (5, 5) menjadi sudut poligon |
| Rentang sudut persegi (2 sudut pembatas vs 4 sudut) | 50.000 persegi acak, 0 beda |
| Uji mutasi: aturan "dinding yang sama", "di balik dinding", "lebih dekat daripada sel", dan pemilihan sudut pembatas dirusak satu per satu | setiap mutasi membuat uji gagal |
| Di aplikasi, setiap VGA: 12 sel contoh dihitung ulang dengan metode lengkap | pesan + riwayat proses + tabel *Validasi* di laporan; batas 10⁻⁴ |

**Kecepatan** (Node.js, 1 utas, per sel):

| Peta | Dinding | Metode lengkap | Metode cepat |
|---|---|---|---|
| Kota sintetis 1,8 km, jalan lurus panjang | 54.400 | 88 md | 10 md (9×) |
| Kota sintetis 1 km | 16.456 | 24–26 md | 3,6–4,4 md (6–7×) |
| 1.200 bangunan diputar & bertumpuk | 4.800 | 10,7–11,6 md | 0,8 md (13–15×) |
| Aula 300 m, 3.000 kolom | 12.004 | 27 md | 8,2–8,6 md (3×) |
| Denah galeri | 44 | — | memakai metode lengkap (lebih cepat untuk denah kecil) |

Denah dengan < 2.000 ujung dinding otomatis memakai metode lengkap (`isoAutoMeasures`), karena untuk denah sekecil itu metode lengkap lebih cepat. Hasil keduanya sama.

**Oklusivitas (1.9.0).** depthmapX (`salalib/isovist.cpp`, `Isovist::makeit`) menjumlahkan hanya celah di antara potongan dinding yang terlihat: `dist(prev->endpoint, curr->startpoint)` bila kedua titik tidak berimpit. Tepi di sepanjang dinding masuk keliling, tetapi tidak masuk oklusivitas.

Sebelum 1.9.0, aplikasi ini menghitung semua tepi dengan selisih sudut < 10⁻⁵. Akibatnya, tepi sangat pendek di sepanjang dinding (dari sinar ke ujung dinding yang tersembunyi) ikut terhitung. Kini tepi yang titik tengahnya terletak pada dinding yang dikenai salah satu ujungnya tidak dihitung.

Pada denah galeri, semua sel turun sedikit: rata-rata 2,3 mm, maks. 12,8 mm. Pada peta kota dengan puluhan ribu ujung dinding, tambahan semu itu bisa mencapai meter.

> Perbandingan angka ulang dengan `depthmapXcli` untuk aturan oklusivitas baru sudah dijalankan di Tahap B (1.17.0): lihat [`VALIDASI_TAHAP_B.md`](VALIDASI_TAHAP_B.md) bagian 3 dan 4. Ringkasnya, Isovist Area sama pada 99,5–100 % sel dan pada sel yang berbeda aplikasi cocok dengan ray casting independen; keliling dan oklusivitas berbeda pada 0,01–2,6 % sel karena aturan "duri" selebar nol.

**Titik pandang segaris dengan dinding (1.10.0).** Ini ditemukan oleh validator independen (lihat [`VALIDASI.md`](VALIDASI.md), bagian 7). Dari sel yang pusatnya tepat segaris dengan sebuah dinding, dinding itu terlihat "dari samping".
- **Aturan depthmapX** (`intersection_point` untuk garis sejajar → ujung dinding): sinar berhenti di ujung dinding yang terdekat, sehingga poligon punya "duri" tipis. Aplikasi sudah mengikuti aturan ini; galeri tidak berubah.
- **Tambahan 1.10.0:** dinding yang garisnya melewati titik pandang tidak dihitung sebagai bidang dinding terlihat, jadi tepi di sepanjangnya termasuk oklusivitas, seperti blok selebar nol di depthmapX. Sebelumnya hasilnya bergantung pada dinding mana yang tercatat di sudut. Pada denah uji acak, 1 dari 620 titik segaris berubah (0,65 m).

**Bug yang ditemukan dan diperbaiki (1.9.0).** Pada indeks grid sinar isovist (`buildSegGrid`), batas sel hanya dibatasi di satu sisi. Akibatnya, dinding yang tepat berada di tepi kanan/atas kotak grid tidak terdaftar di sel mana pun, dan sinar ke arah itu menembus dinding tepi. Bug ini ditemukan oleh uji oklusivitas *brute force* (selisih 85–247 m pada denah uji). Uji regresinya ada di `dev/test/algo.test.js`.

### 2.3 Axial

Data uji: jaringan contoh 25 garis (radius n dan 3), serta jaringan acak 46 garis dengan 3 unlink.

| Kolom | Hasil |
|---|---|
| Connectivity, Line Length, Control, Controllability | 100% |
| Choice, Choice [Norm] (radius n dan 3) | 100% — generator acak `pafrand` depthmapX ikut ditiru, sehingga jalur yang dipilih sama |
| Integration [HH], [Tekl], Mean Depth, Node Count, Total Depth | 100% |
| Entropy, Relativised Entropy, Harmonic Mean Depth, Intensity | 100% |
| RA, RRA | 100% |
| Integration [P-value] | Berbeda dari biner 0.8.0 — lihat catatan |
| RA [Penn] | Berbeda dari biner 0.8.0 — lihat catatan |
| Hasil dengan **unlink** | Connectivity dan Control 46/46; kolom lain sama seperti tanpa unlink |

**Catatan tentang biner 0.8.0.** Biner depthmapX 0.8.0 (yang dipakai mahasiswa di Windows) punya dua perilaku yang sudah berubah di kode sumber terbaru:

- **Integration [P-value]** di 0.8.0 berisi angka yang sama persis dengan Integration [HH]. Ini bug. Kode terbaru memakai rumus P-value Hillier & Hanson.
- **RA [Penn]** di 0.8.0 memakai *radius* sebagai kedalaman maksimum, atau *kedalaman terdalam + 1* untuk radius n. Kode terbaru memakai kedalaman terdalam yang benar-benar tercapai.

SintaksRuang secara bawaan mengikuti kode terbaru. Opsi **Samakan dengan depthmapX 0.8.0** di panel Axial meniru kedua perilaku 0.8.0. Dengan opsi itu, P-value dan RA [Penn] cocok 46/46 (jaringan acak) dan 25/25 (jaringan contoh).

### 2.4 Segmen

> **1.17.0:** sebelum versi ini, Choice segmen bisa berbeda dari depthmapX pada Tulip 8/16 bin, analisis topologis, dan peta besar, karena segmen dinomori dari titik awal gambar, bukan dari ujung ber-x terkecil seperti depthmapX. Sesudah perbaikan, semua kolom 100 % identik pada 107, 217, dan 13.312 segmen ([`VALIDASI_TAHAP_B.md`](VALIDASI_TAHAP_B.md) bagian 4.5).

| Analisis | Data uji | Hasil |
|---|---|---|
| Tulip 1024 bin, radius metrik `n,150,300`, Choice | 66 segmen | semua kolom sama |
| Tulip 1024 bin, radius metrik `n,300,600`, Choice, **berbobot Segment Length** | 834 segmen, 3 unlink | semua kolom sama (termasuk `[Segment Length Wgt]` dan `T1024 Total Segment Length`) |
| Tulip 8 bin, radius metrik | 66 segmen | semua kolom sama |
| Tulip 16 bin, radius sudut `n,1,2` | 834 segmen | semua kolom sama |
| Tulip 64 bin, radius langkah `n,3` | 66 segmen | semua kolom sama |
| Tulip 1024 bin, radius langkah `n,4` | 834 segmen | semua kolom sama |
| Sudut penuh (*Full Angular*), radius `n,1,2` | 66 dan 834 segmen | semua kolom sama |
| Topologis | 66 dan 834 segmen | semua kolom sama (Choice, Choice [SLW], Mean Depth, Mean Depth [SLW], Total Depth, Total Nodes, Total Length) |
| Metrik | 66 dan 834 segmen | semua kolom sama |
| Angular Connectivity, Connectivity, Segment Length, Axial Line Ref | semua data | sama |
| Angular Step Depth dan Metric Step Depth segmen dari segmen terpilih | 834 segmen, 3 unlink | 834/834 sama |

**J-graph (sejak 1.7.0)** tidak ada di depthmapX (di sana ruang digambar manual sebagai *convex map*). Rumus integrasinya sama dengan VGA (`integrationHH`, D-value Hillier & Hanson); uji `dev/test/algo.test.js` mencocokkan MD, RA, RRA, integrasi, control, dan tipe ruang dengan hitungan tangan. Pengenalan ruangnya diuji pada denah buatan dengan jawaban yang diketahui. Lihat [J_GRAPH.md](J_GRAPH.md).

**Opsi *Gabungkan potongan jalan segaris* (sejak 1.6.0, khusus sumber *As jalan*).** Tanpa centang, peta segmen dibentuk persis seperti depthmapX (semua angka di atas). Dengan centang, potongan as jalan yang bersambung lurus di titik sambung semu digabung lebih dulu (Douglas–Peucker, simpangan maks. yang dipilih). Ini setara dengan merapikan data di QGIS sebelum dibuka di depthmapX, bukan perubahan rumus. Uji `dev/test/algo.test.js` memastikan:

- jalan yang digabung memberi Total Depth, Node Count, dan Choice yang sama dengan jalan yang digambar sebagai satu garis utuh;
- setiap titik asli berjarak ≤ simpangan maks. dari segmen gabungan;
- persimpangan dan ujung buntu tidak berubah, dan penggabungan kedua kali tidak mengubah apa pun;
- garis yang ikut *unlink* tidak digabung.

Untuk membandingkan sendiri di depthmapX, ekspor DXF: layer `PETA_SEGMEN` berisi garis segmen yang dianalisis.

Hasil ini mencakup:

- pembulatan sudut ke bin (`floor(float(x·B)·0,5)`, dengan B = bins/2 + 1);
- urutan pengambilan antrean;
- aturan penghitungan Choice dari "daun" pohon jalur;
- aturan pemotongan stub 40%;
- efek unlink pada pemotongan dan sambungan segmen.

### 2.5 Simulasi agen

Simulasi memakai aturan *standard* depthmapX, dengan nilai bawaan yang sama:

- laju lepas 0,1 per langkah;
- 5000 langkah;
- umur 1000;
- medan pandang 15 dari 32 bin;
- memilih arah baru tiap 3 langkah;
- belok diagonal bila terhalang.

Karena memakai bilangan acak, Gate Counts tidak bisa identik antar-jalankan. Ini juga berlaku di depthmapX sendiri. Polanya sudah diperiksa secara visual: konsentrasi di koridor tengah dan pintu.

### 2.6 Statistik (model kinerja urban)

depthmapX tidak punya regresi; tutorial UCL memakai JMP. Karena itu, perhitungan statistik SintaksRuang dicocokkan dengan pustaka ilmiah Python:

| Perhitungan | Pembanding | Hasil |
|---|---|---|
| OLS (koefisien, galat baku, t, R², R² adj., RMSE, F) | `numpy.linalg.lstsq` dan rumus baku | selisih ±10⁻¹⁵ |
| Nilai p uji t dan F | `scipy.stats.t.sf`, `scipy.stats.f.sf` | selisih relatif ±10⁻¹³ (juga untuk p sekecil 10⁻²⁸) |
| VIF | regresi tiap X terhadap X lain | sama |
| Natural breaks (Jenks) | pemrograman dinamis Jenks–Fisher | jeda kelas optimal sama; aman untuk nilai kembar (jumlah kelas dibatasi jumlah nilai unik) |

## 3. Kelengkapan fitur dibanding depthmapX

Tanda: ✅ ada dan sudah dicocokkan · 🟡 ada dengan cara berbeda atau sebagian · ❌ belum ada.

### 3.1 Menu File / Map

| Fitur depthmapX | Status | Di SintaksRuang |
|---|---|---|
| New, Open, Save graph | ✅ | Proyek baru, buka/simpan proyek `.srproj.json` |
| Import DXF | ✅ | DXF ASCII termasuk polyline, arc, circle, ellipse, spline, block |
| Import NTF, CAT, MIF/MID, RT1, GML | ❌ | Sebagai gantinya: GeoJSON, TXT/CSV `x1,y1,x2,y2`, dan **Sisipkan peta dari OpenStreetMap** (jalan, bangunan, air) |
| Convert Drawing Map → Axial Map | 🟡 | Peran layer *Axial / As jalan* |
| Convert Active Map → Segment Map (hapus stub %) | ✅ | Panel Segmen; stub opsional, bawaan tidak dicentang seperti depthmapX |
| Export data (teks/MIF) | 🟡 | CSV dan GeoJSON (MIF belum) |
| Export/Copy screen | ✅ | PNG dengan legenda, skala, dan parameter; SVG vektor seluruh peta (sejak 1.11.0) |
| Line layer chooser (tampil/sembunyi layer) | ✅ | Panel layer |
| File properties | ❌ | |

### 3.2 VGA

| Fitur | Status |
|---|---|
| Set Grid, Fill | ✅ |
| Context fill, pencil fill (isi satu sel) | ❌ |
| Make visibility graph | ✅ (otomatis) |
| Analisis global dengan radius | ✅ |
| Analisis lokal | ✅ |
| Properti isovist per sel | ✅ |
| Step depth visual, metrik, sudut | ✅ |
| Analisis metrik penuh (Metric Mean Shortest-Path Distance, Angle, Straight-Line, Penn Distance) | ✅ (sejak 1.29.0, algoritma `VGAMetric`; Penn Distance sejak 1.29.1; identik dengan depthmapXcli 0.10.0, lihat `VALIDASI_TAHAP_C.md`) |
| Analisis sudut penuh | ✅ (sejak 1.29.0, algoritma `VGAAngular`; identik dengan depthmapXcli 0.10.0) |
| *Through vision* | ✅ (sejak 1.28.0, lihat `LEMBAR_PERBANDINGAN.md` bagian 4) |
| Merge titik antar lantai (link VGA) | ✅ (sejak 1.29.0, alat *⇅ Hubungkan lantai*; identik dengan depthmapXcli 0.10.0) |
| Lapisan *gates* dan *push values to layer* | ❌ |
| Boundary graph | ❌ (juga belum selesai di depthmapX) |

### 3.3 Axial

| Fitur | Status |
|---|---|
| Analisis axial dengan radius, Choice, ukuran lokal, RA/RRA/Total Depth | ✅ |
| Analisis axial berbobot (`-xaw`) | ❌ |
| Step depth dari garis | ✅ |
| **Link / Unlink** garis | ✅ — alat *✂ Pilih 2 garis*; unlink ikut ke peta segmen |
| Generate all-line map | ✅ (sejak 1.29.0; identik garis per garis dengan depthmapXcli 0.10.0 pada 8 denah sejak 1.29.1, lihat `VALIDASI_TAHAP_C.md`) |
| Reduce to fewest-line map (subsets/minimal) | ✅ (sejak 1.29.0; identik dengan depthmapXcli 0.10.0 sejak 1.29.1) |

### 3.4 Segmen

| Fitur | Status |
|---|---|
| Tulip analysis 4–1024 bin, radius langkah/metrik/sudut, Choice | ✅ |
| Ukuran berbobot (*Include weighted measures*, *Weight by*) | ✅ |
| Full angular (*Slower*) | ✅ |
| Analisis topologis dan metrik | ✅ |
| Angular, topological, metric step depth | ✅ |
| Route weight, dua kolom bobot (fitur eksperimen) | ❌ |
| NAIN, NACH | ✅ dibuat otomatis |

### 3.5 Menu Attributes

| Fitur | Status |
|---|---|
| Add Column, Rename Column, Remove Column | ✅ |
| Edit Column dengan rumus | 🟡 — rumus satu baris: `value("…")`, + − * / % ^, log (basis 10), ln, sqrt, exp, abs, trigonometri, floor/ceil/round, min/max/pow, perbandingan, and/or/not, `ifelse()`. Skrip SalaScript multi-baris (loop, `connections()`) belum didukung. |
| Select by Query | ✅ |
| Update Column / Push Values | 🟡 — *Hitungan → per jam*, impor tabel CSV (Gate_ID/Ref/koordinat), *Isi nilai untuk terpilih*, dan rumus kolom sudah ada; salin nilai antar peta (*push values*) belum |

### 3.6 View dan lainnya

| Fitur | Status |
|---|---|
| Skema warna, rentang manual, balik warna, abu-abu | ✅ (ditambah kelas interval sama dan kuantil) |
| Legenda, statistik, scatter plot dan R² (intelligibility) | ✅ |
| Tampilan 3D / agen 3D | ❌ |
| Agen: aturan standard dan Gate Counts | ✅ |
| Agen: mode pandang lain, jejak agen, lepas dari titik tertentu | 🟡 lepas dari sel terpilih ada; mode lain dan jejak belum |
| Agen: ulangan berkali-kali dengan rata-rata dan sebaran | ➕ tambahan SintaksRuang (1.29.0): Gate Counts Mean/SD/CV dan reliabilitas belah-dua |
| Plug-in, SDK, scripting | ❌ |

### 3.7 Tambahan di luar depthmapX (untuk pendidikan)

| Fitur | Keterangan |
|---|---|
| Model kinerja urban (UPM) 10 tahap | Panel 6: SOP tutorial UCL, tanda ✔ otomatis, pemandu, contoh latihan |
| Model regresi ala JMP | Fit Y by X, Fit Model, transformasi ln(x+2)/ln(x+1)/log10/√x, VIF, pemeriksaan SOP, simpan/terapkan model |
| Gate pengamatan pada peta segmen | `Gate_ID`, lembar pengamatan cetak, templat CSV |
| Tabel data | ketik/tempel dari Excel, impor CSV, per jam |
| Tampilan | Natural breaks (Jenks), label nilai, sembunyikan tanpa nilai, dua peta berdampingan |
| Peta OpenStreetMap | sisipkan jalan/bangunan, peta latar, stasiun/halte OSM |
| Convex map otomatis (1.29.0) | heuristik "paling sedikit dan paling gemuk" untuk J-graph dan lembar perbandingan (depthmapX hanya menyediakan gambar convex tangan) |
| Validator independen | setiap analisis dihitung ulang oleh kode terpisah di laporan (`VALIDASI.md`) |
| Alat bantu belajar | tombol (i) di setiap bagian, sorotan oranye langkah berikutnya, tooltip, tiga tur pemandu. Lihat [PANDUAN_BELAJAR.md](PANDUAN_BELAJAR.md) |

## 4. Langkah tutorial UCL yang bisa diikuti

Seluruh langkah kedua tutorial UCL ("Urban spatial analysis" dan "Building spatial analysis") bisa diikuti di SintaksRuang. Lihat [TUTORIAL_UCL.md](TUTORIAL_UCL.md) untuk pemetaan langkah demi langkah. Kesepuluh bagian tutorial *Urban Performance Model* dipetakan di [SOP_UPM.md](SOP_UPM.md).

## 5. Mengulang pengujian

Skrip uji unit ada di `dev/test/algo.test.js` (`npm test`). Untuk mengulang perbandingan dengan program resmi:

1. Jalankan `depthmapXcli` pada denah yang sama.
2. Ekspor CSV dengan `-em pointmap-data-csv` (VGA) atau `-em shapegraph-map-csv` (axial/segmen).
3. Bandingkan kolom-kolomnya dengan CSV hasil ekspor SintaksRuang.

Contoh perintah resmi yang dipakai:

```bash
depthmapXcli -m IMPORT -f jalan.dxf -o jalan.graph
depthmapXcli -m MAPCONVERT -f jalan.graph -o ax.graph -co axial -con ax
depthmapXcli -m LINK -f ax.graph -o axu.graph -lmt shapegraphs -lm unlink -lt refs -lnk "3,20"
depthmapXcli -m AXIAL -f axu.graph -o axa.graph -xa n,3 -xac -xal -xar
depthmapXcli -m MAPCONVERT -f axu.graph -o seg.graph -co segment -con seg -crsl 40
depthmapXcli -m SEGMENT -f seg.graph -o t.graph -st tulip -stb 1024 -srt metric -sr n,400,800 -sic
depthmapXcli -m SEGMENT -f seg.graph -o a.graph -st angular -sr n,1,2
depthmapXcli -m SEGMENT -f seg.graph -o m.graph -st metric -sr n
depthmapXcli -m EXPORT -f t.graph -o t.csv -em shapegraph-map-csv
```
