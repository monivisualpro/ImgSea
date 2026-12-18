# v41 expand (was v40 batch: checkbox on Plain images): 3D camera angle picker (Multiple Angles LoRA), LoRAs visible in Text to Image, LoRAs in Expand/Change-area, Batch "Edit pictures" (mocked window.studio).
import os, sys, io, tempfile
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from PIL import Image
from h import ok, report
MOCK=open('mock.js').read()
import base64
def drop(pg,path):
    b64=base64.b64encode(open(path,'rb').read()).decode()
    pg.evaluate("""async(d)=>{const dt=new DataTransfer();const bin=atob(d);const arr=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);dt.items.add(new File([arr],'a.png',{type:'image/png'}));document.querySelector('[data-page=create] [tabindex="0"][class*=border-dashed]').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));}""",b64); pg.wait_for_timeout(900)
d=tempfile.mkdtemp(); P1=os.path.join(d,'a.png'); P2=os.path.join(d,'b.png')
Image.new('RGB',(300,400),(200,90,40)).save(P1); Image.new('RGB',(500,300),(40,90,200)).save(P2)
LORA="window.__loras=[{name:'qwen-image-edit-2511-multiple-angles-lora.safetensors',path:'M:\\\\models\\\\loras\\\\qwen-image-edit-2511-multiple-angles-lora.safetensors'},{name:'outpaint-lora.safetensors',path:'M:\\\\models\\\\loras\\\\outpaint-lora.safetensors'}];window.__tasks=['txt2img','img2img','edit'];"
def boot(p, extra=''):
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1500,'height':950}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(LORA+extra); pg.add_init_script(MOCK); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2500)
    return b,pg,errs

SPY="window.__srcLog=[];(()=>{const d=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');Object.defineProperty(HTMLImageElement.prototype,'src',{configurable:true,get(){return d.get.call(this)},set(v){window.__srcLog.push({src:String(v).slice(0,20),co:this.crossOrigin});d.set.call(this,v)}})})();"
def run(tasks, edit_expected):
    with sync_playwright() as p:
        b,pg,errs=boot(p, SPY+"window.__tasks=%s;"%tasks)
        pg.get_by_role('tab',name='Create',exact=True).click(); pg.wait_for_timeout(700)
        pg.get_by_role('tab',name='Image to Image',exact=True).click(); pg.wait_for_timeout(500)
        drop(pg,P1)
        pg.get_by_role('tab',name='Expand picture').click(); pg.wait_for_timeout(600)
        pg.locator('[data-page=create] textarea').first.fill('continue the street and the sky')
        pg.evaluate('window.__lastParams=null')
        pg.get_by_role('button',name='Expand picture').last.click(); pg.wait_for_timeout(2500)
        prm=pg.evaluate('window.__lastParams') or {}
        if edit_expected:
            ok('an editing model is asked to extend the picture (it sees picture and border together)', prm.get('mode')=='edit' and len(prm.get('refImages') or [])==1 and prm['prompt'].startswith('Extend this picture') and 'continue the street and the sky' in prm['prompt'] and not prm.get('maskImage'), str(prm)[:300])
            ok('the picture sent is the expanded one (bigger than the original)', prm['width']>=300 and prm['height']>=400 and prm['width']*prm['height']>300*400*1.2, (prm.get('width'),prm.get('height')))
        else:
            ok('a model without editing still uses a mask over the new border', prm.get('mode')=='img2img' and bool(prm.get('maskImage')) and bool(prm.get('initImage')) and prm['prompt']=='continue the street and the sky', str(prm)[:300])
        pg.evaluate("""async()=>{const m=await import('/src/utils/images.ts');window.__srcLog=[];for(const u of ['studio://image/abc','data:image/png;base64,AAAA','blob:x']){try{await m.loadImage(u)}catch(e){}}}""")
        log={e['src']:e['co'] for e in pg.evaluate('window.__srcLog')}
        ok('the app\'s own studio:// pictures are loaded with a CORS request, data/blob ones are left alone (no tainted canvas)', log.get('studio://image/abc')=='anonymous' and log.get('data:image/png;base6') is None and log.get('blob:x') is None, log)
        ok('no script errors', not errs, errs)
        b.close()
run("['txt2img','img2img','edit']", True)
run("['txt2img','img2img']", False)
report()
