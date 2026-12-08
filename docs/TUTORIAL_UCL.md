# Mengikuti tutorial UCL Space Syntax di SintaksRuang

Panduan ini memetakan setiap langkah dua tutorial resmi UCL Space Syntax ke langkah yang setara di SintaksRuang:

- **Urban spatial analysis tutorial**: peta axial Barnsbury → peta segmen → analisis sudut.
- **Building spatial analysis tutorial**: denah galeri → VGA.

Panduan yang sama ada di aplikasi: **Bantuan → Tutorial UCL**.

Istilah tetap ditulis dalam bahasa Inggris bila sama dengan nama kolom atau menu di depthmapX, supaya mudah dicocokkan.

---

## A. Urban spatial analysis (axial → segmen)

Bahan: peta axial (garis axial yang digambar di CAD/GIS) dalam format DXF. Tutorial UCL memakai peta axial **Barnsbury**. Untuk mencoba tanpa file, pakai *File → Buka contoh → Jaringan jalan kota*.

| No | Langkah di depthmapX | Langkah di SintaksRuang |
|---|---|---|
| 1 | Buka depthmapX (`depthmapX.exe`) | Buka SintaksRuang di browser. Tidak perlu instalasi. |
| 2 | **File → New** | **File → Proyek baru** (bila sudah ada denah terbuka). |
| 3 | **Map → Import** → pilih file DXF | **File → Buka file…** atau seret file DXF ke panel kiri. |
| 4 | **Map → Convert Drawing Map** → *New Map Type: Axial Map* → OK | Panel **1 Denah & layer**: ubah peran layer garis menjadi **Axial / As jalan**. Garis langsung siap dianalisis. |
| 5 | **Unlink**: klik ikon unlink, pilih garis pertama, lalu garis kedua. Muncul lingkaran di titik yang tidak tersambung (mis. jalan layang). | Panel **3 Analisis axial** → **✂ Pilih 2 garis** (atau **Alat → Link / Unlink garis axial**). Klik garis pertama (menyala oranye), lalu garis kedua. Bila berpotongan, terbentuk *unlink* (lingkaran merah). Klik pasangan yang sama sekali lagi untuk membatalkan. Tekan Esc untuk membatalkan pilihan. |
| 6 | **Map → Convert Active Map** → *Segment Map* → centang *Remove axial stubs less than 40%* → OK | Panel **4 Analisis segmen**: *Sumber* = **Garis axial**, centang **Hapus stub < 40%**. Peta segmen dibuat saat analisis dijalankan, dan unlink ikut berlaku. |
| 7 | Peta segmen terbentuk | Setelah langkah 8, buka tab **Segmen**. |
| 8 | **Tools → Segment → Run Angular Segment Analysis** | Tombol **▶ Jalankan analisis segmen** (atau **Analisis → Segmen → Jalankan analisis segmen**). |
| 9 | *Select Tulip Analysis*, *Include choice* | *Jenis analisis* = **Tulip (cepat)**, *Tulip bins* = **1024**, centang **Hitung Choice**. |
| 10 | *Radius Type*: **Metric**; radius `400,800,1200,2000,5000,10000,n` → OK | *Jenis radius* = **Metrik**, *Radius* = `400,800,1200,2000,5000,10000,n`. |
| 11 | **Attributes → Add Column** → beri nama, mis. `NAChRN` | **Atribut → Tambah kolom…** (atau tombol **＋ Kolom** di panel kanan), isi nama `NAChRN`. |
| 12 | **Attributes → Edit Column** → rumus normalised choice | Di kotak *Rumus* ketik `log(value("T1024 Choice")+1)/log(value("T1024 Total Depth")+3)`. Untuk radius lain, ganti nama kolomnya, mis. `value("T1024 Choice R800 metric")`. Kotak *Sisipkan* menuliskan `value("…")` untuk Anda. |
| 13 | Peta segmen dengan nilai normalised choice dan integrasi | Tab **Segmen**; pilih atribut di panel kanan (mis. `NACH R800 metric`). Ekspor lewat **File → Ekspor** (PNG/CSV/GeoJSON). |

### Catatan untuk tutorial urban

