# Sisipkan peta dari OpenStreetMap

Fitur ini (sejak SintaksRuang 1.2; pemilih area berbentuk kotak tetap sejak 1.3.1) mengambil data jalan, bangunan, dan sungai dari **OpenStreetMap (OSM)** langsung ke denah, tanpa file DXF. Ada juga **peta latar OSM** di bawah denah, yang berguna untuk menggambar garis axial di atas peta.

## Cara pakai

1. Klik **🗺 Sisipkan peta dari OpenStreetMap** di panel *1 Denah & layer*, atau **File → Sisipkan peta dari OpenStreetMap…**.
2. Tentukan **titik pusat** area dengan salah satu cara berikut:
   - ketik nama tempat atau alamat (mis. `Bandung` atau `Malioboro, Yogyakarta`) lalu klik **Cari**. Hasil pertama langsung menjadi titik pusat; klik hasil lain untuk menggantinya;
   - ketik koordinat `lintang, bujur` di kotak cari (mis. `-6.921846, 107.607083`, atau `-6,921846 107,607083` dengan koma desimal), atau isi kolom **Lintang (lat)** dan **Bujur (lon)**;
   - klik **📍 Lokasi saya**;
   - **klik peta**: titik yang diklik menjadi pusat. Seret peta untuk menggeser (tidak mengubah pusat), roda mouse/cubit/tombol +/− untuk zoom.
3. Atur **Lebar area (m)**, atau klik pilihan cepat **300 m · 500 m · 1.000 m · 2.000 m · 5.000 m · 10.000 m**.

   Area impor selalu berupa **kotak L × L meter** yang berpusat di titik tersebut (radius dari pusat = L ÷ 2), digambar sebagai **kotak oranye** dengan label ukurannya. Batasnya sama dengan cad.iclass.id:
   - minimum 50 m, maksimum **10.000 × 10.000 m** (sejak 1.20.0; sebelumnya 2.000 m);
   - area **lebih dari 2.000 m diunduh bertahap** per petak ±2.000 m (lihat bagian *Unduh bertahap untuk wilayah luas*);
   - di pusat kota yang padat disarankan **≤ 1.000 m** bila bangunan ikut diambil, supaya cepat;
   - **bangunan untuk area lebih dari 4.000 × 4.000 m tidak disarankan**: aplikasi menampilkan peringatan risiko browser *nge-lag* atau *hang*, tetapi keputusan tetap di tangan pengguna;
   - server OpenStreetMap gratis untuk pemakaian wajar, jadi hindari mengambil area besar berulang-ulang.

   | Lebar | Cocok untuk |
   |---|---|
   | 300–500 m | satu blok/kawasan kecil: VGA ruang luar, isovist, axial kawasan |
   | 1.000 m | lingkungan: analisis segmen R400–R800 |
   | 2.000 m | kawasan kota, area studi UPM (±1–2 km dari tapak); ambil jalan saja bila bangunan tidak diperlukan |
   | 5.000–10.000 m | jaringan jalan skala kota: analisis segmen R2000–R10000/n; **jalan saja** |

   **Efek tepi:** segmen di dekat batas kotak kehilangan sebagian jaringannya, sehingga nilai radius besar (n, R2000) di tepi terlalu rendah. Ambil area lebih luas dari tapak yang dianalisis, lalu bahas hasil di bagian tengah.

   Titik pusat dan lebar terakhir diingat browser untuk pemakaian berikutnya.
