# Validasi independen hasil analisis

> Semangat aplikasi ini: **hasilnya tidak untuk dipercaya begitu saja.** Setiap angka bisa diperiksa ulang oleh siapa pun — dengan kalkulator, Excel, depthmapX, atau dengan membaca kode. Mahasiswa diajak memeriksa dan mengonfirmasi ulang; di situlah iklim akademik dibangun.

Sejak versi 1.10.0, setiap laporan A4 memuat **verifikasi ulang perhitungan** untuk setiap analisis yang dijalankan. Dokumen ini menjelaskan:
- apa yang dihitung ulang;
- bagaimana caranya;
- arti setiap statistik;
- batas-batasnya;
- cara memeriksa ulang sendiri.

## 1. Prinsip

- **Kode terpisah.** Validator ada di [`dev/src/validate.js`](../dev/src/validate.js). Modul ini **tidak memanggil** fungsi analisis aplikasi, antara lain `VisTask`, `VgaTask`, `AxialTask`, `SegTask`, `isoFast`, `castRay`, `dValue`, dan `Geo.Stat.ols`. Rumus ditulis ulang dari pustaka.
- **Algoritma berbeda dan sengaja sederhana.** Validator memakai uji garis pandang langsung, BFS/Dijkstra biasa, pembangunan poligon *brute force*, dan persamaan normal. Aplikasi memakai algoritma yang dioptimalkan, misalnya raster bayangan, BFS bit-paralel, antrean ember, isovist cepat, dan dekomposisi QR. Bila dua cara yang berbeda memberi angka yang sama, kemungkinan keduanya keliru dengan cara yang sama menjadi sangat kecil.
- **Dua jenis pemeriksaan:**
  1. **Verifikasi implementasi:** definisinya sama, kodenya berbeda, jadi hasilnya harus *identik* (selisih hanya pembulatan angka komputer).
  2. **Perbandingan dengan definisi eksak** (ditandai <sup>e</sup> di laporan). Beberapa ukuran depthmapX memakai pendekatan:
     - *choice* dengan satu jalur acak per pasangan;
     - sudut yang dibulatkan ke *bin*;
     - jarak metrik dengan 512 *bin*;
     - setiap segmen dikunjungi sekali.

     Ukuran seperti ini dibandingkan dengan perhitungan matematis eksak. Selisihnya **bukan kesalahan program**, melainkan ukuran besarnya pendekatan.

## 2. Apa yang dihitung ulang

