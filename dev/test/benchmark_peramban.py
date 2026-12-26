"""Uji mode benchmark di peramban sungguhan (Chrome, Edge, Firefox).
    pip install playwright selenium
    python dev/test/serve.py 8772 1 public &
    python dev/test/benchmark_peramban.py firefox http://127.0.0.1:8772/index.html [lokasi_peramban] [lokasi_driver]
Memeriksa: semua jenis analisis selesai, jumlah tahap = total, kolom CSV lengkap, hasil pengguna tidak berubah,
memori terisi hanya bila didukung, dan sidik hasil (untuk dibandingkan antarperamban)."""
import sys, time
name, url = sys.argv[1], sys.argv[2]
binary = sys.argv[3] if len(sys.argv) > 3 else None
driver = sys.argv[4] if len(sys.argv) > 4 else None

class Firefox:      # Selenium + geckodriver (Firefox resmi, bukan versi khusus Playwright)
    def __init__(self):
        from selenium import webdriver
        o = webdriver.FirefoxOptions(); o.add_argument('-headless')
        if binary: o.binary_location = binary
        self.d = webdriver.Firefox(options=o, service=webdriver.FirefoxService(executable_path=driver) if driver else None)
    def get(self, u): self.d.get(u)
    def js(self, x): return self.d.execute_script('return ' + x)
    def add(self, code): self.d.execute_script("const s = document.createElement('script'); s.textContent = arguments[0]; document.head.append(s);", code)
    def quit(self): self.d.quit()
class Chromium:     # Chrome / Edge lewat Playwright
    def __init__(self):
        from playwright.sync_api import sync_playwright
        self.p = sync_playwright().start(); self.b = self.p.chromium.launch(executable_path=binary, channel=None if binary else {'chrome': 'chrome', 'edge': 'msedge'}[name], args=['--no-sandbox'] if sys.platform == 'linux' else [])
        self.g = self.b.new_page(viewport={'width': 1400, 'height': 850})
    def get(self, u): self.g.goto(u)
    def js(self, x): return self.g.evaluate(x)
    def add(self, code): self.g.add_script_tag(content=code)
    def quit(self): self.b.close(); self.p.stop()
D = Firefox() if name == 'firefox' else Chromium()
bad = []
def ck(c, m):
    if not c: bad.append(m)
try:
    D.get(url)
    D.js("(localStorage.setItem('sr_autosave','off'), localStorage.setItem('sr_netguard','off'), 1)"); D.get(url)
    JS = """{ const done = x => { window.__out = x; }; (async () => {
      const errs = []; window.addEventListener('error', e => errs.push(String(e.message)));
      const H = M => M ? [...M.attrs].map(([n, a]) => { const u = new Uint32Array(Float64Array.from(a, v => +v.toPrecision(9)).buffer); let h = 5381; for (const x of u) h = (Math.imul(h, 33) ^ x) >>> 0; return n + ':' + h.toString(16); }).join('|') : '';
      const out = { ua: navigator.userAgent, dev: ALOG.device(), iso: self.crossOriginIsolated, workers: Pool.size, hash: {}, rows: [], errs, memApi: typeof performance.measureUserAgentSpecificMemory };
      BN.rows = []; BN.cfg.touched = true; BN.cfg.reps = 2; BN.cfg.mem = false; const o = BN.row;
      BN.row = function (k, c, i, r) { const M = k === 'axial' || k === 'step_depth' && c.step.map === 'axial' ? S.axial : k === 'segmen' || c.step.map === 'seg' && k === 'step_depth' ? S.seg : S.vga; out.hash[k + (k === 'step_depth' ? ' ' + BN.cfg.step : '')] = H(M); return o.call(this, k, c, i, r); };
      const x = await (await fetch('contoh/jaringan-jalan-axial.dxf')).text(); await openFile(new File([x], 'jalan.dxf'));
      BN.cfg.kinds = ['axial', 'segmen', 'step_depth']; BN.cfg.step = 'seg:angular'; BN.open(); await BN.run(); BN.close();
      BN.cfg.kinds = ['step_depth']; BN.cfg.step = 'axial:topological'; BN.cfg.reps = 1; await BN.run();
      resetAll(); await loadSample('gallery'); changeGrid(1); fillAt(20, 12, true); $('#vgaIso').checked = true;
      BN.cfg.kinds = ['vga', 'step_depth', 'agen']; BN.cfg.step = 'vga:visual'; BN.cfg.reps = 2; await BN.run();
      BN.cfg.kinds = ['step_depth']; BN.cfg.reps = 1; BN.cfg.mem = true; await BN.run();
      out.rows = BN.rows; out.csv = BN.csv(BN.rows).split('\\n').length; out.busy = S.busy; done(out);
    })().catch(e => done({ fatal: String(e) + ' ' + (e && e.stack) })); }"""
    D.add(JS); t0 = time.time()
    while not D.js('!!window.__out') and time.time() - t0 < 100: time.sleep(.3)
    r = D.js('window.__out') or {'fatal': 'waktu habis'}; ck('fatal' not in r, r.get('fatal'))
    if 'rows' in r:
        R = r['rows']; ck(not r['errs'], r['errs']); ck(all(x['status'] == 'selesai' for x in R), [(x['jenis_analisis'], x['status'], x['pesan_error']) for x in R if x['status'] != 'selesai'])
        for x in R:
            s = sum(x[k] or 0 for k in ('impor_ms', 'graf_ms', 'hitung_ms', 'tampil_ms', 'kirim_ms', 'lain_ms')); ck(abs(s - x['total_ms']) < .01, ('jumlah', s, x['total_ms'])); ck(x['lain_ms'] > -.01, ('lain negatif', x['lain_ms']))
        ck(name in r['dev']['browser'].lower(), ('nama peramban', r['dev']['browser'])); ck(r['csv'] == len(R) + 1 and len(R[0]) == 26, 'CSV'); ck(not r['busy'], 'masih sibuk')
        mem = R[-1]['memori_mb']; ck((mem != '') == (r['memApi'] == 'function' and r['iso']), ('memori', mem, r['memApi']))
        print(r['dev']['browser'], r['dev']['os'], '| terisolasi', r['iso'], '| worker', r['workers'], '| baris', len(R), '| memori', repr(mem))
        for k in dict.fromkeys(x['jenis_analisis'] for x in R):
            x = [y for y in R if y['jenis_analisis'] == k and y['ulangan_ke'] == 1][0]; print('  ', k, {c[:-3]: x[c] for c in ('impor_ms', 'graf_ms', 'hitung_ms', 'tampil_ms', 'kirim_ms', 'lain_ms', 'total_ms')})
        import zlib
        print('  sidik hasil (9 angka penting):', {k: format(zlib.crc32(v.encode()), '08x') for k, v in r['hash'].items()})
finally: D.quit()
print('LULUS' if not bad else 'GAGAL', name); [print('  -', str(m)[:400]) for m in bad]
sys.exit(bool(bad))
