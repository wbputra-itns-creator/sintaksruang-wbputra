# SintaksRuang — analisis space syntax di browser

Aplikasi web untuk analisis **space syntax** yang mengikuti algoritma depthmapX (UCL). Hasil VGA, axial, dan segmen telah dicocokkan angka demi angka dengan `depthmapXcli` resmi (lihat *Kesesuaian dengan depthmapX*). Aplikasi ini dibuat untuk mahasiswa arsitektur, perencanaan kota, dan desain interior. Semua perhitungan berjalan **di komputer pengguna** (JavaScript + Web Worker). Tidak perlu instalasi, tidak perlu server, dan file denah tidak diunggah ke mana pun.

## Fitur

| Modul | Isi |
|---|---|
| **Baris menu** | File, Edit, Tampilan, Peta, Alat, Analisis, Bantuan berisi semua fitur, lengkap dengan submenu, tanda centang, pintasan papan ketik (F10 + tombol panah), proyek baru, tambah layer dari file, pilih semua, dan sembunyikan panel |
| **Impor** | DXF ASCII (LINE, LWPOLYLINE/POLYLINE + bulge, ARC, CIRCLE, ELLIPSE, SPLINE perkiraan, BLOCK/INSERT bersarang), GeoJSON (lintang/bujur diproyeksikan otomatis ke meter), TXT/CSV `x1,y1,x2,y2` |
| **Layer** | Peran tiap layer: *Dinding*, *Axial / As jalan*, atau *Abaikan*. Skala mm/cm → meter. Alat gambar dinding & garis axial, hapus, dan *undo* |
| **VGA** | Grid, isi ruang (*flood fill*, aturan sama dengan depthmapX), graf visibilitas; Connectivity, Point First/Second Moment, Visual Integration [HH] / [P-value] / [Tekl], Visual Mean Depth, Node Count, Entropy, Relativised Entropy (radius n atau langkah), Visual Clustering Coefficient, Control, Controllability; properti isovist eksak (Area, Perimeter, Compactness, Occlusivity, Drift Angle/Magnitude, Max/Min Radial); Visual, Metric, dan Angular Step Depth |
| **Isovist** | Isovist eksak dari titik mana pun: luas, keliling, kekompakan, oklusivitas, drift |
| **Axial** | Connectivity, Line Length, Control, Controllability, Integration [HH] / [P-value] / [Tekl], Mean Depth, Node Count, Entropy, Relativised Entropy, Harmonic Mean Depth, Intensity, Choice & Choice [Norm], serta (opsional) RA, RRA, Total Depth, RA [Penn] untuk banyak radius (mis. `n,3`); Choice mode *seperti depthmapX* atau *eksak*; Intelligibility (R²); Step Depth |
| **Segmen** | Peta segmen dari garis axial (pecah di perpotongan, hapus stub opsional) atau dari as jalan; analisis sudut tulip 1024 dengan radius metrik, langkah, atau sudut; Angular Connectivity, Connectivity, Segment Length, Axial Line Ref, T1024 Choice / Integration / Node Count / Total Depth, **NAIN** & **NACH**; Angular, Topological, dan Metric Step Depth |
| **Agen** | Simulasi agen aturan *standard* depthmapX (laju lepas 0,1; 5000 langkah; umur 1000; medan pandang 15 bin; belok tiap 3 langkah) dengan animasi; menghasilkan *Gate Counts* |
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

## Kesesuaian dengan depthmapX

Setiap modul diuji dengan menjalankan `depthmapXcli` 0.8.0 resmi dan aplikasi ini pada denah yang sama, lalu membandingkan nilainya sel per sel atau garis per garis.

| Analisis | Data uji | Hasil |
|---|---|---|
| Sel terisi VGA | denah galeri, grid 0,5 m | 3.832 sel, posisi identik |
| VGA global (Connectivity, Point Moments, Integration [HH]/[P-value]/[Tekl], Mean Depth, Node Count, Entropy, Relativised Entropy) | 3.832 sel | 100% identik |
| VGA lokal (Clustering Coefficient, Control, Controllability) | grid 1 m, 852 sel | 100% identik |
| Visual / Metric / Angular Step Depth | 3.832 sel | identik; *Metric Shortest-Path Angle* beda di 11 sel karena jalur setara (urutan pengambilan dari antrean) |
| Properti isovist | 3.832 sel | ±97–99,7% sel identik; selisih hanya pada sel yang tepat segaris dengan ujung dinding |
| Axial (Rn & R3, 34 kolom) | 25 garis | 31 kolom identik, termasuk Choice (generator acak depthmapX ikut ditiru); 3 sisanya lihat catatan di bawah |
| Segmen tulip 1024 (radius metrik, langkah, sudut) | 66 segmen + grid uji | semua kolom identik, termasuk T1024 Choice |