| Analisis | Pemeriksaan struktur | Ukuran yang dihitung ulang | Cara validator |
|---|---|---|---|
| **VGA** | Graf visibilitas: setiap pasangan sel (peta kecil) atau baris penuh sel sampel diuji dengan perpotongan ruas pusat–pusat terhadap setiap dinding | Connectivity, Point First/Second Moment, Visual Node Count, Mean Depth, Integration [HH]/[P-value]/[Tekl], Entropy, Relativised Entropy, Clustering, Control, Controllability | BFS sederhana dari setiap sel sampel; rumus ditulis ulang. Bila graf aplikasi tidak tersimpan (proyek dibuka dari file), validator membangun graf sendiri untuk **semua** pasangan sel |
| **Through Vision (VGA, ≤ 1.500 sel)** | — | Through vision setiap sel (toleransi 0) | Setiap garis pandang ditelusuri ulang dengan kode terpisah (`Val.throughVision`) |
| **Properti isovist (VGA)** | — | Area, Perimeter, Compactness, Max/Min Radial, Occlusivity, Drift Magnitude, Drift Angle | Poligon dibangun ulang dengan sinar *brute force* ke semua ujung dinding dan titik silang dinding (tanpa grid); ukuran dihitung dengan rumus *shoelace*; oklusivitas = panjang tepi yang tidak terletak pada dinding mana pun. Peta > 1.500 dinding: poligon dari metode lengkap aplikasi (bukan metode cepat), ukurannya dengan rumus validator |
| **Isovist titik / jalur isovist** | — | 8 ukuran isovist; untuk jalur, ≤ K bingkai tersebar merata | Sama dengan baris di atas; daftar simpul poligon dilampirkan |
| **Axial** | Graf: setiap pasangan garis diuji dengan jarak terdekat dua ruas ≤ toleransi. Bila *choice* "seperti depthmapX": **kekekalan jumlah choice** | Connectivity, Control, Controllability, Node Count, Mean/Total Depth, RA, RRA, Integration [HH]/[P-value]/[Tekl], Entropy, Relativised Entropy, Harmonic Mean Depth, Intensity (setiap radius), Choice, Choice [Norm] | BFS sederhana; *choice* eksak dihitung dengan **menghitung jalur**: CH(v) = Σ σ<sub>sv</sub>σ<sub>vt</sub>/σ<sub>st</sub> untuk setiap pasangan dengan d(s,v) + d(v,t) = d(s,t). Aplikasi memakai akumulasi Brandes |
| **Segmen** | Sudut belok setiap sambungan dihitung ulang dari koordinat | Tulip: Node Count, Total Depth, Integration, NAIN, NACH (setiap radius). Sudut penuh: Node Count, Mean/Total Depth. Topologis/metrik: Total Nodes, Mean Depth | Dijkstra biasa (antrean biner) pada *state* segmen; aplikasi memakai antrean ember seperti depthmapX |
| **Segmen, algoritma depthmapX ditulis ulang (1.29.0, ≤ 2.000 segmen)** | — | Tulip: semua kolom termasuk Choice berradius dan ukuran berbobot (`… Wgt`). Topologis/metrik: Choice, Choice [SLW], Mean Depth, Mean Depth [SLW], Total Depth, Total Nodes, Total Length untuk setiap radius | `Val.segTulipOfficial` (bin dicari linear, Choice = ukuran sub-pohon) dan `Val.segTopoMet`; **semua** segmen |
| **VGA metrik/sudut (1.29.0)** | — | Metric Mean Shortest-Path Distance/Angle, Straight-Line Distance, Node Count; Angular Mean/Total Depth, Node Count | `Val.vgaPath`: algoritma depthmapX tanpa antrean prioritas (pencarian linear). `Val.vgaMetricExact`: jalur terpendek eksak sebagai pembanding |
| **VGA dengan sambungan antarlantai (1.29.0)** | Pasangan gabung dicatat di laporan | ukuran global VGA | port langsung `VGAVisualGlobal` depthmapX dengan pasangan gabung |
| **Axial RA [Penn] (1.29.0)** | — | RA [Penn] setiap radius | rumus (d_max − TD) ÷ (d_max − d_min) dari kedalaman BFS |
| **All-line / fewest-line map (1.29.0)** | Setiap garis melalui ≥ 2 sudut, tidak menembus dinding, tidak kembar; peta yang dikurangi tetap terhubung | hubungan antargaris | uji perpotongan ruas sederhana |
| **Convex map (1.29.0)** | Semua sel terbagi tepat sekali, setiap ruang terhubung | kecembungan setiap ruang, hubungan antarruang | selubung cembung Jarvis; uji garis pandang pusat–pusat |
| **Uji ulang agen (1.29.0)** | Benih standar = Gate Counts jalan biasa (0 sel berbeda) | reliabilitas belah-dua, Spearman–Brown | dihitung ulang dari hasil ulangan |
| **J-graph** | Jumlah cincin = sisi − ruang + komponen (*union-find* sendiri) | Connectivity, TD, NC, MD, RA, RRA, Integration [HH], Control, kedalaman dari ruang 1 | BFS antarruang |
| **Model regresi (UPM)** | — | β, galat baku, t, R², R² adj., RMSE, prediksi, residual | Persamaan normal β = (XᵀX)⁻¹Xᵀy dengan eliminasi Gauss–Jordan berpivot; aplikasi memakai QR Householder |

