# Handoff — SintaksRuang (aplikasi space syntax di browser)

Status per 2 Januari 2027: **versi 1.30.0** (seluruh repo untuk GitHub, deploy Cloudflare Workers `sintaksruang.iclass.id`; repo publik `github.com/wbputra-itns-creator/sintaksruang-wbputra`). File ini dipindah dari akar repo ke `docs/` pada 1.11.0. Draf artikel ilmiah (Claude Docs): https://claude.ai/artifact/PyiB3haGVNhUVKWcVZLkd3

## Isi aplikasi

- **Analisis:** VGA, isovist, axial, dan segmen (angkanya identik dengan depthmapXcli 0.8.0), simulasi agen.
- **Peta OSM:**
  - Sejak 1.3.1, area impor berupa kotak tetap L × L m di sekitar titik pusat, seperti cad.iclass.id. Titik pusat dipilih lewat pencarian, koordinat, Lokasi saya, atau klik peta. Lebar area 50–2.000 m.
  - Sejak 1.3.2, unduhan memakai 6 server Overpass dengan pindah server otomatis, hedging 20 detik, pemecahan petak (bangunan ≤ 700 m, pecah ulang bila gagal), tunggu-ulang bila semua sibuk, dan cadangan API utama OSM untuk petak ≤ 600 m.
  - Daftar server: `OSM_OVERPASS` di `app7_osm.js`; waktu tunggu: objek `OVP`.
- **Data:** atribut dan rumus, gate pengamatan, tabel data, impor CSV.
- **UPM:** model kinerja urban 10 tahap (tutorial UCL), dengan regresi ala JMP di dalam aplikasi.
- **Belajar:** tombol (i) di setiap bagian, sorotan oranye pada langkah berikutnya, tooltip, tiga tur pemandu.
- **1.4.0:**
  - **Bahasa ID/EN.** Tombol ID | EN di kanan atas header, juga *Tampilan → Bahasa antarmuka*. Bahasa utama ID.
    - Penerjemah di `app0_i18n.js` (kamus sidik teks + templat `{0}`, dipasang pada setter DOM dan teks kanvas). Kamus di `dev/i18n/en.tsv`. Alur kerja di `dev/i18n/README.md`.
  - **Laporan A4** (`app12_report.js`, panduan `docs/LAPORAN.md`): pratinjau A4 yang bisa diedit, ID atau EN, berisi rumus, algoritma, peta, scatter, data, validasi, kesimpulan, pustaka.
  - **Notifikasi pembaruan** (`app13_update.js`): `build.js` menulis `public/version.json` (versi, build hash, catatan rilis ID/EN dari CHANGELOG bagian *Baru* + blok `<!-- notes-en -->`).
- **1.5.0:**
  - **Mulai di sini** (`app15_start.js`):
    - layar sambutan *Mau menganalisis apa?* dengan 5 kartu: VGA, isovist, axial, segmen, UPM;
    - dialog *Gambar yang dibutuhkan* (buka DXF / contoh / OSM / gambar sendiri);
    - jalan lain *Saya sudah punya gambar DXF* → setelah impor muncul lencana ✔/✖ analisis yang cocok;
    - kartu **Tujuan Anda** di panel kiri (objek `GOALS`, langkah `{t, d, done, p, el, opt}`), disimpan di localStorage `sr_goal`; `goalCoach` mengarahkan sorotan oranye;
    - baris *Untuk apa?* di setiap panel.
  - **Tooltip dua tingkat** (`TIPS_SIMPLE` di `app10_guide.js`, harus ditambah di sana karena `tipInit` jalan saat app10 dimuat): kalimat sederhana + contoh, lalu baris ⚙ teknis. Diterjemahkan saat tampil.
  - **Animasi isovist sepanjang jalur** (`app14_isoanim.js`, objek `IA`, panduan `docs/ANIMASI_ISOVIST.md`): GIF (batas 400 bingkai, 160 juta piksel, 48 MB) dan CSV; jalur tersimpan di proyek dan masuk laporan.
  - **Tentang** (`showAbout` di `app15_start.js`): kredit wbputra, lisensi utama merujuk depthmapX UCL (GPL-3.0), tabel perangkat dengan (i).
- **1.6.0:**
  - **Layer analisis** (`app16_anlayers.js`, kartu `#anCard` di panel kanan, seperti Index depthmapX): VGA/axial/segmen (satu tampil = `S.active`), isovist titik, jalur isovist, J-graph; × = `anRemove(k)` (hapus hasil saja).
  - **Gabungkan potongan jalan segaris** (panel 4, `Geo.mergeChains` + Douglas–Peucker `Geo.dpKeep`; otomatis untuk OSM). Ekspor DXF menambah layer `PETA_SEGMEN`.
- **1.7.0:**
  - **J-graph** (`app17_jgraph.js`, objek `JG`, panduan `docs/J_GRAPH.md`):
    - `Geo.detectRooms` (geom.js): jarak bebas sel ke dinding/tepi isian, sel inti > ½ lebar pintu maks. (bawaan 1,2 m), komponen inti (dibuang bila < 2 sel atau terdalam < r + ½ sel), BFS ke inti terdekat, hubungan = sel bertetangga beda nomor. `Geo.linkBlocked` = aturan sambungan sel isian VGA.
    - `Geo.jgraph`: depth, TD, MD, RA, RRA (`dValue`), Integration [HH] (∞ bila RA = 0), control, tipe a/b/c/d (blok dwi-terhubung Tarjan), cincin = E − k + C. `Geo.jgraphLayout`: baris per kedalaman, barycenter.
    - Ruang 1 dipilih dengan klik peta (`JG.pick`) atau daftar; ruang dinomori ulang menurut kedalaman. Koreksi *Gabungkan dua ruang* (union-find). Ruang 1 dan gabungan disimpan sebagai titik koordinat.
    - Atribut VGA `J-graph Room/Depth/Connectivity/Integration [HH]/Control` (tidak disimpan di proyek; `P.jgraph = {doorW, root, merges}` dihitung ulang saat dibuka). Validitas: `JG.V === S.vga` + sidik isian; dipasang ulang setelah VGA dijalankan ulang (`jgAfterVGA`).
    - Dialog J-graph (SVG, PNG, CSV), kartu Kesimpulan, bab laporan (`rpSecJgraph`), layer di kartu Layer analisis.
  - **Saran setelah VGA**: kotak `#vgaNext` di panel 2 (Coba isovist / Buat jalur / Kenali ruang) + langkah opsional di `GOALS.vga`.
  - Perbaikan: `i18nRerender` memperbarui `#hint` dan nama skema warna `#schemeSel`.
