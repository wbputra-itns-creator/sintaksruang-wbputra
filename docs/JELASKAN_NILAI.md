# Jelaskan nilai ini & Simpan otomatis (versi 1.18.0)

## 1. Jelaskan nilai ini

Fitur belajar: mahasiswa memilih **satu** elemen (sel VGA, garis axial, atau segmen), lalu aplikasi menunjukkan **dari mana angka di peta berasal**.

### Cara memakai
1. Jalankan analisis (VGA, axial, atau segmen).
2. Klik satu sel atau satu garis. Di panel *Terpilih* (kanan) klik **Jelaskan nilai ini**.
3. Panel penjelasan terbuka di kiri atas peta:
   - **Cincin kedalaman**: elemen yang dipilih = kedalaman 0. Tetangga langsung = 1, tetangga dari tetangga = 2, dst. Geser penggeser atau tekan ▶ untuk melihat cincin tumbuh selangkah demi selangkah. Elemen di luar langkah sekarang berwarna abu-abu.
   - **Tabel histogram**: berapa elemen ada di tiap kedalaman (n_d) dan sumbangannya ke total kedalaman (d × n_d).
   - **Hitungan langkah demi langkah**: k, TD, MD, RA, D_k, RRA, Integration [HH] untuk VGA/axial; NC, TD, Integration, NAIN, NACH untuk segmen.
   - **Cek**: angka hasil hitungan di panel dibandingkan dengan angka di peta. ✔ sama bila selisih relatif ≤ 1×10⁻⁹.
   - **Apa artinya?**: kalimat sederhana untuk mahasiswa pemula.
   - **Salin hitungan**: menyalin semua langkah ke clipboard (atau mengunduh .txt) untuk laporan praktikum.
4. Panel tertutup sendiri bila pilihan, peta, atau hasil analisis berubah. Tombol – mengecilkan panel.

### Rumus (dikutip juga di komentar `dev/src/app24_explain.js`)
- Hillier & Hanson (1984), *The Social Logic of Space*:
  - k = 1 + Σ n_d; TD = Σ d·n_d; MD = TD/(k−1)
  - RA = 2(MD−1)/(k−2)
  - D_k = 2{k[log₂((k+2)/3) − 1] + 1} / ((k−1)(k−2))
  - RRA = RA/D_k; Integration [HH] = 1/RRA
- Segmen (Hillier, Yang & Turner, 2012; Turner, 2007):
  - Integration = NC²/TD; NAIN = NC^1.2/(TD+2); NACH = log(CH+1)/log(TD+3)
  - Kedalaman sudut ditampilkan dalam pita 0,5 (1 pita ≈ belokan 90°).
- Radius: hanya elemen dengan kedalaman ≤ r yang dihitung, sama seperti analisis utama dan depthmapX.

### Cara kerja dan validasi
- Penelusuran kedalaman di panel adalah **jalur hitung kedua** (BFS terpisah untuk VGA dan axial; untuk segmen memakai penelusur sudut resmi aplikasi pada satu elemen), lalu dibandingkan dengan nilai yang sudah ada di peta.
- Karena analisis utama sudah divalidasi dengan depthmapXcli 0.8.0/0.10.0 (lihat `docs/VALIDASI_TAHAP_B.md`), tanda ✔ berarti penjelasan di panel konsisten dengan angka yang divalidasi.
- Uji otomatis (e2e *Jelaskan nilai ini + simpan otomatis*): 40 sel VGA (radius n) dan 20 sel VGA R3, semua garis axial contoh (radius n dan R3), semua 107 segmen contoh → semua ✔. Uji mutasi: nilai Integration [HH] axial dikali 1,001 → panel menandai ✘ (pemeriksaan benar-benar membandingkan).
- VGA besar: penelusuran memakai matriks visibilitas; aplikasi memperkirakan memori dulu dan meminta konfirmasi bila terlalu besar.

## 2. Simpan otomatis

- Setiap 20 detik aplikasi memeriksa apakah proyek berubah. Bila berubah, proyek (isi yang sama dengan *File → Simpan proyek*) disimpan di **IndexedDB browser ini**. Juga disimpan saat tab ditutup atau disembunyikan.
- Status tampil di bilah bawah (mis. "Tersimpan otomatis 10:42").
- Saat aplikasi dibuka lagi tanpa gambar, muncul tawaran **Lanjutkan pekerjaan terakhir?** → *Pulihkan* atau *Mulai baru*.
- Menu *File*: **Simpan otomatis (di browser ini)** untuk mematikan/menyalakan, dan **Pulihkan simpanan otomatis…**.
- Privasi: data **tidak dikirim ke server**. Hanya satu simpanan terakhir yang disimpan. Proyek > 200 MB tidak disimpan otomatis; pakai *Simpan proyek*.
- Simpan otomatis **bukan pengganti** file proyek: simpanan hilang bila data browser dihapus atau memakai komputer/browser lain.
