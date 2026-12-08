# Riwayat perubahan SintaksRuang

## 1.4.0 — Desember 2026

<!-- notes-en
- Interface language switch ID / EN (Indonesian stays the main language)
- New Report menu: A4 print-ready report with maps, formulas, algorithms, scatter plots, data, validation, method discussion and conclusions
- Automatic conclusions for every analysis in the right panel
- Update notification with a Refresh button
-->

### Baru

- **Pilihan bahasa antarmuka ID / EN**; bahasa utama tetap Bahasa Indonesia:
  - tombol ID | EN di kanan atas, juga *Tampilan → Bahasa antarmuka*;
  - semua teks diterjemahkan: menu, panel, tombol, tooltip, penjelasan (i), panduan F1, tur pemandu, 10 tahap UPM, pesan, jendela model/tabel/OSM, dan pop-up pembaruan;
  - bisa diganti kapan saja tanpa memuat ulang; hasil analisis dan isian tidak berubah; pilihan diingat browser;
  - format angka mengikuti bahasa (0,5 ↔ 0.5); nama kolom hasil analisis dan data pengguna tidak diterjemahkan.
- **Menu Laporan → Cetak laporan (A4)** untuk karya tulis ilmiah dan jurnal:
  - pratinjau A4 yang bisa diedit langsung, dicetak atau disimpan sebagai PDF (Ctrl+P), atau diunduh sebagai HTML; laporan dalam Bahasa Indonesia atau Inggris;
  - isi untuk setiap analisis yang dijalankan (VGA, axial, segmen, step depth, agen, UPM): pengaturan, rumus bernomor, algoritma, peta heatmap/axial/segmen dengan legenda, skala, dan arah utara, scatter plot dengan garis regresi, statistik deskriptif, data hasil perhitungan, dan sebaran nilai tertinggi;
  - bab **Metode** (pembahasan metode siap pakai dengan rujukan), **Validasi** (intelligibility, sinergi lokal–global, korelasi dengan data pengamatan per radius, efek tepi, kesesuaian dengan depthmapX, diagnostik regresi: LOOCV/PRESS, Jarque–Bera, Breusch–Pagan, jarak Cook, VIF), **Kesimpulan**, daftar pustaka, dan lampiran data;
  - bagian laporan bisa dipilih, jumlah baris data diatur, serta judul, penulis, instansi, dan lokasi diisi.
- **Kesimpulan otomatis** setiap analisis di panel kanan:
  - selalu diperbarui setelah analisis dijalankan; kesimpulan yang sama masuk ke laporan.
- **Notifikasi pembaruan** dengan tombol **Refresh**:
  - bila versi baru sudah dipasang di server, muncul pop-up berisi catatan rilis; Refresh mengingatkan untuk menyimpan proyek dulu;
  - *Nanti* menyimpan tanda di bilah status; bisa juga diperiksa lewat *Bantuan → Periksa pembaruan*.

### Berubah

- Model regresi menyimpan diagnostik tambahan (R² prediksi LOOCV, Jarque–Bera, Breusch–Pagan, jarak Cook) untuk laporan.
- Riwayat analisis (pengaturan setiap analisis) disimpan di proyek `.srproj.json`, sehingga laporan bisa disusun ulang setelah proyek dibuka lagi.
- `public/_headers`: halaman aplikasi tidak disimpan lama di cache, dan `version.json` tidak pernah disimpan di cache.

### Pengembang

- Kamus bahasa Inggris: `dev/i18n/en.tsv` (± 1.800 teks + 260 templat). Alur kerja ada di [`dev/i18n/README.md`](dev/i18n/README.md).
- `dev/build.js` menambahkan nomor build (sidik isi) dan menulis `public/version.json` (versi, build, tanggal, catatan rilis ID/EN dari CHANGELOG).

### Diuji

- Skenario baru di `dev/test/e2e_all.py`: *Bahasa ID/EN* (teks statis kembali persis saat bolak-balik ID → EN → ID, dengan dan tanpa hasil analisis), *Laporan A4 (ID & EN)*, *Notifikasi pembaruan + Refresh*. Mode `LANG_UI=en` menjalankan semua skenario dalam bahasa Inggris dan mendaftar teks yang belum diterjemahkan.
- Uji unit baru: distribusi χ², PRESS/LOOCV, Jarque–Bera, Breusch–Pagan, jarak Cook (dibandingkan dengan perhitungan langsung), sidik teks kamus, dan contoh terjemahan.

