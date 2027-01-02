/* =====================================================================
 * bagian 0: BAHASA ANTARMUKA (ID / EN)
 * Bahasa utama aplikasi adalah Bahasa Indonesia. Bila pengguna memilih EN,
 * semua teks antarmuka diterjemahkan saat ditampilkan:
 *  - teks statis halaman (diterjemahkan langsung, aslinya disimpan untuk kembali ke ID);
 *  - teks dinamis lewat innerHTML / textContent / title / placeholder / teks kanvas;
 *  - pesan (toast), dialog, status, menu, tooltip, penjelasan (i), panduan, tur, tahap UPM.
 * Kamus: I18N_DATA (dibuat dev/build.js dari dev/i18n/en.tsv).
 *  x = { sidik(teks Indonesia) : teks Inggris }, r = [[templat Indonesia {0}…, templat Inggris {0}…], …]
 * ===================================================================== */
let LANG = 'id';
try { if (localStorage.getItem('sr_lang') === 'en') LANG = 'en'; } catch (e) { /* tanpa localStorage */ }
const LOC = () => (LANG === 'en' ? 'en-GB' : 'id-ID');
const I18N = { exact: new Map(), byPrefix: new Map(), anyRules: [], miss: null, orig: [], depth: 0 };
/* sidik teks — sama persis dengan dev/i18n/hash.js */
function i18nHash(s) {
  let h1 = 0x811c9dc5, h2 = 0x01000193 ^ s.length;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822519) ^ (h2 >>> 13); }
  return ((h1 >>> 0).toString(36) + (h2 >>> 0).toString(36));
}
function i18nLoad(D) {
  if (!D) return;
  for (const k in D.x) I18N.exact.set(k, D.x[k]);
  for (const [id, en] of D.r || []) {
    const parts = id.split(/\{(\d+)\}/);   // [teks, nomor, teks, nomor, …]
    let src = '^', order = [];
    for (let i = 0; i < parts.length; i++) {
      if (i % 2 === 0) src += parts[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
      else { src += '([\\s\\S]*?)'; order.push(+parts[i]); }
    }
    const rule = { re: new RegExp(src + '$'), en, order, n: id.length };
    const head = parts[0];
    if (head.length >= 4) { const k = head.slice(0, 4); if (!I18N.byPrefix.has(k)) I18N.byPrefix.set(k, []); I18N.byPrefix.get(k).push(rule); }
    else I18N.anyRules.push(rule);
  }
  // templat terpanjang dicoba dulu (lebih spesifik)
  for (const L of I18N.byPrefix.values()) L.sort((a, b) => b.n - a.n);
  I18N.anyRules.sort((a, b) => b.n - a.n);
}
const I18N_ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
const i18nDecode = s => s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, m => I18N_ENT[m]);
const i18nEncode = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
function trCore(core) {
  let v = I18N.exact.get(i18nHash(core));
  if (v !== undefined) return v;
  const norm = core.replace(/\s+/g, ' ');
  if (norm !== core) { v = I18N.exact.get(i18nHash(norm)); if (v !== undefined) return v; }
  if (I18N.depth > 6) return undefined;
  const cands = I18N.byPrefix.get(core.slice(0, 4));
  for (const list of [cands, I18N.anyRules]) {
    if (!list) continue;
    for (const r of list) {
      const m = r.re.exec(core);
      if (!m) continue;
      I18N.depth++;
      try {
        const caps = [];
        r.order.forEach((num, i) => { caps[num] = m[i + 1]; });
        return r.en.replace(/\{(\d+)\}/g, (_, i) => { const c = caps[+i] || ''; return /</.test(c) ? trHTML(c) : tr(c); });
      } finally { I18N.depth--; }
    }
  }
  return undefined;
}
/* terjemahkan satu teks (dipertahankan apa adanya bila bahasa ID atau tidak ada di kamus) */
function tr(s) { return LANG === 'en' ? trEN(s) : s; }
function trEN(s) {
  if (typeof s !== 'string' || !s || !/[a-zA-Z]{2}/.test(s) || s.length > 30000) return s;
  const core = s.trim();
  let v = trCore(core);
  if (v === undefined && /&(amp|lt|gt|quot|#39|nbsp);/.test(core)) { const d = trCore(i18nDecode(core)); if (d !== undefined) v = i18nEncode(d); }
  if (v === undefined) { if (I18N.miss && /[a-z]{3}/.test(core)) I18N.miss.add(core); return s; }
  const lead = s.slice(0, s.length - s.trimStart().length), trail = s.slice(s.trimEnd().length);
  return lead + v + trail;
}
const I18N_ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
function trNodeTree(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const list = []; for (let n = w.nextNode(); n; n = w.nextNode()) list.push(n);
  for (const n of list) { const t = n.nodeValue; if (/[a-zA-Z]{2}/.test(t)) { const v = tr(t); if (v !== t) n.nodeValue = v; } }
  if (root.querySelectorAll) for (const el of root.querySelectorAll('[title],[placeholder],[aria-label],[alt]')) for (const a of I18N_ATTRS) { const v = el.getAttribute(a); if (v) { const t = tr(v); if (t !== v) el.setAttribute(a, t); } }
}
/* terjemahkan potongan HTML: utuh bila ada di kamus, kalau tidak per teks */
function trHTML(html) {
  if (LANG !== 'en' || typeof html !== 'string' || !/[a-zA-Z]{2}/.test(html)) return html;
  const whole = html.length < 20000 ? tr(html) : html;
  if (whole !== html) return whole;
  if (!/</.test(html)) return html;
  const t = document.createElement('template');
  I18N.raw = true; try { t.innerHTML = html; } finally { I18N.raw = false; }
  trNodeTree(t.content);
  const d = document.createElement('div'); d.appendChild(t.content);
  I18N.raw = true; try { return d.innerHTML; } finally { I18N.raw = false; }
}
/* teks statis halaman: simpan aslinya, lalu tampilkan sesuai bahasa */
function i18nCapture(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.parentNode && /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentNode.nodeName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  for (let n = w.nextNode(); n; n = w.nextNode()) if (/[a-zA-Z]{2}/.test(n.nodeValue)) I18N.orig.push({ n, v: n.nodeValue });
  for (const el of root.querySelectorAll('[title],[placeholder],[aria-label],[alt],[data-tip]')) for (const a of I18N_ATTRS) { const v = el.getAttribute(a); if (v && /[a-zA-Z]{2}/.test(v)) I18N.orig.push({ el, a, v }); }
}
/* teks yang dipindah ke simpul baru (mis. label + tombol (i)) tetap ikut berganti bahasa */
function i18nAdopt(newNode, oldNode) {
  const rec = I18N.orig.find(r => r.n === oldNode);
  if (rec) I18N.orig.push({ n: newNode, v: rec.v.trim() });
}
function i18nApplyStatic() {
  for (const r of I18N.orig) {
    if (r.n) {
      const full = LANG === 'en' ? tr(r.v) : r.v;
      const nx = r.n.nextSibling;
      if (nx && nx.nodeType === 1 && nx.classList.contains('ibglue') && nx.firstChild && nx.firstChild.nodeType === 3) {
        const m = full.match(/^([\s\S]*?)(\S+)(\s*)$/);
        r.n.nodeValue = m ? m[1] : full; nx.firstChild.nodeValue = m ? m[2] : '';
      } else r.n.nodeValue = full;
    } else if (r.el.hasAttribute(r.a)) r.el.setAttribute(r.a, LANG === 'en' ? tr(r.v) : r.v);   // atribut yang sudah dilepas (mis. title → tooltip) jangan dipasang lagi
  }
}
/* tempel penerjemah ke DOM & kanvas (hanya bekerja saat bahasa EN) */
function i18nPatch() {
  const wrapSet = (proto, prop, fn) => {
    const d = Object.getOwnPropertyDescriptor(proto, prop); if (!d || !d.set) return;
    Object.defineProperty(proto, prop, { configurable: true, enumerable: d.enumerable, get: d.get, set(v) { d.set.call(this, LANG === 'en' && !I18N.raw && typeof v === 'string' ? fn.call(this, v) : v); } });
  };
  wrapSet(Element.prototype, 'innerHTML', function (v) { return this.closest && this.closest('.notr') ? v : trHTML(v); });
  wrapSet(Node.prototype, 'textContent', function (v) { return this.nodeType === 1 && !/^(SCRIPT|STYLE|TEXTAREA)$/.test(this.nodeName) && !(this.closest && this.closest('.notr')) ? tr(v) : v; });
  wrapSet(HTMLElement.prototype, 'title', v => tr(v));
  wrapSet(HTMLInputElement.prototype, 'placeholder', v => tr(v));
  const iah = Element.prototype.insertAdjacentHTML;
  Element.prototype.insertAdjacentHTML = function (pos, html) { return iah.call(this, pos, LANG === 'en' && !I18N.raw ? trHTML(html) : html); };
  const C = CanvasRenderingContext2D.prototype, ft = C.fillText, mt = C.measureText;
  const cv = t => (LANG === 'en' && typeof t === 'string' && /[a-zA-Z]{3}/.test(t) ? tr(t) : t);
  C.fillText = function (t, ...a) { return ft.call(this, cv(t), ...a); };
  C.measureText = function (t) { return mt.call(this, cv(t)); };
}
/* ganti bahasa saat aplikasi berjalan */
function i18nSet(lang) {
  lang = lang === 'en' ? 'en' : 'id';
  if (lang === LANG) return;
  LANG = lang;
  try { localStorage.setItem('sr_lang', lang); } catch (e) { /* abaikan */ }
  document.documentElement.lang = lang;
  i18nApplyStatic();
  i18nRerender();
  i18nSyncSwitch();
  status(lang === 'en' ? 'Interface language: English.' : 'Bahasa antarmuka: Bahasa Indonesia.');
}
function i18nSyncSwitch() {
  // semua pengalih bahasa: bilah atas aplikasi + halaman depan (app38)
  for (const b of document.querySelectorAll('.langsw button')) { const on = b.dataset.lang === LANG; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
}
/* gambar ulang semua bagian dinamis dalam bahasa baru */
function i18nRerender() {
  if (typeof PATH !== 'undefined' && PATH.syncDesc) PATH.syncDesc();
  const call = (name, ...a) => { try { const f = window[name]; if (typeof f === 'function') f(...a); } catch (e) { console.warn('i18n', name, e); } };
  try { if (typeof Menu !== 'undefined') Menu.init(); } catch (e) { console.warn(e); }
  call('refreshAll'); call('syncCoresLabel'); call('iaSpeedOptions'); call('iaUI'); call('goalRender', true); call('goalGridRender'); call('upmRender'); call('drawLegend'); call('drawScatter'); call('refreshScatterSelects');
  if (typeof COACH !== 'undefined') { COACH.sig = ''; call('coachApply'); }
  call('infoHide');
  // teks yang dibuat sekali saat mulai: petunjuk alat di bawah peta dan nama skema warna
  try { if (typeof HINTS !== 'undefined') $('#hint').textContent = HINTS[S.tool] || ''; } catch (e) { console.warn(e); }
  try { for (const o of document.querySelectorAll('#schemeSel option')) if (Geo.SCHEMES[o.value]) o.textContent = Geo.SCHEMES[o.value].name; } catch (e) { console.warn(e); }
  if (typeof jgRerender === 'function') call('jgRerender');
  call('bdUI'); call('bdRender', true); call('ppRender');
  call('asPill'); // status simpan otomatis di bilah bawah (app25)
  call('lpRender'); // halaman depan: kartu analisis, angka, versi (app38)
  const open = id => { const e = document.getElementById(id); return e && !e.hidden; };
  if (open('helpModal') && typeof HELP_CUR !== 'undefined') call('showHelp', HELP_CUR);
  if (open('modelModal')) { if (typeof MD !== 'undefined' && MD.last) call('modelShow', MD.last); call('modelRenderXs'); call('modelRenderSaved'); }
  if (open('tableModal')) call('tableRender');
  if (open('osmModal')) call('osmUpdateInfo');
  if (open('netPanel')) call('netRender');
  if (open('p3Modal')) call('p3Render');
  if (open('updBox')) call('updShow');
  if (typeof conclSig !== 'undefined') { conclSig = ''; call('conclRefresh'); }
}
function i18nInit() {
  try { if (typeof I18N_DATA !== 'undefined') i18nLoad(I18N_DATA); } catch (e) { console.warn('kamus EN gagal dimuat', e); }
  document.documentElement.lang = LANG;
  i18nCapture(document.body);
  i18nPatch();
  if (LANG === 'en') i18nApplyStatic();
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.langsw button'); if (b && b.dataset.lang) i18nSet(b.dataset.lang); });
  i18nSyncSwitch();
}
i18nInit();
