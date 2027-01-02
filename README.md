# SintaksRuang — analisis space syntax di browser

Aplikasi web untuk analisis **space syntax** yang mengikuti algoritma depthmapX (UCL). Hasil VGA, axial, dan segmen telah dicocokkan angka demi angka dengan `depthmapXcli` resmi (lihat *Kesesuaian dengan depthmapX*). Aplikasi ini dibuat untuk **pendidikan** mahasiswa arsitektur, perencanaan kota, dan desain interior:

- setiap tahap analisis dipandu dengan tombol **(i)**, **sorotan oranye** pada langkah berikutnya, tooltip, dan tur pemandu;
- tutorial **Urban Performance Model** UCL, termasuk regresi ala JMP, bisa dikerjakan seluruhnya di dalam aplikasi;
- semua hasil bisa disusun menjadi **laporan A4** (rumus, algoritma, peta, scatter plot, data, validasi, pembahasan metode, kesimpulan) untuk karya tulis ilmiah;
- antarmuka tersedia dalam **Bahasa Indonesia** (utama) dan **English**;
- pemula dimulai dengan pertanyaan **"Mau menganalisis apa?"** — aplikasi menjelaskan gambar yang dibutuhkan, lalu menandai setiap langkah.
- aplikasi dibuka dengan **halaman depan** (ringkasan fitur, bukti validasi, cara kerja, tanya-jawab) dan kartu **Mulai analisis**: buka DXF, sisipkan peta OpenStreetMap, atau coba contoh.

Fitur aplikasi ini dikembangkan, disesuaikan, dan ditambah oleh **wbputra** berdasarkan pengalaman menggunakan depthmapX, untuk memudahkan mahasiswa di laboratorium komputasi belajar dasar-dasar space syntax. Aplikasi ini ditujukan untuk **pendidikan, penelitian, dan pengabdian kepada masyarakat**.

Semua perhitungan berjalan **di komputer pengguna** (JavaScript + Web Worker). Tidak perlu instalasi, tidak perlu server, dan file denah tidak diunggah ke mana pun.

## Fitur