## 1.3.2 — Desember 2026

### Diperbaiki

- **Unduhan OpenStreetMap tidak lagi gagal** hanya karena satu server sibuk atau kehabisan waktu. Sebelumnya muncul galat "jawaban server OSM tidak bisa dibaca (kehabisan waktu)". Sekarang:
  - enam server Overpass dengan pindah server otomatis; urutan server menyesuaikan diri dan diingat browser;
  - *hedging*: server cadangan ikut dicoba bila server pertama belum menjawab dalam 20 detik;
  - area dipecah menjadi petak (bangunan ≤ ±700 m); petak yang gagal dipecah lagi; objek kembar digabung;
  - tunggu-lalu-coba-lagi bila semua server sibuk;
  - cadangan terakhir: API utama OpenStreetMap untuk petak kecil;
  - jendela proses menampilkan server yang dipakai dan kemajuan per bagian; tombol Batal menghentikan semua permintaan seketika.
- Galat akhir, bila semua server gagal, menyebut jawaban tiap server.

### Diuji

- Skenario baru *Server OSM cadangan* di `dev/test/e2e_all.py` (7 kasus) dan uji unit untuk `Geo.splitBBox`, `Geo.mergeOsmElements`, `Geo.osmXmlToElements`.

## 1.3.1 — Desember 2026

### Berubah

- **Pemilih area OpenStreetMap kini berupa kotak tetap**, seperti cad.iclass.id:
  - titik pusat ditentukan lewat pencarian (hasil pertama langsung dipakai), koordinat, *Lokasi saya*, atau **klik peta**;
  - **Lebar area (m)** diisi langsung, dengan pilihan cepat 300 / 500 / 1.000 / 2.000 m; radius dari pusat = setengahnya;
  - kotak oranye dengan label ukuran dan penanda titik pusat selalu terlihat;
  - batasnya 50–2.000 m per pengambilan, dengan saran ≤ 1.000 m bila bangunan ikut diambil di pusat kota padat;
  - titik pusat menjadi titik asal koordinat (0, 0);
  - titik pusat dan lebar terakhir diingat browser.
- Tombol *Pilih area*, *Pakai tampilan peta*, dan Shift+seret di jendela OSM dihapus, karena area tidak lagi bergantung pada tampilan peta.
- Tombol (i) baru di *Lebar area* menjelaskan pilihan lebar untuk VGA, segmen, dan UPM, serta efek tepi.

## 1.3 — Desember 2026

Fokus: tutorial **Urban Performance Model** UCL dan alat bantu belajar untuk mahasiswa.

### Baru

- **Model kinerja urban (UPM)**: panel 6 dan menu *Analisis → Model kinerja urban*.
  - Mengikuti kesepuluh tahap tutorial UCL. Setiap tahap punya SOP, tombol aksi, tanda ✔ otomatis, dan pemandu.
  - *Terapkan pengaturan SOP*: Tulip 1024, Choice, radius metrik `400,800,1200,2000,5000,10000,n`.
  - **Contoh latihan** lengkap dengan data pengamatan tiruan, untuk berlatih tanpa data lapangan.
  - Panduan lengkap: [`docs/SOP_UPM.md`](docs/SOP_UPM.md).
- **Model regresi ala JMP**, sehingga mahasiswa tidak perlu pindah software:
  - *Fit Y by X* dan *Fit Model* (OLS);
  - transformasi ln(x+2), ln(x+1), log10, √x;
  - tabel *Summary of Fit*, *Analysis of Variance*, dan *Parameter Estimates* (t, p, VIF);
  - plot *Actual by Predicted* dan rumus prediksi;
  - pemeriksaan SOP otomatis: |t| > 2, p < 0,01, R² ≥ 0,5, VIF < 5, ≥ 10 observasi per parameter;
  - simpan kolom prediksi dan residual;
  - simpan model ke proyek, lalu terapkan ke **desain usulan**;
  - ekspor hasil.
