"""Chat engine card: download-by-hand buttons + install guide. Needs the dev server on :4174."""
import os
res=[]
def ok(n,c,x=''): res.append((n,bool(c),x)); print('PASS' if c else 'FAIL',n,'' if c else x)
from playwright.sync_api import sync_playwright
MOCK=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','a11y','mock.js')).read()
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1400,'height':1000}); pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(MOCK+"\nwindow.__opened=[];")
    pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2000)
    pg.get_by_role('tab',name='Settings',exact=True).click(); pg.get_by_role('tab',name='Environment',exact=True).click(); pg.wait_for_timeout(1500)
    d=pg.get_by_test_id('chat-engine-manual')
    ok('guide is present and collapsed', d.count()==1 and d.get_attribute('open') is None)
    d.locator('summary').click(); pg.wait_for_timeout(800)
    ok('latest tag shown', 'b9999' in pg.get_by_test_id('manual-tag').inner_text())
    ok('a button per build', pg.get_by_test_id('manual-cuda12').count()==1 and pg.get_by_test_id('manual-cpu').count()==1)
    ok('CUDA has its runtime button', 'CUDA runtime' in pg.get_by_test_id('manual-cuda12').inner_text())
    ok('release page button', pg.get_by_test_id('manual-page').count()==1)
    ok('install steps mention unzip and locate', all(w in pg.get_by_test_id('manual-steps').inner_text() for w in ['Extract All','Locate llama-server','Open folder']))
    ok('no page errors', not errs, str(errs))
    b.close()
raise SystemExit(0 if all(c for _,c,_ in res) else 1)