| Modul | Isi |
|---|---|
| **Halaman depan** | Sejak 1.30.0, aplikasi dibuka dengan halaman depan bergaya keluarga aplikasi iClass (seperti ujian.iclass.id): ringkasan fitur, kartu **Mulai analisis** (DXF, peta OpenStreetMap, contoh denah, contoh jalan), animasi **Presentasi 3D** berputar pusat kota Bandung (sejak 1.31.0, lihat `docs/landing/PRESENTASI_3D_BANDUNG.md`), bukti validasi, cara kerja untuk mahasiswa dan dosen, dan tanya-jawab. Tampil sekali per tab; muat ulang langsung ke aplikasi. Bisa dilewati dengan *Lain kali langsung buka aplikasi* atau alamat berakhiran `#app`. Dibuka lagi lewat logo SintaksRuang di kiri atas atau *Bantuan → Halaman depan SintaksRuang* |
| **Mulai di sini** | Layar sambutan bertanya *Mau menganalisis apa?* (VGA, isovist, axial, segmen, UPM). Setelah dipilih, aplikasi menjelaskan **gambar yang dibutuhkan** (dengan gambar contoh dan cara menyiapkan DXF) dan menawarkan tindakan: buka DXF, pakai contoh, ambil dari OpenStreetMap, atau gambar sendiri. Jalan lain: *Saya sudah punya gambar DXF* → setelah dibuka, aplikasi menandai analisis yang cocok (✔/✖). Kartu **Tujuan Anda** di panel kiri menampilkan daftar langkah (✔ selesai, ▶ sekarang) dengan tombol *Tunjukkan*; sorotan oranye mengikuti tujuan. Setiap panel punya baris **Untuk apa?** berbahasa sederhana |
| **Baris menu** | File, Edit, Tampilan, Peta, Atribut, Alat, Analisis, Laporan, Bantuan berisi semua fitur, lengkap dengan submenu, tanda centang, pintasan papan ketik (F10 + tombol panah), proyek baru, tambah layer dari file, pilih semua, dan sembunyikan panel |
| **Impor** | DXF ASCII (LINE, LWPOLYLINE/POLYLINE + bulge, ARC, CIRCLE, ELLIPSE, SPLINE perkiraan, BLOCK/INSERT bersarang), GeoJSON (lintang/bujur diproyeksikan otomatis ke meter), TXT/CSV `x1,y1,x2,y2` |
| **Peta OSM** | *Sisipkan peta dari OpenStreetMap*: cari tempat (Nominatim), ketik koordinat, atau klik peta untuk menentukan titik pusat; atur lebar area (kotak L × L m, maks. 2.000 m, seperti cad.iclass.id); lalu jalan (utama, lokal, pejalan kaki), bangunan, air, rel, dan taman diunduh lewat Overpass API sebagai layer dalam meter. Ada enam server dengan pindah server otomatis, pemecahan petak, dan cadangan API OSM, sehingga unduhan tetap jalan saat satu server sibuk. Setiap layer langsung diberi peran otomatis. Ada juga **peta latar OSM** di kanvas yang ikut di ekspor PNG, dengan atribusi |
| **Layer** | Peran tiap layer: *Dinding*, *Axial / As jalan*, atau *Abaikan*. Skala mm/cm → meter. Alat gambar dinding & garis axial, hapus, dan *undo* |
| **VGA** | Grid, isi ruang (*flood fill*, aturan sama dengan depthmapX), graf visibilitas; Connectivity, Point First/Second Moment, Visual Integration [HH] / [P-value] / [Tekl], Visual Mean Depth, Node Count, Entropy, Relativised Entropy (radius n atau langkah), Visual Clustering Coefficient, Control, Controllability; properti isovist eksak (Area, Perimeter, Compactness, Occlusivity, Drift Angle/Magnitude, Max/Min Radial); Visual, Metric, dan Angular Step Depth; Through Vision; **VGA metrik** (Metric Mean Shortest-Path Distance/Angle, Straight-Line Distance) dan **VGA sudut** (Angular Mean/Total Depth) dengan radius; **bangunan bertingkat** (*⇅ Hubungkan lantai*, sama dengan *merge points* depthmapX). Peta besar dihitung lebih cepat (dinding tersembunyi dilewati, WebAssembly SIMD) dengan hasil identik. Lihat [`docs/VGA_LANJUT_DAN_GARIS_OTOMATIS.md`](docs/VGA_LANJUT_DAN_GARIS_OTOMATIS.md) |
| **Isovist** | Isovist eksak dari titik mana pun: luas, keliling, kekompakan, oklusivitas, radial, drift — identik dengan properti isovist per sel VGA |
| **Animasi isovist** | Titik awal → titik-titik jelajah (tanpa batas) → titik akhir; putar animasi (10 bingkai/detik, kecepatan berjalan 0,7/1,4/3 m/dtk), penggeser bingkai, grafik luas isovist sepanjang jalur, penanda ruas yang menembus dinding. **Simpan GIF** (256 warna median cut, LZW, maks. 400 bingkai / ±160 juta piksel / 48 MB agar browser tidak macet; jalur panjang otomatis diambil setiap beberapa bingkai) dan **data CSV** setiap bingkai (kolom sama dengan isovist VGA). Jalur yang sudah jadi bisa **diubah langsung di peta**: seret titik, klik ganda pada garis untuk menyisipkan titik, klik kanan untuk menghapus, urungkan, dan **🔧 Perbaiki otomatis** (ruas yang menembus dinding dibelokkan lewat pintu dengan A* pada isian grid VGA; titik di dalam dinding/kolom dipindah ke ruang). Ikut disimpan di proyek dan masuk laporan A4. Lihat [`docs/ANIMASI_ISOVIST.md`](docs/ANIMASI_ISOVIST.md) |
| **Axial** | Connectivity, Line Length, Control, Controllability, Integration [HH] / [P-value] / [Tekl], Mean Depth, Node Count, Entropy, Relativised Entropy, Harmonic Mean Depth, Intensity, Choice & Choice [Norm], serta (opsional) RA, RRA, Total Depth, RA [Penn] untuk banyak radius (mis. `n,3`); Choice mode *seperti depthmapX* atau *eksak*; **link/unlink** garis (alat *Join* depthmapX); opsi *Samakan dengan depthmapX 0.8.0*; Intelligibility (R²); Step Depth; **garis axial otomatis**: all-line map dan fewest-line map (subsets/minimal) dari sudut dinding, seperti depthmapX |
| **Segmen** | Peta segmen dari garis axial (pecah di perpotongan, hapus stub opsional, unlink ikut berlaku) atau dari as jalan. Untuk as jalan (OSM) ada opsi **Gabungkan potongan jalan segaris**: potongan yang bersambung lurus tanpa persimpangan digabung (titik sambung semu + Douglas–Peucker, simpangan maks. 1 m), sehingga satu jalan lurus = satu segmen. Empat analisis seperti dialog depthmapX: **Tulip** (4–1024 bin; radius metrik, langkah, atau sudut; Choice; ukuran berbobot), **Sudut penuh** (Angular Mean Depth/Node Count/Total Depth), **Topologis**, dan **Metrik** (Choice, Mean Depth, [SLW]); NAIN & NACH; Angular, Topological, dan Metric Step Depth (*Jarak jalan dari pilihan*, nama kolom sendiri, mis. `PT_metric_step_depth`) |
| **Atribut** | Seperti menu *Attributes* depthmapX: tambah kolom, edit kolom dengan rumus (`value("Kolom")`, log, ln, sqrt, dll.), ganti nama, hapus, dan **pilih dengan kueri**; kolom tetap ada saat analisis dijalankan ulang |
| **Model kinerja urban (UPM)** | Kesepuluh tahap tutorial UCL *Urban Performance Model* dengan SOP, tombol aksi, tanda ✔ otomatis, pemandu, dan **contoh latihan** berisi data tiruan. *Terapkan pengaturan SOP* (Tulip 1024, radius 400–10000,n), titik penarik dari CSV/GeoJSON/OSM, desain usulan. Lihat [`docs/SOP_UPM.md`](docs/SOP_UPM.md) |
| **Model regresi (ala JMP)** | *Fit Y by X* dan *Fit Model* (OLS); transformasi ln(x+2)/ln(x+1)/log10/√x; *Summary of Fit*, *Analysis of Variance*, *Parameter Estimates* (t, p, VIF); plot *Actual by Predicted*; rumus prediksi; pemeriksaan SOP otomatis (|t| > 2, p < 0,01, R² ≥ 0,5, VIF < 5); simpan kolom prediksi/residual; simpan model dan terapkan ke desain usulan |
| **Gate & data** | Gate pengamatan pada segmen (`Gate_ID`), lembar pengamatan cetak, templat CSV; **tabel data** (ketik/tempel dari Excel, *Hitungan → per jam*); **impor CSV** lewat Gate_ID, Ref, x/y, atau lat/lon; ekspor tabel pedmov |
| **Agen** | Simulasi agen aturan *standard* depthmapX (laju lepas 0,1; 5000 langkah; umur 1000; medan pandang 15 bin; belok tiap 3 langkah) dengan animasi; menghasilkan *Gate Counts*. **Uji ulang**: simulasi diulang berkali-kali → Gate Counts Mean/SD/CV dan reliabilitas belah-dua |
| **Tampilan** | Skema warna (spektral ala depthmap, Axmanesque, Viridis, dll.), kelas kontinu, interval sama, kuantil, atau **natural breaks (Jenks)**, rentang manual, legenda, statistik, **label nilai**, **sembunyikan tanpa nilai**, **dua peta berdampingan**, scatter plot + R² |
| **J-graph** | Dari hasil VGA: ruang dikenali otomatis dari isian grid (bukaan ≤ *lebar pintu maks.* = batas ruang), bisa dikoreksi dengan *Gabungkan dua ruang*, atau dibagi otomatis menjadi **ruang cembung** (*◇ Ruang konveks*, convex map "paling sedikit dan paling gemuk"). Pengguna memilih **ruang nomor 1** (klik di peta), lalu aplikasi menghitung kedalaman, MD, RA, RRA, Integration [HH], Control, tipe ruang a/b/c/d, dan cincin (Hillier & Hanson 1984; Hillier 1996). Hasilnya: gambar J-graph (PNG/SVG), peta *J-graph Depth*, CSV, korelasi dengan Visual Integration per ruang, dan bab laporan A4. Lihat [`docs/J_GRAPH.md`](docs/J_GRAPH.md) |
| **Saran setelah VGA** | Setelah VGA selesai, panel 2 menyarankan isovist titik, animasi isovist pergerakan, dan J-graph (juga sebagai langkah opsional di kartu *Tujuan Anda*) |
| **Layer analisis** | Kartu di panel kanan, seperti panel *Index* depthmapX. Setiap hasil (peta VGA, axial, segmen, isovist titik, jalur isovist) tampil sebagai layer: centang = tampilkan, hilangkan centang = sembunyikan (hasil tetap tersimpan), × = hapus hasil itu saja tanpa menghapus gambar denah/OSM. Alur: matikan layer analisis sebelumnya → pilih analisis berikutnya → jalankan |
| **Belajar** | **Tooltip dua tingkat**: kalimat sederhana untuk pemula + contoh, lalu istilah teknis/padanan depthmapX di baris kecil. Tombol **(i)** di setiap bagian fitur (panel, kontrol, kartu tahap, setiap nama kolom, tabel hasil regresi), termasuk arti **n, R1, R2, R3, R800 metric, R1.00**; **sorotan oranye** pada tombol/perintah berikutnya dan nomor tahap berikutnya (tahap selesai = ✔); tooltip dengan padanan depthmapX/JMP; tiga tur pemandu (kota, bangunan, UPM). Lihat [`docs/PANDUAN_BELAJAR.md`](docs/PANDUAN_BELAJAR.md) |
| **Ekspor** | PNG (dengan legenda, skala & **parameter analisis**), **SVG vektor** seluruh peta, CSV atribut (dengan baris `#` parameter, atau tabel saja), **scatter plot PNG/SVG/CSV** (R², persamaan regresi), GeoJSON (untuk QGIS), DXF garis, simpan/buka proyek (`.srproj.json`, termasuk riwayat pengaturan analisis). Lihat [`docs/EKSPOR.md`](docs/EKSPOR.md) |
| **Laporan A4** | *Laporan → Cetak laporan (A4)*: pratinjau A4 yang bisa diedit, dicetak/disimpan PDF, atau diunduh HTML, dalam Bahasa Indonesia atau Inggris. Isinya untuk setiap analisis: pengaturan, rumus bernomor, algoritma, peta heatmap/axial/segmen, scatter plot, statistik, data hasil, **validasi** (intelligibility, synergy, data pengamatan per radius, efek tepi, kesesuaian depthmapX; untuk regresi: LOOCV/PRESS, Jarque–Bera, Breusch–Pagan, jarak Cook, VIF), **pembahasan metode** siap pakai untuk artikel, **kesimpulan**, daftar pustaka, dan lampiran. Kartu **Kesimpulan** otomatis di panel kanan. Lihat [`docs/LAPORAN.md`](docs/LAPORAN.md) |
| **Validasi dengan depthmapX** | *Bantuan → Validasi dengan depthmapX*: tabel selisih per kolom terhadap depthmapXcli 0.8.0/0.10.0 pada 6 data uji, penyebab setiap selisih, toleransi, **uji ulang langsung di browser** terhadap file ekspor asli depthmapXcli, dan perbandingan dengan CSV depthmapX Anda. Sejak 1.29.1 ada tiga uji Tahap C (VGA metrik/sudut, dua lantai dengan tangga digabung, all-line → fewest-line). Lihat [`docs/VALIDASI_TAHAP_B.md`](docs/VALIDASI_TAHAP_B.md) dan [`docs/VALIDASI_TAHAP_C.md`](docs/VALIDASI_TAHAP_C.md) |
| **Validasi independen** | Setiap laporan memuat **verifikasi ulang perhitungan**. Setiap ukuran dihitung ulang oleh validator terpisah (`dev/src/validate.js`) dengan algoritma sederhana: uji garis pandang langsung, BFS/Dijkstra biasa, isovist *brute force*, persamaan normal. Hasilnya dibandingkan per elemen dengan % identik, ME, MAE, RMSE, MAPE, regresi (b, a, R²), contoh perhitungan manual, Lampiran D (data per elemen), dan unduhan CSV. Ukuran yang di depthmapX memakai pendekatan dibandingkan juga dengan definisi eksak. Hasil aplikasi tidak untuk dipercaya begitu saja — lihat [`docs/VALIDASI.md`](docs/VALIDASI.md) |
| **Bahasa** | Tombol **ID \| EN** di kanan atas (juga *Tampilan → Bahasa antarmuka*). Semua teks antarmuka diterjemahkan dan bisa diganti kapan saja tanpa memuat ulang; pilihan diingat browser. Bahasa utama: Bahasa Indonesia |
| **Pembaruan** | Bila versi baru sudah dipasang di server, muncul pop-up *Pembaruan tersedia* dengan catatan rilis dan tombol **Refresh**; bisa juga diperiksa lewat *Bantuan → Periksa pembaruan* |

