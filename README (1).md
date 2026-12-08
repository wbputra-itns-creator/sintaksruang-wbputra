# Bahasa antarmuka (ID / EN) — catatan pengembang

Bahasa utama SintaksRuang adalah **Bahasa Indonesia**. Semua teks ditulis dalam Bahasa Indonesia di kode sumber (`dev/src/`). Bahasa Inggris ditambahkan saat program berjalan oleh `dev/src/app0_i18n.js` dengan kamus yang disusun dari folder ini. Kode antarmuka tidak perlu diubah untuk menambah terjemahan.

## Cara kerja

- `tr(teks)` mengembalikan teks apa adanya bila bahasa ID. Bila EN, teks dicari di kamus:
  1. **teks persis**, dicari lewat sidik `i18nHash` (sama persis di `app0_i18n.js` dan `hash.js`);
  2. **templat**, misalnya `Gate G{0} dihapus.` → `Gate G{0} removed.`. Isian `{0}` ikut diterjemahkan bila ada di kamus;
  3. bila tidak ditemukan, teks ditampilkan dalam Bahasa Indonesia.
- Penerjemah dipasang pada `innerHTML`, `textContent`, `title`, `placeholder`, `insertAdjacentHTML`, dan teks kanvas. Akibatnya pesan, menu, dialog, tooltip, penjelasan (i), panduan, dan tur ikut diterjemahkan tanpa memanggil `tr()` satu per satu.
- Teks statis `index.html` disimpan aslinya saat aplikasi dibuka, sehingga saat kembali ke ID teks dipulihkan persis.
- Saat bahasa diganti, `i18nRerender()` menggambar ulang semua bagian dinamis.
- **Tidak diterjemahkan:** nama kolom hasil analisis (`Connectivity`, `NACH R800 metric`), nama kolom data pengguna, dan nama file. Laporan A4 memakai `RL('teks ID', 'teks EN')` sendiri dan tidak lewat kamus.

## File

| File | Isi |
|---|---|
| `extract.js` | mengumpulkan semua teks Indonesia dari `dev/src/*.js` dan `index.html` → `id_strings.json` (sidik → teks) dan `id_where.json` (lokasi di kode) |
| `hash.js` | `i18nHash` dan pendeteksi teks Indonesia |
| `en.tsv` | **kamus**: satu baris per teks, `sidik⇥English`, atau templat manual `=teks Indonesia {0}⇥English {0}`. `\n` = baris baru, `\t` = tab |
| `dict.js` | menyusun kamus untuk `build.js`; dengan `--todo`, menulis `todo_<file>.tsv` berisi teks yang belum punya terjemahan |

`todo_*.tsv` adalah file kerja sementara. File ini tidak perlu disimpan di repo.

## Menambah atau mengubah teks

1. Ubah teks Indonesia di `dev/src/` seperti biasa.
2. Kumpulkan ulang teks dan lihat yang belum diterjemahkan:
   ```bash
   npm install                    # sekali: acorn & acorn-walk untuk extract.js
   npm run i18n:extract           # = node dev/i18n/extract.js
   npm run i18n:todo              # = node dev/i18n/dict.js --todo → dev/i18n/todo_*.tsv
   ```
3. Salin baris dari `todo_*.tsv` ke `en.tsv`, lalu ganti teks Indonesia dengan terjemahannya (sidik di depan tetap).
   - Teks yang dirangkai dari beberapa potongan (`'Membuka ' + nama`) paling mudah ditangani dengan templat manual: `=Membuka {0}⇥Opening {0}`.
   - Pesan yang dirangkai dari kalimat-kalimat terpisah sebaiknya diterjemahkan per bagian di kode: `tr(kalimat1) + ' ' + tr(kalimat2)`.
   - Teks yang sama dalam kedua bahasa (istilah teknis, nama file) tidak perlu dimasukkan.
4. `npm run build`, lalu periksa.

## Memeriksa terjemahan

```bash
npm test                                                   # sidik sama & contoh terjemahan
LANG_UI=en python dev/test/e2e_all.py http://127.0.0.1:8770/index.html 1
#   → /tmp/i18n_miss.txt (teks yang tidak ditemukan di kamus)
#   → /tmp/i18n_miss_dom.txt (teks yang tampil di layar saat EN)
python dev/test/e2e_all.py http://127.0.0.1:8770/index.html 1 Bahasa
#   → ganti bahasa bolak-balik; teks ID harus kembali persis
```

Pada mode `LANG_UI=en`, beberapa skenario uji yang memeriksa kata-kata Indonesia di pesan memang gagal. Yang perlu diperhatikan adalah daftar teks tanpa terjemahan.
