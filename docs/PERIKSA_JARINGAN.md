# Periksa & rapikan jaringan garis (sejak 1.11.0)

Analisis axial dan segmen hanya benar bila **gambarnya** benar. Garis yang berhenti 1 m sebelum jalan lain, jalan yang tergambar dua kali, atau jalan layang yang dianggap simpang membuat nilai Integration, Choice, NAIN, dan NACH salah, walaupun rumusnya benar. depthmapX tidak memeriksa hal ini; hasilnya bergantung pada keterampilan pengguna. SintaksRuang memeriksa topologi garis **sebelum** analisis, bisa merapikannya, dan melaporkan apakah data sudah siap.

## Cara pakai

1. Buka denah DXF, contoh *Jaringan jalan*, atau *Sisipkan peta OSM*. Pastikan layer garis berperan **Axial / As jalan**.
2. Klik **🔍 Periksa jaringan** di panel 3 (Axial) atau 4 (Segmen), atau *Alat → Periksa & rapikan jaringan garis…*. Panel muncul di kanan; peta tetap terlihat.
   Bila panel menutupi alat yang Anda perlukan (sejak 1.25.0): **▾** melipat panel sehingga hanya kepalanya yang tampil (penanda di peta tetap ada); **⇆** memindahkan panel ke sisi kiri/kanan layar; **seret kepala panel** untuk menggesernya ke mana saja; **klik ganda kepala panel** untuk mengembalikannya ke posisi semula. Sisi dan lipatan diingat di perangkat.
3. Baca **status**: ✔ *Siap*, ⚠ *Siap dengan catatan*, atau ✖ *Belum siap*, beserta alasannya.
4. Klik baris temuan untuk melihat lokasinya di peta. Hilangkan centang bila temuan itu memang disengaja (mis. jalan buntu yang memang berhenti dekat jalan lain).
5. Di **Rapikan otomatis**, pilih perbaikan, klik **👁 Pratinjau** (garis hijau = hasil), lalu **✔ Terapkan**.
6. Jalankan analisis. **Ctrl+Z** (atau *↶ Batalkan perapian*) mengembalikan layer asli.

Hasil perapian disimpan sebagai layer baru `… (rapi)`. Layer asli **tidak dihapus**: perannya menjadi *Abaikan* dan disembunyikan.

## Model sambungan

Pilih model yang sama dengan analisis yang akan dijalankan (aplikasi memilihkan otomatis):

| Model | Tersambung bila | Dipakai oleh |
|---|---|---|
| **Axial** | dua garis bersilangan atau bersentuhan di mana saja (jarak ≤ toleransi sambungan) | analisis axial; segmen dari garis axial |
| **As jalan** | ujung garis berimpit di titik simpul yang sama | segmen "As jalan" (data GIS/OSM) |

Rujukan: Hillier & Hanson (1984) untuk peta axial; Turner (2007) *From axial to road-centre lines* untuk model as jalan. Pada data OpenStreetMap, jalan yang bersilangan tanpa titik (node) bersama memang tidak tersambung (jalan layang, terowongan), atau salah gambar.

## Yang diperiksa

| Temuan | Arti | Perbaikan otomatis |
|---|---|---|
| **Celah** | ujung garis tidak menyentuh apa pun, tetapi berjarak ≤ *jarak cari celah* dari garis lain yang jauh lewat jaringan | garis diperpanjang searah sampai mengenai garis lain; bila tidak mengenai, ujung dipindah ke titik terdekat. Bila ada ujung garis lain dalam ¼ jarak cari dari titik sasaran, ujung itu yang dipakai (tidak membuat potongan mini) |
| Celah *kebablasan* (as jalan) | garis melewati jalan lain sedikit lalu berhenti, tanpa simpul | dipangkas di titik potong, lalu diberi simpul |
| Celah *menempel* (as jalan) | ujung tepat di tengah garis lain tanpa simpul | garis lain dipotong di titik itu |
| **Persilangan tanpa titik sambung** (as jalan) | dua jalan **selevel** bersilangan tanpa simpul | keduanya dipotong di titik silang |
| **Jembatan/terowongan** (axial) | jalan berlevel lain (layer `…_JEMBATAN` / `…_TEROWONGAN`) bersilangan dengan jalan di bawahnya | unlink otomatis |
| **Garis ganda** | garis yang seluruhnya menumpuk di atas garis lain yang segaris | garis yang lebih pendek dihapus |
| **Tumpang tindih** | dua garis segaris sebagian menumpuk | garis pendek dipangkas sampai ujung garis panjang |
| **Garis ≈ 0** | panjang ≤ toleransi | dihapus |
| **Kelompok terpisah** | bagian jaringan yang tidak tersambung sama sekali | pilihan Anda: biarkan, sambungkan bila celah ≤ jarak cari (garis baru di layer `SAMBUNGAN (rapi)`), atau hapus selain kelompok utama. Klik kelompok di daftar → garisnya **berpendar oranye** terus-menerus tanpa mengubah tampilan peta (perbesar sendiri untuk memeriksa); klik lagi = matikan; klik ganda = perbesar ke kelompok |