- **1.8.0:**
  - Permintaan: menggeser titik jalur isovist yang salah (menembus dinding/obstacle) langsung di peta.
  - **Ubah jalur** (app14):
    - `iaPointAt`/`iaLegAt` (toleransi 10/7 px), `iaDragStart/Move/End`, `iaInsertAt` (klik ganda pada garis), `iaDeletePoint` (klik kanan / Delete), `iaUndoEdit` (`IA.hist`, maks. 100), `iaCommitEdit` (iaPrepare dengan posisi bingkai relatif).
    - Kait di app2: pointerdown/move/up, dblclick, Delete. Aktif di alat select/isovist/isopath/pan (`iaEditable`).
    - `IA.bad` = titik di luar sel terisi VGA (lingkaran merah); `iaWarnIssues`.
  - **Perbaiki otomatis** `Geo.fixPath` (geom.js):
    - `Geo.nearestFilled` (maks. max(2, 4·sel));
    - `Geo.gridRoute` (A* 8 tetangga, `Geo.linkBlocked`);
    - `Geo.pullString` (string pulling dengan `Geo.segHitsWalls`; menyentuh dinding = terhalang).
    - Ruas tanpa rute dilaporkan.
- **1.9.0:**
  - Permintaan: VGA kawasan kota OSM 11.855 sel (sel 4 m) butuh 27 menit, padahal perkiraannya ±19 dtk. Pengguna meminta: kerjakan dua perbaikan (perkiraan waktu yang memperhitungkan dinding + isovist cepat); setiap proses divalidasi.
  - **Isovist cepat eksak** (`worker.js`):
    - `isoPrep(walls, bb)`: dinding dipecah di silangan (`isoSplitWalls`) + 4 sisi kotak batas, `buildSegGrid(all, bb, 2)`, indeks ujung per sel (CSR).
    - `isoFast`: BFS sel telusur K = 3×3 sel grid dari titik pandang. Sel dilewati bila `blockHidden`: rentang sudutnya (`isoRectSpan`, +3ε) tertutup baji dinding-sama dan semua titik kena lebih dekat dari sel. Ujung diuji `hidden`. Sinar baru disisipkan per batch (urut + gabung; flush bila nb ≥ 24 + m/4).
    - `isoAutoMeasures`: < 2000 ujung dinding (`ISO_FAST_MIN_ENDS`) → metode lengkap `isoRefMeasures` (isoPoly + isoMeasures); selainnya `isoFastMeasures`. Dipakai worker `IsoTask` dan `Geo.isovist`.
    - `isoPolyMeasures(xs, ys, ds, m, ox, oy, ks, segs)`: oklusivitas tidak menghitung tepi yang titik tengahnya pada dinding yang dikenai (definisi depthmapX, `salalib/isovist.cpp`). Pada galeri turun rata-rata 2,3 mm (maks. 12,8 mm).
    - Bug diperbaiki: `buildSegGrid` `cellsOf` dulu tidak membatasi a/c ≤ gw−1/gh−1, sehingga dinding tepi kanan/atas tak terdaftar.
    - Kecepatan per sel (1 utas): kota 1,8 km (54.400 dinding) 88 → 10 md; kota 1 km 6–7×; bangunan bertumpuk 13–15×; aula 3.000 kolom 3×.
  - **Perkiraan waktu terukur** (`app3_analysis.js`):
    - `isoCostSample` (≤ 24 sel, pemanasan 8, ≤ 0,6 s; cache `ISO_COST` per sidik dinding+isian) dan `visCostSample` (VisTask ≤ 16 sel asal, indeks lokal tanpa menyentuh status VGA; `VIS_COST`).
    - `visSeconds` (skala n^1,5 untuk n lain), `isoSeconds`; `estimateVGA` → `{t, tIso, tVis, …}`. `VGA_K.vis` hanya cadangan; `targetCells` dihapus.
    - `checkVgaBudget` (kini juga untuk VGA isovist-saja): dialog bila > 30 s menawarkan sel lebih besar (`suggestCellSize` = ukuran bulat terkecil dengan perkiraan ≤ 40 s), **Tanpa properti isovist** (bila tIso > 25% atau > 20 s), Tetap jalankan (tombol utama), Batal.
    - `runVGA` mencatat `secs, estSecs, graphSecs, graphEstSecs, isoSecs, isoEstSecs, isoCheck` di `logRun`; toast selesai menyebut waktu nyata dan perkiraan.
  - **Validasi di aplikasi:** `isoValidate` menghitung ulang 12 sel dengan `isoRefMeasures` (batas 10⁻⁴) → toast, `S.vga.isoCheck`, baris *Isovist cepat vs lengkap* di tabel Validasi laporan.
  - Uji di browser pada kota sintetis 0,55 km (4.900 dinding, 10.341 sel): perkiraan isovist 12 dtk vs nyata 11 dtk; total 1 mnt 26 dtk vs nyata 57 dtk (graf diperkirakan ±1,5× lebih tinggi, konservatif).
  - Validasi depthmapX: definisi oklusivitas dicek dari kode sumber; perbandingan angka dengan depthmapXcli kemudian dilakukan di Tahap B (1.17.0).
