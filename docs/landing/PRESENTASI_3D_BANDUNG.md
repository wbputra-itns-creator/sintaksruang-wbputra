# Animasi Presentasi 3D pusat kota Bandung (halaman depan, 1.30.0)

Halaman depan menampilkan potongan pusat kota Bandung yang berputar 360°. Video ini **bukan gambar buatan tangan**. Semua lapisannya dibuat oleh fitur **Presentasi 3D** aplikasi ini sendiri (`app32_presentasi.js`). Skrip perekam hanya memutar kamera dan menyimpan gambar tiap bingkai.

## Data

| Bagian | Sumber |
|---|---|
| Jalan, bangunan, taman, air | OpenStreetMap (ODbL), diunduh lewat *Sisipkan peta dari OpenStreetMap*: titik pusat 6,900834° LS, 107,618686° BT; kotak 2.000 × 2.000 m; kategori jalan utama, jalan kecil, jalur pejalan, bangunan, air, rel, ruang hijau |
| Bangunan tambahan | Google Open Buildings v3 (CC BY 4.0) lewat VIDA/Source Cooperative (ODbL); confidence ≥ 0,65; hanya yang tidak bertumpuk dengan bangunan OSM (8.443 bangunan) |
| Elevasi | Terrain Tiles (Mapzen/AWS: SRTM & GMTED2010 USGS, ETOPO1 NOAA), kisi 65 × 65 untuk potongan 1.200 m. Diambil dengan fungsi aplikasi `p3FetchTerrain` di browser, lalu disimpan di `bandung_elevasi.json` (dibulatkan 0,25 m; jumlah dan checksum nilai dicocokkan). |

File proyek asal (`OpenStreetMap.srproj.json`, 4,2 MB, dari pengguna) tidak disimpan di repo. Data yang sama bisa diunduh ulang dengan pengaturan di atas. Isi OSM bisa sedikit berbeda karena OSM terus diperbarui.

## Langkah analisis (semuanya fungsi aplikasi)

1. Buka proyek. Peta latar dimatikan.
2. Panel 4 *Analisis segmen*: sumber **as jalan**, **gabungkan potongan jalan segaris** (simpangan per kelas jalan, bawaan aplikasi), Tulip 1024 bin, radius `n,800` (metrik), Choice dihitung.
3. *Periksa & rapikan jaringan* dengan pilihan bawaan: 27 celah dan 18 jembatan/terowongan ditemukan. Sesudah diterapkan tersisa 2 celah (25 celah disambung) dan 11 kelompok terpisah.
4. Jalankan analisis segmen: 5.515 segmen.
5. Presentasi 3D: potongan lingkaran berdiameter 1.200 m di tengah kotak (bawaan aplikasi), jarak antarlapisan 200, elevasi × 1,5, tinggi bangunan bawaan 6 m bila OSM tidak mencatat tinggi. Lapisan: topografi, bangunan, peta segmen, ruang hijau. Warna peta segmen = **NACH** (radius n) dengan pilihan *Abaikan nilai ekstrem* (persentil 1–99: 0–1,459).

Hasil di dalam potongan: 2.355 bangunan (40 dengan tinggi dari OSM), 1.581 segmen, 79 tempat aktivitas, topografi 721–759 m dpl (kontur 2,5 m). Angka ini tertulis di `bandung_meta.json` dan di halaman depan.

## Merekam ulang

```
python dev/test/serve.py 8771 0 public &
python docs/landing/render_presentasi3d.py http://localhost:8771/ OpenStreetMap.srproj.json keluar 720 docs/landing/bandung_elevasi.json
ffmpeg -framerate 30 -i keluar/f%04d.jpg -c:v libx264 -preset veryfast -crf 30 -pix_fmt yuv420p -movflags +faststart -an public/landing/bandung_presentasi3d.mp4
VARIANT=mobile ZOOM=0.95 python docs/landing/render_presentasi3d.py ... keluar_hp 720 ...
ffmpeg -framerate 30 -i keluar_hp/f%04d.jpg -vf scale=720:540:flags=lanczos -c:v libx264 -preset veryfast -crf 30 -pix_fmt yuv420p -movflags +faststart -an public/landing/bandung_presentasi3d_hp.mp4
```

Variabel lingkungan yang dipakai: `ATTR=NACH GAP=200 ZOOM=0.95 TRIM=1` (bawaan skrip kecuali `GAP` dan `ZOOM`). Bingkai 0 juga dipakai sebagai poster (`*.jpg`, kualitas 78).

- Desktop: 1280 × 720, 720 bingkai (24 detik, satu putaran penuh, jadi putarannya menyambung tanpa jeda), dengan nama jalan. Teks lain (judul, lapisan, angka, legenda, sumber) ditulis sebagai HTML di halaman depan supaya ikut diterjemahkan ID/EN. Posisi garis penunjuk lapisan diambil dari `__labelPos()` (sama dengan `p3Overlay`) dan disalin ke `landing.html`. Nama jalan yang menimpa garis penunjuk tidak digambar.
- HP (< 760 px): 720 × 540 (4:3), potongan di tengah tanpa ruang teks, tanpa nama jalan.

## Di halaman depan

- Video dimuat hanya saat bagiannya terlihat (`preload="none"` + IntersectionObserver), dijeda saat tidak terlihat, saat tab disembunyikan, atau saat halaman depan ditutup.
- Tombol jeda/putar selalu ada. Bila sistem memakai *kurangi gerakan* (`prefers-reduced-motion`), video tidak diputar otomatis.
- Ukuran: video desktop ± 5,1 MB, video HP ± 2,4 MB, poster ± 95 KB. Pengunjung hanya mengunduh salah satu video.
