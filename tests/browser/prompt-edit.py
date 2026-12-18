# Prompt tab: an attached picture plus a change request is an EDIT of that picture, not a new design (mocked window.studio).
import os, sys, io, base64, json
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from PIL import Image
from h import ok, report
MOCK=open('mock.js').read()
buf=io.BytesIO(); Image.new('RGB',(800,400),(200,80,60)).save(buf,'PNG'); PNG=base64.b64encode(buf.getvalue()).decode()
def attach(pg):
    pg.evaluate("""async()=>{const dt=new DataTransfer();const bin=atob('%s');const arr=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);dt.items.add(new File([arr],'a.png',{type:'image/png'}));document.querySelector('textarea[aria-label=Message]').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));}"""%PNG); pg.wait_for_timeout(900)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1500,'height':950}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("window.__tasks=['txt2img','img2img','edit'];"); pg.add_init_script(MOCK); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2500)
    pg.get_by_role('tab',name='Prompt',exact=True).click(); pg.wait_for_timeout(900)
    attach(pg)
    pg.get_by_label('Message',exact=True).fill('add a laptop in front of the girl'); pg.get_by_test_id('send').click(); pg.wait_for_selector('[data-testid=prompt-card]',timeout=8000)
    sysmsg=pg.evaluate('window.__chat.sent[0].messages[0].content')
    ok('chat is told this is an edit and to write only the change', 'EDIT REQUEST' in sysmsg and 'ONE short imperative instruction' in sysmsg)
    ok('even though the chat model answered "create", the card is an Edit card', pg.get_by_test_id('card-target').get_by_role('button',name='Edit picture').get_attribute('aria-pressed')=='true')
    ok('no size is shown for an edit card (it follows the picture)', pg.get_by_test_id('prompt-card').get_by_text('1024×').count()==0)
    pg.get_by_role('button',name='Generate here').click(); pg.wait_for_timeout(1200)
    prm=pg.evaluate('window.__lastParams')
    ok('Generate sends mode edit with the picture as the reference image (what the engine needs)', prm and prm.get('mode')=='edit' and len(prm.get('refImages',[]))==1 and str(prm['refImages'][0]).startswith('data:image'), str(prm)[:200])
    ok('the edit keeps the picture shape (2:1)', prm and abs(prm['width']/prm['height']-2)<0.1, (prm or {}).get('width'))
    ok('palette is not pushed into an edit', 'Colour palette' not in json.dumps(pg.evaluate('window.__chat.sent[0].messages.slice(-1)[0].content')))
    pg.evaluate("window.__emit({genId:'e1',type:'done',items:[{id:'g0',width:768,height:384,seed:5}],seconds:1})"); pg.wait_for_timeout(700)
    # follow-up without a new picture changes the RESULT
    pg.get_by_label('Message',exact=True).fill('make the laptop silver'); pg.get_by_test_id('send').click(); pg.wait_for_timeout(1800)
    sys2=pg.evaluate('window.__chat.sent[1].messages[0].content')
    ok('a follow-up after an edit is again an edit of the last picture', 'last picture that was drawn' in sys2)
    ok('the follow-up card is an Edit card', pg.get_by_test_id('card-target').last.get_by_role('button',name='Edit picture').get_attribute('aria-pressed')=='true')
    # switching to New picture
    pg.get_by_test_id('card-target').last.get_by_role('button',name='New picture').click(); pg.wait_for_timeout(300)
    ok('the card can be switched back to New picture', pg.get_by_test_id('card-target').last.get_by_role('button',name='New picture').get_attribute('aria-pressed')=='true')
    ok('no script errors', not errs, errs)
    b.close()
# an image model that cannot edit: warning, and no forced edit
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1500,'height':950})
    pg.add_init_script("window.__tasks=['txt2img'];"); pg.add_init_script(MOCK); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2500)
    pg.get_by_role('tab',name='Prompt',exact=True).click(); pg.wait_for_timeout(900)
    attach(pg)
    ok('model without edit shows a clear warning', 'cannot edit pictures' in pg.get_by_test_id('composer').inner_text())
    b.close()
report()