- **1.9.1:**
  - Permintaan: jangan hilangkan centang *Properti isovist* otomatis untuk OSM; serahkan keputusan ke mahasiswa (mis. studi jalur evakuasi membutuhkan isovist kawasan; waktu lama adalah konsekuensi pilihan).
  - `osmInsert` (`app7_osm.js`): centang `#vgaIso` tidak diubah. Bila tercentang, toast menambahkan informasi bahwa perhitungan bisa lama dan perkiraan ditampilkan sebelum VGA. Listener di `osmInit`: saat dicentang pada peta OSM → toast informasi (tipe `ok`, menyebut jalur evakuasi).
  - Teks netral: `TIPS`/`TIPS_SIMPLE['#vgaIso']` ("Anda yang memutuskan"), `INFO.vgaIso` (arti Max Radial, Area, Min Radial, Occlusivity, Drift untuk jalur evakuasi), dialog perkiraan ("Tetap jalankan bila bidang pandang penting…").
  - e2e *Peta OSM*: centang harus tetap tercentang setelah OSM disisipkan; uji mutasi (memasang lagi penghilangan otomatis) membuat skenario gagal.
- **Baru di 1.10.0 — validasi independen di laporan:**
  - Permintaan: metode validasi dan perhitungannya harus dilampirkan di setiap laporan analisis — tabel pembanding hasil analisis vs hasil validasi, % selisih, mean error, regresi, akurasi; semua data, algoritma, dan rumus dilampirkan agar bisa diperiksa ulang. Mahasiswa tidak boleh langsung percaya hasil aplikasi.
  - `dev/src/validate.js` (objek `Val`, modul murni, ekspor Node). Modul ini TIDAK memanggil fungsi analisis aplikasi.
    - `Val.compare`: ME, MAE, RMSE, maks |e| + id, MAPE, % identik (≤ 1e-9·max(1,|v|)), sesuai (≤ 0,01 %), OLS app = a + b·val → b, a, R². NaN di kedua sisi dihitung sama.
    - `Val.sample`: urut menurut kunci, ambil kuantil (j+½)/K.
    - `Val.wallIndex` + `Val.losBlocked`: grid + DDA, hanya sel yang dilewati garis.
    - `Val.vgaGraph`, `Val.vgaMeasures`: BFS pada daftar tetangga atau pada bit-baris (`row`/`W`).
    - `Val.isoPrepare`/`Val.isovist`/`Val.isoMeasures`: *brute force* (ujung + silangan dinding); dinding segaris → sinar berhenti di ujung terdekat; uji oklusivitas memakai indeks.
    - `Val.axialGraph`/`edgeDiff`/`axialMeasures`/`axialChoiceExact` (menghitung jalur)/`axialChoiceTotal` (kekekalan Σ(d−1)).
    - `Val.segAngles`; `segTulip` (TD dalam satuan sudut: bin ÷ ((TB−1)/2)); `segAngular` (definisi segmangular, fround, FIFO); `segExact` (definisi eksak); `segChoiceExact` (urutan Kahn pada DAG, aman untuk bobot 0).
    - `Val.jgraph`, `Val.ols` (Gauss–Jordan).
  - `dev/src/app18_validate.js`:
    - `valRunAll(K)` → `VAL.last`; cache per analisis (sidik + K + dinding + bahasa laporan).
    - `valVGA`: pemeriksaan graf semua pasangan bila n²·min(W,40) ≤ 1,5e8, selain itu baris sampel. Tanpa matriks → validator membangun graf sendiri bila ≤ 4e8.
    - `valAxial`: semua garis bila ≤ 2.000. `valSeg`: semua segmen bila ≤ max(300, K); choice eksak bila ≤ 800.
    - `valIsoPoint`, `valIsoPath` (lewat `valIsoOne`: > 1.500 dinding → poligon `isoRefMeasures` + rumus validator), `valJgraph`, `valModel`.
  - Laporan:
    - `rpValSection(key, o)` di setiap bab (`rpSecMap`, `rpSecIsoPath`, `rpSecJgraph`, `rpSecModel`);
    - `rpSecValSummary`: bab "Validasi independen" + isovist titik;
    - `rpSecValAppendix`: Lampiran D;
    - `valWorked`: contoh hitung manual VGA/axial/J-graph;
    - opsi `rpSecRecheck` dan `rpValK` (dengan `INFO.rpValK`), tombol `#rpValCsv` → `valCSV()`;
    - CSS `.vok/.vbad/.vexp`; perbandingan dengan pendekatan depthmapX memakai `group: 'exact'` (ditandai <sup>e</sup>).
  - **Temuan validator:**
    - Sel galeri yang segaris dengan dinding (64 dari 3.896): aplikasi sudah mengikuti depthmapX ("duri" ke ujung dinding terdekat); validator awal yang menyimpang, dan sudah diperbaiki.
    - Aturan oklusivitas di `isoPolyMeasures` dipertegas: dinding yang garisnya melewati titik pandang bukan bidang terlihat. Sebelumnya hasil bergantung pada hitK di sudut. Galeri tidak berubah; 1 dari 620 titik uji acak berubah 0,65 m.
  - Pendekatan depthmapX vs definisi eksak (dilaporkan sebagai pendekatan, bukan bug):
    - choice axial resmi: Σ identik; R² per garis 0,95 (peta acak) / 0,22 (grid UPM) → laporan menyarankan mode eksak untuk penelitian;
    - choice tulip: R² 0,94–0,99;
    - sudut penuh: MAPE 0,6 %;
    - metrik 512 bin: maks. 0,01 %.
  - Kinerja: kota 10.341 sel / 4.900 dinding → validasi 1,2 s (semula 89 s; hambatannya uji tepi isovist tanpa indeks).
  - Uji:
    - `dev/test/validate.test.js` (ikut `npm test`);
    - e2e `sc_recheck`: isi laporan, CSV (lewat `window.__dl`), laporan EN, uji mutasi (Visual Entropy +1 % di satu sel tertangkap tepat; bias +1 % → b = 1,01);
    - `sc_report` juga memeriksa axial/segmen/model;
  - Dokumen: `docs/VALIDASI.md` (baru), LAPORAN, README, KESESUAIAN (titik segaris dinding), CHANGELOG.

