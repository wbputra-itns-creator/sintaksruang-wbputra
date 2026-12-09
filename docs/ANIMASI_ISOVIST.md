# Animasi isovist sepanjang jalur

Animasi isovist memperlihatkan **apa saja yang terlihat** oleh seseorang yang berjalan menyusuri rute di dalam denah. Pada setiap langkah, aplikasi menggambar isovist, yaitu semua bagian ruang yang terlihat dari titik itu. Hasilnya bisa diputar, disimpan sebagai **GIF** untuk presentasi, dan diunduh sebagai **data CSV** untuk diperiksa.

Gagasan ini dikenal sebagai *serial vision* (Cullen, 1961) dan medan isovist (Benedikt, 1979; Turner dkk., 2001). Kegunaannya antara lain menilai pengalaman pengunjung museum, rute dari pintu masuk ke lobi, atau koridor rumah sakit.

## 1. Yang dibutuhkan

- Denah dengan layer berperan **Dinding** (lihat panel 1). Grid VGA **tidak** diperlukan.
- Bila peta VGA sudah dihitung, animasi digambar di atas peta VGA (mis. Visual Integration), dan data CSV ikut memuat nilai VGA di tempat pengamat berdiri.

## 2. Tahapan

Panel **2 VGA → Animasi isovist**, alat jalur di toolbar kanan peta (ikon garis bertitik), tombol `J`, atau menu *Analisis → Animasi isovist (jalur)*.

1. **Buat jalur.** Klik **✎ Buat jalur**, lalu klik di peta:
   - klik pertama = **titik awal** (hijau, nomor 1);
   - klik berikutnya = **titik jelajah** (oranye, nomor 2, 3, …) — jumlahnya tidak dibatasi;
   - **klik ganda** atau **Enter** = **titik akhir** (merah).
   - `Backspace` = hapus titik terakhir; `Esc` = batal. Seret peta untuk menggeser, roda mouse untuk zoom.
   - Isovist titik yang baru diklik langsung tampil sebagai pratinjau.
2. **Putar.** Klik **▶ Putar** (klik lagi untuk jeda), **⏮** untuk kembali ke awal, atau geser **penggeser** untuk melihat bingkai mana pun. Pilih kecepatan: pelan 0,7, berjalan 1,4, atau cepat 3 m/detik. Grafik di bawahnya menunjukkan **luas isovist sepanjang jalur**; garis oranye = posisi sekarang. Nilai isovist bingkai yang tampil ada di kartu *Terpilih* (panel kanan).
3. **Simpan.**
   - **💾 Simpan GIF**: pilih lebar 480 / 640 / 800 px, tampilkan jalur & jejak, dan keterangan (jarak, luas). Jendela ini menampilkan ukuran GIF dan jumlah bingkainya sebelum dibuat. Proses bisa dibatalkan.
   - **📄 Data CSV**: satu baris per bingkai.
   - Jalur ikut tersimpan di file proyek (`.srproj.json`) dan masuk ke **laporan A4**.

Ruas jalur yang **menembus dinding** ditandai **merah** dan diberi peringatan, karena orang tidak bisa berjalan menembus dinding. Bila grid VGA sudah diisi, titik yang berada **di luar ruang terisi** (mis. di dalam dinding atau kolom) diberi **lingkaran merah**.

### Mengubah jalur yang sudah jadi

Titik yang salah tidak perlu dibuat ulang dari awal.

| Tindakan | Cara |
|---|---|
| Pindahkan titik | **Seret** titik di peta (berlaku di alat Pilih, Isovist, Jalur, dan Geser). Kursor berubah menjadi tangan di atas titik. Isovist di titik itu dan warna ruas langsung diperbarui. |
| Sisipkan titik | **Klik ganda** pada garis jalur, mis. di depan pintu. Titik baru bisa langsung diseret. |
| Hapus titik | **Klik kanan** pada titik, atau arahkan kursor ke titik lalu tekan `Delete`. Jalur minimal 2 titik. |
| Urungkan | **↶ Urungkan** di panel 2 (sampai 100 langkah). |
| Perbaiki otomatis | **🔧 Perbaiki otomatis** (aktif bila ada masalah; butuh isian grid VGA). |

