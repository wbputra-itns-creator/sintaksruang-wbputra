/* riset_config.js — alamat Google Form untuk Bantuan → Kuesioner & tes penelitian.
 *
 * File ini dimuat terpisah dari index.html, jadi bisa diganti tanpa build.
 * Isinya dibuat otomatis oleh script Google Apps Script
 * docs/riset/SintaksRuang_Formulir.gs (sheet "Tautan", sel A7). Salin seluruh
 * isi sel itu ke sini, lalu upload ke GitHub. Contoh bentuknya:
 *
 * window.SR_RISET = {
 *   "pre":  { "url": "https://docs.google.com/forms/d/e/…/viewform", "kode": "entry.111", "kelas": "entry.112", "versi": "entry.113" },
 *   "post": { "url": "https://docs.google.com/forms/d/e/…/viewform", "kode": "entry.211", "kelas": "entry.212", "versi": "entry.213" },
 *   "sus":  { "url": "https://docs.google.com/forms/d/e/…/viewform", "kode": "entry.311", "kelas": "entry.312", "versi": "entry.313", "log": "entry.314" }
 * };
 *
 * null = formulir belum diatur (tombol di aplikasi nonaktif dan ada penjelasannya).
 */
window.SR_RISET = null;
