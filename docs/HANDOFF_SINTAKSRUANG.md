# Handoff — SintaksRuang (aplikasi space syntax di browser)

Status per 2 Januari 2027: **versi 1.31.0** (seluruh repo untuk GitHub, deploy Cloudflare Workers `sintaksruang.iclass.id`; repo publik `github.com/wbputra-itns-creator/sintaksruang-wbputra`). File ini dipindah dari akar repo ke `docs/` pada 1.11.0. Draf artikel ilmiah (Claude Docs): https://claude.ai/artifact/PyiB3haGVNhUVKWcVZLkd3

## Isi aplikasi

- **Analisis:** VGA, isovist, axial, dan segmen (angkanya identik dengan depthmapXcli 0.8.0), simulasi agen.
- **Peta OSM:**
  - Sejak 1.3.1, area impor berupa kotak tetap L × L m di sekitar titik pusat, seperti cad.iclass.id. Titik pusat dipilih lewat pencarian, koordinat, Lokasi saya, atau klik peta. Lebar area 50–2.000 m.
  - Sejak 1.3.2, unduhan memakai 6 server Overpass dengan pindah server otomatis, hedging 20 detik, pemecahan petak (bangunan ≤ 700 m, pecah ulang bila gagal), tunggu-ulang bila semua sibuk, dan cadangan API utama OSM untuk petak ≤ 600 m.
  - Daftar server: `OSM_OVERPASS` di `app7_osm.js`; waktu tunggu: objek `OVP`.
- **Data:** atribut dan rumus, gate pengamatan, tabel data, impor CSV.
- **UPM:** model kinerja urban 10 tahap (tutorial UCL), dengan regresi ala JMP di dalam aplikasi.
- **Belajar:** tombol (i) di setiap bagian, sorotan oranye pada langkah berikutnya, tooltip, tiga tur pemandu.
- **1.4.0–1.28.0:** catatan teknis rinci per versi (bahasa ID/EN, laporan A4, mulai di sini, J-graph, isovist cepat, validator, periksa jaringan, log, satelit, lokasi, Tahap B, simpan otomatis, validasi depthmapX, OSM bertahap, kuesioner riset, Google Open Buildings, benchmark, Presentasi 3D, lembar perbandingan) ada di [`HANDOFF_RIWAYAT.md`](HANDOFF_RIWAYAT.md).

