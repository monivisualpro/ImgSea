# v37: a model you add yourself can be marked "edits by instruction" (Qwen-Image Edit etc.).
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from h import ok, report
MOCK=open('mock.js').read()
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1400,'height':950}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("window.__custom=true;"); pg.add_init_script(MOCK); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2200)
    pg.get_by_role('tab',name='Settings',exact=True).click(); pg.wait_for_timeout(900)
    t=pg.get_by_test_id('edit-toggle-m1')
    ok('a custom model card has the "Edits by instruction" switch, off by default', t.count()==1 and not t.is_checked())
    t.click(force=True); pg.wait_for_timeout(300)
    u=pg.evaluate('window.__updCustom')
    ok('turning it on tells the app (id, edit=true)', u and u['id']=='m1' and u['edit']==True, u)
    pg.get_by_role('button',name='+ Add my own model').click(); pg.wait_for_timeout(400)
    ok('the add dialog has the edit tick box', pg.get_by_test_id('import-edit').count()==1 and pg.get_by_test_id('import-maxrefs').count()==0)
    pg.get_by_test_id('import-edit').check(); pg.wait_for_timeout(200)
    pg.get_by_test_id('import-maxrefs').fill('2')
    d=pg.get_by_test_id('import-dialog'); d.get_by_role('button',name='Separate parts').click()
    d.get_by_role('button',name='Browse…').first.click(); pg.wait_for_timeout(200)
    pg.get_by_test_id('import-add').click(); pg.wait_for_timeout(600)
    im=pg.evaluate('window.__import')
    ok('Add sends edit=true and the picture count', im and im['edit']==True and im['maxRefs']==2, im)
    ok('no script errors', not errs, errs)
    b.close()
report()