- **1.11.0 — Tahap A evaluasi (rapikan repo + ekspor untuk publikasi):**
  - Permintaan: evaluasi 18 Des 2026 menemukan butir ketentuan yang belum terpenuhi (parameter di file ekspor, ekspor SVG peta, ekspor scatter, rujukan rumus di komentar) dan repo berantakan. Pengguna memilih Tahap A.
  - `dev/src/app19_export.js` (masuk daftar build): `exportParamLines(A, {display})` memakai `rpSettingsText`/`rpRunName`/`rpLastRun` (app12) dengan `RP.lang` sementara = bahasa UI; `XL(id, en)` untuk teks isi file. Run utama terakhir per peta (`EXP_RUNS`) + step/agen sesudahnya.
  - CSV: `exportCSV` menaruh `exportParamCSV` (`# …`) di atas; `{plain: true}` = tabel saja (dipakai ekspor pedmov UPM). `parseCSVText` (app9) dan `Geo.parseLinesText` melewati baris `#`.
  - PNG: `exportPNG({noParams})`; `exportPNGAddFooter` menambah pita parameter di bawah kanvas.
  - SVG: `buildMapSVG` (seluruh `expBBox`, lebar 1400 px, sel VGA digabung per baris per warna, `shape-rendering=crispEdges`), `exportSVG`.
  - Scatter: `scatterData`, `buildScatterSVG` (maks. 60.000 titik), `buildScatterCSV`, `svgToPNG`, `scatterExport(kind)`; tombol `#scPng/#scSvg/#scCsv` di index.html.
  - Komentar rujukan rumus di `worker.js` (blok sebelum `dValue`, Control/Clustering) dan `app3_analysis.js` (NAIN/NACH).
  - Repo: hapus duplikat di akar (index.html, 9 MD, README (1).md, _headers lama, contoh/, sintaksruang.zip); PNG ke `docs/gambar/`, contoh laporan ke `docs/contoh/`; `.gitignore`.
  - Uji: e2e `sc_export`; CSV tabel-saja identik byte dengan 1.10.0 untuk VGA/axial/segmen contoh.
- **1.12.0 — Periksa & rapikan jaringan garis:**
  - Permintaan: data jalan OSM sering tidak saling tersambung (garis putus); pengguna minta tombol yang mengevaluasi apakah garis sudah sesuai garis axial dan saling terhubung, merapikan otomatis, lalu melaporkan apakah data sudah bisa dianalisis. "Bila data yang dikirim salah, analisisnya pasti salah"; depthmapX hanya mengandalkan keterampilan pengguna. Rencana disetujui (opsi lengkap).
  - `dev/src/netcheck.js` (murni, digabung setelah geom.js di build; Node: `require('./netcheck.js')` mengembalikan Geo): `SegIndex` (grid ruas), `Geo.netCheck(lines, {model 'axial'|'node', tol, snap, level, unlinks, links, box})` → `{issues[{type gap|cross|bridge|dup|overlap|tiny, key, lines, x,y,tx,ty,d,how}], counts, comps (urut panjang; comp[i]; gap ke utama), freeEnds, dead{total,edge}, pseudoRatio, reasons, status ok|note|bad}`. `jt` = max(tol, 1e-7·diag) sama dengan `Geo.buildSegmentMap`; model node membuang garis ≤ jt dari sambungan (seperti buildSegmentMap).
    - Celah: ujung bebas, kandidat ≤ snap yang TIDAK tercapai lewat jaringan dalam max(3·snap, 4·jt) (kait/tikungan bukan celah). Sasaran: (node) potong sendiri di perpotongan → `trim`; sinar searah garis → `extend`; titik terdekat → `snap`; ujung garis lain ≤ ¼ snap dari sasaran dipakai (`node`). Dua ujung berhadapan → satu temuan.
    - Status: bad bila ada temuan atau kelompok di luar utama ≥ 5% panjang; note bila kelompok kecil atau (axial) titik semu > 20%.
  - `Geo.netRepair(lines, opt, ch)` → `{segs, src (indeks garis asal; −1 sambungan), level, unlinks [[p,q,x,y]], links, changes, before, after, mergeInfo}`. Tahap 1–2 diulang ≤ 3× (bersih → celah/persilangan ≤ 5 putaran → ≈0), 3 jembatan→unlink (axial), 4 kelompok keep|connect|remove, 5 `Geo.mergeChains` opsional (garis berlevel/unlink/link/sambungan dikunci). Unlink/link lama dipetakan ulang ke potongan yang bersilangan dekat titik semula. Idempoten (diuji).
  - `Geo.osmLevel`, `Geo.layerLevel`; `parseOverpass` menaruh jalan `bridge`/`tunnel`/`layer≠0` di layer `…_JEMBATAN`/`…_TEROWONGAN` (properti `level`, ikut simpan/muat proyek).
  - `dev/src/app20_netcheck.js`: objek `NET`; panel mengambang `#netPanel` (bukan modal); `netCollect` (urutan = segsByRole), `netModelFor(kind)` (seg: centre & !split → node), `netSnap` (OSM 5 m; CAD 2% median, dibulatkan; `data-user` bila diketik), `netBox` (kotak OSM terakhir dari `S.runs`), `netRunCheck`, `netRender`, `netPreview`/`netApply` (layer `… (rapi)` setelah layer asal, asal → ignore + hidden, `SAMBUNGAN (rapi)`, S.links diganti, undo `{type:'netfix'}` → `netUndo` dari `undo()` app2), `netDraw` (renderPane), `netGuard(kind)` (runAxial/runSeg; dialog; `NET.ack` = sidik data; `localStorage sr_netguard=off`), `netAfterOsm` (osmInsert), `netCSV`, `rpSecNet` (bab setelah Pendahuluan; verifikasi `Val.netTopo` ≤ 4.000 garis), `INFO.netcheck`. Run log `netcheck`/`netfix` + teks di `rpSettingsText`/`rpRunName`. Rerender bahasa: `i18nRerender` → `netRender`.
  - `Val.netTopo(lines, model, tol, unlinkKeys, links)` (validate.js): komponen & ujung bebas brute force (model node: gabungan transitif ujung ≤ jt).
  - Temuan: contoh *Jaringan jalan* punya 4 undershoot (0,17–1,6 m) → contoh tidak diubah (acuan depthmapX).
  - Uji: `dev/test/netcheck.test.js` (ikut `npm test`); e2e `sc_netcheck` (`new_page(b, netguard=True)`; skenario lain memasang `sr_netguard=off` agar tanpa dialog). Dunia OSM tiruan: jalan utara–selatan dipindah ke grid titik barat–timur (lon +0,0015) agar simpang = titik bersama.
  - Dokumen: `docs/PERIKSA_JARINGAN.md`.

