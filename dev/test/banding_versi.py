"""Bukti hasil analisis tidak berubah: semua kolom hasil versi LAMA dan BARU dibandingkan bit demi bit.
    python dev/test/serve.py 8771 1 <folder public versi lama> &
    python dev/test/serve.py 8772 1 public &
    python dev/test/banding_versi.py URL_LAMA URL_BARU [jumlah_worker]
Pakai 1 worker (bawaan): urutan penjumlahan Choice tetap, jadi selisih harus 0."""
import asyncio, os, sys
from playwright.async_api import async_playwright
OLD = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8771/index.html'
NEW = sys.argv[2] if len(sys.argv) > 2 else 'http://127.0.0.1:8772/index.html'
WORKERS = int(sys.argv[3]) if len(sys.argv) > 3 else 1
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
HASH="""window.__h=(M)=>{const o={};if(!M)return o;for(const n of M.attrNames){const a=Float64Array.from(M.attrs.get(n));const u=new Uint32Array(a.buffer);let h=0xcbf29ce484222325n;let h1=0x811c9dc5,h2=5381;for(let i=0;i<u.length;i++){h1=Math.imul(h1^u[i],16777619)>>>0;h2=(Math.imul(h2,33)^u[i])>>>0;}o[n]=a.length+':'+h1.toString(16)+h2.toString(16);}return o;};0"""
async def idle(pg):
  await pg.wait_for_timeout(60)
  await pg.wait_for_function("!S.busy && !S.agents",timeout=60000); await pg.wait_for_timeout(120)
async def setup(b,u):
  pg=await b.new_page(viewport={'width':1400,'height':850}); pg.errs=[]
  pg.on('pageerror',lambda e:pg.errs.append(str(e)))
  await pg.add_init_script("localStorage.setItem('sr_autosave','off');localStorage.setItem('sr_netguard','off')")
  await pg.goto(u); await pg.wait_for_timeout(600); await pg.evaluate(HASH); await pg.evaluate(f'Pool.size = {WORKERS}; 0'); return pg
async def gallery(pg):
  out={}
  await pg.evaluate("loadSample('gallery')"); await pg.evaluate("changeGrid(0.5);fillAt(20,12,true);$('#vgaIso').checked=true;0")
  await pg.evaluate("(runVGA(),0)"); await idle(pg); out['vga']=await pg.evaluate("__h(S.vga)")
  for k in ['visual','metric','angular']:
    await pg.evaluate("S.sel.clear();[100,400].forEach(i=>S.sel.add(i));0"); await pg.evaluate(f"(vgaStepDepth('{k}'),0)"); await idle(pg)
  await pg.evaluate("S.sel.clear();$('#agSpeed').value='0';(startAgents(),0)"); await idle(pg); out['vga+step+agen']=await pg.evaluate("__h(S.vga)")
  return out
async def town(pg):
  out={}
  await pg.evaluate("resetAll();loadSample('town')"); await pg.wait_for_timeout(100)
  await pg.evaluate("$('#axFull').checked=true;0")
  for m in ['official','exact']:
    for c in ['true','false']:
      await pg.evaluate(f"S.axial=null;$('#axChoiceMode').value='{m}';$('#axCompat').checked={c};(runAxial(),0)"); await idle(pg)
      out[f'axial {m} compat={c}']=await pg.evaluate("__h(S.axial)")
  await pg.evaluate("S.sel.clear();S.sel.add(3);(axialStepDepth(),0)"); await idle(pg); out['axial step']=await pg.evaluate("__h(S.axial)")
  for t in ['tulip','angular','topological','metric']:
    await pg.evaluate(f"S.seg=null;$('#segType').value='{t}';syncSegType();$('#segWeighted').checked={'true' if t=='tulip' else 'false'};$('#segRadii').value='n,150';(runSeg(),0)"); await idle(pg)
    out['segmen '+t]=await pg.evaluate("__h(S.seg)")
  for k in ['angular','topological','metric']:
    await pg.evaluate(f"S.sel.clear();S.sel.add(5);segStepDepth('{k}');0"); await idle(pg)
  out['segmen step']=await pg.evaluate("__h(S.seg)")
  return out
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=CHROME if os.path.exists(CHROME) else None); T=0; bad=0
    pages=[await setup(b,OLD),await setup(b,NEW)]
    for f in (gallery,town):
      A=await f(pages[0]); B=await f(pages[1])
      for k in A:
        d=[n for n in set(A[k])|set(B[k]) if A[k].get(n)!=B[k].get(n)]; T+=len(A[k]); bad+=len(d)
        print(f"{k:32s} kolom {len(A[k]):3d}  beda {len(d)} {d[:4]}")
    print('total kolom',T,'beda',bad,'galat',[x.errs for x in pages])
    await b.close()
if __name__=='__main__': asyncio.run(main())
