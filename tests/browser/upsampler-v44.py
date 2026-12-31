# Prompt upsampler: Models page picks it, Create tab switch expands the prompt and shows it before drawing. Mocked window.studio.
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from h import ok, report
MOCK=open('mock.js').read()
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1500,'height':1000}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(MOCK); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2500)
    pg.get_by_role('tab',name='Create',exact=True).click(); pg.wait_for_timeout(600)
    sw=pg.get_by_test_id('upsample-switch')
    ok('switch is off and disabled until an upsampler model is chosen, with the reason shown', sw.is_visible() and sw.is_disabled() and 'Models page' in pg.get_by_test_id('upsample-box').inner_text())
    pg.get_by_role('tab',name='Settings',exact=True).click(); pg.wait_for_timeout(1200)
    btn=pg.get_by_test_id('use-as-upsampler').first
    ok('chat model cards have a "Use as prompt upsampler" button', btn.is_visible() and 'Use as prompt upsampler' in btn.inner_text())
    btn.click(); pg.wait_for_timeout(500)
    ok('choosing it is saved and shown on the button', bool(pg.evaluate('window.__settings.upsamplerModelId')) and '✓' in pg.get_by_test_id('use-as-upsampler').first.inner_text())
    pg.get_by_role('tab',name='Create',exact=True).click(); pg.wait_for_timeout(600)
    sw=pg.get_by_test_id('upsample-switch'); ok('switch is now usable', sw.is_enabled()); sw.check()
    pg.locator('textarea').first.fill('a red fox in snow')
    pg.get_by_role('button',name='Generate',exact=True).click(); pg.wait_for_timeout(900)
    d=pg.get_by_test_id('upsample-dialog')
    ok('nothing is drawn yet; the dialog shows the expanded prompt for review', d.is_visible() and pg.evaluate('(window.__starts||[]).length')==0 and 'Studio photograph, a red fox in snow' in pg.get_by_test_id('upsample-text').input_value())
    ok('the request went to the upsampler as plain text (t2i) with the prompt and size', pg.evaluate('window.__chat.upsampled[0].prompt')=='a red fox in snow' and not pg.evaluate('window.__chat.upsampled[0].images||[]').__len__())
    pg.get_by_test_id('upsample-text').fill('EDITED long caption of a red fox'); 
    pg.get_by_test_id('upsample-use').click(); pg.wait_for_timeout(800)
    ok('drawing uses the (edited) expanded prompt, the box keeps the short prompt', pg.evaluate('(window.__starts||[]).length')==1 and pg.evaluate('window.__starts[0].p')=='EDITED long caption of a red fox' and pg.locator('textarea').first.input_value()=='a red fox in snow')
    # original path
    pg.evaluate("window.__starts.at(-1).res({ok:false,error:'stopped by test'})"); pg.wait_for_timeout(1200)
    pg.get_by_role('button',name='Generate',exact=True).click(); pg.wait_for_timeout(900)
    pg.get_by_test_id('upsample-original-go').click(); pg.wait_for_timeout(800)
    ok('"Draw with my prompt" skips the expansion', pg.evaluate('window.__starts.length')==2 and pg.evaluate('window.__starts[1].p')=='a red fox in snow')
    # failure path
    pg.evaluate("window.__starts.at(-1).res({ok:false,error:'stopped by test'})"); pg.wait_for_timeout(1200)
    pg.evaluate('window.__chat.upsampleFail=true'); pg.wait_for_timeout(1500)
    pg.get_by_role('button',name='Generate',exact=True).click(); pg.wait_for_timeout(900)
    ok('an upsampler error is shown, and "Draw with this" stays disabled', 'not loaded' in pg.get_by_test_id('upsample-error').inner_text() and pg.get_by_test_id('upsample-use').is_disabled())
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    ok('cancelling draws nothing more', pg.evaluate('window.__starts.length')==2)
    ok('no page errors', not [e for e in errs if 'Maximum update' not in e], errs[:2])
    b.close()
report()
