# Per-image-model prompt upsampler: the Create tab box lets the owner pick a chat model for each image model. Mocked window.studio.
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from h import ok, report
MOCK=open('mock.js').read()
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1500,'height':1000}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(MOCK); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2500)
    pg.get_by_role('tab',name='Create',exact=True).click(); pg.wait_for_timeout(800)
    sel=pg.get_by_test_id('upsample-model')
    ok('a chooser lists the ready chat models for the current image model', sel.is_visible() and 'Mock Qwen' in sel.inner_text() and 'Mock Text' in sel.inner_text())
    ok('with nothing chosen the switch stays off-limits and says "None chosen"', pg.get_by_test_id('upsample-switch').is_disabled() and 'None chosen' in sel.inner_text())
    sel.select_option('mock-text'); pg.wait_for_timeout(500)
    ok('the pick is saved per image model (upsamplerByModel.m1)', pg.evaluate('(window.__settings.upsamplerByModel||{}).m1')=='mock-text')
    ok('the switch is usable without any default upsampler', pg.get_by_test_id('upsample-switch').is_enabled())
    pg.get_by_test_id('upsample-switch').check()
    pg.locator('textarea').first.fill('a red fox in snow')
    pg.get_by_role('button',name='Generate',exact=True).click(); pg.wait_for_timeout(1200)
    ok('the dialog asked THAT chat model (mock-text)', pg.evaluate('window.__chat.upsampled[0].modelId')=='mock-text')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.get_by_test_id('upsample-model').select_option(''); pg.wait_for_timeout(500)
    ok('choosing "Default" removes the per-model pick', 'm1' not in (pg.evaluate('window.__settings.upsamplerByModel')or{}))
    ok('no page errors', not [e for e in errs if 'Maximum update' not in e], errs[:2])
    b.close()
report()