- **1.13.0 — log aplikasi:**
  - Permintaan: log file, perintah yang dijalankan, tanggal dan jam mulai, durasi setiap eksekusi (HH:MM:SS). Dipakai juga sebagai bukti kinerja untuk artikel jurnal (aplikasi pembelajaran space syntax; analisis axial seluruh Kota Pontianak cepat dan tidak blank out).
  - `dev/src/app22_log.js` (objek `ALOG`; app21 dipakai fitur peta satelit/sirkulasi). Kait di `withBusy` (begin/end/reject) dan `logRun` (onRun). `ALOG.instant` untuk isovist titik. `S.runs` tidak diubah.
  - Jeda layar: rAF + PerformanceObserver longtask selama perintah; tab tersembunyi tidak dihitung.
  - localStorage `sr_execlog_v1` (2.000 baris, 200 sesi). Dialog `#logModal`, tombol `#btnLog`, opsi laporan `#rpSecLog` → `ALOG.reportSection()`.
  - Panduan: `docs/LOG_APLIKASI.md`. e2e: skenario *Log aplikasi*.

- **1.14.0 — peta latar satelit + garis sirkulasi tambahan:**
  - Permintaan: tampilan peta satelit untuk mencocokkan jalan dengan kondisi nyata, dan menambah garis sirkulasi (gang, jalan setapak, dll.) yang belum terbaca OSM agar analisis lebih detail. Rencana: `RENCANA_PETA_SATELIT_SIRKULASI.md` (disetujui).
  - `dev/src/app21_sirkulasi.js`: `BASEMAPS` (osm / sat / satlabel; Esri World Imagery + Reference/World_Transportation + Reference/World_Boundaries_and_Places, CORS `*`), `setBasemapSrc`, `basemapTileError`. `S.basemap.src` (ikut proyek). app7: `getTile(z,x,y,cb,src)` cache per sumber, `basemapLayers`, `basemapAttribution()` (dipakai `drawOsmAttribution` dan lembar pengamatan app9).
  - Alat `drawPath` (tombol G): `pathSnap` (simpul lalu badan garis, hanya layer axial terlihat), `pathClick`, `pathCommit` (belah jalan di titik ◆ dan di persilangan bila `PATH.cross`; level ≠ 0 dilewati), undo `{type:'path', before, created, layerId, splitPts0}` → `pathUndo` dari `undo()` app2. Layer `Tambahan – <jenis>`: `L.added` (gang/setapak/lingkungan/kendaraan/lain), `L.addedSrc` (peta latar saat menggambar), `L.addedTime`, `L.splitPts` (titik belah pada data asli). Semua ikut simpan/muat proyek dan disalin ke layer `(rapi)` oleh netcheck.
  - `pathRefreshSplits()`: titik belah dipasang hanya bila ada layer tambahan terlihat yang punya simpul di titik itu; bila tidak, `pathUnsplit` menggabung a→p, p→b kembali menjadi a→b (hanya bila tepat 2 potongan, satu layer, segaris). Dipanggil dari centang `#pathUse`, daftar layer (app4) dan menu layer (app5).
  - `pathTagModel(M, 'axial'|'seg')` (dari runAxial/runSeg): kolom `Added Line` lewat pencocokan titik tengah ke ruas tambahan (hash grid 5 m). Laporan: `pathReportText()` (Data + Metode), `pathReportRef()` (pustaka Esri bila digambar di atas satelit). Log: `ALOG.instant('path', …)`.
  - e2e: `sc_sirkulasi` (rute `server.arcgisonline.com` tiruan). Dokumen: `docs/PETA_SATELIT_SIRKULASI.md`.

- **1.15.0 — ganti jenis/layer garis dari panel Terpilih:**
  - Permintaan: setelah garis dibuat, jenis garis dan layer bisa diganti lewat panel kanan *Terpilih* (dropdown), tanpa menggambar ulang. Pengguna juga bertanya garis tambahan "ditafsirkan sebagai apa": jawabannya, jenis hanya label; analisis memperlakukan semua garis berperan axial sama.
  - app21: `pathSelPanel()` (dipanggil `refreshSelection` app4 bila tab Denah dan `S.planSel` berisi), `pathMoveSel('k:<jenis>'|'l:<id>')` (undo `{type:'relayer', before, created, roles}` → `pathUndo`; `splitPts` ikut pindah antar-layer tambahan; `pathRefreshSplits`), `pathSetRole` (→ `setLayerRole`, yang kini memanggil `pathRefreshSplits` untuk layer tambahan), `pathSelectChain()` (simpul berderajat 2 di layer yang sama). CSS `.selform`.
  - e2e: `sc_relayer`.

