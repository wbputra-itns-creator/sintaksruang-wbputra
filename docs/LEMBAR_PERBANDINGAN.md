# Lembar perbandingan denah dan proses J-graph (sejak 1.28.0)

Kode: `app33_banding.js` (lembar), `app34_proses.js` (proses langkah demi langkah), `ThruTask` di `worker.js` (Through Vision), `Geo.splitCut`, `Geo.roomContacts`, `Geo.roomOutlines`, `Geo.roomConvexity` di `geom.js`.

## 1. Lembar perbandingan

Beberapa denah disandingkan dalam satu gambar. Kolom = denah, baris = jenis analisis.

1. Buka denah, isi ruang, centang **Through Vision**, jalankan VGA.
2. Klik **Kenali ruang**, beri nama ruang (*Nama ruang*), pilih ruang nomor 1.
3. Isi nama varian, klik **Simpan sebagai varian**.
4. Buka denah berikutnya dan ulangi. Varian yang tersimpan tidak hilang.
5. Klik **Buka lembar perbandingan** (juga di menu *Analisis*). Simpan sebagai PNG, SVG, atau CSV.

Baris yang tersedia: denah, convex map, J-graph ruang berwarna RA, Visual Integration [HH], Through Vision, Visual Control, Visual Controllability. Baris lain bisa dinyalakan: Connectivity, Mean Depth, Clustering, Isovist Area, denah dengan garis axial, dan J-graph garis axial.

**Supaya perbandingan sah:** pakai ukuran sel dan radius yang sama. Connectivity, Control, dan Through Vision bergantung pada jumlah sel. Aplikasi memberi peringatan bila ukuran sel, radius, atau satuan berbeda. Semua denah digambar dengan skala yang sama, dan rentang warna bawaan sama untuk semua denah.

Varian adalah salinan hasil pada saat disimpan. Bila denah diubah, simpan varian baru. Varian ikut tersimpan di file proyek dan tidak dikirim ke server.

## 2. Convex map

Ruang dikenali otomatis dari isian VGA (`J_GRAPH.md` bagian 3), lalu digambar mengikuti tepi sel. Tanda hitam tebal = pintu atau bukaan.

- Secara bawaan ini **bukan** convex map minimal menurut Hillier & Hanson (ruang cembung terbesar dan paling sedikit). Ruang L tetap satu ruang sampai dipisah dengan **Pisahkan ruang** (klik dua titik, dari dinding ke dinding).
- **Sejak 1.29.0:** centang **◇ Ruang konveks** di panel J-graph. Aplikasi lalu membagi ruang yang belum cembung secara otomatis ("paling sedikit dan paling gemuk"), dan lembar perbandingan memakai pembagian itu. Cara kerja dan validasinya: `VGA_LANJUT_DAN_GARIS_OTOMATIS.md` bagian 5.
- Kecembungan = luas sel ruang ÷ luas selubung cembungnya. Nilai 1 = cembung. Lekukan pintu kecil bisa menurunkannya menjadi sekitar 0,96, jadi hanya ruang di bawah 0,93 (batas perkiraan aplikasi) yang disebut di bawah gambar.
- Kedua sisi garis pemisah tetap berhubungan, karena di sana tidak ada dinding.

## 3. Warna J-graph: RA

RA = 2(MD − 1) / (k − 2), dengan MD = kedalaman rata-rata dan k = jumlah ruang (Hillier & Hanson 1984). RA kecil = terintegrasi, jadi warnanya merah. RA dipakai pada gambar contoh; untuk membandingkan denah dengan jumlah ruang yang jauh berbeda, Integration [HH] (memakai RRA) lebih tepat.

## 4. Through Vision

Nilai sel *c* = berapa kali garis pandang antara dua sel yang saling terlihat melewati *c*. Algoritma mengikuti `VGAThroughVision` dan `PixelBase::quickPixelateLine` di depthmapX, termasuk dua sifat ini:

- setiap pasangan dihitung dua arah dan sel ujung tidak dihitung;
- garis yang tepat diagonal (45°) tidak menambah nilai. Ini perilaku kode depthmapX dan dipertahankan supaya angkanya sama.

### Validasi terhadap depthmapXcli (toleransi: 0)

| Denah | Sel | Jumlah sel | Sel berbeda |
|---|---|---|---|
| Galeri | 1 m | 876 | 0 |
| Galeri | 0,5 m | 3.896 | 0 |
| Rumah | 1 m | 500 | 0 |
| Rumah | 0,5 m | 2.146 | 83 (maks. 0,145%) |

Selisih pada baris terakhir berasal dari file `.graph` depthmapX, bukan dari hitungan. Saat graf disimpan, satu bilangan disimpan dalam 4 bit (maksimum 15), sehingga 7 dari 1.298.736 pasangan sel berubah ketika file dibuka lagi. Fungsi garis asli depthmapX yang dijalankan pada graf yang benar memberi hasil sama dengan aplikasi di semua 2.146 sel.

Selain itu, laporan menghitung ulang Through Vision dengan validator yang ditulis terpisah (`Val.throughVision`) bila denah berisi paling banyak 1.500 sel. Uji tetap: `dev/test/algo.test.js` (galeri 1 m) dan skenario e2e *Lembar perbandingan denah*.

## 5. Dari denah ke J-graph

Menu *Analisis → Dari denah ke J-graph*, atau tombol di kotak J-graph. Lima langkah: denah, satuan ruang, hubungan, simpul, J-graph. Sumbernya garis axial (maks. 60) atau ruang yang dikenali.

- Klik garis atau kotak untuk menyorot rute terpendek dari akar.
- Ganti akar untuk melihat J-graph dari ruang lain.
- **Contoh denah kantor** (menu *File → Contoh*) berisi garis A–F dengan hubungan AB, AC, BD, DE, EF.

Simpul pada langkah ini adalah garis axial atau ruang. Keduanya memberi J-graph yang berbeda; sebutkan yang mana di laporan.

## Rujukan

- Hillier, B., & Hanson, J. (1984). *The Social Logic of Space*. Cambridge University Press.
- Turner, A., Doxa, M., O'Sullivan, D., & Penn, A. (2001). From isovists to visibility graphs. *Environment and Planning B*, 28(1), 103–121.
- depthmapX (GPL-3.0), Space Syntax Laboratory UCL.
