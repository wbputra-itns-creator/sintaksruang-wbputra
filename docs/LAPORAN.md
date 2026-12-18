# Laporan A4 untuk karya tulis ilmiah

Menu **Laporan → Cetak laporan (A4)…** (atau `Ctrl+P`, atau tombol *Laporan lengkap (A4)* di kartu *Kesimpulan*) menyusun semua hasil analisis yang sudah dijalankan menjadi satu dokumen berukuran A4. Dokumen ini disusun agar bisa langsung dipakai sebagai bahan bab metode, hasil, dan pembahasan pada skripsi, tesis, atau artikel jurnal (termasuk jurnal terindeks Scopus).

> Laporan disusun otomatis dari angka hasil perhitungan. Tetap baca, sunting, dan lengkapi tafsirannya dengan pengetahuan Anda tentang lokasi studi sebelum dikirim ke dosen atau jurnal.

## 1. Cara membuat laporan

1. Jalankan analisis yang diperlukan: VGA, analisis axial, analisis segmen, step depth, simulasi agen, dan/atau model regresi UPM. Laporan hanya memuat analisis yang sudah dijalankan.
2. Buka **Laporan → Cetak laporan (A4)…**. Pratinjau A4 muncul dalam beberapa detik.
3. Di panel kiri jendela laporan, atur:
   - **Bahasa laporan**: Bahasa Indonesia atau English. Pilihan ini tidak bergantung pada bahasa antarmuka.
   - **Judul, penulis, instansi, lokasi studi**. Isian ini diingat browser.
   - **Bagian laporan**: peta, statistik deskriptif, rumus & algoritma, validasi, pembahasan metode, kesimpulan, daftar pustaka, data & lampiran.
   - **Jumlah baris data** di lampiran.
4. Teks di pratinjau **bisa diedit langsung**: klik, lalu ketik. Suntingan ikut tercetak dan ikut tersimpan bila laporan diunduh sebagai HTML.
5. Simpan hasilnya:
   - **Cetak / simpan PDF**: pilih printer *Save as PDF / Microsoft Print to PDF*, ukuran kertas A4, dan aktifkan *Background graphics* agar warna peta dan tabel ikut tercetak.
   - **Unduh HTML**: file `…_laporan.html` bisa dibuka lagi di browser mana pun untuk dicetak kemudian.

*Laporan → Unduh laporan (HTML)* langsung mengunduh laporan dengan pengaturan terakhir tanpa membuka pratinjau.

## 2. Isi laporan

| Bab | Isi |
|---|---|
| Sampul & daftar isi | judul, lokasi, penulis, instansi, tanggal, versi aplikasi |
| 1. Pendahuluan dan data | sumber denah (DXF/GeoJSON/OSM + atribusi), jumlah layer & garis, satuan, daftar analisis yang dijalankan beserta pengaturannya |
| 2… Satu bab per analisis (VGA, axial, segmen) | **Metode, algoritma, dan rumus** (rumus bernomor, langkah algoritma, pengaturan yang dipakai) · **Hasil** (peta *heatmap* VGA atau peta axial/segmen berwarna dengan legenda, skala batang, dan arah utara (arah utara bila denah dari OSM/GeoJSON); statistik deskriptif; scatter plot dengan garis regresi dan R²; sebaran nilai tertinggi) · **Validasi** · **Data** (cuplikan tabel hasil) · **Kesimpulan** |
| J-graph (bila ruang 1 sudah dipilih) | cara ruang dikenali (lebar pintu maks., gabungan manual), rumus MD, RA, RRA, D<sub>k</sub>, integrasi, control, tipe ruang a/b/c/d, gambar J-graph, peta kedalaman ruang dengan nomor ruang, ringkasan, tabel ukuran per ruang, validasi (uji otomatis, CSV, kepekaan, korelasi dengan Visual Integration), kesimpulan |
| Animasi isovist sepanjang jalur (bila ada jalur) | metode (jarak bingkai d<sub>k</sub> = min(k·Δ, L), rumus luas shoelace, kekompakan, drift), gambar jalur dengan isovist di titik awal, titik terluas, dan titik akhir, grafik luas dan oklusivitas terhadap jarak, statistik setiap ukuran, cuplikan data, validasi, kesimpulan |
| Model kinerja urban (regresi) | metode, persamaan model, *Summary of Fit*, estimasi parameter (estimate, SE, t, p, VIF), plot *Actual by Predicted* dan residual–prediksi, validasi model (diagnostik di bagian 3), kesimpulan |
| Validasi independen (sejak 1.10.0) | ringkasan verifikasi ulang semua analisis, rumus statistik ketelitian (ME, MAE, RMSE, MAPE, regresi b, a, R²), verifikasi isovist titik, dan cara memeriksa ulang sendiri (kalkulator, Excel, depthmapX, kode). Di setiap bab analisis juga ada bagian *Verifikasi ulang perhitungan* — lihat [`VALIDASI.md`](VALIDASI.md) |
| Pembahasan metode | teks siap pakai untuk bab metode artikel: data & representasi spasial, perangkat lunak & algoritma, ukuran konfigurasi & radius, pengamatan & pemodelan statistik, metode validasi, keterbatasan, lengkap dengan sitasi |
| Kesimpulan umum | rangkuman kesimpulan setiap analisis |
| Daftar pustaka | rujukan utama space syntax (Hillier & Hanson 1984; Turner dkk. 2001; Turner 2001, 2007; Hillier, Yang & Turner 2012; Benedikt 1979; dll.) |
| Lampiran | A. data hasil per elemen, B. kamus kolom (arti setiap kolom dan akhiran radius), C. riwayat analisis lengkap dengan pengaturannya, **D. data validasi per elemen** (nilai aplikasi, nilai validator, selisih; 9 angka bermakna) |