## Mencoba di komputer sendiri

Klik dua kali `public/index.html` untuk membukanya di Chrome, Edge, Firefox, atau Safari versi terbaru. Aplikasi ini satu file dan bisa dipakai tanpa koneksi. Internet hanya diperlukan untuk fitur OpenStreetMap (sisipkan peta, peta latar, stasiun/halte).

File contoh tersedia di folder `public/contoh/`. Contoh yang sama juga bisa dibuka dari menu **Contoh** di aplikasi.

## Struktur folder

```
public/             ← SEMUA yang di-deploy ke Cloudflare ada di sini
  index.html        ← aplikasi lengkap (satu file)
  404.html          ← halaman "tidak ditemukan"
  _headers          ← header HTTP: memori bersama antar-worker, aturan cache halaman & version.json
  version.json      ← versi & nomor build (dibuat build.js) untuk notifikasi pembaruan
  contoh/           ← file DXF contoh untuk latihan mahasiswa
docs/               ← panduan (ekspor & cara mengutip, SOP UPM, panduan belajar, laporan A4, validasi independen, J-graph, animasi isovist, tutorial UCL, peta OSM, kesesuaian depthmapX, cakupan tutorial)
wrangler.jsonc      ← konfigurasi Cloudflare Workers (Worker: sintaksruang, domain: sintaksruang.iclass.id)
package.json        ← skrip npm: build, test, i18n:extract, i18n:todo, dev, deploy
README.md, CHANGELOG.md, LICENSE (GPL-3.0), .gitignore
dev/                ← kode sumber, skrip build, dan uji (tidak di-deploy)
  src/              ← worker.js (mesin analisis), geom.js (DXF/geometri/statistik/GIF), validate.js (validator independen), app0–app19 (UI; app19 = ekspor untuk publikasi), style.css, index.html (templat)
  i18n/             ← kamus bahasa Inggris (en.tsv) dan alatnya; lihat dev/i18n/README.md
  wasm/             ← kernel VGA WebAssembly SIMD: vgakernel.c (sumber), build.sh (clang + wasm-ld), vgakernel*.wasm (hasil, disisipkan build.js)
  build.js          ← menggabungkan dev/src + kamus menjadi public/index.html, menulis public/version.json
  gen_samples.js    ← membuat file contoh DXF
  test/algo.test.js ← uji rumus (bandingkan dengan perhitungan brute-force & manual)
  test/validate.test.js ← uji validator independen terhadap mesin aplikasi (data acak + uji mutasi)
  test/netcheck.test.js ← uji pemeriksa & perapian jaringan garis (celah, jembatan, kelompok) vs validator brute force
  test/e2e_all.py   ← uji ujung ke ujung semua fitur di browser (Playwright)
  test/serve.py     ← server lokal untuk uji, dengan header COOP/COEP
```