4. Centang jenis data:

   | Data | Tag OSM | Nama layer | Peran |
   |---|---|---|---|
   | Jalan utama | `highway` = motorway, trunk, primary (+ `_link`) | `OSM_JALAN_UTAMA` (jalan arteri) | Axial / As jalan |
   | | `highway` = secondary (+ `_link`) | `OSM_JALAN_KOLEKTOR` (jalan kolektor) | Axial / As jalan |
   | | `highway` = tertiary (+ `_link`) | `OSM_JALAN_LOKAL` (jalan lokal) | Axial / As jalan |
   | Jalan lingkungan & servis | `highway` = residential, unclassified, living_street, road | `OSM_JALAN_LINGKUNGAN` | Axial / As jalan |
   | | `highway` = service | `OSM_JALAN_SERVIS` (jalan servis / akses) | Axial / As jalan |
   | Jalur pejalan kaki & sepeda | `highway` = pedestrian, footway, path, steps, cycleway, corridor, track | `OSM_JALUR_PEJALAN` | Axial / As jalan |
   | Bangunan | `building` (way dan multipolygon) | `OSM_BANGUNAN` | Dinding |
   | Sungai & badan air | `natural=water`, `waterway` = river, canal, stream, drain | `OSM_AIR` | Abaikan |
   | Rel kereta | `railway` = rail, light_rail, subway, tram | `OSM_REL` | Abaikan |
   | Taman & ruang hijau | `leisure` = park, garden, …; `landuse` = grass, forest, … | `OSM_TAMAN` | Abaikan |

   Sejak 1.23.0 jalan disimpan **satu layer per kelas jalan** (lihat tabel). Nama kelas dan lebar tipikalnya tampil di daftar layer, misalnya *Jalan kolektor ± 8–10 m*. Lebar tipikal ini **perkiraan aplikasi**: tag `highway` di OSM menyatakan *fungsi* jalan, bukan lebarnya. Bila sebuah jalan punya tag `width` (lebar terukur, meter), nilai itu juga disimpan dan dipakai saat menggabungkan potongan jalan (lihat [PERIKSA_JARINGAN.md](PERIKSA_JARINGAN.md)). Proyek lama dengan layer `OSM_JALAN_UTAMA` gabungan tetap terbaca (dianggap kelas arteri).

5. Klik **Sisipkan ke denah**. Bila sudah ada denah, Anda bisa memilih **Ganti denah** atau **Tambahkan sebagai layer baru**.

Setelah disisipkan:

- koordinat menjadi **meter** (proyeksi lokal dengan titik pusat sebagai titik asal (0, 0)), dan semua garis dipotong rapi di tepi kotak;
- **peta latar OSM** langsung tampil. Tombol nyala/mati dan kecerahannya ada di panel kanan *Tampilan* (**Peta latar OSM**) dan di menu **Tampilan → Peta latar OSM**;
- bila jalan ikut diunduh, sumber analisis segmen otomatis diatur ke **As jalan**, dengan sambungan hanya di simpul OSM. Jadi jalan layang yang hanya bersilangan di gambar tidak dianggap tersambung;
- opsi **Gabungkan potongan jalan segaris** (panel 4) otomatis dicentang, dengan simpangan maks. 1 m (lihat bagian *Satu jalan lurus terpecah menjadi beberapa segmen*);
- sisipan berikutnya (mode *Tambahkan*) memakai titik asal yang sama, sehingga posisinya pas.

## Analisis yang cocok

| Data OSM | Analisis | Catatan |
|---|---|---|
| Jalan (garis tengah jalan) | **Segmen** (tulip/sudut, radius metrik mis. `n,400,800,1200`) | Seperti analisis *road centre line* di depthmapX dan Space Syntax Toolkit (QGIS). |
| Jalan | **Axial** | Kurang tepat: garis axial bukan garis tengah jalan. Lebih baik gambar garis axial sendiri (alat *Gambar garis axial*) di atas peta latar. |
| Bangunan | **VGA** ruang terbuka kota (grid mis. 2–5 m), isovist, agen | Isi ruang di antara bangunan. Area di luar kotak tidak tertutup, jadi isian bisa "bocor" ke tepi; gambar dinding batas bila perlu. *Properti isovist* pada kawasan kota bisa memakan puluhan menit; centang bila bidang pandang adalah inti studi (mis. jalur evakuasi), atau pakai alat **Isovist** di titik-titik tertentu. Keputusan ada pada pengguna. |

## Satu jalan lurus terpecah menjadi beberapa segmen

Di OpenStreetMap, satu jalan sering disimpan sebagai **beberapa potongan** (*way*): jalan dipotong di tempat jembatan kecil atau gorong-gorong, di tempat nama atau kelas jalan berubah, atau di titik bantu. Setiap potongan menjadi segmen sendiri walaupun tidak ada persimpangan. Akibatnya **satu jalan tampil dengan beberapa warna**. Contoh yang sering terjadi pada jalan buntu: potongan pendek di dekat persimpangan berwarna oranye (*choice* tinggi, karena semua perjalanan dari jalan buntu melewatinya), sedangkan potongan panjangnya biru (*choice* 0).

