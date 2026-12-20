# v42: Remove in the editor is a content-aware fill (no model, the object really goes); the refine box exists; fillRegion options (mocked window.studio).
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from h import SETUP, ok, report
MOCK=open('mock.js').read()
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1600,'height':1000}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.accept())
    pg.add_init_script(MOCK); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2500)
    pg.get_by_role('tab',name='Edit',exact=True).click(); pg.wait_for_timeout(1200); pg.evaluate(SETUP); pg.wait_for_timeout(300)
    E=lambda js: pg.evaluate("()=>{const e=window.__editor;const d=e.doc;return "+js+"}")
    # a striped "table" with a dark "bottle" in the middle, drawn on a new layer
    E("""(()=>{const w=d.w,h=d.h,k=document.createElement('canvas');k.width=w;k.height=h;const x=k.getContext('2d');
      for(let i=0;i<w;i+=8){x.fillStyle=(i/8)%2?'#b98a5a':'#a87848';x.fillRect(i,0,8,h);}
      x.fillStyle='#101418';x.fillRect(w/2-30,h/2-60,60,120);d.addImage(k,'Scene');return 1})()""")
    pg.wait_for_timeout(300)
    E("""(()=>{const w=d.w,h=d.h,m={w,h,data:new Uint8ClampedArray(w*h)};for(let y=h/2-66;y<h/2+66;y++)for(let x=w/2-36;x<w/2+36;x++)m.data[Math.floor(y)*w+Math.floor(x)]=255;e.inpaintMask=m;e.emit();return 1})()""")
    pg.wait_for_timeout(300)
    card=pg.get_by_test_id('inpaint-remove')
    if not card.is_visible(): pg.get_by_text('Inpainting',exact=True).first.click(); pg.wait_for_timeout(300)
    ok('Remove it is enabled without any model or engine', card.is_visible() and card.is_enabled())
    ok('"Polish with AI" box exists and is off by default', pg.get_by_test_id('inpaint-refine').is_visible() and not pg.get_by_test_id('inpaint-refine').is_checked())
    card.click(); pg.wait_for_timeout(6000)
    ok('Remove made an "AI remove" layer', E("d.layers.some(l=>l.name==='AI remove')"))
    ok('no image model was called', pg.evaluate('window.__starts.length')==0)
    dark=E("""(()=>{const L=d.layers.find(l=>l.name==='AI remove');const c=L.canvas,x=c.getContext('2d');const d2=x.getImageData(0,0,c.width,c.height).data;let n=0,t=0;
      const cx=Math.round(c.width/2),cy=Math.round(c.height/2);for(let y=cy-40;y<cy+40;y++)for(let xx=cx-20;xx<cx+20;xx++){const i=(y*c.width+xx)*4;if(d2[i+3]>200){t++;if(d2[i]<80)n++;}}return [n,t]})()""")
    ok('the dark object is gone from the middle of the new layer', dark[1]>500 and dark[0]==0, dark)
    ok('Undo restores the layer stack', (E("(e.undo(),1)"), E("!d.layers.some(l=>l.name==='AI remove')"))[1])
    # Change it: the model gets a cleared picture, a prompt that asks for a seamless blend, and a high strength
    E("""(()=>{const w=d.w,h=d.h,m={w,h,data:new Uint8ClampedArray(w*h)};for(let y=h/2-66;y<h/2+66;y++)for(let x=w/2-36;x<w/2+36;x++)m.data[Math.floor(y)*w+Math.floor(x)]=255;e.inpaintMask=m;e.emit();return 1})()""")
    ta=pg.get_by_label('Fill prompt'); 
    if ta.count(): ta.first.fill('a red balloon')
    ch=pg.get_by_role('button',name='Change it (uses the Fill prompt)')
    if ch.count() and ch.is_enabled():
        ch.click(); pg.wait_for_timeout(5000)
        lp=pg.evaluate('window.__lastParams')
        ok('Change sends mode img2img with a mask and an init picture', lp and lp['mode']=='img2img' and lp.get('maskImage') and lp.get('initImage'), lp and lp.get('mode'))
        ok('the prompt keeps the user words and asks for a seamless blend', lp and lp['prompt'].startswith('a red balloon') and 'Seamlessly blended' in lp['prompt'], lp and lp['prompt'])
        ok('strength is high enough to really repaint the cleared area', lp and lp['strength']>=0.8, lp and lp.get('strength'))
        ok('the negative prompt forbids seams and mismatched lighting', lp and 'seam' in lp['negative'] and 'mismatched lighting' in lp['negative'])
    else: ok('Change it button is available with the mock model', False, 'button missing or disabled')
    ok('no page errors', not errs, errs[:2])
    b.close()
report()
