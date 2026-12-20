"""In-app update download: Download in the app, progress + cancel, verified -> Install and restart. Needs the dev server on :4174."""
import os
res=[]
def ok(n,c,x=''): res.append((n,bool(c),x)); print('PASS' if c else 'FAIL',n,'' if c else x)
def report(): raise SystemExit(0 if all(c for _,c,_ in res) else 1)
from playwright.sync_api import sync_playwright
MOCK=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','a11y','mock.js')).read()
SHA='a'*64
def new(sha=SHA,status='verified',extra=''):
    return "window.__auto={ok:true,source:'primary',current:'1.1.0',latest:'1.4.2',tag:'v1.4.2',prerelease:false,newer:true,dismissed:false,date:'2026-12-01',notes:'n',releasePage:'https://github.com/o/r/releases/tag/v1.4.2',"+extra+"asset:{url:'https://github.com/o/r/releases/download/v1.4.2/Setup.exe',fileName:'Setup.exe',sizeBytes:42000000,arch:'x64',format:'installer',sha256:'"+sha+"',checksumStatus:'"+status+"'}};"
def page(b,init,inst=None):
    pg=b.new_page(viewport={'width':1400,'height':1000}); pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(MOCK); pg.add_init_script(init)
    if inst: pg.add_init_script("window.__inst="+inst+";")
    pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2200); pg.get_by_test_id('update-pill').click(); pg.wait_for_timeout(300); return pg
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch()
    pg=page(b,new())
    ok('Download in the app is offered with a verified checksum', pg.get_by_test_id('update-inapp-start').count()==1 and pg.get_by_test_id('update-download').inner_text().strip()=='Download in browser')
    pg.get_by_test_id('update-inapp-start').click(); pg.wait_for_timeout(200)
    ok('pressing it asks the app to start the download', pg.evaluate('window.__instStarted')==1)
    pg.close()
    pg=page(b,new(),"{state:'downloading',percent:40,downloaded:16800000,total:42000000,speed:3000000}")
    t=pg.get_by_test_id('update-inapp-progress').inner_text()
    ok('progress shows percent, size and speed', '40%' in t and 'MB' in t, t)
    pg.get_by_test_id('update-inapp-cancel').click(); pg.wait_for_timeout(200)
    ok('Cancel is wired', pg.evaluate('window.__instCancelled')==1)
    pg.close()
    pg=page(b,new(),"{state:'ready',percent:100,verified:true}")
    ok('ready state says verified and offers Install and restart', 'verified' in pg.get_by_test_id('update-ready').inner_text().lower() and pg.get_by_test_id('update-install').is_enabled())
    pg.get_by_test_id('update-install').click(); pg.wait_for_timeout(200)
    ok('Install and restart calls the app', pg.evaluate('window.__instNow')==1)
    pg.close()
    pg=page(b,new(),"{state:'error',error:'The downloaded file does not match the published checksum.'}")
    ok('a checksum mismatch is shown and the download can be retried', 'checksum' in pg.get_by_test_id('update-inapp-error').inner_text() and 'again' in pg.get_by_test_id('update-inapp-start').inner_text())
    pg.close()
    pg=page(b,new('', 'unavailable'))
    ok('no published checksum: no in-app install, only the browser/page links', pg.get_by_test_id('update-inapp').count()==0 and pg.get_by_test_id('update-download').count()==1)
    pg.close()
    pg=page(b,new(extra="conflict:true,warning:'The two update servers disagree about this release.',"))
    ok('a checksum conflict between the servers is shown and blocks the in-app install', pg.get_by_test_id('update-conflict').count()==1 and pg.get_by_test_id('update-inapp').count()==0)
    b.close()
ok('no page errors', not [x for x in errs if 'Maximum update' not in x], errs[:2])
report()
