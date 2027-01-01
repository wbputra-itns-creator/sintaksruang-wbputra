# J-graph: kedalaman ruang dari hasil VGA

J-graph (*justified graph*; Hillier & Hanson, 1984) menggambar **ruang-ruang sebagai lingkaran** dan **pintu/bukaan sebagai garis**. Satu ruang dipilih sebagai **ruang nomor 1** (awal kedalaman) dan diletakkan paling bawah. Setiap baris ke atas berarti **satu pintu lebih dalam**.

- Bangunan yang "dangkal" melebar ke samping: banyak ruang langsung terhubung ke ruang 1.
- Bangunan yang "dalam" menjulang ke atas: ruang privat berada jauh dari ruang 1.

SintaksRuang membuat J-graph **otomatis dari isian grid VGA**. Pengguna cukup memilih ruang nomor 1, dan boleh mengoreksi pembagian ruang. depthmapX tidak membuat J-graph otomatis; di sana ruang (convex space) digambar manual.

## 1. Yang dibutuhkan

- Denah dengan garis **Dinding**. Pintu harus dibiarkan terbuka: jangan ditutup garis.
- **VGA sudah dijalankan** (panel 2). J-graph memakai grid dan isian VGA, dan nilainya dibandingkan dengan hasil VGA.

## 2. Tahapan

Setelah VGA selesai, kotak **Saran langkah berikutnya** muncul di panel 2. Klik **Kenali ruang**, atau pakai kotak **J-graph** di bawahnya.

1. **Kenali ruang.** Isi **Lebar pintu maks.** (bawaan 1,2 m), lalu klik **🔎 Kenali ruang**. Peta diwarnai per ruang (atribut *J-graph Room*). Nomor ruang dan garis hubungan antarruang tampil di peta.
2. **Periksa dan koreksi.**
   - Dua ruang yang seharusnya satu: klik **🔗 Gabungkan dua ruang**, lalu klik kedua ruang di peta.
   - Ruang yang belum terpisah: kecilkan lebar pintu maks., atau gambar garis dinding pemisah.
   - **↺ Batalkan gabungan** mengembalikan pembagian otomatis.
3. **Pilih ruang nomor 1.** Klik **🎯 Pilih ruang 1**, lalu klik ruangnya di peta (biasanya ruang masuk), atau pilih dari daftar. Ruang lain dinomori ulang menurut kedalaman. Peta lalu diwarnai **J-graph Depth**. `Esc` membatalkan pemilihan.
4. **🕸 Lihat J-graph.** Jendela ini memuat:
   - gambar J-graph, yang bisa diunduh sebagai PNG atau SVG;
   - ringkasan bangunan;
   - tabel ukuran setiap ruang;
   - kesimpulan.
5. **📄 CSV**: tabel ruang dan tabel hubungan untuk diperiksa di Excel.

Pengaturan J-graph ikut tersimpan di proyek: lebar pintu, titik ruang 1, dan gabungan manual. Saat proyek dibuka, J-graph dihitung ulang. J-graph juga muncul sebagai layer di kartu **Layer analisis**, di kartu **Kesimpulan**, dan sebagai satu bab di **laporan A4**.

## 3. Cara ruang dikenali (kode `Geo.detectRooms` di `geom.js`)

| Langkah | Isi |
|---|---|
| 1. Jarak bebas | Untuk setiap sel terisi dihitung jarak dari pusat sel ke dinding terdekat, atau ke tepi isian (jarak ke pusat sel kosong − ½ sel). |
| 2. Sel inti | Sel dengan jarak bebas > r = ½ × lebar pintu maks. Di bukaan selebar ≤ lebar pintu maks. tidak ada sel inti, sehingga inti ruang di kedua sisinya terpisah. Bukaan yang lebih lebar menyatukan ruang. |
| 3. Inti ruang | Kelompok sel inti yang tersambung (8 tetangga, tidak menembus dinding, aturan yang sama dengan isian VGA). Inti yang terlalu dangkal dibuang: kurang dari 2 sel, atau sel terdalamnya < r + ½ sel. |
| 4. Penugasan | Sel lain (dekat dinding, di pintu) diberi nomor inti terdekat menurut langkah grid. Caranya BFS dari semua inti sekaligus, sehingga batas ruang jatuh di tengah pintu. Kelompok sel yang tidak terjangkau inti mana pun menjadi ruang sendiri. |
| 5. Hubungan | Dua ruang berhubungan bila ada sepasang sel bertetangga, tidak terhalang dinding, yang nomornya berbeda. Lebar kontak ≈ jumlah pasangan tegak/datar × ukuran sel. |
| 6. Nomor | Sebelum ruang 1 dipilih: dari atas ke bawah, lalu kiri ke kanan. Sesudahnya: ruang 1 = pilihan Anda, lalu urut kedalaman. |

**Batasan:**
- Lebar pintu maks. harus **lebih kecil dari koridor tersempit**. Bila tidak, koridor dibagi ke ruang-ruang di sampingnya.
- Ruang yang lebih sempit dari lebar pintu maks. (mis. lemari) digabung ke ruang terdekat.
- Ruang di sini adalah ruang yang dibatasi pintu, bukan *convex space* Hillier & Hanson. Sebutkan lebar pintu maks. dan koreksi manual di laporan.