Rumus yang dicantumkan sama dengan rumus yang dihitung aplikasi, misalnya:

- Integrasi [HH]: RA = 2(MD − 1)/(k − 2), RRA = RA / D<sub>k</sub>, I = 1 / RRA
- NACH = log(Choice + 1) / log(Total Depth + 3); NAIN = NC<sup>1,2</sup> / (TD + 2)
- Kekompakan isovist = 4πA / P²
- Model UPM: ln(Y + 2) = b₀ + Σ bᵢ·Xᵢ

## 3. Metode validasi yang dipakai

Setiap analisis divalidasi dengan beberapa cara. Hasilnya diringkas dalam satu tabel *Ringkasan validasi*.

| Uji | Jenis | Isi | Tafsiran |
|---|---|---|---|
| **Intelligibility** | internal | R² antara Connectivity (lokal) dan integrasi global | tinggi = struktur global bisa "dibaca" dari apa yang terlihat setempat |
| **Synergy** | internal | R² integrasi lokal (R3 / NAIN lokal) terhadap integrasi global | tinggi = pusat lokal sejalan dengan struktur kota |
| **Data pengamatan** | eksternal | R² ln(pengamatan + 2) terhadap setiap ukuran (semua radius); ukuran terbaik diberi ★ | menjawab "radius/ukuran mana yang paling menjelaskan pergerakan" |
| **Simulasi agen** | eksternal (simulasi) | R² Gate Counts terhadap integrasi visual | mendukung hubungan konfigurasi visual dengan pergerakan |
| **Efek tepi** | kekokohan | rasio rata-rata nilai di pita 10% tepi terhadap inti | rasio jauh di bawah 1 = nilai tepi terlalu rendah karena jaringan terpotong; bahas hasil di bagian tengah |
| **Kesesuaian perangkat lunak** | numerik | hasil dicocokkan dengan depthmapX 0.8.0 (lihat [`KESESUAIAN_DEPTHMAPX.md`](KESESUAIAN_DEPTHMAPX.md)) | angka dapat direplikasi dengan perangkat lunak acuan |

Untuk model regresi (UPM), laporan menambahkan:

| Diagnostik | Ambang yang dipakai | Arti |
|---|---|---|
| R² dan R² adj. | R² ≥ 0,5 (SOP UCL) | daya jelaskan model |
| t dan p setiap X | \|t\| > 2, p < 0,01 | X signifikan |
| VIF | < 5 | tidak ada multikolinearitas berat |
| **R² prediksi (PRESS, validasi silang *leave-one-out*)** | dekat dengan R² | model tidak *overfit*; kemampuan memprediksi gate yang tidak dipakai saat membangun model |
| **Jarque–Bera** | p ≥ 0,05 | residual mendekati normal |
| **Breusch–Pagan (Koenker)** | p ≥ 0,05 | varians residual homogen (homoskedastis) |
| **Jarak Cook** | D ≤ 4/n | tidak ada gate yang terlalu berpengaruh |
| Jumlah pengamatan | ≥ 10 per parameter | ukuran sampel memadai |

Kekuatan hubungan (R²) ditafsirkan sebagai: **≥ 0,50 kuat**, **0,25–0,49 sedang**, **0,10–0,24 lemah**, **< 0,10 sangat lemah**.

Semua rumus diagnostik diuji di `dev/test/algo.test.js` terhadap perhitungan langsung (misalnya PRESS dibandingkan dengan validasi silang yang benar-benar menghitung ulang model n kali).

### Verifikasi ulang perhitungan (validasi independen, sejak 1.10.0)

