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
    pill=pg.get_by_test_id('model-pill')
    ok('Agent mode is the default and the model button shows the image model', pg.get_by_test_id('mode-agent').get_attribute('aria-checked')=='true' and 'Mock Model' in pill.inner_text())
    pg.get_by_test_id('mode-plan').click(); pg.wait_for_timeout(200)
    ok('Plan mode shows the prompt (chat) model on that button', 'Mock Qwen' in pill.inner_text(), pill.inner_text())
    ok('the chosen mode is stored for next time', pg.evaluate("localStorage.getItem('prompt-mode-v1')")=='plan')
    pg.get_by_test_id('mode-button').click(); pg.get_by_test_id('mode-auto').click(); pg.wait_for_timeout(200)
    pg.get_by_label('Message',exact=True).fill('a rainy street'); pg.get_by_test_id('send').click(); pg.wait_for_selector('[data-testid=prompt-card]',timeout=8000); pg.wait_for_timeout(500)
    ok('Plan mode: the chat answers with a prompt card', pg.get_by_test_id('prompt-card').is_visible())
    ok('Plan mode never draws, even when Automatic is on', pg.evaluate('window.__starts.length')==0)
    ok('Plan mode hides Generate and offers "Draw it in Agent mode"', pg.get_by_role('button',name='Generate here').count()==0 and pg.get_by_test_id('use-agent').is_visible())
    pg.get_by_test_id('use-agent').click(); pg.wait_for_timeout(300)
    ok('that button switches to Agent mode and Generate appears', pg.get_by_test_id('mode-agent').get_attribute('aria-checked')=='true' and pg.get_by_role('button',name='Generate here').count()==1)
    # slash menu
    pg.get_by_label('Message',exact=True).fill('/'); pg.wait_for_timeout(300)
    menu=pg.get_by_test_id('slash-menu')
    ok('typing / opens the menu with attach, gallery, skill file and skills', menu.is_visible() and all(t in menu.inner_text() for t in ['Add pictures or files','Add from gallery','Add a skill file','Mock model skill']))
    ok('the text box points at the open menu list', pg.get_by_label('Message',exact=True).get_attribute('aria-controls')=='slash-list')
    pg.get_by_label('Message',exact=True).fill('/thumb'); pg.wait_for_timeout(300)
    ok('typing after / filters the list', 'Thumbnail brief' in menu.inner_text() and 'Add from gallery' not in menu.inner_text())
    pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    ok('Enter switches that skill on and removes the /text', menu.count()==0 and pg.get_by_label('Message',exact=True).input_value()=='' and pg.get_by_test_id('skills-button').get_attribute('aria-label').startswith('Skills (2 on)'), pg.get_by_test_id('skills-button').get_attribute('aria-label'))
    pg.get_by_label('Message',exact=True).fill('/'); pg.wait_for_timeout(200); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    ok('Escape closes the menu without sending anything', pg.get_by_test_id('slash-menu').count()==0)
    pg.get_by_label('Message',exact=True).fill('/gall'); pg.wait_for_timeout(300); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
    ok('Add from gallery opens the picker', pg.get_by_test_id('gallery-picker-grid').is_visible())
    pg.get_by_test_id('gallery-picker-grid').locator('button').nth(0).click(); pg.get_by_test_id('gallery-picker-grid').locator('button').nth(1).click(); pg.get_by_test_id('gallery-picker-attach').click(); pg.wait_for_timeout(1800)
    ok('picked gallery pictures are attached to the message', pg.get_by_alt_text('Attachment 1').count()==1 and pg.get_by_alt_text('Attachment 2').count()==1)
    # models dialog
    pg.get_by_test_id('model-pill').click(); pg.wait_for_timeout(300)
    pg.get_by_test_id('pick-mock-text').click(); pg.get_by_test_id('models-save').click(); pg.wait_for_timeout(300)
    pg.get_by_test_id('mode-plan').click(); pg.wait_for_timeout(200)
    ok('Save in Choose Models changes the prompt model', 'Mock Text' in pg.get_by_test_id('model-pill').inner_text())
    # gallery resize
    w0=pg.get_by_test_id('gallery-panel').evaluate('e=>e.getBoundingClientRect().width')
    h=pg.get_by_test_id('gallery-resize'); bb=h.bounding_box()
    pg.mouse.move(bb['x']+bb['width']/2, bb['y']+200); pg.mouse.down(); pg.mouse.move(bb['x']-200, bb['y']+200, steps=8); pg.mouse.up(); pg.wait_for_timeout(300)
    w1=pg.get_by_test_id('gallery-panel').evaluate('e=>e.getBoundingClientRect().width')
    ok('dragging the gallery border to the left makes the gallery wider', w1>w0+150, (w0,w1))
    h.focus(); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(200)
    w2=pg.get_by_test_id('gallery-panel').evaluate('e=>e.getBoundingClientRect().width')
    ok('arrow keys resize it too', w2<w1, (w1,w2))
    ok('the width is remembered', pg.evaluate("localStorage.getItem('prompt-gallery-w')")==str(round(w2)))
    ok('ratio pill no longer shows a model name', 'Mock' not in pg.get_by_test_id('ratio-button').inner_text())
    ok('no script errors', not errs, errs)
    b.close()
# Agent mode with no prompt model: your words go straight to the image model
with sync_playwright() as p:
    b,pg,errs=boot(p,"window.__chatNoModels=true;")
    pg.get_by_test_id('mode-agent').click()
    ok('the message box works in Agent mode even with no chat model', pg.get_by_label('Message',exact=True).is_visible())
    attach(pg)
    pg.get_by_label('Message',exact=True).fill('add fog and mist spray'); pg.get_by_test_id('send').click(); pg.wait_for_timeout(1800)
    prm=pg.evaluate('window.__lastParams')
    ok('it draws immediately as an EDIT with the picture as reference', prm and prm.get('mode')=='edit' and len(prm.get('refImages',[]))==1 and prm['prompt']=='add fog and mist spray', str(prm)[:200])
    ok('the picture keeps its 2:1 shape', prm and abs(prm['width']/prm['height']-2)<0.1)
    ok('no chat model was called', pg.evaluate('(window.__chat&&window.__chat.sent||[]).length')==0)
    ok('no script errors (direct)', not errs, errs)
    b.close()
report()