- **1.16.0 — koordinat lokasi penelitian di laporan:**
  - Permintaan: koordinat lokasi yang dianalisis tercantum di laporan agar lokus/posisi studi diketahui saat menulis jurnal.
  - `dev/src/app23_lokasi.js`: `locInfo()` (geoRef → pusat & batas dari `planBBox`; selain itu `S.locManual`), `locParse`, `locLine` (sampul + `exportParamLines`), `locMapImage()` (dua panel ubin OSM, dihitung di `reportBuild` → `RP.locImg`), `locReportSection()` (dipanggil `rpSecIntro`), `locMethodText()` (`rpSecMethods`), isian `#rpCoord` (`locSyncUI` di `reportOpen`). `S.locManual` ↔ proyek `P.loc`; dikosongkan di `resetAll`. Nama `LOC` sudah dipakai app0 (fungsi locale), jangan dipakai lagi.
  - `geom.js`: `Geo.utmZone`, `Geo.toUTM` (Snyder 1987), `Geo.dms`. Uji `dev/test/lokasi.test.js` (acuan pyproj). e2e `sc_lokasi`.

- **1.17.0 — validasi ulang Tahap B + Choice segmen identik dengan depthmapX:**
  - depthmapXcli 0.8.0 dan 0.10.0 bisa dibangun dari kode resmi di Linux (hapus `add_subdirectory` GUI/uji di `CMakeLists.txt`, `make depthmapXcli`). 0.8.0 = 0.10.0 untuk VGA, isovist, segmen.
  - `Geo.orientLinesLikeDepthmap` (geom.js), dipanggil di awal `Geo.buildSegmentMap`: garis dibalik bila x1 > x2 (atau x1 = x2 dan y1 > y2), seperti konstruktor `Line` depthmapX. Penomoran segmen menentukan urutan kunjungan tetangga → Choice pada jalur kembar. `geomSig` segmen diberi penanda `orient-dmx` agar peta segmen proyek lama dibuat ulang.
  - Axial: Choice dan Total Depth garis dengan Node Count ≤ 1 = NaN (depthmapX: −1).
  - Uji: `dev/test/fixtures/dmx_a2_tulip8.json` (ekspor depthmapXcli 0.8.0) di `algo.test.js`. Hasil lengkap & penyebab selisih isovist/VGA: `docs/VALIDASI_TAHAP_B.md`; paket skrip di luar repo (`paket_validasi_tahap_b.zip`).

- **1.18.0 — Jelaskan nilai ini + simpan otomatis:**
  - Permintaan: evaluasi ulang 1.16.0 (tujuan paper Q1: alat belajar) → prioritas "Jelaskan nilai ini" dan simpan otomatis. Pengguna menyetujui.
  - `dev/src/app24_explain.js` (`var EX`): tombol `exButton(A)` di `refreshSelection` (app4), `explainOpen/Close`, penelusuran kedalaman kedua (`exDepthVGA` BFS di `V.matrix`, `exDepthAxial`, segmen `segStepDepthOfficial(...,'angular')`), cincin di peta `exDraw(g,T)` (dipanggil `renderPane` app2), panel `#exPanel`, cek `exCheck` (tol. relatif 1e-9), `exSync` menutup panel bila model/pilihan berubah (identitas `EX.model` + `V.version`).
  - `dev/src/app25_autosave.js` (`var AS`): IndexedDB `sintaksruang`/`kv`/`last`, `projectObject()` (diekstrak dari `saveProject` di app4), `asOffer` saat mulai, pil status `#asPill` dibuat dinamis (jangan di HTML statis). Flag `localStorage sr_autosave=off`.
  - e2e: `new_page(..., autosave=False)` default memasang `sr_autosave=off`; skenario `sc_explain`.
- **1.19.0 — Bantuan → Validasi dengan depthmapX:**
  - `dev/src/app26_validasi.js` (`var VB`, `VL(id, en)` untuk teks dwibahasa tanpa kamus): `HELP.validasi` berupa fungsi; `showHelp` di app4 kini menerima fungsi dan memanggil `VB.bind()`.
  - Uji ulang: `VB.runTests` memuat DXF dari `public/validasi/`, mengatur form seperti `app_run.py` Tahap B, menimpa `netGuard` sementara (dikembalikan di `finally`), lalu `VB.compare` (port `compare.py`) terhadap CSV asli depthmapXcli.
  - Data tabel: `dev/src/validasi_data.js` dibuat `node dev/gen_validasi.js` dari `docs/validasi/hasil_per_kolom_tahap_b.csv`. Jangan edit manual.
  - e2e: skenario `sc_validasi`. Modul berikutnya mulai `app27`.
- **1.20.0 — Unduh OSM bertahap, ekspor DXF untuk depthmapX, peta lokasi bertingkat + satelit:**
  - Permintaan pengguna: wilayah sampai 10 × 10 km (25 petak 2 km); peringatan risiko lag/hang untuk bangunan > 4.000 m (bukan larangan); DXF gambar dasar untuk analisis ulang di depthmapX; peta lokasi pulau → provinsi → lokasi + citra satelit di laporan.
  - `app7_osm.js`: `OSM_W_MAX = 10000`, `OSM_W_BLD_MAX = 4000`, `OVP.tileM/gap/cache`, `osmTileN`, `ovpPlan` (n × n petak → `ovpPlanOne` per petak, `job.tile`), `osmDownload` (cache per bagian `ovpJobKey`, bagian gagal dikumpulkan → galat `partial`, kisi `#ldTiles`), dialog peringatan bangunan di `osmInsert`, `logRun('osm', {tiles, tileM})`. Untuk lebar ≤ 2.000 m alurnya sama persis dengan 1.19.0.
  - `app27_dxfdasar.js` (`var DXB`: CRC-32 + ZIP *stored*; `dxbParts/dxbBuild/dxbReadme`, `exportDepthmapDXF`). Diuji dengan depthmapXcli 0.10.0 (lihat `docs/EKSPOR.md` 1a).
  - `app23_lokasi.js`: `locAdmin` (Nominatim reverse zoom=5 + polygon; Overpass `is_in` place=island), `locMultiImage`, `locSatImage`, `locExtraFigures`; opsi laporan `#rpSecLocMulti`, `#rpSecSat`. `LOCX.cache` per titik+bahasa.
  - e2e baru: `sc_osm_tiles`, `sc_dxf_depthmap`, `sc_locmaps`; mock `ISLAND` (is_in) dan ubin `server.arcgisonline.com`. Modul berikutnya mulai `app28`.