- **Gate pengamatan** pada peta segmen (`Gate_ID`), **lembar pengamatan** siap cetak, dan **templat CSV**.
- **Tabel data**:
  - ketik atau tempel blok dari Excel;
  - *Hitungan → per jam*;
  - tambah kolom;
  - **impor CSV** dengan kunci Gate_ID, Ref, x/y, atau lat/lon (pemisah koma atau titik koma, desimal koma atau titik);
  - *Isi nilai untuk terpilih*.
- **Ukuran transportasi**:
  - *Jarak jalan dari pilihan* (Metric/Angular/Topological Step Depth dengan nama kolom sendiri);
  - impor titik CSV/GeoJSON → segmen terdekat;
  - ambil stasiun/halte dari OSM.
- **Tampilan**:
  - kelas **Natural breaks (Jenks)**;
  - **label nilai**;
  - **sembunyikan tanpa nilai**;
  - **dua peta berdampingan** (juga di ekspor PNG).
- **Alat bantu belajar** (lihat [`docs/PANDUAN_BELAJAR.md`](docs/PANDUAN_BELAJAR.md)):
  - tombol **(i)** di setiap bagian fitur: semua panel dan kontrol, setiap kartu tahap UPM, setiap nama kolom di panel *Terpilih* dan jendela model, tabel data, dan peta OSM. Penjelasan kolom menguraikan arti **n, R1, R2, R3, R800 metric, R1.00**, dan sebagainya;
  - **sorotan oranye** pada tombol atau perintah berikutnya dan nomor tahap berikutnya; tahap yang selesai menjadi ✔ (*Bantuan → Sorot langkah berikutnya*);
  - tooltip di kontrol, dengan padanan depthmapX/JMP;
  - tiga **tur pemandu**: kota, bangunan, dan UPM;
  - penjelasan VGA dan isovist mengikuti Turner, Doxa, O'Sullivan & Penn (2001).
- Dokumen baru: `docs/SOP_UPM.md` dan `docs/PANDUAN_BELAJAR.md`.

### Berubah

- Pesan berwarna (*toast*) bisa ditutup dengan diklik, dan paling banyak dua tampil bersamaan.
- Judul panel peta berdampingan diletakkan di bawah tab peta agar tidak tertutup.
- Data latihan UPM memakai skala realistis (±40 sampai ±4000 orang/jam) dan jarak jalan ke stasiun bila sudah dihitung. Frontages diisi di semua segmen, sehingga prediksi tersedia di seluruh peta.

### Diperbaiki

- Natural breaks tidak lagi galat bila banyak nilai kembar.
- Alat *Link/Unlink* tidak lagi kehilangan garis pertama yang dipilih.
- Kartu pemandu selalu berada di dalam layar.
- Sorotan oranye tetap menempel setelah daftar tahap UPM digambar ulang, dan berlanjut ke panel UPM setelah analisis di panel lain selesai.
- *Ambil stasiun/halte OSM* memberi peringatan bila tidak ada segmen dalam 80 m.
- *Simpan kolom prediksi* memberi peringatan dan menyebut kolom X yang kosong di sebagian segmen.

### Diuji

- Uji ujung ke ujung (`dev/test/e2e_all.py`) mencakup:
  - semua menu;
  - semua tombol (i): isi tidak kosong, posisi di dalam layar, tidak mengubah kotak centang;
  - tutorial bangunan dan kota;
  - UPM 10 tahap termasuk desain usulan, simpan dan buka proyek;
  - OSM (dengan server tiruan);
  - tiga tur pemandu;
  - kasus tepi.
  
  Semua skenario lulus pada beberapa putaran berturut-turut.
- Regresi dicocokkan dengan `numpy`/`scipy`. Analisis segmen dicocokkan ulang dengan `depthmapXcli` 0.8.0: semua kolom identik.

## 1.2 — Desember 2026

### Baru

- **Sisipkan peta dari OpenStreetMap** (*File → Sisipkan peta dari OpenStreetMap…*, atau tombol 🗺 di panel Denah):
  - cari tempat (Nominatim), koordinat, atau lokasi saya;
  - pilih area dengan kotak di peta;
  - unduh jalan utama, jalan lokal, jalur pejalan kaki, bangunan, air, rel, dan taman (Overpass API) sebagai layer dalam meter, dengan peran otomatis;
  - garis dipotong rapi di tepi area.
