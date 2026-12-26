# Log aplikasi — riwayat perintah dan durasi

Sejak versi 1.13.0, SintaksRuang mencatat setiap perintah yang Anda jalankan: file yang sedang dibuka, tanggal, jam mulai dan selesai, durasi, status, ukuran data, dan "jeda layar". Log ini berguna untuk:

- **mahasiswa**: melihat kembali langkah yang sudah dikerjakan dan berapa lama setiap analisis berjalan;
- **dosen**: memeriksa proses kerja mahasiswa (log bisa dilampirkan di laporan A4);
- **peneliti**: bukti kinerja aplikasi yang bisa dikutip di artikel (waktu analisis, perangkat uji, tidak ada layar macet).

## Membuka log

- Menu **Bantuan → Log aplikasi (perintah & durasi)…**, atau
- tombol **🕒 Log** di baris status (kanan bawah).

Di dialog log Anda bisa memilih **Tampilkan** (sesi ini / hari ini / semua) dan **Jenis** (analisis, file & data, ekspor & laporan, atau hanya yang gagal / dibatalkan / ditolak).

## Arti kolom

| Kolom | Arti |
|---|---|
| No | Nomor urut perintah |
| Tanggal, Mulai, Selesai | Waktu di komputer Anda (zona waktu lokal) |
| **Durasi (HH:MM:SS)** | Lama perintah berjalan, jam:menit:detik, dibulatkan ke detik terdekat. Contoh `00:03:25` = 3 menit 25 detik |
| Detik | Durasi yang sama dengan 3 desimal, untuk diolah statistik |
| Perintah | Nama perintah. Arahkan kursor untuk melihat pengaturannya (radius, ukuran sel, dan lain-lain) |
| File | File / proyek yang sedang dibuka |
| Ukuran data | Jumlah sel (VGA), garis (axial), segmen, ruang (J-graph), dan sebagainya |
| Status | *selesai*, *gagal* (pesan galat di ⓘ), *dibatalkan* (tombol Batal), atau *ditolak* |
| Jeda layar (dtk) | Selang terpanjang tampilan tidak bisa merespons selama perintah berjalan |

**Ditolak** berarti perintah diklik saat proses lain masih berjalan. SintaksRuang sengaja tidak menjalankan dua proses berat sekaligus. Itulah salah satu alasan browser tidak "blank out" walaupun pengguna tidak sabar dan mengklik beberapa fitur.

Perintah cepat yang tidak memakai jendela proses (mis. isovist titik, periksa jaringan, J-graph, simulasi agen) juga dicatat. Bila durasinya tidak diukur, kolom durasi berisi "–".

## Cara pengukuran (untuk bagian Metode artikel)

- **Durasi** diukur dengan `performance.now()` di utas utama browser, dari saat perintah dimulai sampai hasilnya selesai dipasang di peta. Waktu yang Anda habiskan di dialog konfirmasi sebelum perintah berjalan tidak dihitung.
- **Jeda layar** diukur dengan `requestAnimationFrame`. Selama perintah berjalan, aplikasi mencatat selang antar-bingkai layar. Bila browser mendukung W3C Long Tasks API (Chrome, Edge), durasi *long task* di utas utama juga dipakai. Yang disimpan adalah jeda terlama dan jumlah jeda ≥ 1 detik. Saat tab disembunyikan, browser memperlambat bingkai layar, jadi selang di masa itu tidak dihitung.
  - Patokan: jeda < 0,1 detik terasa seketika; > 1 detik terasa macet (Nielsen, 1993; model RAIL Google).
  - Perhitungan berat (graf visibilitas, axial, segmen, isovist) berjalan di Web Worker. Karena itu jeda layar biasanya tetap kecil walaupun analisisnya berlangsung bermenit-menit.
- **Info perangkat** dicatat sekali per sesi: versi dan build aplikasi, browser, sistem operasi, jumlah utas CPU logis (`navigator.hardwareConcurrency`), jumlah Web Worker yang dipakai, perkiraan RAM (`navigator.deviceMemory`, hanya Chrome/Edge, dibulatkan dan maks. 8 GB), serta ukuran layar.
- Untuk VGA, log juga menyimpan **perkiraan waktu** sebelum dijalankan (`estimate_s`), jadi perkiraan bisa dibandingkan dengan waktu nyata.

## Ekspor

- **CSV** (untuk Excel, SPSS, R): satu baris per perintah. Kolomnya: `no, session, date, start, end, duration_hms, duration_s, command, type, file, data_size, plan_lines, status, error, estimate_s, ui_max_freeze_s, ui_freezes_over_1s, settings_json, app_version, browser, os, cpu_threads, workers, ram_gb`. Tanggal ditulis `YYYY-MM-DD`, desimal memakai titik.
- **JSON**: lengkap, berisi semua pengaturan analisis, info setiap sesi, dan zona waktu. Cocok untuk lampiran data penelitian.
- **Laporan A4**: centang *Log eksekusi sesi ini* di dialog laporan untuk menambahkan lampiran log (maks. 150 perintah terakhir sesi ini, dengan info perangkat).

