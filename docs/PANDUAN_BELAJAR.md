# Panduan belajar di SintaksRuang

SintaksRuang dibuat untuk **pendidikan**. Mahasiswa dipandu di setiap tahap analisis oleh empat alat bantu yang saling melengkapi. Dokumen ini menjelaskan alat bantu tersebut dan arti notasi yang paling sering membingungkan (n, R1, R2, R3, R800 metric, R1.00, dan sebagainya).

## 1. Alat bantu belajar

| Alat bantu | Tampilannya | Kegunaan |
|---|---|---|
| **Mulai di sini** | layar sambutan *Mau menganalisis apa?* dengan 5 kartu (VGA, isovist, axial, segmen, UPM); juga di *Bantuan → Mulai di sini* | Mahasiswa memilih **tujuan** dulu. Aplikasi menjelaskan **gambar yang dibutuhkan** (contoh: VGA butuh denah dengan garis dinding; segmen butuh garis jalan, bisa dari OpenStreetMap) lalu menawarkan tindakan. Bila sudah punya DXF, pilih *Saya sudah punya gambar DXF*: setelah dibuka, aplikasi menandai analisis yang cocok. |
| **Kartu Tujuan Anda** | kartu berbingkai hijau di atas panel kiri | Daftar langkah untuk tujuan yang dipilih: ✔ = selesai, ▶ = langkah sekarang (dengan penjelasan singkat dan tombol *Tunjukkan*). Bisa diganti atau ditutup kapan saja. |
| **Untuk apa?** | kotak kecil di awal setiap panel langkah | Satu kalimat sederhana tentang kegunaan panel itu, tanpa istilah teknis. |
| **Saran langkah berikutnya** | kotak oranye di panel 2 setelah VGA selesai | Menyarankan tiga analisis lanjutan dengan satu klik: isovist titik, animasi isovist pergerakan orang di dalam ruang, dan J-graph kedalaman ruang. Ketiganya juga muncul sebagai langkah opsional di kartu *Tujuan Anda*. |
| **Layer analisis** | kartu paling atas di panel kanan | Seperti panel *Index* di depthmapX: setiap hasil (peta VGA, axial, segmen, isovist, jalur isovist) menjadi layer. Centang = tampilkan, hilangkan centang = sembunyikan (hasil tetap tersimpan), × = hapus hasil itu saja tanpa menghapus gambar. Alur untuk mahasiswa: matikan layer analisis sebelumnya → pilih analisis berikutnya → jalankan. |
| **Jelaskan nilai ini** | tombol di panel *Terpilih* setelah satu sel/garis/segmen diklik | Menunjukkan cincin kedalaman yang tumbuh di peta, tabel n_d, dan hitungan TD → MD → RA → RRA → Integration langkah demi langkah, lalu mencocokkannya dengan angka di peta (✔). Lihat `docs/JELASKAN_NILAI.md`. |
| **Tombol (i)** | lingkaran biru kecil berhuruf *i* di samping judul panel, kontrol, kolom atribut, dan tabel hasil | Klik untuk membuka penjelasan: apa artinya, bagaimana dihitung, dan kapan dipakai. Klik lagi, tekan Esc, atau klik di luar untuk menutup. |
| **Sorotan oranye** | tombol berikutnya berbingkai oranye berdenyut; nomor panel tahap berikutnya berwarna oranye; tahap yang selesai menjadi ✔ hijau | Menunjukkan **langkah atau perintah berikutnya** yang perlu diklik. Matikan atau nyalakan lewat *Bantuan → Sorot langkah berikutnya (oranye)*. Pilihan ini diingat browser. |
| **Tooltip** | kotak gelap saat kursor diam di atas tombol atau kontrol | Dua tingkat: **kalimat sederhana** (apa gunanya, dalam bahasa sehari-hari) dan contoh/tips, lalu di baris kecil bertanda ⚙ **istilah teknis** dan padanannya di depthmapX/JMP (mis. "Tools → Visibility → Set Grid"). |
| **Pemandu langkah demi langkah** | kartu yang menunjuk ke tombol, dengan tombol *Lanjut* | Tiga tur: analisis spasial **kota** (tutorial UCL urban), analisis spasial **bangunan** (VGA), dan **model kinerja urban** (UPM). Buka dari *Bantuan* atau tombol *Panduan*. Setiap kartu tahap UPM juga punya tombol *Pandu*. |