### Perbandingan dengan definisi eksak (selisih wajar)

| Ukuran | Pendekatan depthmapX | Pembanding eksak | Selisih yang terukur pada data uji |
|---|---|---|---|
| Choice axial "seperti depthmapX" | satu jalur terpendek acak (RNG pafrand, seed 1) per pasangan | *choice* dengan pembagian semua jalur terpendek | Jumlah total **selalu identik** (Σ CH = Σ(d − 1)). Per garis: R² 0,95 pada peta acak, tetapi hanya 0,22 pada grid contoh UPM yang punya banyak rute setara. Untuk penelitian yang bergantung pada *choice* per garis, pakai mode *choice* **eksak** |
| Choice tulip (segmen) | satu pohon jalur terpendek per akar (seri dipecah menurut bin lalu panjang) | *choice* eksak pada *state* segmen | R² 0,94–0,99 |
| Angular Mean Depth (sudut penuh) | setiap segmen dikunjungi sekali, dari arah yang pertama tercapai | jarak sudut terpendek untuk kedua arah | MAPE ±0,6 %, maks. ±1,2 % |
| Metric Mean Depth (segmen) | jarak diurutkan dengan 512 *bin* panjang | Dijkstra metrik titik tengah ke titik tengah | maks. ±0,01 % |
| Topological Mean Depth | 2 *bin* (0 = garis sama, 1 = ganti garis) | BFS 0–1 eksak | identik |
| Metric Mean Shortest-Path Distance (VGA metrik, 1.29.0) | jalur hanya boleh berbelok di sel dekat dinding | Dijkstra eksak pada graf visibilitas (belok di sel mana pun) | MAPE 0,022–0,04 %, maks. 0,26–0,82 % |

## 3. Statistik ketelitian

Untuk setiap elemen *i* (sel, garis, segmen, bingkai, ruang): *a<sub>i</sub>* = nilai aplikasi, *v<sub>i</sub>* = nilai validator, *e<sub>i</sub>* = *a<sub>i</sub>* − *v<sub>i</sub>*.

| Statistik | Rumus | Arti |
|---|---|---|
| ME (*mean error*) | (1/n) Σ e<sub>i</sub> | bias; + = aplikasi cenderung lebih besar |
| MAE | (1/n) Σ \|e<sub>i</sub>\| | rata-rata besar selisih |
| RMSE | √[(1/n) Σ e<sub>i</sub>²] | seperti MAE, lebih peka terhadap selisih besar |
| Maks \|e\| | max \|e<sub>i</sub>\| (beserta nomor elemennya) | selisih terburuk |
| % selisih | \|e<sub>i</sub>\| / \|v<sub>i</sub>\| × 100 | selisih relatif per elemen |
| MAPE | rata-rata % selisih (v<sub>i</sub> ≠ 0) | selisih relatif rata-rata |
| Regresi | a<sub>i</sub> = a + b·v<sub>i</sub> (OLS) → b, a, R² | sempurna: b = 1, a = 0, R² = 1 |
| % identik | \|e\| ≤ 10⁻⁹·max(1, \|v\|) | selisih pembulatan angka komputer (±15 digit) |
| sesuai | \|e\| ≤ 0,01 % dari \|v\| | — |

Nilai tak terdefinisi (NaN, mis. elemen yang terpencil) di **kedua** sisi dihitung sama. NaN di satu sisi saja dihitung **berbeda**. Bila semua nilai sama (mis. Node Count pada graf yang tersambung penuh), R² tidak terdefinisi dan ditulis "konstan".

**Kesimpulan per ukuran** di laporan:
- <span>identik</span>: semua elemen identik;
- <span>sesuai</span>: semua elemen ≤ 0,01 %;
- *beda — pendekatan depthmapX*: hanya untuk perbandingan <sup>e</sup>;
- **BERBEDA — periksa** (merah): ada elemen yang berbeda pada verifikasi implementasi. Ini tanda masalah; mohon laporkan beserta denahnya.