Uji di atas menilai **makna** hasil, misalnya apakah integrasi menjelaskan pergerakan. Verifikasi ulang menilai **kebenaran angka**: setiap ukuran dihitung ulang oleh validator yang ditulis terpisah (`dev/src/validate.js`) dengan algoritma sederhana, lalu dibandingkan per elemen.

Di setiap bab analisis, laporan menampilkan:
- metode validator dan aturan sampel;
- pemeriksaan struktur (graf visibilitas dengan uji garis pandang, graf axial dari semua pasangan garis, sudut belok segmen, kekekalan jumlah *choice*);
- tabel statistik per ukuran (% identik, ME, MAE, RMSE, selisih maks., MAPE, regresi b, a, R²);
- grafik aplikasi terhadap validator;
- **contoh perhitungan manual** satu elemen, yang bisa dihitung ulang dengan kalkulator.

Ukuran yang di depthmapX memakai pendekatan dibandingkan juga dengan definisi eksak, ditandai <sup>e</sup> dan dijelaskan.

Opsi di jendela laporan:
- **Verifikasi ulang perhitungan** (centang): menyertakan bagian ini;
- **Sampel validasi**: banyaknya elemen yang diperiksa per analisis, bawaan 30;
- **Data validasi (CSV)**: mengunduh semua angka pembanding.

Rincian lengkap ada di [`VALIDASI.md`](VALIDASI.md).

## 4. Kesimpulan otomatis

Kartu **Kesimpulan** di panel kanan selalu menampilkan kesimpulan analisis yang sedang aktif. Kartu ini diperbarui setiap kali analisis dijalankan. Kesimpulan yang sama masuk ke laporan. Isinya antara lain:

- di mana nilai tertinggi berada (pusat/tepi, arah mata angin) dan seberapa terpusat;
- kekuatan intelligibility dan synergy;
- ukuran dan radius yang paling menjelaskan data pengamatan;
- peringatan efek tepi, jaringan terpecah, atau data pengamatan yang terlalu sedikit;
- kualitas model regresi menurut SOP dan diagnostik.

## 5. Saran pemakaian dalam artikel

- Salin bab **Pembahasan metode** ke bagian *Methods*, lalu sesuaikan dengan lokasi dan pertanyaan penelitian Anda.
- Pakai laporan berbahasa Inggris untuk jurnal internasional. Nama ukuran mengikuti istilah depthmapX, sehingga mudah dibandingkan dengan penelitian lain.
- Cantumkan versi aplikasi yang tertulis di sampul laporan, atribusi OpenStreetMap bila memakai data OSM, dan rujukan metode di daftar pustaka.
- Simpan proyek (`.srproj.json`) bersama laporan. Proyek menyimpan pengaturan setiap analisis, sehingga laporan bisa disusun ulang dan hasilnya bisa direplikasi.
- Bila data pengamatan sedikit (< 10 per parameter), sebut hal ini sebagai keterbatasan.

## Koordinat lokasi penelitian (1.16.0)

Laporan memuat bagian **Lokasi penelitian** di bab *Pendahuluan dan data*, supaya lokus studi bisa dicantumkan di artikel:

| Isi | Contoh |
|---|---|
| Titik pusat, derajat desimal (lintang, bujur) | -7.792600, 110.365800 |
| Titik pusat, derajat-menit-detik | 7°47′33,36″ LS, 110°21′56,88″ BT |
| UTM (WGS 84) | zona 49S (EPSG:32749), E 430.075,4 m, N 9.138.578,0 m |
| Batas area dianalisis | sudut barat daya dan timur laut (lintang, bujur) |
| Ukuran dan luas | lebar × tinggi m (ha) |
| Sistem koordinat | WGS 84; perhitungan pada proyeksi lokal ekuirektangular |
| Tautan peta | openstreetmap.org |

Disertai **peta lokasi** dua panel (konteks wilayah dan area studi) dari ubin OpenStreetMap. Koordinat juga tertulis di sampul, kalimat bagian Metode, dan baris parameter CSV/PNG.

- Peta dari *Sisipkan peta OSM* atau GeoJSON lintang/bujur: koordinat dihitung otomatis dari titik tengah semua layer yang tampil.
- Denah tanpa koordinat (DXF bangunan): ketik **lintang, bujur** di dialog Laporan → *Koordinat lokasi*. Cara mudah: klik kanan tempatnya di Google Maps, klik angka koordinat (tersalin), tempel. Koordinat ini ikut tersimpan di file proyek.

UTM dihitung dengan rumus Snyder (1987, *Map Projections — A Working Manual*, USGS PP 1395) dan diuji terhadap PROJ: selisih < 1 mm (`dev/test/lokasi.test.js`).