- **NACH dan NAIN sudah dibuat otomatis** untuk setiap radius (`NACH R800 metric`, `NAIN R800 metric`, …). Langkah 11–12 tetap bisa dilakukan sebagai latihan. Hasilnya sama persis dengan kolom NACH.
- Fungsi `log` mengikuti depthmapX, yaitu logaritma basis 10. `ln` adalah logaritma natural. Untuk NACH basis log tidak berpengaruh karena berupa perbandingan.
- Analisis lain di dialog depthmapX juga tersedia di *Jenis analisis*:
  - **Sudut penuh** (*Full Angular, slower*);
  - **Topologis**;
  - **Metrik**;
  - **ukuran berbobot** (*Include weighted measures → Weight by*).
- Menjalankan analisis lagi dengan radius atau jenis lain **menambah** kolom ke peta segmen yang sama, seperti di depthmapX. Kolom buatan Anda tidak hilang selama garis dan pengaturan pemotongan tidak berubah.
- Bila ingin angka axial persis sama dengan depthmapX 0.8.0 untuk *Integration [P-value]* dan *RA [Penn]*, centang **Samakan dengan depthmapX 0.8.0** di panel Axial. Alasannya ada di [KESESUAIAN_DEPTHMAPX.md](KESESUAIAN_DEPTHMAPX.md).

---

## B. Building spatial analysis (VGA)

Bahan: denah bangunan DXF (tutorial UCL memakai denah galeri). Untuk mencoba tanpa file, pakai *File → Buka contoh → Denah galeri*.

| No | Langkah di depthmapX | Langkah di SintaksRuang |
|---|---|---|
| 1–2 | Buka depthmapX, **File → New** | Buka SintaksRuang (atau **File → Proyek baru**). |
| 3 | **Map → Import** → file DXF | **File → Buka file…**. Atur peran layer: dinding = **Dinding**, perabot/teks/arsiran = **Abaikan**. Bila denah dalam mm, pakai **File → Skala koordinat → mm → meter**. |
| 3 | **Tools → Visibility → Set Grid** (pakai bawaan atau ukuran lebih kecil) | Panel **2 VGA**: isi ukuran sel grid (mis. `0,5` m untuk bangunan) → **Terapkan**. Aplikasi memperkirakan waktu dan memori dan memberi saran bila grid terlalu rapat. Coba beberapa ukuran, seperti saran tutorial. |
| 4 | Ikon **Fill** → klik di ruang yang dianalisis (ulangi sampai semua terisi) | Alat **Isi ruang** (tombol F) → klik di setiap ruang. |
| 5 | **Tools → Visibility → Make Visibility Graph** | Tidak perlu langkah terpisah; graf visibilitas dibuat otomatis saat analisis dijalankan. |
| 6–7 | **Tools → Visibility → Run Visibility Graph Analysis** → *Calculate visibility relationships* → centang *Include global measures*, radius `n` | Centang **Global** (radius `n`). Opsional: **Lokal** (clustering, control, controllability) dan **Properti isovist**. Lalu **▶ Jalankan VGA**. |
| 8 | Peta VGA berwarna menurut integrasi visual | Atribut **Visual Integration [HH]** tampil otomatis. Atribut lain ada di daftar *Atribut* di panel kanan. |

### Langkah lanjutan dari buku panduan Depthmap 4

| Fitur di buku panduan | Di SintaksRuang |
|---|---|
| Step depth dari titik (*Visual Step Depth*, Ctrl+D) | Pilih sel (alat Pilih, Shift+seret untuk area) → tombol **Visual** di panel VGA |
| Metric step depth (*shortest-path length/angle*, *straight-line distance*) | Tombol **Metric** |
| Angular step depth | Tombol **Angular** |
| Radius global VGA (mis. 3) | Kolom *Radius* di panel VGA |
| Step depth axial dan segmen | Tombol *Step depth* di panel Axial dan Segmen |
| Link/unlink garis axial (bab 6.1.2) | **✂ Pilih 2 garis** |
| Skala warna, abu-abu, balik warna (bab 6.3) | Panel kanan *Tampilan* |
| Ekspor data tab-delimited/MIF (bab 7.1) | **File → Ekspor → CSV/GeoJSON** |
| Agen (*Appendix B*) | Panel **5 Simulasi agen** (aturan *standard*) |

---

## Ringkasan perbedaan tampilan

- depthmapX bekerja dengan "peta" (*Drawing*, *Axial*, *Segment*, *VGA*) di pemilih lapisan. SintaksRuang memakai tab **Denah / VGA / Axial / Segmen** di atas peta.
- *Convert Drawing Map* diganti dengan **peran layer**.
- *Make Visibility Graph* dijalankan otomatis.
- Semua perhitungan berjalan di browser. File tidak diunggah ke mana pun.
