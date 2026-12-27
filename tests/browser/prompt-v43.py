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
    pg.get_by_test_id('mode-button').click(); pg.get_by_test_id('mode-ask').click(); pg.wait_for_timeout(200)
    pg.get_by_label('Message',exact=True).fill('a rainy street'); pg.get_by_test_id('send').click(); pg.wait_for_selector('[data-testid=prompt-card]',timeout=8000); pg.wait_for_timeout(500)
    ok('before drawing the prompt is open for editing', pg.get_by_test_id('card-details').get_attribute('open') is not None and pg.get_by_test_id('result-actions').count()==0)
    pg.get_by_role('button',name='Generate here').click(); pg.wait_for_timeout(600)
    pg.evaluate("window.__emit({genId:'g',type:'done',items:[{id:'img1',prompt:'p',width:800,height:400}],seconds:1})"); pg.wait_for_timeout(900)
    thumb=pg.get_by_test_id('result-thumb').first
    ok('a result picture appears', thumb.count()==1 and thumb.is_visible())
    bb=thumb.bounding_box()
    ok('the picture is shown large, not as a small thumbnail', bb and bb['height']>=180, str(bb))
    ok('the prompt folds away once there is a picture', pg.get_by_test_id('card-details').get_attribute('open') is None)
    ok('icon action row is shown', pg.get_by_test_id('result-actions').is_visible())
    for name in ['Change this picture (type what to change)','Vary (subtle)','Vary (strong)','Draw again','Save prompt','Download all']:
        ok('action "%s" is a labelled icon button'%name, pg.get_by_role('toolbar').get_by_role('button',name=name).count()==1)
    pg.get_by_test_id('card-more').locator('summary').click(); pg.wait_for_timeout(200)
    ok('More holds Open in Create, Thumbnail Designer, Edit, Copy prompt', all(pg.get_by_test_id('card-more').get_by_role('button',name=n).count()==1 for n in ['Open in Create','Thumbnail Designer','Edit','Copy prompt']))
    pg.get_by_test_id('card-more').locator('summary').click()
    pg.get_by_test_id('act-change').click(); pg.wait_for_timeout(800)
    ok('Change puts the picture in the message box ready to edit', pg.get_by_alt_text('Attachment 1').count()==1 and pg.get_by_test_id('edit-kinds').is_visible() and pg.evaluate("document.activeElement && document.activeElement.tagName")=='TEXTAREA')
    # Phase 2: change an area by painting
    pg.get_by_test_id('act-area').click(); pg.wait_for_timeout(1500)
    dlg=pg.get_by_test_id('area-dialog')
    ok('Change an area opens a paint dialog with the picture', dlg.is_visible() and dlg.locator('canvas').count()==1)
    run=pg.get_by_role('button',name='Change painted area')
    ok('the button waits until something is painted', run.is_disabled())
    cv=dlg.locator('canvas'); bb=cv.bounding_box()
    pg.mouse.move(bb['x']+bb['width']*0.3,bb['y']+bb['height']*0.4); pg.mouse.down(); pg.mouse.move(bb['x']+bb['width']*0.6,bb['y']+bb['height']*0.6,steps=8); pg.mouse.up(); pg.wait_for_timeout(300)
    pg.get_by_test_id('area-prompt').fill('a red sofa'); pg.wait_for_timeout(200)
    ok('painting enables the button', run.is_enabled())
    pg.evaluate('window.__starts.length=0'); run.click(); pg.wait_for_timeout(1500)
    ok('the model is asked for a masked redraw with my words', pg.evaluate('window.__lastParams && window.__lastParams.maskImage ? window.__lastParams.mode+"|"+window.__lastParams.prompt : ""').startswith('img2img|') and 'red sofa' in pg.evaluate('window.__lastParams.prompt'))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    ok('Escape closes the dialog', pg.get_by_test_id('area-dialog').count()==0)
    # Phase 2b: numbered reference pictures
    attach(pg); attach(pg); pg.wait_for_timeout(800)
    n=pg.get_by_test_id('pic-number').count(); ok('attached pictures are numbered Image 1, Image 2, ...', n>=2 and 'Image %d'%n in pg.get_by_test_id('pic-number').nth(n-1).inner_text(), n)
    ok('the reference helper offers swap/blend prompts for an edit model', pg.get_by_test_id('ref-helper').is_visible() and pg.get_by_test_id('cref-preset-blend').is_enabled())
    pg.get_by_test_id('cref-preset-blend').click(); pg.wait_for_timeout(200)
    ok('a preset writes an "image 1 / image 2" instruction in the message box', 'image 1' in pg.get_by_label('Message',exact=True).input_value())
    # M1: mixture-of-experts badge on the Models page
    pg.get_by_role('tab',name='Settings',exact=True).click(); pg.wait_for_timeout(500)
    pg.get_by_role('tab',name='Models',exact=True).click(); pg.wait_for_timeout(1500)
    ok('a mixture-of-experts chat model carries an MoE badge (and only that one)', pg.get_by_test_id('chip-moe').count()==1)
    ok('no page errors', not errs, str(errs))
    b.close()
report()
