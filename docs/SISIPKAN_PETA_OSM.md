# Sisipkan peta dari OpenStreetMap

Fitur ini (sejak SintaksRuang 1.2; pemilih area berbentuk kotak tetap sejak 1.3.1) mengambil data jalan, bangunan, dan sungai dari **OpenStreetMap (OSM)** langsung ke denah, tanpa file DXF. Ada juga **peta latar OSM** di bawah denah, yang berguna untuk menggambar garis axial di atas peta.

## Cara pakai

1. Klik **🗺 Sisipkan peta dari OpenStreetMap** di panel *1 Denah & layer*, atau **File → Sisipkan peta dari OpenStreetMap…**.
2. Tentukan **titik pusat** area dengan salah satu cara berikut:
   - ketik nama tempat atau alamat (mis. `Bandung` atau `Malioboro, Yogyakarta`) lalu klik **Cari**. Hasil pertama langsung menjadi titik pusat; klik hasil lain untuk menggantinya;
   - ketik koordinat `lintang, bujur` di kotak cari (mis. `-6.921846, 107.607083`, atau `-6,921846 107,607083` dengan koma desimal), atau isi kolom **Lintang (lat)** dan **Bujur (lon)**;
   - klik **📍 Lokasi saya**;
   - **klik peta**: titik yang diklik menjadi pusat. Seret peta untuk menggeser (tidak mengubah pusat), roda mouse/cubit/tombol +/− untuk zoom.
3. Atur **Lebar area (m)**, atau klik pilihan cepat **300 m · 500 m · 1.000 m · 2.000 m**.

   Area impor selalu berupa **kotak L × L meter** yang berpusat di titik tersebut (radius dari pusat = L ÷ 2), digambar sebagai **kotak oranye** dengan label ukurannya. Batasnya sama dengan cad.iclass.id:
   - minimum 50 m, maksimum **2.000 × 2.000 m** per pengambilan;
   - di pusat kota yang padat disarankan **≤ 1.000 m** bila bangunan ikut diambil, supaya cepat;
   - server OpenStreetMap gratis untuk pemakaian wajar, jadi hindari mengambil area besar berulang-ulang.

   | Lebar | Cocok untuk |
   |---|---|
   | 300–500 m | satu blok/kawasan kecil: VGA ruang luar, isovist, axial kawasan |
   | 1.000 m | lingkungan: analisis segmen R400–R800 |
   | 2.000 m | kawasan kota, area studi UPM (±1–2 km dari tapak); ambil jalan saja bila bangunan tidak diperlukan |

   **Efek tepi:** segmen di dekat batas kotak kehilangan sebagian jaringannya, sehingga nilai radius besar (n, R2000) di tepi terlalu rendah. Ambil area lebih luas dari tapak yang dianalisis, lalu bahas hasil di bagian tengah.

   Titik pusat dan lebar terakhir diingat browser untuk pemakaian berikutnya.
4. Centang jenis data:

   | Data | Tag OSM | Nama layer | Peran |
   |---|---|---|---|
   | Jalan utama | `highway` = motorway, trunk, primary, secondary, tertiary (+ `_link`) | `OSM_JALAN_UTAMA` | Axial / As jalan |
   | Jalan lokal & lingkungan | `highway` = residential, unclassified, living_street, service, road | `OSM_JALAN_LINGKUNGAN` | Axial / As jalan |
   | Jalur pejalan kaki & sepeda | `highway` = pedestrian, footway, path, steps, cycleway, corridor, track | `OSM_JALUR_PEJALAN` | Axial / As jalan |
   | Bangunan | `building` (way dan multipolygon) | `OSM_BANGUNAN` | Dinding |
   | Sungai & badan air | `natural=water`, `waterway` = river, canal, stream, drain | `OSM_AIR` | Abaikan |
   | Rel kereta | `railway` = rail, light_rail, subway, tram | `OSM_REL` | Abaikan |
   | Taman & ruang hijau | `leisure` = park, garden, …; `landuse` = grass, forest, … | `OSM_TAMAN` | Abaikan |

5. Klik **Sisipkan ke denah**. Bila sudah ada denah, Anda bisa memilih **Ganti denah** atau **Tambahkan sebagai layer baru**.

Setelah disisipkan:

- koordinat menjadi **meter** (proyeksi lokal dengan titik pusat sebagai titik asal (0, 0)), dan semua garis dipotong rapi di tepi kotak;
- **peta latar OSM** langsung tampil. Tombol nyala/mati dan kecerahannya ada di panel kanan *Tampilan* (**Peta latar OSM**) dan di menu **Tampilan → Peta latar OSM**;
- bila jalan ikut diunduh, sumber analisis segmen otomatis diatur ke **As jalan**, dengan sambungan hanya di simpul OSM. Jadi jalan layang yang hanya bersilangan di gambar tidak dianggap tersambung;
- sisipan berikutnya (mode *Tambahkan*) memakai titik asal yang sama, sehingga posisinya pas.

## Analisis yang cocok

| Data OSM | Analisis | Catatan |
|---|---|---|
| Jalan (garis tengah jalan) | **Segmen** (tulip/sudut, radius metrik mis. `n,400,800,1200`) | Seperti analisis *road centre line* di depthmapX dan Space Syntax Toolkit (QGIS). |
| Jalan | **Axial** | Kurang tepat: garis axial bukan garis tengah jalan. Lebih baik gambar garis axial sendiri (alat *Gambar garis axial*) di atas peta latar. |
| Bangunan | **VGA** ruang terbuka kota (grid mis. 2–5 m), isovist, agen | Isi ruang di antara bangunan. Area di luar kotak tidak tertutup, jadi isian bisa "bocor" ke tepi; gambar dinding batas bila perlu. |

## Hal yang perlu diperhatikan

- **Butuh internet.** Data dan ubin diambil dari server OSM saat itu juga. Setelah disisipkan dan disimpan sebagai proyek, denah bisa dibuka tanpa internet. Hanya peta latarnya yang perlu internet.
- **Kelengkapan data** bergantung pada pemetaan sukarelawan OSM. Di beberapa wilayah Indonesia, bangunan atau gang kecil belum lengkap. Periksa dengan peta latar atau survei, lalu tambah atau hapus garis dengan alat gambar.
- **Server sibuk.** Bila muncul "server OSM sedang sibuk" atau "kehabisan waktu", coba lagi beberapa menit kemudian, atau perkecil area. Aplikasi otomatis mencoba server Overpass cadangan.
- **Skala.** Jangan menerapkan *Skala koordinat* pada data OSM (sudah dalam meter). Bila diskalakan, posisi geografis dilepas dan peta latar dimatikan.

## Lisensi dan atribusi

- Data © **kontributor OpenStreetMap**, lisensi **ODbL** (<https://www.openstreetmap.org/copyright>).
- Cantumkan "© kontributor OpenStreetMap" pada gambar dan laporan yang memakai data atau peta latar ini. Aplikasi otomatis menuliskannya di pojok kanan bawah kanvas dan di ekspor PNG.
- Layanan yang dipakai: ubin `tile.openstreetmap.org`, pencarian Nominatim (`nominatim.openstreetmap.org`), dan Overpass API (`overpass-api.de`, cadangan `overpass.kumi.systems`). Layanan ini gratis dengan aturan pemakaian wajar. Pencarian hanya dikirim saat tombol **Cari** ditekan, bukan saat mengetik.

## Catatan teknis (untuk pengembang)

- **Kode:**
  - `dev/src/app7_osm.js`: jendela pemilih, peta latar, unduhan;
  - `dev/src/geom.js`: `Geo.overpassQuery`, `Geo.parseOverpass`, `Geo.clipSeg`, `Geo.lonLatToLocal`/`localToLonLat`.
- **Proyeksi:** ekuirektangular lokal, `x = (λ−λ₀)·R·cos φ₀`, `y = (φ−φ₀)·R` dengan R = 6.371.008,8 m. Galat di bawah 0,1% untuk area beberapa kilometer.
- **Header Cloudflare.** Situs memakai `Cross-Origin-Embedder-Policy: require-corp` (untuk memori bersama). Ubin dimuat dengan `crossOrigin="anonymous"`, dan server OSM mengirim `Access-Control-Allow-Origin: *`, sehingga tetap bisa dimuat dan ekspor PNG tidak terblokir. Tidak perlu mengubah `_headers`.
- **Posisi geografis** disimpan di file proyek (`geoRef.origin = [bujur, lintang]`), bersama status peta latar.
- **Pengujian:** uji unit (`npm test`, bagian "OSM") memeriksa proyeksi, pemotongan, kategori, dan kueri. Uji browser memakai jawaban tiruan dari server OSM: alur cari → titik pusat & lebar area (klik peta, ketik koordinat, pilihan cepat, batas 50–2.000 m) → sisipkan → analisis segmen → ekspor PNG → simpan/muat proyek → sisipan kedua, serta pesan galat saat tidak ada koneksi.
