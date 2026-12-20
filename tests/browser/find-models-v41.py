# v41: "Find models I already have" on the Models page (mocked window.studio).
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from h import ok, report
MOCK=open('mock.js').read()
FOUND="window.__adoptFound={ok:true,scanned:312,folders:['D:\\\\\\\\Downloads\\\\\\\\models'],unfinished:[],found:[{id:'flux2-klein-4b',name:'FLUX.2 [klein] 4B',files:['a','b','c']},{id:'sdxl-base',name:'SDXL Base 1.0',files:['a','b']}]};"
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1400,'height':900}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.accept())
    pg.add_init_script(MOCK); pg.add_init_script(FOUND); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2000)
    pg.get_by_role('tab',name='Settings',exact=True).click(); pg.wait_for_timeout(600)
    ok('the button is on the Models page', pg.get_by_test_id('find-models').count()==1)
    pg.get_by_test_id('find-models').click(); pg.wait_for_timeout(500)
    ok('the picked folder is searched', pg.evaluate('window.__adoptPrev')=={'folder':'D:\\\\Downloads\\\\models'} or 'Downloads' in str(pg.evaluate('window.__adoptPrev')), pg.evaluate('window.__adoptPrev'))
    box=pg.get_by_test_id('found-box').inner_text()
    ok('it lists what was found and promises not to move files', 'Found 2 models' in box and 'FLUX.2 [klein] 4B' in box and 'SDXL Base 1.0' in box and 'nothing is copied, moved or deleted' in box, box)
    pg.get_by_test_id('found-use').click(); pg.wait_for_timeout(500)
    ap=pg.evaluate('window.__adoptApplied')
    ok('Use them applies exactly those models and remembers the folder', ap and ap['ids']==['flux2-klein-4b','sdxl-base'] and 'Downloads' in ap['folder'], ap)
    ok('the box closes afterwards', pg.get_by_test_id('found-box').count()==0)
    # nothing found: honest message with the naming hint
    pg.evaluate("window.__adoptFound={ok:true,scanned:5,folders:[],unfinished:['zimage-turbo'],found:[]}")
    pg.get_by_test_id('find-models').click(); pg.wait_for_timeout(500)
    t=pg.get_by_test_id('found-none').inner_text()
    ok('an empty result explains how models are recognised', 'No new models found' in t and 'file name' in t and 'unfinished download' in t, t)
    ok('and has no Use button', pg.get_by_test_id('found-use').count()==0)
    pg.get_by_test_id('found-close').click(); pg.wait_for_timeout(200)
    # cancelled folder dialog does nothing
    pg.evaluate("window.__folder=null; window.__adoptPrev=undefined")
    pg.get_by_test_id('find-models').click(); pg.wait_for_timeout(300)
    ok('cancelling the folder picker does nothing', pg.evaluate('window.__adoptPrev')is None and pg.get_by_test_id('found-box').count()==0)
    ok('no script errors', not errs, errs)
    b.close()
report()