Modul antarmuka di `dev/src/`:

| File | Isi |
|---|---|
| `app0_i18n.js` | bahasa antarmuka ID/EN (penerjemah, tombol ID \| EN) |
| `app1_core.js` | status aplikasi, layer, pesan, riwayat analisis |
| `app2_view.js` | kanvas, warna, legenda, peta berdampingan |
| `app3_analysis.js` | VGA, axial, segmen, step depth, agen |
| `app4_ui.js` | panel, ekspor, proyek, bantuan |
| `app5_menu.js` | baris menu |
| `app6_attr.js` | link/unlink, kolom dan rumus |
| `app7_osm.js` | OpenStreetMap |
| `app8_model.js` | model regresi |
| `app9_data.js` | gate, tabel data, impor CSV/titik |
| `app10_guide.js` | tooltip, 10 tahap UPM, tur pemandu |
| `app11_info.js` | penjelasan (i) dan sorotan oranye |
| `app12_report.js` | laporan A4, validasi, kesimpulan otomatis |
| `app13_update.js` | notifikasi pembaruan + Refresh |
| `app14_isoanim.js` | animasi isovist sepanjang jalur, GIF, CSV |
| `app15_start.js` | *Mulai di sini*, kartu tujuan, dialog Tentang, info perangkat |
| `app16_anlayers.js` | kartu Layer analisis (tampil, sembunyi, hapus) |
| `app17_jgraph.js` | J-graph dari VGA, saran langkah setelah VGA |
| `validate.js` | validator independen (murni, tanpa DOM; juga dipakai uji Node) |
| `app18_validate.js` | verifikasi ulang di laporan: menjalankan validator, tabel statistik, contoh hitung manual, Lampiran D, CSV |
| `app19_export.js` | ekspor untuk publikasi: baris parameter analisis (CSV/PNG/SVG), SVG peta, ekspor scatter plot PNG/SVG/CSV |
| `netcheck.js` | pemeriksa & perapian topologi jaringan garis (`Geo.netCheck`, `Geo.netRepair`; murni, digabung setelah `geom.js` saat build) |
| `app20_netcheck.js` | panel *Periksa & rapikan jaringan*, penanda di peta, pemeriksaan sebelum analisis, bab laporan *Kesiapan data jaringan* |
| `app21_sirkulasi.js` | peta latar satelit (Esri World Imagery) dan alat *Gambar garis sirkulasi* (gang, jalan setapak) yang menempel ke jaringan; kolom `Added Line` (lihat `docs/PETA_SATELIT_SIRKULASI.md`) |
| `app23_lokasi.js` | koordinat lokasi penelitian di laporan: derajat, DMS, UTM, batas area, peta lokasi; isian manual untuk denah tanpa koordinat |
| `app24_explain.js` | *Jelaskan nilai ini*: cincin kedalaman, hitungan langkah demi langkah, dan cek terhadap nilai peta untuk satu sel/garis/segmen (lihat `docs/JELASKAN_NILAI.md`) |
| `app25_autosave.js` | simpan otomatis proyek di browser (IndexedDB) dan tawaran memulihkan |
| `app26_validasi.js`, `validasi_data.js` | Bantuan → Validasi dengan depthmapX: tabel selisih, penyebab, toleransi, uji ulang di browser, CSV depthmapX pengguna |
| `app27_dxfdasar.js` | ekspor *Gambar dasar untuk depthmapX*: ZIP berisi DXF terpisah (VGA, axial, segmen), unlink/link, BACA_SAYA (lihat `docs/EKSPOR.md` 1a) |
| `app22_log.js` | *Log aplikasi*: riwayat perintah, durasi HH:MM:SS, jeda layar, ekspor CSV/JSON, lampiran laporan (lihat `docs/LOG_APLIKASI.md`) |
| `app33_banding.js`, `app34_proses.js` | *Lembar perbandingan denah* dan *Dari denah ke J-graph* (lihat `docs/LEMBAR_PERBANDINGAN.md`) |
| `app32_presentasi.js`, `present3d.js` | *Presentasi 3D*: potongan berlapis dari hasil analisis, elevasi, nama jalan, ekspor PNG (lihat `docs/PRESENTASI_3D.md`) |
| `app31_benchmark.js` | *Benchmark durasi*: ulangan analisis, median dan kuartil, ekspor CSV (lihat `docs/BENCHMARK.md`) |
| `app35_vgaplus.js` | VGA metrik/sudut (`VGAMetric`/`VGAAngular`), *Hubungkan lantai* (pasangan gabung), step depth metrik/sudut, teks metode laporan |
| `allline.js`, `app36_allline.js` | all-line map dan fewest-line map (`Geo.allLineMap`, `Geo.fewestLineMaps`; murni, digabung setelah `geom.js`), panel dan validasi |
| `app37_agenrep.js` | *Uji ulang* simulasi agen: rata-rata, SD, CV, reliabilitas belah-dua, reprodusibilitas benih |

