# Ekspor hasil untuk publikasi (sejak 1.11.0)

Hasil analisis SintaksRuang dipakai di tugas, skripsi, dan artikel ilmiah. Angka dan gambar baru bisa diulang orang lain bila **parameter analisisnya** ikut tercatat: ukuran grid, radius, jenis analisis, versi aplikasi, dan sumber denah. Karena itu, sejak versi 1.11.0 setiap file ekspor membawa parameternya sendiri.

## 1. Jenis ekspor

| Menu / tombol | File | Isi |
|---|---|---|
| *File → Ekspor → Gambar peta (PNG, dengan legenda, skala & parameter)*, atau tombol **PNG** di header | `…_vga.png` | tampilan peta saat ini (2× resolusi layar), legenda, batang skala, dan **pita parameter di bawah peta** |
| *File → Ekspor → Gambar peta tanpa teks parameter (PNG)* | `…_vga.png` | sama, tanpa pita parameter (untuk gambar artikel yang parameternya ditulis di keterangan gambar) |
| *File → Ekspor → Gambar peta vektor (SVG, seluruh peta + parameter)* | `…_vga.svg` | **seluruh** peta (bukan hanya bagian yang tampil), latar putih, legenda, skala, judul, parameter |
| *File → Ekspor → Tabel atribut + parameter analisis (CSV)* | `…_vga.csv` | baris `# …` berisi parameter, lalu tabel `Ref, x, y, atribut…` |
| *File → Ekspor → Tabel atribut saja (CSV, tanpa baris parameter)* | `…_vga.csv` | tabel saja, persis seperti versi sebelum 1.11.0 |
| Tombol **Unduh: PNG · SVG · CSV** di bawah *Scatter plot* (panel kanan), atau *File → Ekspor → Scatter plot* | `…_scatter_<Y>_vs_<X>.png/.svg/.csv` | scatter plot dengan sumbu, garis regresi, R², r, n, persamaan y = a + b·x, dan parameter; CSV berisi X dan Y setiap elemen |

Isi parameter mengikuti **bahasa antarmuka** saat tombol diklik (ID atau EN).

### 1a. Gambar dasar untuk depthmapX (sejak 1.20.0)

*File → Ekspor → Gambar dasar untuk depthmapX (ZIP berisi DXF)…* mengunduh `<nama>_depthmapx.zip` agar analisis bisa **diulang atau dibandingkan di depthmapX dengan sumber data yang sama persis**. depthmapX memasukkan semua layer DXF ke satu *drawing* dan memakai semua layer yang tampil saat *Convert Drawing Map*, jadi paket berisi DXF terpisah per analisis:

| File | Isi |
|---|---|
| `<nama>_semua_layer.dxf` | semua layer gambar dasar dengan nama layer asli (termasuk layer tersembunyi/Abaikan) |
| `<nama>_vga_dinding.dxf` | garis dinding/penghalang (layer berperan Dinding yang tampil) untuk VGA dan isovist |
| `<nama>_axial.dxf` | garis axial yang dianalisis (peta axial terakhir), atau layer Axial yang tampil |
| `<nama>_segmen.dxf` | garis peta segmen **persis seperti yang dianalisis** (sesudah penggabungan potongan jalan segaris/hapus stub) |
| `<nama>_unlinks.txt`, `<nama>_links.txt` | unlink/link untuk `depthmapXcli -m LINK -lf` (dipisah tab, dengan baris judul) |
| `BACA_SAYA.txt` | sumber data (OSM: pusat, kotak, petak, tanggal), titik asal & rumus proyeksi, daftar layer dan perannya, langkah depthmapX GUI, perintah depthmapXcli dengan pengaturan analisis terakhir |

Koordinat DXF = koordinat denah di aplikasi (meter untuk OSM). Format R12 ASCII, entitas LINE.

**Uji dengan depthmapXcli asli (0.10.0, dibangun dari kode sumber SpaceGroupUCL/depthmapX):** paket dari contoh *jaringan jalan* (25 garis axial, 107 segmen) dan peta OSM tiruan 1.000 m (40 segmen) diimpor (`IMPORT` → `MAPCONVERT -co axial` / `-co segment` → `AXIAL -xa n,3` / `SEGMENT -st tulip -stb 1024 -sic -srt metric`), lalu dibandingkan per garis lewat koordinat: 26/26 kolom axial dan 15/15 kolom segmen sama dengan hasil aplikasi (selisih relatif terbesar 1,1 × 10⁻⁶ pada *Angular Connectivity*, akibat pembulatan koordinat DXF ke 10⁻⁶).

## 2. Isi baris parameter

Contoh dari VGA denah galeri:

```
# SintaksRuang 1.11.0 (build 1a2b3c4d5e6f) · https://sintaksruang.iclass.id
# Peta: VGA (Visibility Graph Analysis)
# Sumber denah: Contoh – denah galeri; satuan meter
# VGA: grid 0,5 meter, 3.896 sel; ukuran global, lokal; radius n (dijalankan 2026-12-18T04:30:49Z)
# Rumus mengikuti depthmapX (Turner 2001, 2004; Hillier & Hanson 1984). Diekspor 2026-12-18T04:30:50Z.
Ref,x,y,Connectivity,Point First Moment,…
```

| Baris | Arti |
|---|---|
| versi + build | nomor build berubah setiap kali kode berubah; dengan nomor ini hasil bisa dilacak ke kode yang tepat |
| Peta | VGA, peta axial, atau peta segmen |
| Sumber denah | nama file DXF/GeoJSON (atau contoh), satuan; untuk OSM: titik pusat, lebar kotak, tanggal unduh, server |
| Pengaturan analisis | sama dengan tabel *Riwayat analisis* di laporan A4: grid, sel, radius, toleransi, choice, bin, stub, unlink, bobot, dsb. Step depth dan agen yang dijalankan sesudahnya ikut dicatat |
| Tampilan (PNG/SVG/scatter) | atribut yang diwarnai, skema warna, kelas (kontinu/interval sama/kuantil/Jenks), rentang |
| Rumus | rujukan dan waktu ekspor (UTC) |

Waktu ditulis dalam format ISO 8601 UTC (akhiran `Z`).

## 3. Membuka CSV berparameter

Baris `#` adalah baris komentar. Angkanya sama persis dengan CSV tanpa parameter.

- **Excel / LibreOffice:** baris `#` tampil di baris-baris teratas. Hapus barisnya, atau mulai tabel dari baris berjudul `Ref`.
- **Python (pandas):** `pd.read_csv('file.csv', comment='#', encoding='utf-8-sig')`
- **R:** `read.csv('file.csv', comment.char = '#', fileEncoding = 'UTF-8-BOM')`
- **QGIS** (*Delimited Text*): isi *Number of header lines to discard* dengan jumlah baris `#`, atau pakai ekspor *Tabel atribut saja*.
- **SintaksRuang** (impor tabel data, impor garis TXT/CSV): baris `#` dilewati otomatis.
- Program yang tidak bisa melewati komentar: pakai *Tabel atribut saja (CSV, tanpa baris parameter)*.

## 4. Catatan SVG

- Sel VGA yang bersebelahan dalam satu baris dan berwarna sama digabung menjadi satu persegi panjang. Jumlah luasnya tetap sama dengan jumlah sel (diuji otomatis).
- Garis axial/segmen digambar berurutan dari nilai terendah ke tertinggi (garis bernilai tinggi di atas), sama seperti di layar.
- Mode *Bandingkan* (dua peta berdampingan) dan label nilai tidak ikut di SVG. SVG selalu berisi atribut yang sedang tampil.
- Peta latar OSM tidak ikut di SVG (gambar ubin raster); pakai ekspor PNG bila peta latar dibutuhkan.

## 5. Cara mengutip

Contoh kalimat metode:

> Analisis visibility graph dilakukan dengan SintaksRuang 1.11.0 (build …; https://sintaksruang.iclass.id), yang menerapkan algoritma depthmapX (Turner 2001, 2004), dengan grid 0,5 m (3.896 sel) dan radius n. Integration [HH] dihitung menurut Hillier & Hanson (1984).

Salin angka versi, build, grid, dan radius dari baris parameter file ekspor Anda.

## 6. Validasi

Ekspor tidak mengubah hasil analisis.

- CSV *tabel saja* dari 1.11.0 identik byte demi byte dengan CSV 1.10.0 pada tiga data uji: VGA galeri grid 0,5 m, axial jaringan jalan n,3, dan segmen.
- Uji e2e *Ekspor untuk publikasi* (`dev/test/e2e_all.py`) memeriksa:
  - isi baris parameter;
  - data CSV berparameter = CSV tanpa parameter;
  - impor ulang CSV;
  - SVG valid, luas sel SVG = jumlah sel VGA, dan jumlah garis SVG = jumlah garis axial;
  - PNG dengan dan tanpa parameter;
  - R² di CSV scatter sama dengan hitung ulang (selisih < 10⁻⁶);
  - parameter berbahasa Inggris saat antarmuka EN.
- Uji mutasi membuktikan uji ini menangkap kesalahan: satu sel SVG hilang per 7 baris, dan R² digeser 0,1 %.