- **1.29.0 — VGA metrik/sudut, bangunan bertingkat, VGA cepat, all-line map, convex map, uji ulang agen, validator baru:** rincian untuk pengguna di `docs/VGA_LANJUT_DAN_GARIS_OTOMATIS.md`.
  - **VGA cepat, graf visibilitas** (worker.js bagian 1a, `VisTask`): per sel, 2.048 bin sudut; `D[b]` = jarak terjauh penghalang yang menutup penuh bin b; BFS sel dinding melewati sel yang tersembunyi penuh. Margin μ = 4·EPS/r + 1e-9 rad, δ = 200·EPS. Dinding segaris/nyaris sejajar (≤ 0,57°)/sangat dekat tidak pernah dilewati. Aktif bila ≥ `VIS_CULL_MIN` = 48 dinding; `d.noCull` mematikan. Bukti identik: 104 denah sulit, 265.642 sumber.
  - **VGA cepat, ukuran** (worker.js bagian 2a, `dev/wasm/vgakernel.c`, `sh dev/wasm/build.sh`): clang wasm32 `-msimd128`, memori diimpor, stack 64 KB, basis 131072. Kernel tidak boleh memakai stack (dicek: 0 `__stack_pointer`). Ekspor `vk_bfs`, `vk_local`, `vk_local_batch`, `vk_bfs_batch` (K = 16 sumber berurutan). Rumus tetap di JS. Dengan SharedArrayBuffer matriks dialokasikan di `WebAssembly.Memory` bersama (`vkSharedMatrix`) dan worker mengambil slot dengan `Atomics.add` di `VK.BASE>>2`; tanpa itu salinan memori per worker bila matriks ≤ 600 MB. Tidak dipakai bila ada gabung. `build.js` menyisipkan base64 di `@@VK_WASM@@`/`@@VK_WASM_SHARED@@`. `localStorage sr_fast = 'off'` mematikan culling + WASM. Uji: algo.test Uji 1b/1c, e2e `sc_fastvga`.
  - **VGA metrik/sudut** (`VgaPathTask`, `vpSearch` di worker bagian 2c; UI `app35_vgaplus.js`): Dijkstra memancar hanya dari akar atau sel pojok (`vgaCorner`); kunci `Math.fround`; seri dipecah piksel `x·65536 + y`; pengaman `pk` meniru penolakan duplikat `std::set`; sudut dari koordinat bulat. Pasangan gabung: saat p diproses, pasangannya diekstrak dengan kunci sama dan ditandai selesai tanpa dihitung. Teks radius: > 100 → `%.f`, lainnya `%.2f`. Step depth metrik/sudut kini memakai `vpStepDepth` (beda dari 1.28 di sel dengan jalur setara).
  - **Hubungkan lantai** (`S.vgaMerges`, `VM`, alat `vmerge`, disimpan di proyek `vgaMerges`): `VgaTask.bfsMerge` — pasangan dihapus dan diserap hanya bila kedalaman < radius (di tingkat radius keduanya dihitung). Validator menemukan bug ini (153 sel pada radius 3).
  - **Convex map** (`Geo.convexPartition`, `Geo.cellsConvexity` di geom.js; `JG.convex`, `#jgConvex`, `JG_CONVEX_TAU` = 0,93 di app17): calon potongan dari sudut cekung (titik grid dengan 3 dari 4 sel di dalam ruang), pilih ruang cembung terbesar ≥ tau, lalu kecembungan minimum, lalu ruang paling sedikit; `minCells = max(4, ceil((doorW/2/s)²))`. Disimpan di proyek `jgraph.convex`. Validator `Val.convexCheck`; e2e `sc_convex`.
  - **All-line map** (`dev/src/allline.js`: `Geo.allLineMap`, `Geo.allLineConnections`, `Geo.fewestLineMaps`; UI `app36_allline.js`): port `AxialPolygons::makeVertex` dkk.; `m_ref_a` = indeks tetangga bersudut terbesar (kebiasaan depthmapX, dipertahankan); himpunan terbuka mengambil kunci terbesar; garis radial antar poligon berbeda; minimiser `removeSubsets` lalu `fewestLongest`; diri sendiri tidak ada di daftar hubungan; seri dipecah indeks garis. Pembungkus `(function (Geo) {...})(typeof Geo !== 'undefined' ? Geo : require('./geom.js'))` karena `Geo` di browser adalah const global. Ruang tunggal tanpa pulau → 1–2 garis (sifat algoritma). Validator `Val.allLineCheck`; e2e `sc_allline`.
  - **Uji ulang agen** (`app37_agenrep.js`, `var AR`): benih 20240607 + k, kolom `Gate Counts Mean/SD/CV`, belah-dua r + Spearman–Brown, cek reprodusibilitas terhadap jalan `agents` terakhir (fov + sumber sama), `logRun('agentReps')`. Validator `valAgents`.
  - **Validator baru** (validate.js): `Val.vgaPath`, `Val.vgaMetricExact`, `Val.vgaMeasures` dengan `d.merge`, `Val.convexCheck`, `Val.allLineCheck`, `Val.segTulipOfficial` (subtree-size choice, berbobot), `Val.segTopoMet`. Di app18: `valVGA` (metrik/sudut + eksak bila tanpa gabung dan ≤ 6.000 sel), `valJgraph` (convex), `valAxial` (RA [Penn]), `valSeg` (tulip & topo/metrik untuk ≤ 2.000 segmen, semua segmen), `valAllLine`, `valAgents`. e2e `sc_valA4`.