## Mengunggah ke GitHub

**Lewat situs GitHub (tanpa perintah):**
1. Buka github.com, klik **New repository**, beri nama (mis. `sintaksruang`), lalu pilih *Public*.
2. Di repo baru, klik **Add file → Upload files**, lalu seret **seluruh isi** folder ini: folder `public`, `dev`, dan `docs`, serta `wrangler.jsonc`, `package.json`, `README.md`, `CHANGELOG.md`, `LICENSE`. Klik **Commit changes**. File `.gitignore` tersembunyi di beberapa sistem; bila tidak ikut terunggah, tidak apa-apa, karena hanya dipakai saat bekerja dengan git di terminal.

**Lewat terminal:**
```bash
cd sintaksruang
git init
git add .
git commit -m "SintaksRuang versi awal"
git branch -M main
git remote add origin https://github.com/NAMA-ANDA/sintaksruang.git
git push -u origin main
```

## Deploy ke Cloudflare Workers (dengan Wrangler)

Repo ini sudah berisi `wrangler.jsonc` untuk Worker bernama **`sintaksruang`** dengan domain **`sintaksruang.iclass.id`**. Worker ini berisi file statis saja, tanpa skrip server. Deploy akan mengganti isi Worker (misalnya template "Hello world") dengan aplikasi ini.

### Cara A — otomatis dari GitHub (disarankan)

1. Di dasbor Cloudflare, buka **Workers & Pages**, lalu pilih Worker **sintaksruang**.
2. Buka **Settings → Build**, klik **Connect** pada *Git repository*, lalu pilih repo GitHub ini dan branch `main`.
3. Isi pengaturan build berikut:
   - **Build command:** *(kosongkan)*. `public/index.html` sudah jadi di repo.
   - **Deploy command:** `npx wrangler deploy`
   - **Root directory:** `/`. Bila file-file ini berada di dalam subfolder repo, isi nama subfolder tersebut.
4. Simpan, lalu jalankan build (atau push perubahan apa saja ke `main`). Setelah itu, setiap `git push` otomatis memperbarui situs.

Nama di `wrangler.jsonc` harus sama persis dengan nama Worker di dasbor. Bila berbeda, build Cloudflare akan gagal.

### Cara B — dari komputer sendiri (terminal)

Butuh Node.js versi 20 atau lebih baru.

```bash
cd sintaksruang
npm install            # memasang wrangler
npx wrangler login     # login ke akun Cloudflare (sekali saja)
npm run dev            # opsional: uji lokal di http://localhost:8787
npm run deploy         # = npx wrangler deploy
```

Bila deploy gagal karena domain (misalnya domain sudah diatur sebagai *route* di dasbor), hapus blok `"routes"` di `wrangler.jsonc` lalu deploy ulang. Domain yang sudah terpasang di dasbor tetap berlaku.

**Tentang `_headers`:** file ini mengaktifkan *cross-origin isolation* (COOP/COEP). Dengan begitu, graf visibilitas dibagi antar-inti CPU tanpa disalin, jadi lebih hemat memori untuk denah besar. Tanpa file ini aplikasi tetap berjalan normal. Jika nanti Anda menambahkan skrip atau gambar dari domain lain (mis. Google Analytics, font eksternal), hapus baris `Cross-Origin-Embedder-Policy` agar sumber tersebut tidak diblokir.