- **1.25.0 — Bangunan Google Open Buildings:** kategori `gob` di dialog OSM (`#osmCats`, pilihan `#gobOpts`: `#gobConf`, `#gobMode`). `gob` tidak lewat Overpass: `osmOvpCats(cats)` membuangnya sebelum `ovpPlan`/`osmDownload`; sesudah unduh OSM, `gobAddToResult` (app29_gob.js) mencari negara (Nominatim reverse zoom 3, cadangan kotak Indonesia), `gobDownload` membaca `Geo.GOB.url(iso)` (FlatGeobuf VIDA di data.source.coop, CORS `*`, HTTP Range) per petak `osmTileN` dengan `GOB.cache`, menggabung per id fitur, menyaring `bf_source = google` + confidence (`Geo.gobPolys`), membuang yang tumpang tindih dengan bangunan OSM bila mode `fill` (`Geo.gobDropOverlap`, uji titik berat dua arah, kisi 0,0005°), lalu `Geo.gobToLayer` → layer `GOOGLE_BANGUNAN` (peran wall). Catatan `logRun('osm', {gob: {n, dropped, minConf, mode, iso, ...}})` dipakai `rpSettingsText`, laporan (data, metode, rujukan Sirko 2021 + VIDA 2024, kaki), `exportParamLines`, dan BACA_SAYA DXF. Atribusi peta: `basemapAttribution` + `gobPresent()` (berdasarkan nama layer). Library `public/lib/flatgeobuf-geojson.min.js` (4.8.0, BSD-3) dimuat lazy. Uji: `dev/test/gob.test.js` (fixture `gob_pontianak.json` = data asli VIDA vs CSV Google), e2e `sc_gob` (fixture `gob_malioboro.fgb` dari `dev/test/make_gob_fixture.py`, route dengan Range). Rincian & validasi: `docs/BANGUNAN_GOOGLE.md`. Modul berikutnya mulai `app30`.
- **1.25.1 — Belokan nyata tidak ditandai:** `netDraw` (app20) kini hanya menggambar kandidat gabung (`M.on[j]`) sebagai titik oranye; titik semu lain (belokan nyata) hanya digambar bila `netShowBends()` (localStorage `sr_net_bends = on`, kotak `#netShowBends` di `netMergeHintHTML`) sebagai lingkaran abu-abu kecil. Bila `M.n = 0` dan `M.total > 0`, petunjuk dan toast `netApply` menjelaskan bahwa sisa titik semu adalah belokan yang tersambung, bukan celah. e2e `sc_netmerge` memeriksa jumlah piksel oranye setelah terapkan. Modul berikutnya `app31`.
- **1.26.0 — Benchmark durasi:** `app31_benchmark.js` (`var BN`), kelas `Trace` dan objek `BT` di app1. `BT.bench = true` mematikan pop-up, toast, dialog, log, dan laporan kemajuan, lalu fungsi analisis biasa (`runVGA`, `runAxial`, `runSeg`, step depth, `agentStep`) dijalankan pada `S.vga/S.axial/S.seg` baru; keadaan pengguna dikembalikan `BN.restore`. Fungsi analisis baru harus memanggil `BT.start()`, `TK.phase('graf'|'hitung'|'tampil')`, dan `BT.done(TK)`. Uji: `sc_benchmark`, `dev/test/banding_versi.py`, `dev/test/benchmark_peramban.py`. Modul berikutnya app32.
- **1.24.0 — Bantuan → Kuesioner & tes penelitian:** `dev/src/app28_riset.js` (`var RS`, `RSL(id, en)` untuk teks dwibahasa; nama `RL` sudah dipakai app12). `HELP.riset` berupa fungsi; `showHelp` (app4) memanggil `RS.bind()`. Kode peserta anonim `RS.buatKode` (2 huruf nama ibu + tanggal lahir + 2 angka HP → `SI0715`), hanya kodenya disimpan di localStorage `sr_riset_v1`. Tombol membuka Google Form lewat tautan *pre-filled* (`RS.urlForm`: kode, kelas, versi; SUS + `RS.ringkasLog()` dari ALOG bila dicentang). Alamat formulir di `public/riset_config.js` (`window.SR_RISET`, dimuat `<script src>` terpisah, jadi bisa diganti tanpa build; `null` = belum diatur). Alamat `?kelas=…` mengisi kode kelas, `?riset=1` membuka halaman. Google Apps Script pembuat formulir + rekap: `docs/riset/SintaksRuang_Formulir.gs`; isi soal & cara skor: `docs/riset/KUESIONER_TES.md`. e2e `sc_riset`. Modul berikutnya mulai `app29`.
- **1.23.0 — Gabung titik semu per kelas jalan:** (1) Saran oranye di panel *Periksa & rapikan*: `netMergeProbe` (app20) menjalankan `Geo.mergeChains` pada data asli dan menandai tiap titik semu (penuh = digabung, lingkaran = belokan nyata); pratinjau menggambar garis asli yang diganti (`P.gone`, oranye putus-putus) dan titik yang hilang (`P.goneNodes`). (2) Impor OSM: satu layer per kelas jalan (`Geo.ROAD_CLASSES` di geom.js: arteri `OSM_JALAN_UTAMA`, kolektor `OSM_JALAN_KOLEKTOR`, lokal `OSM_JALAN_LOKAL`, lingkungan, servis `OSM_JALAN_SERVIS`, pejalan) dengan `L.cls`; `Geo.layerClass(L)` juga mengenali nama layer lama/(rapi)/_JEMBATAN. Tag `width`/`est_width` (meter) → `S.osmW` (Map lineKey → lebar, disimpan di proyek `osmW`, diteruskan ke garis hasil netApply). (3) Simpangan per garis: lebar/2 > kelas (`netClsEps`, bawaan = eps tabel, ubahan pengguna di localStorage `sr_cls_eps`) > kotak umum (3 m untuk OSM+axial, 1 lainnya). `Geo.mergeChains` menerima larik eps per potongan (rantai memakai nilai terkecil); `Geo.netRepair` menerima `ch.mergeEps` (properti tak-terhitung agar tidak masuk JSON/log; `ch.clsEps` yang dicatat). (4) Laporan (rpSecNet) menulis simpangan per kelas + pernyataan bahwa nilainya asumsi. (5) `PATH_KINDS` (app21) punya `osm/width/eps/desc`; nama kelas & lebar tipikal tampil di daftar layer (`layerClassShort`), dropdown Terpilih, dan alat gambar (`#pathKindDesc`). Alasan: pengguna melihat simpangan 1 m tidak menggabung apa pun dan kelas jalan tidak disebut di aplikasi.
- **1.22.0 — Kelompok terpisah berpendar:** di panel *Periksa & rapikan jaringan*, klik item *Kelompok terpisah* tidak lagi zoom; `NET.csel` dipilih (`netCompSelect`), garisnya berpendar oranye lewat loop `requestAnimationFrame` (`netGlowStart/Stop`, ±25 fps, berhenti saat dipilih ulang/panel ditutup/diperiksa ulang) dan digambar di `netGlowDraw` (kelompok < 40 px diberi lingkaran berdenyut). Klik ganda = `netZoomTo` ke kelompok. Klik temuan (celah dsb.) tetap zoom.
- **1.26.1 — Terapkan tanpa centang gabung:** `netApply` (app20) memanggil `netAskMerge(M)` bila tidak ada perubahan, `NET.mp.n > 0`, `#netFixMerge` tidak dicentang, dan model axial: dialog `ask` dengan tombol *Centang & gabungkan* (mencentang, memanggil `onchange`, lalu `netApply` lagi). Toast "tidak ada yang perlu dirapikan" kini memakai `M.total - M.n` (bila dicentang) sebagai jumlah belokan. Uji e2e di `sc_netmerge`.
- **1.21.0 — Perbaikan zoom + lengkapi peta OSM:**
  - `app2_view.js`: `paneW()`, `fitK()`, `zoomAt` berpusat di panel kursor (tampilan Bandingkan) dan dibatasi 1/20…20.000 × paskan; `wheelFactor` (batas delta, cubit ctrlKey); `gesture*` Safari; `zoomFit` memakai lebar panel.
  - `geom.js`: `Geo.clipT` (Liang–Barsky, dipakai `clipSeg`), `Geo.clipOutsideRects`, `Geo.snapEnds`.
  - `app7_osm.js`: `osmBBoxOf`, `osmAreas()` (kotak lokal dari `S.runs` osm; `bbox` kini ikut disimpan), `osmExtendDir` (tombol `#osmExt`), mode dialog `extend` → `osmExtendApply` (undo `osmext` → `osmExtendUndo`).
  - e2e baru `sc_zoom_extend`.