### Di mana saja ada (i)

- **Panel kiri:**
  - judul keenam panel (Denah, VGA, Axial, Segmen, Agen, UPM);
  - setiap pengaturan: ukuran grid, isi ruang, radius, toleransi, Choice dan cara Choice, ukuran lokal, jenis analisis, tulip bins, jenis radius, bobot, stub, step depth, link/unlink, skala koordinat, peran layer, dan parameter agen;
  - kesepuluh kartu tahap UPM.
- **Panel kanan:**
  - atribut, warna, kelas, rentang, alat kolom, bandingkan, dan peta latar OSM;
  - kartu *Terpilih*, dengan (i) di samping **setiap nama kolom**;
  - scatter plot.
- **Jendela Model regresi:**
  - Y, transformasi, dan X (setiap kolom X punya (i));
  - Fit Y by X / Jalankan model;
  - Summary of Fit, Analysis of Variance, Parameter Estimates, dan rumus prediksi.
- **Jendela Tabel data:** tabel, *Hitungan → per jam*, dan *Impor CSV*.
- **Jendela Sisipkan peta OSM:** judul, lebar area (termasuk efek tepi), dan pilihan data yang disisipkan.

**Penjelasan kolom bersifat dinamis.** Untuk kolom seperti `T1024 Choice R800 metric`, penjelasannya menguraikan bagian-bagiannya:

- **T1024** = tulip 1024 bin;
- **Choice** = potensi dilewati;
- **R800 metric** = radius jalan 800 m (± 10 menit jalan kaki).

## 2. Arti n, R1, R2, R3, R800 …

Radius membatasi seberapa jauh perhitungan "melihat" jaringan dari setiap elemen. Satuannya bergantung pada jenis analisis.

| Ditulis | Analisis | Artinya |
|---|---|---|
| **n** (tanpa akhiran) | semua | **global**: seluruh jaringan/denah ikut dihitung. Contoh: `Integration [HH]`, `T1024 Choice`, `NACH` |
| **R1** | axial | hanya garis yang langsung terhubung (= connectivity) |
| **R2** | axial | garis dalam ≤ 2 langkah (tetangga, lalu tetangga dari tetangga) |
| **R3** | axial | garis dalam ≤ 3 langkah (3 kali pindah garis/belok). `Integration [HH] R3` = **integrasi lokal**, ukuran paling umum untuk pergerakan pejalan kaki lokal |
| **R3** | VGA | sel dalam ≤ 3 **langkah visual** (berapa kali "berpindah pandangan") |
| **R3 step** | segmen | segmen dalam ≤ 3 langkah segmen |
| **R400 metric** | segmen | jarak jalan ≤ 400 m ≈ **5 menit jalan kaki**: pergerakan lokal |
| **R800 metric** | segmen | ≤ 800 m ≈ 10 menit: skala lingkungan (dipakai untuk NACH dalam UPM) |
| **R1200–R2000 metric** | segmen | skala kawasan |
| **R5000–R10000 metric** | segmen | skala kota: menyorot jalan utama |
| **R1.00 / R2.00** | segmen (radius sudut) | total belokan ≤ 1 atau ≤ 2 belokan siku (90° = 1) |

**Kaidah praktis:** Choice dengan radius kecil menyorot jalan pintas lokal; radius besar menyorot jalan utama kota. Bandingkan beberapa radius untuk melihat struktur multi-skala.

## 3. Ukuran utama secara singkat