- **1.29.1 — Validasi Tahap C (izin pengguna 31-12-2026 untuk membangun depthmapXcli):** rincian `docs/VALIDASI_TAHAP_C.md`, skrip `docs/validasi/tahap_c/skrip/`, tabel `docs/validasi/tahap_c/hasil_tahap_c.csv`.
  - depthmapXcli 0.10.0 dibangun dari salinan kode resmi (`add_subdirectory` GUI/uji dikomentari, `ninja depthmapXcli`). Salinan kedua dengan `patch_tampilkan_minimal.diff` (`DMX_SHOW_MINIMAL=1` hanya memilih peta Minimal untuk diekspor; setelah `-xf` yang ditampilkan Subsets).
  - Hasil: VGA visibilitas/metrik/sudut/gabung identik pada 4 denah (4.778 sel, 33 kolom, 157.674 nilai); all-line/subsets/minimal identik pada 8 denah (1.123/334/53 garis). Convex map tidak punya padanan di depthmapX.
  - Perbaikan all-line (`allline.js`): (1) `Geo.buildSegmentMap(walls, {tol: 0, stubPct: 1.0, dropIsolated: true})` — garis tanpa sambungan tidak menghasilkan segmen (depthmapX `makeSegmentMap`); (2) simpul benih = `AxialPolygons::seedVertex` (kisi `initLines(nSeg, region×1,6, density 2)`: rows = ⌊√(n·W/H·2)⌋, cols = ⌊√(n·H/W·2)⌋ — memang tertukar; spiral x+, y+, x−, y− dengan panjang sisi bertambah tiap dua belokan; simpul terlihat TERAKHIR di piksel); (3) `Geo.allLineConnections(lines, maxdim)` — garis j masuk daftar i bila `intersect_region` + `intersect_line(j, i)` dengan toleransi panjang(j)·1e-12·maxdim, maxdim = sisi terpanjang wilayah (kotak dinding diperbesar 1,6×); daftar i dan j dihitung sendiri-sendiri.
  - `Metric Mean Penn Distance` (worker `VgaPathTask` kunci `mpd`, `Val.vgaPath`, `valVGA`): `fround(max(0, fround(td − eu)) / nodes)`.
  - Fewest-line (minimal) kosong → layer SUBSETS berperan axial + toast; cek keterhubungan menerima peta minimal kosong. Laporan all-line menyebut dinding lepas (`Geo.meetingPairs`) dan garis yang melintasinya.
  - Uji: `validate.test.js` blok "Tahap C" (8 denah dari `dev/test/fixtures/tahap_c/`, total 1.123/334/53 garis, 3 benih kantor yang ditolak depthmapX juga ditolak aplikasi); `VB.TESTS` baru `vmet`, `vlantai`, `allline` (data di `public/validasi/`), e2e `sc_validasi` kini 7 uji.
  - Periksa jaringan: tombol `#netMergeNow` di kotak saran bila centang mati dan `M.n > 0` → centang `#netFixMerge` + `netApply()`. Latar: pengguna memakai versi lama di browser (≤ 1.26.0, tanpa dialog 1.26.1) dan kotak centang tergulir ke luar panel. e2e `sc_netmerge` diperluas. Modul berikutnya: app38.
  - Catatan: radius VGA sudut ≠ n tidak bisa diuji lewat depthmapXcli; depthmapX `qsort` stabil di glibc 2.39 (mergesort) sehingga seri = nomor garis, sama dengan aplikasi; urutan dua garis all-line denah rumah bertukar (himpunan tetap identik).

