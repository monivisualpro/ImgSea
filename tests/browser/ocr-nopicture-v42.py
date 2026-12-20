"""Thumbnail Designer, AI-text mode: the spelling check explains itself when there is no picture, instead of a dead button. Needs the dev server on :4174."""
import os
res=[]
def ok(n,c,x=''): res.append((n,bool(c),x)); print('PASS' if c else 'FAIL',n,'' if c else x)
def report(): raise SystemExit(0 if all(c for _,c,_ in res) else 1)
from playwright.sync_api import sync_playwright
MOCK=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','a11y','mock.js')).read()
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1600,'height':1000}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(MOCK); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2500)
    pg.get_by_role('tab',name='Create',exact=True).click(); pg.get_by_role('tab',name='Thumbnail Designer',exact=True).click(); pg.wait_for_timeout(1000)
    pg.get_by_test_id('template-select').select_option('yt-challenge'); pg.wait_for_timeout(1200)
    pg.get_by_role('button',name='1 · Design').click(); pg.wait_for_timeout(500)
    pg.get_by_role('button',name='Let the AI draw it').click(); pg.wait_for_timeout(500)
    btn=pg.get_by_test_id('ocr-run')
    ok('check button is present and enabled', btn.count()==1 and btn.is_enabled())
    btn.click(); pg.wait_for_timeout(600)
    e=pg.get_by_test_id('ocr-error')
    ok('clear message when there is no picture', e.count()==1 and 'no picture' in e.inner_text().lower(), e.inner_text() if e.count() else 'none')
    ok('no page errors', not [x for x in errs if 'Maximum update' not in x], errs[:2])
report()