Perhitungannya sendiri tidak salah: depthmapX memberi hasil yang sama untuk data yang sama. Masalahnya ada pada **data**, sehingga perlu dirapikan dulu. Di depthmapX, perapian dilakukan di QGIS (*Merge lines* + *Simplify*, atau *RCL cleaner* Space Syntax Toolkit). Di SintaksRuang, perapian ada di panel 4:

1. Centang **Gabungkan potongan jalan segaris** (untuk peta OSM sudah otomatis). Simpangan maks. **1 m** cocok untuk OSM.
2. Klik **▶ Jalankan analisis segmen**.

Aplikasi mencari **titik sambung semu**, yaitu titik tempat tepat dua potongan bertemu tanpa garis lain. Potongan yang tersambung lewat titik semu dirangkai, lalu disederhanakan dengan algoritma Douglas–Peucker. Persimpangan dan ujung buntu tidak pernah diubah. Belokan nyata yang lebih besar dari simpangan maks. tetap menjadi batas segmen. Rinciannya ada di tombol (i) opsi tersebut dan di laporan A4.

Bila analisis dijalankan tanpa centang dan ada potongan yang bisa digabung, aplikasi memberi tahu jumlahnya.

**Memeriksa sendiri:** *File → Ekspor → Garis denah, axial & peta segmen (DXF)*. Layer `PETA_SEGMEN` berisi garis segmen persis seperti yang dianalisis, sehingga bisa dibuka di depthmapX untuk dibandingkan.

## Memakai ulang peta OSM untuk analisis berikutnya

Peta OSM yang sudah disisipkan tetap ada di panel 1 sebagai layer gambar. Untuk analisis berikutnya **tidak perlu mengunduh ulang**:

1. Di panel kanan **Layer analisis**, hilangkan centang hasil sebelumnya (mis. *Peta segmen*). Yang tampil sekarang hanya gambar OSM. Hasil lama tetap tersimpan dan bisa dicentang lagi.
   Bila hasil lama tidak diperlukan, klik **×** untuk menghapusnya. Gambar OSM tidak ikut terhapus.
2. Pilih analisis berikutnya di panel kiri (2 VGA, 3 Axial, 4 Segmen), ubah pengaturannya bila perlu, lalu jalankan.
3. Untuk sesi lain (besok, komputer lain): **Simpan proyek** (`.srproj.json`). File ini menyimpan gambar OSM beserta semua hasil analisis dan bisa dibuka tanpa internet. Bisa juga diekspor sebagai DXF.

Menjalankan ulang analisis yang sama dengan pengaturan lain akan **mengganti** layer lama (satu layer per jenis). Simpan proyek atau ekspor CSV dulu bila hasil lama masih diperlukan.

## Unduh bertahap untuk wilayah luas (sejak 1.20.0)

Batas 2.000 m sebelum versi 1.20.0 adalah **batas yang dibuat aplikasi**, bukan batas OpenStreetMap. Server Overpass membatasi **beban** satu permintaan (waktu proses ±180 detik dan memori ±512 MB per kueri) serta pemakaian wajar (kurang dari ±10.000 kueri dan ±1 GB data per hari, dan hanya beberapa kueri bersamaan per komputer). Area luas yang padat akan gagal bila diminta sekaligus. Karena itu area besar dipecah:

| Lebar | Petak | Ukuran petak |
|---|---|---|
| ≤ 2.000 m | 1 (seperti sebelumnya) | — |
| 2.001–4.000 m | 2 × 2 = 4 | ±1.000–2.000 m |
| 5.000 m | 3 × 3 = 9 | ±1.667 m |
| 10.000 m | 5 × 5 = 25 | 2.000 m |