## Privasi dan penyimpanan

Log disimpan di browser Anda (localStorage) dan **tidak pernah dikirim ke server**. Log tetap ada setelah halaman dimuat ulang. Batasnya 2.000 baris; baris tertua dibuang otomatis. Membersihkan data situs di browser juga menghapus log. Tombol **Kosongkan log** menghapusnya dengan sengaja (unduh CSV/JSON dulu bila masih diperlukan).

## Protokol uji kinerja untuk artikel

> Sejak 1.26.0, pakai **Benchmark durasi** (`docs/BENCHMARK.md`) untuk angka di artikel. Durasi di log mencakup pop-up, progress bar, dan animasi. Untuk agen, `ms` terutama mengikuti kecepatan animasi; waktu hitungannya ada di `calcMs`. Ekspor JSON log juga memuat `stages` (lama setiap tahap, ms).

Contoh: membuktikan bahwa analisis axial seluruh jaringan jalan Kota Pontianak selesai dalam waktu wajar tanpa layar macet.

1. **Siapkan data yang sama untuk setiap ulangan.** Simpan proyek (.srproj.json) setelah data OSM/DXF dimuat dan dirapikan, supaya setiap ulangan memakai garis yang persis sama. Catat jumlah garis.
2. **Siapkan perangkat.** Tutup aplikasi lain yang berat, sambungkan laptop ke listrik (mode baterai memperlambat CPU), dan pakai browser versi terbaru. Catat merek/tipe laptop, CPU, dan RAM secara manual, karena browser tidak memberi tahu nama CPU.
3. **Kosongkan log**, lalu muat ulang halaman (sesi baru).
4. **Jalankan analisis** dengan pengaturan yang akan dilaporkan (mis. radius n, 3; choice). Biarkan tab tetap terlihat selama perhitungan.
5. **Ulangi 3–5 kali**: muat ulang halaman → buka proyek → jalankan analisis yang sama.
6. **Ekspor CSV**, lalu hitung rata-rata ± simpangan baku `duration_s` dan nilai maksimum `ui_max_freeze_s` untuk perintah *Analisis axial*.
7. **Uji ketahanan (opsional).** Saat analisis berjalan, klik perintah lain (mis. ekspor, VGA). Baris *ditolak* di log menjadi bukti bahwa aplikasi menolak beban ganda alih-alih macet.
8. **Laporkan** di artikel: jumlah garis/sel, pengaturan, perangkat (dari log + catatan manual), versi aplikasi dan build, rata-rata ± SD durasi, dan jeda layar maksimum.

### Membandingkan dengan depthmapX

Aplikasi web tidak bisa mengukur program lain. Waktu depthmapX harus diukur terpisah pada data dan komputer yang sama, misalnya:

- **depthmapX (GUI)**: stopwatch dari klik *OK* sampai peta hasil muncul, 3–5 ulangan. Catat juga bila jendela "Not responding" muncul.
- **depthmapXcli**: ukur dengan perintah waktu sistem (`Measure-Command { … }` di PowerShell, atau `time …` di Linux/macOS).

Agar perbandingannya jujur, laporkan keduanya apa adanya dan sebutkan bahwa cara pengukurannya berbeda (log internal vs stopwatch). Hasil numerik kedua aplikasi tetap perlu dibandingkan (lihat `docs/VALIDASI.md`) supaya kecepatan tidak diperoleh dengan mengorbankan ketepatan.

## Untuk pengembang

- Modul: `dev/src/app22_log.js` (objek `ALOG`). Nomor app21 dipakai fitur peta satelit/sirkulasi.
- Kait: `withBusy()` → `ALOG.begin/end/reject`; `logRun()` → `ALOG.onRun` (pengaturan ditempel ke proses yang sedang berjalan atau yang selesai < 3 detik sebelumnya); `ALOG.instant` untuk perintah cepat.
- `S.runs` (riwayat analisis per proyek, dipakai laporan) tidak diubah.
- Kunci localStorage: `sr_execlog_v1`.
- Uji e2e: skenario *Log aplikasi* di `dev/test/e2e_all.py`. Uji ini memeriksa durasi VGA vs waktu yang diukur `runVGA` (≤ 0,15 dtk), penunda 1,5 dtk (± 0,1 dtk), utas utama yang sengaja dimacetkan 1,3 dtk (harus terdeteksi), status gagal/batal/ditolak, ekspor, laporan ID/EN, dan log yang tetap ada setelah halaman dimuat ulang.

## Rujukan

- Nielsen, J. (1993). *Usability Engineering*, bab 5 (batas waktu respons 0,1 / 1 / 10 detik). Academic Press.
- W3C. *Long Tasks API*. https://w3c.github.io/longtasks/
- W3C. *High Resolution Time* (`performance.now()`). https://www.w3.org/TR/hr-time/
