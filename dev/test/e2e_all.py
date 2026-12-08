"""Uji ujung ke ujung SintaksRuang: semua fitur, bisa diulang beberapa putaran.

Persiapan (sekali):
    pip install playwright pillow
    python -m playwright install chromium        # atau pakai Chrome terpasang (lihat CHROME di bawah)

Menjalankan:
    python dev/test/serve.py 8770 1 public &      # server lokal dengan COOP/COEP (memori bersama)
    python dev/test/e2e_all.py http://127.0.0.1:8770/index.html 3   # 3 putaran
    python dev/test/e2e_all.py http://127.0.0.1:8770/index.html 1 UPM   # hanya skenario yang namanya memuat "UPM"

Permintaan ke tile.openstreetmap.org, Overpass, dan Nominatim dijawab server tiruan di dalam uji ini,
jadi uji tidak membutuhkan internet.
"""
import asyncio, json, re, io, os, sys, time, traceback
from urllib.parse import parse_qs, unquote_plus
from playwright.async_api import async_playwright
from PIL import Image

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8770/index.html'
REPEAT = int(sys.argv[2]) if len(sys.argv) > 2 and sys.argv[2].isdigit() else 1
ONLY = sys.argv[3] if len(sys.argv) > 3 else ''
RESULTS = []
# Chrome terpasang (opsional); kosong = Chromium bawaan Playwright
VW, VH = int(os.environ.get('VW', 1440)), int(os.environ.get('VH', 900))   # ukuran layar uji
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else '')
# LANG_UI=en: jalankan skenario dengan antarmuka bahasa Inggris dan kumpulkan teks Indonesia yang belum
# diterjemahkan ke file MISS_OUT (uji cakupan kamus; pemeriksaan teks Indonesia di skenario bisa gagal)
LANG_UI = os.environ.get('LANG_UI', '')
MISS_OUT = os.environ.get('MISS_OUT', '/tmp/i18n_miss.txt')
MISS = set()
DOM = set()

def png256():
    b = io.BytesIO(); Image.new('RGB', (256, 256), (236, 232, 220)).save(b, 'PNG'); return b.getvalue()
PNG = png256()

STATION = {}
# ---- "dunia" OSM tiruan di sekitar Malioboro: jalan & bangunan dengan id tetap, sehingga hasil
#      dari beberapa petak/server bisa digabung dan dibandingkan (uji pemecahan petak & server cadangan)
C_LAT, C_LON = -7.7926, 110.3658
def _world():
    ways = []; nid = [1000]
    def node(la, lo):
        nid[0] += 1; return {'id': nid[0], 'lat': round(la, 7), 'lon': round(lo, 7)}
    for k in range(-9, 9):                         # jalan arah barat–timur, tiap 0,002° (±220 m)
        la = C_LAT + 0.001 + k * 0.002
        pts = [node(la, C_LON - 0.02 + i * 0.0005) for i in range(81)]
        ways.append({'type': 'way', 'id': 100 + k + 9, 'tags': {'highway': 'primary' if k == 0 else 'residential'}, 'nodes': pts})
    for k in range(-8, 8):                         # jalan arah utara–selatan, tiap 0,0025°
        lo = C_LON + 0.00125 + k * 0.0025
        pts = [node(C_LAT - 0.02 + i * 0.0005, lo) for i in range(81)]
        ways.append({'type': 'way', 'id': 200 + k + 8, 'tags': {'highway': 'residential'}, 'nodes': pts})
    bid = 5000
    for i in range(-9, 9):                         # satu bangunan di tengah setiap blok
        for j in range(-8, 8):
            la0 = C_LAT + 0.001 + i * 0.002 + 0.0006; lo0 = C_LON + 0.00125 + j * 0.0025 + 0.0007
            p = [node(la0, lo0), node(la0, lo0 + 0.0008), node(la0 + 0.0007, lo0 + 0.0008), node(la0 + 0.0007, lo0)]
            bid += 1; ways.append({'type': 'way', 'id': bid, 'tags': {'building': 'yes'}, 'nodes': p + [p[0]]})
    return ways
WORLD = _world()
def query_bbox(q):
    m = re.search(r'\(([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)\)', q)
    return tuple(map(float, m.groups()))
def world_select(q):
    s, w, n, e = query_bbox(q)
    want_hw, want_b = 'highway' in q, '"building"' in q
    out = []
    for wy in WORLD:
        if ('highway' in wy['tags'] and not want_hw) or ('building' in wy['tags'] and not want_b): continue
        if any(s <= p['lat'] <= n and w <= p['lon'] <= e for p in wy['nodes']): out.append(wy)
    return out
def overpass_mock(body):
    q = unquote_plus(parse_qs(body)['data'][0])
    s, w, n, e = query_bbox(q)
    if 'node[' in q and 'way[' not in q:  # halte/stasiun
        la, lo = STATION.get('ll', ((s + n) / 2, (w + e) / 2))
        return {'elements': [{'type': 'node', 'id': 1, 'lat': la, 'lon': lo, 'tags': {'railway': 'station'}}]}
    return {'elements': [{'type': 'way', 'id': wy['id'], 'tags': wy['tags'], 'geometry': [{'lat': p['lat'], 'lon': p['lon']} for p in wy['nodes']]} for wy in world_select(q)]}
def osm_api_xml(url):
    """jawaban tiruan API OSM 0.6 /map?bbox=w,s,e,n (XML)"""
    w, s, e, n = map(float, re.search(r'bbox=([-\d.,]+)', url).group(1).split(','))
    q = f'way["highway"]({s},{w},{n},{e}); way["building"]({s},{w},{n},{e});'
    ways = world_select(q)
    nodes = {p['id']: p for wy in ways for p in wy['nodes']}
    x = ['<?xml version="1.0" encoding="UTF-8"?>', '<osm version="0.6" generator="tiruan">']
    x += [f'  <node id="{p["id"]}" visible="true" lat="{p["lat"]}" lon="{p["lon"]}"/>' for p in nodes.values()]
    for wy in ways:
        x.append(f'  <way id="{wy["id"]}" visible="true">')
        x += [f'    <nd ref="{p["id"]}"/>' for p in wy['nodes']]
        x += [f'    <tag k="{k}" v="{v}"/>' for k, v in wy['tags'].items()]
        x.append('  </way>')
    x.append('</osm>')
    return '\n'.join(x)
OVERPASS_HOSTS = ('overpass-api.de', 'z.overpass-api.de', 'lz4.overpass-api.de', 'maps.mail.ru', 'overpass.private.coffee', 'overpass.kumi.systems')
def is_overpass(url): return url.startswith('https://') and url.split('/')[2] in OVERPASS_HOSTS and 'interpreter' in url
def is_osm_api(url): return url.startswith('https://api.openstreetmap.org/api/0.6/map')

class T:
    def __init__(self, name): self.name = name; self.fail = []; self.notes = []
    def check(self, cond, msg):
        if not cond: self.fail.append(msg)
    def note(self, msg): self.notes.append(msg)