## 4. Ukuran (kode `Geo.jgraph` di `geom.js`)

k = jumlah ruang, d<sub>ij</sub> = jumlah langkah pintu terpendek dari ruang i ke ruang j.

| Ukuran | Rumus / arti |
|---|---|
| Kedalaman (*J-graph Depth*) | d dari ruang 1 |
| Connectivity | jumlah ruang tetangga |
| Total depth, MD | TD<sub>i</sub> = Σ<sub>j</sub> d<sub>ij</sub>; MD<sub>i</sub> = TD<sub>i</sub> / (k − 1) |
| RA | 2(MD − 1) / (k − 2) |
| RRA | RA / D<sub>k</sub>, dengan D<sub>k</sub> = 2{k[log₂((k+2)/3) − 1] + 1} / ((k − 1)(k − 2)) |
| Integration [HH] | 1 / RRA. Rumusnya sama dengan *Visual Integration [HH]* VGA. Bila RA = 0 (ruang terhubung langsung ke semua ruang), hasilnya ∞. |
| Control | Σ 1 / connectivity setiap tetangga |
| Tipe ruang (Hillier, 1996) | **a** = satu hubungan (ujung buntu); **b** = > 1 hubungan tetapi tidak di cincin; **c** = di tepat satu cincin; **d** = di lebih dari satu cincin. Cincin dicari dengan komponen dwi-terhubung (Tarjan, 1972). |
| Cincin bangunan | E − k + C (E = hubungan, C = kelompok terpisah) |

Bila VGA memuat *Visual Integration [HH]*, aplikasi juga menghitung rata-ratanya per ruang dan korelasinya (Pearson r) dengan integrasi J-graph. Korelasi ini membandingkan aksesibilitas antarruang dengan visibilitas.

## 5. Atribut di peta VGA

Setiap sel VGA mendapat nilai ruangnya:
- `J-graph Room`
- `J-graph Depth`
- `J-graph Connectivity`
- `J-graph Integration [HH]`
- `J-graph Control`

Atribut ini bisa ditampilkan, dipilih untuk scatter, dan diekspor seperti atribut lain. Atribut ini tidak disimpan di proyek, karena selalu dihitung ulang dari pengaturannya.

## 6. Kolom CSV

| Kolom | Arti |
|---|---|
| `room` | nomor ruang (1 = ruang awal kedalaman) |
| `area`, `cells` | luas (satuan gambar²) dan jumlah sel |
| `label_x`, `label_y` | titik label ruang (sel terdalam ruang) |
| `depth_from_room1` | kedalaman dari ruang 1 (kosong = tidak terjangkau) |
| `connectivity`, `total_depth`, `mean_depth`, `RA`, `RRA`, `integration_HH`, `control`, `type` | ukuran di atas (`inf` = tak hingga) |
| `mean …` | rata-rata atribut VGA per ruang (Visual Integration [HH], Connectivity, Isovist Area bila ada) |
| `name` | nama ruang bila diisi (sejak 1.28.0, kolom paling kanan) |
| `room_a, room_b, contact_links, contact_width` | tabel kedua: setiap hubungan antarruang |

## 7. Validasi

- `dev/test/algo.test.js`:
  - tiga ruang 5 × 5 m dengan pintu 1 m menjadi 3 ruang dengan hubungan 1–2 dan 2–3, dan setiap sel berada di ruang yang benar;
  - bukaan 3 m menyatu bila lebar pintu maks. 1,2 m dan terpisah bila 3,5 m;
  - MD, RA, RRA, integrasi, control, dan tipe a/b/c/d dicocokkan dengan hitungan tangan pada lintasan, bintang, cincin, dua cincin bersinggungan, graf lengkap K4, dan graf dengan ruang terpisah.
- `dev/test/e2e_all.py` (skenario *J-graph kedalaman ruang*), pada denah contoh galeri:
  - 5 ruang (pintu 1,2 m) dan 8 ruang (2,5 m);
  - ruang masuk sebagai ruang 1 menghasilkan kedalaman maks. 3 dan 1 cincin;
  - nilai di setiap sel sama dengan nilai ruangnya, dan integrasi sama dengan rumus HH VGA;
  - gabung/batal, CSV, proyek, dan laporan.
- **Convex map otomatis (1.29.0):** bila **◇ Ruang konveks** dicentang, ruang yang kecembungannya < 0,93 dipotong dari sudut cekungnya. Laporan memuat empat pemeriksaan `Val.convexCheck` (pembagian sel, keterhubungan ruang, kecembungan, hubungan antarruang). Uji browser *Convex map*: denah dengan ruang L, 4 → 5 ruang cembung. Lihat `VGA_LANJUT_DAN_GARIS_OTOMATIS.md` bagian 5.
- **Periksa sendiri:** buka CSV, gambar ulang graf dari tabel hubungan, lalu hitung MD dan RA satu ruang dengan tangan.

## Rujukan

- Hillier, B., & Hanson, J. (1984). *The Social Logic of Space*. Cambridge University Press.
- Hillier, B. (1996). *Space is the Machine*. Cambridge University Press.
- Tarjan, R. (1972). Depth-first search and linear graph algorithms. *SIAM Journal on Computing*, 1(2), 146–160.