## 4. Sampel

- **Sampel validasi** (jendela laporan, bawaan 30, maks. 500) = banyaknya elemen yang diperiksa per analisis.
- Elemen diurutkan menurut ukuran utama, lalu diambil pada kuantil (j + ½)/K. Seluruh rentang nilai jadi terwakili, dan sampelnya sama setiap kali laporan dibuat.
- Diperiksa **seluruhnya**:
  - peta dengan elemen ≤ sampel;
  - graf axial ≤ 2.000 garis;
  - peta segmen ≤ max(300, sampel) segmen;
  - semua ruang J-graph;
  - semua parameter dan baris regresi.
- **Pemeriksaan graf VGA** memakai semua pasangan sel bila (sel² × min(dinding, 40)) ≤ 1,5·10⁸; bila lebih besar, baris penuh sel sampel.
- **Batas sampel:** karena sampel dipilih menurut nilai aplikasi, kesalahan pada elemen yang *tidak* tersampel tidak terlihat. Bias sistematis tetap tertangkap. Untuk pemeriksaan penuh pada peta kecil, isi sampel ≥ jumlah elemen.

Uji di browser (`dev/test/e2e_all.py`, skenario *Verifikasi ulang perhitungan*) membuktikan validator menangkap kesalahan:
- satu nilai *Visual Entropy* yang sengaja diubah 1 % ditemukan tepat (nomor sel dan 1,0 %);
- bias +1 % pada semua sel muncul sebagai b = 1,01 dan MAPE 1 %.

## 5. Isi laporan

- **Di setiap bab analisis**, bagian *Verifikasi ulang perhitungan* memuat:
  - metode validator dan aturan sampel;
  - tabel pemeriksaan struktur;
  - tabel statistik per ukuran (verifikasi implementasi, dan bila ada, perbandingan eksak beserta penjelasannya);
  - grafik aplikasi terhadap validator untuk ukuran utama;
  - untuk VGA, axial, dan J-graph: **contoh perhitungan manual** satu elemen. Isinya histogram kedalaman n<sub>d</sub>, lalu langkah k, TD, MD, RA, D<sub>k</sub>, RRA, integrasi, dan entropi dengan angka dimasukkan ke rumus, dibandingkan dengan nilai aplikasi.
- **Bab *Validasi independen***: ringkasan semua analisis, rumus statistik, verifikasi isovist titik, dan cara memeriksa ulang sendiri.
- **Lampiran D**: data per elemen (nomor, x, y, lalu a, v, e untuk setiap ukuran, 9 angka bermakna), contoh pasangan yang berbeda bila ada, dan daftar simpul poligon isovist titik.
- **Tombol *Data validasi (CSV)***: semua angka pembanding. Kolomnya `analisis, ukuran, jenis (implementasi/definisi_eksak), elemen, x, y, nilai_aplikasi, nilai_validator, selisih, persen, sesuai`.

## 6. Cara memeriksa ulang sendiri

1. **Kalkulator.** Pakai tabel *Contoh perhitungan manual*:
   - k = Σ n<sub>d</sub>, TD = Σ d·n<sub>d</sub>, MD = TD/(k − 1), RA = 2(MD − 1)/(k − 2);
   - D<sub>k</sub> = 2{k[log₂((k + 2)/3) − 1] + 1}/[(k − 1)(k − 2)];
   - integrasi = D<sub>k</sub>/RA.
2. **Excel/LibreOffice.** Buka CSV validasi. Untuk menghitung integrasi dari k (A2) dan TD (B2):
   `=2*(A2*(LOG((A2+2)/3;2)-1)+1)/((A2-1)*(A2-2))/(2*(B2/(A2-1)-1)/(A2-2))`
   (Excel berbahasa Inggris memakai koma sebagai pemisah argumen: `LOG((A2+2)/3,2)`.)
