# SOP Model Kinerja Urban (Urban Performance Model, UPM)

Panduan ini mengikuti *Draft — Urban Performance Model Tutorial* dari UCL Space Syntax (10 halaman) dan memetakannya ke SintaksRuang 1.3. Semua tahap, termasuk regresi yang di tutorial asli memakai JMP, bisa dikerjakan di satu aplikasi. Mahasiswa tidak perlu berpindah ke JMP, Excel, atau MapInfo/QGIS.

**Di aplikasi:** panel kiri **6 · Model kinerja urban (UPM)**, atau menu *Analisis → Model kinerja urban (UPM)*. Ada juga *Bantuan → Pemandu: model kinerja urban (UPM)*.

Tanda ✔ muncul otomatis di kartu tahap begitu syaratnya terpenuhi. Tahap berikutnya ditandai bingkai biru, dan tombol yang perlu diklik disorot **oranye**. Setiap kartu tahap punya tombol **(i)** berisi penjelasan konsepnya.

---

## Ringkasan 10 tahap

| # | Tahap (judul tutorial UCL) | Yang dikerjakan di SintaksRuang | Selesai bila |
|---|---|---|---|
| 1 | Peta segmen (*Create segment map*) | Buka DXF axial atau *Sisipkan peta OSM*, unlink, peta segmen dengan stub 40% | peta segmen ada |
| 2 | Ukuran tata ruang (*Process spatial layout attraction measures*) | *Terapkan pengaturan SOP* → Tulip 1024, Choice, radius metrik `400,800,1200,2000,5000,10000,n` → Jalankan | ada kolom `T1024 Choice R… metric` dan `NACH` |
| 3 | Ukuran transportasi & guna lahan (*Process transport/land use attraction measures*) | Pilih segmen pintu stasiun/halte (klik, impor titik CSV/GeoJSON, atau *Ambil stasiun/halte OSM*) → *Jarak jalan dari pilihan* | ada kolom Metric Step Depth, mis. `PT_metric_step_depth` |
| 4 | Pengumpulan data (*Data collection*) | Alat **Pasang gate**, cetak lembar pengamatan, unduh templat CSV | gate terpasang |
| 5 | Entri data (*Data entry*) | Tabel data (ketik/tempel dari Excel), impor CSV (kunci `Gate_ID`), *Hitungan → per jam* | ada kolom `…_5min` dan `…_hourly` |
| 6 | Tabel bentuk & kinerja (*Create urban form and urban performance tables*) | *Pilih gate berdata (kueri)*, *Ekspor tabel pedmov (CSV)* | ada tabel pedmov |
| 7 | Visualisasi tematik (*Visualise urban form and urban performance tables*) | Peta tematik *natural breaks* 8 kelas biru → merah; *Berdampingan: pergerakan \| NACH* | peta tematik dibuat |
| 8 | Konstruksi model (*Urban performance model construction*) | Jendela **Model regresi**: Fit Y by X, lalu Jalankan model | model dijalankan |
| 9 | Estimasi model (*Urban performance model estimation*) | Simpan kolom prediksi, simpan model, terapkan ke desain usulan | kolom prediksi ada |
| 10 | Visualisasi model (*Urban performance model visualisation*) | *Berdampingan: observasi \| prediksi*, ekspor PNG | peta berdampingan dibuat |

---

## Tahap 1 — Peta segmen

1. **Buka file** DXF peta axial (peran layer = *Axial / As jalan*), atau **Sisipkan peta OSM** (jalan OSM otomatis berperan *As jalan*).
2. Bila ada jalan layang atau terowongan yang berpotongan di gambar tetapi tidak tersambung, pakai **✂ Pilih 2 garis** (unlink).
3. Panel *4 · Analisis segmen*: sumber **Garis axial**, centang **Hapus stub < 40%**. Untuk peta OSM: sumber *As jalan* dan centang **Gabungkan potongan jalan segaris** (otomatis), supaya satu ruas jalan lurus tidak terpecah menjadi beberapa baris data.
4. Jalankan analisis segmen sekali untuk membentuk peta segmen.

Satu segmen = satu ruas jalan antar simpang = satu baris data dalam model.

## Tahap 2 — Ukuran tata ruang

Klik **Terapkan pengaturan SOP**, lalu **Jalankan analisis segmen**. Pengaturannya:

- Tulip, 1024 bin, *Include choice*;
- radius metrik `400,800,1200,2000,5000,10000,n`.

Kolom NACH dan NAIN dibuat otomatis untuk setiap radius:

- NACH = log(Choice + 1) / log(Total Depth + 3);
- NAIN = Node Count^1,2 / (Total Depth + 2).

NACH juga bisa dibuat manual lewat *Atribut → Tambah kolom*, seperti di tutorial:

```
log(value("T1024 Choice")+1)/log(value("T1024 Total Depth")+3)
```

**Arti radius:**

- `R400 metric` ≈ jalan kaki 5 menit (pergerakan lokal);
- `R800`–`R1200` ≈ lingkungan;
- `R2000` ke atas ≈ skala kota;
- `n` = seluruh jaringan (global).