- **1.30.0 — Halaman depan (landing page) + tombol OSM di layar sambutan (permintaan 2-1-2027: "seperti halaman ujian.iclass.id"):**
  - Markup `dev/src/landing.html` (disisipkan `build.js` lewat `<!--@@LANDING@@-->` di awal `<body>`; `extract.js` ikut membacanya), logika `app38_landing.js` (`var LP`), gaya bagian "HALAMAN DEPAN" di `style.css` (awalan `.lp-`). Gaya mengikuti ujian.iclass.id (hero oranye #ff8a1f→#ff6a00, kartu krem #fffaf5/#f6e2d1, label #ff4c03, judul tebal 900, font sistem; tanpa web font karena COEP + offline).
  - Isi: hero + kartu **Mulai analisis** (`data-lp`: `dxf` → `goalHaveDrawing`, `osm` → `osmOpen`, `gallery`/`town` → `loadSample`, `app`, `goal:k` → `goalNeed`, `go:id` → gulir), angka (`data-lpnum`, diformat `fmtInt`), 5 kartu analisis dari `GOALS`/`GOAL_ART` (`lpRender`, ikut `i18nRerender`), kartu gelap bukti validasi, pemula, cara kerja, penelitian, FAQ, penutup + versi. Semua klaim di halaman sudah dicek ke kode/dokumen (angka validasi dari VALIDASI_TAHAP_B/C).
  - Tampil sekali per tab: skrip kecil di awal `<body>` memasang `html.lp-skip` bila `sessionStorage sr_inapp = 1`, `localStorage sr_landing = skip` (*Lain kali langsung buka aplikasi*), alamat `#app`, atau `?v=` (muat ulang sesudah pembaruan, juga dari versi lama). `lpClose` menyimpan `sr_inapp`; `lpShow` (logo `.topbar .brand` / *Bantuan → Halaman depan SintaksRuang*) menghapusnya.
  - `lpAfter(fn, plainOnly)`: `asOffer` (app25, plainOnly) dan halaman kuesioner `?riset=1` (app28) menunggu halaman depan ditutup; tindakan langsung membuang `asOffer` (`AS.offered = true`). Selama tampil, `keydown` di window (capture) dihentikan agar pintasan aplikasi tidak bekerja di belakang; drop file menutup halaman depan lalu diteruskan ke penangan body.
  - Pengalih bahasa kini generik `.langsw button` (bilah atas + halaman depan).
  - Layar sambutan: tombol `#emptyOsm` (🗺 Sisipkan peta dari OpenStreetMap); `.empty` padding kiri-kanan 62 px (tidak tertutup toolbar), bisa digulir dengan pusat margin-auto, dan container query `welcome` (tinggi ≤ 900 px) mengecilkan gambar kartu.
  - Uji: e2e `sc_landing` (tampil, pintasan tertahan, ID/EN, Lihat fitur, Buka aplikasi, muat ulang, logo, OSM, kartu axial, contoh, menu Bantuan, lewati, `#app`, `?v=`, antrean simpan otomatis & riset, HP 390 px tanpa gulir menyamping) dan `sc_emptyosm`. Skenario lama memakai `new_page(..., landing=False)` → `sr_landing = skip`. Modul berikutnya: app39.

- **1.31.0 — Presentasi 3D berputar di halaman depan (permintaan 2-1-2027: "animasi berputar seperti ini", contoh reel Instagram arsitekjahat; data proyek pusat kota Bandung dari pengguna):**
  - Video `public/landing/bandung_presentasi3d.mp4` (1280 × 720, 24 dtk, satu putaran, H.264 CRF 30, ± 5,1 MB) dan `_hp.mp4` (720 × 540 4:3, potongan di tengah tanpa nama jalan, ± 2,4 MB) + poster `.jpg`. Dibuat oleh `docs/landing/render_presentasi3d.py` dengan mesin `app32_presentasi.js` (runSeg, netApply, p3Build; kamera diputar, `p3Aspect`/`clearViewOffset`). Elevasi `docs/landing/bandung_elevasi.json` diambil lewat Claude in Chrome dengan `p3FetchTerrain` (sandbox tidak bisa ke Terrain Tiles). Rincian & cara merekam ulang: `docs/landing/PRESENTASI_3D_BANDUNG.md`.
  - Proyek pengguna hanya berisi impor OSM (belum ada analisis/elevasi); analisis segmen (as jalan, gabung segaris, Tulip 1024, `n,800`, rapikan jaringan bawaan) dijalankan dengan fungsi aplikasi. Warna NACH persentil 1–99.
  - `landing.html` bagian `#lpP3`: teks judul/lapisan/angka/legenda/sumber sebagai HTML (posisi garis penunjuk dari `__labelPos()`, SVG viewBox 1280 × 720); `@container (max-width:720px)` → kotak 4:3 dan teks di bawah video. `app38_landing.js`: `LPV`, `lpP3Update` (IntersectionObserver + `preload="none"`, jeda saat tak terlihat/tab tersembunyi/halaman depan ditutup), `lpP3Small` (< 760 px → video/poster HP), tombol `#lpP3Play`, `prefers-reduced-motion`. Tombol *Pelajari Presentasi 3D* → `showHelp('presentasi')`.
  - e2e `sc_landing` diperluas (video berputar saat terlihat, jeda/putar, berkas 200 + MIME, berhenti saat ditutup, kurangi gerakan, video HP 4:3, tidak dimuat sebelum terlihat).
  - Hasil uji 1.31.0: 47 skenario lulus 2× di port 8770 dan 2× di port 8771 (188/188) pada build uji; setelah nomor versi dinaikkan, `npm test`, *Halaman depan*, *Notifikasi pembaruan*, *Layar sambutan: tombol OSM*, dan *Presentasi 3D* diulang dan lulus; build reprodusibel.
  - **Permintaan berikutnya (belum dikerjakan):** fitur Python di dalam aplikasi seperti Agisoft Metashape, QGIS, iTwin Capture Modeler, untuk menjalankan aplikasi tanpa antarmuka visual (skrip/otomasi). Tanyakan cakupan dulu (konsol di aplikasi vs baris perintah, API, Pyodide/CDN vs lokal).

## Struktur repo

- `public/index.html` adalah hasil build dari `dev/src` (index.html + landing.html, app0–app38, validasi_data.js, validate.js, worker.js + kernel WASM, geom.js + netcheck.js + present3d.js + allline.js) + kamus EN.
- Variabel tingkat atas di modul baru memakai `var`, dan fungsinya harus tahan dipanggil sebelum variabel diisi (mis. `if (!JG) return`). Modul awal memanggil `refreshAll`/`renderPane` saat dimuat.
- Build: `node dev/build.js`. Hasilnya reprodusibel.
- Uji rumus: `node dev/test/algo.test.js` (GIF, isovist, isovist cepat vs lengkap + brute force + analitik + regresi dinding tepi + rentang sudut, penggabungan potongan, J-graph, perbaikan jalur/A*).
- Uji validator: `node dev/test/validate.test.js`; uji pemeriksa jaringan: `node dev/test/netcheck.test.js`; uji koordinat lokasi: `node dev/test/lokasi.test.js` (`npm test` menjalankan keempatnya).
- Uji browser: `python dev/test/serve.py 8770 1 public &`, lalu `python dev/test/e2e_all.py URL 2`.
  - Ada 47 skenario (daftar `SCENARIOS` di `dev/test/e2e_all.py`; baru 1.30.0: *Halaman depan*, *Layar sambutan: tombol OSM*). Pada 1.30.0 semua 47 skenario lulus 2× di server terisolasi (COOP/COEP, port 8770) dan 2× di server biasa (port 8771): 188/188. `npm test` lulus; build reprodusibel.
  - Halaman uji mengganti `window.download` dengan penangkap `window.__dl` (jangan pakai `expect_download`).
  - `LANG_UI=en` mendaftar teks yang belum diterjemahkan; beberapa skenario wajar gagal di mode ini.
- Ekstraksi teks (`npm run i18n:extract`) butuh `acorn` dan `acorn-walk`. Pendeteksi teks Indonesia (`looksIndonesian` di `dev/i18n/hash.js`) bisa melewatkan kalimat pendek. Cek dengan membandingkan teks halaman mode ID vs EN, dan pakai entri templat `=teks` bila perlu. Pesan yang hanya diterjemahkan per kata (mis. "sel" → "cells") tidak terdeteksi sebagai belum diterjemahkan; periksa dengan `trtest`.

## Dokumen di repo

README, CHANGELOG, LICENSE (GPL-3.0), `dev/i18n/README.md`, dan di `docs/`: SOP_UPM, PANDUAN_BELAJAR, LAPORAN, VALIDASI, J_GRAPH, ANIMASI_ISOVIST, TUTORIAL_UCL, SISIPKAN_PETA_OSM, PERIKSA_JARINGAN, LOG_APLIKASI, PETA_SATELIT_SIRKULASI, KESESUAIAN_DEPTHMAPX (bagian 2.2a: metode isovist cepat + validasi), CAKUPAN_TUTORIAL, LEMBAR_PERBANDINGAN, PRESENTASI_3D, BENCHMARK, VALIDASI_TAHAP_B, VGA_LANJUT_DAN_GARIS_OTOMATIS (1.29.0), VALIDASI_TAHAP_C (1.29.1), HANDOFF_RIWAYAT (riwayat rinci 1.4–1.28), landing/PRESENTASI_3D_BANDUNG (1.31.0).

## Preferensi pengguna

- Selalu sertakan file MD yang berubah.
- Sejak 2-1-2027: kirim zip berisi **hanya file yang berubah/baru** dibanding GitHub (`origin/main` terbaru), dengan jalur folder repo (tanpa folder induk), supaya pengguna cukup menyeret isinya ke *Add file → Upload files*. File yang harus dihapus di GitHub disebutkan di balasan (unggah web tidak bisa menghapus). Cek ulang GitHub setelah pengguna mengunggah. Sebelumnya: zip seluruh repo (± 176 file).
- Bahasa Indonesia.
- Tujuan aplikasi adalah edukasi mahasiswa (pemula sekali): bahasa sederhana.
- Keputusan analisis diserahkan ke mahasiswa: aplikasi memberi informasi (waktu, kegunaan, contoh kasus), bukan mengubah pilihan mereka secara otomatis.
- Uji berulang, tanpa bug; metode dan algoritma harus terbuka dan bisa divalidasi; setiap proses dilengkapi validasi.
- Semangat akademik: hasil aplikasi tidak boleh dipercaya begitu saja. Setiap analisis baru WAJIB punya validator independen di `validate.js` dan bagian verifikasi di laporan (tabel pembanding, statistik, contoh hitung manual, lampiran data).
- Pertahankan penjelasan (i).
- Konsistenkan perilaku dengan aplikasi iclass lain (cad.iclass.id, 3d.iclass.id) dan depthmapX bila relevan.

## Belum dikerjakan / perlu dicek

- Isovist: keliling/oklusivitas berbeda dari depthmapX pada 0,01–2,6 % sel (aturan "duri" selebar nol, lihat VALIDASI_TAHAP_B 4.2). Belum diputuskan meniru konvensi BSP depthmapX.
- Peta segmen: garis axial tanpa sambungan tetap ikut (depthmapX membuangnya).
- Validator algoritma depthmapX untuk segmen hanya dijalankan pada peta ≤ 2.000 segmen.
- Ubah jalur: belum bisa di layar sentuh (seret pakai mouse/pointer, klik kanan untuk hapus); perbaikan otomatis butuh isian grid VGA.
- J-graph: ruang = ruang yang dibatasi pintu, atau convex map otomatis bila *Ruang konveks* dicentang (heuristik); belum ada node "luar/carrier" (ruang 1 harus ruang di dalam isian).
- Satu layer per jenis analisis: menjalankan ulang dengan pengaturan lain mengganti layer lama.
- Penggabungan potongan as jalan dan Periksa & rapikan jaringan belum diuji pada data OSM sungguhan dari lokasi mahasiswa (hanya data tiruan & sintetis). Jarak cari celah 5 m perlu dicek pada data desa/kampung (jalan setapak rapat).
- Periksa jaringan: level jembatan hanya dari tag OSM atau nama layer DXF; belum ada alat menandai jembatan manual selain unlink.
- Server cadangan Overpass dan pemeriksaan `version.json` belum diuji ke server sungguhan.
- Pengguna yang masih memakai 1.3.x perlu memuat ulang sekali (Ctrl+F5); notifikasi otomatis bekerja mulai 1.4.0.
- Saat menambah teks UI baru, jalankan `i18n:extract` dan lengkapi `en.tsv`.
- Tutorial QGIS (di luar cakupan).
- *Getting started in depthmapX* dan *Open Space Map Visualisation*: isinya belum diterima.
- Push values antar peta. (Perbandingan all-line/fewest-line, VGA metrik/sudut, dan gabung lantai dengan depthmapXcli selesai di 1.29.1.)
- Artikel ilmiah (draf C14) di Claude Docs: "SintaksRuang: an open, self-verifying, browser-based space syntax environment for teaching and research". Target jurnal yang disarankan (SJR 2025, dicek 31-12-2026): (1) Environment and Planning B: Urban Analytics and City Science — Q1 Architecture, bagian *Urban Data/Code* ≤ 3.000 kata atau artikel reguler ±8.000 kata termasuk tabel/gambar; (2) Computers, Environment and Urban Systems — Q1 Urban Studies; (3) Frontiers of Architectural Research — Q1 Architecture, akses terbuka; (4) Computers & Education — Q1 Education, hanya setelah data kelas (bagian 7) terkumpul. SoftwareX umumnya Q2. Sebelum kirim: ukur waktu di laptop mahasiswa, isi data kelas, arsip rilis ber-DOI (Zenodo).
