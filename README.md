# SintaksRuang — analisis space syntax di browser

Aplikasi web untuk analisis **space syntax** yang terinspirasi oleh depthmapX. Aplikasi ini dibuat untuk mahasiswa arsitektur, perencanaan kota, dan desain interior. Semua perhitungan berjalan **di komputer pengguna** (JavaScript + Web Worker). Tidak perlu instalasi, tidak perlu server, dan file denah tidak diunggah ke mana pun.

## Fitur

| Modul | Isi |
|---|---|
| **Impor** | DXF ASCII (LINE, LWPOLYLINE/POLYLINE + bulge, ARC, CIRCLE, ELLIPSE, SPLINE perkiraan, BLOCK/INSERT bersarang), GeoJSON (lintang/bujur diproyeksikan otomatis ke meter), TXT/CSV `x1,y1,x2,y2` |
| **Layer** | Peran tiap layer: *Dinding*, *Axial / As jalan*, atau *Abaikan*. Skala mm/cm → meter. Alat gambar dinding & garis axial, hapus, dan *undo* |
| **VGA** | Grid, isi ruang (*flood fill*), graf visibilitas; Connectivity, Visual Integration [HH], Mean Depth, Node Count, Total Depth, Entropy (radius n atau langkah), Clustering Coefficient, Control, Controllability; properti isovist (luas, keliling, kekompakan, radial maks/min/rata-rata, drift); Visual & Metric Step Depth |
| **Isovist** | Isovist eksak dari titik mana pun: luas, keliling, kekompakan, oklusivitas, drift |
| **Axial** | Connectivity, Control, Integration [HH], Mean/Total Depth, Node Count, Entropy, Choice & Choice [Norm] untuk banyak radius (mis. `n,3`); Intelligibility (R²); Step Depth |
| **Segmen** | Peta segmen dari garis axial (pecah di perpotongan + hapus stub) atau dari as jalan; analisis sudut tulip 1024 dengan radius metrik; T1024 Integration, Choice, Mean Depth, Node Count, Total Length, **NAIN** & **NACH**; Angular Step Depth |
| **Agen** | Simulasi pergerakan agen (*gate counts*) dengan animasi |
| **Tampilan** | Skema warna (spektral ala depthmap, Axmanesque, Viridis, dll.), kelas kontinu, interval sama, atau kuantil, rentang manual, legenda, statistik, scatter plot + R² |
| **Ekspor** | PNG (dengan legenda & skala), CSV atribut, GeoJSON (untuk QGIS), DXF garis, simpan/buka proyek (`.srproj.json`) |

## Mencoba di komputer sendiri

Klik dua kali `index.html` untuk membukanya di Chrome, Edge, Firefox, atau Safari versi terbaru. Aplikasi ini satu file dan tidak memakai sumber dari internet, jadi tetap bisa dipakai tanpa koneksi.

File contoh tersedia di folder `contoh/`. Contoh yang sama juga bisa dibuka dari menu **Contoh** di aplikasi.

## Struktur folder

```
index.html          ← aplikasi lengkap (inilah yang di-deploy)
_headers            ← header HTTP untuk Cloudflare Pages (opsional, lihat bawah)
contoh/             ← file DXF contoh untuk latihan mahasiswa
dev/                ← kode sumber terpisah, skrip build, dan uji (untuk pengembangan)
  src/              ← worker.js (mesin analisis), geom.js (DXF/geometri), app*.js (UI), style.css, index.html (templat)
  build.js          ← menggabungkan dev/src menjadi index.html
  test/algo.test.js ← uji rumus (bandingkan dengan perhitungan brute-force & manual)
```

## Mengunggah ke GitHub

**Lewat situs GitHub (tanpa perintah):**
1. Buka github.com, klik **New repository**, beri nama (mis. `sintaksruang`), lalu pilih *Public*.
2. Di repo baru, klik **Add file → Upload files**, lalu seret **seluruh isi** folder ini (termasuk folder `contoh` dan `dev`). Klik **Commit changes**.

**Lewat terminal:**
```bash
cd sintaksruang
git init
git add .
git commit -m "SintaksRuang versi awal"
git branch -M main
git remote add origin https://github.com/NAMA-ANDA/sintaksruang.git
git push -u origin main
```

## Deploy ke Cloudflare Pages

1. Masuk ke dasbor Cloudflare, buka **Workers & Pages**, lalu klik **Create** dan pilih **Pages**.
2. Pilih **Connect to Git** (atau *Import an existing Git repository*), sambungkan akun GitHub, lalu pilih repo `sintaksruang`.
3. Isi pengaturan build berikut:
   - **Production branch:** `main`
   - **Framework preset:** `None`
   - **Build command:** *(kosongkan)*
   - **Build output directory:** `/` (akar repo)
4. Klik **Save and Deploy**. Situs akan tersedia di `https://<nama-proyek>.pages.dev`. Setiap `git push` ke `main` otomatis memperbarui situs.

Cara lain tanpa GitHub: pilih **Upload assets / Direct Upload**, lalu seret folder ini. Nama menu di dasbor Cloudflare kadang berubah, tetapi intinya sama: proyek Pages, tanpa build command, dengan output di akar folder.

**Tentang `_headers`:** file ini mengaktifkan *cross-origin isolation* (COOP/COEP). Dengan begitu, graf visibilitas dibagi antar-inti CPU tanpa disalin, jadi lebih hemat memori untuk denah besar. Tanpa file ini aplikasi tetap berjalan normal. Jika nanti Anda menambahkan skrip atau gambar dari domain lain (mis. Google Analytics, font eksternal), hapus baris `Cross-Origin-Embedder-Policy` agar sumber tersebut tidak diblokir.