1. **Grid petak** tampil sebagai garis tipis di dalam kotak oranye, dengan jumlah petak dan perkiraan kasar lama unduhan.
2. Setiap petak diunduh seperti satu area biasa (jalan satu kueri; bangunan/air/taman per sub-petak ±700 m; server cadangan, hedging, dan pemecahan otomatis tetap berlaku). Paling banyak 2 kueri bersamaan, dengan **jeda 1 detik** antarkueri agar sopan terhadap server gratis.
3. **Tanpa garis ganda, tanpa celah.** OpenStreetMap mengirim setiap jalan secara utuh (`out geom`), juga bila jalan itu melewati tepi petak. Jalan yang sama dari dua petak dikenali dari tipe + ID OSM dan disimpan sekali. Pemotongan dilakukan sekali di tepi kotak besar, bukan di tepi petak. Uji e2e memastikan hasil 4.000 m sekali ambil = hasil 2 × 2 petak (jumlah garis dan panjang total per layer sama persis).
4. **Progres per petak** di jendela proses: abu-abu = antre, kuning = sedang diunduh, hijau = selesai, merah = gagal, plus tulisan *Petak 7/25 selesai*.
5. **Lanjutkan bila gagal.** Bila sebagian petak gagal di semua server, peta *tidak* disisipkan setengah jadi. Pesan menyebut petak yang gagal; bagian yang berhasil disimpan sementara di memori browser. Klik **Sisipkan ke denah** lagi (jangan muat ulang halaman) dan hanya bagian yang gagal yang diunduh ulang.
6. **Tercatat untuk publikasi:** laporan, bagian Metode, dan baris parameter ekspor menyebut "diunduh bertahap N petak ±… m".
7. **Proyeksi.** Koordinat tetap diproyeksikan dari satu titik pusat. Pada jarak 5 km dari pusat, salah skala proyeksi ekuirektangular lokal < 0,02 %.

**Bangunan untuk area > 4.000 m.** Kota padat bisa memiliki ratusan ribu poligon bangunan dalam 10 × 10 km. Unduhan menjadi sangat lama dan browser berisiko *nge-lag*, *hang*, atau tab tertutup karena kehabisan memori. Aplikasi menampilkan peringatan merah di jendela pemilih area dan dialog konfirmasi (*Batal* · *Tetap unduh bangunan* · *Unduh tanpa bangunan*). VGA dan isovist juga tidak praktis di skala ini; untuk analisis segmen/axial skala kota, jaringan jalan saja sudah cukup.

## Lengkapi peta yang sudah ada (sejak 1.21.0)

Bila denah sudah berisi peta OSM, area di sebelahnya bisa ditambahkan tanpa menimpa gambar lama:

1. Buka lagi **🗺 Sisipkan peta dari OpenStreetMap**. Di atas panel info muncul **Sambung ke peta yang ada: ↑ Utara · ↓ Selatan · ← Barat · → Timur**. Tombol ini menempatkan kotak baru (dengan lebar yang sedang dipilih) tepat bersebelahan dengan gabungan area lama. Kotak juga bisa dipindah sendiri dengan klik peta; boleh tumpang-tindih dengan area lama.
2. Klik **Sisipkan ke denah**, lalu pilih **Lengkapi peta yang ada**.
3. Hasilnya:
   - hanya bagian di **luar** area lama yang ditambahkan, ke layer OSM dengan nama yang sama (`OSM_JALAN_UTAMA`, `OSM_BANGUNAN`, …);
   - garis lama tidak diubah sedikit pun, termasuk garis yang sudah Anda edit, hapus, atau rapikan;
   - jalan yang melintasi batas area **disambung otomatis**: titik potongnya dihitung dengan rumus yang sama dengan impor lama, dan ujung baru yang berjarak ≤ 5 mm dari ujung lama ditempelkan ke titik lama;
   - hasil analisis perlu dijalankan ulang; **Ctrl+Z** membatalkan seluruh pelengkapan sekaligus.

Pilihan lain di dialog yang sama: **Tambahkan sebagai layer baru** (seluruh area baru di layer terpisah, bisa tumpang-tindih) dan **Ganti denah** (denah dan hasil sekarang dihapus).

## Hal yang perlu diperhatikan