### VGA dan isovist (Turner, Doxa, O'Sullivan & Penn, 2001)

- Denah diisi **grid titik**. Ukuran sel ±1 m disarankan karena sesuai skala tubuh manusia; aplikasi juga menerima ukuran lain.
- Setiap titik adalah simpul graf, dan dua titik dihubungkan bila **saling terlihat**.
- Kumpulan titik yang terlihat dari satu titik adalah **isovist** titik itu.

Ukuran yang dihasilkan:

- **Connectivity** (*k*): jumlah titik yang terlihat. Nilainya sebanding dengan **luas isovist**.
- **Visual Clustering Coefficient** (*C*): proporsi pasangan titik dalam isovist yang juga saling melihat.
  - Tinggi di ruang cembung atau tertutup.
  - Rendah di persimpangan dan tikungan, yaitu titik keputusan saat bergerak.
  - Turner dkk. memakai *C* untuk menandai di mana pandangan "terbuka" ke ruang baru.
- **Visual Mean Depth** (*L̄*): rata-rata langkah visual ke semua titik. **Visual Integration [HH]** adalah kebalikannya yang dinormalisasi: tinggi berarti mudah terlihat dari mana-mana. Ukuran ini berkaitan dengan pergerakan dan kepadatan orang.
- **Control / Controllability**:
  - *Control* tinggi bila titik melihat banyak ruang yang masing-masing hanya melihat sedikit;
  - *Controllability* tinggi bila titik mudah diawasi dari sekitarnya.
- **Properti isovist:**
  - Area, Perimeter;
  - Compactness = 4πA/P²;
  - Occlusivity: panjang tepi yang bukan dinding, yaitu "ruang tersembunyi";
  - Drift: arah tarikan pandangan;
  - Max/Min Radial.
  - **Kawasan kota dari OSM: mahasiswa yang memutuskan** apakah *Properti isovist* dicentang.
    - Waktu hitungnya bergantung pada banyaknya dinding (ribuan pada peta kota), jadi bisa lama. Sebelum VGA berjalan, aplikasi menampilkan perkiraan waktu yang diukur di komputer Anda.
    - Centang bila bidang pandang adalah inti studi, misalnya **jalur evakuasi**: seberapa jauh orang melihat dari posisinya (Max Radial), seberapa luas ruang yang terlihat (Area), jarak ke pembatas terdekat (Min Radial), dan tepi tersembunyi tempat jalan keluar bisa tak terlihat (Occlusivity).
    - Hilangkan centang bila yang dibutuhkan hanya integrasi dan connectivity (keduanya tetap dihitung), atau pakai alat **Isovist** di titik-titik tertentu.

### Axial dan segmen

- **Integration**: seberapa "dekat" (sedikit belokan) suatu jalan ke semua jalan lain. Artinya *potensi menjadi tujuan* (*to-movement*).
- **Choice**: seberapa sering suatu jalan dilalui rute terpendek antar semua pasangan. Artinya *potensi dilewati* (*through-movement*).
- **NACH** = log(Choice+1) / log(Total Depth+3) dan **NAIN** = NC^1,2 / (TD+2): versi ternormalisasi (Hillier, Yang & Turner, 2012) yang bisa dibandingkan antarkota.
- **Intelligibility**: R² antara Connectivity (lokal) dan Integration global. Tinggi berarti struktur keseluruhan bisa "dibaca" dari apa yang terlihat setempat.

### Model regresi (UPM)

- **R²**: proporsi variasi Y yang dijelaskan model. SOP UCL: ≥ 0,5.
- **t Ratio** = Estimate / Std Error. SOP: |t| > 2.
- **Prob>|t|** (nilai p): peluang koefisien sebesar itu muncul kebetulan. SOP: < 0,01.
- **VIF**: tumpang tindih antar-X. Nilainya sebaiknya < 5.
- **ln(Y+2)**: transformasi SOP untuk hitungan pejalan kaki. Prediksi dikembalikan ke skala asli dengan Ŷ = e^ŷ − 2.

