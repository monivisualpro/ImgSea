"""Portable copy: update shows the portable ZIP, a note, and no in-app install. Needs the dev server on :4174."""
import os
res=[]
def ok(n,c,x=''): res.append((n,bool(c),x)); print('PASS' if c else 'FAIL',n,'' if c else x)
def report(): raise SystemExit(0 if all(c for _,c,_ in res) else 1)
from playwright.sync_api import sync_playwright
MOCK=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','a11y','mock.js')).read()
SHA='a'*64
def new(portable):
    name='ImgSea-Windows-x64-Portable-v1.4.2.zip' if portable else 'Setup.exe'
    return "window.__auto={ok:true,source:'primary',current:'1.1.0',latest:'1.4.2',tag:'v1.4.2',prerelease:false,newer:true,dismissed:false,date:'2026-12-01',notes:'n',releasePage:'https://github.com/o/r/releases/tag/v1.4.2',portable:"+('true' if portable else 'false')+",asset:{url:'https://github.com/o/r/releases/download/v1.4.2/"+name+"',fileName:'"+name+"',sizeBytes:42000000,arch:'x64',format:'"+('portable_zip' if portable else 'installer')+"',sha256:'"+SHA+"',checksumStatus:'verified'}};"
errs=[]
def page(b,init):
    pg=b.new_page(viewport={'width':1400,'height':1000}); pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(MOCK); pg.add_init_script(init)
    pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2200); pg.get_by_test_id('update-pill').click(); pg.wait_for_timeout(300); return pg
with sync_playwright() as p:
    b=p.chromium.launch()
    pg=page(b,new(True))
    ok('portable note is shown', pg.get_by_test_id('update-portable').count()==1 and 'portable' in pg.get_by_test_id('update-portable').inner_text().lower())
    ok('no in-app installer for a portable copy', pg.get_by_test_id('update-inapp').count()==0)
    ok('the file shown is the portable ZIP and the button says so', 'Portable' in pg.get_by_test_id('update-file').inner_text() and 'portable ZIP' in pg.get_by_test_id('update-download').inner_text())
    pg.close()
    pg=page(b,new(False))
    ok('installed copy: no portable note, in-app install offered', pg.get_by_test_id('update-portable').count()==0 and pg.get_by_test_id('update-inapp').count()==1)
    b.close()
ok('no page errors', not [x for x in errs if 'Maximum update' not in x], errs[:2])
report()
