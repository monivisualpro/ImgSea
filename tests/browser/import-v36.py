# v36: Add my own model: all parts, copy / move / keep in place, errors (mocked window.studio).
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from h import ok, report
MOCK=open('mock.js').read()
def boot(p, extra=''):
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1400,'height':950}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(extra); pg.add_init_script(MOCK); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2200)
    pg.get_by_role('tab',name='Settings',exact=True).click(); pg.wait_for_timeout(900)
    pg.get_by_role('button',name='+ Add my own model').click(); pg.wait_for_timeout(400)
    return b,pg,errs
with sync_playwright() as p:
    b,pg,errs=boot(p)
    d=pg.get_by_test_id('import-dialog')
    ok('the dialog opens with one-file mode', d.is_visible() and 'checkpoint' in d.inner_text().lower())
    ok('Add is disabled until a file is chosen', pg.get_by_test_id('import-add').is_disabled())
    d.get_by_role('button',name='Separate parts').click(); pg.wait_for_timeout(200)
    txt=d.inner_text().lower()
    ok('separate parts offers every part incl. CLIP-G, T5-XXL and tokenizer', all(t in txt for t in ['diffusion model','vae','text encoder','vision encoder','clip-l','clip-g','t5-xxl','tokenizer file']), txt[:200])
    ok('Add stays disabled with only optional parts', (d.get_by_role('button',name='Browse…').nth(1).click() or True) and pg.get_by_test_id('import-add').is_disabled())
    d.get_by_role('button',name='Browse…').nth(0).click(); pg.wait_for_timeout(300)
    ok('choosing the diffusion model enables Add', pg.get_by_test_id('import-add').is_enabled())
    ok('Copy is the default way', pg.get_by_test_id('import-copy').is_checked())
    pg.get_by_test_id('import-move').check(); pg.wait_for_timeout(100)
    pg.get_by_test_id('import-add').click(); pg.wait_for_timeout(700)
    pg.wait_for_timeout(100)
    imp=pg.evaluate('window.__import')
    ok('Add sends the parts and the chosen way', imp and imp['mode']=='move' and 'diffusion' in imp['files'] and 'vae' in imp['files'], str(imp))
    ok('the dialog closes after success', pg.get_by_test_id('import-dialog').count()==0)
    ok('no script errors', not errs, errs)
    b.close()
with sync_playwright() as p:
    b,pg,errs=boot(p,"window.__importResult={ok:false,error:'The diffusion model was not found.'};")
    pg.get_by_test_id('import-dialog').get_by_role('button',name='Browse…').first.click(); pg.wait_for_timeout(300)
    pg.get_by_test_id('import-add').click(); pg.wait_for_timeout(600)
    ok('a failed import shows the reason and keeps the dialog open', pg.get_by_test_id('import-error').is_visible() and 'not found' in pg.get_by_test_id('import-error').inner_text() and pg.get_by_test_id('import-dialog').is_visible())
    b.close()
with sync_playwright() as p:
    b,pg,errs=boot(p,"window.__importDelay=1500;")
    d=pg.get_by_test_id('import-dialog'); d.get_by_role('button',name='Separate parts').click()
    d.get_by_role('button',name='Browse…').first.click(); pg.wait_for_timeout(200)
    pg.set_viewport_size({'width':1400,'height':620}); pg.wait_for_timeout(300)
    pg.get_by_test_id('import-add').click(); pg.wait_for_timeout(400)
    fb=pg.get_by_test_id('import-footer').bounding_box()
    ok('while importing, the progress bar and Cancel are visible without scrolling', fb and fb['y']>=0 and fb['y']+fb['height']<=620 and pg.get_by_test_id('import-progress').is_visible(), str(fb))
    ok('focus moves to Cancel import so the dialog does not jump', pg.evaluate("document.activeElement && document.activeElement.textContent")=='Cancel import')
    pg.wait_for_timeout(1500)
    b.close()
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1400,'height':950}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("window.__catProblems={folder:'x',rejected:[{file:'bad.json',id:'my-new',problems:['name/family/tasks incomplete','my-new.diffusion: missing repo']}]};"); pg.add_init_script(MOCK); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2200)
    pg.get_by_role('tab',name='Settings',exact=True).click(); pg.wait_for_timeout(900)
    bx=pg.get_by_test_id('catalog-problems')
    ok('a rejected model description is listed with its file, id and reasons', bx.is_visible() and 'bad.json' in bx.inner_text() and 'missing repo' in bx.inner_text())
    pg.get_by_test_id('open-catalog-folder').click(); pg.wait_for_timeout(200)
    ok('the descriptions folder can be opened from the Models page', pg.evaluate('window.__openedCat')==True)
    ok('no script errors (catalogue)', not errs, errs)
    b.close()
report()
