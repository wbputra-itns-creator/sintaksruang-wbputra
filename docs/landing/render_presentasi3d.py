# Merekam Presentasi 3D SintaksRuang yang berputar 360° (untuk halaman depan).
# python3 render_bandung.py URL PROYEK.srproj.json FOLDER_KELUAR JUMLAH_BINGKAI [TERR.json]
# Semua hitungan memakai fungsi aplikasi sendiri (runSeg, netRepair, p3Build); skrip ini hanya mengatur kamera dan menyimpan bingkai.
import asyncio, sys, json, time, base64, os
from playwright.async_api import async_playwright

URL, PROJ, OUT, NF = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
TERR = json.load(open(sys.argv[5])) if len(sys.argv) > 5 else None
ATTR = os.environ.get('ATTR', 'NACH')
GAP = float(os.environ.get('GAP', '150')); ZOOM = float(os.environ.get('ZOOM', '1'))
MOBILE = os.environ.get('VARIANT') == 'mobile'
W, H = (960, 720) if MOBILE else (1280, 720)
os.makedirs(OUT, exist_ok=True)

JS_FRAME = r"""
window.__setupFrames = () => {
  cancelAnimationFrame(P3.raf); P3.ct.enabled = false;
  const t = P3.ct.target, p = P3.cam.position;
  window.__cam0 = { rh: Math.hypot(p.x - t.x, p.z - t.z), th: Math.atan2(p.x - t.x, p.z - t.z), dy: p.y - t.y };
};
window.__names = (g, Wc, Hc, u) => {   // nama jalan saja (sama dengan p3Overlay bagian "nama jalan")
  const c = S.p3, vis = P3_LAYERS.filter(k => P3.G[k] && P3.G[k].visible), W = Wc / u, H = Hc / u;
  if (!c.names || !P3.labels || !P3.labels.length) return;
  const host = ['line', 'vga', 'wall', 'base'].find(k => vis.includes(k)); if (!host) return;
  const C = p3Cut(c), bx = []; let shown = 0;
  g.save(); g.scale(u, u); g.font = '700 12.5px system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif'; g.lineJoin = 'round'; g.textBaseline = 'alphabetic';
  for (const l of P3.labels) {
    if (shown >= 10) break;
    const q = p3Project((l.x - C.cx) * P3.k, P3.G[host].position.y + p3Ground(l.x, l.y) + 8, -(l.y - C.cy) * P3.k, W, H), w = g.measureText(l.name).width, b = [q[0] - w / 2 - 3, q[1] - 19, q[0] + w / 2 + 3, q[1] - 3];
    const hitLine = (window.__lines || []).some(L => b[1] - 3 < L.y && b[3] + 3 > L.y && b[2] > L.x0 && b[0] < L.x1);
    if (b[0] < 4 || b[2] > W - (window.__mobile ? 4 : 210) || b[1] < 4 || b[3] > H - 20 || hitLine || bx.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
    bx.push(b); shown++; g.strokeStyle = '#ffffff'; g.lineWidth = 3.5; g.textAlign = 'center'; g.strokeText(l.name, q[0], q[1] - 7); g.fillStyle = '#a3122a'; g.fillText(l.name, q[0], q[1] - 7);
  }
  g.restore();
};
window.__frame = (i, N, w, h) => {
  const rn = P3.rn; P3.vw = 1280; rn.setPixelRatio(1); rn.setSize(w, h, false);
  if (window.__mobile) { P3.cam.aspect = w / h; P3.cam.clearViewOffset(); P3.cam.updateProjectionMatrix(); } else p3Aspect(w, h);
  const t = P3.ct.target, c0 = window.__cam0, th = c0.th - 2 * Math.PI * i / N;   // searah jarum jam dilihat dari atas, seperti putar otomatis aplikasi
  P3.cam.position.set(t.x + c0.rh * Math.sin(th), t.y + c0.dy, t.z + c0.rh * Math.cos(th)); P3.cam.lookAt(t); P3.cam.updateMatrixWorld();
  rn.render(P3.scene, P3.cam);
  const cv = window.__cv || (window.__cv = document.createElement('canvas')); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(rn.domElement, 0, 0, w, h);
  if (!window.__mobile) window.__names(g, w, h, w / 1280);   // layar HP: tanpa nama jalan (terlalu kecil untuk dibaca)
  return cv.toDataURL('image/jpeg', 0.92);
};
/* posisi penunjuk lapisan (titik tepi kanan tiap lapisan) dan label — sama dengan p3Overlay, pada kanvas 1280 × 720 */
window.__labelPos = () => {
  const c = S.p3, W = 1280, H = 720, vis = P3_LAYERS.filter(k => P3.G[k] && P3.G[k].visible);
  const rt = new P3.T.Vector3().setFromMatrixColumn(P3.cam.matrixWorld, 0); rt.y = 0; rt.normalize();
  const ex = rt.x * P3_U, ez = rt.z * P3_U, C = p3Cut(c), gy = p3Ground(C.cx + ex / P3.k, C.cy - ez / P3.k);
  const L = vis.map(k => ({ k, p: p3Project(ex, P3.G[k].position.y + gy, ez, W, H) })); let last = Infinity;
  for (const e of L) { e.y = Math.min(e.p[1], last - 44); last = e.y; }
  return L.map(e => ({ k: e.k, px: e.p[0] / W, py: e.p[1] / H, ly: e.y / H }));
};
"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 900})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'tile' not in m.text else None)
        await pg.route('**/tile.openstreetmap.org/**', lambda r: r.abort())
        await pg.add_init_script("try { localStorage.setItem('sr_autosave','off'); localStorage.setItem('sr_landing','skip'); localStorage.setItem('sr_netguard','off'); } catch (e) {}")
        await pg.goto(URL + '#app'); await pg.wait_for_timeout(800)
        await pg.set_input_files('#fileInput', PROJ)
        while await pg.evaluate('S.busy || !S.layers.length'): await pg.wait_for_timeout(300)
        await pg.evaluate("S.basemap.on = false; $('#basemapChk') && ($('#basemapChk').checked = false); 0")
        # 1. analisis segmen dari as jalan (cara aplikasi untuk data OSM): gabungkan potongan segaris, radius n dan 800 m
        await pg.evaluate("openStep('stepSeg'); $('#segSrc').value = 'centre'; $('#segSrc').dispatchEvent(new Event('change')); $('#segMergeOn').checked = true; $('#segMergeOn').dispatchEvent(new Event('change')); $('#segRadii').value = 'n,800'; 0")
        # 2. periksa & rapikan jaringan dengan pilihan bawaan aplikasi (celah diperbaiki), lalu analisis
        await pg.evaluate("netOpen('seg')"); await pg.wait_for_timeout(500)
        before = await pg.evaluate("[NET.R.status, JSON.stringify(NET.R.counts), NET.R.comps.length]")
        await pg.click('#netApply'); await pg.wait_for_timeout(800)
        if await pg.evaluate("!document.getElementById('askModal').hidden"): await pg.click('#askBtns .btn.primary'); await pg.wait_for_timeout(800)
        after = await pg.evaluate("[NET.R.status, JSON.stringify(NET.R.counts), NET.R.comps.length]")
        await pg.evaluate("netClose()")
        t0 = time.time(); await pg.evaluate("runSeg()"); await pg.wait_for_timeout(500)
        while await pg.evaluate('S.busy'): await pg.wait_for_timeout(500)
        seg = await pg.evaluate("[S.seg.N, S.seg.attrNames.join(' | ')]")
        print('jaringan sebelum', before, 'sesudah', after); print('segmen', round(time.time() - t0, 1), 's', seg)
        # 3. presentasi 3D: potongan lingkaran 1.200 m (bawaan aplikasi), alas/topografi, bangunan, peta segmen, ruang hijau
        cfg = {'trim': os.environ.get('TRIM', '1') == '1', 'gap': GAP, 'title': 'Pusat Kota Bandung', 'net': False, 'names': True, 'frame': True, 'line': 'seg|' + ATTR, 'on': {'base': True, 'wall': True, 'vga': False, 'line': True, 'green': True}}
        await pg.evaluate("(cfg) => { const c = p3Cfg(); Object.assign(c, cfg); c.on = Object.assign(c.on, cfg.on); }", cfg)
        if TERR: await pg.evaluate("(t) => { S.p3.terr = t; }", TERR)
        await pg.evaluate("p3Open()")
        for _ in range(120):
            if await pg.evaluate("!!(P3.rn && P3.G && P3.G.wall)"): break
            await pg.wait_for_timeout(500)
        await pg.wait_for_timeout(800)
        await pg.evaluate(JS_FRAME)
        await pg.evaluate("window.__setupFrames()")
        await pg.evaluate(f"window.__cam0.rh *= {ZOOM}; window.__cam0.dy *= {ZOOM}; 0")
        meta = await pg.evaluate("""(() => { const I = P3.info, pl = P3.pl, lut = pl.col.lut, stops = [];
          for (let j = 0; j <= 10; j++) stops.push(lutCss(lut, Math.round(j / 10 * 255)));
          return { info: { walls: I.walls, known: I.known, lines: I.lines, trees: I.trees, pois: I.pois, zlo: I.zlo, zhi: I.zhi, contour: I.contour },
            attr: pl.attr, lo: pl.col.lo, hi: pl.col.hi, stops, cut: { cx: S.p3.cx, cy: S.p3.cy, size: S.p3.size, shape: S.p3.shape, ex: S.p3.ex, bh: S.p3.bh },
            center: p3Center(), terr: !!P3.terr, version: APP_VERSION, build: APP_BUILD }; })()""")
        await pg.evaluate("window.__frame(0, 1, 1280, 720)")
        meta['labels'] = await pg.evaluate("window.__labelPos()")
        # garis penunjuk lapisan (HTML di halaman depan): nama jalan yang menimpanya tidak digambar
        await pg.evaluate("(L) => { window.__lines = L.map(e => ({ y: e.py * 720, x0: e.px * 1280, x1: 1080 })); }", meta['labels'])
        if MOBILE: await pg.evaluate("window.__mobile = true; window.__lines = []; 0")
        for lang in ('id', 'en'):
            await pg.evaluate(f"i18nSet('{lang}')")
            meta['txt_' + lang] = await pg.evaluate("({ desc: p3AutoDesc(), params: p3Params(), sources: p3Sources(), layers: P3_LAYERS.filter(k => P3.G[k] && P3.G[k].visible).map(k => p3LayerText(k)) })")
        await pg.evaluate("i18nSet('id')")
        json.dump(meta, open(os.path.join(OUT, 'meta.json'), 'w'), ensure_ascii=False, indent=1)
        t0 = time.time()
        for i in range(NF):
            d = await pg.evaluate(f"window.__frame({i}, {NF}, {W}, {H})")
            open(os.path.join(OUT, f'f{i:04d}.jpg'), 'wb').write(base64.b64decode(d.split(',', 1)[1]))
            if i in (0, 4): print('bingkai', i, round(time.time() - t0, 2), 's', flush=True)
        print('bingkai selesai', NF, round(time.time() - t0, 1), 's')
        print('errors', errs[:5])
        await b.close()
asyncio.run(main())
