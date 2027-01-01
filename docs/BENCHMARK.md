# Benchmark durasi analisis

Mengulang analisis yang sama beberapa kali dan mencatat lama setiap tahapnya, untuk dilaporkan di artikel ilmiah. Tersedia sejak versi 1.26.0. Data disimpan di peramban dan tidak dikirim ke server.

## Cara pakai

1. Muat ulang halaman, lalu buka peta **dari berkas** (DXF, GeoJSON, CSV, atau proyek). Peta contoh dan OSM juga bisa diukur, tetapi tahap impornya kosong.
2. Atur analisis di panel kiri. Untuk VGA, agen, dan step depth VGA, isi ruang dulu. Untuk step depth, pilih titik asal bila perlu.
3. Sambungkan laptop ke listrik, tutup program lain, dan biarkan tab tetap terlihat.
4. Klik **⏱ Benchmark**, pilih analisis dan jumlah ulangan (bawaan 10), lalu **Mulai benchmark**.
5. Klik **Ekspor CSV**. Pilihan *Tampilkan* menentukan benchmark mana yang diekspor.

Peta dan hasil yang sedang terbuka tidak berubah oleh benchmark.

## Yang diukur

Semua waktu memakai `performance.now()` dan ditulis dalam milidetik.

| Kolom | Arti |
|---|---|
| `impor_ms` | Mengurai isi berkas peta menjadi garis. Membaca dari disk dan mengunduh OSM tidak termasuk |
| `graf_ms` | VGA, agen, step depth VGA: grid dan graf visibilitas. Axial: mencari perpotongan. Segmen: memotong garis dan menyusun sambungan |
| `hitung_ms` | Menghitung ukuran analisis |
| `tampil_ms` | Memasang hasil ke panel dan menggambar peta |
| `kirim_ms` | Mengirim data ke dan dari worker, menyalin hasil, antrean, dan menunggu worker lain |
| `lain_ms` | `total_ms` dikurangi semua kolom di atas. Untuk VGA dengan isovist, pemeriksaan ulang sel contoh masuk di sini |
| `total_ms` | Diukur sendiri dari awal sampai peta tergambar, bukan penjumlahan |
| `hitung_cpu_ms` | Tahap perhitungan saja: waktu semua worker dijumlahkan, ditambah utas utama |
| `jumlah_worker` | Worker yang dipakai di tahap perhitungan; 0 = dihitung di utas utama |

Bila sebuah tahap memakai beberapa worker, yang dicatat adalah waktu **worker yang paling lama bekerja**, diukur di dalam worker, ditambah hitungan di utas utama. Worker berjalan bersamaan, jadi menjumlahkan waktunya akan melebihi waktu nyata.

**Progress bar.** Di mode benchmark, laporan kemajuan dari worker dimatikan. Pada analisis biasa, waktu mengirim laporan dikurangkan, tetapi pengecekan jam di setiap putaran hitungan tidak bisa dipisahkan. Pakai angka dari mode benchmark untuk artikel.

## Kolom CSV lainnya

| Kolom | Arti |
|---|---|
| `run_id` | Penanda satu benchmark untuk satu analisis; sama untuk semua ulangannya. `run_id` + `ulangan_ke` = satu baris unik |
| `waktu_iso` | Waktu mulai ulangan (UTC) |
| `jenis_analisis` | `axial`, `segmen`, `vga`, `step_depth`, `agen` |
| `parameter` | Pengaturan lain, ditulis `nama=nilai` dan dipisah titik koma. `peta_diubah=ya` berarti garis peta sudah disunting atau diskalakan sejak berkas dibuka |
| `mode_kompatibilitas` | Axial: versi depthmapX yang ditiru dan cara Choice. Segmen: cara Choice. Kosong bila tidak berlaku |
| `jumlah_elemen` | Jumlah sel (VGA, agen), garis axial, atau segmen |
| `ulangan_ke`, `pemanasan` | Pemanasan = ulangan 0 dan `ya` |
| `memori_mb` | Memori halaman dan worker sesudah ulangan. Kosong bila peramban tidak mendukung |
| `status` | `selesai`, `gagal`, `dibatalkan`, atau `terganggu` (tab tersembunyi saat mengukur) |

Desimal memakai titik. Di Excel berbahasa Indonesia, impor lewat **Data → Dari Teks/CSV** dan pilih pemisah koma.

