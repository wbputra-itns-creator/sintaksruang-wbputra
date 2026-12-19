# Kuesioner & tes penelitian (sejak 1.24.0)

Bahan untuk penelitian dampak belajar SintaksRuang: persetujuan peserta, kode peserta anonim, tes konsep Space Syntax (pre-test = post-test), dan kuesioner kegunaan SUS. Data dikumpulkan dengan Google Form milik peneliti. Aplikasi hanya membuka formulir dengan kode peserta sudah terisi.

## Alur satu pertemuan kelas

1. Mahasiswa membuka `https://sintaksruang.iclass.id/?kelas=<KODE-KELAS>&riset=1`, lalu membuat kode peserta (5 menit).
2. **Pre-test**: 15 soal (± 15 menit).
3. Belajar dan praktik dengan SintaksRuang.
4. **Post-test**: 15 soal yang sama, urutan soal dan pilihan berbeda (± 15 menit).
5. **Kuesioner SUS**: 10 butir + 2 pertanyaan terbuka (± 5 menit).

## Menyiapkan formulir (peneliti)

1. Buka Google Spreadsheet kosong → **Ekstensi → Apps Script**.
2. Tempel seluruh `docs/riset/SintaksRuang_Formulir.gs`, isi `KONFIG` (nama, email, institusi), simpan.
3. Jalankan `buatSemuaFormulir` dan beri izin.
4. Di formulir Pre-test: **Setelan → Kuis**, matikan *Pertanyaan yang terlewat*, *Jawaban benar*, dan *Nilai poin*.
5. Salin isi sel **A7 di sheet Tautan** ke `public/riset_config.js`, lalu upload ke GitHub. Tombol di aplikasi aktif setelah deploy.
6. Opsional: menu spreadsheet **SintaksRuang → 3. Rekap otomatis**.

Sheet **Rekap** berisi satu baris per kode: skor pre & post (0–15), selisih, normalized gain g, skor per kelompok (Axial 9 soal, VGA 3, Segment 3), skor SUS, ringkasan pemakaian, waktu isi, dan jawaban terbuka. Bila satu kode mengisi dua kali, yang dipakai jawaban terakhir. Peserta yang menolak persetujuan tidak masuk Rekap.

## Kode peserta

Kode 6 karakter yang dibuat sendiri oleh mahasiswa: 2 huruf pertama nama ibu kandung + 2 angka tanggal lahir + 2 angka terakhir nomor HP. Contoh: SITI, tanggal 7, HP …8215 → **SI0715**. Formulir menolak isian yang tidak cocok dengan pola `^[A-Za-z]{2}[0-9]{4}$`. Aplikasi hanya menyimpan kodenya (localStorage `sr_riset_v1`).

## Yang dikirim aplikasi

Tombol hanya membuka Google Form di tab baru (tautan *pre-filled*), berisi:

| Isian | Contoh | Formulir |
| --- | --- | --- |
| Kode peserta | `SI0715` | semua |
| Kode kelas | `ARS-2026A` (dari `?kelas=`) | semua |
| Versi aplikasi | `1.24.0 (build)` | semua |
| Ringkasan pemakaian (bisa dimatikan) | `perintah=42; berhasil=40; VGA=3; isovist=1; axial=2; segmen=2; sesi=3; durasi_proses=00:04:12; sejak=2026-12-19` | SUS |

Mahasiswa tetap melihat dan mengirim formulir sendiri. Denah, koordinat, dan hasil analisis tidak pernah dikirim.

## Tes konsep (kunci jawaban)

| No | Konsep | Kelompok | Jawaban benar |
| --- | --- | --- | --- |
| 1 | Connectivity | Axial | jumlah garis lain yang langsung memotong garis itu |
| 2 | Depth | Axial | 3 (A→B = 1, B→C = 2, C→D = 3) |
| 3 | Mean Depth | Axial | 2,0 (TD = 1·1 + 2·2 + 1·3 = 8; MD = TD/(k−1) = 8/4) |
| 4 | Integration | Axial | rata-rata paling sedikit langkahnya dari semua ruang lain |
| 5 | Integration | Axial | Mean Depth naik → Integration turun |
| 6 | Integration lokal | Axial | hanya ruang ≤ 3 langkah |
| 7 | Choice | Axial | sering dilalui rute terpendek antar pasangan ruang lain |
| 8 | Intelligibility | Axial | R² Connectivity vs Integration global |
| 9 | Intelligibility | Axial | struktur global dapat dipahami dari pengamatan lokal |
| 10 | VGA | VGA | dua sel saling terlihat |
| 11 | VGA Connectivity | VGA | luas area terlihat (isovist) |
| 12 | VGA Clustering | VGA | tempat medan pandang berubah (persimpangan, ambang) |
| 13 | Segment angular | Segment | besar sudut belokan sepanjang rute |
| 14 | Normalisasi | Segment | NAIN/NACH dapat dibandingkan antar sistem berbeda ukuran |
| 15 | Radius metrik | Segment | 400 m = pergerakan pejalan kaki lokal (± 5 menit) |

Teks lengkap soal dan pilihannya ada di array `SOAL` di `SintaksRuang_Formulir.gs`.

## Rumus

- **SUS** (Brooke, 1996): butir ganjil = x − 1, butir genap = 5 − x; SUS = 2,5 × jumlah (0–100). Rata-rata banyak studi = 68 (Sauro, 2011); tafsiran kata sifat: Bangor dkk. (2009). Terjemahan butir perlu dicocokkan dengan adaptasi Indonesia Sharfina & Santoso (2016).
- **Normalized gain** (Hake, 1998): g = (post − pre) / (15 − pre); kosong bila pre = 15. g ≥ 0,3 sedang, g ≥ 0,7 tinggi.
- Uji beda berpasangan pre vs post: paired t-test (data normal) atau Wilcoxon signed-rank.

## Etika

Untuk publikasi, siapkan surat kelaikan etik (ethical clearance) dari komisi etik institusi sebelum data diambil. Isi teks persetujuan ada di fungsi `bagianAwal_` di script.

## Rujukan

- Brooke, J. (1996). SUS: A "quick and dirty" usability scale. Dalam *Usability Evaluation in Industry*. Taylor & Francis.
- Sharfina, Z., & Santoso, H. B. (2016). An Indonesian adaptation of the System Usability Scale (SUS). *ICACSIS 2016*.
- Bangor, A., Kortum, P., & Miller, J. (2009). Determining what individual SUS scores mean. *Journal of Usability Studies*, 4(3).
- Sauro, J. (2011). *A Practical Guide to the System Usability Scale*.
- Hake, R. R. (1998). Interactive-engagement versus traditional methods. *American Journal of Physics*, 66(1).
- Hillier, B., & Hanson, J. (1984). *The Social Logic of Space*. Cambridge University Press.
- Turner, A., Doxa, M., O'Sullivan, D., & Penn, A. (2001). From isovists to visibility graphs. *Environment and Planning B*, 28(1).
- Hillier, B., Yang, T., & Turner, A. (2012). Normalising least angle choice in Depthmap. *Journal of Space Syntax*, 3(2).
