// Fungsi bersama build (Node) dan aplikasi: sidik teks & deteksi kalimat berbahasa Indonesia.
// Salinan yang sama ada di dev/src/app0_i18n.js — jaga keduanya identik.
function i18nHash(s) {
  let h1 = 0x811c9dc5, h2 = 0x01000193 ^ s.length;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822519) ^ (h2 >>> 13); }
  return ((h1 >>> 0).toString(36) + (h2 >>> 0).toString(36));
}
const ID_WORDS = new Set(('yang dan di ke dari untuk dengan tidak atau ini itu akan bisa pada garis peta klik pilih jalankan hasil analisis belum sudah data kolom sel segmen ruang dinding denah buka simpan tutup batal lanjut lewati berikutnya sebelumnya ' +
  'harus perlu dulu lagi juga hanya semua setiap tiap baris nilai warna kelas rentang tampilan pilihan terpilih langkah jalan kota bangunan sungai taman pejalan kaki agen sedang selesai gagal berhasil dibatalkan proses tunggu ' +
  'menghitung membuat mengisi menyimpan memuat dimuat disimpan diunduh unduh ekspor impor tambah tambahkan hapus ganti ubah atur peran layer gambar kotak lebar luas jarak radius kedalaman sudut belok ' +
  'lokasi titik pusat cari tempat koordinat lintang bujur server sibuk koneksi internet coba kembali beberapa menit area petak ukuran batas maks minimal maksimum minimum rata satuan meter ' +
  'aplikasi mahasiswa tahap panduan pemandu penjelasan contoh latihan model regresi variabel prediksi pengamatan gerbang hitungan per jam tabel laporan kesimpulan rumus metode validasi bahasa pembaruan versi terbaru ' +
  'ada tanpa saat setelah sebelum bila jika karena agar supaya sehingga namun tetapi oleh sebagai seperti lebih kurang paling sangat cukup banyak sedikit baru lama sama beda berbeda sesuai ' +
  'kiri kanan atas bawah tengah utara selatan timur barat dalam luar antara terhadap tentang menurut melalui sampai hingga sejak selama ketika maka pun lah kah tersebut adalah ialah merupakan ' +
  'dihitung dipakai digunakan dibuat dipilih diisi ditampilkan disembunyikan ditambahkan dihapus diubah diatur dijalankan diterapkan disarankan ditemukan terlalu masih sudah sedang belum pernah ' +
  'kosong penuh aktif nonaktif nyala mati otomatis manual cepat lambat besar kecil tinggi rendah panjang pendek kuat lemah sedang mudah sulit benar salah valid berkas file proyek ' +
  'nama kueri tebal atribut kontinu kuantil isi kecepatan pelepasan medan pandang toleransi sambungan tambahan sumbu keliling normalisasi integrasi berbobot skala kawasan arti kolom simp baku pengaturan waktu uji hubungan ' +
  'tafsiran observasi aktual statistik aman ringkasan estimasi kecocokan keterbatasan perangkat lunak bagian daya tarik transportasi guna lahan beri jelas ambil stasiun halte pasang letakkan berdampingan bandingkan kaitkan ' +
  'ketik properti graf visibilitas laju umur jumlah total isian sel grid kunci teks tombol menu bantuan tentang keluar masuk geser perbesar perkecil zoom sorot oranye lihat tampil sembunyi muncul hilang ' +
  'kosongkan batalkan ulangi muat ulang segarkan perbarui cetak kertas halaman judul penulis institusi studi lampiran pustaka daftar isi gambar tabel catatan peringatan galat kesalahan sukses info ' +
  'ya bukan belum lagi masih dulu nanti sekarang kemarin besok hari minggu bulan tahun detik jam menit kali kurang tambah bagi sekitar hampir paling terbaik buruk baik ' +
  'kanan kiri tepi sisi sudut ujung pangkal persimpangan simpul sisi persegi lingkaran poligon titik garis bidang ruang luas keliling ' +
  'warna skema legenda balik otomatis label perbandingan pembanding latar kecerahan peta latar satelit ' +
  'atribut rentang terpilih transformasi penjelasan maks hasil validasi waktu pengaturan selesai jalankan isi kolom tabel gambar analisis kesimpulan metode rumus nilai ukuran uji hubungan tafsiran tutup').split(/\s+/));
// kata tambahan (1.5.0): kalimat tooltip pendek yang sebelumnya lolos dari pendeteksi
for (const w of 'tekan kapan saja hasilnya merah jalur utama seberapa pandangan orang mirip manusia rumah sekolah galeri sakit jelajah buat butuh'.split(' ')) ID_WORDS.add(w);
const ID_MORPH = /^(meng|meny|mem|men|ber|ter|per|peng|pem|pen)[a-z]{4,}$|^[a-z]{3,}(kan|nya)$|^di[a-z]{3,}(kan|i)$/;
function looksIndonesian(t) {
  if (!t || t.length < 2) return false;
  if (!/[a-zA-Z]{2}/.test(t)) return false;
  if (/^[A-Z][a-zà-ÿ]+[.:…]?$/.test(t)) { const w = t.toLowerCase().replace(/[.:…]$/, ''); return ID_WORDS.has(w) || ID_MORPH.test(w); }
  if (/^[#.\[]|^\w+[-\w]*$|^[\w-]+:\s|^(https?:|data:|blob:)/.test(t) && !/\s/.test(t)) return false;
  if (/^[\s{}\d.,:;()\[\]=<>\/*+\-–—|'"`%#&!?]*$/.test(t)) return false;
  const words = t.toLowerCase().replace(/<[^>]*>/g, ' ').match(/[a-zà-ÿ]+/g) || [];
  let hit = 0; for (const w of words) if (ID_WORDS.has(w) || ID_MORPH.test(w)) hit++;
  return hit >= 1 && (hit >= 2 || words.length <= 4);
}
if (typeof module !== 'undefined') module.exports = { i18nHash, looksIndonesian, ID_WORDS };