### Alternatif: Cloudflare Pages

Bila memakai Pages, buat proyek Pages yang terhubung ke repo ini. Kosongkan build command dan isi output directory dengan `public`. Pages tidak memakai `wrangler.jsonc`.

## Mengubah aplikasi

- **Perubahan kecil** (teks, warna, nama): edit `public/index.html` langsung. Perubahan ini akan tertimpa bila `npm run build` dijalankan; untuk perubahan permanen, edit `dev/src/`.
- **Pengembangan:** edit file di `dev/src/`, lalu jalankan:
  ```bash
  npm run build              # = node dev/build.js, menulis ulang public/index.html
  npm test                   # = algo.test.js (rumus) + validate.test.js (validator independen) + netcheck.test.js (pemeriksa jaringan)
  node dev/gen_samples.js    # membuat ulang public/contoh/*.dxf
  ```
- **Uji semua fitur di browser** (butuh Python, `pip install playwright pillow`, lalu `python -m playwright install chromium`):
  ```bash
  python dev/test/serve.py 8770 1 public &
  python dev/test/e2e_all.py http://127.0.0.1:8770/index.html 3   # 3 putaran
  LANG_UI=en python dev/test/e2e_all.py http://127.0.0.1:8770/index.html 1   # antarmuka EN: daftar teks tanpa terjemahan
  ```
- **Menambah atau mengubah teks antarmuka:** tulis dalam Bahasa Indonesia di `dev/src/`, lalu lengkapi terjemahan bahasa Inggris di `dev/i18n/en.tsv` (`npm run i18n:extract` lalu `npm run i18n:todo` menunjukkan teks yang belum diterjemahkan). Lihat [`dev/i18n/README.md`](dev/i18n/README.md).
- **Notifikasi pembaruan:** setiap `npm run build` menulis `public/version.json` berisi versi (`APP_VERSION` di `app1_core.js`), nomor build (sidik isi aplikasi), dan catatan rilis dari bagian teratas `CHANGELOG.md` (butir pertama bagian *Baru*, plus blok `<!-- notes-en … -->` untuk bahasa Inggris). Setelah deploy, pengguna yang sedang membuka aplikasi versi lama akan melihat pop-up *Pembaruan tersedia* (diperiksa 8 detik setelah dibuka, tiap 10 menit, dan saat tab kembali aktif). Pemeriksaan hanya berjalan bila aplikasi dibuka dari situs (http/https), bukan dari file lokal.
- **Mengganti nama aplikasi:** cari-dan-ganti teks `SintaksRuang` (judul, header, layar sambutan, konstanta `APP_NAME`) di `dev/src/`, lalu jalankan `npm run build`. Jangan ubah `PROJECT_ID`, karena konstanta ini menjadi penanda file proyek lama.

## Kesesuaian dengan depthmapX

Setiap modul diuji dengan menjalankan `depthmapXcli` 0.8.0 resmi dan aplikasi ini pada denah yang sama, lalu membandingkan nilainya sel per sel atau garis per garis.

| Analisis | Data uji | Hasil |
|---|---|---|
| Sel terisi VGA | denah galeri, grid 0,5 m | 3.832 sel, posisi identik |
| VGA global (Connectivity, Point Moments, Integration [HH]/[P-value]/[Tekl], Mean Depth, Node Count, Entropy, Relativised Entropy) | 3.832 sel | 100% identik |
| VGA lokal (Clustering Coefficient, Control, Controllability) | grid 1 m, 852 sel | 100% identik |
| Visual / Metric / Angular Step Depth | 3.832 sel | identik; *Metric Shortest-Path Angle* beda di 11 sel karena jalur setara (urutan pengambilan dari antrean) |
| Properti isovist | 3.832 sel | ±97–99,7% sel identik; selisih hanya pada sel yang tepat segaris dengan ujung dinding (versi 1.3; sejak 1.9.0 oklusivitas mengikuti definisi depthmapX dengan tepat dan metode cepat untuk peta besar menghasilkan angka yang sama — lihat KESESUAIAN 2.2a) |
| Axial (Rn & R3, 34 kolom) | 25 garis | 31 kolom identik, termasuk Choice (generator acak depthmapX ikut ditiru); 3 sisanya lihat catatan di bawah |
| Segmen tulip 1024 (radius metrik, langkah, sudut) | 66 segmen + grid uji | semua kolom identik, termasuk T1024 Choice |
| Segmen tulip 8/16/64 bin, ukuran berbobot, sudut penuh, topologis, metrik | 66 segmen dan 834 segmen (dengan 3 unlink) | semua kolom identik |
| Axial dengan unlink | 46 garis, 3 unlink | sama seperti axial tanpa unlink (31 kolom identik; P-value & RA [Penn] lihat catatan) |
| Angular & Metric Step Depth segmen | 834 segmen, 3 unlink | 834/834 identik |
| Regresi (koefisien, galat baku, t, p, F, R², VIF) | dibandingkan dengan `numpy`/`scipy` | selisih ±10⁻¹⁵ (nilai p relatif ±10⁻¹³) |

Dua kolom axial secara bawaan mengikuti kode sumber depthmapX terbaru (cabang *master*), bukan biner 0.8.0. Biner 0.8.0 mengisi **Integration [P-value]** dengan nilai yang sama dengan [HH] (bug). Untuk **RA [Penn]**, 0.8.0 memakai radius (atau kedalaman terdalam + 1 untuk radius n) sebagai kedalaman maksimum. Centang **Samakan dengan depthmapX 0.8.0** di panel Axial bila ingin angkanya persis sama dengan program desktop 0.8.0.