Setelah setiap perubahan, bingkai animasi, grafik luas, dan peringatan dihitung ulang. Jalur yang sudah diubah ikut tersimpan di proyek.

**Cara kerja *Perbaiki otomatis*** (`Geo.fixPath`, `Geo.gridRoute`, `Geo.pullString` di `geom.js`):

1. Titik yang tidak berada di sel terisi dipindah ke pusat sel terisi terdekat (paling jauh 2 m, atau 4 sel bila sel lebih besar).
2. Untuk setiap ruas yang menembus dinding dicari **rute terpendek lewat sel terisi** dengan A* (8 tetangga, biaya = jarak antarpusat sel). Sambungan antarsel tidak boleh menyentuh dinding, sama dengan aturan isian VGA.
3. Rute itu **diluruskan** (*string pulling*): dari titik sekarang langsung ke titik rute terjauh yang bisa dicapai lurus tanpa menyentuh dinding. Titik-titik belok yang tersisa, biasanya di pintu, disisipkan ke jalur.
4. Ruas yang tidak punya jalan (ruang di salah satu sisi belum diisi, atau ruangnya tertutup) **dilaporkan, tidak dipaksa**.

Uji otomatis memeriksa beberapa hal:
- ruas yang diperbaiki tidak lagi menembus dinding;
- titik belok berada di sel terisi;
- titik di dalam kolom dipindah;
- ruas ke ruang tertutup dilaporkan;
- panjang rute A* sama dengan hasil Dijkstra *brute force*.

## 3. Metode (semua bisa diperiksa)

| Bagian | Cara | Kode |
|---|---|---|
| Jalur | garis patah melalui titik-titik yang diklik; panjang L = jumlah panjang ruas | `iaPrepare` (`app14_isoanim.js`) |
| Posisi bingkai | bingkai ke-k di jarak d<sub>k</sub> = min(k·Δ, L) dari titik awal, Δ = v / 10 (10 bingkai per detik); posisi = interpolasi linear pada ruas | `iaPrepare` |
| Isovist | eksak: sinar dari pengamat ke setiap ujung dinding dengan sudut a − ε, a, a + ε (ε = 10⁻⁶ rad); titik tumbukan terdekat, diurutkan menurut sudut, menjadi poligon; sinar yang tidak mengenai dinding berhenti di tepi kotak batas denah (seperti depthmapX) | `Geo.isovist` (`geom.js`) → `isoPrep`, `isoAutoMeasures` (`worker.js`; denah besar memakai metode cepat `isoFast` yang hasilnya sama, lihat KESESUAIAN bagian 2.2a) |
| Luas A | rumus *shoelace*: A = ½ \|Σ (x<sub>i</sub> y<sub>i+1</sub> − x<sub>i+1</sub> y<sub>i</sub>)\| | `isoPolyMeasures` |
| Keliling P, kekompakan | P = jumlah panjang tepi; kekompakan = 4πA / P² (1 = lingkaran) | `isoPolyMeasures` |
| Oklusivitas | total panjang celah di antara potongan dinding yang terlihat (tepi radial di balik sudut); tepi di sepanjang dinding tidak dihitung — definisi depthmapX | `isoPolyMeasures` |
| Radial maks / min | jarak ke simpul terjauh / jarak terdekat ke tepi poligon | `isoPolyMeasures` |
| Drift | jarak dan arah (derajat, berlawanan jarum jam dari sumbu x) dari pengamat ke titik berat poligon | `isoPolyMeasures` |

Fungsi isovist ini **sama persis** dengan alat isovist titik dan dengan properti isovist per sel VGA. Properti isovist VGA telah dicocokkan dengan depthmapX (lihat [KESESUAIAN_DEPTHMAPX.md](KESESUAIAN_DEPTHMAPX.md)).

## 4. Validasi