3. **depthmapX.**
   - Ekspor denah/garis ke DXF, jalankan analisis dengan pengaturan yang sama (Lampiran C laporan), lalu ekspor tabel atribut.
   - Cocokkan per elemen dengan x, y.
   - Perbandingan resmi yang sudah dilakukan ada di [`KESESUAIAN_DEPTHMAPX.md`](KESESUAIAN_DEPTHMAPX.md).
4. **Kode.** Jalankan `node dev/test/validate.test.js`. Uji ini menjalankan setiap validator terhadap mesin aplikasi pada data acak (sekitar 4,5 juta pasangan garis pandang, ratusan titik isovist termasuk titik yang segaris dinding, peta axial dan segmen acak, J-graph, regresi). `npm test` menjalankan uji ini bersama `algo.test.js`.

## 7. Temuan validator (1.10.0)

Validator menemukan perbedaan pada **64 dari 3.896 sel** denah galeri. Semuanya sel yang titik pusatnya **tepat segaris dengan sebuah dinding**: sel di ambang pintu pada garis dinding luar, atau pada perpanjangan dinding.

Dari sel itu, dinding terlihat tepat "dari samping" (lebar sudutnya nol). depthmapX (`salalib/isovist.cpp`, `intersection_point` untuk garis sejajar) menghentikan sinar di ujung dinding yang terdekat. Akibatnya poligon isovist punya "duri" tipis: kelilingnya bertambah, luasnya tidak.
- **Aplikasi** sudah mengikuti aturan itu.
- **Validator awal** melewati dinding sejajar, sehingga keduanya berbeda.

Setelah validator disamakan dengan definisi depthmapX, muncul satu kasus lagi. Pada dinding yang ujungnya berimpit dengan dinding lain (sudut), aplikasi menentukan "tepi di dinding" hanya dari dinding yang tercatat di simpul, sehingga hasil oklusivitasnya bergantung urutan. Aturannya kini tegas di aplikasi dan validator: **dinding yang garisnya melewati titik pandang bukan bidang dinding yang terlihat**, jadi tepi di sepanjangnya dihitung tersembunyi. Ini sama seperti depthmapX, yang memperlakukan blok selebar nol sebagai celah.
- Pada denah galeri, tidak ada sel yang berubah.
- Pada denah uji bangunan acak, 1 dari 620 titik segaris berubah (0,65 m).

## 8. Batas validasi versi ini

- Sejak 1.29.0, ukuran segmen berbobot, *choice* topologis/metrik, ukuran berradius, Choice berradius tulip, dan RA [Penn] sudah divalidasi (lihat bagian 2). Untuk peta lebih dari 2.000 segmen, validator algoritma depthmapX tidak dijalankan; laporan menyebutkannya.
- **Simulasi agen** bersifat stokastik. Validasinya berupa reprodusibilitas benih standar, reliabilitas ulangan (*Uji ulang*), dan hubungan Gate Counts dengan integrasi visual.
- **All-line/fewest-line map, VGA metrik/sudut, dan bangunan bertingkat** sudah dibandingkan dengan `depthmapXcli` 0.10.0 dan identik (Tahap C, `VALIDASI_TAHAP_C.md`). **Convex map otomatis** tidak punya padanan di depthmapX, jadi hanya diperiksa `Val.convexCheck`.
- **Pengenalan ruang J-graph** (batas ruang dari lebar pintu) adalah langkah pemodelan, bukan perhitungan. Validator memeriksa ukuran graf ruangnya.
- **Kekokohan validator.** Validator sendiri diuji terhadap mesin aplikasi di `dev/test/validate.test.js`. Uji mutasi membuktikan pemeriksaan itu peka terhadap kesalahan (lihat bagian 4).