Bukan temuan:

- **Ujung buntu yang jauh dari garis lain**: jalan buntu asli. Dihitung saja; yang berada di batas kotak unduhan OSM dicatat sebagai *efek tepi*.
- **Kait pendek**: ujung yang dekat garis lain, tetapi garis itu sudah tercapai lewat jaringan dalam ≤ 3 × jarak cari (tikungan, putaran balik).

Pemeriksaan "celah" sama dengan pemeriksaan *Way end node near other way* pada validator JOSM (OpenStreetMap).

## Status kesiapan

| Status | Syarat |
|---|---|
| ✔ **Siap dianalisis** | tidak ada temuan dan hanya satu kelompok |
| ⚠ **Siap, dengan catatan** | hanya kelompok kecil (< 5% panjang garis), atau data as jalan dianalisis dengan model axial (> 20% sambungan berupa titik semu) |
| ✖ **Belum siap** | ada temuan gambar, atau ≥ 5% panjang garis berada di luar kelompok utama |

## Jarak cari celah

- **OSM**: 5 m. Ketelitian posisi OSM umumnya beberapa meter.
- **Denah CAD**: 2% dari panjang median garis (contoh *Jaringan jalan*: 2 m).
- Terlalu besar → jalan buntu asli ikut disambung. Terlalu kecil → celah lolos. Ubah di panel, lalu klik *Periksa*.

## Data OSM: as jalan, bukan garis axial

Jalan OSM adalah garis tengah jalan. Setiap belokan kecil menjadi garis tersendiri, sehingga jalan berkelok menjadi puluhan "garis axial" pendek. Integration axial dari data ini **tidak setara** dengan peta axial (garis pandang terpanjang) dan tidak bisa dibandingkan langsung dengan peta axial depthmapX. Untuk data OSM:

- pakai **analisis segmen** dengan sumber *As jalan* (diatur otomatis setelah sisip OSM); atau
- bila tetap memakai axial, centang **Gabungkan potongan segaris** di panel perapian (Douglas–Peucker, simpangan maks. 1 m), lalu sebutkan langkah ini di metode penelitian.

Jalan penghubung antar kampung sering berupa `track`/`path` (kategori *Jalur pejalan kaki & sepeda*). Bila tidak ikut diunduh, kampung tampak sebagai kelompok terpisah. Itu bukan salah gambar: unduh kategori tersebut, atau perluas kotak area.

## Pilih garis yang tersambung (sejak 1.25.0)

Dengan alat **Pilih (V)** di tab Denah, klik satu garis Axial / As jalan. Pilihan kecil akan muncul:

- **Garis ini saja**: hanya garis yang diklik yang dipilih, seperti sebelumnya.
- **Semua yang tersambung**: semua garis yang tersambung dengan garis itu dipilih, sehingga terlihat sampai mana garis tersebut terhubung.

Panel **Terpilih** lalu menampilkan beberapa hal:

- jumlah garis dan panjang kelompok;
- apakah kelompok ini kelompok utama atau **terpisah** dari kelompok utama;
- tombol **Hapus kelompok ini**;
- tombol **Sambungkan ke kelompok utama**. Tombol ini menambah satu garis lurus pada celah terpendek. Celah itu digambar putus-putus oranye di peta sebelum Anda memutuskan. Pada model As jalan, garis sasaran juga dipecah di titik sambung.

