# Peta latar satelit dan garis sirkulasi tambahan

Mulai versi 1.14.0. Fitur ini membantu dua hal:

1. **Memeriksa** apakah jalan di data (OpenStreetMap atau DXF) sesuai dengan kondisi nyata, dengan citra satelit di bawah peta.
2. **Melengkapi** jaringan dengan jalur yang belum ada di data, misalnya gang, jalan setapak, atau jalan lingkungan baru, supaya analisis axial dan segmen lebih detail.

## 1. Peta latar

Ada di panel kanan (**Tampilan → Peta latar**) dan menu **Tampilan → Peta latar**.

| Pilihan | Sumber | Kapan dipakai |
|---|---|---|
| Peta jalan (OSM) | tile.openstreetmap.org | peta biasa |
| **Satelit** | Esri World Imagery | melihat kondisi nyata: atap rumah, gang, jalan setapak |
| **Satelit + label** | Esri World Imagery + nama jalan & tempat Esri | sama, dengan nama jalan |

- Peta latar hanya tersedia bila denah punya posisi geografis: dari **Sisipkan peta OSM** atau GeoJSON lintang/bujur.
- Geser **Terang** untuk mengatur kecerahan. Saat memilih satelit, kecerahan otomatis dinaikkan ke 0,9.
- Atribusi sumber peta ditulis otomatis di pojok peta, di PNG ekspor, dan di laporan. Jangan dihapus bila gambar dipakai di publikasi.
- **Tanggal pemotretan citra** berbeda di tiap lokasi dan bisa beberapa tahun lalu. Bila ragu (misalnya ada pembangunan baru), cek di lapangan.
- Bila jaringan kampus memblokir `server.arcgisonline.com`, aplikasi memberi peringatan. Pakai *Peta jalan (OSM)*.

## 2. Menggambar garis sirkulasi

1. Sisipkan peta OSM (atau buka DXF jalan), lalu pilih **Peta latar → Satelit**.
2. Di panel 1 (*Denah & layer*), pilih jenis sirkulasi: **Gang**, **Jalan setapak**, **Jalan lingkungan**, **Jalan kendaraan**, atau **Sirkulasi lain**.
3. Klik **✎ Gambar garis sirkulasi** (atau tekan **G**, atau ikon garis berkelok di toolbar).
4. Klik titik demi titik mengikuti jalur di citra.
   - **●** kuning = titik menempel di **ujung** jalan.
   - **◆** kuning = titik menempel di **badan** jalan. Jalan itu otomatis dibelah di titik tersebut supaya tersambung.
   - Seret = geser peta, roda mouse = zoom. **Shift** = kunci sudut 45°.
   - **Backspace** = hapus titik terakhir, **Esc** = batal.
5. **Klik ganda** atau **Enter** untuk selesai. Garis masuk layer **Tambahan – Gang** (atau jenis lain).
6. **Ctrl+Z** membatalkan satu garis utuh, termasuk pembelahan jalan.

**Sambungkan di persilangan** (bawaan aktif): bila garis baru memotong jalan lain, keduanya diberi titik sambung di titik potong. Jembatan dan terowongan OSM (layer `…_JEMBATAN`, `…_TEROWONGAN`) tidak disambungkan. Matikan centang ini bila garis baru melintas di bawah/atas jalan tanpa simpang.

Bila ujung garis tidak menempel pada jalan, muncul peringatan. Itu tidak masalah untuk jalan buntu yang sebenarnya.

### Mengapa harus menempel?

Data OSM adalah **garis tengah jalan** (*road centre line*). Di analisis segmen model *As jalan*, dua garis dianggap tersambung **hanya bila berbagi titik ujung** (Turner, 2007; depthmapX "segment map from road-centre lines"). Gang yang ujungnya berhenti 30 cm sebelum jalan, atau berhenti di tengah badan jalan tanpa simpul, tidak akan tersambung. Karena itu alat ini membelah jalan di titik tempel.

## 3. Mengganti jenis garis yang sudah digambar (1.15.0)

Tidak perlu menggambar ulang bila jenisnya salah:

1. Tab **Denah**, alat **Pilih** (V), klik garisnya. Shift+klik untuk menambah, Shift+seret untuk memilih area.
2. Klik **Pilih seluruh ruas garis ini** bila garisnya berkelok (pilihan diperluas sampai simpang atau ujung).
3. Di panel kanan **Terpilih**, ganti **Jenis / layer garis**: jenis sirkulasi lain, atau layer data yang ada (mis. `OSM_JALAN_LINGKUNGAN`).
4. **Peran layer** juga bisa diganti di situ (berlaku untuk seluruh layer). Ctrl+Z membatalkan.

### Garis tambahan ditafsirkan sebagai apa?

Jenis garis (gang, jalan lingkungan, jalan kendaraan, dst.) **hanya label** untuk mengelompokkan, menampilkan warna, dan mencatat di laporan. Analisis axial dan segmen (seperti depthmapX) **tidak membedakan hierarki jalan**: semua garis berperan *Axial / As jalan* dihitung sama, hanya dari hubungan (topologi), sudut, dan panjangnya. Jadi gang dan jalan besar mendapat nilai integration/choice dari posisinya di jaringan, bukan dari lebarnya. Bila penelitian perlu membedakan, pakai kolom *Added Line* atau nama layer saat mengolah CSV, atau analisis segmen berbobot (kolom bobot).

## 4. Membandingkan dengan dan tanpa garis tambahan

Di panel 1 ada ringkasan **Garis tambahan** (jumlah ruas dan panjang per jenis) dan centang **Ikutkan garis tambahan dalam analisis**.

- Hapus centang lalu jalankan ulang analisis → hasil tanpa garis tambahan. Belahan pada jalan asli **digabung kembali**, jadi datanya identik dengan sebelum menggambar (jumlah segmen, NACH, NAIN sama persis).
- Centang lagi → titik sambung dipasang lagi.

Hasil axial dan segmen mendapat kolom **Added Line**: `1` = garis/segmen tambahan, `0` = data asli. Kolom ini ikut CSV dan GeoJSON, sehingga bisa difilter di Excel/QGIS (misalnya membandingkan rata-rata NACH gang vs jalan).

## 5. Di laporan

- Bagian *Data* dan *Metode* menulis jumlah dan panjang garis tambahan per jenis, bahwa garis didigitasi manual oleh peneliti (di atas citra satelit Esri bila begitu), dan cara pembandingannya.
- Esri World Imagery masuk daftar pustaka bila garis digambar di atas citra satelit.
- Setiap garis yang digambar juga tercatat di **Log aplikasi** (jenis, panjang, jumlah titik sambung baru).

Saran untuk metode penelitian: sebutkan bahwa jaringan OSM dilengkapi digitasi manual, jumlah/panjangnya, dan sertakan hasil dengan dan tanpa garis tambahan bila perbedaannya berarti.

## 6. Cara validasi

1. **Sambungan**: gambar gang dengan satu ujung di badan jalan (◆). Jalankan *Periksa jaringan*: tidak boleh ada celah di titik itu. Di peta segmen, Connectivity segmen gang di ujung itu = 2 (dua potongan jalan) + jumlah segmen di ujung lainnya.
2. **Banding depthmapX**: ekspor *Garis denah, axial & peta segmen (DXF)*, buka di depthmapX → *Segment analysis* (dari garis tengah jalan). Connectivity harus **sama persis**, NAIN/NACH selisih ≤ 0,1 % (pembulatan).
3. **Tanpa garis tambahan**: hapus centang *Ikutkan garis tambahan*, jalankan ulang. Hasil harus sama persis dengan hasil sebelum menggambar.

Uji otomatis: skenario e2e *Peta satelit + garis sirkulasi tambahan* (`dev/test/e2e_all.py`).

## 7. Lisensi citra

Esri World Imagery boleh dipakai dengan atribusi "Citra © Esri, Maxar, Earthstar Geographics", dan Esri mengizinkan citranya dipakai untuk menelusuri (digitasi) jalan, termasuk untuk OpenStreetMap. Untuk pemakaian komersial atau sangat banyak pengguna, periksa syarat layanan Esri terbaru; mungkin perlu akun ArcGIS. Garis yang Anda gambar adalah data Anda sendiri.

Bila garis tambahan ingin disumbangkan ke OpenStreetMap, gambarlah langsung di editor OSM (iD/JOSM) dengan citra Esri. Garis dari aplikasi ini memakai koordinat lokal dalam meter.
