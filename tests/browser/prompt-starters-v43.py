# Prompt tab v34: Plan / Agent, Choose Models, "/" menu, resizable gallery, direct drawing without a chat model (mocked window.studio).
import os, sys, io, base64, json
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from PIL import Image
from h import ok, report
MOCK=open('mock.js').read()
buf=io.BytesIO(); Image.new('RGB',(800,400),(200,80,60)).save(buf,'PNG'); PNG=base64.b64encode(buf.getvalue()).decode()
G=[{'id':'g%d'%i,'createdAt':'2026-12-09T10:00:0%dZ'%i,'favorite':False,'bytes':1,'prompt':'picture %d'%i,'negative':'','modelId':'m','modelName':'M','mode':'txt2img','width':512,'height':512,'seed':1,'steps':4,'cfg':1,'sampler':'euler','strength':None,'refCount':0,'seconds':1} for i in range(3)]
def attach(pg):
    pg.evaluate("""async()=>{const dt=new DataTransfer();const bin=atob('%s');const arr=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);dt.items.add(new File([arr],'a.png',{type:'image/png'}));document.querySelector('textarea[aria-label=Message]').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));}"""%PNG); pg.wait_for_timeout(900)
def boot(p, extra=''):
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1500,'height':950}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.route('**/__img/**',lambda r:r.fulfill(status=200,content_type='image/png',body=base64.b64decode(PNG),headers={'Access-Control-Allow-Origin':'*'}))
    pg.add_init_script("window.__studioBase='http://localhost:4174/__img/';window.__tasks=['txt2img','img2img','edit'];window.__gallery=%s;%s"%(json.dumps(G),extra)); pg.add_init_script(MOCK)
    pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2500)
    pg.get_by_role('tab',name='Prompt',exact=True).click(); pg.wait_for_timeout(900)
    return b,pg,errs
with sync_playwright() as p:
    b,pg,errs=boot(p)
    tiles=pg.get_by_test_id('starter-tiles')
    ok('the empty screen shows starter tiles', tiles.is_visible() and tiles.get_by_role('listitem').count()==12)
    pg.get_by_test_id('starter-thumbnail').click(); pg.wait_for_timeout(300)
    ok('Thumbnail fills the box', pg.get_by_label('Message',exact=True).input_value().startswith('A YouTube thumbnail about'))
    ok('Thumbnail also selects 16:9', '16:9' in pg.get_by_test_id('ratio-button').inner_text(), pg.get_by_test_id('ratio-button').inner_text())
    pg.get_by_test_id('starter-poster').click(); pg.wait_for_timeout(300)
    ok('Poster selects 2:3', '2:3' in pg.get_by_test_id('ratio-button').inner_text())
    ok('editing tiles are usable with an editing model', pg.get_by_test_id('starter-restore').get_attribute('aria-disabled')=='false')
    pg.get_by_test_id('starter-outfit').click(); pg.wait_for_timeout(300)
    ok('Change the outfit writes an image 1 / image 2 instruction', 'image 1' in pg.get_by_label('Message',exact=True).input_value() and 'image 2' in pg.get_by_label('Message',exact=True).input_value())
    ok('no page errors', not errs, str(errs))
    b.close()
    b,pg,errs=boot(p,"window.__tasks=['txt2img'];")
    ok('with a text-only model the editing tiles are greyed with a reason', pg.get_by_test_id('starter-restore').get_attribute('aria-disabled')=='true' and 'edits pictures' in (pg.get_by_test_id('starter-restore').get_attribute('title') or ''))
    pg.get_by_test_id('starter-restore').click(force=True); pg.wait_for_timeout(200)
    ok('clicking a greyed tile does nothing', pg.get_by_label('Message',exact=True).input_value()=='')
    ok('text tiles still work', pg.get_by_test_id('starter-logo').get_attribute('aria-disabled')=='false')
    b.close()
report()