Dua kolom axial sengaja mengikuti kode sumber depthmapX terbaru (cabang *master*), bukan biner 0.8.0. Biner 0.8.0 mengisi **Integration [P-value]** dengan nilai yang sama dengan [HH] (bug), dan memakai rumus lama untuk **RA [Penn]** pada radius n.

**Choice** dihitung untuk pasangan berurutan (A→B dan B→A), sama seperti depthmapX. Mode *seperti depthmapX* memilih satu jalur per pasangan (untuk axial, dengan pengacak yang sama seperti depthmapX), sehingga angkanya identik. Mode *eksak* membagi rata ke semua jalur terpendek yang setara.

## Catatan metode & batasan

- **Hapus stub** pada peta segmen tidak aktif secara bawaan, sama dengan dialog depthmapX. Bila dicentang, nilai bawaannya 40%.
- **Agen** memakai aturan *standard* depthmapX. Karena memakai bilangan acak, *gate counts* tidak akan sama persis antar-jalankan, tetapi polanya setara.
- **Belum tersedia** (dibanding depthmapX desktop):
  - pembuatan *all-line map* dan reduksi *fewest-line*;
  - peta konveks, *pesh*, dan peta data;
  - kalkulator atribut, *select by query*, dan *push values*;
  - analisis VGA metrik, sudut, dan *through-vision* penuh (step depth-nya sudah ada);
  - *link/unlink*;
  - isovist sebagian dan isovist dari file;
  - analisis berbobot;
  - analisis segmen topologis/metrik penuh (step depth-nya sudah ada);
  - tampilan 3D;
  - mode pandang agen selain *standard*, dan jejak agen;
  - skrip;
  - impor NTF, MIF, CAT, RT1, dan GML.

## Batas ukuran (perkiraan)

Graf visibilitas membutuhkan memori ≈ n²/8 byte (n = jumlah sel), dan waktu hitung integrasi naik kira-kira dengan n³. Contohnya, 10.000 sel butuh ≈ 12 MB dan selesai dalam hitungan detik di laptop 4 inti. 40.000 sel butuh ≈ 200 MB dan memakan waktu beberapa menit.

Sebelum VGA dimulai, aplikasi memperkirakan memori dan waktu. Bila lebih dari ±30 detik, aplikasi meminta konfirmasi dan menawarkan ukuran sel yang lebih besar. Bila lebih dari 50.000 sel (70.000 sel bila `_headers` aktif di Cloudflare), VGA tidak dijalankan dan aplikasi menyarankan ukuran sel baru. Selama perhitungan, pop-up loading menampilkan tahap, persentase, sisa waktu, dan tombol Batal. Pop-up itu juga memberi peringatan bila proses tidak memberi kabar lebih dari 25 detik.

## Rujukan

- Hillier, B. & Hanson, J. (1984). *The Social Logic of Space*. Cambridge University Press.
- Turner, A., Doxa, M., O'Sullivan, D. & Penn, A. (2001). From isovists to visibility graphs: a methodology for the analysis of architectural space. *Environment and Planning B*, 28(1), 103–121.
- Turner, A. (2001). Angular analysis. *Proceedings of the 3rd International Space Syntax Symposium*, Atlanta.
- Hillier, B., Yang, T. & Turner, A. (2012). Normalising least angle choice in Depthmap and how it opens up new perspectives on the global and local analysis of city space. *Journal of Space Syntax*, 3(2), 155–193.

## Lisensi

Mesin analisis (`dev/src/worker.js`, `dev/src/geom.js`, dan bagian agen di `dev/src/app3_analysis.js`) memuat algoritma yang diterjemahkan dari kode sumber depthmapX. Contohnya kuantisasi tulip 1024, aturan pengambilan antrean dan penghitungan Choice segmen, pengacak `pafrand` untuk Choice axial, aturan isi ruang, dan aturan agen *standard*. depthmapX berlisensi **GNU GPL-3.0** (© 2000–2010 UCL, Alasdair Turner; © 2011–2012 Tasos Varoudis; © 2017–2018 Petros Koutsolampros). Karena itu, SintaksRuang juga dirilis dengan **GPL-3.0**. Teks lengkapnya ada di file `LICENSE` (disalin dari `releases/gplv3.txt` di kode sumber depthmapX).

Konsekuensinya, siapa pun boleh memakai, mengubah, dan membagikan aplikasi ini, termasuk untuk kuliah. Namun, versi turunan yang dibagikan juga harus menyertakan kode sumbernya dengan lisensi yang sama. Untuk aplikasi web, cukup dengan membiarkan repo GitHub publik.
