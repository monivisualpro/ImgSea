# v41: update notifier (Moni Visual Pro schema v1): header "Update" pill, details panel, skip, Settings > Updates (mocked window.studio).
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from h import ok, report
MOCK=open('../a11y/mock.js').read()
SHA='a'*64
NEW="{ok:true,source:'primary',current:'1.1.0',latest:'1.4.2',tag:'v1.4.2',prerelease:false,newer:true,dismissed:false,date:'2026-12-01',notes:'Faster expand\\nNew model builder',releasePage:'https://github.com/o/r/releases/tag/v1.4.2',asset:{url:'https://github.com/o/r/releases/download/v1.4.2/Setup.exe',fileName:'Setup.exe',sizeBytes:42000000,arch:'x64',format:'installer',sha256:'%s',checksumStatus:'verified'}}"%SHA
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1400,'height':1000}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(MOCK); pg.add_init_script("window.__auto="+NEW); pg.add_init_script("window.__opened=[];const o=()=>0;"); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2200)
    ok('a newer version found at start shows the Update pill', pg.get_by_test_id('update-pill').is_visible() and 'Update available: version 1.4.2' in pg.get_by_test_id('update-pill').get_attribute('aria-label'))
    pg.get_by_test_id('update-pill').click(); pg.wait_for_timeout(300)
    t=pg.get_by_test_id('update-popover').inner_text()
    ok('the panel shows version, date, notes, file name, size and checksum badge', all(x in t for x in ['v1.4.2','2026-12-01','Faster expand','New model builder','Setup.exe','Checksum verified']) and '40.' in t, t)
    ok('the SHA-256 is shown', SHA in pg.get_by_test_id('update-sha').inner_text())
    ok('Download Update, View Release Notes and Skip are there', pg.get_by_test_id('update-download').inner_text().strip()=='Download Update' and pg.get_by_test_id('update-page').count()==1 and pg.get_by_test_id('update-skip').count()==1)
    ok('Escape closes the panel', (pg.keyboard.press('Escape') or True) and pg.get_by_test_id('update-popover').count()==0)
    pg.get_by_test_id('update-pill').click(); pg.get_by_test_id('update-skip').click(); pg.wait_for_timeout(300)
    ok('Skip this version removes the pill and tells the app which version', pg.get_by_test_id('update-pill').count()==0 and pg.evaluate('window.__skipped')=='1.4.2', pg.evaluate('window.__skipped'))
    b.close()
    # quiet failure: offline / skipped / dismissed -> no pill, no message
    for label,auto in (('offline',"{ok:false,code:'offline',error:'Could not reach the update server.'}"),('throttled',"{ok:true,skipped:true}"),('already skipped',NEW.replace('dismissed:false','dismissed:true'))):
        b=p.chromium.launch(); pg=b.new_page(viewport={'width':1400,'height':1000}); e2=[]
        pg.on('pageerror',lambda e:e2.append(str(e))); pg.add_init_script(MOCK); pg.add_init_script("window.__auto="+auto); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(1800)
        ok(label+': no pill and no error message', pg.get_by_test_id('update-pill').count()==0 and pg.get_by_role('alert').count()==0 and not e2, e2)
        b.close()
    # Settings
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1400,'height':1000}); e3=[]
    pg.on('pageerror',lambda e:e3.append(str(e))); pg.add_init_script(MOCK); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(1800)
    pg.get_by_role('tab',name='Models',exact=True).first.click(); pg.wait_for_timeout(800); pg.get_by_role('tab',name='Environment').first.click(); pg.wait_for_timeout(600)
    ok('Updates shows the version, the standard address as placeholder, and start-up check on by default', pg.get_by_test_id('update-current').inner_text()=='1.1.0' and 'monivisualpro.web.app/updates/imgsea/latest.json' in pg.get_by_test_id('update-url').get_attribute('placeholder') and pg.get_by_test_id('update-onstart').is_checked() and not pg.get_by_test_id('update-pre').is_checked())
    pg.evaluate("window.__update={ok:false,code:'offline',error:'Could not reach the update server. Check your internet connection.'}")
    pg.get_by_test_id('update-check').click(); pg.wait_for_timeout(400)
    ok('a manual check that fails says so in plain words', 'internet' in pg.get_by_test_id('update-error').inner_text())
    pg.get_by_test_id('update-url').fill('https://my-site.com/latest.json')
    pg.evaluate("window.__update="+NEW)
    pg.get_by_test_id('update-check').click(); pg.wait_for_timeout(500)
    ok('the own address is saved and a newer version is shown with its file', pg.evaluate('window.__settings.updateUrl')=='https://my-site.com/latest.json' and 'Update available: v1.4.2' in pg.get_by_test_id('update-new').first.inner_text())
    ok('the header pill appears after a manual check too', pg.get_by_test_id('update-pill').is_visible())
    pg.get_by_test_id('update-reset').click(); pg.wait_for_timeout(300)
    ok('Reset clears the own address', pg.get_by_test_id('update-url').input_value()=='' and pg.evaluate('window.__settings.updateUrl')=='')
    pg.evaluate("window.__update={ok:true,source:'primary',current:'1.1.0',latest:'1.1.0',tag:'v1.1.0',prerelease:false,newer:false,date:'',notes:'',releasePage:'',asset:null}")
    pg.get_by_test_id('update-check').click(); pg.wait_for_timeout(400)
    ok('the same version says up to date and removes the pill', 'up to date' in pg.get_by_test_id('update-none').inner_text() and pg.get_by_test_id('update-pill').count()==0)
    pg.get_by_test_id('update-onstart').uncheck(); pg.get_by_test_id('update-pre').check(); pg.wait_for_timeout(300)
    ok('both switches are saved', pg.evaluate('window.__settings.updateOnStart')==False and pg.evaluate('window.__settings.updatePrerelease')==True)
    ok('no script errors', not e3, e3)
    b.close()
report()