Rincian setiap tahap ada di [SOP_UPM.md](SOP_UPM.md).

## 4. Saran untuk dosen

- Minta mahasiswa membuka **(i)** sebelum menjalankan setiap analisis, lalu menuliskan arti kolom yang dipakai di laporan dengan kata-kata sendiri.
- Gunakan **Contoh latihan** UPM untuk satu sesi kelas: kesepuluh tahap bisa dicoba dalam satu sesi, sebelum mahasiswa mengumpulkan data lapangan sendiri.
- Untuk mahasiswa yang benar-benar baru, minta mereka mulai dari layar *Mau menganalisis apa?* dan mengikuti kartu *Tujuan Anda* sampai semua langkah bertanda ✔.
- **Animasi isovist** cocok untuk mengenalkan konsep isovist dan *serial vision*: mahasiswa menggambar rute pengunjung (mis. dari pintu masuk ke ruang utama), memutar animasinya, lalu membahas grafik luas bidang pandang — di mana pandangan tiba-tiba terbuka atau tertutup. GIF-nya bisa langsung dipakai di presentasi. Titik yang salah (menembus dinding, di dalam kolom) cukup **diseret** di peta, disisipi titik di pintu dengan **klik ganda**, atau diperbaiki dengan **🔧 Perbaiki otomatis**. Lihat [ANIMASI_ISOVIST.md](ANIMASI_ISOVIST.md).
- **J-graph** cocok untuk mengenalkan kedalaman ruang (Hillier & Hanson): setelah VGA, minta mahasiswa mengenali ruang, memeriksa nomor ruang di peta, memilih ruang masuk sebagai ruang 1, lalu membandingkan J-graph dengan peta Visual Integration (kesimpulan memuat korelasinya). Diskusikan pengaruh *lebar pintu maks.* terhadap pembagian ruang. Lihat [J_GRAPH.md](J_GRAPH.md).
- Tur pemandu bisa diulang kapan saja. Sorotan oranye bisa dimatikan untuk ujian atau tugas mandiri.
- Minta mahasiswa mengumpulkan **laporan A4** (*Laporan → Cetak laporan (A4)*) bersama file proyek. Laporan memuat pengaturan, rumus, peta, validasi, dan kesimpulan otomatis. Tugas mahasiswa adalah menyunting tafsirannya dan mengaitkannya dengan kondisi lapangan. Lihat [LAPORAN.md](LAPORAN.md).

## 5. Bahasa dan kesimpulan otomatis

- Tombol **ID | EN** di kanan atas mengganti bahasa seluruh antarmuka, termasuk penjelasan (i), panduan, dan tur. Cara ini berguna untuk mahasiswa internasional, atau untuk membiasakan diri dengan istilah bahasa Inggris dalam artikel jurnal. Nama kolom hasil tetap memakai istilah depthmapX dalam kedua bahasa.
- Kartu **Kesimpulan** di panel kanan menuliskan temuan utama analisis yang sedang aktif: di mana nilai tertinggi, seberapa kuat intelligibility, dan ukuran mana yang paling menjelaskan data pengamatan. Pakai kartu ini sebagai titik awal diskusi, bukan sebagai jawaban akhir.

## Rujukan

- Turner, A., Doxa, M., O'Sullivan, D. & Penn, A. (2001). From isovists to visibility graphs: a methodology for the analysis of architectural space. *Environment and Planning B*, 28(1), 103–121.
- Benedikt, M. L. (1979). To take hold of space: isovists and isovist fields. *Environment and Planning B*, 6(1), 47–65.
- Hillier, B. & Hanson, J. (1984). *The Social Logic of Space*. Cambridge University Press.
- Hillier, B., Yang, T. & Turner, A. (2012). Normalising least angle choice in Depthmap. *Journal of Space Syntax*, 3(2), 155–193.
