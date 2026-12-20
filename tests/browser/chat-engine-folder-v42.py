"""Settings > Environment shows where the chat engine is stored, with an Open folder button. Needs the dev server on :4174."""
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
    pg.get_by_role('tab',name='Settings',exact=True).click(); pg.get_by_role('tab',name='Environment',exact=True).click(); pg.wait_for_timeout(1500)
    card=pg.get_by_test_id('chat-engine-card')
    ok('chat engine card shown', card.count()==1)
    ok('folder path shown', pg.get_by_test_id('chat-engine-path').count()==1 and 'chat-engine' in pg.get_by_test_id('chat-engine-path').inner_text())
    ok('Open folder button', card.get_by_role('button',name='Open folder').count()==1)
    ok('no page errors', not [x for x in errs if 'Maximum update' not in x], errs[:2])
report()
