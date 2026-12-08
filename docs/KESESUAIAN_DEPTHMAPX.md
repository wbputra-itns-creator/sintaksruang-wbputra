# Kesesuaian SintaksRuang dengan depthmapX

Dokumen ini mencatat sejauh mana SintaksRuang (versi 1.3) sama dengan depthmapX resmi. Ada dua sisi yang dicatat:

1. **Angka hasil analisis**: dicocokkan langsung dengan program resmi.
2. **Kelengkapan fitur**: dibandingkan dengan menu depthmapX, tutorial UCL Space Syntax, dan *Depthmap 4 — A Researcher's Handbook* (Turner, 2004).

## 1. Cara pengujian

- **Program pembanding:** `depthmapXcli` 0.8.0 (Linux, rilis resmi). Kode sumber pembanding adalah `depthmapX-master` (cabang terbaru).
- **Data uji:**
  - denah galeri contoh (`public/contoh/denah-galeri.dxf`);
  - jaringan jalan contoh, 25 garis axial (`public/contoh/jaringan-jalan-axial.dxf`);
  - jaringan acak 46 garis axial dengan 3 *unlink*, menghasilkan 834 segmen;
  - grid uji kecil untuk Choice.
- **Prosedur:** denah yang sama dianalisis di depthmapXcli dan di SintaksRuang, lalu diekspor ke CSV. Nilainya dibandingkan per sel (VGA, dicocokkan lewat koordinat x,y) atau per garis/segmen (dicocokkan lewat koordinat ujung).
- **Batas "sama":** selisih relatif < 10⁻⁵ (isovist < 10⁻⁴). depthmapX menyimpan atribut sebagai `float` (7 digit), jadi selisih di bawah batas ini hanyalah pembulatan.

## 2. Hasil perbandingan angka

### 2.1 VGA (Visibility Graph Analysis)

| Ukuran | Data uji | Sama |
|---|---|---|
| Sel terisi (*fill*) | galeri, grid 0,5 m | 3.832 dari 3.832 sel, posisi identik |
| Connectivity, Point First Moment, Point Second Moment | 3.832 sel | 100% |
| Visual Integration [HH], [P-value], [Tekl] | 3.832 sel | 100% |
| Visual Mean Depth, Visual Node Count | 3.832 sel | 100% |
| Visual Entropy, Visual Relativised Entropy | 3.832 sel | 100% |
| Visual Clustering Coefficient, Visual Control, Visual Controllability | galeri, grid 1 m, 852 sel | 100% |
| Visual Step Depth | 3.832 sel | 100% |
| Metric Step Shortest-Path Length, Metric Straight-Line Distance | 3.832 sel | 100% |
| Metric Step Shortest-Path Angle | 3.832 sel | 3.821 sel (99,7%) — 11 sel berbeda karena ada dua jalur sama panjang dan urutan pengambilan antrean berbeda |
| Angular Step Depth | 3.832 sel | 100% |

### 2.2 Properti isovist

| Ukuran | Sama persis | Keterangan |
|---|---|---|
| Isovist Area | 3.821 (99,7%) | |
| Isovist Max Radial | 3.831 (99,97%) | |
| Isovist Min Radial | 3.824 (99,8%) | |
| Isovist Drift Magnitude | 3.820 (99,7%) | |
| Isovist Drift Angle | 3.807 (99,3%) | |
| Isovist Perimeter, Compactness | 3.735 (97,5%) | |
| Isovist Occlusivity | 3.729 (97,3%) dengan selisih < 0,1 m | |

Selisih hanya muncul pada sel yang tepat segaris dengan ujung dinding (sinar pandang menyerempet sudut). Pada kasus itu kedua program mengambil keputusan berbeda tentang apakah sinar lolos.

### 2.3 Axial

Data uji: jaringan contoh 25 garis (radius n dan 3), serta jaringan acak 46 garis dengan 3 unlink.

