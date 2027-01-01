"""Tahap C: jalankan VGA di SintaksRuang (browser) pada denah yang sama, lalu bandingkan dengan CSV depthmapXcli.
python3 cmp_vga.py <url> <folder_data> <keluaran.json>
Kasus: (nama, sel, titik isi, pasangan gabung, csv depthmapX)."""
import asyncio, json, os, sys, time
from playwright.async_api import async_playwright

URL, DATA, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
CASES = [
    ('galeri', 1, [(20, 12)], [], 'dmx_vga_g1.csv'),
    ('lantai', 0.8, [(1.5, 1.5), (21.5, 1.5)], [(1.5, 1.5, 21.5, 1.5), (14.5, 10.5, 34.5, 10.5)], 'dmx_vga_g08.csv'),
    ('rumah', 0.5, [(1.6, 1.6)], [], 'dmx_vga_g05.csv'),
    ('kawasan', 2, [(2, 2)], [], 'dmx_vga_g2.csv'),
]
if len(sys.argv) > 4:
    CASES = [c for c in CASES if c[0] in sys.argv[4].split(',')]
# dua kali jalan: (radius visual, metrik R, sudut R, global, lokal)
RUNS = [('n', 'n', 'n', True, True), ('3', '10', 'n', True, False)]


async def wait_idle(page, t=1800):
    t0 = time.time()
    await page.wait_for_timeout(300)
    while time.time() - t0 < t:
        if await page.evaluate("!$('#askModal').hidden"):
            await page.click('#askBtns .btn.primary')
        if not await page.evaluate('S.busy'):
            await page.wait_for_timeout(300)
            if not await page.evaluate('S.busy'):
                return time.time() - t0
        await page.wait_for_timeout(250)
    raise RuntimeError('timeout')


async def main():
    res = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for name, g, fills, merges, ref in CASES:
            ctx = await b.new_context(viewport={'width': 1500, 'height': 950})
            page = await ctx.new_page()
            errs = []
            page.on('pageerror', lambda e: errs.append(str(e)))
            await page.add_init_script("localStorage.setItem('sr_netguard','off'); localStorage.setItem('sr_autosave','off'); localStorage.setItem('sr_welcome','0');")
            await page.goto(URL)
            await page.wait_for_function('typeof VB !== "undefined" && typeof runVGA === "function"')
            dxf = open(os.path.join(DATA, name, 'plan.dxf')).read()
            refcsv = open(os.path.join(DATA, name, ref)).read()
            await page.evaluate("""(t) => { const r = Geo.parseDXF(t); resetAll();
                for (const l of Array.from(r.layers.values()).filter(l => l.segs.length)) addLayer(l.name, l.segs, 'wall');
                S.units = 'meter'; zoomFit(); refreshAll(); }""", dxf)
            await page.evaluate(f"openStep('stepVGA'); changeGrid({g});")
            await page.wait_for_timeout(300)
            for (x, y) in fills:
                await page.evaluate(f'fillAt({x}, {y}, true)')
                await page.wait_for_timeout(200)
            if merges:
                await page.evaluate("setTool('vmerge')")
                for (x1, y1, x2, y2) in merges:
                    await page.evaluate(f'vmClick({x1}, {y1}); vmClick({x2}, {y2})')
                await page.evaluate("setTool('select')")
            out = []
            for (rv, rm, ra, gl, lo) in RUNS:
                await page.evaluate(f"""$('#vgaGlobal').checked = {str(gl).lower()}; $('#vgaLocal').checked = {str(lo).lower()};
                    $('#vgaIso').checked = false; if ($('#vgaThru')) $('#vgaThru').checked = false;
                    $('#vgaMetric').checked = true; $('#vgaAngular').checked = {str(ra == 'n' and rv == 'n').lower()};
                    $('#vgaRadius').value = '{rv}'; $('#vgaMetricR').value = '{rm}'; $('#vgaAngularR').value = '{ra}';""")
                t0 = time.time()
                await page.evaluate('setTimeout(runVGA, 0)')
                secs = await wait_idle(page)
                r = await page.evaluate("""(csv) => { const A = VB.appTable('vga'); const D = VB.parseTable(csv); const c = VB.compare(A, D, 'vga');
                    return { n: S.vga.n, merges: (S.vgaMerges || []).length, run: rpLastRun('vga'), matched: c.matched, onlyApp: c.onlyApp, onlyDx: c.onlyDx,
                      cols: c.cols.map(x => ({ col: x.col, n: x.n, same: x.same, maxAbs: x.maxAbs, maxRel: x.maxRel, p99: x.p99, r2: x.r2, worst: x.worst })),
                      app: A.head.join(',') + '\\n' + A.rows.map(r => r.join(',')).join('\\n') }; }""", refcsv)
                app_csv = r.pop('app')
                with open(os.path.join(DATA, name, f'app_vga_{rv}_{rm}.csv'), 'w') as f:
                    f.write(app_csv + '\n')
                r['secs'] = round(secs, 2)
                r['radius'] = [rv, rm, ra]
                out.append(r)
                print(name, rv, rm, 'sel', r['n'], 'cocok', r['matched'], 'detik', r['secs'], flush=True)
                for c in r['cols']:
                    flag = '' if c['same'] == c['n'] else '  <-- BEDA'
                    print(f"   {c['col']:<48} {c['same']}/{c['n']}  maxRel {c['maxRel']:.2e}{flag}", flush=True)
            res[name] = {'runs': out, 'errors': errs}
            await ctx.close()
        await b.close()
    json.dump(res, open(OUT, 'w'), indent=1)


asyncio.run(main())