## Tahap 3 — Transportasi & guna lahan

1. Pilih segmen asal, yaitu pintu keluar stasiun atau halte. Ada tiga cara:
   - klik segmen (Shift+klik untuk menambah);
   - **Impor titik (CSV/GeoJSON)**: kolom `x,y` (meter) atau `lat,lon`. Setiap titik memilih segmen terdekat dalam radius 80 m;
   - **Ambil stasiun/halte OSM**, khusus denah dari OpenStreetMap.
2. Klik **Jarak jalan dari pilihan…**, jenis *Metric Step Depth*, lalu beri nama yang jelas, mis. `PT_metric_step_depth`.
3. Ulangi untuk penarik lain (pasar, sekolah, pusat belanja). Buat satu kolom per jenis penarik.

Nilainya adalah jarak jalan terpendek (meter) lewat jaringan ke penarik terdekat. Nilai kecil berarti dekat, dan biasanya lebih ramai.

## Tahap 4 — Pengumpulan data (survei lapangan)

- **Area studi** ±2000 m dari tapak. Sebar gate di jalan sepi hingga ramai, agar rentang NACH lebar.
- **Pasang gate:** alat *Pasang gate*, lalu klik segmen. Nomor `Gate_ID` (G1, G2, …) dibuat otomatis. Klik lagi untuk menghapus.
- **Jumlah gate:** aturan praktisnya ≥ 10 gate per parameter model. Contohnya, 3 X + konstanta membutuhkan ≥ 40 gate.
- **Prosedur hitung:**
  - garis khayal melintang jalan;
  - semua orang yang melintas selama **5 menit** (atau 10 menit) per jam;
  - periode yang sama untuk semua gate, mis. 07.00–20.00;
  - dua arah dicatat terpisah;
  - pejalan kaki dan pesepeda dicatat terpisah.
- **Variabel bentuk kota:** guna lahan, kualitas muka bangunan (*Frontages* 0 = pasif, 1 = aktif), jenis pintu masuk.
- **Cetak lembar pengamatan:** satu halaman per gate, siap dibawa ke lapangan. **Unduh templat CSV gate** untuk diisi di Excel.

## Tahap 5 — Entri data

- **Nama kolom (SOP UCL):** `Proyek_Kategori_Waktu_5min`, mis. `Barnsbury_Adult_0910_5min`.
- **Cara mengisi:**
  - **Tabel data**: ketik angka (koma atau titik desimal; Enter = baris berikutnya), atau salin blok dari Excel lalu tempel (Ctrl+V) di sel pertama;
  - **Impor CSV…**: kunci `Gate_ID`, `Ref`, `x,y`, atau `lat,lon`; pemisah koma atau titik koma.
- **Per jam:** *Hitungan → per jam* menghasilkan `…_hourly` = hitungan × 60 / durasi (5 menit → × 12; 10 menit → × 6).
- **Sel kosong** berarti *tidak diamati*, bukan nol. Biarkan kosong.

## Tahap 6 — Tabel pedmov

*Pilih gate berdata (kueri)* memilih segmen yang punya data pergerakan. *Ekspor tabel pedmov (CSV)* menyimpan satu baris per gate berisi Y dan semua ukuran X. Ekspor ini berguna untuk arsip atau untuk dibuka di software lain; modelnya sendiri bisa langsung dibuat di SintaksRuang.

## Tahap 7 — Visualisasi tematik

- **Peta tematik pergerakan:**
  - Kelas = *Natural breaks (Jenks)*, 8 kelas, warna biru → merah;
  - tebal garis 3, label nilai.
- **Peta tematik NACH** dengan gaya yang sama.
- **Berdampingan** (panel *Tampilan* → centang *Bandingkan*): kiri pergerakan teramati, kanan NACH. Bila pola warnanya mirip, tata ruang memang menjelaskan pergerakan. Inilah dasar untuk membuat model.

## Tahap 8 — Konstruksi model (pengganti JMP)

Buka **Model regresi** (tombol di kartu tahap 8, atau *Analisis → Model kinerja urban → Model regresi*).

| Langkah | JMP | SintaksRuang |
|---|---|---|
| Pilih Y | *Y, Response* | **Y (respons)**, mis. `…_hourly` |
| Transformasi Y | kolom formula `Log(pedmov+2)` | **Transformasi = ln(x+2)** |
| Satu X | *Analyze → Fit Y by X* | **Fit Y by X** |
| Banyak X | *Analyze → Fit Model* | centang X, **Jalankan model** |
| Transformasi X | kolom formula | menu di samping setiap X: ln(x+1), ln(x+2), log10, √x |
| Simpan prediksi | *Save Columns → Prediction Formula* | **Simpan kolom prediksi** |

**Tabel hasil**, dengan format seperti JMP:

- *Summary of Fit*: RSquare, RSquare Adj, RMSE, Mean of Response, Observations;
- *Analysis of Variance*: F Ratio, Prob > F;
- *Parameter Estimates*: Estimate, Std Error, t Ratio, Prob>|t|, VIF;
- plot *Actual by Predicted* (garis = prediksi sempurna) untuk Fit Model, atau scatter Y–X dengan garis regresi untuk Fit Y by X;
- rumus prediksi.

