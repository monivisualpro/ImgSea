# v42: camera LoRA download button, renamed Settings tab with Models | Environment | About, header Free VRAM / Unload all buttons (mocked window.studio).
import os, sys, tempfile
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from PIL import Image
from h import ok, report
import base64
MOCK=open('mock.js').read()
d=tempfile.mkdtemp(); P1=os.path.join(d,'a.png'); Image.new('RGB',(300,400),(200,90,40)).save(P1)
ITEMS="window.__camItems=[{id:'qwen',label:'Qwen-Image-Edit-2511 Multiple Angles (96 poses)',repo:'fal/x',file:'qwen-image-edit-2511-multiple-angles-lora.safetensors',approxBytes:295e6,license:'Apache-2.0',commercial:true,forModel:'Qwen',note:'n',state:'none',downloadedBytes:0},{id:'flux2',label:'FLUX.2 Multi-Angles v2 (72 poses)',repo:'lovis93/x',file:'flux-multi-angles-v2-72poses-comfy.safetensors',approxBytes:333e6,license:'OpenRAIL-M',commercial:true,forModel:'FLUX.2',note:'n',state:'none',downloadedBytes:0}];window.__tasks=['txt2img','img2img','edit'];"
def drop(pg):
    b64=base64.b64encode(open(P1,'rb').read()).decode()
    pg.evaluate("""async(d)=>{const dt=new DataTransfer();const bin=atob(d);const arr=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);dt.items.add(new File([arr],'a.png',{type:'image/png'}));document.querySelector('[data-page=create] [data-testid=image-drop], [data-page=create]').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true}));}""",b64)
def boot(p,pre):
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1500,'height':950}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(pre); pg.add_init_script(MOCK); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2500)
    return b,pg,errs
def to_camera(pg):
    pg.get_by_role('tab',name='Create',exact=True).click(); pg.wait_for_timeout(700)
    pg.get_by_role('tab',name='Image to Image',exact=True).click(); pg.wait_for_timeout(500); drop(pg)
    pg.get_by_role('tab',name='Edit by instruction').click(); pg.wait_for_timeout(600)
with sync_playwright() as p:
    # 1) folder is empty: a Download button is offered, pressing it fetches and switches the LoRA on
    b,pg,errs=boot(p,"window.__loras=[];"+ITEMS)
    to_camera(pg)
    ok('camera picker shows a Download card when the camera LoRA file is missing', pg.get_by_test_id('cam-get').is_visible() and 'MB' in pg.get_by_test_id('cam-get-btn').inner_text(), pg.get_by_test_id('cam-get').inner_text() if pg.get_by_test_id('cam-get').count() else 'none')
    pg.get_by_test_id('cam-get-btn').click(); pg.wait_for_timeout(1200)
    ok('Download asked the app to fetch exactly one camera LoRA', pg.evaluate('(window.__camDl||[]).length')==1 and pg.evaluate('window.__camDl[0]') in ('qwen','flux2'), pg.evaluate('window.__camDl'))
    ok('the card goes away once the file is there', pg.get_by_test_id('cam-get').count()==0)
    ok('and the downloaded LoRA is switched on', pg.get_by_test_id('lora-use').first.is_checked() and 'angles' in pg.get_by_test_id('lora-select').first.input_value().lower(), pg.get_by_test_id('lora-select').first.input_value())
    ok('no page errors (download)', not errs, errs[:2]); b.close()
    # 2) a failed download shows the reason
    b,pg,errs=boot(p,"window.__loras=[];window.__camResult={ok:false,error:'No internet connection.'};"+ITEMS)
    to_camera(pg); pg.get_by_test_id('cam-get-btn').click(); pg.wait_for_timeout(800)
    ok('a failed download shows its reason and keeps the button', 'No internet' in pg.get_by_test_id('cam-get-error').inner_text() and pg.get_by_test_id('cam-get-btn').is_visible())
    b.close()
    # 3) a renamed file (multiple_angles.safetensors) is still found
    b,pg,errs=boot(p,"window.__loras=[{name:'my_multiple_angles.safetensors',path:'M:\\\\models\\\\loras\\\\my_multiple_angles.safetensors'}];"+ITEMS)
    to_camera(pg); pg.get_by_test_id('cam-az').select_option('90'); pg.wait_for_timeout(600)
    ok('a renamed multiple-angles file is found and switched on', pg.get_by_test_id('lora-use').first.is_checked() and 'multiple_angles' in pg.get_by_test_id('lora-select').first.input_value(), pg.get_by_test_id('lora-select').first.input_value())
    ok('no download card when a file is already present', pg.get_by_test_id('cam-get').count()==0)
    b.close()
    # 4) Settings tab, About page and the header buttons
    b,pg,errs=boot(p,"window.__loras=[];")
    top=[t.strip() for t in pg.locator('[role=tablist][aria-label=Main] [role=tab], nav[aria-label=Main] [role=tab]').all_inner_texts()]
    ok('top tab is called Settings (no Models tab)', 'Settings' in top and 'Models' not in top, top)
    pg.get_by_role('tab',name='Settings',exact=True).click(); pg.wait_for_timeout(600)
    sub=[t.strip() for t in pg.locator('[data-testid=sub-tabs] [role=tab]').all_inner_texts()]
    ok('Settings has Models | Environment | About', sub==['Models','Environment','About'], sub)
    pg.get_by_role('tab',name='About',exact=True).click(); pg.wait_for_timeout(600)
    t=pg.get_by_test_id('about-page').inner_text()
    ok('About names Moni Visual Pro, the software and the version', 'Moni Visual Pro' in t and 'Local AI Image Studio' in t and '1.1.0' in pg.get_by_test_id('about-version').inner_text())
    ok('About has three links', pg.get_by_test_id('about-link').count()==3)
    ok('Settings stays highlighted on About', pg.get_by_role('tab',name='Settings',exact=True).first.get_attribute('aria-selected')=='true')
    ok('both memory buttons are in the header', pg.get_by_test_id('free-vram-btn').is_visible() and pg.get_by_test_id('unload-all-btn').is_visible())
    pg.get_by_test_id('unload-all-btn').click(); pg.wait_for_timeout(500)
    ok('Unload all models calls the app once', pg.evaluate('window.__unloadAll||0')==1)
    pg.get_by_test_id('free-vram-btn').click(); pg.wait_for_timeout(500)
    ok('Free VRAM does not break the page', pg.get_by_test_id('about-page').is_visible())
    ok('no page errors (settings)', not errs, errs[:2]); b.close()
report()