| Kolom | Hasil |
|---|---|
| Connectivity, Line Length, Control, Controllability | 100% |
| Choice, Choice [Norm] (radius n dan 3) | 100% — generator acak `pafrand` depthmapX ikut ditiru, sehingga jalur yang dipilih sama |
| Integration [HH], [Tekl], Mean Depth, Node Count, Total Depth | 100% |
| Entropy, Relativised Entropy, Harmonic Mean Depth, Intensity | 100% |
| RA, RRA | 100% |
| Integration [P-value] | Berbeda dari biner 0.8.0 — lihat catatan |
| RA [Penn] | Berbeda dari biner 0.8.0 — lihat catatan |
| Hasil dengan **unlink** | Connectivity dan Control 46/46; kolom lain sama seperti tanpa unlink |

**Catatan tentang biner 0.8.0.** Biner depthmapX 0.8.0 (yang dipakai mahasiswa di Windows) punya dua perilaku yang sudah berubah di kode sumber terbaru:

- **Integration [P-value]** di 0.8.0 berisi angka yang sama persis dengan Integration [HH]. Ini bug. Kode terbaru memakai rumus P-value Hillier & Hanson.
- **RA [Penn]** di 0.8.0 memakai *radius* sebagai kedalaman maksimum, atau *kedalaman terdalam + 1* untuk radius n. Kode terbaru memakai kedalaman terdalam yang benar-benar tercapai.

SintaksRuang secara bawaan mengikuti kode terbaru. Opsi **Samakan dengan depthmapX 0.8.0** di panel Axial meniru kedua perilaku 0.8.0. Dengan opsi itu, P-value dan RA [Penn] cocok 46/46 (jaringan acak) dan 25/25 (jaringan contoh).

### 2.4 Segmen

| Analisis | Data uji | Hasil |
|---|---|---|
| Tulip 1024 bin, radius metrik `n,150,300`, Choice | 66 segmen | semua kolom sama |
| Tulip 1024 bin, radius metrik `n,300,600`, Choice, **berbobot Segment Length** | 834 segmen, 3 unlink | semua kolom sama (termasuk `[Segment Length Wgt]` dan `T1024 Total Segment Length`) |
| Tulip 8 bin, radius metrik | 66 segmen | semua kolom sama |
| Tulip 16 bin, radius sudut `n,1,2` | 834 segmen | semua kolom sama |
| Tulip 64 bin, radius langkah `n,3` | 66 segmen | semua kolom sama |
| Tulip 1024 bin, radius langkah `n,4` | 834 segmen | semua kolom sama |
| Sudut penuh (*Full Angular*), radius `n,1,2` | 66 dan 834 segmen | semua kolom sama |
| Topologis | 66 dan 834 segmen | semua kolom sama (Choice, Choice [SLW], Mean Depth, Mean Depth [SLW], Total Depth, Total Nodes, Total Length) |
| Metrik | 66 dan 834 segmen | semua kolom sama |
| Angular Connectivity, Connectivity, Segment Length, Axial Line Ref | semua data | sama |
| Angular Step Depth dan Metric Step Depth segmen dari segmen terpilih | 834 segmen, 3 unlink | 834/834 sama |

Hasil ini mencakup:

- pembulatan sudut ke bin (`floor(float(x·B)·0,5)`, dengan B = bins/2 + 1);
- urutan pengambilan antrean;
- aturan penghitungan Choice dari "daun" pohon jalur;
- aturan pemotongan stub 40%;
- efek unlink pada pemotongan dan sambungan segmen.

### 2.5 Simulasi agen

Simulasi memakai aturan *standard* depthmapX, dengan nilai bawaan yang sama:

- laju lepas 0,1 per langkah;
- 5000 langkah;
- umur 1000;
- medan pandang 15 dari 32 bin;
- memilih arah baru tiap 3 langkah;
- belok diagonal bila terhalang.

Karena memakai bilangan acak, Gate Counts tidak bisa identik antar-jalankan. Ini juga berlaku di depthmapX sendiri. Polanya sudah diperiksa secara visual: konsentrasi di koridor tengah dan pintu.

### 2.6 Statistik (model kinerja urban)

depthmapX tidak punya regresi; tutorial UCL memakai JMP. Karena itu, perhitungan statistik SintaksRuang dicocokkan dengan pustaka ilmiah Python:

| Perhitungan | Pembanding | Hasil |
|---|---|---|
| OLS (koefisien, galat baku, t, R², R² adj., RMSE, F) | `numpy.linalg.lstsq` dan rumus baku | selisih ±10⁻¹⁵ |
| Nilai p uji t dan F | `scipy.stats.t.sf`, `scipy.stats.f.sf` | selisih relatif ±10⁻¹³ (juga untuk p sekecil 10⁻²⁸) |
| VIF | regresi tiap X terhadap X lain | sama |
| Natural breaks (Jenks) | pemrograman dinamis Jenks–Fisher | jeda kelas optimal sama; aman untuk nilai kembar (jumlah kelas dibatasi jumlah nilai unik) |

## 3. Kelengkapan fitur dibanding depthmapX

Tanda: ✅ ada dan sudah dicocokkan · 🟡 ada dengan cara berbeda atau sebagian · ❌ belum ada.

### 3.1 Menu File / Map

| Fitur depthmapX | Status | Di SintaksRuang |
|---|---|---|
| New, Open, Save graph | ✅ | Proyek baru, buka/simpan proyek `.srproj.json` |
| Import DXF | ✅ | DXF ASCII termasuk polyline, arc, circle, ellipse, spline, block |
| Import NTF, CAT, MIF/MID, RT1, GML | ❌ | Sebagai gantinya: GeoJSON, TXT/CSV `x1,y1,x2,y2`, dan **Sisipkan peta dari OpenStreetMap** (jalan, bangunan, air) |
| Convert Drawing Map → Axial Map | 🟡 | Peran layer *Axial / As jalan* |
| Convert Active Map → Segment Map (hapus stub %) | ✅ | Panel Segmen; stub opsional, bawaan tidak dicentang seperti depthmapX |
| Export data (teks/MIF) | 🟡 | CSV dan GeoJSON (MIF belum) |
| Export/Copy screen | ✅ | PNG dengan legenda dan skala |
| Line layer chooser (tampil/sembunyi layer) | ✅ | Panel layer |
| File properties | ❌ | |

### 3.2 VGA

| Fitur | Status |
|---|---|
| Set Grid, Fill | ✅ |
| Context fill, pencil fill (isi satu sel) | ❌ |
| Make visibility graph | ✅ (otomatis) |
| Analisis global dengan radius | ✅ |
| Analisis lokal | ✅ |
| Properti isovist per sel | ✅ |
| Step depth visual, metrik, sudut | ✅ |
| Analisis metrik penuh (Metric Mean Shortest-Path Distance, Angle, Straight-Line) | ❌ |
| Analisis sudut penuh | ❌ |
| *Through vision* | ❌ |
| Merge titik antar lantai (link VGA) | ❌ |
| Lapisan *gates* dan *push values to layer* | ❌ |
| Boundary graph | ❌ (juga belum selesai di depthmapX) |

### 3.3 Axial

| Fitur | Status |
|---|---|
| Analisis axial dengan radius, Choice, ukuran lokal, RA/RRA/Total Depth | ✅ |
| Analisis axial berbobot (`-xaw`) | ❌ |
| Step depth dari garis | ✅ |
| **Link / Unlink** garis | ✅ — alat *✂ Pilih 2 garis*; unlink ikut ke peta segmen |
| Generate all-line map | ❌ |
| Reduce to fewest-line map (subsets/minimal) | ❌ |

### 3.4 Segmen

| Fitur | Status |
|---|---|
| Tulip analysis 4–1024 bin, radius langkah/metrik/sudut, Choice | ✅ |
| Ukuran berbobot (*Include weighted measures*, *Weight by*) | ✅ |
| Full angular (*Slower*) | ✅ |
| Analisis topologis dan metrik | ✅ |
| Angular, topological, metric step depth | ✅ |
| Route weight, dua kolom bobot (fitur eksperimen) | ❌ |
| NAIN, NACH | ✅ dibuat otomatis |

### 3.5 Menu Attributes