- **Butuh internet.** Data dan ubin diambil dari server OSM saat itu juga. Setelah disisipkan dan disimpan sebagai proyek, denah bisa dibuka tanpa internet. Hanya peta latarnya yang perlu internet.
- **Kelengkapan data** bergantung pada pemetaan sukarelawan OSM. Di beberapa wilayah Indonesia, bangunan atau gang kecil belum lengkap. Periksa dengan peta latar atau survei, lalu tambah atau hapus garis dengan alat gambar.
- **Server sibuk atau lambat ditangani otomatis** (lihat bagian berikut). Pesan galat hanya muncul bila *semua* server gagal; pesan itu menyebut jawaban tiap server. Bila terjadi, coba lagi beberapa menit kemudian atau perkecil lebar area.
- **Skala.** Jangan menerapkan *Skala koordinat* pada data OSM (sudah dalam meter). Bila diskalakan, posisi geografis dilepas dan peta latar dimatikan.
- **Waktu VGA pada kawasan kota.** Biaya graf visibilitas dan properti isovist bergantung pada banyaknya garis dinding, bukan hanya jumlah sel. Sebelum VGA berjalan, aplikasi mengukur beberapa sel contoh di komputer Anda dan menampilkan perkiraannya (graf dan isovist terpisah). Bila lebih dari 30 detik, Anda bisa memilih ukuran sel lebih besar atau menjalankan tanpa properti isovist.

## Unduhan tahan gangguan (banyak server)

Mahasiswa sering mengunduh pada jam yang sama, dan server Overpass publik kadang sibuk atau kehabisan waktu. Karena itu, SintaksRuang memakai beberapa lapis cadangan:

1. **Enam server Overpass:**
   - `overpass-api.de`;
   - `maps.mail.ru` (VK);
   - `overpass.private.coffee`;
   - `overpass.kumi.systems`;
   - `z.overpass-api.de`;
   - `lz4.overpass-api.de`.

   Server yang terakhir berhasil dicoba lebih dulu, dan urutannya diingat browser. Server yang sibuk, lambat, atau mati diistirahatkan sementara dan dipindah ke belakang antrean.
2. **Pindah server otomatis.** Jawaban "sibuk" (HTTP 429), kelebihan beban (502/503/504), "runtime error / Query timed out", atau jawaban yang tidak bisa dibaca langsung dialihkan ke server berikutnya.
3. **Hedging.** Bila server pertama belum menjawab dalam 20 detik, server berikutnya ikut dicoba. Jawaban pertama yang sah dipakai, dan permintaan lainnya dibatalkan.
4. **Area dipecah menjadi petak:**
   - jalan dan rel diambil sekaligus;
   - bangunan, air, dan taman diambil per petak ≤ ±700 m (area 1.000 m = 4 petak, 2.000 m = 9 petak), paling banyak dua petak bersamaan;
   - petak yang tetap gagal di semua server dipecah lagi menjadi 4, hingga ±160 m;
   - objek yang muncul di beberapa petak hanya disimpan sekali.
5. **Semua server sibuk:** aplikasi menunggu 10 lalu 20 detik, kemudian mencoba lagi.
6. **Cadangan terakhir.** Petak kecil (≤ 600 m) yang gagal di semua server Overpass diambil dari **API utama OpenStreetMap** (`api.openstreetmap.org`, format XML). API ini memakai infrastruktur yang terpisah dari Overpass.

Jendela proses menampilkan server yang sedang dipakai dan jumlah bagian yang selesai. Pesan akhir menyebut server yang benar-benar dipakai. Tombol **Batal** menghentikan semua permintaan seketika.

## Setelah disisipkan: periksa jaringan jalan (sejak 1.12.0)

Data jalan OSM dibuat sukarelawan, jadi tidak selalu saling tersambung: ada jalan yang berhenti beberapa meter sebelum simpang, jalan yang bersilangan tanpa titik simpul, atau jalan penghubung yang tidak ikut diunduh. Setelah *Sisipkan peta OSM*, aplikasi langsung memeriksa jaringan jalan. Bila **belum siap**, panel *Periksa & rapikan jaringan* terbuka di kanan.