async def new_page(b):
    page = await b.new_page(viewport={'width': VW, 'height': VH})
    page.errs = []
    page.on('pageerror', lambda e: page.errs.append('pageerror: ' + str(e)))
    page.on('console', lambda m: page.errs.append('console: ' + m.text) if m.type == 'error' else None)
    page.on('dialog', lambda d: asyncio.ensure_future(d.dismiss()))
    async def h_tile(route): await route.fulfill(status=200, body=PNG, headers={'Content-Type': 'image/png', 'Access-Control-Allow-Origin': '*'})
    async def h_over(route): await route.fulfill(status=200, body=json.dumps(overpass_mock(route.request.post_data)), headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'})
    async def h_nom(route): await route.fulfill(status=200, body=json.dumps([{'display_name': 'Malioboro, Yogyakarta', 'lat': '-7.7926', 'lon': '110.3658', 'boundingbox': ['-7.7966', '-7.7886', '110.3618', '110.3698']}]), headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'})
    await page.route(re.compile(r'https://tile\.openstreetmap\.org/.*'), h_tile)
    async def h_api(route): await route.fulfill(status=200, body=osm_api_xml(route.request.url), headers={'Content-Type': 'text/xml', 'Access-Control-Allow-Origin': '*'})
    await page.route(is_overpass, h_over)
    await page.route(is_osm_api, h_api)
    await page.route(re.compile(r'https://nominatim.*'), h_nom)
    if LANG_UI: await page.add_init_script("try { localStorage.setItem('sr_lang', '%s'); } catch (e) {}" % LANG_UI)
    await page.goto(URL); await page.wait_for_timeout(500)
    if LANG_UI == 'en':
        await page.evaluate("I18N.miss = new Set(); i18nApplyStatic(); 0")
        orig_close = page.close
        async def close_and_collect(*a, **k):
            try:
                MISS.update(await page.evaluate('[...I18N.miss]'))
                # teks yang benar-benar tampil di layar (simpul teks & title yang terlihat)
                DOM.update(await page.evaluate("""(() => { const out = new Set(); const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
                  for (let n = w.nextNode(); n; n = w.nextNode()) { const el = n.parentElement; if (!el || /SCRIPT|STYLE/.test(el.tagName) || !el.getClientRects().length) continue; const t = n.nodeValue.trim(); if (t.length > 2) out.add(t); }
                  for (const el of document.querySelectorAll('[title],[placeholder]')) { if (!el.getClientRects().length) continue; for (const a of ['title', 'placeholder']) { const v = el.getAttribute(a); if (v) out.add(v.trim()); } }
                  return [...out]; })()"""))
            except Exception: pass
            return await orig_close(*a, **k)
        page.close = close_and_collect
    await page.evaluate("window.__dl = []; window.download = (n, t) => { window.__dl.push([n, t.length, String(t).slice(0, 400)]); }; window.__win = []; window.open = (u) => { window.__win.push(u); return {}; }; 0")
    return page

async def idle(page, t=240):
    t0 = time.time(); await page.wait_for_timeout(120)
    while time.time() - t0 < t:
        if not await page.evaluate('S.busy'): return
        await page.wait_for_timeout(120)
async def ask_ok(page, wait=250):
    await page.wait_for_selector('#askModal:not([hidden])', timeout=5000); await page.click('#askBtns .btn.primary'); await page.wait_for_timeout(wait)
async def later(page, js):  # jalankan fungsi yang menunggu dialog tanpa memblok
    await page.evaluate(f"setTimeout(() => {{ {js}; }}, 0)"); await page.wait_for_timeout(250)
async def toast_last(page):
    n = await page.locator('.toast').count()
    return (await page.locator('.toast').nth(n - 1).inner_text()) if n else ''

async def coach_upm(page, t, where):
    await page.evaluate("openStep('stepUpm')"); await page.wait_for_timeout(900)
    r = await page.evaluate("(() => { const k = UPM_STAGES.findIndex(s => !s.done()); if (k < 0) return [k, true]; const li = document.querySelectorAll('#upmList > li')[k]; return [k, !!li.querySelector('.nextstep') && li.classList.contains('next')]; })()")
    t.check(r[1], f'sorotan oranye tidak ada di tahap UPM {r[0] + 1} ({where})')
    return r[0]

# ---------------------------------------------------------------- skenario
async def sc_smoke(b, t):
    page = await new_page(b)
    iso = await page.evaluate('typeof crossOriginIsolated !== "undefined" && crossOriginIsolated')
    t.note('memori bersama aktif' if iso else 'tanpa memori bersama (tanpa COOP/COEP)')
    # sorotan awal: Buka file
    await page.wait_for_timeout(900)
    t.check(await page.evaluate("document.querySelector('#btnOpen').classList.contains('nextstep')"), 'sorotan awal tidak di tombol Buka file')
    # semua menu & submenu
    n = await page.locator('#menubar > button').count()
    for i in range(n):
        await page.locator('#menubar > button').nth(i).click(); await page.wait_for_timeout(120)
        subs = await page.locator('.menupanel').first.locator('.mi').count()
        for k in range(subs):
            it = page.locator('.menupanel').first.locator('.mi').nth(k)
            if '›' in (await it.inner_text()):
                await it.hover(); await page.wait_for_timeout(200)
        await page.keyboard.press('Escape'); await page.wait_for_timeout(80)
    # buka semua panel & klik semua tombol (i)
    await page.evaluate("document.querySelectorAll('details.step').forEach(d => d.open = true)"); await page.wait_for_timeout(300)
    ibs = await page.locator('#leftPanel .ib, #rightPanel .ib').count()
    chk0 = await page.evaluate("[...document.querySelectorAll('input[type=checkbox], input[type=radio]')].map(c => c.checked).join('')")
    t.check(ibs >= 40, f'tombol (i) terlalu sedikit: {ibs}')
    empty = 0
    for k in range(ibs):
        btn = page.locator('#leftPanel .ib, #rightPanel .ib').nth(k)
        if not await btn.is_visible(): continue
        await page.keyboard.press('Escape'); await btn.scroll_into_view_if_needed(); await btn.click(); await page.wait_for_timeout(60)
        txt = await page.evaluate("document.querySelector('#infoPop').hidden ? '' : document.querySelector('#infoBody').textContent")
        if len(txt.strip()) < 20: empty += 1
        box = await page.evaluate("(() => { const r = document.querySelector('#infoPop').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()")
        t.check(box[0] >= 0 and box[1] >= 0 and box[2] <= VW + 1 and box[3] <= VH + 1, f'popover (i) #{k} keluar layar {box}')
    t.check(empty == 0, f'{empty} tombol (i) tanpa isi')
    chk1 = await page.evaluate("[...document.querySelectorAll('input[type=checkbox], input[type=radio]')].map(c => c.checked).join('')")
    t.check(chk0 == chk1, 'klik (i) mengubah kotak centang')
    keys = await page.evaluate("[...document.querySelectorAll('.ib')].map(b => b.dataset.info).filter(k => !k.startsWith('a:') && k !== 'attr' && !INFO[k])")
    t.check(not keys, f'kunci (i) tanpa teks: {keys}')
    await page.keyboard.press('Escape')
    t.note(f'{ibs} tombol (i) diperiksa')
    # semua kunci INFO punya isi; semua atribut umum punya penjelasan
    miss = await page.evaluate("""(() => { const names = ['Connectivity','Visual Integration [HH]','Visual Integration [HH] R3','Isovist Occlusivity','Integration [HH] R3','Choice R3','T1024 Choice R800 metric','NACH R400 metric','NAIN','T1024 Choice R2 step','T1024 Integration R1.00','Angular Mean Depth R2.00','Metric Choice [SLW]','Topological Total Nodes','PT_metric_step_depth','Gate_ID','Prediksi pedmov','Residual ln(pedmov+2)','Barnsbury_Adult_0910_5min','Barnsbury_Adult_0910_hourly','Frontages','Gate Counts','Visual Clustering Coefficient'];
      return names.filter(n => /Kolom data buatan/.test(attrInfoHTML(n))); })()""")
    t.check(not miss, f'atribut tanpa penjelasan: {miss}')
    rad = await page.evaluate("[attrInfoHTML('Integration [HH] R3'), attrInfoHTML('T1024 Choice R800 metric'), attrInfoHTML('NACH')].map(h => /R3|800 m|global/.test(h))")
    t.check(all(rad), f'penjelasan radius tidak muncul {rad}')
    # bantuan semua tab
    for h in ['mulai', 'tutorial', 'upm', 'vga', 'axial', 'segmen', 'ukuran', 'dxf', 'pintasan']:
        await page.evaluate(f"showHelp('{h}')"); await page.wait_for_timeout(60)
        t.check(len(await page.inner_text('#helpBody')) > 100, f'tab bantuan {h} kosong')
    await page.evaluate("document.querySelector('#helpModal').hidden = true")
    # tooltip
    await page.hover('#segRadii'); await page.wait_for_timeout(100); await page.mouse.move(5, 5); await page.hover('#segRadii'); await page.wait_for_timeout(700)
    t.check(not await page.evaluate("document.querySelector('.tipbox').hidden"), 'tooltip tidak muncul')
    t.fail += page.errs; await page.close()

async def sc_building(b, t):
    page = await new_page(b)
    await page.evaluate("loadSample('gallery')"); await page.wait_for_timeout(600)
    await page.evaluate("openStep('stepVGA')"); await page.wait_for_timeout(900)
    t.check(await page.evaluate("document.querySelector('#btnGrid').classList.contains('nextstep') || document.querySelector('[data-tool=\"fill\"]').classList.contains('nextstep')"), 'sorotan VGA tidak di grid/isi ruang')
    await page.fill('#gridSize', '0,5'); await page.click('#btnGrid'); await page.wait_for_timeout(400)
    await page.evaluate('fillAt(20,12)'); await page.wait_for_timeout(900)
    t.check(await page.evaluate("document.querySelector('#btnRunVGA').classList.contains('nextstep')"), 'sorotan tidak pindah ke Jalankan VGA')
    await page.check('#vgaGlobal'); await page.check('#vgaLocal'); await page.check('#vgaIso')
    await page.click('#btnRunVGA'); await idle(page)
    names = await page.evaluate('S.vga.attrNames')
    for n in ['Visual Integration [HH]', 'Visual Clustering Coefficient', 'Isovist Area', 'Connectivity']:
        t.check(n in names, f'VGA tanpa kolom {n}')
    await page.wait_for_timeout(900)
    t.check(await page.evaluate("document.querySelector('#stepVGA summary > i').classList.contains('doneico')"), 'ikon VGA tidak ✔ setelah selesai')
    await page.evaluate("S.sel.clear(); S.sel.add(S.vga.cellIdx[cellAt(20, 1)]);")
    for k in ['visual', 'metric', 'angular']:
        await page.evaluate(f"vgaStepDepth('{k}')"); await idle(page)
    for n in ['Visual Step Depth', 'Metric Step Shortest-Path Length', 'Angular Step Depth']:
        t.check(await page.evaluate(f"S.vga.attrs.has('{n}')"), f'tanpa {n}')
    # jenks, label, sembunyi, berdampingan di VGA
    await page.select_option('#modeSel', 'jenks'); await page.fill('#classN', '8'); await page.press('#classN', 'Enter'); await page.wait_for_timeout(200)
    await page.check('#lblChk'); await page.check('#cmpChk'); await page.wait_for_timeout(300)
    t.check(await page.evaluate('compareActive()'), 'berdampingan VGA tidak aktif')
    await page.uncheck('#cmpChk'); await page.uncheck('#lblChk')
    # isovist titik & agen singkat
    await page.evaluate('isovistAt(20, 12)'); await page.wait_for_timeout(200)
    t.check(await page.evaluate('!!S.iso && S.iso.area > 0'), 'isovist titik gagal')
    await page.evaluate("openStep('stepAgent')"); await page.fill('#agSteps', '300'); await page.select_option('#agSpeed', '0')
    await page.click('#btnAgents')
    for _ in range(100):
        await page.wait_for_timeout(150)
        if not await page.evaluate('!!S.agents'): break
    t.check(await page.evaluate("S.vga.attrs.has('Gate Counts')"), 'agen tidak menghasilkan Gate Counts')
    # ekspor
    await page.evaluate('exportCSV()'); await idle(page); await page.evaluate('exportPNG()'); await idle(page); await page.evaluate('exportGeoJSON()'); await idle(page)
    dl = await page.evaluate('window.__dl.map(d => d[0])')
    t.check(any(x.endswith('.csv') for x in dl) and any(x.endswith('.geojson') for x in dl), f'ekspor gagal {dl}')
    t.fail += page.errs; await page.close()

async def sc_urban(b, t):
    page = await new_page(b)
    await page.evaluate("loadSample('town')"); await page.wait_for_timeout(600)
    pair = await page.evaluate('''(() => { const L = segsByRole('axial'), G = Geo.axialGraph(L, 0); const i = 5, j = G.adj[G.st[i]]; return [i, j]; })()''')
    await page.evaluate(f'''(() => {{ const L = segsByRole('axial'); setTool('link'); const mid = k => [(L[4*k]+L[4*k+2])/2 + (L[4*k+2]-L[4*k])*0.2, (L[4*k+1]+L[4*k+3])/2 + (L[4*k+3]-L[4*k+1])*0.2]; linkClick(...mid({pair[0]})); linkClick(...mid({pair[1]})); setTool('select'); }})()''')
    t.check(await page.evaluate('S.links.length') == 1, 'unlink gagal')
    await page.evaluate("openStep('stepAxial')"); await page.fill('#axRadii', 'n,3'); await page.check('#axFull'); await page.click('#btnRunAxial'); await idle(page)
    t.check(await page.evaluate("S.axial.attrs.has('Integration [HH] R3') && S.axial.attrs.has('RA [Penn]')"), 'axial tanpa kolom')
    await page.check('#axCompat'); await page.click('#btnRunAxial'); await idle(page)
    eq = await page.evaluate("(() => { const a = S.axial.attrs.get('Integration [HH]'), b = S.axial.attrs.get('Integration [P-value]'); return a.every((v, i) => !isFinite(v) || v === b[i]); })()")
    t.check(eq, 'mode 0.8.0: P-value tidak sama dengan HH'); await page.uncheck('#axCompat')
    await page.evaluate('upmPresetSOP()'); await page.click('#btnRunSeg'); await idle(page)
    t.check(await page.evaluate("S.seg.attrs.has('T1024 Choice R400 metric') && S.seg.attrs.has('NACH R800 metric')"), 'segmen SOP gagal')
    # rumus NAChRN = NACH (radius n)
    await page.click('#btnColAdd'); await page.wait_for_timeout(150)
    await page.fill('#fxName', 'NAChRN'); await page.fill('#fxExpr', 'log(value("T1024 Choice")+1)/log(value("T1024 Total Depth")+3)'); await page.click('#askBtns .btn.primary'); await page.wait_for_timeout(200)
    d = await page.evaluate("(() => { const a = S.seg.attrs.get('NAChRN'), b = S.seg.attrs.get('NACH'); let m = 0; for (let i = 0; i < a.length; i++) if (isFinite(b[i])) m = Math.max(m, Math.abs(a[i]-b[i])); return m; })()")
    t.check(d < 1e-12, f'NAChRN ≠ NACH ({d})')
    # rumus salah → pesan galat, tidak crash
    await later(page, 'attrEdit()'); await page.fill('#fxExpr', 'value("X") +'); await page.click('#askBtns .btn.primary'); await page.wait_for_timeout(200)
    t.check('Rumus' in await toast_last(page), 'rumus salah tanpa pesan')
    for typ, rad in [('angular', 'n,1,2'), ('topological', 'n'), ('metric', 'n,400')]:
        await page.select_option('#segType', typ); await page.fill('#segRadii', rad); await page.click('#btnRunSeg'); await idle(page)
    t.check(await page.evaluate("S.seg.attrs.has('Angular Mean Depth R2.00') && S.seg.attrs.has('Topological Choice') && S.seg.attrs.has('Metric Choice R400 metric') && S.seg.attrs.has('NAChRN')"), 'jenis segmen / pemakaian ulang peta gagal')
    await page.select_option('#segType', 'tulip'); await page.fill('#segRadii', 'n'); await page.fill('#segBins', '8'); await page.check('#segWeighted'); await page.click('#btnRunSeg'); await idle(page)
    t.check(await page.evaluate("S.seg.attrs.has('T8 Choice [Segment Length Wgt]')"), 'tulip 8 berbobot gagal')
    await page.uncheck('#segWeighted'); await page.fill('#segBins', '1024')
    await page.evaluate("setActive('seg'); S.sel.clear(); S.sel.add(3);")
    for k, col in [('angular', 'Angular Step Depth'), ('topological', 'Topological Step Depth'), ('metric', 'Metric Step Depth')]:
        await page.evaluate(f"segStepDepth('{k}')")
        t.check(await page.evaluate(f"S.seg.attrs.has('{col}')"), f'tanpa {col}')
    await later(page, 'attrQuery()'); await page.fill('#fxExpr', 'value("Connectivity") >= 5'); await page.click('#askBtns .btn.primary'); await page.wait_for_timeout(200)
    t.check(await page.evaluate('S.sel.size') > 0, 'kueri tidak memilih apa pun')
    await page.evaluate("S.disp.seg.attr = 'NAChRN'; refreshAll()")
    await later(page, 'attrRename()'); await page.fill('#fxName', 'NACH manual'); await page.click('#askBtns .btn.primary'); await page.wait_for_timeout(150)
    await later(page, 'attrRemove()'); await page.click('#askBtns .btn.primary'); await page.wait_for_timeout(150)
    t.check(not await page.evaluate("S.seg.attrs.has('NACH manual')"), 'hapus kolom gagal')
    t.fail += page.errs; await page.close()

async def sc_upm(b, t):
    page = await new_page(b)
    await page.evaluate("openStep('stepUpm')"); await page.click('#upmSample'); await page.wait_for_timeout(700)
    t.check(await page.evaluate("document.querySelector('#upmList > li') && document.querySelector('#upmList > li').classList.contains('next')"), 'tahap 1 tidak ditandai berikutnya')
    await page.evaluate('upmPresetSOP()'); await page.click('#btnRunSeg'); await idle(page)
    await page.evaluate("openStep('stepUpm')"); await page.wait_for_timeout(1500)
    done2 = await page.evaluate("document.querySelectorAll('#upmList > li.done').length")
    t.check(done2 >= 2, f'tahap 1–2 belum ✔ ({done2})')
    # sorotan oranye ada di kartu tahap 3
    t.check(await page.evaluate("!!document.querySelector('#upmList > li:nth-child(3) .nextstep')"), 'tidak ada sorotan di tahap 3')
    # titik penarik dari CSV (impor titik)
    await page.evaluate('''(async () => { const [x, y] = S.practice.station; const f = new File([`nama,x,y\\nStasiun,${x},${y}\\n`], 'stasiun.csv', { type: 'text/csv' }); await pointsImportFile(f); })()''')
    t.check(await page.evaluate('S.sel.size') == 1, 'impor titik tidak memilih segmen')
    await later(page, 'catchmentFromSelection()'); await ask_ok(page)
    t.check(await page.evaluate("S.seg.attrs.has('PT_metric_step_depth')"), 'tanpa PT_metric_step_depth')
    await coach_upm(page, t, 'setelah step depth')
    await page.evaluate("setTool('gate')")
    await page.evaluate('''(() => { const L = S.seg.segs, n = S.seg.N; for (let k = 0; k < 36; k++) { const i = Math.floor((k + 0.5) * n / 36); gateClick((L[4*i]+L[4*i+2])/2, (L[4*i+1]+L[4*i+3])/2); } })()''')
    t.check(await page.evaluate('gateList(S.seg).length') == 36, 'jumlah gate salah')
    # hapus satu gate dengan klik ulang lalu pasang kembali
    await page.evaluate('''(() => { const L = S.seg.segs, i = gateList(S.seg)[0]; gateClick((L[4*i]+L[4*i+2])/2, (L[4*i+1]+L[4*i+3])/2); gateClick((L[4*i]+L[4*i+2])/2, (L[4*i+1]+L[4*i+3])/2); })()''')
    t.check(await page.evaluate('gateList(S.seg).length') == 36, 'hapus/pasang ulang gate gagal')
    await later(page, 'gateSheets()'); await ask_ok(page, 900)
    t.check(await page.evaluate('window.__win.length') == 1, 'lembar pengamatan tidak dibuka')
    await page.evaluate('gateTemplateCSV()')
    tpl = await page.evaluate("window.__dl.find(d => d[0].endsWith('_gate.csv'))")
    t.check(tpl and 'Gate_ID' in tpl[2], 'templat CSV gate gagal')
    # impor CSV hitungan via Gate_ID (dengan koma desimal & titik koma)
    await page.evaluate('''(async () => { const g = gateList(S.seg).map(i => S.seg.attrs.get('Gate_ID')[i]); const rows = ['Gate_ID;Uji_0910_5min;Uji_Lebar'].concat(g.map((id, k) => `G${id};${(k % 7) + 1};${(1.5 + k / 10).toFixed(1).replace('.', ',')}`)); const f = new File([rows.join('\\n')], 'hitung.csv'); setTimeout(() => tableImportFile(f), 0); })()''')
    await page.wait_for_timeout(300); await ask_ok(page)
    imp = await page.evaluate("[getStats(S.seg,'Uji_0910_5min').n, getStats(S.seg,'Uji_Lebar').max]")
    t.check(imp[0] == 36 and abs(imp[1] - (1.5 + 35 / 10)) < 1e-9, f'impor CSV Gate_ID salah {imp}')
    await coach_upm(page, t, 'setelah gate')
    await page.evaluate('upmPracticeData()')
    await coach_upm(page, t, 'setelah data latihan')
    await page.evaluate('tableOpen()'); await page.wait_for_timeout(300)
    await page.click('#tbHourly'); await page.wait_for_timeout(200)
    await page.select_option('#tbHsrc', 'Latihan_Dewasa_0910_5min'); await page.fill('#tbHdur', '5'); await page.fill('#tbHname', 'Latihan_Dewasa_0910_hourly'); await page.click('#askBtns .btn.primary'); await page.wait_for_timeout(250)
    # ketik & tempel di tabel
    await page.evaluate("TB.cols = ['Uji_0910_5min']; tableRender()")
    inp = page.locator('#tbGrid input[data-c="0"]').first
    await inp.fill('12,5'); await inp.press('Enter'); await page.wait_for_timeout(150)
    first = await page.evaluate("S.seg.attrs.get('Uji_0910_5min')[gateList(S.seg)[0]]")
    t.check(first == 12.5, f'ketik sel tabel gagal {first}')
    await page.evaluate('''(() => { const inp = document.querySelectorAll('#tbGrid input[data-c="0"]')[1]; const dt = new DataTransfer(); dt.setData('text/plain', '7\\n8\\n9\\n'); inp.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true })); })()''')
    await page.wait_for_timeout(200)
    pv = await page.evaluate("gateList(S.seg).slice(1, 4).map(i => S.seg.attrs.get('Uji_0910_5min')[i])")
    t.check(pv == [7, 8, 9], f'tempel dari spreadsheet gagal {pv}')
    await page.click('#tbDone'); await page.wait_for_timeout(200)
    await page.evaluate('upmSelectObserved()'); await later(page, 'upmExportTable()'); await idle(page)
    t.check(await page.evaluate("window.__dl.some(d => d[0].endsWith('_pedmov.csv'))"), 'ekspor tabel pedmov gagal')
    await coach_upm(page, t, 'setelah tabel pedmov')
    await page.evaluate("upmCompare(upmYCol(), 'NACH R800 metric')"); await page.wait_for_timeout(300)
    await coach_upm(page, t, 'setelah peta tematik')
    t.check(await page.evaluate("S.disp.seg.mode === 'jenks' && S.compare.on"), 'peta tematik SOP gagal')
    # model
    await page.evaluate('modelOpen()'); await page.wait_for_timeout(250)
    await page.select_option('#mdY', 'Latihan_Dewasa_0910_hourly')
    for c, tr in [('NACH R800 metric', 'none'), ('PT_metric_step_depth', 'ln1'), ('Frontages', 'none')]:
        await page.fill('#mdXq', c); await page.wait_for_timeout(80); await page.check(f'#mdXs input[data-x="{c}"]'); await page.wait_for_timeout(60)
        await page.select_option(f'#mdXs select[data-xtr="{c}"]', tr)
    await page.fill('#mdXq', '')
    await page.click('#mdFit'); await page.wait_for_timeout(300)
    r2 = await page.evaluate('MD.last.fit.r2')
    t.check(r2 > 0.5, f'R² model latihan terlalu rendah {r2}')
    t.check(await page.locator('#mdOut .ib').count() >= 4, 'hasil model tanpa tombol (i)')
    # model dengan data terlalu sedikit → pesan
    await page.click('input[name=mdRows][value=sel]'); await page.evaluate('S.sel.clear()'); await page.click('#mdFit'); await page.wait_for_timeout(200)
    t.check('baris data' in await toast_last(page), 'tanpa pesan data terlalu sedikit')
    await page.click('input[name=mdRows][value=valid]'); await page.click('#mdFit'); await page.wait_for_timeout(250)
    await page.click('#mdSaveCols'); await page.wait_for_timeout(200); await page.click('#mdSaveModel'); await page.wait_for_timeout(200)
    nanPred = await page.evaluate("getStats(S.seg, 'Prediksi Latihan_Dewasa_0910_hourly').n")
    t.check(nanPred == await page.evaluate('S.seg.N'), f'prediksi tidak untuk semua segmen ({nanPred})')
    await page.click('#mdClose')
    k = await coach_upm(page, t, 'setelah model disimpan')
    t.note(f'tahap UPM berikutnya: {k + 1}')
    # desain usulan: hapus satu garis, hitung ulang, terapkan model
    await page.evaluate("const L = S.layers.find(l => l.name === 'AXIAL_LATIHAN'); L.segs.splice(0, 4); geometryChanged('axial', true); 0")
    await page.click('#btnRunSeg'); await idle(page)
    await page.evaluate("S.sel.clear(); selectNearestSegments([S.practice.station], 80, false)")
    await later(page, 'catchmentFromSelection()'); await ask_ok(page)
    await page.evaluate("S.seg.attrs.set('Frontages', new Float64Array(S.seg.N).fill(0)); S.seg.attrNames.includes('Frontages') || S.seg.attrNames.push('Frontages'); 0")
    await later(page, 'modelApply(0)'); await ask_ok(page)
    t.check(await page.evaluate("S.seg.attrs.has('Prediksi Latihan_Dewasa_0910_hourly (usulan)')"), 'penerapan model ke usulan gagal')
    await page.evaluate("upmCompare('Prediksi Latihan_Dewasa_0910_hourly (usulan)', 'NACH R800 metric')")
    proj = await page.evaluate('''(() => { let out = null; window.download = (n, t) => { out = t; }; return saveProject().then(() => out); })()''')
    await page.evaluate('(t) => loadProject(JSON.parse(t))', proj); await idle(page)
    st = await page.evaluate("[S.models.length, S.seg.attrs.has('Prediksi Latihan_Dewasa_0910_hourly (usulan)'), S.compare.on, S.compare.attr2]")
    t.check(st[0] == 1 and st[1] and st[2] and st[3] == 'NACH R800 metric', f'muat ulang proyek kehilangan model/kolom/berdampingan {st}')
    t.fail += page.errs; await page.close()

async def sc_osm(b, t):
    page = await new_page(b)
    await page.click('#btnOsm'); await page.wait_for_timeout(500)
    # belum ada titik pusat → tombol sisipkan nonaktif dan ada petunjuk
    t.check(await page.evaluate("document.querySelector('#osmGo').disabled && /belum dipilih/.test(document.querySelector('#osmInfo').textContent)"), 'tanpa titik pusat: tombol Sisipkan tidak nonaktif')
    await page.fill('#osmQ', 'Malioboro'); await page.click('#osmSearchBtn'); await page.wait_for_timeout(600)
    # hasil pertama langsung menjadi titik pusat; kotak oranye & isian lintang/bujur terisi
    st = await page.evaluate("[OP.center && OP.center[1], document.querySelector('#osmLat').value, document.querySelector('#osmLon').value, !document.querySelector('#osmRect').hidden, document.querySelector('#osmGo').disabled]")
    t.check(st[0] and abs(st[0] + 7.7926) < 1e-6 and st[1] == '-7.792600' and st[2] == '110.365800' and st[3] and not st[4], f'hasil cari tidak menjadi titik pusat {st}')
    # kotak oranye L × L m: ukuran di layar sesuai lebar area
    for w in ['300', '2000', '1000']:
        await page.click(f'#osmWChips button[data-w="{w}"]'); await page.wait_for_timeout(150)
        sz = await page.evaluate("(() => { const bb = osmAreaBBox(); return bboxSizeM(bb); })()")
        lbl = await page.inner_text('#osmRectLbl')
        t.check(abs(sz[0] - int(w)) < 0.5 and abs(sz[1] - int(w)) < 0.5 and lbl.startswith(f'{int(w):,}'.replace(',', '.')), f'lebar {w}: kotak {sz} label {lbl}')
        box = await page.evaluate("(() => { const m = document.querySelector('#osmMap').getBoundingClientRect(), r = document.querySelector('#osmRect').getBoundingClientRect(); return [r.left >= m.left - 1, r.top >= m.top - 1, r.right <= m.right + 1, r.bottom <= m.bottom + 1]; })()")
        t.check(all(box), f'lebar {w}: kotak tidak terlihat utuh {box}')
    # lebar di luar batas → dibatasi 2000 m
    await page.fill('#osmW', '3500'); await page.press('#osmW', 'Enter'); await page.dispatch_event('#osmW', 'change'); await page.wait_for_timeout(150)
    t.check(await page.evaluate('OP.width') == 2000 and 'maksimum' in (await toast_last(page)).lower(), 'lebar > 2000 tidak dibatasi')
    await page.fill('#osmW', '20'); await page.dispatch_event('#osmW', 'change'); await page.wait_for_timeout(100)
    t.check(await page.evaluate('OP.width') == 50, 'lebar < 50 tidak dibatasi')
    await page.click('#osmWChips button[data-w="1000"]')
    # ketik koordinat (koma desimal) → titik pusat pindah
    await page.fill('#osmLat', '-6,921846'); await page.fill('#osmLon', '107.607083'); await page.dispatch_event('#osmLon', 'change'); await page.wait_for_timeout(150)
    c = await page.evaluate('OP.center')
    t.check(abs(c[1] + 6.921846) < 1e-9 and abs(c[0] - 107.607083) < 1e-9, f'ketik koordinat gagal {c}')
    # geser peta tidak memindahkan titik pusat; klik peta memindahkan
    m = await page.evaluate("(() => { const r = document.querySelector('#osmMap').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
    cx, cy = m[0] + m[2] / 2, m[1] + m[3] / 2
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 120, cy + 40, steps=6); await page.mouse.up(); await page.wait_for_timeout(150)
    c2 = await page.evaluate('OP.center')
    t.check(c2 == c, 'menggeser peta ikut memindahkan titik pusat')
    await page.mouse.click(cx - 60, cy - 30); await page.wait_for_timeout(150)
    c3 = await page.evaluate('OP.center')
    t.check(c3 != c and await page.evaluate("Math.abs(parseFloat(document.querySelector('#osmLat').value) - OP.center[1]) < 1e-6"), 'klik peta tidak memindahkan titik pusat')
    pin = await page.evaluate("(() => { const p = document.querySelector('#osmPin').getBoundingClientRect(); return [p.left + p.width / 2, p.top + p.height / 2]; })()")
    t.check(abs(pin[0] - (cx - 60)) < 2 and abs(pin[1] - (cy - 30)) < 2, f'penanda pusat tidak di titik klik {pin}')
    # kembali ke hasil pencarian
    await page.click('.osmres'); await page.wait_for_timeout(200)
    await page.click('#osmGo')
    for _ in range(80):
        await page.wait_for_timeout(150)
        if not await page.evaluate('S.busy') and await page.evaluate('S.layers.length > 0'): break
    t.check(await page.evaluate("S.layers.some(l => l.name === 'OSM_BANGUNAN' && l.role === 'wall')"), 'OSM tanpa bangunan')
    t.check(await page.evaluate('!!S.geoRef && S.basemap.on'), 'OSM tanpa georef/peta latar')
    g = await page.evaluate("[S.geoRef.origin, (() => { const b = planBBox(); return [b.x0, b.x1, b.y0, b.y1]; })()]")
    t.check(abs(g[0][1] + 7.7926) < 1e-9 and abs(g[0][0] - 110.3658) < 1e-9, f'titik asal koordinat ≠ titik pusat {g[0]}')
    t.check(g[1][0] >= -500.5 and g[1][1] <= 500.5 and g[1][1] - g[1][0] > 990, f'data tidak terpotong pada kotak 1000 m {g[1]}')
    # buka lagi: kotak berpusat di denah, lebar diingat
    await page.click('#btnOsm'); await page.wait_for_timeout(400)
    t.check(await page.evaluate("OP.width === 1000 && !document.querySelector('#osmRect').hidden"), 'buka lagi: kotak/lebar tidak diingat')
    await page.click('#osmCancel'); await page.wait_for_timeout(150)
    await page.evaluate("openStep('stepSeg')"); await page.click('#btnRunSeg'); await idle(page)
    # stasiun jauh dari jalan → pesan peringatan, tidak ada yang dipilih
    await later(page, 'osmStopsSelect()'); await ask_ok(page); await idle(page); await page.wait_for_timeout(300)
    t.check(await page.evaluate('S.sel.size') == 0 and 'Tidak ada segmen' in await toast_last(page), 'stasiun jauh: pesan tidak tepat')
    # stasiun tepat di tengah sebuah segmen
    ll = await page.evaluate("(() => { const L = S.seg.segs, i = 5; return Geo.localToLonLat((L[4*i]+L[4*i+2])/2, (L[4*i+1]+L[4*i+3])/2 + 10, S.geoRef.origin); })()")
    STATION['ll'] = (ll[1], ll[0])
    await later(page, 'osmStopsSelect()'); await ask_ok(page); await idle(page); await page.wait_for_timeout(300)
    STATION.clear()
    t.check(await page.evaluate('S.sel.size') >= 1, 'ambil stasiun OSM tidak memilih segmen')
    await later(page, 'catchmentFromSelection()'); await ask_ok(page)
    t.check(await page.evaluate("getStats(S.seg, 'PT_metric_step_depth').min") == 0, 'step depth dari stasiun OSM gagal')
    # simpan & muat ulang: georef & peta latar tetap
    proj = await page.evaluate('''(() => { let out = null; window.download = (n, t) => { out = t; }; return saveProject().then(() => out); })()''')
    await page.evaluate('(t) => loadProject(JSON.parse(t))', proj); await idle(page)
    t.check(await page.evaluate('!!S.geoRef && S.basemap.on && S.layers.some(l => l.osm)'), 'muat ulang proyek OSM kehilangan georef')
    t.fail += page.errs; await page.close()

async def sc_tours(b, t):
    page = await new_page(b)
    for tour in ['urban', 'building', 'upm']:
        await page.evaluate(f"tourStart('{tour}')"); await page.wait_for_timeout(400)
        steps = await page.evaluate('TR.tour.steps.length')
        for k in range(steps):
            box = await page.evaluate("(() => { const r = document.querySelector('#tourCard').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()")
            t.check(box[0] >= 0 and box[1] >= 0 and box[2] <= VW + 1 and box[3] <= VH + 1, f'kartu pemandu {tour} langkah {k + 1} keluar layar {box}')
            await page.click('#tourNext'); await page.wait_for_timeout(350)
        t.check(await page.evaluate("document.querySelector('#tourCard').hidden"), f'pemandu {tour} tidak selesai')
    t.fail += page.errs; await page.close()

async def sc_edge(b, t):
    page = await new_page(b)
    await page.evaluate('runSeg()'); await page.wait_for_timeout(200)
    t.check(len(await toast_last(page)) > 10, 'runSeg tanpa denah tanpa pesan')
    await page.evaluate("loadSample('gallery')"); await page.wait_for_timeout(500)
    await page.evaluate('runSeg()'); await page.wait_for_timeout(200)
    t.check('axial' in (await toast_last(page)).lower(), 'runSeg tanpa garis axial tanpa pesan')
    await page.evaluate('modelOpen()'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("document.querySelector('#modelModal').hidden"), 'model terbuka tanpa data')
    t.check(await page.evaluate('Geo.Stat.jenks([5,5,5,5], 8).length') == 1, 'jenks nilai sama')
    t.check(await page.evaluate('Geo.Stat.jenks([], 8).length') == 0, 'jenks kosong')
    await later(page, "loadSample('town')"); await ask_ok(page, 500)
    t.check(await page.evaluate("S.layers.some(l => l.role === 'axial')"), 'ganti contoh setelah konfirmasi gagal')
    await page.evaluate("openStep('stepSeg')"); await page.click('#btnRunSeg'); await idle(page)
    await page.evaluate("setActive('seg')")
    await page.evaluate('''(async () => { const f = new File(['a,b\\n1,2\\n'], 'x.csv'); await tableImportFile(f); })()''')
    t.check('kunci' in (await toast_last(page)).lower(), 'impor CSV tanpa kolom kunci tanpa pesan')
    await page.select_option('#modeSel', 'jenks'); await page.wait_for_timeout(200)
    await page.check('#cmpChk'); await page.evaluate("setActive('plan')"); await page.wait_for_timeout(200)
    t.check(not await page.evaluate('compareActive()'), 'berdampingan aktif di tab Denah')
    t.fail += page.errs; await page.close()

async def sc_failover(b, t):
    """Server OSM cadangan: pindah server otomatis, hedging, pecah petak, API OSM, sibuk, offline, batal."""
    import math
    def wm(q):
        s_, w_, n_, e_ = query_bbox(q); return (e_ - w_) * 111320 * math.cos(math.radians((s_ + n_) / 2))
    async def setup(policy):
        page = await new_page(b)
        log = []
        async def h(route):
            url = route.request.url; host = url.split('/')[2]
            q = unquote_plus(parse_qs(route.request.post_data)['data'][0])
            act = policy(host, q, wm(q), log)
            log.append((host, round(wm(q)), 'B' if '"building"' in q else 'J', act))
            H = {'Access-Control-Allow-Origin': '*'}
            try:
                if act.startswith('delay:'):
                    await asyncio.sleep(float(act[6:])); act = 'ok'
                if act == 'ok': await route.fulfill(status=200, body=json.dumps(overpass_mock(route.request.post_data)), headers={**H, 'Content-Type': 'application/json'})
                elif act == 'timeout_html': await route.fulfill(status=200, body='<?xml version="1.0"?><html><body><p><strong>Error</strong>: runtime error: Query timed out in "query" at line 3 after 76 seconds.</p></body></html>', headers={**H, 'Content-Type': 'text/html'})
                elif act == '504': await route.fulfill(status=504, body='Gateway Timeout', headers=H)
                elif act == '429': await route.fulfill(status=429, body='rate_limited', headers=H)
                elif act == 'garbage': await route.fulfill(status=200, body='<html>502 Bad Gateway</html>', headers={**H, 'Content-Type': 'text/html'})
                elif act == 'abort': await route.abort()
            except Exception: pass
        api_log = []
        async def h_api(route):
            api_log.append(route.request.url)
            try:
                if policy('api', '', 0, log) == 'abort': await route.abort()
                else: await route.fulfill(status=200, body=osm_api_xml(route.request.url), headers={'Access-Control-Allow-Origin': '*', 'Content-Type': 'text/xml'})
            except Exception: pass
        await page.unroute(is_overpass); await page.unroute(is_osm_api)
        await page.route(is_overpass, h); await page.route(is_osm_api, h_api)
        await page.evaluate("Object.assign(OVP, { hedge: 1500, timeout: 5000, timeoutTile: 4000, busyWait: 500, apiTimeout: 5000 }); 0")
        return page, log, api_log
    async def insert(page, width='1000', cancel_after=None):
        await page.click('#btnOsm'); await page.wait_for_timeout(300)
        await page.fill('#osmQ', 'Malioboro'); await page.click('#osmSearchBtn'); await page.wait_for_timeout(500)
        await page.click(f'#osmWChips button[data-w="{width}"]')
        await page.evaluate("document.querySelectorAll('.toast').forEach(x => x.remove())")
        t0 = time.time(); await page.click('#osmGo')
        if cancel_after:
            await page.wait_for_timeout(int(cancel_after * 1000)); await page.click('#ldCancel'); t0 = time.time()
        while time.time() - t0 < 90:
            await page.wait_for_timeout(100)
            if not await page.evaluate('S.busy'): break
        dt = time.time() - t0
        await page.wait_for_timeout(200)
        sig = await page.evaluate("S.layers.map(l => l.name + ':' + l.segs.length).sort().join(',')")
        toasts = ' | '.join(await page.evaluate("[...document.querySelectorAll('.toast')].map(x => x.innerText)"))
        return sig, toasts, dt
    ok_all = lambda host, q, w, log: 'ok'
    page, log, _ = await setup(ok_all)
    ref, toasts, dt = await insert(page)
    t.check('OSM_BANGUNAN' in ref and 'OSM_JALAN_UTAMA' in ref, f'acuan tanpa data {ref}')
    nb = sum(1 for x in log if x[2] == 'B')
    t.check(nb == 4 and sum(1 for x in log if x[2] == 'J') == 1, f'rencana petak 1000 m salah (bangunan {nb})')
    t.note(f'acuan {ref} · {len(log)} permintaan · {dt:.1f} s'); t.fail += [e for e in page.errs if 'Failed to load resource' not in e]; await page.close()

    # A. kasus pengguna: server utama menjawab "runtime error: Query timed out" (HTML) → pindah server
    page, log, _ = await setup(lambda host, q, w, log: 'timeout_html' if host == 'overpass-api.de' else 'ok')
    sig, toasts, dt = await insert(page)
    order = await page.evaluate("JSON.parse(localStorage.getItem('sr_overpass_order') || '[]')[0] || ''")
    t.check(sig == ref and 'maps.mail.ru' in toasts and 'mail.ru' in order, f'A: tidak pindah server ({sig} · {toasts[:160]} · {order})')
    t.fail += [e for e in page.errs if 'Failed to load resource' not in e]; await page.close()

    # B. semua server kelebihan beban untuk area > 600 m → area dipecah, hasil sama persis (tanpa kembar)
    page, log, _ = await setup(lambda host, q, w, log: '504' if w > 600 else 'ok')
    sig, toasts, dt = await insert(page, '2000')
    page2, log2, _ = await setup(ok_all); ref2, _, _ = await insert(page2, '2000'); await page2.close()
    t.check(sig == ref2 and any(x[1] <= 600 and x[2] == 'J' and x[3] == 'ok' for x in log), f'B: pecah petak gagal ({sig} vs {ref2})')
    t.note(f'B: 2000 m dengan semua server menolak > 600 m → {sum(1 for x in log if x[3] == "ok")} petak berhasil, {dt:.1f} s')
    t.fail += [e for e in page.errs if 'Failed to load resource' not in e]; await page.close()

    # C. semua server Overpass rusak untuk bangunan → petak bangunan diambil dari API utama OSM
    page, log, api_log = await setup(lambda host, q, w, log: 'garbage' if '"building"' in q else 'ok')
    sig, toasts, dt = await insert(page)
    t.check(sig == ref and 'api.openstreetmap.org' in toasts and len(api_log) == 4, f'C: cadangan API OSM gagal ({sig} · {len(api_log)} · {toasts[:120]})')
    t.fail += [e for e in page.errs if 'Failed to load resource' not in e]; await page.close()

    # D. hedging: server pertama lambat → server kedua ikut dicoba dan dipakai
    page, log, _ = await setup(lambda host, q, w, log: 'delay:4.5' if host == 'overpass-api.de' else 'ok')
    sig, toasts, dt = await insert(page)
    t.check(sig == ref and dt < 4.2 and 'maps.mail.ru' in toasts, f'D: hedging tidak bekerja ({dt:.1f} s · {toasts[:120]})')
    t.fail += [e for e in page.errs if 'Failed to load resource' not in e]; await page.close()

    # E. semua server sibuk (429) untuk 8 permintaan pertama → tunggu, coba lagi, berhasil
    page, log, _ = await setup(lambda host, q, w, log: '429' if len(log) < 8 else 'ok')
    sig, toasts, dt = await insert(page)
    t.check(sig == ref, f'E: tidak pulih dari server sibuk ({sig} · {toasts[:160]})')
    t.fail += [e for e in page.errs if 'Failed to load resource' not in e]; await page.close()

    # F. tanpa internet: semua server & API tidak bisa dihubungi → pesan jelas, jendela OSM terbuka lagi
    page, log, api_log = await setup(lambda host, q, w, log: 'abort')
    sig, toasts, dt = await insert(page)
    st = await page.evaluate("[S.busy, document.querySelector('#osmModal').hidden, S.layers.length]")
    t.check('tidak ada server OSM yang bisa dihubungi' in toasts and st == [False, False, 0] and dt < 15, f'F: offline ({st} · {dt:.1f} s · {toasts[:160]})')
    t.fail += [e for e in page.errs if 'Failed to load resource' not in e and 'tidak ada server OSM' not in e]; await page.close()

    # G. batal saat menunggu server lambat
    page, log, _ = await setup(lambda host, q, w, log: 'delay:8')
    sig, toasts, dt = await insert(page, cancel_after=1.0)
    t.check('dibatalkan' in toasts and dt < 2 and not await page.evaluate('S.busy'), f'G: batal tidak segera ({dt:.1f} s · {toasts[:120]})')
    t.fail += [e for e in page.errs if 'Failed to load resource' not in e]; await page.close()

SNAP_JS = """(() => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { const el = n.parentElement; if (!el || /SCRIPT|STYLE/.test(el.tagName) || el.closest('#statusMsg, .toast')) continue; out.push(n.nodeValue); }
  for (const el of document.querySelectorAll('[title],[placeholder],[aria-label]')) if (!el.closest('.toast')) for (const a of ['title', 'placeholder', 'aria-label']) { const v = el.getAttribute(a); if (v) out.push(a + '=' + v); }
  return out; })()"""
ID_WORDS_JS = "(t => (t.match(/\\b(dan|yang|untuk|dengan|tidak|belum|Jalankan|Buka|Simpan|analisis|garis|peta|denah|ukuran|lalu)\\b/g) || []).length)"
async def visible_text(page):
    return await page.evaluate("[...document.querySelectorAll('#leftPanel, #rightPanel, .topbar, footer.status')].map(e => e.innerText).join('\\n')")
async def sc_lang(b, t):
    page = await new_page(b)
    await page.evaluate("localStorage.removeItem('sr_lang'); i18nSet('id')"); await page.wait_for_timeout(200)
    a0 = await page.evaluate(SNAP_JS); id0 = await page.evaluate(f"{ID_WORDS_JS}(document.body.innerText)")
    t.check(await page.evaluate("document.querySelector('#langSw button.on').dataset.lang") == 'id', 'tombol ID tidak aktif saat awal')
    await page.click('#langSw button[data-lang=en]'); await page.wait_for_timeout(400)
    t.check(await page.evaluate("document.documentElement.lang") == 'en' and await page.evaluate("LANG") == 'en', 'bahasa tidak berganti ke EN')
    t.check('Open file' in await page.inner_text('#btnOpen'), 'tombol Buka file tidak diterjemahkan')
    mb = await page.evaluate("[...document.querySelectorAll('#menubar > button')].map(b => b.textContent.trim())")
    t.check('View' in mb and 'Analysis' in mb and 'Report' in mb, f'baris menu tidak diterjemahkan: {mb}')
    vt = await visible_text(page); en_words = await page.evaluate(f"{ID_WORDS_JS}({json.dumps(vt)})")
    t.check(en_words <= 3, f'masih {en_words} kata Indonesia di panel EN (ID: {id0})')
    # kembali ke ID: teks statis harus pulih persis
    await page.click('#langSw button[data-lang=id]'); await page.wait_for_timeout(400)
    a1 = await page.evaluate(SNAP_JS)
    diff = [(x, y) for x, y in zip(a0, a1) if x != y]
    t.check(len(a0) == len(a1) and not diff, f'teks ID tidak pulih: {len(a0)}≠{len(a1)} {diff[:3]}')
    # dengan hasil analisis: kota contoh, axial + segmen, lalu ganti bahasa bolak-balik
    await page.evaluate("loadSample('town')"); await page.wait_for_timeout(600)
    await page.evaluate("openStep('stepAxial')"); await page.fill('#axRadii', 'n,3'); await page.click('#btnRunAxial'); await idle(page)
    await page.evaluate('upmPresetSOP()'); await page.click('#btnRunSeg'); await idle(page)
    await page.evaluate("S.sel.clear(); S.sel.add(3); refreshAll(); upmRender(); requestDraw()"); await page.wait_for_timeout(300)
    b0 = await page.evaluate(SNAP_JS)
    await page.click('#langSw button[data-lang=en]'); await page.wait_for_timeout(600)
    await page.click('#langSw button[data-lang=id]'); await page.wait_for_timeout(600)
    b1 = await page.evaluate(SNAP_JS)
    from collections import Counter
    dd = list((Counter(b0) - Counter(b1)).items())[:3] + list((Counter(b1) - Counter(b0)).items())[:3]
    t.check(not dd, f'teks ID (dengan hasil analisis) tidak pulih: {dd}')
    await page.click('#langSw button[data-lang=en]'); await page.wait_for_timeout(600)
    sel = await page.inner_text('#selInfo') if await page.locator('#selInfo').count() else ''
    concl = await page.inner_text('#conclBody')
    t.check(await page.evaluate(f"{ID_WORDS_JS}({json.dumps(concl)})") == 0 and len(concl) > 30, f'kartu kesimpulan tidak EN: {concl[:120]}')
    # pesan saat EN
    await page.click('#btnRunAxial'); await idle(page)
    msg = await toast_last(page)
    t.check('finished' in msg or 'Axial analysis' in msg, f'pesan analisis tidak EN: {msg[:140]}')
    await page.keyboard.press('F1'); await page.wait_for_timeout(300)
    hb = await page.evaluate("document.querySelector('#helpModal').innerText")
    t.check('Quick workflow' in hb or 'workflow' in hb.lower(), f'panduan tidak EN: {hb[:100]}')
    await page.keyboard.press('Escape'); await page.wait_for_timeout(150)
    # menu dalam EN
    await page.locator('#menubar > button').nth(0).click(); await page.wait_for_timeout(150)
    mi = await page.evaluate("[...document.querySelectorAll('.menupanel .mi')].map(m => m.textContent).join(' | ')")
    t.check('Save project' in mi and 'Simpan' not in mi, f'menu File tidak EN: {mi[:160]}')
    await page.keyboard.press('Escape')
    # info (i) dalam EN
    await page.evaluate("openStep('stepSeg')"); await page.wait_for_timeout(200)
    await page.locator('#stepSeg .ib').first.click(); await page.wait_for_timeout(150)
    ib = await page.evaluate("document.querySelector('#infoBody').textContent")
    t.check(await page.evaluate(f"{ID_WORDS_JS}({json.dumps(ib)})") <= 1 and len(ib) > 40, f'penjelasan (i) tidak EN: {ib[:120]}')
    await page.keyboard.press('Escape')
    # muat ulang: pilihan bahasa diingat
    await page.reload(); await page.wait_for_timeout(700)
    t.check(await page.evaluate('LANG') == 'en' and 'Open file' in await page.inner_text('#btnOpen'), 'pilihan EN tidak diingat setelah muat ulang')
    await page.click('#langSw button[data-lang=id]'); await page.wait_for_timeout(300)
    t.check('Buka file' in await page.inner_text('#btnOpen'), 'kembali ke ID gagal setelah muat ulang')
    t.note(f'{len(a0)} teks statis pulih persis; {len(b0)} teks dengan hasil analisis')
    t.fail += page.errs; await page.close()

async def sc_report(b, t):
    page = await new_page(b)
    await page.evaluate("openStep('stepUpm')"); await page.click('#upmSample'); await page.wait_for_timeout(700)
    await page.evaluate("openStep('stepAxial')"); await page.fill('#axRadii', 'n,3'); await page.click('#btnRunAxial'); await idle(page)
    await page.evaluate('upmPresetSOP()'); await page.click('#btnRunSeg'); await idle(page)
    await page.evaluate("setTool('gate')")
    await page.evaluate("""(() => { const L = S.seg.segs, n = S.seg.N; for (let k = 0; k < 40; k++) { const i = Math.floor((k + 0.5) * n / 40); gateClick((L[4*i]+L[4*i+2])/2, (L[4*i+1]+L[4*i+3])/2); } setTool('select'); })()""")
    await page.evaluate('upmPracticeData()')
    await page.evaluate("modelOpen()"); await page.wait_for_timeout(250)
    await page.select_option('#mdY', 'Latihan_Dewasa_0910_5min')
    await page.fill('#mdXq', 'NACH R800 metric'); await page.wait_for_timeout(80); await page.check('#mdXs input[data-x="NACH R800 metric"]')
    await page.fill('#mdXq', ''); await page.click('#mdFit'); await page.wait_for_timeout(300); await page.click('#mdClose')
    await page.evaluate("setActive('seg')"); await page.wait_for_timeout(300)
    concl = await page.inner_text('#conclBody')
    t.check(len(concl) > 60 and ('NACH' in concl or 'Choice' in concl or 'integrasi' in concl.lower()), f'kartu kesimpulan kosong: {concl[:120]}')
    # menu Laporan → jendela pratinjau A4
    await page.click('#menubar > button:has-text("Laporan")'); await page.wait_for_timeout(150)
    await page.locator('.menupanel .mi').first.click()
    for _ in range(300):
        await page.wait_for_timeout(200)
        if not await page.evaluate('S.busy') and await page.evaluate('(RP.html || "").length > 0'): break
    t.check(not await page.evaluate("document.querySelector('#reportModal').hidden"), 'jendela laporan tidak terbuka')
    await page.wait_for_timeout(500)
    st = await page.evaluate("""(() => { const d = document.querySelector('#rpFrame').contentDocument; const tx = d.body.innerText;
      return { h1: [...d.querySelectorAll('h1')].map(h => h.textContent), imgs: d.querySelectorAll('img').length, svgs: d.querySelectorAll('svg').length, tables: d.querySelectorAll('table').length, eqs: d.querySelectorAll('.eq').length,
        page: /size:\\s*A4/.test(d.documentElement.outerHTML), edit: d.body.isContentEditable || !!d.querySelector('[contenteditable]'),
        kw: ['Metode', 'Validasi', 'Kesimpulan', 'Intelligibility', 'Jarque', 'Breusch', 'Cook', 'VIF', 'R²', 'Daftar pustaka', 'Hillier'].filter(k => !tx.includes(k)) }; })()""")
    t.check(st['imgs'] >= 2 and st['svgs'] >= 2 and st['tables'] >= 4 and st['eqs'] >= 4, f'isi laporan kurang: {st}')
    t.check(st['page'] and st['edit'], f'laporan bukan A4 / tidak bisa diedit: {st}')
    t.check(not st['kw'], f'bagian laporan tidak ada: {st["kw"]}')
    # laporan bahasa Inggris
    await page.select_option('#rpLang', 'en')
    for _ in range(300):
        await page.wait_for_timeout(200)
        if not await page.evaluate('S.busy') and await page.evaluate("(RP.html || '').includes('<html lang=' + String.fromCharCode(34) + 'en')"): break
    await page.wait_for_timeout(400)
    en = await page.evaluate("document.querySelector('#rpFrame').contentDocument.body.innerText")
    miss = [k for k in ['Method', 'Validation', 'Conclusion', 'References', 'Figure', 'Table'] if k not in en]
    t.check(not miss, f'laporan EN tanpa: {miss}')
    t.check(await page.evaluate(f"{ID_WORDS_JS}({json.dumps(en)})") <= 15, 'laporan EN masih banyak kata Indonesia')
    # unduh HTML
    await page.click('#rpHtml'); await page.wait_for_timeout(200)
    dl = await page.evaluate('window.__dl.map(d => d[0])')
    t.check(any(x.endswith('_laporan.html') for x in dl), f'unduh laporan gagal: {dl}')
    await page.click('#rpClose'); await page.wait_for_timeout(150)
    t.check(await page.evaluate("document.querySelector('#reportModal').hidden"), 'jendela laporan tidak tertutup')
    t.note(f"{len(st['h1'])} bab · {st['imgs']} peta · {st['svgs']} grafik · {st['tables']} tabel · {st['eqs']} rumus")
    t.fail += page.errs; await page.close()

async def sc_update(b, t):
    page = await new_page(b)
    build = await page.evaluate('APP_BUILD')
    t.check(await page.evaluate('updEnabled()'), f'pemeriksaan pembaruan tidak aktif (build {build})')
    state = {'build': build}
    async def h_ver(route): await route.fulfill(status=200, body=json.dumps({'version': '9.9.9', 'build': state['build'], 'date': '2026-12-08', 'notes': ['Fitur baru A', 'Perbaikan B']}), headers={'Content-Type': 'application/json'})
    await page.route(re.compile(r'.*/version\.json.*'), h_ver)
    # build sama → tidak ada pop-up; manual → pesan "sudah terbaru"
    await page.evaluate('updCheck(false)'); await page.wait_for_timeout(300)
    t.check(await page.evaluate("document.querySelector('#updBox').hidden && document.querySelector('#updPill').hidden"), 'pop-up muncul padahal versi sama')
    await page.evaluate('updCheck(true)'); await page.wait_for_timeout(300)
    t.check('terbaru' in await toast_last(page), 'pemeriksaan manual tanpa pesan "sudah terbaru"')
    # build berbeda → pop-up + catatan + tombol
    state['build'] = 'zzzz0000'
    await page.evaluate('updCheck(false)'); await page.wait_for_timeout(300)
    box = await page.evaluate("(() => { const b = document.querySelector('#updBox'); return [b.hidden, b.innerText]; })()")
    t.check(not box[0] and '9.9.9' in box[1] and 'Fitur baru A' in box[1], f'pop-up pembaruan tidak tampil: {box}')
    t.check(await page.locator('#updGo').is_visible() and await page.locator('#updLater').is_visible(), 'tombol Refresh/Nanti tidak ada')
    # Nanti → pop-up tertutup, penanda di bilah status tetap; tidak muncul lagi otomatis
    await page.click('#updLater'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("document.querySelector('#updBox').hidden && !document.querySelector('#updPill').hidden"), 'Nanti: pop-up/penanda salah')
    await page.evaluate('updCheck(false)'); await page.wait_for_timeout(300)
    t.check(await page.evaluate("document.querySelector('#updBox').hidden"), 'pop-up muncul lagi padahal ditunda')
    await page.click('#updPill'); await page.wait_for_timeout(200)
    t.check(not await page.evaluate("document.querySelector('#updBox').hidden"), 'klik penanda tidak membuka pop-up')
    # pop-up dalam EN
    await page.evaluate("i18nSet('en')"); await page.wait_for_timeout(300)
    tx = await page.inner_text('#updBox')
    t.check('Refresh' in tx and 'available' in tx.lower(), f'pop-up tidak EN: {tx[:120]}')
    await page.evaluate("i18nSet('id')"); await page.wait_for_timeout(200)
    # Refresh: dengan denah terbuka → konfirmasi; pilih "Refresh tanpa menyimpan" → halaman dimuat ulang
    await page.evaluate("loadSample('town')"); await page.wait_for_timeout(500)
    await page.evaluate('window.__marker = 1'); await page.click('#updGo')
    await page.wait_for_selector('#askModal:not([hidden])', timeout=5000)
    await page.click('#askBtns .btn:has-text("tanpa menyimpan")')
    await page.wait_for_timeout(1500)
    t.check(await page.evaluate('typeof window.__marker') == 'undefined', 'Refresh tidak memuat ulang halaman')
    t.check('v=' not in await page.evaluate('location.search'), 'parameter ?v= tidak dibersihkan setelah refresh')
    t.fail += [e for e in page.errs if 'Failed to load resource' not in e]; await page.close()

SCENARIOS = [('Asap: menu, (i), bantuan, tooltip', sc_smoke), ('Tutorial bangunan (VGA, isovist, agen, ekspor)', sc_building),
             ('Tutorial kota (unlink, axial, segmen, rumus, kolom)', sc_urban), ('UPM 10 tahap + desain usulan', sc_upm),
             ('Peta OSM + halte (tiruan)', sc_osm), ('Server OSM cadangan (pindah server, pecah petak, API, sibuk, offline, batal)', sc_failover), ('Pemandu (3 tur)', sc_tours), ('Kasus tepi & pesan galat', sc_edge),
             ('Bahasa ID/EN', sc_lang), ('Laporan A4 (ID & EN)', sc_report), ('Notifikasi pembaruan + Refresh', sc_update)]

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox']) if CHROME else await p.chromium.launch()
        for rep in range(REPEAT):
            for name, fn in SCENARIOS:
                if ONLY and ONLY not in name: continue
                t = T(name); t0 = time.time()
                try: await asyncio.wait_for(fn(b, t), timeout=240)
                except Exception as e: t.fail.append('EXCEPTION: ' + ''.join(traceback.format_exception_only(type(e), e)).strip()[:400])
                RESULTS.append((rep + 1, name, t, time.time() - t0))
                status = 'LULUS' if not t.fail else 'GAGAL'
                print(f'[{rep + 1}] {status:5s} {name} ({time.time() - t0:.1f} s)' + (' · ' + '; '.join(t.notes) if t.notes else ''), flush=True)
                for f in t.fail: print('      -', f[:300], flush=True)
        await b.close()
    if LANG_UI == 'en':
        with open(MISS_OUT, 'w', encoding='utf8') as f: f.write('\n'.join(sorted(MISS)))
        with open(MISS_OUT.replace('.txt', '_dom.txt'), 'w', encoding='utf8') as f: f.write('\n'.join(sorted(DOM)))
        print(f'teks tanpa terjemahan (EN): {len(MISS)} → {MISS_OUT}; teks tampil: {len(DOM)}')
    bad = sum(1 for r in RESULTS if r[2].fail)
    print(f'\nRINGKASAN: {len(RESULTS) - bad}/{len(RESULTS)} skenario lulus')
if __name__ == '__main__': asyncio.run(main())
