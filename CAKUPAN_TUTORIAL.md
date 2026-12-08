# Cakupan tutorial UCL Space Syntax di SintaksRuang

Status per 8 Desember 2026 (SintaksRuang 1.3).

Daftar tutorial diambil dari menu samping halaman *Software & tutorials* spacesyntax.online, sesuai tangkapan layar yang dikirim. Hanya tutorial yang isinya sudah dikirim (tangkapan layar, PDF, atau arsip materi) yang bisa dicocokkan langkah demi langkah. Materi Urban Performance Model diterima dalam arsip `space_sintax.zip`, dan rujukan isovist/VGA dari Turner, Doxa, O'Sullivan & Penn (2001).

Tanda: ✅ sudah masuk · 🟡 sebagian · ❌ belum · ❔ isi belum diterima

## depthmapX

| Tutorial | Status | Keterangan |
|---|---|---|
| Getting started in depthmapX | ❔ 🟡 | Isinya belum diterima. Langkah dasar (buka, impor DXF, navigasi, simpan) sudah ada di *Bantuan → Mulai cepat*, tetapi belum dicocokkan dengan halaman ini. |
| Urban spatial analysis tutorial | ✅ | Ke-13 langkah bisa diikuti: impor, peta axial, unlink, peta segmen (stub 40%), tulip + choice, radius metrik, Add/Edit Column NACH. Lihat [TUTORIAL_UCL.md](TUTORIAL_UCL.md). |
| Building spatial analysis tutorial | ✅ | Set grid, fill, visibility graph, analisis global. Lihat [TUTORIAL_UCL.md](TUTORIAL_UCL.md). |

## QGIS Space Syntax Toolkit

| Tutorial | Status | Keterangan |
|---|---|---|
| Getting started in QGIS | ❌ | Tutorial untuk program QGIS, di luar cakupan aplikasi browser. Yang sudah ada sebagai jembatan: impor GeoJSON dan ekspor GeoJSON/CSV untuk dibuka di QGIS. |
| Getting started in SSx Toolkit | ❌ | Plugin QGIS. Analisis yang dijalankan toolkit (axial/segmen lewat depthmapX) sudah ada di SintaksRuang, tetapi alur kerjanya belum dipetakan. |

## Draft — Urban Performance Model Tutorial

Kesepuluh bagian sudah masuk sebagai panel **6 · Model kinerja urban (UPM)**: setiap tahap punya SOP, tombol aksi, tanda ✔ otomatis, tombol (i), sorotan oranye, dan pemandu. Regresi yang di tutorial memakai JMP dikerjakan di jendela **Model regresi** dalam aplikasi. Rinciannya ada di [SOP_UPM.md](SOP_UPM.md).

| Tutorial | Status | Di SintaksRuang |
|---|---|---|
| Create segment map | ✅ | Peta segmen dari axial (stub 40%, unlink) atau dari as jalan OSM |
| Process spatial layout attraction measures | ✅ | *Terapkan pengaturan SOP*: Tulip 1024, Choice, radius metrik 400–10000,n; NACH/NAIN otomatis; NAChRN lewat rumus |
| Process transport/land use attraction measures | ✅ | Metric Step Depth dari segmen terpilih, impor titik CSV/GeoJSON, atau stasiun/halte OSM; nama kolom bebas (mis. `PT_metric_step_depth`) |
| Data collection | ✅ | Alat *Pasang gate* (`Gate_ID`), lembar pengamatan cetak, templat CSV |
| Data entry | ✅ | Tabel data (ketik/tempel dari Excel), impor CSV (Gate_ID/Ref/x,y/lat,lon), *Hitungan → per jam*, isi nilai untuk terpilih |
| Create urban form and urban performance tables | ✅ | Kueri gate berdata, ekspor tabel pedmov (CSV) |
| Visualise urban form and urban performance tables | ✅ | Natural breaks (Jenks) 8 kelas biru → merah, label nilai, sembunyikan tanpa nilai, tampilan berdampingan |
| Urban performance model construction | ✅ | Fit Y by X dan Fit Model (OLS), tabel ala JMP, VIF, pemeriksaan SOP otomatis |
| Urban performance model estimation | ✅ | Simpan kolom prediksi/residual, simpan model ke proyek, terapkan ke desain usulan |
| Urban performance model visualisation | ✅ | Berdampingan observasi \| prediksi atau eksisting \| usulan; ekspor PNG kedua panel |

## Draft — Open Space Map Visualisation

| Tutorial | Status | Keterangan |
|---|---|---|
| Open Space Map Visualisation | ❔ | Isi belum diterima. Kemungkinan memakai VGA (sudah ada) dan visualisasinya. |

## Ringkasan

- Sudah masuk penuh: **12 dari 16 halaman**:
  - Urban spatial analysis;
  - Building spatial analysis;
  - kesepuluh bagian Urban Performance Model.
- Belum: dua tutorial QGIS (di luar cakupan aplikasi browser; jembatannya adalah impor/ekspor GeoJSON dan CSV), *Getting started in depthmapX* (isi belum diterima, tetapi dasar-dasarnya ada di *Bantuan → Mulai cepat*), dan *Open Space Map Visualisation* (isi belum diterima).
- Untuk memasukkan sisanya, kirimkan isi halaman tersebut (tangkapan layar atau PDF).