- Jembatan dan terowongan (tag `bridge`, `tunnel`, `layer`) masuk layer sendiri: `OSM_…_JEMBATAN` dan `OSM_…_TEROWONGAN`. Persilangannya dengan jalan di bawahnya tidak dianggap simpang.
- Jalan OSM adalah **as jalan**, bukan garis axial. Analisis yang tepat: **Segmen** dengan sumber *As jalan*.
- Panduan lengkap: [`PERIKSA_JARINGAN.md`](PERIKSA_JARINGAN.md).

## Lisensi dan atribusi

- Data © **kontributor OpenStreetMap**, lisensi **ODbL** (<https://www.openstreetmap.org/copyright>).
- Cantumkan "© kontributor OpenStreetMap" pada gambar dan laporan yang memakai data atau peta latar ini. Aplikasi otomatis menuliskannya di pojok kanan bawah kanvas dan di ekspor PNG.
- Layanan yang dipakai: ubin `tile.openstreetmap.org`, pencarian Nominatim (`nominatim.openstreetmap.org`), Overpass API (enam server, lihat di atas), dan cadangan API utama OSM (`api.openstreetmap.org`). Layanan ini gratis dengan aturan pemakaian wajar. Pencarian hanya dikirim saat tombol **Cari** ditekan, bukan saat mengetik.

## Catatan teknis (untuk pengembang)

- **Kode:**
  - `dev/src/app7_osm.js`: jendela pemilih, peta latar, unduhan banyak server (`OSM_OVERPASS`, `ovpRace`, `ovpFetchArea`, `osmDownload`, `osmApiMap`);
  - `dev/src/geom.js`: `Geo.overpassQuery`, `Geo.parseOverpass` (jembatan/terowongan → layer sendiri lewat `Geo.osmLevel`), `Geo.splitBBox`, `Geo.mergeOsmElements`, `Geo.osmXmlToElements`, `Geo.clipSeg`, `Geo.lonLatToLocal`/`localToLonLat`.
- **Mengubah daftar server:** edit `OSM_OVERPASS` di `app7_osm.js`. Waktu tunggu ada di objek `OVP` (`hedge`, `timeout`, `timeoutTile`, `busyWait`, `apiTimeout`).
- **Proyeksi:** ekuirektangular lokal, `x = (λ−λ₀)·R·cos φ₀`, `y = (φ−φ₀)·R` dengan R = 6.371.008,8 m. Galat di bawah 0,1% untuk area beberapa kilometer.
- **Header Cloudflare.** Situs memakai `Cross-Origin-Embedder-Policy: require-corp` (untuk memori bersama). Ubin dimuat dengan `crossOrigin="anonymous"`, dan server OSM mengirim `Access-Control-Allow-Origin: *`, sehingga tetap bisa dimuat dan ekspor PNG tidak terblokir. Tidak perlu mengubah `_headers`.
- **Posisi geografis** disimpan di file proyek (`geoRef.origin = [bujur, lintang]`), bersama status peta latar.
- **Pengujian:** uji unit (`npm test`, bagian "OSM") memeriksa proyeksi, pemotongan, kategori, dan kueri. Uji browser memakai jawaban tiruan dari server OSM: alur cari → titik pusat & lebar area (klik peta, ketik koordinat, pilihan cepat, batas 50–2.000 m) → sisipkan → analisis segmen → ekspor PNG → simpan/muat proyek → sisipan kedua, serta pesan galat saat tidak ada koneksi. Skenario *Server OSM cadangan* menguji: server utama menjawab "Query timed out" → pindah server; semua server menolak area > 600 m → area dipecah dan hasilnya identik dengan unduhan normal; semua Overpass rusak untuk bangunan → API OSM; server lambat → hedging; semua sibuk → tunggu lalu berhasil; tanpa internet → pesan jelas; batal → berhenti < 2 detik.

## Bangunan Google Open Buildings (1.25.0)

Bangunan OSM belum lengkap? Centang **Bangunan Google Open Buildings** di jendela yang sama. Cara pakai, sumber data, lisensi (CC BY 4.0 / ODbL), dan validasinya ada di [BANGUNAN_GOOGLE.md](BANGUNAN_GOOGLE.md).