Dokumen pendukung:

| Dokumen | Isi |
|---|---|
| [`docs/EKSPOR.md`](docs/EKSPOR.md) | ekspor PNG/SVG/CSV/scatter, isi baris parameter, cara membuka CSV berparameter di Excel/QGIS/R/Python, cara mengutip |
| [`docs/PANDUAN_BELAJAR.md`](docs/PANDUAN_BELAJAR.md) | *Mulai di sini*, kartu tujuan, tombol (i), sorotan oranye, tooltip dua tingkat, tur; arti n, R1, R3, R800 metric |
| [`docs/J_GRAPH.md`](docs/J_GRAPH.md) | J-graph dari VGA: tahapan, cara ruang dikenali, rumus, kolom CSV, validasi |
| [`docs/VALIDASI_TAHAP_C.md`](docs/VALIDASI_TAHAP_C.md) | Tahap C: VGA metrik/sudut, gabung lantai, all-line/fewest-line dibandingkan dengan depthmapXcli 0.10.0 (hasil, perbaikan, skrip) |
| [`docs/VGA_LANJUT_DAN_GARIS_OTOMATIS.md`](docs/VGA_LANJUT_DAN_GARIS_OTOMATIS.md) | VGA metrik/sudut, bangunan bertingkat, VGA cepat, all-line/fewest-line map, convex map otomatis, uji ulang agen, validator baru (1.29.0) |
| [`docs/ANIMASI_ISOVIST.md`](docs/ANIMASI_ISOVIST.md) | animasi isovist sepanjang jalur: tahapan, metode, validasi, kolom CSV, batas GIF |
| [`docs/SOP_UPM.md`](docs/SOP_UPM.md) | SOP 10 tahap model kinerja urban dan regresi |
| [`docs/TUTORIAL_UCL.md`](docs/TUTORIAL_UCL.md) | tutorial UCL kota dan bangunan, langkah demi langkah |
| [`docs/SISIPKAN_PETA_OSM.md`](docs/SISIPKAN_PETA_OSM.md) | peta OpenStreetMap |
| [`docs/BANGUNAN_GOOGLE.md`](docs/BANGUNAN_GOOGLE.md) | bangunan Google Open Buildings: cara pakai, lisensi, validasi |
| [`docs/PERIKSA_JARINGAN.md`](docs/PERIKSA_JARINGAN.md) | periksa & rapikan jaringan garis (celah, jembatan, kelompok terpisah) sebelum analisis |
| [`docs/PETA_SATELIT_SIRKULASI.md`](docs/PETA_SATELIT_SIRKULASI.md) | peta latar satelit dan menambah garis sirkulasi (gang, jalan setapak) yang belum ada di OSM |
| [`docs/LOG_APLIKASI.md`](docs/LOG_APLIKASI.md) | log aplikasi: riwayat perintah dan durasi, ekspor, protokol uji kinerja untuk artikel |
| [`docs/BENCHMARK.md`](docs/BENCHMARK.md) | benchmark durasi analisis: arti kolom, cara pakai untuk artikel, bukti, keterbatasan |
| [`docs/KESESUAIAN_DEPTHMAPX.md`](docs/KESESUAIAN_DEPTHMAPX.md) | laporan kesesuaian angka dan fitur |
| [`docs/VALIDASI_TAHAP_B.md`](docs/VALIDASI_TAHAP_B.md) | validasi ulang dengan depthmapXcli 0.8.0 dan 0.10.0 (1.17.0): tabel selisih, penyebab, dan toleransi untuk artikel |
| [`docs/JELASKAN_NILAI.md`](docs/JELASKAN_NILAI.md) | fitur *Jelaskan nilai ini* (rumus, cara kerja, validasi) dan simpan otomatis (1.18.0) |
| [`docs/VALIDASI_TAHAP_B.md`](docs/VALIDASI_TAHAP_B.md) bagian 8 | halaman *Bantuan → Validasi dengan depthmapX* dan uji ulang di browser (1.19.0); data uji di `public/validasi/`, tabel per kolom di `docs/validasi/` |
| [`docs/CAKUPAN_TUTORIAL.md`](docs/CAKUPAN_TUTORIAL.md) | tutorial spacesyntax.online yang sudah masuk |
| [`CHANGELOG.md`](CHANGELOG.md) | riwayat versi |

**Choice** dihitung untuk pasangan berurutan (A→B dan B→A), sama seperti depthmapX. Mode *seperti depthmapX* memilih satu jalur per pasangan (untuk axial, dengan pengacak yang sama seperti depthmapX), sehingga angkanya identik. Mode *eksak* membagi rata ke semua jalur terpendek yang setara.

## Catatan metode & batasan

- **Hapus stub** pada peta segmen tidak aktif secara bawaan, sama dengan dialog depthmapX. Bila dicentang, nilai bawaannya 40%.
- **Agen** memakai aturan *standard* depthmapX. Karena memakai bilangan acak, *gate counts* tidak akan sama persis antar-jalankan, tetapi polanya setara. Pakai **Uji ulang** untuk rata-rata beberapa ulangan dan reliabilitasnya.
- **All-line/fewest-line map, VGA metrik/sudut, dan bangunan bertingkat** (1.29) identik dengan `depthmapXcli` 0.10.0 pada denah uji Tahap C (`docs/VALIDASI_TAHAP_C.md`). **Convex map otomatis** adalah heuristik tanpa padanan di depthmapX; hasilnya diperiksa validator terpisah. Algoritma all-line depthmapX mengabaikan dinding lepas yang tidak bersambung dengan dinding lain.
- **Belum tersedia** (dibanding depthmapX desktop):
  - *pesh* dan lapisan *gates* VGA (gate pada peta segmen sudah ada, untuk UPM);
  - *push values* antar peta (sebagai gantinya: impor CSV lewat Gate_ID/Ref/koordinat dan *Hitungan → per jam*);
  - isovist sebagian dan isovist dari file;
  - analisis axial berbobot dan *route weight* segmen;
  - tampilan 3D;
  - mode pandang agen selain *standard*, dan jejak agen;
  - skrip SalaScript penuh (yang tersedia: rumus satu baris untuk kolom dan kueri);
  - impor NTF, MIF, CAT, RT1, dan GML.