### (Opsional) GitHub Pages

Di repo GitHub, buka **Settings → Pages**. Pada **Source**, pilih *Deploy from a branch*, lalu pilih `main` dan `/ (root)`. GitHub Pages tidak membaca `_headers`, tetapi aplikasi tetap berfungsi penuh.

## Mengubah aplikasi

- **Perubahan kecil** (teks, warna, nama): edit `index.html` langsung.
- **Pengembangan:** edit file di `dev/src/`, lalu jalankan:
  ```bash
  node dev/build.js          # menulis ulang index.html
  node dev/test/algo.test.js # menguji rumus
  node dev/gen_samples.js    # membuat ulang contoh/*.dxf
  ```
- **Mengganti nama aplikasi:** cari-dan-ganti teks `SintaksRuang` di `index.html` (judul, header, layar sambutan) dan konstanta `APP_NAME`. Jangan ubah `PROJECT_ID`, karena konstanta ini menjadi penanda file proyek lama.

## Catatan metode & batasan

- **Visibilitas VGA:** dua sel saling terlihat bila ruas antar-pusat sel tidak memotong dinding (batas inklusif, sehingga pandangan tidak "bocor" lewat sudut dinding yang bertemu). Sel yang dilewati dinding tidak diisi. Implementasi ini sudah diuji sama persis dengan pengecekan brute-force.
- **Integration [HH]:** RA = 2(MD−1)/(k−2), RRA = RA/D<sub>k</sub>, I = 1/RRA dengan nilai *diamond* D<sub>k</sub>. Jika semua elemen terhubung langsung (MD = 1), integrasi tak terhingga dan ditampilkan sebagai "tanpa nilai".
- **Choice:** *betweenness* untuk pasangan tak berurutan, dengan pembagian rata bila ada beberapa rute terpendek.
- **Segmen:** sudut dikuantisasi 1024 bin per 180° (90° = 1). Radius metrik diukur sepanjang rute dari titik tengah segmen asal ke titik tengah segmen tujuan. NAIN = NC<sup>1,2</sup>/(TD+2), NACH = log(CH+1)/log(TD+3).
- **Clustering coefficient:** dihitung eksak bila konektivitas ≤ 256. Di atas itu, dipakai sampel 256 tetangga (galat median ≈ 1%, umumnya < 3%).
- **Properti isovist per sel** memakai 360 sinar (galat luas < 5% terhadap isovist eksak). Alat *Isovist* untuk satu titik dihitung eksak.
- **Agen** memakai aturan sederhana: memilih arah acak dalam medan pandang dengan bobot luas yang terlihat, berjalan *n* langkah, lalu memilih lagi. Hasilnya mirip, tetapi tidak identik, dengan agen depthmapX.
- **Belum tersedia** (dibanding depthmapX desktop): pembuatan *all-line map* & reduksi *fewest-line*, peta konveks, *unlink*, VGA metrik/sudut, dan impor DWG/MIF. Garis axial perlu digambar sendiri (di CAD atau dengan alat gambar di aplikasi).
- Angka hasil bisa sedikit berbeda dari depthmapX karena detail implementasi, misalnya posisi grid dan deteksi sambungan garis. Untuk perbandingan antar-desain, gunakan pengaturan yang sama.

## Batas ukuran (perkiraan)

Graf visibilitas membutuhkan memori ≈ n²/8 byte (n = jumlah sel), dan waktu hitung integrasi naik kira-kira dengan n³. Contohnya, 10.000 sel butuh ≈ 12 MB dan selesai dalam hitungan detik di laptop 4 inti. 40.000 sel butuh ≈ 200 MB dan memakan waktu beberapa menit.

Sebelum VGA dimulai, aplikasi memperkirakan memori dan waktu. Bila lebih dari ±30 detik, aplikasi meminta konfirmasi dan menawarkan ukuran sel yang lebih besar. Bila lebih dari 50.000 sel (70.000 sel bila `_headers` aktif di Cloudflare), VGA tidak dijalankan dan aplikasi menyarankan ukuran sel baru. Selama perhitungan, pop-up loading menampilkan tahap, persentase, sisa waktu, dan tombol Batal. Pop-up itu juga memberi peringatan bila proses tidak memberi kabar lebih dari 25 detik.

## Rujukan

- Hillier, B. & Hanson, J. (1984). *The Social Logic of Space*. Cambridge University Press.
- Turner, A., Doxa, M., O'Sullivan, D. & Penn, A. (2001). From isovists to visibility graphs: a methodology for the analysis of architectural space. *Environment and Planning B*, 28(1), 103–121.
- Turner, A. (2001). Angular analysis. *Proceedings of the 3rd International Space Syntax Symposium*, Atlanta.
- Hillier, B., Yang, T. & Turner, A. (2012). Normalising least angle choice in Depthmap and how it opens up new perspectives on the global and local analysis of city space. *Journal of Space Syntax*, 3(2), 155–193.

## Lisensi

Kode aplikasi ini ditulis baru dan tidak menyalin kode depthmapX. depthmapX sendiri berlisensi GPL-3.0. Pilih lisensi untuk repo Anda, mis. MIT atau GPL-3.0, lalu tambahkan file `LICENSE` lewat **Add file → Create new file → LICENSE** di GitHub.