"Tersambung" dihitung dengan aturan yang sama dengan pemeriksaan jaringan. Pilih aturan *Axial* (bersilangan/bersentuhan) atau *As jalan* (hanya di titik simpul) di panel Terpilih.

Aplikasi tidak menebak sambungan yang jauh, jadi keputusan tetap di tangan pengguna. Periksa di citra satelit atau di lapangan bila ragu. Ctrl+Z membatalkan.

Pilihan kecil bisa dimatikan lewat kotak "jangan tampilkan lagi". Tombolnya tetap ada di panel Terpilih.

## Gabungkan potongan segaris: simpangan per kelas jalan (sejak 1.23.0)

Data OSM memotong jalan berkelok menjadi banyak garis pendek. Titik tempat dua potongan bertemu tanpa jalan lain disebut **titik semu**. Pada analisis axial setiap potongan menjadi satu garis axial, sehingga satu jalan berkelok bisa menambah banyak langkah kedalaman. Centang **Gabungkan potongan segaris** untuk meluruskannya (penyederhanaan Douglas–Peucker, `Geo.mergeChains`).

**Simpangan maks.** = seberapa jauh garis lurus hasil gabungan boleh menyimpang dari as jalan asli. Aturan praktis: **± setengah lebar jalan**, supaya garis lurus tetap berada di dalam badan jalan (garis pandang yang tidak menembus bangunan). Contoh: jalan 12 m → 6 m.

| Kelas jalan (layer) | Tag OSM `highway` | Lebar tipikal* | Simpangan bawaan* |
|---|---|---|---|
| Jalan arteri (`OSM_JALAN_UTAMA`) | motorway, trunk, primary | ± 10–14 m | 6 m |
| Jalan kolektor (`OSM_JALAN_KOLEKTOR`) | secondary | ± 8–10 m | 5 m |
| Jalan lokal (`OSM_JALAN_LOKAL`) | tertiary | ± 7–8 m | 4 m |
| Jalan lingkungan (`OSM_JALAN_LINGKUNGAN`) | residential, unclassified, living_street, road | ± 5–7 m | 3 m |
| Jalan servis / akses (`OSM_JALAN_SERVIS`) | service | ± 3–5 m | 2 m |
| Jalur pejalan kaki, sepeda & gang (`OSM_JALUR_PEJALAN`) | footway, path, pedestrian, steps, cycleway, track, corridor | ± 1,5–3 m | 1 m |
| Garis tambahan: Gang / Jalan setapak / Jalan lingkungan / Jalan kendaraan | — | 1,5–3 / 1–2 / 5–7 / 7–8 m | 1 / 1 / 3 / 4 m |
| Garis tanpa kelas (denah CAD, layer lain) | — | — | kotak "simpangan maks." (3 m untuk OSM/bergeoreferensi model axial, 1 untuk lainnya) |

\* **Perkiraan aplikasi, bukan data OSM.** Tag `highway` menyatakan fungsi jalan, bukan lebarnya, dan padanan dengan fungsi jalan Indonesia juga perkiraan. Angka simpangan bisa diubah di tabel panel (disimpan di perangkat). Bila jalan punya tag OSM `width` (meter), **setengah lebar terukur** itu yang dipakai. Bila satu rantai potongan mencakup dua kelas, dipakai simpangan terkecil.

Di peta: **titik oranye** = titik semu yang bisa digabung (saran) dan akan hilang. **Belokan nyata** (lebih besar dari simpangan) tetap menjadi batas garis tetapi **tidak ditandai** secara bawaan, karena garisnya tetap tersambung. Centang **Tampilkan juga belokan nyata** untuk melihatnya sebagai lingkaran abu-abu kecil (pilihan ini disimpan di peramban). Pada pratinjau, garis asli yang diganti digambar **oranye putus-putus** di bawah garis hijau hasil.