| Fitur | Status |
|---|---|
| Add Column, Rename Column, Remove Column | ✅ |
| Edit Column dengan rumus | 🟡 — rumus satu baris: `value("…")`, + − * / % ^, log (basis 10), ln, sqrt, exp, abs, trigonometri, floor/ceil/round, min/max/pow, perbandingan, and/or/not, `ifelse()`. Skrip SalaScript multi-baris (loop, `connections()`) belum didukung. |
| Select by Query | ✅ |
| Update Column / Push Values | 🟡 — *Hitungan → per jam*, impor tabel CSV (Gate_ID/Ref/koordinat), *Isi nilai untuk terpilih*, dan rumus kolom sudah ada; salin nilai antar peta (*push values*) belum |

### 3.6 View dan lainnya

| Fitur | Status |
|---|---|
| Skema warna, rentang manual, balik warna, abu-abu | ✅ (ditambah kelas interval sama dan kuantil) |
| Legenda, statistik, scatter plot dan R² (intelligibility) | ✅ |
| Tampilan 3D / agen 3D | ❌ |
| Agen: aturan standard dan Gate Counts | ✅ |
| Agen: mode pandang lain, jejak agen, lepas dari titik tertentu | 🟡 lepas dari sel terpilih ada; mode lain dan jejak belum |
| Plug-in, SDK, scripting | ❌ |

### 3.7 Tambahan di luar depthmapX (untuk pendidikan)

| Fitur | Keterangan |
|---|---|
| Model kinerja urban (UPM) 10 tahap | Panel 6: SOP tutorial UCL, tanda ✔ otomatis, pemandu, contoh latihan |
| Model regresi ala JMP | Fit Y by X, Fit Model, transformasi ln(x+2)/ln(x+1)/log10/√x, VIF, pemeriksaan SOP, simpan/terapkan model |
| Gate pengamatan pada peta segmen | `Gate_ID`, lembar pengamatan cetak, templat CSV |
| Tabel data | ketik/tempel dari Excel, impor CSV, per jam |
| Tampilan | Natural breaks (Jenks), label nilai, sembunyikan tanpa nilai, dua peta berdampingan |
| Peta OpenStreetMap | sisipkan jalan/bangunan, peta latar, stasiun/halte OSM |
| Alat bantu belajar | tombol (i) di setiap bagian, sorotan oranye langkah berikutnya, tooltip, tiga tur pemandu. Lihat [PANDUAN_BELAJAR.md](PANDUAN_BELAJAR.md) |

## 4. Langkah tutorial UCL yang bisa diikuti

Seluruh langkah kedua tutorial UCL ("Urban spatial analysis" dan "Building spatial analysis") bisa diikuti di SintaksRuang. Lihat [TUTORIAL_UCL.md](TUTORIAL_UCL.md) untuk pemetaan langkah demi langkah. Kesepuluh bagian tutorial *Urban Performance Model* dipetakan di [SOP_UPM.md](SOP_UPM.md).

## 5. Mengulang pengujian

Skrip uji unit ada di `dev/test/algo.test.js` (`npm test`). Untuk mengulang perbandingan dengan program resmi:

1. Jalankan `depthmapXcli` pada denah yang sama.
2. Ekspor CSV dengan `-em pointmap-data-csv` (VGA) atau `-em shapegraph-map-csv` (axial/segmen).
3. Bandingkan kolom-kolomnya dengan CSV hasil ekspor SintaksRuang.

Contoh perintah resmi yang dipakai:

```bash
depthmapXcli -m IMPORT -f jalan.dxf -o jalan.graph
depthmapXcli -m MAPCONVERT -f jalan.graph -o ax.graph -co axial -con ax
depthmapXcli -m LINK -f ax.graph -o axu.graph -lmt shapegraphs -lm unlink -lt refs -lnk "3,20"
depthmapXcli -m AXIAL -f axu.graph -o axa.graph -xa n,3 -xac -xal -xar
depthmapXcli -m MAPCONVERT -f axu.graph -o seg.graph -co segment -con seg -crsl 40
depthmapXcli -m SEGMENT -f seg.graph -o t.graph -st tulip -stb 1024 -srt metric -sr n,400,800 -sic
depthmapXcli -m SEGMENT -f seg.graph -o a.graph -st angular -sr n,1,2
depthmapXcli -m SEGMENT -f seg.graph -o m.graph -st metric -sr n
depthmapXcli -m EXPORT -f t.graph -o t.csv -em shapegraph-map-csv
```