**Kriteria SOP** (diperiksa otomatis; ✔ hijau, ✖ merah):

- setiap X: **|t| > 2** dan **p < 0,01**. Bila tidak, hapus X itu (model sesederhana mungkin);
- **R² ≥ 0,5**. Di bawah itu, daya jelasnya dianggap terlalu rendah;
- **VIF < 5**, agar X tidak saling tumpang tindih (multikolinearitas);
- **≥ 10 observasi per parameter**;
- tanda koefisien masuk akal. Contohnya, Metric Step Depth bertanda negatif: makin jauh dari stasiun, makin sepi.

**Pilihan baris:** *Y terisi* (bawaan), *Y > 0* (seperti kueri `pedmov > 0` di tutorial), atau *Terpilih*.

Perhitungan memakai OLS dengan dekomposisi QR (Householder). Nilai p dihitung dari distribusi t dan F (fungsi beta tak lengkap). Hasilnya sudah dicocokkan dengan `numpy`/`scipy`: selisihnya ±10⁻¹⁵.

## Tahap 9 — Estimasi model

1. **Simpan kolom prediksi**: kolom `Prediksi …` (skala asli, Ŷ = e^ŷ − 2) dan `Residual ln(…+2)` (skala ln: teramati − prediksi) untuk semua segmen. Bila ada X yang kosong di sebagian segmen, aplikasi memberi peringatan dan menyebut kolomnya.
2. **Simpan model**: model ikut tersimpan di file proyek.
3. **Desain usulan:**
   - ubah garis axial (tambah atau hapus jalan);
   - jalankan lagi tahap 2–3 dengan pengaturan dan **nama kolom yang sama**;
   - *Terapkan model tersimpan* membuat kolom `Prediksi … (usulan)`.

## Tahap 10 — Visualisasi model

- *Berdampingan: observasi | prediksi* untuk kondisi eksisting, dengan kelas warna yang sama di kedua panel.
- *Berdampingan*: prediksi eksisting | prediksi usulan, untuk menilai dampak desain.
- Peta **Residual** (skala ln: teramati − prediksi; positif = lebih ramai dari perkiraan) menunjukkan di mana model meleset. Penyebabnya sering faktor yang belum masuk model, misalnya pasar, sekolah, atau parkir.
- **Ekspor PNG** untuk laporan. Kedua panel ikut diekspor bila tampilan *berdampingan* aktif.

---

## Mode latihan (tanpa data lapangan)

Tombol **Contoh latihan** di panel UPM membuka jaringan jalan latihan (±640 segmen) dengan satu stasiun. Setelah tahap 1–4 dikerjakan (minimal 12 gate), tombol **Isi data pengamatan tiruan (latihan)** di tahap 5 mengisi:

- `Latihan_Dewasa_0910_5min` di setiap gate. Data dibangkitkan dari NACH R800, jarak jalan ke stasiun, dan Frontages, ditambah derau acak, dengan skala realistis (±40 sampai ±4000 orang/jam);
- `Frontages` (0/1) di **semua** segmen area studi, sehingga prediksi bisa dihitung untuk seluruh peta.

Dengan 36–40 gate, model `ln(Y+2) ~ NACH R800 + ln(PT_metric_step_depth+1) + Frontages` biasanya mencapai R² ≈ 0,75–0,9 dengan ketiga X signifikan. Data ini **tiruan** dan hanya untuk berlatih alur kerja. Jangan dipakai sebagai data penelitian.

## Penamaan kolom (ringkas)

| Kolom | Contoh | Keterangan |
|---|---|---|
| Ukuran segmen | `T1024 Choice R800 metric`, `NACH R800 metric` | dibuat aplikasi |
| Jarak ke penarik | `PT_metric_step_depth` | nama dari pengguna |
| Gate | `Gate_ID` | 1, 2, 3 … (tampil G1, G2 …) |
| Hitungan | `Proyek_Kategori_Waktu_5min` | dari survei |
| Per jam | `Proyek_Kategori_Waktu_hourly` | × 60/durasi |
| Bentuk kota | `Frontages`, `Landuse_retail` | dari survei |
| Prediksi | `Prediksi …`, `Residual …`, `Prediksi … (usulan)` | dari model |

## Rujukan

- UCL Space Syntax. *Draft — Urban Performance Model Tutorial* (10 bagian). spacesyntax.online.
- Hillier, B., Penn, A., Hanson, J., Grajewski, T. & Xu, J. (1993). Natural movement: or, configuration and attraction in urban pedestrian movement. *Environment and Planning B*, 20(1), 29–66.
- Hillier, B., Yang, T. & Turner, A. (2012). Normalising least angle choice in Depthmap. *Journal of Space Syntax*, 3(2), 155–193.
- Jenks, G. F. (1967). The data model concept in statistical mapping. *International Yearbook of Cartography*, 7, 186–190.