- **Uji otomatis** (`dev/test/algo.test.js`): kedelapan ukuran dari `Geo.isovist` identik dengan properti isovist per sel VGA (selisih < 10⁻¹²), dan radial min sama dengan jarak terdekat ke tepi poligon yang dihitung *brute force*.
- **Uji di browser** (`dev/test/e2e_all.py`, skenario *Animasi isovist*): jalur dibuat dengan klik sungguhan; jumlah bingkai = ⌈L / Δ⌉ + 1; kecepatan putar 10 bingkai/detik; baris CSV di awal, tengah, dan akhir dibandingkan dengan isovist titik di koordinat yang sama; GIF dibuka dengan pustaka Python Pillow (ukuran, jumlah bingkai, jeda, dan perulangan diperiksa); jalur ikut tersimpan dan terbuka kembali lewat file proyek; laporan memuat bagiannya.
- **Periksa sendiri:** ambil baris mana pun dari CSV, pilih alat **Isovist**, klik di koordinat x, y tersebut, lalu bandingkan angka di kartu *Terpilih*.

### Kolom CSV

| Kolom | Arti |
|---|---|
| `frame`, `time_s`, `distance`, `leg` | nomor bingkai, waktu (detik), jarak dari titik awal, nomor ruas jalur |
| `x`, `y` | posisi pengamat (satuan denah) |
| `Isovist Area`, `Isovist Perimeter`, `Isovist Compactness`, `Isovist Occlusivity`, `Isovist Max Radial`, `Isovist Min Radial`, `Isovist Drift Magnitude`, `Isovist Drift Angle` | ukuran isovist; namanya sama dengan kolom VGA |
| `VGA: …` | (bila ada peta VGA) nilai atribut VGA yang tampil di sel tempat pengamat berdiri |

## 5. Batas GIF (agar browser tidak macet)

| Batas | Nilai | Alasan |
|---|---|---|
| Jumlah bingkai | ≤ 400 | setiap bingkai digambar, dipetakan ke palet, dan dikompresi |
| Piksel total | lebar × tinggi × bingkai ≤ ±160 juta | memori dan waktu pembuatan |
| Ukuran berkas | ≤ 48 MB | dihentikan dengan pesan bila terlewati |

Bila jalur lebih panjang dari batas, bingkai diambil **setiap m langkah** dan jeda setiap bingkai diperpanjang m kali (maks. 2 detik), sehingga lama animasi tetap sesuai kecepatan berjalan. Jendela *Simpan GIF* menampilkan nilai m sebelum GIF dibuat.

Contoh hasil uji pada denah galeri (komputer uji dengan 2 inti CPU): jalur 18 m → 130 bingkai, 480 × 442 px, ±1,5 MB; jalur ±400 m (2.859 bingkai) → GIF 359 bingkai (setiap 8), ±4 MB, dibuat dalam ±6 detik.

### Cara GIF dibuat

1. **Palet**: *median cut* (Heckbert, 1982) pada histogram warna 15 bit (5 bit per kanal) dari bingkai awal, tengah, dan akhir → paling banyak 256 warna, masing-masing = rata-rata berbobot warna di kotaknya. Tanpa *dithering*, agar warna peta tetap rata.
2. **Pemetaan**: setiap piksel → warna palet terdekat (jarak Euclid RGB), dengan *cache* per kotak 15 bit.
3. **Kompresi**: bingkai pertama utuh; bingkai berikutnya hanya menyimpan **persegi yang berubah**, lalu dikompresi **LZW** GIF89a (kode 3–12 bit, kode *clear* saat tabel 4096 kode penuh). Animasi berulang tanpa henti (blok NETSCAPE2.0).

Semua langkah ini ada di `geom.js` (`Geo.gifPalette`, `Geo.gifIndexer`, `Geo.gifDiffRect`, `Geo.gifLZW`, `Geo.GifWriter`). Uji unit menulis GIF lalu membacanya kembali dengan pembaca GIF terpisah, dan semua piksel semua bingkai harus kembali persis.

## Rujukan

- Benedikt, M. L. (1979). To take hold of space: isovists and isovist fields. *Environment and Planning B*, 6(1), 47–65.
- Cullen, G. (1961). *Townscape*. London: Architectural Press.
- Heckbert, P. (1982). Color image quantization for frame buffer display. *Computer Graphics (SIGGRAPH '82)*, 16(3), 297–307.
- Turner, A., Doxa, M., O'Sullivan, D., & Penn, A. (2001). From isovists to visibility graphs: a methodology for the analysis of architectural space. *Environment and Planning B*, 28(1), 103–121.