- **Peta latar OSM** di kanvas (nyala/mati dan kecerahan di panel *Tampilan* serta menu *Tampilan*). Ikut di ekspor PNG, dengan atribusi "© kontributor OpenStreetMap".
- Posisi geografis tersimpan di proyek. GeoJSON lintang/bujur juga mendapat peta latar.
- Panduan [`docs/SISIPKAN_PETA_OSM.md`](docs/SISIPKAN_PETA_OSM.md).

### Berubah

- Setelah sisipan OSM berisi jalan, sumber analisis segmen otomatis menjadi *As jalan* (sambungan hanya di simpul OSM).
- *Skala koordinat* sekarang ikut menyesuaikan link/unlink. Posisi geografis dilepas bila koordinat diskalakan.

## 1.1 — Desember 2026

Fokus: mengikuti tutorial UCL Space Syntax dan buku panduan Depthmap 4, dengan angka yang sama dengan depthmapX.

### Baru

- **Link / Unlink garis axial**, seperti alat *Join/Unlink* depthmapX:
  - klik dua garis yang berpotongan untuk *unlink* (lingkaran merah);
  - klik dua garis yang tidak berpotongan untuk *link* (garis hijau);
  - unlink ikut berlaku saat membuat peta segmen;
  - tersimpan di file proyek.
- **Analisis segmen lengkap**, seperti dialog *Segment Analysis* depthmapX:
  - *Tulip* dengan jumlah bin 4–1024 (kolom `T8 …`, `T1024 …`);
  - *Sudut penuh* (`Angular Mean Depth`, `Angular Node Count`, `Angular Total Depth`);
  - *Topologis* dan *Metrik* (Choice, Choice [SLW], Mean Depth, Mean Depth [SLW], Total Depth, Total Nodes, Total Length);
  - *Ukuran berbobot*, mis. `T1024 Choice [Segment Length Wgt]`.
- **Menu Atribut**, seperti menu *Attributes* depthmapX:
  - tambah kolom, edit kolom dengan rumus, ganti nama, hapus;
  - *pilih dengan kueri* (Select by Query);
  - rumus memakai sintaks depthmapX: `value("Nama Kolom")`, `log` (basis 10), `ln`, `sqrt`, perbandingan, `and/or/not`;
  - tombol cepat di panel kanan.
- Opsi **Samakan dengan depthmapX 0.8.0** untuk Integration [P-value] dan RA [Penn] axial.
- Tab bantuan **Tutorial UCL** dan menu **Bantuan → Tutorial UCL**.
- Dokumen [`docs/KESESUAIAN_DEPTHMAPX.md`](docs/KESESUAIAN_DEPTHMAPX.md) dan [`docs/TUTORIAL_UCL.md`](docs/TUTORIAL_UCL.md).

### Berubah

- Peta axial dan peta segmen **dipakai ulang** selama garis dan pengaturannya sama. Menjalankan analisis lagi menambah kolom, dan tidak lagi menghapus kolom lama atau kolom buatan pengguna.
- Bobot sudut segmen disimpan sebagai `float` seperti depthmapX, sehingga pembulatan ke bin identik untuk semua jumlah bin.

### Diuji

Semua analisis segmen baru dicocokkan dengan `depthmapXcli` 0.8.0 pada 66 dan 834 segmen (termasuk 3 unlink): semua kolom identik. Rinciannya ada di laporan kesesuaian.

## 1.0 — Desember 2026

- Rilis pertama:
  - VGA (global, lokal, isovist, step depth visual/metrik/sudut);
  - isovist titik;
  - axial (Choice seperti depthmapX, ukuran lokal, RA/RRA/RA [Penn]);
  - segmen tulip 1024 (radius metrik/langkah/sudut, NAIN/NACH);
  - simulasi agen aturan *standard*.
- Baris menu lengkap, pop-up loading dengan perkiraan waktu dan tombol Batal, notifikasi untuk setiap tindakan, input angka dengan koma desimal.
- Deploy ke Cloudflare Workers (`wrangler.jsonc`, `_headers` untuk memori bersama).
- Lisensi GPL-3.0 (sebagian algoritma diterjemahkan dari depthmapX).