## Ringkasan statistik

Hanya ulangan berstatus `selesai` yang bukan pemanasan yang diringkas. Kuartil memakai interpolasi linear (tipe 7, Hyndman & Fan 1996), sama dengan `QUARTILE.INC` di Excel dan `quantile()` bawaan R.

## Ulangan yang adil

- Setiap ulangan mengurai ulang berkas, membuat graf baru, dan menghitung ulang. Hasil sebelumnya tidak dipakai.
- Worker tetap hidup antarulangan. Pembuatan worker dan kompilasi awal kode (JIT) terjadi di pemanasan.
- Agen memakai benih acak tetap dan berjalan tanpa animasi.
- Step depth memakai titik asal yang dipilih, atau elemen terdekat dari pusat peta. Nomornya dicatat di `parameter`.

## Bukti hasil analisis tidak berubah

Versi 1.25.1 dan 1.26.0 dijalankan di Chrome pada contoh denah galeri (VGA, isovist, step depth, agen) dan contoh jaringan jalan (axial, segmen, step depth), lalu semua kolom dibandingkan bit demi bit dengan `dev/test/banding_versi.py`.

- Dengan satu worker: **309 dari 309 kolom sama persis**.
- Dengan beberapa worker: kolom Choice cara *eksak* dan Choice berbobot dapat berbeda sekitar 4 × 10⁻¹⁶ (relatif). Ini **sudah terjadi di 1.25.1**: menjalankan 1.25.1 dua kali memberi selisih yang sama besarnya, karena urutan selesainya worker mengubah urutan penjumlahan desimal. Kolom lain tetap sama persis.

Antarperamban (Chrome, Edge, Firefox) hasilnya sama sampai 9 angka penting pada kedua contoh, kecuali *Angular Connectivity* segmen dan step depth-nya dapat berbeda sampai 9 × 10⁻⁹ (relatif) di Firefox karena pustaka trigonometri peramban berbeda.

## VGA cepat (1.29.0)

Sejak 1.29.0, graf visibilitas melewati dinding yang tersembunyi di belakang dinding lain, dan ukuran VGA dihitung dengan WebAssembly SIMD. Angkanya identik bit per bit dengan cara lama (bukti dan tabel percepatan: `VGA_LANJUT_DAN_GARIS_OTOMATIS.md` bagian 3). Untuk membandingkan durasi dengan versi lama di komputer yang sama, matikan percepatan dengan `localStorage.sr_fast = 'off'` di konsol browser lalu muat ulang. Log aplikasi mencatat `fast` (dipakai atau tidak) di setiap jalan VGA.

## Keterbatasan

- `tampil_ms` mengikuti penyegaran layar, jadi ketelitiannya sekitar satu bingkai (16,7 ms pada 60 Hz). Pekerjaan kartu grafis sesudahnya tidak terukur.
- Ketelitian jam peramban dibatasi: menurut MDN, 5 mikrodetik pada halaman terisolasi dan 100 mikrodetik pada halaman biasa. Pada peta kecil, tahap yang sangat singkat tidak bermakna.
- `memori_mb` adalah memori sesudah ulangan, bukan puncaknya. Menurut MDN, nilainya tidak bisa dibandingkan antarperamban atau antarversi peramban.
- Suhu laptop, mode baterai, dan program lain memengaruhi hasil. Laporkan tipe laptop, CPU, dan RAM secara manual karena peramban tidak menyebutkannya.
- `jumlah_core` adalah jumlah utas logis menurut peramban, dan bisa dibatasi peramban. Aplikasi memakai paling banyak 8 worker.
- Windows 10 dan 11 tidak bisa dibedakan.
- Durasi aplikasi ini tidak bisa dibandingkan langsung dengan depthmapX kecuali waktu depthmapX diukur terpisah pada komputer dan peta yang sama.

## Rujukan

- Hyndman, R. J., & Fan, Y. (1996). Sample quantiles in statistical packages. *The American Statistician, 50*(4), 361–365.
- MDN. [High precision timing](https://developer.mozilla.org/en-US/docs/Web/API/Performance_API/High_precision_timing).
- MDN. [Performance.measureUserAgentSpecificMemory()](https://developer.mozilla.org/docs/Web/API/Performance/measureUserAgentSpecificMemory).
