# SintaksRuang — analisis space syntax di browser

Aplikasi web untuk analisis **space syntax** yang terinspirasi oleh depthmapX. Aplikasi ini dibuat untuk mahasiswa arsitektur, perencanaan kota, dan desain interior. Semua perhitungan berjalan **di komputer pengguna** (JavaScript + Web Worker). Tidak perlu instalasi, tidak perlu server, dan file denah tidak diunggah ke mana pun.

## Fitur

| Modul | Isi |
|---|---|
| **Baris menu** | File, Edit, Tampilan, Peta, Alat, Analisis, Bantuan berisi semua fitur, lengkap dengan submenu, tanda centang, pintasan papan ketik (F10 + tombol panah), proyek baru, tambah layer dari file, pilih semua, dan sembunyikan panel |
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

Klik dua kali `public/index.html` untuk membukanya di Chrome, Edge, Firefox, atau Safari versi terbaru. Aplikasi ini satu file dan tidak memakai sumber dari internet, jadi tetap bisa dipakai tanpa koneksi.

File contoh tersedia di folder `public/contoh/`. Contoh yang sama juga bisa dibuka dari menu **Contoh** di aplikasi.

## Struktur folder

```
public/             ← SEMUA yang di-deploy ke Cloudflare ada di sini
  index.html        ← aplikasi lengkap (satu file)
  404.html          ← halaman "tidak ditemukan"
  _headers          ← header HTTP: mengaktifkan memori bersama antar-worker
  contoh/           ← file DXF contoh untuk latihan mahasiswa
wrangler.jsonc      ← konfigurasi Cloudflare Workers (Worker: sintaksruang, domain: sintaksruang.iclass.id)
package.json        ← skrip npm: build, test, dev, deploy
dev/                ← kode sumber, skrip build, dan uji (tidak di-deploy)
  src/              ← worker.js (mesin analisis), geom.js (DXF/geometri), app*.js (UI), style.css, index.html (templat)
  build.js          ← menggabungkan dev/src menjadi public/index.html
  test/algo.test.js ← uji rumus (bandingkan dengan perhitungan brute-force & manual)
```

## Mengunggah ke GitHub

**Lewat situs GitHub (tanpa perintah):**
1. Buka github.com, klik **New repository**, beri nama (mis. `sintaksruang`), lalu pilih *Public*.
2. Di repo baru, klik **Add file → Upload files**, lalu seret **seluruh isi** folder ini (folder `public` dan `dev`, `wrangler.jsonc`, `package.json`, `README.md`). Klik **Commit changes**.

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

## Deploy ke Cloudflare Workers (dengan Wrangler)

Repo ini sudah berisi `wrangler.jsonc` untuk Worker bernama **`sintaksruang`** dengan domain **`sintaksruang.iclass.id`**. Worker ini berisi file statis saja, tanpa skrip server. Deploy akan mengganti isi Worker (misalnya template "Hello world") dengan aplikasi ini.

### Cara A — otomatis dari GitHub (disarankan)

1. Di dasbor Cloudflare, buka **Workers & Pages**, lalu pilih Worker **sintaksruang**.
2. Buka **Settings → Build**, klik **Connect** pada *Git repository*, lalu pilih repo GitHub ini dan branch `main`.
3. Isi pengaturan build berikut:
   - **Build command:** *(kosongkan)*. `public/index.html` sudah jadi di repo.
   - **Deploy command:** `npx wrangler deploy`
   - **Root directory:** `/`. Bila file-file ini berada di dalam subfolder repo, isi nama subfolder tersebut.
4. Simpan, lalu jalankan build (atau push perubahan apa saja ke `main`). Setelah itu, setiap `git push` otomatis memperbarui situs.

Nama di `wrangler.jsonc` harus sama persis dengan nama Worker di dasbor. Bila berbeda, build Cloudflare akan gagal.

### Cara B — dari komputer sendiri (terminal)

Butuh Node.js versi 20 atau lebih baru.

```bash
cd sintaksruang
npm install            # memasang wrangler
npx wrangler login     # login ke akun Cloudflare (sekali saja)
npm run dev            # opsional: uji lokal di http://localhost:8787
npm run deploy         # = npx wrangler deploy
```

Bila deploy gagal karena domain (misalnya domain sudah diatur sebagai *route* di dasbor), hapus blok `"routes"` di `wrangler.jsonc` lalu deploy ulang. Domain yang sudah terpasang di dasbor tetap berlaku.

**Tentang `_headers`:** file ini mengaktifkan *cross-origin isolation* (COOP/COEP). Dengan begitu, graf visibilitas dibagi antar-inti CPU tanpa disalin, jadi lebih hemat memori untuk denah besar. Tanpa file ini aplikasi tetap berjalan normal. Jika nanti Anda menambahkan skrip atau gambar dari domain lain (mis. Google Analytics, font eksternal), hapus baris `Cross-Origin-Embedder-Policy` agar sumber tersebut tidak diblokir.

### Alternatif: Cloudflare Pages

Bila memakai Pages, buat proyek Pages yang terhubung ke repo ini. Kosongkan build command dan isi output directory dengan `public`. Pages tidak memakai `wrangler.jsonc`.

## Mengubah aplikasi

- **Perubahan kecil** (teks, warna, nama): edit `public/index.html` langsung. Perubahan ini akan tertimpa bila `npm run build` dijalankan; untuk perubahan permanen, edit `dev/src/`.
- **Pengembangan:** edit file di `dev/src/`, lalu jalankan:
  ```bash
  npm run build              # = node dev/build.js, menulis ulang public/index.html
  npm test                   # = node dev/test/algo.test.js, menguji rumus
  node dev/gen_samples.js    # membuat ulang public/contoh/*.dxf
  ```
- **Mengganti nama aplikasi:** cari-dan-ganti teks `SintaksRuang` (judul, header, layar sambutan, konstanta `APP_NAME`) di `dev/src/`, lalu jalankan `npm run build`. Jangan ubah `PROJECT_ID`, karena konstanta ini menjadi penanda file proyek lama.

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