- **1.27.0 — Presentasi 3D:** `present3d.js` (geometri murni `Geo.p3*`, `Geo.osmContext`, `Geo.terr*`; digabung setelah netcheck.js) dan `app32_presentasi.js` (`var P3`, `P3L(id,en)`). Data baru di file proyek: `osmX` (nama jalan, tinggi, pohon, tempat aktivitas) dan `p3` (pengaturan + kisi elevasi). `S.p3` harus tetap objek yang sama selama mode terbuka (penangan tombol menyimpan rujukannya). Pustaka `public/lib/three-presentasi.min.js` dibuat dari `dev/three-presentasi.entry.js`. Warna wajib lewat `makeColorizer`. Modul berikutnya: app33.
- **1.28.0 — Lembar perbandingan denah:** `app33_banding.js` (`var BD`; varian = salinan hasil, `P.variants`), `app34_proses.js` (`var PP`), `ThruTask` di worker.js, `JG.splits`/`JG.names` di app17, `sampleOffice` di app4. Through Vision meniru dua sifat depthmapX (diagonal dilewati, nomor grid digeser 1); jangan "dirapikan". Rincian: `LEMBAR_PERBANDINGAN.md`. Modul berikutnya: app35.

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

README, CHANGELOG, LICENSE (GPL-3.0), `dev/i18n/README.md`, dan di `docs/`: SOP_UPM, PANDUAN_BELAJAR, LAPORAN, VALIDASI, J_GRAPH, ANIMASI_ISOVIST, TUTORIAL_UCL, SISIPKAN_PETA_OSM, PERIKSA_JARINGAN, LOG_APLIKASI, PETA_SATELIT_SIRKULASI, KESESUAIAN_DEPTHMAPX (bagian 2.2a: metode isovist cepat + validasi), CAKUPAN_TUTORIAL, LEMBAR_PERBANDINGAN, PRESENTASI_3D, BENCHMARK, VALIDASI_TAHAP_B, VGA_LANJUT_DAN_GARIS_OTOMATIS (1.29.0), VALIDASI_TAHAP_C (1.29.1).

## Preferensi pengguna

- Selalu sertakan file MD.
- Kirim zip berisi semua file untuk GitHub.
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