**Sisa titik semu setelah digabung itu wajar.** Belokan yang lebih besar dari simpangan memang menghalangi pandangan, jadi setiap potongannya tetap satu garis axial dan tetap tersambung ujung ke ujung ke garis sebelahnya. Keterhubungan jalan tidak hilang. Bila **Terapkan** diklik sebelum *Gabungkan potongan segaris* dicentang padahal masih ada titik oranye, aplikasi menawarkan **Centang & gabungkan** lewat dialog. Karena itu, setelah **Terapkan perbaikan** pesan "Tidak ada yang perlu dirapikan" bisa muncul walau masih ada titik semu: sisanya adalah belokan yang tersambung, bukan celah. "Pilih yang tersambung" akan menyatakan semua garis itu tersambung. Tabel per kelas memperlihatkan bahwa semua layer diperlakukan dengan aturan yang sama.

Nilai simpangan yang dipakai (per kelas) dan pernyataan bahwa nilainya asumsi tercatat di bab **Kesiapan data jaringan** pada laporan, sehingga bisa dikutip di metode penelitian.

## Pemeriksaan otomatis sebelum analisis

Saat *Jalankan analisis axial/segmen*, aplikasi memeriksa dengan model analisis itu. Bila **belum siap**, muncul dialog:

- **Periksa & rapikan**: membuka panel;
- **Tetap jalankan**: analisis berjalan; keputusan dicatat di laporan. Untuk data yang sama aplikasi tidak bertanya lagi;
- **Batal**.

Centang *Jangan periksa otomatis lagi di perangkat ini* untuk mematikannya; tombol *Periksa jaringan* tetap ada.

## Laporan

Bab **Kesiapan data jaringan** (setelah *Pendahuluan dan data*) memuat:

- model, jarak cari celah, dan toleransi;
- tabel *sebelum dirapikan* vs *data saat ini*: garis, kelompok, porsi panjang di luar kelompok utama, setiap jenis temuan, ujung buntu, status;
- daftar perubahan dan cara celah ditutup;
- catatan bila analisis tetap dijalankan pada data yang belum siap;
- **verifikasi ulang**: jumlah kelompok dan ujung bebas dihitung ulang oleh validator brute force (`Val.netTopo`, semua pasangan garis tanpa indeks, ≤ 4.000 garis). Hasilnya harus sama persis.

Riwayat (*Lampiran C*) mencatat setiap *Periksa jaringan* dan *Rapikan jaringan* beserta pengaturannya.

## Validasi

1. **Uji otomatis** `node dev/test/netcheck.test.js`. Jaringan uji berisi masalah yang sudah diketahui: undershoot 3 m, ujung di tengah garis, kebablasan 1,5 m, persilangan, jembatan, garis ganda, garis ≈ 0, pulau, dan kait pendek yang **bukan** celah. Semua harus ditemukan tanpa salah tandai, dan setelah dirapikan tidak ada temuan tersisa. Perapian kedua tidak boleh mengubah apa pun. Pada 400 garis acak, jumlah kelompok dan ujung bebas harus sama dengan validator brute force.
2. **Bandingkan dengan depthmapX.** Setelah dirapikan, ekspor *File → Ekspor → Garis denah, axial & peta segmen (DXF)*. Di depthmapX impor hanya layer `… (rapi)` (dan `SAMBUNGAN (rapi)` bila ada) sebagai peta axial/as jalan, lalu jalankan analisis yang sama. Unlink jembatan perlu dibuat ulang di depthmapX (*Unlink*), karena DXF tidak menyimpan unlink. *Connectivity* per garis harus **sama persis** (0 selisih). Integration/NAIN/NACH mengikuti toleransi di `docs/KESESUAIAN_DEPTHMAPX.md`: identik untuk axial; ≤ 0,01% untuk segmen metrik/tulip.
3. **Periksa sendiri.** Klik setiap temuan dan lihat di peta. Untuk data OSM, bandingkan dengan citra satelit (mis. peta latar) sebelum menerapkan perbaikan.

## Batasan

- Celah yang lebih jauh dari jarak cari tidak ditutup otomatis.
- Level jembatan/terowongan hanya dikenali dari layer OSM `…_JEMBATAN` / `…_TEROWONGAN`, atau dari nama layer DXF yang memuat *JEMBATAN/BRIDGE/LAYANG/FLYOVER* atau *TEROWONGAN/TUNNEL/UNDERPASS*.
- Garis yang hampir segaris dengan selisih sudut > 0,57° tidak dianggap ganda.
- Peta lebih dari 60.000 garis tidak diperiksa otomatis sebelum analisis; tombol *Periksa jaringan* tetap bisa dipakai.