- **Link manual** antar garis axial berlaku untuk analisis axial saja. Untuk peta segmen, depthmapX sendiri menyatakan link tidak dijamin berhasil, jadi yang dibawa ke peta segmen hanya *unlink*.

## Batas ukuran (perkiraan)

Graf visibilitas membutuhkan memori ≈ n²/8 byte (n = jumlah sel), dan waktu hitung integrasi naik kira-kira dengan n³. Contohnya, 10.000 sel butuh ≈ 12 MB dan selesai dalam hitungan detik di laptop 4 inti. 40.000 sel butuh ≈ 200 MB dan memakan waktu beberapa menit.

Sebelum VGA dimulai, aplikasi memperkirakan memori dan waktu. Bila lebih dari ±30 detik, aplikasi meminta konfirmasi dan menawarkan ukuran sel yang lebih besar. Bila lebih dari 50.000 sel (70.000 sel bila `_headers` aktif di Cloudflare), VGA tidak dijalankan dan aplikasi menyarankan ukuran sel baru. Selama perhitungan, pop-up loading menampilkan tahap, persentase, sisa waktu, dan tombol Batal. Pop-up itu juga memberi peringatan bila proses tidak memberi kabar lebih dari 25 detik.

## Rujukan

- Hillier, B. & Hanson, J. (1984). *The Social Logic of Space*. Cambridge University Press.
- Hillier, B., Penn, A., Hanson, J., Grajewski, T. & Xu, J. (1993). Natural movement: or, configuration and attraction in urban pedestrian movement. *Environment and Planning B*, 20(1), 29–66.
- Benedikt, M. L. (1979). To take hold of space: isovists and isovist fields. *Environment and Planning B*, 6(1), 47–65.
- Turner, A., Doxa, M., O'Sullivan, D. & Penn, A. (2001). From isovists to visibility graphs: a methodology for the analysis of architectural space. *Environment and Planning B*, 28(1), 103–121.
- Turner, A. (2001). Angular analysis. *Proceedings of the 3rd International Space Syntax Symposium*, Atlanta.
- Hillier, B., Yang, T. & Turner, A. (2012). Normalising least angle choice in Depthmap and how it opens up new perspectives on the global and local analysis of city space. *Journal of Space Syntax*, 3(2), 155–193.
- Jenks, G. F. (1967). The data model concept in statistical mapping. *International Yearbook of Cartography*, 7, 186–190.
- UCL Space Syntax. *Urban spatial analysis*, *Building spatial analysis*, dan *Draft — Urban Performance Model Tutorial*. spacesyntax.online.

## Pengembang, tujuan, dan lisensi

Fitur SintaksRuang dikembangkan, disesuaikan, dan penambahan beberapa fitur oleh **wbputra86** berdasarkan pengalaman menggunakan dan mengajarkan aplikasi depthmapX, sehingga dikembangkanlah aplikasi ini dengan tujuan untuk memudahkan mahasiswa di laboratorium komputasi belajar dasar-dasar space syntax, lengkap dengan tooltip, penjelasan (i), dan pemandu. Aplikasi ini ditujukan untuk **TRI DHARMA PERGURUAN TINGGI (pendidikan, penelitian, dan pengabdian kepada masyarakat)**.

**Lisensi utama merujuk pada aplikasi rujukan utama, depthmapX (UCL Space Syntax).** Mesin analisis (`dev/src/worker.js`, `dev/src/geom.js`, dan bagian agen di `dev/src/app3_analysis.js`) memuat algoritma yang diterjemahkan dari kode sumber depthmapX. Contohnya kuantisasi tulip 1024, aturan pengambilan antrean dan penghitungan Choice segmen, pengacak `pafrand` untuk Choice axial, aturan isi ruang, dan aturan agen *standard*. depthmapX berlisensi **GNU GPL-3.0** (© 2000–2010 UCL, Alasdair Turner; © 2011–2012 Tasos Varoudis; © 2017–2018 Petros Koutsolampros). Karena itu, SintaksRuang juga dirilis dengan **GPL-3.0**. Teks lengkapnya ada di file `LICENSE` (disalin dari `releases/gplv3.txt` di kode sumber depthmapX).

Konsekuensinya, siapa pun boleh memakai, mengubah, dan membagikan aplikasi ini, termasuk untuk kuliah. Namun, versi turunan yang dibagikan juga harus menyertakan kode sumbernya dengan lisensi yang sama. Untuk aplikasi web, cukup dengan membiarkan repo GitHub publik.

**Komponen dan data pihak ketiga.** `public/lib/flatgeobuf-geojson.min.js` adalah library flatgeobuf 4.8.0 (© 2018 Björn Harrtell, BSD-3-Clause, lihat `public/lib/LICENSE-flatgeobuf.txt`), dipakai untuk membaca bangunan Google Open Buildings. Data peta tidak disimpan di repo: OpenStreetMap © kontributor OpenStreetMap (ODbL); Google Open Buildings © Google (CC BY 4.0), dibaca dari salinan VIDA di Source Cooperative (ODbL). Rincian di `docs/BANGUNAN_GOOGLE.md`.
